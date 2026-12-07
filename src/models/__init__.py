"""Implementaciones de los cuatro métodos definitivos del experimento.

La versión anterior del proyecto evaluaba además ContentRecommender
(`content.py`) e ItemKNN (`knn.py`); ambos quedaron fuera del flujo
experimental por su rendimiento (ver results/historico/) y sus módulos
se conservan como código histórico sin exportar.
"""
from .base import Recommender, Recommendation
from .popularity import Popularity
from .svd import SVDRecommender
from .demographic import DemographicRecommender
from .hybrid import ALPHAS, HybridRecommender, tune_alpha

__all__ = ["Recommender", "Recommendation", "Popularity",
           "SVDRecommender", "DemographicRecommender",
           "HybridRecommender", "tune_alpha", "ALPHAS"]
