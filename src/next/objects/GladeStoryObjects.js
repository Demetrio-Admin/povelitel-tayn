/**
 * src/next/objects/GladeStoryObjects.js — предметы сюжета полян 2–4 и финала главы 1 (новая версия, этап 11;
 * config/chapter1.finale.js).
 *
 *   stone   камень у корней гриба-великана (Поляна 2): после Смоляного Медведя Телекинез поднимает его и открывает путь
 *           к Сердцу тропы (lift_story_slab g2c_stone)
 *   slab    тяжёлая плита с рунами на Светлячковой опушке: видна с первой сессии («Нужен Телекинез: страж Грибной
 *           тропы»), под ней — тайник Ясны (lift_story_slab g1_slab)
 *   letter  письмо Ясны у колеса мельницы после ритуала Поляны 4 — окно письма (режиссёр scenes/glades.js)
 *   well    колодец Светлого Брода: вода горчит, пока не вылит Очищающий отвар (дело №4, close_story_case)
 *   scroll  бумажная птица Мирры: прилетает после дела №4 и садится у колодца — свиток и конец главы
 *
 * Прогресс хранит отряд (services.game); предмет показывает состояние (gladeStoryView) и красиво отвечает на касание.
 */
import { COLORS, DEPTH } from '../config/game.config.js';
import { UI } from '../config/ui.config.js';
import { MSG } from '../state/EventBus.js';
import { services } from '../services.js';
import { InteractiveObject } from './InteractiveObject.js';
import { lineOf } from '../config/prologue.js';
import { gladeStoryView, SLAB_LINES, WELL_LINES } from '../config/chapter1.finale.js';
import { MAGIC } from '../config/chapter1.magic.js';
import { tryMagic } from './tryMagic.js';
import { caseById } from '../game/systems/story.js';
import { itemName } from '../dom/daily/dailyUi.js';
import storyConfig from '../../../config/chapter1/story.json' with { type: 'json' };

const TK = COLORS.telekinesis;
const GOLD = 0xffd36e;
const PAPER = 0xfff1cf;
const BITTER = 0xa9c99c;
const LETTER_TEX = 'ch1_letter_note';

const catSay = (text, mood = 'proud') => { if (text) services.bus.emit(MSG.CAT_SAY, lineOf(text, services.game?.data?.heroGender), mood); };
const rewardText = (r = {}) => Object.entries(r).map(([k, v]) => (k === 'coins' ? `+${v} монет` : k === 'sapphires' ? `+${v} сапфиров` : `+${v} ${itemName(k)}`)).join(' · ');

/** Записка Ясны: сложенный листок с сургучом (рисуется один раз — отдельной картинки письма в наборе нет). */
function letterTexture(scene) {
  if (scene.textures.exists(LETTER_TEX)) return LETTER_TEX;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(0x3a2a1c, 0.35).fillRoundedRect(4, 8, 56, 38, 5);
  g.fillStyle(0xf6e7c4, 1).fillRoundedRect(0, 2, 56, 38, 5);
  g.fillStyle(0xe9d4a6, 1).fillTriangle(0, 4, 56, 4, 28, 24);
  g.lineStyle(2, 0xc9a46a, 1).strokeRoundedRect(0, 2, 56, 38, 5).lineBetween(2, 5, 28, 23).lineBetween(54, 5, 28, 23);
  g.fillStyle(0x8f3fd0, 1).fillCircle(28, 24, 6);
  g.fillStyle(0xc9a2ff, 1).fillCircle(26, 22, 2);
  g.generateTexture(LETTER_TEX, 62, 48);
  g.destroy();
  return LETTER_TEX;
}

export class GladeStoryObject extends InteractiveObject {
  constructor(scene, cfg) {
    super(scene, cfg);
    this.role = cfg.role;
    this.extra = [];
    this.t = Math.random() * 2;
    this.home = { x: cfg.x, y: cfg.y };
    if (this.role === 'letter') { this.sprite.setTexture(letterTexture(scene)).setDisplaySize(...cfg.size); this.baseScale = { x: this.sprite.scaleX, y: this.sprite.scaleY }; }
    if (this.role === 'slab' || this.role === 'letter') this.sprite.setDepth(DEPTH.path + 2);
    this.wasShown = this.view().show;
    this.applyLook();
  }

  get game() { return services.game; }
  view() { return gladeStoryView(this.game, this.id); }

