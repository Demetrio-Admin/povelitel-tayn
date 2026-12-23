import { DISPLAY_SIZE } from '../config/assets.manifest.js';
import { PLAYER } from '../config/game.config.js';
import { HEROES, heroById } from '../config/heroes.js';
import { WALK_FRAME, walkSheetsFor, walkFrameIndex } from '../config/hero.walk.js';
import { mulberry32 } from '../world/geometry.js';
import { art, bounds, props, terrain, interior, homeEntry, bubble, patient, villagers, spring, greenhouseNode, entities, workTables, stockDesk, brewDesk,
  keptClear, estateSites, salesCart, villageDressing, millWheel } from './worldData.js';
import { distToRoad, distToWater } from '../world/terrain.js';
import { springArt, shrine, foxCache, stones, sockets, braziers, fireHeat, socketAt } from './springWorld.js';
import { HOME_ART, PORCH_ART, SCENE_ART, SCENE_LAYOUT, SCENE_WIDTH, SCENE_HEIGHT, HOLD_MS, CHAMBER_CACHE } from './expansionWorld.js';
import { FOREST_WORKS, FOREST_FX, FOREST_HOUSE_DOOR_X, inForestHouse } from './forestWorld.js';
import { hasExpansionUpgrade } from './expansionEconomy.js';
import { shelfUsed, runePoint } from './packEffects.js';

// A repair is not a new whole house. Keep each physical part independent
// even on old ledgers where the shop front was bought before the roof.
const visibleRepairs = ['floor','window','roof','facade','showcase','workshop','stocktable','land',
  'greenhouse','gemfloor','gemwindow','gemroof','gemglass','enchantedhearth','alchemy','capacity'];
const packLooks = ['firstBrew','marketStall','warmHome','luxuryHome','greenCorner','runeBed',
  'masterGreenhouse','forestPack','dockWarehouse','guild'];
export function homeVisual(s, after) {
  const h = { hearth: !!s.free?.upgrades?.hearth || after === 'hearth' };
  for (const id of visibleRepairs) h[id] = id === after || hasExpansionUpgrade(s, id);
  for (const id of packLooks) if(id===after || s.rubleOwned?.[id]) h[id]=true;
  // The result preview always includes the prerequisite, even on a newly
  // unlocked tab. It never writes to the actual save or its project timers.
  if (h.gemfloor) h.floor = true;
  if (h.gemwindow) h.window = true;
  if (h.gemroof) h.roof = true;
  if (h.gemglass) h.greenhouse = true;
  if (h.greenhouse) h.land = true;
  if (h.alchemy) h.workshop = true;
  return h;
}
const estatePath = name => 'assets/economy/expansion/' + name + '.webp';
export function estateAssets(h) {
  const files = [['exp-house-1', HOME_ART[0]]];
  if (h.window || h.roof || h.warmHome) files.push(['exp-house-2', HOME_ART[1]]);
  if (h.facade || h.showcase) files.push(['exp-house-3', HOME_ART[2]]);
  if (h.gemroof) files.push(['porch-premium', PORCH_ART.premium]);
  if (h.floor && !h.gemfloor) files.push(['parquet', estatePath('parquet')]);
  for (const key of ['gemfloor','gemwindow','gemroof','gemglass']) if (h[key]) files.push([key, estatePath(key)]);
  if (h.land && !h.gemglass) files.push(['greenhouse', estatePath('greenhouse')]);
  if (h.land && !h.greenhouse) files.push(['glassframe', estatePath('glassframe')]);
  if(h.luxuryHome){
    files.push(['pack-cabinet','assets/city-interiors/coven_cabinet.webp']);
    if(!h.gemwindow) files.push(['gemwindow',estatePath('gemwindow')]);
  }
  if(h.greenCorner || h.masterGreenhouse)files.push(['pack-garden','assets/economy/late/glassseedbed.webp']);
  if(h.luxuryHome)files.push(['pack-lamp','assets/economy/late/lamp.webp']);
  if(h.marketStall || h.firstBrew)files.push(['pack-shelf','assets/economy/late/swamp-rack.webp']);
  if(h.dockWarehouse) files.push(['pack-warehouse','assets/economy/late/warehouse.webp']);
  if (h.stocktable || h.warmHome) files.push(['coven_table', estatePath('coven_table')]);
  if (h.workshop) files.push(['society_workbench', estatePath('society_workbench')]);
  if (h.alchemy || h.capacity || h.firstBrew || h.marketStall) {
    files.push(['flask-blue','assets/sprites/icon_potion_mana.webp'], ['flask-gold','assets/sprites/icon_potion_warm.webp']);
  }
  if (h.enchantedhearth) files.push(['sapphire','assets/sprites/icon_sapphire.webp']);
  return files;
}

const previewJobs = new WeakMap();
export async function estatePreview(previewArt, canvas, s, afterId, focusId) {
  if (!canvas || !previewArt) return;
  const home = homeVisual(s, afterId), a = { ...previewArt };
  previewJobs.set(canvas, home);
  if(packLooks.includes(afterId)) s={...s,rubleOwned:{...s.rubleOwned,[afterId]:true}};
  if(focusId==='masterGreenhouse')home.land=home.greenhouse=true;
  const files=estateAssets(home);
  if(['marketStall','guild'].includes(focusId)) files.push(['late-shop','assets/economy/late/shop.webp']);
  if(focusId==='forestPack') files.push(['forest-nursery-empty','assets/economy/late/forest-nursery-empty.webp']);
  if(focusId==='dockWarehouse') files.push(['swamp-cottage','assets/economy/late/swamp-cottage.webp']);
  await Promise.all(files.map(async ([key, file]) => {
    if (!a[key]) a[key] = await loadOptionalArt(file);
  }));
  if (previewJobs.get(canvas) !== home) return;
  renderEstatePreview(canvas, a, s, home, focusId);
}

export const HUT_BAKED_ART = {
  'hut-room': 'assets/economy/world/hut-room.webp',
  'hut-boat': 'assets/economy/world/hut-boat.webp',
};

// Keep originals by key so a bounded opening and the full map can share
// in-flight decodes. They use the same source assets at their original sizes.
export function createSurfaceArt(trial7, heroId) {
  const files = trial7 ? { ...art, ...springArt } : { ...art };
  if (heroId) for (const other of HEROES) {
    if (other === heroById(heroId)) continue;
    for (const key of Object.values(other.textures)) delete files[key];
    for (const key of Object.values(walkSheetsFor(other.id))) delete files[key];
  }
  const full = Object.keys(files);
  Object.assign(files, HUT_BAKED_ART);
  const images = { trial7 }, requests = new Map();
  async function load(keys = full, onProgress) {
    const list = [...new Set(keys)];
    let done = 0;
    const tick = () => onProgress?.(++done / list.length);
    await Promise.all(list.map(key => {
      if (!files[key]) throw new Error('Unknown world art: ' + key);
      if (images[key]) return tick();
      if (requests.has(key)) return requests.get(key).then(tick);
      const request = loadOptionalArt(files[key]).then(img => {
        if (!img) throw new Error('Missing world art: ' + files[key]);
        images[key] = img;
        if (key === 'life_leaf') images[key] = autumnLeaf(img);
        if (key === 'cobweb') images.silk = silverWeb(img);
      }).catch(error => {
        requests.delete(key);
        throw error;
      });
      requests.set(key, request);
      return request.then(tick);
    }));
    return images;
  }
  return { images, load };
}

// The original leaf is a tint mask. A single shared autumn palette keeps
// the floor litter and the windblown leaves from looking like snow.
function autumnLeaf(image) {
  const leaf = document.createElement('canvas');
  leaf.width = image.width; leaf.height = image.height;
  const ctx = leaf.getContext('2d');
  ctx.drawImage(image, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  const gradient = ctx.createLinearGradient(0, 0, leaf.width, leaf.height);
  gradient.addColorStop(0, '#ffb733'); gradient.addColorStop(1, '#a24513');
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, leaf.width, leaf.height);
  return leaf;
}

// At 1x pixel density, widen the silver web highlights on the wall.
function silverWeb(image) {
  const silk = document.createElement('canvas');
  silk.width = image.width; silk.height = image.height;
  const sc = silk.getContext('2d');
  for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) sc.drawImage(image, dx, dy);
  sc.globalCompositeOperation = 'source-in';
  sc.fillStyle = '#fff4d8'; sc.fillRect(0, 0, silk.width, silk.height);
  return silk;
}

const tau = Math.PI * 2;
const mix = (lo, hi, r) => lo + (hi - lo) * r;
function oval(c, x, y, w, h, color) {
  c.fillStyle = color;
  c.beginPath(); c.ellipse(x, y, w, h, 0, 0, tau); c.fill();
}
function glow(c, x, y, radius, color) {
  const g = c.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, color); g.addColorStop(1, 'transparent');
  c.fillStyle = g; c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}
// Every world prop has an independent bottom-centre anchor. Fit its natural
// aspect inside the art box; image padding or a tall phone never widens it.
function sprite(c, img, x, y, boxW, boxH, flipped = false, shadow = true) {
  const scale = Math.min(boxW / img.width, boxH / img.height);
  const w = scale * img.width, h = scale * img.height;
  if (shadow) oval(c, x, y - h * .06, w * .4, Math.min(16, h * .10), '#150f125c');
  c.save();
  c.translate(x, y);
  if (flipped) c.scale(-1, 1);
  c.drawImage(img, -w / 2, -h, w, h);
  c.restore();
}

function tile(c, image, targetWidth) {
  const pattern = c.createPattern(image, 'repeat');
  const scale = targetWidth / image.width;
  pattern.setTransform({ a: scale, b: 0, c: 0, d: scale, e: 0, f: 0 });
  return pattern;
}

// Feather opposite edges across a narrow strip in each axis. A simple
// mirrored tile would leave pairs of identical leaves beside each other.
const seamlessTiles = new WeakMap();
function seamless(image) {
  const cached=seamlessTiles.get(image);
  if(cached)return cached;
  const tile = document.createElement('canvas');
  const d = Math.floor(Math.min(image.width, image.height) * .11);
  tile.width = image.width - d; tile.height = image.height - d;
  const c = tile.getContext('2d');
  c.drawImage(image, 0, 0);
  for (const side of [true, false]) {
    const strip = document.createElement('canvas');
    strip.width = side ? d : tile.width; strip.height = side ? tile.height : d;
    const sc = strip.getContext('2d');
    sc.drawImage(image, side ? -tile.width : 0, side ? 0 : -tile.height);
    sc.globalCompositeOperation = 'destination-in';
    const alpha = sc.createLinearGradient(0, 0, side ? d : 0, side ? 0 : d);
    alpha.addColorStop(0, '#fff'); alpha.addColorStop(1, 'transparent');
    sc.fillStyle = alpha; sc.fillRect(0, 0, strip.width, strip.height);
    c.drawImage(strip, 0, 0);
  }
  seamlessTiles.set(image,tile);
  return tile;
}

function terrainLayer(c, a) {
  const { w, h } = bounds;
  c.save();
  c.translate(0, 3450 - bounds.y);
  c.fillStyle = tile(c, seamless(a.meadow), 830);
  c.fillRect(0, bounds.y - 3450, w, h);
  c.restore();
  c.translate(-bounds.x, -bounds.y);
  const rnd = mulberry32(298);
  c.save();
  c.globalAlpha = .68;
  for (let i = 0; i < 95; i++) {
    glow(c, rnd() * w, 3650 + rnd() * 1660, 58 + rnd() * 271, i % 3 ? '#28153245' : '#fdb54555');
  }
  c.restore();

  // Feather the original Catmull–Rom roads, then overlay the main texture
  // continuously across the junctions rather than drawing square seams.
  const path = new Path2D();
  for (const { poly } of terrain.roads) {
    path.moveTo(...poly[0]);
    for (let i = 1; i < poly.length; i++) path.lineTo(...poly[i]);
    path.closePath();
  }
  const ground = tile(c, seamless(a.path), 595);
  c.save(); c.lineJoin = 'round'; c.lineCap = 'round';
  // Dirt and loose leaves stop on dry land even where neighbouring splines
  // overlap. Bridges, docks and the wheel have their own distinct layers.
  const land = new Path2D();
  land.rect(bounds.x,bounds.y,w,h);
  for (const { poly } of terrain.waters) {
    land.moveTo(...poly[0]);
    for (const p of poly.slice(1)) land.lineTo(...p);
    land.closePath();
  }
  c.clip(land,'evenodd');
  c.strokeStyle = ground;
  for (const px of [58,42,30,18,8]) {
    c.globalAlpha = .085 + (58 - px) / 170;
    c.lineWidth = px; c.stroke(path);
  }
  c.fillStyle = ground; c.globalAlpha = .8; c.fill(path);
  for (const { poly } of terrain.roads) {
    for (const [x, y] of poly) {
      if (y < 3390 || y > 4887 || rnd() < .63) continue;
      const d = 3 + rnd() * 6;
      if (rnd() < .29) {
        sprite(c, a.life_leaf, x + rnd() * 25 - 10, y + rnd() * 14, d * 1.6, d, rnd() < .5, false);
      } else {
        const px = x + rnd() * 26 - 13;
        oval(c, px, y + 1.8, d * .48, d * .34, '#23181761');
        oval(c, px, y, d * .43, d * .32, rnd() < .5 ? '#bc957043' : '#f7cb7545');
      }
    }
  }
  c.restore();
  paintCreeks(c,a);
}

function paintCreeks(c,a) {
  const water=tile(c,seamless(a.water),512), shore=mulberry32(2731);
  for(const {poly} of terrain.waters){
    const bank=new Path2D();
    bank.moveTo(...poly[0]);
    for (const p of poly.slice(1))bank.lineTo(...p);
    bank.closePath();
    c.save();c.lineJoin=c.lineCap='round';
    // Grass and silt blend with the shallow edge, without a dark contour
    // or a continuous ring of equally spaced rocks. Water remains the
    // exact collision contour, not a rescaled image.
    for(const [w,color] of [[43,'#69703829'],[27,'#af986038'],[11,'#645a336c']]){
      c.lineWidth=w;c.strokeStyle=color;c.stroke(bank);
    }
    c.fillStyle=water;c.fill(bank);c.clip(bank);
    for (const [w,ink] of [[48,'#88a46b1c'],[36,'#96ac7031'],[26,'#a8b67e30'],[15,'#afc58436']]) {
      c.lineWidth=w;c.strokeStyle=ink;c.stroke(bank);
    }
    c.lineWidth=2.2;c.strokeStyle='#d3e2be69';
    for(let i=0;i<poly.length;i+=7){
      if(poly[i][1]<3450 || poly[i][1]>4780 || shore()<.61)continue;
      const [x,y]=poly[i], [x1,y1]=poly[(i+2+Math.floor(shore()*3))%poly.length];
      c.beginPath();c.moveTo(x,y);c.quadraticCurveTo((x+x1)*.5+2,(y+y1)*.5,x1,y1);c.stroke();
    }
    c.restore();
  }
}

const foliage = new Map();
function forestLayout(trial7) {
  if (foliage.has(trial7)) return foliage.get(trial7);
  const rnd = mulberry32(117);
  const trees = ['maple', 'pine', 'red-maple', 'forest-pine', 'maple', 'gold-oak', 'pine', 'birch'];
  const oldTrees = { tree_dark_01: 'pine', tree_dark_02: 'forest-cedar', tree_autumn_01: 'maple', tree_autumn_02: 'red-maple', birch_01: 'gold-oak' };
  const vegetation = [];
  function tree(x, y, size, key) {
    vegetation.push({ x, y, k: key || trees[Math.floor(rnd() * trees.length)], w: size * .96, h: size, f: rnd() < .5 });
  }
  // The hero cannot walk in the forest backdrop. Clear a visible opening along
  // the existing side trail and leave the banks and house centre unobstructed.
  for (let y = bounds.y; y < bounds.y + bounds.h + 270; y += 86) {
    for (let x = -50; x < bounds.w + 100; x += 103) {
      const px = x + rnd() * 57, py = y + rnd() * 56;
      const pocket = py >= 3530 && py <= 4145 && px >= 153 && px <= 620;
      const yard = py > 4100 && py < 5090 && px > 95 && px < 1830;
      const village = py > 3500 && py < 5065 && px > 1810 && px < 2940;
      const stream = py > 3200 && py < 4270 && px >= 610 && px <= 935;
      const cottage = py >= 4820 && py <= 5490 && px > 546 && px < 1254;
      if (pocket || yard || stream || cottage || village || distToWater(terrain,px,py,95)<62) continue;
      if (py>3400 && py<4940 && (distToRoad(terrain,px,py,115)<83 || keptClear.some(p=>Math.hypot(p.x-px,p.y-py)<148))) continue;
      tree(px, py, 209 + rnd() * 101);
    }
  }
  for (const p of props) {
    const [w, h] = DISPLAY_SIZE[p.k] || [66, 64];
    if (p.fill) {
      if (p.y < 4080 || (p.x > 140 && p.x < 1660 && p.y < 5010)) continue;
      tree(p.x, p.y, h * (p.s || 1) * 1.16, oldTrees[p.k] || p.k);
    } else {
      const k = p.k.startsWith('flower') && rnd() < .8 ? 'flora' : p.k.startsWith('bush') ? 'bush' : p.k;
      const s = (p.s || 1) * (k === 'flora' ? 1.67 : 1);
      vegetation.push({ ...p, k, w: s * w, h: s * h });
    }
  }
  // Cluster cover around copses, homes and banks, with open grass between.
  // No procedural objects in the player-built parcels or the swept lanes.
  const cover = [[345,4280,128,144,14],[576,4186,95,98,11],[214,4647,160,119,13],
    [756,4680,100,95,8],[1100,4770,145,54,10],[1410,4160,230,151,27],
    [1890,4134,145,130,15],[2110,3960,115,100,13],[2320,4260,139,133,14],
    [2585,4120,224,91,16],[2807,4304,95,134,13],[1877,4730,164,103,13]];
  const protectedLand=keptClear.concat(villagers,villageDressing.map(([,x,y,w])=>({x,y,w})));
  for(const [cx,cy,rx,ry,n] of cover) for(let j=0;j<n;j++){
    const theta=rnd()*tau, d=Math.sqrt(rnd()), x=cx+Math.cos(theta)*rx*d, y=cy+Math.sin(theta)*ry*d;
    if(distToRoad(terrain,x,y,83)<35 || distToWater(terrain,x,y,85)<41 ||
       protectedLand.some(p=>Math.abs(p.x-x)<Math.max(31,(p.w||60)*.55) && Math.abs(p.y-y)<53))continue;
    const h=21+rnd()*56, k=j%4===0?'bush':j%4===2?'flower_white_01':'flora';
    vegetation.push({x,y,k,w:h*(1.12+rnd()*.40),h,f:rnd()<.5});
  }
  // Reeds follow the true bank curve; alternate stones with stretches of
  // clear water so they look like natural deposits, not a retaining fence.
  for(const stream of terrain.waters) for(let i=0;i<stream.poly.length;i++){
    const [x,y]=stream.poly[i];
    if (y<3470 || y>4900 || i%6!==0 || rnd()<.5 ||
      x>633 && x<900 && y>4040 && y<4250 ||
      x>2710 && x<2910 && y>3460 && y<3690)continue;
    const stone=rnd()<.28;
    vegetation.push({x,y:y+4,k:stone?'rock_medium_01':'reeds_01',w:38+rnd()*30,h:36+rnd()*34});
    if(stone && rnd()<.5){
      vegetation.push({x:x+14,y:y+12,k:'rock_small_01',w:32+rnd()*12,h:22+rnd()*7});
    }
  }
  const visible = [];
  for (const p of vegetation.sort((a, b) => a.y - b.y)) {
    if (trial7 && p.x > 1930 && p.x < 2920 && p.y > 4710 && p.y < 5520) continue;
    // Thin the stand on the eastern bank, leaving existing trees and flowers
    // everywhere else at their original seeded positions.
    if (p.y > 3840 && p.y < 4130 && p.x > 1130 && p.x < 1620 && p.h > 85) continue;
    if (p.h > 86 && p.y >= 3540 && p.y <= 4882 && distToRoad(terrain, p.x, p.y) < 70) continue;
    // Keep procedural canopies outside the walkable southern edge. Their
    // trunks are always behind the map boundary, not on collectable plots.
    if (p.h > 105 && p.x > 115 && p.x < 1910 && p.y > 4840 && p.y-p.h < 4770) continue;
    if (p.y > 3460 && (p.k === 'bush' || p.k === 'flora' || p.k.startsWith('flower')) &&
      (distToRoad(terrain,p.x,p.y-p.h*.30,90)<18 || distToWater(terrain,p.x,p.y,85)<22))continue;
    if (p.h>94 && protectedLand.some(q=>Math.abs(q.x-p.x)<(q.w||55)*.5+45 &&
         p.y-p.h*.59<q.y && p.y>q.y-44))continue;
    visible.push(p);
  }
  foliage.set(trial7, visible);
  return visible;
}

