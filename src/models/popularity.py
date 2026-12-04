"""Línea base: media bayesiana v/(v+m)·R_i + m/(v+m)·μ."""
from __future__ import annotations

import numpy as np

from ..data_loader import TrainingContext
from .base import Recommender, Recommendation


class Popularity(Recommender):
    key = "popularidad"
    name = "Popularidad"
    color = "#8A6D3B"

    def fit(self, context: TrainingContext, m: float = 20.0, **_) -> None:
        self.context = context
        self.m = float(m)
        v = context.movie_counts
        r = np.divide(context.movie_sums, v, out=np.full_like(v, context.global_mean), where=v > 0)
        self.scores = (v / (v + self.m)) * r + (self.m / (v + self.m)) * context.global_mean

    def _score_candidates(self, history, n, explain) -> list[Recommendation]:
        ctx = self.context
        assert ctx is not None
        scores = self.candidate_scores(history, self.scores)
        top = self.top_indices(scores, n)
        recs: list[Recommendation] = []
        for idx in top:
            debug = {}
            if explain:
                v = float(ctx.movie_counts[idx])
                r = float(ctx.movie_sums[idx] / v) if v else ctx.global_mean
                w_v = v / (v + self.m)
                debug = {
                    "formula": "p(i) = v/(v+m)·R_i + m/(v+m)·μ",
                    "sustitucion": {
                        "v": v, "m": self.m, "R_i": round(r, 4),
                        "μ": round(ctx.global_mean, 4),
                        "v/(v+m)": round(w_v, 4), "m/(v+m)": round(1 - w_v, 4),
                    },
                    "puntuacion_cruda": float(self.scores[idx]),
                    "respaldo": "notas de usuarios de entrenamiento",
                }
            recs.append(Recommendation(int(idx), float(self.scores[idx]), debug))
        if explain:
            self._set_debug(model=self.name, m=self.m, mu=ctx.global_mean,
                            puntuacion_cruda=float(self.scores[top[0]]) if len(top) else None)
        return recs
