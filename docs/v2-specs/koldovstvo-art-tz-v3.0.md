# Колдовство v2 — Арт-ТЗ v3.0 для ChatGPT (живописный реализм)

- Статус: рабочий документ для генерации всей графики v2 в ChatGPT. Заменяет разделы 1–6 и 8 документа `koldovstvo-art-tz-prompts-narrative-v2.0.md`. Нарратив (раздел 7 того документа) остаётся в силе.
- Дата: 4 декабря 2026.
- Решения владельца, на которых основан документ: единый стиль — живописный реализм; Поляны 1–4 — большие карты с прокруткой; сервер подключается отдельным этапом (см. `docs/v2-decisions.md`).
- Имена файлов совпадают с ключами `config/assets.manifest.json`. Новые ключи помечены «новый».

## 1. Почему игра сейчас выглядит плохо и что меняем

Сейчас в кадре сталкиваются четыре разных стиля: герои нарисованы милым чиби с огромной головой, Барсук, Сова и Ворон почти реалистичны, враги мрачные и сверхдетализированные, а Хижина и мельница взяты из городских ассетов другой главы. Масштабы тоже не согласованы: кот размером с котёл, мельница — это городской склад. Поляны собраны из повторяющихся тайлов, поэтому выглядят пустыми пятнами.

Что меняем:

1. Один стиль на всё: живописный сказочный реализм. Барсук, Сова и Ворон в текущей версии ближе всего к цели.
2. Один свет на всё: тёплые сумерки Лунного края, тёплые фонари против холодных сине-зелёных теней, свет всегда сверху слева.
3. Одна камера на мир (высокая 3/4 сверху, как в классических 2D-RPG) и одна камера на бой (сбоку, чуть сверху).
4. Каждый персонаж сначала получает лист-эталон (model sheet), и все следующие картинки с ним рисуются по этому листу.
5. Локации — цельные живописные картины, а не тайлы. Интерактивные объекты рисуются отдельно, а на картине под них оставляется пустое место.

## 2. Арт-направление

### 2.1. Как должно ощущаться

- «Тёплый свет в глубоком уюте»: осенний Лунный лес в сумерках, фонари, светлячки, туман у земли, мох, бархатные тени.
- Сказка, а не хоррор. Враги загадочные и немного жутковатые, но не страшные: без крови, оскала с мясом и уродства. Игра должна нравиться и в 10 лет, и в 60.
- Реализм в фактуре и пропорциях (мех, перья, кора, ткань, металл, стекло) при сказочных цветах и свете.
- Читаемость прежде детализации. На телефоне персонаж занимает 100–140 px по высоте, поэтому силуэт должен узнаваться с первого взгляда.

### 2.2. Пропорции и читаемость

- Люди: естественные пропорции, около 6 голов в росте. Голова и кисти чуть крупнее анатомии, чтобы лицо и посох читались на маленьком экране. Это не чиби и не аниме.
- Звери: реалистичная анатомия, выразительные глаза, позы с характером.
- Силуэт: у каждого персонажа есть один главный опознавательный признак: шляпа с полумесяцем у героев, мох на спине у Барсука, тлеющая грива у Волка, жернов у Мельника.
- Контраст с фоном: на персонаже есть мягкий контровой свет (rim light), который отделяет его от земли.

### 2.3. Палитра (ориентир, не рисовать текстом)

- Лес: хвойная сине-зелень `#2F5252`, мох `#4E643B`, винная листва `#7D3243`, осенний янтарь `#C87A42`, сирень `#9F6FC2`, тёплый камень `#B8A586`.
- Дерево и интерфейс: тёмный дуб `#3B2316`, глубокая тень `#1F140E`, античное золото `#D4A44C`, изумруд `#2E7D4F`.
- Магия: янтарный свет `#FFBE55`, лёд `#4FC3F7`, астрал `#9B6BFF`, огонь `#FF6B2B`, опасность `#FF3B4E`.
- Ранги Котла: Белый `#EAE2D3`, Зелёный `#5EC46A`, Синий `#4DA3F5`, Фиолетовый `#A86BF5`, Золотой `#F59B42`.

### 2.4. Камеры

| Где | Камера | Куда смотрят персонажи |
| --- | --- | --- |
| Мир: Крыльцо, Хижина, Поляны | Высокая 3/4 сверху (около 40° вниз), параллельная проекция без перспективного «коридора» | Герой — в 3 сторонах (вперёд, назад, вбок) |
| Бой | Сбоку, камера чуть сверху (около 20°), земля занимает нижние 45% кадра | Свои смотрят вправо, враги — влево |
| Персонажи и звери (спрайты) | 3/4 сбоку, чуть сверху (около 25°). Один спрайт подходит и для мира, и для боя | Фамильяры, Кот и NPC — вправо; враги — влево. Зеркалим кодом при необходимости |
| Иконки | Предмет крупно, чуть сверху, мягкое свечение | — |

## 3. Как работать в ChatGPT

### 3.1. Технические правила

1. Один файл — одна картинка, один объект. Не просить «лист из 6 иконок», если это не лист-эталон.
2. Форматы генерации: квадрат `1024×1024` (иконки, звери, предметы), вертикаль `1024×1536` (люди, высокие объекты, фоны), горизонталь `1536×1024` (листы-эталоны, широкие объекты). Если доступно большее разрешение, брать его.
3. Спрайты и иконки — **прозрачный фон (PNG)**, без земли и без падающей тени: тени рисует движок. Если ChatGPT нарисовал фон, попросить: `Same image, transparent background, PNG`.
4. Объект целиком в кадре с запасом 5–10% по краям. Ничего не обрезано: ни уши, ни хвост, ни посох.
5. Никакого текста, букв, цифр, подписей, водяных знаков и рамок (кроме самих рамок интерфейса).
6. Фоны — во весь кадр, без персонажей и без интерфейса.
7. Размер, обрезку, WebP и подключение делаю я. От тебя нужен PNG с правильным именем.

### 3.2. Порядок

1. **Пакет 0 (эталоны) — сначала.** Без утверждённых листов-эталонов остальное не рисуем: иначе снова будет разнобой.
2. Каждый пакет делается в **отдельном чате ChatGPT**. Первое сообщение — «Стартовое сообщение пакета» (раздел 4), к нему прикрепляются эталоны, указанные в пакете.
3. Дальше по одному промпту на картинку. Если стиль начинает «уплывать», заново прикрепить эталон и написать: `Keep exactly the same style, lighting and level of detail as the attached reference.`
4. Неудачную картинку не исправлять бесконечно: после 2–3 правок лучше сгенерировать заново.

