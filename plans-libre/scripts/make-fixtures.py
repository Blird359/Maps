"""Tuiles factices pour les tests hors réseau (aucune donnée réelle)."""
import math
from pathlib import Path
from PIL import Image, ImageDraw
out = Path(__file__).resolve().parent.parent / "tests/fixtures"
dem = Image.new("RGB", (512, 512))
px = dem.load()
for y in range(512):
    for x in range(512):
        h = 200 * math.sin(math.pi * x / 512) * math.sin(math.pi * y / 512)
        v = h + 32768
        px[x, y] = (int(v // 256), int(v % 256), int((v % 1) * 256))
dem.save(out / "dem.png")
for name, color in (("ign-plan", "#cfe8b8"), ("ign-photo", "#4d6b45"), ("pnoa", "#8a7a52")):
    im = Image.new("RGB", (256, 256), color)
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, 255, 255], outline="#ffffff")
    d.text((90, 120), f"MOCK {name}", fill="#ffffff")
    im.save(out / f"{name}.png")
