# ТЗ для ChatGPT: арт к этапам 1–5 переделки v2

Готовые сообщения для ChatGPT по плану переделки v2 (дизайн v3.3). Пакеты Э1–Э5 идут на этап впереди кода. Заменяют пакет 4 арт-ТЗ v3.0, который устарел.

## Как пользоваться

Здесь пять пакетов готовых сообщений (156 картинок) для ChatGPT, по одному на этапы 1–5 плана переделки. Арт идёт на этап впереди кода: пакет «к этапу N» нужен до того, как этап N начнут писать. Старый пакет 4 из арт-ТЗ v3.0 больше не нужен.

| Пакет | К этапу | Что внутри | Картинок | Папка |
| --- | --- | --- | --- | --- |
| Э1 | 1. Книга Ясны и HUD | Страница и разворот Книги, закладки, 8 значков закладок, 5 эмоций кота, кот в углу, полоса «Что дальше» | 19 | `art/inbox/s1/` |
| Э2 | 2. Фамильяры и герой | 9 новых фамильяров, перерисовка Лисы, Волка и Рыси, пасы Совы и Ворона, 8 путей, 5 стихий, 5 предметов ранга Барсука | 68 | `art/inbox/s2/` |
| Э3 | 3. Бой с решениями | 10 значков свойств, корона вожака, рамка карты паузы, значки «надёжно» и «рискованно», кнопка «Чары», «Кот решает» | 19 | `art/inbox/s3/` |
| Э4 | 4. Поляна 1 из трёх зон | Зоны 1А, 1Б, 1В во сне и наяву, кокон Спорика, мандрагора, загадки, травы и деревья в инее, Сонная моль | 23 | `art/inbox/s4/` |
| Э5 | 5. Пролог и Поляна 1 по сюжету | Двор Хижины ночью и днём, деревня, Тихон, Митя, Матушка-Терновница, Котёл, Колодец, Книга и дуб-Сердце в двух состояниях, улики и подозреваемые | 27 + 1 запасной | `art/inbox/s5/` |

**Порядок работы** (как в пакете 3):

1. Каждый пакет делается в новом чате ChatGPT. Первое сообщение — блок «Стиль» этого пакета с прикреплёнными картинками, которые названы рядом с ним.
2. Дальше по одному запросу. Каждый запрос в пакете полный: формат, ракурс и фон уже вписаны, ничего дописывать не нужно.
3. Если у запроса написано «прикрепить …», картинка прикрепляется к этому же сообщению. Готовые PNG лежат в `art/inbox/p1/`–`p3/` и `art/reference/`, остальное в `public/assets/v2/` (WebP ChatGPT тоже принимает).
4. Файл сохранить под именем из заголовка запроса и загрузить в папку пакета. Можно частями.
5. Неудачную картинку не править больше 2–3 раз, лучше сгенерировать заново. Если стиль поплыл: `Keep exactly the same style, lighting and level of detail as the attached reference.`

**Форматы** — те же, что в арт-ТЗ v3.0 и пакете 3: квадрат 1024×1024 (звери, предметы, иконки), вертикаль 1024×1536 (люди, фоны, карты зон), горизонталь 1536×1024 (листы-эталоны, разворот). Спрайты и иконки с прозрачным фоном, без земли и тени. Нигде нет текста, букв и цифр: подписи, числа и «×2» рисует игра. Обрезку, WebP и подключение делает `tools/art/import-v2-pack.py`; новые ключи я добавлю в `tools/art/v2-pack-specs.json` в PR своего этапа.

**Кто куда смотрит:** фамильяры, кот и жители — вправо; кошмары и стражи — влево. Зеркалит игра, если нужно.

**Проверка перед загрузкой:** тот же живописный стиль, свет сверху слева, нужное направление взгляда, прозрачный фон, ничего не обрезано, нет текста, силуэт узнаётся размером с ноготь.

**Допущения по открытым вопросам плана.** Шесть вопросов ещё без ответа, поэтому там, где пакет от них зависит, взят мой рекомендованный вариант:

- **Вопрос 1, порядок этапов:** пакеты разбиты по порядку из плана (Книга Ясны вторым этапом). Если выберете порядок раздела 19.3 дизайна, пакеты останутся теми же, поменяется только очерёдность.
- **Вопрос 3, Хижина:** двор ночью и днём делается переделкой нарисованного крыльца `bg_porch_twilight`, интерьер `bg_hub_cottage` больше не нужен. На случай, если на крыльце не хватит места под предметы двора, в пакете Э5 есть запасной запрос на новый двор.
- **Вопрос 6, Волк и Рысь:** перерисовка нужна при любом ответе, поэтому она в пакете Э2.
- Вопросы 2, 4 и 5 (амулеты, сохранения, утренние сны) на арт этапов 1–5 не влияют.

Одно отступление от таблицы арта в плане: **Сонная моль перенесена из пакета к этапу 5 в пакет Э4**, потому что бродячие кошмары Поляны 1 появляются уже на этапе 4. Матушка-Терновница осталась в Э5.

## Пакет Э1 — к этапу 1 «Книга Ясны и HUD»

Книга Ясны заменяет все окна. На телефоне это одна вертикальная страница с рядом закладок сверху (как в макете «Книга Ясны — закладка „Дела“»). Разворот нужен для широкого экрана и анимации открытия. Кот получает пять новых эмоций для реплик и позу «выглядывает из угла». Папка `art/inbox/s1/`.

### Стиль (первое сообщение; прикрепить `ref_00_keyart`, `ref_04_cat_sheet`, `portrait_cat_keeper` из `art/inbox/p1/`)

```text
For every image in this chat use exactly this art style.
Hand-painted 2D fantasy game art in a rich painterly semi-realistic style, like a premium illustrated fantasy RPG; visible soft brushwork; detailed fur, leather, parchment, wood, brass and gold textures. Warm golden light from the upper left and a gentle rim light separating the subject from the background.
Palette: dark oak, antique gold and bronze, warm aged parchment, wine burgundy, moss green, small accents of lilac, ice-blue and moonlight silver.
Interface pieces look like a real old witch's book and its fittings: restrained, rich and handmade, never glossy plastic, never neon gradients.
The cat is the Keeper Cat from the attached sheet and portrait: a sleek black cat, long elegant tail, large amber-gold eyes, a small nick in the left ear, a thin dark leather collar with a tiny silver crescent charm, blue-violet sheen on the fur. Keep his face and markings identical in every image.
NOT chibi, NOT anime, NOT cartoon with thick outlines, NOT 3D render, NOT photo. No text, letters, numbers or watermark anywhere.
Reply only with the image. Keep this style identical for every following request.
```

### Книга

**`ui_book_page.png`** — страница Книги на телефоне (1024×1536)

```text
Vertical 1024x1536 game UI background: one page of an old witch's grimoire seen perfectly flat from the front, filling the whole frame. Warm aged cream parchment with subtle fibres and soft stains. A thin hand-painted border close to the edges: faded ink vines, tiny crescents, stars and moth-wing ornaments in antique gold and sepia, slightly richer in the four corners. Along the left edge a soft gutter shadow and the edges of a few bound pages, as if the book is open. The big centre of the page is clean and EMPTY for text and pictures. Flat front view, no perspective, no text, no letters, no symbols that look like writing.
```

**`ui_book_spread.png`** — разворот для широкого экрана и анимации открытия (1536×1024)

```text
Horizontal 1536x1024 game UI background: an old witch's grimoire lying open, seen perfectly flat from straight above, filling the frame. Thick dark-oak-brown leather cover with antique-gold corner fittings and a small gold crescent clasp visible around the pages; two facing pages of warm aged parchment with a soft gutter shadow in the middle and a thin wine-red ribbon bookmark lying across the right page. Each page has a thin faded-ink border of vines, crescents and moth wings in antique gold and sepia; the centres of both pages are clean and EMPTY. No text, no letters, no symbols that look like writing.
```

**`ui_book_tab.png`** — закладка, обычная (1024×1024)

```text
Game UI element: a single bookmark tab for a grimoire, seen flat from the front: a short upright tab of soft wine-burgundy leather with a rounded top, fine antique-gold stitching along its edge and a tiny gold rivet at the bottom corners; the middle of the tab is plain and EMPTY (an icon will be placed on it). Symmetrical, centred, about half as wide as tall, transparent background, no shadow, no text.
```

**`ui_book_tab_active.png`** — закладка, выбранная (1024×1024; прикрепить готовую `ui_book_tab`)

```text
Exactly the same bookmark tab as in the attached image, same shape and size, but selected: richer brighter burgundy leather, antique-gold edging that softly glows, a faint warm golden halo around the tab. Middle still EMPTY. Transparent background, no shadow, no text.
```

### Значки закладок (1024×1024, прозрачный фон)

Восемь закладок из раздела 18 дизайна. Значок кладётся на закладку, поэтому он простой и тёплого золотого тона.

**`ui_tab_story.png`** — История

```text
Game icon: a small open book with a glowing silver crescent rising from its pages and a few tiny stars. Painted in antique gold and warm parchment tones. Single centred object, slightly from above, bold clear silhouette readable at 40 pixels, soft inner glow, square 1024x1024, transparent background, no frame, no text.
```

**`ui_tab_familiars.png`** — Фамильяры

```text
Game icon: a single animal paw print made of glowing antique gold, with a small crescent cut into the large pad. Single centred object, slightly from above, bold clear silhouette readable at 40 pixels, soft inner glow, square 1024x1024, transparent background, no frame, no text.
```

**`ui_tab_tasks.png`** — Задания

```text
Game icon: a small rolled-down parchment list with three short empty lines marked by tiny gold ticks, and a feather quill lying across it. Single centred object, slightly from above, bold clear silhouette readable at 40 pixels, soft inner glow, square 1024x1024, transparent background, no frame, no text, no writing on the parchment.
```

**`ui_tab_cases.png`** — Дела

```text
Game icon: an old brass magnifying glass lying over a small folded letter sealed with a wine-red wax seal shaped like a moth. Single centred object, slightly from above, bold clear silhouette readable at 40 pixels, soft inner glow, square 1024x1024, transparent background, no frame, no text.
```

**`ui_tab_herbal.png`** — Травник

```text
Game icon: a small bundle of three herbs tied with twine: a silvery moon herb with pale-blue flowers, a green leafy sprig and a tiny glowing mushroom. Single centred object, slightly from above, bold clear silhouette readable at 40 pixels, soft inner glow, square 1024x1024, transparent background, no frame, no text.
```

**`ui_tab_bestiary.png`** — Бестиарий

```text
Game icon: three curved claw scratches glowing pale violet across a small round piece of dark bark, a few frost crystals at the ends of the scratches. Single centred object, slightly from above, bold clear silhouette readable at 40 pixels, soft inner glow, square 1024x1024, transparent background, no frame, no text.
```

**`ui_tab_hero.png`** — Ступени героя

```text
Game icon: the top of a carved dark-oak witch's staff with a glowing ice-blue crystal, rising above three small stone steps that glow gold one after another. Single centred object, slightly from above, bold clear silhouette readable at 40 pixels, soft inner glow, square 1024x1024, transparent background, no frame, no text.
```

**`ui_tab_settings.png`** — Настройки

```text
Game icon: a small antique brass astrolabe ring with a crescent pointer and fine engraved notches. Single centred object, slightly from above, bold clear silhouette readable at 40 pixels, soft inner glow, square 1024x1024, transparent background, no frame, no text.
```

