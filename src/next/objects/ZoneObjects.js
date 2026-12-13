/**
 * src/next/objects/ZoneObjects.js — предметы участков главы 1 в мире (этап 7 новой версии; дизайн, разделы 7 и 9).
 *
 * Участок прототипа (config/chapter1/zones.json) живёт в мире первой версии: каждый предмет — объект мира со своим id
 * из прототипа. Хозяин прогресса — хранилище отряда (services.game): сбор, сундук, замок, находка, кокон, ритуал и
 * тайник — действия gameState.act (те же, что станут RPC сервера на этапе 13). Объект только показывает состояние
 * хранилища и красиво отвечает на касание.
 *
 *   zone_node        место сбора: трава отрастает по часам, золотая — вдвое, под инеем — оттаивает от касания
 *   zone_chest       сундук или тайник; за замком — заперт, пока замок не открыт
 *   zone_find        находка: оберег или обрывок страницы
 *   zone_lock        замок тропы: сила героини или фамильяр-помощник (прибегает, делает своё дело, убегает)
 *   zone_cocoon      кокон Спорика (Отвар тепла)
 *   zone_free        фамильяр полян 2–4: в янтаре, в отражении, в ледяной клетке
 *   zone_heart       Сердце поляны: спит, пока жив страж; ритуал пробуждения — золотая волна по поляне
 *   zone_barrier     тайник с возвратом (Лёд, Вихрь, Астрал, ключ Ковена) и сундук за ним (zone_secret_chest)
 *   zone_clue        улика дела (видна во «Взгляде»)
 *   zone_event       событие визита: мандрагора-бегунья, золотая трава, заблудший фамильяр
 *   ch1_frost        стена инея на тропе к поляне: тает на глазах, когда пробуждена предыдущая поляна
 *   ch1_lantern      фонарь у Сердца: загорается при пробуждении, открывает карту края
 *   ch1_villager     житель Светлого Брода: пара строк (дела и Лавка — этапы 8, 9 и 11)
 *
 * Скрытое (cfg.sight) не видно, пока его не проявит «Взгляд» (ExplorationScene.castSight → sightReveal).
 */
import { COLORS, DEPTH } from '../config/game.config.js';
import { UI } from '../config/ui.config.js';
import { MSG } from '../state/EventBus.js';
import { services } from '../services.js';
import { InteractiveObject } from './InteractiveObject.js';
import { itemInfo, takesSpace } from '../config/items.js';
import { protoView } from '../config/chapter1.plan.js';
import { CH1_LOCK_VERB, frostOpen, gladeTitle, guardOf } from '../config/chapter1.content.js';
import { MAGIC, HEARTS } from '../config/chapter1.magic.js';
import { BUD_BUSH, EVIDENCE } from '../config/chapter1.trail.js';
import { lineOf } from '../config/prologue.js';
import { tryMagic } from './tryMagic.js';
import { SLAB_LINES, caseTalk } from '../config/chapter1.finale.js';
import zonesConfig from '../../../config/chapter1/zones.json' with { type: 'json' };
import storyConfig from '../../../config/chapter1/story.json' with { type: 'json' };

const Z = zonesConfig.zones;
const GOLD = 0xffd36e;
const HERB = 0x9fe8a0;
const FROST = 0xcfe6ff;
const VIOLET = 0xc9a2ff;
const LOCKED = 0x9a9ab8;
const HEART_GOLD = 0xffcf5a;
const SECRET = 0x4fc3f7;

// ------------------------------------------------------------------------------------------------ общее
const plural = (n, one, few, many) => {
  const m10 = n % 10, m100 = n % 100;
  return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many;
};
const CURRENCY = { coins: ['монета', 'монеты', 'монет'], sapphires: ['сапфир', 'сапфира', 'сапфиров'] };
const ICON = { coins: 'icon_coin', sapphires: 'icon_sapphire' };

/** «+2 Лунная трава · +10 монет» — только числа (амулет тайника показывает окно наград). */
export function rewardText(r) {
  return Object.entries(r || {}).filter(([, v]) => typeof v === 'number' && v > 0)
    .map(([k, v]) => `+${v} ${CURRENCY[k] ? plural(v, ...CURRENCY[k]) : itemInfo(k)?.name || k}`).join(' · ');
}

const iconOf = (scene, k) => {
  const key = ICON[k] || itemInfo(k)?.icon;
  return key && scene.textures.exists(key) ? key : null;
};

/** Сколько мест сумки займёт награда (травы, пыль, зелья; монеты и сапфиры места не занимают). */
export const spaceNeed = (r) => Object.entries(r || {}).reduce((n, [k, v]) => n + (typeof v === 'number' && takesSpace(k) ? v : 0), 0);

/** Сумка вместит? Иначе — понятная строка и ничего не тратится. */
function bagRoom(scene, need) {
  if (need <= 0) return true;
  const free = services.game.bagFree();
  if (free >= need) return true;
  scene.toast(`Сумка полна: нужно мест — ${need}, свободно — ${free}. Отнеси лишнее в сундук Хижины.`, COLORS.danger);
  services.audio.play('locked');
  return false;
}

/** Кот Варфоломей говорит одну строку (плашка с портретом, UIScene.catSay). */
export const catSay = (text, mood = 'proud') => { if (text) services.bus.emit(MSG.CAT_SAY, text, mood); };

/** Строка сюжета { who, text }: кот — плашкой, остальные — окном с именем. */
export function storyLine(scene, line) {
  if (!line?.text) return;
  const text = lineOf(line.text, services.game?.data?.heroGender);
  if (line.who === 'cat') { catSay(text, 'proud'); return; }
  const who = storyConfig.speakers?.[line.who]?.name || line.who;
  scene.dialog({ title: who, color: line.who === 'weaver' ? VIOLET : COLORS.gold, text: `«${text}»`, buttons: [{ label: 'Дальше', primary: true }] });
}

/** Карточка нового фамильяра (эффект владения): имя, роль, «теперь с тобой». */
function companionCard(scene, fam, line) {
  const g = services.game;
  const def = g.cfg.units?.[fam];
  const meta = g.cfg.familiars?.units?.[fam];
  const card = { icon: `${fam}_icon`, line, name: def?.name || fam, role: meta?.special?.name ? `Теперь с тобой • ${meta.special.name}` : 'Теперь с тобой' };
  if (fam === 'fam_hedgehog' && !g.data.squadSlots.includes(fam)) {
    card.role = 'Новый друг · в запасе';
    card.line = 'Тепло! Если понадоблюсь, зови. Найдёшь меня в Книге на странице «Отряд».';
  }
  scene.time.delayedCall(600, () => scene.registry.get('ui')?.showCompanionCard(card, 4600));
}

/** Награда взлетает над предметом: значок первой вещи и строка «+…». */
function showGain(obj, reward, color = GOLD) {
  const sc = obj.scene, txt = rewardText(reward);
  services.bus.emit(MSG.HUD_REFRESH);
  if (!txt) return;
  const y = obj.baseY - Math.min(140, (obj.sprite?.displayHeight || 80) * 0.7);
  const first = Object.keys(reward).map((k) => iconOf(sc, k)).find(Boolean);
  if (first) sc.floatIcon(obj.x, y, first, txt, color);
  else sc.floatText(obj.x, y, txt, color, UI.type.small, 1400);
}

/** Предмет на экране (иней тает только на глазах у игрока). */
function onScreen(obj, h = 0) {
  const v = obj.scene.cameras.main.worldView;
  return obj.x > v.x + 20 && obj.x < v.right - 20 && obj.baseY - h * 0.5 > v.y + 80 && obj.baseY - h * 0.5 < v.bottom - 120;
}
const canShowNow = (scene) => services.mode === 'exploration' && !services.modalOpen && !services.dialogue?.active && !scene.inTransition;

// ------------------------------------------------------------------------------------------------ база
/** Предмет участка: зона и поляна, «Взгляд», мягкий свет, смена картинки с размером прототипа. */
export class ZoneObject extends InteractiveObject {
  constructor(scene, cfg) {
    super(scene, cfg);
    this.zoneId = cfg.zoneId || null;
    this.glade = cfg.glade || null;
    this.seen = !cfg.sight;
    this.baseAlpha = 1;
    if (cfg.view) this.sprite.setOrigin(cfg.view.ox ?? 0.5, cfg.view.oy ?? 1);
    if (cfg.flat) this.sprite.setDepth(DEPTH.path + 1);
  }

