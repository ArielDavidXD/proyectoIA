"""Capturas de verificación escritorio/móvil con Playwright + Edge instalado.

Uso: py -3.14 scripts/screenshots.py [http://127.0.0.1:8000]
"""
from __future__ import annotations

import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8000"
OUT = Path(__file__).resolve().parents[1] / "screenshots"
OUT.mkdir(exist_ok=True)

CASES = [
    ("escritorio-inicio", "#inicio", {"width": 1440, "height": 900}),
    ("escritorio-probar", "#probar", {"width": 1440, "height": 900}),
    ("escritorio-resultados", "#resultados", {"width": 1440, "height": 900}),
    ("movil-inicio", "#inicio", {"width": 390, "height": 844}),
    ("movil-probar", "#probar", {"width": 390, "height": 844}),
    ("movil-resultados", "#resultados", {"width": 390, "height": 844}),
]


def main() -> None:
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge", headless=True)
        for name, hash_, viewport in CASES:
            page = browser.new_page(viewport=viewport, device_scale_factor=1)
            errors: list[str] = []
            page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
            page.on("pageerror", lambda exc: errors.append(str(exc)))
            page.goto(f"{BASE}/{hash_}", wait_until="networkidle", timeout=60000)
            page.wait_for_timeout(700)
            page.screenshot(path=str(OUT / f"{name}.png"), full_page=True)
            print(f"{name}: {page.title()} | errores JS: {len(errors)}")
            for error in errors[:3]:
                print("  ", error[:300])
            page.close()
        browser.close()


if __name__ == "__main__":
    main()
