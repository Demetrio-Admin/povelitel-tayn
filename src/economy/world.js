import {artFiles,paintYard,yardHit,sites as yardSites,destination as yardDestination} from './yardArt.js';
import {paintDominion,sealHit} from './dominionWorld.js';
import { VIEW, PLAYER, CAMERA, CONTROLS } from '../config/game.config.js';
import { findPath } from '../world/nav.js';
import { walkSheetsFor } from '../config/hero.walk.js';
import { art, start, bounds, floor, homeEntry, entities, navigation, validBed, plots, approach, blockers, interior, bubble, patient, stockDesk, brewDesk, tradeSites, salesCart, millWheel } from './worldData.js';
import { createSurfaceArt, HUT_BAKED_ART, hutArt, hutActor, paintBase, paintEntity, paintHero, paintAttunement, paintCast, paintWeather, paintHome, paintRoof, paintEffect, paintVillageLife, paintWorldMarks, paintTutorialHalo, paintShrine, paintRitual, paintFox, paintFoxCache, paintWaterPool,
  homeVisual, estateAssets, estatePreview, loadScenePlate, loadOptionalArt, paintExpansionPortal, paintExpansionScene, paintSceneCompanion, paintSceneMap,
  paintForestClearing } from './worldArt.js';
import { freeBoard, freeUpgrades } from './freeEconomy.js';
import { springStatus } from './springAdventure.js';
import { shrine, foxCache, foxCache2, waterPool, springArt, springSpell, springHit, springGesture, followFox, resetAlly, clearSegment } from './springWorld.js';
import { expansionStatus } from './expansionProgress.js';
import { COMPANION_ART, EXPANSION_ASSETS, EXPANSION_PROPS, EXTRA_ACTOR_ART, SCENE_LAYOUT, SCENE_WIDTH, SCENE_HEIGHT, EXPANSION_PORTALS,
  sceneTitle, sceneApproach, sceneNav, sceneTargets, sceneWithinReach, isThreshold, sceneHit, gestureKind,
  createSceneHand, updateSceneHand, finishSceneHand } from './expansionWorld.js';
import { expandedMovementBonus, hasExpansionUpgrade } from './expansionEconomy.js';
import { LATE_ART, LATE_LAYOUT, inRoadHouse } from './lateWorld.js';
import { FOREST_MAP, FOREST_WORK_ART, forestClearingOpen, inForestClearing as isForestClearing, inForestHouse } from './forestWorld.js';
import { SWAMP_MAP, SWAMP_WORK_ART, swampOutpostOpen, swampBoardsOpen, inSwampOutpost as isSwampOutpost, inSwampHouse } from './swampWorld.js';
import { paintSwampOutpost } from './swampWorldArt.js';
import { drawLateMap, loadLateMap, paintTrailLight } from './lateWorldArt.js';

const owlFlightArt = 'assets/economy/expansion/owl-flight.webp';
export const WORLD_ASSETS = [...new Set([...Object.values({ ...art, ...springArt, ...HUT_BAKED_ART }), ...EXPANSION_ASSETS, ...Object.values(LATE_ART),
  ...Object.values(FOREST_WORK_ART), ...Object.values(SWAMP_WORK_ART), owlFlightArt,'assets/city-interiors/coven_cabinet.webp'])];
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const ease = n => { const t = clamp(n, 0, 1); return t*t*(3-2*t); };
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const aliases = { doctor: 'cart', grove: 'trail', place: plots[1].id };
const keys = {
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
};
const inactive = stage => stage === 'select' || stage === 'expulsion' || !stage;
const hasSources = stage => stage === 'free' || stage === 'first' || stage === 'heal';
const inside = p => p?.x < 1795 && p.y >= floor.y + 16;
const reach = 125;

// The roof opens at the threshold; the camera never steers towards it.
// In particular, crossing the doorstep sideways must not move the Y axis.
export function homeCameraFocus(hero, viewHeight) {
  const top = viewHeight * CAMERA.heroScreenY;
  return { x: hero.x, y: clamp(hero.y, bounds.y + top, bounds.y + bounds.h - viewHeight + top) };
}

// A small floating jewel on the object, or a labelled direction at the safe
// edge. A single main quest banner sits separately in the app HUD.
function drawGuide(c, p, pos, width, height, zoom, time, tutorial) {
  const scale = clamp(zoom, .49, 1);
  const label = p.plot ? 'Участок' : p.name;
  c.save();
  c.font = 'bold 26px Philosopher, Georgia, serif';
  c.textAlign = 'center'; c.textBaseline = 'middle';
  const safeTop = Math.max(Math.min(tutorial ? 148 : 195, height * .34), (tutorial ? 296 : 390) * zoom, height * .17);
  const safeBottom = height * .705;
  const offscreen = !pos.visible || pos.x < 14 || pos.x > width - 14 || pos.y < safeTop || pos.y > safeBottom;
  if (tutorial && !offscreen) {
    c.save(); c.translate(pos.x, pos.y); c.scale(zoom, zoom);
    paintTutorialHalo(c, p, time); c.restore();
  }
  const w = (offscreen ? Math.ceil(c.measureText(label).width) + 77 : 48) * scale;
  const gap = tutorial ? 38 : 30;
  const above = pos.y - p.h * zoom / 2 - gap * scale;
  // When the HUD leaves no space above a target, point from the side
  // instead of clamping a downward arrow over the person's face.
  const side = !offscreen && above < safeTop + 21 * scale;
  const offset = side ? (pos.x > width / 2 ? -1 : 1) * (p.w / 2 + gap) * zoom : 0;
  const x = clamp(pos.x + offset, w / 2 + 12, width - w / 2 - 12);
  // Keep the edge label clear of the action medallion and the bottom toast.
  const bottom = offscreen && x + w / 2 > width * .74 ? height * .59 : safeBottom;
  const y = clamp(offscreen || side ? pos.y : above - Math.sin(time * 3) * 4 * scale, safeTop + 28 * scale, bottom - 28 * scale);
  c.translate(x, y);
  c.scale(scale, scale);
  if (offscreen) {
    const half = w / scale / 2;
    const g = c.createLinearGradient(0, -24, 0, 24);
    g.addColorStop(0, '#55311eef'); g.addColorStop(1, '#21130ced');
    c.fillStyle = g; c.strokeStyle = '#efcd84'; c.lineWidth = 2;
    c.beginPath(); c.roundRect(-half, -24, half * 2, 48, 23); c.fill(); c.stroke();
    c.fillStyle = '#fff0bd'; c.fillText(label, 14, 1);
    c.translate(-half + 25, 0);
  }
  c.rotate(Math.atan2(pos.y - y, pos.x - x));
  c.shadowColor = '#2c1809'; c.shadowBlur = 4;
  c.beginPath(); c.moveTo(16, 0); c.lineTo(-12, 14); c.lineTo(-7, 0); c.lineTo(-12, -14); c.closePath();
  c.strokeStyle = '#552806'; c.lineWidth = 5; c.stroke();
  c.fillStyle = '#f6b134'; c.fill(); c.lineWidth = 2; c.strokeStyle = tutorial ? '#fff2ae' : '#fff0ab'; c.stroke();
  c.restore();
  return { x, y, w, offscreen, id: p.plot ? 'place' : p.id, focusOnly: offscreen || !!p.plot };
}

// Unlike the HUD buttons, the stick lives in screen coordinates. The base is
// the original contact point, even when the camera moves during the gesture.
function drawStick(c, pointer, zoom) {
  c.save();
  c.translate(pointer.x, pointer.y); c.scale(zoom, zoom);
  c.fillStyle = '#ffffff14'; c.strokeStyle = '#d9b45a80'; c.lineWidth = 3;
  c.beginPath(); c.arc(0, 0, CONTROLS.joystickRadius, 0, Math.PI * 2); c.fill(); c.stroke();
  c.fillStyle = '#d9b45a73';
  c.beginPath(); c.arc(pointer.dx, pointer.dy, 30, 0, Math.PI * 2); c.fill();
  c.restore();
}

// The solver tests grid centres. Keep the two end cells on the path too:
// joining fractional endpoints directly can otherwise shave a solid corner.
// A smoothed diagonal can exactly graze one blocked cell corner. Integer
// supercover tests avoid the floating-point tie between two equally close
// grid cells. Route through the neighbouring cell, never across that corner.
function guardCorners(g, first, points) {
  const result=[];
  const open=(i,j)=>i>=0 && j>=0 && i<g.cols && j<g.rows && !g.blocked[j*g.cols+i];
  const centre=(i,j)=>({x:g.x+i*g.cell,y:g.y+j*g.cell});
  let i=Math.round((first.x-g.x)/g.cell), j=Math.round((first.y-g.y)/g.cell);
  for(const p of points){
    const dx=Math.round((p.x-g.x)/g.cell)-i, dy=Math.round((p.y-g.y)/g.cell)-j;
    const w=Math.abs(dx),h=Math.abs(dy),sx=Math.sign(dx),sy=Math.sign(dy);
    // Keep maximal runs of equal step direction. After a corrective
    // corner, rejoining the distant vertex in a straight line would change
    // the geometry of the remaining leg and could clip the next wall.
    const corners=[];
    let detour=false, ux=0, uy=0, steps=0, fromX=i, fromY=j;
    function step(x,y){
      const di=x-fromX,dj=y-fromY;
      if (steps++ && (di!==ux || dj!==uy)) corners.push(centre(fromX,fromY));
      ux=di;uy=dj;fromX=x;fromY=y;
    }
    for(let x=0,y=0;x<w||y<h;){
      const gap=(2*x+1)*h-(2*y+1)*w;
      if(!gap && (!open(i+sx,j) || !open(i,j+sy))){
        detour=true;
        if(open(i+sx,j))step(i+sx,j);
        else if(open(i,j+sy))step(i,j+sy);
        else return null;
      }
      if(gap<=0){i+=sx;x++;}
      if(gap>=0){j+=sy;y++;}
      if(!open(i,j))return null;
      step(i,j);
    }
    if(detour)result.push(...corners);
    result.push(p);
  }
  return result;
}
export function walkPath(g, from, to) {
  const centre = pt => ({ x: g.x + Math.round((pt.x-g.x)/g.cell)*g.cell,
    y: g.y + Math.round((pt.y-g.y)/g.cell)*g.cell });
  const a = centre(from), b = centre(to), path = findPath(g, a, b);
  if (!path) return null;
  const guarded=guardCorners(g,a,path.points);
  if(!guarded) return null;
  path.points=guarded;
  if (distance(a, from) > .01) path.points.unshift(a);
  if (path.complete && distance(b, to) > .01) path.points.push(to);
  return path;
}
export { clearSegment };
export function slideFeet(from, dx, dy, free) {
  let { x, y } = from;
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))/2));
  for (let i = 0; i < n; i++) {
    if (free(x + dx/n, y)) x += dx/n;
    if (free(x, y + dy/n)) y += dy/n;
  }
  return {x,y};
}

