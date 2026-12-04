"""Métricas de ranking: NDCG@10 (principal) y Recall@10 (secundaria)."""
from __future__ import annotations

from collections.abc import Iterable

import numpy as np


def dcg_at_n(relevances: Iterable[float], n: int | None = None) -> float:
    """DCG con posición p empezando en 1: suma rel(p) / log2(p+1)."""
    rel = np.asarray(list(relevances), dtype=float)
    if n is not None:
        rel = rel[:n]
    positions = np.arange(1, len(rel) + 1, dtype=float)
    return float(np.sum(rel / np.log2(positions + 1.0)))


def ndcg_at_n(recommended: Iterable[int], relevant: Iterable[int], n: int = 10) -> float:
    """NDCG binario: 1 si la película recomendada está en el conjunto relevante oculto."""
    rel_set = set(int(x) for x in relevant)
    hits = [1.0 if int(movie) in rel_set else 0.0 for movie in list(recommended)[:n]]
    ideal = [1.0] * min(len(rel_set), n)
    idcg = dcg_at_n(ideal, n)
    return float(dcg_at_n(hits, n) / idcg) if idcg > 0 else 0.0


def recall_at_n(recommended: Iterable[int], relevant: Iterable[int], n: int = 10) -> float:
    rel_set = set(int(x) for x in relevant)
    if not rel_set:
        return 0.0
    hits = len(rel_set.intersection(int(x) for x in list(recommended)[:n]))
    return float(hits / len(rel_set))


def evaluate(recommended: Iterable[int], relevant: Iterable[int], n: int = 10) -> dict[str, float]:
    return {
        "ndcg10": ndcg_at_n(recommended, relevant, n),
        "recall10": recall_at_n(recommended, relevant, n),
    }
