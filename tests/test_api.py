"""Pruebas mínimas de los endpoints."""
import pytest
from fastapi.testclient import TestClient

from app.backend.main import app


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def test_health_y_config(client):
    health = client.get("/api/health").json()
    assert health["status"] == "ok" and health["data_loaded"]
    cfg = client.get("/api/config").json()
    assert cfg["k_values"] == [1, 5, 10, 20]
    assert [m["key"] for m in cfg["methods"]] == ["popularidad", "demografico", "svd", "hibrido"]


def test_busqueda_de_peliculas(client):
    data = client.get("/api/movies?q=Toy%20Story&limit=5").json()
    assert data["items"] and "toy story" in data["items"][0]["title"].lower()


def test_recomendar_con_historial(client):
    movie = client.get("/api/movies?q=Toy%20Story").json()["items"][0]
    response = client.post("/api/recommend", json={
        "history": [{"movie_id": movie["id"], "rating": 5}], "n": 10})
    assert response.status_code == 200
    body = response.json()
    assert body["k"] == 1
    for key in ("popularidad", "svd"):
        assert len(body["methods"][key]["items"]) == 10
        assert "debug" in body["methods"][key]["items"][0]
    # Los métodos retirados no participan en el flujo activo.
    assert "contenido" not in body["methods"]
    assert "knn" not in body["methods"]
    # Sin perfil, demográfico e híbrido aparecen pero no disponibles.
    assert not body["methods"]["demografico"]["available"]
    assert body["methods"]["demografico"]["items"] == []
    assert not body["methods"]["hibrido"]["available"]
    assert "edad y sexo" in body["methods"]["hibrido"]["reason"]


def test_recomendar_con_historial_y_perfil(client):
    movie = client.get("/api/movies?q=Toy%20Story").json()["items"][0]
    body = client.post("/api/recommend", json={
        "history": [{"movie_id": movie["id"], "rating": 5}], "n": 10,
        "profile": {"age": 30, "sex": "F"}}).json()
    assert body["methods"]["demografico"]["available"]
    assert len(body["methods"]["demografico"]["items"]) == 10
    assert "why" in body["methods"]["demografico"]["items"][0]
    assert body["methods"]["hibrido"]["available"]
    assert len(body["methods"]["hibrido"]["items"]) == 10
    assert "Mezcla con α" in body["methods"]["hibrido"]["items"][0]["why"]


def test_recomendar_sin_historial(client):
    body = client.post("/api/recommend", json={"history": [], "n": 10}).json()
    assert body["methods"]["popularidad"]["available"]
    assert not body["methods"]["svd"]["available"]
    assert not body["methods"]["demografico"]["available"]
    assert not body["methods"]["hibrido"]["available"]
    assert len(body["methods"]["popularidad"]["items"]) == 10


def test_recomendar_sin_historial_con_perfil(client):
    body = client.post("/api/recommend", json={
        "history": [], "n": 10, "profile": {"age": 24, "sex": "M"}}).json()
    assert body["methods"]["demografico"]["available"]
    assert len(body["methods"]["demografico"]["items"]) == 10


def test_perfil_invalido(client):
    response = client.post("/api/recommend", json={
        "history": [], "profile": {"age": 24, "sex": "X"}})
    assert response.status_code == 422


def test_simular_usuario_real(client):
    user = client.get("/api/test-users").json()["items"][0]
    response = client.post("/api/simulate", json={
        "user_id": user["user_id"], "k": 5, "seed": 11})
    assert response.status_code == 200, response.text
    body = response.json()
    assert len(body["revealed"]) == 5
    for key in ("popularidad", "svd", "hibrido"):
        metrics = body["methods"][key]["metrics"]
        assert 0 <= metrics["ndcg10"] <= 1
        assert 0 <= metrics["recall10"] <= 1
    assert "demografico" not in body["methods"]  # fuera del protocolo H1
    assert "contenido" not in body["methods"]
    assert "knn" not in body["methods"]


def test_simular_arranque_en_frio_h1(client):
    user = client.get("/api/test-users").json()["items"][0]
    for k, expected in ((0, {"popularidad", "demografico"}),
                        (1, {"popularidad", "demografico", "svd", "hibrido"})):
        body = client.post("/api/simulate", json={
            "user_id": user["user_id"], "k": k, "seed": 11}).json()
        assert set(body["methods"]) == expected
        assert len(body["revealed"]) == k
        for method in body["methods"].values():
            assert 0 <= method["metrics"]["ndcg10"] <= 1
            assert 0 <= method["metrics"]["recall10"] <= 1


def test_resultados_vacios_o_validos(client):
    body = client.get("/api/results").json()
    assert isinstance(body["wilcoxon"], list)
    assert "fallback_rate" not in body
    if not body["available"]:
        assert body["hypotheses"]["H1"]["status"] == "Pendiente"
        assert all(not values for values in body["ndcg"].values())
    else:
        assert set(body["ndcg"]) == {"popularidad", "demografico", "svd", "hibrido"}
        assert {"H1", "H2", "H3", "H4"} <= set(body["hypotheses"])
        for entry in body["wilcoxon"]:
            assert entry["method_a"] in body["ndcg"]
            assert entry["method_b"] in body["ndcg"]
            assert 0 <= entry["p_value"] <= 1
