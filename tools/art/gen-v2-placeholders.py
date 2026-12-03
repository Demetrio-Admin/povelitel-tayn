#!/usr/bin/env python3
"""
Генератор манифеста config/assets.manifest.json и WebP-заглушек для «Колдовство v2.0».

Поведение по умолчанию:
  - Обновляет config/assets.manifest.json (единый арт-контракт v2.0).
  - Создаёт WebP-заглушки в public/assets/v2/... ТОЛЬКО для отсутствующих файлов
    (готовый арт из ChatGPT не перезаписывается).

Флаги:
  --force   перегенерировать все файлы со статусом placeholder
  --check   проверить, что все файлы из config/assets.manifest.json существуют и читаются
"""

import argparse
import json
import math
import os
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / "public"
MANIFEST_PATH = ROOT / "config" / "assets.manifest.json"

PALETTE = {
    "spruce": "#2F5252",
    "moss": "#4E643B",
    "wine": "#7D3243",
    "amber": "#C87A42",
    "lilac": "#9F6FC2",
    "cobble": "#B8A586",
    "oak": "#3B2316",
    "shadow": "#1F140E",
    "bronze": "#D4A44C",
    "carpet": "#2E5238",
    "emerald": "#2E7D4F",
    "magic_amber": "#FFBE55",
    "ice": "#4FC3F7",
    "astral": "#9B6BFF",
    "fire": "#FF6B2B",
    "danger": "#FF3B4E",
    "rank_white": "#EAE2D3",
    "rank_green": "#5EC46A",
    "rank_blue": "#4DA3F5",
    "rank_purple": "#A86BF5",
    "rank_gold": "#F59B42",
}

FONT_BOLD_CANDIDATES = [
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf",
]
FONT_REG_CANDIDATES = [
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
]


def load_font(size: int, bold: bool = True) -> ImageFont.FreeTypeFont:
    candidates = FONT_BOLD_CANDIDATES if bold else FONT_REG_CANDIDATES
    for path in candidates:
        if os.path.exists(path):
            return ImageFont.truetype(path, size=size)
    return ImageFont.load_default()


def hex_rgba(h: str, a: int = 255):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


def mix_color(c1, c2, t: float):
    return tuple(int(c1[i] + (c2[i] - c1[i]) * t) for i in range(3)) + (255,)


