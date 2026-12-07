"""Bucle principal: ajuste por validación, evaluación por semilla y resultados.

Versión definitiva con cuatro métodos: popularidad, demográfico, SVD e híbrido.
Contenido supervisado y k-NN item-item se evaluaron en la versión anterior
(ver results/historico/) y quedaron fuera del flujo experimental.

Uso: py -3.14 -m src.experiment [--config config.yaml] [--out results/results.json]
"""
from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
from scipy.stats import wilcoxon

from .data_loader import (ROOT, build_context, load_config, load_from_artifacts,
                          load_from_raw)
from .metrics import evaluate
from .models import (DemographicRecommender, HybridRecommender, Popularity,
                     SVDRecommender)
from .models.hybrid import tune_alpha
from .split import (eligible_test_users, eligible_users, nested_reveals, split_users)

METHOD_KEYS = ("popularidad", "svd")
ALL_KEYS = ("popularidad", "demografico", "svd", "hibrido")


def make_models() -> dict[str, Any]:
    return {
        "popularidad": Popularity(), "demografico": DemographicRecommender(),
        "svd": SVDRecommender(), "hibrido": HybridRecommender(),
    }


def _mean_ndcg(model, reveals: dict[int, tuple], users: np.ndarray, n: int,
               profile_fn=None) -> float:
    scores = []
    for u in users:
        h_movies, h_ratings, hidden_movies, hidden_ratings = reveals[int(u)]
        relevant = hidden_movies[hidden_ratings >= 4]
        history = list(zip(h_movies.tolist(), h_ratings.tolist()))
        kwargs = {"profile": profile_fn(int(u))} if profile_fn else {}
        recs = model.recommend(history, n=n, **kwargs)
        scores.append(evaluate([r.movie_index for r in recs], relevant, n)["ndcg10"])
    return float(np.mean(scores)) if scores else 0.0


def _evaluate_users(model, reveals: dict[int, tuple], users: np.ndarray,
                    relevant_threshold: int, n: int, profile_fn=None) -> list[dict]:
    rows = []
    for u in users:
        h_movies, h_ratings, hidden_movies, hidden_ratings = reveals[int(u)]
        relevant = hidden_movies[hidden_ratings >= relevant_threshold]
        history = list(zip(h_movies.tolist(), h_ratings.tolist()))
        kwargs = {"profile": profile_fn(int(u))} if profile_fn else {}
        recs = model.recommend(history, n=n, **kwargs)
        rows.append(evaluate([r.movie_index for r in recs], relevant, n))
    return rows


