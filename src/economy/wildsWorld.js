// Поляна дальней чащи: собирается по правилам wilds.js, рисуется на холсте и
// слушает касания. Журнал игры отсюда не меняется, наружу уходят только события.
import { KINDS, WILD_FAMS, wildRandom } from './wilds.js';
import { motionOff } from './motion.js';

const W = 840,
  H = 1300,
  CELL = 20,
  GX = W / CELL,
  GY = H / CELL,
  CORR = 46;
const ART = './assets/economy/wilds/';
const BASE = (
  'g_meadow g_path g_grave g_snow g_glass g_water g_pave t_maple t_pine t_birch t_bush t_flora t_grave t_dry t_willow ' +
  't_frost1 t_frost2 t_glass1 t_glass2 reeds bluemush stone crystal o_thorn o_rock o_ice o_bridge h_moon h_frost h_mush h_resin h_dust ' +
  'stash0 chest chest0 spring0 fire torch wisp shard root altar n_boy n_miron n_man n_merchant n_iva'
).split(' ');
// Рисунок куста на поляне для каждого настоящего ингредиента игры.
const BUSH = {
  herb: ['h_moon', 46],
  mushroom: ['h_mush', 46],
  resin: ['h_resin', 40],
  dust: ['h_dust', 46],
  rare: ['bluemush', 48],
  frost: ['h_frost', 46],
  marshreed: ['reeds', 62],
  astraldust: ['crystal', 48],
  tonic: ['h_resin', 40],
};
const FOLK = { boot: 'n_boy', hungry: 'n_miron', glasses: 'n_man', trader: 'n_merchant', iva: 'n_iva' };
const GLOW = { fire: '#ffb24d', telekinesis: '#7ff0e0', life: '#b6e36a', astral: '#c9b2ff' };