### 3.3. Проверка картинки перед сдачей

- [ ] Тот же стиль, что у эталонов: живописная фактура, не чиби, не мультяшный контур, не 3D-пластик.
- [ ] Свет сверху слева, тёплый.
- [ ] Персонаж совпадает со своим листом-эталоном: лицо, цвета, одежда, отличительные признаки.
- [ ] Смотрит в нужную сторону.
- [ ] Прозрачный фон, нет тени на земле, ничего не обрезано.
- [ ] Нет текста и водяных знаков.
- [ ] Силуэт узнаётся, если уменьшить картинку до размера ногтя.

### 3.4. Как сдать

Загрузить PNG в репозиторий в папку `art/inbox/<номер пакета>/` (на GitHub: Add file → Upload files) с именем из колонки «Файл», например `art/inbox/p1/fam_badger_idle.png`. Эталоны пакета 0 — в `art/reference/`. Можно присылать частями. Я обрежу картинки, приведу к размеру, переведу в WebP, подключу в игру и покажу скриншоты.

## 4. Стиль-блоки для промптов

### 4.1. STYLE — вставлять в стартовое сообщение каждого пакета

```text
For every image in this chat use exactly this art style:
Hand-painted 2D fantasy game art in a rich painterly semi-realistic style, like a premium illustrated fantasy RPG. Believable anatomy and natural proportions (people about 6 heads tall, head and hands very slightly enlarged for readability), detailed fur, feathers, bark, moss, cloth, leather, glass and metal textures, visible soft brushwork. Lighting: warm golden lantern and candle light from the upper left against deep velvety blue-green twilight shadows, gentle rim light separating the subject from the background. Enchanted autumn "Moonlit Forest" palette: spruce teal, moss green, autumn amber, wine burgundy, lilac, dark oak, antique gold, with small accents of ice-blue and violet magic. Mood: cozy, magical, mysterious fairytale — never grim, gory or horror. Clean readable silhouettes. NOT chibi, NOT anime, NOT cartoon with thick outlines, NOT 3D render, NOT photo. No text, no letters, no numbers, no watermark, no UI, no frame.
Reply only with the image. Keep this style identical for every following request.
```

### 4.2. Форматные хвосты (дописываются в конце конкретного промпта)

- `[SPRITE-R]`: `Single isolated full-body subject, three-quarter side view from slightly above, facing RIGHT, whole body inside the frame with generous margin, transparent background, no ground, no cast shadow, no other objects.`
- `[SPRITE-L]`: то же, но `facing LEFT`.
- `[PROP]`: `Single isolated object seen from a high three-quarter top-down RPG camera (about 40 degrees), base at the bottom, whole object inside the frame with margin, transparent background, no ground, no cast shadow.`
- `[ICON]`: `Single centered icon object, slightly from above, bold clear silhouette readable at 48 pixels, soft inner glow, square 1024x1024, transparent background, no frame, no text.`
- `[WORLD-BG]`: `Full-bleed vertical 2:3 painting seen from a high three-quarter top-down RPG camera (about 40 degrees, parallel projection, no vanishing-point distortion), no characters, no animals, no text, no UI.`
- `[COMBAT-BG]`: `Full-bleed vertical 2:3 side-view battle background, camera slightly above eye level; flat open ground across the lower-middle 45% of the image for a party on the left and enemies on the right; scenery and depth in the upper part; a few dark foreground plants only at the very bottom edge; no characters, no text, no UI.`
- `[PORTRAIT]`: `Bust portrait from chest up, three-quarter view, looking slightly to the right, expressive face, soft warm light, transparent background, square.`

## 5. Пакет 0 — Эталоны (делать первым, утверждаем вместе)

Сохранять в `art/reference/`. В игру эти картинки не идут, по ним рисуется всё остальное. После пакета 0 пришли их мне: я проверю, как они смотрятся в масштабе игры, и только потом начинаем пакет 1.

Стартовое сообщение: STYLE из 4.1. Прикрепить как ориентир по фактуре текущего Барсука (`public/assets/v2/familiars/fam_badger_idle_painted.webp`) и фон крыльца (`public/assets/v2/backgrounds/bg_porch_twilight.webp`), подписав: `Reference for painterly texture and light only.`

| Файл | Что | Формат | Промпт |
| --- | --- | --- | --- |
| `ref_00_keyart.png` | Ключевой арт — главный ориентир стиля | 1024×1536 | `Key art: a cozy half-timbered witch's cottage with a mossy plum slate roof at the edge of an enchanted autumn forest at twilight, warm glowing windows, a big cauldron glow visible through the window, lanterns on the porch, fog low on the ground, fireflies, a young witch with copper-red hair and a plum wide-brimmed hat standing on the path with a moss-covered badger beside her and a black cat sitting on the fence. Seen from a high three-quarter top-down RPG camera. Vertical 2:3, full-bleed, no text.` |
| `ref_01_witch_sheet.png` | Лист-эталон Ведьмы | 1536×1024 | `Character model sheet on a plain light-grey background: the same young witch shown three times in a row, full body, neutral standing pose — front view, right side view, back view — same scale, evenly lit. She is about 20 years old, friendly confident face, green eyes, light freckles, long wavy copper-red hair; wide-brimmed deep plum witch hat with a small antique-gold crescent pin and two autumn leaves on the band; layered plum-and-wine travelling cloak with subtle gold crescent embroidery on the hem; dark moss-green bodice over a cream linen blouse; brown leather belt with three small glass potion vials and a satchel; brown lace-up leather boots; carved dark-oak staff topped with a glowing ice-blue crystal in her right hand. No text.` |
| `ref_02_warlock_sheet.png` | Лист-эталон Колдуна | 1536×1024 | `Character model sheet on a plain light-grey background: the same young warlock shown three times in a row, full body, neutral standing pose — front view, right side view, back view — same scale. He is about 22, kind determined face, hazel eyes, short tousled auburn hair; the same wide-brimmed deep plum hat with an antique-gold crescent pin; plum-and-wine hooded travelling cloak with gold crescent embroidery; dark moss-green tunic under a brown leather vest; leather belt with potion vials and a satchel; brown leather boots; carved dark-oak staff topped with a glowing ice-blue crystal in his right hand. Same outfit family as the witch so they read as a pair. No text.` |
| `ref_03_badger_sheet.png` | Лист-эталон Мохового Барсука (эталон для всех зверей) | 1536×1024 | `Creature model sheet on a plain light-grey background: the same Moss Badger shown three times — three-quarter front, right side, three-quarter back — same scale. A sturdy European badger with the classic black-and-white striped face, thick grizzled grey fur, a patch of living green moss with tiny ferns and one small glowing mushroom growing on his back and shoulders, a worn leather bracer with a small amber stone on his front left leg, kind brave dark eyes. Realistic anatomy, painterly fur. No text.` |
| `ref_04_cat_sheet.png` | Лист-эталон Кота-хранителя | 1536×1024 | `Creature model sheet on a plain light-grey background: the same Keeper Cat shown three times — sitting three-quarter front, walking right side view, sitting back view — same scale. A sleek black cat with a long elegant tail, large amber-gold eyes, a small nick in the left ear, a thin dark leather collar with a tiny silver crescent charm. Sly, smug, clever expression. Realistic anatomy, painterly fur with blue-violet sheen. No text.` |

