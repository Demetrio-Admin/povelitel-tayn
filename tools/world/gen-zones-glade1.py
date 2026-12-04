#!/usr/bin/env python3
"""
tools/world/gen-zones-glade1.py — раскладка трёх зон Поляны 1 (этап 4 переделки v2, дизайн v3.3 разделы 8.1, 9.1–9.2).

Мир зоны 1536×2304 (картина ×1,5). Наполнение по норме 9.2: 8–10 мест сбора, 2 скрытых, 3–4 группы
кошмаров, 1 матёрый, 2 сундука (один за загадкой), 1–2 загадки стихий, 2 находки, сюжетный объект.
Результат — config/chapter1/zones.json (после генерации правится руками; ID постоянные — на них
ссылаются сохранения). Запуск: python3 tools/world/gen-zones-glade1.py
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

LIVE = {"lunar_herb": "frost", "glow_mushroom": "sight", "amber_resin": "ripen", "silver_dew": "dew",
        "lunar_shard": "ice", "mill_pollen": "cloud"}
LABEL = {"lunar_herb": "Лунная трава", "glow_mushroom": "Светогриб", "amber_resin": "Янтарная смола",
         "silver_dew": "Серебряная роса", "lunar_shard": "Лунный осколок", "rune_dust": "Рунная пыль", "mill_pollen": "Мельничная пыльца"}

ZONES = [
  {"id": "glade_1_a", "title": "Ручей у опушки", "levels": [1, 2],
   "herbs": ["lunar_herb"] * 6 + ["silver_dew"] * 3, "hidden": ["glow_mushroom", "rune_dust"],
   "puzzles": [{"id": "g1a_stone", "kind": "push_stone", "label": "Мшистый валун", "requires": {"familiar": "fam_badger"}, "hint": "Барсук сдвинет", "opens": "g1a_chest_2"}],
   "finds": [{"id": "g1a_find_1", "kind": "rare", "label": "Обронённый оберег", "reward": {"sapphires": 10}},
             {"id": "g1a_find_2", "kind": "page", "label": "Обрывок страницы", "reward": {"rune_dust": 3}}],
   "story": {"kind": "cocoon", "id": "g1a_cocoon", "familiar": "fam_hedgehog", "label": "Нора в коконе из нитей"},
   "seal": "seal_glade_1", "hearth": True},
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
]

def build():
    out = {"rules": "Зоны Поляны 1 (этап 4): мир 1536×2304, наполнение по норме дизайна 9.2. Сгенерировано tools/world/gen-zones-glade1.py, дальше правится руками. ID постоянные: на них ссылаются сохранения (worldState.zones).",
           "world": {"w": W, "h": H, "walkBounds": WALK},
           "respawn": {"herbHours": [8, 12], "hiddenHours": 12, "groupMinutes": 30, "veteranMinutes": 60, "goldenEvery": 20},
           "events": {"pool": ["mandrake", "golden_herb", "lost_familiar"], "maxPerVisit": 2, "chancePct": 45},
           "glades": {"glade_1": ["glade_1_a", "glade_1_b", "glade_1_c"]},
           "zones": {}}
    for zi, z in enumerate(ZONES):
        r = random.Random(1000 + zi)
        pts = path_points(77 + zi)
        used = []
        nodes = []
        for i, herb in enumerate(z["herbs"]):
            x, y = spot(r, pts, 0.08 + 0.84 * i / max(1, len(z["herbs"]) - 1), 230, used)
            nodes.append({"id": f"{z['id'][-3:].replace('_', '')}_herb_{i + 1}".replace("1a", "g1a").replace("1b", "g1b").replace("1c", "g1c"),
                          "herb": herb, "label": LABEL[herb], "x": x, "y": y, "qty": 2 if herb == "lunar_herb" else 1,
                          "coins": 10, "live": LIVE.get(herb), "respawnHours": r.choice([8, 10, 12])})
        hidden = []
        for i, herb in enumerate(z["hidden"]):
            x, y = spot(r, pts, 0.3 + 0.4 * i, 380, used)
            hidden.append({"id": f"{z['id'].replace('glade_1_', 'g1')}_hidden_{i + 1}", "herb": herb, "label": LABEL[herb], "x": x, "y": y, "qty": 3, "respawnHours": 12})
        groups = []
        lv = z["levels"]
        for i in range(4 if zi > 0 else 3):
            x, y = spot(r, pts, 0.18 + 0.22 * i, 120, used, 160)
            n = 1 + (i % 2) + (1 if zi == 2 else 0)
            groups.append({"id": f"{z['id'].replace('glade_1_', 'g1')}_group_{i + 1}", "enemies": ["enemy_briar"] * min(3, n),
                           "level": lv[0] if i < 2 else lv[1], "x": x, "y": y, "wander": 90})
        vx, vy = spot(r, pts, 0.82, 260, used, 160)
        veteran = {"id": f"{z['id'].replace('glade_1_', 'g1')}_veteran", "enemies": ["enemy_briar", "enemy_briar"], "tier": "veteran", "level": lv[1] + 1, "x": vx, "y": vy, "wander": 60}
        chests = []
        cx, cy = spot(r, pts, 0.55, 300, used)
        chests.append({"id": f"{z['id'].replace('glade_1_', 'g1')}_chest_1", "x": cx, "y": cy, "reward": {"coins": 60 + 40 * zi, "rune_dust": 3 + zi}})
        cx, cy = spot(r, pts, 0.7, 520, used)
        puzzles = []
        for k, p in enumerate(z["puzzles"]):
            px, py = spot(r, pts, 0.62 + 0.15 * k, 440, used)
            puzzles.append({**p, "x": px, "y": py})
        chests.append({"id": f"{z['id'].replace('glade_1_', 'g1')}_chest_2", "x": cx, "y": cy, "reward": {"coins": 120 + 60 * zi, "sapphires": 10, "lunar_token": 1 if zi == 1 else 0}, "lockedBy": z["puzzles"][0]["id"]})
        for c in chests:
            c["reward"] = {k: v for k, v in c["reward"].items() if v}
        finds = []
        for k, f in enumerate(z["finds"]):
            fx, fy = spot(r, pts, 0.25 + 0.5 * k, 470, used)
            lockedBy = next((p["id"] for p in z["puzzles"] if p["opens"] == f["id"]), None)
            finds.append({**f, "x": fx, "y": fy, **({"lockedBy": lockedBy} if lockedBy else {})})
        sx, sy = along(pts, 0.5 if z["story"]["kind"] != "guard" else 0.9)
        story = {**z["story"], "x": int(sx) + 150, "y": int(sy)}
        zone = {"id": z["id"], "glade": "glade_1", "title": z["title"], "levels": lv,
                "bg": BG[z["id"]],
                "heroStart": {"x": pts[1][0], "y": 2120}, "path": {"width": 120, "points": pts},
                "exits": [], "nodes": nodes, "hidden": hidden, "groups": groups, "veteran": veteran,
                "chests": chests, "puzzles": puzzles, "finds": finds, "story": story}
        if z.get("seal"):
            x, y = spot(r, pts, 0.4, 320, used)
            zone["seal"] = {"id": z["seal"], "x": x, "y": y}
        if z.get("hearth"):
            spot(r, pts, 0.15, 260, used)  # тянем ГСЧ как раньше, чтобы раскладка не сдвинулась
            # Очаг пекаря — в первом кадре от входа (дело №1 открывается сразу)
            zone["hearth"] = {"x": pts[1][0] - 200, "y": 1950}
        if z.get("barrier"):
            x, y = spot(r, pts, 0.75, 420, used)
            zone["barrier"] = {"id": z["barrier"], "x": x, "y": y, "chest": {"x": x + 90, "y": y - 70}}
        ids = [zz["id"] for zz in ZONES]
        down = "hub" if zi == 0 else ids[zi - 1]
        zone["exits"].append({"to": down, "x": pts[0][0], "y": 2230, "label": "← В Хижину" if down == "hub" else "↓ Назад"})
        if zi + 1 < len(ids):
            zone["exits"].append({"to": ids[zi + 1], "x": pts[-1][0], "y": 330, "label": "↑ " + ZONES[zi + 1]["title"]})
        out["zones"][z["id"]] = zone
    return out

if __name__ == "__main__":
    data = build()
    p = ROOT / "config/chapter1/zones.json"
    p.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"✓ {p.relative_to(ROOT)}: {', '.join(data['zones'])}")
