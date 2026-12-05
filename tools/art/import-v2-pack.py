#!/usr/bin/env python3
"""
tools/art/import-v2-pack.py — импорт пакета картинок v2 из art/inbox/<pack>/ в игру.

    python3 tools/art/import-v2-pack.py p1            # обработать и записать
    python3 tools/art/import-v2-pack.py p1 --check    # только проверить, что WebP и манифест совпадают с исходниками

Правила для каждого ключа заданы в tools/art/v2-pack-specs.json:
  - "bg":     фон 2:3 обрезается по центру до 9:16 (сдвиг cropX: -1..1) и сжимается до 720×1280;
  - "world":  цельная картина поляны 2:3 без обрезки: текстура texW×(texW·1.5), в мире — config/glade-layouts.json world.w×h;
  - "sprite": обрезка по непрозрачной области с полем, высота sourceH, displayH в мире;
  - "portrait": квадрат вокруг непрозрачной области (по центру, без искажений), сторона size;
  - "group":  несколько поз одного персонажа в общем масштабе и общем кадре, ноги в одной точке
              (смена позы не меняет рост и не сдвигает персонажа).
Результат: public/assets/v2/<folder>/<key>.webp и запись ключа в config/assets.manifest.json
(status "ready", sourceW/H, displayW/H, art "<pack>"). Исходные PNG не меняются.
"""

import hashlib
import json
import sys
from pathlib import Path

from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = ROOT / 'config/assets.manifest.json'
SPECS = ROOT / 'tools/art/v2-pack-specs.json'
ALPHA_CUT = 24
WEBP_Q = {'bg': 76, 'world': 78, 'sprite': 88, 'portrait': 86}
GLADE_LAYOUTS = ROOT / 'config/glade-layouts.json'


def dump_manifest(manifest):
    """Отступ 2, кириллица без экранирования — как у остальных записей манифеста."""
    return json.dumps(manifest, ensure_ascii=False, indent=2) + '\n'


def opaque_bbox(im):
    return im.getchannel('A').point(lambda v: 255 if v > ALPHA_CUT else 0).getbbox()


def feet_x(im, bb):
    """Центр опоры: середина непрозрачных столбцов в нижних 8 % фигуры."""
    x0, y0, x1, y1 = bb
    h = y1 - y0
    strip = im.getchannel('A').crop((x0, int(y1 - h * 0.08), x1, y1)).point(lambda v: 255 if v > ALPHA_CUT else 0)
    fb = strip.getbbox()
    return x0 + (fb[0] + fb[2]) / 2 if fb else (x0 + x1) / 2


def save_webp(im, out, kind):
    out.parent.mkdir(parents=True, exist_ok=True)
    im.save(out, 'WEBP', quality=WEBP_Q[kind], method=6)


def do_bg(src, spec):
    """fit "crop": обрезка по центру до 9:16. fit "width": картина целиком по ширине,
    сверху и снизу — отражённое и затемнённое продолжение (под панелями интерфейса)."""
    im = Image.open(src).convert('RGB')
    w, h = im.size
    if spec.get('fit', 'crop') == 'width':
        ih = round(h * 720 / w)
        im = im.resize((720, ih), Image.LANCZOS)
        pad_top = (1280 - ih) // 2
        pad_bot = 1280 - ih - pad_top
        out = Image.new('RGB', (720, 1280), (20, 13, 9))
        out.paste(im, (0, pad_top))
        shade = Image.new('RGB', (720, 1), (20, 13, 9))
        for y0, n, src_y, step in ((pad_top - 1, pad_top, pad_top, 1), (pad_top + ih, pad_bot, pad_top + ih - 1, -1)):
            for i in range(n):
                row = out.crop((0, src_y + i * step, 720, src_y + i * step + 1))
                k = min(1.0, (i + 1) / n) ** 0.8
                out.paste(Image.blend(row, shade.resize((720, 1)), 0.35 + 0.6 * k), (0, y0 - i * step))
        return [(spec['key'], out, {'displayW': 540, 'displayH': 960, 'sourceW': 720, 'sourceH': 1280, 'pivot': [0.5, 0.5],
                                    'paintedY': [round(pad_top * 0.75), round((pad_top + ih) * 0.75)]})]
    cw = round(h * 9 / 16)
    if cw > w:
        raise SystemExit(f'{src.name}: фон уже 9:16 или шире, ожидается 2:3')
    shift = spec.get('cropX', 0)
    x0 = round((w - cw) / 2 * (1 + shift))
    im = im.crop((x0, 0, x0 + cw, h)).resize((720, 1280), Image.LANCZOS)
    return [(spec['key'], im, {'displayW': 540, 'displayH': 960, 'sourceW': 720, 'sourceH': 1280, 'pivot': [0.5, 0.5]})]


