import { VIEW, PLAYER, CAMERA } from '../config/game.config.js';
import { findPath } from '../world/nav.js';
import { art, start, bounds, floor, entities, navigation, validBed, plots, approach, blockers, interior } from './worldData.js';
import { loadArt, paintBase, paintEntity, paintHero, paintAttunement, paintCast, paintWeather, paintHome, paintRoof, paintEffect } from './worldArt.js';

export const WORLD_ASSETS = [...new Set(Object.values(art))];
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const aliases = { doctor: 'cart', grove: 'trail', place: plots[1].id };
const keys = {
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
};
const inactive = stage => stage === 'select' || stage === 'expulsion' || !stage;
const inside = y => y >= floor.y + 16;
const reach = 125;

// A small floating jewel on the object, or a labelled direction at the safe
// edge. A single main quest banner sits separately in the app HUD.
function drawGuide(c, p, pos, width, height, zoom, time) {
  const scale = clamp(zoom, .49, 1);
  const label = p.plot ? 'Участок' : p.name;
  c.save();
  c.font = 'bold ' + Math.round(25 * scale) + 'px Philosopher, Georgia, serif';
  c.textAlign = 'center'; c.textBaseline = 'middle';
  const safeTop = Math.max(230 * zoom, height * .17);
  const safeBottom = height * .8;
  const offscreen = pos.x < 14 || pos.x > width - 14 || pos.y < safeTop || pos.y > safeBottom;
  const w = offscreen ? Math.ceil(c.measureText(label).width) + 77 * scale : 48 * scale;
  const x = clamp(pos.x, w / 2 + 12, width - w / 2 - 12);
  const y = clamp(pos.y - p.h * zoom / 2 - (30 + Math.sin(time * 3) * 4) * scale, safeTop + 29 * scale, safeBottom - 22 * scale);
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
    c.rotate(Math.atan2(pos.y - y, pos.x - x));
  } else c.rotate(Math.PI / 2);
  c.shadowColor = '#2c1809'; c.shadowBlur = 4;
  c.beginPath(); c.moveTo(16, 0); c.lineTo(-12, 14); c.lineTo(-7, 0); c.lineTo(-12, -14); c.closePath();
  c.strokeStyle = '#552806'; c.lineWidth = 5; c.stroke();
  c.fillStyle = '#f6b134'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#fff0ab'; c.stroke();
  c.restore();
  return { x, y, w, offscreen };
}

