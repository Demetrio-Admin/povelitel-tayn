/** Хижина открыта со стороны игрока. Стены совпадают с коллизиями зоны A, проход 860…940 свободен. */
import { DEPTH } from '../config/game.config.js';
import { PORCH } from '../config/prologue.js';

// Небольшие текстуры создаются один раз и переживают смену сцен, как остальные текстуры Phaser.
function paint(scene, key, w, h, draw) {
  if (scene.textures.exists(key)) return;
  const texture = scene.textures.createCanvas(key, w * 2, h * 2);
  const c = texture.getContext();
  c.save();
  c.scale(2, 2);
  draw(c);
  c.restore();
  texture.refresh();
}

function radial(c, x, y, r, color) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'transparent');
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

function hut(c, wall) {
  const rect = (x, y, w, h, color) => { c.fillStyle = color; c.fillRect(x, y, w, h); };
  const beam = (x, y, w, h) => {
    const grad = c.createLinearGradient(x, y, x + (h > w ? w : 0), y + (h > w ? 0 : h));
    ['#251929', '#be8059', '#8e4d32', '#5c3229', '#2d1d23'].forEach((v, i) => grad.addColorStop([0, .13, .33, .77, 1][i], v));
    rect(x, y, w, h, grad);
    c.strokeStyle = '#281727';
    c.lineWidth = 2;
    c.strokeRect(x, y, w, h);
  };
  // Откосы и тёплые окна по обе стороны от двери.
  for (const x of [10, 308]) {
    // Левая половина со связками трав, правая с посудой. Балки и свободный проём остались на местах.
    if (wall) {
      const sx = x === 10 ? 0 : .61;
      c.drawImage(wall, wall.width * sx, 0, wall.width * .39, wall.height, x, 0, 222, 150);
    } else for (let j = 0; j < 7; j++) beam(x, 39 + j * 15, 222, 15);
    // Ряды лиловой черепицы с инеем вдоль карниза.
    for (let row = 0; row < 2; row++) {
      for (let j = 0; j < 10; j++) {
        const sx = x - 8 + j * 23 + row * 4, sy = 13 + row * 13;
        c.fillStyle = ['#594466', '#675071', '#503b5b'][(j + row) % 3];
        c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + 23, sy);
        c.quadraticCurveTo(sx + 25, sy + 18, sx + 10, sy + 19);
        c.quadraticCurveTo(sx - 3, sy + 17, sx, sy);
        c.fill(); c.stroke();
        rect(sx + 2, sy + 2, 17, 2, '#c7b5d77a');
      }
    }
    beam(x - 6, 7, 234, 9);
    rect(x - 4, 6, 230, 3, '#c8dcf5');
  }
  for (const x of [10, 500]) {
    beam(x, 106, 30, 392);
    for (let j = 0; j < 5; j++) {
      const y = 110 + 94 * j;
      beam(x - 3, y, 36, 22);
      rect(x - 1, y + 7, 32, 6, '#c48b51');
      rect(x + 11, y + 7, 7, 6, '#ffe2a1');
    }
  }
  beam(40, 478, 460, 22);
  rect(41, 475, 458, 5, '#d69957');
  // Открытый портал оставляет героя и печать на самом пороге видимыми.
  for (const x of [209, 310]) {
    beam(x, 28, 21, 93);
    beam(x - 4, 95, 29, 26);
    rect(x - 2, 101, 25, 4, '#eab476');
  }
  c.beginPath(); c.moveTo(201, 49); c.lineTo(270, 2); c.lineTo(339, 49); c.lineTo(315, 54);
  c.quadraticCurveTo(270, 31, 225, 54); c.closePath();
  c.fillStyle = '#4d3448'; c.fill(); c.stroke();
  c.beginPath(); c.moveTo(201, 48); c.lineTo(270, 3); c.lineTo(339, 48);
  c.strokeStyle = '#ecc78d'; c.lineWidth = 5; c.stroke();
  radial(c, 270, 28, 32, '#ffb84180');
  c.beginPath(); c.arc(270, 28, 13, .4, 4.8); c.arc(275, 24, 11, 4.3, 1.05, true);
  c.fillStyle = '#fff4af'; c.fill();
  for (const x of [219, 321]) {
    rect(x - 9, 52, 18, 30, '#392532');
    rect(x - 6, 55, 12, 21, '#ffca70');
    rect(x - 4, 58, 8, 15, '#fffacd');
    radial(c, x, 66, 47, '#ffb141c0');
  }
}