Критерий утверждения пакета 0: все пять картинок выглядят как кадры из одной игры. Если нет, перегенерировать тот эталон, который выбивается.

## 6. Пакет 1 — Первые 3 минуты: Крыльцо, обучение, Хижина

Для этапа «Первые 3 минуты + Хижина». Папка `art/inbox/p1/`. Прикрепить: `ref_00_keyart`, а для персонажей ещё их лист-эталон.

### 6.1. Фоны

| Файл | Что | Формат | Промпт (+ хвост) |
| --- | --- | --- | --- |
| `bg_porch_twilight.png` | Крыльцо Хижины, первые 60 секунд | 1024×1536 | `The front yard of the witch's cottage at twilight. The cottage (half-timbered, mossy plum slate roof, warm glowing windows, small wooden porch with a hanging lantern, a stone chimney with a thin curl of smoke) fills the upper third of the image. Below it a beaten-earth yard with mossy stepping stones and fallen autumn leaves; a crooked wooden fence along the right side; amber, wine-red and spruce trees framing the left and right edges; soft fog low to the ground; a path leaving through the bottom edge into the dark forest. Keep the lower-middle area of the yard open and empty for gameplay.` `[WORLD-BG]` |
| `bg_hub_cottage.png` | Интерьер Хижины (один экран, станции вписаны в картину) | 1024×1536 | `Interior of the witch's cottage: one cozy room seen from a high three-quarter top-down RPG camera. Dark oak floorboards, a long woven emerald-and-wine runner rug from the entrance door at the bottom centre up to the back wall. Placed around the walls, each clearly separated: top centre — an investigation wall with pinned parchment clues, a hand-drawn map and red string, beside a tall bookshelf; top left — an ancient arched stone portal with faint blue runes and a starry swirl inside (the Tower portal); top right — a decorated dueling alcove with crossed staves and a wine-red banner with a golden crescent (the Arena entrance); left middle — a big black iron cauldron on a stone hearth with a soft green glow and steam; right middle — a round pale-stone moon altar with an inlaid silver crescent and candles; bottom left near the door — a small wooden notice board with pinned notes; bottom right — a cozy corner with a trader's travelling crate and lantern. Warm lantern light, herbs drying under the ceiling beams. The rug and the central floor must stay open and empty for walking.` `[WORLD-BG]` |
| `bg_combat_forest.png` | Боевой фон: Лунный лес (учебный бой и Поляна 1) | 1024×1536 | `Battle background: a mossy clearing in an enchanted autumn forest at twilight, giant old trees with roots, ferns, lilac flowers and amber leaves in the background, lanterns hanging from branches, fireflies, soft fog; flat open mossy ground in the lower middle.` `[COMBAT-BG]` |

### 6.2. Персонажи

Позы героя: стойки в 3 стороны, поза заклинания и портрет. Ходьбу делаю в коде (покачивание, наклон, взмах плаща), поэтому покадровая анимация не нужна. Шаговые кадры `*_step_a/b` желательны, но не обязательны: делать их, только если ChatGPT держит лицо и одежду без изменений.

