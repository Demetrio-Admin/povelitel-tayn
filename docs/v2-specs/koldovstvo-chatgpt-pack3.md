# ТЗ для ChatGPT: поляны (пакет 3) и монстры боя (пакет 2)

Готовые сообщения для ChatGPT. Копировать блоки целиком, по одному запросу за раз. Заменяет промпты разделов 8.1–8.3 и 7.2 арт-ТЗ v3.0.

**Как работать**

1. Для полян — новый чат. Первым сообщением отправить блок «Стиль полян» и прикрепить `ref_00_keyart`. Картинка нужна только как образец манеры: свет в стиле заказан светлее.
2. Дальше — по одному запросу из таблиц. Карты полян — вертикальные 1024×1536, предметы и иконки — квадрат 1024×1024 с прозрачным фоном.
3. Файл сохранить под именем из таблицы и загрузить в `art/inbox/p3/`.
4. Схемы не нужны: поляну и тропу ChatGPT рисует сам. Узлы, сундуки, стражей и улики я расставлю по готовой картине на её открытые места.
5. Монстров делать в отдельном чате (блок «Стиль монстров»), загружать в `art/inbox/p2/`. Сначала поза покоя. Для позы удара и позы «ранен» прикрепить уже готовую позу покоя этого монстра.

Если картина не нравится, попросить: `Same image, but brighter and more magical` или `Same composition, redraw the path more natural and beautiful`.

---

## 1. Стиль полян (первое сообщение, + `ref_00_keyart`)

```text
For every image in this chat use exactly this art style.
Hand-painted 2D fantasy game art in a rich painterly semi-realistic style, like a premium illustrated fantasy RPG; visible soft brushwork; detailed grass, moss, bark, leaves, flowers, stone and water.
Light: bright, airy and magical — warm golden sunlight streaming through the canopy in soft beams, luminous dappled light on the grass, gentle pastel haze, glowing flowers, floating golden sparkles and fireflies. Shadows are soft teal and lilac, never black.
Palette: fresh emerald and spring-green grass, golden amber, rose and coral autumn leaves, soft turquoise, lilac, warm cream stone; small magic accents of gold, ice-blue and violet.
Mood: an enchanted, cheerful, cozy fairytale forest you want to explore, for children and adults alike. Never dark, gloomy, grim or horror.
NOT chibi, NOT anime, NOT cartoon with thick outlines, NOT 3D render, NOT photo. No text, letters, numbers, watermark, UI or frame.
The attached image is a reference for the brushwork and level of detail only; make the light much brighter and more magical than in it.
Reply only with the image. Keep this style identical for every following request.
```

## 2. Карты полян (1024×1536)

Каждый запрос уже содержит правила карты, вставлять целиком.

**`bg_glade_1.png` — Светлячковая опушка**

```text
Vertical 1024x1536 image: a WHOLE forest glade as one game level, seen from high above at a steep three-quarter top-down angle like a classic top-down RPG map (parallel projection, no perspective corridor, no horizon, no sky). Big trees only as a frame along the left, right and top edges; everything inside is open walkable ground. Leave five or six flat open patches of grass or earth, each about the size of a small cart, spread around the glade with nothing on them — characters and objects will be placed there later. Fill the rest with small painted details: flowers, clover, leaves, pebbles, moss. No characters, no animals, no text.
The glade: "Firefly Edge", sunny and golden. A beautiful natural sandy path enters at the bottom centre, winds up through a wide round sunny clearing in the middle and leaves at the top right. On the left middle, a ring of old mossy rune stones with softly glowing golden runes and an open grassy centre. In the upper left, a cosy nook of mossy rocks with warm steam rising behind them and an open patch in front of the rocks. On the right, a meadow of glowing wildflowers with fireflies. Small lanterns on wooden posts along the path. Golden birches and amber maples framing the edges.
```

**`bg_glade_2.png` — Грибная тропа**

