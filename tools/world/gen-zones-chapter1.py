#!/usr/bin/env python3
"""
tools/world/gen-zones-chapter1.py — раскладка зон полян главы 1: Поляна 1 (этап 4), Поляны 2–4 (этап 8);
дизайн v3.3 разделы 8.1–8.4, 9.1–9.3.

Мир зоны 1536×2304 (картина ×1,5). Наполнение по норме 9.2: 8–10 мест сбора, 2 скрытых, 3–4 группы
кошмаров, 1 матёрый, 2 сундука (один за загадкой), 1–2 загадки стихий, 2 находки, сюжетный объект.
Результат — config/chapter1/zones.json (ID постоянные — на них ссылаются сохранения; зоны Поляны 1
генерируются байт-в-байт как на этапе 4). Запуск: python3 tools/world/gen-zones-chapter1.py, затем
форматирование как в репозитории.
"""
import json, random
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
W, H = 1536, 2304
WALK = {"minX": 130, "maxX": 1406, "minY": 300, "maxY": 2170}

def path_points(seed):
    r = random.Random(seed)
    xs = [768]
    pts = []
    for i, y in enumerate(range(2304, -1, -288)):
        x = 768 if i == 0 or y <= 0 else max(420, min(1116, xs[-1] + r.randint(-220, 220)))
        xs.append(x)
        pts.append([x, max(0, y)])
    pts[-1] = [pts[-1][0], 0]
    return pts

def along(pts, t):
    seg = t * (len(pts) - 1)
    i = min(int(seg), len(pts) - 2)
    f = seg - i
    (x0, y0), (x1, y1) = pts[i], pts[i + 1]
    return x0 + (x1 - x0) * f, y0 + (y1 - y0) * f

def spot(r, pts, t, off, used, minDist=110):
    for k in range(600):
        j = 0.03 + k / 600 * 0.12
        x, y = along(pts, max(0.02, min(0.98, t + r.uniform(-j, j))))
        side = r.choice([-1, 1])
        x = int(max(WALK["minX"] + 20, min(WALK["maxX"] - 20, x + side * (off + r.randint(-60, 160)))))
        y = int(max(WALK["minY"] + 20, min(WALK["maxY"] - 20, y + r.randint(-60, 60))))
        if all((x - a) ** 2 + (y - b) ** 2 >= minDist ** 2 for a, b in used):
            used.append((x, y))
            return x, y
    raise RuntimeError("нет места")

# Ключи фонов — как в ТЗ для ChatGPT (пакет Э4): зона Б наяву — готовая картина bg_glade_1 из пакета 3
BG = {"glade_1_a": {"sleep": "bg_glade_1a_sleep", "awake": "bg_glade_1a"},
      "glade_1_b": {"sleep": "bg_glade_1b_sleep", "awake": "bg_glade_1"},
      "glade_1_c": {"sleep": "bg_glade_1c_sleep", "awake": "bg_glade_1c"}}
# Поляны 2–4 (этап 8): зона Б наяву — готовые картины пакета 3; остальное — ключи ТЗ (пока заглушки)
for g in (2, 3, 4):
    for L in "abc":
        BG[f"glade_{g}_{L}"] = {"sleep": f"bg_glade_{g}{L}_sleep", "awake": f"bg_glade_{g}{L}"}
BG["glade_2_b"]["awake"] = "bg_glade_2"
BG["glade_3_b"]["awake"] = "bg_glade_3"
BG["glade_4_b"]["awake"] = "bg_glade_4_dusk"

LIVE = {"lunar_herb": "frost", "glow_mushroom": "sight", "amber_resin": "ripen", "silver_dew": "dew",
        "lunar_shard": "ice", "mill_pollen": "cloud"}
LABEL = {"lunar_herb": "Лунная трава", "glow_mushroom": "Светогриб", "amber_resin": "Янтарная смола",
         "silver_dew": "Серебряная роса", "lunar_shard": "Лунный осколок", "rune_dust": "Рунная пыль", "mill_pollen": "Мельничная пыльца",
         "night_bloom": "Ночной цвет"}

