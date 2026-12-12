/**
 * src/next/objects/HubObject.js — предметы Дома-хаба новой версии (этап 6; config/hub.js, дизайн, раздел 6).
 *
 * role: well (Лунный колодец во дворе, Селена и призыв), stove (печь с котом Варфоломеем — подсказки),
 * map (карта края на столе), trophies (полка трофеев: полочка → стеллаж → стена), bed (кровать — сны, этап 9).
 * reveal — ключ HUB_REVEALS: пока предмет не нужен, он под инеем (бледный, без значка и подписи, на касание не
 * отвечает). Когда нужен и игрок его видит — иней тает на глазах, предмет вспыхивает, кот говорит одну строку.
 */
import { COLORS, DEPTH } from '../config/game.config.js';
import { MSG } from '../state/EventBus.js';
import { services } from '../services.js';
import { InteractiveObject } from './InteractiveObject.js';
import { HUB_REVEALS, trophyTier, stoveLine } from '../config/hub.js';
import { TROPHIES } from '../config/items.js';
import { VITALS } from '../config/balance.hero.js';
import * as vitals from '../state/vitals.js';
import { journalView } from '../game/journal.js';

const FROST = 0xcfe6ff;
const MOON = 0x9fc8ff;
const STOVE = 0xffa64a;

const ROLE = {
  well: { label: 'Колодец', icon: 'icon_elem_moon', color: MOON },
  stove: { label: 'Погладить', icon: 'icon_talk', color: STOVE },
  map: { label: 'Карта', icon: 'icon_map', color: COLORS.gold },
  trophies: { label: 'Трофеи', icon: 'icon_trophy_thorn', color: COLORS.gold },
  bed: { label: 'Спать', icon: 'icon_elem_moon', color: 0xcfd8ff },
};

const lerpColor = (a, b, t) => {
  const ch = (c, s) => (c >> s) & 0xff;
  const mix = (s) => Math.round(ch(a, s) + (ch(b, s) - ch(a, s)) * t);
  return (mix(16) << 16) | (mix(8) << 8) | mix(0);
};

export class HubObject extends InteractiveObject {
  constructor(scene, cfg) {
    super(scene, cfg);
    this.role = cfg.role;
    this.revealKey = cfg.reveal || null;
    this.tick = 0.2;
    this.sparkT = 1 + Math.random();
    this.zz = 4;
    this.extra = [];   // кот на печи — живёт и тает вместе с предметом
    if (this.role === 'stove') this.buildStove();
    if (this.role === 'well') this.buildWell();
    this.applyFrost(this.frozen());
    scene.events.once('shutdown', () => this.hideSelena(true));
  }

  get game() { return services.game; }
  get label() { return this.role === 'map' && !this.game.prologueDone ? 'Осмотреть' : ROLE[this.role]?.label || 'Осмотреть'; }
  get markerIcon() { if (this.role === 'map' && !this.game.prologueDone) return 'icon_hand'; return this.scene.textures.exists(ROLE[this.role]?.icon) ? ROLE[this.role].icon : 'icon_hand'; }
  get markerColor() { return ROLE[this.role]?.color || COLORS.neutral; }
  get markerY() { return this.role === 'trophies' ? this.baseY - this.shelfHeight() - 26 : super.markerY; }

  /** События мира показывают свет объектов — у предмета под инеем свет остаётся погашенным. */
  refresh() {
    super.refresh();
    if (this.frostShown) for (const g of this.glows || []) g.setVisible(false);
  }

  /** Под инеем: предмет ещё не нужен или иней не растаял на глазах у игрока. */
  frozen() { return !!this.revealKey && !this.game?.hubRevealed?.(this.revealKey); }
  isAvailable() { return super.isAvailable() && !this.frozen() && !this.melting; }

