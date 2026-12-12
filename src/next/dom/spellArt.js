/** Native textures for the v2 HUD and spell effects; no baked text or grayboxes. */
const TAGS = {
  tag_frost: ['#9de2ff', 'frost'],
  tag_heat: ['#ffb170', 'fire'],
  tag_spores: ['#c7e286', 'spores'],
  tag_lunar_mark: ['#d3a9ff', 'moon'],
  tag_knockdown: ['#ffe3a2', 'impact'],
  tag_mirror: ['#a8e8ed', 'mirror'],
};
const BOLTS = {
  vfx_bolt_stage1: '#ffcb75',
  vfx_bolt_stage5: '#fff2b0',
  vfx_bolt_stage10: '#ff985f',
  vfx_bolt_stage30_homing: '#c4a4ff',
};
const FX = ['vfx_telegraph_circle', 'vfx_sight_wave', 'vfx_reaction_burst', 'vfx_summon_flash'];
export const SPELL_ART_KEYS = new Set([...Object.keys(TAGS), ...Object.keys(BOLTS), ...FX]);

function line(ctx, points) {
  ctx.beginPath();
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.stroke();
}
function ring(ctx, radius) {
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, 2 * Math.PI);
  ctx.stroke();
}
function glow(ctx, color, x, y, radius) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, '#fff3d4');
  gradient.addColorStop(0.26, color);
  gradient.addColorStop(1, color + '00');
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}
function tag(ctx, color, glyph) {
  ctx.fillStyle = '#211925';
  ctx.beginPath(); ctx.arc(0, 0, 43, 0, 2 * Math.PI); ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2; ring(ctx, 43);
  ctx.globalAlpha = 0.42; ring(ctx, 37); ctx.globalAlpha = 1;
  ctx.lineWidth = 4;
  if (glyph === 'frost') {
    for (let i = 0; i < 6; i++) {
      line(ctx, [[0, 0], [0, -26]]);
      line(ctx, [[-7, -21], [0, -14], [7, -21]]);
      ctx.rotate(Math.PI / 3);
    }
  } else if (glyph === 'fire') {
    ctx.beginPath(); ctx.moveTo(0, 25);
    ctx.bezierCurveTo(-31, 25, -25, -4, -11, -11);
    ctx.quadraticCurveTo(-10, -1, -3, 0);
    ctx.quadraticCurveTo(9, -15, 5, -27);
    ctx.bezierCurveTo(37, 1, 23, 24, 0, 25);
    ctx.fillStyle = color; ctx.fill();
  } else if (glyph === 'spores') {
    ctx.fillStyle = color;
    for (const [x, y, r] of [[-13, -8, 8], [11, -13, 6], [15, 9, 8], [-8, 14, 6]]) {
      ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI); ctx.fill();
    }
  } else if (glyph === 'moon') {
    ctx.beginPath(); ctx.arc(0, 0, 24, 0.93, 5.32); ctx.quadraticCurveTo(-8, 0, 14, 19);
    ctx.fillStyle = color; ctx.fill();
  } else if (glyph === 'impact') {
    line(ctx, [[0, -24], [0, 15]]); line(ctx, [[-15, 1], [0, 16], [15, 1]]);
    line(ctx, [[-22, 23], [22, 23]]);
  } else {
    line(ctx, [[0, -26], [18, 0], [0, 26], [-18, 0], [0, -26]]);
    line(ctx, [[2, -13], [-5, -2]]);
  }
}
// Подписи интерфейса остаются текстом, а не частью спрайта. Отдаём DOM
// тот же рисунок метки, что над противником, без повторного рисования.
const tagUrls = new Map();
export const spellTagUrl = key => tagUrls.get(key);

function glint(ctx, x, y, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -size);
  for (let i = 0; i < 4; i++) {
    ctx.quadraticCurveTo(size * .12, -size * .12, size, 0);
    ctx.rotate(Math.PI / 2);
  }
  ctx.fill();
  ctx.restore();
}