  requirementsMet() { return super.requirementsMet() && this.view().show; }
  isDone() { return !this.view().active; }
  get markerDistance() { return this.role === 'slab' ? 520 : 620; }

  tkOpen() { return (this.game?.powerLevel?.('telekinesis') || 0) > 0; }
  guardDown() { return Object.values(this.game?.data?.worldState?.defeatedGuards || {}).some((gm) => gm?.guard_2); }
  canLift() { return this.tkOpen() && (this.role !== 'stone' || this.guardDown()); }

  get label() {
    if (this.role === 'stone' || this.role === 'slab') return this.canLift() ? 'Поднять' : this.role === 'slab' ? 'Плита' : 'Камень';
    if (this.role === 'letter') return 'Прочесть';
    if (this.role === 'scroll') return 'Свиток';
    if (this.role === 'well') return this.wellStep() === 'pour' ? 'Вылить отвар' : 'Колодец';
    return 'Осмотреть';
  }
  get title() {
    if (this.role === 'slab' && this.canLift()) return 'Тяжёлая плита с рунами';
    if (this.role === 'stone' && this.canLift()) return 'Камень у корней гриба';
    return this.cfg.hint || '';
  }
  get markerIcon() {
    if (this.role === 'stone' || this.role === 'slab') return this.canLift() && this.scene.textures.exists('icon_telekinesis') ? 'icon_telekinesis' : 'icon_lock';
    if (this.role === 'well' && this.wellStep() === 'pour') return this.scene.textures.exists('icon_det_cleanse') ? 'icon_det_cleanse' : 'icon_hand';
    return this.role === 'well' ? 'icon_hand' : 'icon_journal';
  }
  get markerColor() {
    if (this.role === 'stone' || this.role === 'slab') return this.canLift() ? TK : COLORS.neutral;
    if (this.role === 'well') return this.wellStep() === 'pour' ? GOLD : COLORS.neutral;
    return 0xe8c56a;
  }
  get markerY() { return this.baseY - Math.min(this.sprite.displayHeight, 180) - 22; }

  // ------------------------------------------------------------------ вид
  refresh() {
    if (this.removed) return;
    const shown = this.view().show;
    const fresh = shown && !this.wasShown;
    this.wasShown = shown;
    this.applyLook();
    if (fresh) this.onAppear();
  }

  applyLook() {
    if (this.removed || !this.sprite.active || this.busy) return;
    const v = this.view();
    const vis = this.requirementsMet();
    this.sprite.setVisible(vis);
    if (this.blocker?.body) this.blocker.body.enable = vis;
    for (const p of this.extra) p.destroy();
    this.extra = [];
    if (!vis) return;
    if (this.role === 'stone' || this.role === 'slab') {
      // поднятый камень лежит в стороне; под плитой — открытый тайник
      const off = this.role === 'stone' ? { x: 150, y: 24 } : { x: -118, y: 10 };
      this.sprite.setPosition(this.home.x + (v.done ? off.x : 0), this.home.y + (v.done ? off.y : 0)).setAngle(v.done ? (this.role === 'stone' ? 8 : -6) : 0);
      this.sprite.setDepth(this.role === 'slab' ? DEPTH.path + 2 : DEPTH.mainBase + this.sprite.y);
      if (v.done) this.sprite.clearTint(); else this.sprite.setTint(this.canLift() ? 0xdffaf3 : 0xc9d0d8);
      if (this.role === 'slab' && v.done && this.scene.textures.exists('world_stash_empty')) {
        this.extra.push(this.scene.add.image(this.home.x, this.home.y, 'world_stash_empty').setOrigin(0.5, 1).setDisplaySize(96, 70).setDepth(DEPTH.path + 1));
      }
    }
    if (this.role === 'well') {
      if (v.done) this.sprite.clearTint(); else this.sprite.setTint(BITTER);
    }
  }

  /** Предмет появился на глазах: письмо — из искр, птица — прилетает. */
  onAppear() {
    const sc = this.scene, s = this.sprite, b = this.baseScale;
    if (this.role === 'scroll') { this.flyIn(); return; }
    sc.tweens.killTweensOf(s);
    s.setAlpha(0).setScale(b.x * 0.5, b.y * 0.5);
    sc.tweens.add({ targets: s, alpha: 1, scaleX: b.x, scaleY: b.y, duration: 560, ease: 'Back.easeOut' });
    sc.sparkleShower?.(this.x, this.baseY - 20, PAPER);
  }

