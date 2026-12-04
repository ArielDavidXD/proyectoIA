"""k-NN item-item: coseno entre películas y media ponderada del historial."""
from __future__ import annotations

import numpy as np
from sklearn.preprocessing import normalize

from ..data_loader import TrainingContext
from .base import Recommender, Recommendation


class ItemKNN(Recommender):
    key = "knn"
    name = "k-NN item-item"
    color = "#B25F3C"

    def fit(self, context: TrainingContext, neighbors: int = 5, m: float = 20.0, **_) -> None:
        self.context = context
        self.V = int(neighbors)
        self.m = float(m)
        movies_by_user = normalize(context.matrix.T.tocsr(), norm="l2", axis=1)
        sim = (movies_by_user @ movies_by_user.T).toarray().astype(np.float32)
        np.fill_diagonal(sim, 0.0)
        self.sim = sim

    def _score_candidates(self, history, n, explain) -> list[Recommendation]:
        ctx = self.context
        assert ctx is not None
        h_movies = np.asarray([int(m) for m, _ in history], dtype=int)
        h_ratings = np.asarray([float(r) for _, r in history], dtype=float)
        scores = np.full(ctx.n_movies, -np.inf, dtype=float)
        fallbacks = np.zeros(ctx.n_movies, dtype=bool)
        neighbor_info: dict[int, tuple] = {}
        for movie in range(ctx.n_movies):
            if movie in set(h_movies):
                continue
            sims = self.sim[movie, h_movies].astype(float)
            order = np.argsort(-sims)[:self.V]
            chosen = sims[order]
            ratings = h_ratings[order]
            denominator = float(np.abs(chosen).sum())
            if denominator <= 1e-12 or chosen.max() <= 0:
                scores[movie] = ctx.bayesian_mean(movie, self.m)
                fallbacks[movie] = True
            else:
                scores[movie] = float(np.dot(chosen, ratings) / denominator)
            if explain:
                neighbor_info[movie] = (
                    [int(h_movies[j]) for j in order],
                    [round(float(chosen[j]), 4) for j in range(len(order))],
                    [int(ratings[j]) for j in range(len(order))],
                )
        candidates = np.ones(ctx.n_movies, dtype=bool)
        candidates[h_movies] = False
        fallback_rate = float(fallbacks[candidates].mean()) if candidates.any() else 0.0
        self._set_debug(model=self.name, V=self.V, m=self.m,
                        tasa_respaldo=round(fallback_rate, 4),
                        descripcion="coseno_ITEM; si Σ|sim|=0 se usa media bayesiana")
        scores[self.sim.shape[0]:] = -np.inf  # defensa ante contextos incompletos
        top = self.top_indices(scores, n)
        recs: list[Recommendation] = []
        for idx in top:
            debug = {}
            if explain:
                neighbor_ids, sims, r_values = neighbor_info.get(int(idx), ([], [], []))
                numerator = float(np.dot(sims, r_values))
                denominator = float(np.sum(np.abs(sims)))
                debug = {
                    "formula": "p(i) = Σ sim(i,j)·r_j / Σ|sim(i,j)|",
                    "vecinos": [
                        {"pelicula_idx": int(mid), "sim": float(s), "nota": int(r)}
                        for mid, s, r in zip(neighbor_ids, sims, r_values)
                    ],
                    "sustitucion": {
                        "numerador": round(numerator, 4),
                        "denominador": round(denominator, 4),
                        "media_bayesiana_si_respaldo": round(ctx.bayesian_mean(int(idx), self.m), 4),
                    },
                    "respaldo_usado": bool(fallbacks[idx]),
                    "tasa_respaldo_esta_consulta": round(fallback_rate, 4),
                    "puntuacion_cruda": float(scores[idx]),
                }
            recs.append(Recommendation(int(idx), float(scores[idx]), debug))
        return recs