  // ------------------------------------------------------------------ иней
  applyFrost(on) {
    const cfg = this.cfg;
    this.frostShown = on;
    if (!cfg.ghost) {
      const tex = on && cfg.frost && this.scene.textures.exists(cfg.frost) ? cfg.frost : cfg.texture;
      if (this.sprite.texture.key !== tex) this.sprite.setTexture(tex);
      if (cfg.size) this.sprite.setDisplaySize(cfg.size[0], cfg.size[1]);
      this.baseScale = { x: this.sprite.scaleX, y: this.sprite.scaleY };
      if (on && !cfg.frost) this.sprite.setTint(FROST).setAlpha(0.8);
      else this.sprite.clearTint().setAlpha(1);
    }
    for (const p of this.extra) {
      if (!p.active) continue;
      if (p.frostHide) p.setVisible(!on);
      else if (p.setTint && !p.keepTint) { if (on) p.setTint(FROST); else p.clearTint(); }
    }
    for (const g of this.glows || []) g.setVisible(!on);
    if (this.role === 'trophies') this.drawShelf();
  }

  /** Иней тает: вспышка, искры, лёд сходит с предмета, кот говорит одну строку. */
  melt() {
    if (this.melting || !this.sprite.active) return;
    this.melting = true;
    const sc = this.scene, cfg = this.cfg;
    const h = this.role === 'trophies' ? this.shelfHeight() : this.sprite.displayHeight;
    const cy = this.baseY - h * 0.5;
    services.audio.play('thaw');
    sc.addFlash?.(this.x, cy, FROST);
    sc.burst?.(this.x, cy, FROST, 26);
    if (this.role === 'trophies') {
      // наледь сходит с полочки — на её месте встаёт настоящая полка с первым трофеем
      if (this.shelf) sc.tweens.add({ targets: this.shelf, alpha: 0.2, duration: 950, ease: 'Sine.easeIn' });
    } else if (cfg.frost && !cfg.ghost) {
      // ледяная копия сходит с предмета
      const ice = sc.add.image(this.sprite.x, this.sprite.y, cfg.frost).setOrigin(0.5, 1).setDepth(this.sprite.depth + 0.5);
      if (cfg.size) ice.setDisplaySize(cfg.size[0], cfg.size[1]);
      this.applyFrost(false);
      sc.tweens.add({ targets: ice, alpha: 0, scaleX: ice.scaleX * 1.06, scaleY: ice.scaleY * 1.04, duration: 1100, ease: 'Sine.easeIn', onComplete: () => ice.destroy() });
    } else {
      const parts = [this.sprite, ...this.extra.filter((p) => p.setTint && !p.frostHide && !p.keepTint)];
      sc.tweens.addCounter({
        from: 0, to: 1, duration: 1000, ease: 'Sine.easeIn',
        onUpdate: (tw) => { const t = tw.getValue(); for (const p of parts) if (p.active) p.setTint(lerpColor(FROST, 0xffffff, t)); if (!cfg.ghost) this.sprite.setAlpha(0.8 + 0.2 * t); },
      });
    }
    this.later(1050, () => {
      this.melting = false;
      this.game.act('hub_reveal', { id: this.revealKey });
      if (this.role === 'trophies') this.drawShelf(true);
      else this.applyFrost(false);
      sc.sparkleShower?.(this.x, cy, this.markerColor);
      this.react(this.markerColor, 1.06);
      const line = HUB_REVEALS[this.revealKey]?.line;
      // Не перебиваем вопрос о печати, пока от порога летит мотылёк.
      if (line && (this.role !== 'well' || this.game.prologueDone)) services.bus.emit(MSG.CAT_SAY, line.text, line.mood);
      if (this.role === 'well') this.wellAmbient();
    });
  }

  later(ms, fn) { this.scene.time.delayedCall(ms, () => { if (!this.removed && this.sprite.active) fn(); }); }

  /** Виден ли предмет на экране (иней тает только на глазах у игрока). */
  onScreen() {
    const v = this.scene.cameras.main.worldView;
    const h = this.role === 'trophies' ? this.shelfHeight() : this.sprite.displayHeight;
    return this.x > v.x + 30 && this.x < v.right - 30 && this.baseY - h * 0.5 > v.y + 120 && this.baseY - h * 0.5 < v.bottom - 160;
  }

