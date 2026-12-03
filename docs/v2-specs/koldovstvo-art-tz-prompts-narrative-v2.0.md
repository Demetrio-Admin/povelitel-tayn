# Колдовство — Арт-ТЗ, промпт-пак и нарратив v2.0 (для ChatGPT и Claude Code)

- Статус документа: Утверждённый и синхронизированный с кодом рабочий пакет (версия `2.0.2`, гибрид v1 + v2: `config/assets.manifest.json` содержит 210 ассетов — `54` готовых `ready` из `lunar-v1` + живого мира v1, `95` живописных ассетов v1 `temp_existing` с сохранённым целевым `replacePath` под будущую замену из ChatGPT и `61` WebP-заглушку `placeholder` в `public/assets/v2/`).
- Версия: 2.0.2 (синхронизировано с `config/assets.manifest.json` и `tools/art/gen-v2-placeholders.py`)
- Дата: 3 декабря 2026
- Разделение ролей: ChatGPT генерирует графику строго по слоям и промптам этого документа и сохраняет файлы по точным путям из таблиц ниже (`replacePath` в манифесте); после замены целостность проверяется командой `python3 tools/art/gen-v2-placeholders.py --check`.

## Раздел 1. Визуальный эталон, BASE_STYLE и экономия за счёт старого репозитория

### 1.1. Обязательные референсы при генерации в ChatGPT

В начале каждой сессии генерации прикладывай утверждённые референсы:

- Для ракурса локаций и интерьеров: скриншот «Склад А / Ведьминский сад» и скриншот «Интерьер Городского Банка» (параллельная ортографическая 2D-RPG проекция 3/4, полноэкранное заполнение 9:16, тёплые янтарные фонари в бархатных тенях).
- Для существ, фамильяров, врагов и пропсов: утверждённый эталон «Моховой Барсук» (богатая живописная фактура меха, мха, коры и античного золота, чёткий силуэт с деликатным тёмным контуром без грубой мультяшной обводки).

### 1.2. Единый базовый стиль-блок (BASE_STYLE)

Вставляй этот блок в начало каждого промпта (добавляя в конце, что палитра — только ориентир цвета и не должна писаться текстом):

```text
Highly detailed hand-painted 2D fantasy RPG game art, rich cozy painterly textures (carved dark wood, mossy stone, lush jewel-toned foliage, woven fabrics, glowing amber magic), clean readable silhouettes with subtle delicate dark ink outlines and soft rim lighting so objects feel solid and distinct from the ground, warm golden lantern light contrasting with deep cozy velvety shadows, rich saturated enchanted fairytale palette (spruce teal, mossy green, autumn amber, wine burgundy, lilac blossoms, dark oak, antique gold), no flat cartoon, no children's book thick black outlines, no 3D plastic render, no photorealism, no anime, no UI, no text.
```

### 1.3. Что НЕ рисуем с нуля (перенос из репозитория povelitel-tayn — гибрид v1 + v2)

- Главные герои (Ведьма и Колдун): забираем готовые ракурсы (166×240) и 8-кадровые листы ходьбы (1328×240) из `public/assets/heroes/lunar-v1/`, экран загрузки `welcome-cover-lunar-v2.webp`, бесшовные тайлы живого мира (`grass_ground_01`, `dirt_path_01`, `stone_path_01`, `swamp_water_01`, `grave_ground_01`), природный декор (`bush_01..02`, цветы, костёр, фонари, берёза, грибы, камни, мостик, камыш, указатель), живую природу (`life_bird_1..3`, `life_rabbit_1..3`, `life_squirrel_1..3`, `life_leaf`), маркеры карты мира (`world-map/marker-*-v2.webp`) и гербы экрана победы (`ui/victory/hero-*.webp`) — всего `54` готовых файла со статусом `ready`.
- Шрифты: локальные Philosopher (заголовки, кнопки, имена) и PT Sans (цифры, статы, таймеры) из `@fontsource/philosopher` и `@fontsource/pt-sans` (`public/assets/licenses/`).
- Живописные ассеты v1 с резервом на замену (`temp_existing`, 95 шт.): интерьер Хижины `coven-v1.webp`, боевые арены `arena_duel.webp` / `arena_lab.webp` / `warehouse_a-v1.webp`, карта `world-map-v2.webp`, фасад Хижины `coven_exterior-v1.webp`, Старая мельница `warehouse_a_exterior-v1.webp`, враги/босс/мифики из `monster-redesign/`, торговец `npc_merchant.webp`, кот, станции (`ancient_gate_01`, `bookshelf_01`, `duel_circle-v1`, `cauldron_01`, `lunar_altar_01`), иконки зелий, амулетов и медальонов нижней панели (`craft-bag`, `icon_alchemy`, `craft-journal`, `marker-forest-v2`, `icon_inspect`). Для каждого из них в `config/assets.manifest.json` сохранён точный `replacePath` под будущую 1-в-1 замену артом из ChatGPT.
- Первоочередные файлы для генерации в ChatGPT (`placeholder`, 61 шт.): 5 базовых фамильяров (Барсук, Лиса, Сова, Ворон, Спорик), иконки «пасов», VFX-вспышки и 9-slice UI-плашки.

