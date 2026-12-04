#!/usr/bin/env python3
"""
tools/art/glade-schemes.py — схемы раскладки Полян 1–4 для художника (пакет 3).

    python3 tools/art/glade-schemes.py

Читает config/glade-layouts.json (тот же источник, что и GladeScene) и пишет в art/schemes/:
  - scheme_<glade>.png         — чистая схема 1024×1536 без текста: прикладывается к промпту в ChatGPT;
  - scheme_<glade>_legend.png  — та же схема с номерами точек и легендой справа (для владельца и проверки).

Цвета схемы (их же перечисляет промпт пакета 3):
  тёмно-зелёный — густой лес и деревья по краям;  зелёный — трава;  песочный — тропа;
  светло-бежевый — открытая площадка (бой, старт);  белые круги — пустые полянки под объекты;
  голубой — вода;  серый — камни;  фиолетово-чёрный — терновник;  коричневый — мельница и мешки;
  оранжевый — грибы;  сиреневый — кристаллы;  жёлтые точки — фонари;  янтарный — сосны со смолой.
"""

import json
import math
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
LAYOUTS = json.loads((ROOT / 'config/glade-layouts.json').read_text(encoding='utf-8'))
OUT = ROOT / 'art/schemes'
W, H = 1024, 1536
K = W / LAYOUTS['world']['w']

C = {
    'forest': (38, 66, 40), 'grass': (112, 146, 78), 'path': (222, 188, 126), 'clearing': (236, 214, 168),
    'spot': (250, 246, 232), 'water': (74, 128, 182), 'stone': (140, 140, 136), 'bramble': (52, 30, 56),
    'mill': (120, 78, 46), 'mush': (236, 130, 52), 'crystal': (196, 170, 240), 'lantern': (255, 214, 92),
    'amber': (214, 150, 40), 'flower': (238, 226, 160), 'reeds': (180, 196, 170), 'willow': (70, 104, 70),
}
SPOT_R = {'node': 40, 'guard': 70, 'barrier': 64, 'chest': 40, 'seal': 46, 'hearth': 40, 'signpost': 30, 'pact': 40, 'mill': 0}


def s(v):
    return round(v * K)


def forest_mask(draw, rnd):
    """Лес по краям: всё вне скруглённой рамки с неровным краем."""
    f = LAYOUTS['world']['forest']
    draw.rectangle((0, 0, W, H), fill=C['forest'])
    l, r, t, b, rad = (s(f[k]) for k in ('left', 'right', 'top', 'bottom', 'corner'))
    pts = []
    # обход рамки с «зубцами» крон
    def edge(x0, y0, x1, y1, n):
        for i in range(n):
            u = i / n
            x, y = x0 + (x1 - x0) * u, y0 + (y1 - y0) * u
            nx, ny = (y1 - y0), -(x1 - x0)
            ln = math.hypot(nx, ny) or 1
            j = rnd.uniform(-14, 14)
            pts.append((x + nx / ln * j, y + ny / ln * j))
    edge(l + rad, t, r - rad, t, 14)
    edge(r - rad, t, r, t + rad, 3)
    edge(r, t + rad, r, b - rad, 20)
    edge(r, b - rad, r - rad, b, 3)
    edge(r - rad, b, l + rad, b, 14)
    edge(l + rad, b, l, b - rad, 3)
    edge(l, b - rad, l, t + rad, 20)
    edge(l, t + rad, l + rad, t, 3)
    draw.polygon(pts, fill=C['grass'])


def polyline(draw, pts, width, color):
    p = [(s(x), s(y)) for x, y in pts]
    w = s(width)
    draw.line(p, fill=color, width=w, joint='curve')
    for x, y in p:
        draw.ellipse((x - w / 2, y - w / 2, x + w / 2, y + w / 2), fill=color)


def ellipse(draw, x, y, rx, ry, color, outline=None, width=1):
    draw.ellipse((s(x - rx), s(y - ry), s(x + rx), s(y + ry)), fill=color, outline=outline, width=width)