export function createWorld(container, { onInteract, onPosition, onPlaceBed, trial7 = false, heroId, bootState, onAdventure,
  onExpansion, onSceneLink, onExitExpansion, onExpansionHint } = {}) {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;outline-offset:-3px;-webkit-touch-callout:none;user-select:none';
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', 'Усадьба и поляна. Коснись предмета или места. Для джойстика потяни в любую сторону. Стрелки или WASD — идти, E — действие.');
  const c = canvas.getContext('2d', { alpha: false });
  const trailStatus=document.createElement('span');
  trailStatus.className='world-trail-status';trailStatus.hidden=true;
  trailStatus.setAttribute('role','status');
  let trailNotice;
  const held = new Set();
  const controller = new AbortController();
  const { signal } = controller;
  const noMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hero = { ...start, facing: 'down', flip: false, walked: 0, moving: false };
  const surfaceArt = createSurfaceArt(trial7,heroId);
  let images, base, surfaceArea = bounds, outsideLoad, stepArt, state, goal, goalNode, badge;
  let spell = null, cast = null, effect = null, pin = null;
  let nodes = [], nav = navigation(), route = [], pending = null, guidePath = [];
  // Pathfinding for walking works independently of the optional map overlay.
  let guideVisible = false, tutorialVisible = true, tutorialNode = null, apiaryFocus=null;
  let yard=null, yardEffect=null;
  function yardTarget(pos){
    if(!yard||activeScene||placement||!origin||paused||!ready)return null;
    return yardHit(state,unproject(pos),yard.stage,zoom);
  }
  let width, height, zoom, dpr, origin, stickX = 0, stickY = 0;
  let pointer = null, stickDirty = false;
  let catRun = null, catReaction = 0;
  let ritual, fox, hintUntil = 0, awakenedAt = null;
  let foxTrail = null;
  let expansion = null, activeScene = null, scenePlate = null, sceneLoading = false, sceneSerial = 0;
  let scenePoints = [], localNav = null, navStamp = '', overworldHero = null, localHint = null, localHintUntil = 0;
  let suggestion = null;
  let pet = null, petId = null, lastGate = null;
  const footprints = [];
  let firstFlight = false;
  let home = null, movement = PLAYER.speed, plotsStamp = '', daylight = null;
  const optionalArt = new Map(), requestedArt = new Set();
  const loadOptional = (key, file) => {
    if (!file || requestedArt.has(key)) return;
    requestedArt.add(key);
    loadOptionalArt(file).then(asset => {
      if (!asset || signal.aborted) return;
      optionalArt.set(key, asset);
      if (ready) { images[key] = asset; stickDirty = true; }
    });
  };
  let paused = false, placement = false, ready = false, frame;
  let lastTime = 0, previousFrame = 0, lastGuideTime = 0, guidePlan = null;
  let terrainTile = null;
  const invalidate = () => { stickDirty = true; };

  const node = id => id === 'kapel' ? fox : nodes.find(p => !p.passive && p.id === (aliases[id] || id));
  // Closed resources direct a requested walk to the obstacle, never through it.
  // Once open, the landmark and its harvest have separate hit areas.
  function destination(id) {
    if (state?.stage !== 'free') return node(id);
    if (id === 'frost' && !state.springOpen) return node('spring');
    if (id === 'rare' && !state.trailOpen) return node('trail');
    if (id === 'mushroom1' && !state.logMoved) return node('log');
    return node(id);
  }
  function projectNodes() {
    nodes = entities(state, placement, expansion);
    if (state.stage === 'free') {
      // Recompute only on state changes, not for each animated frame.
      const deliveries = new Set(freeBoard(state).filter(q => q.accepted && q.ready).map(q => q.target));
      nodes = nodes.map(p => deliveries.has(p.id) ? { ...p, delivery: true } : p);
      const site = node('bed-site');
      if (site) site.offer = freeUpgrades(state).find(q => q.id === 'bed');
    }
    if (pin && !node(pin)) pin = null;
    goalNode = placement ? node('place') : destination(pin || goal.target);
    // The marker follows only the next objective, never the last prop the
    // player happened to inspect. HEAL uses Goran's existing bird hit area.
    tutorialNode = !state.free && ['cleanup', 'repair', 'goran', 'first', 'heal'].includes(state.stage)
      ? destination(goal.target) : null;
    if (tutorialNode?.id === 'goran' && state.stage === 'heal' && state.bird === 'injured') {
      const g = tutorialNode;
      tutorialNode = { ...g, x: g.x + patient.x, y: g.y + patient.y, w: patient.w, h: patient.h };
    }
    if (!activeScene && pending && !node(pending)) pending = null;
  }
  const pose = p => {
    if (p?.id !== 'cat') return p;
    const cat = { ...p, reaction: catReaction };
    if (catRun) {
      const u = catRun.phase;
      cat.x = catRun.x + (cat.x - catRun.x) * u;
      cat.y = catRun.y + (cat.y - catRun.y) * u + Math.sin(u * Math.PI) * 55;
      cat.stride = u;
    }
    return cat;
  };
  function reactCat() { if (!noMotion) catReaction = 1; }
  const project = p => {
    if (!p || !origin) return null;
    const x = (p.x - origin.x) * zoom, y = (p.y - (p.flightHeight ?? p.h / 2) - origin.y) * zoom;
    return { x, y, visible: x >= 0 && x <= width && y >= 0 && y <= height && !(inside(p) && roofAlpha() > .5) };
  };
  const target = id => {
    if (!activeScene) return project(pose(node(id)));
    const p = sceneTarget(id);
    if (!p || !origin) return null;
    const x = (p.x - origin.x) * zoom, y = (p.y - origin.y) * zoom;
    return { x, y, visible: x >= 0 && x <= width && y >= 0 && y <= height };
  };
  const exploration = () => trial7 && (state?.bird === 'returned' || Boolean(state?.free));
  const guided = () => guideVisible && !exploration();
  const forestOpen = () => activeScene==='forest' && forestClearingOpen(state?.free?.expansion);
  const inForestClearing = () => forestOpen() && isForestClearing(hero,state?.free?.expansion);
  const swampOpen = () => activeScene==='swamp' && swampOutpostOpen(state?.free?.expansion);
  const inSwampOutpost = () => swampOpen() && isSwampOutpost(hero,state?.free?.expansion);
  const lookupSuggestion = id => {
    if (!activeScene) return destination(id);
    if (activeScene==='road' && (id==='reg-brew' || id==='reg-stock') && !inCabin()) return sceneTarget('reg-house');
    if (id==='reg-house' && inCabin()) return sceneTarget('reg-exit');
    if(forestOpen() && id?.startsWith('forest-') && id!=='forest-clearing'){
      if(!inCabin() && (id==='forest-brew' || id==='forest-stock'))return sceneTarget('forest-house');
      if(inCabin() && id==='forest-house')return sceneTarget('forest-exit');
    }
    if(swampOpen() && id?.startsWith('swamp-') && id!=='swamp-outpost' && !SCENE_LAYOUT.swamp.controls[id]){
      if(!inSwampOutpost())return sceneTarget('swamp-outpost');
      if(!inCabin() && (id==='swamp-brew' || id==='swamp-stock'))return sceneTarget('swamp-house');
      if(inCabin() && id==='swamp-house')return sceneTarget('swamp-exit');
    }
    return sceneTarget(({ village:'scene-exit', 'bog-herbalist':'herbalist' })[id] || id);
  };
  function clearSuggestion() {
    suggestion = null;
    delete canvas.dataset.suggestion;
    invalidate();
  }
  // An explicit clue highlights a landmark briefly. It neither steers the
  // player nor switches magic, opens a conversation or advances the ledger.
  function markSuggestion(id = null) {
    if (!id) { clearSuggestion(); return true; }
    if (!state || inactive(state.stage) || sceneLoading) return false;
    const p = lookupSuggestion(id);
    if (!p) return false;
    if (suggestion?.id === p.id) { clearSuggestion(); return true; }
    suggestion = { id:p.id, until:performance.now()+6500 };
    canvas.dataset.suggestion = p.id;
    invalidate();
    return true;
  }
  function paintSuggestion(t) {
    const p = suggestion && lookupSuggestion(suggestion.id), pos = p && target(p.id);
    if (!pos) return;
    // This badge is purely a mark, never a click-to-walk target.
    drawGuide(c, { ...p, name:p.name || p.label }, pos, width, height, zoom, t, false);
  }
  const nearby = p => p && distance(hero, p) <= reach && inside(hero) === inside(p);
  const atShrine = () => !!ritual && !activeScene && !placement && nearby(shrine);
  const practicing = () => atShrine() && springSpell(ritual.stage);
  function hintAdventure() {
    if (!practicing()) return false;
    hintUntil = performance.now() + 5000;
    stickDirty = true;
    return true;
  }
  function closest() {
    if (placement) return nearby(goalNode) ? 'place' : null;
    if ((state?.stage !== 'free' || guided() || pin) && nearby(goalNode)) return goalNode.plot ? 'place' : goalNode.id;
    // The broom is beside the spawn. Avoid a conflicting action hint
    // before the player has learnt to approach the highlighted cobweb.
    if (state?.stage === 'cleanup' && !state.cleaned?.length) return nearby(node('cat')) ? 'cat' : null;
    let p, best = reach * reach;
    const indoors = inside(hero);
    for (const obj of nodes) {
      if (obj.passive || inside(obj) !== indoors) continue;
      const d = (hero.x - obj.x) ** 2 + (hero.y - obj.y) ** 2;
      if (d < best || !p && d === best) { best = d; p = obj; }
    }
    return p?.plot ? 'place' : p?.id || null;
  }
  const inCabin = () => activeScene==='road' ? inRoadHouse(hero,state?.free?.expansion) :
    forestOpen() ? inForestHouse(hero,state?.free?.expansion) : swampOpen() && inSwampHouse(hero,state?.free?.expansion);
  const sceneNear = p => (!p?.indoor || inCabin()) && sceneWithinReach(hero, p);
  const sceneTarget = id => scenePoints.find(p => p.id === id);
  function regionalReach(id) {
    if (sceneLoading) return false;
    const road=activeScene==='road' && state.free?.expansion?.late?.road?.done;
    const forest=forestOpen(),swamp=swampOpen();
    if(!road && !forest && !swamp)return false;
    const prefix=road?'reg-':forest?'forest-':'swamp-';
    if(inCabin() && ['house','brew','stock'].some(k=>id===prefix+k))return true;
    const p=sceneTarget(id);
    return p?.kind==='regional' && sceneNear(p);
  }
  function localClosest() {
    let winner, shortest = Infinity;
    for (const p of scenePoints) {
      if (!sceneNear(p)) continue;
      const d = distance(sceneApproach(p), hero);
      if (d < shortest) { winner = p; shortest = d; }
    }
    return winner;
  }
  function report() {
    onPosition?.({ x: hero.x, y: hero.y, walked:hero.walked, near: activeScene ? null : closest(), atShrine: atShrine(),
      scene: activeScene, sceneTarget: activeScene ? localClosest()?.id ?? null : null, sceneLoading });
  }
  function updateGuide() {
    const p = tutorialVisible && tutorialNode ? node(tutorialNode.id) : goalNode;
    if (activeScene || !guided() || !p || nearby(p)) {
      guidePath = []; guidePlan = null;
      return;
    }
    const to = approach(p);
    // A tapped walk already has a collision-safe route. During a manual
    // detour, don't run A* again until the hero or the destination moved.
    if (route.length && (pending === p.id || distance(to, route.at(-1)) < 1)) {
      guidePath = route; guidePlan = null;
    } else if (guidePlan?.nav !== nav || distance(to, guidePlan.to) > 1 || distance(hero, guidePlan) > 88) {
      guidePath = findPath(nav, hero, to)?.points ?? [];
      guidePlan = { nav, to, x: hero.x, y: hero.y };
    }
  }
  function camera() {
    const viewW = width / zoom, viewH = height / zoom;
    const map=activeScene==='forest'?FOREST_MAP:activeScene==='swamp'?SWAMP_MAP:LATE_LAYOUT[activeScene];
    if (map) {
      origin = { x:clamp(hero.x - viewW/2, 0, map.width-viewW),
        y:clamp(hero.y - viewH*CAMERA.heroScreenY, 0, map.height-viewH) };
      return;
    }
    if (activeScene) {
      origin = { x:0, y: viewH >= SCENE_HEIGHT ? (SCENE_HEIGHT - viewH) / 2
        : clamp(hero.y - viewH * CAMERA.heroScreenY, 0, SCENE_HEIGHT - viewH) };
      return;
    }
    origin = surfaceView(hero, height/zoom);
  }
  function surfaceView(at, viewH) {
    // Ease into a centred view of all three stones as the player approaches
    // the spring by hand. Leave the scale and the rest of the camera intact.
    const aim = ritual && approach(shrine);
    const focus = aim ? clamp((245 - distance(at, aim)) / 135, 0, 1) : 0;
    const framing = homeCameraFocus(at, viewH);
    const x = framing.x + (focus ? (aim.x - framing.x) * focus : 0);
    const y = framing.y + (focus ? (aim.y - framing.y) * focus : 0);
    return {
      x: clamp(x - VIEW.width / 2, bounds.x, bounds.x + bounds.w - VIEW.width),
      y: clamp(y - viewH * CAMERA.heroScreenY, bounds.y, bounds.y + bounds.h - viewH),
      w:VIEW.width,h:viewH,
    };
  }
  const fits = ({x,y,w,h}) => x>=surfaceArea.x && y>=surfaceArea.y &&
    x+w<=surfaceArea.x+surfaceArea.w && y+h<=surfaceArea.y+surfaceArea.h;
  function openingCrop() {
    // The safe walking corridor includes the approaches to the three
    // original cleanup targets. Use the actual aspect ratio, not a crop of
    // the first screenshot, so turning and walking keep full-size scenery.
    const viewH = height / zoom;
    if (!trial7 || !['expulsion','cleanup'].includes(bootState?.stage) || viewH>2000) return bounds;
    const north = surfaceView({x:start.x-118,y:5020},viewH);
    const south = surfaceView({x:start.x+145,y:5310},viewH);
    const x = Math.floor(north.x)-2, y = Math.floor(north.y)-2;
    return {x,y,w:Math.ceil(south.x+south.w)+2-x,
      h:Math.min(bounds.y+bounds.h,Math.ceil(south.y+south.h)+2)-y};
  }
  function roofAlpha() {
    if (hero.x >= 1795) return 1;
    if (surfaceArea!==bounds || !images?.cottage || (guided() && inside(goalNode)) || (tutorialVisible && inside(tutorialNode))) return 0;
    return ease((homeEntry.sill + 16 - hero.y) / (homeEntry.sill + 16 - homeEntry.step));
  }
  const trailWaiting = () => !activeScene && surfaceArea!==bounds && canvas.hasAttribute('data-awaiting-trail');
  function resize() {
    if (trailWaiting()) return;
    if (pointer) resetPointer();
    const w = Math.max(1, container.clientWidth), h = Math.max(1, container.clientHeight), z = w / VIEW.width;
    if (ready && surfaceArea!==bounds && !fits(surfaceView(hero,h/z))) {
      // Keep the last complete frame until the replacement plate is ready.
      loadOutside(true);
      return;
    }
    width=w;height=h;zoom=z;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    camera();
    if (ready && state) draw(performance.now());
  }

  function loadOutside(wait = false) {
    if (surfaceArea===bounds || signal.aborted) return;
    if (wait && !canvas.hasAttribute('data-awaiting-trail')) {
      canvas.setAttribute('aria-busy','true');
      canvas.dataset.awaitingTrail='';
      trailNotice=setTimeout(() => {
        if(signal.aborted)return;
        trailStatus.hidden=false;trailStatus.textContent='Открываем поляну…';
      },320);
    }
    if (outsideLoad) return;
    outsideLoad=surfaceArt.load().then(() => {
      if (signal.aborted) return;
      const plate=paintBase(images);
      base=plate;surfaceArea=bounds;terrainTile=null;
      resize();
      lastTime=performance.now();invalidate();
    }).catch(() => {
      if (signal.aborted) return;
      cancel();
      onExpansionHint?.('Поляна не загрузилась. Проверь соединение и попробуй снова.');
    }).finally(() => {
      outsideLoad=null;
      delete canvas.dataset.awaitingTrail;
      clearTimeout(trailNotice);trailStatus.hidden=true;trailStatus.textContent='';
      if (!stepArt) canvas.removeAttribute('aria-busy');
    });
  }
  // Asset readiness is a movement barrier, never a new collision. The
  // current route and its intended action stay intact until the next
  // frame can render with the correct terrain and directional sheet.
  function prepareStep(p) {
    if (surfaceArea===bounds || activeScene) return true;
    if (trailWaiting()) return false;
    if (p.y < homeEntry.sill+16 || !fits(surfaceView(p,height/zoom))) {
      loadOutside(true);
      return false;
    }
    const dx=p.x-hero.x,dy=p.y-hero.y;
    if (Math.abs(dx)+Math.abs(dy)<.1) return true;
    const direction=Math.abs(dx)>Math.abs(dy)?'side':dy>0?'down':'up';
    const key=walkSheetsFor(heroId)[direction];
    if (images[key]) return true;
    if (!stepArt) {
      canvas.setAttribute('aria-busy','true');
      stepArt=surfaceArt.load([key]).catch(() => {
        if (signal.aborted) return;
        cancel();
        onExpansionHint?.('Движение не загрузилось. Проверь соединение и попробуй снова.');
      }).finally(() => {
        stepArt=null;
        if (!canvas.hasAttribute('data-awaiting-trail')) canvas.removeAttribute('aria-busy');
        invalidate();
      });
    }
    return false;
  }

  function resetPointer() {
    const old = pointer;
    pointer = null;
    stickX = stickY = 0;
    if (!old) return;
    if (old.moved || old.hand || old.sceneHand) {
      stickDirty = true;
      delete canvas.dataset.joystick;
      delete canvas.dataset.ritual;
      delete canvas.dataset.expansionGesture;
      canvas.style.cursor = '';
    }
    if (canvas.hasPointerCapture(old.id)) canvas.releasePointerCapture(old.id);
  }
  function cancel() {
    held.clear(); route = []; pending = null; hero.moving = false;
    resetPointer();
  }
  function projectScene() {
    if (!activeScene) { scenePoints = []; localNav = null; navStamp = ''; return; }
    const e = state?.free?.expansion;
    if (!e) return;
    const q=e.late?.[activeScene] || {};
    const signature = [activeScene, q.roots, q.lit, q.stopped, q.kryazh, q.stall, q.cart, q.lantern,
      q.done, q.trill, e.late?.station?.done, e.late?.town?.driver, e.late?.town?.done, e.late?.niche, e.swamp.water, e.swamp.roots, e.forest.stones, e.forest.bramble,
      e.forest.trace, e.forest.veresk, e.forest.restored, activeScene==='road' && e.regional?.owned?.house,
      forestOpen() && e.forestRegion?.owned?.house, forestOpen() && e.forestRegion?.owned?.stall, forestOpen() && e.forestRegion?.owned?.plot,
      forestOpen() && (e.forestRegion?.owned?.plot2 || e.forestRegion?.owned?.gemplot2),
      swampOpen(), swampOpen() && e.swampRegion?.owned?.house, swampOpen() && e.swampRegion?.owned?.stall, swampOpen() && e.swampRegion?.owned?.plot, swampOpen() && swampBoardsOpen(e)].join('/');
    if (signature !== navStamp) {
      localNav = sceneNav(activeScene, e); navStamp = signature;
      recoverFooting(localNav);
    }
    scenePoints = sceneTargets(activeScene, state, expansion, hero);
  }
  function setScene(id) {
    id ||= null;
    if (id === activeScene) return true;
    if (id && (!SCENE_LAYOUT[id] || !expansion?.scenes[id]?.available)) return false;
    cancel();
    pin = badge = localHint = null; localHintUntil = 0;
    if (id && !activeScene) {
      // A save from inside a nested area also returns via its parent trail.
      const gate = EXPANSION_PORTALS[id] || EXPANSION_PORTALS[SCENE_LAYOUT[id].exit.destination];
      overworldHero = { ...hero, ...gate.landing, facing: gate.id === 'veda-garden' ? 'side' : 'down', flip: false };
    }
    const back = id && SCENE_LAYOUT[id].controls['passage-' + activeScene]?.landing;
    activeScene = id;
    clearSuggestion();
    lastGate = null; footprints.length = 0;
    scenePlate = null;
    sceneLoading = !!id;
    const serial = ++sceneSerial;
    if (id) {
      Object.assign(hero, back || SCENE_LAYOUT[id].spawn, { facing: back ? 'down' : 'up', flip: false, moving: false, walked: 0 });
      canvas.setAttribute('aria-label', sceneTitle(id) + '. Коснись площадки, чтобы подойти, затем взаимодействуй с предметом.');
      if (id === 'garden' || id === 'mill') for (const [k, file] of Object.entries(EXPANSION_PROPS)) {
        if (id === 'garden' ? !k.startsWith('sluice') : k.startsWith('sluice')) loadOptional('exp-' + k, file);
      }
      const request=LATE_LAYOUT[id] ? loaded.then(()=>loadLateMap(id,images)) : loadScenePlate(id);
      request.catch(error=>{console.error('Не удалось открыть карту',id,error);return null;}).then(plate => {
        if (signal.aborted || serial !== sceneSerial) return;
        scenePlate = plate; sceneLoading = false; stickDirty = true;
        if (!plate) {
          // A failed texture mustn't open an invisible, unplayable room.
          if (onExitExpansion) onExitExpansion(id);
          else setScene(null);
          onExpansionHint?.('Тропа скрылась в тумане. Проверь соединение и зайди ещё раз.');
          return;
        }
        report();
      });
    } else {
      Object.assign(hero, overworldHero || start, { moving: false });
      overworldHero = null; recoverFooting(nav);
      canvas.setAttribute('aria-label', 'Усадьба и поляна. Коснись предмета или места. Для джойстика потяни в любую сторону. Стрелки или WASD — идти, E — действие.');
    }
    pet = null;
    if (fox && !id) resetAlly(fox, hero, walkable);
    projectScene(); updateGuide(); camera(); report();
    invalidate();
    return true;
  }
  const sceneControl = p => expansion?.scenes[activeScene]?.controls.find(q => q.id === p?.id);
  function markScene(p, text) {
    localHint = { p, text };
    localHintUntil = performance.now() + 4200;
    stickDirty = true;
    if (text) onExpansionHint?.(text);
  }
  function sceneAction(p, choice = p.choice) {
    if (!activeScene || paused || sceneLoading || !sceneNear(p)) return false;
    if (p.kind==='regional') {
      if (!regionalReach(p.id)) return false;
      if (p.door) return walkThroughDoor(p);
      onInteract?.(p.id);
      return true;
    }
    if (isThreshold(p)) {
      lastGate = p.id;
      if (p.destination !== 'village') return onSceneLink ? onSceneLink(p.destination) : setScene(p.destination);
      return onExitExpansion ? onExitExpansion(activeScene) : setScene(null);
    }
    if (p.id === 'herbalist' && state.free.expansion.swamp.herbalist) {
      onInteract?.('bog-herbalist'); return true;
    }
    const spec = sceneControl(p);
    if (spec && !spec.available) { markScene(p, spec.reason); return false; }
    if (p.kind === 'resource' && p.source.readyAt > Math.max(state.now, Date.now())) {
      if (p.id === 'treesap' && state.magic?.life >= 2)
        return onExpansion?.({ type: 'ECON_LIFE_RESTORE', target: p.id }) ?? false;
      markScene(p, 'Снова через ' + Math.ceil((p.source.readyAt - Math.max(state.now, Date.now())) / 1000) + ' с.');
      return false;
    }
    const event = p.kind === 'resource'
      ? { type: 'EXP_GATHER', target: activeScene, id: p.id }
      : { type: 'EXP_PUZZLE', target: activeScene, id: p.id, choice };
    return onExpansion?.(event) ?? false;
  }
  // A tap on an owned house crosses the physical doorway. Keep the very
  // same actor, camera, route solver and followers on both sides of the sill.
  function walkThroughDoor(p) {
    const path=walkPath(localNav,hero,p.door);
    if (!path?.complete) return false;
    cancel();
    route=path.points;
    return true;
  }
  function visitScene(p, activate = false, autoTalk = false) {
    if (!p || paused || sceneLoading || !localNav) return false;
    if (activate && p.door) return walkThroughDoor(p);
    if (activate && sceneNear(p) && sceneControl(p)?.available === false && p.id !== 'herbalist')
      return sceneAction(p);
    if (activate && sceneNear(p) && (!gestureKind(p) || p.kind === 'mirror')) {
      cancel(); return sceneAction(p);
    }
    if (activate && sceneNear(p)) {
      markScene(p, { drag: 'Коснись предмета и перемести его, не отпуская.',
        hold: 'Придержи палец на знаке, пока не сомкнётся кольцо.',
        trace: p.id==='wheel-track' ? 'Проведи по следу колеса от первой светлой точки.' : 'Проведи по живому корню от первой светлой точки.' }[p.kind]);
      return true;
    }
    cancel();
    const result = walkPath(localNav, hero, sceneApproach(p));
    if (!result?.complete) return false;
    route = result.points;
    if (autoTalk || (activate && isThreshold(p))) pending = p.id;
    return true;
  }
  function hintScene(id) {
    if (!activeScene || sceneLoading || paused) return false;
    const p = sceneTarget(id || expansion.scenes[activeScene]?.focus) || scenePoints.find(p => {
      const q = sceneControl(p);
      return q?.available && !q.solved && p.id !== 'herbalist';
    }) || sceneTarget('scene-exit');
    if (!p) return false;
    if (exploration()) return markSuggestion(p.id);
    markScene(p, null);
    return sceneNear(p) || visitScene(p);
  }
  function arrive(p) {
    if (p.portal) {
      lastGate = p.id;
      if (p.locked) {
        onExpansionHint?.(expansion.scenes[p.kind].reason);
        return;
      }
    }
    // A conversation is a detour, not a new quest. Return the line to the
    // player's next task even if the conversation left the stage unchanged.
    if ((p.resident || ['cat', 'bellows', 'board', 'well'].includes(p.id)) && pin === p.id) {
      pin = null; goalNode = node(goal.target); updateGuide(); report();
    }
    onInteract?.(p.id);
  }
  function visit(id, activate = false) {
    if (!ready || paused || inactive(state?.stage)) return false;
    if (activeScene) {
      if (id === 'bog-herbalist') return visitScene(sceneTarget('herbalist'), activate, activate);
      return visitScene(sceneTarget(id), activate);
    }
    if (id === 'kapel' && fox) {
      if (activate) onInteract?.('kapel');
      return true;
    }
    if (id === 'familiar' && pet) {
      if (activate) onInteract?.('familiar');
      return true;
    }
    if (placement && !node(id)?.plot) id = 'place';
    if (id === 'place' && activate && placement) {
      id = plots.slice().sort((a, b) => distance(a, hero) - distance(b, hero))[0].id;
    }
    const p = destination(id);
    if (!p) return false;
    cancel();
    pin = p.id === goal.target ? null : p.id;
    goalNode = p; updateGuide(); report();
    if (activate && nearby(p) && (!p.portal || distance(hero, p) < 34) && !p.plot && (p.id !== 'shrine' || distance(hero, approach(shrine)) < 22)) {
      arrive(p);
      return true;
    }
    const result = walkPath(nav, hero, approach(p));
    if (!result?.points.length) return false;
    route = result.points;
    if (activate && id !== 'place') pending = p.id;
    return true;
  }
  function setDirection(x = 0, y = 0) {
    if (paused || sceneLoading || inactive(state?.stage)) return;
    if (x || y) { route = []; pending = null; }
    stickX = clamp(Number(x) || 0, -1, 1); stickY = clamp(Number(y) || 0, -1, 1);
  }
  function move(dx, dy) {
    if ((petId || fox) && (!footprints.length || distance(hero, footprints[0]) > 5)) {
      // Keep actual corners of the last few strides, not a pathfinder per pet.
      footprints.unshift({ x: hero.x, y: hero.y });
      if (footprints.length > 48) footprints.pop();
    }
    const wasInside = inCabin();
    const approachingOutpost=suggestion?.id==='swamp-outpost'&&!inSwampOutpost();
    hero.x += dx; hero.y += dy;
    if(approachingOutpost && inSwampOutpost())clearSuggestion();
    if (wasInside !== inCabin()) {
      scenePoints=sceneTargets(activeScene,state,expansion,hero);
      if (suggestion && !lookupSuggestion(suggestion.id)) clearSuggestion();
    }
    hero.walked += Math.hypot(dx, dy);
    if (Math.abs(dx) + Math.abs(dy) < .1) return;
    hero.facing = Math.abs(dx) > Math.abs(dy) ? 'side' : dy > 0 ? 'down' : 'up';
    hero.flip = hero.facing === 'side' && dx < 0;
  }
  function walkable(x, y) {
    const g = activeScene ? localNav : nav;
    if (!g) return false;
    const i = Math.round((x - g.x) / g.cell), j = Math.round((y - g.y) / g.cell);
    return i >= 0 && j >= 0 && i < g.cols && j < g.rows && !g.blocked[j * g.cols + i];
  }
  function recoverFooting(g) {
    if (walkable(hero.x,hero.y)) return;
    // A built plot or a moved stone can replace the patch under the hero.
    // Use the nearest free cell, never resume a line through the new prop.
    const safe = findPath(g, hero, hero)?.end;
    if (safe) Object.assign(hero, safe);
    cancel(); footprints.length = 0;
  }
  function atDoor() {
    const doors = activeScene ? scenePoints.filter(isThreshold) : nodes.filter(p => p.portal);
    if (!doors.length) return;
    const here = doors.find(p => {
      return activeScene ? sceneNear(p) : distance(hero, p) <= 32;
    });
    if (!here) { lastGate = null; return; }
    if (lastGate === here.id) return;
    lastGate = here.id;
    if (activeScene) sceneAction(here);
    else arrive(here);
  }
  function follow(ally, dt, cache = null) {
    followFox(ally, hero, cache, dt, noMotion, walkable, ally.waypoint, footprints);
  }
  // Keep the shadow on the same safe path as other companions. Only the
  // bird rises, including when it crosses above the mage on a tight turn.
  function flyOwl(bird, dt) {
    // Keep outstretched wings clear of the mage at narrow doors even
    // with reduced motion (which disables the animated arc below).
    const sideGap=Math.abs(bird.x-hero.x);
    const clearance=PLAYER.displayHeight+62+bird.y-hero.y;
    let headroom=120+clamp(clearance-120,0,240)*ease((159-sideGap)/64);
    if (LATE_LAYOUT[activeScene] || forestOpen() || swampOpen()) for (const p of scenePoints){
      if (!p.actor || Math.abs(bird.x-p.x)>98)continue;
      const dy=bird.y-p.y;
      if (dy>=0 && dy<205) headroom=Math.max(headroom,dy+132);
    }
    if (noMotion) { bird.flightHeight = headroom; return; }
    const crossing = Math.max(0, 1 - sideGap / 92);
    const height = Math.max(headroom,120 + 18 * bird.pace + crossing * clamp(bird.y - hero.y + 48, 0, 114));
    const from = bird.altitude ?? height;
    bird.altitude = from + (height - from) * (1 - Math.exp(-9 * dt));
    // Alternate powered strokes and gliding. Neither is tied to footfalls.
    const phase = bird.phase = (bird.phase || 0) + dt * (10.3 + 2.2 * bird.pace);
    const glide = bird.pace * clamp(Math.sin(phase / 4) * 1.5, 0, 1);
    bird.beat = Math.sin(phase) * (1 - glide);
    bird.flightHeight = bird.altitude + 6 * Math.sin(phase / 4) + 3 * bird.beat;
  }
  const guidedCache = () => ritual?.stage === 'cache' ? foxCache : node(foxCache2.id) ? foxCache2 : null;
  function foxWaypoint(cache, now) {
    if (cache !== foxCache2 || nearby(cache)) return cache;
    if ((pending === cache.id || pin === cache.id) && route.length) return route[0];
    // The clue points round the basin's wall, not through it. Re-plan only
    // when the hero has moved appreciably; a guided walk shares its route.
    if (!foxTrail || now - foxTrail.at > 950 && distance(hero, foxTrail.from) > 160) {
      foxTrail = { at: now, from: { x: hero.x, y: hero.y },
        points: findPath(nav, hero, approach(cache))?.points ?? [] };
    }
    const path = foxTrail.points;
    while (path.length > 1 && distance(hero, path[0]) < 51) path.shift();
    return path[0] || cache;
  }
  function advance(dt, now) {
    if (sceneLoading) return;
    if (catRun && (catRun.phase += dt / 1.15) >= 1) catRun = null;
    if (catReaction) catReaction = Math.max(0, catReaction - dt / 1.6);
    const step = dt * (activeScene === 'chamber' ? PLAYER.speed : movement);
    const wasMoving = hero.moving || route.length > 0;
    hero.moving = false;
    if (held.size || stickX || stickY) {
      let x = stickX, y = stickY;
      for (const key of held) { x += keys[key][0]; y += keys[key][1]; }
      const rate = step / Math.max(1, Math.hypot(x, y));
      const dx = x * rate, dy = y * rate;
      const next = slideFeet(hero, dx, dy, walkable);
      if (next.x !== hero.x || next.y !== hero.y) {
        if (!prepareStep(next)) return;
        move(next.x - hero.x, next.y - hero.y); hero.moving = true;
        atDoor();
      }
    } else if (route.length) {
      const dest = route[0];
      const d = distance(hero, dest);
      const f = d ? Math.min(1, step / d) : 1;
      const to = { x: hero.x + (dest.x - hero.x) * f, y: hero.y + (dest.y - hero.y) * f };
      if (!clearSegment(hero, to, walkable)) {
        // A newly built plot may invalidate an older route mid-step.
        const end = route.at(-1), next = walkPath(activeScene ? localNav : nav, hero, end);
        if (!next?.complete || distance(next.points[0], dest) < .1) cancel();
        else route = next.points;
      } else {
        if (!prepareStep(to)) return;
        move(to.x - hero.x, to.y - hero.y);
        if (f === 1) route.shift();
      }
      hero.moving = route.length > 0;
      if (!route.length && pending) {
        const p = activeScene ? sceneTarget(pending) : node(pending);
        pending = null;
        if (activeScene) { if (sceneNear(p)) sceneAction(p); }
        else if (p?.plot && placement && validBed(p) && nearby(p)) {
          onPlaceBed?.({ x: p.x, y: p.y });
        } else if (nearby(p) && !p.plot) arrive(p);
      }
    }
    if (wasMoving || hero.moving) {
      camera();
      report();
      if (!hero.moving || now - lastGuideTime > 200) { updateGuide(); lastGuideTime = now; }
    }
    if (activeScene || petId && petId !== 'kapel') {
      if (petId) {
        if (!pet) pet = resetAlly({ w: 108, h: 90 }, hero, walkable);
        follow(pet, dt);
        if (petId === 'owl') flyOwl(pet, dt);
      }
    } else if (fox) {
      const cache = guidedCache();
      if (!cache) foxTrail = null;
      fox.waypoint = foxWaypoint(cache, now);
      follow(fox, dt, cache);
    }
  }

  function render(next, nextGoal = {}) {
    if(next.seal?.bonds[0]>=50)loadOptional('villageHive','assets/economy/late/hive.webp');
    if (inactive(next.stage) && state?.stage !== next.stage) {
      cancel(); Object.assign(hero, start, { facing: 'down', flip: false, walked: 0 });
      effect = null; cast = null; spell = null; pin = null;
      catRun = null; catReaction = 0;
    }
    if (state && !activeScene && !noMotion && ready && !inactive(next.stage)) {
      if (!state.potLevel && next.potLevel) catRun = { ...node('cat'), phase: 0 };
      if (['talked', 'petted', 'heat'].some(key => next.cat?.[key] && !state.cat?.[key])) reactCat();
      const upgrades = next.free?.upgrades;
      const gained = key => upgrades?.[key] && !state.free?.upgrades?.[key];
      const resumed = hasSources(state.stage) && hasSources(next.stage);
      const source = resumed && nodes.find(p => p.source && next.nodes?.[p.id]?.readyAt > p.readyAt);
      const collected = resumed ? source?.id : next.gathered?.find(id => !state.gathered?.includes(id));
      const id = (!state.hearthLit && next.hearthLit) || gained('hearth') ? 'hearth'
        : (next.gardenLevel > state.gardenLevel || gained('growth') || gained('yield')) ? 'bed'
        : next.free?.chapter?.rune > state.free?.chapter?.rune ? 'seal'
        : !state.logMoved && next.logMoved ? 'log'
        : !state.trailOpen && next.trailOpen ? 'trail'
        : !state.springOpen && next.springOpen ? 'spring'
        : !state.lanternLit && next.lanternLit ? 'lantern'
        : source?.spell || collected?.startsWith('resin') ? collected : null;
      if (id && node(id)) {
        const old = node(id);
        const object = id === 'bed' || id === 'hearth' ? { ...old, spell: 'fire' }
          : id === 'seal' && next.free.chapter.rune === 2 ? { ...old, to: { x: old.x, y: old.y } } : old;
        const from = { x: hero.x + Math.sign(object.x - hero.x) * 23, y: hero.y - 69 };
        // A purchase from the village must not draw a spell across the map.
        if (nearby(object)) cast = { id, object, from, start: performance.now(), duration: object.to || id === 'spring' ? 1260 : 875 };
      }
      const cleaned = next.cleaned?.find(id => !state.cleaned?.includes(id));
      const changed = cleaned || collected || (next.hearthRepaired && !state.hearthRepaired && 'hearth') ||
        ((next.potLevel > state.potLevel || gained('pot')) && 'cauldron') || (state.crop && !next.crop && 'bed');
      if (changed && changed !== id && node(changed)) {
        const item = changed.match(/^(herb|mushroom)/)?.[1];
        const amount = item && next.inventory[item] - state.inventory[item];
        const bonus = amount > 1 ? amount : 0;
        effect = { object: node(changed), clean: Boolean(cleaned), bonus, start: performance.now(), duration: bonus ? 1000 : 630 };
      }
      if (trial7) {
        const old = state.free?.adventure?.familiar, familiar = next.free?.adventure?.familiar;
        const sparkle = next.crop?.blessed && !state.crop?.blessed ? 'bed'
          : (familiar?.waterStep || 0) > (old?.waterStep || 0) ||
            (next.nodes?.[waterPool.id]?.readyAt || 0) > (state.nodes?.[waterPool.id]?.readyAt || 0) ? waterPool.id
          : familiar?.cache2Claimed && !old?.cache2Claimed ? foxCache2.id : null;
        const p = sparkle && node(sparkle);
        if (nearby(p)) effect = { object: p, kind: 'water', start: performance.now(), duration: 850 };
      }
    }
    const bed = next.bed && (validBed(next.bed) || plots[1]);
    const newerPlots = [...Object.values(next.free?.expansion?.economy?.plots || {}),...tradeSites(next)].map(p => [p.x, p.y].join('/')).join('-');
    if (trial7) {
      const current = next.free?.adventure ? springStatus(next) : null;
      if (current?.stage !== ritual?.stage) {
        hintUntil = 0;
        if (pointer?.hand) resetPointer();
      }
      if (current?.fox && !fox) {
        const emerging = ritual?.stage === 'awaken' && !noMotion && nearby(shrine);
        awakenedAt = emerging ? performance.now() : null;
        fox = { id: 'kapel', name: 'Капель', w: 108, h: 90, x: emerging ? shrine.x : hero.x - 90,
          y: emerging ? shrine.y - 100 : hero.y + 23, side: -1, idle: 0 };
      }
      if (!current?.fox) { fox = null; awakenedAt = null; }
      ritual = current;
    }
    if (next.bed?.x !== state?.bed?.x || state?.logMoved !== next.logMoved || !!state?.free?.adventure !== !!next.free?.adventure ||
        state?.trailOpen !== next.trailOpen || !!state?.free !== !!next.free ||
        !!state?.free?.expansion !== !!next.free?.expansion ||
        stockDesk(state) !== stockDesk(next) || brewDesk(state) !== brewDesk(next) ||
        (!!state && hasExpansionUpgrade(state,'runeburner')) !== hasExpansionUpgrade(next,'runeburner') ||
        !!state?.free?.expansion?.lens?.owned !== !!next.free?.expansion?.lens?.owned || plotsStamp !== newerPlots) {
      nav = navigation(bed, next);
      if (!activeScene) recoverFooting(nav);
    }
    plotsStamp = newerPlots;
    if (state?.stage !== next.stage || goal?.target !== nextGoal.target) pin = null;
    // At the two western plots the robin is closer than the fresh soil.
    // Keep the first contextual action on the bed the player just built.
    if (state?.stage === 'free' && !state.bed && next.bed) pin = 'bed';
    const finishedHut = state?.stage === 'cleanup' && next.stage === 'repair';
    state = next; goal = nextGoal;
    if (finishedHut && ready && surfaceArea!==bounds) loadOutside();
    expansion = trial7 && next.free?.expansion ? expansionStatus(next, Math.max(next.now, Date.now())) : null;
    const companion = expansion?.familiar?.active ?? null;
    if (companion !== petId) {
      petId = companion; pet = null;
      if (petId === 'kapel' && fox && !activeScene && (awakenedAt === null || performance.now() - awakenedAt > 1050))
        resetAlly(fox, hero, walkable);
    }
    if (expansion) {
      home = homeVisual(next);
      for (const [k, file] of estateAssets(home)) loadOptional(k, file);
      if (next.free.expansion.garden.done) loadOptional('exp-moonflower-bloom', EXPANSION_PROPS['moonflower-bloom']);
      for (const [k, file] of Object.entries(EXTRA_ACTOR_ART)) loadOptional(k, file);
      if(next.free.expansion.swamp.owl) for(const key of ['shop','shop-shelf','mushroom-log','annex','still','hive','npc-seller','npc-clerk'])
        loadOptional('late-'+key,LATE_ART[key]);
      for (const id of ['seedrack','runeburner','glassseedbed']) if (hasExpansionUpgrade(next,id))
        loadOptional('late-'+id,LATE_ART[id]);
      for (const id of ['herbarium','insulatedcellar','sortingtray']) if (next.free.expansion.trade?.owned?.[id])
        loadOptional('late-'+id,LATE_ART[id]);
      loadOptional('familiar-' + companion, COMPANION_ART[companion]);
      if (companion === 'kryazh') loadOptional('kryazh-step', LATE_ART['kryazh-step']);
      if (companion === 'owl') loadOptional('owl-flight', owlFlightArt);
      if (expansion.scenes.forest.available && !expansion.familiar.owned.veresk)
        loadOptional('familiar-veresk', COMPANION_ART.veresk);
      if (expansion.scenes.swamp.available && !expansion.familiar.owned.owl)
        loadOptional('familiar-owl', COMPANION_ART.owl);
      if(expansion.scene==='forest' && forestClearingOpen(next.free.expansion))
        for(const [k,file] of Object.entries(FOREST_WORK_ART))loadOptional('forest-'+k,file);
      if(expansion.scene==='swamp' && swampOutpostOpen(next.free.expansion))
        for(const [k,file] of Object.entries(SWAMP_WORK_ART))loadOptional('swamp-'+k,file);
    } else home = null;
    movement = PLAYER.speed * clamp(expandedMovementBonus(next) || 1, 1, 1.2);
    placement = next.stage === 'place' || (placement && next.stage === 'free' && !next.bed);
    projectNodes();
    if (activeScene !== (expansion?.scene || null)) {
      setScene(expansion?.scene || null);
    }
    projectScene();
    if (suggestion && !lookupSuggestion(suggestion.id)) clearSuggestion();
    updateGuide(); report(); camera();
    invalidate();
  }

  // The full painted map is ~48 MB. Submitting that canvas every frame
  // forces a flush on mobile and software Canvas2D. Keep one rolling, opaque
  // viewport with a guard band instead. No scale changes, tile seams or
  // allocations on normal movement. Moving actors are never baked into it.
  function drawTerrain() {
    const viewW = width / zoom, viewH = height / zoom;
    const pad = 128;
    const w = Math.ceil(viewW) + pad * 2;
    const h = Math.ceil(viewH) + pad * 2;
    if (!terrainTile || terrainTile.width !== w || terrainTile.height !== h) {
      terrainTile = document.createElement('canvas');
      terrainTile.width = w; terrainTile.height = h;
      terrainTile.x = terrainTile.y = Infinity;
    }
    const plate = terrainTile;
    if (origin.x < plate.x + 1 || origin.y < plate.y + 1 ||
        origin.x + viewW > plate.x + w - 1 || origin.y + viewH > plate.y + h - 1) {
      plate.x = Math.floor(origin.x) - pad;
      plate.y = Math.floor(origin.y) - pad;
      const ctx = plate.getContext('2d', { alpha: false });
      // A crop doesn't contain pixels beyond its edge. Clear the guard
      // band first; the camera invariant keeps that band off-screen.
      ctx.clearRect(0,0,w,h);
      ctx.drawImage(base, plate.x - surfaceArea.x, plate.y - surfaceArea.y, w, h, 0, 0, w, h);
    }
    c.drawImage(plate, plate.x, plate.y);
  }

  function draw(now) {
    const t = noMotion ? 0 : now * .001;
    if (activeScene) { drawLocal(now, t); return; }
    const progress = cast ? Math.max(0, (now - cast.start) / cast.duration) : 1;
    if (progress >= 1) cast = null;
    if (effect && now - effect.start >= effect.duration) effect = null;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.save(); c.scale(zoom, zoom); c.translate(-origin.x, -origin.y);
    drawTerrain();
    const right = origin.x + width / zoom, bottom = origin.y + height / zoom;
    const crop=surfaceArea===bounds?null:surfaceArea;
    if (right >= 1100 && origin.y < 4360) paintVillageLife(c, images, state, t,crop);
    const roof = roofAlpha();
    paintHome(c, images, state, t, roof, home);
    const tutorial = tutorialVisible && tutorialNode;
    const marker = tutorial || (guided() && !practicing() && pose(goalNode));
    if (guided() && marker && progress >= .65) {
      const p = marker;
      if (!tutorial && !p.plot) {
        c.strokeStyle = '#ffdc89b0'; c.lineWidth = 2.4;
        c.beginPath(); c.ellipse(p.x, p.y - 4, p.w * .55 + Math.sin(t * 3) * 3, 14, 0, 0, Math.PI * 2); c.stroke();
      }
      if (guidePath.length && distance(hero, guidePath.at(-1)) > 67) {
        c.save(); c.beginPath(); c.moveTo(hero.x, hero.y);
        for (const point of guidePath) c.lineTo(point.x, point.y);
        c.strokeStyle = '#ffe49aa3'; c.lineWidth = 5; c.lineCap = 'round';
        c.setLineDash([1, 22]); c.lineDashOffset = -t * 16;
        c.stroke(); c.restore();
      }
    }
    // Keep hot-path drawing local on a narrow phone. Leave room just outside
    // the viewport for light, speech bubbles and the ends of tall sprites.
    const visible = [];
    for (const n of nodes) {
      const p = pose(n);
      if (p.x + p.w + 130 >= origin.x && p.x - p.w - 130 <= right && p.y + 130 >= origin.y &&
          p.y - p.h - 130 <= bottom && (!crop || hutActor(crop,p))) visible.push(p);
    }
    const layers = [...visible, hero];
    if (fox && (!petId || petId === 'kapel')) layers.push(fox);
    else if (pet) layers.push(pet);
    const clue = fox && guidedCache();
    for (const id of ['log', 'trail']) {
      if (cast?.id === id || !(id === 'log' ? state.logMoved : state.trailOpen)) continue;
      const { x, y } = blockers[id].to;
      if (x + 180 >= origin.x && x - 180 <= right && y + 100 >= origin.y && y - 280 <= bottom)
        layers.push({ ...blockers[id], x, y, moved: true });
    }
    for (const p of layers.sort((a, b) => a.y - b.y)) {
      if (roof && inside(p) && roof >= 1) continue;
      if (roof && inside(p)) { c.save(); c.globalAlpha = 1 - roof; }
      // Avoid losing the hero behind a stall or a sign on the way through
      // the village. Never dim residents or replace them with a marker.
      const cover = (p.id === 'cart' || p.id === 'late-shop' || p.id === 'board' || p.id === 'well')
        && hero.y <= p.y && Math.abs(hero.x - p.x) < p.w * .49 && p.y - hero.y < p.h - 40;
      if (cover) { c.save(); c.globalAlpha *= .61; }
      if (p === hero) {
        paintHero(c, images, hero, state.hero, t);
        if (!inside(hero)) paintTrailLight(c,state.free?.expansion?.trade,hero,t);
      }
      else if (p === fox) paintFox(c, images, fox, t, ritual.stage, clue && (fox.waypoint || clue));
      else if (p === pet) paintSceneCompanion(c, images, pet, petId, t);
      else if (p.id === 'shrine') paintShrine(c, images, ritual, t, awakenedAt === null ? 1 : clamp((now - awakenedAt) / 1050, 0, 1));
      else if (p.id === 'fox-cache') continue; // Already painted with the spring.
      else if (p.id === foxCache2.id) paintFoxCache(c, images, p, t, p.passive);
      else if (p.id === waterPool.id) paintWaterPool(c, images, p, t, Math.max(state.now, Date.now()));
      else if (p.portal) paintExpansionPortal(c, images, p, t);
      else if (p.id === cast?.id && progress < .25) paintEntity(c, images, cast.object, state, t);
      else paintEntity(c, images, p, state, t);
      if (spell && p.spell === spell && !(p.readyAt > Math.max(state.now, Date.now()))) paintAttunement(c, images, p, t);
      if (cover) c.restore();
      if (roof && inside(p)) c.restore();
    }
    if (cast) paintCast(c, images, cast, progress);
    if (effect) paintEffect(c, images, effect, (now - effect.start) / effect.duration);
    if (roof && origin.x < 1300 && right > 490 && bottom > 4700) paintRoof(c, images, roof, home);
    paintWeather(c, images, t, hero);
    if(yardEffect&&now-yardEffect.at>=yardEffect.ms)yardEffect=null;
    if(yard&&!placement&&!crop){
      paintYard(c,images,state,t,yard.stage,yard.chosen,yardEffect,now,hero);
      const [x,y]=yardSites[yardDestination[yard.stage]];
      yard.locate(project({x,y,h:0}),width,height);
    }else if(!firstFlight&&trial7&&!placement&&!crop)paintDominion(c,images,state,noMotion?0:t,apiaryFocus);
    if (hasSources(state.stage) && !placement) paintWorldMarks(c, images, visible, state, t, hero, guided() ? goalNode : null);
    if (practicing()) paintRitual(c, images, ritual, t, pointer?.hand, now, hintUntil > now, hero, exploration());
    c.restore();
    paintDaylight(inside(hero));
    badge = marker && progress >= .65 && !inactive(state.stage)
      ? drawGuide(c, marker, project(marker), width, height, zoom, t, !!tutorial) : null;
    if(!tutorial) paintSuggestion(t);
    if (pointer?.moved) drawStick(c, pointer, zoom);
    stickDirty = false;
  }
  function drawLocal(now, t) {
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = '#292a23'; c.fillRect(0, 0, width, height);
    c.save(); c.scale(zoom, zoom); c.translate(-origin.x, -origin.y);
    const big=LATE_LAYOUT[activeScene], clearing=forestOpen();
    const tip = localHintUntil > now ? localHint : null;
    const scene = expansion.scenes[activeScene];
    const viewport={x:origin.x,y:origin.y,w:width/zoom,h:height/zoom};
    if (scenePlate && big) {
      drawLateMap(c,scenePlate,exploration()?{...scene,focus:null}:scene,state,scenePoints,t,pointer?.sceneHand,now,tip,
        viewport,hero,pet,petId);
    } else if (scenePlate && activeScene==='swamp') {
      paintSwampOutpost(c,images,state,scenePoints,t,viewport,hero,pet,petId,scenePlate,pointer?.sceneHand,now,tip);
    } else if (scenePlate) {
      if(activeScene==='forest')paintSceneMap(c,scenePlate,FOREST_MAP,viewport);
      else c.drawImage(scenePlate,0,0);
      paintExpansionScene(c,images,activeScene,state,scenePoints,t,pointer?.sceneHand,now,tip);
      if(clearing)paintForestClearing(c,images,state,scenePoints,t,viewport,hero,pet,petId);
      else {
        if(pet && pet.y<=hero.y)paintSceneCompanion(c,images,pet,petId,t);
        paintHero(c,images,hero,state.hero,t);
        if(pet && pet.y>hero.y)paintSceneCompanion(c,images,pet,petId,t);
      }
    }
    c.restore();
    if (!sceneLoading) paintDaylight(activeScene === 'chamber' || inCabin());
    badge=null;
    if (big && !sceneLoading && !pointer?.sceneHand && !exploration()) {
      const p=sceneTarget(tip?.p?.id || scene.focus);
      const pos=p && target(p.id);
      if(p && !sceneNear(p) && (!pos.visible || pos.y < height*.24 || pos.y > height*.73)){
        badge=drawGuide(c,{...p,name:p.label},pos,width,height,zoom,t,false);
        badge.focusOnly=true;
      }
    }
    if (!sceneLoading) paintSuggestion(t);
    if (sceneLoading) {
      c.fillStyle = '#f6dfb0'; c.font = 'bold 22px Philosopher, Georgia, serif'; c.textAlign = 'center';
      c.fillText('Открывается тропа…', width / 2, height * .53);
    } else if (localHint?.text && localHintUntil > now && !onExpansionHint) {
      const text = localHint.text;
      c.save(); c.textAlign = 'center'; c.font = '14px PT Sans, sans-serif';
      const lines = [''];
      for (const word of text.split(' ')) {
        const i = lines.length - 1;
        const line = lines[i] ? lines[i] + ' ' + word : word;
        if (c.measureText(line).width > width - 58 && lines[i]) lines.push(word);
        else lines[i] = line;
      }
      const h = 16 + 17 * lines.length, y = height * .82 - h;
      c.fillStyle = '#231710f2'; c.strokeStyle = '#e5c27d'; c.lineWidth = 1;
      c.beginPath(); c.roundRect(16, y, width - 32, h, 11); c.fill(); c.stroke();
      c.fillStyle = '#fff0d4';
      lines.forEach((line, i) => c.fillText(line, width / 2, y + 20 + i * 17));
      c.restore();
    }
    if (pointer?.moved) drawStick(c, pointer, zoom);
    stickDirty = false;
  }
  // Same snapshot as the HUD; no per-frame gradients, time reads or layers.
  function paintDaylight(indoor) {
    if (!daylight) return;
    c.fillStyle = indoor ? daylight.indoor : daylight.outdoor;
    c.fillRect(0, 0, width, height);
  }
  function tick(now) {
    if (suggestion && now >= suggestion.until) clearSuggestion();
    const elapsed = Math.max(0, now - lastTime);
    const frameMs = Math.max(0, now - previousFrame);
    previousFrame = now;
    // Once we hit the edge, a smaller frame delta must not creep a few
    // pixels forward. Keep both the camera and its last complete frame.
    if (trailWaiting()) {
      lastTime = now;
      frame = requestAnimationFrame(tick);
      return;
    }
    const timerTick = elapsed >= 1000 && (state?.brewing || state?.crop || hasSources(state?.stage));
    const walking = held.size || route.length || stickX || stickY || hero.moving;
    const follower = activeScene || petId && petId !== 'kapel' ? pet : fox;
    const busy = walking || follower?.moving || pointer?.hand || pointer?.sceneHand;
    if (state && (cast || effect || yardEffect || stickDirty || (!paused && (busy || timerTick || (!noMotion && elapsed >= 40))))) {
      // A late frame must not slow walking or skip over a barrier. After
      // returning from a background tab never fast-forward through the map.
      if (!paused && !inactive(state.stage)) {
        const elapsedMs = Math.min(elapsed, walking ? frameMs : elapsed, 120);
        const steps = Math.max(1, Math.ceil(elapsedMs / 40));
        const dt = elapsedMs / (steps * 1000);
        for (let i = 0; i < steps && !paused && !sceneLoading && !trailWaiting(); i++) advance(dt, now);
      }
      if (!trailWaiting()) draw(now);
      lastTime = now;
    }
    frame = requestAnimationFrame(tick);
  }

  function pick(x, y) {
    const badgeHit = badge && Math.abs(x - badge.x) < Math.max(22, badge.w / 2) && Math.abs(y - badge.y) <= Math.max(22, zoom * 24);
    if (badgeHit) return badge;
    if (activeScene) return sceneHit(scenePoints, unproject({ x, y }), zoom);
    const hits = [];
    // Doors lead to their own resident. The lamp, its keeper and his daughter
    // are three distinct targets: no actor changes identity with the quest.
    for (const p of nodes) {
      if (p.passive || placement && !p.plot) continue;
      const pos = target(p.id);
      if (!pos.visible && !p.home && p.id !== 'ferryman') continue;
      function test(dx, dy, w, h, min = 23) {
        const u = x - pos.x - dx * zoom, v = y - pos.y - dy * zoom;
        if (Math.abs(u) <= Math.max(min, w * zoom / 2) && Math.abs(v) <= Math.max(min, h * zoom / 2)) {
          hits.push({ id: p.id, d: Math.hypot(u, v) });
        }
      }
      test(0, 0, p.w, p.h);
      if (p.portal) test(p.signOffset[0], p.signOffset[1] + p.h / 2, 182, 68);
      if (p.delivery) test(0, -p.h / 2 - 23, 44, 44, 16);
      if (p.home) {
        test(p.home.x - p.x, p.home.y - p.y + (p.h - p.home.h) / 2, p.home.w * .92, p.home.h * .9);
        if (state.village?.[p.id]?.accepted) test(0, -p.h / 2 - 23, 40, 40, 16);
      }
      if (p.id === 'cat' && p.chat && !catRun && !catReaction) test(bubble.x, bubble.y, bubble.w, bubble.h, 12);
      if (p.id === 'cart') test(salesCart.wagon[0],p.h/2+salesCart.wagon[1]-36,89,73);
      if (p.id === 'ferryman') test(751 - p.x, 4129 - p.y + p.h / 2, 205, 107);
      if (p.id === 'miller') test(millWheel.x-p.x,millWheel.y-p.y+p.h/2,millWheel.w,millWheel.h);
      if (p.id === 'baker') test(2520 - p.x, 4240 - p.y + p.h / 2, 116, 144);
      if (p.id === 'goran' && state.bird === 'injured') test(patient.x, (p.h - patient.h) / 2 + patient.y, patient.w, patient.h);
    }
    if (hits.length) return hits.sort((a, b) => a.d - b.d)[0];
    const familiar = petId && petId !== 'kapel' ? pet : fox;
    if (familiar && !placement) {
      const pos = project(familiar);
      if (pos.visible && Math.abs(x - pos.x) < Math.max(23, zoom * familiar.w / 2)
        && Math.abs(y - pos.y) < Math.max(23, zoom * familiar.h / 2))
        return { id: familiar === fox ? 'kapel' : 'familiar' };
    }
    if (tutorialVisible && tutorialNode && badge && !badge.offscreen) {
      const p = tutorialNode, pos = project(p);
      if (Math.hypot((x - pos.x) / (p.w / 2 + 14), (y - pos.y) / (p.h / 2 + 14)) <= zoom) return badge;
    }
  }
  // Match the original game's tap/drag split in *world* units, not CSS or
  // device pixels. Capturing only the primary pointer keeps HUD taps separate.
  function point(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * width / r.width, y: (e.clientY - r.top) * height / r.height };
  }
  const unproject = p => ({ x: origin.x + p.x / zoom, y: origin.y + p.y / zoom });
  const propAt = p => practicing() && springHit(ritual, unproject(p), zoom);
  canvas.addEventListener('contextmenu', e => e.preventDefault(), { signal });
  // Pointer events already handle the entire gesture. A generated mouse click
  // after pointerup could otherwise hit a *new* dialog directly under the tap.
  canvas.addEventListener('touchstart', e => {
    if (e.cancelable) e.preventDefault();
  }, { passive: false, signal });
  canvas.addEventListener('pointerdown', e => {
    if (paused || sceneLoading || pointer || e.button !== 0 || !e.isPrimary || activeScene && !e.isTrusted || inactive(state?.stage)) return;
    canvas.style.outline = 'none';
    const pos = point(e), prop = propAt(pos);
    if (prop) cancel();
    pointer = { ...pos, id: e.pointerId, time: performance.now(), moved: false };
    if (activeScene) {
      const at = unproject(pos), p = sceneHit(scenePoints, at, zoom);
      if (gestureKind(p) && sceneNear(p) && sceneControl(p)?.available) {
        route = []; pending = null; hero.moving = false;
        pointer.sceneHand = createSceneHand(p, at, pointer.time);
        canvas.dataset.expansionGesture = p.kind;
        canvas.style.cursor = p.kind === 'hold' ? 'progress' : 'grabbing';
        stickDirty = true;
      }
    } else if (prop && spell === practicing() && state.magic?.[spell] >= 1) {
      pointer.hand = { id: prop.id, x: prop.x, y: prop.y, spell, start: pointer.time };
      canvas.dataset.ritual = spell;
      canvas.style.cursor = spell === 'telekinesis' ? 'grabbing' : 'progress';
      stickDirty = true;
    }
    canvas.setPointerCapture(e.pointerId);
  }, { signal });
  canvas.addEventListener('pointermove', e => {
    if (paused || inactive(state?.stage)) return;
    const pos = point(e);
    if (!pointer) {
      if (e.pointerType === 'mouse') canvas.style.cursor = yardTarget(pos)?'pointer':propAt(pos) ? (practicing() === 'telekinesis' ? 'grab' : 'pointer') : pick(pos.x, pos.y) ? 'pointer' : 'default';
      return;
    }
    if (e.pointerId !== pointer.id) return;
    if (pointer.sceneHand) {
      updateSceneHand(pointer.sceneHand, unproject(pos)); stickDirty = true; return;
    }
    if (pointer.hand) {
      if (pointer.hand.spell === 'telekinesis') Object.assign(pointer.hand, unproject(pos));
      stickDirty = true;
      return;
    }
    const dx = (pos.x - pointer.x) / zoom, dy = (pos.y - pointer.y) / zoom;
    const d = Math.hypot(dx, dy), r = CONTROLS.joystickRadius;
    if (!pointer.moved) {
      if (d <= CONTROLS.tapMaxMove) return;
      pointer.moved = true;
      canvas.dataset.joystick = 'active';
      canvas.style.cursor = 'grabbing';
    }
    const k = d > r ? r / d : 1;
    pointer.dx = dx * k; pointer.dy = dy * k;
    stickDirty = true;
    if (d < CONTROLS.joystickDeadzone) setDirection();
    else {
      const speed = Math.min(1, d / r) ** CONTROLS.joystickCurve;
      setDirection(dx / d * speed, dy / d * speed);
    }
  }, { signal });
  for (const event of ['pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(event, e => { if (pointer?.id === e.pointerId) resetPointer(); }, { signal });
  }
  canvas.addEventListener('pointerup', e => {
    if (!pointer || e.pointerId !== pointer.id) return;
    const { x, y } = point(e);
    if (pointer.sceneHand) {
      const hand = pointer.sceneHand;
      resetPointer();
      if (!activeScene || paused || x < 0 || x > width || y < 0 || y > height) return;
      const choice = finishSceneHand(hand, unproject({ x, y }), performance.now());
      if (choice !== null) sceneAction(hand.control, choice);
      else markScene(hand.control, { drag: 'Не держится здесь. Присмотрись к площадке рядом.',
        trace: hand.control.id==='wheel-track' ? 'Продолжи след колеса по светлым точкам по порядку.'
          : 'Палец сошёл с живого корня. Проведи по всем светлым узлам по порядку.',
        hold: 'Не отпускай, пока кольцо не замкнётся.' }[hand.control.kind]);
      return;
    }
    if (pointer.hand) {
      const { hand } = pointer;
      resetPointer();
      if (paused || hand.spell !== practicing() || spell !== hand.spell || x < 0 || x > width || y < 0 || y > height) return;
      const ok = onAdventure?.(springGesture(hand, unproject({ x, y }), performance.now() - hand.start));
      if (!ok && !exploration()) hintAdventure();
      else hintUntil = 0;
      return;
    }
    const tap = !pointer.moved && performance.now() - pointer.time <= CONTROLS.tapMaxMs &&
      distance(pointer, { x, y }) <= CONTROLS.tapMaxMove * zoom;
    resetPointer();
    if (!tap || paused || inactive(state?.stage) || x < 0 || x > width || y < 0 || y > height) return;
    if(yard&&!placement&&!activeScene){
      const site=yardTarget({x,y});
      if(site||yard.armed){cancel();yard.apply(site);return;}
      yard.clear();
    }
    const sealSite=!firstFlight&&!yard&&trial7&&!placement&&!activeScene&&sealHit(state,unproject({x,y}));
    if(sealSite){cancel();onInteract?.('pv/'+sealSite);return;}
    const hit = pick(x, y);
    if (hit) visit(hit.id, !hit.focusOnly);
    else if (activeScene) {
      cancel();
      route = walkPath(localNav, hero, unproject({ x, y }))?.points || [];
    }
    else if (placement) onPlaceBed?.(null);
    else {
      cancel();
      pin = null; goalNode = node(goal.target); updateGuide();
      const dest = { x: origin.x + x / zoom, y: origin.y + y / zoom };
      const enter = roofAlpha() > .5 && Math.abs(dest.x - interior.x) < interior.w / 2 &&
        dest.y >= (Math.abs(dest.x - homeEntry.x) <= homeEntry.halfDoor ? homeEntry.step : homeEntry.sill);
      route = walkPath(nav, hero, enter ? start : dest)?.points || [];
    }
  }, { signal });
  window.addEventListener('keydown', e => {
    canvas.style.outline = '';
    if (paused || sceneLoading || pointer?.hand || pointer?.sceneHand || inactive(state?.stage) || e.altKey || e.ctrlKey || e.metaKey || e.target.matches?.('input, textarea, select')) return;
    if (keys[e.code]) {
      e.preventDefault(); route = []; pending = null; held.add(e.code);
    } else if (!e.repeat && (e.code === 'KeyE' || e.code === 'Space' && e.target === canvas)) {
      e.preventDefault();
      if (activeScene) visitScene(localClosest(), true);
      else visit(placement ? 'place' : closest() || goal.target, true);
    }
  }, { signal });
  window.addEventListener('keyup', e => held.delete(e.code), { signal });
  const stopInput = () => { held.clear(); resetPointer(); };
  window.addEventListener('blur', stopInput, { signal });
  window.addEventListener('pagehide', stopInput, { signal });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopInput(); else lastTime = performance.now(); }, { signal });
  const observer = new ResizeObserver(resize);
  observer.observe(container); resize();

  async function loadOpening() {
    const area=openingCrop();
    let assets;
    try {
      assets=await surfaceArt.load(area===bounds ? undefined : hutArt(bootState,area));
      if (signal.aborted) return;
      base=paintBase(assets,area);
      surfaceArea=area;
    } catch (error) {
      if (area===bounds || signal.aborted) throw error;
      // The optimized art is optional; the original art can open the same
      // room if a stale cache or deployment is missing the derived files.
      assets=await surfaceArt.load();
      if (signal.aborted) return;
      base=paintBase(assets);surfaceArea=bounds;
    }
    // An orientation change during decoding can expose a different slice.
    // Open the full plate before mounting rather than showing a black crop.
    const actualHeight=container.clientHeight*VIEW.width/Math.max(1,container.clientWidth);
    if (surfaceArea!==bounds && !fits(surfaceView(hero,actualHeight))) {
      assets=await surfaceArt.load();
      if (signal.aborted) return;
      base=paintBase(assets);surfaceArea=bounds;
    }
    images = assets;
    for (const [k, value] of optionalArt) images[k] = value;
    container.replaceChildren(canvas,trailStatus);
    ready = true; resize();
    frame = requestAnimationFrame(tick);
  }
  const loaded = loadOpening().catch(error => {
    if (signal.aborted) return;
    console.error('Усадьба: не удалось открыть карту', error);
    container.textContent = 'Не удалось загрузить карту. Обнови страницу.';
  });
  return {
    yardPosition:(x,y)=>!activeScene&&project({x,y,h:0}),
    render, target, getTarget: target, loaded, visit, setDirection, reactCat, hintAdventure, hintScene, markSuggestion,
    estatePreview: (...args) => estatePreview(images, ...args),
    isReady: () => ready,
    getScene: () => activeScene, regionalReach, inForestClearing, inSwampOutpost,
    setLight(value) { daylight = value; },
    setFirstFlight(next){if(firstFlight!==next){firstFlight=next;invalidate();}},
    setYard(next){
      if(!yard&&next)for(const [id,path] of Object.entries(artFiles))loadOptional(id,'assets/'+path+'.webp');
      if(!next)yardEffect=null;
      if(yard!==next)invalidate();
      yard=next;
    },
    yardTarget(e){return yardTarget(point(e));},
    yardEffect(site,kind,result,color){
      if(!yard)return;
      cancel();
      if(!noMotion)yardEffect={site,kind,result,color,ms:result==='release'?1450:1030,at:performance.now()};
      invalidate();
    },
    returnToYard(){
      if(activeScene||paused)return;
      cancel();
      route=walkPath(nav,hero,start)?.points||[];
      invalidate();
    },
    setApiaryFocus(id){if(apiaryFocus!==id){apiaryFocus=id;invalidate();}},
    setTutorialVisible(value) {
      if (tutorialVisible === Boolean(value)) return;
      tutorialVisible = Boolean(value);
      badge = null;
      updateGuide();
      invalidate();
    },
    setGuideVisible(value) {
      guideVisible = value === true;
      badge = null;
      updateGuide();
      invalidate();
    },
    focus: id => visit(id || goal?.target, false),
    interact: id => visit(id || closest() || goal?.target, true),
    setSpell(value) {
      if (spell === value) return;
      spell = value;
      invalidate();
    },
    setPaused(value) {
      if (paused === Boolean(value)) return;
      paused = Boolean(value);
      if (paused) cancel();
      else lastTime = performance.now();
      invalidate();
    },
    setPlacement(value) {
      const next = Boolean(value && (state?.stage === 'place' || (state?.stage === 'free' && !state.bed)));
      if (placement === next) return;
      placement = next;
      cancel(); pin = null; badge = null;
      projectNodes(); updateGuide(); report();
      invalidate();
    },
    destroy() {
      cancel(); controller.abort(); cancelAnimationFrame(frame); observer.disconnect();
      clearTimeout(trailNotice);
      canvas.remove();trailStatus.remove();terrainTile = base = images = null;
    },
  };
}