### 1.4. Технические требования к файлам и гибридный 4-слойный мир

- Формат: WebP 2× от логического размера (сцена 540×960 → фоны 1080×1920, качество 88–92; спрайты — RGBA с чистой альфой и отступом 4 px).
- Вырезка: генерировать на ровном однотонном светло-сером нейтральном фоне без градиента и без падающей тени на земле.
- Гибридный 4-слойный мир: компактная 1-экранная Хижина (`540×960`) и просторные Поляны 1–4 (`960×1520` с плавным следованием камеры `cameras.main.startFollow`):
1. Слой 0 — интерьер Хижины (`coven-v1.webp`) либо бесшовный тайловый террейн v1 с органическими тропами и прудом.
2. Слой 1 — контактные тени (рисует движок `WorldRenderer.js`).
3. Слой 2 — отдельные спрайты с `pivot = (0.5, 1.0)`, хитбоксом по основанию и динамическим Y-sorting.
4. Слой 3 — ореолы света, пар над котлом, светлячки, живые птицы/зайцы/белки/листья/рябь, волна «Взгляда сквозь морок».

## Раздел 2. Контракт ассетов и сетка масштаба (логический экран 540×960)

Фактическая структура папок в `public/assets/v2/` (1-в-1 с `config/assets.manifest.json`):
`backgrounds/`, `props/`, `heroes/`, `portraits/`, `npcs/`, `familiars/`, `enemies/`, `icons/` (`amulets/`, `currency/`, `potions/`, `resources/`, `spells/`, `tags/`), `ui/`, `vfx/`.

Единая сетка пропорций от роста главного героя H (120 px в мире, 140 px в бою):

- Главный герой: 83×120 в мире (`lunar-v1`), 97×140 в бою.
- Базовые фамильяры (5 шт.): 65–85% H (88–106 px).
- Мифические фамильяры (2 шт.): 95–110% H (118–136 px — крупнее и величественнее обычных, сразу читаются на Арене).
- Обычные враги: 75–100% H (96–132 px); элита (Мельничный голем): 125% H (146 px); босс Жадный Мельник: 155% H (215 px).
- Станции и мебель (Котёл, Алтарь, Доска, сундук): строго до пояса героя — 50–65% H (64–104 px).
- Деревья и Старая мельница: 220–320% H (185–240+ px), хитбокс только по стволу/фундаменту.

## Раздел 3. Слой 0 — Ортографические фоны локаций и боевые арены (12 файлов в `public/assets/v2/`, 1080×1920)

| Файл (`public/assets/v2/...`) | Назначение | Ракурс и требования |
| --- | --- | --- |
| backgrounds/bg_hub_cottage.webp | Хижина-хаб (коробка комнаты) | Ортография 3/4. Тёмный дубовый пол до краёв, плоский изумрудно-золотой ковёр по центру, окна и полки строго в стенах. Пол полностью ПУСТОЙ. |
| backgrounds/bg_glade_1.webp | Поляна 1 «Светлячковая опушка» | Ортография 3/4. Мшистая трава, широкая тропа из тёплого камня/земли, кромка леса только по периметру. Центр свободный. |
| backgrounds/bg_glade_2.webp | Поляна 2 «Грибная тропа» | Ортография 3/4. Осенняя лесная тропа, янтарный мох, опавшие листья, спокойный фон под яркие грибы-пропсы. |
| backgrounds/bg_glade_3.webp | Поляна 3 «Зеркальный пруд» | Ортография 3/4. Тихий голубовато-бирюзовый пруд, каменистый берег и плоский деревянный мостик, широкий обход вокруг. |
| backgrounds/bg_glade_4_dusk.webp | Поляна 4 «Старая мельница» (до финала) | Ортография 3/4. Сумеречный каменный двор с лёгкой дымкой пыльцы, пустое место под спрайт мельницы вверху. |
| backgrounds/bg_glade_4_bright.webp | Поляна 4 (выбор «Изгнать духа») | Та же геометрия 1-в-1, но тёплый золотой светлый день и распустившиеся цветы. |
| backgrounds/bg_glade_4_pact.webp | Поляна 4 (выбор «Уговор с духом») | Та же геометрия 1-в-1, мягкое лунно-сиреневое сияние под узлы Ночного цвета. |
| backgrounds/bg_combat_forest.webp | Боевая арена: Лунный лес | 2.5D боковой ракурс. Ровная лесная площадка в нижней-средней трети (под отряд 1+3 слева и врагов справа), фонари и светлячки в глубине. |
| backgrounds/bg_combat_mill.webp | Боевая арена: Двор мельницы | 2.5D боковой ракурс. Каменный двор перед гигантским колесом мельницы, открытый центр под босса. |
| backgrounds/bg_combat_tower.webp | Боевая арена: Башня испытаний | 2.5D боковой ракурс. Каменный рунический зал с арочными окнами, свечами и сапфировым лунным светом. |
| backgrounds/bg_combat_arena.webp | Боевая арена: Зал Дуэльной Арены | 2.5D боковой ракурс. Парадный круглый ведьминский двор/зал с античными золотыми рунами на каменном полу, факелами и знамёнами на заднем плане. |
| backgrounds/bg_world_map.webp | Карта Лунного края | Иллюстрированная карта Полян 1–4 с туманом будущих глав (Ведьмин городок, Стеклянная роща, Облачная башня). |