### Кот: эмоции и «выглядывает»

Сейчас есть `portrait_cat_keeper` (ехидный) и `portrait_cat_keeper_alarm` (тревога). Новые портреты нужны под его реплики: победа, ворчание, лень, насмешка, испуг. К каждому запросу прикрепить `ref_04_cat_sheet` и `portrait_cat_keeper`.

**`portrait_cat_keeper_proud.png`** — гордый, довольный (победа, «Я в тебя верил. Примерно на треть»)

```text
Bust portrait of the Keeper Cat from the attached sheet and portrait, chest up, three-quarter view, looking slightly to the right: smug and proud, chin raised, eyes half-closed with satisfaction, a tiny self-satisfied smile, whiskers forward. Same cat, same collar and crescent charm. Soft warm light, transparent background, square 1024x1024, no text.
```

**`portrait_cat_keeper_grumpy.png`** — ворчит («Я бы помог, но у меня лапки. И обед»)

```text
Bust portrait of the Keeper Cat from the attached sheet and portrait, chest up, three-quarter view, looking slightly to the right: grumpy and annoyed, ears turned sideways, eyes narrowed, mouth pressed into a flat line, one whisker twitching. Same cat, same collar and crescent charm. Soft warm light, transparent background, square 1024x1024, no text.
```

**`portrait_cat_keeper_sleepy.png`** — ленится, зевает (игрок стоит без дела)

```text
Bust portrait of the Keeper Cat from the attached sheet and portrait, chest up, three-quarter view, looking slightly to the right: lazy and sleepy, caught in a big yawn with pink tongue curled, eyes squeezed shut, ears relaxed. Same cat, same collar and crescent charm. Soft warm light, transparent background, square 1024x1024, no text.
```

**`portrait_cat_keeper_laugh.png`** — насмехается («Красиво падаешь»)

```text
Bust portrait of the Keeper Cat from the attached sheet and portrait, chest up, three-quarter view, looking slightly to the right: openly mocking, a wide sly grin showing small fangs, eyes sparkling with mischief, one ear cocked, head tilted. Same cat, same collar and crescent charm. Soft warm light, transparent background, square 1024x1024, no text.
```

**`portrait_cat_keeper_scared.png`** — прячется от большого монстра («Я в засаде»)

```text
Bust portrait of the Keeper Cat from the attached sheet and portrait, chest up, three-quarter view, looking slightly to the right: comically frightened, fur puffed up, ears flat, huge round pupils, peeking out from behind a few autumn leaves held up like a hiding place. Same cat, same collar and crescent charm. Soft warm light, transparent background, square 1024x1024, no text.
```

**`npc_cat_peek.png`** — кот выглядывает из нижнего угла экрана с подсказкой

```text
The Keeper Cat from the attached sheet peeking in from the lower left corner of the frame: only his head, the top of his shoulders and both front paws are visible, paws resting on the bottom edge as if on a windowsill, head tilted, curious sly look up and to the right. The body is cut cleanly by the bottom and left edges of the image. Same cat, same collar and crescent charm. Transparent background, square 1024x1024, no shadow, no text.
```

### HUD

**`ui_next_bar_9s.png`** — полоса «Что дальше» внизу экрана (1536×1024)

```text
Game UI element: a long horizontal banner plate for one line of text, seen flat from the front: dark oak with an antique-bronze rim, a thin gold inner line, small crescent ornaments at both rounded ends, a slightly lighter smooth centre that stays EMPTY. Perfectly symmetrical, edges uniform so it can be stretched (9-slice), centred in a 1536x1024 frame, transparent background, no text.
```

## Пакет Э2 — к этапу 2 «Фамильяры и герой»

На этапе 2 в игре становится 16 фамильяров со стихией, путём и редкостью. Нужны 9 новых, перерисовка трёх временных (Лиса, Волк, Рысь), пасы Совы и Ворона, значки 8 путей и 5 стихий и первые предметы ранга. Папка `art/inbox/s2/`, листы-эталоны — в `art/reference/`.

Порядок для каждого зверя, как в пакете 2: сначала лист-эталон, его показать мне; потом стойка, приём и иконка, каждый раз с прикреплённым листом. Легендарные и мифические рисуются заметно крупнее и с лёгким сиянием; размер в бою игра выставит сама.

### Стиль (первое сообщение; прикрепить `ref_00_keyart`, `ref_03_badger_sheet` и `fam_badger_idle` из `art/inbox/p1/`)

```text
For every image in this chat use exactly this art style.
Hand-painted 2D fantasy game art in a rich painterly semi-realistic style, like a premium illustrated fantasy RPG; visible soft brushwork; detailed fur, feathers, scales, moss, bark, leather and metal textures; warm golden light from the upper left and a gentle rim light separating the creature from the background.
The creatures are magical animal familiars, the heroes' friends: believable animal anatomy with expressive, kind and clever eyes, each with one clear signature feature readable at a small size. Lively poses with weight and character, as if caught mid-motion, never stiff like a statue.
Palette: spruce teal, moss green, autumn amber, wine burgundy, lilac, dark oak, antique gold; magic accents in the colour of each creature's element (earth amber, fire orange-gold, ice blue, nature green, moon silver-violet).
Familiars always face RIGHT. The attached Moss Badger shows the target quality and style.
NOT chibi, NOT anime, NOT cartoon with thick outlines, NOT 3D render, NOT photo. No text, letters, numbers or watermark.
Reply only with the image. Keep this style identical for every following request.
```

### Девять новых фамильяров

Первые трое — Черепах, Жаба, Саламандра — нужны раньше остальных: это выбор первого призыва у Колодца в прологе.

#### Каменный Черепах Валун (`fam_stone_turtle`) — Земля · Щитоносец · редкий

**`ref_fam_stone_turtle_sheet.png`** — лист-эталон, 1536×1024, в `art/reference/`

```text
Creature model sheet on a plain light-grey background, 1536x1024: the same creature shown three times in a row — three-quarter front, side view facing right, three-quarter back — same scale, evenly lit. An old sturdy tortoise named Boulder: a high domed shell made of mossy grey granite plates with thin glowing amber cracks between them, small ferns and a tiny pebble cairn growing on top of the shell, thick legs with stony scales, a calm wise wrinkled face with small kind amber eyes, a worn leather strap with an amber stone across the shell. Believable anatomy and painterly texture matching the attached Moss Badger. No text.
```

**`fam_stone_turtle_idle.png`** — стоит (прикрепить лист-эталон)

```text
The creature from the attached model sheet, standing alert and ready, friendly confident look. Single isolated full-body creature, three-quarter side view from slightly above, facing RIGHT, whole body inside the frame with generous margin, square 1024x1024, transparent background, no ground, no cast shadow, no other objects, no text.
```

**`fam_stone_turtle_pass.png`** — особый приём (прикрепить лист-эталон)

```text
The same creature from the attached model sheet, same size, colours and markings. Planted firmly with his head raised, a translucent dome of glowing amber stone-light spreading from his shell forward and to the right like a shield, small pebbles floating in the light. Single isolated full-body creature, three-quarter side view from slightly above, facing RIGHT, whole body inside the frame with generous margin, square 1024x1024, transparent background, no ground, no cast shadow, no other objects, no text.
```

**`fam_stone_turtle_icon.png`** — иконка-портрет (прикрепить лист-эталон)

```text
The same creature from the attached model sheet, head and shoulders, characteristic expression, three-quarter view looking slightly to the right, soft warm light, transparent background, square 1024x1024, no text.
```

#### Кабан-Корнелом (`fam_root_boar`) — Земля · Таран · легендарный

**`ref_fam_root_boar_sheet.png`** — лист-эталон, 1536×1024, в `art/reference/`

```text
Creature model sheet on a plain light-grey background, 1536x1024: the same creature shown three times in a row — three-quarter front, side view facing right, three-quarter back — same scale, evenly lit. A powerful wild boar, noticeably larger and grander than an ordinary animal: dark brown bristly fur, a thick ridge of tangled living roots and moss along the spine, long curved tusks wrapped with thin root bands and tiny glowing amber runes, a heavy carved oak-and-bronze chest plate, fierce but noble amber eyes. Legendary: a faint golden aura around him. Believable anatomy and painterly texture matching the attached Moss Badger. No text.
```

**`fam_root_boar_idle.png`** — стоит (прикрепить лист-эталон)

```text
The creature from the attached model sheet, standing alert and ready, friendly confident look. Single isolated full-body creature, three-quarter side view from slightly above, facing RIGHT, whole body inside the frame with generous margin, square 1024x1024, transparent background, no ground, no cast shadow, no other objects, no text.
```

**`fam_root_boar_pass.png`** — особый приём (прикрепить лист-эталон)

```text
The same creature from the attached model sheet, same size, colours and markings. Charging to the right at full speed, head low and tusks first, roots and clods of earth flying behind him, a burst of dust and glowing amber runes in front of his tusks. Single isolated full-body creature, three-quarter side view from slightly above, facing RIGHT, whole body inside the frame with generous margin, square 1024x1024, transparent background, no ground, no cast shadow, no other objects, no text.
```

**`fam_root_boar_icon.png`** — иконка-портрет (прикрепить лист-эталон)

```text
The same creature from the attached model sheet, head and shoulders, characteristic expression, three-quarter view looking slightly to the right, soft warm light, transparent background, square 1024x1024, no text.
```

#### Жаба-Травница (`fam_herb_toad`) — Природа · Целитель · редкий

**`ref_fam_herb_toad_sheet.png`** — лист-эталон, 1536×1024, в `art/reference/`

```text
Creature model sheet on a plain light-grey background, 1536x1024: the same creature shown three times in a row — three-quarter front, side view facing right, three-quarter back — same scale, evenly lit. A plump round toad herbalist: mossy olive-green warty skin with soft golden speckles, a tiny wreath of chamomile and clover on her head, a small woven herb pouch on a strap across her body with sprigs sticking out, a few dew drops on her back, gentle wise golden eyes and a kind wide mouth. Believable anatomy and painterly texture matching the attached Moss Badger. No text.
```

**`fam_herb_toad_idle.png`** — стоит (прикрепить лист-эталон)

```text
The creature from the attached model sheet, standing alert and ready, friendly confident look. Single isolated full-body creature, three-quarter side view from slightly above, facing RIGHT, whole body inside the frame with generous margin, square 1024x1024, transparent background, no ground, no cast shadow, no other objects, no text.
```

**`fam_herb_toad_pass.png`** — особый приём (прикрепить лист-эталон)

```text
The same creature from the attached model sheet, same size, colours and markings. Sitting up and puffing her throat, she breathes out a soft swirl of glowing green healing mist with tiny floating leaves and petals toward the right. Single isolated full-body creature, three-quarter side view from slightly above, facing RIGHT, whole body inside the frame with generous margin, square 1024x1024, transparent background, no ground, no cast shadow, no other objects, no text.
```

**`fam_herb_toad_icon.png`** — иконка-портрет (прикрепить лист-эталон)

```text
The same creature from the attached model sheet, head and shoulders, characteristic expression, three-quarter view looking slightly to the right, soft warm light, transparent background, square 1024x1024, no text.
```

#### Плющевая Белка (`fam_ivy_squirrel`) — Природа · Чародей · редкий

**`ref_fam_ivy_squirrel_sheet.png`** — лист-эталон, 1536×1024, в `art/reference/`

