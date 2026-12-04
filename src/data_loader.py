"""Carga de MovieLens 100K y construcción del contexto de entrenamiento.

Los archivos u.* del dataset nunca se copian al directorio desplegable: el script
`scripts/build_artifacts.py` genera un NPZ derivado y un catálogo JSON.
"""
from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Iterable

import numpy as np
import yaml
from scipy import sparse

ROOT = Path(__file__).resolve().parents[1]
# Orden exacto de u.genre (MovieLens 100K): unknown, Action, Adventure, ...
GENRES = [
    "desconocido", "accion", "aventura", "animacion", "infantil", "comedia",
    "crimen", "documental", "drama", "fantasia", "cine_negro", "terror",
    "musical", "misterio", "romance", "ciencia_ficcion", "thriller", "guerra",
    "western",
]


@dataclass(frozen=True)
class MovieInfo:
    id: int
    title: str
    year: int | None
    genres: tuple[str, ...]
    genre_vector: tuple[int, ...]


@dataclass(frozen=True)
class UserInfo:
    id: int
    age: int
    sex: str
    occupation: str


@dataclass
class MovieLensData:
    """Matriz dispersa de valoraciones. Fila/columna = índice interno 0-based."""

    matrix: sparse.csr_matrix
    user_ids: np.ndarray
    movie_ids: np.ndarray
    movies: tuple[MovieInfo, ...]
    users: tuple[UserInfo, ...]
    meta: dict

    @property
    def n_users(self) -> int:
        return len(self.user_ids)

    @property
    def n_movies(self) -> int:
        return len(self.movie_ids)

    @property
    def global_mean(self) -> float:
        return float(self.matrix.data.mean())

    def movie_index(self, movie_id: int) -> int:
        return int(np.searchsorted(self.movie_ids, movie_id))

    def user_index(self, user_id: int) -> int:
        return int(np.searchsorted(self.user_ids, user_id))

    def public_movie_id(self, index: int) -> int:
        return int(self.movie_ids[index])

    def public_user_id(self, index: int) -> int:
        return int(self.user_ids[index])

    def ratings_of(self, user_index: int) -> tuple[np.ndarray, np.ndarray]:
        row = self.matrix.getrow(user_index)
        return row.indices.astype(int), row.data.astype(float)


@dataclass
class TrainingContext:
    """Datos estrictamente de los usuarios de entrenamiento."""

    matrix: sparse.csr_matrix
    movie_genres: np.ndarray  # (n_movies, 19)
    years: np.ndarray  # (n_movies,)
    global_mean: float
    movie_sums: np.ndarray
    movie_counts: np.ndarray
    movie_ids: np.ndarray
    movies: tuple[MovieInfo, ...]
    seed: int
    user_ages: np.ndarray = field(default_factory=lambda: np.array([], dtype=float))
    user_sexes: np.ndarray = field(default_factory=lambda: np.array([], dtype="<U1"))

    @property
    def n_movies(self) -> int:
        return self.movie_genres.shape[0]

    def bayesian_mean(self, movie_index: int, m: float) -> float:
        v = float(self.movie_counts[movie_index])
        r = float(self.movie_sums[movie_index] / v) if v else self.global_mean
        return (v / (v + m)) * r + (m / (v + m)) * self.global_mean


def load_config(path: Path | None = None) -> dict:
    path = path or ROOT / "config.yaml"
    with path.open("r", encoding="utf-8") as fh:
        return yaml.safe_load(fh)


def _read_movie_info(raw_dir: Path) -> tuple[list[MovieInfo], list[list[int]]]:
    items: list[MovieInfo] = []
    vectors: list[list[int]] = []
    with (raw_dir / "u.item").open("r", encoding="latin-1") as fh:
        for line in fh:
            parts = line.rstrip("\n").split("|")
            title = parts[1]
            year = None
            if title.endswith(")") and "(" in title:
                tail = title.rsplit("(", 1)[1][:-1]
                if tail.isdigit():
                    year = int(tail)
                    title = title.rsplit("(", 1)[0].strip()
            flags = tuple(int(x) for x in parts[5:24])
            names = tuple(GENRES[i] for i, flag in enumerate(flags) if flag)
            items.append(MovieInfo(int(parts[0]), title, year, names, flags))
            vectors.append(flags)
    return items, vectors