ZONES = [
  {"id": "glade_1_a", "title": "Ручей у опушки", "levels": [1, 2],
   "herbs": ["lunar_herb"] * 6 + ["silver_dew"] * 3, "hidden": ["glow_mushroom", "rune_dust"],
   "puzzles": [{"id": "g1a_stone", "kind": "push_stone", "label": "Мшистый валун", "requires": {"familiar": "fam_badger"}, "hint": "Барсук сдвинет", "opens": "g1a_chest_2"}],
   "finds": [{"id": "g1a_find_1", "kind": "rare", "label": "Обронённый оберег", "reward": {"sapphires": 10}},
             {"id": "g1a_find_2", "kind": "page", "label": "Обрывок страницы", "reward": {"rune_dust": 3}}],
   "story": {"kind": "cocoon", "id": "g1a_cocoon", "familiar": "fam_hedgehog", "label": "Нора в коконе из нитей"},
   "seal": "seal_glade_1"},
  {"id": "glade_1_b", "title": "Светлячковая поляна", "levels": [3, 4],
   "herbs": ["lunar_herb"] * 5 + ["glow_mushroom"] * 2 + ["amber_resin"] * 2, "hidden": ["glow_mushroom", "lunar_herb"],
   "puzzles": [{"id": "g1b_bramble", "kind": "burn_bramble", "label": "Сухой терновник", "requires": {"spell": "spell_fire"}, "hint": "Сжечь Огнём", "opens": "g1b_chest_2"}],
   "finds": [{"id": "g1b_find_1", "kind": "rare", "label": "Светлячковый фонарик", "reward": {"coins": 80}},
             {"id": "g1b_find_2", "kind": "page", "label": "Страница в дупле", "reward": {"rune_dust": 4}}],
   "story": {"kind": "heart", "id": "g1b_heart", "label": "Старый дуб — Сердце поляны"},
   "barrier": "hot_spring_1"},
  {"id": "glade_1_c", "title": "Терновая чаща", "levels": [5, 6],
   "herbs": ["lunar_herb"] * 4 + ["amber_resin"] * 3 + ["lunar_shard"] * 2, "hidden": ["rune_dust", "glow_mushroom"],
   "puzzles": [{"id": "g1c_sign", "kind": "reveal_sign", "label": "Стёртый знак", "requires": {"familiar": "fam_owl"}, "hint": "Сова проявит", "opens": "g1c_chest_2"},
               {"id": "g1c_stream", "kind": "freeze_stream", "label": "Бурный ручей", "requires": {"spell": "spell_ice"}, "hint": "Заморозить Льдом", "opens": "g1c_find_2"}],
   "finds": [{"id": "g1c_find_1", "kind": "rare", "label": "Шип Терновницы", "reward": {"rune_dust": 6}},
             {"id": "g1c_find_2", "kind": "rare", "label": "Ледяная капля", "reward": {"sapphires": 15}}],
   "story": {"kind": "guard", "id": "guard_1", "label": "Матушка-Терновница"}},
  # --- Поляна 2 «Грибная тропа» (8.2): Пень-ворчун, Споровик ---
  {"id": "glade_2_a", "title": "Грибной спуск", "levels": [6, 8], "foes": ["enemy_stump", "enemy_briar"], "accent": "enemy_sporeling",
   "herbs": ["glow_mushroom"] * 5 + ["lunar_herb"] * 3 + ["amber_resin"], "hidden": ["amber_resin", "rune_dust"],
   "puzzles": [{"id": "g2a_stone", "kind": "push_stone", "label": "Валун на тропе", "requires": {"familiar": "fam_badger"}, "hint": "Барсук сдвинет", "opens": "g2a_chest_2"}],
   "finds": [{"id": "g2a_find_1", "kind": "rare", "label": "Грибной амулет-подвеска", "reward": {"coins": 160}},
             {"id": "g2a_find_2", "kind": "page", "label": "Страница в корзине", "reward": {"rune_dust": 5}}],
   "story": {"kind": "none", "id": "g2a_path", "label": "Грибной спуск"},
   "clues": [{"id": "clue_basket_tracks", "tex": "prop_basket_tracks", "label": "Брошенная корзина"}]},
  {"id": "glade_2_b", "title": "Янтарная лощина", "levels": [8, 10], "foes": ["enemy_stump", "enemy_sporeling"], "accent": "enemy_sporeling",
   "herbs": ["amber_resin"] * 5 + ["glow_mushroom"] * 3 + ["lunar_herb"], "hidden": ["amber_resin", "glow_mushroom"],
   "puzzles": [{"id": "g2b_bramble", "kind": "burn_bramble", "label": "Смоляной терновник", "requires": {"spell": "spell_fire"}, "hint": "Сжечь Огнём", "opens": "g2b_chest_2"}],
   "finds": [{"id": "g2b_find_1", "kind": "rare", "label": "Капля янтаря с мушкой", "reward": {"sapphires": 15}},
             {"id": "g2b_find_2", "kind": "page", "label": "Страница в смоле", "reward": {"rune_dust": 6}}],
   "story": {"kind": "free", "id": "g2b_amber", "familiar": "fam_fox", "requires": {"spell": "spell_fire"}, "cap": 3, "label": "Лиса в янтарной капле", "tex": "prop_amber_fox", "texOpen": "prop_amber_fox_open"},
   "clues": [{"id": "clue_spore_trail", "tex": "prop_spore_trail", "label": "Дорожка из спор"}],
   "barrier": {"id": "spore_ledge_2", "requires": {"spell": "spell_whirlwind"}, "label": "Уступ под облаком спор", "hint": "Нужен Вихрь", "tex": "prop_spore_cloud", "texOpen": "prop_spore_cloud_gone"}},
  {"id": "glade_2_c", "title": "Медвежья берлога", "levels": [10, 12], "foes": ["enemy_stump", "enemy_sporeling", "enemy_briar"], "accent": "enemy_sporeling",
   "herbs": ["glow_mushroom"] * 4 + ["amber_resin"] * 3 + ["lunar_shard"] * 2, "hidden": ["rune_dust", "amber_resin"],
   "puzzles": [{"id": "bramble_2", "kind": "burn_bramble", "label": "Терновая преграда", "requires": {"spell": "spell_fire"}, "hint": "Сжечь Огнём", "opens": "g2c_chest_2"}],
   "finds": [{"id": "g2c_find_1", "kind": "rare", "label": "Смоляное сердце", "reward": {"rune_dust": 8}},
             {"id": "g2c_find_2", "kind": "page", "label": "Страница 3: «Он не злой. Он просто голоден»", "reward": {"sapphires": 15}}],
   "story": {"kind": "guard", "id": "guard_2", "label": "Смоляной Медведь"},
   "heart": {"id": "g2c_heart", "label": "Гриб-великан — Сердце тропы", "tex": "prop_heart_mushroom"},
   "clues": [{"id": "clue_seal_mushroom", "tex": "prop_alien_seal", "label": "Печать на грибе"}]},
  # --- Поляна 3 «Зеркальный пруд» (8.3): Болотный огонёк, Зеркальник ---
  {"id": "glade_3_a", "title": "Камышовый берег", "levels": [12, 14], "foes": ["enemy_wisp", "enemy_stump"], "accent": "enemy_mirrorling",
   "herbs": ["silver_dew"] * 5 + ["lunar_herb"] * 2 + ["glow_mushroom"] * 2, "hidden": ["silver_dew", "rune_dust"],
   "puzzles": [{"id": "g3a_sign", "kind": "reveal_sign", "label": "Знак на пароме", "requires": {"familiar": "fam_owl"}, "hint": "Сова проявит", "opens": "g3a_chest_2"}],
   "finds": [{"id": "g3a_find_1", "kind": "rare", "label": "Паромный колокольчик", "reward": {"coins": 220}},
             {"id": "g3a_find_2", "kind": "page", "label": "Страница в камышах", "reward": {"rune_dust": 7}}],
   "story": {"kind": "none", "id": "g3a_shore", "label": "Камышовый берег"},
   "clues": [{"id": "clue_boat_knot", "tex": "prop_boat_knot", "label": "Лодка на мельничном узле"}]},
  {"id": "glade_3_b", "title": "Зеркальная гладь", "levels": [14, 16], "foes": ["enemy_wisp", "enemy_mirrorling"], "accent": "enemy_mirrorling",
   "herbs": ["silver_dew"] * 4 + ["lunar_shard"] * 3 + ["glow_mushroom"] * 2, "hidden": ["lunar_shard", "silver_dew"],
   "puzzles": [{"id": "g3b_stream", "kind": "freeze_stream", "label": "Полынья", "requires": {"spell": "spell_ice"}, "hint": "Заморозить Льдом", "opens": "g3b_chest_2"}],
   "finds": [{"id": "g3b_find_1", "kind": "rare", "label": "Зеркальная чешуйка", "reward": {"sapphires": 20}},
             {"id": "g3b_find_2", "kind": "page", "label": "Страница подо льдом", "reward": {"rune_dust": 8}}],
   "story": {"kind": "free", "id": "g3b_reflection", "familiar": "fam_owl", "requires": {}, "sight": True, "cap": 4, "label": "Сова в отражении", "tex": "prop_owl_reflection", "texOpen": "prop_owl_reflection_open"},
   "clues": [{"id": "clue_night_boat", "tex": "prop_night_boat", "label": "Ночная лодка в отражении"}]},
  {"id": "glade_3_c", "title": "Ивовый остров", "levels": [16, 18], "foes": ["enemy_wisp", "enemy_mirrorling", "enemy_stump"], "accent": "enemy_mirrorling",
   "herbs": ["silver_dew"] * 4 + ["lunar_shard"] * 3 + ["amber_resin"] * 2, "hidden": ["rune_dust", "lunar_shard"],
   "puzzles": [{"id": "g3c_bramble", "kind": "burn_bramble", "label": "Ивовые плети", "requires": {"spell": "spell_fire"}, "hint": "Сжечь Огнём", "opens": "g3c_chest_2"}],
   "finds": [{"id": "g3c_find_1", "kind": "rare", "label": "Ледяная чешуя Хозяйки", "reward": {"rune_dust": 10}},
             {"id": "g3c_find_2", "kind": "page", "label": "Страница 4 в дупле ивы", "reward": {"sapphires": 20}}],
   "story": {"kind": "guard", "id": "guard_3", "label": "Хозяйка пруда"},
   "heart": {"id": "g3c_heart", "label": "Старая ива — Сердце пруда", "tex": "prop_heart_willow"},
   "clues": [{"id": "clue_golden_flour", "tex": "prop_golden_flour", "label": "Золотая мука"}],
   "barrier": {"id": "star_door_3", "requires": {"spell": "spell_astral"}, "sight": True, "label": "Звёздная дверь в иве", "hint": "Нужен Астрал", "tex": "prop_star_door", "texOpen": "prop_star_door_open"}},
  # --- Поляна 4 «Старая мельница» (8.4): Мельничный голем, Мучной призрак ---
  {"id": "glade_4_a", "title": "Мельничный тракт", "levels": [18, 20], "foes": ["enemy_golem", "enemy_wisp"], "accent": "enemy_flour_ghost",
   "herbs": ["mill_pollen"] * 5 + ["silver_dew"] * 2 + ["lunar_shard"] * 2, "hidden": ["mill_pollen", "rune_dust"],
   "puzzles": [{"id": "g4a_stone", "kind": "push_stone", "label": "Упавший жёрнов", "requires": {"familiar": "fam_badger"}, "hint": "Барсук сдвинет", "opens": "g4a_chest_2"}],
   "finds": [{"id": "g4a_find_1", "kind": "rare", "label": "Золотой колосок", "reward": {"coins": 300}},
             {"id": "g4a_find_2", "kind": "page", "label": "Страница в мешке", "reward": {"rune_dust": 9}}],
   "story": {"kind": "none", "id": "g4a_road", "label": "Мельничный тракт"},
   "clues": [{"id": "clue_torn_sacks", "tex": "prop_torn_sacks", "label": "Дырявые мешки"}]},
  {"id": "glade_4_b", "title": "Двор мельницы", "levels": [20, 23], "foes": ["enemy_golem", "enemy_flour_ghost"], "accent": "enemy_flour_ghost",
   "herbs": ["mill_pollen"] * 4 + ["lunar_shard"] * 3 + ["silver_dew"] * 2, "hidden": ["lunar_shard", "mill_pollen"],
   "puzzles": [{"id": "g4b_sign", "kind": "reveal_sign", "label": "Знак на амбаре", "requires": {"familiar": "fam_owl"}, "hint": "Сова проявит", "opens": "g4b_chest_2"}],
   "finds": [{"id": "g4b_find_1", "kind": "rare", "label": "Мерка Мельника", "reward": {"sapphires": 25}},
             {"id": "g4b_find_2", "kind": "page", "label": "Страница в жерновах", "reward": {"rune_dust": 10}}],
   "story": {"kind": "free", "id": "g4b_cage", "familiar": "fam_raven", "requires": {"spell": "spell_ice"}, "cap": 4, "label": "Ворон в ледяной клетке", "tex": "prop_ice_cage", "texOpen": "prop_ice_cage_open"},
   "clues": [{"id": "clue_miller_ledger", "tex": "prop_miller_ledger", "label": "Книга Мельника"}]},
  {"id": "glade_4_c", "title": "Плотина и колесо", "levels": [23, 25], "foes": ["enemy_golem", "enemy_flour_ghost", "enemy_wisp"], "accent": "enemy_flour_ghost",
   "herbs": ["mill_pollen"] * 4 + ["lunar_shard"] * 3 + ["night_bloom"] * 1 + ["silver_dew"], "hidden": ["rune_dust", "mill_pollen"],
   "puzzles": [{"id": "g4c_stream", "kind": "freeze_stream", "label": "Вода стеклом", "requires": {"spell": "spell_ice"}, "hint": "Заморозить Льдом", "opens": "g4c_chest_2"}],
   "finds": [{"id": "g4c_find_1", "kind": "rare", "label": "Золотой жёрнов", "reward": {"rune_dust": 12}},
             {"id": "g4c_find_2", "kind": "page", "label": "Письмо Ясны (страница 5)", "reward": {"sapphires": 30}}],
   "story": {"kind": "guard", "id": "guard_4", "label": "Жадный Мельник"},
   "heart": {"id": "g4c_heart", "label": "Мельничное колесо", "tex": "prop_heart_wheel"},
   "clues": [{"id": "clue_seal_wheel", "tex": "prop_alien_seal", "label": "Печать на колесе"}],
   "barrier": {"id": "coven_cellar_4", "requires": {"item": "coven_key"}, "label": "Погреб под замком Ковена", "hint": "Ключ Ковена — глава 2", "tex": "prop_coven_cellar", "texOpen": "prop_coven_cellar"}},
]