```text
Creature model sheet on a plain light-grey background, 1536x1024: the same creature shown three times in a row — three-quarter front, side view facing right, three-quarter back — same scale, evenly lit. A lively red squirrel with a huge fluffy tail wrapped in living green ivy, tiny ivy leaves sprouting along her ears and back, bright clever black eyes, an acorn-cap amulet on a thin cord around her neck. Believable anatomy and painterly texture matching the attached Moss Badger. No text.
```

**`fam_ivy_squirrel_idle.png`** — стоит (прикрепить лист-эталон)

```text
The creature from the attached model sheet, standing alert and ready, friendly confident look. Single isolated full-body creature, three-quarter side view from slightly above, facing RIGHT, whole body inside the frame with generous margin, square 1024x1024, transparent background, no ground, no cast shadow, no other objects, no text.
```

**`fam_ivy_squirrel_pass.png`** — особый приём (прикрепить лист-эталон)

```text
The same creature from the attached model sheet, same size, colours and markings. Up on her hind legs, throwing both front paws forward: long glowing green ivy vines shoot out to the right and curl into a loop as if to bind someone. Single isolated full-body creature, three-quarter side view from slightly above, facing RIGHT, whole body inside the frame with generous margin, square 1024x1024, transparent background, no ground, no cast shadow, no other objects, no text.
```

**`fam_ivy_squirrel_icon.png`** — иконка-портрет (прикрепить лист-эталон)

```text
The same creature from the attached model sheet, head and shoulders, characteristic expression, three-quarter view looking slightly to the right, soft warm light, transparent background, square 1024x1024, no text.
```

#### Саламандра Уголёк (`fam_ember_salamander`) — Огонь · Знахарь · редкий

**`ref_fam_ember_salamander_sheet.png`** — лист-эталон, 1536×1024, в `art/reference/`

```text
Creature model sheet on a plain light-grey background, 1536x1024: the same creature shown three times in a row — three-quarter front, side view facing right, three-quarter back — same scale, evenly lit. A small sleek fire salamander called Ember: glossy black skin with bright orange-gold blotches that glow from inside like hot coals, a softly flickering flame crest along the back and on the tail tip, curious bright golden eyes, a little bronze ring around one front leg. Believable anatomy and painterly texture matching the attached Moss Badger. No text.
```

**`fam_ember_salamander_idle.png`** — стоит (прикрепить лист-эталон)

```text
The creature from the attached model sheet, standing alert and ready, friendly confident look. Single isolated full-body creature, three-quarter side view from slightly above, facing RIGHT, whole body inside the frame with generous margin, square 1024x1024, transparent background, no ground, no cast shadow, no other objects, no text.
```

**`fam_ember_salamander_pass.png`** — особый приём (прикрепить лист-эталон)

```text
The same creature from the attached model sheet, same size, colours and markings. Rearing up on her hind legs with a happy open mouth, fanning out a ring of warm golden-orange flame and sparks that spreads to the right and around her, the flame crest flaring bright. Single isolated full-body creature, three-quarter side view from slightly above, facing RIGHT, whole body inside the frame with generous margin, square 1024x1024, transparent background, no ground, no cast shadow, no other objects, no text.
```

**`fam_ember_salamander_icon.png`** — иконка-портрет (прикрепить лист-эталон)

```text
The same creature from the attached model sheet, head and shoulders, characteristic expression, three-quarter view looking slightly to the right, soft warm light, transparent background, square 1024x1024, no text.
```

#### Снежная Горностайка (`fam_snow_ermine`) — Лёд · Охотник · редкий

**`ref_fam_snow_ermine_sheet.png`** — лист-эталон, 1536×1024, в `art/reference/`

```text
Creature model sheet on a plain light-grey background, 1536x1024: the same creature shown three times in a row — three-quarter front, side view facing right, three-quarter back — same scale, evenly lit. A slender agile stoat in a pure white winter coat with a black tail tip, frost crystals sparkling on the fur like sugar, small icy-blue eyes, a thin silver collar with a tiny snowflake charm, a quick fearless hunter's look. Believable anatomy and painterly texture matching the attached Moss Badger. No text.
```

**`fam_snow_ermine_idle.png`** — стоит (прикрепить лист-эталон)

```text
The creature from the attached model sheet, standing alert and ready, friendly confident look. Single isolated full-body creature, three-quarter side view from slightly above, facing RIGHT, whole body inside the frame with generous margin, square 1024x1024, transparent background, no ground, no cast shadow, no other objects, no text.
```

**`fam_snow_ermine_pass.png`** — особый приём (прикрепить лист-эталон)

```text
The same creature from the attached model sheet, same size, colours and markings. Mid-leap to the right, body stretched long, a trail of glittering frost and snow behind her, small ice shards flying from her front claws. Single isolated full-body creature, three-quarter side view from slightly above, facing RIGHT, whole body inside the frame with generous margin, square 1024x1024, transparent background, no ground, no cast shadow, no other objects, no text.
```

**`fam_snow_ermine_icon.png`** — иконка-портрет (прикрепить лист-эталон)

```text
The same creature from the attached model sheet, head and shoulders, characteristic expression, three-quarter view looking slightly to the right, soft warm light, transparent background, square 1024x1024, no text.
```

#### Морозный Лось (`fam_frost_elk`) — Лёд · Страж · легендарный

**`ref_fam_frost_elk_sheet.png`** — лист-эталон, 1536×1024, в `art/reference/`

```text
Creature model sheet on a plain light-grey background, 1536x1024: the same creature shown three times in a row — three-quarter front, side view facing right, three-quarter back — same scale, evenly lit. A majestic elk, noticeably larger and grander than an ordinary animal: thick grey-white winter fur, huge broad antlers of clear blue ice with tiny icicles and glowing frost runes, frosty breath, a heavy silver chest pendant with a snowflake, calm stern pale-blue eyes. Legendary: a faint cold silver aura around him. Believable anatomy and painterly texture matching the attached Moss Badger. No text.
```

**`fam_frost_elk_idle.png`** — стоит (прикрепить лист-эталон)

```text
The creature from the attached model sheet, standing alert and ready, friendly confident look. Single isolated full-body creature, three-quarter side view from slightly above, facing RIGHT, whole body inside the frame with generous margin, square 1024x1024, transparent background, no ground, no cast shadow, no other objects, no text.
```

**`fam_frost_elk_pass.png`** — особый приём (прикрепить лист-эталон)

```text
The same creature from the attached model sheet, same size, colours and markings. Standing firm and lowering his ice antlers, a wall of tall blue ice crystals bursts from the ground in front of him to the right, cold mist rolling along the ground. Single isolated full-body creature, three-quarter side view from slightly above, facing RIGHT, whole body inside the frame with generous margin, square 1024x1024, transparent background, no ground, no cast shadow, no other objects, no text.
```

**`fam_frost_elk_icon.png`** — иконка-портрет (прикрепить лист-эталон)

```text
The same creature from the attached model sheet, head and shoulders, characteristic expression, three-quarter view looking slightly to the right, soft warm light, transparent background, square 1024x1024, no text.
```

#### Летучая мышь Тень (`fam_shadow_bat`) — Луна · Охотник · редкий

**`ref_fam_shadow_bat_sheet.png`** — лист-эталон, 1536×1024, в `art/reference/`

```text
Creature model sheet on a plain light-grey background, 1536x1024: the same creature shown three times in a row — three-quarter front, side view facing right, three-quarter back — same scale, evenly lit. A small fluffy fruit bat named Shadow: dark plum-black fur with a soft silver-violet sheen, big translucent wings with faint starry speckles, large pointed ears, big shining violet eyes, a tiny silver crescent earring. Shown with wings half open. Believable anatomy and painterly texture matching the attached Moss Badger. No text.
```

**`fam_shadow_bat_idle.png`** — стоит (прикрепить лист-эталон)

```text
The creature from the attached model sheet, standing alert and ready, friendly confident look. Single isolated full-body creature, three-quarter side view from slightly above, facing RIGHT, whole body inside the frame with generous margin, square 1024x1024, transparent background, no ground, no cast shadow, no other objects, no text.
```

**`fam_shadow_bat_pass.png`** — особый приём (прикрепить лист-эталон)

```text
The same creature from the attached model sheet, same size, colours and markings. Swooping down to the right out of a cloud of dark violet shadow mist, wings swept back, the body half dissolved into shadow, only the bright violet eyes and a streak of silver moonlight clearly visible. Single isolated full-body creature, three-quarter side view from slightly above, facing RIGHT, whole body inside the frame with generous margin, square 1024x1024, transparent background, no ground, no cast shadow, no other objects, no text.
```

**`fam_shadow_bat_icon.png`** — иконка-портрет (прикрепить лист-эталон)

```text
The same creature from the attached model sheet, head and shoulders, characteristic expression, three-quarter view looking slightly to the right, soft warm light, transparent background, square 1024x1024, no text.
```

#### Леший Мохнач (`fam_leshy`) — Природа · Знахарь · мифический, на 25% крупнее остальных

**`ref_fam_leshy_sheet.png`** — лист-эталон, 1536×1024, в `art/reference/`

```text
Creature model sheet on a plain light-grey background, 1536x1024: the same creature shown three times in a row — three-quarter front, side view facing right, three-quarter back — same scale, evenly lit. Mokhnach the Leshy, an ancient kind forest spirit, noticeably larger and grander than the other familiars: a shaggy body of moss, bark and lichen like a small old stump walking on root feet, a long beard of grey moss with tiny white flowers, a crown of curled branches with amber leaves and small glowing mushrooms, kind ancient glowing green eyes in a bark face, a gnarled walking stick sprouting fresh leaves. Mythic: a gentle golden-green aura with floating seeds. Believable anatomy and painterly texture matching the attached Moss Badger. No text.
```

**`fam_leshy_idle.png`** — стоит (прикрепить лист-эталон)

```text
The creature from the attached model sheet, standing alert and ready, friendly confident look. Single isolated full-body creature, three-quarter side view from slightly above, facing RIGHT, whole body inside the frame with generous margin, square 1024x1024, transparent background, no ground, no cast shadow, no other objects, no text.
```

**`fam_leshy_pass.png`** — особый приём (прикрепить лист-эталон)

```text
The same creature from the attached model sheet, same size, colours and markings. Striking his walking stick into the ground: a young glowing magic tree bursts up beside him on the right, its crown pouring soft golden-green light and drifting spores. Single isolated full-body creature, three-quarter side view from slightly above, facing RIGHT, whole body inside the frame with generous margin, square 1024x1024, transparent background, no ground, no cast shadow, no other objects, no text.
```

**`fam_leshy_icon.png`** — иконка-портрет (прикрепить лист-эталон)

```text
The same creature from the attached model sheet, head and shoulders, characteristic expression, three-quarter view looking slightly to the right, soft warm light, transparent background, square 1024x1024, no text.
```

### Перерисовка Лисы, Волка и Рыси

Нынешние картинки временные. Рисуем полный набор заново тем же порядком.

#### Искра-Лиса (`fam_fox`) — Огонь · Стрелок · обычный

**`ref_fam_fox_sheet.png`** — лист-эталон, 1536×1024, в `art/reference/`. Старый лист не прикладывать: рисуем заново

