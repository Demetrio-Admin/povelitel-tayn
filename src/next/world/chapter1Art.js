/**
 * Живопись Заречья. Меняется только вид: сетка пути, размеры преград и доступность
 * предметов по-прежнему задаются картой. В редактор и другие локации слой не попадает.
 */
import { CH1_AREAS, areaAt } from '../config/chapter1.plan.js';
import { DEPTH } from '../config/game.config.js';
import { catmullRom, mulberry32 } from './geometry.js';
import { EMBER_ROAD, EMBER_STREAM } from '../config/emberTrail.js';
import { ovenState } from '../config/prologue.js';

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
  glade_1: ['#7698ce78', '#ffd58b68'],
  glade_2: ['#8b70a795', '#d2ad7868'],
  glade_3: ['#4e8d9f82', '#9cddd468'],
  glade_4: ['#725b7978', '#e4af7468'],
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
    let key = TREE[p.k] || PROPS[p.k];
    if (!key || !scene.textures.exists(key)) continue;
    const h = img.displayHeight;
    const glade = areaAt(p.x, p.y)?.glade;
    const isTree = !!TREE[p.k];
    const mix = (Math.abs(Math.floor(p.x / 47) * 31 + Math.floor(p.y / 43) * 17) % 7);
    // Avoid a wall of candy-red foliage everywhere. Mossy evergreens dominate the sheltered yard,
    // and ordinary trees have no heart symbols. Sleeping glades visibly carry real hoarfrost.
    if (isTree && scene.textures.exists('ch1_spruce_awake') && (key.startsWith('prop_tree_dark') || mix < (glade ? 3 : 5)))
      key = 'ch1_spruce_awake';
    const frostKey = key === 'ch1_spruce_awake' ? 'ch1_spruce_frost' : key + '_frost';
    const frozen = glade && !awake(glade) && isTree && scene.textures.exists(frostKey);
    plant(img, frozen ? frostKey : key, h);
    if (isTree && !glade && key.startsWith('prop_tree_autumn')) img.setTint(0xd0dac0);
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

  // Дома подгружаются фоном. Мягкая тень и пятно света привязаны к порогу
  // из итоговой карты, даже если фасад сдвинут в редакторе.
  const foundation = paint(scene, 'ch1-footer', 128, ctx => pool(ctx, 64, 64, 64, '#130d1bf0'));
  const porch = paint(scene, 'ch1-porch', 128, ctx => pool(ctx, 64, 64, 64, '#ffb34e6b'));
  for (const p of scene.map.props) {
    if (!p.id.startsWith('ch1_house_')) continue;
    scene.add.image(p.x, p.y - 6, foundation).setDisplaySize(p.w * 1.47, 105).setDepth(DEPTH.path + .31);
    scene.add.image(p.x, p.y + 11, porch).setDisplaySize(174, 133).setDepth(DEPTH.path + .32);
  }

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
  paintEmberTrail(scene, game);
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

// Обгоревшая земля с бороздками от шипов. Не значок и не стрелка:
// ширина, расположение и тлеющие края у каждого отпечатка чуть разные.
function sootPrint(ctx, seed) {
  const rand = mulberry32(316 + seed * 17);
  for (let i = 0; i < 6; i++)
    pool(ctx, 32 + rand() * 32, 31 + rand() * 34, 20 + rand() * 14, '#2214207d');
  for (let i = 0; i < 64; i++) {
    ctx.fillStyle = i % 8 ? '#160e1ac6' : '#dc712bbc';
    const r = 43 * rand(), a = 2 * Math.PI * rand();
    ctx.fillRect(48 + Math.cos(a) * r, 48 + Math.sin(a) * r, 1 + rand() * 5, 1 + rand() * 6);
  }
  for (const i of [-1, 0, 1]) {
    const tip = 19 + rand() * 19;
    ctx.save();
    ctx.translate(48 + 14 * i, 41 + 13 * Math.abs(i) + rand() * 4);
    ctx.rotate(.19 * i + .18 * rand());
    ctx.beginPath();
    ctx.moveTo(2, -tip);
    ctx.lineTo(-7, 3);
    ctx.lineTo(-4, 17);
    ctx.lineTo(3, 10);
    ctx.closePath();
    ctx.fillStyle = '#211417'; ctx.fill();
    pool(ctx, -2, -4, 13, '#ff631aba');
    ctx.beginPath();
    ctx.moveTo(1, -tip + 4);
    ctx.lineTo(-4, -2);
    ctx.lineTo(0, 6);
    ctx.strokeStyle = i === 0 ? '#ffc06a' : '#ec6f28';
    ctx.lineWidth = 2 + rand() * 2; ctx.stroke();
    ctx.restore();
  }
  for (let i = 0; i < 4; i++) {
    const x = 16 + rand() * 57, y = 18 + rand() * 61;
    pool(ctx, x, y, 10, '#ff6817e2');
    ctx.fillStyle = '#ffcb79'; ctx.fillRect(x, y, 3, 4);
  }
}

