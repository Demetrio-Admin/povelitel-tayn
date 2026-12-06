/**
 * src/next/objects/DailyObjects.js — места каждого дня во дворе Хижины (новая версия, этап 9; config/ladder.js).
 *
 * role: hunt (тропа Охоты у Горана — окно «Охота»), garden (огород у забора — грядки растут на глазах),
 * board (доска просьб — Книга → «Задания»), karavai (каравай Тихона на крыльце, раз в день), dream_cache (сонный
 * тайник дня на поляне из утреннего сна). Предмет виден, только когда его открыла лестница открытий (одно новое за раз);
 * появляется на глазах — с искрами. Всё меняется действиями хранилища (gameState.act).
 */
import { COLORS, DEPTH } from '../config/game.config.js';
import { MSG } from '../state/EventBus.js';
import { services } from '../services.js';
import { InteractiveObject } from './InteractiveObject.js';
import { protoPoint } from '../config/chapter1.plan.js';
import { itemName } from '../dom/daily/dailyUi.js';

const ROLE = {
  hunt: { label: 'Охота', icons: ['icon_fight', 'icon_hand'], color: 0xe8b04a, rung: 'hunt' },
  garden: { label: 'Огород', icons: ['icon_res_lunar_herb', 'icon_gather', 'icon_hand'], color: 0x8fe39a, rung: 'garden' },
  board: { label: 'Просьбы', icons: ['icon_journal', 'icon_talk', 'icon_hand'], color: 0xe8c56a, rung: 'requests' },
  karavai: { label: 'Взять', icons: ['icon_gather', 'icon_hand'], color: 0xffcf7a },
  dream_cache: { label: 'Открыть', icons: ['icon_elem_moon', 'icon_hand'], color: 0xb59cff },
};

/** Растение на грядке: картинка травы (если есть) или её значок. */
const HERB_TEX = (sc, herb) => [`node_${herb}`, `icon_res_${herb}`].find((k) => sc.textures.exists(k)) || null;

/** «+60 монет · +15 лунной силы · Медовый пряник ×1». */
export function rewardLine(reward = {}) {
  return Object.entries(reward).map(([k, v]) => (k === 'coins' ? `+${v} монет` : k === 'sapphires' ? `+${v} сапфиров` : k === 'moonEnergy' ? `+${v} лунной силы` : `${itemName(k)} ×${v}`)).join(' · ');
}

export class DailyObject extends InteractiveObject {
  constructor(scene, cfg) {
    super(scene, cfg);
    this.role = cfg.role;
    this.def = ROLE[this.role] || ROLE.hunt;
    this.sprouts = [];
    this.sparkT = 0.5 + Math.random();
    this.checkT = 1;
    this.sproutKey = '';
    if (this.role === 'dream_cache') this.placeCache();
    this.shownNow = this.shown();
    this.refresh();
  }

  get game() { return services.game; }
  get markerIcon() { return this.def.icons.find((k) => this.scene.textures.exists(k)) || 'icon_hand'; }
  get markerColor() { return this.def.color; }
  get label() {
    const g = this.game;
    if (this.role === 'garden' && g?.gardenBeds().some((b) => b.ripe)) return 'Собрать';
    if (this.role === 'hunt' && g?.ladderFree('hunt')) return 'Охота даром';
    return this.def.label;
  }
  get title() {
    if (this.role === 'dream_cache') return this.game?.dreamCache?.label || this.cfg.hint;
    return this.cfg.hint || '';
  }

  /** Открыто ли место сейчас (лестница, каравай дня, тайник из сна). */
  shown() {
    const g = this.game;
    if (!g) return false;
    if (this.def.rung) return g.ladderOpen(this.def.rung);
    if (this.role === 'karavai') return g.karavaiReady;
    if (this.role === 'dream_cache') return !!g.dreamCache && !!this.cacheAt;
    return false;
  }

  requirementsMet() { return super.requirementsMet() && this.shown(); }

  /** Тайник дня стоит там, где его показал сон (точка участка прототипа → точка мира). */
  placeCache() {
    const c = this.game?.dreamCache;
    if (!c) { this.cacheAt = null; return; }
    let p = null;
    try { p = protoPoint(c.zoneId, c.x, c.y); } catch { p = null; }
    this.cacheAt = p;
    if (!p || (this.sprite.x === p.x && this.baseY === p.y)) return;
    this.sprite.setPosition(p.x, p.y);
    this.baseY = p.y;
    this.sprite.setDepth(DEPTH.mainBase + p.y);
  }

  refresh() {
    if (this.removed) return;
    if (this.role === 'dream_cache') this.placeCache();
    const vis = this.requirementsMet();
    const appeared = vis && this.shownNow === false;
    this.shownNow = vis;
    super.refresh();
    if (this.blocker?.body) this.blocker.body.enable = vis;
    if (this.role === 'garden') this.syncSprouts(true);
    if (appeared) this.appear();
  }