```text
Creature model sheet on a plain light-grey background, 1536x1024: the same creature shown three times in a row — three-quarter front, side view facing right, three-quarter back — same scale, evenly lit. A slender red fox with deep ember-orange fur, the tail tip and ear tips glowing like smouldering embers with tiny floating sparks, bright clever amber eyes, a thin copper collar. Believable anatomy and painterly texture matching the attached Moss Badger. No text.
```

**`fam_fox_idle.png`** — стоит (прикрепить лист-эталон)

```text
The creature from the attached model sheet, standing alert and ready, friendly confident look. Single isolated full-body creature, three-quarter side view from slightly above, facing RIGHT, whole body inside the frame with generous margin, square 1024x1024, transparent background, no ground, no cast shadow, no other objects, no text.
```

**`fam_fox_pass.png`** — особый приём (прикрепить лист-эталон)

```text
The same creature from the attached model sheet, same size, colours and markings. Leaping forward to the right with the tail swept wide, a fan of three streams of glowing sparks flying from the tail toward the right. Single isolated full-body creature, three-quarter side view from slightly above, facing RIGHT, whole body inside the frame with generous margin, square 1024x1024, transparent background, no ground, no cast shadow, no other objects, no text.
```

**`fam_fox_icon.png`** — иконка-портрет (прикрепить лист-эталон)

```text
The same creature from the attached model sheet, head and shoulders, characteristic expression, three-quarter view looking slightly to the right, soft warm light, transparent background, square 1024x1024, no text.
```

#### Пепельный Волк (`fam_ash_wolf`) — Огонь · Таран · мифический, на 25% крупнее

**`ref_fam_ash_wolf_sheet.png`** — лист-эталон, 1536×1024, в `art/reference/`. Старый лист не прикладывать: рисуем заново

```text
Creature model sheet on a plain light-grey background, 1536x1024: the same creature shown three times in a row — three-quarter front, side view facing right, three-quarter back — same scale, evenly lit. A large majestic wolf, noticeably larger and grander than the other familiars: a coat of charcoal-grey ash with glowing orange ember cracks, a smouldering mane trailing embers and smoke, molten amber eyes, an antique-bronze chest talisman with a phoenix rune. Mythic: a warm golden aura. Believable anatomy and painterly texture matching the attached Moss Badger. No text.
```

**`fam_ash_wolf_idle.png`** — стоит (прикрепить лист-эталон)

```text
The creature from the attached model sheet, standing alert and ready, friendly confident look. Single isolated full-body creature, three-quarter side view from slightly above, facing RIGHT, whole body inside the frame with generous margin, square 1024x1024, transparent background, no ground, no cast shadow, no other objects, no text.
```

**`fam_ash_wolf_pass.png`** — особый приём (прикрепить лист-эталон)

```text
The same creature from the attached model sheet, same size, colours and markings. Rearing in a fierce howl, a burst of golden-orange flame and ash erupting from the mane and spreading like phoenix wings. Single isolated full-body creature, three-quarter side view from slightly above, facing RIGHT, whole body inside the frame with generous margin, square 1024x1024, transparent background, no ground, no cast shadow, no other objects, no text.
```

**`fam_ash_wolf_icon.png`** — иконка-портрет (прикрепить лист-эталон)

```text
The same creature from the attached model sheet, head and shoulders, characteristic expression, three-quarter view looking slightly to the right, soft warm light, transparent background, square 1024x1024, no text.
```

#### Зеркальная Рысь (`fam_mirror_lynx`) — Луна · Чародей · мифический, на 25% крупнее

**`ref_fam_mirror_lynx_sheet.png`** — лист-эталон, 1536×1024, в `art/reference/`. Старый лист не прикладывать: рисуем заново

```text
Creature model sheet on a plain light-grey background, 1536x1024: the same creature shown three times in a row — three-quarter front, side view facing right, three-quarter back — same scale, evenly lit. A large elegant lynx, noticeably larger and grander than the other familiars: silvery-plum fur whose spots shimmer like polished mirror shards, small floating mirror shards forming a ruff around the neck, crystal-tipped ear tufts glowing cyan, a thin antique-gold circlet, serene pale-violet eyes. Mythic: a cool silver aura. Believable anatomy and painterly texture matching the attached Moss Badger. No text.
```

**`fam_mirror_lynx_idle.png`** — стоит (прикрепить лист-эталон)

```text
The creature from the attached model sheet, standing alert and ready, friendly confident look. Single isolated full-body creature, three-quarter side view from slightly above, facing RIGHT, whole body inside the frame with generous margin, square 1024x1024, transparent background, no ground, no cast shadow, no other objects, no text.
```

**`fam_mirror_lynx_pass.png`** — особый приём (прикрепить лист-эталон)

```text
The same creature from the attached model sheet, same size, colours and markings. Poised low, a spinning circular arcane mirror shield of silver light in front of her paws, reflecting little glints of stolen light toward her. Single isolated full-body creature, three-quarter side view from slightly above, facing RIGHT, whole body inside the frame with generous margin, square 1024x1024, transparent background, no ground, no cast shadow, no other objects, no text.
```

**`fam_mirror_lynx_icon.png`** — иконка-портрет (прикрепить лист-эталон)

```text
The same creature from the attached model sheet, head and shoulders, characteristic expression, three-quarter view looking slightly to the right, soft warm light, transparent background, square 1024x1024, no text.
```

### Пасы Совы и Ворона

**`fam_owl_pass.png`** — Сова, «Лунный свет» (прикрепить `public/assets/v2/familiars/fam_owl_idle.webp`)

```text
The same owl as in the attached image, same size, colours and markings: wings spread wide, a soft healing silver moonlight pouring down from her wings, a glowing silver crescent mark shining in the air in front of her to the right. Single isolated full-body creature, three-quarter side view from slightly above, facing RIGHT, whole body inside the frame with generous margin, square 1024x1024, transparent background, no ground, no cast shadow, no other objects, no text.
```

**`fam_raven_pass.png`** — Ворон, «Иней на крыльях» (прикрепить `public/assets/v2/familiars/fam_raven_idle.webp`)

```text
The same raven as in the attached image, same size, colours and markings: swooping forward with wings raised, a gust of frost and small ice shards blowing from his wings to the right, cold mist trailing. Single isolated full-body creature, three-quarter side view from slightly above, facing RIGHT, whole body inside the frame with generous margin, square 1024x1024, transparent background, no ground, no cast shadow, no other objects, no text.
```

### Значки путей (8)

Значок пути стоит на карточке фамильяра и в «Сборах». Все восемь — один набор: античное золото, один простой символ.

**`icon_path_guardian.png`** — Страж — принимает удары

```text
Game emblem icon in antique gold with a soft warm glow, one simple bold symbol: a short thick stone bastion wall with a glowing amber keystone in the middle. Flat front view, readable at 32 pixels, square 1024x1024, transparent background, no frame, no text.
```

**`icon_path_shieldbearer.png`** — Щитоносец — щиты отряду

```text
Game emblem icon in antique gold with a soft warm glow, one simple bold symbol: a round shield with a soft dome of light rising above it. Flat front view, readable at 32 pixels, square 1024x1024, transparent background, no frame, no text.
```

**`icon_path_ram.png`** — Таран — ломает передний ряд

```text
Game emblem icon in antique gold with a soft warm glow, one simple bold symbol: a heavy curled ram's horn striking a cracking stone. Flat front view, readable at 32 pixels, square 1024x1024, transparent background, no frame, no text.
```

**`icon_path_archer.png`** — Стрелок — урон по нескольким

```text
Game emblem icon in antique gold with a soft warm glow, one simple bold symbol: three glowing darts fanning out from one point. Flat front view, readable at 32 pixels, square 1024x1024, transparent background, no frame, no text.
```

**`icon_path_hunter.png`** — Охотник — бьёт задний ряд и лекарей

```text
Game emblem icon in antique gold with a soft warm glow, one simple bold symbol: a single sharp curved claw crossing a small crescent. Flat front view, readable at 32 pixels, square 1024x1024, transparent background, no frame, no text.
```

**`icon_path_healer.png`** — Целитель — лечит

```text
Game emblem icon in antique gold with a soft warm glow, one simple bold symbol: a drop of glowing water with a small green leaf beside it. Flat front view, readable at 32 pixels, square 1024x1024, transparent background, no frame, no text.
```

**`icon_path_enchanter.png`** — Чародей — замедляет и сковывает

```text
Game emblem icon in antique gold with a soft warm glow, one simple bold symbol: a glowing rune circle wrapped by one loop of chain. Flat front view, readable at 32 pixels, square 1024x1024, transparent background, no frame, no text.
```

**`icon_path_empowerer.png`** — Знахарь — усиливает своих

```text
Game emblem icon in antique gold with a soft warm glow, one simple bold symbol: a small stone mortar with a pestle and a glowing swirl rising upward from it. Flat front view, readable at 32 pixels, square 1024x1024, transparent background, no frame, no text.
```

### Значки стихий (5)

Стихия задаёт метку и приёмы-пары, поэтому цвет у каждой свой и узнаётся сразу.

**`icon_elem_earth.png`** — Земля

```text
Game element icon in vivid colour with a soft glow, one simple bold symbol: a rough amber-brown stone with a sprig of moss and a carved rune, earthy brown and amber. Flat front view, readable at 32 pixels, square 1024x1024, transparent background, no frame, no text.
```

**`icon_elem_fire.png`** — Огонь

```text
Game element icon in vivid colour with a soft glow, one simple bold symbol: a bright orange-gold flame with a hot white core. Flat front view, readable at 32 pixels, square 1024x1024, transparent background, no frame, no text.
```

**`icon_elem_ice.png`** — Лёд

```text
Game element icon in vivid colour with a soft glow, one simple bold symbol: a six-pointed ice-blue crystal snowflake. Flat front view, readable at 32 pixels, square 1024x1024, transparent background, no frame, no text.
```

**`icon_elem_nature.png`** — Природа

```text
Game element icon in vivid colour with a soft glow, one simple bold symbol: a curled green fern sprout with two fresh leaves. Flat front view, readable at 32 pixels, square 1024x1024, transparent background, no frame, no text.
```

**`icon_elem_moon.png`** — Луна

```text
Game element icon in vivid colour with a soft glow, one simple bold symbol: a silver crescent moon with one small star, cool silver-violet glow. Flat front view, readable at 32 pixels, square 1024x1024, transparent background, no frame, no text.
```

### Первые предметы ранга (Барсук, Белый ранг)

Дизайн называет шесть предметов Белого ранга Барсука. Пучок лунной травы уже есть (`icon_res_lunar_herb`), нужны остальные пять. Список остальных предметов Белого и Зелёного рангов (около 30) появится вместе с кодом этапа 2, тогда допишу к ним запросы.

**`icon_item_moss_collar.png`** — Мшистый ошейник

```text
Game icon: a round leather collar overgrown with soft green moss, a small amber stone on the buckle. Single centred object, slightly from above, bold clear silhouette readable at 48 pixels, soft inner glow, square 1024x1024, transparent background, no frame, no text.
```

**`icon_item_warm_ember.png`** — Тёплый уголёк

```text
Game icon: a glowing coal ember resting in a small clay dish, warm orange light. Single centred object, slightly from above, bold clear silhouette readable at 48 pixels, soft inner glow, square 1024x1024, transparent background, no frame, no text.
```

**`icon_item_moss_pillow.png`** — Моховая подушка