function ice(c) {
  // Узор из кристаллов растёт от двери, ветвится и исчезает после Огня.
  function fern(x, y, a, length, order) {
    const dx = Math.cos(a) * length, dy = Math.sin(a) * length;
    c.strokeStyle = order ? '#d9f9ffd9' : '#b5eeff88';
    c.lineWidth = .8 + order * .65;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + dx, y + dy); c.stroke();
    if (order > 0) for (const t of [.22, .45, .68]) {
      for (const side of [-1, 1]) fern(x + t * dx, y + t * dy, a + side * .86, length * (1 - t) * .63, order - 1);
    }
  }
  for (let i = 0; i < 10; i++) {
    const x = 263 - i * 6 + 17 * Math.sin(i * 1.1), y = 48 + i * 28;
    radial(c, x, y, 76, '#8bcfffaa');
    for (let j = 0; j < 6; j++) fern(x, y, i + j * Math.PI / 3, 14 + (i * 13 + j * 23) % 30, 2);
  }
  for (const x of [45, 495]) for (let y = 67; y < 407; y += 47) {
    radial(c, x, y, 69, '#90c6ffc0');
    fern(x, y, (x === 45 ? .55 : 2.6) + Math.cos(y) * .43, 40 + y % 36, 2);
  }
}

export function buildHut(scene, game) {
  const wall = scene.textures.exists('city_final_home_wall') && scene.textures.get('city_final_home_wall').getSourceImage();
  const painted = scene.textures.exists('yasna_hut_cutaway');
  if (!painted) paint(scene, 'yasna-timber', 540, 520, c => hut(c, wall));
  for (const { g, img } of scene.groundViews.values()) {
    if (g.tex === 'wooden_floor_01' && g.x === 640 && g.y === 4880 && scene.textures.exists('city_final_wood_floor'))
      img.setTexture('city_final_wood_floor').setTileScale(.48);
  }
  // Полки уже написаны на стене. Коллизия остаётся там же, у их нижнего края.
  if (wall || painted) for (const { c, img } of scene.colliderViews.values())
    if (c.tex === 'bookshelf_01' && c.y === 4910) img.setVisible(false);
  paint(scene, 'yasna-firelight', 540, 520, c => {
    const shade = c.createRadialGradient(284, 289, 62, 284, 289, 297);
    shade.addColorStop(0, '#35152a00'); shade.addColorStop(1, '#1a102097');
    c.fillStyle = shade; c.fillRect(10, 87, 520, 412);
    radial(c, 442, 245, 160, '#ff943b8a');
    radial(c, 139, 181, 84, '#ffd68059');
    radial(c, 264, 132, 138, '#ffce6b54');
  });
  scene.add.image(630, 4800, 'yasna-firelight').setOrigin(0).setDisplaySize(540, 520).setDepth(DEPTH.path + .55);
  if (scene.textures.exists('city_walk_porch_pots')) {
    for (const [x, y] of [[679, 4910], [1127, 5292], [666, 5299]])
      scene.add.image(x, y, 'city_walk_porch_pots').setOrigin(.5, 1).setDisplaySize(70, 57).setFlipX(x > 900).setDepth(DEPTH.mainBase + y);
  }
  scene.add.image(630, 4800, painted ? 'yasna_hut_cutaway' : 'yasna-timber').setOrigin(0)
    .setDisplaySize(540, painted ? 430 : 520).setDepth(DEPTH.mainBase + 4800);
  if (game.prologueDone) return;
  // Тёплая чашка на столе с картой — необязательная улика.
  paint(scene, 'yasna-cup', 40, 40, (c) => {
    const oval = (x, y, rx, ry, fill) => {
      c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      c.fillStyle = fill; c.fill();
    };
    oval(18, 30, 17, 7, '#3f2227');
    oval(18, 28, 16, 6, '#e3b973');
    oval(18, 27, 14, 5, '#fff3ce');
    oval(30, 18, 8, 7, '#f7d984');
    oval(30, 18, 5, 4, '#633327');
    oval(18, 18, 12, 12, '#a15c42');
    oval(18, 16, 11, 12, '#f3d9b8');
    oval(18, 13, 12, 6, '#ffefc3');
    oval(18, 13, 10, 4, '#823d27');
  });
  const cup = scene.add.image(769, 4969, 'yasna-cup').setDisplaySize(36, 36).setDepth(DEPTH.mainBase + 5013);
  const steam = scene.add.particles(769, 4958, 'fx_dot', {
    speedY: { min: -26, max: -15 }, speedX: { min: -5, max: 5 }, lifespan: 1100, frequency: 220,
    scale: { start: .16, end: .48 }, alpha: { start: .47, end: 0 }, tint: 0xffe7b6,
  }).setDepth(cup.depth);
  const away = game.subscribe(() => {
    if (!game.prologueDone) return;
    away();
    cup.destroy();
    steam.destroy();
  });
  scene.events.once('shutdown', away);
  if (game.data.onboardingStep >= 1) return;
  paint(scene, 'yasna-ice', 540, 444, ice);
  const frost = scene.add.image(630, 4840, 'yasna-ice').setOrigin(0).setDisplaySize(540, 444).setDepth(DEPTH.backDecor + 1);
  const off = game.subscribe(() => {
    if (game.data.onboardingStep < 1) return;
    off();
    scene.tweens.add({ targets: frost, alpha: 0, duration: 1300, onComplete: () => frost.destroy() });
  });
  scene.events.once('shutdown', off);
}

