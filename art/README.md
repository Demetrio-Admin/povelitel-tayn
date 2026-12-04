# Входящий арт v2

Сюда загружаются PNG из ChatGPT по [Арт-ТЗ v3.0](../docs/v2-specs/koldovstvo-art-tz-v3.0.md).

- `reference/` — листы-эталоны пакета 0 (`ref_00_keyart.png`, `ref_01_witch_sheet.png`, …). В игру не попадают.
- `inbox/p1/` … `inbox/p4/` — игровые картинки пакетов. Имя файла — ключ из ТЗ, например `fam_badger_idle.png`.

Обрезку, размер, WebP, путь в `public/assets/v2/` и запись в `config/assets.manifest.json` выполняет импорт. Исходные PNG остаются здесь как исходники.

```bash
python3 tools/art/import-v2-pack.py p1          # подключить пакет
python3 tools/art/import-v2-pack.py p1 --check  # WebP и манифест совпадают с исходниками
```

Правила для каждого файла — в `tools/art/v2-pack-specs.json`: фон (обрезка до 9:16 или вписывание по ширине), спрайт (обрезка по контуру, рост в мире) или группа поз одного персонажа (общий масштаб и точка опоры). Новый файл пакета без строки в таблице не подключается.

| Пакет | Подключено |
|---|---|
| p1 | Фоны: `bg_porch_twilight`, `bg_hub_cottage`, `bg_combat_forest`. Герои: `hero_witch_*`, `hero_warlock_*` (4 позы и портрет). Кот: `npc_cat_keeper`, `npc_cat_keeper_fence`, `portrait_cat_keeper`, `portrait_cat_keeper_alarm`. Спутники: `fam_badger_idle/pass/trapped/icon`, `fam_hedgehog_idle/pass/icon`. Враг: `enemy_briar_idle/attack/icon`. Торговец: `npc_trader`, `portrait_trader`. Предметы: `prop_bramble_cursed`, `prop_alien_seal`, `prop_spirit_tracks`, `prop_notice_board`, `prop_paper_bird`. Иконки: `icon_cur_*`, `icon_res_lunar_herb`, `icon_res_rune_dust`, `icon_gift_fire`, `icon_sight_sense`, `ui_icon_*` (6 кнопок), `ui_spark_full/empty`. |

Позы «пас» и «атака» показываются в бою на полсекунды: пас спутника и спецудар врага.

Пакет 1 подключён целиком (49 картинок), кроме необязательных шагов `hero_witch_side_step_a/b`.
