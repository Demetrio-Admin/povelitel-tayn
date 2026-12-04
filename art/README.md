# Входящий арт v2

Сюда загружаются PNG из ChatGPT по [Арт-ТЗ v3.0](../docs/v2-specs/koldovstvo-art-tz-v3.0.md).

- `reference/` — листы-эталоны пакета 0 (`ref_00_keyart.png`, `ref_01_witch_sheet.png`, …). В игру не попадают.
- `inbox/p1/` … `inbox/p4/` — игровые картинки пакетов. Имя файла — ключ из ТЗ, например `fam_badger_idle.png`.

Обрезку, размер, WebP, путь в `public/assets/v2/` и запись в `config/assets.manifest.json` выполняет импорт при подключении пакета. Исходные PNG остаются здесь как исходники.