// A conservative box includes shadows, glow and at least one source pixel
// beyond an edge. Positions, sizes, seed and paint order are unchanged.
export function artOverlaps(area, x, y, w, h, padding = 2) {
  return !area || x + w / 2 + padding >= area.x && x - w / 2 - padding <= area.x + area.w
    && y + padding >= area.y && y - h - padding <= area.y + area.h;
}
function forest(c, a, area) {
  for (const p of forestLayout(a.trial7)) {
    if (!artOverlaps(area, p.x, p.y, p.w, p.h, Math.max(p.light || 0, 4))) continue;
    sprite(c, a[p.k], p.x, p.y, p.w, p.h, p.f, p.h > 85);
    if (p.light) glow(c, p.x, p.y - p.h * .75, p.light, '#ffb2396b');
  }
}

// Shallow forecourts complete a visual entrance without moving the real
// approach. Feathered clipped texture, then a short cluster of old pavers.
function dressedGround(c,a,x,y,rx,ry,angle=0,pave=false) {
  c.save();
  c.translate(x,y);c.rotate(angle);
  c.save();c.scale(1,ry/rx);
  glow(c,0,0,rx,'#422a1b99');
  c.restore();
  c.fillStyle=tile(c,seamless(a.path),245);
  for (const [scale,alpha] of [[.98,.14],[.88,.18],[.77,.25],[.64,.34]]) {
    c.globalAlpha=alpha;
    c.beginPath();c.ellipse(0,0,rx*scale,ry*scale,0,0,tau);c.fill();
  }
  c.globalAlpha=1;
  if(pave){
    const rand=mulberry32(Math.floor(x+y*11));
    for(let i=0;i<15;i++) {
      const dx=(rand()-.5)*rx*1.35,dy=(rand()-.5)*ry*1.26,h=2.3+rand()*2.2,w=h*(1.85+rand());
      oval(c,dx,dy+1,w,h,'#463729be');oval(c,dx-1,dy,w*.92,h*.78,'#b0986e8a');
    }
  }
  c.restore();
}

function paintForecourts(c,a) {
  for(const { home:p } of villagers)
    dressedGround(c,a,p.x,p.y+23,p.w*.53,58,.04,true);
  for (const [id,p] of Object.entries(estateSites)){
    const plot=id==='trade-log' || id==='trade-hive';
    dressedGround(c,a,p.x,p.y+13,p.w*(plot?.76:.72),plot?44:54,plot?-.12:.11,!plot);
  }
  dressedGround(c,a,salesCart.x-57,salesCart.y-6,184,76,-.06,true);
  dressedGround(c,a,homeEntry.x,homeEntry.apron+55,94,119,.02,true);
  paintDoorstep(c,a);
  // Edge stones mark the shady mushroom nursery without blocking the
  // garden side track. Same position whether the log is built or not.
  const log=estateSites['trade-log'], r=mulberry32(422);
  for(let i=0;i<16;i++){
    const theta=(i+.5)*tau/16;
    if(theta>.9 && theta<2.32)continue;
    const x=log.x+Math.cos(theta)*94, y=log.y-21+Math.sin(theta)*37;
    const w=12+r()*13;
    sprite(c,a.rock_medium_01,x,y,w,w*.64,i%2,false);
    if(i===1||i===13)sprite(c,a.flora,x+8,y,45,38,i%2,false);
  }
}

// Composited once into the terrain. No per-frame foliage simulation or
// extra full-size textures; the trail enters along the walkable west bank.
function paintCove(c, a) {
  const random = mulberry32(731), { x, y } = shrine;
  glow(c, x, y, 465, '#1b293f8c');
  c.save();
  c.lineCap = c.lineJoin = 'round';
  c.strokeStyle = tile(c, seamless(a.path), 585);
  for (const width of [168,138,110,87,68]) {
    c.globalAlpha = width > 103 ? .095 : .26;
    c.lineWidth = width;
    c.beginPath(); c.moveTo(2152, 4485);
    c.bezierCurveTo(2240, 4624, 2085, 4760, 2130, 5060);
    c.bezierCurveTo(2209, 5227, 2428, 5198, 2610, 5178); c.stroke();
  }
  c.restore();
  glow(c, x, y + 93, 305, '#ffb05461');
  const row = [];
  for (let i = 0; i < 38; i++) {
    const side = i % 2 ? -1 : 1;
    const px = x + side * (371 + random() * 130);
    const py = 4780 + i * 21;
    row.push([px, py, 226 + random() * 112]);
  }
  for (let i = 0; i < 13; i++) row.push([x - 414 + i * 70, 5517 + random() * 77, 212 + random() * 84]);
  for (const x0 of [2330, 2488, 2622, 2764]) row.push([x0, 4745 + random() * 36, 216 + random() * 60]);
  for (const [px, py, size] of row.sort((a, b) => a[1] - b[1])) {
    const kind = ['gold-oak', 'red-maple', 'forest-pine', 'maple'][Math.floor(random() * 4)];
    sprite(c, a[kind], px, py, size, size, random() < .5);
  }
  for (let i = 0; i < 46; i++) {
    const angle = random() * tau, span = random() * 41;
    const px = x + Math.cos(angle) * (306 + span);
    const py = y - 25 + Math.sin(angle) * (304 + span);
    if (px<2215 && py>4780 || py>5128 && py<5240 ||
        Math.hypot(px-foxCache.x,py-foxCache.y)<118) continue;
    const size = 25 + random() * 62;
    sprite(c, i % 3 ? a.flora : a.bush, px, py, size * 1.33, size, i % 2, false);
  }
}

// Asset and geometry are shared by the cropped startup and the full plate.
const boatBox = [751.5, 4190, 217, 122];
const wheelBox = [millWheel.x, millWheel.y+millWheel.h/2, millWheel.w, millWheel.h];
const axleRock = [millWheel.x-61, millWheel.y+79, 53, 42];
const ovenBox = [2520,4316,121,152];
const iceBox = [spring.x,spring.y,spring.w,spring.h];
const millHomes = villagers.map(({home})=>home);
const orderedDressing = [...villageDressing].sort((a,b)=>a[2]-b[2]);
const touchesDressing = (area,[key,x,y,w,h])=>artOverlaps(area,x,y,w,h,key==='city_walk_lamp'?88:4);
const touchesHome = (area,{x,y,w,h})=>artOverlaps(area,x,y,w,h,34);

// One transparent atlas: the wheel is separate, so the repair actually starts
// the mill. The boat is tied to the landing, not a walkable bridge across land.
function paintVillage(c, a, area) {
  paintForecourts(c,a);
  if (artOverlaps(area,...boatBox,98)) {
    oval(c, 746, 4134, 102, 39, '#16211b68');
    if (artOverlaps(area,...boatBox)) {
      if (area) c.drawImage(a['hut-boat'], 643, 4068);
      else c.drawImage(a.riverside, 162, 722, 928, 521, 643, 4068, 217, 122);
    }
  }
  for (const p of millHomes) {
    if (!touchesHome(area,p)) continue;
    oval(c, p.x, p.y - 17, p.w * .48, 34, '#23151370');
    if (p.k === 'mill') c.drawImage(a.riverside, 3, 0, 780, 668, p.x - p.w / 2, p.y - p.h, p.w, p.h);
    else sprite(c, a[p.k], p.x, p.y, p.w, p.h, false, false);
  }
  for (const row of orderedDressing) {
    if (!touchesDressing(area,row)) continue;
    const [key,x,y,w,h]=row;
    sprite(c, a[key], x, y, w, h);
    if (key === 'city_walk_lamp') glow(c, x, y - 112, 82, '#ffbe5a96');
  }
  // Wood bearing joins the house beam to the stream wheel. Rotor water is
  // painted below, the timbers and the two rocks physically on the bank.
  const {x,y}=millWheel;
  c.lineCap='round';
  for(const [dy,w,color] of [[8,18,'#38241b'],[4,10,'#7f5736'],[1,3,'#b78d59']]){
    c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(x-91,y+dy);c.lineTo(x-3,y+dy+6);c.stroke();
  }
  oval(c,x-62,y+79,18,15,'#2c221baf');
  if (artOverlaps(area,...axleRock)) sprite(c,a['moss-rock'],...axleRock,false,false);
}

export function paintVillageLife(c, a, s, t, area) {
  if (s.stage !== 'free' && artOverlaps(area,...iceBox)) sprite(c, a.ice,...iceBox);
  const helped = id => s.village?.[id]?.count > 0;
  if (s.free?.chapter && !s.free.chapter.done.includes('agafya')) {
    for (const x of [1668, 1844]) glow(c, x, 4132, 55 + Math.cos(t * 3) * 3, '#ffb248b5');
  }
  const running = s.free?.expansion ? s.free.expansion.mill.done : helped('miller');
  if (artOverlaps(area,...wheelBox,48)) {
    c.save();
    const {x:wheelX,y:wheelY,w:wheelW,h:wheelH}=millWheel;
    oval(c,wheelX,wheelY+87,66,21,'#142d27a6');
    c.translate(wheelX,wheelY);
    if (running) c.rotate(t * .69);
    c.drawImage(a.riverside,785,143,464,486,-wheelW*.5,-wheelH*.5,wheelW,wheelH);
    c.restore();
    if (running) for (let i = 0; i < 12; i++) {
      const u = (i * .28 + t * .88) % 1;
      oval(c,wheelX-22+(i%6)*9+u*5,wheelY+83+u*69,12*(1-u),2,'#d9f9e4b7');
    }
  }
  const warm = helped('baker');
  if (artOverlaps(area,...ovenBox)) sprite(c, warm ? a['oven-lit'] : a.oven,...ovenBox);
  if (warm) glow(c, 2520, 4261, 95 + Math.sin(t * 3) * 5, '#ffad4c9a');
  if (helped('gardener')) sprite(c, a.city_walk_tree_plum, 1554, 4331, 137, 176);
  if (helped('scribe')) glow(c, 2103, 3864, 140 + Math.cos(t * 2) * 9, '#ffe08b8c');
}

// At the start every frame fits inside this crop; actors outside the same
// region cannot overlap the on-screen room. Include repair props so the
// last cleanup effect can finish even on a slow connection.
export function hutArt(state, area) {
  const keys = new Set(['meadow','path','water','life_leaf','floor','hut-room','cat','cat-play','hearth-broken','pot-old','cobweb','rubbish','broom',
    'rock_medium_01','flora','city_walk_woodpile']);
  for (const p of forestLayout(true)) {
    if (artOverlaps(area,p.x,p.y,p.w,p.h,Math.max(p.light||0,4))) keys.add(p.k);
  }
  for (const p of millHomes) if (touchesHome(area,p)) keys.add(p.k==='mill'?'riverside':p.k);
  for (const row of orderedDressing) if (touchesDressing(area,row)) keys.add(row[0]);
  if (artOverlaps(area,...boatBox)) keys.add('hut-boat');
  if (artOverlaps(area,...wheelBox,48)) keys.add('riverside');
  if (artOverlaps(area,...axleRock)) keys.add('moss-rock');
  if (artOverlaps(area,...ovenBox)) keys.add('oven');
  if (artOverlaps(area,...iceBox)) keys.add('ice');
  for (const p of entities(state,false,null)) {
    if (!hutActor(area,p)) continue;
    if (p.k) keys.add(p.k);
    if (p.id==='cart') keys.add('city_walk_cart');
  }
  for (const key of Object.values(heroById(state.hero).textures)) keys.add(key);
  // New games (and new-opening saves) show Goran with the robin at the porch
  // as soon as the hoop is found, possibly before the outdoor art arrives.
  if (state.hook || ['select', 'expulsion'].includes(state.stage)) keys.add('npc-goran').add('robin-hurt');
  return [...keys];
}

// The stall has a wagon to its left. Resident animation shifts at most
// 13 units. Include both limbs and their shadows in the visibility box.
export function hutActor(area,p) {
  return artOverlaps(area,p.x,p.y,p.w,p.h,22)
    || p.id==='cart' && artOverlaps(area,p.x+salesCart.wagon[0],p.y+salesCart.wagon[1],89,73,4);
}

function parquet(c, texture) {
  // Match the projected edges where the original boards meet the skirting.
  // Rasterise only when a finish changes; the regular draw is one blit.
  const y = 4995, height = 308;
  for (let dy = 0; dy < height; dy += 7) {
    const width = Math.round(472 + dy / height * 75);
    c.drawImage(texture, 0, dy / height * texture.height, texture.width, 7 / height * texture.height,
      900 - width / 2, y + dy, width, 7);
  }
  c.save();
  c.beginPath(); c.moveTo(664, y); c.lineTo(1136, y); c.lineTo(1174, y+height); c.lineTo(626, y+height);
  c.closePath(); c.clip();
  const shade = c.createRadialGradient(919, 5140, 40, 912, 5130, 290);
  shade.addColorStop(0, '#53210f23'); shade.addColorStop(.63, '#44181358'); shade.addColorStop(1, '#1e0e10cb');
  c.fillStyle = shade; c.fillRect(620, y, 560, height);
  const shadow = c.createLinearGradient(0, y, 0, y + height);
  shadow.addColorStop(0, '#261007a8'); shadow.addColorStop(.16, '#39170013');
  shadow.addColorStop(.85, '#39170013'); shadow.addColorStop(1, '#1b080e68');
  c.fillStyle = shadow; c.fillRect(620, y, 560, height);
  c.restore();
}

function paintDesk(c, a, p, alchemy = false) {
  const { k, x, y, w, h } = p;
  // Soft shadow under the table and two darker contact points directly
  // beneath the front feet. This is baked into the static room layer.
  c.save();
  c.translate(x, y - 4); c.scale(w * .65, 16);
  glow(c, 0, 0, 1, '#1d0a08d4');
  c.restore();
  const foot = w * (p === workTables.workshop ? .45 : .41);
  for (const dx of [-foot,foot]) oval(c, x + dx, y - 1, w * .083, 3, '#1a0809a1');
  sprite(c, a[k], x, y, w, h, false, false);
  if (alchemy) {
    glow(c, x + 17, y - 50, 42, '#8451f891');
    sprite(c, a['flask-blue'], x + 12, y - 38, 34, 34, false, false);
    sprite(c, a['flask-gold'], x + 32, y - 38, 27, 27, false, false);
  }
}

function paintDoorstep(c,a) {
  // One continuous construction: the flagstone foot meets a larch landing,
  // which extends past the sill under the roof, not a prop out in the road.
  const {x,sill,step}=homeEntry;
  c.save();c.translate(x,step);
  oval(c,7,30,73,55,'#1e180e86');
  for (const side of [-1,1]) {
    sprite(c,a.rock_medium_01,side*52,24,33,26,side===1,false);
    sprite(c,a.rock_medium_01,side*62,47,37,29,side===1,false);
  }
  const timber=tile(c,a.floor,148);
  const tread=(y,half,back)=>{
    const stone=new Path2D(`M${-half+7} ${y-3} L${half-8} ${y-2} L${half} ${y+4} L${half-3} ${back} L${-half} ${back} L${-half} ${y+2} Z`);
    c.fillStyle='#382b24';c.fill(stone);
    c.save();c.clip(stone);
    const g=c.createLinearGradient(0,y-3,0,y+11);
    g.addColorStop(0,'#d7b48a');g.addColorStop(.35,'#9b795a');g.addColorStop(.7,'#675144');g.addColorStop(1,'#44352c');
    c.fillStyle=g;c.fillRect(-half,y-4,2*half,15);
    const rand=mulberry32(73+y);
    for(let i=0;i<36;i++) {
      c.fillStyle=i%3?'#d296673d':'#3e2d2768';
      c.fillRect((rand()-.5)*half*2,y+rand()*11,2+rand()*6,1+rand()*1.7);
    }
    c.fillStyle='#46362d'; c.fillRect(-13 + (y%7),y-3,1.4,11);
    c.restore();
  };
  tread(-12,53,22);
  tread(2,56,31);
  const deck=new Path2D(`M-53 16 L53 16 L62 39 L60 ${sill-step+22} L-62 ${sill-step+22} L-60 39 Z`);
  c.strokeStyle='#352419';c.lineWidth=5;c.stroke(deck);
  c.fillStyle=timber;c.fill(deck);
  c.save();c.clip(deck);
  const sun=c.createLinearGradient(-34,16,14,sill-step+10);
  sun.addColorStop(0,'#f1bb8246');sun.addColorStop(.62,'#3f2a293d');sun.addColorStop(1,'#211819d9');
  c.fillStyle=sun;c.fillRect(-65,16,130,sill-step+18);
  c.fillStyle='#f0bd8470';c.fillRect(-53,16,106,2);
  for(let d=20;d<98;d+=14) {
    c.fillStyle='#2e1d1b71';c.fillRect(-62,d,124,1.7);
    for(const side of [-1,1])oval(c,side*47,d+5,1.7,1.4,'#352219');
  }
  c.restore();
  c.restore();
}

function paintInterior(c, a, { finish, pane, stock, bench, alchemy, dryer } = {}) {
  const {x,sill,halfDoor}=homeEntry;
  const threshold=sill-26, boards=halfDoor*2;
  c.fillStyle=tile(c,a.floor,183);c.fillRect(x-halfDoor,threshold,boards,151);
  const shade=c.createLinearGradient(0,threshold,0,sill+125);
  shade.addColorStop(0,'#31180f40');shade.addColorStop(.43,'#361b0f87');shade.addColorStop(1,'#170e1230');
  c.fillStyle=shade;c.fillRect(x-halfDoor,threshold,boards,151);
  sprite(c, a.interior, interior.x, interior.y, interior.w, interior.h, true, false);
  if (finish) parquet(c, finish);
  if (pane) {
    // Both sides use the same arch. Set it in front of the old shutters
    // but behind the shelf and accessories on the sill.
    const gem = pane === a.gemwindow;
    if (gem) c.drawImage(pane, 1019, 4851, 91, 118);
    else {
      c.save(); c.beginPath(); c.roundRect(1021, 4857, 86, 109, [44,44,4,4]); c.clip();
      c.drawImage(pane, 90, 257, 107, 134, 1021, 4857, 86, 109); c.restore();
    }
    glow(c, 1066, 4920, 103, gem ? '#58bdffa9' : '#ffc05686');
    c.save(); c.translate(1045, 4960); c.rotate(.54); c.scale(.33,1);
    glow(c, 0, 87, 136, gem ? '#81ceff94' : '#ffeb9e80'); c.restore();
  }
  sprite(c, a['bedroom-bed'], 730, 5232, 119, 144);
  // The wall bay between door and window takes a shelf or a hanging
  // herb rail. Use the actual crossbar and bundles, not the stand's feet.
  if (dryer) {
    c.drawImage(a.dryer, 74, 21, 390, 297, 947, 4886, 70, 53);
    for (const x of [949,1015]) oval(c, x, 4894, 3, 3, '#cc9858');
  } else if (bench) sprite(c, a.shelf, 982, 4945, 75, 96, false, false);
  else sprite(c, a.shelf, 982, 4969, 75, 96);
  oval(c,1104,5010,24,7,'#2b1d18bc');oval(c,1104,5008,22,6,'#a67a4c');
  sprite(c,a.candle_group_01,1104,5006,43,60,false,false);
  glow(c,1104,4977,99,'#ffc45f7d');
  if (stock) paintDesk(c, a, stock);
  if (bench) paintDesk(c, a, bench, alchemy);
}

