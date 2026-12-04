"""Estado en memoria: datos derivados, modelos precomputados y resultados."""
from __future__ import annotations

import json
import threading
from collections import Counter
from pathlib import Path
from typing import Any

import numpy as np

from src.data_loader import ROOT, build_context, load_config, load_from_artifacts
from src.metrics import evaluate
from src.models import (ContentRecommender, DemographicRecommender,
                        HybridRecommender, ItemKNN, Popularity, SVDRecommender)
from src.models.hybrid import tune_alpha
from src.split import (eligible_test_users, eligible_users, nested_reveals,
                       reveal_k, reveal_order, split_users)

METHODS = {
    "popularidad": (Popularity, "Popularidad", "#8A6D3B"),
    "contenido": (ContentRecommender, "Contenido supervisado", "#0F6E63"),
    "knn": (ItemKNN, "k-NN item-item", "#B25F3C"),
    "svd": (SVDRecommender, "SVD", "#4C5A8A"),
    "hibrido": (HybridRecommender, "Híbrido", "#0E7C86"),
    "demografico": (DemographicRecommender, "Demográfico", "#8E3B6F"),
}


def _default_params(cfg: dict) -> dict[str, dict]:
    h = cfg["hyperparameters"]
    return {
        "popularidad": {"m": 20},
        "contenido": {"C": 1.0},
        "knn": {"neighbors": 5, "m": h["knn"]["m"]},
        "svd": {"factors": 20, "regularization": 5.0,
                "random_state": h["svd"]["random_state"]},
        "demografico": {"m": 20},
    }


