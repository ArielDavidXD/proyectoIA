"""Interfaz común Recommender: fit(entrenamiento) y recommend(historial, n=10)."""
from __future__ import annotations

import time
from abc import ABC, abstractmethod
from dataclasses import dataclass, field

import numpy as np

from ..data_loader import TrainingContext


@dataclass
class Recommendation:
    movie_index: int
    score: float
    debug: dict = field(default_factory=dict)


class Recommender(ABC):
    key: str = ""
    name: str = ""
    color: str = ""

    def __init__(self) -> None:
        self.last_elapsed_ms = 0.0
        self.last_debug: dict = {}
        self.context: TrainingContext | None = None

    @abstractmethod
    def fit(self, context: TrainingContext, **params) -> None:
        """Aprende solo de los usuarios de entrenamiento del contexto."""

    @abstractmethod
    def _score_candidates(self, history: list[tuple[int, float]], n: int,
                          explain: bool) -> list[Recommendation]:
        """Devuelve las n mejores recomendaciones (índices internos)."""

    def recommend(self, history: list[tuple[int, float]], n: int = 10,
                  explain: bool = False, **_) -> list[Recommendation]:
        started = time.perf_counter()
        seen = {int(m) for m, _ in history}
        recs = self._score_candidates(history, n, explain)
        recs = [rec for rec in recs if rec.movie_index not in seen][:n]
        self.last_elapsed_ms = (time.perf_counter() - started) * 1000.0
        return recs

    @staticmethod
    def candidate_scores(history: list[tuple[int, float]], scores: np.ndarray) -> np.ndarray:
        """Las películas del historial no son candidatas."""
        out = np.asarray(scores, dtype=float).copy()
        for movie, _ in history:
            out[int(movie)] = -np.inf
        return out

    @staticmethod
    def top_indices(scores: np.ndarray, n: int) -> np.ndarray:
        scores = np.asarray(scores, dtype=float)
        k = min(n, scores.size)
        if k <= 0:
            return np.array([], dtype=int)
        part = np.argpartition(-scores, k - 1)[:k]
        return part[np.argsort(-scores[part], kind="stable")]

    def _set_debug(self, **kwargs) -> None:
        self.last_debug = kwargs
