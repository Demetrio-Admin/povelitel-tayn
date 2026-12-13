/**
 * src/next/objects/StoryObjects.js — предметы пролога и дела пекаря в мире (новая версия, этап 8; дизайн, раздел 10.1).
 *
 *   badger  Барсук в заколдованном терне у крыльца: Огонь жжёт терн, Барсук встаёт в отряд (rescue_badger)
 *   briar   Куст-воришка у крыльца: первый бой — учебный бой отряда (сцена ведёт scenes/prologue.js)
 *   seal    чужая печать на пороге: проявляет «Взгляд», касание — улика и след мотылька к лесу (inspect_seal)
 *   herb    лунная трава у забора для первой варки (story_brew_step brew_herb_1 / brew_herb_2)
 *   gate    пекарь Тихон стучит в калитку (story_answer_gate): открываются деревня, карта края и тропа на Поляну 1
 *   oven    печь Тихона в Светлом Броде: иней внутри — первая улика (collect_clue), уголёк Терновницы — дело закрыто
 *
 * Прогресс хранит отряд (services.game): объект только показывает состояние (config/prologue.js prologueView) и красиво
 * отвечает на касание. Новая вещь появляется, когда закрыт прошлый шаг: «одно новое за раз» (раздел 10).
 */
import { COLORS, DEPTH } from '../config/game.config.js';
import { UI } from '../config/ui.config.js';
import { MSG } from '../state/EventBus.js';
import { services } from '../services.js';
import { afterFrameMs } from '../scenes/sceneDeadline.js';
import { flyMoth, sealPoint } from '../scenes/yasnaHut.js';
import { InteractiveObject } from './InteractiveObject.js';
import { PROLOGUE_LINES, lineOf, prologueView, prologueDone, ovenState, PORCH } from '../config/prologue.js';
import storyConfig from '../../../config/chapter1/story.json' with { type: 'json' };

const FROST = 0xcfe6ff;
const VIOLET = 0xc9a2ff;
const GOLD = 0xffd36e;
const EMBER = 0xff9a4a;

const catSay = (text, mood = 'proud') => { if (text) services.bus.emit(MSG.CAT_SAY, lineOf(text, services.game?.data?.heroGender), mood); };

export class StoryObject extends InteractiveObject {
  constructor(scene, cfg) {
    super(scene, cfg);
    this.role = cfg.role;
    if (['badger', 'gate', 'cache'].includes(this.role)) this.ability = 'fire';
    this.extra = [];
    this.seen = this.role !== 'seal';
    // leaving — предмет уходит со сцены (анимация), пока хранилище уже сказало «шаг закрыт»: прятать нельзя;
    // ready — Куст-воришка прячется в кустах до засады (после перезагрузки посреди засады он уже на виду)
    this.leaving = false;
    this.ready = this.role !== 'briar' || (services.game?.data?.onboardingStep || 0) === 1;
    if (cfg.flat) this.sprite.setDepth(DEPTH.path + 1);
    this.t = Math.random() * 3;
    if (this.role === 'badger') this.buildBadger();
    if (this.role === 'briar') this.buildBriar();
    if (this.role === 'herb') this.buildHerb();
    if (this.role === 'gate') this.buildGate();
    if (this.role === 'cache' || this.role === 'gate') this.buildLock();
    if (this.role === 'oven') this.buildOven();
    this.wasShown = this.view().show;
    this.applyLook();
  }

  get game() { return services.game; }
  view() { return prologueView(this.game, this.id); }
  get markerDistance() { return this.cfg.markerDist ?? 560; }

  requirementsMet() { return super.requirementsMet() && this.view().show && !this.pickedHerb; }
  get pickedHerb() {
    return this.role === 'herb' && this.saved.state === 'picked' && !this.game.storyFlag('brew_herb_2');
  }
  get veiled() { return this.role === 'seal' && !this.seen && (this.game.data.onboardingStep || 0) < 3; }
  isAvailable() {
    if (!super.isAvailable() || this.veiled || this.gone || this.leaving) return false;
    if (this.role === 'oven') return true;   // печь касается всегда: до пролога — «холодная», дальше — по делу
    return this.view().active;
  }

