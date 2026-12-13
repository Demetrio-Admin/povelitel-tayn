/**
 * src/next/scenes/chapter1World.js — край главы 1 «Иней» в сцене мира (этап 7 новой версии).
 *
 * Сцена мира (ExplorationScene) остаётся общей для всех локаций; здесь — то, что нужно только Заречью:
 *   * классы предметов участков и кошмаров (objects/ZoneObjects.js, objects/ZoneEnemy.js);
 *   * дальний пакет картинок (деревня, поляны 2–4, мельница) — подкачивается в фоне, предметы ждут свою картинку;
 *   * вход на участок (enter_zone, случайные события визита), итог боя с кошмарами и стражами;
 *   * пробуждение поляны: иней сходит волной от Сердца, фонарь загорается, следующая тропа оттаивает;
 *   * разовая миграция старого сохранения (world/chapter1Migration.js): героиня из исчезнувшего леса — во двор Хижины.
 * Состояние участков живёт в хранилище отряда (services.game, действия через act), мир только показывает его.
 */
import { DEPTH, CAMERA } from '../config/game.config.js';
import { MSG } from '../state/EventBus.js';
import { services } from '../services.js';
import { ensurePacks } from '../systems/assetPacks.js';
import { LAZY_KEYS } from '../config/assets.packs.js';
import { BUD_BUSH } from '../config/chapter1.trail.js';
import { personalGoal, savePersonalGoal } from '../game/personalGoal.js';
import { POWERS, powerOfSpell } from '../config/powers.js';
import { findPath } from '../world/nav.js';
import { encKey } from '../objects/EnemyTrigger.js';
import { ZoneEnemy } from '../objects/ZoneEnemy.js';
import { EmberPass } from '../objects/EmberPass.js';
import { EVENT_SPOTS } from '../config/emberTrail.js';
import {
  ZoneNode, ZoneChest, ZoneFind, ZoneLock, ZoneCocoon, ZoneFree, ZoneHeart, ZoneBarrier, ZoneSecretChest, ZoneClue,
  ZoneEventObject, FrostGate, GladeLantern, Villager, storyLine,
} from '../objects/ZoneObjects.js';
import { areaPath, protoView } from '../config/chapter1.plan.js';
import storyConfig from '../../../config/chapter1/story.json' with { type: 'json' };

/** Предметы края (kind из chapter1.content.js → класс). */
export const CH1_OBJECT_CLASSES = {
  zone_node: ZoneNode,
  zone_chest: ZoneChest,
  zone_find: ZoneFind,
  zone_lock: ZoneLock,
  zone_cocoon: ZoneCocoon,
  zone_free: ZoneFree,
  zone_heart: ZoneHeart,
  zone_barrier: ZoneBarrier,
  zone_secret_chest: ZoneSecretChest,
  zone_clue: ZoneClue,
  zone_event: ZoneEventObject,
  ch1_frost: FrostGate,
  ch1_lantern: GladeLantern,
  ch1_villager: Villager,
  ch1_ember_pass: EmberPass,
};

export const isZoneEnemy = (cfg) => cfg?.kind === 'zone_group' || cfg?.kind === 'zone_guard';
export const zoneEnemy = (scene, cfg) => new ZoneEnemy(scene, cfg);

/** Картинка ещё в пути (дальний пакет): предмет создаётся, когда она придёт. */
export const waitsForArt = (scene, key) => !!key && !scene.textures.exists(key) && LAZY_KEYS.has(key);

// ------------------------------------------------------------------------------------------------ дальний пакет
/**
 * Деревня, поляны 2–4 и мельница грузятся в фоне после входа в край. Пока картинки нет, дома и мельница уже
 * не пускают героиню (временные блоки), а предметы и кошмары появятся с картинкой.
 */
export function loadChapterFar(scene) {
  const pending = scene.lazyObjects.length + scene.lazyEnemies.length + scene.lazyProps.length;
  if (!pending || services.edit) return;
  const token = (scene.ch1Token = {});
  ensurePacks(scene, ['chapter1_far']).then(() => {
    if (scene.ch1Token !== token || !scene.objects) return;   // сцену уже перезапустили (переход между локациями)
    for (const { p, blocker } of scene.lazyProps.splice(0)) {
      blocker?.destroy();
      const v = scene.addProp(p);
      if (v?.img) { v.img.setAlpha(0); scene.tweens.add({ targets: v.img, alpha: p.alpha ?? 1, duration: 500 }); }
    }
    for (const cfg of scene.lazyObjects.splice(0)) scene.addObject(scene.createObject(cfg));
    for (const cfg of scene.lazyEnemies.splice(0)) scene.addEnemy(cfg);
    scene.navCache = null;
    scene.refreshAll();
  });
}