export function createWorld(container, { onInteract, onPosition, onPlaceBed } = {}) {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;outline-offset:-3px';
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', 'Усадьба и поляна. Коснись предмета или иди стрелками. E — взаимодействие.');
  const c = canvas.getContext('2d', { alpha: false });
  const held = new Set();
  const controller = new AbortController();
  const { signal } = controller;
  const noMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hero = { ...start, facing: 'down', flip: false, walked: 0, moving: false };
  let images, base, state, goal, goalNode, badge;
  let spell = null, cast = null, effect = null, pin = null;
  let nodes = [], nav = navigation(), route = [], pending = null, guidePath = [];
  let width, height, zoom, dpr, origin, stickX = 0, stickY = 0;
  let paused = false, placement = false, ready = false, frame;
  let lastTime = 0, lastGuideTime = 0;

  const node = id => nodes.find(p => p.id === (aliases[id] || id));
  const target = id => {
    const p = node(id);
    if (!p || !origin) return null;
    const x = (p.x - origin.x) * zoom, y = (p.y - p.h / 2 - origin.y) * zoom;
    return { x, y, visible: x >= 0 && x <= width && y >= 0 && y <= height && !(inside(p.y) && roofAlpha() > .5) };
  };
  const nearby = p => p && distance(hero, p) <= reach && inside(hero.y) === inside(p.y);
  function closest() {
    if (nearby(goalNode)) return goalNode.plot ? 'place' : goalNode.id;
    // The broom is beside the spawn. Avoid a conflicting action hint
    // before the player has learnt to approach the highlighted cobweb.
    if (state?.stage === 'cleanup' && !state.cleaned?.length) return null;
    const p = nodes.filter(nearby).sort((a, b) => distance(a, hero) - distance(b, hero))[0];
    return p?.plot ? 'place' : p?.id || null;
  }
  function report() { onPosition?.({ x: hero.x, y: hero.y, near: closest() }); }
  function updateGuide() {
    if (!goalNode || nearby(goalNode)) guidePath = [];
    else if (pending === goalNode.id && route.length) guidePath = route;
    else guidePath = findPath(nav, hero, approach(goalNode))?.points ?? [];
  }
  function camera() {
    const viewW = width / zoom, viewH = height / zoom;
    // Keep the entire floor visible inside. Blend back to the original .62
    // horizon through the doorway without a camera jump between zones.
    const r = clamp((hero.y - floor.y + 12) / 118, 0, 1);
    const blend = r * r * (3 - 2 * r);
    const x = hero.x + (start.x - hero.x) * blend;
    const y = hero.y + (start.y - hero.y) * blend;
    origin = {
      x: clamp(x - viewW / 2, bounds.x, bounds.x + bounds.w - viewW),
      y: clamp(y - viewH * CAMERA.heroScreenY, bounds.y, bounds.y + bounds.h - viewH),
    };
  }
  function roofAlpha() {
    if (!images?.cottage || inside(goalNode?.y)) return 0;
    return clamp((floor.y - hero.y - 35) / 145, 0, 1);
  }
  function resize() {
    width = Math.max(1, container.clientWidth); height = Math.max(1, container.clientHeight);
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    zoom = width / VIEW.width;
    camera();
    if (ready && state) draw(performance.now());
  }

  function cancel() {
    held.clear(); route = []; pending = null; hero.moving = false;
    stickX = stickY = 0;
  }
  function visit(id, activate = false) {
    if (paused || inactive(state?.stage)) return false;
    if (id === 'place' && activate && placement) {
      id = plots.slice().sort((a, b) => distance(a, hero) - distance(b, hero))[0].id;
    }
    const p = node(id);
    if (!p) return false;
    cancel();
    pin = id === goal.target ? null : p.id;
    goalNode = p; updateGuide(); report();
    if (activate && nearby(p) && !p.plot) {
      onInteract?.(p.id);
      return true;
    }
    const result = findPath(nav, hero, approach(p));
    if (!result?.points.length) return false;
    route = result.points;
    if (activate && id !== 'place') pending = p.id;
    return true;
  }
  function setDirection(x = 0, y = 0) {
    if (paused || inactive(state?.stage)) return;
    if (x || y) { route = []; pending = null; }
    stickX = clamp(Number(x) || 0, -1, 1); stickY = clamp(Number(y) || 0, -1, 1);
  }
  function move(dx, dy) {
    hero.x += dx; hero.y += dy;
    hero.walked += Math.hypot(dx, dy);
    if (Math.abs(dx) + Math.abs(dy) < .1) return;
    hero.facing = Math.abs(dx) > Math.abs(dy) ? 'side' : dy > 0 ? 'down' : 'up';
    hero.flip = hero.facing === 'side' && dx < 0;
  }
  function walkable(x, y) {
    const i = Math.round((x - nav.x) / nav.cell), j = Math.round((y - nav.y) / nav.cell);
    return i >= 0 && j >= 0 && i < nav.cols && j < nav.rows && !nav.blocked[j * nav.cols + i];
  }
  function advance(dt, now) {
    const step = dt * PLAYER.speed;
    const wasMoving = hero.moving || route.length > 0;
    hero.moving = false;
    if (held.size || stickX || stickY) {
      let x = stickX, y = stickY;
      for (const key of held) { x += keys[key][0]; y += keys[key][1]; }
      const rate = step / Math.max(1, Math.hypot(x, y));
      const dx = x * rate, dy = y * rate;
      const sx = walkable(hero.x + dx, hero.y) ? dx : 0;
      const sy = walkable(hero.x + sx, hero.y + dy) ? dy : 0;
      if (sx || sy) { move(sx, sy); hero.moving = true; }
    } else if (route.length) {
      const dest = route[0];
      const d = distance(hero, dest);
      const f = d ? Math.min(1, step / d) : 1;
      move((dest.x - hero.x) * f, (dest.y - hero.y) * f);
      if (f === 1) route.shift();
      hero.moving = route.length > 0;
      if (!route.length && pending) {
        const p = node(pending);
        pending = null;
        if (p?.plot && placement && validBed(p) && nearby(p)) {
          onPlaceBed?.({ x: p.x, y: p.y });
        } else if (nearby(p) && !p.plot) onInteract?.(p.id);
      }
    }
    if (wasMoving || hero.moving) {
      camera();
      report();
      if (!hero.moving || now - lastGuideTime > 200) { updateGuide(); lastGuideTime = now; }
    }
  }

  function render(next, nextGoal = {}) {
    if (inactive(next.stage) && state?.stage !== next.stage) {
      cancel(); Object.assign(hero, start, { facing: 'down', flip: false, walked: 0 });
      effect = null; cast = null; spell = null; pin = null;
    }
    if (state && !noMotion && ready && !inactive(next.stage)) {
      const id = !state.hearthLit && next.hearthLit ? 'hearth'
        : !state.logMoved && next.logMoved ? 'log'
        : !state.trailOpen && next.trailOpen ? 'trail'
        : !state.lanternLit && next.lanternLit ? 'lantern'
        : next.gathered?.find(id => id.startsWith('resin') && !state.gathered?.includes(id));
      if (id && node(id)) {
        const object = node(id);
        const from = { x: hero.x + Math.sign(object.x - hero.x) * 23, y: hero.y - 69 };
        cast = { id, object, from, start: performance.now(), duration: object.to ? 1260 : 875 };
      }
      const cleaned = next.cleaned?.find(id => !state.cleaned?.includes(id));
      const collected = next.gathered?.find(id => !state.gathered?.includes(id));
      const changed = cleaned || collected || (next.hearthRepaired && !state.hearthRepaired && 'hearth') ||
        (next.potLevel > state.potLevel && 'cauldron') || (state.crop && !next.crop && 'bed');
      if (changed && changed !== id && node(changed)) {
        effect = { object: node(changed), clean: Boolean(cleaned), start: performance.now(), duration: 630 };
      }
    }
    const bed = next.bed && (validBed(next.bed) || plots[1]);
    if (next.bed?.x !== state?.bed?.x || state?.logMoved !== next.logMoved ||
        state?.trailOpen !== next.trailOpen) nav = navigation(bed, next);
    if (state?.stage !== next.stage || goal?.target !== nextGoal.target) pin = null;
    state = next; goal = nextGoal;
    nodes = entities(next);
    if (pin && !node(pin)) pin = null;
    goalNode = node(pin || goal.target);
    if (pending && !node(pending)) pending = null;
    placement = next.stage === 'place';
    updateGuide(); report(); camera();
    if (ready) draw(performance.now());
  }

  function draw(now) {
    const t = noMotion ? 0 : now * .001;
    const progress = cast ? Math.max(0, (now - cast.start) / cast.duration) : 1;
    if (progress >= 1) cast = null;
    if (effect && now - effect.start >= effect.duration) effect = null;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.save(); c.scale(zoom, zoom); c.translate(-origin.x, -origin.y);
    c.drawImage(base, bounds.x, bounds.y);
    const roof = roofAlpha();
    paintHome(c, images, state, t, roof);
    if (goalNode && progress >= .65) {
      const p = goalNode;
      if (!p.plot) {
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
    const layers = [...nodes, hero];
    for (const id of ['log', 'trail']) {
      if (cast?.id === id || !(id === 'log' ? state.logMoved : state.trailOpen)) continue;
      layers.push({ ...blockers[id], ...blockers[id].to, moved: true });
    }
    for (const p of layers.sort((a, b) => a.y - b.y)) {
      if (roof && inside(p.y) && roof >= 1) continue;
      if (roof && inside(p.y)) { c.save(); c.globalAlpha = 1 - roof; }
      if (p === hero) paintHero(c, images, hero, state.hero, t);
      else if (p.id === cast?.id && progress < .25) paintEntity(c, images, cast.object, state, t);
      else paintEntity(c, images, p, state, t);
      if (spell && p.spell === spell) paintAttunement(c, images, p, t);
      if (roof && inside(p.y)) c.restore();
    }
    if (cast) paintCast(c, images, cast, progress);
    if (effect) paintEffect(c, images, effect, (now - effect.start) / effect.duration);
    if (roof) paintRoof(c, images, roof);
    paintWeather(c, images, t, hero);
    c.restore();
    const shade = c.createRadialGradient(width / 2, height / 2, Math.min(width, height) * .28,
      width / 2, height / 2, Math.hypot(width, height) / 2);
    shade.addColorStop(0, 'transparent'); shade.addColorStop(1, '#150f1a61');
    c.fillStyle = shade; c.fillRect(0, 0, width, height);
    badge = goalNode && progress >= .65 && !inactive(state.stage)
      ? drawGuide(c, goalNode, target(goalNode.id), width, height, zoom, t) : null;
  }
  function tick(now) {
    const dt = Math.min(.055, (now - lastTime) * .001);
    const timerTick = (state?.brewing || state?.crop) && now - lastTime >= 1000;
    if (state && (cast || effect || (!paused && (held.size || route.length || stickX || stickY || hero.moving || timerTick || !noMotion && dt >= .03)))) {
      if (!paused && !inactive(state.stage)) advance(dt, now);
      draw(now); lastTime = now;
    }
    frame = requestAnimationFrame(tick);
  }

  function pick(x, y) {
    const badgeHit = badge && Math.abs(x - badge.x) < Math.max(22, badge.w / 2) && Math.abs(y - badge.y) <= 19;
    if (badgeHit) return { id: pin || goal.target, focusOnly: badge.offscreen || goal.target === 'place' };
    const hits = [];
    // The patient, the ferryman and the wagon belong to their host target.
    // Tapping the person beside the lantern is as valid as tapping its light.
    for (const p of nodes) {
      const pos = target(p.id);
      if (!pos.visible) continue;
      function test(dx, dy, w, h) {
        const u = x - pos.x - dx * zoom, v = y - pos.y - dy * zoom;
        if (Math.abs(u) <= Math.max(23, w * zoom / 2) && Math.abs(v) <= Math.max(23, h * zoom / 2)) {
          hits.push({ id: p.id, d: Math.hypot(u, v) });
        }
      }
      test(0, 0, p.w, p.h);
      if (p.id === 'cart') test(91, p.h / 2 - 7, 89, 73);
      if (p.id === 'lantern' && state.trailOpen) test(76, -6, 79, 125);
      if (p.id === 'goran' && state.bird === 'injured') test(62, p.h / 2 - 20, 60, 39);
    }
    return hits.sort((a, b) => a.d - b.d)[0];
  }
  canvas.addEventListener('pointerdown', () => { canvas.style.outline = 'none'; }, { signal });
  canvas.addEventListener('pointermove', e => {
    canvas.style.cursor = !paused && pick(e.offsetX, e.offsetY) ? 'pointer' : 'default';
  }, { signal });
  canvas.addEventListener('pointerup', e => {
    if (paused || e.button !== 0 || !e.isPrimary || inactive(state?.stage)) return;
    const x = e.offsetX, y = e.offsetY;
    const hit = pick(x, y);
    if (hit) visit(hit.id, !hit.focusOnly);
    else if (placement) onPlaceBed?.(null);
    else {
      cancel();
      pin = null; goalNode = node(goal.target); updateGuide();
      const dest = { x: origin.x + x / zoom, y: origin.y + y / zoom };
      const enter = roofAlpha() > .5 && Math.abs(dest.x - interior.x) < interior.w / 2 && dest.y >= floor.y;
      route = findPath(nav, hero, enter ? start : dest)?.points || [];
    }
  }, { signal });
  window.addEventListener('keydown', e => {
    canvas.style.outline = '';
    if (paused || inactive(state?.stage) || e.altKey || e.ctrlKey || e.metaKey || e.target.matches?.('input, textarea, select')) return;
    if (keys[e.code]) {
      e.preventDefault(); route = []; pending = null; held.add(e.code);
    } else if (!e.repeat && (e.code === 'KeyE' || e.code === 'Space' && e.target === canvas)) {
      e.preventDefault();
      visit(placement ? 'place' : closest() || goal.target, true);
    }
  }, { signal });
  window.addEventListener('keyup', e => held.delete(e.code), { signal });
  window.addEventListener('blur', () => { held.clear(); stickX = stickY = 0; }, { signal });
  const observer = new ResizeObserver(resize);
  observer.observe(container); resize();

  const loaded = loadArt().then(assets => {
    if (signal.aborted) return;
    images = assets; base = paintBase(images);
    container.replaceChildren(canvas);
    ready = true; resize();
    frame = requestAnimationFrame(tick);
  }).catch(error => {
    if (signal.aborted) return;
    console.error('Усадьба: не удалось открыть карту', error);
    container.textContent = 'Не удалось загрузить карту. Обнови страницу.';
  });
  return {
    render, target, getTarget: target, loaded, visit, setDirection,
    focus: id => visit(id || goal?.target, false),
    interact: id => visit(id || closest() || goal?.target, true),
    setSpell(value) {
      spell = value;
      if (ready && state) draw(performance.now());
    },
    setPaused(value) { paused = Boolean(value); if (paused) cancel(); },
    setPlacement(value) { placement = Boolean(value && state?.stage === 'place'); },
    destroy() {
      controller.abort(); cancelAnimationFrame(frame); observer.disconnect();
      canvas.remove(); base = images = null;
    },
  };
}
