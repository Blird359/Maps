"""Génère les icônes et les écrans de lancement iOS (dessin original)."""
from pathlib import Path
from PIL import Image, ImageDraw

pub = Path(__file__).resolve().parent.parent / "public"
(pub / "icons").mkdir(parents=True, exist_ok=True)
(pub / "splash").mkdir(exist_ok=True)

def icon(size, pad=0.0):
    S = 1024
    im = Image.new("RGB", (S, S), "#dff0d8")
    d = ImageDraw.Draw(im)
    d.polygon([(0, 640), (420, 520), (1024, 760), (1024, 1024), (0, 1024)], fill="#a9d4f5")
    d.line([(-40, 330), (360, 420), (700, 180), (1070, 240)], fill="#ffffff", width=110, joint="curve")
    d.line([(300, 1060), (430, 640), (420, 420), (560, -40)], fill="#ffd45c", width=90, joint="curve")
    cx, cy, r = 610, 420, 170
    d.polygon([(cx - 130, cy + 105), (cx + 130, cy + 105), (cx, cy + 330)], fill="#1667d9")
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill="#1667d9")
    d.ellipse([cx - 68, cy - 68, cx + 68, cy + 68], fill="#ffffff")
    if pad:
        inner = int(S * (1 - 2 * pad))
        canvas = Image.new("RGB", (S, S), "#dff0d8")
        canvas.paste(im.resize((inner, inner), Image.LANCZOS), ((S - inner) // 2,) * 2)
        im = canvas
    return im.resize((size, size), Image.LANCZOS)

icon(192).save(pub / "icons/icon-192.png")
icon(512).save(pub / "icons/icon-512.png")
icon(512, 0.1).save(pub / "icons/maskable-512.png")
icon(180).save(pub / "icons/apple-touch-icon.png")
icon(64).save(pub / "icons/favicon.png")

# (largeur CSS, hauteur CSS, densité)
DEVICES = [(375, 667, 2), (414, 896, 2), (375, 812, 3), (414, 896, 3), (390, 844, 3), (428, 926, 3),
           (393, 852, 3), (430, 932, 3), (402, 874, 3), (440, 956, 3), (420, 912, 3),
           (768, 1024, 2), (810, 1080, 2), (820, 1180, 2), (834, 1194, 2), (1024, 1366, 2)]
links = []
for w, h, r in DEVICES:
    for scheme, bg in (("light", "#f5f4f0"), ("dark", "#14171c")):
        im = Image.new("RGB", (w * r, h * r), bg)
        logo = icon(112 * r)
        mask = Image.new("L", logo.size, 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, *logo.size], 26 * r, fill=255)
        im.paste(logo, ((w * r - logo.width) // 2, (h * r - logo.height) // 2), mask)
        name = f"splash/{w}x{h}@{r}-{scheme}.png"
        im.save(pub / name, optimize=True)
        links.append(f'<link rel="apple-touch-startup-image" href="./{name}" media="(prefers-color-scheme: {scheme}) '
                     f'and (device-width: {w}px) and (device-height: {h}px) and (-webkit-device-pixel-ratio: {r}) '
                     f'and (orientation: portrait)" />')

index = pub.parent / "index.html"
html = index.read_text()
a, b = "<!-- splash:start -->", "<!-- splash:end -->"
index.write_text(html[: html.index(a) + len(a)] + "\n    " + "\n    ".join(links) + "\n    " + html[html.index(b):])