/** Временный блок дома или мельницы, пока не пришла картинка (иначе героиня прошла бы сквозь стену). */
export function tempPropBlocker(scene, p, solid) {
  if (!solid) return null;
  const z = scene.add.zone(solid.x + solid.w / 2, solid.y + solid.h / 2, solid.w, solid.h);
  scene.solids.add(z);
  return z;
}

// ------------------------------------------------------------------------------------------------ вход на участок
const lastVisit = new Map();   // участок → когда засчитан визит (не чаще раза в 10 минут: беготня туда-сюда не плодит события)
const VISIT_MS = 10 * 60_000;

/** Героиня вошла на участок: визит в хранилище, события визита (мандрагора, золотая трава, заблудший фамильяр), первая реплика. */
export function enterArea(scene, z) {
  const g = services.game;
  if (!g || !z?.area || services.edit) return;
  const now = Date.now();
  if (now - (lastVisit.get(z.id) || 0) < VISIT_MS) return;
  lastVisit.set(z.id, now);
  const first = !(g.zoneState(z.id).visits > 0);
  const r = g.act('enter_zone', { zoneId: z.id });
  if (!r?.ok) return;
  spawnZoneEvents(scene, z.id, r.events || []);
  if (first && /_a$/.test(z.id)) {
    const line = storyConfig.gladeLines?.[z.glade]?.enter;
    if (line) scene.time.delayedCall(1300, () => { if (services.mode === 'exploration' && !services.modalOpen) storyLine(scene, line); });
  }
}

const EVENT_TEX = { mandrake: 'npc_mandrake', golden_herb: 'node_lunar_herb' };

/** Картинка заблудшего фамильяра: один из открытых (как в claimZoneEvent), иначе барсук. */
function lostFamiliarTex(seed) {
  const g = services.game;
  const pool = (g.cfg.familiars?.order || []).filter((id) => g.data.units[id]?.unlocked);
  const fid = pool.length ? pool[seed % pool.length] : 'fam_badger';
  return `${fid}_idle`;
}

/** События визита: прошлые события этого участка уходят, новые встают у тропы. */
export function spawnZoneEvents(scene, zoneId, events) {
  for (const o of scene.objects) if (o instanceof ZoneEventObject && o.zoneId === zoneId && !o.removed) o.remove(true);
  const taken = services.game.zoneState(zoneId).eventsTaken || {};
  events.filter((ev) => !taken[ev.id]).forEach((ev, i) => {
    let tex = EVENT_TEX[ev.kind] || lostFamiliarTex(ev.seed);
    if (!scene.textures.exists(tex)) tex = ev.kind === 'lost_familiar' ? 'fam_badger_idle' : 'node_lunar_herb';
    const at = zoneEventSpot(scene, zoneId, ev.seed + i * 131);
    const v = protoView(tex, ev.kind === 'golden_herb' ? 1.1 : 0.9);
    const cfg = {
      id: ev.id, kind: 'zone_event', zoneId, glade: zoneId.replace(/_[a-c]$/, ''), event: ev, x: at.x, y: at.y, texture: tex, radius: 120,
      ...(v ? { size: [v.w, v.h], view: v } : {}),
    };
    const o = scene.addObject(scene.createObject(cfg));
    if (o.sprite && ev.kind === 'golden_herb') o.sprite.setTint(0xffe9a0);
  });
}

/** Свободная точка у тропы участка (по зерну события). */
export function zoneEventSpot(scene, zoneId, seed) {
  const path = areaPath(zoneId);
  const s = Math.abs(seed | 0);
  const spots = EVENT_SPOTS[zoneId];
  if (spots) {
    for (let n = 0; n < spots.length; n++) {
      const [x, y] = spots[(s + n) % spots.length];
      if (!scene.objects.some(o => o instanceof ZoneEventObject && !o.removed && Math.hypot(x - o.x, y - o.y) < 110)) return { x, y };
    }
  }
  const i = 1 + (s % Math.max(1, path.length - 2));
  const a = path[i], b = path[Math.min(path.length - 1, i + 1)];
  const t = ((s >>> 4) % 100) / 100;
  const side = ((s >>> 11) & 1 ? 1 : -1) * (70 + ((s >>> 13) % 90));
  const p = { x: Math.round(a.x + (b.x - a.x) * t + side), y: Math.round(a.y + (b.y - a.y) * t + side * 0.35) };
  try {
    const route = findPath(scene.navGrids(), p, p);
    if (route?.end && Math.hypot(route.end.x - p.x, route.end.y - p.y) < 260) return { x: Math.round(route.end.x), y: Math.round(route.end.y) };
  } catch { /* сетка ещё не готова — точка как есть */ }
  return p;
}

