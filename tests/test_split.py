"""La partición no mezcla usuarios y la revelación es anidada."""
import numpy as np

from src.data_loader import ROOT, load_config, load_from_artifacts
from src.split import (eligible_test_users, nested_reveals, reveal_k,
                       reveal_order, split_users)


def test_particion_no_mezcla_usuarios():
    cfg = load_config()
    data = load_from_artifacts(ROOT / cfg["dataset"]["artifact_dir"])
    for seed in cfg["protocol"]["seeds"]:
        split = split_users(data, seed)
        conjuntos = [set(split.train.tolist()), set(split.validation.tolist()),
                     set(split.test.tolist())]
        assert all(a.isdisjoint(b) for i, a in enumerate(conjuntos) for b in conjuntos[i + 1:])
        union = set().union(*conjuntos)
        assert union == set(range(data.n_users))
        assert abs(len(split.train) / data.n_users - 0.70) < 0.01


def test_revelacion_anidada():
    ratings = np.arange(1, 21, dtype=float)
    movies = np.arange(100, 120)
    order = reveal_order(len(ratings), 11, 3)
    for k in (1, 5, 10, 20):
        h, hr, ocultas, _ = reveal_k(movies, ratings, order, k)
        assert len(h) == k and len(ocultas) == 20 - k
        assert h.tolist() == movies[order[:k]].tolist()
    h1 = reveal_k(movies, ratings, order, 1)[0]
    h5 = reveal_k(movies, ratings, order, 5)[0]
    assert h1.tolist() == h5[:1].tolist()


def test_usuarios_elegibles_son_de_prueba():
    cfg = load_config()
    data = load_from_artifacts(ROOT / cfg["dataset"]["artifact_dir"])
    split = split_users(data, 11)
    elegibles = eligible_test_users(data, split, 11)
    assert set(elegibles.tolist()).issubset(set(split.test.tolist()))
    assert len(elegibles) > 0
    nested = nested_reveals(data, elegibles, 11, [1, 5])
    for u in elegibles:
        assert len(nested[1][int(u)][0]) == 1
        assert nested[1][int(u)][0][0] == nested[5][int(u)][0][0]
