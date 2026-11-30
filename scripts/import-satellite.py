# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy>=2,<3", "pillow>=12,<14", "rasterio>=1.4,<1.6"]
# ///
"""Generate the offline, north-up Kim Lien crop and approximate crown centres."""
import json
import math
from pathlib import Path

import numpy as np
import rasterio
from PIL import Image, ImageFilter
from rasterio.enums import Resampling
from rasterio.transform import from_bounds
from rasterio.vrt import WarpedVRT
from rasterio.warp import transform_bounds

ROOT = Path(__file__).resolve().parents[1]
BBOX = json.loads((ROOT / "lang-sen.geo.json").read_text(encoding="utf-8"))["bbox"]
SCENE = "S2C_T48QWF_20260407T034116_L2A"
BASE = f"https://e84-earth-search-sentinel-data.s3.us-west-2.amazonaws.com/sentinel-2-c1-l2a/48/Q/WF/2026/4/{SCENE}"
CHM = "https://dataforgood-fb-data.s3.us-east-1.amazonaws.com/forests/v1/alsgedi_global_v6_float/chm/132210310.tif"
west, south, east, north = BBOX
metres = math.pi * 6371008.8 / 180
width = (east - west) * metres * math.cos(math.radians((north + south) / 2))
height = (north - south) * metres


def crop(url, size, method):
    w, h = size
    with rasterio.open(url) as src:
        l, b, r, t = transform_bounds("EPSG:4326", src.crs, *BBOX)
        if not (src.bounds.left <= l < r <= src.bounds.right and src.bounds.bottom <= b < t <= src.bounds.top):
            raise ValueError(f"Source does not cover map: {url}")
        with WarpedVRT(src, crs="EPSG:4326", transform=from_bounds(*BBOX, w, h),
                       width=w, height=h, resampling=method) as vrt:
            return vrt.read()


rgb_size = (round(width / 10), round(height / 10))
chm_size = (round(width / 1.15), round(height / 1.15))
with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_TIMEOUT="45"):
    scl = crop(f"{BASE}/SCL.tif", rgb_size, Resampling.nearest)[0]
    if not np.isin(scl, [4, 5, 6, 7]).all():
        raise ValueError(f"Cloud, shadow or invalid pixel in scene: {np.unique(scl)}")
    rgb = crop(f"{BASE}/TCI.tif", rgb_size, Resampling.bilinear).transpose(1, 2, 0)
    # L2A collection 1, processing baseline 05.12: reflectance = DN * .0001 - .1.
    red, nir = [crop(f"{BASE}/{band}.tif", rgb_size, Resampling.bilinear)[0].astype(float) - 1000
                for band in ("B04", "B08")]
    ndvi = (nir - red) / np.maximum(nir + red, 1)
    chm = crop(CHM, chm_size, Resampling.nearest)[0]

# Prefer canopy peaks. A plateau should produce crown proxies at plausible spacing,
# not one tree per pixel. Coarse NDVI is a cross-date vegetation check, not a species label.
hmap = np.clip(np.rint(chm), 0, 100).astype("uint8")
maxima = np.asarray(Image.fromarray(hmap).filter(ImageFilter.MaxFilter(5)))
rows, cols = np.nonzero((hmap >= 3) & (hmap == maxima))
grid = {}
crowns = []
for idx in np.argsort(-hmap[rows, cols].astype(int), kind="stable"):
    row, col = rows[idx], cols[idx]
    u, v = (col + .5) / chm_size[0], (row + .5) / chm_size[1]
    if ndvi[int(v * rgb_size[1]), int(u * rgb_size[0])] < .32:
        continue
    x, y = u * width, v * height
    h = int(hmap[row, col])
    radius = max(2.2, min(6, h * .33))
    gx, gy = int(x // 12), int(y // 12)
    if any((x - px)**2 + (y - py)**2 < (radius + pr)**2
           for ix in range(gx - 1, gx + 2) for iy in range(gy - 1, gy + 2)
           for px, py, pr in grid.get((ix, iy), [])):
        continue
    grid.setdefault((gx, gy), []).append((x, y, radius))
    crowns.append([round(west + u * (east - west), 7), round(north - v * (north - south), 7), h])

if not crowns or np.ptp(rgb) == 0:
    raise ValueError("Empty landscape extract")
out = ROOT / "assets"
out.mkdir(exist_ok=True)
Image.fromarray(rgb).save(out / "sentinel.png")
meta = {"bbox": BBOX, "scene": SCENE, "rgbSize": rgb_size, "chmSource": CHM, "crowns": crowns}
(out / "canopy.json").write_text(json.dumps(meta, separators=(",", ":")) + "\n", encoding="utf-8")
print(f"RGB {rgb_size}, SCL {np.unique(scl)}, {len(crowns)} candidate crowns ({min(c[2] for c in crowns)}–{max(c[2] for c in crowns)} m)")