# v3.4, 9.6: замки на тропах — умения фамильяров. Работает любой открытый фамильяр, даже не в отряде.
# За каждым замком — тайник. На поляне 4–6 замков: часть открывается сразу, часть — силами следующих полян.
LOCKS = {
    "glade_1_a": {"kind": "root_passage", "label": "Лаз в спутанных корнях", "requires": {"anyFamiliar": ["fam_hedgehog", "fam_snow_ermine"]},
                  "hint": "Ёж или Горностайка пролезут", "reward": {"glow_mushroom": 4, "rune_dust": 4}},
    "glade_1_c": {"kind": "poison_puddle", "label": "Ядовитая лужа", "requires": {"familiar": "fam_herb_toad"},
                  "hint": "Жаба очистит", "reward": {"amber_resin": 3, "sapphires": 10}},
    "glade_2_a": {"kind": "dark_lantern", "label": "Погасший фонарь", "requires": {"anyFamiliar": ["fam_ember_salamander", "fam_fox"]},
                  "hint": "Саламандра или Лиса зажгут", "reward": {"amber_resin": 4, "rune_dust": 6}},
    "glade_2_c": {"kind": "high_ledge", "label": "Гнездо на высоком уступе", "requires": {"familiar": "fam_owl"},
                  "hint": "Сова достанет", "reward": {"silver_dew": 3, "sapphires": 15}},
    "glade_3_a": {"kind": "fetch_key", "label": "Ключ на сухой ветке", "requires": {"familiar": "fam_raven"},
                  "hint": "Ворон принесёт", "reward": {"silver_dew": 4, "lunar_token": 1}},
    "glade_3_c": {"kind": "root_passage", "label": "Лаз в корнях ивы", "requires": {"anyFamiliar": ["fam_hedgehog", "fam_snow_ermine"]},
                  "hint": "Ёж или Горностайка пролезут", "reward": {"silver_dew": 3, "rune_dust": 8}},
    "glade_4_a": {"kind": "dark_lantern", "label": "Погасший фонарь у дороги", "requires": {"anyFamiliar": ["fam_ember_salamander", "fam_fox"]},
                  "hint": "Саламандра или Лиса зажгут", "reward": {"mill_pollen": 4, "rune_dust": 8}},
    "glade_4_b": {"kind": "poison_puddle", "label": "Ядовитая лужа у амбара", "requires": {"familiar": "fam_herb_toad"},
                  "hint": "Жаба очистит", "reward": {"mill_pollen": 3, "sapphires": 20}},
}
# Где взять силу: строка кота у закрытого замка — «Тут нужен Лёд. Он у Хозяйки пруда» (без чисел уровня)
LOCK_SOURCES = {
    "spell_fire": {"name": "Огонь", "icon": "icon_gift_fire", "where": "Огонь уже в твоей руке"},
    "spell_ice": {"name": "Лёд", "icon": "icon_gift_ice", "where": "Лёд у Хозяйки Зеркального пруда"},
    "spell_whirlwind": {"name": "Вихрь", "icon": "icon_gift_whirlwind", "where": "Вихрь отдаст Мельник"},
    "spell_astral": {"name": "Астрал", "icon": "icon_gift_astral", "where": "Астрал откроется в Башне снов, на пятнадцатом этаже"},
    "coven_key": {"name": "Ключ Ковена", "icon": "prop_coven_cellar", "where": "Ключ Ковена найдётся во второй главе"},
    "fam_badger": {"name": "Барсук", "where": "Барсук ждёт у терновника на крыльце Хижины"},
    "fam_hedgehog": {"name": "Ёж", "where": "Ёж Спорик спит в коконе на Светлячковой опушке"},
    "fam_snow_ermine": {"name": "Горностайка", "fem": True, "where": "Горностайку дают Лунный колодец и Торговец"},
    "fam_herb_toad": {"name": "Жаба", "fem": True, "where": "Жабу-травницу зовут на Лунном алтаре"},
    "fam_ember_salamander": {"name": "Саламандра", "fem": True, "where": "Саламандру зовут на Лунном алтаре"},
    "fam_fox": {"name": "Лиса", "fem": True, "where": "Лиса застыла в янтаре на Грибной тропе"},
    "fam_owl": {"name": "Сова", "fem": True, "where": "Сова прячется в отражении Зеркального пруда"},
    "fam_raven": {"name": "Ворон", "where": "Ворон заперт в клетке у Старой мельницы"},
}