Готовые промпты (Слой 0):

- Хижина (`backgrounds/bg_hub_cottage.webp`): [BASE_STYLE]. Full-bleed edge-to-edge vertical 9:16 orthographic top-down 3/4 RPG interior room shell of a cozy witch cottage hub, strictly parallel orthographic RPG camera matching the Bank interior reference (NO vanishing-point corridor distortion), warm dark oak wooden floorboards extending seamlessly to all four edges, flat ornate emerald-and-gold woven runner rug strictly centered vertically, leaded-glass arched window and built-in herb shelves flush against back and side walls, warm golden sconces. Completely empty walkable floor: NO cauldron, NO altar, NO tables, NO chests, NO characters, NO HUD, NO text.
- Поляна 1 (`backgrounds/bg_glade_1.webp`): [BASE_STYLE]. Full-bleed edge-to-edge vertical 9:16 orthographic top-down 3/4 RPG walkable ground map of an enchanting sunlit Moonlit Forest clearing, strictly parallel orthographic RPG camera matching the garden reference, soft lower-contrast warm mossy grass, wide curving worn-sandstone and dirt walking path from bottom to top, tiny flat wildflowers and fallen autumn leaves, dense spruce and autumn forest border ONLY along outer edges. Clean playable ground layer: NO freestanding trees, NO boulders, NO props in the middle, NO characters, NO HUD, NO text.
- Боевая Арена PvP (`backgrounds/bg_combat_arena.webp`): [BASE_STYLE]. Full-bleed vertical 9:16 mobile 2.5D side-view fantasy RPG PvP arena background of a grand enchanted witch dueling courtyard at twilight, ancient stone floor inlaid with subtle glowing antique-gold runic circle across the lower-middle third for a 4-hero squad on the left and rival squad on the right, warm golden braziers, carved stone arches and deep plum banners in the background. Uncluttered battle floor, NO characters, NO monsters, NO HUD, NO text.

## Раздел 4. Слой 2 — Станции, полевые преграды и узлы ресурсов (`public/assets/v2/props/`, RGBA WebP)

Все спрайты: `pivot = (0.5, 1.0)`. Хитбокс — только у твёрдых объектов. Объекты с пометкой `(temp)` сейчас подхватываются из `public/assets/sprites/` и имеют целевой путь замены `replacePath` в таблице ниже.

| Файл (`public/assets/v2/...`) | Объект | Логич. W×H | Хитбокс W×H | Назначение в v2.0 |
| --- | --- | --- | --- | --- |
| props/prop_cauldron.webp (temp) | Котёл Возвышения и зелий | 96×92 | 72×34 | Станция Хижины (Возвышение + 10 зелий) |
| props/prop_altar_summon.webp (temp) | Алтарь Призыва | 100×104 | 76×36 | Станция Хижины (Лунный и Звёздный Алтари) |
| props/prop_tower_portal.webp | Портал в Башню испытаний | 120×140 | 88×30 | Вход в Башню 1–25+ у верхней стены Хижины |
| props/prop_arena_gate.webp | Знамя / Арка Арены | 96×124 | 64×28 | Вход на Арену и Гонку первой недели в Хижине |
| props/prop_investigation_wall.webp | Стена расследования / Гримуар | 110×96 | 80×24 | Стена улик «Чужой печати» в Хижине |
| props/prop_notice_board.webp (temp) | Доска поручений у крыльца | 84×96 | 64×24 | Короткие дела (бумажные птицы и 2–3 записки) |
| props/prop_paper_bird.webp | Бумажная птица поручений | 42×36 | Нет | Парит у Доски дел при активных поручениях |
| props/prop_cottage_exterior.webp | Фасад и крыльцо Хижины | 320×260 | 260×48 | Сцена первых 60 секунд на крыльце |
| props/prop_bramble_cursed.webp (temp) | Проклятый терновник (Огонь) | 110×86 | 92×40 | Преграда у крыльца (0–15 с) и на Поляне 2; сжигается Огнём |
| props/prop_hot_spring.webp (temp) | Горячий проклятый ключ (Лёд) | 116×72 | 96×48 | Преграда к тайнику на Поляне 1; замораживается Льдом |
| props/prop_frozen_spring.webp (temp) | Замороженный переход (после Льда) | 116×72 | Нет | Проходимый ледяной мостик поверх ключа |
| props/prop_alien_seal.webp (temp) | Улика «Чужая печать» | 68×64 | Нет | Светящийся выжженный знак, проявляется «Взглядом сквозь морок» |
| props/prop_spirit_tracks.webp | Призрачные следы / выход с поляны | 88×54 | Нет | Следы чужой печати и переходы Хижина ↔ Поляны |
| props/prop_chest_closed.webp / prop_chest_open.webp (temp) | Сундук (закрыт / открыт) | 72×68 | 58×28 | Тайники за преградами на полянах |
| props/prop_tree_dark_1..2 / prop_tree_autumn_1..2 (temp) | 4 сказочных дерева | 180×240 | 42×24 | Декор и Y-sorting перекрытия полян |
| props/prop_old_mill.webp | Старая мельница | 185×170 | 155×42 | Доминанта Поляны 4 (интерактив моральной развилки) |
| props/node_lunar_herb.webp (temp) | Узел: Лунная трава | 56×52 | Нет | Поляна 1 |
| props/node_rune_dust.webp (temp) | Узел: Руническая пыль | 54×48 | Нет | Поляна 1 |
| props/node_glow_mushroom.webp (temp) | Узел: Светящийся гриб | 56×54 | Нет | Поляна 2 |
| props/node_amber_resin.webp (temp) | Узел: Янтарная смола | 64×52 | Нет | Поляна 2 |
| props/node_lunar_shard.webp | Узел: Лунный осколок | 56×58 | Нет | Поляна 3 |
| props/node_silver_dew.webp | Узел: Серебряная роса | 54×50 | Нет | Поляна 3 |
| props/node_mill_pollen.webp | Узел: Мельничная пыльца | 58×52 | Нет | Поляна 4 |
| props/node_night_bloom.webp | Узел: Ночной цвет | 56×54 | Нет | Поляна 4 (появляется при выборе «Уговор с духом») |