```text
Vertical 1024x1536 image: a WHOLE forest glade as one game level, seen from high above at a steep three-quarter top-down angle like a classic top-down RPG map (parallel projection, no perspective corridor, no horizon, no sky). Big trees only as a frame along the left, right and top edges; everything inside is open walkable ground. Leave five or six flat open patches of grass or earth, each about the size of a small cart, spread around the glade with nothing on them — characters and objects will be placed there later. Fill the rest with small painted details: ferns, leaves, pebbles, moss, tiny mushrooms. No characters, no animals, no text.
The glade: "Mushroom Trail", sun-dappled and mossy. A soft winding path from the bottom centre to the top left, with a wide open clearing in the middle. Giant glowing turquoise-and-amber mushrooms along both sides of the path, a fallen mossy log. Tall old pines with dripping glowing golden amber resin on the right edge. In the upper right, a short hedge of dark thorny brambles with an open gap in its middle and a small cosy nook behind it. Green-gold sunbeams through the canopy.
```

**`bg_glade_3.png` — Зеркальный пруд**

```text
Vertical 1024x1536 image: a WHOLE forest glade as one game level, seen from high above at a steep three-quarter top-down angle like a classic top-down RPG map (parallel projection, no perspective corridor, no horizon, no sky). Big trees only as a frame along the left, right and top edges; everything inside is open walkable ground. Leave five or six flat open patches of grass or earth, each about the size of a small cart, spread around the glade with nothing on them — characters and objects will be placed there later. Fill the rest with small painted details: flowers, clover, pebbles, moss. No characters, no animals, no text.
The glade: "Mirror Pond", bright silver-blue morning. A large calm oval pond in the centre, mirror-clear water reflecting a bright sky with soft clouds, water lilies and silver reeds along the banks. The path enters at the bottom, splits and goes around both sides of the pond, joins in an open clearing above the pond and leaves at the top centre. Pale glowing moon crystals on mossy rocks on the left, a graceful weeping willow on the right, light morning mist over the water.
```

**`bg_glade_4_dusk.png` — Старая мельница, закат (до выбора игрока)**

```text
Vertical 1024x1536 image: a WHOLE glade as one game level, seen from high above at a steep three-quarter top-down angle like a classic top-down RPG map (parallel projection, no perspective corridor, no horizon, no sky). Big trees only as a frame along the left, right and top edges; everything inside is open walkable ground. Leave four or five flat open patches of grass or earth, each about the size of a small cart, with nothing on them. No characters, no animals, no text.
The glade: "The Old Mill" at sunset. A large old timber-and-stone watermill at the top centre with a huge still water wheel on a millstream to its right; dark windows, flour sacks and broken crates beside the mill. A wide open stone millyard in the middle — keep it completely empty, a big fight happens there. A straight cobbled path from the bottom centre to the millyard. Withered flower beds on both sides, golden pollen drifting in the air. Warm late-sunset light with long shadows and a slightly eerie, greedy mood, but still a fairytale and not dark.
```

**`bg_glade_4_bright.png` — Мельница после изгнания** (прикрепить готовую `bg_glade_4_dusk`)

```text
Exactly the same image and composition, but transformed: bright warm golden morning light, the water wheel turning, windows lit warmly, flowers in full bloom, a clean millyard, villagers' festive ribbons on the mill. Change only the light and mood details.
```

**`bg_glade_4_pact.png` — Мельница после уговора** (прикрепить готовую `bg_glade_4_dusk`)

```text
Exactly the same image and composition, but transformed: a calm magical moonlit night with a soft lilac-silver glow, the wheel turning slowly, glowing midnight-blue moonflowers growing around the millyard, a gentle friendly spirit light in the mill window. Change only the light and mood details.
```

**`bg_world_map.png` — Карта Лунного края**

```text
Vertical 1024x1536 illustrated fantasy parchment map of the Moon Land seen from above: the witch's cottage at the bottom, a winding road through four forest glades — a firefly clearing, a mushroom trail, a mirror pond, an old watermill — then a tall Tower of Trials and a dueling arena; in thick magical fog at the top: a witch town, a glass grove, a cloud tower. Painted ink-and-watercolour map style, bright and inviting, decorative compass and crescent ornaments. NO text, NO labels.
```

