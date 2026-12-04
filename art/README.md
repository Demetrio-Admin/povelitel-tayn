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
| p1 | `bg_porch_twilight`, `bg_hub_cottage`, `bg_combat_forest`, `enemy_briar_idle`, `fam_badger_trapped`, `hero_witch_down/up/side/cast` |