export function roomPlate(a, furnishings) {
  const room = document.createElement('canvas');
  room.width = interior.w; room.height = interior.h;
  const rc = room.getContext('2d');
  rc.translate(interior.w / 2 - interior.x, interior.h - interior.y);
  paintInterior(rc, a, furnishings);
  return room;
}

export function paintBase(a, area = bounds) {
  const canvas = document.createElement('canvas');
  canvas.width = area.w; canvas.height = area.h;
  const c = canvas.getContext('2d');
  c.translate(bounds.x-area.x,bounds.y-area.y);
  terrainLayer(c, a);
  const crop = area===bounds ? null : area;
  forest(c, a, crop);
  if (a.trial7 && (!crop || area.x+area.w>1800)) paintCove(c, a);
  paintVillage(c, a, crop);
  // Keep the entire indoor layer separate. Dissolving it must hide its floor
  // and side walls without clipping the path, the hero or the outside actors.
  a.room = crop ? a['hut-room'] : roomPlate(a);
  return canvas;
}

const deskFocus = p => [p.x - 100, p.y - 91, 200];
const focusBoxes = {
  firstBrew:[872,4957,360],warmHome:[581,4828,652],luxuryHome:[581,4828,652],luxuryExterior:[440,4825,920],
  greenCorner:[1025,4586,320],runeBed:[-160,-126,320],masterGreenhouse:[1560,4558,421],
  marketStall:[680,4266,364],guild:[680,4266,364],forestPack:[492,1158,372],dockWarehouse:[1460,483,980],
  floor: [620,4976,560], window: [931,4833,249], roof: [627,4831,548],
  facade: [774,5014,422], showcase: [655,5050,273], hearth: [600,4807,342],
  stocktable: deskFocus(workTables.stocktable), workshop: deskFocus(workTables.workshop), alchemy: deskFocus(workTables.workshop),
  capacity: [956,5009,242], land: [1576,4565,384], greenhouse: [1576,4565,384],
};
function renderEstatePreview(canvas, a, s, home, id) {
  const c = canvas.getContext('2d');
  c.save();
  let [x,y,w] = focusBoxes[id] || focusBoxes.floor;
  if(id==='runeBed'){x+=runePoint.x;y+=runePoint.y;}
  c.drawImage(a.meadow, 0, 0, canvas.width, canvas.height);
  c.fillStyle = '#18132670'; c.fillRect(0,0,canvas.width,canvas.height);
  c.scale(canvas.width/w, canvas.width/w); c.translate(-x,-y);
  if(id==='greenCorner' || id==='runeBed'){
    if(id==='greenCorner'||home.runeBed) paintEntity(c,a,{id:id==='greenCorner'?'bed':id,k:'bed',
      x:x+w/2,y:y+126,w:154,h:100,extraBed:true},s,0);
    else sprite(c,a.flora,x+144,y+114,74,55);
  } else if(id==='marketStall'||id==='guild'){
    paintEntity(c,a,{...estateSites['late-shop'],id:'late-shop',built:true,trade:true},s,0);
  } else if(id==='forestPack'){
    const r={owned:{plot:true,plot2:true}};
    forestWork(c,a,r,'plot',{...FOREST_WORKS.plot,x:591},0,0,false);
    if(home.forestPack||s.free?.expansion?.forestRegion?.owned?.plot2)
      forestWork(c,a,r,'plot2',{...FOREST_WORKS.plot2,x:769},0,0,home.forestPack);
  } else if(id==='dockWarehouse'){
    sprite(c,a['swamp-cottage']||a.cottage,1950,999,520,492);
    if(home.dockWarehouse) paintWarehouse(c,a,1950,999);
  } else if (id === 'greenhouse' || id === 'land' || id==='masterGreenhouse') {
    if (home.land) paintGreenhouse(c, a, greenhouseNode(s,home.greenhouse,home.gemglass), s);
    else {
      sprite(c, a.bush, 1705, 4728, 119, 88);
      sprite(c, a.flora, 1811, 4755, 78, 70);
    }
  } else if (['roof','facade','showcase','luxuryExterior'].includes(id)) paintRoof(c, a, 1, home);
  else {
    paintHome(c, a, s, 0, 0, home);
    const preview = { ...s, free: { ...s.free, upgrades: { ...s.free?.upgrades, hearth: home.hearth } } };
    for (const p of entities(preview,false,null)) {
      if (p.id === 'hearth' || p.id === 'cauldron' || p.id === 'bellows') paintEntity(c, a, { ...p, enchanted: home.enchantedhearth, capacity: home.capacity }, preview, 0);
    }
  }
  c.restore();
}

export function paintHome(c, a, state, time, roof, home) {
  if (roof >= 1) return;
  c.save();
  c.globalAlpha = 1 - roof;
  const finish = home?.floor && ((home.gemfloor && a.gemfloor) || a.parquet);
  const pane = (home?.window||home?.warmHome||home?.luxuryHome) &&
    (((home.gemwindow||home.luxuryHome) && a.gemwindow) || a['exp-house-2']);
  const stock = a.coven_table && stockDesk(state, home);
  const desk = brewDesk(state, home), bench = desk && a[desk.k] ? desk : null;
  const alchemy = !!(bench && home?.alchemy && a['flask-blue'] && a['flask-gold']);
  const dryer = !!(state.free?.expansion && state.dryer);
  let room = a.room;
  if (finish || pane || stock || bench || dryer) {
    const prev = a.furnished;
    if (!prev || prev.finish !== finish || prev.pane !== pane || prev.stock !== stock ||
        prev.bench !== bench || prev.alchemy !== alchemy || prev.dryer !== dryer) {
      const parts = { finish, pane, stock, bench, alchemy, dryer };
      a.furnished = { ...parts, plate: roomPlate(a, parts) };
    }
    room = a.furnished.plate;
  }
  c.drawImage(room, interior.x - interior.w / 2, interior.y - interior.h);
  if (home?.warmHome || home?.firstBrew || home?.luxuryHome)
    paintFittings(c,a,state,home,stock,dryer,bench);
  if (!state.cleaned?.includes('broom')) {
    const rnd = mulberry32(811);
    for (let i = 0; i < 43; i++) {
      const x = 689 + rnd() * 408, y = 4990 + rnd() * 254, d = 9 + rnd() * 10;
      sprite(c, a.life_leaf, x, y, d, d * .66, rnd() < .5, false);
    }
  }
  if (!state.free?.expansion) {
    if (state.mortar) sprite(c, a.mortar, 1056, 5024, 100, 94);
    if (state.dryer) sprite(c, a.dryer, 1062, 4905, 121, 78, false, false);
  }
  if (state.hearthLit) glow(c, 797, 5087, 211 + Math.cos(time * 4) * 10, '#ffae4c53');
  c.restore();
}

// All three paintings share the same 480 × 560 architectural anchors.
// Cut along the eaves, door posts and sill, not a rectangular half-house.
function cottagePlate(a, h) {
  const original = a['exp-house-1'], repaired = a['exp-house-2'], shop = a['exp-house-3'];
  const roof = h.roof && ((h.gemroof && a.gemroof) || repaired);
  const pane = h.window && ((h.gemwindow && a.gemwindow) || repaired);
  const door = h.facade && shop, display = h.showcase && shop;
  const cache = a.exterior;
  if (cache && cache.roof === roof && cache.pane === pane && cache.door === door && cache.display === display)
    return cache.plate;
  const plate = document.createElement('canvas');
  plate.width = 480; plate.height = 560;
  const c = plate.getContext('2d');
  const layer = (image, shape, clear = false) => {
    c.save(); c.clip(new Path2D(shape));
    if (clear) c.clearRect(0,0,480,560);
    c.drawImage(image, 0, 0); c.restore();
  };
  c.drawImage(original, 0, 0);
  if (door) layer(door, 'M199 552 L197 440 L211 413 L213 253 Q304 174 415 235 L480 236 L480 560 L202 560 Z', true);
  if (roof) {
    layer(roof, 'M0 0 H480 V248 L419 247 Q320 180 215 259 L151 232 L63 257 L0 246 Z', true);
    // Patching the shingles must not also glaze the dormer.
    if (!pane) layer(original, 'M248 180 V130 C248 73 334 70 334 130 V180 Z');
    const silver = roof === a.gemroof;
    const drain = [shortPt(29,225),shortPt(23,247),shortPt(32,264),shortPt(32,421),shortPt(54,447)];
    strokeSeries(c, drain, '#362119', 15);
    strokeSeries(c, drain, silver ? '#8294ab' : '#aa6736', 11);
    strokeSeries(c, drain, silver ? '#e5f4fb' : '#ffd396', 4);
    for (const y of [273,398]) {
      c.fillStyle = '#46281e'; c.fillRect(22,y,20,10);
      c.fillStyle = silver ? '#c1e7fa' : '#f7be76'; c.fillRect(23,y+2,18,4);
    }
    sprite(c, a.city_barrel, 53, 508, 76, 80);
  }
  if (pane && repaired) {
    layer(repaired, 'M72 391 L76 278 Q136 233 200 262 L211 286 L211 404 L176 411 L157 394 Z');
    if (!roof) layer(repaired, 'M248 180 V130 C248 73 334 70 334 130 V180 Z');
    if (pane === a.gemwindow) {
      c.drawImage(pane, 88, 247, 111, 145);
      c.drawImage(pane, 251, 83, 81, 96);
    }
  }
  if (display) layer(display, 'M76 382 L100 378 L105 350 L119 347 L131 356 L154 347 L169 336 L181 345 L185 375 L207 380 L210 432 L85 445 Z');
  a.exterior = { plate, roof, pane, door, display };
  return plate;
}

const porchArt = new WeakMap();
function porch(c,a,home) {
  const awning = (home?.gemroof && a['porch-premium']) || a['porch-normal'];
  let variants = porchArt.get(a);
  if (!variants) { variants = new Map(); porchArt.set(a,variants); }
  let plate = variants.get(awning);
  if (!plate) {
    plate=document.createElement('canvas'); plate.width=150; plate.height=125;
    const p=plate.getContext('2d');
    // Keep the new canopy's join behind the existing rear roof, and its
    // two feet above the deck instead of in the grass.
    oval(p,75,97,68,17,'#271a1e5c');
    sprite(p,awning,75,111,138,99,false,false);
    variants.set(awning,plate);
  }
  c.drawImage(plate,homeEntry.x-75,homeEntry.sill-70);
}

export function paintRoof(c, a, amount, home) {
  c.save(); c.globalAlpha = amount;
  porch(c,a,home);
  if (home && a['exp-house-1']) {
    oval(c, 900, 5316, 242, 25, '#21170f76');
    c.drawImage(cottagePlate(a, home), 643, 4881, 514, 455);
    if (home.window) glow(c, 793, 5144, 74, home.gemwindow ? '#59c4ff67' : '#ffb65c73');
    if(home.luxuryHome){
      for(const [x,y] of [[homeEntry.x-51,homeEntry.sill+12],[1015,5300]]){
        sprite(c,a['pack-lamp']||a.city_walk_lamp,x,y,77,129,false,false);
        glow(c,x+17,y-85,83,'#ffd174bd');
      }
    }
  } else sprite(c, a.cottage, 900, 5336, 613, 455);
  c.restore();
}

export function paintHero(c, a, hero, heroId, t) {
  const { x, y, facing, flip, moving, walked } = hero;
  const h = PLAYER.displayHeight, w = h * WALK_FRAME.w / WALK_FRAME.h;
  oval(c, x, y - 5, w * .36, 11, '#1d0f0b68');
  c.save(); c.translate(x, y);
  if (flip) c.scale(-1, 1);
  const img = moving && a[walkSheetsFor(heroId)[facing]];
  if (img) {
    const frame = walkFrameIndex(walked / 150);
    c.drawImage(img, frame * WALK_FRAME.w, 0, WALK_FRAME.w, WALK_FRAME.h, -w / 2, -h, w, h);
  } else {
    const breath = Math.sin(t * 2.4) * 1.35;
    c.drawImage(a[heroById(heroId).textures[facing]], -w / 2, -h - breath, w, h);
  }
  c.restore();
}

function glints(c, p, time, size, count) {
  for (let i = 0; i < count; i++) {
    const angle = i * 2.4 + time * .6;
    const x = p.x + Math.cos(angle) * size, y = p.y - p.h * .47 + Math.sin(angle) * size * .7;
    const d = 2.3 + Math.cos(i * 5 + time * 3);
    oval(c, x, y, d * .5, d * 1.6, '#fff3a4');
    oval(c, x, y, d * 1.6, d * .5, '#fff3a4');
  }
}

// One warm breathing ring over the scenery and the hero. The caller centres
// it on the target's actual tap area in screen space.
export function paintTutorialHalo(c, p, t) {
  const pulse = .5 + .5 * Math.sin(t * 3);
  const rx = p.w / 2 + 7 + 4 * pulse, ry = p.h / 2 + 7 + 4 * pulse;
  c.save();
  c.globalAlpha = .79 + .21 * pulse;
  c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, tau);
  c.fillStyle = '#ffcb4512'; c.fill();
  c.strokeStyle = '#3e1a09a6'; c.lineWidth = 6; c.stroke();
  c.shadowColor = '#ffac28'; c.shadowBlur = 7 + 4 * pulse;
  c.strokeStyle = '#ffe795'; c.lineWidth = 3.4; c.stroke();
  for (const sign of [-1, 1]) {
    const x = sign * rx * .8, y = -sign * ry * .6;
    const r = 6 + 3 * pulse;
    c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r * .6, y);
    c.lineTo(x, y + r); c.lineTo(x - r * .6, y); c.closePath();
    c.fillStyle = '#fff5c8'; c.fill();
  }
  c.restore();
}

// Labels are painted after the hero: collecting from a patch never hides its
// return time. The badge itself stays inside the same tap target as the art.
const wallTime = s => Math.max(s.now || 0, Date.now());
function enamel(c, x, y, width, border, fill) {
  const ramp = c.createLinearGradient(0, y - 17, 0, y + 17);
  ramp.addColorStop(0, fill); ramp.addColorStop(1, '#211522ef');
  c.beginPath(); c.roundRect(x - width / 2, y - 17, width, 34, 16);
  c.strokeStyle = '#180e11ba'; c.lineWidth = 5; c.stroke();
  c.fillStyle = ramp; c.fill(); c.strokeStyle = border; c.lineWidth = 1.8; c.stroke();
}
export function paintWorldMarks(c, a, nodes, state, t, hero, guide) {
  const now = wallTime(state);
  c.save();
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = 'bold 24px Georgia, serif';
  for (const p of nodes) {
    const { x, y, h } = p;
    if (p.delivery && guide?.id !== p.id) {
      const top = y - h - 23 + Math.sin(t * 2.5) * 2;
      enamel(c, x, top, 36, '#ffdb8d', '#43683a');
      c.beginPath(); c.moveTo(x - 9, top + 1); c.lineTo(x - 3, top + 7); c.lineTo(x + 10, top - 7);
      c.strokeStyle = '#fff4bd'; c.lineCap = 'round'; c.lineWidth = 4; c.stroke();
    }
    if (p.readyAt > now) {
      // The exact time belongs next to the player or their chosen target.
      // A tiny clock further away keeps a harvested meadow free of text.
      if (hero && guide?.id !== p.id && Math.hypot(x - hero.x, y - hero.y) > 227) {
        const cy = y - 11;
        oval(c, x, cy, 15, 15, '#482936ec');
        c.strokeStyle = '#edd599'; c.lineCap = 'round'; c.lineWidth = 2.4;
        c.beginPath(); c.arc(x, cy, 13, 0, tau);
        c.moveTo(x, cy - 8); c.lineTo(x, cy); c.lineTo(x + 6, cy + 2); c.stroke();
        continue;
      }
      const seconds = Math.ceil((p.readyAt - now) / 1000);
      const label = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
      const top = y - 16;
      enamel(c, x, top, 81, '#caad75', '#51301fea');
      c.fillStyle = '#fff0bd'; c.fillText(label, x, top + 1);
    } else if (p.tier === 2 || ((p.source || p.id === 'seal') && p.spell)) {
      const fire = p.spell === 'fire', tier = p.tier || 1;
      const frame = fire ? '#ffd389' : '#9fe5da';
      const top = y - 22;
      const ready = state.magic?.[p.spell] >= tier;
      if (ready && tier > 1) glow(c, x, top, 80 + Math.cos(t * 2) * 6, fire ? '#ffac4db8' : '#8be9f1b3');
      enamel(c, x, top, tier > 1 ? 76 : 62, frame, ready ? '#285649' : '#47303a');
      sprite(c, a['icon_' + p.spell], x - (tier > 1 ? 16 : 10), top + 16, 32, 32, false, false);
      c.fillStyle = ready ? '#fff1be' : frame;
      c.fillText(tier > 1 ? 'II' : 'I', x + 15, top + 1);
    }
  }
  c.restore();
}

function timedObject(c, p, start, end, now) {
  // The HUD does not rerender the map on every timer tick. Project elapsed
  // wall time for the meter only; the reducer always decides claimability.
  now = Math.max(now, Date.now());
  const done = now >= end;
  const progress = Math.max(0, Math.min(1, (now - start) / Math.max(1, end - start)));
  const y = p.y + 8;
  c.save(); c.lineCap = 'round'; c.lineWidth = 9;
  for (const [color, f] of [['#281215da', 1], [done ? '#ffe485' : '#53d5bf', progress]]) {
    c.strokeStyle = color; c.beginPath(); c.moveTo(p.x - 39, y); c.lineTo(p.x - 39 + 78 * f, y); c.stroke();
  }
  c.restore();
  return progress;
}