  get game() { return services.game; }
  get zst() { return this.game.zoneState(this.zoneId); }
  get markerDistance() { return this.cfg.markerDist ?? 600; }
  get markerY() { return this.baseY - Math.min(this.sprite.displayHeight, 240) - 22; }

  /** Скрытое и ещё не проявленное «Взглядом». unveiled() — состояние, в котором предмет виден и так (освобождён, открыт). */
  get veiled() { return !this.seen && !this.unveiled(); }
  unveiled() { return false; }
  isAvailable() { return super.isAvailable() && !this.veiled; }

  /** «Взгляд» проявил предмет (true — он был скрыт). */
  sightReveal() {
    if (this.seen || this.removed || !this.sprite.active) return false;
    this.seen = true;
    this.applyLook(true);
    this.scene.twinkle?.(this.x, this.baseY - 30, VIOLET);
    return true;
  }

  /** Вид по состоянию хранилища. Подклассы задают картинку и свет, база — завесу «Взгляда». */
  applyLook(fade = false) { this.applyVeil(fade); }

  applyVeil(fade = false) {
    if (!this.sprite.active) return;
    if (this.veiled) {
      this.sprite.setAlpha(0);
      if (this.halo) this.halo.setVisible(false);
      return;
    }
    if (this.halo) this.halo.setVisible(!!this.haloOn && this.sprite.visible);
    if (fade) {
      this.sprite.setAlpha(0);
      this.scene.tweens.add({ targets: this.sprite, alpha: this.baseAlpha, duration: 650, ease: 'Sine.easeOut' });
    } else this.sprite.setAlpha(this.baseAlpha);
  }

  refresh() {
    if (this.removed) return;
    this.applyLook(false);
  }

  /** Картинка прототипа с её размером в мире (trim и опора — как в прототипе). */
  setTex(key, mul = 1) {
    if (!this.sprite.active || !this.scene.textures.exists(key)) return;
    if (this.sprite.texture.key !== key) this.sprite.setTexture(key);
    const v = protoView(key, mul);
    if (v) this.sprite.setDisplaySize(v.w, v.h).setOrigin(v.ox, v.oy);
    else if (this.cfg.size) this.sprite.setDisplaySize(this.cfg.size[0], this.cfg.size[1]);
    this.baseScale = { x: this.sprite.scaleX, y: this.sprite.scaleY };
  }

