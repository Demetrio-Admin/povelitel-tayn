#!/usr/bin/env python3
"""
tools/art/draw-locks.py — дорисовка картинок замков на тропах (дизайн v3.4, 9.6) из готовых спрайтов
основной игры: ядовитая лужа, погасший и зажжённый фонарь, гнездо на уступе, ключ на сухой ветке.
Результат — public/assets/v2/world/world_*.webp; масштаб и основание проставляет tools/art/world-scale.py.
Запуск: python3 tools/art/draw-locks.py && python3 tools/art/world-scale.py
"""
import math, random
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance, ImageChops

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'public/assets/sprites'
OUT = ROOT / 'public/assets/v2/world'


def save(im, name):
    OUT.mkdir(parents=True, exist_ok=True)
    im.save(OUT / f'{name}.webp', 'WEBP', quality=88, method=6)
    print(f'  ✓ {name}.webp {im.size[0]}×{im.size[1]}')


def poison_puddle():
    """Лужа из water_patch_01: болотно-зелёная вода, пузыри и пена по кромке."""
    base = Image.open(SRC / 'water_patch_01.webp').convert('RGBA')
    w, h = base.size
    r, g, b, a = base.split()
    lum = Image.merge('RGB', (r, g, b)).convert('L')
    green = Image.merge('RGB', (lum.point(lambda v: int(v * 0.30 + 22)), lum.point(lambda v: int(v * 0.50 + 34)), lum.point(lambda v: int(v * 0.20 + 16))))
    im = Image.merge('RGBA', (*green.split(), a))
    d = ImageDraw.Draw(im)
    rnd = random.Random(7)
    for _ in range(26):
        t = rnd.uniform(0, 2 * math.pi)
        k = rnd.uniform(0.15, 0.78)
        x = w / 2 + math.cos(t) * w * 0.42 * k
        y = h / 2 + math.sin(t) * h * 0.36 * k
        rr = rnd.uniform(3, 8)
        d.ellipse([x - rr, y - rr, x + rr, y + rr], outline=(150, 200, 80, 220), width=2, fill=(90, 140, 50, 110))
        d.ellipse([x - rr * 0.35, y - rr * 0.6, x, y - rr * 0.2], fill=(220, 240, 170, 170))
    rim = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(rim).ellipse([6, 6, w - 6, h - 6], outline=(110, 150, 60, 150), width=5)
    rim = rim.filter(ImageFilter.GaussianBlur(2))
    im = Image.alpha_composite(im, Image.merge('RGBA', (*rim.split()[:3], ImageChops.multiply(rim.split()[3], a))))
    save(im, 'world_poison_puddle')


def lanterns():
    """Фонарь lantern_01: погасший (стекло тёмное, ореола нет) и зажжённый (как есть, чуть теплее)."""
    src = Image.open(SRC / 'lantern_01.webp').convert('RGBA')
    save(src, 'world_lantern_lit')
    w, h = src.size
    px = src.load()
    out = Image.new('RGBA', (w, h))
    po = out.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            warm = r > 150 and g > 90 and b < 120 and r - b > 90
            if warm:
                if a < 230:  # ореол вокруг стекла
                    po[x, y] = (0, 0, 0, 0)
                    continue
                v = (r + g + b) // 9
                po[x, y] = (v + 18, v + 20, v + 30, a)
            elif a < 110 and r > 120:  # край ореола
                po[x, y] = (0, 0, 0, 0)
            else:
                po[x, y] = (int(r * 0.82), int(g * 0.82), int(b * 0.9), a)
    save(out, 'world_lantern_dark')


def nest_ledge():
    """Высокий уступ: валун heavy_boulder_01, сверху гнездо с блестящим яйцом."""
    rock = Image.open(SRC / 'heavy_boulder_01.webp').convert('RGBA')
    w, h = rock.size
    top = rock.getbbox()[1]
    H = h + 70
    im = Image.new('RGBA', (w, H), (0, 0, 0, 0))
    im.alpha_composite(rock, (0, H - h))
    d = ImageDraw.Draw(im)
    cx, cy = w // 2 + 6, H - h + top + 22
    rnd = random.Random(3)
    d.ellipse([cx - 58, cy - 20, cx + 58, cy + 26], fill=(92, 62, 36, 255), outline=(52, 33, 18, 255), width=3)
    for _ in range(60):
        a = rnd.uniform(0, math.pi)
        x0 = cx + math.cos(a) * rnd.uniform(30, 60)
        y0 = cy + math.sin(a) * rnd.uniform(4, 20)
        d.line([x0, y0, x0 + rnd.uniform(-26, 26), y0 + rnd.uniform(-8, 8)], fill=rnd.choice([(140, 98, 56, 255), (112, 78, 44, 255), (168, 124, 72, 255)]), width=3)
    d.ellipse([cx - 40, cy - 16, cx + 40, cy + 6], fill=(58, 38, 22, 255))
    d.ellipse([cx - 14, cy - 40, cx + 14, cy - 2], fill=(236, 230, 210, 255), outline=(150, 140, 120, 255), width=2)
    d.ellipse([cx - 7, cy - 33, cx, cy - 22], fill=(255, 255, 250, 255))
    glow = Image.new('RGBA', im.size, (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse([cx - 30, cy - 56, cx + 30, cy + 10], fill=(255, 226, 150, 90))
    im = Image.alpha_composite(glow.filter(ImageFilter.GaussianBlur(10)), im)
    save(im, 'world_nest_ledge')


def key_tree():
    """Сухое дерево dead_tree_grey_01 с золотым ключом на ленте на высокой ветке."""
    tree = Image.open(SRC / 'dead_tree_grey_01.webp').convert('RGBA')
    w, h = tree.size
    im = tree.copy()
    d = ImageDraw.Draw(im)
    kx, ky = int(w * 0.70), int(h * 0.30)
    d.line([kx, ky - 26, kx, ky], fill=(170, 40, 40, 255), width=3)
    gold, dark = (240, 196, 72, 255), (120, 82, 20, 255)
    d.ellipse([kx - 12, ky, kx + 12, ky + 24], outline=dark, width=7)
    d.ellipse([kx - 12, ky, kx + 12, ky + 24], outline=gold, width=4)
    d.rectangle([kx - 3, ky + 22, kx + 3, ky + 62], fill=dark)
    d.rectangle([kx - 2, ky + 22, kx + 2, ky + 62], fill=gold)
    for yy in (50, 58):
        d.rectangle([kx + 2, ky + yy - 2, kx + 12, ky + yy + 3], fill=dark)
        d.rectangle([kx + 2, ky + yy - 1, kx + 11, ky + yy + 2], fill=gold)
    glow = Image.new('RGBA', im.size, (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse([kx - 30, ky - 10, kx + 30, ky + 76], fill=(255, 220, 120, 110))
    im = Image.alpha_composite(glow.filter(ImageFilter.GaussianBlur(9)), im)
    save(im, 'world_key_tree')


if __name__ == '__main__':
    poison_puddle()
    lanterns()
    nest_ledge()
    key_tree()