| Файл | Что | Формат | Промпт (+ хвост) |
| --- | --- | --- | --- |
| `hero_witch_down.png` | Ведьма, стоит лицом к камере | 1024×1536 | `The witch from the attached model sheet, standing relaxed facing the viewer (front view from a high three-quarter camera), staff in her right hand.` `Transparent background, full body with margin, no shadow.` |
| `hero_witch_up.png` | Ведьма, спиной | 1024×1536 | `The same witch, back view from a high three-quarter camera, walking away, staff in her right hand.` `Transparent background, full body with margin, no shadow.` |
| `hero_witch_side.png` | Ведьма, вбок | 1024×1536 | `The same witch, side view walking to the right, staff in her right hand.` `[SPRITE-R]` |
| `hero_witch_cast.png` | Ведьма колдует (бой) | 1024×1536 | `The same witch casting a spell to the right: staff thrust forward, the ice-blue crystal flaring, cloak swirling, determined face.` `[SPRITE-R]` |
| `hero_witch_portrait.png` | Портрет Ведьмы | 1024×1024 | `The same witch, warm confident smile.` `[PORTRAIT]` |
| `hero_witch_side_step_a.png` / `_b.png` (новый, необязательно) | Шаг левой / правой ногой | 1024×1536 | `Exactly the same image of the witch walking right, only the legs changed: left foot forward` / `right foot forward`. `Nothing else changes.` |
| `hero_warlock_down.png`, `hero_warlock_up.png`, `hero_warlock_side.png`, `hero_warlock_cast.png`, `hero_warlock_portrait.png` | Колдун, тот же набор | как у Ведьмы | Те же промпты с `The warlock from the attached model sheet` |
| `npc_cat_keeper.png` | Кот сидит (мир) | 1024×1024 | `The Keeper Cat from the attached sheet sitting upright, tail curled around paws, smug look.` `[SPRITE-R]` |
| `npc_cat_keeper_fence.png` (новый) | Кот припал на заборе, кричит | 1024×1024 | `The same cat crouched as if on a fence top, leaning forward, mouth open in a sharp meow, ears forward, tail flicking.` `[SPRITE-R]` |
| `portrait_cat_keeper.png` | Портрет Кота: ехидный | 1024×1024 | `The Keeper Cat, sly half-closed eyes, one corner of the mouth up.` `[PORTRAIT]` |
| `portrait_cat_keeper_alarm.png` (новый) | Портрет Кота: тревога | 1024×1024 | `The same cat portrait, alarmed: ears flattened back, pupils wide, fur slightly raised.` `[PORTRAIT]` |
| `fam_badger_idle.png` | Барсук стоит (мир и бой) | 1024×1024 | `The Moss Badger from the attached sheet, standing alert and ready, head up.` `[SPRITE-R]` |
| `fam_badger_pass.png` | Барсук: «пас» — каменная корка и сбивание | 1024×1024 | `The same badger charging forward low to the ground, a thin shell of glowing mossy stone forming over his back, small pebbles flying.` `[SPRITE-R]` |
| `fam_badger_trapped.png` (новый) | Барсук запутался (крыльцо, 0–15 с) | 1024×1024 | `The same badger tangled and struggling, pulling one paw free, annoyed puffing face, a few thorny vines wrapped around his body.` `[SPRITE-R]` |
| `fam_badger_icon.png` | Иконка-портрет Барсука | 1024×1024 | `The Moss Badger head and shoulders, brave friendly look.` `[PORTRAIT]` |
| `fam_hedgehog_idle.png` | Спорик стоит | 1024×1024 | `"Sporik" the Thorn Hedgehog: a round chubby hedgehog whose spines are tangled with tiny thorn twigs, dry autumn leaves and small glowing yellow-green mushrooms, curious bright eyes, standing on the ground.` `[SPRITE-R]` |
| `fam_hedgehog_pass.png` | Спорик выпускает облако спор | 1024×1024 | `The same hedgehog puffed up into a spiky ball, a cloud of glowing green spores bursting from his mushrooms.` `[SPRITE-R]` |
| `fam_hedgehog_icon.png` | Иконка Спорика | 1024×1024 | `The same hedgehog, head and shoulders, curious face.` `[PORTRAIT]` |
| `enemy_briar_idle.png` | Колючий куст-воришка | 1024×1024 | `The Thorny Bramble Thief: a small mischievous creature made of a living dark thorny bramble bush walking on twiggy legs, two glowing amber eyes peeking through the thorns, long twig arms clutching a few stolen gold coins and a striped sock. Eerie-funny, not scary.` `[SPRITE-L]` |
| `enemy_briar_attack.png` (новый) | Воришка атакует | 1024×1024 | `The same Bramble Thief lunging forward, thorny arm whipping out, coins flying.` `[SPRITE-L]` |
| `enemy_briar_icon.png` | Иконка воришки | 1024×1024 | `The same Bramble Thief, glowing eyes in the thorns.` `[PORTRAIT]` |
| `npc_trader.png` | Заезжий торговец | 1024×1536 | `The Wandering Trader: a cheerful middle-aged travelling merchant with a bushy brown beard, a weathered wide-brimmed hat with a pheasant feather, a patched brown coat with many pockets, a huge backpack loaded with jars, scrolls, a lantern and bundles of herbs, standing and waving.` `[SPRITE-R]` |
| `portrait_trader.png` | Портрет торговца | 1024×1024 | `The same trader, hearty grin, winking.` `[PORTRAIT]` |

### 6.3. Объекты крыльца и Хижины

| Файл | Что | Формат | Промпт (+ хвост) |
| --- | --- | --- | --- |
| `prop_bramble_cursed.png` | Проклятый терновник | 1024×1024 | `A dense tangle of cursed dark-plum thorny bramble vines with faint glowing violet-crimson runes woven through the thorns, a hollow in the middle as if something is trapped inside.` `[PROP]` |
| `prop_alien_seal.png` | Улика «Чужая печать» на земле | 1024×1024 | `An eerie glowing violet-and-amber arcane seal burned into mossy flagstones: a circle with a crescent and an open eye, fine runic lines, faint smoke. Flat on the ground, seen from above at an angle.` `Transparent background around the stones, no text.` |
| `prop_spirit_tracks.png` | Призрачные следы | 1536×1024 | `A trail of faint glowing ghostly footprints — small clawed paws and pointed shoes — leading from lower left to upper right, pale violet light with tiny motes, seen from a high top-down camera.` `Transparent background, no ground.` |
| `prop_notice_board.png` | Доска поручений у крыльца | 1024×1024 | `A cozy carved dark-oak notice board with a tiny mossy shingled roof, three pinned parchment notes and a small folded white paper bird perched on top.` `[PROP]` |
| `prop_paper_bird.png` | Бумажная птица с запиской | 1024×1024 | `A small magical folded paper bird in flight, cream parchment with a tiny wax seal, faint golden glow at the wing tips.` `[SPRITE-R]` |

### 6.4. Иконки и интерфейс первых минут

Интерфейс: тёмный дуб и античная бронза, состаренный пергамент. Сдержанно и дорого, без пластиковых градиентов.