def do_world(src, spec):
    """Большая карта поляны: картина целиком, плотность как у остальных фонов (720 px на 540 логических).
    1024×1536 → 1280×1920 (×1.25, Lanczos + лёгкая резкость), в мире 960×1440."""
    im = Image.open(src).convert('RGB')
    w, h = im.size
    if abs(h / w - 1.5) > 0.02:
        raise SystemExit(f'{src.name}: ожидается картина 2:3 (1024×1536), получено {w}×{h}')
    world = json.loads(GLADE_LAYOUTS.read_text(encoding='utf-8'))['world']
    tw = spec.get('texW', 1280)
    th = round(tw * 1.5)
    im = im.resize((tw, th), Image.LANCZOS)
    if tw > w:
        im = im.filter(ImageFilter.UnsharpMask(radius=1.2, percent=40, threshold=2))
    # Зона поляны v2 (этап 4) живёт в мире 1536×2304: размер в мире задаёт правило пакета
    dw, dh = spec.get('displayW', world['w']), spec.get('displayH', world['h'])
    return [(spec['key'], im, {'displayW': dw, 'displayH': dh, 'sourceW': tw, 'sourceH': th, 'pivot': [0.5, 0.5]})]


def do_sprite(src, spec):
    im = Image.open(src).convert('RGBA')
    bb = opaque_bbox(im)
    pad = round((bb[3] - bb[1]) * 0.02)
    bb = (max(0, bb[0] - pad), max(0, bb[1] - pad), min(im.width, bb[2] + pad), min(im.height, bb[3]))
    im = im.crop(bb)
    sh = spec['sourceH']
    sw = round(im.width * sh / im.height)
    im = im.resize((sw, sh), Image.LANCZOS)
    if 'displayW' in spec:  # плоские предметы на земле задаются шириной
        dw = spec['displayW']
        dh = round(sh * dw / sw)
    else:
        dh = spec['displayH']
        dw = round(sw * dh / sh)
    return [(spec['key'], im, {'displayW': dw, 'displayH': dh, 'sourceW': sw, 'sourceH': sh, 'pivot': [0.5, 1.0]})]


def do_portrait(src, spec):
    im = Image.open(src).convert('RGBA')
    x0, y0, x1, y1 = opaque_bbox(im)
    side = max(x1 - x0, y1 - y0)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    canvas = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    canvas.alpha_composite(im.crop((x0, y0, x1, y1)), (round(side / 2 - (cx - x0)), round(side / 2 - (cy - y0))))
    size = spec.get('size', 256)
    canvas = canvas.resize((size, size), Image.LANCZOS)
    d = spec.get('displayH', 128)
    return [(spec['key'], canvas, {'displayW': d, 'displayH': d, 'sourceW': size, 'sourceH': size, 'pivot': [0.5, 0.5]})]


def do_group(inbox, spec):
    """Общий масштаб: самая высокая поза из refKeys получает sourceH; кадр — общий для позы-набора frame."""
    loaded = {}
    for key in spec['keys']:
        im = Image.open(inbox / f'{key}.png').convert('RGBA')
        bb = opaque_bbox(im)
        loaded[key] = (im, bb, feet_x(im, bb))
    ref_h = max(loaded[k][1][3] - loaded[k][1][1] for k in spec['refKeys'])
    scale = spec['sourceH'] / ref_h
    world_k = spec['displayH'] / spec['sourceH']
    results = []
    for frame in spec['frames']:
        keys = frame['keys']
        left = max(loaded[k][2] - loaded[k][1][0] for k in keys)
        right = max(loaded[k][1][2] - loaded[k][2] for k in keys)
        up = max(loaded[k][1][3] - loaded[k][1][1] for k in keys)
        half = max(left, right) * 1.03
        cw = round(2 * half * scale)
        ch = round(up * 1.02 * scale)
        for k in keys:
            im, bb, fx = loaded[k]
            part = im.crop(bb)
            pw, ph = round(part.width * scale), round(part.height * scale)
            part = part.resize((pw, ph), Image.LANCZOS)
            canvas = Image.new('RGBA', (cw, ch), (0, 0, 0, 0))
            px = round(cw / 2 - (fx - bb[0]) * scale)
            canvas.alpha_composite(part, (px, ch - ph))
            results.append((k, canvas, {
                'displayW': round(cw * world_k), 'displayH': round(ch * world_k),
                'sourceW': cw, 'sourceH': ch, 'pivot': [0.5, 1.0],
            }))
    return results


