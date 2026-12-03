# Колдовство — Арт-ТЗ, промпт-пак и нарратив v2.0 (для ChatGPT и Claude Code)

- Статус документа: Утверждённый рабочий пакет (полностью заменяет Арт-ТЗ v1.1 и синхронизирован с «Колдовство — Единое ТЗ v2.0»).
- Версия: 2.0
- Дата: 2 декабря 2026
- Разделение ролей: ChatGPT генерирует графику строго по слоям и промптам этого документа; Claude Code собирает слоёный ортографический мир, HTML/CSS UI, контракт config/assets.manifest.json и подключает готовые тексты config/content.config.json.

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

### 1.3. Что НЕ рисуем с нуля (перенос из репозитория povelitel-tayn)

- Главные герои (Ведьма и Колдун): забираем готовые ракурсы (166×240) и 8-кадровые листы ходьбы (1328×240) из public/assets/heroes/lunar-v1/ + экран выбора welcome-cover-lunar-v2.webp. В ChatGPT для них можно дорисовать только динамичную позу каста в бою (hero_witch_cast.webp и hero_warlock_cast.webp), если понадобится усилить эффект заклинания.
- Шрифты: локальные Philosopher (заголовки, кнопки, имена) и PT Sans (цифры, статы, таймеры) из public/assets/licenses/.
- Временные заглушки для Спринтов 1–2: пока пакеты ChatGPT в работе, Claude Code может временно подхватить из public/assets/sprites/ спрайты котла, алтаря, сундука, доски, терновника, воды/льда, печатей и кота через assets.manifest.json, а затем заменить их на чистые WebP без правки кода.

### 1.4. Технические требования к файлам и 4-слойный мир

- Формат: WebP 2× от логического размера (сцена 540×960 → фоны 1080×1920, качество 88–92; спрайты — RGBA с чистой альфой и отступом 4 px).
- Вырезка: генерировать на ровном однотонном светло-сером нейтральном фоне без градиента и без падающей тени на земле.
- 4 слоя ходильного мира:
1. Слой 0 — чистая ортографическая подложка земли/пола (без запечённых деревьев, станций, камней и трав).
2. Слой 1 — контактные тени (рисует движок).
3. Слой 2 — отдельные спрайты с pivot = (0.5, 1.0), хитбоксом по основанию и динамическим Y-sorting.
4. Слой 3 — ореолы света, пар над котлом, светлячки, волна «Взгляда сквозь морок».

## Раздел 2. Контракт ассетов и сетка масштаба (логический экран 540×960)

Структура папок: public/assets/v2/ → подпапки backgrounds/, props/, nodes/, heroes/, familiars/, enemies/, icons/, ui/, vfx/.

Единая сетка пропорций от роста главного героя H (120 px в мире, 140 px в бою):

- Главный герой: 96×120 в мире (lunar-v1), 112×140 в бою.
- Базовые фамильяры (5 шт.): 65–85% H (88–106 px).
- Мифические фамильяры (2 шт.): 95–110% H (118–136 px — крупнее и величественнее обычных, сразу читаются на Арене).
- Обычные враги: 75–100% H (96–132 px); элита (Мельничный голем): 125% H (146 px); босс Жадный Мельник: 155% H (215 px).
- Станции и мебель (Котёл, Алтарь, Доска, сундук): строго до пояса героя — 50–65% H (64–104 px).
- Деревья и Старая мельница: 220–320% H (220–320 px), хитбокс только по стволу/фундаменту.

## Раздел 3. Слой 0 — Ортографические фоны локаций и боевые арены (10 файлов, 1080×1920)

