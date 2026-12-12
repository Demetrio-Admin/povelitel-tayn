/**
 * Живопись Заречья. Меняется только вид: сетка пути, размеры преград и доступность
 * предметов по-прежнему задаются картой. В редактор и другие локации слой не попадает.
 */
import { CH1_AREAS, areaAt } from '../config/chapter1.plan.js';
import { DEPTH } from '../config/game.config.js';
import { mulberry32 } from './geometry.js';

// Все подложки маленькие, переиспользуются при возвращении домой. Никаких холстов размером с карту.
function paint(scene, key, size, draw) {
  if (!scene.textures.exists(key)) {
    const tex = scene.textures.createCanvas(key, size, size);
    draw(tex.getContext(), size);
    tex.refresh();
  }
  return key;
}

function pool(ctx, x, y, radius, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, color);
  g.addColorStop(1, color.slice(0, 7) + '00');
  ctx.fillStyle = g;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

/** Травяной мох и опад вместо крупного повтора травинок с контурами. */
export function mossTile(scene) {
  if (!scene.textures.exists('city_walk_lawn')) return 'grass_ground_01';
  return paint(scene, 'ch1-moss', 512, (ctx, n) => {
    ctx.drawImage(scene.textures.get('city_walk_lawn').getSourceImage(), 0, 0, n, n);
    ctx.fillStyle = '#112c30a0';
    ctx.fillRect(0, 0, n, n);
    const rand = mulberry32(905);
    for (let i = 0; i < 80; i++) {
      const x = rand() * n, y = rand() * n;
      const r = 30 + rand() * 110;
      const color = ['#14233858', '#142d2750', '#9c92382d', '#a8cf8230'][i % 4];
      // У края пятно продолжается на следующей плитке.
      for (const dx of [0, x < n / 2 ? n : -n]) for (const dy of [0, y < n / 2 ? n : -n])
        pool(ctx, x + dx, y + dy, r, color);
    }
    for (let i = 0; i < 230; i++) {
      ctx.fillStyle = ['#dd9b5366', '#92a64663', '#b6b9544a', '#23342880'][i % 4];
      ctx.beginPath();
      ctx.ellipse(5 + rand() * (n - 10), 5 + rand() * (n - 10), 1 + rand() * 4, .6 + rand() * 1.6, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

// Опушка — светлячки, Грибная тропа — сиреневые споры, пруд — бирюза, мельница — медь.
const LIGHT = {
  glade_1: ['#587ccdb0', '#ffe48e93'],
  glade_2: ['#6b508fd8', '#ffa55f85'],
  glade_3: ['#288ba5b8', '#bcfdfc91'],
  glade_4: ['#604251b8', '#ffbc698e'],
};

const TREE = {
  tree_autumn_01: 'prop_tree_autumn_1', tree_autumn_02: 'prop_tree_autumn_2',
  tree_dark_01: 'prop_tree_dark_1', tree_dark_02: 'prop_tree_dark_2', birch_01: 'prop_tree_autumn_2',
};
const PROPS = { crate_01: 'city_crate', barrel_01: 'city_barrel', rock_medium_01: 'prop_boulder_moss' };

function plant(img, key, height) {
  img.setTexture(key);
  img.setScale(height / img.height);
}

/** Тени рощиц растекаются по земле. Прямоугольник коллизии больше не нарисован под стволами. */
export function canopyShadow(scene, c) {
  const key = paint(scene, 'ch1-canopy', 128, (ctx) => pool(ctx, 64, 64, 64, '#081821e6'));
  return scene.add.image(c.x + c.w / 2, c.y + c.h / 2, key)
    .setDisplaySize(c.w * 1.4 + 135, c.h * 1.4 + 115).setDepth(DEPTH.path - .4);
}

export function paintChapter(scene, game) {
  const awake = (glade) => game.data.worldState.awakenedGlades.includes(glade);
  const frost = new Map();
  const remember = (glade, part) => {
    if (!frost.has(glade)) frost.set(glade, []);
    frost.get(glade).push(part);
  };
  // Привязка к основанию ствола из плана, а не к краям произвольной PNG.
  for (const { p, img } of scene.propViews.values()) {
    const key = TREE[p.k] || PROPS[p.k];
    if (!key || !scene.textures.exists(key)) continue;
    const h = img.displayHeight;
    const glade = areaAt(p.x, p.y)?.glade;
    const frozen = glade && !awake(glade) && key.startsWith('prop_tree_autumn') && scene.textures.exists(key + '_frost');
    plant(img, frozen ? key + '_frost' : key, h);
    if (frozen) remember(glade, { img, key, h });
  }
  const verge = (x, y, w, h, opacity) => {
    if (scene.textures.exists('city_archive_garden_ground'))
      scene.add.image(x, y, 'city_archive_garden_ground').setDisplaySize(w, h).setAlpha(opacity).setDepth(DEPTH.ground + .2);
  };
  // Ни одна клумба не лежит поверх тропы, предмета, круга противника или героя.
  for (const [x, y, w, h] of [[730, 4400, 870, 540], [985, 4785, 800, 360], [1405, 4350, 760, 420],
    [2130, 4460, 690, 415], [2580, 4565, 840, 500], [2290, 5090, 960, 520], [3040, 5000, 850, 600]])
    verge(x, y, w, h, .83);

  const rand = mulberry32(144);
  for (const a of Object.values(CH1_AREAS)) {
    const [night, day] = LIGHT[a.glade];
    const x = a.x + a.w / 2, y = a.y + a.h / 2;
    for (let i = 0; i < 5; i++)
      verge(a.x + a.w * (.09 + .82 * rand()), a.y + a.h * (.07 + .86 * rand()), 490 + 380 * rand(), 380 + 175 * rand(), .78);
    const wash = (type, color) => {
      const key = paint(scene, 'ch1-' + a.glade + type, 192, ctx => pool(ctx, 96, 96, 96, color));
      return scene.add.image(x, y, key).setDisplaySize(a.w * 1.7, a.h * 1.7).setDepth(DEPTH.path + .25);
    };
    const dawn = wash('-sun', day);
    if (!awake(a.glade)) {
      dawn.setAlpha(.12);
      remember(a.glade, { img: wash('-sleep', night), dawn });
    }
  }
  // Расстояние и задержка те же, что у таяния инея в gladeAwakeWave. Вдали работу не копим.
  return (glade, heart) => {
    for (const { img, key, h, dawn } of frost.get(glade) || []) {
      const d = Math.hypot(img.x - (heart?.x ?? scene.player.x), img.y - (heart?.baseY ?? scene.player.y));
      const delay = Math.min(2600, d * 1.6);
      if (key) scene.time.delayedCall(delay, () => { if (img.active) plant(img, key, h); });
      else {
        scene.tweens.add({ targets: img, alpha: 0, delay, duration: 950, onComplete: () => img.destroy() });
        scene.tweens.add({ targets: dawn, alpha: 1, delay, duration: 1450 });
      }
    }
    frost.delete(glade);
  };
}