  get label() {
    if (this.role === 'badger') return 'Огонь';
    if (this.role === 'briar') return 'Сразиться';
    if (this.role === 'seal') return 'Осмотреть';
    if (this.role === 'herb') return 'Сорвать';
    if (this.role === 'gate' || this.role === 'cache') return this.game.powerLevel('fire') >= 2 ? 'Огонь II' : 'Нужен Огонь II';
    if (this.role === 'oven') return this.ovenLabel();
    return 'Осмотреть';
  }
  get title() { return this.role === 'oven' ? 'Печь Тихона' : this.cfg.hint || ''; }
  get markerIcon() {
    const icon = { badger: 'icon_fire', briar: 'icon_fight', gate: 'icon_fire', cache: 'icon_fire', herb: 'icon_res_lunar_herb' }[this.role];
    return icon && this.scene.textures.exists(icon) ? icon : 'icon_hand';
  }
  get markerColor() {
    return { badger: COLORS.fire, briar: COLORS.danger, seal: VIOLET, herb: GOLD, gate: EMBER, cache: FROST, oven: EMBER }[this.role] || COLORS.neutral;
  }
  get markerY() { return this.baseY - Math.min(this.sprite.displayHeight, 200) - 22; }

  /** «Взгляд» проявил печать. */
  sightReveal() {
    if (this.role !== 'seal' || this.seen || !this.sprite.active || !this.view().show) return false;
    this.seen = true;
    this.applyLook(true);
    this.scene.twinkle?.(this.x, this.baseY - 20, VIOLET);
    return true;
  }
  get sightKind() { return this.role === 'seal' && this.view().active ? 'clue' : this.role === 'herb' && this.isAvailable() ? 'herb' : null; }

  // ------------------------------------------------------------------ вид
  refresh() {
    if (this.removed) return;
    const shown = this.view().show;
    if (shown && this.role === 'herb' && this.gone && !this.pickedHerb) {
      this.gone = false;
      this.sprite.setAlpha(1).setScale(this.baseScale.x, this.baseScale.y);
    }
    if (shown && !this.wasShown) this.onAppear();
    this.wasShown = shown;
    this.applyLook();
  }

  applyLook(fade = false) {
    if (this.removed || !this.sprite.active) return;
    const vis = (this.requirementsMet() || this.leaving) && !this.gone && (this.role !== 'briar' || this.ready || this.leaving);
    this.sprite.setVisible(vis);
    for (const p of this.extra) p.setVisible?.(vis);
    for (const g of this.glows || []) g.setVisible(vis && !this.veiled);
    if (this.blocker?.body) this.blocker.body.enable = vis;
    if (this.role === 'seal') {
      const done = (this.game.data.onboardingStep || 0) >= 3;
      const a = this.veiled ? 0 : done ? 0.38 : 1;
      if (fade) { this.sprite.setAlpha(0); this.scene.tweens.add({ targets: this.sprite, alpha: a, duration: 650 }); } else this.sprite.setAlpha(a);
    }
    if (this.role === 'oven') this.ovenLook();
    if (this.role === 'cache') {
      const opened = this.game.story.yardCache;
      const key = opened ? 'prop_chest_open' : this.cfg.texture;
      if (this.sprite.texture.key !== key) this.sprite.setTexture(key).setDisplaySize(...this.cfg.size);
      this.lock.setVisible(vis && !opened);
      if (opened) this.sprite.clearTint(); else this.sprite.setTint(0x9dcdfc);
    }
  }

  /** Предмет только что появился (прошлый шаг закрыт): короткое «вот я». */
  onAppear() {
    if (this.role === 'herb' || this.role === 'gate') {
      this.sprite.setScale(this.baseScale.x * 0.3, this.baseScale.y * 0.3);
      this.scene.tweens.add({ targets: this.sprite, scaleX: this.baseScale.x, scaleY: this.baseScale.y, duration: 380, ease: 'Back.easeOut' });
      this.scene.twinkle?.(this.x, this.baseY - 30, this.markerColor);
    }
  }