  canShowNow() {
    return services.mode === 'exploration' && !services.modalOpen && !services.dialogue?.active && !this.scene.inTransition;
  }

  update(dt) {
    if (this.removed || !this.sprite.active) return;
    this.tick -= dt;
    if (this.tick <= 0) { this.tick = 0.4; this.poll(); }
    // иней поблёскивает; у колодца — искры на воде; кот на печи иногда дремлет
    this.sparkT -= dt;
    if (this.sparkT <= 0) {
      const fr = this.frozen();
      this.sparkT = fr ? 1.4 + Math.random() : 2.2 + Math.random() * 1.5;
      if (fr) {
        const w = this.role === 'trophies' ? (this.cfg.shelf?.w || 130) : this.sprite.displayWidth;
        const h = this.role === 'trophies' ? this.shelfHeight() : this.sprite.displayHeight;
        this.scene.twinkle?.(this.x + (Math.random() - 0.5) * w * 0.7, this.baseY - Math.random() * h * 0.85, FROST);
      } else if (this.role === 'well') {
        this.scene.twinkle?.(this.x + (Math.random() - 0.5) * 50, this.baseY - this.sprite.displayHeight * 0.38, 0xd8ecff);
      }
    }
    if (this.role === 'stove' && this.cat?.active && !this.frozen()) {
      this.zz -= dt;
      if (this.zz <= 0) { this.zz = 4.2 + Math.random() * 2; this.scene.floatText?.(this.cat.x + 14, this.cat.y - this.cat.displayHeight, 'z', 0xcfe3ff, 18, 1500); }
    }
  }

  /** Проверка раз в 0.4 с: пора ли таять инею, сколько трофеев на полке. */
  poll() {
    const key = this.revealKey;
    // иней сошёл без нас (другое окно, сохранение с другого устройства) — предмет просто оттаявший
    if (key && !this.melting && this.frostShown !== this.frozen()) {
      if (this.role === 'trophies') { this.frostShown = this.frozen(); this.drawShelf(); } else this.applyFrost(this.frozen());
      if (!this.frozen() && this.role === 'well') this.wellAmbient();
    }
    if (key && this.frozen() && !this.melting) {
      const r = HUB_REVEALS[key];
      if (r?.when(this.game, services.state)) {
        if (this.onScreen() && this.canShowNow()) this.melt();
        // Не вытеснять реплику о текущем деле сообщением о далёкой мебели.
        // Если кот ещё говорит, вернёмся к этой подсказке в следующий poll.
        else if (r.away && !this.game.data.hub?.told?.[key] && this.canShowNow()
          && !this.scene.scene.get('UIScene')?.goalBanner && this.scene.zone?.id !== VITALS.houseZone && !this.near(700)) {
          this.game.act('hub_told', { id: key });
          services.bus.emit(MSG.CAT_SAY, r.away, 'proud');
        }
      }
    }
    if (this.role === 'trophies' && !this.frozen() && this.shownTrophies !== (this.game.data.trophies || []).length) this.drawShelf(true);
  }

  near(d) { const p = this.scene.player; return !!p && Math.hypot(p.x - this.x, p.y - this.baseY) < d; }