  /** Место открылось на глазах: всплывает из искр. */
  appear() {
    const sc = this.scene, s = this.sprite, b = this.baseScale;
    sc.tweens.killTweensOf(s);
    s.setAlpha(0).setScale(b.x * 0.6, b.y * 0.6);
    sc.tweens.add({ targets: s, alpha: 1, scaleX: b.x, scaleY: b.y, duration: 520, ease: 'Back.easeOut' });
    sc.sparkleShower?.(this.x, this.baseY - 30, this.def.color);
    for (let i = 0; i < 8; i++) sc.time.delayedCall(i * 90, () => sc.twinkle?.(this.x + (Math.random() - 0.5) * 90, this.baseY - Math.random() * 90, this.def.color));
  }

  // ------------------------------------------------------------------ огород
  /** Ростки на грядках: растущие — маленькие и бледные, созревшие — в полный рост и с искрами. */
  syncSprouts(force = false) {
    const g = this.game, sc = this.scene;
    const beds = this.shownNow && g ? g.gardenBeds() : [];
    const key = beds.map((b) => (b.empty ? '-' : `${b.herb}:${b.ripe ? 1 : 0}`)).join('|');
    if (!force && key === this.sproutKey) return;
    this.sproutKey = key;
    for (const s of this.sprouts) s.destroy();
    this.sprouts = [];
    const cols = 4, w = this.sprite.displayWidth;
    beds.forEach((b, i) => {
      if (b.empty) return;
      const tex = HERB_TEX(sc, b.herb);
      if (!tex) return;
      const col = i % cols, row = Math.floor(i / cols);
      const x = this.x - w * 0.33 + col * (w * 0.22), y = this.baseY - 46 + row * 26;
      const img = sc.add.image(x, y, tex).setOrigin(0.5, 1).setDepth(this.sprite.depth + 0.5 + row * 0.01);
      const side = Math.max(img.width, img.height) || 64;
      const k = (b.ripe ? 40 : 24) / side;
      img.setScale(k).setAlpha(b.ripe ? 1 : 0.8);
      if (b.ripe) sc.tweens.add({ targets: img, scaleY: k * 1.06, duration: 900 + i * 60, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      img.ripe = b.ripe;
      this.sprouts.push(img);
    });
  }

  update(dt) {
    if (this.removed || !this.shownNow) return;
    const sc = this.scene;
    this.checkT -= dt;
    if (this.checkT <= 0) {
      this.checkT = 1;
      if (this.role === 'garden') this.syncSprouts();
      if (this.role === 'karavai' || this.role === 'dream_cache') { if (!this.shown()) this.refresh(); }
    }
    this.sparkT -= dt;
    if (this.sparkT > 0) return;
    this.sparkT = 0.7 + Math.random() * 0.8;
    if (this.role === 'garden') {
      for (const s of this.sprouts) if (s.ripe && Math.random() < 0.5) sc.twinkle?.(s.x + (Math.random() - 0.5) * 20, s.y - 20 - Math.random() * 16, 0xc9ffb0);
    } else if (this.role === 'dream_cache') {
      sc.twinkle?.(this.x + (Math.random() - 0.5) * 70, this.baseY - 10 - Math.random() * 60, 0xcfb6ff);
    } else if (this.role === 'karavai') {
      sc.twinkle?.(this.x + (Math.random() - 0.5) * 30, this.baseY - 40 - Math.random() * 20, 0xfff0d0);   // тёплый пар
    }
  }

  remove(animate = true) {
    for (const s of this.sprouts) s.destroy();
    this.sprouts = [];
    super.remove(animate);
  }

  // ------------------------------------------------------------------ касание
  interact() {
    const sc = this.scene, g = this.game, ui = sc.registry.get('ui');
    if (!g || services.modalOpen) return;
    sc.player.face?.(this.x - sc.player.x, this.baseY - sc.player.y);
    this.react(this.def.color, 1.06);
    if (this.role === 'hunt') { services.audio.play('modal_open'); ui?.openModal('hunt'); return; }
    if (this.role === 'garden') { services.audio.play('modal_open'); ui?.openModal('garden'); return; }
    if (this.role === 'board') { services.audio.play('journal'); services.bus.emit(MSG.OPEN_BOOK_TAB, 'tasks'); return; }
    if (this.role === 'karavai') return this.take('claim_karavai', 'Каравай Тихона');
    if (this.role === 'dream_cache') return this.take('take_dream_cache', 'Сонный тайник');
  }

  /** Каравай и тайник: награда взлетает над местом, место гаснет до завтра. */
  take(action, title) {
    const sc = this.scene;
    const r = this.game.act(action);
    if (!r?.ok) { this.refresh(); return; }
    services.audio.play(this.role === 'dream_cache' ? 'chest_open' : 'pickup');
    sc.sparkleShower?.(this.x, this.baseY - 30, this.def.color);
    sc.addFlash?.(this.x, this.baseY - 30, this.def.color);
    const line = rewardLine(r.reward);
    if (line) sc.floatText?.(this.x, this.baseY - 90, line, this.def.color, 22, 2200);
    sc.toast?.(`${title}: ${line}`, this.def.color);
    services.bus.emit(MSG.HUD_REFRESH);
    sc.tweens.add({ targets: this.sprite, alpha: 0, y: this.sprite.y - 16, duration: 420, onComplete: () => { this.sprite.setY(this.baseY); this.refresh(); } });
  }
}
