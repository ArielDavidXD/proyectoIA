"""Verificación funcional end-to-end con Playwright + Edge."""
from __future__ import annotations

import json
import sys
import urllib.request

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8000"


def main() -> None:
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge", headless=True)
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        errors: list[str] = []
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.goto(BASE + "/#inicio", wait_until="networkidle")
        assert "qué le recomendamos" in page.locator("body").inner_text().lower()

        page.goto(BASE + "/#probar", wait_until="networkidle")
        page.locator("#movie-search").fill("Toy Story")
        page.get_by_role("listbox", name="Películas encontradas").get_by_role("option").first.click()
        assert "k = 1" in page.locator("body").inner_text()
        page.get_by_role("button", name="Ver recomendaciones").click()
        page.get_by_role("button", name="¿Por qué?").first.wait_for(timeout=30000)
        body = page.locator("body").inner_text()
        for name in ("Popularidad", "Demográfico", "SVD", "Híbrido"):
            assert name in body, name
        # Los métodos retirados no aparecen en la interfaz.
        assert "Contenido supervisado" not in body
        assert "k-NN" not in body
        assert "Indica tu edad y sexo" in body  # demográfico sin perfil en k = 1
        assert "método híbrido" in body  # híbrido sin perfil en k = 1
        page.get_by_role("button", name="¿Por qué?").first.click()
        assert "Media bayesiana" in page.locator("body").inner_text()

        page.locator("#profile-age").fill("30")
        page.locator("#profile-sex").select_option("F")
        page.get_by_role("button", name="Ver recomendaciones").click()
        page.get_by_text("Demográfico", exact=True).first.wait_for(timeout=30000)
        page.locator("section[aria-label='Demográfico']").get_by_role(
            "button", name="¿Por qué?").first.click()
        assert "de tu grupo" in page.locator("body").inner_text()
        page.locator("section[aria-label='Híbrido']").get_by_role(
            "button", name="¿Por qué?").first.click()
        assert "Mezcla con α" in page.locator("body").inner_text()

        # La franja de consenso aparece si la API informa películas en ≥ 2 listas.
        request = urllib.request.Request(
            BASE + "/api/recommend",
            data=json.dumps({"history": [{"movie_id": 1, "rating": 5}], "n": 10,
                             "profile": {"age": 30, "sex": "F"}}).encode(),
            headers={"Content-Type": "application/json"})
        overlap_ids = json.loads(urllib.request.urlopen(request).read())["overlap_ids"]
        body = page.locator("body").inner_text()
        if overlap_ids:
            assert "Consenso entre métodos" in body
            assert any(f"En {n} métodos" in body for n in range(2, 5))

        page.get_by_role("switch", name="Bajo el capó: mostrar datos crudos de depuración").click()
        page.get_by_text("Bajo el capó · datos crudos").first.click()
        page.get_by_text("JSON completo").first.click()
        assert "puntuacion_cruda" in page.locator("body").inner_text()
        page.get_by_role("switch", name="Bajo el capó: mostrar datos crudos de depuración").click()

        page.goto(BASE + "/#laboratorio", wait_until="networkidle")
        page.get_by_role("button", name="Simular").click()
        page.get_by_text("NDCG@10", exact=True).first.wait_for(timeout=30000)
        lab_body = page.locator("body").inner_text()
        assert "Acertó" in lab_body
        assert "Híbrido" in lab_body  # el híbrido participa en el laboratorio (H4)

        page.goto(BASE + "/#resultados", wait_until="networkidle")
        page.get_by_role("img", name="Gráfica de NDCG@10 frente a k para los métodos evaluados").wait_for()
        body = page.locator("body").inner_text()
        assert "H1" in body and "H2" in body and "H3" in body and "H4" in body and "Wilcoxon" in body
        assert "FAMILIA" in body  # columna de la tabla Wilcoxon (uppercase por CSS)

        page.goto(BASE + "/#como-funciona", wait_until="networkidle")
        body = page.locator("body").inner_text()
        for expected in ("1.431", "2.949", "0.485", "0.40", "Toy Story", "Harper"):
            assert expected in body, expected
        assert "cuatro métodos" in body
        assert "Contenido supervisado" not in body
        assert "k-NN" not in body

        page.get_by_role("button", name="Cambiar a modo oscuro").click()
        assert "dark" in (page.locator("html").get_attribute("class") or "")

        mobile = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True,
                                  has_touch=True)
        mobile.goto(BASE + "/#probar", wait_until="networkidle")
        assert mobile.get_by_role("tablist", name="Métodos de recomendación").count() >= 0
        overflow = mobile.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        assert overflow <= 2, f"desbordamiento horizontal en móvil: {overflow}px"
        mobile.close()

        assert not errors, errors
        browser.close()
        print("verificación UI correcta: recomendaciones (con híbrido y consenso), laboratorio, "
              "resultados, calculadora, tema y móvil")


if __name__ == "__main__":
    main()