  // ------------------------------------------------------------------ действия
  interact() {
    if (this.frozen()) return;
    const sc = this.scene;
    sc.player.face(this.x - sc.player.x, this.baseY - sc.player.y);
    if (this.role === 'well') return this.openWell();
    if (this.role === 'stove') return this.petCat();
    if (this.role === 'map' && !this.game.prologueDone) {
      this.react(0xffda82, 1.04);
      services.bus.emit(MSG.CAT_SAY, 'Чашка Ясны ещё тёплая. А на блюдце… Пыльца с крыльев мотылька.', 'alarm');
      sc.twinkle?.(this.x, this.baseY - 55, 0xd4aaff);
      return;
    }
    if (this.role === 'map') { this.react(this.markerColor, 1.04); services.audio.play('journal'); services.bus.emit(MSG.OPEN_MAP, {}); return; }
    if (this.role === 'trophies') { this.react(this.markerColor, 1.04); services.bus.emit(MSG.OPEN_BAG, 'trophies'); return; }
    if (this.role === 'bed') {
      this.react(this.markerColor, 1.04);
      if (this.game?.dreamDue && sc.prologue?.sleep(this)) return;   // этап 8: сон Ясны, утром — капля сна
      sc.heroSay?.(this.game?.dreamsOpen ? 'Сегодняшний сон уже приснился. Новый — завтра.' : 'Сон подождёт до ночи. Сначала — дела.');
    }
  }

