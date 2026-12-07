"""Demográfico (§3.5.5): media de la franja edad+sexo con corrección bayesiana.

Puntúa cada película con la nota media que le dieron los usuarios de
ENTRENAMIENTO de la misma franja de edad y el mismo sexo que el usuario nuevo,
aplicando la misma corrección bayesiana que la popularidad. Si ningún usuario
del grupo valoró la película, se usa la media bayesiana global (popularidad).
Solo necesita la edad y el sexo: funciona con k = 0 y k = 1 (hipótesis H1).
"""
from __future__ import annotations

import numpy as np

from ..data_loader import TrainingContext
from .base import Recommender, Recommendation

AGE_BRACKETS = (
    (0, 17), (18, 24), (25, 34), (35, 44), (45, 49), (50, 55), (56, 120),
)
SEXES = ("M", "F")


class DemographicRecommender(Recommender):
    key = "demografico"
    name = "Demográfico"
    color = "#8E3B6F"

    def fit(self, context: TrainingContext, m: float = 20.0, **_) -> None:
        self.context = context
        self.m = float(m)
        self.group_sums: dict[tuple[str, int], np.ndarray] = {}
        self.group_counts: dict[tuple[str, int], np.ndarray] = {}
        self.group_sizes: dict[tuple[str, int], int] = {}
        matrix = context.matrix.tocsr()
        for sex in SEXES:
            for bracket, (lo, hi) in enumerate(AGE_BRACKETS):
                users = np.where((context.user_sexes == sex)
                                 & (context.user_ages >= lo)
                                 & (context.user_ages <= hi))[0]
                sub = matrix[users]
                self.group_sums[(sex, bracket)] = np.asarray(sub.sum(axis=0)).ravel()
                self.group_counts[(sex, bracket)] = np.asarray(
                    (sub > 0).sum(axis=0)).ravel()
                self.group_sizes[(sex, bracket)] = int(len(users))
        v = context.movie_counts
        r = np.divide(context.movie_sums, v,
                      out=np.full_like(v, context.global_mean), where=v > 0)
        self.global_bayes = (v / (v + self.m)) * r + \
            (self.m / (v + self.m)) * context.global_mean

    @staticmethod
    def _bracket(age: int) -> int:
        for index, (lo, hi) in enumerate(AGE_BRACKETS):
            if lo <= age <= hi:
                return index
        return 0 if age < AGE_BRACKETS[0][0] else len(AGE_BRACKETS) - 1

    def _scores_for(self, sex: str, bracket: int) -> np.ndarray:
        ctx = self.context
        assert ctx is not None
        v = self.group_counts[(sex, bracket)].astype(float)
        sums = self.group_sums[(sex, bracket)].astype(float)
        r = np.divide(sums, v, out=np.full_like(v, ctx.global_mean), where=v > 0)
        group = (v / (v + self.m)) * r + (self.m / (v + self.m)) * ctx.global_mean
        # Sin valoraciones del grupo, se recurre a la popularidad global.
        return np.where(v > 0, group, self.global_bayes)

    def score_vector(self, profile: tuple[str, int] | None = None) -> np.ndarray:
        """Puntuación cruda de todas las películas para el perfil dado.

        La usa el método híbrido para mezclar con el SVD.
        """
        if profile is None:
            profile = getattr(self, "_profile", None)
        if profile is None:
            raise ValueError("El método demográfico necesita edad y sexo.")
        sex, age = profile
        return self._scores_for(sex, self._bracket(int(age)))

    def _score_candidates(self, history, n, explain) -> list[Recommendation]:
        ctx = self.context
        assert ctx is not None
        if self._profile is None:
            raise ValueError("El método demográfico necesita edad y sexo.")
        sex, age = self._profile
        bracket = self._bracket(int(age))
        lo, hi = AGE_BRACKETS[bracket]
        scores = self._scores_for(sex, bracket)
        scores = self.candidate_scores(history, scores)
        top = self.top_indices(scores, n)
        recs: list[Recommendation] = []
        for idx in top:
            debug = {}
            if explain:
                v = float(self.group_counts[(sex, bracket)][idx])
                r_g = (float(self.group_sums[(sex, bracket)][idx] / v)
                       if v else float(self.global_bayes[idx]))
                debug = {
                    "formula": "p_g(i) = v/(v+m)·R_g + m/(v+m)·μ; sin grupo → popularidad",
                    "sustitucion": {
                        "sexo": sex,
                        "edad_min": lo,
                        "edad_max": hi,
                        "n_grupo": self.group_sizes[(sex, bracket)],
                        "v": v,
                        "R_g": round(r_g, 4),
                        "m": self.m,
                        "μ": round(ctx.global_mean, 4),
                    },
                    "puntuacion_cruda": float(scores[idx]),
                    "respaldo": ("media bayesiana global (popularidad)"
                                 if v == 0 else "notas del grupo edad+sexo"),
                }
            recs.append(Recommendation(int(idx), float(scores[idx]), debug))
        if explain:
            self._set_debug(model=self.name, m=self.m, sexo=sex,
                            franja=f"{lo}-{hi}",
                            n_grupo=self.group_sizes[(sex, bracket)],
                            puntuacion_cruda=float(scores[top[0]]) if len(top) else None)
        return recs

    def recommend(self, history, n: int = 10, explain: bool = False,
                  profile: tuple[str, int] | None = None) -> list[Recommendation]:
        self._profile = profile
        return super().recommend(history, n=n, explain=explain)