  /** Бумажная птица летит из-за края экрана и садится у колодца. */
  flyIn() {
    const sc = this.scene, s = this.sprite;
    const v = sc.cameras.main.worldView;
    const from = { x: v.x + v.width + 80, y: v.y + 60 };
    s.setPosition(from.x, from.y).setAlpha(1).setFlipX(true);
    this.busy = true;
    services.audio.play('pickup', { minGap: 400 });
    const path = { t: 0 };
    sc.tweens.add({
      targets: path, t: 1, duration: 2200, ease: 'Sine.easeInOut',
      onUpdate: () => {
        const t = path.t;
        s.setPosition(from.x + (this.home.x - from.x) * t, from.y + (this.home.y - from.y) * t - Math.sin(t * Math.PI) * 120 + Math.sin(t * 18) * 10);
        if (Math.random() < 0.3) sc.twinkle?.(s.x, s.y - 20, PAPER);
      },
      onComplete: () => {
        this.busy = false;
        s.setPosition(this.home.x, this.home.y).setFlipX(false);
        sc.burst?.(this.home.x, this.home.y - 24, PAPER, 14);
        this.applyLook();
      },
    });
  }

  update(dt) {
    if (this.removed || !this.sprite.visible || this.busy) return;
    this.t -= dt;
    if (this.role === 'scroll') this.sprite.y = this.home.y - 6 - Math.sin(this.scene.time.now / 380) * 6;
    if (this.t > 0) return;
    const v = this.view();
    if (this.role === 'letter') { this.t = 0.7; this.scene.twinkle?.(this.x + (Math.random() - 0.5) * 40, this.baseY - 16 - Math.random() * 26, 0xc9a2ff); }
    else if (this.role === 'scroll') { this.t = 0.9; this.scene.twinkle?.(this.x + (Math.random() - 0.5) * 40, this.baseY - 30, PAPER); }
    else if ((this.role === 'stone' || this.role === 'slab') && v.active && this.canLift()) { this.t = 1.1; this.scene.twinkle?.(this.x + (Math.random() - 0.5) * 80, this.baseY - 20 - Math.random() * 40, TK); }
    else if (this.role === 'well' && v.done) { this.t = 1.6; this.scene.twinkle?.(this.x + (Math.random() - 0.5) * 40, this.baseY - 80, GOLD); }
    else if (this.role === 'well') { this.t = 2.2; this.scene.twinkle?.(this.x + (Math.random() - 0.5) * 30, this.baseY - 70, BITTER); }
    else this.t = 2;
  }

  // ------------------------------------------------------------------ касание
  interact() {
    if (this.busy) return;
    if (this.role === 'stone' || this.role === 'slab') return this.touchStone();
    if (this.role === 'letter') { this.react(0xc9a2ff, 1.06); this.scene.glades?.openLetter(this); return; }
    if (this.role === 'scroll') { this.react(PAPER, 1.06); this.scene.glades?.openScroll(this); return; }
    if (this.role === 'well') return this.touchWell();
  }

  touchStone() {
    const v = this.view();
    if (!v.active) return;
    if (!this.tkOpen()) { catSay(this.role === 'slab' ? SLAB_LINES.slabLocked : SLAB_LINES.stoneLocked, 'grumpy'); services.audio.play('locked'); this.react(COLORS.neutral, 1.03); return; }
    if (!this.canLift()) { catSay(SLAB_LINES.stoneGuard, 'grumpy'); services.audio.play('locked'); this.react(COLORS.neutral, 1.03); return; }
    tryMagic(this, MAGIC[this.id], TK, () => this.lift());
  }

  lift() {
    const r = this.game.act('lift_story_slab', { slabId: this.id });
    if (!r?.ok) { this.applyLook(); return; }
    this.liftFx(r.rewards);
  }