Новые промпты v2.0 (полевые преграды и объекты):

- Проклятый терновник (`props/prop_bramble_cursed.webp`): [BASE_STYLE]. Isolated standalone 2D RPG prop sprite of a dense tangled thicket of cursed dark-plum thorny bramble vines with faint glowing violet-crimson runes woven through the thorns, orthographic top-down 3/4 RPG perspective, crisp readable silhouette with subtle dark outline, centered with base near bottom edge, isolated on flat solid light-grey background for alpha cutout, NO baked ground shadow, NO text.
- Доска поручений (`props/prop_notice_board.webp`): [BASE_STYLE]. Isolated standalone 2D RPG prop sprite of a cozy carved dark-oak witch notice board with a tiny mossy shingled roof, pinned parchment notes and a small folded white paper bird perched on top, orthographic top-down 3/4 perspective, waist-to-chest height scale, isolated on flat solid light-grey background, NO baked ground shadow, NO text.
- Улика «Чужая печать» (`props/prop_alien_seal.webp`): [BASE_STYLE]. Isolated standalone 2D RPG floor decal sprite of an eerie glowing violet-amber arcane seal scorched into mossy flagstones, intricate mysterious crescent-and-eye rune pattern, orthographic top-down 3/4 view, isolated on flat solid dark background for additive/alpha overlay, NO text.
- Ночной цвет (`props/node_night_bloom.webp`): [BASE_STYLE]. Isolated standalone 2D RPG pickup node sprite of a rare enchanted midnight-blue and glowing silver-violet moonflower blossom surrounded by tiny floating stardust motes, orthographic 3/4 view, isolated on flat solid light-grey background, NO ground shadow, NO text.

## Раздел 5. Персонажи, 7 фамильяров (5 базовых + 2 Мифических) и враги

### 5.1. Главные герои, Кот-хранитель, Торговец и Босс

- Ведьма и Колдун: готовые ассеты из `public/assets/heroes/lunar-v1/` + позы каста (`heroes/hero_witch_cast.webp`, `heroes/hero_warlock_cast.webp`) и портреты (`portraits/hero_witch_portrait.webp`, `portraits/hero_warlock_portrait.webp`).
- Кот-хранитель (`npcs/npc_cat_keeper.webp` (temp `cat_01.webp`), `portraits/portrait_cat_keeper.webp` 128×128): дымчато-чёрный пушистый кот с золотым медальоном и ехидным янтарным взглядом.
- Заезжий торговец (`npcs/npc_trader.webp`, `portraits/portrait_trader.webp` 128×128): уютный странствующий лавочник с рюкзаком трав и фонарём.
- Жадный Мельник (`enemies/boss_miller_idle.webp`, `enemies/boss_miller_telegraph.webp`, `enemies/boss_miller_icon.webp`; смотрят ВЛЕВО, 200×215): сказочный великан-мельник в богатом кафтане в золотой пыльце с гигантским руническим жерновом.

### 5.2. Все 7 фамильяров (по 3 файла на зверя: *_idle.webp, *_pass.webp, *_icon.webp; смотрят ВПРАВО)