  /** Мягкий свет у предмета (null — погасить). */
  setHalo(color, alpha = 0.32, scale = 1) {
    this.haloOn = color != null;
    if (color == null) { if (this.halo) this.halo.setVisible(false); return; }
    const y = this.baseY - Math.min(this.sprite.displayHeight * 0.45, 120);
    if (!this.halo) {
      this.halo = this.scene.add.image(this.x, y, 'fx_glow').setBlendMode('ADD').setDepth(DEPTH.fx - 1);
      this.scene.tweens.add({ targets: this.halo, alpha: { from: alpha, to: alpha * 0.6 }, duration: 1100 + Math.random() * 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      (this.glows ||= []).push(this.halo);
    }
    this.halo.setTint(color).setScale(scale).setPosition(this.x, y).setVisible(this.sprite.visible && !this.veiled);
  }

  dropBlocker() {
    if (this.blocker) { this.blocker.destroy(); this.blocker = null; }
  }

  later(ms, fn) { this.scene.time.delayedCall(ms, () => { if (!this.removed && this.sprite.active) fn(); }); }
}

// ------------------------------------------------------------------------------------------------ травы
const LIVE = {
  frost: 'во сне под инеем — коснись, и оттает',
  ice: 'вмёрзла в лёд — растопит Огонь',
  dew: 'утром росы вдвое больше',
  ripen: 'чем дольше зреет, тем больше',
  cloud: 'растёт в облаке спор',
  sight: 'видна только во Взгляде',
};

export class ZoneNode extends ZoneObject {
  constructor(scene, cfg) {
    super(scene, cfg);
    const z = Z[cfg.zoneId];
    this.def = [...z.nodes, ...z.hidden].find((n) => n.id === cfg.id) || { id: cfg.id, herb: cfg.herb, label: cfg.label, qty: 1 };
    this.thawed = false;
    this.checkT = 1 + Math.random() * 3;
    this.wasReady = this.ready();
    this.wasGolden = this.golden();
    scene.tweens.add({ targets: this.sprite, angle: { from: -2.2, to: 2.2 }, duration: 1500 + Math.random() * 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.applyLook();
  }

  ready() { return this.game.nodeReady(this.zoneId, this.def); }
  golden() { return this.ready() && this.game.isGoldenNode(this.zoneId, this.id); }
  frosty() { return this.def.live === 'frost' && !this.thawed && !this.game.zoneAwake(this.zoneId); }
  isDone() { return !this.ready(); }

  get sightKind() { return this.isAvailable() ? 'herb' : null; }
  get label() { return this.frosty() ? 'Оттаять' : this.def.live === 'ice' ? 'Растопить' : 'Собрать'; }
  get title() {
    const live = LIVE[this.def.live];
    return `${this.golden() ? '★ ' : ''}${this.def.label}${live ? ` — ${live}` : ''}`;
  }
  get markerIcon() { return iconOf(this.scene, this.def.herb) || 'icon_hand'; }
  get markerColor() { return this.golden() ? GOLD : this.def.live === 'ice' ? COLORS.fire : HERB; }

  applyLook(fade = false) {
    if (!this.sprite.active) return;
    const ready = this.ready();
    this.sprite.setVisible(ready);
    if (this.frosty()) this.sprite.setTint(FROST);
    else if (this.def.live === 'ice') this.sprite.setTint(0xa8d8ff);
    else this.sprite.clearTint();
    this.setHalo(ready && this.golden() ? GOLD : null, 0.38, 0.9);
    this.applyVeil(fade);
  }

  /** Поляна проснулась: иней с трав сходит. */
  onAwake() { this.applyLook(); }

  update(dt) {
    if (this.removed) return;
    this.checkT -= dt;
    if (this.checkT > 0) return;
    this.checkT = 4;
    const ready = this.ready(), golden = this.golden();
    if (ready !== this.wasReady || golden !== this.wasGolden) {
      const grew = ready && !this.wasReady;
      this.wasReady = ready;
      this.wasGolden = golden;
      if (grew) { this.seen = !this.cfg.sight; this.thawed = false; }   // отросшая скрытая трава снова прячется
      this.applyLook(grew);
      if (grew && !this.veiled) this.scene.twinkle?.(this.x, this.baseY - 20, HERB);
    }
    if (golden && this.sprite.visible && !this.veiled) this.scene.twinkle?.(this.x + (Math.random() - 0.5) * 30, this.baseY - 20 - Math.random() * 30, GOLD);
  }

  interact() {
    if (!this.isAvailable()) return;
    const sc = this.scene;
    if (this.frosty()) {
      this.thawed = true;
      services.audio.play('thaw');
      sc.burst(this.x, this.baseY - 20, FROST, 12);
      sc.floatText(this.x, this.baseY - 70, 'Оттаяла!', FROST);
      this.react(FROST, 1.12);
      this.applyLook();
      return;
    }
    const { qty } = this.game.nodeYield(this.zoneId, this.def);
    if (takesSpace(this.def.herb) && !bagRoom(sc, qty)) return;
    const golden = this.golden();
    if (this.def.live === 'ice') sc.castFx(this.x, this.baseY - 24, COLORS.fire);
    const r = this.game.act('harvest_zone_node', { zoneId: this.zoneId, nodeId: this.id });
    if (!r?.ok) {
      if (r?.reason === 'need_fire') sc.toast('Трава вмёрзла в лёд — растопит Огонь.', COLORS.fire);
      this.applyLook();
      return;
    }
    services.audio.play('gather_done');
    sc.burst(this.x, this.baseY - 24, golden ? GOLD : HERB, golden ? 22 : 12);
    showGain(this, r.reward, golden ? GOLD : HERB);
    if (r.golden) {
      sc.sparkleShower?.(this.x, this.baseY - 30, GOLD);
      sc.toast('★ Золотая трава — вдвое больше! Она записана в Травник.', GOLD);
    }
    this.wasReady = false;
    this.wasGolden = false;
    sc.tweens.add({
      targets: this.sprite, scaleY: this.baseScale.y * 0.2, alpha: 0, duration: 240, ease: 'Quad.easeIn',
      onComplete: () => { if (!this.sprite.active) return; this.sprite.setScale(this.baseScale.x, this.baseScale.y); this.applyLook(); },
    });
    if (this.halo) this.halo.setVisible(false);
    services.guidance?.noteProgress?.();
  }
}

// ------------------------------------------------------------------------------------------------ сундуки и находки
export class ZoneChest extends ZoneObject {
  constructor(scene, cfg) {
    super(scene, cfg);
    this.def = Z[cfg.zoneId].chests.find((c) => c.id === cfg.id) || { id: cfg.id, reward: cfg.reward || {} };
    this.stash = !!cfg.stash;
    this.applyLook();
  }

  opened() { return !!this.zst.chests[this.id]; }
  locked() { return !!this.def.lockedBy && !this.zst.puzzles[this.def.lockedBy]; }
  isDone() { return this.opened(); }

  get sightKind() { return this.opened() ? null : 'cache'; }
  get label() { return this.locked() ? 'Заперто' : 'Открыть'; }
  get title() { return this.stash ? (this.locked() ? 'Тайник за замком' : 'Тайник') : this.locked() ? 'Сундук за загадкой' : 'Сундук'; }
  get markerIcon() { return this.locked() ? 'icon_lock' : 'icon_hand'; }
  get markerColor() { return this.locked() ? LOCKED : GOLD; }

  applyLook(fade = false) {
    const open = this.opened();
    this.setTex(this.stash ? (open ? 'world_stash_empty' : 'world_stash') : (open ? 'prop_chest_open' : 'prop_chest_closed'));
    if (this.locked()) this.sprite.setTint(0xc4c4d4); else this.sprite.clearTint();
    this.applyVeil(fade);
  }

  update(dt) {
    if (this.removed || this.opened() || this.locked() || this.veiled || !this.sprite.visible) return;
    this.twinkleT = (this.twinkleT ?? 1 + Math.random() * 2) - dt;
    if (this.twinkleT <= 0) { this.twinkleT = 2.4 + Math.random() * 2; this.scene.twinkle?.(this.x + (Math.random() - 0.5) * 36, this.baseY - 20 - Math.random() * 20, GOLD); }
  }

  interact() {
    if (this.opened() || this.busy) return;
    const sc = this.scene;
    if (this.locked()) {
      sc.toast(this.stash ? 'Тайник за замком рядом: сначала открой замок.' : 'Заперт: сначала загадка рядом.');
      sc.pulseTarget?.(this.def.lockedBy);
      services.audio.play('locked');
      this.react(LOCKED, 1.04);
      return;
    }
    if (!bagRoom(sc, spaceNeed(this.def.reward))) return;
    const r = this.game.act('open_zone_chest', { zoneId: this.zoneId, chestId: this.id });
    if (!r?.ok) { this.applyLook(); return; }
    this.applyLook();
    services.audio.play('chest');
    this.react(GOLD, 1.2);
    sc.burst(this.x, this.baseY - 20, GOLD, 24);
    sc.sparkleShower?.(this.x, this.baseY - 30, GOLD);
    sc.addFlash?.(this.x, this.baseY - 24, GOLD);
    showGain(this, r.reward, GOLD);
    services.guidance?.noteProgress?.();
  }
}

export class ZoneFind extends ZoneObject {
  constructor(scene, cfg) {
    super(scene, cfg);
    this.def = Z[cfg.zoneId].finds.find((f) => f.id === cfg.id) || { id: cfg.id, label: cfg.label, reward: cfg.reward || {} };
    if (this.taken()) { this.remove(false); return; }
    scene.tweens.add({ targets: this.sprite, y: this.sprite.y - 7, duration: 1000 + Math.random() * 300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.applyLook();
  }

  taken() { return !!this.zst.finds[this.id]; }
  locked() { return !!this.def.lockedBy && !this.zst.puzzles[this.def.lockedBy]; }
  isDone() { return this.taken(); }

  get sightKind() { return this.taken() ? null : 'cache'; }
  get label() { return this.locked() ? 'Не достать' : 'Поднять'; }
  get title() { return this.locked() ? `${this.def.label} (за загадкой)` : this.def.label; }
  get markerIcon() { return this.locked() ? 'icon_lock' : 'icon_hand'; }
  get markerColor() { return this.locked() ? LOCKED : VIOLET; }

  applyLook(fade = false) {
    if (this.removed) return;
    this.baseAlpha = this.locked() ? 0.55 : 1;
    this.setHalo(this.locked() ? null : VIOLET, 0.3, 0.7);
    this.applyVeil(fade);
  }

  interact() {
    if (this.removed) return;
    const sc = this.scene;
    if (this.locked()) { sc.toast('Не достать: сначала загадка рядом.'); sc.pulseTarget?.(this.def.lockedBy); services.audio.play('locked'); return; }
    if (!bagRoom(sc, spaceNeed(this.def.reward))) return;
    const r = this.game.act('collect_zone_find', { zoneId: this.zoneId, findId: this.id });
    if (!r?.ok) { if (this.taken()) this.remove(true); return; }
    services.audio.play('pickup');
    sc.burst(this.x, this.baseY - 20, VIOLET, 16);
    showGain(this, r.reward, VIOLET);
    sc.toast(`Находка: ${this.def.label}`, VIOLET);
    this.remove(true);
  }
}

// ------------------------------------------------------------------------------------------------ замки
const LOCK_COLOR = {
  burn_bramble: COLORS.fire, freeze_stream: COLORS.ice, push_stone: 0xd9b45a, reveal_sign: VIOLET, root_passage: HERB,
  poison_puddle: 0x8fe07a, dark_lantern: 0xffbe55, high_ledge: 0xcfd8ff, fetch_key: GOLD,
};

export class ZoneLock extends ZoneObject {
  constructor(scene, cfg) {
    super(scene, cfg);
    this.def = Z[cfg.zoneId].puzzles.find((p) => p.id === cfg.id) || { id: cfg.id, kind: cfg.puzzle, label: cfg.label, hint: cfg.hint, requires: cfg.requires || {} };
    if (this.solved()) this.solvedLook(false);
    else this.applyLook();
  }

  solved() { return !!this.zst.puzzles[this.id]; }
  info() { return this.game.lockInfo(this.def); }
  isDone() { return this.solved(); }

  get sightKind() { return this.solved() ? null : 'magic'; }
  get label() { return this.info().open ? (CH1_LOCK_VERB[this.def.kind] || 'Открыть') : this.def.label; }
  get title() { return `${this.def.label}: ${this.def.hint}`; }
  get markerIcon() {
    if (!this.info().open) return 'icon_lock';
    const sp = this.def.requires?.spell;
    return sp === 'spell_fire' ? 'icon_fire' : sp === 'spell_ice' ? 'icon_ice' : 'icon_hand';
  }
  get markerColor() { return this.info().open ? (LOCK_COLOR[this.def.kind] || GOLD) : LOCKED; }

  applyLook(fade = false) {
    if (this.removed) return;
    if (this.solved()) { this.solvedLook(false); return; }
    this.setHalo(this.info().open ? (LOCK_COLOR[this.def.kind] || GOLD) : null, 0.26, 0.9);
    this.applyVeil(fade);
  }

  /** Открытый замок: фонарь горит и ключ замёрз — остаются; терновник, камень, лаз и прочее уходят с тропы. */
  solvedLook(animate) {
    const k = this.def.kind;
    if (k === 'dark_lantern') {
      this.setTex('world_lantern_lit');
      this.setHalo(0xffbe55, 0.5, 1.1);
      if (this.halo) this.halo.setY(this.baseY - this.sprite.displayHeight * 0.85);
      return;
    }
    if (k === 'freeze_stream') {
      this.setTex('prop_frozen_spring');
      this.sprite.setDepth(DEPTH.path + 1);
      this.dropBlocker();
      this.setHalo(null);
      return;
    }
    if (!animate) { this.remove(false); return; }
    this.dropBlocker();
    this.setHalo(null);
    const sc = this.scene;
    if (k === 'burn_bramble' && sc.textures.exists('prop_bramble_burnt')) {
      this.setTex('prop_bramble_burnt');
      this.later(900, () => this.remove(true));
      return;
    }
    if (k === 'push_stone') {
      const dir = this.x < sc.player.x ? -1 : 1;
      sc.tweens.add({ targets: this.sprite, x: this.sprite.x + dir * 90, angle: dir * 25, duration: 700, ease: 'Quad.easeOut', onComplete: () => this.remove(true) });
      return;
    }
    sc.tweens.add({ targets: this.sprite, scaleX: this.baseScale.x * 1.15, scaleY: this.baseScale.y * 0.6, duration: 450, ease: 'Quad.easeIn', onComplete: () => this.remove(true) });
  }

  interact() {
    if (this.solved() || this.busy) return;
    const sc = this.scene;
    const info = this.info();
    if (!info.open) {
      catSay(info.line, 'grumpy');
      services.audio.play('locked');
      this.react(LOCKED, 1.04);
      return;
    }
    const r = this.game.act('solve_zone_puzzle', { zoneId: this.zoneId, puzzleId: this.id });
    if (!r?.ok) { this.applyLook(); return; }
    this.busy = true;
    const color = LOCK_COLOR[this.def.kind] || GOLD;
    const finish = () => {
      this.busy = false;
      services.audio.play(this.def.requires?.spell === 'spell_fire' ? 'roots_burn' : 'unlock_magic');
      sc.burst(this.x, this.baseY - 30, color, 22);
      sc.addFlash?.(this.x, this.baseY - 30, color);
      this.solvedLook(true);
      sc.onZoneLockSolved?.(this.id);
      services.guidance?.noteProgress?.();
    };
    const spell = this.def.requires?.spell;
    if (spell) {
      sc.castFx(this.x, this.baseY - 30, spell === 'spell_ice' ? COLORS.ice : COLORS.fire);
      sc.time.delayedCall(320, finish);
      return;
    }
    if (info.helper) this.helperRun(info.helper, finish);
    else finish();
  }

  /** Фамильяр-помощник прибегает к замку (любой открытый, даже не из отряда), делает своё дело и убегает. */
  helperRun(fam, done) {
    const sc = this.scene, key = `${fam}_idle`;
    if (!sc.textures.exists(key)) { done(); return; }
    const p = sc.player;
    const v = protoView(key) || { w: 90, h: 90, ox: 0.5, oy: 1 };
    const left = this.x < p.x;
    const im = sc.add.image(p.x + (left ? 30 : -30), p.y + 6, key).setOrigin(v.ox, v.oy).setDisplaySize(v.w, v.h)
      .setDepth(DEPTH.mainBase + p.y + 1).setAlpha(0).setFlipX(left);
    const name = String(this.game.cfg.units?.[fam]?.name || 'Помощник').split(' ')[0];
    sc.floatText(p.x, p.y - 160, name, 0xffe3a8, UI.type.small, 1400);
    sc.tweens.add({ targets: im, alpha: 1, duration: 180 });
    sc.tweens.add({
      targets: im, x: this.x + (left ? 52 : -52), y: this.baseY + 8, duration: 900, ease: 'Sine.easeInOut',
      onUpdate: () => im.setDepth(DEPTH.mainBase + im.y + 1),
      onComplete: () => {
        const sy = im.scaleY;
        sc.tweens.add({ targets: im, scaleY: sy * 0.88, duration: 110, yoyo: true, repeat: 2 });
        sc.time.delayedCall(420, () => {
          done();
          sc.tweens.add({ targets: im, alpha: 0, y: im.y + 30, duration: 800, delay: 450, onComplete: () => im.destroy() });
        });
      },
    });
  }
}

// ------------------------------------------------------------------------------------------------ сюжет участка
export class ZoneCocoon extends ZoneObject {
  constructor(scene, cfg) {
    super(scene, cfg);
    this.applyLook();
  }

  freed() { return this.game.hedgehogRescued; }
  isDone() { return this.freed(); }

  get label() { return 'Кокон'; }
  get title() { return this.cfg.label; }
  get markerColor() { return FROST; }

  applyLook(fade = false) {
    const waiting = this.freed() && !this.game.data.units.fam_hedgehog?.unlocked;
    this.setTex(waiting ? 'fam_hedgehog_idle' : this.freed() ? 'prop_cocoon_burrow_open' : 'prop_cocoon_burrow');
    this.setHalo(this.freed() ? null : FROST, 0.3, 1);
    this.applyVeil(fade);
  }

  interact() {
    if (this.freed()) return;
    const pot = storyConfig.brew?.potion;
    if (!pot || this.game.itemQty(pot) < 1) {
      catSay('В коконе кто-то сопит. Нити холодные, как иней, — их растопит Отвар тепла. Его варят в котле Хижины.', 'sleepy');
      this.react(FROST, 1.05);
      return;
    }
    tryMagic(this, MAGIC[this.id], FROST, () => this.free());
  }

  free() {
    const sc = this.scene;
    const r = this.game.act('free_cocoon', { zoneId: this.zoneId, familiarId: this.cfg.familiar });
    if (!r?.ok) { this.applyLook(); return; }
    services.audio.play('unlock_magic');
    sc.addFlash?.(this.x, this.baseY - 40, 0xffd38a);
    sc.burst(this.x, this.baseY - 40, 0xffd38a, 26);
    this.applyLook();
    this.react(0xffd38a, 1.12);
    sc.floatText(this.x, this.baseY - 94, 'Спорик согрелся · +' + r.xp + ' опыта', HERB, UI.type.small, 1900);
    if (r.joined) companionCard(sc, this.cfg.familiar, 'Теперь я с тобой! Видишь лаз под корнями у ручья? Я туда пролезу.');
    else {
      sc.toast('«Пока Терновница держит корни, мне не пройти. Сними её чары, и я тебя догоню!»', HERB);
    }
  }
}

export class ZoneFree extends ZoneObject {
  constructor(scene, cfg) {
    super(scene, cfg);
    this.def = Z[cfg.zoneId].story || { familiar: cfg.familiar, requires: cfg.requires || {} };
    this.applyLook();
  }

  freed() { return !!this.game.data.units?.[this.def.familiar]?.unlocked; }
  isDone() { return this.freed(); }
  unveiled() { return this.freed(); }
  spell() { return this.def.requires?.spell || null; }

  get sightKind() { return this.freed() ? null : 'magic'; }
  get label() { return 'Освободить'; }
  get title() { return this.cfg.label; }
  get markerIcon() { return this.spell() === 'spell_fire' ? 'icon_fire' : this.spell() === 'spell_ice' ? 'icon_ice' : 'icon_hand'; }
  get markerColor() { return VIOLET; }

  applyLook(fade = false) {
    const freed = this.freed();
    const tex = freed ? this.cfg.texOpen : this.cfg.tex;
    this.setTex(this.scene.textures.exists(tex) ? tex : `${this.def.familiar}_idle`);
    if (freed) this.sprite.clearTint(); else this.sprite.setTint(0xbfe6ff);
    this.setHalo(freed ? null : VIOLET, 0.3, 1.1);
    this.applyVeil(fade);
  }

  interact() {
    if (this.freed() || this.veiled) return;
    const GL = storyConfig.gladeLines?.[this.glade] || {};
    const sp = this.spell();
    if (sp && !this.game.data.unlockedSpells.includes(sp)) { catSay(GL.freeHint || 'Пока не выйдет.', 'grumpy'); this.react(LOCKED, 1.04); return; }
    tryMagic(this, MAGIC[this.id], VIOLET, () => this.free());
  }

  free() {
    const sc = this.scene;
    const r = this.game.act('free_zone_familiar', { zoneId: this.zoneId });
    if (!r?.ok) { this.applyLook(); return; }
    const sp = this.spell();
    if (sp) sc.castFx(this.x, this.baseY - 40, sp === 'spell_ice' ? COLORS.ice : COLORS.fire);
    services.audio.play('unlock_magic');
    sc.time.delayedCall(260, () => {
      sc.addFlash?.(this.x, this.baseY - 50, VIOLET);
      sc.burst(this.x, this.baseY - 50, VIOLET, 28);
      this.applyLook();
      this.react(VIOLET, 1.1);
    });
    const GL = storyConfig.gladeLines?.[this.glade] || {};
    companionCard(sc, this.def.familiar, GL.free?.text || 'Наконец-то! Теперь я с тобой.');
  }
}

/** Сердце поляны: спит, пока жив страж; потом — ритуал пробуждения. */
export class ZoneHeart extends ZoneObject {
  constructor(scene, cfg) {
    super(scene, cfg);
    this.applyLook();
  }

  awake() { return (this.game.data.worldState.awakenedGlades || []).includes(this.glade); }
  guardDown() { return (this.game.data.worldState.masteredGlades || []).includes(this.glade); }
  isDone() { return false; }

  /** Этап 10: у пробуждённого Сердца — глубина сна (с седьмой ступени лестницы). */
  depthReady() { return this.awake() && !!this.game.depthOpen?.(this.glade); }
  choicePending() { return this.glade === 'glade_4' && this.guardDown() && !this.game.data.worldState.chapterChoice; }
  get label() { return this.choicePending() ? 'Тень у колеса' : this.depthReady() ? 'Глубина сна' : this.awake() ? 'Сердце' : this.guardDown() ? 'Пробудить' : 'Сердце спит'; }
  get title() { return this.cfg.label; }
  get markerIcon() { return this.scene.textures.exists('icon_elem_moon') ? 'icon_elem_moon' : 'icon_hand'; }
  get markerColor() { return this.awake() ? HEART_GOLD : this.guardDown() ? 0xffbe55 : 0x9fc8ff; }
  get markerY() { return this.baseY - Math.min(this.sprite.displayHeight * 0.7, 300) - 22; }
  get markerDistance() { return 700; }

  applyLook(fade = false) {
    const base = this.cfg.texBase || 'prop_heart_oak';
    const key = `${base}_${this.awake() ? 'awake' : 'sleep'}`;
    this.setTex(this.scene.textures.exists(key) ? key : `prop_heart_oak_${this.awake() ? 'awake' : 'sleep'}`);
    this.setHalo(this.markerColor, this.awake() ? 0.42 : 0.28, 2.4);
    this.applyVeil(fade);
  }

  update(dt, player) {
    if (this.removed || !this.sprite.visible) return;
    // Ствол и ветви на фоне не должны полностью прятать мага.
    if (this.glade === 'glade_1' && player) {
      const dy = this.baseY - player.y;
      const behind = dy > 0 && dy < this.sprite.displayHeight - 22 && Math.abs(player.x - this.x) < this.sprite.displayWidth * .42;
      const alpha = behind ? .47 : 1;
      if (this.sprite.alpha !== alpha) this.sprite.setAlpha(this.sprite.alpha + (alpha - this.sprite.alpha) * Math.min(1, dt * 13));
    }
    this.moteT = (this.moteT ?? 1) - dt;
    if (this.moteT > 0) return;
    const awake = this.awake();
    if (!awake && !this.guardDown()) { this.moteT = 2.5; return; }
    this.moteT = awake ? 0.5 + Math.random() * 0.6 : 1.1;
    const h = Math.min(this.sprite.displayHeight, 420);
    this.scene.twinkle?.(this.x + (Math.random() - 0.5) * this.sprite.displayWidth * 0.6, this.baseY - h * (0.3 + Math.random() * 0.6), awake ? HEART_GOLD : 0xffbe55);
  }

  interact() {
    const sc = this.scene;
    if (this.choicePending()) { this.millChoice(); return; }
    if (this.depthReady()) {
      this.react(0x9a7bff, 1.04);
      services.audio.play('modal_open');
      this.scene.registry.get('ui')?.openModal('depth', { gladeId: this.glade });
      return;
    }
    if (this.awake()) { catSay('Сердце бьётся. Слышишь? Это светлячки так храпят.', 'laugh'); this.react(HEART_GOLD, 1.03); return; }
    if (!this.guardDown()) { catSay(`Сердце спит. Его держит страж этой поляны — ${guardOf(this.glade)?.label || 'страж'}.`, 'grumpy'); this.react(0x9fc8ff, 1.03); return; }
    // этап 11: к Сердцу Грибной тропы — только когда Телекинез поднял камень с корней
    if (this.glade === 'glade_2' && !this.game.storyFlag('g2_stone_lifted')) {
      catSay(SLAB_LINES.heartStone, 'grumpy');
      this.react(0x9fc8ff, 1.03);
      sc.time.delayedCall(500, () => sc.pulseTarget?.('g2c_stone'));
      return;
    }
    tryMagic(this, HEARTS[this.glade], HEART_GOLD, () => this.ritual());
  }

  /**
   * Финал Мельницы (этап 11): Жадный Мельник — это Гордей, в котором сидел кошмар жадности. После боя Гордей приходит
   * в себя, а кошмар сжимается у колеса серой мучной тенью. Развеять его — монеты и рунная пыль сразу; взять слово —
   * ночной цвет в сборе мельницы каждый день.
   */
  millChoice() {
    if (!this.choicePending()) return;
    const exile = this.game.cfg.worldAndEnergy.glades.find(g => g.id === this.glade).moralChoice.exile;
    const choose = (choice) => {
      const r = this.game.act('mill_moral_choice', { choice });
      if (!r?.ok) return;
      this.scene.toast(choice === 'exile' ? 'Тень развеялась. В золе у колеса — монеты и рунная пыль.' : 'Тень дала слово: ночной цвет у мельницы — для тебя, каждый день.', COLORS.gold);
      // Не крутим колесо за игрока: после выбора он может уйти и вернуться.
      this.react(HEART_GOLD, 1.06);
    };
    this.scene.dialog({
      title: 'Дух мельницы', color: HEART_GOLD,
      text: 'Тень выползает из рукава Гордея. «Я могу растить ночной цвет. Только не гони меня».\n\n'
        + `Развеять: ${exile.coins} монет, ${exile.sapphires} сапфиров и 12 рунной пыли сейчас.\n`
        + 'Взять слово: ночной цвет при каждом сборе трав на мельнице.\n\nРешение останется в силе.',
      vertical: true,
      buttons: [
        { label: 'Развеять тень', onClick: () => choose('exile') },
        { label: 'Взять с неё слово', onClick: () => choose('pact') },
        { label: 'Подумать', cancel: true },
      ],
    });
  }

  /** Ритуал: Сердце оживает, золотая волна идёт по поляне, иней тает, фонарь загорается. */
  ritual() {
    const sc = this.scene;
    const r = this.game.act('awaken_glade', { gladeId: this.glade });
    if (!r?.ok) { this.applyLook(); return; }
    services.audio.play('victory');
    sc.cameras.main.flash(520, 255, 230, 160);
    const ghost = sc.add.image(this.sprite.x, this.sprite.y, this.sprite.texture.key).setOrigin(this.sprite.originX, this.sprite.originY)
      .setDisplaySize(this.sprite.displayWidth, this.sprite.displayHeight).setDepth(this.sprite.depth + 0.5);
    this.applyLook();
    sc.tweens.add({ targets: ghost, alpha: 0, duration: 1300, ease: 'Sine.easeIn', onComplete: () => ghost.destroy() });
    const wave = sc.add.image(this.x, this.baseY - 10, 'fx_ring').setTint(HEART_GOLD).setBlendMode('ADD').setDepth(DEPTH.fx).setDisplaySize(120, 48).setAlpha(0.95);
    sc.tweens.add({ targets: wave, displayWidth: 2600, displayHeight: 1040, alpha: 0, duration: 1800, ease: 'Cubic.easeOut', onComplete: () => wave.destroy() });
    const h = Math.min(this.sprite.displayHeight, 420);
    sc.burst(this.x, this.baseY - h * 0.5, HEART_GOLD, 40);
    sc.sparkleShower?.(this.x, this.baseY - h * 0.6, HEART_GOLD);
    sc.onGladeAwake?.(this.glade, this);
    sc.time.delayedCall(1400, () => {
      // Наблюдение остаётся в журнале, даже если игрок уже ушёл с поляны.
      if (canShowNow(sc) && onScreen(this)) catSay(HEARTS[this.glade].echo, 'proud');
    });
  }
}

/** Тайник с возвратом: горячий ключ (Лёд), облако спор (Вихрь), звёздная дверь (Астрал), погреб Ковена (ключ). */
export class ZoneBarrier extends ZoneObject {
  constructor(scene, cfg) {
    super(scene, cfg);
    this.applyLook();
  }

  opened() { return !!this.game.data.worldState.openedSecrets?.[this.glade]; }
  can() {
    const req = this.cfg.requires || {};
    if (req.spell) return this.game.data.unlockedSpells.includes(req.spell);
    if (req.item) return this.game.itemQty(req.item) > 0;
    return true;
  }
  spellName() { const sp = this.cfg.requires?.spell; return sp ? this.game.cfg.spells?.[sp]?.name || null : null; }
  isDone() { return this.opened(); }
  unveiled() { return this.opened(); }

  get sightKind() { return this.opened() ? null : 'magic'; }
  get label() {
    if (!this.can()) return this.cfg.legacy ? 'Горячий ключ' : this.cfg.label;
    return this.cfg.legacy ? 'Заморозить' : this.spellName() || 'Открыть';
  }
  get title() { return this.cfg.legacy ? (this.can() ? 'Горячий ключ: за ним что-то блестит' : 'Горячий ключ — нужен Лёд') : `${this.cfg.label}: ${this.cfg.hint}`; }
  get markerIcon() {
    if (!this.can()) return 'icon_lock';
    const sp = this.cfg.requires?.spell;
    return sp === 'spell_ice' ? 'icon_ice' : sp === 'spell_whirlwind' ? 'icon_whirlwind' : sp === 'spell_astral' ? 'icon_seal' : 'icon_hand';
  }
  get markerColor() { return this.can() ? SECRET : LOCKED; }

  chest() { return this.scene.objects?.find((o) => o.cfg?.kind === 'zone_secret_chest' && o.cfg.barrier === this.id) || null; }

  applyLook(fade = false) {
    const opened = this.opened();
    this.setTex(opened ? this.cfg.texOpen : this.cfg.tex);
    if (opened && this.cfg.legacy) this.sprite.setDepth(DEPTH.path + 1);
    this.setHalo(opened ? null : SECRET, 0.26, 1);
    this.applyVeil(fade);
  }

  interact() {
    if (this.opened()) return;
    if (!this.can()) {
      catSay(this.cfg.legacy ? 'Горячий ключ. За ним что-то блестит. Вернёмся, когда будет Лёд.' : `${this.cfg.label}. ${this.cfg.hint}. Новые силы дают стражи полян.`, 'grumpy');
      services.audio.play('locked');
      this.react(LOCKED, 1.04);
      return;
    }
    tryMagic(this, MAGIC[this.id], SECRET, () => this.openSecret());
  }

  openSecret() {
    if (this.opened() || !this.can()) return;
    const sc = this.scene;
    const sp = this.cfg.requires?.spell;
    const color = sp === 'spell_whirlwind' ? COLORS.whirlwind : sp === 'spell_astral' ? COLORS.seal : sp ? COLORS.ice : GOLD;
    if (sp) sc.castFx(this.x, this.baseY - 30, color);
    const r = this.game.act('open_secret', { gladeId: this.glade });
    if (!r?.ok) { this.applyLook(); return; }
    services.audio.play('unlock_magic');
    sc.time.delayedCall(300, () => {
      sc.burst(this.x, this.baseY - 30, color, 26);
      this.applyLook();
      const ch = this.chest();
      ch?.applyLook();
      if (ch) { sc.sparkleShower?.(ch.x, ch.baseY - 30, GOLD); services.audio.play('chest'); }
      showGain(ch || this, r.rewards, GOLD);
      if (r.rewards?.amulet) sc.toast('В тайнике — амулет! Он в Книге, на странице отряда.', GOLD);
    });
  }
}

/** Сундук за тайником с возвратом — открывается вместе с ним (сам по себе не трогается). */
export class ZoneSecretChest extends ZoneObject {
  constructor(scene, cfg) {
    super(scene, cfg);
    this.applyLook();
  }
  opened() { return !!this.game.data.worldState.openedSecrets?.[this.glade]; }
  isAvailable() { return false; }
  applyLook(fade = false) {
    this.setTex(this.opened() ? 'prop_chest_open' : 'prop_chest_closed');
    this.applyVeil(fade);
  }
  update(dt) {
    if (this.removed || this.opened() || !this.sprite.visible) return;
    this.twinkleT = (this.twinkleT ?? 2 + Math.random() * 2) - dt;
    if (this.twinkleT <= 0) { this.twinkleT = 3 + Math.random() * 2; this.scene.twinkle?.(this.x + (Math.random() - 0.5) * 30, this.baseY - 24, GOLD); }
  }
}

/** Улика дела: видна во «Взгляде»; найденная остаётся на месте бледным следом. */
export class ZoneClue extends ZoneObject {
  constructor(scene, cfg) {
    super(scene, cfg);
    this.applyLook();
  }

  found() { return (this.game.data.story?.clues || []).includes(this.cfg.clue); }
  isDone() { return this.found(); }
  unveiled() { return this.found(); }

  get sightKind() { return this.found() ? null : 'clue'; }
  // Первый след подсказывает действие тем же глазом, что и кнопка Взгляда.
  // Нажатие на него проявляет улику, но не подбирает её автоматически.
  get study() { return this.glade === 'glade_1' && this.veiled; }
  isAvailable() { return this.study ? !this.removed && !this.busy && this.requirementsMet() : super.isAvailable(); }
  get markerIcon() { return this.study ? 'icon_sight_sense' : 'icon_hand'; }
  get markerY() { return this.study ? this.baseY - 26 : super.markerY; }
  get label() { return this.study ? 'Взгляд' : 'Улика'; }
  get title() { return this.cfg.label; }
  get markerColor() { return VIOLET; }

  applyLook(fade = false) {
    this.baseAlpha = this.found() ? 0.55 : 1;
    this.setHalo(this.found() ? null : VIOLET, 0.3, 0.8);
    this.applyVeil(fade);
  }

  interact() {
    if (this.study) {
      const wait = Math.ceil(((this.scene.sightReadyAt || 0) - this.scene.time.now) / 1000);
      if (wait > 0) this.scene.toast('Взгляд восстановится через ' + wait + ' с.');
      else this.scene.castSight();
      return;
    }
    if (this.found() || this.veiled) return;
    const sc = this.scene;
    const r = this.game.act('collect_clue', { clueId: this.cfg.clue });
    if (r?.ok) {
      services.audio.play('quest_update');
      sc.burst(this.x, this.baseY - 16, VIOLET, 20);
      sc.floatText(this.x, this.baseY - 60, `Улика ${r.count} из ${r.total}${r.xp ? ' · +' + r.xp + ' опыта' : ''}`, VIOLET, UI.type.small, 1500);
      sc.toast(EVIDENCE[this.cfg.clue] || this.cfg.label, VIOLET);
      if (this.cfg.clue === 'clue_seal_stone' && services.settings?.get('hints') !== false) {
        const bush = sc.enemies.find(e => e.id === BUD_BUSH && !e.defeated);
        if (bush && !this.game.hasIgnition && !this.game.storyFlag('budLesson')) {
          // Свет проходит по нити от отпечатка к живой ветке. Сражение только по нажатию.
          for (let n = 1; n <= 12; n++) sc.time.delayedCall(n * 80, () => {
            if (bush.defeated || sc.inTransition) return;
            const t = n / 12;
            sc.twinkle(this.x + (bush.x - this.x) * t, this.baseY + (bush.y - this.baseY) * t - 40 * Math.sin(Math.PI * t), HERB);
            if (n === 12) sc.burst(bush.x, bush.y - 36, HERB, 15);
          });
        } else if (!this.game.hedgehogRescued) {
          const nest = sc.objects.find(o => o.id === 'g1a_cocoon');
          if (nest) sc.floatText(nest.x, nest.baseY - 94, 'Апчхи!', FROST, UI.type.small, 2800);
        }
      }
      this.applyLook();
      return;
    }
    if (r?.reason === 'order') {
      catSay('Странный след. Запомни это место — когда в деревне попросят помочь, он пригодится.', 'proud');
      this.react(VIOLET, 1.04);
      return;
    }
    this.applyLook();
  }
}

// ------------------------------------------------------------------------------------------------ события визита
const EVENT_LOOK = {
  mandrake: { tex: 'npc_mandrake', title: 'Мандрагора-бегунья', label: 'Поймать', color: 0xd7b48a },
  golden_herb: { tex: 'node_lunar_herb', title: '★ Золотая трава', label: 'Сорвать', color: GOLD },
  lost_familiar: { tex: null, title: 'Заблудший фамильяр', label: 'Позвать', color: 0x8ff0a4 },
};

export class ZoneEventObject extends ZoneObject {
  constructor(scene, cfg) {
    super(scene, cfg);
    this.ev = cfg.event;
    this.look = EVENT_LOOK[this.ev.kind] || EVENT_LOOK.golden_herb;
    this.stopped = false;
    this.setHalo(this.look.color, 0.36, 0.9);
    scene.tweens.add({ targets: this.sprite, y: this.sprite.y - 6, duration: 700 + Math.random() * 300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    scene.burst(this.x, this.baseY - 20, this.look.color, 10);
  }

  get sightKind() { return this.ev.kind === 'lost_familiar' ? null : 'herb'; }
  get label() { return this.ev.kind === 'mandrake' && !this.stopped ? 'Поймать' : this.look.label; }
  get title() { return this.look.title; }
  get markerColor() { return this.look.color; }

  /** «Взгляд» останавливает мандрагору. */
  sightReveal() {
    if (this.ev.kind !== 'mandrake' || this.stopped || this.removed) return false;
    this.stopped = true;
    this.sprite.setTint(0xe8d8ff);
    this.scene.floatText(this.x, this.baseY - 70, 'Замерла!', VIOLET);
    return true;
  }

  interact() {
    if (this.removed || this.busy) return;
    const sc = this.scene;
    if (this.ev.kind === 'mandrake' && !this.stopped) {
      sc.toast('Убежала! Взгляд её остановит.');
      services.audio.play('locked');
      this.runAway();
      return;
    }
    const r = this.game.act('claim_zone_event', { zoneId: this.zoneId, event: this.ev });
    if (!r?.ok) { this.remove(true); return; }
    services.audio.play('pickup');
    sc.burst(this.x, this.baseY - 20, this.look.color, 18);
    const rw = { ...r.reward };
    const shards = Object.keys(rw).find((k) => k.endsWith('_shards'));
    if (shards) {
      const fam = shards.replace(/_shards$/, '');
      sc.floatText(this.x, this.baseY - 80, `+${rw[shards]} осколка: ${String(this.game.cfg.units?.[fam]?.name || fam).split(' ')[0]}`, this.look.color, UI.type.small, 1500);
      delete rw[shards];
    }
    showGain(this, rw, this.look.color);
    this.remove(true);
  }

  /** Мандрагора отбегает к другой точке тропы. */
  runAway() {
    const sc = this.scene, to = sc.zoneEventSpot?.(this.zoneId, this.ev.seed + Math.floor(Math.random() * 97)) || { x: this.x + 160, y: this.baseY - 90 };
    this.busy = true;
    if (this.blocker) this.dropBlocker();
    const objs = [this.sprite, this.halo].filter(Boolean);
    sc.tweens.killTweensOf(this.sprite);
    sc.tweens.add({
      targets: objs, x: to.x, duration: 520, ease: 'Quad.easeOut',
      onUpdate: () => this.sprite.setDepth(DEPTH.mainBase + this.sprite.y),
    });
    sc.tweens.add({
      targets: this.sprite, y: to.y, duration: 520, ease: 'Quad.easeOut',
      onComplete: () => {
        this.baseY = to.y;
        this.cfg.x = to.x;
        this.cfg.y = to.y;
        this.busy = false;
        if (this.halo) this.halo.setPosition(to.x, to.y - Math.min(this.sprite.displayHeight * 0.45, 120));
        sc.tweens.add({ targets: this.sprite, y: this.sprite.y - 6, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      },
    });
  }
}

// ------------------------------------------------------------------------------------------------ ворота, фонари, жители
/** Стена инея на тропе к поляне: тает на глазах, когда пробуждена предыдущая поляна. */
export class FrostGate extends InteractiveObject {
  constructor(scene, cfg) {
    super(scene, cfg);
    const v = cfg.view;
    if (v) {
      const w = (cfg.w || 240) + 50, k = w / Math.max(1, v.visW);
      this.sprite.setOrigin(v.ox, v.oy).setDisplaySize(v.w * k, v.h * Math.min(k, 1.25));
      this.baseScale = { x: this.sprite.scaleX, y: this.sprite.scaleY };
    }
    this.melting = false;
    if (this.saved.state === 'melted') { this.remove(false); return; }
    if (this.open()) this.dropBlocker();
    this.mistT = Math.random();
  }

  get game() { return services.game; }
  open() { return frostOpen(this.game, this.cfg.glade); }
  isDone() { return this.saved.state === 'melted'; }
  isAvailable() { return !this.removed && !this.melting && !this.open(); }

  get label() { return 'Стена инея'; }
  get title() { return this.cfg.hint; }
  get markerIcon() { return 'icon_ice'; }
  get markerColor() { return FROST; }

  interact() {
    services.audio.play('locked');
    this.react(FROST, 1.03);
    catSay(this.cfg.hint, 'grumpy');
  }

  dropBlocker() { if (this.blocker) { this.blocker.destroy(); this.blocker = null; } }

  update(dt) {
    if (this.removed || this.melting) return;
    this.mistT -= dt;
    if (this.mistT <= 0) {
      this.mistT = 0.5 + Math.random() * 0.6;
      this.scene.twinkle?.(this.x + (Math.random() - 0.5) * (this.cfg.w || 240), this.baseY - 20 - Math.random() * this.sprite.displayHeight * 0.7, FROST);
    }
    if (!this.open()) return;
    this.dropBlocker();
    if (onScreen(this, this.sprite.displayHeight) && canShowNow(this.scene)) this.melt();
  }

  /** Иней сходит: вспышка, искры, стена оседает и тает. */
  melt() {
    if (this.melting) return;
    this.melting = true;
    const sc = this.scene;
    const cy = this.baseY - this.sprite.displayHeight * 0.45;
    services.audio.play('thaw');
    sc.addFlash?.(this.x, cy, FROST);
    sc.burst(this.x, cy, FROST, 30);
    sc.tweens.add({ targets: this.sprite, alpha: 0, scaleY: this.baseScale.y * 0.35, duration: 1300, ease: 'Sine.easeIn' });
    this.persist({ state: 'melted' });
    sc.time.delayedCall(1350, () => {
      this.remove(false);
      catSay(`Иней сошёл с тропы: ${gladeTitle(this.cfg.glade)} ждёт.`, 'proud');
      services.guidance?.noteProgress?.();
    });
  }
}

/** Фонарь у Сердца поляны: горит, когда поляна пробуждена; открывает карту края (перенос между фонарями). */
export class GladeLantern extends InteractiveObject {
  constructor(scene, cfg) {
    super(scene, cfg);
    this.applyLook();
  }

  get game() { return services.game; }
  lit() { return (this.game.data.worldState.awakenedGlades || []).includes(this.cfg.glade); }

  get label() { return this.lit() ? 'Карта края' : 'Фонарь'; }
  get title() { return this.lit() ? `Фонарь: ${gladeTitle(this.cfg.glade)}` : 'Фонарь погас'; }
  get markerIcon() { return this.lit() ? 'icon_map' : 'icon_hand'; }
  get markerColor() { return this.lit() ? GOLD : 0x8899aa; }
  get markerDistance() { return 420; }

  applyLook() {
    const key = this.lit() ? 'world_lantern_lit' : 'world_lantern_dark';
    if (this.scene.textures.exists(key) && this.sprite.texture.key !== key) {
      this.sprite.setTexture(key);
      const v = protoView(key);
      if (v) this.sprite.setDisplaySize(v.w, v.h).setOrigin(v.ox, v.oy);
      this.baseScale = { x: this.sprite.scaleX, y: this.sprite.scaleY };
    }
    if (this.lit() && !this.flame) this.flame = this.scene.addGlow(this.x, this.baseY - this.sprite.displayHeight * 0.85, 0xffbe55, 0.5, this, 1.1);
    if (this.flame) this.flame.setVisible(this.lit());
  }

  refresh() { if (!this.removed) this.applyLook(); }

  /** Поляна проснулась — фонарь загорается. */
  onAwake() {
    this.applyLook();
    this.scene.addFlash?.(this.x, this.baseY - this.sprite.displayHeight * 0.85, 0xffbe55);
    this.scene.sparkleShower?.(this.x, this.baseY - this.sprite.displayHeight * 0.85, 0xffbe55);
  }

  interact(ability = null) {
    if (ability) return;
    if (!this.lit()) { catSay('Фонарь погас вместе с поляной. Он загорится, когда проснётся её Сердце.', 'sleepy'); return; }
    this.react(GOLD, 1.06);
    services.audio.play('modal_open');
    services.bus.emit(MSG.OPEN_MAP, { exit: this.id, region: true });   // карта края: перенестись на другую поляну, в деревню, домой
  }
}

/** Житель Светлого Брода: короткие строки над головой (дела и Лавка — этапы 8, 9 и 11). */
/** Фрол у лавки (этап 9): одна строка на касание, окно Лавки — сразу. */
const FROL_HELLO = ['Лодка пришла! Смотри полку.', 'Что на полке — то и бери. Завтра будет другое.', 'Ясна у меня всегда брала мёд. Тебе — тоже лучшее с лодки.'];

export class Villager extends InteractiveObject {
  constructor(scene, cfg) {
    super(scene, cfg);
    this.line = 0;
    this.home = { x: cfg.x, y: cfg.y };
    this.nameText = scene.add.text(cfg.x, cfg.y - this.sprite.displayHeight - 6, cfg.name, {
      fontFamily: UI.font, fontSize: '20px', color: '#ffe9b0', stroke: '#000', strokeThickness: 4,
    }).setOrigin(0.5, 1).setDepth(DEPTH.markers - 3);
    const sy = this.sprite.scaleY;
    scene.tweens.add({ targets: this.sprite, scaleY: sy * 1.025, duration: 1100 + Math.random() * 400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.walkT = 2 + Math.random() * 3;
    this.target = null;
  }

  /** Этап 9: лодка Фрола доплыла (лестница открытий) — касание открывает Лавку. */
  get shopOpen() { return this.cfg.who === 'frol' && !!services.game?.ladderOpen?.('frol'); }
  /** Этап 11: дело жителя (Агафья, Савва, Гордей): open — расскажет о беде, close — можно отдать зелье дела. */
  get caseState() { return caseTalk(services.game, this.cfg.who); }
  get label() {
    const cs = this.caseState;
    if (cs === 'open') return 'Выслушать';
    if (cs === 'close') return 'Отдать зелье';
    return this.shopOpen ? (services.game.ladderFree('frol') ? 'Лавка · даром' : 'Лавка') : 'Поговорить';
  }
  get title() { return this.shopOpen ? 'Лавка Фрола' : this.cfg.name; }
  get markerIcon() { return 'icon_talk'; }
  get markerColor() { const cs = this.caseState; return cs === 'open' || cs === 'close' ? 0xffd36e : 0xe8c56a; }
  get x() { return this.sprite.x; }
  get y() { return this.sprite.y; }
  get markerY() { return this.sprite.y - this.sprite.displayHeight - 40; }

  interact() {
    if (this.caseState && this.scene.glades?.villagerTalk(this)) return;   // этап 11: дела 2–4 у жителей
    if (this.shopOpen) {
      if (services.modalOpen) return;
      this.sprite.setFlipX(this.scene.player.x < this.sprite.x);
      services.audio.play('talk_blip');
      this.say(FROL_HELLO[this.line++ % FROL_HELLO.length]);
      this.scene.registry.get('ui')?.openModal('frol');
      return;
    }
    const lines = this.cfg.lines || [];
    if (!lines.length) return;
    const oven = services.game?.data?.casesCompleted?.includes(storyConfig.case.id);
    const text = this.cfg.who === 'tikhon' && oven ? 'Только из печи! Отломи горбушку, пока хрустит.' : lines[this.line++ % lines.length];
    this.sprite.setFlipX(this.scene.player.x < this.sprite.x);
    services.audio.play('talk_blip');
    this.say(text);
  }

  /** Облачко над жителем. */
  say(text) {
    const sc = this.scene;
    this.bubble?.destroy();
    const t = sc.add.text(0, 0, text, { fontFamily: UI.font, fontSize: UI.type.body, color: '#2a1d12', align: 'center', wordWrap: { width: 330 }, lineSpacing: 3 }).setOrigin(0.5);
    const w = Math.max(120, t.width + 36), h = t.height + 22;
    const bg = sc.add.graphics().fillStyle(0xfff4dc, 0.96).fillRoundedRect(-w / 2, -h / 2, w, h, 14).lineStyle(2, 0xc9a46a, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, 14);
    const tail = sc.add.graphics().fillStyle(0xfff4dc, 0.96).fillTriangle(-9, h / 2 - 1, 9, h / 2 - 1, 0, h / 2 + 12);
    this.bubble = sc.add.container(0, 0, [bg, tail, t]).setDepth(DEPTH.markers + 4).setAlpha(0);
    this.bubbleH = h;
    sc.tweens.add({ targets: this.bubble, alpha: 1, duration: 160 });
    this.bubbleUntil = sc.time.now + 2600 + text.length * 35;
    this.placeBubble();
  }

  placeBubble() {
    if (!this.bubble) return;
    this.bubble.setPosition(this.sprite.x, this.sprite.y - this.sprite.displayHeight - 30 - this.bubbleH / 2);
    if (this.scene.time.now > this.bubbleUntil) {
      const b = this.bubble;
      this.bubble = null;
      this.scene.tweens.add({ targets: b, alpha: 0, duration: 240, onComplete: () => b.destroy() });
    }
  }

  update(dt, player) {
    if (this.removed) return;
    if (this.cfg.walk && !this.bubble && player && Math.hypot(player.x - this.sprite.x, player.y - this.sprite.y) > 140) this.walk(dt);
    this.nameText.setPosition(this.sprite.x, this.sprite.y - this.sprite.displayHeight - 6);
    this.placeBubble();
    this.syncBang(dt);
  }

  /** Этап 11: золотой «!» над жителем, у которого дело (рассказать о беде или принять зелье) — видно издалека. */
  syncBang(dt) {
    this.bangT = (this.bangT ?? 0) - dt;
    if (this.bangT <= 0) { this.bangT = 0.5; this.bangOn = ['open', 'close'].includes(this.caseState); }
    if (this.bangOn && !this.bang) {
      this.bang = this.scene.add.text(0, 0, '!', { fontFamily: UI.font, fontSize: '58px', color: '#ffd36e', fontStyle: 'bold', stroke: '#3a2410', strokeThickness: 9 })
        .setOrigin(0.5, 1).setDepth(DEPTH.markers + 2);
    } else if (!this.bangOn && this.bang) { this.bang.destroy(); this.bang = null; }
    // над круглой кнопкой «Выслушать» (markerY), чтобы не прятаться за ней
    if (this.bang) this.bang.setPosition(this.sprite.x, this.markerY - 34 - Math.abs(Math.sin(this.scene.time.now / 260)) * 12)
      .setVisible(this.sprite.visible && !this.bubble);
  }

  /** Митя бегает по площади. */
  walk(dt) {
    if (!this.target) {
      this.walkT -= dt;
      if (this.walkT > 0) return;
      const a = Math.random() * Math.PI * 2, r = 60 + Math.random() * 110;
      this.target = { x: this.home.x + Math.cos(a) * r, y: this.home.y + Math.sin(a) * r * 0.5 };
      return;
    }
    const dx = this.target.x - this.sprite.x, dy = this.target.y - this.sprite.y, d = Math.hypot(dx, dy), step = 60 * dt;
    if (d <= step) { this.target = null; this.walkT = 1.5 + Math.random() * 3; return; }
    this.sprite.setPosition(this.sprite.x + (dx / d) * step, this.sprite.y + (dy / d) * step).setFlipX(dx < 0).setDepth(DEPTH.mainBase + this.sprite.y);
    this.baseY = this.sprite.y;
  }

  remove(animate = true) {
    this.nameText?.destroy();
    this.bubble?.destroy();
    this.bang?.destroy();
    super.remove(animate);
  }
}