| Файл | Назначение | Ракурс и требования |
| --- | --- | --- |
| backgrounds/bg_hub_cottage.webp | Хижина-хаб (коробка комнаты) | Ортография 3/4. Тёмный дубовый пол до краёв, плоский изумрудно-золотой ковёр по центру, окна и полки строго в стенах. Пол полностью ПУСТОЙ. |
| backgrounds/bg_glade_01.webp | Поляна 1 «Светлячковая опушка» | Ортография 3/4. Мшистая трава, широкая тропа из тёплого камня/земли, кромка леса только по периметру. Центр свободный. |
| backgrounds/bg_glade_02.webp | Поляна 2 «Грибная тропа» | Ортография 3/4. Осенняя лесная тропа, янтарный мох, опавшие листья, спокойный фон под яркие грибы-пропсы. |
| backgrounds/bg_glade_03.webp | Поляна 3 «Зеркальный пруд» | Ортография 3/4. Тихий голубовато-бирюзовый пруд, каменистый берег и плоский деревянный мостик, широкий обход вокруг. |
| backgrounds/bg_glade_04_cursed.webp | Поляна 4 «Старая мельница» (до финала) | Ортография 3/4. Сумеречный каменный двор с лёгкой дымкой пыльцы, пустое место под спрайт мельницы вверху. |
| backgrounds/bg_glade_04_restored.webp | Поляна 4 «Старая мельница» (после финала) | Та же геометрия 1-в-1, но тёплый золотой закат, распустившиеся сиреневые цветы (при союзе с духом движок добавляет мягкое лунное свечение и Ночной цвет). |
| backgrounds/arena_moon_forest.webp | Боевая арена: Лунный лес | 2.5D боковой ракурс. Ровная лесная площадка в нижней-средней трети (под отряд 1+3 слева и врагов справа), фонари и светлячки в глубине. |
| backgrounds/arena_mill.webp | Боевая арена: Двор мельницы | 2.5D боковой ракурс. Каменный двор перед гигантским колесом мельницы, открытый центр под босса. |
| backgrounds/arena_tower.webp | Боевая арена: Башня испытаний | 2.5D боковой ракурс. Каменный рунический зал с арочными окнами, свечами и сапфировым лунным светом. |
| backgrounds/arena_pvp.webp | Боевая арена: Зал Дуэльной Арены | 2.5D боковой ракурс. Парадный круглый ведьминский двор/зал с античными золотыми рунами на каменном полу, факелами и знамёнами на заднем плане. |

Готовые промпты (Слой 0):

- Хижина (bg_hub_cottage.webp): [BASE_STYLE]. Full-bleed edge-to-edge vertical 9:16 orthographic top-down 3/4 RPG interior room shell of a cozy witch cottage hub, strictly parallel orthographic RPG camera matching the Bank interior reference (NO vanishing-point corridor distortion), warm dark oak wooden floorboards extending seamlessly to all four edges, flat ornate emerald-and-gold woven runner rug strictly centered vertically, leaded-glass arched window and built-in herb shelves flush against back and side walls, warm golden sconces. Completely empty walkable floor: NO cauldron, NO altar, NO tables, NO chests, NO characters, NO HUD, NO text.
- Поляна 1 (bg_glade_01.webp): [BASE_STYLE]. Full-bleed edge-to-edge vertical 9:16 orthographic top-down 3/4 RPG walkable ground map of an enchanting sunlit Moonlit Forest clearing, strictly parallel orthographic RPG camera matching the garden reference, soft lower-contrast warm mossy grass, wide curving worn-sandstone and dirt walking path from bottom to top, tiny flat wildflowers and fallen autumn leaves, dense spruce and autumn forest border ONLY along outer edges. Clean playable ground layer: NO freestanding trees, NO boulders, NO props in the middle, NO characters, NO HUD, NO text.
- Боевая Арена PvP (arena_pvp.webp): [BASE_STYLE]. Full-bleed vertical 9:16 mobile 2.5D side-view fantasy RPG PvP arena background of a grand enchanted witch dueling courtyard at twilight, ancient stone floor inlaid with subtle glowing antique-gold runic circle across the lower-middle third for a 4-hero squad on the left and rival squad on the right, warm golden braziers, carved stone arches and deep plum banners in the background. Uncluttered battle floor, NO characters, NO monsters, NO HUD, NO text.

## Раздел 4. Слой 2 — Станции, полевые преграды и узлы ресурсов (26 файлов, RGBA WebP)

Все спрайты: pivot = (0.5, 1.0). Хитбокс — только у твёрдых объектов.