export function createWildWorld(cv) {
  const img = {},
    ctx = cv.getContext('2d');
  let still = motionOff();
  let dpr = 1,
    vw = 400,
    vh = 800,
    base = 1,
    sc = null,
    on = {},
    raf = 0,
    last = 0,
    T = 0,
    active = false;
  const cam = { x: 0, y: 0, z: 1 },
    hero = { x: 0, y: 0, path: [], face: 'up', flip: false, walked: 0, goal: null, moving: false, idle: 0 };
  let pets = [],
    trail = [],
    parts = [],
    floats = [],
    cast = null,
    shake = 0,
    down = null,
    fade = 0,
    keys = new Set(),
    stepAt = 0;

  const LOOK = {
    autumn: {
      ground: 'g_meadow',
      path: 'g_path',
      tint: null,
      trees: ['t_maple', 't_maple', 't_birch', 't_pine'],
      low: ['t_bush', 't_flora', 't_flora'],
      shade: '10,26,14',
      night: 0,
      nightC: '10,20,40',
      part: 'leaf',
    },
    moon: {
      ground: 'g_meadow',
      path: 'g_path',
      tint: 'rgba(22,26,84,.42)',
      trees: ['t_pine', 't_pine', 't_grave', 't_birch'],
      low: ['t_flora', 'bluemush', 't_bush'],
      shade: '8,10,34',
      night: 0.5,
      nightC: '12,14,50',
      part: 'fly',
    },
    swamp: {
      ground: 'g_grave',
      path: 'g_path',
      tint: 'rgba(8,70,58,.34)',
      trees: ['t_willow', 't_willow', 't_dry', 't_grave'],
      low: ['reeds', 'reeds', 'bluemush'],
      shade: '6,30,28',
      night: 0.26,
      nightC: '6,38,38',
      part: 'fly',
    },
    frost: {
      ground: 'g_snow',
      path: 'g_pave',
      tint: null,
      trees: ['t_frost1', 't_frost1', 't_frost2'],
      low: ['stone', 't_frost1'],
      shade: '34,60,104',
      night: 0.12,
      nightC: '26,50,110',
      part: 'snow',
    },
    glass: {
      ground: 'g_glass',
      path: 'g_pave',
      tint: 'rgba(80,40,130,.14)',
      trees: ['t_glass1', 't_glass2'],
      low: ['crystal', 'stone'],
      shade: '46,30,92',
      night: 0.28,
      nightC: '44,20,84',
      part: 'snow',
    },
  };
  const TALL = {
    t_maple: 236,
    t_pine: 252,
    t_birch: 236,
    t_grave: 230,
    t_dry: 200,
    t_willow: 226,
    t_frost1: 246,
    t_frost2: 226,
    t_glass1: 226,
    t_glass2: 220,
    t_bush: 74,
    t_flora: 50,
    stone: 54,
    reeds: 80,
    bluemush: 46,
    crystal: 76,
  };
  // Рост фамильяра и высота полёта.
  const PET = {
    robin: [30, 58],
    kapel: [50, 0],
    veresk: [70, 0],
    owl: [50, 48],
    kryazh: [66, 0],
    salamander: [34, 0],
    hedgehog: [40, 0],
    magpie: [38, 54],
    hare: [48, 0],
    moth: [36, 62],
    griffin: [84, 0],
    dragon: [80, 40],
  };
  const SLOT = { A: [185, 190], B: [655, 190], C: [62, 580], D: [778, 580], E: [420, 170] };
  const hyp = Math.hypot,
    clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
    mix = (a, b, t) => a + (b - a) * t;

  // Картинки берутся один раз. extra: { имя: путь } для героя, фамильяров и значков.
  function load(extra, progress = () => {}) {
    const want = { ...Object.fromEntries(BASE.map(n => [n, ART + n + '.webp'])), ...extra };
    const list = Object.entries(want).filter(([n, src]) => img[n]?.from !== src);
    let done = 0;
    return Promise.all(
      list.map(
        ([n, src]) =>
          new Promise((resolve, reject) => {
            const i = new Image();
            let tries = 0;
            i.onload = () => {
              i.from = src;
              img[n] = i;
              progress(++done / list.length);
              resolve();
            };
            i.onerror = () => {
              if (tries++ < 2)
                setTimeout(() => {
                  i.src = src + '?' + tries;
                }, 500);
              else reject(Error(src));
            };
            i.src = src;
          }),
      ),
    );
  }

  // ---- Сборка поляны ----
  function build(glade, v) {
    const r = wildRandom(glade.seed),
      look = LOOK[glade.biome.id],
      entry = { x: W / 2 + (r() - 0.5) * 120, y: H - 70 },
      hub = { x: W / 2 + (r() - 0.5) * 90, y: 830 };
    const discs = [{ x: hub.x, y: hub.y, r: glade.camp ? 190 : 160 }],
      paths = [curve(entry, hub, r, 30)];
    const exits = glade.exits.map(e => {
      const [x, y] = SLOT[e.slot],
        pts = curve(hub, { x, y }, r, 44),
        keep = 'CD'.includes(e.slot) ? 150 : 215;
      let i = pts.length - 1,
        len = 0;
      while (i > 1 && len < keep) {
        len += hyp(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
        i--;
      }
      const o = pts[i],
        p2 = pts[Math.min(pts.length - 1, i + 2)],
        p1 = pts[Math.max(0, i - 2)],
        l = hyp(p2.x - p1.x, p2.y - p1.y);
      paths.push(pts);
      return {
        ...e,
        x,
        y,
        pts,
        at: i,
        ox: o.x,
        oy: o.y,
        ux: (p2.x - p1.x) / l,
        uy: (p2.y - p1.y) / l,
        open: !e.kind || v.open.includes(e.slot),
        gone: !e.kind || v.open.includes(e.slot) ? 1 : 0,
        dx: 0,
        dy: 0,
        lift: 0,
        heat: 0,
        grow: [0, 0],
        puffs:
          e.kind === 'mist'
            ? Array.from({ length: 20 }, (_, k) => {
                const a = k * 2.4,
                  q = 14 + 74 * Math.sqrt(k / 20);
                return { x: Math.cos(a) * q, y: Math.sin(a) * q * 0.8, a: 1, r: 46 + r() * 20, s: r() * 6 };
              })
            : null,
      };
    });
    for (let k = 0, got = 0; k < 24 && got < 4; k++) {
      const a = r() * 6.28,
        q = 150 + r() * 90,
        d = { r: 92 + r() * 46 };
      d.x = hub.x + Math.cos(a) * q;
      d.y = hub.y + Math.sin(a) * q * 0.95;
      if (d.x < d.r + 34 || d.x > W - d.r - 34 || d.y < 460 || d.y > H - d.r - 60) continue;
      if (exits.some(e => e.pts.some((p, i) => i >= e.at - 3 && hyp(p.x - d.x, p.y - d.y) < d.r + 78))) continue;
      if (discs.slice(1).some(o => hyp(o.x - d.x, o.y - d.y) < 90)) continue;
      discs.push(d);
      got++;
    }
    const sdf = (x, y) => {
      let m = 1e9;
      for (const d of discs) m = Math.min(m, hyp(x - d.x, y - d.y) - d.r);
      for (const p of paths) for (const q of p) m = Math.min(m, hyp(x - q.x, y - q.y) - CORR);
      return m;
    };
    const next = { glade, look, entry, hub, discs, paths, exits, sdf, things: [], trees: [], waters: [] };
    // Предметы
    const spots = [],
      free = (gap, off) => {
        for (let t = 0; t < 160; t++) {
          const d = discs[Math.floor(r() * discs.length)],
            a = r() * 6.28,
            q = Math.sqrt(r()) * (d.r - 26),
            x = d.x + Math.cos(a) * q,
            y = d.y + Math.sin(a) * q;
          if (sdf(x, y) > -24 || spots.some(s => hyp(s.x - x, s.y - y) < gap * (t < 90 ? 1 : 0.65)) || hyp(x - entry.x, y - entry.y) < 110) continue;
          if (off && paths.some(p => p.some(c => hyp(c.x - x, c.y - y) < off)) && t < 110) continue;
          spots.push({ x, y });
          return { x, y };
        }
        return { x: hub.x + (r() - 0.5) * 200, y: hub.y + (r() - 0.5) * 160 };
      };
    for (const t of glade.things) {
      let p;
      if (t.type === 'fire') {
        p = { x: hub.x, y: hub.y - 20 };
        spots.push(p);
      } else p = t.type === 'bush' ? free(62, 0) : free(96, 52);
      next.things.push({ ...t, ...p, done: v.taken.includes(t.id), pop: 0, bob: r() * 6 });
    }
    // Лес вокруг: высокие деревья только там, где они не закроют поляну
    for (let y = -10; y < H + 90; y += 62)
      for (let x = -20; x < W + 40; x += 74) {
        const px = x + (r() - 0.5) * 46,
          py = y + (r() - 0.5) * 40,
          d = sdf(px, py);
        if (d < 26) continue;
        const hides = sdf(px, py - 60) < 34 || sdf(px, py - 130) < 66 || sdf(px, py - 190) < 40;
        const list = hides ? look.low : r() < 0.8 ? look.trees : look.low,
          n = list[Math.floor(r() * list.length)];
        next.trees.push({ n, x: px, y: py, h: TALL[n] * (n === 't_frost1' && hides ? 0.32 : 0.82 + r() * 0.3), flip: r() < 0.5, sway: r() * 6 });
      }
    for (const e of exits)
      if (e.kind === 'stream')
        next.trees = next.trees.filter(t => {
          const dx = t.x - e.ox,
            dy = t.y - e.oy,
            along = dx * e.ux + dy * e.uy,
            side = Math.abs(-dx * e.uy + dy * e.ux);
          return !(Math.abs(along) < 46 && side < 210);
        });
    next.trees.sort((a, b) => a.y - b.y);
    next.ground = paint(next, r);
    sc = next;
    gridUp();
    return next;
  }
  function curve(a, b, r, bend) {
    const l = hyp(b.x - a.x, b.y - a.y),
      k = (r() - 0.5) * 2 * bend,
      mx = (a.x + b.x) / 2 - ((b.y - a.y) / l) * k,
      my = (a.y + b.y) / 2 + ((b.x - a.x) / l) * k,
      n = Math.max(8, Math.round(l / 18));
    return Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n,
        u = 1 - t;
      return { x: u * u * a.x + 2 * u * t * mx + t * t * b.x, y: u * u * a.y + 2 * u * t * my + t * t * b.y };
    });
  }
  const canvas = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };
  function pattern(g, name, size) {
    const p = g.createPattern(img[name], 'repeat'),
      k = size / img[name].width;
    p.setTransform(new DOMMatrix([k, 0, 0, k, 0, 0]));
    return p;
  }
  function paint(s, r) {
    const G = 1.35,
      c = canvas(W * G, H * G),
      g = c.getContext('2d'),
      L = s.look;
    g.scale(G, G);
    g.fillStyle = pattern(g, L.ground, 330);
    g.fillRect(0, 0, W, H);
    // Тропы с рваным мягким краем
    const m = canvas(W, H),
      k = m.getContext('2d');
    for (const p of s.paths)
      for (const q of p)
        for (const [rad, a] of [
          [40, 0.12],
          [31, 0.2],
          [22, 0.5],
        ]) {
          k.globalAlpha = a;
          k.beginPath();
          k.arc(q.x + (r() - 0.5) * 12, q.y + (r() - 0.5) * 10, rad * (0.86 + r() * 0.3), 0, 7);
          k.fill();
        }
    k.globalAlpha = 0.1;
    for (const d of s.discs.slice(0, 1))
      for (let i = 0; i < 16; i++) {
        k.beginPath();
        k.arc(d.x + (r() - 0.5) * d.r, d.y + (r() - 0.5) * d.r * 0.7, 34 + r() * 34, 0, 7);
        k.fill();
      }
    k.globalAlpha = 1;
    k.globalCompositeOperation = 'source-in';
    k.fillStyle = pattern(k, L.path, 300);
    k.fillRect(0, 0, W, H);
    g.drawImage(m, 0, 0, W, H);
    if (L.tint) {
      g.fillStyle = L.tint;
      g.fillRect(0, 0, W, H);
    }
    for (let i = 0; i < 16; i++) {
      const d = s.discs[Math.floor(r() * s.discs.length)],
        a = r() * 6.28,
        q = d.r * (0.5 + r() * 0.5),
        x = d.x + Math.cos(a) * q,
        y = d.y + Math.sin(a) * q;
      if (s.paths.some(p => p.some(c => hyp(c.x - x, c.y - y) < 40))) continue;
      const n = L.low.find(n => n === 't_flora') || L.low[L.low.length - 1],
        h = n === 't_flora' ? 26 + r() * 12 : 16 + r() * 10,
        im = img[n];
      g.globalAlpha = 0.92;
      g.drawImage(im, x - (h * im.width) / im.height / 2, y - h, (h * im.width) / im.height, h);
      g.globalAlpha = 1;
    }
    for (const e of s.exits)
      if (e.kind === 'stream') {
        g.save();
        g.translate(e.ox, e.oy);
        g.rotate(Math.atan2(e.uy, e.ux) + Math.PI / 2);
        const long = 230;
        const wide = i => 37 * Math.sqrt(1 - (Math.abs(i) / long) ** 3),
          bank = [];
        for (let i = -long; i <= long; i += 10) bank.push([i, -wide(i) + Math.sin(i * 0.05 + e.ox) * 6]);
        for (let i = long; i >= -long; i -= 10) bank.push([i, wide(i) + Math.sin(i * 0.045 + e.oy) * 6]);
        g.beginPath();
        for (const [a, b] of bank) g.lineTo(a, b);
        g.closePath();
        g.lineJoin = 'round';
        g.lineWidth = 16;
        g.strokeStyle = 'rgba(58,40,24,.6)';
        g.stroke();
        g.lineWidth = 7;
        g.strokeStyle = 'rgba(214,190,140,.5)';
        g.stroke();
        g.fillStyle = pattern(g, 'g_water', 260);
        g.fill();
        g.restore();
      }
    // Темнота между деревьями
    const d = canvas(W / 4, H / 4),
      q = d.getContext('2d');
    q.scale(0.25, 0.25);
    q.fillStyle = `rgba(${L.shade},.72)`;
    q.fillRect(0, 0, W, H);
    q.globalCompositeOperation = 'destination-out';
    const hole = (x, y, rr) => {
      const f = q.createRadialGradient(x, y, rr * 0.5, x, y, rr);
      f.addColorStop(0, '#000');
      f.addColorStop(1, 'transparent');
      q.fillStyle = f;
      q.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    };
    for (const o of s.discs) hole(o.x, o.y, o.r + 70);
    for (const p of s.paths) p.forEach((o, i) => i % 2 || hole(o.x, o.y, 96));
    g.imageSmoothingEnabled = true;
    g.drawImage(d, 0, 0, W, H);
    return c;
  }

  // ---- Ходьба ----
  let grid, dist, from;
  function gridUp() {
    grid = new Uint8Array(GX * GY);
    for (let j = 0; j < GY; j++)
      for (let i = 0; i < GX; i++) {
        const x = i * CELL + 10,
          y = j * CELL + 10;
        if (
          sc.sdf(x, y) < -8 &&
          !sc.exits.some(e => !e.open && hyp(x - e.ox, y - e.oy) < 54) &&
          !sc.things.some(t => t.type === 'fire' && hyp(x - t.x, y - t.y) < 30)
        )
          grid[j * GX + i] = 1;
      }
  }
  const cell = (x, y) => clamp(Math.floor(y / CELL), 0, GY - 1) * GX + clamp(Math.floor(x / CELL), 0, GX - 1);
  const clear = (a, b) => {
    const l = hyp(b.x - a.x, b.y - a.y),
      n = Math.ceil(l / 8);
    for (let i = 0; i <= n; i++) if (!grid[cell(mix(a.x, b.x, i / n), mix(a.y, b.y, i / n))]) return false;
    return true;
  };
  function route(tx, ty) {
    dist = new Float32Array(GX * GY).fill(1e9);
    from = new Int32Array(GX * GY).fill(-1);
    let s = cell(hero.x, hero.y);
    if (!grid[s]) {
      let b = 1e9;
      for (let i = 0; i < grid.length; i++)
        if (grid[i]) {
          const d = hyp((i % GX) * CELL + 10 - hero.x, Math.floor(i / GX) * CELL + 10 - hero.y);
          if (d < b) {
            b = d;
            s = i;
          }
        }
    }
    const q = [s];
    dist[s] = 0;
    let best = s,
      bd = 1e9;
    for (let h = 0; h < q.length; h++) {
      const c = q[h],
        cx = c % GX,
        cy = (c - cx) / GX,
        d = hyp(cx * CELL + 10 - tx, cy * CELL + 10 - ty);
      if (d < bd) {
        bd = d;
        best = c;
      }
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const x = cx + dx,
            y = cy + dy,
            n = y * GX + x;
          if (x < 0 || y < 0 || x >= GX || y >= GY || !grid[n] || (dx && dy && !(grid[cy * GX + x] && grid[y * GX + cx]))) continue;
          const nd = dist[c] + (dx && dy ? 1.414 : 1);
          if (nd < dist[n] - 0.01) {
            dist[n] = nd;
            from[n] = c;
            q.push(n);
          }
        }
    }
    const pts = [];
    for (let c = best; c !== -1; c = from[c]) pts.unshift({ x: (c % GX) * CELL + 10, y: Math.floor(c / GX) * CELL + 10 });
    if (grid[cell(tx, ty)] && bd < 16) pts.push({ x: tx, y: ty });
    const out = [];
    let a = { x: hero.x, y: hero.y },
      i = 0;
    while (i < pts.length) {
      let j = pts.length - 1;
      while (j > i && !clear(a, pts[j])) j--;
      a = pts[j];
      out.push(a);
      i = j + 1;
    }
    return out;
  }
  const go = (x, y, goal = null) => {
    hero.path = route(x, y);
    hero.goal = goal;
  };
  const reach = t => (t.kind !== undefined || t.pts ? { x: t.ox - t.ux * 108, y: t.oy - t.uy * 108 } : { x: t.x, y: t.y + 34 });

  function pickAt(x, y) {
    let best = null,
      bd = 1e9;
    for (const t of sc.things)
      if (!t.done) {
        const d = hyp(t.x - x, t.y - 24 - y);
        if (d < 50 && d < bd) {
          bd = d;
          best = t;
        }
      }
    for (const e of sc.exits) {
      const d = Math.min(
        hyp(e.ox - x, e.oy - 14 - y),
        e.lw && Math.abs(e.lx - x) < e.lw / 2 + 4 && Math.abs(e.ly - y) < e.lh / 2 + 6 ? 6 : 1e9,
        e.open ? hyp(e.x - x, e.y - y) : 1e9,
      );
      if (d < 78 && d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }
  function tap(x, y) {
    const t = pickAt(x, y);
    if (t && t.slot) {
      if (t.open) go(t.x, t.y, t);
      else {
        const p = reach(t);
        if (hyp(p.x - hero.x, p.y - hero.y) < 40) {
          hero.path = [];
          on.reach?.(t);
        } else go(p.x, p.y, t);
      }
    } else if (t) {
      const p = reach(t);
      hyp(p.x - hero.x, p.y - hero.y) < 34 ? on.reach?.(t) : go(p.x, p.y, t);
    } else {
      go(x, y);
      ping = { x, y, t: 1 };
    }
    on.tap?.();
  }
  let ping = null;

  // ---- Ввод ----
  const toWorld = e => {
    const b = cv.getBoundingClientRect(),
      k = base * cam.z;
    return { x: (e.clientX - b.left - vw / 2) / k + cam.x, y: (e.clientY - b.top - vh / 2) / k + cam.y };
  };
  function bind() {
    cv.addEventListener('pointerdown', e => {
      if (!active) return;
      cv.setPointerCapture(e.pointerId);
      const p = toWorld(e);
      down = { t: T, sx: e.clientX, sy: e.clientY, cx: e.clientX, cy: e.clientY, ...p, follow: false, at: 0 };
      if (cast) grip(p, true);
      else tap(p.x, p.y);
    });
    cv.addEventListener('pointermove', e => {
      if (!down) return;
      const p = toWorld(e);
      Object.assign(down, p, { cx: e.clientX, cy: e.clientY });
      if (cast) return grip(p);
      if (!down.follow && T - down.t > 0.22 && hyp(e.clientX - down.sx, e.clientY - down.sy) > 14) down.follow = true;
    });
    for (const n of ['pointerup', 'pointercancel'])
      cv.addEventListener(n, () => {
        down = null;
      });
    addEventListener('keydown', e => {
      if (!active || e.target.closest?.('button,input')) {
        if (e.key === 'Enter' || e.key === ' ') return;
      }
      const k = { ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' }[e.code];
      if (k && active) {
        keys.add(k);
        e.preventDefault();
      } else if (active && !cast && (e.key === 'Enter' || e.key === ' ')) {
        const near = [...sc.things.filter(t => !t.done), ...sc.exits.filter(x => !x.open)]
          .map(t => [t, hyp(reach(t).x - hero.x, reach(t).y - hero.y)])
          .sort((a, b) => a[1] - b[1])[0];
        if (near && near[1] < 90) on.reach?.(near[0]);
      }
    });
    addEventListener('keyup', e => {
      const k = { ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' }[e.code];
      keys.delete(k);
    });
    addEventListener('blur', () => keys.clear());
  }

  // ---- Колдовство жестом ----
  function startCast(ob, cost, done) {
    hero.path = [];
    hero.goal = null;
    hero.face = ob.uy < -0.5 ? 'up' : 'side';
    hero.flip = ob.ux < 0;
    const fam = pets.find(p => WILD_FAMS[p.id].kinds?.includes(ob.kind));
    if (fam) fam.help = ob;
    cast = {
      ob,
      cost,
      done,
      spell: KINDS[ob.kind].school,
      need: { 1: 0.8, 2: 1.2, 3: 1.7, 4: 2, 5: 2.5 }[cost] || 1.5,
      strokes: cost >= 3 ? 2 : 1,
      stroke: 0,
      prog: 0,
    };
  }
  const stopCast = () => {
    if (!cast) return;
    const o = cast.ob;
    o.heat = 0;
    o.grow = [0, 0];
    o.dx = o.dy = o.lift = 0;
    o.puffs?.forEach(p => (p.a = 1));
    for (const p of pets) p.help = null;
    cast = null;
  };
  function grip(p, first) {
    const o = cast.ob,
      x = p.x - o.ox,
      y = p.y - o.oy;
    if (cast.spell === 'life') {
      const along = x * o.ux + y * o.uy,
        side = Math.abs(-x * o.uy + y * o.ux),
        g = o.grow[cast.stroke],
        s = clamp((along + 66) / 132, 0, 1);
      if (side < 70 && s > g && s < g + 0.34) {
        o.grow[cast.stroke] = s;
        spark(p.x, p.y, '#b6e36a', 2);
        if (s > 0.96) {
          o.grow[cast.stroke] = 1;
          on.sound?.('herb');
          if (++cast.stroke >= cast.strokes) finish();
          else {
            down = null;
            on.again?.();
          }
        }
      }
      return;
    }
    if (cast.spell === 'astral') {
      for (const q of o.puffs) {
        const d = hyp(q.x - x, q.y - y);
        if (d < 46) q.a = Math.max(0, q.a - (first ? 0.1 : 0.26 / Math.sqrt(cast.cost)));
      }
      if (!still) spark(p.x, p.y, '#c9b2ff', 1);
      cast.prog = 1 - o.puffs.reduce((t, q) => t + q.a, 0) / o.puffs.length;
      if (cast.prog > 0.84) finish();
    }
  }
  function castTick(dt) {
    const o = cast.ob;
    // Камера ещё подъезжает к преграде, а палец уже держит её на экране.
    if (down) Object.assign(down, toWorld({ clientX: down.cx, clientY: down.cy }));
    if (cast.spell === 'fire') {
      const hot = down && hyp(down.x - o.ox, down.y - o.oy + 14) < 128;
      o.heat = clamp(o.heat + (hot ? dt / cast.need : -dt * 0.35), 0, 1);
      cast.prog = o.heat;
      if (o.heat > 0)
        for (let i = 0; i < 1 + o.heat * 4; i++) flame(o.ox + (Math.random() - 0.5) * 120, o.oy + 14 - Math.random() * 26, 0.5 + o.heat);
      if (o.heat >= 1) return finish();
    }
    if (cast.spell === 'telekinesis') {
      const px = -o.uy,
        py = o.ux;
      o.lift = mix(o.lift, down ? 20 : 0, 0.12);
      if (down) {
        const side = clamp((down.x - o.ox) * px + (down.y - o.oy) * py, -132, 132);
        const k = clamp((dt * 7) / cast.need, 0, 0.4);
        o.dx = mix(o.dx, px * side, k);
        o.dy = mix(o.dy, py * side, k);
        if (Math.random() < 0.5) spark(o.ox + o.dx + (Math.random() - 0.5) * 90, o.oy + o.dy, '#7ff0e0', 1);
      }
      cast.prog = clamp(hyp(o.dx, o.dy) / 96, 0, 1);
      if (cast.prog >= 1) {
        shake = 1;
        finish();
      }
    }
  }
  function finish() {
    const c = cast,
      o = c.ob;
    o.open = true;
    cast = null;
    down = null;
    gridUp();
    if (o.kind === 'stream') o.grow = c.strokes === 1 ? [1, 0] : [1, 1];
    for (const p of pets) {
      if (p.help) p.hop = 1;
      p.help = null;
    }
    burst(o.ox, o.oy - 10, GLOW[c.spell], 26);
    c.done(o);
  }

  // ---- Искры ----
  const spark = (x, y, c, n) => {
    for (let i = 0; i < n; i++)
      parts.push({ x, y, vx: (Math.random() - 0.5) * 70, vy: -30 - Math.random() * 60, t: 0.7, l: 0.7, c, r: 2 + Math.random() * 2.5 });
  };
  const burst = (x, y, c, n) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28,
        v = 60 + Math.random() * 130;
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 50, t: 0.9, l: 0.9, c, r: 2 + Math.random() * 3.5, g: 160 });
    }
  };
  const flame = (x, y, k) =>
    parts.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 20,
      vy: -60 - Math.random() * 70 * k,
      t: 0.55,
      l: 0.55,
      c: Math.random() < 0.4 ? '#ffe08a' : Math.random() < 0.6 ? '#ff9a3d' : '#f2552c',
      r: 5 + Math.random() * 7 * k,
      shrink: true,
    });
  const float = (x, y, text, icon, color = '#fff3d3') =>
    floats.push({ x, y: y - floats.filter(f => f.t > 1 && hyp(f.x - x, f.y0 - y) < 40).length * 24, y0: y, text, icon, color, t: 1.5 });

  // ---- Кадр ----
  function frame(ts) {
    raf = 0;
    if (!active || !sc) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (ts - last) / 1000 || 0);
    last = ts;
    for (let i = 0; i < api.speed; i++) {
      T += dt;
      step(dt);
    }
    draw();
  }
  function step(dt) {
    if (keys.size && !cast) {
      const kx = keys.has('r') - keys.has('l'),
        ky = keys.has('d') - keys.has('u');
      if ((kx || ky) && T - stepAt > 0.1) {
        stepAt = T;
        const l = hyp(kx, ky);
        go(hero.x + (kx / l) * 70, hero.y + (ky / l) * 70);
      }
    }
    if (down?.follow && !cast && T - down.at > 0.12 && down.cx) {
      down.at = T;
      const p = toWorld({ clientX: down.cx, clientY: down.cy });
      go(p.x, p.y);
    }
    // Ведьма
    let left = 215 * dt;
    hero.moving = false;
    while (left > 0 && hero.path.length) {
      const p = hero.path[0],
        dx = p.x - hero.x,
        dy = p.y - hero.y,
        d = hyp(dx, dy);
      if (d < 0.5) {
        hero.path.shift();
        continue;
      }
      const m = Math.min(left, d);
      hero.x += (dx / d) * m;
      hero.y += (dy / d) * m;
      hero.walked += m;
      left -= m;
      hero.moving = true;
      if (Math.abs(dx) > Math.abs(dy) * 0.8) {
        hero.face = 'side';
        hero.flip = dx < 0;
      } else hero.face = dy < 0 ? 'up' : 'down';
    }
    hero.idle = hero.moving ? 0 : hero.idle + dt;
    if (hero.moving) {
      const t = trail[0];
      if (!t || hyp(t.x - hero.x, t.y - hero.y) > 7) trail.unshift({ x: hero.x, y: hero.y });
      if (trail.length > 60) trail.pop();
      if (Math.floor(hero.walked / 48) !== Math.floor((hero.walked - 215 * dt) / 48)) on.sound?.('footstep', 0.22);
    }
    // Спутники
    pets.forEach((p, i) => {
      let tx, ty;
      if (p.help) {
        const o = p.help;
        tx = o.ox - o.ux * 62 - o.uy * 46;
        ty = o.oy - o.uy * 62 + o.ux * 46 + 14;
      } else {
        const q = trail[Math.min(trail.length - 1, 6 + i * 6)] || hero;
        tx = q.x + (i % 2 ? 16 : -16) * (hero.moving ? 0.4 : 1.3);
        ty = q.y + (hero.moving ? 0 : 10);
      }
      const dx = tx - p.x,
        dy = ty - p.y,
        d = hyp(dx, dy),
        m = Math.min(d, (d > 90 ? 330 : 205) * dt);
      p.moving = d > 6;
      if (p.moving) {
        p.x += (dx / d) * m;
        p.y += (dy / d) * m;
        p.walked += m;
        if (Math.abs(dx) > 3) p.flip = dx < 0;
      }
      p.hop = Math.max(0, (p.hop || 0) - dt * 1.4);
    });
    // Сбор на ходу
    for (const t of sc.things) {
      if (t.pop > 0) t.pop = Math.max(0, t.pop - dt * 2);
      if (
        !t.done &&
        (t.type === 'bush' || (t.type === 'reward' && t !== hero.goal)) &&
        hyp(t.x - hero.x, t.y - hero.y) < (t.type === 'bush' ? 46 : 44)
      )
        on.collect?.(t);
    }
    if (!hero.path.length && hero.goal) {
      const g = hero.goal,
        p = g.slot && g.open ? g : reach(g);
      hero.goal = null;
      if (hyp(p.x - hero.x, p.y - hero.y) < 64) on.reach?.(g);
    }
    for (const e of sc.exits) {
      if (e.open && e.gone < 1) e.gone = Math.min(1, e.gone + dt * 1.1);
      if (e.open && fade === 0 && hyp(e.x - hero.x, e.y - hero.y) < 40) {
        fade = 0.001;
        on.exit?.(e);
      }
    }
    if (cast) castTick(dt);
    parts = parts.filter(p => (p.t -= dt) > 0);
    for (const p of parts) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.g || 0) * dt;
    }
    floats = floats.filter(f => (f.t -= dt) > 0);
    for (const f of floats) f.y -= dt * 34;
    if (ping && (ping.t -= dt * 2) <= 0) ping = null;
    shake = Math.max(0, shake - dt * 2.4);
    ambient(dt);
    // Камера
    const z = cast ? 1.32 : 1,
      k = 1 - Math.pow(0.0025, dt);
    cam.z = mix(cam.z, z, k);
    const hw = vw / 2 / (base * cam.z),
      hh = vh / 2 / (base * cam.z),
      cx = cast ? cast.ob.ox : hero.x,
      cy = cast ? cast.ob.oy : hero.y - 70;
    cam.x = mix(cam.x, hw * 2 > W ? W / 2 : clamp(cx, hw, W - hw), k);
    cam.y = mix(cam.y, clamp(cy, Math.min(hh, H / 2), Math.max(H - hh, H / 2)), k);
  }
  let air = [];
  function ambient(dt) {
    const kind = sc.look.part,
      want = still ? 0 : kind === 'snow' ? 46 : kind === 'fly' ? 26 : 13,
      hw = vw / 2 / base,
      hh = vh / 2 / base;
    while (air.length < want)
      air.push({
        x: cam.x + (Math.random() - 0.5) * hw * 2.4,
        y: cam.y + (Math.random() - 0.5) * hh * 2.4,
        s: Math.random() * 6.28,
        v: 0.5 + Math.random(),
        r: Math.random(),
      });
    air.length = Math.min(air.length, want);
    for (const a of air) {
      a.s += dt * a.v;
      if (kind === 'fly') {
        a.x += Math.cos(a.s * 1.3) * 16 * dt;
        a.y += Math.sin(a.s) * 14 * dt;
      } else {
        a.x += (Math.sin(a.s * 1.4) * 26 - 8) * dt;
        a.y += (kind === 'snow' ? 46 : 34) * a.v * dt;
      }
      if (a.y > cam.y + hh * 1.25) a.y -= hh * 2.4;
      if (a.x < cam.x - hw * 1.25) a.x += hw * 2.4;
      if (a.x > cam.x + hw * 1.25) a.x -= hw * 2.4;
      if (a.y < cam.y - hh * 1.25) a.y += hh * 2.4;
    }
  }
  function spr(n, x, y, h, o = {}) {
    const i = img[n],
      w = (h * i.width) / i.height;
    ctx.save();
    ctx.translate(x, y);
    if (o.rot) ctx.rotate(o.rot);
    if (o.flip) ctx.scale(-1, 1);
    if (o.sy) ctx.scale(1, o.sy);
    if (o.a !== undefined) ctx.globalAlpha *= o.a;
    if (o.glow) {
      ctx.shadowColor = o.glow;
      ctx.shadowBlur = 22 * dpr;
    }
    ctx.drawImage(i, -w / 2, -h, w, h);
    ctx.restore();
  }
  const shadow = (x, y, w, a = 0.3) => {
    ctx.fillStyle = `rgba(8,8,10,${a})`;
    ctx.beginPath();
    ctx.ellipse(x, y - 2, w, w * 0.34, 0, 0, 7);
    ctx.fill();
  };
  const lightAt = [];
  function draw() {
    const k = base * cam.z * dpr,
      sx = still ? 0 : Math.sin(T * 70) * shake * 7,
      sy = still ? 0 : Math.cos(T * 61) * shake * 6;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = `rgb(${sc.look.shade})`;
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.setTransform(k, 0, 0, k, cv.width / 2 - cam.x * k + sx * dpr, cv.height / 2 - cam.y * k + sy * dpr);
    ctx.imageSmoothingQuality = 'medium';
    ctx.drawImage(sc.ground, 0, 0, W, H);
    lightAt.length = 0;
    if (ping) {
      ctx.strokeStyle = `rgba(255,243,211,${ping.t})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(ping.x, ping.y, 26 * (1.3 - ping.t), 12 * (1.3 - ping.t), 0, 0, 7);
      ctx.stroke();
    }
    for (const e of sc.exits) if (e.kind === 'stream') bridge(e);
    const hw = vw / 2 / (base * cam.z) + 150,
      hh = vh / 2 / (base * cam.z),
      list = [];
    for (const t of sc.trees)
      if (Math.abs(t.x - cam.x) < hw && t.y > cam.y - hh - 20 && t.y < cam.y + hh + 270)
        list.push([
          t.y,
          () => {
            const over = t.h > 120 && Math.abs(t.x - hero.x) < 70 && hero.y < t.y && hero.y > t.y - t.h;
            shadow(t.x, t.y, t.h > 120 ? 46 : 26);
            spr(t.n, t.x, t.y, t.h, { flip: t.flip, a: over ? 0.5 : 1, rot: still ? 0 : Math.sin(T * 0.8 + t.sway) * 0.008 });
          },
        ]);
    for (const t of sc.things) list.push([t.y, () => thing(t)]);
    for (const e of sc.exits) if (e.kind && e.kind !== 'stream') list.push([e.oy + e.dy + (e.kind === 'mist' ? 60 : 8), () => obstacle(e)]);
    for (const p of pets) list.push([p.y, () => pet(p)]);
    list.push([hero.y, witch]);
    list.sort((a, b) => a[0] - b[0]);
    for (const l of list) l[1]();
    for (const p of parts) {
      ctx.globalAlpha = clamp(p.t / p.l, 0, 1);
      ctx.fillStyle = p.c;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.shrink ? (p.r * p.t) / p.l : p.r, 0, 7);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    night();
    airDraw();
    if (cast) guide();
    else labels();
    for (const f of floats) {
      ctx.globalAlpha = clamp(f.t * 2, 0, 1);
      pill(f.x, f.y, f.text, f.icon, f.color);
    }
    ctx.globalAlpha = 1;
    if (fade > 0) {
      fade = Math.min(1, fade + 0.06);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = `rgba(9,16,12,${fade})`;
      ctx.fillRect(0, 0, cv.width, cv.height);
      if (fade >= 1 && on.dark) {
        const f = on.dark;
        on.dark = null;
        f();
      }
    } else if (fade < 0) {
      fade = Math.min(0, fade + 0.05);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = `rgba(9,16,12,${-fade})`;
      ctx.fillRect(0, 0, cv.width, cv.height);
    }
  }
  function witch() {
    const s = img['walk_' + hero.face],
      f = hero.moving ? Math.floor(hero.walked / 13) % 8 : 0,
      h = 104,
      w = (h * 166) / 240;
    shadow(hero.x, hero.y, 24, 0.38);
    ctx.save();
    ctx.translate(hero.x, hero.y + 4 + (hero.moving || still ? 0 : Math.sin(T * 2.2) * 0.8));
    if (hero.flip && hero.face === 'side') ctx.scale(-1, 1);
    ctx.drawImage(s, f * 166, 0, 166, 240, -w / 2, -h, w, h);
    ctx.restore();
    lightAt.push([hero.x, hero.y - 40, 190]);
  }
  function pet(p) {
    const [h, fly] = PET[p.id],
      bob = still ? 0 : p.moving ? Math.abs(Math.sin(p.walked * 0.09)) * 5 : Math.sin(T * 2 + p.x) * 1;
    shadow(p.x, p.y, h * 0.36);
    const y =
      p.y -
      fly -
      bob -
      (fly && !still ? Math.sin(T * 2.4) * 5 : 0) -
      Math.sin((p.hop || 0) * Math.PI) * 30 -
      (p.help && !still ? Math.abs(Math.sin(T * 9)) * 9 : 0);
    spr(p.id === 'kapel' && p.moving ? 'f_foxrun' : 'f_' + p.id, p.x, y, h, { flip: p.flip });
  }
  function obstacle(e) {
    if (e.gone >= 1 && e.kind !== 'rock') return;
    const a = 1 - e.gone;
    if (e.kind === 'thorn' || e.kind === 'ice') {
      const n = e.kind === 'thorn' ? 'o_thorn' : 'o_ice',
        px = -e.uy,
        py = e.ux,
        th = e.kind === 'thorn' ? 78 : 88;
      for (const [q, h] of [
        [-46, th * 0.9],
        [46, th * 0.94],
        [0, th * 1.1],
      ])
        spr(n, e.ox + px * q, e.oy + 26 + py * q * 0.7, h, { a, flip: q > 0 });
      if (e.open && Math.random() < a) flame(e.ox + (Math.random() - 0.5) * 120, e.oy + 10, 0.7);
      if (e.heat || e.open) lightAt.push([e.ox, e.oy, 230 * Math.max(e.heat, a)]);
    }
    if (e.kind === 'rock') {
      const x = e.ox + e.dx,
        y = e.oy + e.dy + 30;
      shadow(x, y - 4, 62, 0.4);
      spr('o_rock', x, y - e.lift * (e.open ? a : 1), 104, { glow: cast?.ob === e ? '#7ff0e0' : 0 });
      if (cast?.ob === e) lightAt.push([x, y - 40, 170]);
    }
    if (e.kind === 'mist') {
      for (const q of e.puffs) {
        const o = q.a * a * 0.62;
        if (o <= 0.01) continue;
        const x = e.ox + q.x + (still ? 0 : Math.sin(T * 0.7 + q.s) * 8),
          y = e.oy + q.y,
          g = ctx.createRadialGradient(x, y, 4, x, y, q.r);
        g.addColorStop(0, `rgba(178,150,236,${o})`);
        g.addColorStop(0.6, `rgba(116,92,190,${o * 0.7})`);
        g.addColorStop(1, 'rgba(90,70,170,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - q.r, y - q.r, q.r * 2, q.r * 2);
      }
      if (cast?.ob !== e && !still) {
        ctx.globalAlpha = a * 0.5;
        spr('wisp', e.ox + Math.sin(T) * 24, e.oy + 6 + Math.cos(T * 1.3) * 8, 46);
        ctx.globalAlpha = 1;
      }
    }
  }
  function bridge(e) {
    const i = img.o_bridge,
      L = 150;
    e.grow.forEach((g, n) => {
      if (g <= 0) return;
      ctx.save();
      ctx.translate(e.ox - e.uy * (n ? 22 : e.grow[1] ? -22 : 0), e.oy + e.ux * (n ? 22 : e.grow[1] ? -22 : 0));
      ctx.rotate(Math.atan2(e.uy, e.ux) + Math.PI / 2);
      ctx.drawImage(i, 0, i.height * (1 - g) * 0.5 + i.height * 0.25, i.width, i.height * 0.5 * g, -26, L / 2 - L * g, 52, L * g);
      ctx.restore();
    });
  }
  function mark(x, y, text = '!') {
    const b = still ? 0 : Math.sin(T * 3.4) * 4;
    ctx.fillStyle = '#2a1722';
    ctx.strokeStyle = '#f0b45c';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y + b, 13, 0, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffe2a6';
    ctx.font = '700 17px "PT Sans",sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + b + 1);
  }
  function thing(t) {
    const bob = still ? 0 : Math.sin(T * 2 + t.bob) * 2,
      x = t.x,
      y = t.y;
    if (t.type === 'bush') {
      if (t.done) return;
      shadow(x, y, 17, 0.22);
      if (['herb', 'dust', 'rare', 'astraldust'].includes(t.item)) lightAt.push([x, y - 20, 74]);
      spr(...at(BUSH[t.item], x, y));
    } else if (t.type === 'reward') {
      const kind = t.gift.type;
      if (kind === 'mana') {
        shadow(x, y, 56, 0.2);
        spr('spring0', x, y + 22, 92);
        if (!t.done) {
          lightAt.push([x, y - 20, 150]);
          mark(x, y - 88, '+');
        }
      } else if (kind === 'coins') {
        shadow(x, y, 32);
        spr(t.done ? 'chest0' : 'chest', x, y, 64);
        if (!t.done) lightAt.push([x, y - 30, 120]);
      } else if (t.done) return;
      else if (kind === 'shards') {
        shadow(x, y, 26);
        lightAt.push([x, y - 30, 130]);
        spr('shard', x - 14, y + 2, 44, { rot: -0.3 });
        spr('shard', x + 14, y + 3, 40, { rot: 0.4 });
        spr('shard', x, y + bob, 58, { glow: '#8fd8ff' });
      } else if (kind === 'errand') {
        lightAt.push([x, y - 30, 190]);
        spr('altar', x, y + 18, 66);
        spr({ sleep: 'root', deer: 'wisp', clock: 'crystal' }[t.gift.id], x, y - 18 + bob, 62, { glow: '#9ed4ff' });
        mark(x, y - 106);
      } else {
        for (const [q, w] of [
          [-26, 4],
          [26, 6],
          [0, 14],
        ])
          spr(...at(BUSH[t.gift.item], x + q, y + w));
        lightAt.push([x, y - 20, 120]);
      }
    } else if (t.type === 'fire') {
      shadow(x, y, 40);
      spr('fire', x, y + 10, 78);
      lightAt.push([x, y - 20, 330 + (still ? 0 : Math.sin(T * 9) * 8)]);
      if (!still && Math.random() < 0.3) flame(x + (Math.random() - 0.5) * 20, y - 40, 0.5);
    } else if (t.type === 'wilt') {
      shadow(x, y, 24, 0.2);
      if (t.done) return;
      ctx.save();
      ctx.globalAlpha = 0.85;
      spr('t_flora', x, y + 4, 38, {});
      ctx.restore();
      spr(...at(BUSH[t.gift.item], x, y), { rot: 0.5, a: 0.55 });
      mark(x, y - 62, '?');
    } else if (t.type === 'lamp') {
      shadow(x, y, 16);
      spr('torch', x, y, 112, { a: t.done ? 1 : 0.8 });
      if (!t.done) {
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = '#1a1018';
        ctx.fillRect(x - 9, y - 100, 18, 24);
        ctx.globalAlpha = 1;
        mark(x, y - 128, '?');
      } else lightAt.push([x, y - 88, 250]);
    } else if (t.type === 'high') {
      shadow(x, y, 34);
      spr(t.done ? 'chest0' : 'chest', x, y, 60);
      if (!t.done) {
        spr('o_rock', x + 2, y - 24, 54);
        mark(x, y - 92, '?');
      }
    } else if (t.type === 'hidden') {
      if (t.done) {
        shadow(x, y, 30);
        spr('stash0', x, y, 48);
      } else {
        const g = ctx.createRadialGradient(x, y - 14, 4, x, y - 14, 52);
        g.addColorStop(0, 'rgba(190,160,255,.65)');
        g.addColorStop(1, 'rgba(120,90,210,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - 54, y - 68, 108, 108);
        lightAt.push([x, y - 14, 90]);
        mark(x, y - 58, '?');
      }
    } else if (t.type === 'npc') {
      shadow(x, y, 24);
      spr(FOLK[t.who], x, y + bob * 0.3, 106, { a: t.done ? 0.75 : 1 });
      lightAt.push([x, y - 40, 130]);
      if (!t.done) mark(x, y - 124, '…');
    } else if (t.type === 'wisp') {
      if (t.done) return;
      lightAt.push([x, y - 40, 170]);
      spr('wisp', x + (still ? 0 : Math.sin(T * 1.4) * 12), y - 14 + bob * 3, 60);
      mark(x, y - 100, '?');
    }
  }
  const at = ([n, h], x, y) => [n, x, y, h];
  let nc = null;
  function night() {
    const a = sc.look.night;
    if (!a) return;
    const q = 6;
    if (!nc) nc = canvas(1, 1);
    const w = Math.ceil(cv.width / q),
      h = Math.ceil(cv.height / q);
    if (nc.width !== w || nc.height !== h) {
      nc.width = w;
      nc.height = h;
    }
    const g = nc.getContext('2d'),
      k = (base * cam.z * dpr) / q;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, w, h);
    g.fillStyle = `rgba(${sc.look.nightC},${a})`;
    g.fillRect(0, 0, w, h);
    g.setTransform(k, 0, 0, k, w / 2 - cam.x * k, h / 2 - cam.y * k);
    g.globalCompositeOperation = 'destination-out';
    for (const [x, y, r] of lightAt) {
      if (r < 5) continue;
      const f = g.createRadialGradient(x, y, r * 0.1, x, y, r);
      f.addColorStop(0, 'rgba(0,0,0,.95)');
      f.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = f;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(nc, 0, 0, cv.width, cv.height);
    ctx.restore();
  }
  function airDraw() {
    const p = sc.look.part;
    for (const a of air) {
      if (p === 'fly') {
        ctx.fillStyle = `rgba(255,232,140,${0.35 + Math.sin(a.s * 3) * 0.35})`;
        ctx.beginPath();
        ctx.arc(a.x, a.y, 2.4, 0, 7);
        ctx.fill();
      } else if (p === 'snow') {
        ctx.fillStyle = 'rgba(255,255,255,.75)';
        ctx.beginPath();
        ctx.arc(a.x, a.y, 1.4 + a.r * 2, 0, 7);
        ctx.fill();
      } else {
        ctx.save();
        ctx.translate(a.x, a.y);
        ctx.rotate(a.s * 1.7);
        ctx.fillStyle = ['#e2792e', '#d9a035', '#b8452a'][Math.floor(a.r * 3)];
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.ellipse(0, 0, 5.5, 2.6 * Math.abs(Math.sin(a.s * 2)) + 0.6, 0, 0, 7);
        ctx.fill();
        ctx.restore();
      }
    }
  }
  function box(x, y, w, h, fill, line) {
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - h / 2, w, h, 10);
    ctx.fillStyle = fill;
    ctx.fill();
    if (line) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = line;
      ctx.stroke();
    }
  }
  function pill(x, y, text, icon, color) {
    ctx.font = '700 17px "PT Sans",sans-serif';
    const w = ctx.measureText(text).width + (icon ? 26 : 0) + 18;
    box(x, y, w, 28, 'rgba(32,17,27,.88)');
    if (icon) ctx.drawImage(img[icon], x - w / 2 + 7, y - 11, 22, 22);
    ctx.fillStyle = color;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x - w / 2 + (icon ? 33 : 9), y + 1);
  }
  // Таблички над выходами: что мешает и что ждёт дальше. Если выход за краем экрана, табличка прижимается к краю.
  function labels() {
    const put = [];
    for (const e of [...sc.exits].sort((a, b) => a.oy - b.oy)) label(e, put);
  }
  function label(e, put) {
    const o = on.view?.(e);
    if (!o) return;
    let y = e.open ? e.y + 66 : e.oy - 98,
      x = e.open ? e.x : e.ox;
    const ty = y,
      tx = x;
    ctx.font = '700 17px "PT Sans",sans-serif';
    const w1 = e.open ? 0 : ctx.measureText(o.top).width,
      w2 = ctx.measureText(o.gift).width + 26,
      w = Math.max(w1, w2) + 26,
      h = e.open ? 34 : 54,
      k = base * cam.z,
      hw = vw / 2 / k,
      hh = vh / 2 / k;
    x = clamp(x, cam.x - hw + w / 2 + 8, cam.x + hw - w / 2 - 8);
    y = clamp(y, cam.y - hh + (api.top + 8) / k + h / 2, cam.y + hh - 100 / k - h / 2);
    while (put.some(p => Math.abs(p.x - x) < (p.w + w) / 2 + 6 && Math.abs(p.y - y) < (p.h + h) / 2 + 6)) y += 12;
    put.push({ x, y, w, h });
    Object.assign(e, { lx: x, ly: y, lw: w, lh: h });
    if (hyp(tx - x, ty - y) > 60) {
      const a = Math.atan2(ty - y, tx - x),
        q = Math.min((w / 2 + 3) / Math.abs(Math.cos(a) || 1e-6), (h / 2 + 3) / Math.abs(Math.sin(a) || 1e-6));
      ctx.save();
      ctx.translate(x + Math.cos(a) * q, y + Math.sin(a) * q);
      ctx.rotate(a);
      ctx.fillStyle = '#f0b45c';
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.lineTo(-3, -8);
      ctx.lineTo(-3, 8);
      ctx.fill();
      ctx.restore();
    }
    box(x, y, w, h, 'rgba(32,17,27,.92)', e.open ? '#8fc06a' : { easy: '#8fc06a', hard: '#f0b45c', no: '#e0644e' }[o.tone]);
    ctx.textBaseline = 'middle';
    if (!e.open) {
      ctx.textAlign = 'center';
      ctx.fillStyle = { easy: '#c9eda6', hard: '#ffd596', no: '#ffb0a0' }[o.tone];
      ctx.fillText(o.top, x, y - 12);
    }
    const yy = e.open ? y : y + 13;
    ctx.drawImage(img[o.icon], x - w2 / 2, yy - 11, 22, 22);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff3d3';
    ctx.fillText(o.gift, x - w2 / 2 + 27, yy + 1);
  }
  // Подсказка жеста поверх преграды
  function guide() {
    const o = cast.ob,
      p = still ? 0.5 : 0.5 + Math.sin(T * 4) * 0.5;
    ctx.lineCap = 'round';
    if (cast.spell === 'fire') {
      ctx.lineWidth = 9;
      ctx.strokeStyle = 'rgba(32,17,27,.6)';
      ctx.beginPath();
      ctx.arc(o.ox, o.oy - 6, 98, 0, 7);
      ctx.stroke();
      ctx.strokeStyle = '#ffb24d';
      ctx.beginPath();
      ctx.arc(o.ox, o.oy - 6, 98, -1.57, -1.57 + 6.283 * cast.prog);
      ctx.stroke();
      if (!down) {
        ctx.fillStyle = `rgba(255,178,77,${0.2 + p * 0.3})`;
        ctx.beginPath();
        ctx.arc(o.ox, o.oy - 6, 30 + p * 12, 0, 7);
        ctx.fill();
      }
    }
    if (cast.spell === 'telekinesis')
      for (const d of [-1, 1]) {
        const x = o.ox - o.uy * d * 118,
          y = o.oy + o.ux * d * 118;
        ctx.setLineDash([9, 9]);
        ctx.lineWidth = 4;
        ctx.strokeStyle = `rgba(127,240,224,${0.45 + p * 0.5})`;
        ctx.beginPath();
        ctx.arc(x, y, 38, 0, 7);
        ctx.stroke();
        ctx.setLineDash([]);
        const a = Math.atan2(o.ux * d, -o.uy * d);
        ctx.save();
        ctx.translate(o.ox + (x - o.ox) * (0.45 + p * 0.1), o.oy + (y - o.oy) * (0.45 + p * 0.1));
        ctx.rotate(a);
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(-10, -12);
        ctx.lineTo(4, 0);
        ctx.lineTo(-10, 12);
        ctx.stroke();
        ctx.restore();
      }
    if (cast.spell === 'life') {
      const g = o.grow[cast.stroke] || 0,
        a = -66 + 132 * g;
      ctx.setLineDash([3, 13]);
      ctx.lineWidth = 7;
      ctx.strokeStyle = `rgba(214,255,150,${0.5 + p * 0.5})`;
      ctx.beginPath();
      ctx.moveTo(o.ox + o.ux * a, o.oy + o.uy * a);
      ctx.lineTo(o.ox + o.ux * 70, o.oy + o.uy * 70);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#d6ff96';
      ctx.beginPath();
      ctx.arc(o.ox + o.ux * a, o.oy + o.uy * a, 11 + p * 5, 0, 7);
      ctx.fill();
      ctx.strokeStyle = '#d6ff96';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(o.ox + o.ux * 70, o.oy + o.uy * 70, 15, 0, 7);
      ctx.stroke();
    }
    if (cast.spell === 'astral' && !down) {
      ctx.lineWidth = 8;
      ctx.strokeStyle = `rgba(232,218,255,${0.4 + p * 0.5})`;
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) ctx.lineTo(o.ox - 62 + i * 3.1, o.oy + Math.sin(i * 0.62) * 26);
      ctx.stroke();
    }
    if (cast.spell === 'astral') {
      ctx.fillStyle = '#e8daff';
      ctx.font = '700 18px "PT Sans",sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(Math.round((cast.prog / 0.84) * 100) + '%', o.ox, o.oy - 104);
    }
  }

  function resize() {
    const b = cv.getBoundingClientRect();
    if (!b.width) return;
    dpr = Math.min(2, devicePixelRatio || 1);
    vw = b.width;
    vh = b.height;
    cv.width = Math.round(vw * dpr);
    cv.height = Math.round(vh * dpr);
    base = Math.max(vw / 440, vh / H);
  }
  const wake = () => {
    if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  };
  function enter(glade, v, team, handlers) {
    on = handlers;
    still = motionOff();
    build(glade, v);
    parts = [];
    floats = [];
    air = [];
    cast = null;
    down = null;
    keys.clear();
    Object.assign(hero, { x: sc.entry.x, y: sc.entry.y - 20, path: [], goal: null, face: 'up', flip: false });
    trail = Array.from({ length: 24 }, (_, i) => ({ x: hero.x, y: Math.min(H - 24, hero.y + i * 5) }));
    pets = team.map((id, i) => ({ id, x: hero.x + (i - 1) * 40, y: hero.y + 26, walked: 0, flip: false }));
    fade = -1;
    active = true;
    resize();
    cam.z = 1;
    cam.x = hero.x;
    cam.y = H - vh / 2 / base;
    go(sc.entry.x, sc.entry.y - 110);
    wake();
  }
  const api = {
    speed: 1,
    top: 70,
    load,
    enter,
    startCast,
    stopCast,
    float,
    burst,
    spark,
    img,
    hero,
    dark: f => {
      on.dark = f;
      if (fade <= 0) fade = 0.001;
    },
    pause: value => {
      active = !value && !!sc;
      if (value) {
        down = null;
        keys.clear();
      } else if (active) wake();
    },
    walkTo: t => {
      const p = t.slot && t.open ? t : reach(t);
      go(p.x, p.y, t);
    },
    screen: (x, y) => {
      const b = cv.getBoundingClientRect(),
        k = base * cam.z;
      return { x: b.left + vw / 2 + (x - cam.x) * k, y: b.top + vh / 2 + (y - cam.y) * k };
    },
    get scene() {
      return sc;
    },
    get casting() {
      return cast;
    },
  };
  bind();
  new ResizeObserver(() => {
    resize();
    if (!active && sc && cv.clientWidth) draw();
  }).observe(cv);
  return api;
}
