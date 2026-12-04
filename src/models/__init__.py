"""Implementaciones de los cinco métodos del informe + el híbrido de la demo."""
from .base import Recommender, Recommendation
from .popularity import Popularity
from .content import ContentRecommender
from .knn import ItemKNN
from .svd import SVDRecommender
from .demographic import DemographicRecommender
from .hybrid import ALPHAS, HybridRecommender, tune_alpha

__all__ = ["Recommender", "Recommendation", "Popularity", "ContentRecommender",
           "ItemKNN", "SVDRecommender", "DemographicRecommender",
           "HybridRecommender", "tune_alpha", "ALPHAS"]