function paintCat(c, a, p, t) {
  const { x, y, w, h, stride, reaction=0 } = p;
  const bounce = stride ? Math.abs(Math.sin(stride * Math.PI * 4)) : 0;
  const delight = Math.sin(Math.PI * reaction);
  const play = delight > .35 || Boolean(stride);
  const breath = Math.sin(t * 3.2);
  glow(c, x, y - h * .53, 65, '#ffd27482');
  oval(c, x, y - 4, w * .35 - bounce * 4, 8, '#22131066');
  c.save();
  c.translate(x, y - bounce * 11 - delight * 7);
  c.rotate(.018 * Math.sin(t * 1.7) + .07 * delight);
  c.scale(1 - .01 * breath, 1 + .025 * breath);
  const flip = play ? !p.left || Boolean(stride) : p.left;
  sprite(c, play ? a['cat-play'] : a.cat, 0, 0, w, h, flip, false);
  c.restore();
  if (reaction > 0) {
    c.save();
    c.translate(x + 18, y - h - 40 * (1 - reaction));
    c.globalAlpha *= delight;
    glow(c, 0, 0, 34, '#ffb776ab');
    c.fillStyle = '#ff9276'; c.strokeStyle = '#fff0bd'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(0, 11);
    c.bezierCurveTo(-31, -8, -8, -21, 0, -9);
    c.bezierCurveTo(8, -21, 31, -8, 0, 11);
    c.fill(); c.stroke(); c.restore();
  } else if (p.chat && !stride) {
    c.save();
    c.translate(x + bubble.x, y - h / 2 + bubble.y + Math.sin(t * 2.8) * 2.5);
    c.shadowColor = '#230f08'; c.shadowBlur = 4;
    c.fillStyle = '#ffebbd'; c.strokeStyle = '#6f431d'; c.lineWidth = 2.5;
    c.beginPath(); c.roundRect(-bubble.w / 2, -bubble.h / 2, bubble.w, bubble.h, 15);
    c.moveTo(-13, 15); c.lineTo(-16, 23); c.lineTo(-4, 15);
    c.stroke(); c.fill(); c.shadowBlur = 0;
    for (let i = -1; i <= 1; i++) oval(c, i * 10, 0, 3.2, 3.2, '#64351e');
    c.restore();
  }
}

// A small shift of weight, a nod and occasionally a step across the path.
// The feet keep their place on the walk grid; neither partner nor tap area
// is ever swapped as a quest changes. No extra animation sheets or timers.
function paintResident(c, a, p, t) {
  const { x, y, w, h } = p;
  const phase = ((x * 7 + y * 13) % 161) / 161;
  const local = t * (.88 + phase * .26) + phase * 14;
  const breath = Math.sin(local * 2.26) * .013;
  const nod = Math.max(0, Math.sin(local * 1.53)) ** 14;
  const step = Math.max(0, Math.cos(local * .78)) ** 6;
  const shift = step * (p.id === 'goran' ? -9 : phase < .5 ? 13 : -13);
  const lift = Math.sin(step * Math.PI) * 2.5;
  const sway = .018 * Math.sin(local * 1.36) + nod * .026 + shift * .0024;
  c.save();
  c.translate(x + shift, y - lift);
  c.transform(1 - step * .055, 0, sway, 1 + breath - nod * .028, 0, 0);
  sprite(c, a[p.k] || a.npc_ilaria, 0, 0, w, h);
  c.restore();
}

// Reuse the game's painted sprites. The same layers are used in live play
// and preview; the till, shelf and garden pockets are separate inventories.
function bottleRack(c,a,x,y,count,scale=1) {
  c.save();
  c.translate(x,y); c.scale(scale,scale);
  if(a['pack-shelf']){
    // Retain the carved plank and brackets, not the coins on the old shelf.
    const plank=a['pack-shelf'];
    c.drawImage(plank,0,plank.height*.59,plank.width,plank.height*.41,-38,-14,76,23);
  } else {
    c.fillStyle='#653e24';c.strokeStyle='#301d15';c.lineWidth=1.6;
    c.beginPath();c.roundRect(-35,-15,70,15,4);c.fill();c.stroke();
    for(const dx of [-28,28])oval(c,dx,-5,2,2,'#daa95e');
  }
  for(let i=0;i<2;i++){
    const img=a[i?'flask-gold':'flask-blue'];
    if(!img)continue;
    c.save();if(i>=count)c.globalAlpha*=.56;
    sprite(c,img,i?15:-15,-10,27,30,false,false);
    c.restore();
  }
  c.restore();
}
function paintFittings(c,a,state,h,desk,dryer,bench){
  c.save();
  if(h.warmHome){
    for(const x of [1018,1112]){
      c.fillStyle='#594029';c.strokeStyle='#231b15';c.lineWidth=1.5;
      c.beginPath();c.roundRect(x-7,4885,14,79,3);c.fill();c.stroke();
      for(const y of [4895,4948]){
        c.fillStyle='#bc8a45';c.fillRect(x-6,y,12,4);
        oval(c,x,y+2,1.7,1.7,'#362933');
      }
    }
    if(desk){
      sprite(c,a.candle_group_01,desk.x+12,desk.y-20,25,32,false,false);
      glow(c,desk.x+12,desk.y-47,32,'#efa2426d');
    }
  }
  if(h.luxuryHome && a['pack-cabinet']){
    if(!dryer)sprite(c,a['pack-cabinet'],980,bench?4946:4968,72,111,false,false);
    sprite(c,a['pack-cabinet'],1140,5067,64,99,true,false);
    glow(c,1063,4922,73,'#71d1ff80');
    for(let i=0;i<3;i++)oval(c,1064,4902+i*19,3,5,'#ffdea4');
  }
  if(h.firstBrew)bottleRack(c,a,1061,5007,shelfUsed(state),.92);
  c.restore();
}
function guildSign(c,a,state,x,y,r) {
  const shape=state.free?.expansion?.trade?.sign || 'sun';
  c.save(); c.translate(x,y);
  oval(c,0,2,r+2,r+2,'#2a1921');oval(c,0,0,r,r,'#c69149');
  oval(c,0,0,r-2,r-2,'#342436');smallRing(c,0,0,r-4,r-4,'#92613a',1);
  if(shape==='leaf')sprite(c,a.life_leaf,0,.62*r,1.36*r,1.32*r,false,false);
  else if(shape==='moon'){
    oval(c,-1,0,r*.58,r*.58,'#bde7ff');
    oval(c,r*.18,-r*.12,r*.45,r*.45,'#342436');
  } else {
    oval(c,0,0,.37*r,.37*r,'#ffcd70');
    for(let i=0;i<8;i++){c.rotate(Math.PI/4);oval(c,0,-r*.58,1.3,2.7,'#fde8a0');}
  }
  c.restore();
}
export function paintWarehouse(c,a,x,y) {
  if(!a['pack-warehouse'])return;
  sprite(c,a['pack-warehouse'],x-113,y-26,176,160,false,false);
  sprite(c,a.city_walk_sacks,x-143,y-24,58,50,false,false);
}

function paintGreenhouse(c, a, p, state) {
  const { x, y, w, h, crop } = p;
  const building = a[p.k] || a.greenhouse;
  if (p.built && building) {
    oval(c, x, y - 10, 116, 22, '#17142a5e');
    sprite(c, building, x, y, w, h, false, false);
    if(state.rubleOwned?.masterGreenhouse){
      sprite(c,building,x+79,y,125,108,false,false);
      if(a['pack-garden'])sprite(c,a['pack-garden'],x+79,y-2,66,50,false,false);
      else nursery(c,x+73,y-6,true);
      if(state.free?.expansion?.economy?.plots?.glassTray?.crop)
        sprite(c,a.herb,x+73,y-12,46,47,false,false);
    }
    if(p.trays) {
      if(a['late-glassseedbed'])sprite(c,a['late-glassseedbed'],x-61,y-8,83,60,false,false);
      else nursery(c,x-68,y-14,true);
    }
    if (crop) {
      const progress = timedObject(c, p, crop.plantedAt, crop.readyAt, state.now);
      const item = crop.item === 'lunarflower' ? a['exp-moonflower-bloom'] || a.herb
        : crop.item === 'forestroot' ? a.resin_log_01 : a.herb;
      const size = 27 + 23 * progress;
      glow(c, x, y - h - 10, 45, progress === 1 ? '#ffe485cc' : '#53d5bf84');
      sprite(c, item, x, y - h + 8, size, size, false, false);
    }
    return;
  }
  c.save();
  oval(c, x, y - 14, w * .46, 21, '#231d1478');
  if (p.building && a.glassframe) {
    sprite(c, a.glassframe, x, y, 240, 194);
    timedObject(c, p, p.finish - 60000, p.finish, state.now);
    c.restore(); return;
  }
  if (p.building || p.built) {
    sprite(c, a.city_walk_fence_wood, x - 55, y - 10, 124, 81);
    sprite(c, a.city_walk_fence_wood, x + 51, y - 10, 124, 81);
    sprite(c, a.city_walk_woodpile, x - 64, y - 5, 95, 62);
    sprite(c, a.city_walk_sacks, x + 58, y - 3, 81, 57);
    if (p.building) timedObject(c, p, p.finish - 60000, p.finish, state.now);
  } else {
    sprite(c, a.city_walk_woodpile, x - 25, y - 4, 88, 59);
    sprite(c, a.city_walk_porch_pots, x + 47, y - 9, 64, 51);
  }
  const y0 = y - (p.building ? 113 : 67);
  c.fillStyle = '#553422'; c.fillRect(x-7, y0, 14, y - y0 - 6);
  c.fillStyle = '#b78343'; c.fillRect(x-4, y0, 6, y - y0 - 8);
  enamel(c, x, y0, p.building ? 190 : 153, '#edc179', '#305443');
  c.fillStyle = '#fff0bd'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = 'bold 23px Philosopher, Georgia, serif';
  c.fillText(p.building ? 'Строим теплицу' : 'Теплица', x, y0 + 1);
  c.restore();
}

// Low, grounded details attach to structures we already have. No separate
// hotspot, extra collision grid or ongoing animation for these upgrades.
function nursery(c,x,y,glass=false) {
  c.save();c.translate(x,y);
  oval(c,0,2,23,6,'#261e193c');
  const tray=new Path2D('M-29 -14 L23 -14 L29 -1 L-24 0 Z');
  c.fillStyle=glass?'#385e60':'#534230';c.fill(tray);
  c.lineWidth=2.3;c.strokeStyle=glass?'#ade3d0c0':'#b99058';c.stroke(tray);
  for(let i=0;i<4;i++) {
    const dx=i*12-18;
    oval(c,dx,-8,4.2,3.8,'#34281f');
    strokeSeries(c,[shortPt(dx,-7),shortPt(dx,-13),shortPt(dx+2,-17)],'#abc176',1.8);
    oval(c,dx-2,-14,2.4,1.9,'#689c65');
    oval(c,dx+3,-16,3.4,1.5,'#c7c781');
  }
  c.restore();
}

function runeStand(c,x,y) {
  oval(c,x,y-1,58,14,'#291c251c');
  oval(c,x,y-5,53,13,'#553c33');
  oval(c,x,y-9,48,9,'#aa7853');
  oval(c,x,y-10,45,7,'#433139');
  smallRing(c,x,y-6,46,9,'#ffaa64ac',2);
  for(const dx of [-41,38])glow(c,x+dx,y-12,13,'#f596578e');
}

function linedHatch(c,a,x,y) {
  c.save();c.translate(x,y);
  const hatch=new Path2D('M-27 -9 L22 -9 L28 9 L-23 10 Z');
  c.fillStyle=tile(c,a.floor,70);c.fill(hatch);
  c.strokeStyle='#5e5653';c.lineWidth=4;c.stroke(hatch);
  c.strokeStyle='#a2a19d';c.lineWidth=1.1;c.stroke(hatch);
  strokeSeries(c,[shortPt(-15,0),shortPt(16,0)],'#201818b8',1.3);
  smallRing(c,11,4,4,2,'#d7ad6d',1.6);
  c.restore();
}

let buyerShadow;
function counterShadow(img) {
  if (buyerShadow) return buyerShadow;
  buyerShadow=document.createElement('canvas');
  buyerShadow.width=90;buyerShadow.height=132;
  const c=buyerShadow.getContext('2d');
  sprite(c,img,45,132,90,132,false,false);
  c.globalCompositeOperation='source-in';c.fillStyle='#160f22';c.fillRect(0,0,90,132);
  return buyerShadow;
}