| Файл | Что | Промпт (+ хвост) |
| --- | --- | --- |
| `icon_gift_fire.png` | Заклинание «Огонь» | `A swirling flame sigil: a bright orange-gold fireball with an inner rune spiral, small embers.` `[ICON]` |
| `icon_sight_sense.png` | «Взгляд сквозь морок» | `A mystical open eye inside a crescent of pale violet light, rays of light revealing faint runes.` `[ICON]` |
| `icon_cur_coins.png` | Монеты | `A small stack of old gold coins with a crescent stamp, one coin standing on its edge.` `[ICON]` |
| `icon_cur_sapphires.png` | Сапфиры | `A faceted deep-blue sapphire gem with a bright inner sparkle, set on a tiny gold claw.` `[ICON]` |
| `icon_cur_moon_energy.png` | Лунная сила | `A small silver-blue moon flame flickering above a crescent, soft glow.` `[ICON]` |
| `icon_res_lunar_herb.png` | Лунная трава | `A bundle of silvery-green moon herb with tiny glowing pale-blue flowers, tied with twine.` `[ICON]` |
| `icon_res_rune_dust.png` | Руническая пыль | `A small leather pouch spilling glowing golden rune dust with tiny floating rune symbols.` `[ICON]` |
| `ui_icon_squad.png` | Меню: Отряд | `An open leather adventurer's satchel with a badger paw-print charm.` `[ICON]` |
| `ui_icon_cauldron.png` | Меню: Котёл | `A small black iron cauldron with a crescent emblem and green glowing brew with steam.` `[ICON]` |
| `ui_icon_grimoire.png` | Меню: Гримуар | `A thick leather grimoire with brass corners and a glowing crescent clasp, a red string bookmark.` `[ICON]` |
| `ui_icon_map.png` | Меню: Карта | `A rolled parchment map, half open, with a tiny compass and a crescent pin.` `[ICON]` |
| `ui_icon_arena.png` | Арена | `Two crossed wooden staves over a small round shield with a crescent.` `[ICON]` |
| `ui_icon_shop.png` | Магазин | `A small treasure chest, lid open, gold coins and a sapphire glowing inside.` `[ICON]` |
| `ui_spark_empty.png` | Искра магии: пустая | `An empty four-pointed star-shaped crystal socket in antique bronze, dark glass inside, no glow.` `[ICON]` |
| `ui_spark_full.png` | Искра магии: полная | `The same four-pointed star crystal filled with a brilliant golden-amber magical flame, strong glow.` `[ICON]` |
| `ui_panel_oak_9s.png` | Панель окна | `Game UI panel texture: a rectangular frame of carved dark oak with antique bronze corner ornaments (crescents) and a thin gold inner line, dark smooth wood-grain centre. Perfectly symmetrical, flat front view, square 1024x1024, the four corners identical, the edges uniform so it can be stretched (9-slice).` |
| `ui_panel_parchment_9s.png` | Панель-пергамент | `The same as above but the centre is warm aged parchment, frame in dark oak and bronze, 9-slice ready, flat front view.` |
| `ui_btn_gold_9s.png` | Главная кнопка | `Game UI button: a horizontal rounded rectangle of polished antique gold with a darker bevel and subtle engraved border, empty centre, flat front view, 1536x1024, symmetrical, 9-slice ready, transparent background.` |
| `ui_btn_emerald_9s.png` | Кнопка «Усилить» | `The same button shape in deep emerald enamel with an antique-gold rim.` |
| `ui_btn_bronze_9s.png` | Вторичная кнопка | `The same button shape in dark oak with an antique-bronze rim.` |
| `ui_bar_frame_9s.png` | Рамка полоски HP / прогресса | `A long thin horizontal bar frame of antique bronze with tiny crescent end caps, empty dark inside, flat front view, 9-slice ready, transparent background.` |
| `ui_medallion_bronze.png` | Медальон кнопки меню | `A round antique-bronze medallion frame with a ring of tiny engraved runes and a dark empty centre, flat front view.` `[ICON]` |
| `ui_portrait_frame.png` | Рамка портрета | `A round portrait frame of dark oak and antique gold with a small crescent at the top, empty transparent centre, flat front view.` `[ICON]` |

## 7. Пакет 2 — Бой

Для этапа «Бой». Папка `art/inbox/p2/`. Прикрепить `ref_00_keyart` и `ref_03_badger_sheet` (эталон фактуры зверей).

Каждому зверю сначала нужен **собственный лист-эталон** (`ref_fam_*_sheet.png`, 1536×1024, три ракурса на сером фоне, как в пакете 0). Его утверждаем, затем по нему рисуем три игровых файла: `_idle` (стоит), `_pass` (действие), `_icon` (портрет). Врагам тоже нужен лист-эталон, затем `_idle`, `_attack` и `_icon`.

Шаблоны: вместо `ОПИСАНИЕ` и `ДЕЙСТВИЕ` вставить текст из таблиц ниже.

- Лист-эталон (`ref_fam_<ключ>_sheet.png` / `ref_enemy_<ключ>_sheet.png`):

```text
Creature model sheet on a plain light-grey background: the same creature shown three times — three-quarter front, side view, three-quarter back — same scale, evenly lit. ОПИСАНИЕ Realistic anatomy, painterly texture matching the attached Moss Badger sheet. No text.
```

- Стоит (`<ключ>_idle.png`): `The creature from the attached model sheet, standing alert and ready.` + `[SPRITE-R]` (врагам `[SPRITE-L]`).
- Действие (`<ключ>_pass.png`, у врагов `<ключ>_attack.png`, у босса `boss_miller_telegraph.png`): `The same creature from the attached model sheet. ДЕЙСТВИЕ` + `[SPRITE-R]` (врагам `[SPRITE-L]`).
- Иконка (`<ключ>_icon.png`): `The same creature from the attached model sheet, head and shoulders, characteristic expression.` + `[PORTRAIT]`.

### 7.1. Фамильяры (смотрят вправо, `[SPRITE-R]`; иконки — `[PORTRAIT]`)

| Ключ | Кто | Описание для листа-эталона | Действие для `_pass` |
| --- | --- | --- | --- |
| `fam_fox` | Искра-Лиса | `A slender red fox with deep ember-orange fur, the tail tip and ear tips glowing like smouldering embers with tiny floating sparks, bright clever amber eyes, a thin copper collar.` | `Leaping forward with tail swept, a spray of glowing dry sparks flying from the tail toward the right.` |
| `fam_owl` | Лунная Сова | `A large pale lilac-silver owl with soft violet-grey markings, a glowing silver crescent marking on the chest, calm wise golden eyes.` | `Wings spread wide, a soft healing silver light pouring down, a glowing crescent mark shining in front of her.` |
| `fam_raven` | Инеевый Ворон | `A large raven with blue-black feathers edged with pale frost crystals, icy blue eyes, a small ice crystal pendant, faint cold mist around the wings.` | `Swooping forward, wings raised, a gust of frost and ice shards blowing to the right.` |
| `fam_ash_wolf` (Мифический, на 25% крупнее) | Пепельный Волк | `A large majestic wolf whose coat is charcoal-grey ash with glowing orange ember cracks, a smouldering mane trailing embers and smoke, molten amber eyes, an antique-bronze chest talisman with a phoenix rune. Mythic and grand.` | `Rearing in a fierce howl, a burst of golden-orange flame and ash erupting from the mane like phoenix wings.` |
| `fam_mirror_lynx` (Мифический, на 25% крупнее) | Зеркальная Рысь | `A large elegant lynx with silvery-plum fur whose spots shimmer like polished mirror shards, floating small mirror shards forming a ruff around the neck, crystal-tipped ear tufts glowing cyan, a thin antique-gold circlet, serene pale-violet eyes. Mythic and regal.` | `Poised low, a spinning circular arcane mirror shield of silver light in front of her paws.` |

Барсук и Спорик сделаны в пакете 1.

### 7.2. Враги (смотрят влево, `[SPRITE-L]`)