def build():
    out = {"rules": "Зоны главы 1: Поляна 1 (этап 4), Поляны 2–4 (этап 8). Мир 1536×2304, наполнение по норме дизайна 9.2. Сгенерировано tools/world/gen-zones-chapter1.py. ID постоянные: на них ссылаются сохранения (worldState.zones).",
           "world": {"w": W, "h": H, "walkBounds": WALK},
           "respawn": {"herbHours": [8, 12], "hiddenHours": 12, "groupMinutes": 30, "veteranMinutes": 60, "goldenEvery": 20},
           "events": {"pool": ["mandrake", "golden_herb", "lost_familiar"], "maxPerVisit": 2, "chancePct": 45},
           "glades": {},
           "lockSources": LOCK_SOURCES,
           "zones": {}}
    for gz, z in enumerate(ZONES):
        gid = z["id"][:7]
        gi = int(gid[-1])
        siblings = [zz for zz in ZONES if zz["id"].startswith(gid)]
        zi = siblings.index(z)  # номер зоны в поляне: 0 — А, 1 — Б, 2 — В
        pre = f"g{gi}{z['id'][-1]}"
        out["glades"].setdefault(gid, []).append(z["id"])
        r = random.Random(1000 + gz)
        pts = path_points(77 + gz)
        used = []
        nodes = []
        for i, herb in enumerate(z["herbs"]):
            x, y = spot(r, pts, 0.08 + 0.84 * i / max(1, len(z["herbs"]) - 1), 230, used)
            nodes.append({"id": f"{pre}_herb_{i + 1}",
                          "herb": herb, "label": LABEL[herb], "x": x, "y": y, "qty": 2 if herb == "lunar_herb" else 1,
                          "coins": 10 * gi, "live": LIVE.get(herb), "respawnHours": r.choice([8, 10, 12])})
        hidden = []
        for i, herb in enumerate(z["hidden"]):
            x, y = spot(r, pts, 0.3 + 0.4 * i, 380, used)
            hidden.append({"id": f"{pre}_hidden_{i + 1}", "herb": herb, "label": LABEL[herb], "x": x, "y": y, "qty": 3, "respawnHours": 12})
        groups = []
        lv = z["levels"]
        base = z.get("foes", ["enemy_briar"])
        accent = z.get("accent", "enemy_dream_moth")
        for i in range(4 if zi > 0 else 3):
            x, y = spot(r, pts, 0.18 + 0.22 * i, 120, used, 160)
            n = 1 + (i % 2) + (1 if zi == 2 else 0)
            # Этап 5: Сонная моль в каждой второй группе зон Б и В; этап 8: своё семейство у каждой поляны
            foes = [base[k % len(base)] for k in range(min(3, n))]
            if zi > 0 and i % 2 == 1:
                foes[-1] = accent
            groups.append({"id": f"{pre}_group_{i + 1}", "enemies": foes,
                           "level": lv[0] if i < 2 else lv[1], "x": x, "y": y, "wander": 90})
        vx, vy = spot(r, pts, 0.82, 260, used, 160)
        veteran = {"id": f"{pre}_veteran", "enemies": [base[0], base[0]], "tier": "veteran", "level": lv[1] + 1, "x": vx, "y": vy, "wander": 60}
        chests = []
        cx, cy = spot(r, pts, 0.55, 300, used)
        chests.append({"id": f"{pre}_chest_1", "x": cx, "y": cy, "reward": {"coins": (60 + 40 * zi) * gi, "rune_dust": 3 + zi + 2 * (gi - 1)}})
        cx, cy = spot(r, pts, 0.7, 520, used)
        puzzles = []
        for k, p in enumerate(z["puzzles"]):
            px, py = spot(r, pts, 0.62 + 0.15 * k, 440, used)
            puzzles.append({**p, "x": px, "y": py})
        chests.append({"id": f"{pre}_chest_2", "x": cx, "y": cy, "reward": {"coins": (120 + 60 * zi) * gi, "sapphires": 10 * gi, "lunar_token": 1 if zi == 1 else 0}, "lockedBy": z["puzzles"][0]["id"]})
        for c in chests:
            c["reward"] = {k: v for k, v in c["reward"].items() if v}
        finds = []
        for k, f in enumerate(z["finds"]):
            fx, fy = spot(r, pts, 0.25 + 0.5 * k, 470, used)
            lockedBy = next((p["id"] for p in z["puzzles"] if p["opens"] == f["id"]), None)
            finds.append({**f, "x": fx, "y": fy, **({"lockedBy": lockedBy} if lockedBy else {})})
        sx, sy = along(pts, 0.5 if z["story"]["kind"] != "guard" else 0.9)
        story = {**z["story"], "x": int(sx) + 150, "y": int(sy)}
        zone = {"id": z["id"], "glade": gid, "title": z["title"], "levels": lv,
                "bg": BG[z["id"]],
                "heroStart": {"x": pts[1][0], "y": 2120}, "path": {"width": 120, "points": pts},
                "exits": [], "nodes": nodes, "hidden": hidden, "groups": groups, "veteran": veteran,
                "chests": chests, "puzzles": puzzles, "finds": finds, "story": story}
        if z.get("seal"):
            x, y = spot(r, pts, 0.4, 320, used)
            zone["seal"] = {"id": z["seal"], "x": x, "y": y}
        if z.get("barrier"):
            x, y = spot(r, pts, 0.75, 420, used)
            b = z["barrier"]
            zone["barrier"] = {"id": b, "x": x, "y": y, "chest": {"x": x + 90, "y": y - 70}} if isinstance(b, str) else {**b, "x": x, "y": y, "chest": {"x": x + 90, "y": y - 70}}
        # Этап 8: улики во Взгляде и Сердце поляны в зоне стража
        if z.get("clues"):
            zone["clues"] = []
            for k, c in enumerate(z["clues"]):
                x, y = spot(r, pts, 0.45 + 0.1 * k, 300, used)
                zone["clues"].append({**c, "x": x, "y": y})
        if z.get("heart"):
            hx, hy = along(pts, 0.68)
            zone["heart"] = {**z["heart"], "x": int(hx) - 170, "y": int(hy)}
        # v3.4: замок умения фамильяра и тайник за ним — в конце, чтобы прежние места не сдвинулись
        if z["id"] in LOCKS:
            L = LOCKS[z["id"]]
            lx, ly = spot(r, pts, 0.5, 360, used, 170)
            lock_id = f"{pre}_lock"
            zone["puzzles"].append({"id": lock_id, "kind": L["kind"], "label": L["label"], "requires": L["requires"],
                                    "hint": L["hint"], "opens": f"{pre}_cache", "x": lx, "y": ly, "lock": True})
            cx2 = lx + (110 if lx < W / 2 else -110)
            zone["chests"].append({"id": f"{pre}_cache", "kind": "stash", "x": int(cx2), "y": ly - 40, "reward": L["reward"], "lockedBy": lock_id})
        ids = [zz["id"] for zz in siblings]
        down = "hub" if zi == 0 else ids[zi - 1]
        zone["exits"].append({"to": down, "x": pts[0][0], "y": 2230, "label": "← В Хижину" if down == "hub" else "↓ Назад"})
        if zi + 1 < len(ids):
            zone["exits"].append({"to": ids[zi + 1], "x": pts[-1][0], "y": 330, "label": "↑ " + siblings[zi + 1]["title"]})
        out["zones"][z["id"]] = zone
    return out