| Префикс | Фамильяр | Категория | Размер в бою | Визуальный образ (эталон: Моховой Барсук) |
| --- | --- | --- | --- | --- |
| familiars/fam_badger | Моховой Барсук | Базовый | 104×92 | Утверждённый эталон: пушистый барсук в мхе, светящихся грибах, резной коре с золотом и янтарном амулете. |
| familiars/fam_fox | Искра-Лиса | Базовый | 108×98 | Изящная рыжая лиса с хвостом, переходящим в тёплое янтарное пламя, медный ошейник, искры у лап. |
| familiars/fam_owl | Лунная Сова | Базовый | 102×106 | Величественная ночная сова с сапфирово-серебряным оперением, золотым полумесяцем на лбу и мягким светом на крыльях. |
| familiars/fam_raven | Инеевый Ворон | Базовый | 106×102 | Иссиня-чёрный ворон с морозными узорами инея на перьях, ледяным кристаллом на груди и тёмным шарфом с бронзовой пряжкой. |
| familiars/fam_hedgehog | Тёрновый Ёж (Спорик) | Базовый | 96×88 | Плотный ёж-брузер с бронзово-деревянными шипами, светящимися изумрудными спорами между иглами и ремешком. |
| familiars/fam_ash_wolf | Пепельный Волк | Мифический | 132×124 | Могучий чёрный сказочный волк с тлеющими оранжево-золотыми угольками и пеплом в густой гриве, резной бронзовый наплечник с руной феникса, светящиеся янтарные глаза. |
| familiars/fam_mirror_lynx | Зеркальная Рысь | Мифический | 126×122 | Грациозная дымчато-серебристая рысь с парящими осколками волшебного зеркала в воротнике-гриве, кисточками с сапфировым свечением и тонкой золотой короной-обручем. |

### 5.3. Готовые промпты ChatGPT для 2 Мифических фамильяров (прикладывать Мохового Барсука!)

- Пепельный Волк (fam_ash_wolf_idle.webp):

```text
[BASE_STYLE]. Full-body 2D fantasy RPG mythic familiar creature sprite of a majestic dark-charcoal Ash Wolf, larger and more regal than a regular pet, with thick painterly fur glowing softly with smoldering amber embers and drifting ash sparks along its mane and tail, wearing an ornate antique-bronze chest talisman with a subtle ember rune, intense glowing golden eyes. Match the EXACT rich painterly fur texture, cozy dark-fairytale craft detail and delicate outline of our attached Moss Badger reference. Orthographic 3/4 view facing RIGHT, paws near bottom edge, isolated on flat solid light-grey background for alpha cutout, NO ground shadow, NO text.
```

(Для позы возрождения fam_ash_wolf_pass.webp добавить: rearing forward in a fierce fiery phoenix-like howl with blazing golden-orange ember aura bursting from its mane.)
- Зеркальная Рысь (fam_mirror_lynx_idle.webp):

```text
[BASE_STYLE]. Full-body 2D fantasy RPG mythic familiar creature sprite of a regal, mystical Mirror Lynx with sleek silver-plum painterly fur, floating translucent enchanted mirror shards arranged like a ruff around its neck reflecting soft sapphire and gold light, tufted ears glowing faintly with arcane cyan, delicate antique-gold filigree collar and serene clever eyes. Match the EXACT rich painterly rendering quality and delicate outline of our attached Moss Badger reference. Orthographic 3/4 view facing RIGHT, paws near bottom edge, isolated on flat solid light-grey background for alpha cutout, NO ground shadow, NO text.
```

(Для позы «паса» fam_mirror_lynx_pass.webp добавить: poised gracefully with a shimmering circular arcane mirror shield spinning in front of its paws.)

### 5.4. Враги Лунного леса и Башни (4 архетипа, смотрят ВЛЕВО)

- enemies/enemy_briar (Колючий куст-воришка, 96×96), enemies/enemy_stump (Лесной пень-громила, 124×132), enemies/enemy_wisp (Болотный огонёк в фонаре-клетке, 92×112), enemies/enemy_golem (Мельничный голем, 136×146) — промпты сохраняются из Арт-ТЗ v1.1 (обязательно facing LEFT).

## Раздел 6. Иконки, UI-кит v2.0 (HTML/CSS поверх Canvas) и VFX

### 6.1. Полный реестр иконок (128×128 px, WebP в `public/assets/v2/icons/...`)

- 8 ресурсов мира (`icons/resources/`): `icon_res_lunar_herb.webp` (temp), `icon_res_rune_dust.webp` (temp), `icon_res_glow_mushroom.webp` (temp), `icon_res_amber_resin.webp` (temp), `icon_res_lunar_shard.webp` (temp), `icon_res_silver_dew.webp`, `icon_res_mill_pollen.webp`, `icon_res_night_bloom.webp` (Ночной цвет).
- 4 стихии героя и Чутьё (`icons/spells/`): `icon_gift_fire.webp` (temp), `icon_gift_ice.webp` (temp), `icon_gift_astral.webp` (Астрал — светящийся фиолетовый глаз/кристалл), `icon_gift_whirlwind.webp` (Вихрь — изумрудно-серебряный вихрь с листьями), `icon_sight_sense.webp` (Взгляд сквозь морок — глаз-фонарь).
- 6 боевых зелий (`icons/potions/`): `icon_pot_smoke.webp`, `icon_pot_fury_spark.webp`, `icon_pot_lunar_water.webp`, `icon_pot_frost_vial.webp`, `icon_pot_fire_nectar.webp`, `icon_pot_second_breath.webp`.
- 4 детективных зелья (`icons/potions/`): `icon_det_insight.webp`, `icon_det_truth.webp`, `icon_det_sleep_mist.webp`, `icon_det_cleanse.webp`.
- 6 амулетов билда (`icons/amulets/`): `icon_amu_ember.webp`, `icon_amu_frost.webp`, `icon_amu_pendulum.webp`, `icon_amu_oak.webp`, `icon_amu_eye.webp`, `icon_amu_clover.webp`.
- Валюты и жетоны (`icons/currency/`, 6 шт.): `icon_cur_coins.webp` (temp), `icon_cur_sapphires.webp` (temp), `icon_cur_moon_energy.webp`, `icon_token_lunar.webp` (Лунный жетон), `icon_token_star.webp` (Звёздный жетон), `icon_cur_star_dust.webp` (Звёздная пыль).
- Значки «пасов» над врагами (`icons/tags/`, 64×64): `tag_frost.webp`, `tag_heat.webp`, `tag_spores.webp`, `tag_lunar_mark.webp`, `tag_knockdown.webp`, `tag_mirror.webp`.