| Файл | Объект | Логич. W×H | Хитбокс W×H | Назначение в v2.0 |
| --- | --- | --- | --- | --- |
| props/prop_cauldron.webp | Котёл Возвышения и зелий | 96×92 | 72×34 | Станция Хижины (Возвышение + 10 зелий) |
| props/prop_altar.webp | Алтарь Призыва | 100×104 | 76×36 | Станция Хижины (Лунный и Звёздный Алтари) |
| props/prop_tower_portal.webp | Портал в Башню испытаний | 120×140 | 88×30 | Вход в Башню 1–25+ у верхней стены Хижины |
| props/prop_arena_banner.webp | Знамя / Арка Арены | 96×124 | 64×28 | Вход на Арену и Гонку первой недели в Хижине |
| props/prop_notice_board.webp | Доска поручений у крыльца | 84×96 | 64×24 | Короткие дела (бумажные птицы и 2–3 записки) |
| props/prop_bramble_cursed.webp | Проклятый терновник (Огонь) | 110×86 | 92×40 | Преграда у крыльца (0–15 с) и на Поляне 2; сжигается Огнём |
| props/prop_hot_spring.webp | Горячий проклятый ключ (Лёд) | 116×72 | 96×48 | Преграда к тайнику на Поляне 1; замораживается Льдом |
| props/prop_frozen_spring.webp | Замороженный переход (после Льда) | 116×72 | Нет | Проходимый ледяной мостик поверх ключа |
| props/prop_alien_seal.webp | Улика «Чужая печать» | 68×64 | Нет | Светящийся выжженный знак, проявляется «Взглядом сквозь морок» |
| props/prop_chest_closed.webp / open | Сундук (закрыт / открыт) | 72×68 | 58×28 | Тайники за преградами на полянах |
| props/prop_tree_spruce / amber / plum / lilac | 4 сказочных дерева | 180×240 | 42×24 | Декор и Y-sorting перекрытия полян |
| props/prop_lantern.webp | Кованый фонарь | 56×136 | 24×16 | Тёплый акцент света |
| props/prop_boulder_moss.webp | Мшистый валун с рунами | 96×78 | 76×34 | Разбивка силуэта полян |
| props/prop_mushroom_lamp.webp | Грибной фонарь | 80×96 | 44×24 | Оживление Поляны 2 |
| props/prop_mill_building.webp | Старая мельница | 300×320 | 220×90 | Доминанта Поляны 4 |
| nodes/node_lunar_herb.webp | Узел: Лунная трава | 56×52 | Нет | Поляна 1–2 |
| nodes/node_rune_dust.webp | Узел: Руническая пыль | 54×48 | Нет | Поляна 1, 3 |
| nodes/node_glow_mushroom.webp | Узел: Светящийся гриб | 56×54 | Нет | Поляна 2 |
| nodes/node_amber_resin.webp | Узел: Янтарная смола | 64×52 | Нет | Поляна 2 |
| nodes/node_lunar_shard.webp | Узел: Лунный осколок | 56×58 | Нет | Поляна 3–4 |
| nodes/node_silver_dew.webp | Узел: Серебряная роса | 54×50 | Нет | Поляна 3–4 |
| nodes/node_mill_pollen.webp | Узел: Мельничная пыльца | 58×52 | Нет | Поляна 4 |
| nodes/node_night_bloom.webp | Узел: Ночной цвет | 56×54 | Нет | Поляна 4 (появляется при выборе «Уговор с духом») |

Новые промпты v2.0 (полевые преграды и объекты):

- Проклятый терновник (prop_bramble_cursed.webp): [BASE_STYLE]. Isolated standalone 2D RPG prop sprite of a dense tangled thicket of cursed dark-plum thorny bramble vines with faint glowing violet-crimson runes woven through the thorns, orthographic top-down 3/4 RPG perspective, crisp readable silhouette with subtle dark outline, centered with base near bottom edge, isolated on flat solid light-grey background for alpha cutout, NO baked ground shadow, NO text.
- Доска поручений (prop_notice_board.webp): [BASE_STYLE]. Isolated standalone 2D RPG prop sprite of a cozy carved dark-oak witch notice board with a tiny mossy shingled roof, pinned parchment notes and a small folded white paper bird perched on top, orthographic top-down 3/4 perspective, waist-to-chest height scale, isolated on flat solid light-grey background, NO baked ground shadow, NO text.
- Улика «Чужая печать» (prop_alien_seal.webp): [BASE_STYLE]. Isolated standalone 2D RPG floor decal sprite of an eerie glowing violet-amber arcane seal scorched into mossy flagstones, intricate mysterious crescent-and-eye rune pattern, orthographic top-down 3/4 view, isolated on flat solid dark background for additive/alpha overlay, NO text.
- Ночной цвет (node_night_bloom.webp): [BASE_STYLE]. Isolated standalone 2D RPG pickup node sprite of a rare enchanted midnight-blue and glowing silver-violet moonflower blossom surrounded by tiny floating stardust motes, orthographic 3/4 view, isolated on flat solid light-grey background, NO ground shadow, NO text.