function paintEmberTrail(scene, game) {
  const won = () => game.data.worldState.defeatedGuards?.glade_1?.guard_1 || game.data.worldState.masteredGlades?.includes('glade_1');
  const rand = mulberry32(997);
  const tracks = [];
  const light = (x, y, w, h, color, alpha, depth = DEPTH.path + .7) =>
    scene.add.image(x, y, 'fx_glow').setTint(color).setBlendMode('ADD').setAlpha(alpha).setDisplaySize(w, h).setDepth(depth);
  // Единственный тёплый след не сворачивает к побочным встречам.
  if (!won()) {
    const prints = [0, 1, 2].map(n => paint(scene, 'ch1-thorn-print-' + n, 96, ctx => sootPrint(ctx, n)));
    const curve = catmullRom(EMBER_ROAD, 16);
    let distance = 0;
    for (let i = 1; i < curve.length; i++) {
      const [x, y] = curve[i], dx = x - curve[i - 1][0], dy = y - curve[i - 1][1];
      distance += Math.hypot(dx, dy);
      if (y > 3990 || y < 740 || distance < 163 || Math.abs(y - 3620) < 95 || Math.abs(y - 912) < 95) continue;
      const step = x + (tracks.length % 4 ? 1 : -1) * (8 + rand() * 16);
      const mark = scene.add.image(step, y, prints[tracks.length % 3]).setRotation(Math.atan2(dx, -dy) + rand() * .4 - .2)
        .setScale(.57 + rand() * .18).setDepth(DEPTH.path + .6);
      const glow = light(step, y - 4, 67, 63, 0xff7817, .07);
      scene.tweens.add({ targets: glow, alpha: .35, delay: (tracks.length % 5) * 280, yoyo: true, repeat: -1, duration: 870, ease: 'Sine.easeInOut' });
      tracks.push(mark, glow);
      distance = -rand() * 75;
    }
    // Уголёк в плетении терний: тот же рисунок, который затем летит в печь.
    const [x, y] = EMBER_ROAD.at(-1), d = DEPTH.mainBase + y + 1;
    const glow = light(x, y - 93, 177, 175, 0xff7623, .71, d);
    const coal = scene.add.image(x, y - 93, 'icon_item_baker_ember').setDisplaySize(50, 50).setDepth(d + 1);
    tracks.push(glow, coal);
    scene.tweens.add({ targets: [glow, coal], y: y - 101, duration: 1240, ease: 'Sine.easeInOut', yoyo: true, repeat: -1 });
  }
  // Блики идут вниз по струе.
  const stream = catmullRom(EMBER_STREAM);
  for (let i = 7; i < stream.length - 4; i += 9) {
    const [x, y] = stream[i], [tx, ty] = stream[i + 3];
    const ripple = light(x, y, 26 + rand() * 26, 6, 0x9fe8ff, .1);
    scene.tweens.add({ targets: ripple, x: tx, y: ty, alpha: .91, duration: 1700, delay: rand() * 1400, repeat: -1, ease: 'Sine.easeInOut' });
  }
  const bakery = bakerHouse(scene, game);
  const sync = () => {
    if (tracks.length && won()) {
      for (const o of tracks) { scene.tweens.killTweensOf(o); o.destroy(); }
      tracks.length = 0;
    }
    bakery();
  };
  sync();
  scene.refreshEmberArt = sync;   // в том числе после прихода дальнего пакета
  const off = game.subscribe(sync);
  scene.events.once('shutdown', () => { off(); scene.refreshEmberArt = null; });
}

/** У Тихона меняется весь двор, даже если вернуться позже из другой локации. */
function bakerHouse(scene, game) {
  let lit;
  return () => {
    const view = scene.propViews.get('ch1_house_bakery');
    if (!view || !scene.textures.exists('world_house_bakery_frost')) return;
    const hot = ovenState(game) === 'lit';
    if (hot === lit) return;
    const { p, img } = view;
    const first = lit === false && hot;
    lit = hot;
    const show = () => {
      img.setTexture(hot ? p.k : 'world_house_bakery_frost').setDisplaySize(p.w, p.h);
      if (!hot) return;
      const x = p.x + p.w * .315, y = p.y - p.h * .96;
      const smoke = paint(scene, 'ch1-smoke', 64, ctx => pool(ctx, 32, 32, 32, '#eee9d9a1'));
      scene.add.particles(x, y, smoke, {
        speedX: { min: -32, max: -14 }, speedY: { min: -54, max: -42 }, frequency: 280, lifespan: 2850,
        scale: { start: .33, end: 1.4 }, alpha: { start: .74, end: 0 }, maxAliveParticles: 12,
      }).setDepth(img.depth + .1);
      for (const [dx, dy] of [[-89, -65], [87, -72], [3, -148]]) {
        const lamp = scene.add.image(p.x + dx, p.y + dy, 'fx_glow').setTint(0xffac41).setDisplaySize(108, 108)
          .setBlendMode('ADD').setDepth(img.depth + .2).setAlpha(.28);
        scene.tweens.add({ targets: lamp, alpha: .63, duration: 920 + dy, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
      if (first) {
        const moth = scene.add.image(p.x + 147, p.y + 35, 'enemy_dream_moth_idle').setDisplaySize(42, 42).setDepth(DEPTH.fx);
        scene.tweens.add({ targets: moth, scaleY: moth.scaleY * .48, duration: 127, yoyo: true, repeat: 12 });
        scene.tweens.add({ targets: moth, x: p.x - 170, y: p.y - 245, ease: 'Sine.easeInOut', duration: 2840,
          onComplete: () => scene.tweens.add({ targets: moth, alpha: 0, duration: 460, onComplete: () => moth.destroy() }) });
      }
    };
    // Сначала уголёк из руки долетает до дверцы.
    if (first) scene.time.delayedCall(705, show); else show();
  };
}