## 3. Деревья и предметы полян (1024×1024, прозрачный фон)

В конце каждого запроса из таблицы дописать:

```text
Single isolated object seen from a high three-quarter top-down RPG camera, base at the bottom, the whole object inside the frame with margin, transparent background, no ground, no cast shadow.
```

| Файл | Запрос |
| --- | --- |
| `prop_tree_autumn_1.png` | `A tall old oak with glowing golden-amber leaves, a mossy trunk and sunlight in the crown.` |
| `prop_tree_autumn_2.png` | `A tall maple with coral, rose and amber leaves and a slender mossy trunk.` |
| `prop_tree_dark_1.png` | `A tall fresh emerald spruce with a mossy trunk and soft silver lichen.` |
| `prop_tree_dark_2.png` | `A tall graceful old pine with a twisted trunk and drops of glowing golden resin.` |
| `prop_hot_spring.png` | `A small steaming hot spring in a ring of mossy stones, bubbling water with a warm orange glow, thick soft steam.` |
| `prop_frozen_spring.png` | Прикрепить `prop_hot_spring`: `The same spring completely frozen into pale blue ice with sparkling frost crystals, the same stones.` |
| `prop_chest_closed.png` | `A small old oak chest with iron bands, a crescent-shaped lock and moss on the lid.` |
| `prop_chest_open.png` | Прикрепить `prop_chest_closed`: `The same chest open, warm golden glow and coins inside.` |
| `prop_baker_hearth.png` | `A small round stone outdoor bread oven, cold and dark, soot marks.` |
| `prop_baker_hearth_lit.png` | Прикрепить `prop_baker_hearth`: `The same oven with a cheerful fire glowing inside and a curl of smoke.` |
| `node_lunar_herb.png` | `A clump of silvery-green moon herb with tiny glowing pale-blue flowers growing from moss.` |
| `node_rune_dust.png` | `A small mossy standing stone with glowing golden runes, sparkling rune dust drifting from it.` |
| `node_glow_mushroom.png` | `A cluster of glowing turquoise-and-amber mushrooms on a mossy root.` |
| `node_amber_resin.png` | `A section of an old pine trunk with thick glowing golden amber resin dripping.` |
| `node_silver_dew.png` | `Silver reeds with large shining dew drops catching the light.` |
| `node_lunar_shard.png` | `A pale violet-white crystal cluster growing from a mossy rock, soft inner moonlight.` |
| `node_mill_pollen.png` | `A patch of white mill flowers releasing clouds of golden pollen.` |
| `node_night_bloom.png` | `A rare midnight-blue moonflower with glowing silver-violet petals and floating stardust.` |

## 4. Иконки ресурсов (1024×1024, прозрачный фон)

В конце каждого запроса дописать:

```text
Single centered icon object, slightly from above, bold clear silhouette readable at 48 pixels, soft inner glow, transparent background, no frame, no text.
```

| Файл | Запрос |
| --- | --- |
| `icon_res_glow_mushroom.png` | `One glowing turquoise-and-amber mushroom.` |
| `icon_res_amber_resin.png` | `A large drop of glowing golden amber resin.` |
| `icon_res_silver_dew.png` | `A shining silver dew drop on a small green leaf.` |
| `icon_res_lunar_shard.png` | `A pale violet-white moon crystal shard.` |
| `icon_res_mill_pollen.png` | `A pinch of glowing golden pollen on a white petal.` |
| `icon_res_night_bloom.png` | `A midnight-blue moonflower with glowing silver-violet petals.` |

---

## 5. Стиль монстров (новый чат, первое сообщение, + `ref_00_keyart` и готовый `enemy_briar_idle`)