## Раздел 5. Персонажи, 7 фамильяров (5 базовых + 2 Мифических) и враги

### 5.1. Главные герои, Кот-хранитель и Босс

- Ведьма и Колдун: готовые ассеты из povelitel-tayn/public/assets/heroes/lunar-v1/. При желании дорисовать 2 боевые позы каста (hero_witch_cast.webp, hero_warlock_cast.webp, 112×140).
- Кот-хранитель (npc_cat_idle.webp 68×68, npc_cat_portrait.webp 128×128): дымчато-чёрный пушистый кот с золотым медальоном и ехидным янтарным взглядом.
- Жадный Мельник (boss_miller_idle.webp, telegraph, attack, portrait; смотрят ВЛЕВО, 200×215): сказочный великан-мельник в богатом кафтане в золотой пыльце с гигантским руническим жерновом.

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

### 6.1. Полный реестр иконок (128×128 px, WebP)

- 8 ресурсов мира: icon_res_lunar_herb, rune_dust, glow_mushroom, amber_resin, lunar_shard, silver_dew, mill_pollen, night_bloom (Ночной цвет).
- 4 стихии героя: icon_gift_fire (Огонь), icon_gift_ice (Лёд), icon_gift_astral (Астрал — светящийся фиолетовый глаз/кристалл), icon_gift_whirlwind (Вихрь — изумрудно-серебряный вихрь с листьями).
- 6 боевых зелий: icon_pot_smoke (пузатая серо-лиловая склянка с клубами дыма), icon_pot_fury_spark (огранённый флакон с прыгающими золотыми искрами), icon_pot_lunar_water (полумесячный сосуд с серебристо-голубой водой), icon_pot_frost_vial (сосуд в инее с синим ледяным ядром), icon_pot_fire_nectar (флакон с густой пылающей янтарной смолой), icon_pot_second_breath (роскошный золотой фиал с алым сердцем-огнём и крылышками из бронзы).
- 4 детективных зелья: icon_det_insight (фиолетовый флакон-линза с глазом прозрения), icon_det_truth (прозрачная каплевидная склянка с золотым светом), icon_det_sleep_mist (флакон с сиреневым сонным облачком и звёздочкой), icon_det_cleanse (изумрудно-золотой кувшинчик с травяным листком).
- 6 амулетов билда: icon_amulet_ember, frost, pendulum, oak, eye, clover.
- Валюты и жетоны (6 шт.): icon_coin, icon_sapphire, icon_moon_energy, icon_token_lunar (Лунный жетон), icon_token_star (Звёздный жетон), icon_star_dust (Звёздная пыль).
- Отвары Котла Возвышения: 18 базовых (Белый/Зелёный/Синий) + 12 старших (Фиолетовый/Золотой) — можно начинать с 18 иконок и дополнить Фиолетовый/Золотой в Пакете 3.

### 6.2. Обновлённый UI-кит v2.0 (HTML/CSS поверх Canvas)

К базовым 22 элементам 9-slice из Арт-ТЗ v1.1 (ui_panel_wood, ui_panel_parchment, ui_ribbon_header, ui_dialog_box, ui_currency_pill, ui_medallion_frame, ui_btn_gold, ui_btn_emerald, ui_btn_dark, ui_btn_close, рамки Белый/Зелёный/Синий/Фиолетовый и звёздочка) добавляются элементы v2.0:

- ui/ui_spark_empty.webp и ui/ui_spark_full.webp (64×64) — погасшая бронзовая ячейка и горящая янтарно-золотая Искра магии для нижней панели боя (3–4 шт. над кнопками).
- ui/ui_tag_frost.webp, ui/ui_tag_heat.webp, ui/ui_tag_spores.webp, ui_tag_lunar.webp, ui_tag_knockdown.webp, ui_tag_mirror.webp (64×64) — крупные, мгновенно читаемые иконки «пасов» над головами врагов.
- ui/ui_slot_rank_gold.webp (128×128) — резная золотая рамка Золотого ранга Котла и Легендарных амулетов.
- ui/ui_aura_6star.webp (256×256) — мягкое золотое руническое сияние позади спутника 6★ Абсолюта.
- ui/ui_icon_sense.webp (96×96) — медальон кнопки «Взгляд сквозь морок» (светящийся глаз-фонарь).
- ui/ui_icon_arena.webp, ui/ui_icon_crown.webp, ui/ui_icon_archmage.webp (96×96) — значки Арены, Гонки первой недели и Статуса Архимага.