def file_sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()[:12]


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    check = '--check' in sys.argv
    if not args:
        raise SystemExit(__doc__)
    pack = args[0]
    inbox = ROOT / 'art/inbox' / pack
    specs = json.loads(SPECS.read_text(encoding='utf-8'))[pack]
    manifest = json.loads(MANIFEST.read_text(encoding='utf-8'))

    produced = []
    for spec in specs:
        kind = spec['kind']
        if kind == 'group':
            # Необязательная поза (например, «ранен») может прийти позже: группа подключается без неё
            opt = set(spec.get('optional', []))
            absent = {k for k in opt if not (inbox / f'{k}.png').exists()}
            if absent:
                spec = {**spec, 'keys': [k for k in spec['keys'] if k not in absent],
                        'frames': [{'keys': [k for k in f['keys'] if k not in absent]} for f in spec['frames']]}
                spec['frames'] = [f for f in spec['frames'] if f['keys']]
            missing = [k for k in spec['keys'] if not (inbox / f'{k}.png').exists()]
            if missing:
                print(f'  · пропуск {spec["keys"]}: нет {missing}')
                continue
            for key, im, meta in do_group(inbox, spec):
                produced.append((key, im, meta, spec, 'sprite', inbox / f'{key}.png'))
            continue
        src = inbox / f'{spec["key"]}.png'
        if not src.exists():
            print(f'  · пропуск {spec["key"]}: нет {src.name}')
            continue
        fn = {'bg': do_bg, 'world': do_world, 'portrait': do_portrait}.get(kind, do_sprite)
        for key, im, meta in fn(src, spec):
            produced.append((key, im, meta, spec, kind, src))

    errors = []
    for key, im, meta, spec, kind, src in produced:
        rel = f'assets/v2/{spec["folder"]}/{key}.webp'
        out = ROOT / 'public' / rel
        entry = manifest['assets'].get(key, {})
        new_entry = {
            # Заглушка из ТЗ стала настоящей картинкой: её пометки больше не нужны
            **{k: v for k, v in entry.items() if k not in ('replacePath', 'brief') and not (k == 'note' and str(v).startswith('Заглушка'))},
            'status': 'ready',
            'category': spec.get('category', entry.get('category')),
            'path': rel,
            **meta,
            'label': spec.get('label', entry.get('label', key)),
            'art': pack,
            'sourceSha': file_sha(src),
        }
        if 'hitbox' in spec:
            new_entry['hitbox'] = spec['hitbox']
        if 'note' in spec:
            new_entry['note'] = spec['note']
        new_entry.update(spec.get('extra', {}))
        if check:
            if manifest['assets'].get(key, {}).get('sourceSha') != new_entry['sourceSha'] or not out.exists():
                errors.append(f'{key}: WebP или манифест не обновлены после смены исходника')
            continue
        save_webp(im, out, kind)
        manifest['assets'][key] = new_entry
        kb = out.stat().st_size / 1024
        print(f'  ✓ {key}: {meta["sourceW"]}×{meta["sourceH"]} → {rel} ({kb:.0f} КБ), в мире {meta["displayW"]}×{meta["displayH"]}')

    if check:
        if errors:
            raise SystemExit('\n'.join(errors))
        print(f'✓ Пакет {pack}: {len(produced)} картинок совпадают с манифестом.')
        return
    MANIFEST.write_text(dump_manifest(manifest), encoding='utf-8')
    print(f'✓ Пакет {pack}: {len(produced)} картинок подключено.')


if __name__ == '__main__':
    main()
