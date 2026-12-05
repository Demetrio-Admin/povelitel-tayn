#!/usr/bin/env python3
"""
tools/art/world-scale.py — единый масштаб мира v2 (дизайн v3.4, раздел 9.5).

    python3 tools/art/world-scale.py          # записать heightR, scaleClass, footprint и trim в манифест
    python3 tools/art/world-scale.py --check  # только проверить: у каждой картинки мира есть масштаб и основание

Единица — рост героя R = 122 (config/world-scale.json). Для каждой картинки мира задаются:
  - scaleClass — строка таблицы масштаба (герой, житель, кот, дерево взрослое, дом…);
  - heightR    — видимая высота в R (без прозрачных полей картинки);
  - footprint  — основание для физики: {"w": доля ширины, "d": глубина в долях ширины}, или "pass" (проходимо);
  - trim       — непрозрачная область картинки в долях [лево, верх, право, низ] (считается по файлу).
Размер на экране игра считает сама: видимая высота = heightR × R, ширина — по пропорциям картинки.

Здесь же в манифест добавляются готовые спрайты основной игры для деревни и леса (дома, заборы, поленницы,
деревья) и дорисовываются их «спящие» варианты под инеем (*_frost): так дома деревни спят до раскрытия дела.
"""

import json
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = ROOT / 'config/assets.manifest.json'
SCALE = json.loads((ROOT / 'config/world-scale.json').read_text())
PUBLIC = ROOT / 'public'
ALPHA_CUT = 24

# Основание по умолчанию для строки таблицы: w — доля ширины картинки, d — глубина в долях ширины.
FOOT = {
    'hero': {'w': 0.4, 'd': 0.16}, 'adult': {'w': 0.45, 'd': 0.18}, 'child': {'w': 0.5, 'd': 0.2},
    'cat': {'w': 0.5, 'd': 0.2}, 'smallBeast': {'w': 0.55, 'd': 0.22}, 'midBeast': {'w': 0.5, 'd': 0.2},
    'elk': {'w': 0.4, 'd': 0.16}, 'spirit': {'w': 0.45, 'd': 0.18}, 'nightmare': {'w': 0.5, 'd': 0.2},
    'guardian': {'w': 0.45, 'd': 0.18}, 'boss': {'w': 0.45, 'd': 0.18},
    'herb': 'pass', 'node': {'w': 0.55, 'd': 0.22}, 'bush': {'w': 0.62, 'd': 0.24},
    'stoneSmall': {'w': 0.7, 'd': 0.3}, 'boulder': {'w': 0.76, 'd': 0.3}, 'block': {'w': 0.62, 'd': 0.24},
    'stump': {'w': 0.7, 'd': 0.28}, 'treeYoung': {'w': 0.13, 'd': 0.06}, 'treeAdult': {'w': 0.12, 'd': 0.05},
    'treeOld': {'w': 0.18, 'd': 0.07}, 'fence': {'w': 1.0, 'd': 0.09}, 'house': {'w': 0.86, 'd': 0.3},
    'cauldron': {'w': 0.72, 'd': 0.3}, 'chest': {'w': 0.8, 'd': 0.34}, 'barrel': {'w': 0.7, 'd': 0.36},
    'well': {'w': 0.76, 'd': 0.34}, 'stand': {'w': 0.5, 'd': 0.2}, 'lamp': {'w': 0.3, 'd': 0.12},
    'stall': {'w': 0.86, 'd': 0.28}, 'smallProp': {'w': 0.72, 'd': 0.28}, 'bigProp': {'w': 0.68, 'd': 0.28},
    'wall': {'w': 0.96, 'd': 0.22}, 'portal': {'w': 0.7, 'd': 0.2}, 'tiny': 'pass', 'flat': 'pass',
}

