"""Generates data.js and img/ for the project page from the repository's own code and artifacts.

Usage: python tools/build_data.py <path to the Clothing-Labeling-Kmeans-Knn checkout>
Needs the packages in demo/backend/requirements.txt.
"""
import json, math, sys
from pathlib import Path
import numpy as np
from PIL import Image

repo, out = Path(sys.argv[1]).resolve(), Path(__file__).resolve().parents[1]
sys.path.insert(0, str(repo / "demo" / "backend"))
from app.engine import InferenceEngine, KMeans, get_colors, rgb_hex, _options

MISS = ("35535", "A miss")
e = InferenceEngine.load(warm_up=False)
COLORS, SHAPES = e.benchmarks["dataset"]["colors"], e.shapes
img_dir = out / "img"
names = [(s["id"], s["name"]) for s in e.samples] + [MISS]
garments = []
for gid, name in names:
    img, item = e.catalog_image(gid), e.catalog_item(gid)
    Image.fromarray(img).save(img_dir / f"g{gid}.png")
    best_k, _, _ = e._wcd_search(img, "first", 10)
    fits = {}
    for k in range(2, 9):
        m = KMeans(img, k, options=_options("first")); m.fit()
        n = np.bincount(m.labels, minlength=k)
        fits[k] = {"pal": [[rgb_hex(c), str(l), round(int(x) / 4800, 4)] for c, l, x in zip(m.centroids, get_colors(m.centroids), n)],
                   "px": "".join(map(str, m.labels)), "it": int(m.num_iter)}
    r = e._knn(img, 7, "manhattan")
    nb = []
    for n in r["neighbors"]:
        Image.open(e.thumbnail_path(n["image_id"])).convert("RGB").save(img_dir / f"n{n['image_id']}.webp", quality=90)
        nb.append([n["image_id"], n["label"]])
    garments.append({"id": gid, "name": name, "shape": item["gt_shape"], "colors": item["gt_colors"], "k": best_k, "fits": fits,
                     "nb": nb, "pred": r["predicted_shape"], "votes": r["votes"][0]["count"]})

items = e.catalog["items"]
cols = 37; rows = math.ceil(len(items) / cols)
sheet = Image.new("RGB", (cols * 60, rows * 80), "white")
for i in range(len(items)):
    sheet.paste(Image.fromarray(e.catalog_images[i]), (i % cols * 60, i // cols * 80))
sheet.save(img_dir / "catalog.webp", quality=82, method=6)
cat = [[SHAPES.index(i["gt_shape"]), [COLORS.index(c) for c in i["gt_colors"]], SHAPES.index(i["pred_shape"]), round(i["shape_vote"] * 7),
        [[COLORS.index(c), round(p, 4)] for c, p in zip(i["pred_colors"], i["color_percentages"])]] for i in items]
runs = e.benchmarks["knn"]["runs"]
data = {"colors": COLORS, "shapes": SHAPES, "garments": garments, "cols": cols, "rows": rows, "catalog": cat,
        "confusion": e.benchmarks["knn"]["default_confusion"]["matrix"],
        "knn": {m: [round(r["accuracy"], 2) for r in runs if r["metric"] == m] for m in ("euclidean", "manhattan", "cosine")}}
(out / "data.js").write_text("window.DATA=" + json.dumps(data, separators=(",", ":")) + ";\n", encoding="utf-8")
for g in garments: print(g["id"], g["name"], "K", g["k"], g["shape"], "->", g["pred"], g["votes"], [p[:2] for p in g["fits"][g["k"]]["pal"]])