export function paintEntity(c, a, p, state, t) {
  const { x, y, w, h, id } = p;
  if(p.trade){
    const img=a['late-'+p.k] || a.stall;
    if(id==='late-shop' && !p.built){
      sprite(c,a.city_walk_woodpile,x,y,w*.8,h*.53);
      sprite(c,a.signpost_01,x-39,y-4,69,93);
      fingerpost(c,x,y-128,'Лавка','down',false,t);
      return;
    }
    if(p.gem) glow(c,x,y-h*.35,w*.85,'#6cf1ffc2');
    if(p.herbarium)sprite(c,a['late-herbarium'] || a.shelf,x+39,y-4,56,86);
    if(p.cellar && !a['late-insulatedcellar'])linedHatch(c,a,x-35,y+7);
    sprite(c,img,x,y,w,h);
    if(p.gem){
      smallRing(c,x,y-3,w*.49,16,'#a4f5ffb3');
      glints(c,p,t,45,5);
    }
    if(p.shelf && a['late-shop-shelf'])sprite(c,a['late-shop-shelf'],x+57,y,77,85);
    if(p.cellar && a['late-insulatedcellar'])sprite(c,a['late-insulatedcellar'],x-38,y+2,58,63);
    if(p.sorting && a['late-sortingtray'])sprite(c,a['late-sortingtray'],x+42,y+3,58,57);
    else if(p.sorting) {
      sprite(c,a.city_walk_sacks,x+48,y+4,52,37,false,false);
      smallRing(c,x+48,y-9,19,7,'#a4aaffba',2.2);
    }
    if(id==='late-shop' && state.rubleOwned?.marketStall) bottleRack(c,a,x-10,y-37,2,1.04);
    if(id==='late-shop' && state.rubleOwned?.guild) guildSign(c,a,state,x+5,y-h+37,19);
    if(p.seller) {
      const seller = p.seller==='clerk' ? a['late-npc-clerk'] || a['npc-marfa'] || a.npc_ilaria
        : a['late-npc-seller'] || a.savva;
      sprite(c,seller,x-70,y+8,68,132+1.2*Math.sin(2*t));
    }
    if(id==='late-shop' && state.free?.expansion?.trade?.opened && !state.free.expansion.late?.road?.inn){
      // The buyer has walked away. Her shadow still faces the counter.
      c.save(); c.translate(x+13,y+20); c.transform(.57,-.11,.16+.09*Math.sin(t*1.1),-.42,0,0);
      c.globalAlpha=.5+.09*Math.sin(t*1.4);c.drawImage(counterShadow(a['npc-marfa'] || a.npc_ilaria),-45,-132);c.restore();
      sprite(c,a.rune_sigil_01,x+30,y+39,47,45,false,false);
    }
    return;
  }
  if (id === 'greenhouse') return paintGreenhouse(c, a, p, state);
  if (p.source && p.readyAt > wallTime(state)) {
    // Retain a recognisable rock/stump. Herbs and fungi leave small shoots
    // rather than disappearing or looking like another harvest is ready.
    const size = p.spell ? .94 : .62;
    c.save(); c.globalAlpha *= p.spell ? .64 : .77;
    sprite(c, a[p.k], x, y - (p.spell ? 0 : 13), w * size, h * size);
    c.restore();
    return;
  }
  if (id === 'cat') return paintCat(c, a, p, t);
  const alive = t && a.trial7 && (p.resident || id === 'goran' || id === 'veda');
  if (p.resident) {
    const breath = Math.sin(t * 2.3 + x) * 1.6;
    if (alive) paintResident(c, a, p, t);
    else sprite(c, a[p.k] || a.npc_ilaria, x, y, w, h + breath);
    if (state.village?.[id]?.accepted) {
      c.save();
      const y0 = y - h - 23 + Math.sin(t * 2.5) * 3;
      oval(c, x, y0, 16, 16, '#ebbd67'); oval(c, x, y0, 13, 13, '#522c1b');
      c.fillStyle = '#fff4bd'; c.textAlign = 'center'; c.font = 'bold 23px Georgia, serif';
      c.fillText('!', x, y0 + 8);
      c.restore();
    }
    return;
  }
  if (id === 'cobweb') {
    glow(c, x, y - 96, 95, '#170c10cf');
    sprite(c, a.cobweb, x, y, w, h, false, false);
    c.save(); c.shadowColor = '#1a0804'; c.shadowBlur = 2;
    sprite(c, a.silk, x, y, w, h, false, false);
    c.restore();
    return;
  }
  if (id === 'bed-site') {
    // Not a growing crop: just an empty clearing with a small wooden price
    // sign. The colour reflects affordability; tapping never buys anything.
    // Inset the sign a little from the right edge in the rescue framing.
    c.save(); c.translate(-11, 0);
    oval(c, x, y - 14, 68, 16, '#1725135e');
    sprite(c, a.city_walk_woodpile, x - 27, y - 6, 55, 37, false, false);
    c.fillStyle = '#47301b'; c.fillRect(x - 7, y - 53, 14, 44);
    c.fillStyle = '#b78343'; c.fillRect(x - 4, y - 53, 6, 41);
    const cy = y - 56;
    enamel(c, x, cy, 164, '#edc179', p.offer.available ? '#3d693d' : '#694129');
    c.font = 'bold 24px Philosopher, Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#ffedc5'; c.fillText('Грядка', x - 34, cy + 1);
    sprite(c, a.icon_coin, x + 20, cy + 13, 26, 26, false, false);
    c.fillText(String(p.offer.price), x + 53, cy + 1);
    c.restore();
    return;
  }
  if (p.plot) {
    c.save();
    c.fillStyle = '#2c5529ac'; c.strokeStyle = '#ffdb71'; c.lineWidth = 3;
    c.setLineDash([12, 6]); c.beginPath(); c.ellipse(x, y - h / 2, w / 2, h / 2, 0, 0, tau); c.fill(); c.stroke();
    c.setLineDash([]); c.lineWidth = 6; c.lineCap = 'round'; c.strokeStyle = '#fff6bc';
    c.beginPath(); c.moveTo(x - 13, y - h / 2); c.lineTo(x + 13, y - h / 2);
    c.moveTo(x, y - h / 2 - 13); c.lineTo(x, y - h / 2 + 13); c.stroke(); c.restore();
    return;
  }
  if (id === 'hearth' && state.hearthLit) glow(c, x, y, 186, '#ff99247b');
  if (id.startsWith('herb')) glow(c, x, y - 40, 82, '#66dcff57');
  if (id.startsWith('mushroom')) glow(c, x, y - 37, 79, '#ffd97c4b');
  if (p.source && !p.spell && id !== 'rare' && id !== 'frost') glints(c, p, t + x, w * .46, 3);
  if (p.k === 'spring') {
    sprite(c, a.spring, x, y, w, h);
    glow(c, x - 11, y - 79, 91 + Math.sin(t * 2) * 9, '#ffb34883');
    for (let i = 0; i < 5; i++) {
      const u = (i * .23 + t * .31) % 1;
      const px = x + Math.sin(i * 5 + t * 1.6) * 38 + 18 * u;
      c.save(); c.globalAlpha *= .52 * Math.sin(u * Math.PI);
      glow(c, px, y - 92 - 167 * u, 22 + 41 * u, '#ffeecebd');
      c.restore();
    }
    return;
  }
  if (id === 'spring' || id === 'frost') {
    glow(c, x, y - h * .46, w * .8, '#b5ebff8a');
    glints(c, p, t, w * .48, 9);
  }
  if (id.startsWith('stone') || id.startsWith('wood')) glow(c, x, y - 34, 55, '#ffdf775f');
  if (id === 'seal' && p.k === 'rune_sigil_01') {
    glow(c, x, y - 36, 114 + Math.cos(t * 3) * 6, '#d488ffc9');
    glints(c, p, t, w * .44, 8);
  }
  if (id === 'rare') {
    glow(c, x, y - 72, 139 + 12 * Math.cos(t * 3), '#fbe26ba0');
    glints(c, p, t, 65, 10);
  }
  if (id === 'trail' && state.trailOpen && !p.moved) {
    sprite(c, a.mushroom_blue_01, x + 24, y + 14, 61, 58);
    glow(c, x, y - 26, 95 + Math.sin(t * 3) * 9, '#90ffd582');
  }
  if (id === 'cart') {
    const sx=x+salesCart.wagon[0],sy=y+salesCart.wagon[1];
    sprite(c,a.city_walk_cart,sx,sy,89,73);
    if(state.rubleOwned?.guild) guildSign(c,a,state,sx,sy-41,15);
  }
  if (id === 'lantern') {
    sprite(c, a[p.k], x, y, w, h);
    if (state.lanternLit) {
      const blink = Math.sin(t * 4) * 5;
      glow(c, x, y - 125, 121 + blink, '#ffbd4aca');
      glow(c, 758, 4133, state.lanternShade ? 49 : 133 + blink, state.lanternShade ? '#ffb64b4d' : '#ffcc66b5');
      if (state.lanternShade) {
        c.fillStyle = '#673618'; c.strokeStyle = '#f3bd65'; c.lineWidth = 2;
        c.beginPath(); c.moveTo(x - 34, y - 133); c.lineTo(x, y - 156); c.lineTo(x + 31, y - 133); c.closePath(); c.fill(); c.stroke();
      }
    }
    return;
  }
  const hop = id === 'bird' ? Math.sin(t * 4) * 2.5 : 0;
  if(p.burner && id==='cauldron'){
    if(a['late-runeburner'])sprite(c,a['late-runeburner'],x-55,y-2,56,58);
    else runeStand(c,x,y);
  }
  if (alive) paintResident(c, a, p, t);
  else if (p.capacity && id === 'cauldron') {
    sprite(c, a['pot-upgrade'], x, y, w + 19, h + 8);
    if (a['flask-blue'] && a['flask-gold']) {
      sprite(c, a['flask-blue'], x + 40, y + 3, 37, 37);
      sprite(c, a['flask-gold'], x - 46, y + 1, 34, 34);
    }
  }
  else sprite(c, a[p.k], x, y + hop, w, h, false, !['cobweb', 'broom', 'cart'].includes(id));
  if (id==='cauldron' && state.rubleOwned?.luxuryHome){
    glow(c,x,y-40,41,'#77c3f570');
    smallRing(c,x,y-45,32,8,'#ba8144',2.2);
    sprite(c,a.rune_sigil_01,x,y-23,33,33,false,false);
  }
  if(id==='hearth'&&state.rubleOwned?.warmHome){
    glow(c,x,y-41,68,'#ffb949b9');
    sprite(c,a.icon_fire,x,y-14,51,53,false,false);
  }
  if (id === 'hearth' && state.hearthLit) {
    glow(c, x, y - 54, 65 + 7 * Math.sin(t * 8), '#ffad4ebd');
    if (state.free?.upgrades.hearth) {
      // The upgraded hearth keeps its brass collar and fire seal even when
      // the player has motion disabled or isn't cooking.
      c.save();
      const cy = y - 108;
      enamel(c, x, cy, 74, '#dda356', '#9d551d');
      for (const dx of [-26, 26]) oval(c, x + dx, cy, 3.2, 3.2, '#f4c161');
      glow(c, x, cy, 37, '#ffb52e85');
      sprite(c, a.icon_fire, x, cy + 20, 40, 40, false, false);
      c.restore();
      sprite(c, a.city_walk_woodpile, x - 48, y + 16, 82, 56);
      glow(c, x + 2, y - 43, 107 + 9 * Math.sin(t * 4), '#ff8b3291');
      for (let i = 0; i < 9; i++) {
        const u = (i * .39 + t * .67) % 1;
        const px = x + Math.sin(i * 9 + t * 1.3) * 24;
        oval(c, px, y - 40 - 111 * u, 2 * (1 - u), 4 * (1 - u), '#ffed81');
      }
    }
  }
  if (id === 'hearth' && p.enchanted && a.sapphire) {
    c.save();
    glow(c, x, y - 54, 91, '#698fffa2');
    enamel(c, x, y - 108, 76, '#c6e7ff', '#2c4980');
    sprite(c, a.sapphire, x, y - 86, 45, 45, false, false);
    c.restore();
  }
  if (id === 'goran' && state.bird === 'injured' && (['goran', 'first', 'heal'].includes(state.stage) ||
    (state.hook && ['cleanup', 'repair'].includes(state.stage)))) {
    glow(c, x + patient.x, y + patient.y - patient.h / 2, 52, '#fff0aaac');
    sprite(c, a['robin-hurt'], x + patient.x, y + patient.y, patient.w, patient.h);
  }
  if (id.startsWith('resin')) {
    glow(c, x + 13, y - 73, 43, '#ff8e1c91');
  }
  if (id.startsWith('dust')) {
    sprite(c, a.icon_dust, x + 16, y + 2, 55, 38, false, false);
    glow(c, x + 13, y - 13, 43, '#c665ff83');
  }
  if (id === 'bed' && (state.gardenLevel || state.free?.upgrades.growth || state.free?.upgrades.yield)) {
    // Уровень чар заметен и между посадками: в тёплой земле тлеют
    // золотые искры, а после второго урока корни окружает светлая руна.
    const strong = state.gardenLevel === 2 || state.free?.upgrades.yield;
    if (state.gardenLevel || state.free?.upgrades.growth) sprite(c, a.city_walk_sacks, x + 58, y - 3, 60, 44);
    glow(c, x, y - 45, (strong ? 109 : 88) + Math.sin(t * 2) * 5, strong ? '#ffb340be' : '#fca03d93');
    if (strong) {
      sprite(c, a.city_walk_porch_pots, x - 63, y - 6, 48, 47);
      c.save(); c.strokeStyle = '#ffdb83c9'; c.lineWidth = 2;
      c.beginPath(); c.ellipse(x, y - 45, 59, 22, 0, 0, tau); c.stroke();
      c.restore();
    }
    for (let i = 0; i < (strong ? 9 : 5); i++) {
      const u = (i * .37 + t * .38) % 1;
      const px = x + Math.cos(i * 2.4 + u * .65) * 54;
      const py = y - 32 - u * 62;
      const r = Math.sin(Math.PI * u) * 3.6;
      glow(c, px, py, 12 + r, '#ffb52eba');
      oval(c, px, py, r * .55, r * 1.65, '#fff3a9');
      oval(c, px, py, r * 1.35, r * .5, '#fff5c3');
    }
  }
  if(p.seedRack){
    if(a['late-seedrack'])sprite(c,a['late-seedrack'],x-48,y-9,58,49,false,false);
    else nursery(c,x-42,y-10);
  }
  if(id==='bed' && state.rubleOwned?.greenCorner) {
    if(a['pack-garden'])sprite(c,a['pack-garden'],x+39,y+6,84,62,false,false);
    for(const [key,dx] of [['seedA',26],['seedB',52]]){
      if(!a['pack-garden'])nursery(c,x+dx,y+4,true);
      if(state.free?.expansion?.economy?.plots?.[key]?.crop) sprite(c,a.herb,x+dx,y-4,38,38,false,false);
    }
  }
  if(id==='runeBed'){
    glow(c,x+13,y-25,58,'#6dffcc6d');
    sprite(c,a.rune_sigil_01,x+15,y-4,38,38,false,false);
    for(const dx of [-10,40])oval(c,x+dx,y-24-dx*.29,2.4,2.4,'#b3ffdb');
  }
  const crop = p.extraBed ? p.crop : state.crop;
  if ((id === 'bed' || p.extraBed) && crop) {
    const age = timedObject(c, p, crop.plantedAt, crop.readyAt, state.now);
    const size = 17 + 51 * age;
    glow(c, x, y - 37, 63 + age * 28, state.gardenLevel ? '#ffde8e72' : '#75d9f47c');
    const count = 2 + Number(!!state.free?.upgrades.yield) + Number(!!state.free?.premium?.tray);
    for (let i = 0; i < count; i++) {
      const dx = (i - (count - 1) / 2) * Math.min(44, 104 / (count - 1));
      const plant = crop.item === 'lunarflower' ? a['exp-moonflower-bloom'] || a.herb
        : crop.item === 'forestroot' ? a.resin_log_01 : a.herb;
      sprite(c, plant, x + dx, y - 26 - (i % 2) * 6, size, size, i % 2, false);
    }
    if (crop.blessed) {
      for (let i = 0; i < 4; i++) {
        const px = x - 47 + i * 31, py = y - 37 - size * .29 + (i % 2) * 13;
        oval(c, px, py, 4.8, 7.4, '#47b5c8');
        oval(c, px - 1, py - 2, 2.4, 3.8, '#d7fff0');
      }
    }
    if (age >= 1) glints(c, p, t, 64, 6);
  }
  if (id === 'cauldron' && p.k === 'pot-upgrade' && !state.brewing) {
    glow(c, x, y - 81, 52 + Math.sin(t * 2) * 5, '#76fce976');
  }
  if (id === 'cauldron' && state.brewing) {
    const age = timedObject(c, p, state.brewing.startedAt, state.brewing.readyAt, state.now);
    const color = ({ coating: '#ffd16da8', tonic: '#a3f586b3', balm: '#ffac8db7',
      essence: '#ff8464bd', lantern: '#cbabffb9' })[state.brewing.product] || '#8ffff3af';
    glow(c, x, y - 6, 108, '#f796337e');
    glow(c, x, y - 72, 90, color);
    if (age >= 1) glints(c, p, t, 52, 8);
    else for (let i = 0; i < 8; i++) {
      const u = (t * .52 + i * .31) % 1;
      const px = x + 19 * Math.sin(i * 5 + t * 1.2) + u * 14;
      c.globalAlpha = 1 - u;
      glow(c, px, y - 73 - u * 109, 9 + 31 * u, '#d3fff2a1');
    }
    c.globalAlpha = 1;
  }
}

export function paintWeather(c, a, t, hero) {
  // Outdoors: a few drifting amber leaves, fireflies and ripples in the creek.
  const lively = a.trial7;
  if (lively && (!t || hero.y > 4880 && hero.x < 1795)) return;
  const east = lively && hero.x > 1480;
  for (let i = 0; i < 30; i++) {
    const x = (east ? 1630 : 220) + (i * 197 % 1187) + Math.sin(i + t) * 14;
    const y = (east ? 3660 : 3519) + (i * 337 % 1690) - Math.sin(i * 5 + t * .67) * 31;
    if (Math.abs(x - hero.x) > 400 || Math.abs(y - hero.y) > 940) continue;
    c.globalAlpha = .45 + .37 * Math.sin(i * 4 + t * 1.6);
    if (lively) oval(c, x, y, 5, 5, '#ffc65e5c');
    oval(c, x, y, 2.3, 2.3, '#ffe592');
  }
  if (east || hero.y < 4860) for (let i = 0; i < 14; i++) {
    const u = (t * .06 + i * .7) % 1;
    const x = (east ? 1630 : 323) + i * 93 + Math.sin(i + 7 * u) * 56;
    const y = (east ? 3900 : 3430) + i * 69 + u * 501;
    if (lively && (Math.abs(x - hero.x) > 400 || Math.abs(y - hero.y) > 940)) continue;
    c.globalAlpha = .6 * Math.sin(Math.PI * u);
    sprite(c, a.life_leaf, x, y, lively ? 22 : 16, lively ? 16 : 13, true, false);
  }
  const river = east ? 2890 : 750;
  if (!lively || Math.abs(hero.x - river) < 510) for (let i = 0; i < 35; i++) {
    const x = (east ? 2808 + i * 4 : 715) + (i * 73 % 95) + Math.sin(t + i) * 5;
    const y = (east ? 3640 : 3430) + i * 18;
    if (lively && (Math.abs(x - hero.x) > 375 || Math.abs(y - hero.y) > 940)) continue;
    c.globalAlpha = .3 + Math.sin(i + t * 2) * .28;
    oval(c, x, y, 5 + Math.sin(i + t) * 2, 1.3, '#ffe785');
  }
  c.globalAlpha = 1;
}

export function paintEffect(c, a, effect, u) {
  const { x, y, h, w, k } = effect.object;
  const rise = Math.sin(Math.PI * u);
  c.save(); c.globalAlpha = 1 - u;
  if (effect.kind === 'water') {
    const cy = y - h * .31;
    c.beginPath(); c.ellipse(x, cy, 15 + w * .62 * u, 5 + h * .3 * u, 0, 0, tau);
    c.strokeStyle = '#b6fff1'; c.lineWidth = 3; c.stroke();
    for (let i = 0; i < 8; i++) {
      const theta = i * 2.4;
      const px = x + Math.cos(theta) * (12 + w * .47 * u);
      const py = cy + Math.sin(theta) * (9 + h * .24 * u) - rise * 36;
      oval(c, px, py, 4, 6, '#63e3e1');
      oval(c, px - 1, py - 2, 2, 3, '#eafff5');
    }
    c.restore(); return;
  }
  if (effect.clean) {
    sprite(c, a[k], x + u * 34, y - rise * 33, w * (1 - u), h * (1 - u), false, false);
  }
  for (let i = 0; i < 14; i++) {
    const angle = i * 2.4;
    const px = x + Math.cos(angle) * mix(18, 68, u);
    const py = y - h * .38 + Math.sin(angle) * 46 * u - u * 58;
    oval(c, px, py, 2 + i % 3, 2 + i % 3, effect.clean ? '#d5a570' : '#ffe59a');
  }
  if (effect.bonus) {
    c.textAlign = 'center'; c.font = 'bold 31px Philosopher, Georgia, serif';
    c.strokeStyle = '#2f1e0f'; c.lineWidth = 5; c.fillStyle = '#fff0a5';
    const label = '+' + effect.bonus, top = y - h - 15 - 40 * u;
    c.strokeText(label, x, top); c.fillText(label, x, top);
  }
  c.restore();
}
export function paintAttunement(c, art, p, t) {
  const fire = p.spell === 'fire';
  const r = p.w * .58;
  const color = fire ? '#ffd785' : '#a9fff5';
  glow(c, p.x, p.y - p.h / 2, r * 1.6, fire ? '#f9702055' : '#48f5f049');
  c.save();
  c.strokeStyle = color; c.lineWidth = 3;
  c.setLineDash([12, 8]); c.lineDashOffset = -t * 26;
  c.beginPath(); c.ellipse(p.x, p.y - 7, r, 18, 0, 0, tau); c.stroke();
  c.restore();
  const x = p.x + p.w * .32, y = p.y - p.h * (fire ? .34 : .57) + Math.sin(t * 3) * 3;
  oval(c, x, y, 25, 25, color); oval(c, x, y, 22.5, 22.5, '#152921');
  sprite(c, art['icon_' + p.spell], x, y + 18, 36, 36, false, false);
}

// A spark leaves the witch's hand. Telekinesis then lifts, tilts and sets
// the obstacle down; its shadow stays on the ground during the whole lift.
export function paintCast(c, art, cast, progress) {
  const { id, from, object } = cast;
  const { x, y, h } = object;
  const fire = object.spell === 'fire';
  const color = fire ? '#ffb84e' : '#75f8e4';
  const tx = fire ? x - 7 : x, ty = y - h * .41;
  const p = Math.min(1, progress * 4);
  const u = Math.max(0, (progress - .25) / .75);
  const lift = Math.sin(Math.PI * u);
  const easing = u * u * (3 - 2 * u);
  c.save();
  if (id === 'spring' && progress >= .25) {
    // Match the stones outlining both paintings as the ice melts away.
    c.globalAlpha = 1 - easing;
    sprite(c, art.ice, x, y, object.w, h, false, false);
    c.globalAlpha = 1;
  }
  if (id.startsWith('resin') || id.startsWith('dust')) {
    const dust = id.startsWith('dust');
    c.globalAlpha = 1 - u;
    sprite(c, art[object.k], x, y, object.w, h);
    sprite(c, dust ? art.icon_dust : art.icon_resin, x + 17, y - 25 - 53 * u, 28 + lift * 23, 35 + lift * 29, false, false);
    c.globalAlpha = 1;
  }
  if (object.to) {
    const { k, w, to } = object;
    const px = x + (to.x - x) * easing;
    const py = y + (to.y - y) * easing;
    const arc = lift * (id === 'trail' ? 100 : 63);
    oval(c, px, py - 4, w * (.4 - lift * .14), 13, '#110c0a55');
    c.save();
    c.translate(px, py - arc - h / 2);
    if (id === 'seal') {
      c.scale(1, Math.cos(easing * Math.PI));
      c.globalAlpha *= 1 - easing;
    } else c.rotate(lift * .26);
    glow(c, 0, 0, w * .85, '#5cfdefad');
    sprite(c, art[k], 0, h / 2, w, h, false, false);
    c.restore();
    if (id === 'log' && lift > 0) {
      c.globalAlpha = lift;
      sprite(c, art.icon_dust, x + 36, y - 25 - 85 * u, 47, 47, false, false);
      c.globalAlpha = 1;
    }
  }
  c.globalCompositeOperation = 'lighter';
  if (p < 1) {
    for (let i = 8; i >= 0; i--) {
      const t = Math.max(0, p - i * .042);
      const px = from.x + (tx - from.x) * t;
      const py = from.y + (ty - from.y) * t - Math.sin(Math.PI * t) * 42;
      glow(c, px, py, 26 - i * 2, color);
      oval(c, px, py, 5 - i * .5, 5 - i * .5, '#fff3cb');
    }
  } else {
    c.globalAlpha = 1 - u;
    glow(c, tx, ty, 105 + u * 80, fire ? '#ff90349d' : '#76eeca88');
    for (let i = 0; i < 24; i++) {
      const a = i * 2.4;
      const r = 9 + (48 + i * 2) * u;
      const px = tx + Math.cos(a) * r;
      const py = ty + Math.sin(a) * r * .65 - (fire ? 92 : 35) * u;
      const size = 1.8 + (i % 3) * .8;
      oval(c, px, py, size, size, color);
    }
  }
  c.restore();
}


// The carvings are legible at half scale and stay visible through the lift:
// the stone in the player's hand does not obscure the matching socket.
function carve(c, p) {
  c.save();
  c.translate(p.x, p.y - 5);
  c.fillStyle = c.strokeStyle = '#b7fff5';
  c.lineWidth = 3.8; c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  if (p.id === 'spiral') {
    for (let j = 0; j <= 37; j++) {
      const r = 1 + j * .52;
      c.lineTo(Math.cos(j / 3) * r, Math.sin(j / 3) * r * .78);
    }
    c.stroke();
  } else {
    if (p.id === 'star') {
      for (let i = 0; i < 16; i++) {
        const r = i % 2 ? 6 : (i % 4 ? 15 : 21);
        c.lineTo(Math.cos(i * tau / 16) * r, Math.sin(i * tau / 16) * r * .81);
      }
    } else {
      c.moveTo(15, -12);
      c.bezierCurveTo(-26, -28, -26, 28, 15, 11);
      c.bezierCurveTo(-10, 14, -10, -14, 15, -12);
    }
    c.fill();
  }
  c.restore();
}

function trace(c, p, color, size, t) {
  c.beginPath();
  c.ellipse(p.x, p.y - 2, size, size * .82 + 2 * Math.sin(t * 3), 0, 0, tau);
  c.strokeStyle = '#162036a6'; c.lineWidth = 6; c.stroke();
  c.strokeStyle = color; c.lineWidth = 2.7; c.stroke();
}