def fmt(v, ind=0, width=110):
    """Форматирование как в репозитории: строка целиком, если влезает в 110 знаков, иначе по строкам."""
    pad = "  " * ind
    one = inline(v)
    if len(pad) + len(one) <= width or not isinstance(v, (dict, list)) or not v:
        return one
    if isinstance(v, dict):
        items = [f"{pad}  {json.dumps(k, ensure_ascii=False)}: {fmt(x, ind + 1, width)}" for k, x in v.items()]
        return "{\n" + ",\n".join(items) + f"\n{pad}}}"
    return "[\n" + ",\n".join(f"{pad}  {fmt(x, ind + 1, width)}" for x in v) + f"\n{pad}]"

def inline(v):
    if isinstance(v, dict):
        return "{ " + ", ".join(f"{json.dumps(k, ensure_ascii=False)}: {inline(x)}" for k, x in v.items()) + " }" if v else "{}"
    if isinstance(v, list):
        return "[" + ", ".join(inline(x) for x in v) + "]"
    return json.dumps(v, ensure_ascii=False)

if __name__ == "__main__":
    data = build()
    p = ROOT / "config/chapter1/zones.json"
    p.write_text(fmt(data) + "\n", encoding="utf-8")
    print(f"✓ {p.relative_to(ROOT)}: {', '.join(data['zones'])}")
