#!/usr/bin/env python3
"""
tools/art/brief-placeholders.py — заглушки для арта из ТЗ для ChatGPT (пакеты s1–s5 и дальше).

    python3 tools/art/brief-placeholders.py           # записать заглушки в манифест и правила импорта
    python3 tools/art/brief-placeholders.py --check   # проверить, что всё уже записано

Источник — tools/art/v2-brief-art.json: для каждого ключа из ТЗ указан пакет, папка, вид обработки
и «дублёр» — уже готовая картинка, которую игра показывает, пока настоящей нет.

1. В config/assets.manifest.json ключ получает запись status "temp_existing": путь дублёра,
   replacePath — будущий WebP, brief — пакет ТЗ. Готовые ключи (status "ready") не трогаются.
2. В tools/art/v2-pack-specs.json появляется правило импорта для пакета.

Когда ChatGPT нарисует картинки: положить PNG в art/inbox/<пакет>/ и выполнить
`python3 tools/art/import-v2-pack.py <пакет>` — запись станет "ready", код менять не нужно.
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = ROOT / 'config/assets.manifest.json'
SPECS = ROOT / 'tools/art/v2-pack-specs.json'
BRIEF = ROOT / 'tools/art/v2-brief-art.json'


def inline(v):
    return json.dumps(v, ensure_ascii=False)


def format_specs(specs):
    packs = []
    for pack, items in specs.items():
        body = ',\n'.join(f'    {inline(x)}' for x in items)
        packs.append(f'  {inline(pack)}: [\n{body}\n  ]')
    return '{\n' + ',\n'.join(packs) + '\n}\n'


def main():
    check = '--check' in sys.argv
    manifest = json.loads(MANIFEST.read_text(encoding='utf-8'))
    specs = json.loads(SPECS.read_text(encoding='utf-8'))
    brief = json.loads(BRIEF.read_text(encoding='utf-8'))
    errors, added = [], 0
    for pack, items in brief['packs'].items():
        pack_specs = []
        for it in items:
            stand = manifest['assets'].get(it['standIn'])
            if not stand:
                errors.append(f"{it['key']}: дублёр {it['standIn']} не найден в манифесте")
                continue
            spec = {'kind': it['kind'], 'key': it['key'], 'folder': it['folder'], 'category': it['category'], 'label': it['label'], **it.get('spec', {})}
            pack_specs.append(spec)
            cur = manifest['assets'].get(it['key'])
            if cur and cur.get('status') == 'ready':
                continue
            entry = {
                'status': 'temp_existing',
                'category': it['category'],
                'path': stand['path'],
                'displayW': it.get('displayW', stand.get('displayW')),
                'displayH': it.get('displayH', stand.get('displayH')),
                'sourceW': stand.get('sourceW'),
                'sourceH': stand.get('sourceH'),
                'pivot': stand.get('pivot', [0.5, 0.5]),
                'label': it['label'],
                'replacePath': f"assets/v2/{it['folder']}/{it['key']}.webp",
                'brief': pack,
                'note': f"Заглушка до арта из ТЗ (пакет {pack}); пока показывается {it['standIn']}.",
                **it.get('extra', {}),
            }
            if check:
                if not cur or cur.get('brief') != pack or cur.get('path') != entry['path']:
                    errors.append(f"{it['key']}: заглушка не записана (запустите без --check)")
            else:
                # Масштаб мира (heightR, основание) пишет tools/art/world-scale.py — его поля не теряем
                for k in ('heightR', 'scaleClass', 'footprint', 'trim'):
                    if cur and k in cur:
                        entry[k] = cur[k]
                manifest['assets'][it['key']] = entry
                added += 1
        if check:
            if specs.get(pack) != pack_specs:
                errors.append(f'{pack}: правила импорта не совпадают с v2-brief-art.json')
        else:
            specs[pack] = pack_specs
    if errors:
        raise SystemExit('\n'.join(errors))
    if check:
        print('✓ Заглушки арта из ТЗ записаны в манифест и правила импорта.')
        return
    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    SPECS.write_text(format_specs(specs), encoding='utf-8')
    print(f'✓ Заглушек записано: {added}.')


if __name__ == '__main__':
    main()