export function paintShrine(c, a, ritual, t, wake) {
  const { x, y, w, h } = shrine;
  const { stage, awake, sensed, claimed } = ritual;
  const warm = awake || stage === 'awaken';
  if (!awake || wake < 1) sprite(c, a['water-sleep'], x, y, w, h);
  if (awake) {
    c.save(); c.globalAlpha = wake;
    sprite(c, a['water-awake'], x, y, w, h);
    // Warm ink ripples replace the ice. Only two strokes; no blurring pass.
    for (let j = 0; j < 2; j++) {
      const u = (t * .57 + j * .5) % 1;
      c.globalAlpha = wake * (1 - u);
      c.strokeStyle = '#fff6b8'; c.lineWidth = 2;
      c.beginPath(); c.ellipse(x + 4, y - 122, 8 + u * 77, 4 + u * 32, 0, 0, tau); c.stroke();
    }
    c.restore();
    if (wake < 1) glow(c, x, y - 108, 99 + 204 * wake, '#ffefadb0');
  }
  if (stage === 'available' || stage === 'awaken') {
    glow(c, x, y - 118, 102 + Math.sin(t * 2) * 14, warm ? '#ffb431bf' : '#56dbf3ab');
    glints(c, { x, y, h }, t, 80, 7);
  }
  for (const p of braziers) {
    const lit = ritual.flames.includes(p.id);
    if (lit) glow(c, p.x, p.y, 90 + 5 * Math.sin(t * 5 + p.x), '#ffad40d8');
    sprite(c, a[lit ? 'water-lit' : 'water-cold'], p.x, p.y + 52, 94, 105);
    if (lit) {
      for (let i = 0; i < 3; i++) {
        const u = (i / 3 + t * .63 + p.x * .007) % 1;
        oval(c, p.x + 14 * Math.sin(i + t * 1.7), p.y - 14 - u * 98, 1.7, 3 * (1 - u), '#ffe589');
      }
    }
  }
  if (stage !== 'locked') for (const p of sockets) {
    const placed = ritual.stones.includes(p.id);
    sprite(c, a[placed ? 'water-' + p.id : 'water-socket'], p.x, p.y + 42, 105, 85);
    if (placed) glow(c, p.x, p.y - 10, 51, warm ? '#ffd65e8c' : '#82ffcf8a');
    else carve(c, p);
  }
  if (sensed) paintFoxCache(c, a, foxCache, t, claimed);
}

export function paintFoxCache(c, a, p, t, claimed) {
  const { x, y, w, h } = p;
  if (!claimed) glow(c, x, y - 39, 104 + Math.cos(t * 3) * 7, '#63eaffcf');
  sprite(c, a[claimed ? 'cache-open' : 'cache-closed'], x, y, w, h);
  if (!claimed) glints(c, p, t, 59, 5);
}

// A shallow eddy in the existing mill stream, rather than a second stone
// basin. Cache the small bank and water texture on the first visible frame.
function poolBank(a) {
  const layer = document.createElement('canvas');
  layer.width = 288; layer.height = 193;
  const c = layer.getContext('2d');
  c.translate(layer.width / 2, layer.height);
  oval(c, 9, -68, 113, 56, '#19382fd3');
  c.save(); c.beginPath(); c.ellipse(10, -70, 107, 51, 0, 0, tau); c.clip();
  c.fillStyle = tile(c, a.water, 292);
  c.fillRect(-102, -124, 224, 110);
  glow(c, 5, -77, 109, '#4bd8ca7c');
  c.restore();
  for (const [k, x, y, w, h] of [
    ['rock_medium_01', -63, -108, 61, 43], ['rock_medium_01', -90, -74, 57, 37],
    ['reeds_01', -97, -79, 56, 83], ['reeds_01', 76, -115, 64, 69],
    ['rock_medium_01', 103, -90, 43, 35], ['rock_medium_01', -72, -21, 64, 41],
    ['flora', -102, -28, 63, 39], ['reeds_01', 99, -32, 63, 85],
  ]) sprite(c, a[k], x, y, w, h, x > 0, false);
  return layer;
}

function lilyPad(c, x, y, w, h) {
  c.save(); c.translate(x, y); c.scale(w, h);
  c.beginPath(); c.arc(0, 0, 1, .52, tau - .27); c.lineTo(.1, -.02); c.closePath();
  c.fillStyle = '#3e7755'; c.fill();
  // Fine veins rather than a bright outline at mobile scale.
  c.lineWidth = .07; c.strokeStyle = '#b3c781'; c.stroke();
  c.beginPath(); c.moveTo(-.87, -.08); c.lineTo(0, 0); c.lineTo(.29, -.79); c.stroke();
  c.restore();
}

export function paintWaterPool(c, a, p, t, now) {
  const { x, y, step, readyAt } = p;
  const bank = a.poolBank ||= poolBank(a);
  c.drawImage(bank, x - bank.width / 2, y - bank.height, bank.width, bank.height);
  const moving = step > 0;
  if (!moving) sprite(c, a.resin_log_01, x - 62, y - 100, 103, 53, true);
  c.save();
  for (let i = 0; i < (moving ? 2 : 1); i++) {
    const u = (t * .52 + .16 + i * .5) % 1;
    const rx = 24 + 46 * u;
    c.globalAlpha = (.72 - u * .59) * (moving ? 1 : .52);
    c.strokeStyle = '#c9ffee'; c.lineWidth = 2.5;
    c.beginPath(); c.ellipse(x + 16, y - 74, rx, rx * .4, 0, .32, 5.57); c.stroke();
  }
  c.restore();
  lilyPad(c, x - 33, y - 57, 24, 10);
  lilyPad(c, x + 47, y - 91, 23, 9);
  lilyPad(c, x + 32, y - 64, 34, 13);
  if (step < 2) {
    const d = moving ? 8 : 4;
    oval(c, x + 37, y - 69, d * .51, d, moving ? '#eec0e5' : '#3a6055');
  } else if (readyAt <= now) {
    glow(c, x + 31, y - 84, 55 + Math.cos(t * 2) * 5, '#ab7bffb5');
    sprite(c, a.waterlily, x + 31, y - 59, 77, 75, false, false);
    glints(c, { x: x + 30, y: y - 74, h: 40 }, t, 36, 4);
  }
}

function paintGauge(c, p, heat) {
  // Always over the pool, never beneath the finger on a side brazier.
  const x = shrine.x - 148, y = shrine.y - 123;
  const offset = n => x + 2.96 * n;
  const good = heat >= p.min && heat <= p.max;
  c.save();
  c.beginPath(); c.roundRect(x - 9, y - 21, 314, 42, 18);
  c.fillStyle = '#29191efa'; c.fill();
  c.strokeStyle = '#f9d782'; c.lineWidth = 3; c.stroke();
  c.beginPath(); c.roundRect(x, y - 12, 296, 24, 10);
  const ramp = c.createLinearGradient(x, y, x + 296, y);
  ramp.addColorStop(0, '#415da2'); ramp.addColorStop(.58, '#ad4b25'); ramp.addColorStop(1, '#e34a28');
  c.fillStyle = ramp; c.fill();
  c.fillStyle = good ? '#a8fa69' : '#65af55';
  c.fillRect(offset(p.min), y - 12, offset(p.max) - offset(p.min), 24);
  for (const v of [p.min, p.max]) {
    c.fillStyle = '#ffe8af'; c.fillRect(offset(v) - 2, y - 14, 4, 28);
  }
  c.translate(offset(heat), y); c.beginPath();
  c.moveTo(0, -23); c.lineTo(9, 0); c.lineTo(0, 23); c.lineTo(-9, 0); c.closePath();
  c.strokeStyle = '#2c1a21'; c.lineWidth = 5; c.stroke(); c.fillStyle = '#fff8d5'; c.fill();
  c.restore();
}

export function paintRitual(c, a, ritual, t, hand, now, hint, hero, discover=false) {
  const placing = ritual.stage === 'stones';
  const remaining = (placing ? stones : braziers).filter(p => !(placing ? ritual.stones : ritual.flames).includes(p.id));
  const source = hand ? remaining.find(p => p.id === hand.id) : hint ? remaining[0] : null;
  if (placing) {
    for (const p of remaining) {
      if (p.id === hand?.id) continue;
      const up = Math.sin(t * 2 + p.x) * 3;
      glow(c, p.x, p.y, 77, '#40dab6a8');
      sprite(c, a['water-' + p.id], p.x, p.y + 43 + up, 116, 95);
    }
    if (!source) return;
    const dest = sockets.find(p => p.id === source.id);
    if(!discover) trace(c, dest, '#abffea', 55, t);
    if (hand) {
      const p = socketAt(hand);
      if(discover && p) trace(c,p,'#e7e2bb',55,t);
      if (!discover && p && p !== dest) trace(c, p, '#ff9079', 56, t);
      c.save(); c.lineCap = 'round'; c.strokeStyle = '#85ffe6ae'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(hero.x - 20, hero.y - 65); c.quadraticCurveTo(hand.x, hero.y - 130, hand.x, hand.y); c.stroke(); c.restore();
      glow(c, hand.x, hand.y, 94, '#8affebce');
      sprite(c, a['water-' + hand.id], hand.x, hand.y + 30, 128, 104, false, false);
    } else if(!discover) {
      trace(c, source, '#fff3b4', 62, t);
      c.save(); c.lineWidth = 4; c.lineCap = 'round'; c.strokeStyle = '#c9fff3';
      c.setLineDash([6, 12]); c.lineDashOffset = -t * 44;
      c.beginPath(); c.moveTo(source.x, source.y - 34); c.lineTo(dest.x, dest.y + 35); c.stroke();
      c.restore();
    } else trace(c,source,'#fff3b4',62,t);
  } else {
    for (const p of remaining) trace(c, p, '#ffd584', 52, t);
    if (!source) return;
    const heat = hand ? fireHeat(now - hand.start) : 0;
    if (hand) {
      glow(c, source.x, source.y, 56 + heat, heat > source.max ? '#ff642cbf' : '#ffba41cc');
      c.save(); c.globalAlpha = .23 + heat * .007;
      sprite(c, a['water-lit'], source.x, source.y + 52, 94, 105, false, false); c.restore();
    } else trace(c, source, '#fff6ba', 65, t);
    paintGauge(c, source, heat);
  }
}

export function paintFox(c, a, p, t, stage, clue) {
  // Keep the paws in phase with distance travelled rather than changing
  // frame on a clock while waiting behind a wall. Both running poses share
  // the same foot baseline; only the body rises, never its ground shadow.
  const running = p.moving && t;
  const stride = (p.walked || 0) * tau / 104;
  const looking = !!clue;
  const k = running ? (Math.sin(stride) > 0 ? 'fox-step' : 'fox-walk') : p.idle > 2.8 && !looking ? 'fox-sit' : 'fox';
  const hop = running ? (1 - Math.cos(stride * 2)) * 1.7 * p.pace : 0;
  const breath = !running && t ? Math.sin(t * 2.45) * .014 : 0;
  glow(c, p.x, p.y - 33, 75, '#63dcf366');
  oval(c, p.x, p.y - 4, p.w * .33 - hop, 8, '#17251a72');
  c.save();
  c.translate(p.x, p.y - hop);
  c.scale(p.left ? -1 : 1, 1 + breath);
  sprite(c, a['water-' + k], 0, 0, p.w, p.h, false, false);
  c.restore();
  if (stage === 'sense') glints(c, p, t, 52, 5);
  if (!looking) return;
  const dx = clue.x - p.x, dy = clue.y - p.y;
  const span = Math.min(1, 150 / Math.max(1, Math.hypot(dx, dy)));
  for (let i = 0; i < 5; i++) {
    const u = (t * .65 + i / 5) % 1;
    const x = p.x + dx * span * u, y = p.y - 43 + dy * span * u - 31 * Math.sin(u * Math.PI);
    oval(c, x, y, 4, 6, '#2da9c9');
    oval(c, x - 1, y - 1, 2.5, 3.5, '#d8fffb');
  }
}

// Scene plates are opened on demand; keep only the current plate alive.
// No full-size animation texture is needed to move a gate or light a rune.
// With onProgress the file is read as a stream, so a trail can show a real
// percent; a request that sends nothing for ART_STALL_MS gives up instead of
// leaving the player on a frozen screen.
export const ART_STALL_MS = 20000;
const artFlights = new Map();
export async function loadOptionalArt(file, onProgress) {
  if (!file) return null;
  if (!onProgress && !artFlights.has(file)) {
    try {
      const im = new Image();
      im.src = new URL(file, document.baseURI).href;
      await im.decode();
      return im;
    } catch { return null; }
  }
  let flight = artFlights.get(file);
  if (!flight) {
    flight = { loaded: 0, total: 0, listeners: new Set() };
    flight.promise = streamArt(file, flight).catch(() => null).finally(() => artFlights.delete(file));
    artFlights.set(file, flight);
  }
  if (onProgress) {
    flight.listeners.add(onProgress);
    onProgress(flight.loaded, flight.total);
  }
  const img = await flight.promise;
  if (onProgress) onProgress(1, 1);
  return img;
}
// Start the download of a trail before the player reaches it. The decoded
// result is shared with loadOptionalArt while it is still in flight.
export function warmArt(file) {
  if (file && !artFlights.has(file)) loadOptionalArt(file, () => {});
}
async function streamArt(file, flight) {
  const abort = new AbortController();
  let stall;
  const alive = () => { clearTimeout(stall); stall = setTimeout(() => abort.abort(), ART_STALL_MS); };
  const tell = () => { for (const f of flight.listeners) f(flight.loaded, flight.total); };
  alive();
  try {
    const response = await fetch(new URL(file, document.baseURI).href, { signal: abort.signal });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    // A compressed body counts decoded bytes against the compressed length.
    const length = response.headers.get('content-encoding') ? 0 : +response.headers.get('content-length') || 0;
    flight.total = length;
    let blob;
    if (response.body && length) {
      const reader = response.body.getReader(), chunks = [];
      for (;;) {
        alive();
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        flight.loaded = Math.min(length, flight.loaded + value.byteLength);
        tell();
      }
      blob = new Blob(chunks, { type: response.headers.get('content-type') || '' });
    } else blob = await response.blob();
    alive();
    const url = URL.createObjectURL(blob);
    try {
      const im = new Image();
      // The fragment keeps the file name readable in dev tools and draw probes.
      im.src = url + '#' + file;
      await im.decode();
      return im;
    } finally { URL.revokeObjectURL(url); }
  } finally { clearTimeout(stall); }
}

// Several files of one trail as a single 0..1 value. A file with a known
// length counts its bytes; one without a length counts when it arrives.
export function artProgress(onChange) {
  const parts = [];
  const value = () => parts.length ? parts.reduce((sum, p) => sum + p(), 0) / parts.length : 0;
  return {
    part() {
      let share = 0;
      parts.push(() => share);
      return (loaded, total) => {
        share = Math.max(share, total ? Math.min(1, loaded / total) : 0);
        onChange(value());
      };
    },
    value,
  };
}

// onProgress receives 0..1, like loadLateMap.
export async function loadScenePlate(id, onProgress) {
  const img = await loadOptionalArt(SCENE_ART[id], onProgress && ((loaded, total) => onProgress(total ? loaded / total : 0)));
  if (!img || id==='forest' || id==='swamp') return img;
  const canvas = document.createElement('canvas');
  canvas.width = SCENE_WIDTH; canvas.height = SCENE_HEIGHT;
  canvas.getContext('2d').drawImage(img, 0, 0, SCENE_WIDTH, SCENE_HEIGHT);
  return canvas;
}

// Only pass the portion of the decoded backdrop inside the current viewport
// to Canvas. Keep original pixel data and project it without a second bitmap.
export function paintSceneMap(c,img,map,view) {
  const x=Math.max(map.x,view.x), y=Math.max(map.y,view.y);
  const w=Math.min(map.x+map.width,view.x+view.w)-x;
  const h=Math.min(map.y+map.height,view.y+view.h)-y;
  if(w<=0||h<=0)return;
  const sx=img.width/map.width,sy=img.height/map.height;
  c.drawImage(img,(x-map.x)*sx,(y-map.y)*sy,w*sx,h*sy,x,y,w,h);
}

const petSizes = { veresk: [127, 125], salamander: [106, 68], griffin: [122, 115], dragon: [112, 111], kryazh:[109,87],trill:[89,85], hedgehog:[79,79], moth:[75,75], magpie:[96,96], hare:[97,97] };
const petColors = { veresk: '#aaffa059', salamander: '#ffac418a',
  griffin: '#ffe7b358', dragon: '#bf9df983', kryazh:'#f9c57a4c', trill:'#84d9f350', hedgehog:'#aaffa039', moth:'#b0a9ff4f', magpie:'#ffdd9440', hare:'#ccd8ef42' };

// The four legs are separated below their knees in the approved 192px
// fawn painting. Pivot those strips at their actual joints instead of
// stretching the entire animal or decoding a new animation atlas.
function hoof(c, img, x, end, knee, swing, lift) {
  c.save(); c.translate(x, knee);
  c.transform(1, 0, swing / (192 - knee), 1 - lift / (192 - knee), 0, 0);
  c.drawImage(img, x, knee - 1, end - x, 193 - knee, 0, -1, end - x, 193 - knee);
  c.restore();
}

function trot(c, img, size, phase, pace) {
  const reach = 9 * Math.sin(phase) * pace, lift = 8 * Math.cos(phase) * pace;
  const fore = Math.max(0, lift), back = Math.max(0, -lift);
  c.scale(size / 192, size / 192);
  c.translate(-96, -192);
  c.drawImage(img, 0, 0, 192, 125, 0, 0, 192, 125);
  c.drawImage(img, 94, 125, 98, 21, 94, 125, 98, 21);
  hoof(c, img, 0, 61, 125, reach, fore);
  hoof(c, img, 61, 94, 125, -reach, back);
  hoof(c, img, 94, 113, 146, -reach, back);
  hoof(c, img, 113, 192, 146, reach, fore);
}

// A 384 × 128 atlas: the hovering body, then one outstretched wing.
// Mirror it about the two shoulders; leave the face and body unscaled.
function paintOwl(c, a, p) {
  const img = a['owl-flight'], fallback = a['familiar-owl'];
  if (!img && !fallback) return;
  const beat = p.beat || 0, height = p.flightHeight ?? 120;
  const spread = 1 - .16 * beat * beat;
  const shadow = (37 - (height - 110) * .084) * spread;
  oval(c, p.x, p.y - 4, shadow, 8, '#20192c38');
  oval(c, p.x, p.y - 4, shadow * .58, 5, '#20192c26');
  c.save();
  c.translate(p.x, p.y - height);
  if (!p.left) c.scale(-1, 1);
  if (img) {
    c.rotate(-.16 * p.pace);
    for (let side = -1; side <= 1; side += 2) {
      c.save();
      c.translate(side * 13, -4);
      c.scale(side, 1);
      c.rotate(-.28 + .66 * beat + side * .06 * p.pace);
      c.drawImage(img, 128, 0, 256, 128, -10, -22, 94 * spread, 56);
      c.restore();
    }
    c.drawImage(img, 0, 0, 128, 128, -31, -36, 82, 82);
  } else sprite(c, fallback, 0, 39, 78, 78, true, false);
  c.restore();
}