```text
For every image in this chat use exactly this art style.
Hand-painted 2D fantasy game art in a rich painterly semi-realistic style, like a premium illustrated fantasy RPG; visible soft brushwork; detailed textures; warm golden light from the upper left and a gentle rim light separating the creature from the background.
The creatures are fairytale forest monsters: mysterious and a little spooky but never scary, gory or ugly — liked by a 10-year-old and a 60-year-old alike.
Every creature must look ALIVE and full of character, not like a carving or a statue: expressive glowing eyes and a readable face, a dynamic pose with weight shift as if caught mid-motion, soft flowing details (moss, cloth, flame, leaves) that suggest movement.
Every creature faces LEFT, three-quarter side view from slightly above, the whole body inside the frame with generous margin, transparent background, no ground, no cast shadow, no other objects.
The attached bramble creature shows the target quality and style.
NOT chibi, NOT anime, NOT cartoon with thick outlines, NOT 3D render, NOT photo. No text.
Reply only with the image. Keep this style identical for every following request.
```

## 6. Монстры (позы покоя, удара и «ранен»)

Порядок для каждого монстра:
1. поза покоя `_idle`;
2. поза удара `_attack` (у Мельника — `_telegraph`) с прикреплённой `_idle`;
3. поза «ранен» `_hit` с прикреплённой `_idle`;
4. иконка `_icon` с прикреплённой `_idle`.

Позы одного монстра должны совпадать по росту и одежде.

| Монстр | `_idle` | `_attack` / `_telegraph` |
| --- | --- | --- |
| `enemy_stump` — Лесной пень-громила | `A grumpy hulking old tree stump come alive, with a big expressive face in the bark — bushy moss eyebrows, glowing amber eyes, a wide grumbling mouth — thick root legs, strong branch arms, a little crown of mushrooms and an empty bird nest, ivy and moss. It moves like a heavy living creature with muscles and weight, not a carving. Standing ready, leaning forward.` | `The same creature from the attached image, raising both branch arms high, about to smash down, mouth open in a roar, leaves flying.` |
| `enemy_wisp` — Болотный огонёк | `A playful floating will-o'-the-wisp spirit inside an old rusty iron lantern-cage hanging from a short chain, a bright teal-green ghost flame body with wispy trailing hands, a mischievous grinning face in the flame, sparks drifting around.` | `The same creature from the attached image, flaring brightly, ghostly flame hands reaching forward, the lantern swinging, a ring of teal light around it.` |
| `enemy_golem` — Мельничный голем | `A heavy guardian golem made of round grey millstones and river rocks held together by glowing amber runes and iron bands, white flour dust on its shoulders, small flour sacks tied to its belt, big glowing eyes in a stone face. Standing ready, fists clenched.` | `The same creature from the attached image, swinging a huge stone fist forward, a burst of white flour flying.` |
| `boss_miller` — Жадный Мельник (босс, в 1,5 раза выше героя) | `The Greedy Miller: a towering ghostly spirit of a greedy miller — a gaunt grey-skinned man in a flour-dusted apron and tattered long coat, with brass gears and sackcloth patches on his body, one arm ending in a huge millstone on a chain, gold coins spilling from torn flour sacks on his belt, hungry glowing amber eyes and a greedy grin. A living ghost of a man, not a tree and not made of wood.` | `_telegraph`: `The same creature from the attached image, raising the giant millstone overhead ready to slam, red glowing runes igniting on the stone, flour swirling around.` |

Поза «ранен» (`enemy_stump_hit.png`, `enemy_wisp_hit.png`, `enemy_golem_hit.png`, `boss_miller_hit.png`; для куста-воришки `enemy_briar_hit.png` — с прикреплённым `enemy_briar_idle`, файл в `art/inbox/p1/`):

```text
The same creature from the attached image, recoiling from a magic hit: leaning back, eyes squeezed shut, a small burst of light sparks on its chest. Same size, same outfit, facing LEFT.
```

Иконка (`enemy_stump_icon.png`, `enemy_wisp_icon.png`, `enemy_golem_icon.png`, `boss_miller_icon.png`):

```text
The same creature from the attached image, head and shoulders, characteristic expression, three-quarter view, soft warm light, transparent background, square.
```

**Что делает игра:** в бою монстр дышит, вздрагивает от попаданий, делает выпад на удар. Позы `_attack` и `_hit` включаются на полсекунды. Поэтому трёх картинок на монстра хватает: покадровая анимация не нужна.
