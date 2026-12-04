"""SVD truncado sobre la matriz centrada en μ y fold-in del usuario nuevo."""
from __future__ import annotations

import numpy as np
from sklearn.decomposition import TruncatedSVD

from ..data_loader import TrainingContext
from .base import Recommender, Recommendation


class SVDRecommender(Recommender):
    key = "svd"
    name = "SVD"
    color = "#4C5A8A"

    def fit(self, context: TrainingContext, factors: int = 20,
            regularization: float = 5.0, random_state: int = 11, **_) -> None:
        self.context = context
        self.factors = int(factors)
        self.lam = float(regularization)
        centered = context.matrix.copy().tocsr()
        centered.data = centered.data - context.global_mean  # faltantes siguen siendo 0
        svd = TruncatedSVD(n_components=self.factors, random_state=int(random_state))
        svd.fit(centered)
        self.Q = np.asarray(svd.components_, dtype=float).T  # (películas, factores)
        self.explained_variance = float(np.sum(svd.explained_variance_ratio_))

    def score_vector(self, history) -> np.ndarray:
        """Puntuación cruda SVD de todas las películas (sin enmascarar).

        La usa el método híbrido para mezclar con el demográfico.
        """
        ctx = self.context
        assert ctx is not None
        h_movies = np.asarray([int(m) for m, _ in history], dtype=int)
        h_ratings = np.asarray([float(r) for _, r in history], dtype=float)
        q_h = self.Q[h_movies]
        a = q_h.T @ q_h + self.lam * np.eye(self.factors)
        b = q_h.T @ (h_ratings - ctx.global_mean)
        p_u = np.linalg.solve(a, b)
        return ctx.global_mean + self.Q @ p_u

    def _score_candidates(self, history, n, explain) -> list[Recommendation]:
        ctx = self.context
        assert ctx is not None
        h_movies = np.asarray([int(m) for m, _ in history], dtype=int)
        h_ratings = np.asarray([float(r) for _, r in history], dtype=float)
        q_h = self.Q[h_movies]
        A = q_h.T @ q_h + self.lam * np.eye(self.factors)
        b = q_h.T @ (h_ratings - ctx.global_mean)
        p_u = np.linalg.solve(A, b)
        scores = ctx.global_mean + self.Q @ p_u
        scores = self.candidate_scores(history, scores)
        top = self.top_indices(scores, n)
        recs: list[Recommendation] = []
        for idx in top:
            debug = {}
            if explain:
                debug = {
                    "formula": "p_u = (Q_HᵀQ_H + λI)⁻¹Q_Hᵀ(r_H − μ);  ŷ = μ + p_u·q_i",
                    "sustitucion": {
                        "μ": round(ctx.global_mean, 4),
                        "λ": self.lam,
                        "factores": self.factors,
                        "‖r_H − μ‖": round(float(np.linalg.norm(h_ratings - ctx.global_mean)), 4),
                        "p_u·q_i": round(float(np.dot(self.Q[idx], p_u)), 4),
                    },
                    "factores_latentes_usuario": [round(float(x), 4) for x in p_u],
                    "vector_pelicula": [round(float(x), 4) for x in self.Q[idx]],
                    "puntuacion_cruda": float(scores[idx]),
                    "varianza_explicada_svd": round(self.explained_variance, 4),
                    "respaldo": "matriz centrada en μ; faltantes = 0",
                }
            recs.append(Recommendation(int(idx), float(scores[idx]), debug))
        if explain:
            self._set_debug(model=self.name, factores=self.factors, lambda_=self.lam,
                            vector_usuario=[round(float(x), 4) for x in p_u],
                            puntuacion_cruda=float(scores[top[0]]) if len(top) else None)
        return recs
