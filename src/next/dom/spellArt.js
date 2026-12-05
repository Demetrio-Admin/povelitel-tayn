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
const FX = ['vfx_telegraph_circle', 'vfx_sight_wave', 'vfx_reaction_burst', 'vfx_summon_flash', 'prop_spirit_tracks'];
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
function fx(ctx, key) {
  if (key === 'prop_spirit_tracks') {
    ctx.rotate(-0.45);
    for (let i = 0; i < 5; i++) {
      const x = (i % 2 ? 11 : -11);
      const y = 31 - i * 15;
      ctx.globalAlpha = 0.53 + i * 0.1;
      glow(ctx, '#a98aed', x, y, 8);
    }
    return;
  }
  if (key === 'vfx_reaction_burst' || key === 'vfx_summon_flash') {
    const color = key.endsWith('flash') ? '#b286ff' : '#ffae62';
    glow(ctx, color, 0, 0, 45);
    ctx.lineWidth = 2;
    ctx.strokeStyle = color;
    for (let i = 0; i < 12; i++) {
      line(ctx, [[0, -21], [0, i % 2 ? -32 : -44]]);
      ctx.rotate(Math.PI / 6);
    }
    return;
  }
  const alert = key === 'vfx_telegraph_circle';
  const color = alert ? '#ff775d' : '#b8a2ff';
  ctx.strokeStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 7;
  ctx.lineWidth = 2;
  ring(ctx, 43); ring(ctx, alert ? 36 : 39);
  for (let i = 0; i < 8; i++) {
    line(ctx, [[-3, -34], [0, -30], [3, -34]]);
    ctx.rotate(Math.PI / 4);
  }
}
export function installSpellArt(textures) {
  for (const key of SPELL_ART_KEYS) {
    if (textures.exists(key)) continue;
    const texture = textures.createCanvas(key, 128, 128);
    const ctx = texture.getContext();
    ctx.scale(1.28, 1.28);
    ctx.translate(50, 50);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (key in TAGS) tag(ctx, ...TAGS[key]);
    else if (key in BOLTS) {
      ctx.scale(1, 0.55);
      glow(ctx, BOLTS[key], -19, 0, 24);
      glow(ctx, BOLTS[key], 2, 0, 32);
      glow(ctx, BOLTS[key], 15, 0, 24);
    } else fx(ctx, key);
    texture.refresh();
  }
}