  // ------------------------------------------------------------------ печь и кот
  buildStove() {
    const sc = this.scene, c = this.cfg.cat || {};
    sc.addGlow(this.x, this.baseY - 42, STOVE, 0.34, this, 0.95);
    if (!sc.textures.exists(c.texture || 'npc_cat_keeper')) return;
    this.cat = sc.add.image(this.x + (c.dx ?? -12), this.baseY + (c.dy ?? -100), c.texture || 'npc_cat_keeper').setOrigin(0.5, 1).setDepth(this.sprite.depth + 0.6);
    this.cat.setDisplaySize(...(c.size || [34, 63]));
    this.catScale = { x: this.cat.scaleX, y: this.cat.scaleY };
    sc.tweens.add({ targets: this.cat, scaleY: this.catScale.y * 1.03, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.extra.push(this.cat);
  }

  petCat() {
    const sc = this.scene, g = this.game, w = services.state;
    services.audio.play('purr');
    if (this.cat?.active) {
      sc.floatText?.(this.cat.x, this.cat.y - this.cat.displayHeight - 4, '♥', 0xff8fb0, 30, 1100);
      sc.tweens.add({ targets: this.cat, scaleX: this.catScale.x * 1.08, scaleY: this.catScale.y * 0.94, duration: 110, yoyo: true, ease: 'Quad.easeOut' });
    }
    if (!g.prologueDone || g.storyStep?.id === 'p7_well') {
      const hints = {
        p3_badger: 'Терновник у крыльца боится Огня. Подойди поближе и попробуй.',
        p4_fight: 'За спиной! Куст-воришка!',
        p5_seal: 'Примени Взгляд у порога. Видишь лиловый знак? Коснись его.',
        p7_well: 'Селена зовёт тебя к колодцу. Знаешь, я бы тоже взял с собой в лес помощника.',
        p8_book: 'Слышишь шелест? Это книга Ясны сама листает страницы.',
        p8_herbs: 'Поищи лунную траву у забора или загляни в сундук.',
        p8_brew: 'Котёл тут, у печки. Сюда и положи травы.',
        p8_fire: 'Ясна держала рунную пыль между страницами Книги. Загляни в раздел «Силы».',
        p9_tikhon: 'Отогрей засов на калитке Огнём. Только целься пониже, там с той стороны у пекаря нос!',
      };
      const hint = hints[g.storyStep?.id];
      if (hint) { services.bus.emit(MSG.CAT_SAY, hint, 'proud'); return; }
    }
    const bag = g.bagView();
    let view = null;
    try { view = journalView(services); } catch { view = null; }   // журнал собирается из мира; без него кот просто болтает
    const line = stoveLine({
      bagFull: bag.used >= bag.capacity * 0.85,
      ready: !!view?.side?.some((s) => s.ready),
      canUpgradePower: !!g.canUpgradeAnyPower,
      wellOpen: g.hubRevealed('well'),
      wellSongs: g.data.wellSongs || 0,
      manaLow: vitals.mana(w) < vitals.maxMana(w) * 0.5,   // null в сохранении — полный запас
      seed: (this.petN = (this.petN || 0) + 1),
    });
    services.bus.emit(MSG.CAT_SAY, line.text, line.mood);
  }

  // ------------------------------------------------------------------ полка трофеев
  /** Ярус полки: 1 — полочка на стене над печью, 2 — стеллаж, 3 — стена трофеев (config/hub.js TROPHY_TIERS). */
  shelfTier() { return trophyTier((this.game?.data?.trophies || []).length); }
  /** Где стоят доски (смещение вверх от основания) и сколько полка занимает по высоте. */
  shelfGeom(tier = this.shelfTier()) {
    if (tier.planks <= 1) return { planks: [-36], top: -92, frame: false };
    const planks = Array.from({ length: tier.planks }, (_, i) => -12 - i * 54);
    return { planks, top: planks[planks.length - 1] - 56, frame: true, crest: tier.planks >= 3 };
  }
  shelfHeight() { return -this.shelfGeom().top; }

  /**
   * Полка рисуется заново. Полочка — доска на кронштейнах на стене; стеллаж и стена трофеев — стоят на полу у стены,
   * как книжная полка слева. Под инеем доска бледная, с наледью и сосульками. pop — последний трофей «впрыгивает».
   */
  drawShelf(pop = false) {
    const sc = this.scene;
    this.shelf?.destroy(true);
    const list = this.game?.data?.trophies || [];
    const fr = this.frozen();
    const tier = this.shelfTier();
    const geo = this.shelfGeom(tier);
    const w = this.cfg.shelf?.w || 130, half = w / 2;
    const c = sc.add.container(this.x, this.baseY).setDepth(DEPTH.mainBase + this.baseY - 2);
    const g = sc.add.graphics();
    const C = fr
      ? { dark: 0x7f97ab, wood: 0xb9cddd, light: 0xeaf4ff, under: 0x6d8599, back: 0x8ea6ba }
      : { dark: 0x3a2414, wood: 0x8a5a30, light: 0xd6a060, under: 0x4a2c16, back: 0x5a3a20 };
    if (geo.frame) {
      // стеллаж: тень, задняя стенка, стойки, карниз
      const top = geo.top;
      g.fillStyle(0x000000, 0.25).fillRect(-half - 4, top + 6, w + 12, -top - 2);
      g.fillStyle(C.back, 0.96).fillRect(-half, top, w, -top);
      g.fillStyle(0x000000, 0.18);
      for (let x = -half + 18; x < half; x += 22) g.fillRect(x, top + 4, 2, -top - 6);   // доски задней стенки
      g.fillStyle(C.dark, 1).fillRect(-half - 8, top - 4, 10, -top + 4).fillRect(half - 2, top - 4, 10, -top + 4);
      g.fillStyle(C.wood, 1).fillRect(-half - 12, top - 10, w + 24, 9);
      g.fillStyle(C.light, 1).fillRect(-half - 12, top - 10, w + 24, 2);
      if (geo.crest) {
        g.fillStyle(C.wood, 1).fillTriangle(-30, top - 10, 30, top - 10, 0, top - 30);
        g.fillStyle(0xffd38a, 1).fillCircle(0, top - 18, 6);
        g.fillStyle(C.wood, 1).fillCircle(3, top - 20, 5);   // месяц
      }
    }
    for (const y of geo.planks) {
      if (!geo.frame) {
        // кронштейны на стене
        g.fillStyle(C.dark, 1).fillTriangle(-half + 10, y + 2, -half + 26, y + 2, -half + 12, y + 18).fillTriangle(half - 10, y + 2, half - 26, y + 2, half - 12, y + 18);
      }
      g.fillStyle(0x000000, 0.22).fillRect(-half - 2, y + 3, w + 6, 6);
      g.fillStyle(C.under, 1).fillRect(-half - 4, y - 2, w + 8, 6);
      g.fillStyle(C.wood, 1).fillRect(-half - 4, y - 8, w + 8, 7);
      g.fillStyle(C.light, 1).fillRect(-half - 4, y - 8, w + 8, 2);
      if (fr) {
        // наледь сверху и сосульки снизу
        g.fillStyle(0xffffff, 0.95).fillRoundedRect(-half - 6, y - 12, w + 12, 5, 2);
        g.fillStyle(0xf2f8ff, 0.9);
        for (let x = -half + 6, i = 0; x < half - 4; x += 15, i++) g.fillTriangle(x, y + 4, x + 6, y + 4, x + 3, y + 10 + (i % 3) * 4);
      }
    }
    c.add(g);
    this.shownTrophies = fr ? -1 : list.length;
    if (!fr) {
      const per = tier.perPlank;
      list.slice(0, geo.planks.length * per).forEach((id, i) => {
        const row = Math.floor(i / per), col = i % per;
        const x = -half + (w / per) * (col + 0.5), y = geo.planks[row] - 8;
        const key = TROPHIES[id]?.icon;
        if (!key || !sc.textures.exists(key)) return;
        // трофей — на резной дощечке с золотым ободком, как охотничий трофей на стене
        const item = sc.add.container(x, y);
        const glow = sc.add.image(0, -22, 'fx_glow').setTint(0xffd38a).setBlendMode('ADD').setAlpha(0.3).setScale(0.5);
        const plaque = sc.add.graphics();
        plaque.fillStyle(0x000000, 0.3).fillRoundedRect(-19, -44, 40, 46, 12);
        plaque.fillStyle(0xd4a44c, 1).fillRoundedRect(-20, -46, 40, 46, 12);
        plaque.fillStyle(0x4a2c16, 1).fillRoundedRect(-17, -43, 34, 40, 10);
        plaque.fillStyle(0x6b4424, 1).fillRoundedRect(-17, -43, 34, 12, { tl: 10, tr: 10, bl: 0, br: 0 });
        const ic = sc.add.image(0, -23, key);
        const k = 36 / Math.max(ic.width, ic.height, 1);
        ic.setScale(k);
        item.add([glow, plaque, ic]);
        c.add(item);
        if (pop && i === list.length - 1) {
          item.setScale(0.2);
          sc.tweens.add({ targets: item, scale: 1, duration: 420, ease: 'Back.easeOut' });
          sc.time.delayedCall(140, () => { sc.twinkle?.(this.x + x, this.baseY + y - 24, 0xffe6a8); sc.addFlash?.(this.x + x, this.baseY + y - 22, 0xffd38a); });
        }
      });
    }
    // В расписной хижине полки уже есть на задней стене. До первого трофея
    // видна только тонкая корка инея, а не белая полоса поперёк банок.
    if (fr && sc.textures.exists('yasna_hut_cutaway')) c.setAlpha(.26);
    this.shelf = c;
  }

  // ------------------------------------------------------------------ Лунный колодец и Селена
  buildWell() {
    this.wellGlow = this.scene.addGlow(this.x, this.baseY - 46, MOON, 0.3, this, 1.05);
  }

  wellAmbient() { for (const g of this.glows || []) g.setVisible(true); }

  /**
   * Селена проступает рядом с колодцем; камера чуть приближается и поднимает колодец в верхнюю треть экрана —
   * окно призыва снизу его не закрывает. Окно закрылось — камера возвращается к героине.
   */
  openWell() {
    const sc = this.scene;
    if (services.modalOpen) return;
    this.react(MOON, 1.04);
    services.audio.play('well_song');
    this.showSelena();
    const cam = sc.cameras.main;
    const zoom0 = sc.baseZoom || cam.zoom;
    const zoom = zoom0 * 1.25;
    const target = () => [this.x + 30, this.baseY - 75 + (cam.height / zoom) * 0.22];
    cam.stopFollow();
    cam.zoomTo(zoom, 520, 'Sine.easeInOut', true);
    cam.pan(...target(), 520, 'Sine.easeInOut', true);
    // окно поменяло размер (поворот, адресная строка) — взгляд остаётся на колодце
    sc.camHold = () => { cam.zoomEffect.reset?.(); cam.panEffect.reset?.(); cam.setZoom(zoom); cam.centerOn(...target()); };
    const off = services.bus.on(MSG.MODAL_CLOSED, () => {
      off();
      sc.camHold = null;
      this.hideSelena();
      if (!sc.player?.active || !sc.sys?.isActive()) return;
      cam.zoomTo(sc.baseZoom || zoom0, 420, 'Sine.easeInOut', true);
      cam.pan(sc.player.x, sc.player.y - sc.followOffsetY, 420, 'Sine.easeInOut', true, (c, p) => { if (p >= 1) sc.follow(); });
    });
    sc.events.once('shutdown', () => { off(); sc.camHold = null; });
    // этап 8: в прологе колодец сам выбирает зверя — три огонька, один из трёх (окно well_choice)
    if (sc.prologue?.wellChoicePending()) sc.prologue.openWellChoice();
    else services.bus.emit(MSG.OPEN_WELL);
    if (!services.modalOpen) { off(); sc.camHold = null; this.hideSelena(); cam.setZoom(zoom0); sc.follow(); }   // окно не открылось — всё как было
  }

  /** Дух колодца проступает рядом: лунное сияние, полупрозрачная фигура парит над травой, вокруг — искры. */
  showSelena() {
    const sc = this.scene, s = this.cfg.selena || {};
    if (this.selena?.active || !sc.textures.exists('npc_selena')) return;
    const x = this.x + (s.dx ?? 92), y = this.baseY + (s.dy ?? -4) - 14;
    this.selenaGlow = sc.add.image(x, y - 60, 'fx_glow').setTint(MOON).setBlendMode('ADD').setAlpha(0).setScale(1.7).setDepth(DEPTH.mainBase + y - 1);
    this.selena = sc.add.image(x, y + 10, 'npc_selena').setOrigin(0.5, 1).setAlpha(0).setTint(0xe4eeff).setDepth(DEPTH.mainBase + y);
    this.selena.setDisplaySize(80, 128);
    sc.tweens.add({ targets: this.selena, alpha: 0.92, y, duration: 700, ease: 'Sine.easeOut' });
    sc.tweens.add({ targets: this.selenaGlow, alpha: 0.6, duration: 700 });
    sc.time.delayedCall(720, () => {
      if (!this.selena?.active) return;
      sc.tweens.add({ targets: this.selena, y: y - 8, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      sc.tweens.add({ targets: this.selenaGlow, alpha: 0.38, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    });
    for (let i = 0; i < 8; i++) sc.time.delayedCall(i * 110, () => sc.twinkle?.(x + (Math.random() - 0.5) * 60, y - Math.random() * 110, 0xd8ecff));
    this.selenaMist = sc.time.addEvent({ delay: 420, loop: true, callback: () => { if (this.selena?.active) sc.twinkle?.(x + (Math.random() - 0.5) * 54, y - 10 - Math.random() * 100, 0xd8ecff); } });
  }

  hideSelena(now = false) {
    const s = this.selena, g = this.selenaGlow;
    this.selena = null; this.selenaGlow = null;
    this.selenaMist?.remove(false); this.selenaMist = null;
    if (!s) return;
    if (now || !s.scene) { s.destroy(); g?.destroy(); return; }
    s.scene.tweens.killTweensOf([s, g].filter(Boolean));
    s.scene.tweens.add({ targets: [s, g].filter(Boolean), alpha: 0, duration: 500, onComplete: () => { s.destroy(); g?.destroy(); } });
  }

  /** Призыв спет: колодец вспыхивает лунным светом (окно показывает, кто откликнулся). */
  summonFlash(isNew = false) {
    const sc = this.scene;
    if (!this.sprite.active) return;
    sc.addFlash?.(this.x, this.baseY - 70, MOON);
    sc.sparkleShower?.(this.x, this.baseY - 80, isNew ? 0xffe6a8 : MOON);
  }
}