export function paintSceneCompanion(c, a, p, id, t) {
  if (id === 'kapel') return paintFox(c, a, p, t, 'done', null);
  if (id === 'owl') return paintOwl(c, a, p);
  const img = a['familiar-' + id];
  if (!img || !petSizes[id]) return;
  const [w, h] = petSizes[id];
  const pace = t ? p.pace || 0 : 0;
  const phase = (p.walked || 0) * tau / (id === 'salamander' ? 76 : 124);
  const step = Math.sin(phase), breath = t ? Math.sin(t * 2.35) * (1 - pace) : 0;
  const alwaysFlying=id==='moth'||id==='magpie';
  const winged = id === 'griffin' || id === 'dragon' || id === 'trill' || alwaysFlying;
  const overhead = alwaysFlying?55+(t?Math.sin(t*4.5)*3:0)+pace*15:winged ? pace * (13 + Math.sin(t * 4.5) * 2)
    : (id === 'veresk' ? 2.3 : 1.2) * pace * step * step;
  oval(c, p.x, p.y - 4, Math.max(w*.15,w * .28 - overhead * .13), 8, '#17251a72');
  glow(c, p.x, p.y - h * .38 - overhead, w * .58, petColors[id]);
  c.save();
  c.translate(p.x, p.y - overhead);
  c.scale(p.left ? -1 : 1, 1 + breath * .012);
  if (winged) c.rotate(.064 * pace + breath * .014);
  else if (id === 'salamander') c.transform(1, 0, .066 * pace * step, 1, 0, 0);
  if (id === 'veresk' && pace > .03 && img.width === 192 && img.height === 192)
    trot(c, img, Math.min(w, h), phase, pace);
  else sprite(c, id==='kryazh' && step>0 && pace>.1 && a['kryazh-step'] || img, 0, 0, w, h, false, false);
  c.restore();
}

function strokeSeries(c, pts, color, width) {
  if (!pts?.length) return;
  c.beginPath(); c.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y);
  c.strokeStyle = color; c.lineWidth = width; c.lineCap = c.lineJoin = 'round'; c.stroke();
}

function smallRing(c, x, y, rx, ry, ink, width = 3.2) {
  c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, tau);
  c.strokeStyle = ink; c.lineWidth = width; c.stroke();
}

function magicGlyph(c, type, x, y, r, color) {
  c.save(); c.translate(x, y); c.scale(r, r); c.lineWidth = .12; c.lineCap = c.lineJoin = 'round';
  c.strokeStyle = c.fillStyle = color;
  c.beginPath();
  if (type === 'moon') {
    c.moveTo(.59, -.85); c.bezierCurveTo(-1.28, -.8, -1.05, 1.07, .67, .69);
    c.bezierCurveTo(-.17, .7, -.42, -.29, .59, -.85); c.fill();
  } else if (type === 'eye') {
    c.moveTo(-1, 0); c.quadraticCurveTo(0, -1, 1, 0); c.quadraticCurveTo(0, 1, -1, 0); c.stroke();
    c.beginPath(); c.arc(0, 0, .24, 0, tau); c.fill();
  } else if (type === 'leaf') {
    c.moveTo(-.64, .75); c.quadraticCurveTo(-.94, -.69, .88, -.86);
    c.quadraticCurveTo(.8, .83, -.64, .75); c.moveTo(-.9, .93); c.lineTo(.48, -.42); c.stroke();
  } else if (type === 'roots') {
    c.moveTo(0, -.87); c.lineTo(0, .82); c.moveTo(0, .14); c.lineTo(-.72, .79);
    c.moveTo(0, .14); c.lineTo(.73, .79); c.moveTo(0,-.52); c.lineTo(-.49,-.13);
    c.moveTo(0, -.52); c.lineTo(.48, -.13); c.stroke();
  } else {
    for (const f of [-.42, .08, .58]) {
      c.moveTo(-.85, f);
      c.bezierCurveTo(-.32, f - .45, .26, f + .45, .85, f - .11);
    }
    c.stroke();
  }
  c.restore();
}

const shortPt = (x, y) => ({ x, y });
const GARDEN_LAMP = shortPt(98, 124);
const GARDEN_BED = shortPt(433, 356);
const edgeDirection = [[152,92], [146,143], [-131,74], [-53,-179]];

function beam(c, from, to, ink = '#c9ffe3') {
  c.beginPath(); c.moveTo(from.x, from.y); c.lineTo(to.x, to.y);
  c.lineCap = 'round'; c.strokeStyle = '#7ce5ff3e'; c.lineWidth = 19; c.stroke();
  c.strokeStyle = '#9de9edab'; c.lineWidth = 8; c.stroke();
  c.strokeStyle = ink; c.lineWidth = 3.5; c.stroke();
}

function paintMirror(c, a, p, angle, live) {
  const sided = angle % 2 !== 0;
  const img = a[sided ? 'exp-mirror-edge' : 'exp-mirror'];
  if (img) sprite(c, img, p.x, p.y + 43, 110, 150, angle >= 2, false);
  else {
    c.save(); c.translate(p.x, p.y); c.rotate((angle === 1 || angle === 2 ? 1 : -1) * .28);
    oval(c, 0, 0, sided ? 16 : 29, 47, '#624633'); oval(c, 0, 0, sided ? 12 : 24, 42, '#d2bc75');
    oval(c, 0, 0, sided ? 8 : 19, 37, live ? '#bce6ec' : '#74aeda');
    oval(c, -4, -10, sided ? 2 : 5, 23, '#effaff9f');
    c.restore();
  }
  smallRing(c, p.x, p.y + 39, 38, 13, live ? '#dbf0b5b8' : '#97bed2a8');
}

function drawGarden(c, a, q, cfg, t) {
  const west = cfg['mirror-west'], east = cfg['mirror-east'];
  const w = q.mirrors.west, e = q.mirrors.east;
  const wLive = w === 1, eLive = wLive && e === 3;
  const plant = a[q.done ? 'exp-moonflower-bloom' : 'exp-moonflower-wilt'] || (q.done ? a.herb : a.reeds_01);
  // Both stands have the same brass wear marks, not a dot at the solution.
  for(const p of [west,east]){
    c.save();c.translate(p.x,p.y+38);c.scale(1,.50);
    c.strokeStyle='#514226b0';c.lineWidth=3.0;c.beginPath();c.arc(0,0,35,0,tau);c.stroke();
    for(let i=0;i<4;i++){c.rotate(tau/4);oval(c,31,0,4,3,'#f3d288ba');}
    c.restore();
  }
  sprite(c, plant, GARDEN_BED.x, GARDEN_BED.y + 40, q.done ? 150 : 115, q.done ? 167 : 93, false, false);
  if (q.done) glow(c, GARDEN_BED.x, GARDEN_BED.y - 19, 69 + Math.cos(t * 2) * 6, '#d0fff2b0');
  beam(c, GARDEN_LAMP, west);
  if (wLive) beam(c, west, east);
  else {
    const end = w===0 ? shortPt(213,245) : shortPt(west.x + edgeDirection[w][0], west.y + edgeDirection[w][1]);
    beam(c, west, end, '#acdce9b8');
    glow(c,end.x,end.y,23,'#ddfffab8');
  }
  if (wLive) {
    if (eLive) beam(c, east, GARDEN_BED, '#ffefc8');
    else beam(c, east, shortPt(east.x + edgeDirection[e][0], east.y + edgeDirection[e][1]), '#acdce9b8');
  }
  paintMirror(c, a, west, w, wLive);
  paintMirror(c, a, east, e, eLive);
}

const millStreams = [
  [[331,474],[429,447],[429,515],[437,555],[459,592],[457,628],[472,666],[392,682],[375,645],[359,609],[342,582],[319,544],[321,507]],
  [[239,449],[288,446],[298,463],[284,503],[285,545],[304,580],[329,622],[349,660],[348,692],[320,736],
    [313,788],[328,832],[293,816],[271,785],[269,733],[287,682],[287,654],[261,616],[219,586],[184,560],[163,526],[172,502],[204,475]],
  [[392,682],[472,666],[475,705],[460,756],[438,793],[437,840],[449,885],[482,916],[437,901],[393,884],[361,861],
    [345,828],[346,784],[356,747]],
];
const millCurrents = [
  [shortPt(384,479), shortPt(378,533), shortPt(403,585), shortPt(423,631)],
  [shortPt(214,506), shortPt(238,568), shortPt(305,631), shortPt(307,711), shortPt(294,780)],
  [shortPt(411,733), shortPt(391,799), shortPt(399,847), shortPt(440,890)],
];
const gateNames = ['west', 'center', 'east'];
const millTexture = new WeakMap();

function paintMillWater(c, a, banks, flow, t) {
  let pattern = millTexture.get(c);
  if (!pattern) { pattern = tile(c, a.water, 310); millTexture.set(c, pattern); }
  c.save();
  c.beginPath(); c.moveTo(...banks[0]);
  for (let i = 1; i < banks.length; i++) c.lineTo(...banks[i]);
  c.closePath();
  c.strokeStyle='#594a35b5';c.lineWidth=4;c.lineCap=c.lineJoin='round';c.stroke();
  c.fillStyle = '#224a4c'; c.fill();
  c.clip();
  c.globalAlpha = .9; c.fillStyle = pattern; c.fillRect(141, 425, 401, 522);
  c.strokeStyle='#b8d7aa9c';c.lineWidth=2.3;c.stroke();
  c.globalAlpha = .77;
  for (let j = 0; j < flow.length - 1; j++) {
    const u = (t * .47 + j * .36) % 1;
    const px = mix(flow[j].x, flow[j + 1].x, u), py = mix(flow[j].y, flow[j + 1].y, u);
    c.beginPath(); c.moveTo(px - 14, py + 1); c.quadraticCurveTo(px - 4, py + 6, px + 13, py - 1);
    c.strokeStyle = '#c9ffe1a6'; c.lineWidth = 2.2; c.stroke();
  }
  c.restore();
}

function paintLever(c, a, p, open) {
  const { x, y } = p;
  const im = a[open ? 'exp-sluice-open' : 'exp-sluice-closed'];
  if (im) { sprite(c, im, x, y + 38, 105, 117, false, false); return; }
  c.save(); c.translate(x, y);
  c.fillStyle = '#312116'; c.fillRect(-42, -24, 9, 75); c.fillRect(33, -24, 9, 75);
  const lip = open ? -28 : -5;
  c.fillStyle = '#6f492f'; c.fillRect(-34, lip, 68, 34);
  c.strokeStyle = '#382414'; c.lineWidth = 2.5;
  for (let i = -26; i <= 28; i += 13) { c.beginPath(); c.moveTo(i, lip + 2); c.lineTo(i, lip + 32); c.stroke(); }
  strokeSeries(c, [shortPt(-17, lip + 3), shortPt(open ? -25 : 6, lip - 26)], '#c99f63', 6.5);
  oval(c, 11, lip + 9, 3.5, 3.5, '#d2b279');
  c.restore();
}

function drawMill(c, a, mill, cfg, t, hand) {
  for (let i = 0; i < 3; i++) {
    const gate = gateNames[i];
    const stone = gate === 'center' || mill.stones[gate] === 'bank';
    if (mill.gates[gate] === 'open' && stone && (i !== 2 || (mill.gates.west === 'open' && mill.stones.west === 'bank'))) paintMillWater(c, a, millStreams[i], millCurrents[i], t + i * .47);
  }
  const moving = mill.done;
  // The wheel sits in a headrace; foamy water peels around its spokes only
  // once the solved channels lead into it.
  if (moving) for(let j=0;j<5;j++){
    const u=(t*.71+j*.2)%1;
    oval(c,401+j*6+u*5,461+u*27,9*(1-u),2,'#d7f0d7b6');
  }
  c.save();
  c.translate(448, 364);
  if (moving) c.rotate(t * 1.42);
  oval(c, 0, 0, 101, 114, '#241a1377');
  c.drawImage(a.riverside, 785, 143, 464, 486, -107, -113, 214, 225);
  c.restore();
  for (const id of gateNames) paintLever(c, a, cfg['gate-' + id], mill.gates[id] === 'open');
  for (const id of ['west','east']) {
    const p = cfg['stone-' + id];
    if (p.id === hand?.control.id) continue;
    const at = mill.stones[id] === 'bank' ? p.drop : p;
    sprite(c, a['moss-rock'], at.x, at.y + 28, 91, 78);
  }
}

function drawChamber(c, a, q, layout, t) {
  if (q.mural) glow(c, 158, 264, 87, '#a7f3e87a');
  if (q.record) glow(c, 578, 373, 80, '#ffd89f7c');
  for (const [id, glyph] of [['ember-roots','roots'], ['ember-moon','moon'], ['ember-tide','tide']]) {
    const p = layout[id], lit = q.braziers.includes(id);
    magicGlyph(c, glyph, p.x, p.y - 5, 17, lit ? '#fff2a1' : '#cbb17c');
    if (lit) {
      glow(c, p.x, p.y - 20, 72 + Math.sin(t * 7 + p.x) * 6, '#ff9249ac');
      for (let i = 0; i < 3; i++) {
        const u = (i / 3 + t * .63) % 1;
        oval(c, p.x + 9 * Math.sin(i + t * 5), p.y - 9 - u * 40, 3, 5 * (1 - u), '#ffefb6');
      }
    }
  }
  if (q.braziers.length === 3) {
    c.save();
    // Inlay inside the stone jambs follows the painted masonry. A shallow
    // shelf seam and brass ring replace the flat black panel.
    c.beginPath();c.moveTo(299,439);c.lineTo(299,270);
    c.quadraticCurveTo(362,179,446,267);c.lineTo(446,438);c.closePath();
    const shade = c.createLinearGradient(0,226,0,440);
    shade.addColorStop(0,'#262d36');shade.addColorStop(.52,'#40433b');shade.addColorStop(1,'#2a211b');
    c.fillStyle = shade; c.fill();
    c.strokeStyle='#7d5c40'; c.lineWidth=4;c.stroke();c.clip();
    for(let j=0;j<8;j++){
      const y=234+j*28;
      c.fillStyle='#504137';c.fillRect(294,y,160,1.3);
      c.fillStyle='#bba07830';c.fillRect(294,y+1.4,160,1.1);
      c.fillStyle='#251f1e75';c.fillRect(327+j%2*37,y,1.5,26);
    }
    glow(c,374,343,94,'#718b8e86');
    smallRing(c,371,342,51,51,'#8e653e',3.3);
    smallRing(c,371,342,47,47,'#d7ac628c',1.8);
    c.fillStyle='#513527';c.fillRect(298,425,148,14);
    c.fillStyle='#b28a5b56';c.fillRect(298,425,148,2);
    c.restore();
    magicGlyph(c,'moon',371,342,23,'#f4db9d');
  }
}

function drawForest(c, a, e, cfg, t, hand) {
  const q = e.forest;
  const branch = cfg['root-trace'].trace;
  if (e.lens.equipped && !q.trace && !hand) {
    // Under the lens the first nub glints. The actual painted root leads
    // from there, but a completed answer line isn't pinned to the map.
    const first=branch[0];
    glow(c,first.x,first.y,38+Math.sin(t*2)*4,'#a5e89b63');
    oval(c,first.x+3,first.y-2,3.8,2.4,'#f1f8bcac');
  }
  const stone = cfg['tree-stones'], thorn = cfg['tree-bramble'], fawn = cfg.fawn;
  if (hand?.control.id !== stone.id) {
    const at = q.stones ? stone.drop : stone;
    sprite(c, a['moss-rock'], at.x, at.y + 23, 100, 91);
  }
  if (!q.bramble) {
    // Thorny ground cover is rooted on the right bank and crawls across
    // the arched path. It isn't a second loose log lying on the trail.
    const r=mulberry32(347);
    for(let i=0;i<9;i++){
      const x=thorn.x-59+i*11,y=thorn.y+22+r()*21;
      c.lineCap='round';c.beginPath();c.moveTo(x,y);
      c.bezierCurveTo(x-54,y-36,x+40,y-54,x+23,y-29-r()*45);
      c.strokeStyle='#392d2b';c.lineWidth=6;c.stroke();
      c.strokeStyle='#9a6f52';c.lineWidth=2;c.stroke();
      c.beginPath();c.moveTo(x-6,y-19);c.lineTo(x-21,y-20);c.moveTo(x+17,y-39);c.lineTo(x+28,y-29);
      c.stroke();
    }
    glow(c,thorn.x,thorn.y,42,'#513a5166');
  }
  if (!q.restored && FOREST_FX.archSeal) {
    const [left,right]=FOREST_FX.archSeal;
    c.save();c.lineCap='round';
    for(let i=0;i<4;i++){
      c.beginPath();c.moveTo(left.x,left.y-i*9);
      c.bezierCurveTo(left.x+54,left.y-63+i*13,right.x-43,right.y+13-i*22,right.x,right.y-38+i*10);
      c.lineWidth=11-i*1.6;c.strokeStyle='#49382c';c.stroke();
      c.lineWidth=3;c.strokeStyle='#916744';c.stroke();
    }
    c.restore();
  }
  if (q.trace && !q.veresk) {
    const img = a['familiar-veresk'];
    if (img) sprite(c, img, fawn.x, fawn.y + 45, 136, 133);
    glow(c, fawn.x, fawn.y + 20, 72, '#c7ff9f91');
    smallRing(c, fawn.x, fawn.y + 36, 44, 18, '#b8eca187');
  }
  if (q.veresk && !q.restored) {
    const node=cfg[q.roots?'tree-heart':'tree-roots'];
    glow(c,node.x,node.y,59+5*Math.sin(t*3),'#9cff8f91');
    magicGlyph(c,q.roots?'leaf':'roots',node.x,node.y,18,'#d7ffb2');
  }
  if (q.restored && !q.done) {
    const trace = cfg['swamp-trace'];
    glow(c,trace.x,trace.y,68,'#b8e3ffb2');
    magicGlyph(c,'moon',trace.x,trace.y,23,'#e3f7ff');
  }
  if (q.restored) {
    for (const [x, y, h] of FOREST_FX.restored) {
      sprite(c, a.flora, x, y, h * 1.5, h, x%2===0, false);
    }
    const {x,y}=FOREST_FX.glow;
    glow(c,x,y,102,'#b0e78969');
    glints(c,{x,y,h:68},t,87,5);
  }
}

function forestInterior(c,a,p) {
  const img=a['forest-interior']||a.interior,w=347,h=231;
  const x=p.x-w*.5,y=p.y-h;
  const mid=img.width*.5,left=FOREST_HOUSE_DOOR_X-x;
  // The cutaway and bottom trim share the very same offset doorway as the
  // cottage art. Keep the four corners on the same ground anchor.
  c.drawImage(img,0,0,mid,img.height,x,y,left,h);
  c.drawImage(img,mid,0,img.width-mid,img.height,x+left,y,w-left,h);
}

function forestStakes(c,a,k,p){
  const {x,y,w}=p, broad=k==='house', rx=w*(broad?.40:.39), ry=broad?48:26;
  const ground=y-ry*.68;
  c.save();
  // A reserved plot is soil and real stakes, not a floating shop tile.
  oval(c,x,ground,rx,ry,'#583b255c');
  oval(c,x,ground-1,rx*.86,ry*.82,'#a7814a42');
  c.beginPath();c.ellipse(x,ground,rx*.87,ry*.83,0,0,tau);
  c.strokeStyle='#d5b67b77';c.lineWidth=2;c.setLineDash([6,7]);c.stroke();c.setLineDash([]);
  for(const [dx,dy] of [[-.76,-.38],[.76,-.38],[-.76,.42],[.76,.42]]){
    const u=x+rx*dx,v=ground+ry*dy;
    oval(c,u,v,8,3,'#49332458');
    c.fillStyle='#594126';c.fillRect(u-4,v-22,8,22);
    c.fillStyle='#b79056';c.fillRect(u-3,v-22,3,20);
    c.fillStyle='#e2bb79';c.fillRect(u-4,v-22,8,3);
  }
  c.restore();
}