function bolt(ctx, color) {
  const trail = ctx.createLinearGradient(-46, 0, 20, 0);
  trail.addColorStop(0, color + '00');
  trail.addColorStop(.64, color);
  trail.addColorStop(1, '#fffbea');
  ctx.fillStyle = trail;
  ctx.beginPath();
  ctx.moveTo(-47, -6);
  ctx.bezierCurveTo(-15, 5, 6, -23, 30, -4);
  ctx.quadraticCurveTo(25, 16, -24, 11);
  ctx.quadraticCurveTo(0, 7, 3, 3);
  ctx.quadraticCurveTo(-27, 8, -47, -6);
  ctx.fill();
  glow(ctx, color, 19, 0, 27);
  glint(ctx, 19, 0, 16, '#fffbea');
  glint(ctx, -8, -13, 4, color);
  glint(ctx, -27, 4, 3, color);
}

function burst(ctx, color) {
  glow(ctx, color, 0, 0, 34);
  glint(ctx, 0, 0, 33, '#fff7dd');
  const ray = ctx.createLinearGradient(0, -11, 0, -45);
  ray.addColorStop(0, '#fffbee');
  ray.addColorStop(1, color + '35');
  ctx.fillStyle = ray;
  for (let i = 0; i < 12; i++) {
    ctx.rotate(Math.PI / 6);
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(-2, -18);
    ctx.lineTo(1, i % 2 ? -32 : -47);
    ctx.lineTo(2, -18);
    ctx.fill();
    glint(ctx, 8, i % 2 ? -38 : -27, i % 2 ? 3 : 1.5, color);
  }
}

function wave(ctx, alert) {
  const color = alert ? '#ff775d' : '#bfafff';
  // Середина прозрачная: даже в момент раскрытия волна не прячет улику.
  const halo = ctx.createRadialGradient(0, 0, 26, 0, 0, 49);
  halo.addColorStop(0, color + '00');
  halo.addColorStop(.67, color + '80');
  halo.addColorStop(.75, '#fff8e4ba');
  halo.addColorStop(1, color + '00');
  ctx.fillStyle = halo;
  ctx.fillRect(-50, -50, 100, 100);
  ctx.strokeStyle = alert ? color : '#efeaff';
  ctx.lineWidth = .55;
  ring(ctx, 43.5);
  for (let i = 0; i < 8; i++) {
    ctx.lineWidth = .85;
    ctx.beginPath();
    ctx.arc(0, 0, 39, .07, Math.PI / 4 - .07);
    ctx.stroke();
    ctx.lineWidth = .5;
    ctx.beginPath();
    ctx.arc(0, 0, 35, .19, Math.PI / 4 - .19);
    ctx.stroke();
    glint(ctx, 39, 0, i % 2 ? 4 : 7, '#fffbea');
    ctx.rotate(Math.PI / 4);
  }
}

export function installSpellArt(textures) {
  for (const key of SPELL_ART_KEYS) {
    // В ранней сборке эти имена тоже были в preload: не оставить
    // текстовую заглушку, даже если пакет загружен раньше сцены.
    if (textures.exists(key)) textures.remove(key);
    const size = key === 'vfx_sight_wave' ? 512 : 128;
    const texture = textures.createCanvas(key, size, size);
    const ctx = texture.getContext();
    ctx.scale(size / 100, size / 100);
    ctx.translate(50, 50);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (key in TAGS) {
      tag(ctx, ...TAGS[key]);
      tagUrls.set(key, ctx.canvas.toDataURL());
    } else if (key in BOLTS) bolt(ctx, BOLTS[key]);
    else if (key === 'vfx_reaction_burst') burst(ctx, '#fff1c1');
    else if (key === 'vfx_summon_flash') burst(ctx, '#b286ff');
    else wave(ctx, key === 'vfx_telegraph_circle');
    texture.refresh();
  }
}