def tune_hyperparameters(ctx, val_reveals, val_users, k, cfg, seed) -> dict[str, dict]:
    """Ajuste exclusivamente con usuarios de validación (informe §3.5.1)."""
    best: dict[str, dict] = {}
    h = cfg["hyperparameters"]
    n = cfg["protocol"]["n_recommendations"]

    pop = Popularity()
    pop_scores = []
    for m in h["popularity"]["m"]:
        pop.fit(ctx, m=m)
        pop_scores.append(_mean_ndcg(pop, val_reveals[k], val_users, n))
    best["popularidad"] = {"m": h["popularity"]["m"][int(np.argmax(pop_scores))]}

    svd = SVDRecommender()
    svd_scores = []
    for f in h["svd"]["factors"]:
        for lam in h["svd"]["regularization"]:
            svd.fit(ctx, factors=f, regularization=lam,
                    random_state=h["svd"]["random_state"])
            svd_scores.append(_mean_ndcg(svd, val_reveals[k], val_users, n))
    idx = int(np.argmax(svd_scores))
    f_list, lam_list = h["svd"]["factors"], h["svd"]["regularization"]
    best["svd"] = {"factors": f_list[idx // len(lam_list)],
                   "regularization": lam_list[idx % len(lam_list)],
                   "random_state": h["svd"]["random_state"]}
    return best


def tune_demo(ctx, val_reveals, val_users, k, cfg, data) -> dict[str, dict]:
    """Ajusta popularidad y demográfico en los k de la hipótesis H1 (0 y 1)."""
    h = cfg["hyperparameters"]
    n = cfg["protocol"]["n_recommendations"]
    best: dict[str, dict] = {}

    pop = Popularity()
    pop_scores = []
    for m in h["popularity"]["m"]:
        pop.fit(ctx, m=m)
        pop_scores.append(_mean_ndcg(pop, val_reveals[k], val_users, n))
    best["popularidad"] = {"m": h["popularity"]["m"][int(np.argmax(pop_scores))]}

    demo = DemographicRecommender()
    demo_scores = []
    profile_fn = lambda u: (data.users[int(u)].sex, data.users[int(u)].age)
    for m in h["demographic"]["m"]:
        demo.fit(ctx, m=m)
        demo_scores.append(_mean_ndcg(demo, val_reveals[k], val_users, n,
                                      profile_fn=profile_fn))
    best["demografico"] = {"m": h["demographic"]["m"][int(np.argmax(demo_scores))]}
    return best


def _fit_method(key: str, ctx, params: dict) -> Any:
    model = make_models()[key]
    model.fit(ctx, **params)
    return model


def _hypotheses(ndcg: dict, k_values: list[int], demo_ks: list[int]) -> dict[str, dict]:
    def mean(key: str, k: int) -> float:
        return float(ndcg[key].get(str(k), {}).get("mean", 0.0))

    def verdict(confirmed: bool, detail: str, por_k: list[dict]) -> dict:
        suffix = "" if confirmed else " (criterio estricto: debe cumplirse en todos los k)"
        return {"status": "Confirmada" if confirmed else "Rechazada",
                "detail": detail + suffix, "por_k": por_k}

    def check_h1(ks: list[int]) -> dict:
        """H1: la información demográfica mejora las recomendaciones con poco
        o ningún historial (demográfico ≥ popularidad en k = 0 y k = 1)."""
        details = []
        for k in ks:
            demo, pop = mean("demografico", k), mean("popularidad", k)
            details.append({"k": k, "cumple": bool(demo >= pop),
                            "demografico": demo,
                            "popularidad": pop})
        confirmed = all(d["cumple"] for d in details)
        detail = "; ".join(
            f"k={d['k']}: {'cumple' if d['cumple'] else 'no cumple'} "
            f"(demográfico {d['demografico']:.3f} vs popularidad {d['popularidad']:.3f})"
            for d in details)
        return verdict(confirmed, detail, details)

    def check_h2(ks: list[int]) -> dict:
        """H2: SVD mejora la calidad conforme crece k y supera a la popularidad
        en todos los k ≥ 5."""
        details = []
        for k in ks:
            svd, pop = mean("svd", k), mean("popularidad", k)
            details.append({"k": k, "cumple": bool(svd >= pop),
                            "svd": svd, "popularidad": pop})
        k_min = min(k for k in k_values if k >= 1)
        k_max = max(ks)
        crece = mean("svd", k_max) >= mean("svd", k_min)
        confirmed = all(d["cumple"] for d in details) and crece
        detail = "; ".join(
            f"k={d['k']}: {'cumple' if d['cumple'] else 'no cumple'} "
            f"(SVD {d['svd']:.3f} vs popularidad {d['popularidad']:.3f})"
            for d in details)
        detail += (f"; SVD crece de k={k_min} a k={k_max}: "
                   f"{mean('svd', k_min):.3f} → {mean('svd', k_max):.3f}"
                   f"{' (cumple)' if crece else ' (no cumple)'}")
        return verdict(confirmed, detail, details)

    def check_h3(ks: list[int]) -> dict:
        """H3: el híbrido supera a SVD al incorporar información demográfica."""
        details = []
        for k in ks:
            hib, svd = mean("hibrido", k), mean("svd", k)
            details.append({"k": k, "cumple": bool(hib >= svd),
                            "hibrido": hib, "svd": svd})
        confirmed = all(d["cumple"] for d in details)
        detail = "; ".join(
            f"k={d['k']}: {'cumple' if d['cumple'] else 'no cumple'} "
            f"(híbrido {d['hibrido']:.3f} vs SVD {d['svd']:.3f})"
            for d in details)
        return verdict(confirmed, detail, details)

    def check_h4(ks: list[int]) -> dict:
        """H4: el híbrido es competitivo en todos los escenarios: alcanza o
        supera al mejor de sus componentes (SVD o demográfico) en todos los k."""
        details = []
        for k in ks:
            hib = mean("hibrido", k)
            mejor = max(mean("svd", k), mean("demografico", k))
            details.append({"k": k, "cumple": bool(hib >= mejor),
                            "hibrido": hib,
                            "mejor_componente": mejor})
        confirmed = all(d["cumple"] for d in details)
        detail = "; ".join(
            f"k={d['k']}: {'cumple' if d['cumple'] else 'no cumple'} "
            f"(híbrido {d['hibrido']:.3f} vs mejor componente {d['mejor_componente']:.3f})"
            for d in details)
        return verdict(confirmed, detail, details)

    return {
        "H1": check_h1(demo_ks),
        "H2": check_h2([k for k in k_values if k >= 5]),
        "H3": check_h3(k_values),
        "H4": check_h4(k_values),
    }


def _wilcoxon_pair(per_user: dict, k: int, a: str, b: str, alpha: float,
                   familia: str) -> dict:
    """Wilcoxon pareado por usuario entre dos métodos en un k."""
    x = np.asarray(per_user[a][str(k)])
    y = np.asarray(per_user[b][str(k)])
    if len(x) and np.any(x != y):
        p = float(wilcoxon(x, y, zero_method="wilcox", alternative="two-sided").pvalue)
    else:
        p = 1.0
    return {"k": k, "familia": familia, "method_a": a, "method_b": b,
            "p_value": p, "alpha": alpha, "n": int(len(x))}


def _wilcoxon_comparisons(per_user: dict, k_values: list[int], demo_ks: list[int],
                          alpha: float) -> list[dict]:
    """Cuatro familias de comparación (Bonferroni: α = 0,05/4 = 0,0125).

    H1: demográfico vs popularidad en k = 0 y k = 1.
    H2: SVD vs popularidad en k = 1, 5, 10, 20.
    H3: híbrido vs SVD en k = 1, 5, 10, 20.
    H4: híbrido vs demográfico en k = 1 (único k con ambos disponibles).
    """
    comparisons: list[dict] = []
    for k in demo_ks:
        comparisons.append(
            _wilcoxon_pair(per_user, k, "demografico", "popularidad", alpha, "H1"))
    for k in k_values:
        comparisons.append(
            _wilcoxon_pair(per_user, k, "svd", "popularidad", alpha, "H2"))
    for k in k_values:
        comparisons.append(
            _wilcoxon_pair(per_user, k, "hibrido", "svd", alpha, "H3"))
    if 1 in demo_ks:
        comparisons.append(
            _wilcoxon_pair(per_user, 1, "hibrido", "demografico", alpha, "H4"))
    return comparisons


def run_experiment(config_path: Path | None = None, out_path: Path | None = None) -> dict:
    cfg = load_config(config_path)
    protocol = cfg["protocol"]
    seeds = [int(s) for s in protocol["seeds"]]
    k_values = [int(k) for k in protocol["k_values"]]
    n = int(protocol["n_recommendations"])
    artifact_dir = ROOT / cfg["dataset"]["artifact_dir"]
    data = load_from_artifacts(artifact_dir) if (artifact_dir / "ratings.npz").exists() else \
        load_from_raw(ROOT / cfg["dataset"]["local_dir"], cfg["dataset"]["source_url"])

    per_seed: list[dict] = []
    best_params_all: dict[str, dict] = {}
    demo_ks = [int(k) for k in cfg["hyperparameters"]["demographic"]["ks"]]
    all_ks = sorted(set(k_values) | set(demo_ks))
    per_user: dict[str, dict[str, list[float]]] = {
        key: {str(k): [] for k in all_ks} for key in ALL_KEYS
    }
    threshold = int(protocol["relevant_threshold"])

    for seed in seeds:
        split = split_users(data, seed, tuple(protocol["split"]))
        ctx = build_context(data, split.train, seed)
        test_users = eligible_test_users(
            data, split, seed, k_values, int(protocol["min_ratings"]),
            int(protocol["relevant_threshold"]))
        # La validación son usuarios distintos de prueba y de entrenamiento.
        val_users = eligible_users(data, split.validation, seed, k_values,
                                   int(protocol["min_ratings"]),
                                   int(protocol["relevant_threshold"]))
        val_reveals = nested_reveals(data, val_users, seed, all_ks)
        reveals = nested_reveals(data, test_users, seed, all_ks)
        best_params_all[str(seed)] = {}
        seed_summary: dict[str, dict[str, dict[str, float]]] = {key: {} for key in ALL_KEYS}
        # Perfil real de cada usuario: lo usan demográfico e híbrido (H1, H3 y H4).
        demo_profile = lambda u: (data.users[int(u)].sex, data.users[int(u)].age)
        demo_best_0 = tune_demo(ctx, val_reveals, val_users, 0, cfg, data)
        demo_best_1 = tune_demo(ctx, val_reveals, val_users, 1, cfg, data) if 1 in demo_ks else None
        for k in k_values:
            best_params = tune_hyperparameters(ctx, val_reveals, val_users, k, cfg, seed)
            if k == 1 and demo_best_1:
                best_params["demografico"] = demo_best_1["demografico"]
            best_params_all[str(seed)][str(k)] = best_params
            svd_model = None
            for key in METHOD_KEYS:
                model = _fit_method(key, ctx, best_params[key])
                if key == "svd":
                    svd_model = model
                rows = _evaluate_users(model, reveals[k], test_users, threshold, n)
                seed_summary[key][str(k)] = {
                    "ndcg10": float(np.mean([r["ndcg10"] for r in rows])) if rows else 0.0,
                    "recall10": float(np.mean([r["recall10"] for r in rows])) if rows else 0.0,
                }
                per_user[key][str(k)].extend([r["ndcg10"] for r in rows])
            # Híbrido (H3/H4): α ajustado con validación; nunca con usuarios de prueba.
            demo = DemographicRecommender()
            # Para k ≥ 2 no hay m demográfico ajustado (solo se ajusta en k = 0 y k = 1):
            # se usa el mismo respaldo m = 20 que la API en la demo.
            demo.fit(ctx, **best_params.get("demografico") or {"m": 20.0})
            alpha = tune_alpha(svd_model, demo, val_reveals[k], val_users, n,
                               profile_fn=demo_profile)
            hybrid = HybridRecommender()
            hybrid.fit(ctx, svd=svd_model, demo=demo, alpha=alpha)
            rows = _evaluate_users(hybrid, reveals[k], test_users, threshold, n,
                                   profile_fn=demo_profile)
            seed_summary["hibrido"][str(k)] = {
                "ndcg10": float(np.mean([r["ndcg10"] for r in rows])) if rows else 0.0,
                "recall10": float(np.mean([r["recall10"] for r in rows])) if rows else 0.0,
            }
            per_user["hibrido"][str(k)].extend([r["ndcg10"] for r in rows])
            best_params_all[str(seed)][str(k)]["hibrido"] = {"alpha": alpha}
        # Extensión demográfica (H1): k = 0 y k = 1.
        best_params_all[str(seed)]["0"] = demo_best_0
        for key, model in (("popularidad", _fit_method("popularidad", ctx,
                                                       demo_best_0["popularidad"])),
                           ("demografico", _fit_method("demografico", ctx,
                                                       demo_best_0["demografico"]))):
            rows = _evaluate_users(model, reveals[0], test_users, threshold, n,
                                   profile_fn=demo_profile if key == "demografico" else None)
            seed_summary[key]["0"] = {
                "ndcg10": float(np.mean([r["ndcg10"] for r in rows])) if rows else 0.0,
                "recall10": float(np.mean([r["recall10"] for r in rows])) if rows else 0.0,
            }
            per_user[key]["0"].extend([r["ndcg10"] for r in rows])
        if 1 in demo_ks:
            best_params_all[str(seed)]["1"]["demografico"] = demo_best_1["demografico"]
            model = _fit_method("demografico", ctx, demo_best_1["demografico"])
            rows = _evaluate_users(model, reveals[1], test_users, threshold, n,
                                   profile_fn=demo_profile)
            seed_summary["demografico"]["1"] = {
                "ndcg10": float(np.mean([r["ndcg10"] for r in rows])) if rows else 0.0,
                "recall10": float(np.mean([r["recall10"] for r in rows])) if rows else 0.0,
            }
            per_user["demografico"]["1"].extend([r["ndcg10"] for r in rows])
        per_seed.append({"seed": seed, "n_test_users": int(len(test_users)),
                         "metrics": seed_summary})
        print(f"semilla {seed}: {len(test_users)} usuarios de prueba evaluados")

    def aggregate(metric: str) -> dict:
        return {
            key: {
                str(k): {
                    "mean": float(np.mean([s["metrics"][key][str(k)][metric]
                                           for s in per_seed
                                           if str(k) in s["metrics"][key]])),
                    "std": float(np.std([s["metrics"][key][str(k)][metric]
                                         for s in per_seed
                                         if str(k) in s["metrics"][key]], ddof=1))
                    if len([s for s in per_seed if str(k) in s["metrics"][key]]) > 1 else 0.0,
                    "n": int(sum(s["n_test_users"] for s in per_seed)),
                }
                for k in all_ks
                if any(str(k) in s["metrics"][key] for s in per_seed)
            }
            for key in ALL_KEYS
        }

    ndcg = aggregate("ndcg10")
    recall = aggregate("recall10")
    wilcox = _wilcoxon_comparisons(per_user, k_values, demo_ks,
                                   float(protocol["wilcoxon_alpha"]))

    result = {
        "available": True,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "seeds": seeds,
        "k_values": k_values,
        "methods": [
            {"key": key, "name": make_models()[key].name, "color": make_models()[key].color}
            for key in ALL_KEYS
        ],
        "ndcg": ndcg,
        "recall": recall,
        "wilcoxon": wilcox,
        "hypotheses": _hypotheses(ndcg, k_values, demo_ks),
        "best_params": best_params_all,
        "per_seed": per_seed,
        "data_meta": data.meta,
    }
    out = out_path or ROOT / "results" / "results.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"resultados guardados en {out}")
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", type=Path, default=None)
    parser.add_argument("--out", type=Path, default=None)
    args = parser.parse_args()
    run_experiment(args.config, args.out)