FAMILIAR = {
    'fam_badger': ('smallBeast', 0.4), 'fam_fox': ('smallBeast', 0.42), 'fam_owl': ('smallBeast', 0.36),
    'fam_raven': ('smallBeast', 0.32), 'fam_hedgehog': ('smallBeast', 0.3), 'fam_ash_wolf': ('midBeast', 0.66),
    'fam_mirror_lynx': ('midBeast', 0.6), 'fam_stone_turtle': ('smallBeast', 0.4), 'fam_root_boar': ('midBeast', 0.62),
    'fam_herb_toad': ('smallBeast', 0.34), 'fam_ivy_squirrel': ('smallBeast', 0.3), 'fam_ember_salamander': ('smallBeast', 0.3),
    'fam_snow_ermine': ('smallBeast', 0.3), 'fam_frost_elk': ('elk', 1.4), 'fam_shadow_bat': ('smallBeast', 0.32),
    'fam_leshy': ('spirit', 1.2),
}
NIGHTMARE = {
    'enemy_briar': 0.6, 'enemy_stump': 0.72, 'enemy_wisp': 0.8, 'enemy_golem': 0.9, 'enemy_dream_moth': 0.55,
    'enemy_sporeling': 0.55, 'enemy_mirrorling': 0.8, 'enemy_flour_ghost': 0.8,
}
GUARDIAN = {'guardian_thornmother': 1.8, 'guardian_resin_bear': 2.0, 'guardian_pond_mistress': 1.6}

# Готовые картинки v2: ключ → (строка таблицы, heightR[, основание]).
TABLE = {
    'npc_cat_keeper': ('cat', 0.3), 'npc_cat_keeper_fence': ('cat', 0.28), 'npc_cat_peek': ('cat', 0.32),
    'npc_trader': ('adult', 1.0), 'npc_tikhon': ('adult', 1.05), 'npc_mitya': ('child', 0.7), 'npc_frol': ('adult', 1.0),
    'npc_agafya': ('adult', 0.96), 'npc_savva': ('adult', 1.02), 'npc_gordey': ('adult', 1.08),
    'npc_mandrake': ('smallBeast', 0.32), 'npc_mandrake_frozen': ('smallBeast', 0.32),
    'boss_miller_idle': ('boss', 2.2),
    # Хижина и двор
    'prop_cottage_exterior': ('house', 3.6), 'prop_cauldron': ('cauldron', 0.55), 'prop_cauldron_frost': ('cauldron', 0.55),
    'prop_altar_summon': ('stand', 0.9), 'prop_moon_well': ('well', 1.35), 'prop_moon_well_frost': ('well', 1.35),
    'prop_book_lectern': ('stand', 0.95), 'prop_book_lectern_frost': ('stand', 0.95), 'prop_notice_board': ('stand', 1.3),
    'prop_wall_map': ('stand', 1.25), 'prop_garden_bed': ('smallProp', 0.4), 'prop_garden_bed_ripe': ('herb', 0.28),
    'prop_hunt_trail': ('stand', 1.0), 'prop_investigation_wall': ('stand', 1.3), 'prop_tower_portal': ('portal', 1.9),
    'prop_arena_gate': ('flat', 0.55), 'prop_karavai': ('tiny', 0.2), 'prop_paper_bird': ('tiny', 0.2),
    'prop_baker_hearth': ('stand', 1.15), 'prop_baker_hearth_lit': ('stand', 1.15), 'prop_coven_cellar': ('flat', 0.45),
    'prop_old_mill': ('house', 3.8), 'prop_village_well': ('well', 1.35),
    # Поляны
    'prop_chest_closed': ('chest', 0.36), 'prop_chest_open': ('chest', 0.4), 'prop_dream_cache': ('chest', 0.38),
    'prop_bramble_cursed': ('bush', 0.85), 'prop_bramble_burnt': ('bush', 0.6), 'prop_hot_spring': ('flat', 0.75),
    'prop_frozen_spring': ('flat', 0.75), 'prop_alien_seal': ('flat', 0.5), 'prop_spirit_tracks': ('flat', 0.4),
    'prop_thorn_soot_tracks': ('flat', 0.45), 'prop_boulder_moss': ('boulder', 1.0), 'prop_owl_stone': ('block', 1.6),
    'prop_owl_stone_revealed': ('block', 1.6), 'prop_cocoon_burrow': ('bigProp', 0.95), 'prop_cocoon_burrow_open': ('bigProp', 0.95),
    'prop_heart_oak_sleep': ('treeOld', 4.4), 'prop_heart_oak_awake': ('treeOld', 4.4),
    'prop_heart_mushroom_sleep': ('treeYoung', 2.4), 'prop_heart_mushroom_awake': ('treeYoung', 2.4),
    'prop_heart_willow_sleep': ('treeOld', 4.2), 'prop_heart_willow_awake': ('treeOld', 4.2),
    'prop_heart_wheel_sleep': ('house', 3.2), 'prop_heart_wheel_awake': ('house', 3.2),
    'prop_amber_fox': ('bigProp', 1.0), 'prop_amber_fox_open': ('bigProp', 1.0), 'prop_owl_reflection': ('bigProp', 1.0),
    'prop_owl_reflection_open': ('bigProp', 1.0), 'prop_ice_cage': ('bigProp', 1.2), 'prop_ice_cage_open': ('bigProp', 1.2),
    'prop_spore_cloud': ('bigProp', 1.3), 'prop_spore_cloud_gone': ('flat', 0.4), 'prop_star_door': ('portal', 1.6),
    'prop_star_door_open': ('portal', 1.6),
    'prop_tree_autumn_1': ('treeAdult', 3.6), 'prop_tree_autumn_2': ('treeAdult', 3.4), 'prop_tree_dark_1': ('treeAdult', 3.8),
    'prop_tree_dark_2': ('treeAdult', 3.2), 'prop_tree_autumn_1_frost': ('treeAdult', 3.6), 'prop_tree_autumn_2_frost': ('treeAdult', 3.4),
    # Места сбора
    'node_lunar_herb': ('herb', 0.3), 'node_lunar_herb_frost': ('herb', 0.3), 'node_glow_mushroom': ('herb', 0.28),
    'node_silver_dew': ('herb', 0.3), 'node_mill_pollen': ('herb', 0.28), 'node_night_bloom': ('herb', 0.3),
    'node_amber_resin': ('node', 0.6), 'node_lunar_shard': ('node', 0.42), 'node_rune_dust': ('node', 0.55),
    # Декор основной игры, подключённый в v2
    'decor_bush_1': ('bush', 0.6), 'decor_bush_2': ('bush', 0.55), 'decor_flower_purple': ('herb', 0.2),
    'decor_flower_white': ('herb', 0.2), 'decor_campfire': ('smallProp', 0.4), 'decor_lantern_1': ('lamp', 1.4),
    'decor_lantern_2': ('lamp', 1.6), 'decor_birch': ('treeYoung', 2.4), 'decor_reeds': ('herb', 0.3, 'pass'),
    'decor_rock_small': ('stoneSmall', 0.3), 'decor_rock_medium': ('boulder', 0.8), 'decor_mush_red': ('herb', 0.18),
    'decor_mush_brown': ('herb', 0.18), 'decor_bridge': ('flat', 1.0), 'decor_signpost': ('stand', 1.1),
}