```text
Game icon: a plump round cushion of thick green moss with tiny white flowers. Single centred object, slightly from above, bold clear silhouette readable at 48 pixels, soft inner glow, square 1024x1024, transparent background, no frame, no text.
```

**`icon_item_rune_pebble.png`** — Рунный камешек

```text
Game icon: a smooth river pebble with a single softly glowing golden rune. Single centred object, slightly from above, bold clear silhouette readable at 48 pixels, soft inner glow, square 1024x1024, transparent background, no frame, no text.
```

**`icon_item_paw_charm.png`** — Лапка-оберег

```text
Game icon: a small badger paw charm carved from pale wood, hanging on a red thread with a bead. Single centred object, slightly from above, bold clear silhouette readable at 48 pixels, soft inner glow, square 1024x1024, transparent background, no frame, no text.
```

## Пакет Э3 — к этапу 3 «Бой с решениями»

Этап 3 добавляет монстрам уровни, ступени и свойства, а бою — карты паузы, «Чары», «Кот решает». Нового арта монстров не нужно: ступени матёрый и вожак игра делает размером, свечением и оттенком. Нужны значки свойств, корона вожака и детали карты паузы (как в макете «Бой отрядом и карта паузы»). Папка `art/inbox/s3/`.

### Стиль (первое сообщение; прикрепить `ref_00_keyart`, `ui_panel_parchment_9s` и `ui_spark_full` из `art/inbox/p1/`)

```text
For every image in this chat use exactly this art style.
Hand-painted 2D fantasy game art in a rich painterly semi-realistic style, like a premium illustrated fantasy RPG; visible soft brushwork; detailed parchment, wood, leather, brass, gold, glass and ice textures. Warm golden light from the upper left.
Palette: dark oak, antique gold and bronze, warm aged parchment, wine burgundy, moss green; magic accents of ice-blue, violet and amber; danger accents of crimson.
Interface pieces look like real handmade objects from a witch's world: restrained and rich, never glossy plastic, never neon gradients. Icons are one bold simple symbol each, readable at a very small size.
NOT chibi, NOT anime, NOT cartoon with thick outlines, NOT 3D render, NOT photo. No text, letters, numbers or watermark anywhere.
Reply only with the image. Keep this style identical for every following request.
```

### Значки свойств монстров (10)

Значок висит над врагом в бою и в «Сборах», касание показывает правило одной строкой. Все десять — один набор, на тёмном фоне они должны читаться с размера 28 пикселей.

**`icon_trait_shielded.png`** — Щитоносный — щит на первые удары

```text
Game status icon for a monster trait: a translucent violet-silver magic shield bubble with a bright rim. Bold simple symbol, high contrast, readable at 28 pixels over a dark background, soft glow, slightly from above, square 1024x1024, transparent background, no frame, no text.
```

**`icon_trait_swift.png`** — Быстрый — бьёт чаще

```text
Game status icon for a monster trait: a pale feather caught in a fast swirl of wind. Bold simple symbol, high contrast, readable at 28 pixels over a dark background, soft glow, slightly from above, square 1024x1024, transparent background, no frame, no text.
```

**`icon_trait_thorny.png`** — Шипастый — возвращает часть урона

```text
Game status icon for a monster trait: a tight ball of sharp dark thorns with red-glowing tips. Bold simple symbol, high contrast, readable at 28 pixels over a dark background, soft glow, slightly from above, square 1024x1024, transparent background, no frame, no text.
```

**`icon_trait_healing.png`** — Лечащий — лечит соседей

```text
Game status icon for a monster trait: a dark green thorny vine curling into a heart shape with a sickly-green glow. Bold simple symbol, high contrast, readable at 28 pixels over a dark background, soft glow, slightly from above, square 1024x1024, transparent background, no frame, no text.
```

**`icon_trait_explosive.png`** — Взрывной — взрыв при смерти

```text
Game status icon for a monster trait: a cracked round seed pod about to burst, bright orange light leaking from the cracks. Bold simple symbol, high contrast, readable at 28 pixels over a dark background, soft glow, slightly from above, square 1024x1024, transparent background, no frame, no text.
```

**`icon_trait_summoner.png`** — Зовущий — призывает подмогу

```text
Game status icon for a monster trait: a small curved bone hunting horn with pale violet ripples of sound coming out of it. Bold simple symbol, high contrast, readable at 28 pixels over a dark background, soft glow, slightly from above, square 1024x1024, transparent background, no frame, no text.
```

**`icon_trait_ice_armor.png`** — Ледяной панцирь — броня, пока не треснет

```text
Game status icon for a monster trait: a chunky plate of blue ice armour with white frost cracks. Bold simple symbol, high contrast, readable at 28 pixels over a dark background, soft glow, slightly from above, square 1024x1024, transparent background, no frame, no text.
```

**`icon_trait_enraged.png`** — Яростный — сильнее при половине жизни

```text
Game status icon for a monster trait: two burning red eyes over a dark smoky swirl. Bold simple symbol, high contrast, readable at 28 pixels over a dark background, soft glow, slightly from above, square 1024x1024, transparent background, no frame, no text.
```

**`icon_trait_invisible.png`** — Невидимый — не получает урон, пока не проявлен

```text
Game status icon for a monster trait: a faint half-transparent closed eye dissolving into pale mist. Bold simple symbol, high contrast, readable at 28 pixels over a dark background, soft glow, slightly from above, square 1024x1024, transparent background, no frame, no text.
```

**`icon_trait_sleepy.png`** — Сонный — усыпляет фамильяра

```text
Game status icon for a monster trait: a pale lilac moth wing with a curling sleepy swirl and sparkling sleep dust. Bold simple symbol, high contrast, readable at 28 pixels over a dark background, soft glow, slightly from above, square 1024x1024, transparent background, no frame, no text.
```

### Ступени и карта паузы

**`ui_tier_crown_frost.png`** — корона из инея над вожаком

```text
Game sprite: a small jagged crown made of frost and ice crystals, glowing pale blue with a white sparkle, made to sit on top of a monster's head. Front three-quarter view from slightly above, single centred object, square 1024x1024, transparent background, no shadow, no text.
```

**`ui_pause_card_9s.png`** — карточка варианта на карте паузы (1536×1024)

```text
Game UI element: a horizontal rounded card panel of warm aged parchment framed by a thin dark-oak border with antique-bronze corner fittings shaped like small crescents and a thin gold inner line; the centre is clean and EMPTY (a portrait, one line of text and a badge will be placed on it). Perfectly symmetrical, flat front view, corners identical and edges uniform so it can be stretched (9-slice), centred in a 1536x1024 frame, transparent background, no text.
```

**`ui_pause_card_selected_9s.png`** — та же карточка под пальцем (прикрепить готовую `ui_pause_card_9s`)

```text
Exactly the same card panel as in the attached image, same shape and size, but highlighted: the antique-gold inner line and the corner crescents glow warmly, a soft golden halo around the whole card. Centre still EMPTY. Flat front view, 9-slice ready, transparent background, no text.
```

**`ui_pause_banner_9s.png`** — лента с заголовком ситуации («Пень замахивается!»), 1536×1024

```text
Game UI element: a long horizontal cloth ribbon banner of deep wine-burgundy fabric with antique-gold edging and swallow-tail ends folded slightly back, the long middle part flat and EMPTY for one line of text. Flat front view, symmetrical, the middle can be stretched (9-slice), centred in a 1536x1024 frame, transparent background, no text.
```

**`ui_badge_safe.png`** — значок «надёжно»

```text
Game icon: a small emerald-green enamel shield emblem with an antique-gold rim and a golden oak leaf in the middle. Calm and reassuring. Single centred object, flat front view, bold clear silhouette readable at 28 pixels, soft glow, square 1024x1024, transparent background, no frame, no text.
```

**`ui_badge_risky.png`** — значок «рискованно»

```text
Game icon: a small amber-red flame emblem rising from a cracked dark stone, with an antique-gold rim around the stone. Exciting and a little dangerous. Single centred object, flat front view, bold clear silhouette readable at 28 pixels, soft glow, square 1024x1024, transparent background, no frame, no text.
```

### «Чары» и «Кот решает»

«Чары» копятся от приёмов и ждут нажатия. Пустую и полную кнопку игра показывает в одном кадре, кольцо заряда рисует код.

**`ui_btn_chary_empty.png`** — «Чары», не готовы

```text
Game UI button: a large round medallion of antique bronze, its ring engraved with tiny runes, around a dark smoky glass centre holding a dim star-and-crescent sigil with no glow. Flat front view, perfectly round and centred, square 1024x1024, transparent background, no text.
```

**`ui_btn_chary_full.png`** — «Чары», готовы (прикрепить готовую `ui_btn_chary_empty`)

```text
Exactly the same round medallion button as in the attached image, same size and ring, but charged: the star-and-crescent sigil in the centre blazes golden-violet, light fills the glass, small sparks and soft rays escape past the bronze ring. Flat front view, centred, square 1024x1024, transparent background, no text.
```

**`ui_icon_cat_decides.png`** — кнопка «Кот решает»

```text
Game icon: a black cat's paw resting on a small parchment card, a tiny silver crescent charm dangling beside it. Single centred object, slightly from above, bold clear silhouette readable at 40 pixels, soft inner glow, square 1024x1024, transparent background, no frame, no text.
```

## Пакет Э4 — к этапу 4 «Поляна 1 из трёх зон»

Поляна 1 становится тремя зонами по 1024×1536, в игре каждая растягивается до мира 1536×2304. Каждой зоне нужны две картины: во сне и после пробуждения. 1Б после пробуждения уже есть — это `bg_glade_1` из пакета 3. Точки (около 25 на зону) я расставлю по готовым картинам на их открытые места, схемы не нужны. Папка `art/inbox/s4/`.

Порядок как у мельницы в пакете 3: сначала зона наяву, затем её сонная версия с прикреплённой картиной. Так в двух состояниях всё стоит на тех же местах. Буква В в именах файлов — `c`.

### Стиль полян (новый чат, первое сообщение; прикрепить `bg_glade_1` из `art/inbox/p3/`)

```text
For every image in this chat use exactly this art style.
Hand-painted 2D fantasy game art in a rich painterly semi-realistic style, like a premium illustrated fantasy RPG; visible soft brushwork; detailed grass, moss, bark, leaves, flowers, stone, water and ice.
Light: bright, airy and magical — warm golden sunlight streaming through the canopy in soft beams, luminous dappled light on the grass, gentle pastel haze, glowing flowers, floating golden sparkles and fireflies. Shadows are soft teal and lilac, never black.
Palette: fresh emerald and spring-green grass, golden amber, rose and coral autumn leaves, soft turquoise, lilac, warm cream stone; small magic accents of gold, ice-blue and violet.
Mood: an enchanted, cozy fairytale forest you want to explore. Never dark, gloomy, grim or horror. When a request asks for the sleeping version, the light turns into a silvery lilac moonlit winter dream, still beautiful and inviting.
NOT chibi, NOT anime, NOT cartoon with thick outlines, NOT 3D render, NOT photo. No text, letters, numbers, watermark, UI or frame.
The attached glade painting is the target for brushwork, light and level of detail: the new zones are parts of the same glade.
Reply only with the image. Keep this style identical for every following request.
```

### Зоны (1024×1536)

Карта поляны: Хижина → 1А → 1Б → 1В. Каждая зона грузится отдельно, тропа входит снизу и уходит вверх.