def feature(draw, f, rnd):
    k = f['kind']
    if k == 'stone_ring':
        for i in range(9):
            a = i / 9 * math.tau
            x, y = f['x'] + math.cos(a) * f['r'], f['y'] + math.sin(a) * f['r'] * 0.75
            ellipse(draw, x, y, 14, 11, C['stone'])
    elif k == 'rocks':
        for _ in range(14):
            x = f['x'] + rnd.uniform(-f['w'] / 2, f['w'] / 2)
            y = f['y'] + rnd.uniform(-f['h'] / 2, f['h'] / 2)
            ellipse(draw, x, y, rnd.uniform(22, 40), rnd.uniform(16, 28), C['stone'])
    elif k == 'meadow':
        for _ in range(26):
            a, r = rnd.uniform(0, math.tau), rnd.random() ** 0.5
            ellipse(draw, f['x'] + math.cos(a) * f['rx'] * r, f['y'] + math.sin(a) * f['ry'] * r, 5, 5, C['flower'])
    elif k == 'flowerbed':
        for _ in range(18):
            a, r = rnd.uniform(0, math.tau), rnd.random() ** 0.5
            ellipse(draw, f['x'] + math.cos(a) * f['rx'] * r, f['y'] + math.sin(a) * f['ry'] * r, 6, 6, C['flower'])
    elif k == 'lantern':
        ellipse(draw, f['x'], f['y'], 9, 9, C['lantern'], outline=(60, 40, 20), width=2)
    elif k == 'bramble_wall':
        x0, x1 = f['x'] - f['w'] / 2, f['x'] + f['w'] / 2
        g0, g1 = f['x'] - f['gap'] / 2, f['x'] + f['gap'] / 2
        for a, b in ((x0, g0), (g1, x1)):
            draw.rectangle((s(a), s(f['y'] - 40), s(b), s(f['y'])), fill=C['bramble'])
    elif k == 'mushrooms':
        for _ in range(7):
            a, r = rnd.uniform(0, math.tau), rnd.random() ** 0.5 * f['r']
            ellipse(draw, f['x'] + math.cos(a) * r, f['y'] + math.sin(a) * r * 0.7, 13, 10, C['mush'])
    elif k == 'amber_pines':
        for i in range(3):
            y = f['y'] - f['ry'] + i * f['ry']
            ellipse(draw, f['x'], y, 26, 26, C['amber'], outline=(90, 60, 20), width=3)
    elif k == 'log':
        draw.rounded_rectangle((s(f['x'] - f['w'] / 2), s(f['y'] - 14), s(f['x'] + f['w'] / 2), s(f['y'] + 14)), 12, fill=C['mill'])
    elif k == 'reeds':
        for i in range(30):
            a = i / 30 * math.tau
            ellipse(draw, f['x'] + math.cos(a) * f['rx'], f['y'] + math.sin(a) * f['ry'], 7, 7, C['reeds'])
    elif k == 'crystals':
        for _ in range(5):
            x = f['x'] + rnd.uniform(-f['r'], f['r'])
            y = f['y'] + rnd.uniform(-f['r'], f['r'])
            draw.polygon([(s(x), s(y - 22)), (s(x + 10), s(y)), (s(x), s(y + 8)), (s(x - 10), s(y))], fill=C['crystal'])
    elif k == 'willows':
        ellipse(draw, f['x'], f['y'], f['r'], f['r'], C['willow'])
    elif k == 'mill':
        draw.rectangle((s(f['x'] - f['w'] / 2), s(f['y'] - f['h']), s(f['x'] + f['w'] / 2), s(f['y'])), fill=C['mill'])
        draw.polygon([(s(f['x'] - f['w'] / 2 - 20), s(f['y'] - f['h'])), (s(f['x']), s(f['y'] - f['h'] - 90)),
                      (s(f['x'] + f['w'] / 2 + 20), s(f['y'] - f['h']))], fill=(92, 56, 34))
    elif k == 'millstream':
        draw.rectangle((s(f['x'] - f['w'] / 2), s(f['y'] - f['h'] / 2 - 120), s(f['x'] + f['w'] / 2 - 60), s(f['y'] + f['h'] / 2)), fill=C['water'])
        ellipse(draw, f['x'] - 60, f['y'] + 20, 70, 70, None, outline=C['mill'], width=s(16))
    elif k == 'sacks':
        for _ in range(4):
            ellipse(draw, f['x'] + rnd.uniform(-f['r'], f['r']), f['y'] + rnd.uniform(-f['r'] / 2, f['r'] / 2), 18, 14, (200, 176, 130))