| Ключ | Кто | Описание | Действие для `_attack` |
| --- | --- | --- | --- |
| `enemy_stump` | Лесной пень-громила | `A hulking old tree stump come alive: mossy cracked bark body, thick root legs, club-like branch arms, glowing amber cracks for eyes and mouth, mushrooms and moss on its head.` | `Raising both club arms high, about to smash down.` |
| `enemy_wisp` (элита) | Болотный огонёк | `A floating will-o'-the-wisp spirit inside an old rusty iron lantern-cage hanging from a chain, a teal-green ghost flame body with wispy trailing hands, a faint mischievous face in the flame.` | `Flaring brightly, ghostly hands reaching forward, the lantern swinging.` |
| `enemy_golem` (элита, крупнее) | Мельничный голем | `A heavy golem built from old timber beams and iron bands with a cracked millstone for a chest, dusted with white flour, a faint amber glow in the seams.` | `Swinging a huge timber fist, flour cloud bursting.` |
| `boss_miller` (босс, в 1,5 раза выше героя) | Жадный Мельник | `The Greedy Miller: a towering haunted spirit of a greedy miller fused with his mill — a gaunt grey-skinned figure in a flour-dusted apron and tattered coat, parts of his body made of wooden gears and sackcloth, one arm ending in a huge millstone on a chain, gold coins spilling from torn flour sacks on his belt, hungry glowing amber eyes. Menacing but fairytale, no gore.` | `_telegraph`: `Raising the giant millstone overhead ready to slam, red glowing runes ignite on the stone, flour swirling.` |

Иконки врагов: `enemy_*_icon.png`, `boss_miller_icon.png` (`[PORTRAIT]`, лицо или морда крупно).

### 7.3. Боевые фоны (`[COMBAT-BG]`, 1024×1536)

| Файл | Промпт |
| --- | --- |
| `bg_combat_mill.png` | `A stone millyard in front of an old watermill at dusk: a huge dark wooden water wheel in the background, flour sacks, scattered golden coins, amber lanterns, drifting pollen in the air; flat stone ground in the lower middle.` |
| `bg_combat_tower.png` | `Inside the Tower of Trials: a round ancient stone hall with tall arched windows showing a starry night, rune-carved pillars, floating candles and sapphire moonlight beams; flat rune-inlaid stone floor in the lower middle.` |
| `bg_combat_arena.png` | `The dueling courtyard at twilight: an ancient round stone floor inlaid with a softly glowing antique-gold runic circle, braziers with warm fire, carved stone arches, wine-red banners with golden crescents, spectators' balconies dim in the background.` |

### 7.4. Иконки боя (`[ICON]`)

| Файл | Промпт |
| --- | --- |
| `icon_gift_ice.png` | `A sharp ice-blue crystal shard sigil with frost runes and cold mist.` |
| `icon_gift_astral.png` | `A violet astral eye-shaped crystal with orbiting tiny stars.` |
| `icon_gift_whirlwind.png` | `A swirling emerald-and-silver whirlwind carrying autumn leaves.` |
| `tag_frost.png` | `A frost snowflake crest of ice crystals, pale blue glow.` |
| `tag_heat.png` | `Three glowing dry ember sparks, orange-gold.` |
| `tag_spores.png` | `A small cloud of glowing green spores with a tiny mushroom silhouette.` |
| `tag_lunar_mark.png` | `A silver crescent moon mark with a soft halo.` |
| `tag_knockdown.png` | `A heavy stone paw-print with impact cracks, earthy brown and gold.` |
| `tag_mirror.png` | `A cracked hand mirror crest with silver shards and cyan glint.` |
| `icon_pot_smoke.png` | `A round grey-glass potion flask swirling with dense silver smoke, cork stopper with a bronze cap.` |
| `icon_pot_fury_spark.png` | `A slim flask with crackling golden lightning sparks inside.` |
| `icon_pot_lunar_water.png` | `A crescent-shaped flask of luminous pale-blue moon water with a floating star.` |
| `icon_pot_frost_vial.png` | `A small vial of icy blue liquid frosted over with ice crystals.` |
| `icon_pot_fire_nectar.png` | `A bulbous flask of thick glowing amber-orange resin nectar with a tiny flame above the cork.` |
| `icon_pot_second_breath.png` | `An ornate gold-filigree flask of radiant white-gold elixir with a phoenix feather tied to the neck.` |

Эффекты (вспышки, круг телеграфа, выстрелы, волну «Взгляда») сделаю программно частицами и шейдерами: так они чётче и легче ассетов из ChatGPT. Если программный вариант не понравится, допишу промпты.

## 8. Пакет 3 — Поляны 1–4 и карта мира

> **Обновление 04.12.2026 (решение владельца):** поляны рисуются в светлом волшебном стиле, тропу и композицию ChatGPT рисует сам, схемы к промпту не прикладываются. Готовые сообщения для ChatGPT — в [`koldovstvo-chatgpt-pack3.md`](koldovstvo-chatgpt-pack3.md); они заменяют промпты 8.1–8.3 и 7.2. Точки интерактива расставляются по готовой картине в `config/glade-layouts.json`, схема с легендой (`tools/art/glade-schemes.py`) служит проверкой этой расстановки.

Для этапа «Поляны». Папка `art/inbox/p3/`. Прикрепить `ref_00_keyart` и готовый `bg_porch_twilight`.

### 8.1. Как делаем большие карты с прокруткой

ChatGPT не нарисует бесшовную карту больше одного кадра, поэтому каждая поляна рисуется **одной цельной картиной 1024×1536** (вид сверху 3/4, вся поляна целиком). В игре поляна занимает 960×1440 логических пикселей: около 1,8 экрана в ширину и 1,5 в высоту. Камера плавно следует за героем. Импорт увеличивает картину до 1280×1920: это та же плотность, что у остальных фонов.

**Схема раскладки.** Для каждой поляны есть схема в `art/schemes/`. Её строит `python3 tools/art/glade-schemes.py` из `config/glade-layouts.json` — того же файла, по которому игра ставит объекты.

- `scheme_glade_N.png` — чистая схема без текста. **Прикрепить к промпту поляны.**
- `scheme_glade_N_legend.png` — та же схема с номерами и подписями. По ней проверяется готовая картина.

Цвета на схеме:
- тёмно-зелёный — густой лес по краям;
- зелёный — трава;
- песочный — тропа;
- светло-бежевый — открытая площадка;
- **белые овалы — пустые полянки под объекты**;
- голубой — вода;
- серый — камни;
- тёмно-фиолетовый — терновник;
- коричневый — мельница, бревно, колесо;
- оранжевый — грибы;
- сиреневый — кристаллы;
- жёлтые точки — фонари;
- янтарный — сосны со смолой.