/** Светящийся мотылёк покидает Куст, исчезает в печати и снова летит после осмотра. */
export function flyMoth(scene, from, to) {
  paint(scene, 'yasna-moth', 64, 56, (c) => {
    for (const side of [-1, 1]) {
      c.save(); c.translate(32, 26); c.scale(side, 1);
      const wing = (x, y, w, h, a, color) => {
        c.fillStyle = color;
        c.beginPath(); c.ellipse(x, y, w, h, a, 0, Math.PI * 2); c.fill();
      };
      wing(10, 9, 8, 13, -.64, '#cd96ff');
      wing(13, -7, 17, 9, -.66, '#fff4bf');
      wing(15, -7, 9, 5, -.66, '#d4a0ff');
      wing(0, 0, 2.3, 13, 0, '#fffdea');
      c.restore();
    }
  });
  const halo = scene.add.image(from.x, from.y, 'fx_glow').setTint(0xb78bff).setDisplaySize(122, 122).setBlendMode('ADD');
  const wings = scene.add.image(from.x, from.y, 'yasna-moth').setDisplaySize(50, 44);
  halo.setDepth(DEPTH.fx); wings.setDepth(DEPTH.fx + 1);
  const scale = wings.scaleX;
  scene.tweens.addCounter({
    from: 0, to: 1, duration: 1680, ease: 'Sine.easeInOut',
    onUpdate: (tw) => {
      const t = tw.getValue();
      const x = from.x + t * (to.x - from.x) + 32 * Math.sin(t * Math.PI * 2);
      const y = from.y + t * (to.y - from.y) - 74 * Math.sin(t * Math.PI);
      wings.setPosition(x, y).setScale(scale * (.3 + .7 * Math.abs(Math.cos(t * 36))), scale);
      halo.setPosition(x, y);
    },
    onComplete: () => { halo.destroy(); wings.destroy(); scene.burst(to.x, to.y, 0xd4a0ff, 12); },
  });
}

export const sealPoint = { x: PORCH.x, y: PORCH.y - 42 };
