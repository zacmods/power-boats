"""Powerboats CurseForge logo, header banner, gallery cards, docs/lineup.png and the mod icon.

The boats are the mod's own preview renders (tools/gen.py). The background copies the
sky-to-sea gradient and wave dashes of docs/lineup.png.
Run tools/gen.py first for the previews. Font: Silkscreen (SIL Open Font License).
Usage: python3 tools/curseforge_art.py <repo dir> <previews dir> <font dir> <out dir>
"""
import random
import sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont

REPO, PREV, FONTS, OUT = sys.argv[1:5]
BOLD = f"{FONTS}/silkscreen-latin-700-normal.woff"
REG = f"{FONTS}/silkscreen-latin-400-normal.woff"

TOP = (126, 196, 232)
BOTTOM = (28, 92, 160)
WHITE = (255, 255, 255, 255)
NAVY = (14, 40, 84, 255)
SUN = (255, 214, 90, 255)


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def sea(w, h, horizon=0.42, seed=1):
    img = Image.new("RGBA", (w, h))
    d = ImageDraw.Draw(img)
    for y in range(h):
        d.line([(0, y), (w, y)], fill=lerp(TOP, BOTTOM, y / (h - 1)) + (255,))
    rng = random.Random(seed)
    y0 = int(h * horizon)
    for _ in range(int(w * h / 900)):
        y = rng.randint(y0, h - 1)
        x = rng.randint(0, w)
        depth = (y - y0) / max(1, h - y0)
        length = int(4 + 10 * depth + rng.random() * 6)
        alpha = int(40 + 110 * depth * rng.random())
        d.line([(x, y), (x + length, y)], fill=(255, 255, 255, alpha), width=2 if depth > 0.5 else 1)
    return img


def text_image(s, scale, fill, bold=True):
    font = ImageFont.truetype(BOLD if bold else REG, 8)
    l, t, r, b = font.getbbox(s)
    small = Image.new("RGBA", (r - l + 1, b - t + 1))
    ImageDraw.Draw(small).text((-l, -t), s, font=font, fill=fill)
    small.putalpha(small.getchannel("A").point(lambda a: 255 if a > 127 else 0))
    return small.resize((small.width * scale, small.height * scale), Image.NEAREST)


def text(img, cx, y, s, scale, fill, bold=True):
    t = text_image(s, scale, fill, bold)
    sh = Image.new("RGBA", t.size, NAVY)
    sh.putalpha(t.getchannel("A"))
    x = cx - t.width // 2
    img.alpha_composite(sh, (x + scale, y + scale))
    img.alpha_composite(t, (x, y))
    return t


def boat(name, height):
    im = Image.open(f"{PREV}/{name}.png").convert("RGBA")
    im = im.crop(im.getbbox())
    s = height / im.height
    return im.resize((int(im.width * s), int(im.height * s)), Image.LANCZOS)


def place(img, b, cx, bottom):
    """Boat with a soft shadow on the water."""
    sh = Image.new("RGBA", (b.width, 40), (0, 0, 0, 0))
    ImageDraw.Draw(sh).ellipse([b.width * 0.08, 6, b.width * 0.92, 34], fill=(10, 40, 90, 90))
    sh = sh.filter(ImageFilter.GaussianBlur(8))
    img.alpha_composite(sh, (cx - b.width // 2, bottom - 26))
    img.alpha_composite(b, (cx - b.width // 2, bottom - b.height))


def save(img, name):
    img.convert("RGB").save(f"{OUT}/{name}", optimize=True)
    print(name, img.size)


# ---- Logo: the runabout on open water, inside the middle 400x400 that CurseForge keeps
logo = sea(512, 512, horizon=0.3, seed=7)
rb = boat("runabout", 230)
rb = rb.resize((360, int(rb.height * 360 / rb.width)), Image.LANCZOS)
place(logo, rb, 256, 256 + rb.height // 2 + 10)
save(logo, "Logo 512.png")

# ---- Header banner: title over the fleet. 1600x560
b = sea(1600, 560, horizon=0.4, seed=3)
text(b, 800, 34, "POWERBOATS", 12, WHITE, bold=False)
text(b, 800, 150, "BY ZACMODS", 4, SUN, bold=False)
fleet = [("runabout", 190), ("hydroplane", 200), ("jet_ski", 120), ("cargo_motorboat", 210)]
xs = [250, 640, 980, 1340]
for (n, h), x in zip(fleet, xs):
    place(b, boat(n, h), x, 500)
save(b, "Banner 1 Header.png")

# ---- One card per boat. 1600x900
CARDS = [
    ("runabout", "RUNABOUT SPEEDBOAT", ["2 SEATS", "20 BLOCKS/S", "ALL-ROUNDER"]),
    ("hydroplane", "RACING HYDROPLANE", ["1 SEAT", "29 BLOCKS/S", "FASTEST"]),
    ("jet_ski", "WATER SCOOTER", ["1 SEAT", "18 BLOCKS/S", "TIGHTEST TURNS"]),
    ("cargo_motorboat", "CARGO MOTORBOAT", ["1 SEAT", "13 BLOCKS/S", "54-SLOT HOLD"]),
]
for i, (n, title, stats) in enumerate(CARDS, start=2):
    c = sea(1600, 900, horizon=0.34, seed=10 + i)
    text(c, 800, 40, title, 9, WHITE, bold=False)
    bt = boat(n, 300 if n == "jet_ski" else 470)
    place(c, bt, 800, 720)
    text(c, 800, 790, "   ".join(stats), 5, SUN, bold=False)
    save(c, f"Gallery {i - 1} {title.title()}.png")

# ---- Lineup (docs/lineup.png): all four on the water. 1600x900
L = sea(1600, 900, horizon=0.42, seed=21)
for n, h, cx, bottom in [("runabout", 330, 400, 470), ("hydroplane", 360, 1170, 430),
                         ("jet_ski", 200, 420, 820), ("cargo_motorboat", 390, 1170, 850)]:
    place(L, boat(n, h), cx, bottom)
save(L, "lineup.png")

# ---- Mod icon (shown in Mod Menu, not cropped): the runabout filling a 256 square.
I = sea(256, 256, horizon=0.3, seed=7)
rb = boat("runabout", 150)
rb = rb.resize((232, int(rb.height * 232 / rb.width)), Image.LANCZOS)
place(I, rb, 128, 128 + rb.height // 2 + 8)
save(I, "icon.png")