// ------------------------------------------------------------------------------------------------ бой
/** Перед боем с кошмаром края: что уже было (после победы — показать новое: чары, фамильяра). */
export function noteBeforeCombat(scene) {
  const g = services.game;
  scene.preCombat = {
    spells: [...(g.data.unlockedSpells || [])],
    fams: Object.keys(g.data.units || {}).filter((id) => g.data.units[id]?.unlocked),
  };
}

/** Мир проснулся после боя с кошмаром края. Итог уже записало хранилище (SquadCombatScene → applyCombatOutcome). */
export function zoneWake(scene, trig, data) {
  const st = services.state;
  if (data.result === 'victory') {
    delete st.data.worldObjects[encKey(trig.id)];
    st.save();
    trig.clear(true);
    if (trig.guard) guardDown(scene, trig);
    if (trig.id === BUD_BUSH) scene.time.delayedCall(500, () => budChoice(scene));
    announceGains(scene);
  } else if (data.result === 'retreat') {
    delete st.data.worldObjects[encKey(trig.id)];
    st.save();
    trig.mustLeave = true;
    scene.combatBlockedUntil = scene.time.now + 2500;
  } else {
    const enc = st.getObject(encKey(trig.id));
    const at = enc && Number.isFinite(enc.x) ? { x: enc.x, y: enc.y } : { x: scene.player.x, y: scene.player.y };
    scene.player.setPosition(at.x, at.y);
    st.setObject(encKey(trig.id), { state: 'lost', x: at.x, y: at.y });
    st.data.player = { x: Math.round(at.x), y: Math.round(at.y) };
    st.save();
    scene.watchRetry(trig);
  }
  // Гордей говорит после боя. Судьбу его тени решим, когда сами подойдём к колесу.
  scene.preCombat = null;
}

// Лишь указываем, что собрать. Ни одно решение не тратит ресурсы за игрока.
function budChoice(scene) {
  const g = services.game;
  if (!scene.canAct() || !g.storyFlag('budLesson') || g.hasIgnition || g.data.personalGoal
    || !g.story.clues.includes('clue_frost_in_oven') || !g.takeStoryLine('budChoice')) return;
  const power = g.powerLevel('fire') === 2 && personalGoal(g, { type: 'power', id: 'fire' });
  const gear = personalGoal(g, { type: 'gear', id: 'fam_badger' });
  const buttons = [];
  const aim = (goal, label) => buttons.push({ label, primary: !buttons.length, onClick() {
    savePersonalGoal(g, { type: goal.type, id: goal.id, hearth: true });
    const target = scene.registry.get('ui')?.worldCtx?.objective?.();
    if (target?.personal && target.action === 'Путь' && scene.showPath('main:' + target.stepId, target.id).ok) {
      scene.path.pin = g.data.personalGoal;
    }
  } });
  if (power) aim(power, 'К Огню III · сильнее удар');
  if (gear) aim(gear, 'Подушка Барсуку · +' + gear.bonus + ' здоровья');
  if (!buttons.length) return;
  buttons.push({ label: 'Сразу по следу сажи', cancel: true });
  scene.dialog({ title: 'На шипах та же сажа', color: 0x9fe8a0, vertical: true,
    text: 'У Терновницы такие же бутоны. Прибереги для них искру Огня.\n\nМожно пойти в чащу сейчас или выбрать, что собрать по дороге. Сменить цель можно в Журнале.',
    buttons });
}

/** Страж побеждён: слово кота, камера к Сердцу поляны — теперь его можно пробудить. */
function guardDown(scene, trig) {
  const glade = trig.cfg.glade;
  const line = glade === 'glade_1'
    ? { who: 'cat', text: 'Уголёк стынет! Подожги корни. За ними короткий путь к старому дубу.' }
    : storyConfig.gladeLines?.[glade]?.guardDown;
  if (glade === 'glade_1') scene.objects.find(o => o.id === 'g1a_cocoon')?.applyLook();
  scene.time.delayedCall(700, () => storyLine(scene, line));
  // этап 11: на Грибной тропе к Сердцу ведёт камень, который поднимет Телекинез Медведя — камера показывает его
  const stone = glade === 'glade_2' && !services.game?.storyFlag?.('g2_stone_lifted') ? scene.objects.find((o) => o.id === 'g2c_stone' && !o.removed) : null;
  // После Терновницы показываем, куда применить только что полученный Поджог,
  // вместо перелёта через две зоны мимо улик и обратно.
  const pass = glade === 'glade_1' && scene.objects.find(o => o.id === 'g1_ember_pass' && o.isAvailable());
  const heart = pass || stone || scene.objects.find((o) => o instanceof ZoneHeart && o.glade === glade);
  if (heart) {
    scene.time.delayedCall(1500, () => {
      if (services.mode !== 'exploration' || services.modalOpen) return;
      if (pass && (pass.burned() || pass.busy || scene.traveling || Math.hypot(scene.player.x - pass.x, scene.player.y - pass.y) > 560)) return;
      scene.panTo(heart.x, heart.baseY - 120);
      scene.time.delayedCall(CAMERA.panDurationMs + 200, () => { heart.react?.(0xffcf5a, 1.08); scene.addFlash(heart.x, heart.baseY - 80, 0xffcf5a); });
    });
  }
}