function forestSpring(c,a,r,k,p,t){
  const {x,y,w,h}=p, stage=r.irrigation;
  const flowing=['lifted','private','public','paid'].includes(stage);
  if(k==='irrigation'){
    const img=a[flowing?'forest-sluice':'forest-sluice-dry']||a['forest-sluice']||a.well;
    sprite(c,img,x,y,w,h);
    if(stage==='seen' || !stage) {
      // Real damp marks, not a directional arrow.
      oval(c,x-85,y-12,27,6,'#75929681');oval(c,x-100,y-1,12,4,'#afd4c582');
    }
  } else if(k==='roots'){
    sprite(c,a.resin_log_01,x,y,w,h,false,false);
    if(stage==='seen' || !stage){
      for(let j=0;j<5;j++){
        c.beginPath();c.moveTo(x-54+j*18,y-8);c.quadraticCurveTo(x+j*5,y-75,x+42-j*9,y-7);
        c.strokeStyle='#6b4d2e';c.lineWidth=6;c.lineCap='round';c.stroke();
      }
    } else {
      sprite(c,a.flora,x+11,y-4,83,60,false,false);
      glow(c,x,y-24,47,'#c7ed8544');
    }
  }
}

function irrigationChannel(c,r,t) {
  const stage=r.irrigation;
  if(!['lifted','private','public','paid'].includes(stage))return;
  const intoPlot=stage==='private';
  const intoPublic=stage==='public'||stage==='paid';
  c.save();
  const {start,common,private:home,public:outside}=FOREST_FX.irrigation;
  c.beginPath();c.moveTo(...start);c.bezierCurveTo(...common);
  if(intoPlot)c.bezierCurveTo(...home);
  if(intoPublic)c.bezierCurveTo(...outside);
  c.strokeStyle='#4c422f83';c.lineWidth=11;c.lineCap='round';c.stroke();
  c.strokeStyle='#527b73c8';c.lineWidth=6;c.stroke();
  c.strokeStyle='#cbe9ce6b';c.setLineDash([4,13]);c.lineDashOffset=-24*t;c.lineWidth=1.6;c.stroke();
  if(intoPublic) {
    const [x,y]=outside.slice(-2);
    // The communal channel drains into a clearly visible seep off the paths.
    oval(c,x+5,y+5,28,12,'#63764e92');
    oval(c,x+5,y+3,17,7,'#466b67a0');
    oval(c,x+5,y+1,9,2,'#b4d2a440');
  }
  c.restore();
}

function forestPlant(c,a,r,k,p,t) {
  const {x,y,w,h}=p;
  if(k==='seeds'){
    sprite(c,a['forest-seeds']||a.city_walk_sacks,x,y,w,h);
    if(!['take','leave'].includes(r.seeds))for(let i=0;i<5;i++){
      const u=(t*.28+i*.39)%1;
      oval(c,x-28+u*81,y-37-(i%3)*16+Math.sin(7*u+i)*9,2.4,2.4,'#e6f4a8ba');
    }
    return;
  }
  const picked=k==='bell'&&r.seeds==='take';
  const bloom=k==='bell'&&(['restored','leave'].includes(r.seeds)||r.seedLegacy);
  const img=k==='fern'?a.reeds_01:k==='heather'?a.flower_purple_01:a.flower_white_01;
  if(img)sprite(c,img,x,y,w*(picked?.72:1),h*(picked?.71:1),false,false);
  if(bloom) {
    for(let i=-1;i<=1;i++)sprite(c,img||a.flora,x+i*27,y-i*i*8,w*.64,h*.88,i===-1,false);
    glow(c,x,y-h*.62,64,'#edffd090');
  }
}

function forestWork(c,a,r,k,p,t,now,canopy){
  const {x,y,w,h}=p,o=r.owned||{};
  const draw=(img,w2=w,h2=h,x2=x,y2=y)=>sprite(c,img,x2,y2,w2,h2);
  if(k==='house') {
    if(o.house)draw(a['forest-cottage']||a.cottage);
    else forestStakes(c,a,k,p);
  } else if(k==='stall'){
    if(!o.stall){forestStakes(c,a,k,p);return;}
    if(r.duty && a['forest-seller'])paintResident(c,a,{k:'forest-seller',x,y:y-52,w:68,h:120},t);
    draw(a['forest-stall']||a.stall);
    if(o.shelf || o.gemshelf)draw(a['forest-display']||a.shelf,77,82,x+65,y);
    if(o.gemshelf){
      glow(c,x+65,y-37,48,'#acfaff91');
      smallRing(c,x+65,y-4,35,8,'#94d6e0d9',2.2);
    }
  } else if(k==='plot'||k==='plot2'){
    if(!o.plot&&k==='plot'){forestStakes(c,a,k,p);return;}
    const crop=r[k==='plot'?'crop':'crop2'], done=crop?.at<=now;
    if(k==='plot2'&&o.gemplot2&&a['forest-glass'])draw(a['forest-glass'],183,144,x,y-20);
    draw(done?a['forest-nursery']||a.bed:a['forest-nursery-empty']||a.bed);
    if(k==='plot2'&&canopy&&a['porch-normal'])sprite(c,a['porch-normal'],x,y-47,181,128,false,false);
    if(crop && !done)for(let i=-1;i<=1;i++)
      draw(a.herb,31,34,x+i*29,y-37-Math.abs(i)*3);
    if(done)glow(c,x,y-62,51,'#bef08b58');
    if(crop?.assisted)draw(a['forest-rack']||a.herb,59,45,x-61,y);
    if(k==='plot'&&r.bonusWater)glow(c,x+44,y-48,39,'#9dddca83');
  } else if(k==='brew'){
    const premium=o.gemhearth, improved=premium||o.hearth;
    draw(a['forest-workbench']||a.shelf,104,104,x-12,y);
    if(improved)draw((premium?a['forest-moonHearth']:a['forest-hearth'])||a['hearth-lit'],79,88,x+29,y+2);
    else draw(a['pot-good'],54,64,x+25,y+3);
    if(r.brew){
      const ready=r.brew.at<=now;
      glow(c,x,y-75,53,ready?'#eddc99af':'#95f4c38e');
      for(let i=0;i<4;i++){
        const u=(t*.7+i*.26)%1;
        oval(c,x+12*Math.sin(5.5*u+i),y-70-31*u,3,3,ready?'#fff3b7':'#baffcd');
      }
    }
  } else if(k==='stock'){
    if(o.rack)draw(a['forest-rack']||a.shelf,88,73,x,y-53);
    draw(a['cache-closed']||a.shelf);
    if(r.cargo)draw(a.city_walk_sacks,52,48,x-39,y+6);
  } else if(k==='contracts')draw(a.board);
  else if(k==='caretaker'){
    paintResident(c,a,{...p,k:a['forest-caretaker']?'forest-caretaker':'npc-veda'},t);
  } else if(['irrigation','roots','lever'].includes(k))forestSpring(c,a,r,k,p,t);
  else forestPlant(c,a,r,k,p,t);
}

function forestSign(c,p,r,hero,t,now){
  if(p.trail) {
    fingerpost(c,p.x,p.y,p.label,p.id==='forest-trail'?'right':'left',false,t);
    return;
  }
  if(Math.abs(p.x-hero.x)>215 || Math.abs(p.y-hero.y)>222)return;
  const key=p.id.slice('forest-'.length), o=r.owned||{};
  const timer=value=>value.at<=now?'Готово':Math.ceil((value.at-now)/1000)+' с';
  const names={
    house:o.house?'Войти':'Лесной дом',stall:o.stall?'Лавка':'Место для лавки',
    contracts:'Заказы', caretaker:'Лукерья',
    plot:r.crop?'Корешки · '+timer(r.crop):o.plot?'Питомник':'Поставить питомник',
    plot2:r.crop2?'Корешки · '+timer(r.crop2):'Вторая грядка',
    brew:r.brew?'Лак · '+timer(r.brew):'Котёл',stock:'Кладовая',exit:'Во двор',
    irrigation:'Родник',roots:'Корни',lever:'Заслонка',seeds:'След из семян',
    'seed-fern':'Папоротник','seed-heather':'Куст вереска','seed-bell':'Колокольчик',
  };
  const label=names[key], x=p.x, y=p.y+(key==='exit'?22:p.indoor||key==='lever'?-58:key==='caretaker'?-79:45);
  if(!label || Math.abs(x-hero.x)<67&&Math.abs(y-(hero.y-85))<48)return;
  c.save();c.textAlign='center';c.textBaseline='middle';c.font='bold 22px Philosopher, Georgia, serif';
  const w=Math.min(242,Math.ceil(c.measureText(label).width)+32);
  enamel(c,x,y,w,'#cfb37d','#35271be9');
  c.fillStyle='#fff0c1';c.fillText(label,x,y,w-18);c.restore();
}

export function paintForestClearing(c,a,state,points,t,view,hero,pet,petId) {
  const e=state.free.expansion,r=e.forestRegion||{},o=r.owned||{};
  const {x,y,w,h}=view, edge=x+w;
  const visible=(p)=>p.x+p.w*.5>=x-40 && p.x-p.w*.5<=edge+40 && p.y>=y-40 && p.y-p.h<=y+h+40;
  if(visible({x:FOREST_WORKS.irrigation.x,y:FOREST_WORKS.irrigation.y+200,w:850,h:600}))
    irrigationChannel(c,r,t);
  const house=FOREST_WORKS.house, inside=inForestHouse(hero,e);
  const distanceX=Math.abs(hero.x-FOREST_HOUSE_DOOR_X), dy=hero.y-house.y;
  const cut=inside?1:o.house&&dy>=0&&dy<42 ? (1-dy/42)*Math.max(0,Math.min(1,(71-distanceX)/30)) : 0;
  if(cut){
    c.save();c.globalAlpha=cut;
    forestInterior(c,a,house);
    c.restore();
  }
  const layers=[hero];
  if(pet)layers.push(pet);
  for(const [key,p] of Object.entries(FOREST_WORKS)){
    const indoor=key==='brew'||key==='stock';
    // The sluice image includes its handle; it has its own hit target but
    // must not be drawn as a second loose object next to the spring.
    if(key==='lever'||!visible(p)||key==='plot2'&&!o.plot2&&!o.gemplot2 || indoor&&!cut || key==='house'&&inside)continue;
    if(inside && !indoor && key!=='house' && hero.y>p.y-76 && Math.abs(hero.x-p.x)<65)continue;
    const behind=hero.y<p.y && p.y-hero.y<p.h && Math.abs(hero.x-p.x)<p.w*.43;
    const opacity=(key==='house'?1-cut:indoor?cut:1)*(behind?.49:1);
    layers.push({...p,key,opacity});
  }
  const now=wallTime(state);
  for(const p of layers.sort((l,v)=>l.y-v.y)){
    if(p===hero)paintHero(c,a,hero,state.hero,t);
    else if(p===pet)paintSceneCompanion(c,a,pet,petId,t);
    else {
      c.save();c.globalAlpha*=p.opacity;
      forestWork(c,a,r,p.key,p,t,now,state.rubleOwned?.forestPack);
      c.restore();
    }
  }
  for(const p of points)if(p.kind==='regional' && visible(p))forestSign(c,p,r,hero,t,now);
}

const sourceLook = {
  mistmint: ['frost', 93, 92],
  seedLunarflower:['flower_white_01',46,35],
  forestroot:['resin_log_01',72,41],pollen:['herb',52,48],treesap:['herb',51,60],
  marshreed: ['reeds_01', 69, 90], mistflower: ['flora', 74, 65], astraldust: ['rune_sigil_01', 70, 65]
};

function drawSceneSources(c, a, points, state, t) {
  for (const p of points) {
    if (p.kind !== 'resource') continue;
    const [key, w, h] = sourceLook[p.id] || ['herb', 78, 70];
    const ms = p.source.readyAt - wallTime(state);
    if (ms > 0) {
      sprite(c, a[key], p.x, p.y + 25, w * .52, h * .52, false, false);
      const sec = Math.ceil(ms / 1000), label = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
      c.save(); enamel(c, p.x, p.y + 18, 78, '#caad75', '#51301fea');
      c.fillStyle = '#fff0bd'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold 24px Georgia, serif';
      c.fillText(label, p.x, p.y + 19); c.restore();
    } else {
      glow(c,p.x,p.y, p.id==='seedLunarflower'?28:45, p.id==='pollen'?'#d2eef78b':'#88dacf82');
      sprite(c, a[key], p.x, p.y + 21, w, h, false, false);
      glints(c, { x: p.x, y: p.y + 12, h }, t, 38, 3);
    }
  }
}

function drawSceneHand(c, a, hand, now) {
  if (!hand) return;
  const p = hand.control;
  if (p.kind === 'hold') {
    const u = Math.min(1, (now - hand.started) / HOLD_MS);
    const color = { fire:'#ffe18b', life:'#d5ffc0', astral:'#e2ccff', ritual:'#ffe4a3' }[p.choice];
    glow(c, p.x, p.y, 55 + 55 * u, color + '80');
    smallRing(c, p.x, p.y, 51, 51, '#31251ad0', 8);
    c.beginPath(); c.arc(p.x, p.y, 51, -Math.PI / 2, -Math.PI / 2 + tau * u);
    c.lineWidth = 5; c.strokeStyle = color; c.stroke();
  } else if (p.kind === 'drag') {
    if (Math.hypot(hand.initial.x-hand.at.x,hand.initial.y-hand.at.y)<14) return;
    const valid = Math.hypot(hand.at.x - p.drop.x, hand.at.y - p.drop.y) <= 68;
    smallRing(c, p.drop.x, p.drop.y, 56, 32, valid ? '#fff9b2' : '#a9eec7');
    strokeSeries(c, [p, hand.at], '#88fff297', 3.3);
    glow(c, hand.at.x, hand.at.y, 78, '#80eada7a');
    sprite(c, p.key && a[p.key] || a['moss-rock'], hand.at.x, hand.at.y + (p.key?p.h*.5:25), p.key?p.w:100, p.key?p.h:94);
  } else if (p.kind === 'trace') {
    for (let i = 1; i < hand.traced; i++) beam(c, p.trace[i - 1], p.trace[i], '#ddfff1');
    const k = p.trace[Math.min(hand.traced, p.trace.length - 1)];
    smallRing(c, k.x, k.y, 24, 16, '#eeffc9');
    oval(c, hand.at.x, hand.at.y, 8, 8, '#c4ffe4');
  } else {
    smallRing(c, p.x, p.y, 48, 48, '#c8faff', 3);
    strokeSeries(c, [p, hand.at], '#b6faffad', 4);
  }
}

export function paintExpansionScene(c, a, id, state, points, t, hand, now, hint, plate) {
  const e = state.free.expansion, config = SCENE_LAYOUT[id];
  if (id === 'garden') drawGarden(c, a, e.garden, config.controls, t);
  else if (id === 'mill') drawMill(c, a, e.mill, config.controls, t, hand);
  else if (id === 'chamber') drawChamber(c, a, e.chamber, config.controls, t);
  else if (id === 'forest') drawForest(c, a, e, config.controls, t, hand);
  if(id==='chamber' && state.magic?.astral>=2) {
    const p=config.controls['astral-niche'], looted=e.late?.niche;
    if(looted) {
      const {x,y,w,h}=CHAMBER_CACHE;
      glow(c,x,y-46,57,'#bd88ff57');
      sprite(c,a['cache-open'],x,y,w,h);
    }
    else {
      glow(c,p.x,p.y,84,'#bd88ffad');
      magicGlyph(c,'moon',p.x,p.y,32,'#f2dbff');
      smallRing(c,p.x,p.y,47,47,'#d7c6fe');
    }
  }
  drawSceneSources(c, a, points, state, t);
  if (hint?.p) {
    const { x, y, w } = hint.p;
    smallRing(c, x, y, w * .55 + Math.sin(t * 3) * 3, w * .38, '#fff0aaca', 3.6);
  }
  drawSceneHand(c, a, hand, now);
  for (const p of points) {
    if (p.kind === 'exit' || p.kind === 'passage')
      fingerpost(c,p.x,p.y,p.label,p.kind === 'exit'?'down':'up',false,t);
  }
}

// Timber fingerposts live on their paths. No screen-space travel buttons.
const signs = new Map();
function signFace(label, dir, locked) {
  const face = document.createElement('canvas');
  face.width = 264; face.height = 100;
  const c = face.getContext('2d');
  c.translate(132, 50);
  c.font='bold 25px Philosopher, Georgia, serif';
  c.textAlign='center'; c.textBaseline='middle';
  const w=Math.min(106, Math.max(64,c.measureText(label).width*.5+19));
  const stake=dir==='left' ? w-19 : -w+15;
  oval(c,stake,42,18,6,'#30190680');
  c.fillStyle='#45281b'; c.fillRect(stake-7,-32,14,75);
  c.fillStyle='#936037'; c.fillRect(stake-5,-30,6,69);
  const frame=c.createLinearGradient(0,-22,0,22);
  frame.addColorStop(0,locked?'#75604c':'#925738');
  frame.addColorStop(.4,locked?'#4c4039':'#52281e'); frame.addColorStop(1,'#36221b');
  c.fillStyle=frame; c.lineJoin='round';
  c.beginPath(); c.moveTo(-w,-20); c.lineTo(-16,-20);
  if(dir==='up') c.lineTo(0,-34);
  c.lineTo(16,-20); c.lineTo(w,-20);
  if(dir==='right')c.lineTo(w+18,0);
  c.lineTo(w,20); c.lineTo(16,20);
  if(dir==='down') c.lineTo(0,34);
  c.lineTo(-16,20); c.lineTo(-w,20);
  if(dir==='left') c.lineTo(-w-18,0);
  c.closePath();
  c.strokeStyle='#361a10'; c.lineWidth=7; c.stroke();
  c.fill(); c.strokeStyle=locked?'#bc9d78':'#e5af62'; c.lineWidth=2; c.stroke();
  for (const i of [-1,1]) oval(c,i*(w-8),0,3.8,3.8,'#e6b964');
  c.fillStyle=locked?'#d7c6a9':'#fff2c4'; c.fillText(label,0,1,w*2-24);
  return face;
}
function fingerpost(c,x,y,label,dir,locked,t) {
  // Measuring and typesetting the same labels on every frame forced
  // synchronous canvas and font work. Only the small chevron moves.
  const key = label + ':' + dir + ':' + !!locked;
  if (!signs.has(key)) {
    if (!signs.size && document.fonts?.status === 'loading') document.fonts.ready.then(() => signs.clear());
    signs.set(key, signFace(label, dir, locked));
  }
  c.save(); c.translate(x,y);
  c.drawImage(signs.get(key), -132, -50, 264, 100);
  if (!locked) {
    const k=dir==='down'?1:-1;
    c.translate(0, k*(47 + Math.sin(t*2.7)*3)); c.scale(1,k);
    if (dir!=='left' && dir!=='right') strokeSeries(c,[shortPt(-10,-5),shortPt(0,3),shortPt(10,-5)],'#ffe1a0',4);
  }
  c.restore();
}

export function paintExpansionPortal(c, a, p, t) {
  const { x, y, kind } = p;
  if (kind === 'forest') {
    sprite(c, a['moss-rock'], x + 93, y-11, 99, 84);
    sprite(c, a['forest-pine'], x + 153, y+38, 207, 240);
  } else if (kind === 'garden') {
    sprite(c, a.flora, x - 65, y+35, 101, 69);
    sprite(c, a.flora, x - 46, y-22, 75, 73, true);
  } else if (kind === 'wilds') {
    if (!p.locked) glow(c, x, y - 50, 150, '#8fd8ff80');
    sprite(c, a.flora, x + 62, y - 18, 78, 62, true);
    sprite(c, a.flora, x - 66, y + 10, 84, 64);
  }
  fingerpost(c,x+p.signOffset[0],y+p.signOffset[1],p.sign,kind==='garden'?'left':'up',p.locked,t);
}
// Shared by the larger scrolling maps; art remains in its original scale.
export { tile, seamless, glow, sprite, oval, smallRing, fingerpost, drawSceneSources, drawSceneHand, paintResident, magicGlyph };
