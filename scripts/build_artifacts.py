"""Genera artefactos derivados de MovieLens 100K sin copiar los archivos u.*.

Uso:
  py -3.14 scripts/build_artifacts.py --raw ml-100k/ml-100k \
      --out app/backend/artifacts/movielens100k
El dataset se descarga desde https://grouplens.org/datasets/movielens/100k/ y
no se redistribuye: solo se publican estos artefactos procesados.
"""
from __future__ import annotations

import argparse
import json
import sys
from datetime import date
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from src.data_loader import GENRES, ROOT, load_config, load_from_raw


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--raw", type=Path, default=None)
    parser.add_argument("--out", type=Path, default=None)
    parser.add_argument("--config", type=Path, default=None)
    args = parser.parse_args()
    cfg = load_config(args.config)
    raw = args.raw or ROOT / cfg["dataset"]["local_dir"]
    out = args.out or ROOT / cfg["dataset"]["artifact_dir"]
    out.mkdir(parents=True, exist_ok=True)

    data = load_from_raw(raw, cfg["dataset"]["source_url"])
    rows = np.column_stack([
        np.repeat(data.user_ids, np.diff(data.matrix.indptr)),
        data.movie_ids[data.matrix.indices].astype(np.int64),
        data.matrix.data.astype(np.int64),
    ]).astype(np.int32)
    np.savez_compressed(out / "ratings.npz", user=rows[:, 0], movie=rows[:, 1],
                        rating=rows[:, 2])
    movies = [
        {"id": m.id, "title": m.title, "year": m.year, "genres": list(m.genres),
         "genre_vector": list(m.genre_vector)}
        for m in data.movies
    ]
    (out / "movies.json").write_text(json.dumps(movies, ensure_ascii=False), encoding="utf-8")
    users = [{"id": u.id, "age": u.age, "sex": u.sex, "occupation": u.occupation}
             for u in data.users]
    (out / "users.json").write_text(json.dumps(users, ensure_ascii=False), encoding="utf-8")
    meta = {
        **data.meta,
        "processed_on": date.today().isoformat(),
        "genres": GENRES,
        "license_note": ("Artefactos derivados de MovieLens 100K (GroupLens). "
                         "Los archivos u.* originales no se redistribuyen. "
                         "Citar Harper y Konstan (2015)."),
    }
    (out / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2),
                                   encoding="utf-8")
    print(f"escrito {out}: {len(rows)} valoraciones derivadas, "
          f"{len(movies)} películas, {len(users)} usuarios")


if __name__ == "__main__":
    main()
