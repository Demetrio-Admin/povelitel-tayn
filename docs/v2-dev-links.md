# Ссылки проверки v2

Добавьте к адресу `v2.html` (локально `npm run dev` → `http://localhost:5173/v2.html`). `preset` перезаписывает сохранение v2 в этом браузере.

| Что проверить | Ссылка |
| --- | --- |
| Новая игра с самого начала | `v2.html?preset=fresh&go=hub` |
| Двор Хижины после пролога | `v2.html?preset=after_prologue&go=hub` |
| Деревня, первая улика найдена | `v2.html?preset=in_village&go=village` |
| Зона 1В «Терновая чаща» | `v2.html?preset=in_village&go=zone:glade_1_c` |
| Дневной двор, Поляна 1 пройдена | `v2.html?preset=after_glade_1&go=hub` |
| Поляна 1 | `v2.html?preset=after_prologue&go=glade_1` |
| Бой со стражем Поляны 1 | `v2.html?preset=after_prologue&go=combat:glade_1:guard_1` |
| Поляна 3 с Льдом | `v2.html?preset=after_glade_3&go=glade_3` |
| Глава пройдена, Хижина | `v2.html?preset=chapter_end&go=hub` |
| Башня, этаж 15 | `v2.html?preset=chapter_end&go=combat:tower:15` |
| Много ресурсов | `v2.html?preset=rich&go=hub` |

Пресеты: `fresh`, `after_prologue`, `in_village`, `after_glade_1`, `after_glade_3`, `chapter_end`, `rich`.
Сцены `go`: `hub`, `glade_N`, `combat:tutorial`, `combat:glade_N[:guard_N]`, `combat:tower:N`.
