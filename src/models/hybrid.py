"""Híbrido SVD + demográfico (solo demo web, fuera del protocolo del informe).

s(i) = α · SVD_norm(i) + (1 − α) · demo_norm(i)

Ambas puntuaciones se normalizan min-max sobre las películas candidatas
(las no vistas por el usuario) para que la mezcla tenga sentido. El peso α
se ajusta en cada k con los usuarios de VALIDACIÓN (los mismos que usa el
experimento para afinar hiperparámetros): nunca se tocan los de prueba.
"""
from __future__ import annotations

import numpy as np

from ..data_loader import TrainingContext
from ..metrics import evaluate
from .base import Recommender, Recommendation
from .demographic import AGE_BRACKETS, DemographicRecommender
from .svd import SVDRecommender

ALPHAS = tuple(round(float(a), 2) for a in np.arange(0.0, 1.01, 0.1))


def tune_alpha(svd: SVDRecommender, demo: DemographicRecommender,
               reveals: dict[int, tuple], users: np.ndarray, n: int,
               profile_fn) -> float:
    """Devuelve el α con mejor NDCG@10 medio sobre los usuarios de validación."""
    hybrid = HybridRecommender()
    best_alpha, best_score = 0.0, -1.0
    for alpha in ALPHAS:
        hybrid.fit(None, svd=svd, demo=demo, alpha=alpha)
        ndcgs = []
        for u in users:
            h_movies, h_ratings, hidden_movies, hidden_ratings = reveals[int(u)]
            relevant = hidden_movies[hidden_ratings >= 4]
            history = list(zip(h_movies.tolist(), h_ratings.tolist()))
            recs = hybrid.recommend(history, n=n, profile=profile_fn(int(u)))
            ndcgs.append(evaluate([r.movie_index for r in recs], relevant, n)["ndcg10"])
        score = float(np.mean(ndcgs)) if ndcgs else 0.0
        if score > best_score:
            best_alpha, best_score = alpha, score
    return best_alpha


class HybridRecommender(Recommender):
    key = "hibrido"
    name = "Híbrido"
    color = "#0E7C86"

    def fit(self, context: TrainingContext | None, svd=None, demo=None,
            alpha: float = 0.5, **_) -> None:
        self.context = context
        self.svd = svd
        self.demo = demo
        self.alpha = float(alpha)

    def _score_candidates(self, history, n, explain) -> list[Recommendation]:
        profile = getattr(self, "_profile", None)
        if profile is None:
            raise ValueError("El método híbrido necesita edad y sexo.")
        assert self.svd is not None and self.demo is not None
        s_svd = self.svd.candidate_scores(history, self.svd.score_vector(history))
        s_demo = self.demo.candidate_scores(history, self.demo.score_vector(profile))
        mask = np.isfinite(s_svd)

        def normalized(vector: np.ndarray) -> np.ndarray:
            values = vector[mask]
            low, high = float(values.min()), float(values.max())
            return (values - low) / (high - low) if high > low else np.zeros_like(values)

        blended = self.alpha * normalized(s_svd) + (1.0 - self.alpha) * normalized(s_demo)
        scores = np.full(s_svd.shape, -np.inf)
        scores[mask] = blended
        top = self.top_indices(scores, n)
        sex, age = profile
        bracket = self.demo._bracket(int(age))
        lo, hi = AGE_BRACKETS[bracket]
        recs: list[Recommendation] = []
        for idx in top:
            debug = {}
            if explain:
                debug = {
                    "formula": "s(i) = α·SVD_norm + (1−α)·demo_norm (min-max sobre candidatas)",
                    "sustitucion": {
                        "α": round(self.alpha, 3),
                        "sexo": sex,
                        "edad_min": lo,
                        "edad_max": hi,
                        "svd_bruto": round(float(s_svd[idx]), 4),
                        "demo_bruto": round(float(s_demo[idx]), 4),
                    },
                    "puntuacion_cruda": float(scores[idx]),
                }
            recs.append(Recommendation(int(idx), float(scores[idx]), debug))
        if explain:
            self._set_debug(model=self.name, alpha=round(self.alpha, 3),
                            sexo=sex, franja=f"{lo}-{hi}",
                            puntuacion_cruda=float(scores[top[0]]) if len(top) else None)
        return recs

    def recommend(self, history, n: int = 10, explain: bool = False,
                  profile: tuple[str, int] | None = None) -> list[Recommendation]:
        self._profile = profile
        return super().recommend(history, n=n, explain=explain)
