"""Partición por usuarios y simulación anidada del arranque en frío."""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from .data_loader import MovieLensData


@dataclass(frozen=True)
class UserSplit:
    train: np.ndarray
    validation: np.ndarray
    test: np.ndarray


def split_users(data: MovieLensData, seed: int, ratios=(0.70, 0.10, 0.20)) -> UserSplit:
    """Divide USUARIOS (nunca notas sueltas) con una semilla fija."""
    users = np.arange(data.n_users)
    rng = np.random.default_rng(seed)
    rng.shuffle(users)
    n = len(users)
    n_train = int(round(n * ratios[0]))
    n_val = int(round(n * ratios[1]))
    return UserSplit(
        train=np.sort(users[:n_train]),
        validation=np.sort(users[n_train:n_train + n_val]),
        test=np.sort(users[n_train + n_val:]),
    )


def reveal_order(n_ratings: int, seed: int, user_index: int) -> np.ndarray:
    """Orden aleatorio de las notas de un usuario; las k primeras son las reveladas."""
    rng = np.random.default_rng([seed, user_index])
    return rng.permutation(n_ratings)


def reveal_k(movie_indices: np.ndarray, ratings: np.ndarray, order: np.ndarray,
             k: int) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """Devuelve (historial_peliculas, historial_notas, ocultas_peliculas, ocultas_notas)."""
    revealed_pos = order[:k]
    hidden_pos = order[k:]
    return (movie_indices[revealed_pos].astype(int), ratings[revealed_pos].astype(float),
            movie_indices[hidden_pos].astype(int), ratings[hidden_pos].astype(float))


def eligible_users(data: MovieLensData, users: np.ndarray, seed: int,
                   k_values=(1, 5, 10, 20), min_ratings: int = 30,
                   relevant_threshold: int = 4) -> np.ndarray:
    """Usuarios con >=30 notas y >=1 relevante oculta con k=20.

    El orden aleatorio es anidado: el mismo para todos los k del usuario, por lo
    que el conjunto elegible es común a los cuatro valores de k.
    """
    k_max = max(k_values)
    eligible: list[int] = []
    for u in users:
        movies, ratings = data.ratings_of(int(u))
        if len(ratings) < min_ratings:
            continue
        order = reveal_order(len(ratings), seed, int(u))
        _, _, hidden_movies, hidden_ratings = reveal_k(movies, ratings, order, k_max)
        if np.any(hidden_ratings >= relevant_threshold):
            eligible.append(int(u))
    return np.asarray(eligible, dtype=int)


def eligible_test_users(data: MovieLensData, split: UserSplit, seed: int,
                        k_values=(1, 5, 10, 20), min_ratings: int = 30,
                        relevant_threshold: int = 4) -> np.ndarray:
    """Atajo para el conjunto de prueba."""
    return eligible_users(data, split.test, seed, k_values, min_ratings, relevant_threshold)


def nested_reveals(data: MovieLensData, users: np.ndarray, seed: int,
                   k_values=(1, 5, 10, 20)) -> dict[int, dict[int, tuple]]:
    """Para cada k, {user_index: (historial_pelis, historial_notas, ocultas_pelis, ocultas_notas)}."""
    result: dict[int, dict[int, tuple]] = {k: {} for k in k_values}
    for u in users:
        movies, ratings = data.ratings_of(int(u))
        order = reveal_order(len(ratings), seed, int(u))
        for k in k_values:
            result[k][int(u)] = reveal_k(movies, ratings, order, k)
    return result