# Новые картинки мира из готового арта основной игры: ключ → (путь, строка таблицы, heightR, подпись[, frost]).
NEW = {
    'world_house_bakery': ('assets/city-final/cellar_exterior-v1.webp', 'house', 3.3, 'Пекарня Тихона', True),
    'world_house_agafya': ('assets/chapter2/city_house.webp', 'house', 3.2, 'Дом Агафьи', 'assets/chapter2/frozen_house.webp'),
    'world_house_savva': ('assets/city-final/north_workshop_exterior-v1.webp', 'house', 3.1, 'Мастерская Саввы', True),
    'world_house_frol': ('assets/city-final/rescue_exterior-v1.webp', 'house', 3.2, 'Дом Фрола у причала', True),
    'world_house_gordey': ('assets/city-final/warehouse_a_exterior-v1.webp', 'house', 3.0, 'Амбар Гордея', True),
    'world_house_tall': ('assets/city-final/north_bay_exterior-v1.webp', 'house', 3.9, 'Дом старосты', True),
    'world_house_hut': ('assets/chapter3/iva_hut.webp', 'house', 3.0, 'Изба на краю', True),
    'world_fence_wood': ('assets/city-cozy/fence_wood.webp', 'fence', 0.7, 'Плетень'),
    'world_hedge': ('assets/city-cozy/hedge.webp', 'bush', 0.6, 'Живая изгородь'),
    'world_woodpile': ('assets/city-cozy/woodpile.webp', 'smallProp', 0.5, 'Поленница'),
    'world_cart': ('assets/city-cozy/cart.webp', 'bigProp', 0.85, 'Телега'),
    'world_sacks': ('assets/city-cozy/sacks.webp', 'smallProp', 0.42, 'Мешки с мукой'),
    'world_pumpkins': ('assets/city-cozy/pumpkins.webp', 'smallProp', 0.36, 'Тыквы'),
    'world_herbbed': ('assets/city-cozy/herbbed.webp', 'smallProp', 0.4, 'Грядка с травами'),
    'world_market_stall': ('assets/chapter2/market_stall.webp', 'stall', 1.4, 'Прилавок ярмарки'),
    'world_bench': ('assets/city-final/bench-v1.webp', 'smallProp', 0.5, 'Лавка'),
    'world_lamp': ('assets/city-cozy/lamp.webp', 'lamp', 1.5, 'Фонарь деревни'),
    'world_lantern_post': ('assets/sprites/lantern_02.webp', 'lamp', 1.6, 'Фонарь-переход'),
    'world_tree_amber': ('assets/city-cozy/tree_amber.webp', 'treeYoung', 2.2, 'Яблоня'),
    'world_tree_plum': ('assets/city-cozy/tree_plum.webp', 'treeYoung', 2.1, 'Слива'),
    'world_tree_sage': ('assets/city-cozy/tree_sage.webp', 'treeYoung', 2.3, 'Липа'),
    'world_tree_willow': ('assets/chapter3/tree_willow_01.webp', 'treeAdult', 3.4, 'Ива'),
    'world_tree_willow_2': ('assets/chapter3/tree_willow_02.webp', 'treeAdult', 3.2, 'Ива плакучая'),
    'world_tree_dead': ('assets/sprites/dead_tree_01.webp', 'treeYoung', 2.3, 'Сухое дерево'),
    'world_bush_dry': ('assets/sprites/dry_bush_01.webp', 'bush', 0.6, 'Сухой куст'),
    'world_log': ('assets/sprites/resin_log_01.webp', 'stump', 0.45, 'Бревно'),
    'world_boulder_big': ('assets/sprites/heavy_boulder_01.webp', 'boulder', 1.15, 'Большой валун'),
    'world_ice_wall': ('assets/chapter2/ice_wall.webp', 'wall', 1.5, 'Стена инея'),
    'world_barrel': ('assets/sprites/barrel_01.webp', 'barrel', 0.55, 'Бочка'),
    'world_crate': ('assets/sprites/crate_01.webp', 'smallProp', 0.45, 'Ящик'),
    # Замки на тропах (v3.4, 9.6): часть дорисована tools/art/draw-locks.py
    'world_roots': ('assets/sprites/corrupted_roots_01.webp', 'bush', 0.7, 'Лаз в спутанных корнях'),
    'world_poison_puddle': ('assets/v2/world/world_poison_puddle.webp', 'flat', 0.5, 'Ядовитая лужа'),
    'world_lantern_dark': ('assets/v2/world/world_lantern_dark.webp', 'lamp', 1.5, 'Погасший фонарь'),
    'world_lantern_lit': ('assets/v2/world/world_lantern_lit.webp', 'lamp', 1.5, 'Зажжённый фонарь'),
    'world_nest_ledge': ('assets/v2/world/world_nest_ledge.webp', 'boulder', 1.2, 'Гнездо на высоком уступе'),
    'world_key_tree': ('assets/v2/world/world_key_tree.webp', 'treeYoung', 2.2, 'Ключ на сухой ветке'),
    'world_stash': ('assets/sprites/dust_stash_01.webp', 'smallProp', 0.45, 'Тайник под камнем'),
    'world_stash_empty': ('assets/sprites/dust_stash_empty.webp', 'smallProp', 0.45, 'Пустой тайник'),
}

