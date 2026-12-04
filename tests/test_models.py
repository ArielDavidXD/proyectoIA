"""Pruebas pequeñas de los cinco métodos y de la interfaz Recommender."""
import numpy as np
import pytest
from scipy import sparse

from src.data_loader import TrainingContext
from src.models import (ContentRecommender, DemographicRecommender,
                        HybridRecommender, ItemKNN, Popularity, SVDRecommender)
from src.models.base import Recommender
from src.models.content import FEATURE_NAMES


def tiny_context() -> TrainingContext:
    # 4 usuarios x 4 películas; la película 3 solo tiene notas del usuario 3.
    matrix = sparse.csr_matrix(np.array([
        [5, 4, 0, 0],
        [4, 5, 0, 0],
        [0, 0, 5, 2],
        [3, 0, 4, 0],
    ], dtype=float))
    counts = np.asarray((matrix > 0).sum(axis=0)).ravel().astype(float)
    sums = np.asarray(matrix.sum(axis=0)).ravel().astype(float)
    genres = np.eye(19, 4, dtype=float).T  # (4 películas, 19 rasgos)
    years = np.array([1995, 1999, 2001, 2010], dtype=float)
    ages = np.array([20, 26, 40, 55], dtype=float)
    sexes = np.array(["M", "F", "M", "M"], dtype="<U1")
    return TrainingContext(matrix, genres, years, float(matrix.data.mean()),
                           sums, counts, np.arange(1, 5), (), seed=11,
                           user_ages=ages, user_sexes=sexes)


def test_todos_implementan_la_interfaz():
    for cls in (Popularity, ContentRecommender, ItemKNN, SVDRecommender,
                DemographicRecommender):
        assert issubclass(cls, Recommender)


def test_popularidad_media_bayesiana():
    ctx = tiny_context()
    model = Popularity()
    model.fit(ctx, m=2.0)
    v, r, mu, m = ctx.movie_counts[0], ctx.movie_sums[0] / ctx.movie_counts[0], ctx.global_mean, 2.0
    esperado = v / (v + m) * r + m / (v + m) * mu
    assert abs(model.scores[0] - esperado) < 1e-12
    recs = model.recommend([(0, 5.0)], n=2, explain=True)
    assert len(recs) == 2 and all(r.movie_index != 0 for r in recs)
    assert "v/(v+m)" in recs[0].debug["sustitucion"]


def test_contenido_usa_43_rasgos_y_excluye_nota_propia():
    assert len(FEATURE_NAMES) == 43
    ctx = tiny_context()
    model = ContentRecommender()
    model.fit(ctx, k=1, C=1.0, max_iter=50, seed=7)
    recs = model.recommend([(0, 5.0)], n=2, explain=True)
    assert len(recs) == 2
    assert len(recs[0].debug["vector_x_43"]) == 43


def test_knn_usa_respaldo_cuando_no_hay_vecinos():
    ctx = tiny_context()
    model = ItemKNN()
    model.fit(ctx, neighbors=2, m=10.0)
    recs = model.recommend([(3, 2.0)], n=2, explain=True)
    # La película 0 no comparte usuarios con la 3: media bayesiana.
    by_idx = {r.movie_index: r for r in recs}
    assert 0 in by_idx
    assert by_idx[0].debug["respaldo_usado"] is True
    assert abs(by_idx[0].score - ctx.bayesian_mean(0, 10.0)) < 1e-12


def test_svd_fold_in_es_determinista():
    ctx = tiny_context()
    model = SVDRecommender()
    model.fit(ctx, factors=2, regularization=1.0, random_state=11)
    a = model.recommend([(0, 5.0), (1, 4.0)], n=2, explain=True)
    b = model.recommend([(0, 5.0), (1, 4.0)], n=2, explain=True)
    assert [r.movie_index for r in a] == [r.movie_index for r in b]
    assert len(a[0].debug["factores_latentes_usuario"]) == 2


def test_demografico_usa_grupo_edad_sexo():
    ctx = tiny_context()
    model = DemographicRecommender()
    model.fit(ctx, m=2.0)
    # ("M", 20) cae en la franja 18-24: solo el usuario 0 (M, 20).
    recs = model.recommend([], n=2, explain=True, profile=("M", 20))
    assert len(recs) == 2
    s = recs[0].debug["sustitucion"]
    assert s["sexo"] == "M" and s["edad_min"] == 18 and s["n_grupo"] == 1
    # La película 0 del grupo tiene v=1 y R=5: bayes = 1/3·5 + 2/3·μ.
    by_idx = {r.movie_index: r for r in recs}
    assert 0 in by_idx
    esperado = 1 / 3 * 5.0 + 2 / 3 * ctx.global_mean
    assert abs(by_idx[0].score - esperado) < 1e-12


def test_demografico_exige_perfil():
    ctx = tiny_context()
    model = DemographicRecommender()
    model.fit(ctx, m=2.0)
    with pytest.raises(ValueError):
        model.recommend([], n=2)


def _hibrido_tiny():
    ctx = tiny_context()
    svd = SVDRecommender()
    svd.fit(ctx, factors=2, regularization=1.0, random_state=11)
    demo = DemographicRecommender()
    demo.fit(ctx, m=2.0)
    hybrid = HybridRecommender()
    hybrid.fit(ctx, svd=svd, demo=demo, alpha=0.5)
    return hybrid, svd, demo


def test_hibrido_alfa_1_equivale_a_svd_y_alfa_0_a_demografico():
    ctx = tiny_context()
    hybrid, svd, demo = _hibrido_tiny()
    history = [(0, 5.0), (1, 4.0)]
    hybrid.fit(ctx, svd=svd, demo=demo, alpha=1.0)
    h = hybrid.recommend(history, n=2, profile=("M", 20))
    s = svd.recommend(history, n=2)
    assert [r.movie_index for r in h] == [r.movie_index for r in s]
    hybrid.fit(ctx, svd=svd, demo=demo, alpha=0.0)
    h = hybrid.recommend(history, n=2, profile=("M", 20))
    d = demo.recommend(history, n=2, profile=("M", 20))
    assert [r.movie_index for r in h] == [r.movie_index for r in d]


def test_hibrido_mezcla_y_explica():
    ctx = tiny_context()
    hybrid, svd, demo = _hibrido_tiny()
    recs = hybrid.recommend([(0, 5.0)], n=2, explain=True, profile=("F", 26))
    assert len(recs) == 2
    s = recs[0].debug["sustitucion"]
    assert s["α"] == 0.5 and s["sexo"] == "F" and s["edad_min"] == 25
    assert "svd_bruto" in s and "demo_bruto" in s
    assert all(0 <= r.score <= 1 for r in recs)


def test_hibrido_exige_perfil():
    hybrid, _, _ = _hibrido_tiny()
    with pytest.raises(ValueError):
        hybrid.recommend([(0, 5.0)], n=2)