**`bg_glade_1a.png`** — зона 1А «Ручей у опушки», наяву (1024×1536)

```text
Vertical 1024x1536 image: ONE zone of a forest glade as a game level, seen from high above at a steep three-quarter top-down angle like a classic top-down RPG map (parallel projection, no perspective corridor, no horizon, no sky). Big trees only as a frame along the left, right and top edges; everything inside is open walkable ground. Leave eight to ten small flat open patches of grass or earth, each about the size of a small cart, spread around the zone with nothing on them, plus one larger open clearing — characters and objects will be placed there later. Fill the rest with small painted details: flowers, clover, leaves, pebbles, moss. No characters, no animals, no text.
The zone: "Brook at the Forest Edge", the first part of the Firefly Edge glade and the same forest as in the attached painting: golden birches, amber and coral maples, warm sunbeams, fireflies. A sandy path enters at the bottom centre, coming from the witch's cottage, and leaves at the top centre toward the next clearing. A small clear brook winds across the middle of the zone from left to right, with mossy stepping stones and a little wooden plank bridge where the path crosses it. In the upper left, the roots of a huge old oak form a dark burrow with an open patch in front of it. On the right, beside the path, a flat mossy stone slab with an open patch around it. Mossy boulders, ferns and clover along the brook.
```

**`bg_glade_1a_sleep.png`** — зона 1А во сне (прикрепить готовую `bg_glade_1a`)

```text
Exactly the same image and composition as the attached one: every tree, path, stone, bush and open patch stays in the same place. But the whole zone is frozen in an enchanted lunar sleep: a thin lilac-silver hoarfrost on the grass, leaves, branches and stones; pale blue and lilac shadows; cool silver-blue moonlight instead of golden sun; fireflies frozen still in the air like tiny glass beads; leaves hanging motionless with frost on their edges; a soft silver mist low over the ground. It is a beautiful fairytale winter dream, never grey, dark or gloomy; any lanterns keep a small warm amber glow. Keep the path and all open patches clear and readable. The brook is frozen into clear pale-blue ice with tiny bubbles caught inside. Change only light, colours and frost.
```

**`bg_glade_1b_sleep.png`** — зона 1Б «Светлячковая поляна» во сне (прикрепить `bg_glade_1` из `art/inbox/p3/`)

```text
Exactly the same image and composition as the attached one: every tree, path, stone, bush and open patch stays in the same place. But the whole zone is frozen in an enchanted lunar sleep: a thin lilac-silver hoarfrost on the grass, leaves, branches and stones; pale blue and lilac shadows; cool silver-blue moonlight instead of golden sun; fireflies frozen still in the air like tiny glass beads; leaves hanging motionless with frost on their edges; a soft silver mist low over the ground. It is a beautiful fairytale winter dream, never grey, dark or gloomy; any lanterns keep a small warm amber glow. Keep the path and all open patches clear and readable. One exception: the small hot spring among the mossy rocks in the upper left is NOT frozen — it still steams warmly with a soft orange glow, the only warm patch in the frozen glade. Change only light, colours and frost.
```

**`bg_glade_1c.png`** — зона 1В «Терновая чаща», наяву (1024×1536)

```text
Vertical 1024x1536 image: ONE zone of a forest glade as a game level, seen from high above at a steep three-quarter top-down angle like a classic top-down RPG map (parallel projection, no perspective corridor, no horizon, no sky). Big trees only as a frame along the left, right and top edges; everything inside is open walkable ground. Leave eight to ten small flat open patches of grass or earth, each about the size of a small cart, spread around the zone with nothing on them, plus one larger open clearing — characters and objects will be placed there later. Fill the rest with small painted details: flowers, clover, leaves, pebbles, moss. No characters, no animals, no text.
The zone: "Thorn Thicket", the last and deepest part of the Firefly Edge glade and the same forest as in the attached painting. Thick hedges of brambles and wild-rose bushes frame the zone, heavy with red berries and pink wild roses, warm golden light through the canopy. A path enters at the bottom centre, winds through two narrow gaps between the thorn hedges and ends in a wide round open clearing in the upper middle — keep that clearing completely EMPTY, a big fight with the guardian happens there. On the left middle, a short dense bramble hedge closes off a small side nook with an open patch behind it. Old gnarled oaks at the top edge, scattered thorny twigs, fallen leaves and small mushrooms.
```

**`bg_glade_1c_sleep.png`** — зона 1В во сне (прикрепить готовую `bg_glade_1c`)

```text
Exactly the same image and composition as the attached one: every tree, path, stone, bush and open patch stays in the same place. But the whole zone is frozen in an enchanted lunar sleep: a thin lilac-silver hoarfrost on the grass, leaves, branches and stones; pale blue and lilac shadows; cool silver-blue moonlight instead of golden sun; fireflies frozen still in the air like tiny glass beads; leaves hanging motionless with frost on their edges; a soft silver mist low over the ground. It is a beautiful fairytale winter dream, never grey, dark or gloomy; any lanterns keep a small warm amber glow. Keep the path and all open patches clear and readable. The thorn hedges turn dark plum with frost on every thorn, the wild roses closed into frosted buds, the berries frozen like little red glass beads; the thicket feels a little ominous but is still a fairytale. Change only light, colours and frost.
```

### Предметы и загадки зон (в том же чате)

**`prop_cocoon_burrow.png`** — кокон на норе Спорика (1А)

```text
A burrow entrance between old oak roots sealed by a big oval cocoon of shimmering silver-lilac moon threads, frost on the threads, faint glow; through the threads the dim silhouette of a small round hedgehog curled up asleep inside. Single isolated object seen from a high three-quarter top-down RPG camera, base at the bottom, the whole object inside the frame with margin, square 1024x1024, transparent background, no ground, no cast shadow, no text.
```

**`prop_cocoon_burrow_open.png`** — кокон растоплен Отваром тепла (прикрепить готовую `prop_cocoon_burrow`)

```text
Exactly the same burrow between oak roots as in the attached image, but the cocoon has melted: the threads hang loose in shining wisps and drip, a warm golden glow comes from inside, the burrow is empty. Single isolated object seen from a high three-quarter top-down RPG camera, base at the bottom, the whole object inside the frame with margin, square 1024x1024, transparent background, no ground, no cast shadow, no text.
```

**`npc_mandrake.png`** — мандрагора-бегунья убегает

```text
A mischievous runaway mandrake root creature: a pale knobbly root body on two little root legs caught mid-run, tiny root arms flailing, a big tuft of bright green leaves with a small purple flower on its head, a grumpy funny little face with beady eyes, bits of soil flying from its feet. Single isolated full-body subject, three-quarter side view from slightly above, facing RIGHT, whole body inside the frame with generous margin, square 1024x1024, transparent background, no ground, no cast shadow, no text.
```

**`npc_mandrake_frozen.png`** — мандрагора замерла под Взглядом (прикрепить готовую `npc_mandrake`)

```text
The same mandrake as in the attached image, same size, now frozen still and blushing with embarrassment, covering its face with its tiny root hands, a faint violet shimmer of magic sight around it. Single isolated full-body subject, three-quarter side view from slightly above, facing RIGHT, whole body inside the frame with generous margin, square 1024x1024, transparent background, no ground, no cast shadow, no text.
```

**`icon_res_mandrake.png`** — иконка: корень мандрагоры

```text
Game icon: a pale knobbly mandrake root with a tuft of bright green leaves and a small purple flower, a tiny sleepy face on the root. Single centred icon object, slightly from above, bold clear silhouette readable at 48 pixels, soft inner glow, square 1024x1024, transparent background, no frame, no text.
```

**`node_lunar_herb_frost.png`** — лунная трава под инеем (прикрепить `node_lunar_herb` из `art/inbox/p3/`)

```text
Exactly the same clump of moon herb as in the attached image, same size and shape, but covered in thick lilac-silver hoarfrost, the little flowers closed, a faint pale-blue glow under the frost. Single isolated object seen from a high three-quarter top-down RPG camera, base at the bottom, the whole object inside the frame with margin, square 1024x1024, transparent background, no ground, no cast shadow, no text.
```

**`prop_bramble_burnt.png`** — терновник после Огня (прикрепить `prop_bramble_cursed` из `art/inbox/p1/`)

```text
The same spot as the bramble tangle in the attached image after it has burned away: a ring of grey ash and charred twig stubs of the same footprint, a few glowing embers, thin curls of smoke and fresh green sprouts already pushing through. Single isolated object seen from a high three-quarter top-down RPG camera, base at the bottom, the whole object inside the frame with margin, square 1024x1024, transparent background, no ground, no cast shadow, no text.
```

**`prop_boulder_moss.png`** — валун для Барсука (загадка «сдвинь камень»)

```text
A big round mossy boulder, wider than it is tall, with ferns at its base, a few fresh badger claw scratches on one side and a hint of a hidden hollow peeking out from under its edge. Single isolated object seen from a high three-quarter top-down RPG camera, base at the bottom, the whole object inside the frame with margin, square 1024x1024, transparent background, no ground, no cast shadow, no text.
```

**`prop_owl_stone.png`** — камень со скрытым знаком (загадка Совы)

```text
A small standing stone covered with lichen and moss, a very faint carved sign barely visible under the lichen. Single isolated object seen from a high three-quarter top-down RPG camera, base at the bottom, the whole object inside the frame with margin, square 1024x1024, transparent background, no ground, no cast shadow, no text.
```

**`prop_owl_stone_revealed.png`** — знак проявлен Совой (прикрепить готовую `prop_owl_stone`)

```text
Exactly the same standing stone as in the attached image, but the lichen has peeled away and a carved owl-eye sign glows bright silver-blue, soft moonlight motes rising from it. Single isolated object seen from a high three-quarter top-down RPG camera, base at the bottom, the whole object inside the frame with margin, square 1024x1024, transparent background, no ground, no cast shadow, no text.
```

**`prop_tree_autumn_1_frost.png`** — осенний дуб во сне (прикрепить `prop_tree_autumn_1` из `art/inbox/p3/`)

```text
Exactly the same oak tree as in the attached image, same shape and size, but frozen in an enchanted lunar sleep: lilac-silver hoarfrost on every leaf and branch, leaves still amber under the frost, cool silver-blue light. Single isolated object seen from a high three-quarter top-down RPG camera, base at the bottom, the whole object inside the frame with margin, square 1024x1024, transparent background, no ground, no cast shadow, no text.
```

**`prop_tree_autumn_2_frost.png`** — осенний клён во сне (прикрепить `prop_tree_autumn_2` из `art/inbox/p3/`)

```text
Exactly the same maple tree as in the attached image, same shape and size, but frozen in an enchanted lunar sleep: lilac-silver hoarfrost on every leaf and branch, leaves still coral and rose under the frost, cool silver-blue light. Single isolated object seen from a high three-quarter top-down RPG camera, base at the bottom, the whole object inside the frame with margin, square 1024x1024, transparent background, no ground, no cast shadow, no text.
```

**`prop_thorn_soot_tracks.png`** — улика 3: следы шипов и сажи (1В), 1536×1024

```text
A trail of faint scratches left by dragged thorny twigs and dark soot smudges shaped like footprints, leading from the lower left to the upper right across frosted ground, a few broken thorns and flakes of ash along the trail, seen from a high top-down camera. Horizontal 1536x1024, transparent background, no ground texture outside the marks, no text.
```