  update(dt) {
    if (this.removed || !this.sprite.visible) return;
    this.t -= dt;
    if (this.t > 0) return;
    if (this.role === 'badger') { this.t = 2.6 + Math.random(); this.whimper(); }
    else if (this.role === 'gate') { this.t = 6.5; if (this.scene.player && Math.hypot(this.x - this.scene.player.x, this.baseY - this.scene.player.y) < 510) this.knock(); }
    else if (this.role === 'cache' && this.view().active) { this.t = 1.7; this.scene.twinkle?.(this.x, this.baseY - 38, FROST); }
    else if (this.role === 'herb') { this.t = 0.9 + Math.random() * 0.6; this.scene.twinkle?.(this.x + (Math.random() - 0.5) * 40, this.baseY - 20 - Math.random() * 40, GOLD); }
    else if (this.role === 'oven') { this.t = ovenState(this.game) === 'lit' ? 0.5 : 1.3; this.ovenSpark(); }
    else this.t = 2;
  }

  later(ms, fn) { this.scene.time.delayedCall(ms, () => { if (!this.removed && this.sprite.active) fn(); }); }

  // ------------------------------------------------------------------ Барсук в терне
  buildBadger() {
    const sc = this.scene;
    if (sc.textures.exists('fam_badger_trapped')) {
      this.badger = sc.add.image(this.x + 26, this.baseY + 8, 'fam_badger_trapped').setOrigin(0.5, 1).setDisplaySize(118, 72).setDepth(this.sprite.depth + 0.4);
      this.badgerScale = { x: this.badger.scaleX, y: this.badger.scaleY };
      sc.tweens.add({ targets: this.badger, scaleY: this.badgerScale.y * 0.96, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.extra.push(this.badger);
    }
    sc.addGlow(this.x, this.baseY - 50, 0x9b6bff, 0.22, this, 1.3);   // тёмная дымка заколдованного терна
  }

  whimper() {
    if (!this.view().active) return;
    if (this.busy) return;
    this.scene.floatText?.(this.x + 30, this.baseY - 96, 'у-у…', 0xcfe3ff, 18, 1300);
    if (this.badger?.active) this.scene.tweens.add({ targets: this.badger, x: this.badger.x + 3, duration: 60, yoyo: true, repeat: 3 });
  }

  interact(abilityId) {
    if (this.busy || !this.isAvailable()) return;
    if (this.role === 'badger') return this.burnThorns(abilityId);
    if (this.role === 'briar') return this.scene.prologue?.startPorchFight();
    if (this.role === 'seal') return this.inspectSeal();
    if (this.role === 'herb') return this.pick();
    if (this.role === 'gate' || this.role === 'cache') return this.thawLock(abilityId);
    if (this.role === 'oven') return this.touchOven();
    return undefined;
  }

  burnThorns(abilityId) {
    if (abilityId !== 'fire') {
      this.whimper();
      catSay(PROLOGUE_LINES.badger, 'alarm');
      this.scene.scene.get('UIScene')?.flashButton('fire');
      return;
    }
    const sc = this.scene;
    this.busy = true;
    sc.player.face(this.x - sc.player.x, this.baseY - sc.player.y);
    sc.player.castAt?.(this.x, this.baseY, 'fire');
    sc.castFx(this.x, this.baseY - 40, COLORS.fire);
    const flames = sc.add.particles(this.x, this.baseY - 40, 'fx_dot', {
      x: { min: -40, max: 40 }, speedY: { min: -140, max: -50 }, scale: { start: 1, end: 0 }, alpha: { start: 0.95, end: 0 },
      lifespan: 700, frequency: 22, quantity: 2, tint: [COLORS.fire, 0xffc46b, 0xff3b2f], blendMode: 'ADD',
    }).setDepth(DEPTH.fx);
    this.sprite.setTint(0xff9a5a);
    afterFrameMs(sc, 950, () => {
      if (this.removed || !this.sprite.active) return;
      flames.stop();
      sc.time.delayedCall(700, () => flames.destroy());
      services.audio.play('roots_burn');
      sc.cameras.main.shake(180, 0.006);
      sc.burst(this.x, this.baseY - 40, COLORS.fire, 22);
      sc.floatText(this.x, this.baseY - 120, 'ОГОНЬ!', COLORS.fire, UI.type.title, 1200);
      if (sc.textures.exists('prop_bramble_burnt')) this.sprite.setTexture('prop_bramble_burnt').setDisplaySize(this.cfg.size[0] * 0.9, this.cfg.size[1] * 0.75);
      this.sprite.clearTint();
      this.dropBlocker();
      const r = this.game.act('rescue_badger');
      this.busy = false;
      if (!r) { this.applyLook(); return; }
      this.freeBadger();
    });
  }

  dropBlocker() { if (this.blocker) { this.blocker.destroy(); this.blocker = null; } }

  /** Барсук отряхивается, подпрыгивает и бежит к героине — дальше он в отряде. */
  freeBadger() {
    const sc = this.scene, b = this.badger;
    services.audio.play('unlock_magic');
    if (b?.active) {
      sc.tweens.killTweensOf(b);
      if (sc.textures.exists('fam_badger_idle')) b.setTexture('fam_badger_idle').setDisplaySize(76, 68);
      sc.tweens.add({ targets: b, x: b.x + 5, duration: 60, yoyo: true, repeat: 3, onComplete: () => {
        const p = sc.player;
        sc.tweens.add({ targets: b, y: b.y - 26, duration: 160, yoyo: true, ease: 'Quad.easeOut' });
        sc.time.delayedCall(330, () => sc.tweens.add({ targets: b, x: p.x - 46, y: p.y + 6, duration: 520, ease: 'Sine.easeInOut', onUpdate: () => b.setDepth(DEPTH.mainBase + b.y),
          onComplete: () => { sc.burst(b.x, b.y - 30, 0x5ec46a, 12); sc.tweens.add({ targets: b, alpha: 0, duration: 500, onComplete: () => b.setVisible(false) }); } }));
      } });
    }
    this.leaving = true;
    this.scene.tweens.add({ targets: this.sprite, alpha: 0, duration: 1400, delay: 800, onComplete: () => { this.gone = true; this.leaving = false; this.applyLook(); } });
    for (const g of this.glows || []) this.scene.tweens.add({ targets: g, alpha: 0, duration: 800 });
    sc.prologue?.onBadgerFreed(this);
  }

  // ------------------------------------------------------------------ Куст-воришка
  buildBriar() {
    this.scene.addGlow(this.x, this.baseY - 40, COLORS.danger, 0.22, this, 1.1);
    const sy = this.sprite.scaleY;
    this.scene.tweens.add({ targets: this.sprite, scaleY: sy * 1.05, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  /** Куст выскакивает из кустов: «Засада!». */
  ambush() {
    const sc = this.scene, b = this.baseScale;
    this.ready = true;
    this.applyLook();
    this.sprite.setVisible(true).setScale(b.x * 0.2, b.y * 0.2);
    sc.tweens.add({ targets: this.sprite, scaleX: b.x, scaleY: b.y, duration: 320, ease: 'Back.easeOut' });
    sc.floatText(this.x, this.baseY - 130, 'Засада!', COLORS.danger, UI.type.title, 1300);
    services.audio.play('warning');
  }

  /** Бой выигран: куст рассыпается листьями. */
  vanish() {
    const sc = this.scene;
    if (this.gone || !this.sprite.visible) { this.gone = true; this.applyLook(); return; }
    this.leaving = true;
    sc.tweens.killTweensOf(this.sprite);
    sc.burst(this.x, this.baseY - 40, 0x7bbf5a, 24);
    sc.floatText(this.x, this.baseY - 110, 'Куст рассыпался!', 0x9fe8a0, UI.type.small, 1300);
    sc.tweens.add({ targets: this.sprite, alpha: 0, scaleY: this.sprite.scaleY * 0.3, duration: 600, onComplete: () => { this.gone = true; this.leaving = false; this.applyLook(); } });
  }

  // ------------------------------------------------------------------ печать на пороге
  inspectSeal() {
    const sc = this.scene;
    const r = this.game.act('inspect_seal');
    if (!r) { this.applyLook(); return; }
    services.audio.play('quest_update');
    sc.burst(this.x, this.baseY - 10, VIOLET, 22);
    sc.floatText(this.x, this.baseY - 70, 'Печать на пороге · +12 опыта', VIOLET, UI.type.small, 1700);
    this.trail();
    this.applyLook();
    this.later(380, () => {
      if (this.game.storyStep?.id === 'p8_book' && !services.modalOpen) catSay(PROLOGUE_LINES.seal, 'alarm');
    });
  }

  /** След мотылька: цепочка лиловых огоньков убегает от порога к Книге Ясны. */
  trail() {
    const sc = this.scene;
    const book = sc.objects.find((o) => o.id === 'magic_book');
    if (!book) return;
    flyMoth(sc, sealPoint, { x: book.x, y: book.baseY - 62 });
    this.later(1350, () => book.thaw?.());
    this.later(4650, () => {
      if (this.game.storyStep?.id === 'p8_book' && !services.modalOpen && services.mode === 'exploration') catSay(PROLOGUE_LINES.book);
    });
    const pts = [[PORCH.x, PORCH.y - 20], [PORCH.x, PORCH.y + 38], [book.x, book.baseY - 62]];
    let delay = 200;
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
      for (let k = 0; k < 5; k++) {
        const t = k / 5;
        const dot = sc.add.image(ax + (bx - ax) * t, ay + (by - ay) * t, 'fx_dot').setTint(0xb99bff).setBlendMode('ADD').setAlpha(0).setScale(0.5).setDepth(DEPTH.fx);
        sc.tweens.add({ targets: dot, alpha: { from: 0, to: 0.95 }, scale: { from: 0.08, to: 0.41 }, duration: 260, delay, yoyo: true, hold: 1600, onComplete: () => dot.destroy() });
        delay += 70;
      }
    }
  }

  // ------------------------------------------------------------------ лунные травы
  buildHerb() {
    this.scene.addGlow(this.x, this.baseY - 24, GOLD, 0.34, this, 0.8);
    this.scene.tweens.add({ targets: this.sprite, angle: { from: -3, to: 3 }, duration: 1300 + Math.random() * 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  pick() {
    const sc = this.scene;
    const step = this.game.storyFlag('brew_herb_1') ? 'brew_herb_2' : 'brew_herb_1';
    const r = this.game.act('story_brew_step', { step });
    if (!r?.ok) { this.applyLook(); return; }
    this.persist({ state: 'picked' });
    services.audio.play('gather_done');
    sc.player.face(this.x - sc.player.x, this.baseY - sc.player.y);
    if (sc.textures.exists('icon_res_lunar_herb')) sc.floatIcon(this.x, this.baseY - 60, 'icon_res_lunar_herb', '+1 Лунная трава', GOLD);
    else sc.floatText(this.x, this.baseY - 60, '+1 Лунная трава', GOLD);
    sc.burst(this.x, this.baseY - 20, GOLD, 14);
    this.leaving = true;
    sc.tweens.killTweensOf(this.sprite);
    sc.tweens.add({ targets: this.sprite, alpha: 0, scaleY: this.sprite.scaleY * 0.2, duration: 380, onComplete: () => { this.gone = true; this.leaving = false; this.refresh(); } });
  }

  // Один ледяной замок на засове и сундучке: знакомая форма и цвет
  // подсказывают, где ещё пригодится новый уровень Огня.
  buildLock() {
    const gate = this.role === 'gate';
    const lock = this.scene.add.graphics().setPosition(this.x - (gate ? 47 : 0), this.baseY - (gate ? 36 : 29))
      .setDepth(this.sprite.depth + 1);
    if (gate) {
      lock.fillStyle(0x244764, 0.9).fillRoundedRect(-38, -7, 76, 15, 5);
      lock.fillStyle(0x9cd6f9).fillRoundedRect(-35, -6, 70, 5, 2);
    }
    lock.lineStyle(5, 0x3e668e).strokeCircle(0, -8, 10);
    lock.lineStyle(3, 0xb9edff).strokeCircle(0, -8, 10);
    lock.fillStyle(0x315278).fillRoundedRect(-15, -5, 30, 23, 5);
    lock.fillStyle(0x92d8ff).fillRoundedRect(-13, -4, 26, 19, 4);
    lock.fillStyle(0xf0ffff).fillRoundedRect(-12, -3, 24, 4, 2);
    lock.fillStyle(0x34537a).fillCircle(0, 5, 3).fillRect(-1.5, 5, 3, 6);
    this.lock = lock;
    this.extra.push(lock);
  }

  thawLock(abilityId) {
    const sc = this.scene;
    if (this.game.powerLevel('fire') < 2) {
      if (this.game.storyFlag('brew_done')) services.bus.emit(MSG.OPEN_BOOK_TAB, 'powers');
      else sc.toast('Замок подо льдом. Сюда стоит вернуться с Огнём II.', FROST);
      return;
    }
    if (abilityId !== 'fire') {
      sc.scene.get('UIScene')?.flashButton('fire');
      sc.toast('Примени Огонь II к ледяному замку.', EMBER);
      return;
    }
    sc.player.face(this.x - sc.player.x, this.baseY - sc.player.y);
    sc.player.castAt?.(this.lock.x, this.lock.y, 'fire');
    sc.castFx(this.lock.x, this.lock.y, COLORS.fire);
    sc.burst(this.lock.x, this.lock.y, FROST, 18);
    services.audio.play('thaw');
    if (this.role === 'gate') {
      this.busy = true;
      this.lock.setVisible(false);
      this.later(480, () => {
        this.busy = false;
        if (this.view().active && !services.modalOpen) this.openGate();
        else this.applyLook();
      });
      return;
    }
    const result = this.game.act('thaw_yard_cache');
    if (!result?.ok) return;
    this.applyLook();
    services.audio.play('gather_done');
    sc.floatText(this.x, this.baseY - 92, '+' + result.reward.coins + ' монет · +1 рунная пыль', GOLD, UI.type.small, 1800);
  }

  // ------------------------------------------------------------------ Тихон у калитки
  buildGate() {
    this.sprite.setFlipX(true);   // смотрит во двор
    const sy = this.sprite.scaleY;
    this.scene.tweens.add({ targets: this.sprite, scaleY: sy * 1.025, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  knock() {
    if (!this.view().active) return;
    services.audio.play('knock');
    this.scene.floatText?.(this.x - 30, this.baseY - this.sprite.displayHeight - 10, 'тук-тук', 0xf6e3a1, 20, 1200);
    this.scene.tweens.add({ targets: this.sprite, x: this.sprite.x - 4, duration: 70, yoyo: true, repeat: 2 });
  }

  openGate() {
    const sc = this.scene;
    sc.player.face(this.x - sc.player.x, this.baseY - sc.player.y);
    services.audio.play('talk_open');
    sc.dialog({
      title: 'Пекарь Тихон', portrait: 'portrait_tikhon', color: 0xe8c56a,
      text: `«${PROLOGUE_LINES.tikhon}»\n\nТихон протягивает булочку. На изломе вместо мякиша хрустят льдинки.`,
      buttons: [{ label: 'Покажи мне печь', primary: true, onClick: () => this.answer() }],
    });
  }

  answer() {
    const sc = this.scene;
    const r = this.game.act('story_answer_gate');
    if (!r?.ok) { this.applyLook(); return; }
    services.audio.play('quest_update');
    this.busy = true;
    this.leaving = true;
    this.sprite.setFlipX(false);
    sc.tweens.killTweensOf(this.sprite);
    sc.tweens.add({ targets: this.sprite, x: this.sprite.x + 160, alpha: 0, duration: 1500, ease: 'Sine.easeIn', onComplete: () => { this.busy = false; this.gone = true; this.leaving = false; this.applyLook(); } });
    sc.prologue?.onGateAnswered();
  }

  // ------------------------------------------------------------------ печь Тихона
  buildOven() {
    this.ovenGlow = this.scene.add.image(this.x, this.baseY - 50, 'fx_glow').setBlendMode('ADD').setDepth(DEPTH.fx - 1).setAlpha(0);
    (this.glows ||= []).push(this.ovenGlow);
  }

  ovenLook() {
    const lit = ovenState(this.game) === 'lit';
    const key = lit ? 'prop_baker_hearth_lit' : 'prop_baker_hearth';
    if (this.scene.textures.exists(key) && this.sprite.texture.key !== key) this.sprite.setTexture(key).setDisplaySize(...this.cfg.size);
    if (lit) this.sprite.clearTint(); else this.sprite.setTint(0xd8e8ff);
    this.ovenGlow?.setTint(lit ? EMBER : FROST).setAlpha(lit ? 0.5 : 0.22).setScale(lit ? 1.4 : 1);
  }

  ovenSpark() {
    const lit = ovenState(this.game) === 'lit';
    const y = this.baseY - this.sprite.displayHeight * (0.35 + Math.random() * 0.3);
    this.scene.twinkle?.(this.x + (Math.random() - 0.5) * 40, y, lit ? EMBER : FROST);
  }

  ovenLabel() {
    const g = this.game, st = ovenState(g);
    if (st === 'lit') return 'Печь';
    if (!prologueDone(g)) return 'Печь';
    if (st === 'cold') return 'Заглянуть';
    return g.storyFlag('ritual_done') && g.caseVerdict(storyConfig.case.id) && g.itemQty(storyConfig.case.ember) > 0 ? 'Вернуть уголёк' : 'Печь';
  }

  touchOven() {
    const sc = this.scene, g = this.game, st = ovenState(g);
    sc.player.face(this.x - sc.player.x, this.baseY - sc.player.y);
    if (st === 'lit') { catSay('Печь горит. Пахнет хлебом. Я бы тут и жил, но у меня печь своя.', 'laugh'); this.react(EMBER, 1.04); return; }
    if (!prologueDone(g)) { sc.heroSay(PROLOGUE_LINES.ovenLocked); this.react(FROST, 1.03); return; }
    if (st === 'cold') return this.findFrost();
    const verdict = g.caseVerdict(storyConfig.case.id);
    if (!verdict) {
      const found = g.caseClues.filter((c) => c.found).length;
      if (found >= g.caseClues.length) {
        sc.dialog({ title: 'Дело пекаря', color: VIOLET, text: 'Улики собраны. Кто украл огонь из печи? Решить можно в Книге — закладка «Дела».',
          buttons: [{ label: 'Открыть «Дела»', primary: true, onClick: () => services.bus.emit(MSG.OPEN_BOOK_TAB, 'cases') }, { label: 'Позже', cancel: true }] });
      } else catSay(`Иней в горячей печи — улика ${found} из ${g.caseClues.length}. Остальные — на Светлячковой опушке, их видно Взглядом.`, 'proud');
      this.react(FROST, 1.03);
      return;
    }
    if (g.itemQty(storyConfig.case.ember) < 1) { catSay(PROLOGUE_LINES.emberNeed, 'grumpy'); this.react(FROST, 1.03); return; }
    if (!g.storyFlag('ritual_done')) {
      catSay('Опять иней! Сначала согрей светлячков у старого дуба. Они не дадут угольку погаснуть.', 'alarm');
      this.react(FROST, 1.03);
      return;
    }
    this.lightOven();
  }

  findFrost() {
    const sc = this.scene;
    const r = this.game.act('collect_clue', { clueId: 'clue_frost_in_oven' });
    if (!r?.ok) { this.applyLook(); return; }
    services.audio.play('thaw');
    sc.burst(this.x, this.baseY - 50, FROST, 24);
    sc.floatText(this.x, this.baseY - 140, `Улика ${r.count} из ${r.total}${r.xp ? ' · +' + r.xp + ' опыта' : ''}`, VIOLET, UI.type.small, 1600);
    sc.toast(`Улика: ${storyConfig.clues.clue_frost_in_oven.label}`, VIOLET);
    this.react(FROST, 1.08);
    sc.time.delayedCall(600, () => catSay(PROLOGUE_LINES.oven, 'alarm'));
    sc.prologue?.onOvenClue();
  }

  /** Уголёк Терновницы летит в печь: вспышка, огонь, Тихон счастлив; Тень Ткача говорит одну строку. */
  lightOven() {
    const sc = this.scene;
    const r = this.game.act('light_baker_oven');
    if (!r?.ok) { this.applyLook(); return; }
    this.busy = true;
    const p = sc.player;
    const icon = sc.textures.exists('icon_item_baker_ember') ? 'icon_item_baker_ember' : 'fx_dot';
    const e = sc.add.image(p.x, p.y - 70, icon).setDisplaySize(44, 44).setDepth(DEPTH.fx + 2);
    sc.tweens.add({ targets: e, x: this.x, y: this.baseY - 50, duration: 700, ease: 'Sine.easeIn', onComplete: () => {
      e.destroy();
      this.busy = false;
      services.audio.play('victory');
      sc.addFlash?.(this.x, this.baseY - 50, EMBER);
      sc.burst(this.x, this.baseY - 50, EMBER, 34);
      sc.cameras.main.flash(380, 255, 190, 120);
      this.applyLook();
      this.react(EMBER, 1.12);
      sc.prologue?.onOvenLit(this);
    } });
  }
}