  /** Телекинез: камень дрожит, поднимается в бирюзовом свете, плывёт в сторону и ложится с пылью. */
  liftFx(rewards) {
    const sc = this.scene, s = this.sprite;
    this.busy = true;
    services.audio.play('telekinesis_cast', { minGap: 300 });
    sc.castFx?.(this.x, this.baseY - 40, TK);
    const ring = sc.add.image(this.home.x, this.home.y - 4, 'fx_ring').setTint(TK).setBlendMode('ADD').setDepth(DEPTH.path + 3).setDisplaySize(70, 26);
    sc.tweens.add({ targets: ring, displayWidth: 190, displayHeight: 70, alpha: { from: 0.9, to: 0.25 }, duration: 700, yoyo: true, repeat: 1 });
    s.setTint(0xdffaf3);
    const off = this.role === 'stone' ? { x: 150, y: 24, a: 8 } : { x: -118, y: 10, a: -6 };
    sc.tweens.chain({
      targets: s,
      tweens: [
        { x: this.home.x + 3, duration: 60, yoyo: true, repeat: 3 },
        { y: this.home.y - 90, angle: off.a * -1.5, duration: 760, ease: 'Sine.easeOut' },
        { x: this.home.x + off.x, y: this.home.y + off.y - 60, angle: off.a, duration: 620, ease: 'Sine.easeInOut' },
        { y: this.home.y + off.y, duration: 260, ease: 'Bounce.easeOut' },
      ],
      onComplete: () => {
        ring.destroy();
        sc.cameras.main.shake(160, 0.004);
        services.audio.play('telekinesis_impact', { minGap: 300 });
        sc.burst?.(this.home.x + off.x, this.home.y + off.y - 10, 0xcab89a, 18);
        this.busy = false;
        this.applyLook();
        services.bus.emit(MSG.HUD_REFRESH);
        if (this.role === 'slab') {
          sc.sparkleShower?.(this.home.x, this.home.y - 30, GOLD);
          services.audio.play('chest');
          const txt = rewardText(rewards);
          if (txt) sc.floatText?.(this.home.x, this.home.y - 90, txt, GOLD, UI.type.small, 1800);
          catSay(SLAB_LINES.slabLifted, 'laugh');
        } else {
          catSay(SLAB_LINES.stoneLifted, 'proud');
          sc.time.delayedCall(700, () => sc.pulseTarget?.('g2c_heart'));
        }
      },
    });
  }

  /** Колодец: шаг дела №4 — какой (вода горчит, нужен виновник, нужен отвар, можно вылить, чисто). */
  wellStep() {
    const g = this.game;
    const c = caseById('case_poisoned_well');
    if (!g || !c) return 'bitter';
    if (g.data.casesCompleted.includes(c.id)) return 'clean';
    if (!g.caseOpened?.(c.id)) return 'bitter';
    if (!g.data.casesCompleted.includes('case_lying_miller_hand')) return 'order';
    if (!g.caseVerdict(c.id)) return 'verdict';
    return g.itemQty(c.potion) > 0 ? 'pour' : 'potion';
  }

  touchWell() {
    const step = this.wellStep();
    if (step !== 'pour') {
      catSay(WELL_LINES[step] || WELL_LINES.bitter, step === 'clean' ? 'laugh' : 'grumpy');
      this.react(step === 'clean' ? GOLD : BITTER, 1.03);
      return;
    }
    const sc = this.scene, p = sc.player;
    this.busy = true;
    services.audio.play('potion');
    const icon = sc.textures.exists('icon_det_cleanse') ? 'icon_det_cleanse' : 'fx_dot';
    const flask = sc.add.image(p.x, p.y - 70, icon).setDisplaySize(40, 40).setDepth(DEPTH.fx);
    sc.tweens.add({
      targets: flask, x: this.x, y: this.baseY - 110, angle: 160, duration: 700, ease: 'Sine.easeInOut',
      onComplete: () => {
        flask.destroy();
        this.busy = false;
        const r = this.game.act('close_story_case', { caseId: 'case_poisoned_well' });
        if (!r?.ok) { this.applyLook(); return; }
        sc.addFlash?.(this.x, this.baseY - 70, GOLD);
        sc.sparkleShower?.(this.x, this.baseY - 80, GOLD);
        sc.burst?.(this.x, this.baseY - 70, 0x9fe8ff, 26);
        const ring = sc.add.image(this.x, this.baseY - 8, 'fx_ring').setTint(GOLD).setBlendMode('ADD').setDepth(DEPTH.fx).setDisplaySize(80, 30);
        sc.tweens.add({ targets: ring, displayWidth: 900, displayHeight: 340, alpha: 0, duration: 1500, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
        services.audio.play('victory');
        this.applyLook();
        sc.glades?.onCaseClosed('case_poisoned_well', r);
      },
    });
  }
}

/** Реплика деревни при закрытии дела №4 говорит Гордей. */
export const WELL_SPEAKER = storyConfig.speakers?.gordey?.name || 'Мельник Гордей';