### Сонная моль (новый чат со стилем монстров)

Бродячие кошмары Поляны 1 — Куст-воришка (есть) и Сонная моль. Моль нужна уже на этапе 4, поэтому она здесь, а не в Э5. Матёрую и вожака игра делает из этих же картинок.

Стиль монстров (первое сообщение; прикрепить `ref_00_keyart` и `enemy_briar_idle` из `art/inbox/p1/`):

```text
For every image in this chat use exactly this art style.
Hand-painted 2D fantasy game art in a rich painterly semi-realistic style, like a premium illustrated fantasy RPG; visible soft brushwork; detailed textures; warm golden light from the upper left and a gentle rim light separating the creature from the background.
The creatures are fairytale nightmares of an enchanted sleep: mysterious and a little eerie but never gory or ugly.
Every creature must look ALIVE and full of character, not like a carving or a statue: expressive glowing eyes and a readable face, a dynamic pose with weight shift as if caught mid-motion, soft flowing details that suggest movement.
Every creature faces LEFT, three-quarter side view from slightly above, the whole body inside the frame with generous margin, transparent background, no ground, no cast shadow, no other objects.
The attached bramble creature shows the target quality and style.
NOT chibi, NOT anime, NOT cartoon with thick outlines, NOT 3D render, NOT photo. No text.
Reply only with the image. Keep this style identical for every following request.
```

**`enemy_dream_moth_idle.png`** — покой

```text
The Sleepy Moth: a large soft fluffy moth nightmare about the size of a fox, pale lilac-grey fur, broad velvety wings with silver frost patterns and two big eye-spots that look like drowsy half-closed eyes, long feathery antennae, a sweet sleepy face with big heavy-lidded glowing pale-violet eyes, glittering silver sleep dust drifting from its wings. Hovering with wings half open. Eerie and a little cute, never scary. Facing LEFT, three-quarter side view from slightly above, the whole body inside the frame with generous margin, square 1024x1024, transparent background, no ground, no cast shadow, no other objects, no text.
```

**`enemy_dream_moth_attack.png`** — удар: усыпляет (прикрепить готовую `_idle`)

```text
The same creature from the attached image, same size and colours: wings swept forward in one big beat, blowing a thick swirling cloud of glittering silver-violet sleep dust to the left, eyes wide open and glowing. Facing LEFT, three-quarter side view from slightly above, the whole body inside the frame with generous margin, square 1024x1024, transparent background, no ground, no cast shadow, no other objects, no text.
```

**`enemy_dream_moth_hit.png`** — «ранен» (прикрепить готовую `_idle`)

```text
The same creature from the attached image, recoiling from a magic hit: leaning back, wings crumpled, eyes squeezed shut, a small burst of light sparks on its chest, dust scattering. Same size, same colours. Facing LEFT, three-quarter side view from slightly above, the whole body inside the frame with generous margin, square 1024x1024, transparent background, no ground, no cast shadow, no other objects, no text.
```

**`enemy_dream_moth_icon.png`** — иконка (прикрепить готовую `_idle`)

```text
The same creature from the attached image, head and upper wings, drowsy glowing eyes, three-quarter view, soft warm light, transparent background, square 1024x1024, no text.
```

**`icon_trophy_moth_dust.png`** — трофей: мотыльковая пыльца

```text
Game icon: a small round glass vial with a cork, filled with glittering silver-violet moth dust, a single tiny lilac moth-wing scale stuck to the glass. Single centred icon object, slightly from above, bold clear silhouette readable at 48 pixels, soft inner glow, square 1024x1024, transparent background, no frame, no text.
```

## Пакет Э5 — к этапу 5 «Пролог и Поляна 1 по сюжету»

Этап 5 собирает первую сессию: двор Хижины со скрытыми предметами, пролог с Колодцем и первой варкой, деревню, дело пекаря, Терновницу и ритуал пробуждения. Пакет делается в трёх чатах: места и предметы, жители, страж. Папка `art/inbox/s5/`.

**Двор — по рекомендации из вопроса 3 плана.** Ночной двор пролога и дневной двор — переделки нарисованного крыльца `bg_porch_twilight`, интерьер Хижины больше не нужен. На крыльце большой пустой двор, Котёл, Колодец и Книга ставятся на него отдельными спрайтами в двух состояниях: под инеем и ожившие. Если выберете другой вариант или на картине не хватит места под предметы следующих этапов (огород, причал Фрола), есть запасной запрос на новый двор.

### Чат 1. Места и предметы

Стиль (первое сообщение; прикрепить `ref_00_keyart` из `art/reference/` и `bg_porch_twilight` из `art/inbox/p1/`):

```text
For every image in this chat use exactly this art style.
Hand-painted 2D fantasy game art in a rich painterly semi-realistic style, like a premium illustrated fantasy RPG; visible soft brushwork; detailed wood, stone, moss, leaves, iron, leather, parchment, frost and fire textures. Warm golden lantern and window light against velvety blue-green and lilac shadows, gentle rim light on objects.
The world: a cozy Slavic fairytale borderland — a witch's half-timbered cottage at the forest edge and a small river village of log houses with carved window frames. An enchanted lunar sleep lies over the land: when something sleeps it is covered with a beautiful lilac-silver hoarfrost, never grey or gloomy; when it wakes it glows warm gold.
Palette: spruce teal, moss green, autumn amber, wine burgundy, lilac, dark oak, antique gold, frost silver; small accents of ice-blue and violet magic.
NOT chibi, NOT anime, NOT cartoon with thick outlines, NOT 3D render, NOT photo. No text, letters, numbers, watermark, UI or frame.
The attached images are the target for brushwork, light and level of detail.
Reply only with the image. Keep this style identical for every following request.
```

#### Двор Хижины

**`bg_hut_yard_night.png`** — двор в ночь первого инея (прикрепить `bg_porch_twilight` из `art/inbox/p1/`)

```text
Exactly the same image and composition as the attached one: the cottage, porch, steps, fence, stepping-stone path, trees and the open yard all stay in the same place. But it is now the night of the first frost: a deep blue-violet moonlit night, a thin lilac-silver hoarfrost on the roof, fence, grass, fallen leaves and stepping stones, fireflies frozen in the air like tiny glass beads, a soft silver mist low over the ground. The only warmth is the amber light in the cottage windows and the porch lanterns. Beautiful fairytale winter dream, not gloomy. Keep the yard open and empty. Change only the time of day, light and frost.
```

**`bg_hut_yard_day.png`** — двор после пробуждения, день (прикрепить `bg_porch_twilight` из `art/inbox/p1/`)

```text
Exactly the same image and composition as the attached one: the cottage, porch, steps, fence, stepping-stone path, trees and the open yard all stay in the same place. But it is now a bright warm golden morning after the forest has woken up: sunlight streaming through the trees in soft beams, leaves glowing amber, coral and gold, fresh green grass between the stepping stones, flowers in the pots by the porch, a thin curl of smoke from the chimney, dew sparkling, a few butterflies of light. Keep the yard open and empty. Change only the time of day and light.
```

**`bg_hut_yard_night.png (запасной вариант)`** — новый двор, если на крыльце не хватит места (1024×1536)

```text
The yard of a witch's cottage on the night of the first frost. The half-timbered cottage with a mossy plum slate roof, a small porch with steps and lanterns and warm glowing windows fills the upper third of the image. Below it a wide open yard of frosted grass and stepping stones. Leave these spots open and empty, each about the size of a small cart: one beside the porch steps on the left, one in the yard on the right, one in the lower left corner, one in the centre. A crooked wooden fence with a little gate along the right side; a narrow frozen brook along the bottom right edge with a tiny wooden landing; trees with frosted amber and wine-red leaves framing the left and right edges. Deep blue-violet moonlit night, thin lilac-silver hoarfrost on everything, fireflies frozen in the air like glass beads, soft silver mist. Full-bleed vertical 1024x1536 painting seen from a high three-quarter top-down RPG camera (about 40 degrees, parallel projection, no vanishing-point distortion, no horizon, no sky), no characters, no animals, no text, no UI.
```

#### Деревня

**`bg_village.png`** — деревня Светлый Брод (1024×1536)

```text
The small river village of Bright Ford at dusk on a frosty autumn evening, one game scene. A wide shallow river ford with flat stepping stones runs along the right edge, with a little ferry landing and a moored flat-bottomed ferry. Around a small open village square in the middle stand five or six cozy log houses with carved window frames, mossy roofs and little fenced gardens; a wooden well with a crane in the square. In the upper left, the bakery: a log house with a big brick bread oven and a wide chimney — its windows are dark and rimmed with frost and no smoke rises, the oven has gone cold. Most other windows are dark too, only two or three glow warmly. A dirt road enters at the bottom centre from the forest. Lanterns on poles, a few autumn trees with amber leaves, light frost on the roofs. Keep the square and several patches along the street open and empty for villagers. Full-bleed vertical 1024x1536 painting seen from a high three-quarter top-down RPG camera (about 40 degrees, parallel projection, no vanishing-point distortion, no horizon, no sky), no characters, no animals, no text, no UI.
```

#### Котёл, Колодец, Книга и Сердце поляны

Сначала рисуется ожившее состояние, потом сонное с прикреплённой картинкой, чтобы предмет не сдвинулся. Дуб-Сердце нужен для ритуала пробуждения в 1Б; на картине 1Б его нет, поэтому он отдельный спрайт.

**`prop_cauldron.png`** — котёл ожил

```text
A big round black iron cauldron on three stubby legs over a small ring of hearth stones with a cheerful fire, a thick amber brew inside with gentle golden steam, a raised crescent emblem on its side, a wooden ladle resting on the rim. Single isolated object seen from a high three-quarter top-down RPG camera, base at the bottom, the whole object inside the frame with margin, square 1024x1024, transparent background, no ground, no cast shadow, no text.
```

**`prop_cauldron_frost.png`** — котёл под сугробом инея (прикрепить готовый `prop_cauldron`)

```text
The same spot and the same size as the cauldron in the attached image, but buried under a soft rounded drift of lilac-silver hoarfrost: only a hump of the cauldron's shape with a sliver of the black iron rim showing, the hearth stones frosted, no fire, no light at all. Single isolated object seen from a high three-quarter top-down RPG camera, base at the bottom, the whole object inside the frame with margin, square 1024x1024, transparent background, no ground, no cast shadow, no text.
```

**`prop_moon_well.png`** — Лунный колодец ожил

```text
The Moon Well: an old square well frame of dark logs (a Slavic srub) carved with small moon and star runes, a little mossy shingle roof on two carved posts, a wooden bucket on a rope; inside, silver moonlit water glows and soft silver motes rise from the well. Single isolated object seen from a high three-quarter top-down RPG camera, base at the bottom, the whole object inside the frame with margin, square 1024x1024, transparent background, no ground, no cast shadow, no text.
```

**`prop_moon_well_frost.png`** — колодец под инеем (прикрепить готовый `prop_moon_well`)

```text
Exactly the same well as in the attached image, same shape and size, but asleep: the logs, roof and bucket heavy with lilac-silver hoarfrost and snow-like frost, the runes invisible, no water glow and no light at all. Single isolated object seen from a high three-quarter top-down RPG camera, base at the bottom, the whole object inside the frame with margin, square 1024x1024, transparent background, no ground, no cast shadow, no text.
```

**`prop_book_lectern.png`** — Книга Ясны на крыльце, открыта и светится

