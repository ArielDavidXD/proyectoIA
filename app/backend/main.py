"""FastAPI: una sola servicio para API y frontend estático."""
from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from src.data_loader import ROOT

from .schemas import RecommendOut, RecommendRequest, SimulateOut, SimulateRequest
from .state import METHODS, RuntimeState

DIST = ROOT / "app" / "frontend" / "dist"
VERSION = "1.0.0"


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.runtime = RuntimeState()
    yield


app = FastAPI(
    title="Arranque en frío · Recomendación de películas",
    description="API del experimento con MovieLens 100K (informe v3).",
    version=VERSION,
    lifespan=lifespan,
)


def runtime() -> RuntimeState:
    return app.state.runtime


@app.get("/api/health")
def health():
    state = runtime()
    return {"status": "ok", "data_loaded": True,
            "results_available": bool(state.read_results().get("available")),
            "version": VERSION}


@app.get("/api/config")
def config():
    state = runtime()
    return {
        "k_values": state.k_values,
        "seeds": state.seeds,
        "default_seed": state.default_seed,
        "n_recommendations": state.n,
        "methods": [{"key": key, "name": name, "color": color}
                    for key, (_, name, color) in METHODS.items()],
        "data": state.data_meta,
    }


@app.get("/api/movies")
def movies(q: str = Query(default="", max_length=120), limit: int = Query(default=20, ge=1, le=100)):
    state = runtime()
    query = q.strip().casefold()
    if query:
        matches = [
            (idx, info) for idx, info in enumerate(state.data.movies)
            if query in info.title.casefold() or any(query in g.replace("_", " ") for g in info.genres)
        ]
        matches.sort(key=lambda pair: -state.default_context.movie_counts[pair[0]])
    else:
        counts = state.default_context.movie_counts
        top = sorted(range(state.data.n_movies), key=lambda i: -counts[i])[:limit]
        matches = [(idx, state.data.movies[idx]) for idx in top]
    return {"items": [
        {"id": info.id, "title": info.title, "year": info.year, "genres": list(info.genres)}
        for _, info in matches[:limit]
    ]}


@app.post("/api/recommend", response_model=RecommendOut)
def recommend(payload: RecommendRequest):
    state = runtime()
    history = []
    for item in payload.history:
        idx = state.data.movie_index(item.movie_id)
        if idx < 0 or idx >= state.data.n_movies or state.data.movie_ids[idx] != item.movie_id:
            raise HTTPException(status_code=400, detail=f"Película desconocida: {item.movie_id}")
        history.append((int(idx), float(item.rating)))
    if len(history) != len(payload.history):
        raise HTTPException(status_code=400, detail="Historial no válido")
    profile = None
    if payload.profile is not None:
        profile = (payload.profile.sex, payload.profile.age)
    return state.recommend(history, n=payload.n, profile=profile)


@app.get("/api/test-users")
def test_users():
    state = runtime()
    return {"items": state.test_users, "total": len(state.test_users)}


@app.post("/api/simulate", response_model=SimulateOut)
def simulate(payload: SimulateRequest):
    state = runtime()
    try:
        return state.simulate(payload.user_id, payload.k, payload.seed)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/results")
def results():
    return runtime().read_results()


if DIST.exists():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")


@app.get("/{full_path:path}", include_in_schema=False)
def spa(full_path: str):
    if full_path.startswith("api/"):
        return JSONResponse({"detail": "No encontrado"}, status_code=404)
    if DIST.exists():
        candidate = (DIST / full_path).resolve()
        try:
            candidate.relative_to(DIST.resolve())
        except ValueError:
            raise HTTPException(status_code=404, detail="No encontrado")
        if candidate.is_file():
            return FileResponse(candidate)
        index = DIST / "index.html"
        if index.exists():
            return FileResponse(index)
    return HTMLResponse(
        "<!doctype html><html lang='es'><meta charset='utf-8'>"
        "<title>Aplicación en construcción</title>"
        "<body style='font-family:system-ui;padding:3rem;max-width:40rem'>"
        "<h1>Frontend pendiente de compilación</h1>"
        "<p>Ejecuta <code>npm run build</code> en <code>app/frontend</code>.</p>"
        "</body></html>", status_code=503)