/** Новые чары и фамильяры после победы (страж Поляны 3 — Лёд, Мельник — Вихрь; отряд растёт по балансу). */
function announceGains(scene) {
  const before = scene.preCombat;
  if (!before) return;
  const g = services.game;
  const ui = scene.registry.get('ui');
  const fams = Object.keys(g.data.units || {}).filter((id) => g.data.units[id]?.unlocked && !before.fams.includes(id));
  fams.forEach((fam, i) => {
    const def = g.cfg.units?.[fam], meta = g.cfg.familiars?.units?.[fam];
    const card = { icon: `${fam}_icon`, line: 'Страж ушёл — и кто-то вышел из его тени.', name: def?.name || fam, role: meta?.special?.name ? `Теперь с тобой • ${meta.special.name}` : 'Теперь с тобой' };
    if (fam === 'fam_hedgehog') {
      card.line = 'Я же обещал догнать! Знаю лаз под корнями у ручья. Будем рядом, покажу.';
      if (!g.data.squadSlots.includes(fam)) card.role = 'Новый друг · в запасе';
    }
    scene.time.delayedCall(2400 + i * 4800, () => ui?.showCompanionCard(card, 4600));
  });
  const spells = (g.data.unlockedSpells || []).filter((s) => !before.spells.includes(s));
  for (const sp of spells) {
    const pid = powerOfSpell(sp), P = pid && POWERS[pid];
    if (!P) continue;
    const t = P.techniques?.[0];
    scene.time.delayedCall(2600 + fams.length * 4800, () => {
      scene.burst(scene.player.x, scene.player.y - 60, P.color, 34);
      services.audio.play('unlock_magic');
      scene.dialog({
        title: `Новая сила: ${P.name}`, color: P.color,
        text: `${t ? `«${t.name}». ` : ''}${t?.combat || ''}\n\nВ мире: ${t?.world || 'открывает новые замки и тайники.'}\n\nКнопка силы — внизу. Уровень поднимается в Книге, «Силы».`,
        buttons: [{ label: 'Отлично', primary: true }],
      });
      services.bus.emit(MSG.HUD_REFRESH);
    });
  }
}

// ------------------------------------------------------------------------------------------------ пробуждение поляны
/** Сердце проснулось: иней сходит волной от Сердца, травы оттаивают, фонарь загорается, тропа к следующей поляне открыта. */
export function gladeAwakeWave(scene, glade, heart) {
  const flag = `ch1_${glade}_awake`;
  const cx = heart?.x ?? scene.player.x, cy = heart?.baseY ?? scene.player.y;
  for (const { p, img, blocker } of scene.propViews.values()) {
    if (p.until !== flag || !img.visible) continue;
    const d = Math.hypot(p.x - cx, p.y - cy);
    scene.tweens.add({
      targets: img, alpha: 0, delay: Math.min(2600, d * 1.6), duration: 700, ease: 'Sine.easeIn',
      onComplete: () => { img.setVisible(false).setAlpha(p.alpha ?? 1); if (blocker?.body) blocker.body.enable = false; },
    });
  }
  for (const o of scene.objects) if (o.glade === glade && !o.removed) o.onAwake?.();
  services.bus.emit(MSG.QUEST_CHANGED);
  services.guidance?.noteProgress?.();
}

/** Загадка решена: сундуки и находки за ней оживают (свет и искры). */
export function lockSolved(scene, lockId) {
  for (const o of scene.objects) {
    if (o.removed || o.cfg?.lockedBy !== lockId) continue;
    o.refresh?.();
    scene.time.delayedCall(450, () => { scene.sparkleShower(o.x, o.baseY - 30, 0xffd36e); o.react?.(0xffd36e, 1.08); });
  }
}

/** «Вот что держит»: подсветить предмет (загадку перед сундуком). */
export function pulseTarget(scene, id) {
  const o = scene.objects.find((x) => x.id === id && !x.removed);
  if (!o) return;
  const ring = scene.add.image(o.x, o.baseY - 4, 'fx_ring').setTint(0xffd36e).setBlendMode('ADD').setDepth(DEPTH.path + 3).setDisplaySize(60, 24);
  scene.tweens.add({ targets: ring, displayWidth: 200, displayHeight: 76, alpha: { from: 0.95, to: 0 }, duration: 900, repeat: 1, onComplete: () => ring.destroy() });
  o.react?.(0xffd36e, 1.08);
}

export { migrateChapter1Save } from '../world/chapter1Migration.js';