```text
The Book of Yasna lying open on a small carved dark-oak lectern: a thick old grimoire with a dark leather cover, antique-gold corners and a crescent clasp, its pages glowing softly gold with tiny golden motes rising, a red ribbon bookmark hanging down. Single isolated object seen from a high three-quarter top-down RPG camera, base at the bottom, the whole object inside the frame with margin, square 1024x1024, transparent background, no ground, no cast shadow, no text.
```

**`prop_book_lectern_frost.png`** — Книга под инеем (прикрепить готовую `prop_book_lectern`)

```text
The same lectern as in the attached image, same size, but the book on it is closed and both are covered in lilac-silver hoarfrost, no glow at all. Single isolated object seen from a high three-quarter top-down RPG camera, base at the bottom, the whole object inside the frame with margin, square 1024x1024, transparent background, no ground, no cast shadow, no text.
```

**`prop_heart_oak_sleep.png`** — Сердце поляны, спит (1Б, ритуал пробуждения)

```text
A huge ancient oak with a wide mossy trunk and spreading roots, frozen in an enchanted lunar sleep: silver hoarfrost on the bark and on every amber leaf, and in the trunk a heart-shaped hollow where a dim golden light sleeps under a web of silver moon threads. Single isolated object seen from a high three-quarter top-down RPG camera, base at the bottom, the whole object inside the frame with margin, square 1024x1024, transparent background, no ground, no cast shadow, no text.
```

**`prop_heart_oak_awake.png`** — Сердце поляны проснулось (прикрепить готовый `prop_heart_oak_sleep`)

```text
Exactly the same oak as in the attached image, same shape and size, but awake: the threads are gone, the heart-shaped hollow blazes warm gold, the frost has melted, the leaves glow gold and amber, rings of golden light and sparkles spread from the trunk. Single isolated object seen from a high three-quarter top-down RPG camera, base at the bottom, the whole object inside the frame with margin, square 1024x1024, transparent background, no ground, no cast shadow, no text.
```

**`icon_item_baker_ember.png`** — уголёк пекаря (сюжетный предмет)

```text
Game icon: a small glowing warm-orange ember held in a little cage of twisted thorny twigs, soft heat shimmer and a few sparks. Single centred icon object, slightly from above, bold clear silhouette readable at 48 pixels, soft inner glow, square 1024x1024, transparent background, no frame, no text.
```

**`icon_trophy_thorn.png`** — трофей: шип Терновницы

```text
Game icon: a single large curved dark-plum thorn with a frosted tip and a faint lilac glow along its edge. Single centred icon object, slightly from above, bold clear silhouette readable at 48 pixels, soft inner glow, square 1024x1024, transparent background, no frame, no text.
```

#### Улики и подозреваемые (картинки дела в Книге)

Дело «Погасший очаг» показывается без чтения: три улики и три подозреваемых картинками, как в макете «Книга Ясны — закладка „Дела“». Третий подозреваемый, Митя, — его портрет из чата 2.

**`clue_frost_in_oven.png`** — улика 1: иней в горячей печи

```text
Inside a big brick bread oven: red-hot coals still glow at the bottom, but delicate lilac-silver frost crystals grow on the bricks of the oven vault above them, impossible and eerie. Small storybook vignette illustration: the scene sits inside a soft oval vignette that fades to transparent at the edges, square 1024x1024, no characters unless named, no text.
```

**`clue_seal_stone.png`** — улика 2: печать на камне

```text
A flat mossy stone slab in a frosted forest with a glowing violet-and-amber seal burned into it: a circle with a moth with open wings and an eye in the middle, fine runic lines, faint smoke. Small storybook vignette illustration: the scene sits inside a soft oval vignette that fades to transparent at the edges, square 1024x1024, no characters unless named, no text.
```

**`clue_thorns_soot.png`** — улика 3: шипы и сажа

```text
Frosted forest ground with a trail of black soot smudges shaped like footprints and long scratches from dragged thorny twigs, broken thorns and flakes of ash along it, leading into a dark bramble thicket. Small storybook vignette illustration: the scene sits inside a soft oval vignette that fades to transparent at the edges, square 1024x1024, no characters unless named, no text.
```

**`suspect_draft.png`** — подозреваемый: сквозняк

```text
A cold night draught blowing into a village bakery through an open wooden shutter: swirls of frosty air with sparkling crystals, a linen curtain flying, flour lifting from a table. Small storybook vignette illustration: the scene sits inside a soft oval vignette that fades to transparent at the edges, square 1024x1024, no characters unless named, no text.
```

**`suspect_shadow.png`** — подозреваемый: тень в лесу

```text
Between dark frosted tree trunks at night, a tall vague shadow with a thorny outline and two faint glowing lilac eyes, a tiny warm-orange light hidden in its hands. Eerie but fairytale. Small storybook vignette illustration: the scene sits inside a soft oval vignette that fades to transparent at the edges, square 1024x1024, no characters unless named, no text.
```

### Чат 2. Жители

Стиль (первое сообщение; прикрепить `ref_00_keyart` и `ref_01_witch_sheet` из `art/reference/`):

```text
For every image in this chat use exactly this art style.
Hand-painted 2D fantasy game art in a rich painterly semi-realistic style, like a premium illustrated fantasy RPG. Believable anatomy and natural proportions (adults about 6 heads tall, head and hands very slightly enlarged for readability), detailed cloth, linen, wool, leather, flour and soot textures, visible soft brushwork. Warm golden light from the upper left and a gentle rim light separating the character from the background.
The people are villagers of a cozy Slavic fairytale river village: embroidered linen shirts, woven belts, felt and fur caps, aprons, bast and leather shoes. Faces are lively, warm and a little humorous, each character with one clear signature feature readable at a small size.
Villagers face RIGHT. The attached witch sheet shows the target quality, proportions and style.
NOT chibi, NOT anime, NOT cartoon with thick outlines, NOT 3D render, NOT photo. No text, letters, numbers or watermark.
Reply only with the image. Keep this style identical for every following request.
```

**`npc_tikhon.png`** — пекарь Тихон

```text
Tikhon the village baker: a stout broad-shouldered man of about fifty with a round kind face, rosy cheeks, a bushy chestnut beard with grey in it and worried eyebrows; an embroidered linen shirt with rolled sleeves dusted with flour, a long flour-stained apron, a woven red belt, a felt cap; he holds a long wooden bread peel with a cold pale loaf on it. Tired and anxious but warm-hearted. Single isolated full-body character, three-quarter view from slightly above, facing RIGHT, whole body inside the frame with generous margin, vertical 1024x1536, transparent background, no ground, no cast shadow, no text.
```

**`portrait_tikhon.png`** — портрет Тихона: просит о помощи (прикрепить готовый `npc_tikhon`)

```text
The same baker as in the attached image: pleading and worried, eyebrows raised, holding his cap to his chest. Bust portrait from chest up, three-quarter view, looking slightly to the right, expressive face, soft warm light, transparent background, square 1024x1024, no text.
```

**`portrait_tikhon_happy.png`** — портрет Тихона: печь горит (прикрепить готовый `npc_tikhon`)

```text
The same baker as in the attached image: beaming with joy, laughing, warm orange oven light on his face, a fresh golden loaf in his hands. Bust portrait from chest up, three-quarter view, looking slightly to the right, expressive face, soft warm light, transparent background, square 1024x1024, no text.
```

**`npc_mitya.png`** — мальчишка Митя

```text
Mitya, a village boy of about nine: tousled straw-blond hair sticking out from under a too-big felt cap, freckles, a soot smudge on his nose, a patched linen shirt and trousers tucked into small bast shoes, a slingshot sticking out of his belt and a bagel on a string around his neck; a sly cheeky grin, hands behind his back as if hiding something. Single isolated full-body character, three-quarter view from slightly above, facing RIGHT, whole body inside the frame with generous margin, vertical 1024x1536, transparent background, no ground, no cast shadow, no text.
```

**`portrait_mitya.png`** — портрет Мити: «не я!» (прикрепить готовый `npc_mitya`; он же — карточка подозреваемого)

```text
The same boy as in the attached image: an innocent wide-eyed 'it wasn't me' look with a barely hidden grin, soot on his nose. Bust portrait from chest up, three-quarter view, looking slightly to the right, expressive face, soft warm light, transparent background, square 1024x1024, no text.
```

### Чат 3. Матушка-Терновница (страж Поляны 1)

Стиль монстров (первое сообщение; прикрепить `ref_00_keyart` и `enemy_briar_idle` из `art/inbox/p1/`):

```text
For every image in this chat use exactly this art style.
Hand-painted 2D fantasy game art in a rich painterly semi-realistic style, like a premium illustrated fantasy RPG; visible soft brushwork; detailed textures; warm golden light from the upper left and a gentle rim light separating the creature from the background.
The creatures are fairytale nightmares of an enchanted sleep: mysterious and a little eerie but never gory or ugly.
Every creature must look ALIVE and full of character, not like a carving or a statue: expressive glowing eyes and a readable face, a dynamic pose with weight shift as if caught mid-motion, soft flowing details that suggest movement.
Every creature faces LEFT, three-quarter side view from slightly above, the whole body inside the frame with generous margin, transparent background, no ground, no cast shadow, no other objects.
The attached bramble creature shows the target quality and style.
NOT chibi, NOT anime, NOT cartoon with thick outlines, NOT 3D render, NOT photo. No text.
Reply only with the image. Keep this style identical for every following request.
```

**`guardian_thornmother_idle.png`** — покой

```text
Mother Thornmother, the guardian of the Thorn Thicket: a tall matronly figure woven from living dark-plum bramble vines, about one and a half times taller than a person; a long skirt of tangled thorny stems that trails into roots, a hooded head of thorns framing a calm cold face of pale bark with glowing lilac eyes, a crown of frosted wild-rose buds, long thorny arms. In her cupped thorny hands she holds a small glowing warm-orange ember, the stolen fire of the baker's oven, like a treasure. Majestic and eerie, a fairytale villain, not gory. Facing LEFT, three-quarter side view from slightly above, the whole body inside the frame with generous margin, square 1024x1024, transparent background, no ground, no cast shadow, no other objects, no text.
```

**`guardian_thornmother_attack.png`** — удар (прикрепить готовую `_idle`)

```text
The same creature from the attached image, same size and colours: lashing one long thorny arm forward to the left like a whip, thorns and frosted petals flying, the ember pressed close to her chest with the other hand, eyes flaring. Facing LEFT, three-quarter side view from slightly above, the whole body inside the frame with generous margin, square 1024x1024, transparent background, no ground, no cast shadow, no other objects, no text.
```

**`guardian_thornmother_hit.png`** — «ранен» (прикрепить готовую `_idle`)

```text
The same creature from the attached image, recoiling from a magic hit: leaning back, eyes squeezed shut, a small burst of light sparks on her chest, but new green shoots already curling over the wound as she heals. Same size, same colours. Facing LEFT, three-quarter side view from slightly above, the whole body inside the frame with generous margin, square 1024x1024, transparent background, no ground, no cast shadow, no other objects, no text.
```

**`guardian_thornmother_icon.png`** — иконка (прикрепить готовую `_idle`)

```text
The same creature from the attached image, head and shoulders, cold glowing lilac eyes under the thorny hood, the ember glowing below her face, three-quarter view, soft warm light, transparent background, square 1024x1024, no text.
```

