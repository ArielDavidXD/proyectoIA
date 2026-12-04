"""Contratos JSON de la API (el frontend consume exactamente estos nombres)."""
from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


class HistoryItem(BaseModel):
    movie_id: int
    rating: float = Field(ge=1, le=5)


class UserProfile(BaseModel):
    age: int = Field(ge=1, le=120)
    sex: Literal["M", "F"]


class RecommendRequest(BaseModel):
    history: list[HistoryItem] = Field(default_factory=list)
    n: int = 10
    profile: UserProfile | None = None


class SimulateRequest(BaseModel):
    user_id: int
    k: int
    seed: int


class MovieOut(BaseModel):
    id: int
    title: str
    year: int | None
    genres: list[str]


class MethodOut(BaseModel):
    name: str
    color: str
    elapsed_ms: float
    items: list[dict[str, Any]]
    available: bool = True
    reason: str | None = None
    metrics: dict[str, float] | None = None


class RecommendOut(BaseModel):
    k: int
    overlap_ids: list[int]
    methods: dict[str, MethodOut]


class SimulateOut(BaseModel):
    user_id: int
    k: int
    seed: int
    revealed: list[dict[str, Any]]
    hidden: list[dict[str, Any]]
    methods: dict[str, MethodOut]