def build_catalog():
    """Полный реестр ассетов v2.0 (переиспользуемые + временные + заглушки под ChatGPT)."""
    assets = {}

    def add(
        key,
        *,
        status,
        category,
        path,
        display_w,
        display_h,
        label,
        source_w=None,
        source_h=None,
        pivot=(0.5, 1.0),
        hitbox=None,
        replace_path=None,
        slice9=None,
        color="#D4A44C",
        accent="#FFBE55",
        shape="entity",
        note="",
    ):
        sw = source_w or (display_w * 2)
        sh = source_h or (display_h * 2)
        entry = {
            "status": status,  # ready | temp_existing | placeholder
            "category": category,
            "path": path,
            "displayW": display_w,
            "displayH": display_h,
            "sourceW": sw,
            "sourceH": sh,
            "pivot": list(pivot),
            "label": label,
        }
        if hitbox is not None:
            entry["hitbox"] = hitbox
        if replace_path is not None:
            entry["replacePath"] = replace_path
        if slice9 is not None:
            entry["slice9"] = slice9
        if note:
            entry["note"] = note
        entry["_render"] = {"color": color, "accent": accent, "shape": shape}
        assets[key] = entry

    # ------------------------------------------------------------------
    # 1. READY — переиспользуем из povelitel-tayn сразу (Раздел 2 ТЗ v2.0)
    # ------------------------------------------------------------------
    for prefix, title in [("hero_witch", "Ведьма"), ("hero_warlock", "Колдун")]:
        src_prefix = "hero" if prefix == "hero_witch" else "warlock"
        for view in ["down", "side", "up"]:
            add(
                f"{prefix}_{view}",
                status="ready",
                category="hero",
                path=f"assets/heroes/lunar-v1/{src_prefix}_{view}.webp",
                display_w=83,
                display_h=120,
                source_w=166,
                source_h=240,
                pivot=(0.5, 1.0),
                hitbox={"w": 34, "h": 20, "offsetY": 0},
                label=f"{title} ({view})",
                note="Готовый ассет из povelitel-tayn (lunar-v1); в бою масштабируется до H=140.",
            )
            add(
                f"{prefix}_walk_{view}",
                status="ready",
                category="hero",
                path=f"assets/heroes/lunar-v1/{src_prefix}_walk_{view}.png",
                display_w=83,
                display_h=120,
                source_w=1328,
                source_h=240,
                pivot=(0.5, 1.0),
                hitbox={"w": 34, "h": 20, "offsetY": 0},
                label=f"{title} ходьба ({view}, 8 кадров)",
                note="8-кадровый spritesheet 166x240 из povelitel-tayn (lunar-v1).",
            )
        add(
            f"{prefix}_cast",
            status="placeholder",
            category="hero",
            path=f"assets/v2/heroes/{prefix}_cast.webp",
            display_w=120,
            display_h=140,
            pivot=(0.5, 1.0),
            label=f"{title}: поза каста",
            color=PALETTE["astral"] if prefix == "hero_witch" else PALETTE["ice"],
            accent=PALETTE["magic_amber"],
            shape="hero_cast",
            note="Опциональная боевая поза каста (Раздел 2 ТЗ v2.0).",
        )
        hero_victory_src = "assets/ui/victory/hero-witch.webp" if prefix == "hero_witch" else "assets/ui/victory/hero-warlock.webp"
        with Image.open(PUBLIC / hero_victory_src) as im:
            hvw, hvh = im.size
        add(
            f"{prefix}_portrait",
            status="temp_existing",
            category="portrait",
            path=hero_victory_src,
            replace_path=f"assets/v2/portraits/{prefix}_portrait.webp",
            display_w=128,
            display_h=128,
            source_w=hvw,
            source_h=hvh,
            pivot=(0.5, 0.5),
            label=f"Портрет: {title}",
            note="Готовый медальон победы из povelitel-tayn (центр кропается под круглый аватар).",
        )

    add(
        "ui_welcome_cover",
        status="ready",
        category="background",
        path="assets/ui/welcome-cover-lunar-v2.webp",
        display_w=540,
        display_h=960,
        source_w=1080,
        source_h=1920,
        pivot=(0.5, 0.5),
        label="Обложка загрузки v2",
        note="Готовая обложка из povelitel-tayn.",
    )

    def img_size(rel_path: str):
        with Image.open(PUBLIC / rel_path) as im:
            return im.size

    # ------------------------------------------------------------------
    # 2. ФОНЫ (Слой 0, 1080×1920 = 2× для 540×960, 9:16) — гибрид v1+v2
    # ------------------------------------------------------------------
    existing_backgrounds = {
        "bg_hub_cottage": "assets/city-rooms/coven-v1.webp",
        "bg_combat_mill": "assets/city-rooms/warehouse_a-v1.webp",
        "bg_combat_tower": "assets/chapter2/arena_lab.webp",
        "bg_combat_arena": "assets/chapter2/arena_duel.webp",
        "bg_world_map": "assets/world-map/world-map-v2.webp",
    }
    backgrounds = [
        ("bg_hub_cottage", "Хижина (Слой 0: пол/двор)", PALETTE["oak"], PALETTE["carpet"], "Уютный интерьер ковена из v1 (coven-v1.webp)."),
        ("bg_glade_1", "Поляна 1: Светлячковая опушка", PALETTE["spruce"], PALETTE["moss"], "Слой 0 (на сцене рендерится живой тайловый террейн v1)."),
        ("bg_glade_2", "Поляна 2: Грибная тропа", PALETTE["moss"], PALETTE["amber"], "Слой 0 (на сцене рендерится живой тайловый террейн v1)."),
        ("bg_glade_3", "Поляна 3: Зеркальный пруд", PALETTE["spruce"], PALETTE["ice"], "Слой 0 (на сцене рендерится живой тайловый террейн v1 + пруд)."),
        ("bg_glade_4_dusk", "Поляна 4: Старая мельница (сумерки)", PALETTE["wine"], PALETTE["shadow"], "Состояние до морального выбора."),
        ("bg_glade_4_bright", "Поляна 4: Старая мельница (светлая)", PALETTE["moss"], PALETTE["magic_amber"], "Преображённая поляна после изгнания духа."),
        ("bg_glade_4_pact", "Поляна 4: Старая мельница (уговор)", PALETTE["spruce"], PALETTE["lilac"], "Ночное состояние поляны при союзе с духом (Ночной цвет)."),
        ("bg_combat_forest", "Арена боя: Лунный лес", PALETTE["spruce"], PALETTE["moss"], "Боевой фон Полян 1–3 (достраивается живыми тайлами и деревьями v1)."),
        ("bg_combat_mill", "Арена боя: Старая мельница", PALETTE["oak"], PALETTE["amber"], "Боевой фон Поляны 4 и Жадного Мельника (warehouse_a-v1.webp)."),
        ("bg_combat_tower", "Арена боя: Башня испытаний", PALETTE["shadow"], PALETTE["astral"], "Боевой фон этажей Башни 1–25+ (arena_lab.webp)."),
        ("bg_combat_arena", "Арена боя: Соревновательная Арена", PALETTE["wine"], PALETTE["bronze"], "Боевой фон асинхронной Арены (arena_duel.webp)."),
        ("bg_world_map", "Карта Лунного края v2.0", PALETTE["oak"], PALETTE["cobble"], "Иллюстрированная карта Лунного края из v1 (world-map-v2.webp)."),
    ]
    for key, label, col, acc, note in backgrounds:
        repl = f"assets/v2/backgrounds/{key}.webp"
        if key in existing_backgrounds:
            src = existing_backgrounds[key]
            sw, sh = img_size(src)
            add(
                key,
                status="temp_existing",
                category="background",
                path=src,
                replace_path=repl,
                display_w=540,
                display_h=960,
                source_w=sw,
                source_h=sh,
                pivot=(0.5, 0.5),
                label=label,
                note=note,
            )
        else:
            add(
                key,
                status="placeholder",
                category="background",
                path=repl,
                display_w=540,
                display_h=960,
                source_w=1080,
                source_h=1920,
                pivot=(0.5, 0.5),
                label=label,
                color=col,
                accent=acc,
                shape="background",
                note=note,
            )

    # ------------------------------------------------------------------
    # 3. 7 ФАМИЛЬЯРОВ (5 базовых + 2 Мифических: idle, pass/ult, icon)
    # ------------------------------------------------------------------
    existing_familiars = {
        "fam_ash_wolf": "assets/monster-redesign/14.webp",
        "fam_mirror_lynx": "assets/monster-redesign/19.webp",
    }
    familiars = [
        ("fam_badger", "Моховой Барсук", 96, 96, PALETTE["moss"], PALETTE["cobble"], "Танк (Поляна 1). Эталон стиля v2.0."),
        ("fam_fox", "Искра-Лиса", 92, 90, PALETTE["amber"], PALETTE["fire"], "Урон (Поляна 2). Сухие искры."),
        ("fam_owl", "Лунная Сова", 88, 92, PALETTE["spruce"], PALETTE["ice"], "Поддержка (Поляна 3). Лунная метка + хил."),
        ("fam_raven", "Инеевый Ворон", 92, 94, PALETTE["ice"], PALETTE["spruce"], "Контроль (Поляна 4). Иней."),
        ("fam_hedgehog", "Тёрновый Ёж (Спорик)", 86, 84, PALETTE["carpet"], PALETTE["lilac"], "Брузер (1-й призыв Алтаря). Облако спор."),
        ("fam_ash_wolf", "Пепельный Волк (Миф.)", 132, 108, PALETTE["wine"], PALETTE["fire"], "Мифический (Неделя 1). Готовый арт волка из monster-redesign/14.webp."),
        ("fam_mirror_lynx", "Зеркальная Рысь (Миф.)", 128, 104, PALETTE["astral"], PALETTE["ice"], "Мифический (Неделя 2). Готовый арт из monster-redesign/19.webp."),
    ]
    for fid, name, dw, dh, col, acc, note in familiars:
        if fid in existing_familiars:
            src = existing_familiars[fid]
            sw, sh = img_size(src)
            add(
                f"{fid}_idle",
                status="temp_existing",
                category="familiar",
                path=src,
                replace_path=f"assets/v2/familiars/{fid}_idle.webp",
                display_w=dw,
                display_h=dh,
                source_w=sw,
                source_h=sh,
                pivot=(0.5, 1.0),
                hitbox={"w": round(dw * 0.55), "h": 22, "offsetY": 0},
                label=f"{name} (стойка)",
                note=note,
            )
            add(
                f"{fid}_pass",
                status="temp_existing",
                category="familiar",
                path=src,
                replace_path=f"assets/v2/familiars/{fid}_pass.webp",
                display_w=round(dw * 1.12),
                display_h=round(dh * 1.12),
                source_w=sw,
                source_h=sh,
                pivot=(0.5, 1.0),
                label=f"{name} (пас/приём)",
                note=f"Поза наложения «паса» (в Арт-ТЗ v1.1 также упоминается как {fid}_ult).",
            )
            add(
                f"{fid}_icon",
                status="temp_existing",
                category="icon_familiar",
                path=src,
                replace_path=f"assets/v2/familiars/{fid}_icon.webp",
                display_w=64,
                display_h=64,
                source_w=sw,
                source_h=sh,
                pivot=(0.5, 0.5),
                label=name,
                note=f"Портрет-иконка {name} из monster-redesign.",
            )
        else:
            add(
                f"{fid}_idle",
                status="placeholder",
                category="familiar",
                path=f"assets/v2/familiars/{fid}_idle.webp",
                display_w=dw,
                display_h=dh,
                pivot=(0.5, 1.0),
                hitbox={"w": round(dw * 0.55), "h": 22, "offsetY": 0},
                label=f"{name} (стойка)",
                color=col,
                accent=acc,
                shape="familiar",
                note=note,
            )
            add(
                f"{fid}_pass",
                status="placeholder",
                category="familiar",
                path=f"assets/v2/familiars/{fid}_pass.webp",
                display_w=round(dw * 1.15),
                display_h=round(dh * 1.1),
                pivot=(0.5, 1.0),
                label=f"{name} (пас/приём)",
                color=acc,
                accent=PALETTE["magic_amber"],
                shape="familiar_pass",
                note=f"Поза наложения «паса» (в Арт-ТЗ v1.1 также упоминается как {fid}_ult).",
            )
            add(
                f"{fid}_icon",
                status="placeholder",
                category="icon_familiar",
                path=f"assets/v2/familiars/{fid}_icon.webp",
                display_w=64,
                display_h=64,
                pivot=(0.5, 0.5),
                label=name,
                color=col,
                accent=acc,
                shape="portrait",
                note=f"Портрет-иконка {name} для отряда, Алтаря и HUD боя.",
            )

    # ------------------------------------------------------------------
    # 4. ВРАГИ И БОСС (4 базовых/элита + Жадный Мельник — monster-redesign v1)
    # ------------------------------------------------------------------
    enemies = [
        ("enemy_briar", "Колючий куст-воришка", "assets/monster-redesign/03.webp", 104, 118, "Поляна 1, Башня 1–8 (monster-redesign/03.webp)."),
        ("enemy_stump", "Лесной пень-громила", "assets/monster-redesign/04.webp", 122, 138, "Поляна 2, Башня 4–18 (monster-redesign/04.webp)."),
        ("enemy_wisp", "Болотный огонёк", "assets/monster-redesign/16.webp", 106, 122, "Поляна 3, Башня 8–22 (monster-redesign/16.webp)."),
        ("enemy_golem", "Мельничный голем (Элита)", "assets/monster-redesign/18.webp", 142, 152, "Поляна 4, Башня 12–25 (monster-redesign/18.webp)."),
    ]
    for eid, name, src, dw, dh, note in enemies:
        sw, sh = img_size(src)
        add(
            f"{eid}_idle",
            status="temp_existing",
            category="enemy",
            path=src,
            replace_path=f"assets/v2/enemies/{eid}_idle.webp",
            display_w=dw,
            display_h=dh,
            source_w=sw,
            source_h=sh,
            pivot=(0.5, 1.0),
            hitbox={"w": round(dw * 0.58), "h": 26, "offsetY": 0},
            label=name,
            note=note,
        )
        add(
            f"{eid}_icon",
            status="temp_existing",
            category="icon_enemy",
            path=src,
            replace_path=f"assets/v2/enemies/{eid}_icon.webp",
            display_w=64,
            display_h=64,
            source_w=sw,
            source_h=sh,
            pivot=(0.5, 0.5),
            label=name,
            note=f"Иконка бестиария / предбоя: {name}.",
        )

    boss_src = "assets/monster-redesign/05.webp"
    bsw, bsh = img_size(boss_src)
    add(
        "boss_miller_idle",
        status="temp_existing",
        category="boss",
        path=boss_src,
        replace_path="assets/v2/enemies/boss_miller_idle.webp",
        display_w=185,
        display_h=215,
        source_w=bsw,
        source_h=bsh,
        pivot=(0.5, 1.0),
        hitbox={"w": 110, "h": 40, "offsetY": 0},
        label="Жадный Мельник (Босс)",
        note="Босс Поляны 4 (monster-redesign/05.webp) и Башни Эт. 15/25.",
    )
    add(
        "boss_miller_telegraph",
        status="temp_existing",
        category="boss",
        path=boss_src,
        replace_path="assets/v2/enemies/boss_miller_telegraph.webp",
        display_w=200,
        display_h=225,
        source_w=bsw,
        source_h=bsh,
        pivot=(0.5, 1.0),
        label="Жадный Мельник (Удар Жернова)",
        note="Замах телеграфа 2.0 с перед «Ударом Жернова».",
    )
    add(
        "boss_miller_icon",
        status="temp_existing",
        category="icon_enemy",
        path=boss_src,
        replace_path="assets/v2/enemies/boss_miller_icon.webp",
        display_w=64,
        display_h=64,
        source_w=bsw,
        source_h=bsh,
        pivot=(0.5, 0.5),
        label="Жадный Мельник",
        note="Портрет босса для диалогов, предбоя и Гримуара.",
    )

    # ------------------------------------------------------------------
    # 5. NPC (Кот-хранитель + Заезжий торговец — готовый арт v1)
    # ------------------------------------------------------------------
    csw, csh = img_size("assets/sprites/cat_01.webp")
    add(
        "npc_cat_keeper",
        status="temp_existing",
        category="npc",
        path="assets/sprites/cat_01.webp",
        replace_path="assets/v2/npcs/npc_cat_keeper.webp",
        display_w=72,
        display_h=52,
        source_w=csw,
        source_h=csh,
        pivot=(0.5, 1.0),
        hitbox={"w": 36, "h": 18, "offsetY": 0},
        label="Кот-хранитель",
        note="Готовый спрайт из povelitel-tayn (Раздел 2).",
    )
    add(
        "portrait_cat_keeper",
        status="temp_existing",
        category="portrait",
        path="assets/sprites/cat_01.webp",
        replace_path="assets/v2/portraits/portrait_cat_keeper.webp",
        display_w=128,
        display_h=128,
        source_w=csw,
        source_h=csh,
        pivot=(0.5, 0.5),
        label="Портрет: Кот-хранитель",
        note="Готовый спрайт Кота из povelitel-tayn для диалогов.",
    )
    msw, msh = img_size("assets/sprites/npc_merchant.webp")
    add(
        "npc_trader",
        status="temp_existing",
        category="npc",
        path="assets/sprites/npc_merchant.webp",
        replace_path="assets/v2/npcs/npc_trader.webp",
        display_w=74,
        display_h=110,
        source_w=msw,
        source_h=msh,
        pivot=(0.5, 1.0),
        hitbox={"w": 42, "h": 22, "offsetY": 0},
        label="Заезжий торговец",
        note="Готовый спрайт торговца из povelitel-tayn (npc_merchant.webp).",
    )
    pmsw, pmsh = img_size("assets/sprites/portrait_merchant.webp")
    add(
        "portrait_trader",
        status="temp_existing",
        category="portrait",
        path="assets/sprites/portrait_merchant.webp",
        replace_path="assets/v2/portraits/portrait_trader.webp",
        display_w=128,
        display_h=128,
        source_w=pmsw,
        source_h=pmsh,
        pivot=(0.5, 0.5),
        label="Портрет: Заезжий торговец",
        note="Готовый портрет торговца из povelitel-tayn.",
    )

    # ------------------------------------------------------------------
    # 6. ПРОПСЫ, СТАНЦИИ ХИЖИНЫ, ПРЕГРАДЫ И УЗЛЫ РЕСУРСОВ
    # ------------------------------------------------------------------
    temp_props = [
        ("prop_cauldron", "assets/sprites/cauldron_01.webp", "assets/v2/props/prop_cauldron.webp", 70, 76, {"w": 52, "h": 24, "offsetY": 0}, "Котёл Возвышения и зелий (50–65% H)"),
        ("prop_altar_summon", "assets/sprites/lunar_altar_01.webp", "assets/v2/props/prop_altar_summon.webp", 96, 76, {"w": 76, "h": 28, "offsetY": 0}, "Алтарь Призыва (Лунный и Звёздный)"),
        ("prop_chest_closed", "assets/sprites/chest_01.webp", "assets/v2/props/prop_chest_closed.webp", 64, 54, {"w": 48, "h": 20, "offsetY": 0}, "Сундук тайника (закрыт)"),
        ("prop_chest_open", "assets/sprites/chest_01_open.webp", "assets/v2/props/prop_chest_open.webp", 64, 66, {"w": 48, "h": 20, "offsetY": 0}, "Сундук тайника (открыт)"),
        ("prop_notice_board", "assets/sprites/notice_board_01.webp", "assets/v2/props/prop_notice_board.webp", 78, 92, {"w": 56, "h": 22, "offsetY": 0}, "Доска поручений у крыльца"),
        ("prop_bramble_cursed", "assets/sprites/bramble_01.webp", "assets/v2/props/prop_bramble_cursed.webp", 96, 78, {"w": 76, "h": 30, "offsetY": 0}, "Проклятый терновник (под Огонь)"),
        ("prop_hot_spring", "assets/sprites/water_patch_01.webp", "assets/v2/props/prop_hot_spring.webp", 128, 70, {"w": 110, "h": 46, "offsetY": 0}, "Горячий ручей (преграда под Лёд)"),
        ("prop_frozen_spring", "assets/sprites/ice_floor_01.webp", "assets/v2/props/prop_frozen_spring.webp", 128, 70, {"w": 0, "h": 0, "offsetY": 0}, "Замёрзший ручей (проходим после Льда)"),
        ("prop_alien_seal", "assets/sprites/seal_sigil_lit.webp", "assets/v2/props/prop_alien_seal.webp", 86, 52, {"w": 0, "h": 0, "offsetY": 0}, "Улика «Чужая печать»"),
        ("prop_tree_autumn_1", "assets/sprites/tree_autumn_01.webp", "assets/v2/props/prop_tree_autumn_1.webp", 180, 270, {"w": 44, "h": 24, "offsetY": 0}, "Осеннее дерево 1 (225% H, хитбокс по стволу)"),
        ("prop_tree_autumn_2", "assets/sprites/tree_autumn_02.webp", "assets/v2/props/prop_tree_autumn_2.webp", 170, 260, {"w": 42, "h": 24, "offsetY": 0}, "Осеннее дерево 2 (215% H, хитбокс по стволу)"),
        ("prop_tree_dark_1", "assets/sprites/tree_dark_01.webp", "assets/v2/props/prop_tree_dark_1.webp", 185, 280, {"w": 46, "h": 24, "offsetY": 0}, "Хвойное/тёмное дерево 1 (233% H)"),
        ("prop_tree_dark_2", "assets/sprites/tree_dark_02.webp", "assets/v2/props/prop_tree_dark_2.webp", 175, 270, {"w": 44, "h": 24, "offsetY": 0}, "Хвойное/тёмное дерево 2 (225% H)"),
        ("prop_tower_portal", "assets/sprites/ancient_gate_01.webp", "assets/v2/props/prop_tower_portal.webp", 104, 114, {"w": 66, "h": 26, "offsetY": 0}, "Портал в Башню испытаний (ancient_gate_01.webp)"),
        ("prop_arena_gate", "assets/city-final/duel_circle-v1.webp", "assets/v2/props/prop_arena_gate.webp", 92, 62, {"w": 0, "h": 0, "offsetY": 0}, "Круг Арены (duel_circle-v1.webp)"),
        ("prop_investigation_wall", "assets/sprites/bookshelf_01.webp", "assets/v2/props/prop_investigation_wall.webp", 98, 86, {"w": 70, "h": 24, "offsetY": 0}, "Стена расследования / Гримуар (bookshelf_01.webp)"),
        ("prop_cottage_exterior", "assets/city-final/coven_exterior-v1.webp", "assets/v2/props/prop_cottage_exterior.webp", 310, 264, {"w": 240, "h": 52, "offsetY": 0}, "Крыльцо и фасад Хижины (coven_exterior-v1.webp)"),
        ("prop_old_mill", "assets/city-final/warehouse_a_exterior-v1.webp", "assets/v2/props/prop_old_mill.webp", 310, 190, {"w": 220, "h": 54, "offsetY": 0}, "Старая мельница (warehouse_a_exterior-v1.webp)"),
        ("node_lunar_herb", "assets/sprites/moon_herb_01.webp", "assets/v2/props/node_lunar_herb.webp", 56, 52, {"w": 36, "h": 16, "offsetY": 0}, "Узел: Лунная трава"),
        ("node_rune_dust", "assets/sprites/rune_sigil_01.webp", "assets/v2/props/node_rune_dust.webp", 64, 44, {"w": 42, "h": 18, "offsetY": 0}, "Узел: Руническая пыль"),
        ("node_glow_mushroom", "assets/sprites/mushroom_blue_01.webp", "assets/v2/props/node_glow_mushroom.webp", 54, 50, {"w": 36, "h": 16, "offsetY": 0}, "Узел: Светящийся гриб"),
        ("node_amber_resin", "assets/sprites/resin_log_01.webp", "assets/v2/props/node_amber_resin.webp", 74, 56, {"w": 54, "h": 22, "offsetY": 0}, "Узел: Янтарная смола"),
        ("node_silver_dew", "assets/sprites/moon_plant_01.webp", "assets/v2/props/node_silver_dew.webp", 60, 56, {"w": 36, "h": 16, "offsetY": 0}, "Узел: Серебряная роса (moon_plant_01.webp)"),
        ("node_lunar_shard", "assets/sprites/field_crystal.webp", "assets/v2/props/node_lunar_shard.webp", 58, 68, {"w": 40, "h": 18, "offsetY": 0}, "Узел: Лунный осколок (field_crystal.webp)"),
        ("node_mill_pollen", "assets/sprites/flower_white_01.webp", "assets/v2/props/node_mill_pollen.webp", 58, 54, {"w": 36, "h": 16, "offsetY": 0}, "Узел: Мельничная пыльца (flower_white_01.webp)"),
        ("node_night_bloom", "assets/sprites/flower_purple_01.webp", "assets/v2/props/node_night_bloom.webp", 60, 58, {"w": 36, "h": 16, "offsetY": 0}, "Узел: Ночной цвет (flower_purple_01.webp)"),
        ("prop_paper_bird", "assets/sprites/life_bird_1.webp", "assets/v2/props/prop_paper_bird.webp", 44, 34, {"w": 0, "h": 0, "offsetY": 0}, "Птичка-вестник дел (life_bird_1.webp)"),
    ]
    for key, src, repl, dw, dh, hb, label in temp_props:
        sw, sh = img_size(src)
        add(
            key,
            status="temp_existing",
            category="prop",
            path=src,
            replace_path=repl,
            display_w=dw,
            display_h=dh,
            source_w=sw,
            source_h=sh,
            pivot=(0.5, 1.0),
            hitbox=hb,
            label=label,
            note="Готовый спрайт из povelitel-tayn (replacePath сохранён для v2-арта).",
        )

    placeholder_props = [
        ("prop_spirit_tracks", "Призрачные следы", 90, 48, {"w": 0, "h": 0, "offsetY": 0}, PALETTE["ice"], PALETTE["astral"], "Проявляются волной «Взгляда сквозь морок»."),
    ]
    for key, label, dw, dh, hb, col, acc, note in placeholder_props:
        add(
            key,
            status="placeholder",
            category="prop",
            path=f"assets/v2/props/{key}.webp",
            display_w=dw,
            display_h=dh,
            pivot=(0.5, 1.0),
            hitbox=hb,
            label=label,
            color=col,
            accent=acc,
            shape="prop",
            note=note,
        )

    # ------------------------------------------------------------------
    # 7. ИКОНКИ: СТИХИИ, 10 ЗЕЛИЙ, 6 АМУЛЕТОВ, РЕСУРСЫ, ВАЛЮТЫ, «ПАСЫ»
    # ------------------------------------------------------------------
    temp_icons = [
        ("icon_gift_fire", "assets/sprites/icon_fire.webp", "assets/v2/icons/spells/icon_gift_fire.webp", "Стихия: Огонь"),
        ("icon_gift_ice", "assets/sprites/icon_ice.webp", "assets/v2/icons/spells/icon_gift_ice.webp", "Стихия: Лёд"),
        ("icon_gift_astral", "assets/sprites/icon_telekinesis.webp", "assets/v2/icons/spells/icon_gift_astral.webp", "Стихия: Астрал"),
        ("icon_gift_whirlwind", "assets/sprites/icon_cold_heart.webp", "assets/v2/icons/spells/icon_gift_whirlwind.webp", "Стихия: Вихрь"),
        ("icon_sight_sense", "assets/sprites/icon_inspect.webp", "assets/v2/icons/spells/icon_sight_sense.webp", "Взгляд сквозь морок"),
        ("icon_pot_smoke", "assets/sprites/icon_potion_stable.webp", "assets/v2/icons/potions/icon_pot_smoke.webp", "Дымовая склянка"),
        ("icon_pot_fury_spark", "assets/sprites/icon_potion_fire.webp", "assets/v2/icons/potions/icon_pot_fury_spark.webp", "Искра Ярости"),
        ("icon_pot_lunar_water", "assets/sprites/icon_potion_mana.webp", "assets/v2/icons/potions/icon_pot_lunar_water.webp", "Лунная вода"),
        ("icon_pot_frost_vial", "assets/sprites/icon_potion_brittle.webp", "assets/v2/icons/potions/icon_pot_frost_vial.webp", "Флакон Стужи"),
        ("icon_pot_fire_nectar", "assets/sprites/icon_potion_warm.webp", "assets/v2/icons/potions/icon_pot_fire_nectar.webp", "Горючий нектар"),
        ("icon_pot_second_breath", "assets/sprites/icon_potion_life.webp", "assets/v2/icons/potions/icon_pot_second_breath.webp", "Второе Дыхание"),
        ("icon_det_insight", "assets/sprites/icon_astral_lens.webp", "assets/v2/icons/potions/icon_det_insight.webp", "Настой Прозрения"),
        ("icon_det_truth", "assets/sprites/icon_drop.webp", "assets/v2/icons/potions/icon_det_truth.webp", "Капли Правды"),
        ("icon_det_sleep_mist", "assets/sprites/icon_potion_guard.webp", "assets/v2/icons/potions/icon_det_sleep_mist.webp", "Сонный туман"),
        ("icon_det_cleanse", "assets/sprites/icon_compound.webp", "assets/v2/icons/potions/icon_det_cleanse.webp", "Очищающий отвар"),
        ("icon_amu_ember", "assets/sprites/icon_ember.webp", "assets/v2/icons/amulets/icon_amu_ember.webp", "Уголёк очага"),
        ("icon_amu_frost", "assets/sprites/icon_amulet_frost.webp", "assets/v2/icons/amulets/icon_amu_frost.webp", "Осколок инея"),
        ("icon_amu_pendulum", "assets/sprites/icon_amulet_lunar.webp", "assets/v2/icons/amulets/icon_amu_pendulum.webp", "Лунный маятник"),
        ("icon_amu_oak", "assets/sprites/icon_amulet_forest.webp", "assets/v2/icons/amulets/icon_amu_oak.webp", "Корень дуба"),
        ("icon_amu_eye", "assets/sprites/icon_amulet_focus.webp", "assets/v2/icons/amulets/icon_amu_eye.webp", "Око чародея"),
        ("icon_amu_clover", "assets/sprites/icon_heart.webp", "assets/v2/icons/amulets/icon_amu_clover.webp", "Клевер удачи"),
        ("icon_res_lunar_herb", "assets/sprites/icon_moon_herb.webp", "assets/v2/icons/resources/icon_res_lunar_herb.webp", "Лунная трава"),
        ("icon_res_rune_dust", "assets/sprites/icon_dust.webp", "assets/v2/icons/resources/icon_res_rune_dust.webp", "Руническая пыль"),
        ("icon_res_glow_mushroom", "assets/sprites/icon_mushroom.webp", "assets/v2/icons/resources/icon_res_glow_mushroom.webp", "Светящийся гриб"),
        ("icon_res_amber_resin", "assets/sprites/icon_resin.webp", "assets/v2/icons/resources/icon_res_amber_resin.webp", "Янтарная смола"),
        ("icon_res_lunar_shard", "assets/sprites/icon_shard.webp", "assets/v2/icons/resources/icon_res_lunar_shard.webp", "Лунный осколок"),
        ("icon_cur_coins", "assets/sprites/icon_coin.webp", "assets/v2/icons/currency/icon_cur_coins.webp", "Монеты"),
        ("icon_cur_sapphires", "assets/sprites/icon_sapphire.webp", "assets/v2/icons/currency/icon_cur_sapphires.webp", "Сапфиры"),
        ("icon_cur_moon_energy", "assets/sprites/lunar_flame_01.webp", "assets/v2/icons/currency/icon_cur_moon_energy.webp", "Лунная сила"),
    ]
    for key, src, repl, label in temp_icons:
        sw, sh = img_size(src)
        add(
            key,
            status="temp_existing",
            category="icon",
            path=src,
            replace_path=repl,
            display_w=64,
            display_h=64,
            source_w=sw,
            source_h=sh,
            pivot=(0.5, 0.5),
            label=label,
            note="Готовая иконка из povelitel-tayn (replacePath сохранён для v2-арта).",
        )

    placeholder_icons = [
        # Недостающие ресурсы мира
        ("icon_res_silver_dew", "resources", "Серебряная роса", PALETTE["ice"], PALETTE["rank_white"], "icon_resource", "Ресурс Поляны 3."),
        ("icon_res_mill_pollen", "resources", "Мельничная пыльца", PALETTE["magic_amber"], PALETTE["amber"], "icon_resource", "Ресурс Поляны 4."),
        ("icon_res_night_bloom", "resources", "Ночной цвет", PALETTE["lilac"], PALETTE["astral"], "icon_resource", "Особый ресурс Поляны 4 (союз с духом)."),
        # Валюты и жетоны
        ("icon_cur_star_dust", "currency", "Звёздная пыль", PALETTE["astral"], PALETTE["magic_amber"], "icon_resource", "Конвертация осколков сверх 6★."),
        ("icon_token_lunar", "currency", "Лунный жетон", PALETTE["rank_blue"], PALETTE["rank_white"], "icon_token", "Жетон призыва Лунного Алтаря."),
        ("icon_token_star", "currency", "Звёздный жетон", PALETTE["rank_gold"], PALETTE["astral"], "icon_token", "Жетон призыва Звёздного Алтаря (Мифические)."),
        # Иконки «пасов» (меток состояния над врагами в бою)
        ("tag_frost", "tags", "Пас: Иней", PALETTE["ice"], PALETTE["rank_blue"], "icon_tag", "Метка Инея (Ворон / Флакон Стужи)."),
        ("tag_heat", "tags", "Пас: Искры/Жар", PALETTE["fire"], PALETTE["magic_amber"], "icon_tag", "Метка Сухих искр / Тлеющего пепла (Лиса / Волк / Нектар)."),
        ("tag_spores", "tags", "Пас: Споры", PALETTE["rank_green"], PALETTE["moss"], "icon_tag", "Метка Облака спор (Спорик)."),
        ("tag_lunar_mark", "tags", "Пас: Лунная метка", PALETTE["astral"], PALETTE["rank_white"], "icon_tag", "Лунная метка (Лунная Сова)."),
        ("tag_knockdown", "tags", "Пас: Сбивание", PALETTE["amber"], PALETTE["danger"], "icon_tag", "Сбивание с ног (Моховой Барсук)."),
        ("tag_mirror", "tags", "Пас: Зеркало", PALETTE["ice"], PALETTE["lilac"], "icon_tag", "Зеркальная метка (Зеркальная Рысь)."),
    ]
    for key, sub, label, col, acc, shape, note in placeholder_icons:
        add(
            key,
            status="placeholder",
            category=f"icon_{sub}",
            path=f"assets/v2/icons/{sub}/{key}.webp",
            display_w=64,
            display_h=64,
            pivot=(0.5, 0.5),
            label=label,
            color=col,
            accent=acc,
            shape=shape,
            note=note,
        )

    # ------------------------------------------------------------------
    # 8. UI 9-SLICE, РАМКИ РАНГОВ, ИСКРЫ МАГИИ И ЗНАЧКИ v2.0
    # ------------------------------------------------------------------
    temp_ui_existing = [
        ("ui_medallion_bronze", "assets/ui/craft-medallion-rounded.webp", "assets/v2/ui/ui_medallion_bronze.webp", 72, 72, "Бронзовый медальон нижней панели"),
        ("ui_portrait_frame", "assets/ui/craft-portrait.webp", "assets/v2/ui/ui_portrait_frame.webp", 76, 76, "Рамка портрета героя"),
        ("ui_icon_squad", "assets/ui/craft-bag.webp", "assets/v2/ui/ui_icon_squad.webp", 48, 48, "Значок: Отряд"),
        ("ui_icon_cauldron", "assets/sprites/icon_alchemy.webp", "assets/v2/ui/ui_icon_cauldron.webp", 48, 48, "Значок: Котёл"),
        ("ui_icon_grimoire", "assets/ui/craft-journal.webp", "assets/v2/ui/ui_icon_grimoire.webp", 48, 48, "Значок: Гримуар / Дела"),
        ("ui_icon_map", "assets/world-map/marker-forest-v2.webp", "assets/v2/ui/ui_icon_map.webp", 48, 48, "Значок: Карта / Поляны"),
        ("ui_icon_arena", "assets/sprites/icon_fight.webp", "assets/v2/ui/ui_icon_arena.webp", 48, 48, "Значок: Арена"),
        ("ui_icon_crown", "assets/sprites/icon_rating.webp", "assets/v2/ui/ui_icon_crown.webp", 48, 48, "Значок: Корона / Рейтинг"),
        ("ui_icon_archmage", "assets/sprites/icon_core.webp", "assets/v2/ui/ui_icon_archmage.webp", 48, 48, "Значок: Статус Архимага"),
        ("ui_icon_tower", "assets/sprites/icon_seal.webp", "assets/v2/ui/ui_icon_tower.webp", 48, 48, "Значок: Башня испытаний"),
        ("ui_icon_shop", "assets/sprites/icon_bank.webp", "assets/v2/ui/ui_icon_shop.webp", 48, 48, "Значок: Магазин"),
    ]
    for key, src, repl, dw, dh, label in temp_ui_existing:
        sw, sh = img_size(src)
        add(
            key,
            status="temp_existing",
            category="ui",
            path=src,
            replace_path=repl,
            display_w=dw,
            display_h=dh,
            source_w=sw,
            source_h=sh,
            pivot=(0.5, 0.5),
            label=label,
            note="Готовый UI-ассет из povelitel-tayn (replacePath сохранён для v2-арта).",
        )

    ui_9s = [
        ("ui_panel_oak_9s", "Панель: Тёмный дуб (9-slice)", 128, 128, PALETTE["oak"], PALETTE["bronze"], [36, 36, 36, 36], "Основное окно HTML/CSS поверх Canvas."),
        ("ui_panel_parchment_9s", "Карточка: Свиток (9-slice)", 128, 128, PALETTE["cobble"], PALETTE["oak"], [28, 28, 28, 28], "Внутренние карточки рецептов, дел и отряда."),
        ("ui_btn_emerald_9s", "Кнопка: Изумрудная (9-slice)", 140, 56, PALETTE["emerald"], PALETTE["bronze"], [24, 24, 24, 24], "Главная кнопка усиления / варки / боя (#2E7D4F)."),
        ("ui_btn_bronze_9s", "Кнопка: Бронзовая (9-slice)", 140, 56, PALETTE["oak"], PALETTE["bronze"], [24, 24, 24, 24], "Вторичная кнопка и вкладки."),
        ("ui_btn_gold_9s", "Кнопка: Золотая CTA (9-slice)", 140, 56, PALETTE["rank_gold"], PALETTE["oak"], [24, 24, 24, 24], "Возвысить / Призыв ×10 / Магазин."),
        ("ui_bar_frame_9s", "Рамка прогресс-бара (9-slice)", 140, 28, PALETTE["shadow"], PALETTE["bronze"], [16, 16, 16, 16], "Полосы HP, гаранта Алтаря и Статуса Архимага."),
    ]
    for key, label, dw, dh, col, acc, s9, note in ui_9s:
        add(
            key,
            status="placeholder",
            category="ui_9slice",
            path=f"assets/v2/ui/{key}.webp",
            display_w=dw,
            display_h=dh,
            pivot=(0.5, 0.5),
            slice9=s9,
            label=label,
            color=col,
            accent=acc,
            shape="ui_9slice",
            note=note,
        )

    ui_misc = [
        ("ui_spark_empty", "Искра магии (пустая)", 44, 44, PALETTE["shadow"], PALETTE["bronze"], "ui_spark_empty", "Пустая ячейка шкалы Искр боя."),
        ("ui_spark_full", "Искра магии (полная)", 44, 44, PALETTE["magic_amber"], PALETTE["fire"], "ui_spark_full", "Заполненная Искра магии боя."),
        ("ui_star_empty", "Звезда (пустая)", 32, 32, PALETTE["shadow"], PALETTE["bronze"], "ui_star_empty", "Лестница звёзд 1★–6★."),
        ("ui_star_full", "Звезда (активная)", 32, 32, PALETTE["magic_amber"], PALETTE["rank_gold"], "ui_star_full", "Активная звезда фамильяра."),
        ("ui_aura_6star_gold", "Золотая аура 6★ Абсолют", 140, 140, PALETTE["rank_gold"], PALETTE["magic_amber"], "vfx_ring", "Свечение 6★ Абсолют в бою и на Арене."),
        ("ui_rank_frame_white", "Рамка ранга: Белый", 80, 80, PALETTE["rank_white"], PALETTE["oak"], "ui_frame", "Ранг Котла Белый (#EAE2D3)."),
        ("ui_rank_frame_green", "Рамка ранга: Зелёный", 80, 80, PALETTE["rank_green"], PALETTE["oak"], "ui_frame", "Ранг Котла Зелёный (#5EC46A)."),
        ("ui_rank_frame_blue", "Рамка ранга: Синий", 80, 80, PALETTE["rank_blue"], PALETTE["oak"], "ui_frame", "Ранг Котла Синий (#4DA3F5)."),
        ("ui_rank_frame_purple", "Рамка ранга: Фиолетовый", 80, 80, PALETTE["rank_purple"], PALETTE["oak"], "ui_frame", "Ранг Котла Фиолетовый (#A86BF5)."),
        ("ui_rank_frame_gold", "Рамка ранга: Золотой", 80, 80, PALETTE["rank_gold"], PALETTE["oak"], "ui_frame", "Ранг Котла Золотой (#F59B42)."),
    ]
    for key, label, dw, dh, col, acc, shape, note in ui_misc:
        add(
            key,
            status="placeholder",
            category="ui",
            path=f"assets/v2/ui/{key}.webp",
            display_w=dw,
            display_h=dh,
            pivot=(0.5, 0.5),
            label=label,
            color=col,
            accent=acc,
            shape=shape,
            note=note,
        )

    # ------------------------------------------------------------------
    # 9. VFX (снаряды эволюций героя, телеграф, волна чутья, реакции, призыв)
    # ------------------------------------------------------------------
    vfx_list = [
        ("vfx_bolt_stage1", "Выстрел героя: Ст. 1 (искра)", 48, 48, PALETTE["magic_amber"], PALETTE["rank_white"], "vfx_bolt", "Базовая атака Ст. 1–4."),
        ("vfx_bolt_stage5", "Выстрел героя: Ст. 5 (комета)", 64, 48, PALETTE["rank_gold"], PALETTE["magic_amber"], "vfx_bolt", "Эволюция Ст. 5 (1.25/с)."),
        ("vfx_bolt_stage10", "Выстрел героя: Ст. 10–20 (сгусток)", 76, 56, PALETTE["fire"], PALETTE["astral"], "vfx_bolt", "Эволюция Ст. 10 (+15%) и Ст. 20 (двойной залп)."),
        ("vfx_bolt_stage30_homing", "Выстрел героя: Ст. 30 (веер + искра)", 88, 64, PALETTE["astral"], PALETTE["magic_amber"], "vfx_bolt", "Эволюция Ст. 30 (тройной веер + самонаведение)."),
        ("vfx_telegraph_circle", "Телеграф босса (красный круг)", 180, 100, PALETTE["danger"], PALETTE["magic_amber"], "vfx_ring", "2.0 с предупреждение «Удара Жернова» (#FF3B4E)."),
        ("vfx_sight_wave", "Волна «Взгляда сквозь морок»", 160, 160, PALETTE["ice"], PALETTE["magic_amber"], "vfx_ring", "3-секундная подсветка скрытых следов и улик."),
        ("vfx_reaction_burst", "Вспышка стихийной реакции", 140, 140, PALETTE["fire"], PALETTE["magic_amber"], "vfx_burst", "Эффект срабатывания 6 стихийных реакций."),
        ("vfx_summon_flash", "Вспышка рун Алтаря", 160, 160, PALETTE["astral"], PALETTE["rank_gold"], "vfx_burst", "Вспышка призыва Лунного/Звёздного Алтаря."),
    ]
    for key, label, dw, dh, col, acc, shape, note in vfx_list:
        add(
            key,
            status="placeholder",
            category="vfx",
            path=f"assets/v2/vfx/{key}.webp",
            display_w=dw,
            display_h=dh,
            pivot=(0.5, 0.5),
            label=label,
            color=col,
            accent=acc,
            shape=shape,
            note=note,
        )

    # ------------------------------------------------------------------
    # 10. ГИБРИД v1+v2 — ЖИВОЙ МИР (ТАЙЛЫ, ДЕКОР, ЖИВНОСТЬ, КАРТА, ПОБЕДА)
    # ------------------------------------------------------------------
    living_world_ready = [
        # Бесшовные тайлы земли и троп
        ("tile_grass", "terrain", "assets/sprites/grass_ground_01.webp", 256, 256, (0.5, 0.5), None, "Тайл лесной травы v1"),
        ("tile_dirt", "terrain", "assets/sprites/dirt_path_01.webp", 192, 192, (0.5, 0.5), None, "Тайл земляной тропы v1"),
        ("tile_stone", "terrain", "assets/sprites/stone_path_01.webp", 192, 192, (0.5, 0.5), None, "Тайл каменной мостовой v1"),
        ("tile_water", "terrain", "assets/sprites/swamp_water_01.webp", 192, 192, (0.5, 0.5), None, "Тайл лесной воды v1"),
        ("tile_grave", "terrain", "assets/sprites/grave_ground_01.webp", 256, 256, (0.5, 0.5), None, "Тайл сумеречной травы v1"),
        # Природный декор
        ("decor_bush_1", "decor", "assets/sprites/bush_01.webp", 82, 70, (0.5, 1.0), {"w": 46, "h": 18, "offsetY": 0}, "Куст 1"),
        ("decor_bush_2", "decor", "assets/sprites/bush_02.webp", 78, 66, (0.5, 1.0), {"w": 44, "h": 18, "offsetY": 0}, "Куст 2"),
        ("decor_flower_purple", "decor", "assets/sprites/flower_purple_01.webp", 44, 42, (0.5, 1.0), None, "Сиреневые цветы"),
        ("decor_flower_white", "decor", "assets/sprites/flower_white_01.webp", 44, 42, (0.5, 1.0), None, "Белые цветы"),
        ("decor_campfire", "decor", "assets/sprites/campfire_01.webp", 66, 58, (0.5, 1.0), {"w": 42, "h": 20, "offsetY": 0}, "Костёр"),
        ("decor_lantern_1", "decor", "assets/sprites/lantern_01.webp", 30, 102, (0.5, 1.0), {"w": 20, "h": 14, "offsetY": 0}, "Садовый фонарь"),
        ("decor_lantern_2", "decor", "assets/sprites/lantern_02.webp", 54, 106, (0.5, 1.0), {"w": 24, "h": 16, "offsetY": 0}, "Кованый фонарь"),
        ("decor_birch", "decor", "assets/sprites/birch_01.webp", 120, 270, (0.5, 1.0), {"w": 36, "h": 22, "offsetY": 0}, "Берёза"),
        ("decor_reeds", "decor", "assets/sprites/reeds_01.webp", 64, 70, (0.5, 1.0), None, "Камыш у пруда"),
        ("decor_rock_small", "decor", "assets/sprites/rock_small_01.webp", 54, 44, (0.5, 1.0), {"w": 36, "h": 18, "offsetY": 0}, "Лесной камень"),
        ("decor_rock_medium", "decor", "assets/sprites/rock_medium_01.webp", 92, 70, (0.5, 1.0), {"w": 66, "h": 26, "offsetY": 0}, "Валун"),
        ("decor_mush_red", "decor", "assets/sprites/mushroom_red_01.webp", 48, 36, (0.5, 1.0), None, "Красные грибы"),
        ("decor_mush_brown", "decor", "assets/sprites/mushrooms_brown_01.webp", 56, 44, (0.5, 1.0), None, "Лесные грибы"),
        ("decor_bridge", "decor", "assets/sprites/wooden_bridge_01.webp", 148, 118, (0.5, 1.0), None, "Деревянный мостик"),
        ("decor_signpost", "decor", "assets/sprites/signpost_01.webp", 52, 88, (0.5, 1.0), {"w": 26, "h": 16, "offsetY": 0}, "Указатель тропы"),
        # Живой мир (птицы, зайцы, белки, листья)
        ("life_bird_1", "wildlife", "assets/sprites/life_bird_1.webp", 44, 32, (0.5, 0.5), None, "Птица (кадр 1)"),
        ("life_bird_2", "wildlife", "assets/sprites/life_bird_2.webp", 44, 32, (0.5, 0.5), None, "Птица (кадр 2)"),
        ("life_bird_3", "wildlife", "assets/sprites/life_bird_3.webp", 44, 32, (0.5, 0.5), None, "Птица (кадр 3)"),
        ("life_rabbit_1", "wildlife", "assets/sprites/life_rabbit_1.webp", 44, 32, (0.5, 1.0), None, "Заяц (кадр 1)"),
        ("life_rabbit_2", "wildlife", "assets/sprites/life_rabbit_2.webp", 44, 32, (0.5, 1.0), None, "Заяц (кадр 2)"),
        ("life_rabbit_3", "wildlife", "assets/sprites/life_rabbit_3.webp", 44, 32, (0.5, 1.0), None, "Заяц (кадр 3)"),
        ("life_squirrel_1", "wildlife", "assets/sprites/life_squirrel_1.webp", 44, 34, (0.5, 1.0), None, "Белка (кадр 1)"),
        ("life_squirrel_2", "wildlife", "assets/sprites/life_squirrel_2.webp", 44, 34, (0.5, 1.0), None, "Белка (кадр 2)"),
        ("life_squirrel_3", "wildlife", "assets/sprites/life_squirrel_3.webp", 44, 34, (0.5, 1.0), None, "Белка (кадр 3)"),
        ("life_leaf", "wildlife", "assets/sprites/life_leaf.webp", 18, 12, (0.5, 0.5), None, "Падающий осенний лист"),
        # Маркеры иллюстрированной карты мира v1
        ("map_marker_forest", "ui_map", "assets/world-map/marker-forest-v2.webp", 56, 56, (0.5, 0.5), None, "Метка: Лунный лес"),
        ("map_marker_city", "ui_map", "assets/world-map/marker-city-v2.webp", 56, 56, (0.5, 0.5), None, "Метка: Ведьмин городок"),
        ("map_marker_grove", "ui_map", "assets/world-map/marker-grove-v2.webp", 56, 56, (0.5, 0.5), None, "Метка: Стеклянная роща"),
        ("map_marker_frostwood", "ui_map", "assets/world-map/marker-frostwood-v2.webp", 56, 56, (0.5, 0.5), None, "Метка: Морозный бор"),
        ("map_marker_graveyard", "ui_map", "assets/world-map/marker-graveyard-v2.webp", 56, 56, (0.5, 0.5), None, "Метка: Старая мельница"),
        ("map_current_ribbon", "ui_map", "assets/world-map/current-ribbon-v2.webp", 84, 30, (0.5, 0.5), None, "Лента текущей локации"),
        # Экран победы v1
        ("ui_victory_witch", "ui_victory", "assets/ui/victory/hero-witch.webp", 360, 144, (0.5, 0.5), None, "Герб победы (Ведьма)"),
        ("ui_victory_warlock", "ui_victory", "assets/ui/victory/hero-warlock.webp", 360, 144, (0.5, 0.5), None, "Герб победы (Колдун)"),
        ("ui_victory_panel", "ui_victory", "assets/ui/victory/panel.webp", 360, 420, (0.5, 0.5), None, "Деревянная рама победы"),
        ("ui_victory_button", "ui_victory", "assets/ui/victory/button.webp", 260, 86, (0.5, 0.5), None, "Кнопка победы"),
        ("ui_victory_xp", "ui_victory", "assets/ui/victory/experience.webp", 48, 48, (0.5, 0.5), None, "Иконка опыта/награды"),
    ]
    for key, cat, src, dw, dh, piv, hb, label in living_world_ready:
        sw, sh = img_size(src)
        add(
            key,
            status="ready",
            category=cat,
            path=src,
            display_w=dw,
            display_h=dh,
            source_w=sw,
            source_h=sh,
            pivot=piv,
            hitbox=hb,
            label=label,
            note="Готовый арт живого мира и интерфейса из povelitel-tayn (гибрид v1+v2).",
        )

    return assets