### 6.2. Обновлённый UI-кит и VFX v2.0 (`public/assets/v2/ui/` и `vfx/`)

- 9-slice панели, кнопки и рамки (`ui/`): `ui_panel_oak_9s.webp`, `ui_panel_parchment_9s.webp`, `ui_btn_emerald_9s.webp`, `ui_btn_bronze_9s.webp`, `ui_btn_gold_9s.webp`, `ui_bar_frame_9s.webp`, `ui_medallion_bronze.webp` (temp), `ui_portrait_frame.webp` (temp).
- Искры, звёзды, рамки рангов и аура (`ui/`): `ui_spark_empty.webp`, `ui_spark_full.webp`, `ui_star_empty.webp`, `ui_star_full.webp`, `ui_aura_6star_gold.webp`, `ui_rank_frame_white.webp`, `ui_rank_frame_green.webp`, `ui_rank_frame_blue.webp`, `ui_rank_frame_purple.webp`, `ui_rank_frame_gold.webp`.
- Значки экранов (`ui/`): `ui_icon_squad.webp`, `ui_icon_cauldron.webp`, `ui_icon_grimoire.webp`, `ui_icon_map.webp`, `ui_icon_tower.webp`, `ui_icon_arena.webp`, `ui_icon_crown.webp`, `ui_icon_archmage.webp`, `ui_icon_shop.webp`.
- Боевые и мировые VFX (`vfx/`): `vfx_bolt_stage1.webp`, `vfx_bolt_stage5.webp`, `vfx_bolt_stage10.webp`, `vfx_bolt_stage30_homing.webp`, `vfx_telegraph_circle.webp`, `vfx_sight_wave.webp`, `vfx_reaction_burst.webp`, `vfx_summon_flash.webp`.

Промпт ChatGPT для иконок 10 зелий (делать по 1–2 штуки за раз):

```text
[BASE_STYLE]. Tactile richly painted 2D fantasy RPG potion bottle icon of [ВСТАВИТЬ ОПИСАНИЕ ИЗ 6.1], glowing magical glass liquid, ornate antique-bronze stopper and cork, bold unmistakable silhouette readable at 48x48 mobile size, centered on clean flat dark-brown background with generous padding, NO border frame, NO text, NO numbers.
```

Промпт для Искр магии и значков «пасов»:

```text
[BASE_STYLE]. Clean bold 2D fantasy RPG battle HUD icon of [glowing golden-amber arcane spark flame gem / icy frost snowflake crest / blazing ember sparks / glowing emerald spore cloud / silver crescent moon mark / ornate shattered mirror crest], high contrast, instant readability at 32x32 mobile size, isolated on flat solid dark background for alpha cutout, NO text.
```

## Раздел 7. Нарратив и готовые тексты (config/content.config.json)

Все тексты написаны по правилу «короткие реплики как в мессенджере» — максимум 1–2 живые фразы за раз, с юмором Кота-хранителя, ясной детективной интригой и без стен текста. (Примечание синхронизации v2.0.1: базовые реплики и 4 дела уже подключены в `config/content.config.json`; расширенные реплики Раздела 7.1–7.5 ниже — утверждённый эталон для переноса на этапе полировки контента.)

### 7.1. Первые 60 секунд и минуты 1–3 (Онбординг)

Сцена 1 — У крыльца Хижины (0–15 с):

- Кот-хранитель (прыгает на забор): «Опять проспал! Жги терновник — Барсука там сейчас на ремни порежет!»
- Подсказка над кустом: иконка Огня (Коснись, чтобы сжечь).
- После вспышки Огня — Барсук отряхивается и сердито фыркает.
- Кот-хранитель: «Вот, другое дело. А теперь береги шляпу — из кустов лезет хозяин колючек!»

Сцена 2 — Первый бой (15–35 с):

- Барсук сам бросается вперёд и сбивает врага с ног; внизу загорается кнопка Огня.
- Кот-хранитель (короткая плашка сверху): «Барсук сбил его с ног — бей Огнём сейчас!»
- Срабатывает реакция «Добивание» → мгновенная победа.