def spots(layout):
    """Все точки интерактива: (номер, вид, x, y, подпись)."""
    out = []
    for n in layout['nodes']:
        out.append(('node', n['x'], n['y'], f"{n['label']} ({n['id']})"))
    if layout.get('pactNode'):
        n = layout['pactNode']
        out.append(('pact', n['x'], n['y'], f"{n['label']} — только после уговора"))
    g = layout['guard']
    out.append(('guard', g['x'], g['y'], f"Место боя: {g['label']}"))
    b = layout.get('barrier')
    if b:
        out.append(('barrier', b['x'], b['y'], f"Преграда ({b['badge']}): {b['id']}"))
        out.append(('chest', b['chest']['x'], b['chest']['y'], 'Тайник (сундук)'))
    hs = layout.get('hiddenSeal')
    if hs:
        out.append(('seal', hs['x'], hs['y'], 'Скрытая улика «Чужая печать» (лежит на земле)'))
    if layout.get('hearth'):
        out.append(('hearth', layout['hearth']['x'], layout['hearth']['y'], 'Очаг пекаря (дело «Погасший очаг»)'))
    if layout.get('millProp'):
        m = layout['millProp']
        out.append(('mill', m['x'], m['y'], 'Мельница — нарисована на картине, касаемая зона'))
    out.append(('signpost', layout['signpost']['x'], layout['signpost']['y'], 'Указатель «В Хижину»'))
    out.append(('start', layout['heroStart']['x'], layout['heroStart']['y'], 'Старт героя'))
    for t in layout['fgTrees']:
        out.append(('tree', t['x'], t['y'], f"Дерево переднего плана (спрайт {t['texture']})"))
    return out


def render(gid, layout):
    rnd = random.Random(gid)
    im = Image.new('RGB', (W, H), C['grass'])
    d = ImageDraw.Draw(im)
    forest_mask(d, rnd)
    for f in layout['features']:
        if f['kind'] in ('reeds',):
            feature(d, f, rnd)
    for w in layout['water']:
        ellipse(d, w['x'], w['y'], w['rx'], w['ry'], C['water'])
    for p in [layout['path'], *layout.get('branches', [])]:
        polyline(d, p['points'], p['width'], C['path'])
    for c in layout['clearings']:
        ellipse(d, c['x'], c['y'], c['rx'], c['ry'], C['clearing'])
    for f in layout['features']:
        if f['kind'] != 'reeds':
            feature(d, f, rnd)
    for kind, x, y, _ in spots(layout):
        r = SPOT_R.get(kind, 0)
        if r:
            # пустая полянка под объект: центр чуть выше точки опоры спрайта
            ellipse(d, x, y - r * 0.35, r, r * 0.7, C['spot'])
    return im


def legend(gid, layout, im):
    font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 20)
    bold = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 22)
    pane = 460
    out = Image.new('RGB', (W + pane, H), (24, 18, 14))
    out.paste(im, (0, 0))
    d = ImageDraw.Draw(out)
    d.text((W + 20, 20), f"{layout['title']}", font=bold, fill=(245, 235, 214))
    d.text((W + 20, 52), f"мир {LAYOUTS['world']['w']}×{LAYOUTS['world']['h']}, картина 1024×1536", font=font, fill=(190, 170, 140))
    y = 96
    for i, (kind, x, yy, label) in enumerate(spots(layout), 1):
        cx, cy = s(x), s(yy)
        col = (200, 40, 50) if kind == 'guard' else (30, 30, 30) if kind != 'tree' else (20, 90, 30)
        d.ellipse((cx - 15, cy - 15, cx + 15, cy + 15), fill=col, outline=(255, 255, 255), width=2)
        d.text((cx, cy), str(i), font=font, fill=(255, 255, 255), anchor='mm')
        words, line, lines = label.split(), '', []
        for wd in words:
            if d.textlength(f'{line} {wd}', font=font) > pane - 70:
                lines.append(line)
                line = wd
            else:
                line = f'{line} {wd}'.strip()
        lines.append(line)
        d.text((W + 20, y), f'{i}.', font=bold, fill=(255, 210, 120))
        for ln in lines:
            d.text((W + 60, y), ln, font=font, fill=(235, 225, 205))
            y += 26
        y += 6
    return out


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for gid, layout in LAYOUTS['glades'].items():
        im = render(gid, layout)
        im.save(OUT / f'scheme_{gid}.png', optimize=True)
        legend(gid, layout, im).save(OUT / f'scheme_{gid}_legend.png', optimize=True)
        print(f'  ✓ {gid}: art/schemes/scheme_{gid}.png, scheme_{gid}_legend.png')


if __name__ == '__main__':
    main()
