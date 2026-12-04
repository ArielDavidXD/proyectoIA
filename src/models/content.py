"""Contenido supervisado: regresión logística sobre 43 rasgos, un modelo por k."""
from __future__ import annotations

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler

from ..data_loader import GENRES, TrainingContext
from .base import Recommender, Recommendation

FEATURE_NAMES = (
    *[f"genero_{i}_{name}" for i, name in enumerate(GENRES)],
    "anio_estreno",
    "media_pelicula",
    "log_num_valoraciones",
    "media_usuario",
    *[f"perfil_genero_{i}" for i in range(19)],
    "similitud_generos",
)
assert len(FEATURE_NAMES) == 43


def user_profile(ctx: TrainingContext, movie_idx: np.ndarray, ratings: np.ndarray) -> np.ndarray:
    """Perfil de géneros: promedio ponderado por la nota de cada película vista."""
    if len(movie_idx) == 0:
        return np.zeros(ctx.movie_genres.shape[1])
    weights = np.asarray(ratings, dtype=float)
    total = weights.sum()
    if total <= 0:
        return np.zeros(ctx.movie_genres.shape[1])
    return (ctx.movie_genres[movie_idx] * weights[:, None]).sum(axis=0) / total


def feature_row(ctx: TrainingContext, movie_idx: int, profile: np.ndarray,
                user_mean: float, movie_mean: float, movie_count: float) -> np.ndarray:
    genres = ctx.movie_genres[movie_idx]
    year = ctx.years[movie_idx]
    year_norm = (year - 1900.0) / 100.0 if year > 0 else 0.0
    denom = float(np.linalg.norm(genres) * np.linalg.norm(profile))
    cosine = float(np.dot(genres, profile) / denom) if denom > 0 else 0.0
    return np.concatenate([
        genres,
        [year_norm, movie_mean, float(np.log1p(max(movie_count, 0.0))), user_mean],
        profile,
        [cosine],
    ])


class ContentRecommender(Recommender):
    key = "contenido"
    name = "Contenido supervisado"
    color = "#0F6E63"

    def fit(self, context: TrainingContext, k: int = 5, C: float = 1.0,
            max_iter: int = 2000, seed: int = 7, **_) -> None:
        self.context = context
        self.k = int(k)
        rng = np.random.default_rng([int(seed), int(k)])
        rows: list[np.ndarray] = []
        labels: list[int] = []
        matrix = context.matrix.tocsr()
        for u in range(matrix.shape[0]):
            start, end = matrix.indptr[u], matrix.indptr[u + 1]
            movies = matrix.indices[start:end].astype(int)
            ratings = matrix.data[start:end].astype(float)
            if len(ratings) <= k:
                continue
            order = rng.permutation(len(ratings))
            revealed, hidden = order[:k], order[k:]
            h_movies, h_ratings = movies[revealed], ratings[revealed]
            profile = user_profile(context, h_movies, h_ratings)
            user_mean = float(h_ratings.mean())
            for pos in hidden:
                idx = int(movies[pos])
                own = float(ratings[pos])
                # Media y conteo SIN la nota del propio usuario (informe §3.1.5).
                count = float(context.movie_counts[idx] - 1.0)
                total = float(context.movie_sums[idx] - own)
                mean = total / count if count > 0 else context.global_mean
                rows.append(feature_row(context, idx, profile, user_mean, mean, count))
                labels.append(int(own >= 4))
        X = np.asarray(rows, dtype=float)
        y = np.asarray(labels, dtype=int)
        self.scaler = StandardScaler().fit(X)
        # Casos degenerados (pocos datos, una sola clase): probabilidad constante.
        self.degenerate = len(np.unique(y)) < 2
        self.constant_prob = float(y.mean()) if len(y) else 0.5
        if self.degenerate:
            self.model = None
        else:
            self.model = LogisticRegression(C=float(C), max_iter=max_iter,
                                            random_state=int(seed))
            self.model.fit(self.scaler.transform(X), y)

    def _score_candidates(self, history, n, explain) -> list[Recommendation]:
        ctx = self.context
        assert ctx is not None and hasattr(self, "scaler")
        movies = np.asarray([int(m) for m, _ in history], dtype=int)
        ratings = np.asarray([float(r) for _, r in history], dtype=float)
        profile = user_profile(ctx, movies, ratings)
        user_mean = float(ratings.mean()) if len(ratings) else ctx.global_mean
        raw_features = np.stack([
            feature_row(ctx, i, profile, user_mean,
                        float(ctx.movie_sums[i] / ctx.movie_counts[i]) if ctx.movie_counts[i] else ctx.global_mean,
                        float(ctx.movie_counts[i]))
            for i in range(ctx.n_movies)
        ])
        X = self.scaler.transform(raw_features)
        probs = (np.full(ctx.n_movies, self.constant_prob) if self.degenerate
                 else self.model.predict_proba(X)[:, 1])
        scores = self.candidate_scores(history, probs)
        top = self.top_indices(scores, n)
        recs: list[Recommendation] = []
        coef = (np.zeros(43) if self.degenerate else self.model.coef_[0])
        intercept = 0.0 if self.degenerate else float(self.model.intercept_[0])
        for idx in top:
            debug = {}
            if explain:
                scaled = X[idx]
                logit = intercept + float(np.dot(coef, scaled))
                contrib = np.abs(coef * scaled)
                strongest = np.argsort(-contrib)[:8]
                debug = {
                    "formula": "P(le gusta) = sigmoid(β0 + Σ β_j · x_j)",
                    "vector_x_43": {
                        FEATURE_NAMES[j]: round(float(raw_features[idx][j]), 4) for j in range(43)
                    },
                    "vector_x_43_estandarizado": [round(float(v), 4) for v in scaled],
                    "logit": round(logit, 4),
                    "sustitucion": {
                        "β0": round(intercept, 4),
                        "suma_βx": round(float(np.dot(coef, scaled)), 4),
                        "mayores_aportes": [
                            {"rasgo": FEATURE_NAMES[j], "aporte": round(float(coef[j] * scaled[j]), 4)}
                            for j in strongest
                        ],
                    },
                    "puntuacion_cruda": float(probs[idx]),
                    "respaldo": f"modelo de contenido entrenado con k={self.k}",
                }
            recs.append(Recommendation(int(idx), float(probs[idx]), debug))
        if explain:
            self._set_debug(model=self.name, k=self.k, rasgos=43,
                            coeficientes=len(coef), puntuacion_cruda=float(probs[top[0]]) if len(top) else None)
        return recs