Правила для каждой поляны:

- Композиция повторяет схему: тропа, площадки, вода, крупные детали стоят там же. Схема — план сверху, картина — та же раскладка в живописи с камерой 3/4.
- Высокие деревья нарисованы только по краям, в тёмно-зелёной полосе. Четыре дерева, за которые заходит герой, игра ставит отдельными спрайтами (`prop_tree_*`, пункт 8.2).
- **Белые овалы остаются пустой травой или землёй.** Узлы, преграды, сундуки, стражи, очаг и улики игра ставит сверху отдельными спрайтами, потому что они меняют состояние.
- Мелкий декор (цветы, листья, камешки, мох) вписан в картину, поэтому на поляне нет пустоты.
- На картине нет персонажей, зверей и текста.

Первое сообщение в чате пакета 3:

`STYLE` + `I attach a flat colour layout sketch of a game map seen from above. Paint the map following the sketch exactly: the same path, clearings, water and big features in the same places. Colour key: dark green = dense forest and tall trees at the edges; green = grass; sand = path; light beige = open ground; WHITE OVALS = small empty patches of grass or earth, keep them EMPTY with nothing on them; blue = water; grey = stones; dark purple = thorny brambles; brown = buildings, logs, wheel; orange = mushrooms; lilac = crystals; yellow dots = lantern posts; amber = pine trees with resin. Do not draw the sketch colours literally: paint natural ground, grass and objects.`

| Файл | Поляна | Схема | Промпт (+ `[WORLD-BG]`) |
| --- | --- | --- | --- |
| `bg_glade_1.png` | Светлячковая опушка | `scheme_glade_1.png` | `A whole forest clearing as a top-down RPG map: "Firefly Edge", following the attached sketch. A winding sandy path enters at the bottom centre, opens into a round clearing in the middle and leaves at the top right; a side path climbs to a rocky nook in the upper left with steam rising behind the rocks (the patches in front of the rocks stay empty); a ring of old mossy rune stones on the left middle with an empty centre; a meadow with glowing fireflies and tiny wildflowers on the right; lanterns on posts along the path; autumn amber and spruce trees thickly framing all edges.` |
| `bg_glade_2.png` | Грибная тропа | `scheme_glade_2.png` | `A whole forest clearing as a top-down RPG map: "Mushroom Trail", following the attached sketch. A damp winding path from the bottom centre through a central clearing to the top left; a side path to the upper right ends at a wall of dark thorny brambles with an empty gap in its middle and a small hidden nook behind it; clusters of giant glowing blue-and-amber mushrooms on both sides; old pine trees bleeding golden amber resin on the right edge; a fallen log, ferns and moss; dim green-gold light through the canopy.` |
| `bg_glade_3.png` | Зеркальный пруд | `scheme_glade_3.png` | `A whole forest clearing as a top-down RPG map: "Mirror Pond", following the attached sketch. A large calm oval pond in the centre reflecting the twilight sky and stars, silver dewy reeds and water lilies along its banks; a path from the bottom splits and goes around both sides of the pond, meeting at an open clearing above it, then leaves at the top centre; pale crystal outcrops on mossy rocks on the left; a willow on the right; misty silver-blue light; dark trees framing the edges.` |
| `bg_glade_4_dusk.png` | Старая мельница: сумерки (до выбора) | `scheme_glade_4.png` | `A whole clearing as a top-down RPG map: "The Old Mill" at gloomy dusk, following the attached sketch. A large old timber-and-stone watermill at the top centre, its windows dark, a millstream with a huge still water wheel on its right; flour sacks and broken crates beside the mill; a wide open stone millyard in the middle (keep it empty for a boss fight); a straight cobbled path from the bottom centre; withered flower beds on both sides; drifting golden pollen in the air; a heavy greedy oppressive mood but still fairytale.` |
| `bg_glade_4_bright.png` | Мельница после изгнания | — | Отправить в том же чате с прикреплённым `bg_glade_4_dusk`: `Exactly the same image and composition, but transformed: warm golden morning light, the water wheel turning, windows lit warmly, flowers in bloom, clean millyard, villagers' festive ribbons on the mill. Change only the light and mood details.` |
| `bg_glade_4_pact.png` | Мельница после уговора | — | Отправить с прикреплённым `bg_glade_4_dusk`: `Exactly the same image and composition, but transformed: calm moonlit night with soft lilac-silver glow, the wheel turning slowly, glowing midnight-blue moonflowers growing around the millyard, a gentle friendly spirit light in the mill window. Change only the light and mood details.` |
| `bg_world_map.png` | Карта Лунного края | — | `An illustrated fantasy parchment map of the Moon Land seen from above: the witch's cottage at the bottom, a winding road through four forest glades — a firefly clearing, a mushroom trail, a mirror pond, an old watermill — then a tall Tower of Trials, a dueling arena; in thick magical fog at the top: a witch town, a glass grove, a cloud tower. Painted ink-and-watercolour map style with decorative compass and crescent ornaments, NO text, NO labels.` |

**Проверка картины поляны перед сдачей:** положить рядом `scheme_glade_N_legend.png`. Тропа, вода и крупные детали должны стоять на своих местах, белые овалы — оставаться пустыми. Объект, нарисованный на месте белого овала, окажется под спрайтом — такую картину перегенерировать. Сдвиг на половину овала допустим.

### 8.2. Объекты полян (`[PROP]`, 1024×1024)