class RuntimeState:
    def __init__(self) -> None:
        self.config = load_config()
        protocol = self.config["protocol"]
        self.seeds = [int(s) for s in protocol["seeds"]]
        self.default_seed = int(protocol["default_seed"])
        self.k_values = [int(k) for k in protocol["k_values"]]
        self.n = int(protocol["n_recommendations"])
        artifact_dir = ROOT / self.config["dataset"]["artifact_dir"]
        if not (artifact_dir / "ratings.npz").exists():
            raise RuntimeError(
                "Faltan los artefactos derivados. Ejecuta: py -3.14 scripts/build_artifacts.py")
        self.data = load_from_artifacts(artifact_dir)
        self.results_path = ROOT / "results" / "results.json"
        self._contexts: dict[int, Any] = {}
        self._models: dict[tuple, dict[str, Any] | Any] = {}
        self._lock = threading.Lock()
        self.default_context = self._context(self.default_seed)
        self.interactive = self._fit_all(self.default_seed, max(self.k_values),
                                          content_ks=self.k_values)
        split = split_users(self.data, self.default_seed, tuple(protocol["split"]))
        eligible = eligible_test_users(self.data, split, self.default_seed, self.k_values)
        self.test_users = [
            {"user_id": int(self.data.public_user_id(int(u))),
             "n_ratings": int(self.data.matrix.getrow(int(u)).nnz), "eligible": True}
            for u in eligible
        ]
        self.data_meta = self.data.meta

    def _context(self, seed: int):
        if seed not in self._contexts:
            split = split_users(self.data, seed, tuple(self.config["protocol"]["split"]))
            self._contexts[seed] = build_context(self.data, split.train, seed)
        return self._contexts[seed]

    def _params(self, seed: int, k: int) -> dict[str, dict]:
        results = self.read_results()
        if results.get("available"):
            try:
                return results["best_params"][str(seed)][str(k)]
            except (KeyError, TypeError):
                pass
        return _default_params(self.config)

    def _fit_all(self, seed: int, k: int, content_ks: list[int] | None = None) -> dict[str, Any]:
        content_values = tuple(content_ks or [k])
        key = (seed, k, content_values)
        with self._lock:
            if key in self._models:
                return self._models[key]
            ctx = self._context(seed)
            params = self._params(seed, k)
            defaults = _default_params(self.config)
            models: dict[str, Any] = {}
            for method_key, (cls, _, _) in METHODS.items():
                if method_key == "hibrido":
                    continue  # se construye bajo demanda en _hybrid (necesita perfil)
                if method_key == "contenido":
                    by_k: dict[int, Any] = {}
                    for value in content_values:
                        model = cls()
                        model.fit(ctx, **params.get(method_key, defaults[method_key]), k=value,
                                  max_iter=self.config["hyperparameters"]["content"]["max_iter"],
                                  seed=self.config["hyperparameters"]["content"]["training_reveal_seed"])
                        by_k[value] = model
                    models["contenido"] = by_k[max(content_values)]
                    models["contenido_por_k"] = by_k
                    continue
                model = cls()
                model.fit(ctx, **params.get(method_key, defaults[method_key]))
                models[method_key] = model
            self._models[key] = models
            return models

    def _demographic(self, seed: int, k: int):
        """Modelo demográfico con los hiperparámetros ajustados para ese k."""
        key = ("demografico", seed, k)
        with self._lock:
            if key not in self._models:
                ctx = self._context(seed)
                params = self._params(seed, k)
                p = params.get("demografico") or _default_params(self.config)["demografico"]
                model = DemographicRecommender()
                model.fit(ctx, **p)
                self._models[key] = model
            return self._models[key]

    def _alpha(self, seed: int, k: int, svd, demo) -> float:
        """Ajusta el peso α del híbrido con usuarios de VALIDACIÓN (nunca prueba)."""
        protocol = self.config["protocol"]
        split = split_users(self.data, seed, tuple(protocol["split"]))
        val_users = eligible_users(self.data, split.validation, seed, self.k_values,
                                   int(protocol["min_ratings"]),
                                   int(protocol["relevant_threshold"]))
        reveals = nested_reveals(self.data, val_users, seed, [k])[k]
        profile_fn = lambda u: (self.data.users[int(u)].sex, self.data.users[int(u)].age)
        return tune_alpha(svd, demo, reveals, val_users, self.n, profile_fn=profile_fn)

    def _hybrid(self, seed: int, k: int, svd):
        """Híbrido (solo demo): SVD ya ajustado + demográfico del mismo k."""
        key = ("hibrido", seed, k, id(svd))
        with self._lock:
            if key in self._models:
                return self._models[key]
        demo = self._demographic(seed, k)
        alpha = self._alpha(seed, k, svd, demo)
        model = HybridRecommender()
        model.fit(self._context(seed), svd=svd, demo=demo, alpha=alpha)
        with self._lock:
            self._models.setdefault(key, model)
            return self._models[key]

    def read_results(self) -> dict:
        if not self.results_path.exists():
            return self.empty_results()
        try:
            payload = json.loads(self.results_path.read_text(encoding="utf-8"))
            if not payload.get("available"):
                return self.empty_results()
            # Garantiza las claves que espera el frontend.
            payload.setdefault("methods", [
                {"key": key, "name": name, "color": color}
                for key, (_, name, color) in METHODS.items()
            ])
            payload.setdefault("fallback_rate", None)
            payload.setdefault("hypotheses", {})
            for hypothesis in ("H1", "H2", "H3", "H4"):
                payload["hypotheses"].setdefault(
                    hypothesis, {"status": "Pendiente",
                                 "detail": "Pendiente de ejecutar el experimento"})
            return payload
        except (json.JSONDecodeError, OSError):
            return self.empty_results()

    def empty_results(self) -> dict:
        return {
            "available": False,
            "generated_at": None,
            "seeds": self.seeds,
            "k_values": self.k_values,
            "methods": [
                {"key": key, "name": name, "color": color}
                for key, (_, name, color) in METHODS.items()
            ],
            "ndcg": {key: {} for key in METHODS},
            "recall": {key: {} for key in METHODS},
            "wilcoxon": {},
            "hypotheses": {
                "H1": {"status": "Pendiente", "detail": "Pendiente de ejecutar el experimento"},
                "H2": {"status": "Pendiente", "detail": "Pendiente de ejecutar el experimento"},
                "H3": {"status": "Pendiente", "detail": "Pendiente de ejecutar el experimento"},
                "H4": {"status": "Pendiente", "detail": "Pendiente de ejecutar el experimento"},
            },
            "fallback_rate": None,
        }

    def _movie(self, index: int) -> dict:
        info = self.data.movies[int(index)]
        return {"id": info.id, "title": info.title, "year": info.year,
                "genres": list(info.genres)}

    def _to_output(self, recs, relevant: set[int] | None = None) -> list[dict]:
        out = []
        for rec in recs:
            item = self._movie(rec.movie_index)
            item.update({"score": float(rec.score), "debug": rec.debug})
            if relevant is not None:
                item["hit"] = rec.movie_index in relevant
            out.append(item)
        return out

    @staticmethod
    def _why(key: str, rec) -> str:
        if key == "popularidad":
            v = rec.debug.get("sustitucion", {}).get("v", 0)
            return f"Media bayesiana alta con {v:.0f} valoraciones de entrenamiento."
        if key == "contenido":
            aportes = rec.debug.get("sustitucion", {}).get("mayores_aportes", [])
            rasgo = aportes[0]["rasgo"].replace("genero_", "").replace("_", " ") if aportes else "tus gustos"
            return f"Tu perfil encaja con esta película (rasgo más influyente: {rasgo})."
        if key == "knn":
            if rec.debug.get("respaldo_usado"):
                return "Sin vecinos con usuarios en común: se usó su media bayesiana."
            vecinos = rec.debug.get("vecinos", [])
            return (f"Parecida a {len(vecinos)} películas de tu historial "
                    "según usuarios que valoraron ambas.")
        if key == "hibrido":
            s = rec.debug.get("sustitucion", {})
            return (f"Mezcla con α = {s.get('α', 0):.2f}: SVD aporta {s.get('svd_bruto', 0):.2f} "
                    f"y el grupo demográfico ({s.get('sexo', '?')} · "
                    f"{s.get('edad_min', '?')}–{s.get('edad_max', '?')} años) "
                    f"{s.get('demo_bruto', 0):.2f}.")
        if key == "demografico":
            s = rec.debug.get("sustitucion", {})
            return (f"Usuarios de entrenamiento de tu grupo ({s.get('sexo', '?')} · "
                    f"{s.get('edad_min', '?')}–{s.get('edad_max', '?')} años) "
                    f"puntúan esta película con {s.get('R_g', 0):.1f} de media "
                    f"sobre {s.get('v', 0):.0f} valoraciones.")
        return "Su puntuación encaja con los factores latentes inferidos de tu historial."

    def _method_output(self, key: str, model, history: list[tuple[int, float]],
                       relevant: set[int] | None = None, n: int | None = None,
                       profile: tuple[str, int] | None = None) -> dict:
        recs = model.recommend(history, n=n or self.n, explain=True, profile=profile)
        items = self._to_output(recs, relevant)
        for item, rec in zip(items, recs):
            item["why"] = self._why(key, rec)
        result = {
            "name": METHODS[key][1], "color": METHODS[key][2],
            "elapsed_ms": float(model.last_elapsed_ms),
            "items": items, "available": True, "reason": None,
        }
        if relevant is not None:
            hits = sum(1 for r in recs if r.movie_index in relevant)
            result["metrics"] = evaluate([r.movie_index for r in recs], relevant, self.n)
            result["n_hits"] = hits
        return result

    @staticmethod
    def _overlap(methods: dict[str, dict]) -> list[int]:
        counts = Counter(item["id"] for method in methods.values()
                         for item in method["items"])
        return [movie_id for movie_id, c in counts.items() if c >= 2]

    def recommend(self, history: list[tuple[int, float]], n: int | None = None,
                  profile: tuple[str, int] | None = None) -> dict:
        n = n or self.n
        k = len(history)
        methods: dict[str, dict] = {}
        if k == 0:
            for key, (_, name, color) in METHODS.items():
                available = key in ("popularidad", "demografico") and \
                    (key != "demografico" or profile is not None)
                if key == "demografico" and profile is None:
                    reason = "Indica tu edad y sexo para activar el método demográfico."
                elif key not in ("popularidad", "demografico"):
                    reason = "Necesitas al menos una película puntuada."
                else:
                    reason = None
                methods[key] = {"name": name, "color": color, "elapsed_ms": 0.0,
                                "items": [], "available": available, "reason": reason}
            model = self.interactive["popularidad"]
            recs = model.recommend([], n=n, explain=True)
            items = self._to_output(recs)
            for item, rec in zip(items, recs):
                item["why"] = self._why("popularidad", rec)
            methods["popularidad"].update({
                "items": items, "elapsed_ms": float(model.last_elapsed_ms)})
            if profile is not None:
                demo = self._demographic(self.default_seed, 0)
                recs = demo.recommend([], n=n, explain=True, profile=profile)
                items = self._to_output(recs)
                for item, rec in zip(items, recs):
                    item["why"] = self._why("demografico", rec)
                methods["demografico"].update({
                    "items": items, "elapsed_ms": float(demo.last_elapsed_ms)})
        else:
            nearest_k = min(self.k_values, key=lambda value: (abs(value - k), value))
            models = self.interactive if k <= max(self.k_values) else \
                self._fit_all(self.default_seed, nearest_k)
            for key in METHODS:
                if key == "hibrido":
                    if profile is None:
                        methods[key] = {
                            "name": METHODS[key][1], "color": METHODS[key][2],
                            "elapsed_ms": 0.0, "items": [], "available": False,
                            "reason": "Indica tu edad y sexo para activar el método híbrido."}
                        continue
                    hybrid = self._hybrid(self.default_seed, nearest_k, models["svd"])
                    methods[key] = self._method_output(key, hybrid, history, n=n,
                                                       profile=profile)
                    continue
                if key == "demografico":
                    if k > 1:
                        continue  # protocolo H3: el demográfico se evalúa en k = 0 y k = 1
                    if profile is None:
                        methods[key] = {
                            "name": METHODS[key][1], "color": METHODS[key][2],
                            "elapsed_ms": 0.0, "items": [], "available": False,
                            "reason": "Indica tu edad y sexo para activar el método demográfico."}
                        continue
                    demo = self._demographic(self.default_seed, k)
                    methods[key] = self._method_output(key, demo, history, n=n,
                                                       profile=profile)
                    continue
                model = models[key]
                if key == "contenido":
                    model = models["contenido_por_k"][nearest_k]
                methods[key] = self._method_output(key, model, history, n=n)
        for method in methods.values():
            for item in method["items"]:
                item["overlap"] = item["id"] in set(self._overlap(methods))
        return {"k": k, "overlap_ids": self._overlap(methods), "methods": methods}

    def _sim_models(self, seed: int, k: int) -> dict[str, Any]:
        return self._fit_all(seed, k)

    def simulate(self, user_id: int, k: int, seed: int) -> dict:
        if k != 0 and k not in self.k_values:
            raise ValueError(f"k debe estar en {self.k_values} (o ser 0 para H3)")
        if seed not in self.seeds:
            raise ValueError(f"La semilla debe estar en {self.seeds}")
        u = self.data.user_index(user_id)
        if u >= self.data.n_users or int(self.data.user_ids[u]) != user_id:
            raise ValueError("Usuario no encontrado")
        movies, ratings = self.data.ratings_of(u)
        if len(ratings) < 30:
            raise ValueError("El usuario no tiene suficientes valoraciones")
        order = reveal_order(len(ratings), seed, u)
        h_movies, h_ratings, hidden_movies, hidden_ratings = reveal_k(movies, ratings, order, k)
        relevant = set(int(m) for m in hidden_movies[hidden_ratings >= 4])
        history = list(zip(h_movies.tolist(), h_ratings.tolist()))
        # El perfil real del usuario simulado está siempre disponible: lo usan
        # demográfico (k ≤ 1) e híbrido (k ≥ 1).
        info = self.data.users[u]
        profile = (info.sex, info.age)
        method_outputs: dict[str, dict] = {}
        if k == 0:
            models = self._fit_all(seed, 1)
            method_outputs["popularidad"] = self._method_output(
                "popularidad", models["popularidad"], history, relevant)
            method_outputs["demografico"] = self._method_output(
                "demografico", self._demographic(seed, 0), history, relevant,
                profile=profile)
        else:
            models = self._sim_models(seed, k)
            for key in METHODS:
                if key == "hibrido":
                    hybrid = self._hybrid(seed, k, models["svd"])
                    method_outputs[key] = self._method_output(
                        key, hybrid, history, relevant, profile=profile)
                    continue
                if key == "demografico" and k > 1:
                    continue
                if key == "demografico":
                    method_outputs[key] = self._method_output(
                        key, self._demographic(seed, k), history, relevant,
                        profile=profile)
                    continue
                method_outputs[key] = self._method_output(
                    key, models[key], history, relevant)
        counts = Counter(item["id"] for method in method_outputs.values()
                         for item in method["items"])
        for method in method_outputs.values():
            for item in method["items"]:
                item["overlap"] = counts[item["id"]] >= 2
        revealed = [dict(self._movie(int(m)), rating=float(r))
                    for m, r in zip(h_movies, h_ratings)]
        hidden = [dict(self._movie(int(m)), rating=float(r), relevant=bool(r >= 4))
                  for m, r in zip(hidden_movies, hidden_ratings)]
        return {"user_id": user_id, "k": k, "seed": seed, "revealed": revealed,
                "hidden": hidden, "methods": method_outputs}