def draw_centered_lines(draw, cx, cy, lines, font, fill, stroke=(20, 12, 8, 230), stroke_w=2, line_gap=4):
    bboxes = [draw.textbbox((0, 0), ln, font=font, stroke_width=stroke_w) for ln in lines]
    heights = [b[3] - b[1] for b in bboxes]
    total_h = sum(heights) + line_gap * max(0, len(lines) - 1)
    y = cy - total_h / 2
    for ln, b, h in zip(lines, bboxes, heights):
        w = b[2] - b[0]
        draw.text((cx - w / 2, y), ln, font=font, fill=fill, stroke_width=stroke_w, stroke_fill=stroke)
        y += h + line_gap


def wrap_text(text: str, max_chars: int):
    words = text.split()
    lines, cur = [], ""
    for w in words:
        if cur and len(cur) + 1 + len(w) > max_chars:
            lines.append(cur)
            cur = w
        else:
            cur = f"{cur} {w}".strip()
    if cur:
        lines.append(cur)
    return lines[:3]


def render_placeholder(key: str, entry: dict, out_path: Path):
    w, h = entry["sourceW"], entry["sourceH"]
    r = entry["_render"]
    col = hex_rgba(r["color"])
    acc = hex_rgba(r["accent"])
    shape = r["shape"]
    label = entry["label"]

    if shape == "background":
        img = Image.new("RGBA", (w, h), hex_rgba(PALETTE["shadow"]))
        draw = ImageDraw.Draw(img, "RGBA")
        # Вертикальный атмосферный градиент (Слой 0, строго непрозрачный)
        top_c = mix_color(col, hex_rgba(PALETTE["shadow"]), 0.45)
        bot_c = mix_color(acc, hex_rgba(PALETTE["shadow"]), 0.35)
        for step in range(0, h, 8):
            t = step / max(1, h - 1)
            c = mix_color(top_c, bot_c, t)
            draw.rectangle([0, step, w, step + 8], fill=c)
        # Мягкая центральная поляна / проходимая область (3/4 ортография, без дыр в альфе)
        mid_c = mix_color(top_c, bot_c, 0.5)
        clearing_c = mix_color(mid_c, hex_rgba(PALETTE["cobble"]), 0.16)
        grid_c = mix_color(mid_c, hex_rgba(PALETTE["rank_white"]), 0.10)
        safe_c = mix_color(mid_c, hex_rgba(PALETTE["bronze"]), 0.45)
        draw.ellipse([w * 0.12, h * 0.20, w * 0.88, h * 0.84], fill=clearing_c, outline=safe_c, width=4)
        # Сетка масштаба 120 px (2×60)
        for gx in range(0, w, 120):
            draw.line([(gx, 0), (gx, h)], fill=grid_c, width=1)
        for gy in range(0, h, 120):
            draw.line([(0, gy), (w, gy)], fill=grid_c, width=1)
        # Безопасные зоны HUD (верх 160 px, низ 220 px в 2×)
        draw.rectangle([20, 20, w - 20, 170], outline=safe_c, width=3)
        draw.rectangle([20, h - 230, w - 20, h - 20], outline=safe_c, width=3)
        f_small = load_font(24, bold=False)
        draw.text((40, 38), "HUD SAFE TOP", font=f_small, fill=safe_c)
        draw.text((40, h - 210), "HUD SAFE BOTTOM", font=f_small, fill=safe_c)
        # Компактная табличка-заглушка вверху, чтобы центр поляны/боя оставался чистым под персонажей
        box = [w * 0.10, h * 0.105, w * 0.90, h * 0.195]
        draw.rounded_rectangle(box, radius=22, fill=hex_rgba(PALETTE["oak"]), outline=hex_rgba(PALETTE["bronze"]), width=4)
        draw_centered_lines(
            draw,
            w / 2,
            h * 0.135,
            wrap_text(label, 28),
            load_font(30, bold=True),
            hex_rgba(PALETTE["rank_white"]),
        )
        draw_centered_lines(
            draw,
            w / 2,
            h * 0.175,
            [f"{key} • {w}×{h} • PLACEHOLDER (заменить артом из ChatGPT)"],
            load_font(20, bold=False),
            hex_rgba(PALETTE["magic_amber"]),
        )
    else:
        img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        draw = ImageDraw.Draw(img, "RGBA")
        cx, cy = w / 2, h / 2

        if shape in ("familiar", "familiar_pass", "enemy", "boss", "entity", "hero_cast", "prop"):
            # Контактная тень / опора у pivot (0.5, 1.0)
            hb = entry.get("hitbox") or {"w": entry["displayW"] * 0.5, "h": 20}
            hbw = max(24, hb.get("w", 30) * 2)
            hbh = max(14, hb.get("h", 16) * 2)
            if hb.get("w", 0) > 0:
                draw.ellipse([cx - hbw / 2, h - hbh - 4, cx + hbw / 2, h - 4], fill=(20, 12, 8, 120), outline=hex_rgba(PALETTE["bronze"], 180), width=2)
            # Силуэт объекта
            pad_x = max(8, int(w * 0.08))
            pad_top = max(8, int(h * 0.06))
            pad_bot = max(10, int(h * 0.08))
            rad = max(12, min(w, h) // 5)
            body_fill = (col[0], col[1], col[2], 225)
            border_c = acc if shape in ("boss", "familiar_pass", "hero_cast") else hex_rgba(PALETTE["bronze"])
            border_w = 5 if shape in ("boss", "familiar_pass") else 3
            draw.rounded_rectangle([pad_x, pad_top, w - pad_x, h - pad_bot], radius=rad, fill=body_fill, outline=border_c, width=border_w)
            # Верхний «блик» / голова или корона
            inner_r = max(10, min(w, h) // 6)
            draw.ellipse([cx - inner_r, pad_top + inner_r * 0.4, cx + inner_r, pad_top + inner_r * 2.4], fill=(acc[0], acc[1], acc[2], 190), outline=(255, 255, 255, 160), width=2)
            # Метка pivot (0.5, 1.0)
            draw.line([(cx - 8, h - 3), (cx + 8, h - 3)], fill=hex_rgba(PALETTE["magic_amber"]), width=2)
            draw.line([(cx, h - 11), (cx, h - 1)], fill=hex_rgba(PALETTE["magic_amber"]), width=2)
            # Подпись
            fsize = max(12, min(24, int(w / 9)))
            draw_centered_lines(
                draw,
                cx,
                cy + h * 0.06,
                wrap_text(label, max(8, int(w / (fsize * 0.95)))),
                load_font(fsize, bold=True),
                hex_rgba(PALETTE["rank_white"]),
                stroke_w=2,
            )
            tag_f = load_font(max(10, min(16, int(w / 13))), bold=False)
            draw_centered_lines(
                draw,
                cx,
                h - pad_bot - max(12, int(h * 0.08)),
                [f"TMP {entry['displayW']}×{entry['displayH']}"],
                tag_f,
                hex_rgba(PALETTE["magic_amber"]),
                stroke_w=1,
            )

        elif shape == "ui_9slice":
            s9 = entry.get("slice9", [24, 24, 24, 24])
            draw.rounded_rectangle([4, 4, w - 5, h - 5], radius=18, fill=(col[0], col[1], col[2], 240), outline=acc, width=6)
            draw.rounded_rectangle([14, 14, w - 15, h - 15], radius=10, outline=(255, 240, 200, 90), width=2)
            # Угловые направляющие 9-slice
            l, t, ri, b = s9
            guide_c = mix_color(col, hex_rgba(PALETTE["magic_amber"]), 0.35)
            for x0 in (l, w - ri):
                draw.line([(x0, 14), (x0, h - 14)], fill=guide_c, width=1)
            for y0 in (t, h - b):
                draw.line([(14, y0), (w - 14, y0)], fill=guide_c, width=1)
            fsize = max(11, min(16, int(min(w, h) / 6.5)))
            draw_centered_lines(draw, cx, cy, wrap_text(label, 14), load_font(fsize, bold=True), hex_rgba(PALETTE["rank_white"]), stroke_w=2)

        elif shape == "ui_frame":
            bw = max(10, w // 12)
            draw.rounded_rectangle([4, 4, w - 5, h - 5], radius=18, fill=(0, 0, 0, 0), outline=col, width=bw)
            draw.rounded_rectangle([bw + 2, bw + 2, w - bw - 3, h - bw - 3], radius=10, outline=acc, width=3)
            # Угловые камни
            for px, py in [(12, 12), (w - 12, 12), (12, h - 12), (w - 12, h - 12)]:
                draw.ellipse([px - 7, py - 7, px + 7, py + 7], fill=col, outline=(255, 255, 255, 200), width=2)
            draw_centered_lines(draw, cx, h - 18, [label.split(":")[-1].strip()], load_font(14, bold=True), col, stroke_w=2)

        elif shape in ("ui_spark_empty", "ui_spark_full", "ui_star_empty", "ui_star_full"):
            pts = []
            spikes = 4 if "spark" in shape else 5
            r_out = min(w, h) * 0.44
            r_in = r_out * (0.36 if spikes == 4 else 0.46)
            for i in range(spikes * 2):
                ang = -math.pi / 2 + i * math.pi / spikes
                rad = r_out if i % 2 == 0 else r_in
                pts.append((cx + math.cos(ang) * rad, cy + math.sin(ang) * rad))
            filled = "full" in shape
            fill_c = col if filled else (col[0], col[1], col[2], 140)
            draw.polygon(pts, fill=fill_c, outline=acc, width=4 if filled else 3)
            if filled:
                draw.ellipse([cx - r_in * 0.5, cy - r_in * 0.5, cx + r_in * 0.5, cy + r_in * 0.5], fill=(255, 255, 240, 220))

        elif shape in ("vfx_ring", "vfx_burst", "vfx_bolt"):
            if shape == "vfx_ring":
                draw.ellipse([10, 10, w - 10, h - 10], fill=(col[0], col[1], col[2], 45), outline=col, width=8)
                draw.ellipse([w * 0.16, h * 0.16, w * 0.84, h * 0.84], outline=acc, width=4)
                for i in range(8):
                    a = i * math.pi / 4
                    draw.line([(cx + math.cos(a) * w * 0.34, cy + math.sin(a) * h * 0.34), (cx + math.cos(a) * w * 0.46, cy + math.sin(a) * h * 0.46)], fill=acc, width=3)
            elif shape == "vfx_burst":
                for i in range(12):
                    a = i * math.pi / 6
                    r1 = min(w, h) * (0.46 if i % 2 == 0 else 0.30)
                    draw.line([(cx, cy), (cx + math.cos(a) * r1, cy + math.sin(a) * r1)], fill=col if i % 2 == 0 else acc, width=6)
                r0 = min(w, h) * 0.22
                draw.ellipse([cx - r0, cy - r0, cx + r0, cy + r0], fill=(255, 250, 230, 230), outline=col, width=5)
            else:
                # Горизонтальный снаряд/комета
                draw.polygon([(w * 0.10, cy), (w * 0.68, h * 0.22), (w * 0.92, cy), (w * 0.68, h * 0.78)], fill=(col[0], col[1], col[2], 220), outline=acc, width=4)
                r0 = min(w, h) * 0.18
                draw.ellipse([w * 0.68 - r0, cy - r0, w * 0.68 + r0, cy + r0], fill=(255, 255, 240, 240))
            draw_centered_lines(draw, cx, h - 18, [key.replace("vfx_", "")], load_font(max(11, min(16, w // 12)), bold=True), hex_rgba(PALETTE["rank_white"]), stroke_w=2)

        else:
            # Иконки и портреты (portrait, icon_spell, icon_potion, icon_amulet, icon_resource, icon_token, icon_tag, icon_badge)
            pad = max(6, int(w * 0.06))
            if shape == "portrait":
                draw.rounded_rectangle([pad, pad, w - pad, h - pad], radius=max(14, w // 6), fill=(col[0], col[1], col[2], 240), outline=acc, width=5)
                # Силуэт бюста
                r_head = w * 0.17
                draw.ellipse([cx - r_head, h * 0.17, cx + r_head, h * 0.17 + r_head * 2], fill=(acc[0], acc[1], acc[2], 180))
                draw.pieslice([w * 0.18, h * 0.48, w * 0.82, h * 1.05], 180, 360, fill=(acc[0], acc[1], acc[2], 140))
            elif shape == "icon_potion":
                draw.ellipse([pad, pad, w - pad, h - pad], fill=hex_rgba(PALETTE["oak"], 220), outline=hex_rgba(PALETTE["bronze"]), width=4)
                # Колба зелья
                draw.rectangle([cx - w * 0.10, h * 0.16, cx + w * 0.10, h * 0.34], fill=hex_rgba(PALETTE["cobble"]), outline=(255, 255, 255, 180), width=2)
                draw.ellipse([w * 0.24, h * 0.32, w * 0.76, h * 0.82], fill=(col[0], col[1], col[2], 235), outline=acc, width=4)
            elif shape == "icon_amulet":
                draw.ellipse([pad, pad, w - pad, h - pad], fill=hex_rgba(PALETTE["shadow"], 220), outline=hex_rgba(PALETTE["bronze"]), width=4)
                pts = [(cx, h * 0.14), (w * 0.78, cy), (cx, h * 0.86), (w * 0.22, cy)]
                draw.polygon(pts, fill=(col[0], col[1], col[2], 235), outline=acc, width=4)
            elif shape == "icon_tag":
                draw.rounded_rectangle([pad, pad, w - pad, h - pad], radius=22, fill=(col[0], col[1], col[2], 235), outline=(255, 255, 255, 230), width=5)
            else:
                draw.ellipse([pad, pad, w - pad, h - pad], fill=(col[0], col[1], col[2], 235), outline=acc, width=5)

            fsize = max(11, min(18, int(w / 8.5)))
            lines = wrap_text(label.replace("Портрет: ", "").replace("Пас: ", "").replace("Значок: ", ""), 11)
            draw_centered_lines(draw, cx, cy + (h * 0.18 if shape == "portrait" else 0), lines, load_font(fsize, bold=True), hex_rgba(PALETTE["rank_white"]), stroke_w=2)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path, "WEBP", quality=86, method=4)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--force", action="store_true", help="Перегенерировать все placeholder-файлы")
    parser.add_argument("--check", action="store_true", help="Проверить существование и целостность всех ассетов манифеста")
    args = parser.parse_args()

    catalog = build_catalog()

    if args.check:
        if not MANIFEST_PATH.exists():
            print(f"MISSING manifest: {MANIFEST_PATH}")
            return 1
        data = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
        missing = []
        for k, entry in data["assets"].items():
            p = PUBLIC / entry["path"]
            if not p.exists():
                missing.append(f"{k} -> {entry['path']}")
            else:
                with Image.open(p) as im:
                    im.verify()
        if missing:
            print(f"FAIL: missing {len(missing)} assets:\n  " + "\n  ".join(missing[:20]))
            return 1
        counts = {}
        for e in data["assets"].values():
            counts[e["status"]] = counts.get(e["status"], 0) + 1
        print(f"OK: {len(data['assets'])} assets verified ({counts})")
        return 0

    created = 0
    skipped = 0
    clean_assets = {}
    for k, entry in catalog.items():
        if entry["status"] == "placeholder":
            out_path = PUBLIC / entry["path"]
            if args.force or not out_path.exists():
                render_placeholder(k, entry, out_path)
                created += 1
            else:
                skipped += 1
        else:
            p = PUBLIC / entry["path"]
            if not p.exists():
                raise FileNotFoundError(f"Expected existing asset not found: {p} (key={k})")
        clean_assets[k] = {fk: fv for fk, fv in entry.items() if not fk.startswith("_")}

    manifest = {
        "version": "2.0.0",
        "viewport": {"width": 540, "height": 960, "aspect": "9:16"},
        "palette": PALETTE,
        "fonts": {
            "heading": {"family": "Philosopher", "package": "@fontsource/philosopher", "license": "assets/licenses/philosopher-OFL.txt"},
            "body": {"family": "PT Sans", "package": "@fontsource/pt-sans", "license": "assets/licenses/pt-sans-OFL.txt"},
            "icons": {"package": "lucide", "license": "assets/licenses/lucide-ISC.txt"},
        },
        "archivePreserved": [
            "assets/city-witch/ (2 атласа, 12 фасадов — координаты в src/config/city.witch.art.js)",
            "assets/city-rooms/ (11 интерьеров)",
            "assets/city-cozy/",
            "assets/city-archive/",
            "assets/city-neighborhoods/",
            "assets/city-life/painted-v2/",
            "assets/chapter3/",
            "assets/world-map/world-map-v2.webp",
            "assets/monster-redesign/01..25.webp",
        ],
        "assets": clean_assets,
    }
    MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    counts = {}
    for e in clean_assets.values():
        counts[e["status"]] = counts.get(e["status"], 0) + 1
    print(f"Manifest written: {MANIFEST_PATH} ({len(clean_assets)} assets: {counts})")
    print(f"Placeholders created: {created}, preserved existing: {skipped}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