| Файл | Промпт |
| --- | --- |
| `prop_hot_spring.png` | `A small steaming cursed hot spring in a ring of dark wet stones, bubbling water with an orange glow, thick steam.` |
| `prop_frozen_spring.png` | `The same spring completely frozen into pale blue ice with frost crystals, a walkable icy surface.` |
| `prop_chest_closed.png` | `A small old oak chest with iron bands, a crescent lock and moss on the lid.` |
| `prop_chest_open.png` | `The same chest open, warm golden glow and coins inside.` |
| `prop_tree_autumn_1.png` / `_2.png` | `A tall old autumn oak with amber and wine-red leaves and a mossy trunk, base at the bottom.` (вариант 2 — `maple`) |
| `prop_tree_dark_1.png` / `_2.png` | `A tall dark spruce with a mossy trunk and hanging lichen.` (вариант 2 — `twisted old pine`) |
| `prop_baker_hearth.png` / `prop_baker_hearth_lit.png` | `A small round stone outdoor bread oven, cold and dark, soot marks.` Второй файл — в том же чате: `the same oven with a warm fire glowing inside and smoke` |
| `node_lunar_herb.png` | `A clump of silvery-green moon herb with tiny glowing pale-blue flowers growing from moss.` |
| `node_rune_dust.png` | `A small mossy standing stone with glowing golden runes, rune dust drifting from it.` |
| `node_glow_mushroom.png` | `A cluster of glowing blue-and-amber mushrooms on a mossy root.` |
| `node_amber_resin.png` | `A section of an old pine trunk with thick glowing golden amber resin dripping.` |
| `node_silver_dew.png` | `Silver reeds with large shining dew drops catching moonlight.` |
| `node_lunar_shard.png` | `A pale violet-white crystal cluster growing from a mossy rock, soft inner moonlight.` |
| `node_mill_pollen.png` | `A patch of white mill flowers releasing clouds of golden pollen.` |
| `node_night_bloom.png` | `A rare midnight-blue moonflower with glowing silver-violet petals and floating stardust.` |

### 8.3. Иконки ресурсов (`[ICON]`)

`icon_res_glow_mushroom.png`, `icon_res_amber_resin.png`, `icon_res_silver_dew.png`, `icon_res_lunar_shard.png`, `icon_res_mill_pollen.png`, `icon_res_night_bloom.png`: предмет из соответствующего узла 8.2, собранный и лежащий крупно (гриб, капля янтаря, капля росы в листке, кристалл, щепоть пыльцы на листе, цветок).

## 9. Пакет 4 — Окна прокачки, Алтарь, Арена, Магазин

Для этапов «Прокачка» и «Арена и Магазин». Папка `art/inbox/p4/`. Финальный список уточним, когда дойдём до окон: зависит от их вёрстки.

### 9.1. Иконки (`[ICON]`)

| Файл | Промпт |
| --- | --- |
| `icon_det_insight.png` | `A slender flask of glowing violet liquid with an eye-shaped bubble inside.` |
| `icon_det_truth.png` | `A tiny dropper bottle of clear golden liquid, a single shining drop falling.` |
| `icon_det_sleep_mist.png` | `A round flask with drifting lilac sleepy mist and tiny stars.` |
| `icon_det_cleanse.png` | `A clear flask of sparkling white-blue water with a sprig of herb.` |
| `icon_amu_ember` … `icon_amu_clover` | 6 амулетов на цепочке из античного золота: `ember in a hearth-stone setting` / `frost crystal shard` / `silver lunar pendulum` / `carved oak root knot with a green stone` / `golden sorcerer's eye` / `four-leaf clover in amber`. |
| `icon_token_lunar.png` | `A silver coin-token with an engraved crescent moon, soft blue glow.` |
| `icon_token_star.png` | `A gold coin-token with an engraved eight-pointed star, strong golden glow.` |
| `icon_cur_star_dust.png` | `A small glass vial of glittering golden star dust.` |
| `icon_shard.png` (новый) | `A glowing soul-shard crystal fragment with a faint animal paw-print inside.` |
| `ui_star_empty.png` / `ui_star_full.png` | `An empty antique-bronze star outline` / `a shining golden star`. |
| `ui_rank_frame_white` … `_gold` | `A square ornate card frame in [ivory / green enamel / blue enamel / violet enamel / radiant gold] with antique-bronze corners, empty transparent centre.` |
| `ui_aura_6star_gold.png` | `A circular radiant golden aura ring with rays and tiny stars, transparent centre.` |
| `ui_icon_tower.png`, `ui_icon_crown.png`, `ui_icon_archmage.png` | `A small stone tower with a glowing top window` / `a gold crown with a crescent` / `a sorcerer's hat with a gold star badge`. |

### 9.2. Иллюстрации окон (1536×1024, без фона или с мягкой виньеткой)

| Файл (новые) | Что | Промпт |
| --- | --- | --- |
| `art_window_cauldron.png` | Шапка окна Котла | `The great cauldron of Ascension close up: a black iron cauldron with golden runes, bubbling brew glowing in five layered colours (white, green, blue, violet, gold), shelves of ingredients behind.` |
| `art_window_altar_lunar.png` | Лунный Алтарь | `The moon altar close up: a round pale-stone altar with a silver crescent, a pillar of soft blue moonlight rising, floating silhouettes of animal spirits.` |
| `art_window_altar_star.png` | Звёздный Алтарь | `A grand star altar of dark stone and gold under a night sky, a golden eight-pointed star portal, the silhouette of a majestic ash wolf emerging from embers.` |
| `art_window_tower.png` | Башня испытаний | `The Tower of Trials: a tall ancient rune-covered stone tower rising into a starry night, glowing windows on many floors.` |
| `art_window_arena.png` | Арена | `The dueling courtyard seen from the entrance at dusk, two silhouetted mages facing off across a glowing gold rune circle, banners and torches.` |
| `art_choice_exile.png` | Выбор «Изгнать духа» | `A brave witch casting a blinding golden light that drives a shadowy miller spirit out of the old mill, villagers cheering in the distance.` |
| `art_choice_pact.png` | Выбор «Уговор с духом» | `A witch and a calm glowing miller spirit shaking hands by moonlight at the mill, moonflowers blooming around them.` |
| `art_victory_crest.png` | Герб победы | `A heraldic crest: crossed oak staves behind a round shield with a golden crescent and a moss badger emblem, laurel of autumn leaves, ribbons, transparent background.` |
| `art_shop_*` | Карточки наборов магазина | 6–8 штук; список составим вместе с вёрсткой Магазина. |

## 10. Сводка

| Пакет | Для этапа | Объём | Приоритет |
| --- | --- | --- | --- |
| 0 — Эталоны | всё | 5 картинок | Сейчас |
| 1 — Первые 3 минуты | Крыльцо, обучение, Хижина | около 55 (35 без Колдуна и необязательных шагов) | Сразу после утверждения пакета 0 |
| 2 — Бой | Бой | около 60 вместе с листами-эталонами | После этапа «Первые минуты» |
| 3 — Поляны | Поляны, карта | около 35 | После боя |
| 4 — Окна | Прокачка, Арена, Магазин | около 40 | Последним |

Пока новый арт не готов, игра работает на текущих картинках. Каждая сданная картинка встаёт на своё место без правок кода.