def _read_users(raw_dir: Path) -> list[UserInfo]:
    users: list[UserInfo] = []
    with (raw_dir / "u.user").open("r", encoding="latin-1") as fh:
        for line in fh:
            uid, age, sex, occupation, *_ = line.rstrip("\n").split("|")
            users.append(UserInfo(int(uid), int(age), sex, occupation))
    return users


def load_from_raw(raw_dir: Path, source_url: str = "") -> MovieLensData:
    ratings = np.loadtxt(raw_dir / "u.data", dtype=np.int64)
    user_ids = np.unique(ratings[:, 0])
    movie_ids = np.unique(ratings[:, 1])
    u_idx = np.searchsorted(user_ids, ratings[:, 0])
    m_idx = np.searchsorted(movie_ids, ratings[:, 1])
    matrix = sparse.csr_matrix(
        (ratings[:, 2].astype(np.float64), (u_idx, m_idx)),
        shape=(len(user_ids), len(movie_ids)),
    )
    movies, _ = _read_movie_info(raw_dir)
    movies_by_id = {m.id: m for m in movies}
    ordered_movies = tuple(movies_by_id[int(mid)] for mid in movie_ids)
    info = {
        "source_url": source_url,
        "n_ratings": int(len(ratings)),
        "n_users": int(len(user_ids)),
        "n_movies": int(len(movie_ids)),
        "density": float(matrix.nnz / (matrix.shape[0] * matrix.shape[1])),
    }
    return MovieLensData(matrix, user_ids, movie_ids, ordered_movies,
                         tuple(_read_users(raw_dir)), info)


def load_from_artifacts(artifact_dir: Path) -> MovieLensData:
    artifact_dir = Path(artifact_dir)
    with np.load(artifact_dir / "ratings.npz") as arr:
        ratings = np.column_stack([arr["user"], arr["movie"], arr["rating"]])
    user_ids = np.unique(ratings[:, 0])
    movie_ids = np.unique(ratings[:, 1])
    u_idx = np.searchsorted(user_ids, ratings[:, 0])
    m_idx = np.searchsorted(movie_ids, ratings[:, 1])
    matrix = sparse.csr_matrix(
        (ratings[:, 2].astype(np.float64), (u_idx, m_idx)),
        shape=(len(user_ids), len(movie_ids)),
    )
    movies_raw = json.loads((artifact_dir / "movies.json").read_text(encoding="utf-8"))
    movies = tuple(
        MovieInfo(int(m["id"]), m["title"], m["year"], tuple(m["genres"]),
                  tuple(m["genre_vector"]))
        for m in movies_raw
    )
    users_raw = json.loads((artifact_dir / "users.json").read_text(encoding="utf-8"))
    users = tuple(UserInfo(int(u["id"]), int(u["age"]), u["sex"], u["occupation"])
                  for u in users_raw)
    meta = json.loads((artifact_dir / "meta.json").read_text(encoding="utf-8"))
    return MovieLensData(matrix, user_ids, movie_ids, movies, users, meta)


def build_context(data: MovieLensData, train_users: Iterable[int], seed: int) -> TrainingContext:
    train = np.asarray(list(train_users), dtype=int)
    matrix = data.matrix[train].tocsr()
    genres = np.asarray([m.genre_vector for m in data.movies], dtype=np.float64)
    years = np.asarray([m.year or 0 for m in data.movies], dtype=np.float64)
    counts = np.asarray((matrix > 0).sum(axis=0)).ravel().astype(float)
    sums = np.asarray(matrix.sum(axis=0)).ravel().astype(float)
    mean = float(matrix.data.mean()) if matrix.nnz else 3.0
    ages = np.asarray([data.users[i].age for i in train], dtype=float)
    sexes = np.asarray([data.users[i].sex for i in train], dtype="<U1")
    return TrainingContext(matrix, genres, years, mean, sums, counts,
                           data.movie_ids, data.movies, seed, ages, sexes)