Сцена 3 — Первая улика (35–60 с):

- На земле светится чужой знак; мигает кнопка «Взгляд сквозь морок».
- Кот-хранитель: «Погоди монеты считать… Включи чутьё. Этот знак — не наш.»
- После волны света следы убегают в лес.
- Кот-хранитель (прижимает уши): «Чужая печать… Кто-то специально травит лес вокруг твоей хижины. Заходи внутрь — без подмоги мы туда не полезем.»

Сцена 4 — В Хижине (1:00–3:00):

- У Алтаря Призыва — Кот: «Разбуди старый Алтарь. Один верный колючий товарищ давно ждёт твоего зова.»
- После 1-го призыва (выпадает Тёрновый Ёж Спорик): «Знакомься — Спорик. Не обнимай, но в драке цены ему нет!»
- У Котла — Кот: «Закинь собранную траву в Котёл и подтяни палочку. Дальше сам — в Лунный лес по следам печати!»

### 7.2. Поляны 2–4 и спасение спутников

- Поляна 2 («Грибная тропа», Искра-Лиса):
- До боя: Лиса мечется в корнях Пня-громилы, осыпая всё искрами. Кот: «Эта рыжая сейчас весь лес спалит! Выручай — пригодится под твой Огонь.»
- После победы (открыт слот 1+2): «Готово! Лиса кидает искры — ты поджигаешь. Полыхнёт на всю поляну!»
- Поляна 3 («Зеркальный пруд», Лунная Сова + стихия Льда):
- До элитного боя: Кот: «Воду мутит Болотный огонёк — любит прятаться за щитом. А на ветке ждёт Сова.»
- После победы (открыт слот 1+3 и стихия Льда): «Вот и вся четвёрка в сборе! И Лёд проснулся — помнишь горячий ключ на первой опушке? Теперь его можно заморозить и забрать тайник!»
- Поляна 4 («Старая мельница», Инеевый Ворон и Жадный Мельник):
- Освобождение Ворона из клетки: Кот: «Ворон покрывает врага инеем. Вдарь следом Огнём — броня любого великана треснет, как орех!»
- Перед боссом — Жадный Мельник (хрипло смеётся): «Моё зерно! Моя пыльца! Кто сунется на двор — пойдёт под жернов!»
- Подсказка перед боем: Осторожно: когда Мельник поднимает жернов (красный круг) — сбей удар Льдом или брось Дымовую склянку!

### 7.3. Большая моральная развилка финала Главы 1 (Старая мельница)

После победы над Мельником жернов раскалывается, и из него вырывается измученный Дух Мельницы, прикованный чужой выжженной печатью. Деревенский староста зовёт тебя из-за ограды.

- Дух Мельницы (тихо): «Я не хотел вредить людям… Незнакомец выжег эту печать на камне и разбудил в мельнике алчность. Отпусти меня — я отблагодарю.»
- Кот-хранитель: «Решай сам. Прогонишь — деревня осыплет золотом. Договоришься — староста поворчит, зато дух вырастит тут редкий Ночной цвет для сильных зелий.»

Две карточки выбора на экране (без «неправильного» ответа):

1. «Изгнать духа силой» — Поляна станет светлой и мирной (`bg_glade_4_bright.webp`). Награда сразу: +1 200 монет, Редкий амулет «Корень дуба», 30 сапфиров.
2. «Снять печать и заключить уговор» — Дух станет тихим союзником (`bg_glade_4_pact.webp`). На поляне навсегда появятся кусты редкого Ночного цвета (+3 каждые 12 ч для варки Эликсира Второго Дыхания).

Финал главы (крючок незакрытого вопроса):

- На расколотом камне остаётся целой часть выжженной печати. На стене Хижины загорается первая светящаяся нить в сторону Ведьминого городка.
- Кот-хранитель (резко мрачнеет, глядя на печать): «Нет… этого знака здесь быть не должно. Он ведёт в Ведьмин городок. И знаешь что…» (отворачивается) «О том, откуда я знаю эту печать, поговорим позже. Когда станешь сильнее.»

### 7.4. Четыре примера коротких дел для Доски поручений (3–5 минут)

1. «Сбежавший котелок» (мирное + бытовая магия): «У бабушки Марфы зачарованный котелок с кашей удрал на Светлячковую опушку!» → Найти следы «Взглядом сквозь морок» → охладить беглеца Льдом (или усыпить Сонным туманом) → награда: 180 монет, 3 Лунные травы, 5 сапфиров.
2. «Потухший очаг пекаря» (короткий детектив): «В пекарне погас огонь и не разгорается — кто-то подсунул морозную щепу.» → Сварить Настой Прозрения → применить у пня на Поляне 2 → разогнать озорного духа Огнём → награда: 260 монет, 2 Рунические пыли, 1 Дымовая склянка.
3. «Серебро в сухих листьях» (дело с Каплями Правды): «Купец клянётся, что его мешочек монет превратился в листья у Зеркального пруда.» → Сварить Капли Правды → проверить тайник у мостика → выяснить, что купец сам перепутал мешки с проказником-домовым → награда: 340 монет, 2 Серебряные росы, 1 Лунный жетон.
4. «Отравленный родник» (дело с Очищающим отваром): «Вода у Старой мельницы стала навевать тревожные сны.» → Одолеть стража-голема → вылить Очищающий отвар в колодец → награда: 450 монет, 2 Мельничные пыльцы, 1 Флакон Стужи.