Промпт ChatGPT для иконок 10 зелий (делать по 1–2 штуки за раз):

```text
[BASE_STYLE]. Tactile richly painted 2D fantasy RPG potion bottle icon of [ВСТАВИТЬ ОПИСАНИЕ ИЗ 6.1], glowing magical glass liquid, ornate antique-bronze stopper and cork, bold unmistakable silhouette readable at 48x48 mobile size, centered on clean flat dark-brown background with generous padding, NO border frame, NO text, NO numbers.
```

Промпт для Искр магии и значков «пасов»:

```text
[BASE_STYLE]. Clean bold 2D fantasy RPG battle HUD icon of [glowing golden-amber arcane spark flame gem / icy frost snowflake crest / blazing ember sparks / glowing emerald spore cloud / silver crescent moon mark / ornate shattered mirror crest], high contrast, instant readability at 32x32 mobile size, isolated on flat solid dark background for alpha cutout, NO text.
```

## Раздел 7. Нарратив и готовые тексты (config/content.config.json)

Все тексты написаны по правилу «короткие реплики как в мессенджере» — максимум 1–2 живые фразы за раз, с юмором Кота-хранителя, ясной детективной интригой и без стен текста.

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

1. «Изгнать духа силой» — Поляна станет светлой и мирной. Награда сразу: +1 200 монет, Редкий амулет, 30 сапфиров.
2. «Снять печать и заключить уговор» — Дух станет тихим союзником. На поляне навсегда появятся кусты редкого Ночного цвета (упрощают варку Эликсира Второго Дыхания для Арены).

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
- Потеря места на Арене перед 20:00: Баннер: «{Имя} потеснил вас с {N}-го места на Арене! До выдачи наград в 20:00 осталось {M} мин.» Кнопка: Вернуть место.
- В 5 шагах от гаранта Звёздного Алтаря: «Звёздный зов почти созрел — до гарантированного Мифического зверя всего {K} призывов!»

## Раздел 8. Очерёдность генерации арта в ChatGPT (4 удобных пакета под спринты)

Не нужно рисовать все картинки разом — генерируй строго под текущий спринт Claude Code:

1. Пакет 1 — «Живые первые 60 секунд» (под Спринт 2, ~18 файлов):
- Фоны: bg_hub_cottage, bg_glade_01, arena_moon_forest.
- Пропсы и узлы: prop_cauldron, prop_altar, prop_tower_portal, prop_notice_board, prop_bramble_cursed, prop_alien_seal, prop_tree_spruce, prop_tree_amber, prop_lantern, node_lunar_herb, node_rune_dust.
- Персонажи: npc_cat (idle + portrait), чистая вырезка fam_badger (+ pass + icon), enemy_briar (idle + attack). (Герои уже готовы в lunar-v1!)
- Базовый UI: ui_panel_wood, ui_btn_gold, ui_btn_emerald, ui_btn_close, ui_dialog_box, ui_currency_pill, ui_medallion_frame, ui_spark_empty, ui_spark_full, ui_icon_sense, icon_gift_fire.
2. Пакет 2 — «Котёл, Алтарь, Зелья и Башня» (под Спринт 3):
- arena_tower, fam_hedgehog (Спорик), enemy_stump, enemy_wisp, icon_gift_ice, 6 боевых зелий, 6 амулетов, 18 отваров Котла (Белый/Зелёный/Синий), 6 значков «пасов» над врагами, рамки рангов (Белый–Золотой), 5 VFX эволюции выстрела.
3. Пакет 3 — «Арена, Мифические и Магазин» (под Спринт 4):
- arena_pvp, prop_arena_banner, Пепельный Волк (fam_ash_wolf ×3), Зеркальная Рысь (fam_mirror_lynx ×3), ui_aura_6star, ui_icon_arena, ui_icon_crown, ui_icon_archmage, icon_token_lunar, icon_token_star, icon_star_dust.
4. Пакет 4 — «Поляны 2–4, Жадный Мельник и Детектив» (под Спринт 5):
- bg_glade_02, bg_glade_03, bg_glade_04_cursed и restored, arena_mill, prop_mill_building, prop_hot_spring / frozen_spring, prop_mushroom_lamp, prop_chest (closed/open), node_night_bloom и остальные узлы, fam_fox, fam_owl, fam_raven, enemy_golem, boss_miller (×4), 4 детективных зелья, icon_gift_astral, icon_gift_whirlwind.