WORLD_CATS = set(SCALE['worldCategories'])
FAMILIAR_POSES = ('idle', 'pass', 'trapped')


def world_key(key, meta):
    """Картинка мира: стоит на карте, а не только в бою или интерфейсе."""
    if key in TABLE or key in NEW or key.endswith('_frost') and key[:-6] in NEW:
        return True
    if key.startswith('hero_') and not key.endswith('_portrait') and '_walk_' not in key:
        return True
    if key.startswith('fam_') and key.rsplit('_', 1)[-1] in FAMILIAR_POSES:
        return True
    if (key.startswith('enemy_') or key.startswith('guardian_')) and key.endswith('_idle'):
        return True
    return False


def scale_for(key):
    if key in TABLE:
        return TABLE[key]
    if key in NEW:
        return (NEW[key][1], NEW[key][2])
    if key.endswith('_frost') and key[:-6] in NEW:
        return (NEW[key[:-6]][1], NEW[key[:-6]][2])
    if key.startswith('hero_'):
        return ('hero', 0.95 if key.endswith('_cast') else 1.0)
    if key.startswith('fam_'):
        base = key.rsplit('_', 1)[0]
        return FAMILIAR.get(base)
    if key.startswith('enemy_'):
        h = NIGHTMARE.get(key[:-5])
        return ('nightmare', h) if h else None
    if key.startswith('guardian_'):
        h = GUARDIAN.get(key[:-5])
        return ('guardian', h) if h else None
    return None