### 7.5. Готовые короткие тексты для психологических крючков UX

- Пробный бой и подарок 30/50 осколков Пепельного Волка (День 1–2): Кот: «Видел, как он рванул?! Часть его силы уже у тебя — 30 осколков из 50. Осталось совсем чуть-чуть, чтобы позвать его навсегда.»
- Поражение при HP врага < 15% («почти победил»): Заголовок: «Не хватило самую малость!» Текст: «У врага осталось всего {X}% здоровья. Один Флакон Стужи или пара уровней амулета решат этот бой!» Кнопки: В Котёл / Набор «Реванш».
- Потеря места на Арене перед 20:00 МСК: Баннер: «{Имя} потеснил вас с {N}-го места на Арене! До выдачи наград в 20:00 осталось {M} мин.» Кнопка: Вернуть место.
- В 5 шагах от гаранта Звёздного Алтаря: «Звёздный зов почти созрел — до гарантированного Мифического зверя всего {K} призывов!»

## Раздел 8. Очерёдность генерации арта в ChatGPT (4 пакета с точными именами файлов из манифеста)

Не нужно рисовать все картинки разом — заменяйте заглушки пакетами прямо в `public/assets/v2/` (после каждого пакета проверка `python3 tools/art/gen-v2-placeholders.py --check`):

1. Пакет 1 — «Живые первые 60 секунд» (главный приоритет, сразу оживляет старт и Хижину):
- Фоны (`backgrounds/`): `bg_hub_cottage.webp`, `bg_glade_1.webp`, `bg_combat_forest.webp`.
- Пропсы (`props/`): `prop_cottage_exterior.webp`, `prop_cauldron.webp`, `prop_altar_summon.webp`, `prop_tower_portal.webp`, `prop_investigation_wall.webp`, `prop_notice_board.webp`, `prop_bramble_cursed.webp`, `prop_alien_seal.webp`, `prop_spirit_tracks.webp`.
- Персонажи и портреты: `portraits/hero_witch_portrait.webp`, `portraits/hero_warlock_portrait.webp`, `portraits/portrait_cat_keeper.webp`, `familiars/fam_badger_{idle,pass,icon}.webp`, `enemies/enemy_briar_{idle,icon}.webp`.
- UI и иконки: `ui/ui_spark_{empty,full}.webp`, `icons/spells/icon_sight_sense.webp`, `ui/ui_icon_{squad,cauldron,grimoire,map}.webp`, `vfx/vfx_reaction_burst.webp`.
2. Пакет 2 — «Котёл, Алтарь, Зелья и Башня»:
- `backgrounds/bg_combat_tower.webp`, `familiars/fam_hedgehog_{idle,pass,icon}.webp`, `enemies/enemy_stump_{idle,icon}.webp`, `enemies/enemy_wisp_{idle,icon}.webp`, 6 боевых зелий (`icons/potions/icon_pot_*.webp`), 6 амулетов (`icons/amulets/icon_amu_*.webp`), 6 значков «пасов» (`icons/tags/tag_*.webp`), рамки рангов (`ui/ui_rank_frame_*.webp`), VFX выстрелов (`vfx/vfx_bolt_*.webp`).
3. Пакет 3 — «Арена, Мифические и Магазин»:
- `backgrounds/bg_combat_arena.webp`, `props/prop_arena_gate.webp`, `familiars/fam_ash_wolf_{idle,pass,icon}.webp`, `familiars/fam_mirror_lynx_{idle,pass,icon}.webp`, `ui/ui_aura_6star_gold.webp`, `ui/ui_icon_{arena,crown,archmage,shop,tower}.webp`, `icons/currency/{icon_token_lunar,icon_token_star,icon_cur_star_dust,icon_cur_moon_energy}.webp`.
4. Пакет 4 — «Поляны 2–4, Жадный Мельник, Торговец и Детектив»:
- `backgrounds/{bg_glade_2,bg_glade_3,bg_glade_4_dusk,bg_glade_4_bright,bg_glade_4_pact,bg_combat_mill,bg_world_map}.webp`, `props/{prop_old_mill,prop_paper_bird,node_silver_dew,node_lunar_shard,node_mill_pollen,node_night_bloom}.webp`, `npcs/npc_trader.webp`, `portraits/portrait_trader.webp`, `familiars/{fam_fox,fam_owl,fam_raven}_{idle,pass,icon}.webp`, `enemies/enemy_golem_{idle,icon}.webp`, `enemies/boss_miller_{idle,telegraph,icon}.webp`, 4 детективных зелья (`icons/potions/icon_det_*.webp`), `icons/spells/{icon_gift_astral,icon_gift_whirlwind}.webp`.