def trim_of(path):
    im = Image.open(path).convert('RGBA')
    w, h = im.size
    bb = im.getchannel('A').point(lambda v: 255 if v > ALPHA_CUT else 0).getbbox() or (0, 0, w, h)
    return [round(bb[0] / w, 4), round(bb[1] / h, 4), round(bb[2] / w, 4), round(bb[3] / h, 4)], (w, h)


def frost_variant(src, out):
    """«Сон под инеем»: холодный бледный тон и снег на верхних кромках (крыши, карнизы, ветки)."""
    im = Image.open(src).convert('RGBA')
    a = im.getchannel('A')
    gray = ImageEnhance.Color(im.convert('RGB')).enhance(0.5)
    gray = ImageEnhance.Contrast(gray).enhance(1.08)
    ice = Image.new('RGB', im.size, (170, 205, 255))
    cold = Image.blend(gray, ice, 0.3)
    # Снег: непрозрачные пиксели, над которыми прозрачно (верхняя кромка), утолщённые вниз
    up = ImageChops.offset(a, 0, max(6, im.size[1] // 60))
    edge = ImageChops.subtract(a, up).point(lambda v: 255 if v > 120 else 0).filter(ImageFilter.MaxFilter(7))
    edge = ImageChops.multiply(edge, a.point(lambda v: 255 if v > ALPHA_CUT else 0))
    snow = Image.new('RGB', im.size, (246, 250, 255))
    cold.paste(snow, (0, 0), edge.filter(ImageFilter.GaussianBlur(1.2)))
    res = cold.convert('RGBA')
    res.putalpha(a)
    out.parent.mkdir(parents=True, exist_ok=True)
    res.save(out, 'WEBP', quality=86, method=6)


def main():
    check = '--check' in sys.argv
    manifest = json.loads(MANIFEST.read_text())
    assets = manifest['assets']
    if not check:
        for key, spec in NEW.items():
            path, cls, h, label = spec[:4]
            frost = spec[4] if len(spec) > 4 else None
            w, hh = Image.open(PUBLIC / path).size
            entry = assets.get(key, {})
            entry.update({'status': 'ready', 'category': 'world', 'path': path, 'sourceW': w, 'sourceH': hh,
                          'pivot': [0.5, 1.0], 'label': label,
                          'note': 'Готовый спрайт основной игры в едином масштабе мира v2 (раздел 9.5).'})
            assets[key] = entry
            if frost:
                fpath = frost if isinstance(frost, str) else f'assets/v2/world/{key}_frost.webp'
                if not isinstance(frost, str):
                    frost_variant(PUBLIC / path, PUBLIC / fpath)
                fw, fh = Image.open(PUBLIC / fpath).size
                assets[f'{key}_frost'] = {'status': 'ready', 'category': 'world', 'path': fpath, 'sourceW': fw, 'sourceH': fh,
                                          'pivot': [0.5, 1.0], 'label': f'{label} под инеем',
                                          'note': 'Дорисовано из готового спрайта: холодный тон и снег на кромках (сон до раскрытия дела).'}
    missing, bad = [], []
    for key, meta in assets.items():
        if not world_key(key, meta):
            continue
        sc = scale_for(key)
        if not sc:
            missing.append(key)
            continue
        cls, h = sc[0], sc[1]
        foot = sc[2] if len(sc) > 2 else FOOT[cls]
        lo, hi = SCALE['classes'][cls]['range']
        if not lo - 1e-6 <= h <= hi + 1e-6:
            bad.append(f'{key}: {h} R вне {cls} {lo}–{hi}')
        if check:
            if meta.get('heightR') != h or meta.get('scaleClass') != cls or meta.get('footprint') != foot:
                missing.append(key)
            continue
        file = PUBLIC / meta['path']
        if not file.exists():
            missing.append(f'{key} (нет файла {meta["path"]})')
            continue
        trim, _ = trim_of(file)
        meta.update({'heightR': h, 'scaleClass': cls, 'footprint': foot, 'trim': trim})
    if missing or bad:
        for m in missing:
            print(f'  ✗ нет масштаба или основания: {m}')
        for b in bad:
            print(f'  ✗ {b}')
        sys.exit(1)
    if not check:
        MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
        n = sum(1 for k, m in assets.items() if 'heightR' in m)
        print(f'  ✓ масштаб мира записан: {n} картинок')
    else:
        print('  ✓ у всех картинок мира есть heightR, scaleClass и footprint')


if __name__ == '__main__':
    main()
