import { tickObjective, duplicatesFocus } from '../dom/objective.js';
import { T, fm, currentHeroId } from '../state/hero.js';
import Phaser from 'phaser';
import { VIEW, COLORS, CONTROLS } from '../config/game.config.js';
import { ABILITIES } from '../config/balance.abilities.js';
import { ENEMIES } from '../config/balance.enemies.js';
import { UPGRADES, ITEMS } from '../config/balance.progression.js';
import { MSG } from '../state/EventBus.js';
import { CHAPTER_1_FINAL } from '../config/events.js';
import { services, resetProgress, reloadToMenu } from '../services.js';
import { showProfile } from '../ui/accountUI.js';
import { showVictory } from '../ui/victoryUI.js';
import { showChat } from '../ui/ChatWindow.js';
import { showCovens } from '../ui/covenUI.js';
import { CovenService } from '../cloud/CovenService.js';
import { ChatService } from '../cloud/ChatService.js';
import { InputController } from '../systems/InputController.js';
import { ABILITY_ORDER } from '../systems/AbilitySystem.js';
import { SIGHT } from '../config/powers.js';
import { POTIONS } from '../config/resources.js';
import { itemName, ROMAN } from '../objects/InteractiveObject.js';
import { buildSettingsPanel } from '../ui/SettingsPanel.js';
import { UI } from '../config/ui.config.js';
import { addPanel, addDivider, addOrb, setOrb, addScreenVignette, addButton, drawPlate, releaseTexture } from '../ui/widgets.js';
import { addScrollViewport } from '../ui/scrollViewport.js';
import { windows08 } from '../ui/windows08.js';
import { hud082 } from '../ui/hud082.js';
import { windows09 } from '../ui/windows09.js';
import { windows17 } from '../ui/windows17.js';
import { windows19 } from '../ui/windows19.js';
import { windows23 } from '../ui/windows23.js';
import { windows27 } from '../ui/windows27.js';
import { windows28 } from '../ui/windows28.js';
import * as vitals from '../state/vitals.js';
import { addNoticeClose } from '../ui/noticeClose.js';
import { addCraftMedallion, setCraftMedallion, addSpeakerPortrait } from '../ui/witchcraftUI.js';
import { bindSceneViewport } from '../ui/viewport.js';
import { sapphires as sapphireText } from '../systems/wallet.js';

const FONT = UI.font;
const SH = UI.shadow;
const W = VIEW.width;
const H = VIEW.height;
const BAR_Y = 1096;          // верх зоны нижних кнопок (касания ниже — только кнопки)
const BTN_Y = UI.dock.buttonY;
const BTN_R = 58;
const TOAST_DEPTH = 20000;   // сообщения («не хватает…») лежат выше окон (10000), меню (9400+) и всего остального
const TOP_TAB_H = 68;        // высота вкладок одной строкой под заголовком окна (Журнал)
const SWAP_MS = 170;         // длительность плавной смены вкладки в окне
const hex = c => '#' + c.toString(16).padStart(6, '0');
const fmtTime = (ms) => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

/**
 * UIScene — всегда поверх игровых сцен. Верхний HUD (портрет, уровень, опыт, ресурсы, HP/мана), колонка «Журнал / Меню»,
 * плавающие кнопки даров, кнопка действия, джойстик, тосты и модальные окна (диалоги, изучение, сумка, меню, профиль).
 * Данные берёт из GameState (HP и мана — общие запасы героини, state/vitals.js) и abilityProvider активной сцены.
 */
export class UIScene extends Phaser.Scene {
  constructor() { super('UIScene'); }

  create() {
    this.viewport = bindSceneViewport(this, { hud: true });
    const { bus } = services;
    this.bus = bus;
    this.mode = 'exploration';
    this.modal = null;
    this.modalQueue = [];
    this.swapping = null;
    this.shuttingDown = false;
    this.toasts = [];
    this.touch = null;
    this.hudTimer = 0;

    this.buildVignette();
    this.buildTopHud();
    this.buildBottomBar();
    this.buildContextButton();
    this.buildJoystick();
    this.buildSideColumn();
    this.buildTutorial();
    this.buildV08Hud();
    this.buildV09();

    // Keep authored coordinates and masks intact; only their camera anchors move on resize.
    if (this.viewport) {
      const bottom = [this.bottomShade, this.ctx, this.sightBtn?.c, ...[...this.dock.map(s => s.btn), this.buttons.bag].flatMap(b =>
        [b.glow, b.orb, b.bg, b.icon, b.cd, b.cdText, b.lock, b.text, b.badge])].filter(Boolean);
      const top = [this.topShade, this.portraitGlow, this.portrait, this.portraitHit, this.syncDot,
        this.levelText, this.xpCaption, this.coinIcon, this.coinText, this.sapphireIcon, this.sapphireText,
        this.hpText, this.hpIcon, this.manaText, this.manaIcon, this.researchText,
        this.bookBtn.c, this.mapBtn.c, this.hpGlow, this.manaGlow, this.hintPlate,
        ...[this.xpBar, this.hpBar, this.manaBar].filter(Boolean).flatMap(b => [b.trough, b.fill, b.frame])].filter(Boolean);
      bottom.forEach(o => this.viewport.assign(o, 'bottom'));
      top.forEach(o => this.viewport.assign(o, 'top'));
    }

    this.controls = new InputController(this, bus, services.input, {
      isModal: () => !!this.modal || services.modalOpen,
      onModalPrimary: () => this.pressModalButton(true),
      onEscape: () => {
        const dom = this.registry.get('ui');   // новая версия: окно прототипа поверх мира закрывается первым
        if (this.modal) this.pressModalButton(false);
        else if (dom?.modal) dom.closeModal();
        else this.openBook();   // новая версия (этап 4): меню нет — Esc открывает Книгу
      },
      onSight: () => { if (!this.modal && this.mode === 'exploration') this.pressSight(); },
      dockIds: () => this.dockIds(),
    });
    this.setupPointer();

    bus.on(MSG.TOAST, this.toast, this);
    bus.on(MSG.DIALOG, this.openModal, this);
    bus.on(MSG.QUEST_CHANGED, this.refreshQuest, this);
    bus.on(MSG.HUD_REFRESH, this.refreshHud, this);
    // Новая версия: уровень, опыт и монеты живут в хранилище отряда — HUD обновляется по его изменениям и после боя
    const offGame = services.game.subscribe(() => { if (this.sys.isActive()) this.refreshTopHud(); });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, offGame);
    this.events.on(Phaser.Scenes.Events.WAKE, () => this.refreshHud());
    bus.on(MSG.ZONE_CHANGED, this.onZone, this);
    bus.on(MSG.FOCUS_CHANGED, this.onFocus, this);
    bus.on(MSG.UI_MODE, this.setMode, this);
    bus.on(MSG.OPEN_UPGRADE, this.openUpgrade, this);
    bus.on(MSG.OPEN_BAG, (tab) => this.openBag(typeof tab === 'string' ? tab : 'bag'), this);   // этап 6: полка трофеев открывает «Трофеи»
    bus.on(MSG.OPEN_CHEST, () => this.openBag('chest'), this);   // этап 5: сундук дома
    bus.on(MSG.OPEN_WELL, () => this.openWell(), this);          // этап 6: Лунный колодец во дворе
    bus.on(MSG.CAT_SAY, (text, mood) => this.catSay(text, mood), this);   // этап 6: кот Варфоломей — одна строка
    bus.on(MSG.OPEN_SHOP, () => this.openShop('Лавка Бориса'), this);   // v0.20.0
    bus.on(MSG.OPEN_WALLET, () => this.openWallet(), this);
    bus.on(MSG.OPEN_DAILY, () => this.openDaily(), this);   // v0.23.0: доска поручений
    bus.on(MSG.OPEN_COVENS, () => this.openCovens(), this);   // v0.25.0: Ковены
    bus.on(MSG.OPEN_MAP, (o) => this.openMap(o || {}), this);  // v0.27.0: карта мира
    bus.on(MSG.OPEN_BOOK_TAB, (t) => this.openBook(t || 'journal'), this);   // этап 8: Книга на закладке
    // Новая версия (этап 3): «Дары» первой версии — теперь страница «Силы» Книги
    bus.on(MSG.OPEN_GIFTS, () => this.openPowers(), this);
    this.input.keyboard?.on('keydown-G', () => { if (!this.modal && this.mode === 'exploration') this.openPowers(); });
    bus.on(MSG.REWARD, this.onReward, this);
    bus.on(MSG.FINAL_SCREEN, this.openFinal, this);
    bus.on(MSG.WORLD_EVENT, this.onWorldEvent, this);
    bus.on(MSG.TUTORIAL, this.onTutorial, this);
    bus.on(MSG.OPEN_PAUSE, () => this.openBook(), this);
    bus.on(MSG.CONTEXT_ACTION, () => { const t = services.tutorial; t.complete('interact'); if (this.focusInfo?.ability === 'telekinesis') t.complete('telekinesis'); }, this);
    bus.on(MSG.ABILITY_USE, (id) => { if (this.mode === 'exploration' && (id === 'telekinesis' || id === 'fire')) services.tutorial.complete(id); }, this);
    const offAcc = services.session?.onChange((r) => { if (r === 'saving' || r === 'profile' || r === 'registered') this.refreshHud(); });
    this.events.once('shutdown', () => { this.shuttingDown = true; if (this.modal?.victory) this.modal.destroy?.(); this.chatWindow?.close(); bus.offContext(this); offAcc?.(); });

    this.refreshQuest();
    this.refreshHud();
    // Цель на экране не висит и при входе не показывается (дизайн, раздел 11): уведомление — только при смене цели,
    // полный текст — в Книге → «Журнал».
    this.input.keyboard?.on('keydown-M', () => { if (!this.modal && !services.modalOpen && this.mode === 'exploration') this.openMap(); });
    // Книга (DOM) зовёт окна мира: настройки звука и подсказок, профиль героини, сброс прогресса
    const domUi = this.registry.get('ui');
    if (domUi) {
      domUi.worldCtx = {
        ...domUi.worldCtx,
        openSettings: () => this.openSettings(),
        openProfile: () => this.openHeroProfile(),
        confirmReset: () => this.confirmReset(),
        toast: (text) => this.toast(text),
        drink: (id) => this.drinkForBag(id),   // этап 5: зелья маны мира из Сумки
      };
    }
    services.audio.setMusic(services.mode === 'combat' ? 'combat' : 'explore');
    this.moveT = 0;
    // этап 8: подсказка «как идти» — когда ночь пролога кончилась и кот договорил (одна плашка за раз)
    if (services.game.prologueDone && services.tutorial.canShow('move')) {
      let tries = 0;
      const tryMove = () => {
        const busy = services.mode !== 'exploration' || this.mode !== 'exploration' || !!this.goalBanner || !!document.querySelector('.v2-story-open');
        if (!busy) services.tutorial.show('move');
        else if (++tries < 60) this.time.delayedCall(1000, tryMove);
      };
      this.time.delayedCall(1200, tryMove);
    }
  }

  onWorldEvent(key) {
    const { audio, tutorial } = services;
    if (key === 'fire_required_01') this.flashButton('fire');
    if (['unlock_telekinesis_1', 'unlock_fire_1', 'lunar_quest_complete', 'telekinesis_2_complete', 'unlock_seal_1', 'chapter_1_complete'].includes(key)) {
      audio.play('unlock_magic');
      audio.vibrate([30, 40, 30]);
    }
    if (key === 'unlock_fire_1') this.time.delayedCall(900, () => tutorial.show('fire'));
  }

  // ================================================================== построение
  buildVignette() {
    const vignette = addScreenVignette(this, W, H, 0.55).setDepth(-5);
    this.viewport?.cover(vignette);
  }

  /** Подсказка «если застряли» — под колонкой Журнал/Меню, на всю ширину. */
  layoutHint() {
    const h = Math.max(72, (this.hintText?.height || 0) + 24);
    if (this.hintPlate?.visible) this.hintPlate.setPosition(W / 2, this.fieldTop() + h / 2);
    this.questBottom = this.fieldTop() + (this.hintPlate?.visible ? h + 12 : 0);   // где начинаются тосты
  }

  /**
   * Крупные кнопки сил и Сумка прямо поверх мира. Новая версия (этап 3): слотов нет — в доке все открытые силы (до пяти)
   * с уровнем на значке; Сумка всегда справа; «Взгляд» — отдельная кнопка слева над доком.
   */
  buildBottomBar() {
    this.buttons = {};
    this.dock = [0, 1, 2, 3, 4].map((i) => {
      const slot = { id: null };
      slot.btn = this.makeButton(UI.dock.centers[0], BTN_Y, 'icon_fire', '', COLORS.fire, () => this.pressDock(i));
      slot.btn.badge = this.makeLevelBadge();
      return slot;
    });
    this.buttons.bag = this.makeButton(UI.dock.centers[3], BTN_Y, 'icon_bag', 'Сумка', COLORS.gold, () => this.bus.emit(MSG.OPEN_BAG));
    this.buildSightButton();
    this.refreshDock();
  }

  /**
   * Нажатие на кнопку силы. Слот читаем через this.dock (а не из замыкания на объект { id: null }): боевая сборка (Rollup) считала,
   * что slot.id всегда null, и вырезала нажатие — кнопки молчали. Проверка готовой сборки — tools/check-bundle.mjs.
   */
  pressDock(i) {
    const id = this.dock[i]?.id;
    if (id) this.bus.emit(MSG.ABILITY_USE, id);
  }

  /** Какие силы в доке: все открытые, по порядку сил. */
  dockIds() {
    return ABILITY_ORDER.filter((id) => services.state.isUnlocked(id)).slice(0, this.dock.length);
  }

  /** Раскладка: до трёх сил — крупные кнопки на местах первой версии, четыре-пять — плотнее; Сумка всегда на своём месте. */
  dockLayout(n) {
    const xs = UI.dock.centers;
    if (n <= 3) return { xs: xs.slice(0, n), size: UI.orb.ability, icon: UI.dock.icon, font: UI.type.small };
    const size = n === 4 ? 112 : 96;
    const first = size / 2 + 6, last = xs[3] - UI.orb.ability / 2 - size / 2 - 8;
    const step = (last - first) / (n - 1);
    return { xs: Array.from({ length: n }, (_, i) => Math.round(first + step * i)), size, icon: Math.round(size * 0.84), font: n === 4 ? 24 : 22 };
  }

  /** Значок уровня силы на кнопке. */
  makeLevelBadge() {
    const c = this.add.container(0, 0);
    const bg = this.add.circle(0, 0, 17, 0x24160d).setStrokeStyle(3, 0xe8c56a);
    const t = this.add.text(0, 1, '1', { fontFamily: FONT, fontSize: 20, fontStyle: 'bold', color: '#fbefd2' }).setOrigin(0.5);
    c.add([bg, t]);
    c.levelText = t;
    return c;
  }

  placeDockButton(b, x, size, iconSize, font) {
    b.x = x; b.r = size / 2 - 3;
    b.glow.setPosition(x, BTN_Y).setScale(1.5 * size / UI.orb.ability);
    b.orb.setPosition(x, BTN_Y).setDisplaySize(size, size);
    b.bg.setPosition(x, BTN_Y).setSize(size, size);
    // Phaser оставляет исходную прямоугольную зону даже при уменьшении картинки.
    b.bg.input?.hitArea?.setTo(0, 0, size, size);
    b.baseIconScale = iconSize / Math.max(b.icon.width, b.icon.height, 1);
    b.icon.setPosition(x, BTN_Y).setScale(b.baseIconScale);
    b.cdText.setPosition(x, BTN_Y);
    b.lock.setPosition(x + size * 0.27, BTN_Y - size * 0.27);
    b.text.setPosition(x, BTN_Y + size / 2 + 22).setFontSize(font);
    b.badge?.setPosition(x + size * 0.34, BTN_Y - size * 0.34);
  }

  setDockVisible(b, on) {
    for (const o of [b.glow, b.orb, b.icon, b.cd, b.cdText, b.text, b.badge]) o?.setVisible(on);
    b.lock.setVisible(false);
    if (on) b.bg.setInteractive({ useHandCursor: true }); else b.bg.disableInteractive();
  }

  /** Перестроить док, если открылась сила или поменялся уровень (this.buttons[id] — для подсказок обучения). */
  refreshDock() {
    const ids = this.dockIds();
    const key = ids.map((id) => `${id}:${services.abilities.level(id)}`).join();
    if (key === this.dockKey) return;
    const fresh = this.dockKey != null ? ids.filter((id) => !this.dockKey.split(',').some((k) => k.startsWith(`${id}:`))) : [];
    this.dockKey = key;
    for (const id of ABILITY_ORDER) delete this.buttons[id];
    const L = this.dockLayout(ids.length);
    this.dock.forEach((s, i) => {
      const id = ids[i] || null;
      const b = s.btn;
      s.id = id;
      this.setDockVisible(b, !!id);
      if (!id) return;
      b.icon.setTexture(`icon_${id}`);
      this.placeDockButton(b, L.xs[i], L.size, L.icon, L.font);
      b.color = COLORS[ABILITIES[id].color];
      b.glow.setTint(b.color);
      b.text.setText(ABILITIES[id].name);
      b.text.setScale(Math.min(1, (L.size + 2) / b.text.width));
      b.badge.levelText.setText(String(services.abilities.level(id)));
      this.buttons[id] = b;
    });
    for (const id of fresh) this.flashButton(id);   // новая сила вспыхивает в доке
  }

  /** «Взгляд»: всегда есть и бесплатен — подсвечивает рядом травы, тайники, следы и улики (ExplorationScene.castSight). */
  buildSightButton() {
    const x = 92, y = 980, size = 104;
    const c = this.add.container(x, y);
    const glow = this.add.image(0, 0, 'fx_glow').setTint(0xc9a2ff).setBlendMode('ADD').setScale(1.3).setAlpha(0.2);
    const orb = addCraftMedallion(this, 0, 0, size);
    const icon = this.add.image(0, -2, this.textures.exists(SIGHT.icon) ? SIGHT.icon : 'icon_inspect');
    icon.setScale(88 / Math.max(icon.width, icon.height, 1));
    const ring = this.add.graphics();
    const label = this.add.text(0, size / 2 + 6, SIGHT.name, { fontFamily: FONT, fontSize: UI.type.small, color: '#fbefd2', shadow: SH, stroke: '#120b07', strokeThickness: 4 }).setOrigin(0.5, 0);
    const hit = this.add.zone(0, 0, size + 12, size + 12).setInteractive({ useHandCursor: true });
    hit.on('pointerdown', () => { if (this.canOpenSide()) this.pressSight(); });
    c.add([glow, orb, icon, ring, label, hit]);
    this.sightBtn = { c, glow, orb, icon, ring, label, hit, size };
  }

  pressSight() {
    const b = this.sightBtn;
    if (!b) return;
    services.audio.play('ui_click');
    this.tweens.add({ targets: [b.orb, b.icon], scale: '*=0.92', duration: 70, yoyo: true });
    this.bus.emit(MSG.SIGHT);
  }

  /** Кнопка «Взгляда»: свечение, пока он действует, и тень отката. */
  updateSight(time) {
    const b = this.sightBtn;
    if (!b) return;
    const info = this.registry.get('sightProvider')?.() || { active: false, cooldownFrac: 0 };
    b.ring.clear();
    if (info.cooldownFrac > 0) {
      b.ring.fillStyle(0x000000, 0.5).slice(0, 0, b.size / 2 - 4, Phaser.Math.DegToRad(-90), Phaser.Math.DegToRad(-90 + 360 * info.cooldownFrac), false).fillPath();
    }
    b.icon.setAlpha(info.cooldownFrac > 0 && !info.active ? 0.6 : 1);
    // этап 8: шаг «чужая печать» — кнопка Взгляда зовёт сама (свет дышит и растёт), пока печать не осмотрена
    const call = !info.active && services.game?.storyStep?.id === 'p5_seal';
    b.glow.setAlpha(info.active ? 0.5 + Math.sin(time / 150) * 0.25 : call ? 0.6 + Math.sin(time / 220) * 0.35 : 0.2);
    b.glow.setScale(call ? 1.5 + Math.sin(time / 220) * 0.25 : 1.3);
  }

  makeButton(x, y, iconKey, label, color, onPress) {
    const glow = this.add.image(x, y, 'fx_glow').setTint(color).setBlendMode('ADD').setScale(1.5).setAlpha(0);
    const orb = addCraftMedallion(this, x, y, UI.orb.ability);
    const bg = this.add.zone(x, y, BTN_R * 2, BTN_R * 2);   // зона нажатия (прозрачная)
    const icon = this.add.image(x, y, iconKey);
    const baseIconScale = UI.dock.icon / Math.max(icon.width, icon.height, 1);
    icon.setScale(baseIconScale);
    const cd = this.add.graphics();
    const cdText = this.add.text(x, y, '', { fontFamily: FONT, fontSize: UI.type.body, color: '#fff', stroke: '#000', strokeThickness: 5 }).setOrigin(0.5);
    const lock = this.add.image(x + 34, y - 34, 'icon_lock').setScale(0.42).setVisible(false);
    const text = this.add.text(x, y + BTN_R + 22, label, { fontFamily: FONT, fontSize: UI.type.small, color: '#fbefd2', shadow: SH, stroke: '#120b07', strokeThickness: 4, wordWrap: { width: 156 }, align: 'center' }).setOrigin(0.5);
    bg.setInteractive({ useHandCursor: true });
    bg.on('pointerdown', () => {
      if (!this.canOpenSide()) return;
      services.audio.play('ui_click');
      this.tweens.add({ targets: [orb, icon], scale: '*=0.92', duration: 70, yoyo: true });
      onPress();
    });
    return { x, y, glow, orb, bg, icon, cd, cdText, lock, text, color, baseIconScale };
  }

  buildContextButton() {
    const x = 610, y = 978;
    this.ctx = this.add.container(x, y).setVisible(false);
    this.ctxGlow = this.add.image(0, 0, 'fx_glow').setBlendMode('ADD').setScale(1.4).setAlpha(0.6);
    this.ctxBg = addOrb(this, 0, 0, UI.orb.context, COLORS.gold);
    this.ctxIcon = this.add.image(0, -4, 'icon_hand');
    this.ctxIcon.setScale(60 / Math.max(this.ctxIcon.width, this.ctxIcon.height, 1));
    this.ctxPlate = this.add.graphics();
    this.ctxLabel = this.add.text(0, 76, '', { fontFamily: "'PT Sans', sans-serif", fontSize: 26, fontStyle: 'bold', color: '#fff2ce',
      align: 'center', wordWrap: { width: 366 }, stroke: '#1e1318', strokeThickness: 3 }).setOrigin(.5);
    this.ctx.add([this.ctxGlow, this.ctxBg, this.ctxIcon, this.ctxPlate, this.ctxLabel]);
    this.ctxBg.setInteractive({ useHandCursor: true });
    this.ctxBg.on('pointerdown', () => { if (this.canOpenSide()) this.bus.emit(MSG.CONTEXT_ACTION); });
  }

  buildJoystick() {
    this.joyBase = this.add.circle(0, 0, CONTROLS.joystickRadius, 0xffffff, 0.08).setStrokeStyle(3, COLORS.gold, 0.5).setVisible(false);
    this.joyKnob = this.add.circle(0, 0, 30, COLORS.gold, 0.45).setVisible(false);
  }

  // ================================================================== ввод (джойстик и тапы)
  setupPointer() {
    const joy = services.input.joy;
    this.input.on('pointerdown', (p, over) => {
      const point = this.viewport?.point(p, 'bottom') || p;
      if (this.modal || services.modalOpen || over.length || this.mode !== 'exploration' || point.y > BAR_Y) return;
      this.touch = { id: p.id, x: p.x, y: p.y, t: this.time.now, moved: false };
    });
    this.input.on('pointermove', (p) => {
      const t = this.touch;
      if (!t || p.id !== t.id || !p.isDown) return;
      const dx = p.x - t.x, dy = p.y - t.y;
      const d = Math.hypot(dx, dy);
      if (!t.moved && d > CONTROLS.tapMaxMove) {
        t.moved = true;
        const start = this.viewport?.point(t) || t;
        this.joyBase.setPosition(start.x, start.y).setVisible(true);
        this.joyKnob.setVisible(true);
      }
      if (!t.moved) return;
      const r = CONTROLS.joystickRadius;
      const k = d > r ? r / d : 1;
      const knob = this.viewport?.point({ x: t.x + dx * k, y: t.y + dy * k }) || { x: t.x + dx * k, y: t.y + dy * k };
      this.joyKnob.setPosition(knob.x, knob.y);
      if (d < CONTROLS.joystickDeadzone) { joy.x = 0; joy.y = 0; } else {
        const m = Math.min(1, d / r), f = Math.pow(m, CONTROLS.joystickCurve) / m;   // кривая отклика: направление то же, величина мягче у центра
        joy.x = (dx * k) / r * f; joy.y = (dy * k) / r * f;
      }
    });
    const end = (p) => {
      const t = this.touch;
      if (!t || p.id !== t.id) return;
      if (!t.moved && this.time.now - t.t <= CONTROLS.tapMaxMs) this.bus.emit(MSG.WORLD_TAP, { x: p.x, y: p.y });
      this.touch = null;
      joy.x = 0; joy.y = 0;
      this.joyBase.setVisible(false); this.joyKnob.setVisible(false);
    };
    this.input.on('pointerup', end);
    this.input.on('pointerupoutside', end);
  }

  resetJoystick() {
    this.touch = null;
    services.input.joy.x = 0; services.input.joy.y = 0;
    this.joyBase.setVisible(false); this.joyKnob.setVisible(false);
  }

  // ================================================================== обновление
  setMode(mode) {
    this.mode = mode;
    if (mode === 'combat') this.chatWindow?.close();
    if (mode === 'combat') {
      this.toasts.forEach(t => t.destroy());
      this.toasts = []; // exploration notifications must not follow the player into battle
    }
    this.resetJoystick();
    this.ctx.setVisible(false);
    this.buttons.bag.bg.disableInteractive();
    if (mode === 'exploration') this.buttons.bag.bg.setInteractive({ useHandCursor: true });
    this.buttons.bag.orb.setAlpha(mode === 'exploration' ? 1 : 0.4);
    this.buttons.bag.icon.setAlpha(mode === 'exploration' ? 1 : 0.4);
    if (mode === 'combat') { this.goalBanner?.destroy(); this.goalBanner = null; }
    this.layoutSideColumn();
    const { audio, tutorial } = services;
    audio.setMusic(mode === 'combat' ? 'combat' : 'explore');
    if (mode !== 'combat') audio.lowHp = false;
    if (tutorial.active && (mode === 'combat') !== (tutorial.active === 'combat_warning')) tutorial.hide();
    if (mode === 'exploration' && services.game.prologueDone && services.state.data.stats.combats.length && tutorial.canShow('bag')) {
      this.time.delayedCall(2500, () => { if (this.mode === 'exploration' && !tutorial.active) tutorial.show('bag'); });
    }
    this.refreshQuest();
  }

  onZone(zone) {
    if (this.zoneName && this.zoneName !== zone.name) services.audio.play('zone');
    this.zoneName = zone.name;
    this.refreshQuest();
    if (!services.game.prologueDone && ['A', 'B'].includes(zone.id)) return;
    if (this.zoneBanner) { this.tweens.killTweensOf(this.zoneBanner); this.zoneBanner.destroy(); }
    const t = this.add.container(308, UI.hud.top + 32).setAlpha(0);
    t.add(this.add.text(0, 0, zone.name, { fontFamily: FONT, fontSize: UI.type.title, color: COLORS.textGold, stroke: '#000', strokeThickness: 7 }).setOrigin(0.5));
    // этап 7: у участков края вторая строка — поляна («Ручей у опушки» / «Светлячковая опушка»)
    if (zone.sub) t.add(this.add.text(0, 40, zone.sub, { fontFamily: FONT, fontSize: UI.type.body, color: '#e8dcc0', stroke: '#000', strokeThickness: 6 }).setOrigin(0.5));
    // Над маршрутом, рядом с Картой. На высоком экране подпись не сползает к центру.
    const widest = Math.max(...t.list.map(o => o.width));
    t.setScale(Math.min(1, 566 / widest));
    this.viewport?.assign(t, 'top');
    this.zoneBanner = t;
    this.tweens.add({ targets: t, alpha: 1, duration: 300, yoyo: true, hold: 1200, onComplete: () => {
      t.destroy(); if (this.zoneBanner === t) this.zoneBanner = null;
    } });
  }

  /** Когда сюжет даёт цель, короткая запись живёт на HUD, полный текст — в Журнале. */
  refreshQuest() {
    const text = services.quests.objectiveText();
    const prev = this.lastObjective;
    this.lastObjective = text;
    // плашка «Новая цель» — только при смене шага; счётчики вроде «(2/3)» её не вызывают
    const stepId = services.quests.currentStep().id;
    const stepChanged = this.lastObjectiveStep !== undefined && this.lastObjectiveStep !== stepId;
    this.lastObjectiveStep = stepId;
    this.hintPlate?.setVisible(this.mode !== 'combat' && !!this.hintText?.text);
    this.refreshV08Hud();
    this.layoutHint();
    if (!services.game.prologueDone && /^p[3-9]_/.test(stepId)) return;
    if (prev && prev !== text && stepChanged && this.mode !== 'combat') {
      services.audio.play('quest_update', { minGap: 600 });
      if (!this.registry.get('ui')?.worldCtx?.objective?.()) this.showGoalBanner(text);
    }
  }

  refreshHud() {
    this.syncSideColumn?.();
    this.refreshTopHud();
    this.refreshSideBadge();
    this.lastHs = services.state.heroStats();
  }

  onFocus(info) {
    this.focusInfo = info;
    if (!info || this.mode !== 'exploration') { this.ctx.setVisible(false); return; }
    this.ctx.setVisible(true);
    this.ctxIcon.setTexture(info.icon);
    this.ctxIcon.setScale(60 / Math.max(this.ctxIcon.width, this.ctxIcon.height, 1));
    setOrb(this.ctxBg, this, info.color, UI.orb.context, false);
    this.ctxGlow.setTint(info.color);
    this.ctxLabel.setText(info.label);
    // v0.9: подпись с ценой («Сдвинуть · 12 маны») не выходит за правый край экрана
    const width = this.ctxLabel.width + 26, height = this.ctxLabel.height + 8;
    const x = Math.min(0, W - 12 - this.ctx.x - width / 2);
    const y = Math.min(77, BTN_Y - BTN_R - this.ctx.y - height / 2 - 8);
    this.ctxLabel.setPosition(x, y);
    this.ctxPlate.clear().fillStyle(0x181219, .88).fillRoundedRect(x - width / 2, y - height / 2, width, height, 12);
    this.tweens.killTweensOf(this.ctx);
    this.ctx.setScale(.86);
    this.tweens.add({ targets: this.ctx, scale: 1, duration: 160, ease: 'Sine.easeOut' });
    const t = services.tutorial;
    if (info.ability === 'telekinesis' && services.abilities.isUnlocked('telekinesis')) t.show('telekinesis');
    else if (!info.ability && services.game.prologueDone) t.show('interact');   // этап 8: на крыльце ведёт кот
  }

  flashButton(id) {
    const b = this.buttons[id];
    if (!b) return;
    this.tweens.add({ targets: b.glow, alpha: { from: 0.9, to: 0 }, duration: 500, repeat: 2 });
  }

  update(time, delta) {
    this.controls.update();
    if (this.modal) { services.input.move.x = 0; services.input.move.y = 0; }

    // Мана — запас героини в мире (новая версия, этап 3: здоровья в мире нет — бой идёт отрядом)
    const hud = vitals.view(services.state);
    this.updateV09(delta / 1000);
    this.manaBar.setFraction(hud.mana / hud.maxMana);
    this.hudTimer -= delta;
    if (this.hudTimer <= 0) {
      this.hudTimer = 100;
      this.manaText.setText(`${Math.floor(hud.mana)} / ${hud.maxMana}`);
    }

    // кнопки сил
    const prov = this.registry.get('abilityProvider');
    this.refreshDock();
    for (const { id, btn: b } of this.dock) {
      if (!id) continue;
      const st = prov ? prov(id) : { state: 'ready' };
      b.icon.setAlpha(st.state === 'nomana' ? 0.45 : st.state === 'casting' ? 0.55 : 1);
      b.cd.clear();
      if (st.state === 'cooldown') {
        b.cd.fillStyle(0x000000, 0.6).slice(b.x, BTN_Y, b.r || BTN_R - 3, Phaser.Math.DegToRad(-90), Phaser.Math.DegToRad(-90 + 360 * st.cdFrac), false).fillPath();
        b.cdText.setText(st.cdLeft.toFixed(st.cdLeft < 1 ? 1 : 0));
      } else b.cdText.setText(st.state === 'casting' ? '…' : '');
      if (st.suggested) b.glow.setAlpha(0.45 + Math.sin(time / 140) * 0.25);
      else if (!b.glow.isTweening) b.glow.setAlpha(Math.max(0, b.glow.alpha - 0.05));
    }
    this.updateSight(time);
    if (this.ctx.visible) this.ctxGlow.setAlpha(0.45 + Math.sin(time / 200) * 0.2);
    this.updateDialogue(delta);
    this.layoutNotices(delta);
    this.updateTutorial(time, delta);

  }

  /**
   * Только одно обращение к игроку. Каждая подсказка привязана к одной камере даже на 19.5:9.
   * Пока поверх мира открыто окно, не списываем время показа спутника и добычи.
   */
  layoutNotices(delta) {
    const dom = this.registry.get('ui');
    const free = this.mode === 'exploration' && services.mode === 'exploration' && !this.modal && !services.modalOpen && !dom?.modal;
    this.goalBanner?.setVisible(free);
    const goal = free && !!this.goalBanner;
    if (this.goalBanner?.timer) this.goalBanner.timer.paused = !goal;
    const card = dom?.tickCompanionCard?.(free && !goal && !dom.toast, delta);
    const ready = free && !goal && !card && !dom?.toast;
    const toast = this.toasts[0];
    const tut = ready && !!this.tutHint && !toast;
    this.tut.setVisible(tut);
    this.hintPlate.setVisible(ready && !tut && !toast && !!this.hintText.text);
    const quiet = ready && !tut && !toast && !this.hintPlate.visible;
    const world = this.scene.get('ExplorationScene');
    const speech = world?.speech;
    speech?.c.setVisible(quiet);
    const objective = tickObjective(dom, quiet, this.time.now);
    const focus = world?.interaction?.focus;
    if (this.mode === 'exploration' && focus && this.focusInfo) {
      this.ctx.setVisible(free && !duplicatesFocus(objective && dom.displayedObjective, focus.id, this.focusInfo.label));
    }
    this.zoneBanner?.setVisible(quiet && !speech && !objective);
    this.layoutHint();
    const noticeBottom = goal ? UI.hud.top + this.goalBanner.noticeHeight : card ? 422 : objective ? 392 : tut ? UI.hud.top + this.tutHeight : 0;
    this.questBottom = Math.max(this.questBottom, noticeBottom + 12);
    if (!toast) return;
    const show = ready || (!!this.modal && toast.inModal === this.modal);
    toast.setVisible(show);
    if (!show) return;
    const top = this.modal ? 24 : UI.hud.top;
    toast.setY(top + toast.toastHeight / 2);
    this.questBottom = Math.max(this.questBottom, top + toast.toastHeight + 12);
    toast.msLeft -= delta;
    if (toast.msLeft <= 0) this.dropToast(toast);
  }

  // ================================================================== тосты и награды
  toast(text, color = 0xf1e3c2) {
    text = T(text);
    const now = this.time.now;
    if (!text || this.mode === 'combat' || (this.lastToast?.text === text && now - this.lastToast.t < 1500)) return;
    this.lastToast = { text, t: now };
    const label = this.add.text(-30, 0, text, { fontFamily: "'PT Sans', sans-serif", fontSize: UI.type.body,
      color: hex(color), align: 'center', wordWrap: { width: 460 }, shadow: SH }).setOrigin(0.5);
    const height = Math.max(76, label.height + 24), width = Math.min(576, label.width + 112);
    const bg = drawPlate(this.add.graphics(), width, height, { accent: color, fill: 0x141118, alpha: .95 });
    const c = this.add.container(308, UI.hud.top + height / 2, [bg, label]).setDepth(TOAST_DEPTH).setVisible(false);
    c.toastHeight = height;
    c.msLeft = 1850 + text.length * 22 + (color === COLORS.danger ? 1200 : 0);
    c.inModal = this.modal;
    addNoticeClose(this, c, () => this.dropToast(c), { x: width / 2 - 36 });
    if (!this.modal) this.viewport?.assign(c, 'top');
    if (this.modal || color === COLORS.danger) {
      this.toasts[0]?.setVisible(false);
      this.toasts.unshift(c);
    } else this.toasts.push(c);
    if (this.toasts.length > 4) this.dropToast(this.toasts[1]);
  }

  dropToast(c) {
    if (!this.toasts.includes(c)) return;
    this.toasts = this.toasts.filter(t => t !== c);
    c.destroy();
  }

  onReward({ granted, levelUps = [] }) {
    if (granted) {
      const gains = [];
      if (granted.sapphires) gains.push(`+${sapphireText(granted.sapphires)}`);
      if (granted.heroXP) gains.push(`+${granted.heroXP} опыта`);
      for (const [k, v] of Object.entries(granted.items || {})) gains.push(`+${v} ${itemName(k)}`);
      if (gains.length) this.toast(gains.join('  ·  '), 0xffe6ae);
    }
    for (const lv of levelUps) this.toast(`★ Новый уровень ${lv.level}! ${lv.note || ''}`, COLORS.gold);
    if (levelUps.length) { services.audio.play('level_up'); services.audio.vibrate([40, 30, 80]); this.levelFx(); }
    else if (granted && Object.keys(granted.items || {}).length) services.audio.play('coin');
    this.refreshHud();
  }

  // ================================================================== модальные окна
  /** opts: { title, text, color, buttons: [{ label, primary, onClick }] } */
  openModal(opts) {
    if (this.modal) { this.modalQueue.push(opts); return; }
    const swap = this.swapping; this.swapping = null;   // окно, которое сейчас сменяется этим (вкладка / обновление)
    if (opts.victory) { this.dropSwap(swap); this.openVictory(opts); return; }
    // v0.9.2: заголовок, текст и кнопки могут иметь варианты для ведьмы / колдуна
    opts = { ...opts, title: T(opts.title), text: T(opts.text), buttons: opts.buttons?.map(b => ({ ...b, label: T(b.label) })) };
    services.modalOpen = true;
    this.resetJoystick();
    const stopVoice = !opts.silent && services.audio.speak(opts.text, 0.14);
    if (!opts.silent && !stopVoice) services.audio.play(opts.final ? 'victory' : 'modal_open');
    const color = opts.color ?? COLORS.gold, pw = 664, inset = opts.worldMap ? 16 : 32, cw = opts.worldMap ? pw - 32 : pw - 80;
    const left = (W - pw) / 2;
    // c — окно целиком; затемнение лежит в c отдельно от body (всё остальное), чтобы при смене вкладки оно не мигало
    const c = this.add.container(0, 0).setDepth(10000);
    if (stopVoice) c.once('destroy', stopVoice);
    const overlay = swap?.overlay ?? this.add.rectangle(0, 0, W, H, 0x151121, 0.72).setOrigin(0).setInteractive();
    const body = this.add.container(0, 0);
    const title = this.add.text(W / 2, 0, opts.title || '', { fontFamily: FONT, fontSize: UI.type.title, fontStyle: 'bold', color: hex(color), align: 'center', wordWrap: { width: pw - 64 }, shadow: SH }).setOrigin(0.5, 0);
    const content = this.add.container(0, 0);
    let contentH = 0;
    if (opts.text) {
      // Тихон-пекарь и городской тёзка используют разные портреты.
      const key = opts.portrait === 'portrait_tikhon' ? 'ch1_portrait_tikhon' : opts.portrait;
      const portrait = key && this.textures.exists(key) ? addSpeakerPortrait(this, key, 136) : null;
      const textX = portrait ? 152 : 0;
      const line = this.add.text(textX, 0, opts.text, { fontFamily: "'PT Sans', sans-serif", fontSize: UI.type.body,
        color: COLORS.text, wordWrap: { width: cw - textX }, lineSpacing: 5, shadow: SH });
      contentH = Math.max(line.height, portrait?.displayHeight || 0);
      if (portrait) content.add(portrait);
      content.add(line.setY((contentH - line.height) / 2));
      contentH += 24;
    }
    if (opts.content) contentH += opts.content.build(content, 0, contentH, cw);
    const buttons = opts.buttons?.length ? opts.buttons : [{ label: 'Закрыть', primary: true }];
    const btnH = UI.touch.button;
    const vertical = !!opts.vertical;
    const btnBlock = vertical ? buttons.length * (btnH + 16) - 16 : btnH;
    const tabBlock = opts.tabs?.length ? Math.ceil(opts.tabs.length / 2) * (btnH + 12) + 12 : 0;
    // topTabs — вкладки одной строкой под заголовком (Журнал); tabs — крупные кнопки внизу (котёл, сумка)
    const topTabH = opts.topTabs?.length ? TOP_TAB_H + 22 : 0;
    const headerH = 32 + title.height + 30 + topTabH, footerH = btnBlock + (opts.worldMap ? 58 : 70) + tabBlock;
    // fullHeight — окно всегда одной высоты (Журнал): вкладки не «прыгают» при переключении
    const viewH = opts.fullHeight ? H - 112 - headerH - footerH : Math.min(contentH, H - 112 - headerH - footerH);
    const ph = headerH + viewH + footerH;
    const top = Math.max(56, (H - ph) / 2 - 24);
    const panel = addPanel(this, left, top, pw, ph, { accent: color, seed: 3 });
    title.setY(top + 32);
    c.add([overlay, body]);
    body.add([panel, title, addDivider(this, W / 2, top + headerH - 16 - topTabH, pw - 100, color)]);
    const scroll = addScrollViewport(this, body, content, { x: left + inset, y: top + headerH, width: cw, height: viewH, contentHeight: contentH });
    if (scroll.max) body.add(this.add.text(W / 2, top + headerH + viewH + 18, '↕ Проведите по содержимому', { fontFamily: FONT, fontSize: UI.type.small, color: COLORS.textDim }).setOrigin(0.5));
    if (opts.worldMap && !scroll.max) body.add(addDivider(this, W / 2, top + ph - btnBlock - 48, pw - 100, color));
    const by0 = top + ph - 24 - btnBlock + btnH / 2;
    const bw = vertical ? pw - 80 : (pw - 64 - (buttons.length - 1) * 16) / buttons.length;
    const views = buttons.map((b, i) => {
      const bx = vertical ? W / 2 : W / 2 + (i - (buttons.length - 1) / 2) * (bw + 16);
      const by = vertical ? by0 + i * (btnH + 16) : by0;
      const btn = addButton(this, bx, by, bw, btnH, b.label, {
        primary: !!b.primary, accent: b.primary ? color : null, fontSize: UI.type.body,
        onPress: () => { services.audio.play(b.primary ? 'ui_click' : 'ui_back'); this.closeModal(b); },
      });
      body.add(btn.parts); return { b, ...btn };
    });
    if (opts.topTabs?.length) {
      const n = opts.topTabs.length, gap = 10, tw = (pw - 64 - (n - 1) * gap) / n, ty = top + headerH - topTabH + TOP_TAB_H / 2 - 6;
      opts.topTabs.forEach((tab, i) => {
        const bt = addButton(this, left + 32 + tw / 2 + i * (tw + gap), ty, tw, TOP_TAB_H, tab.label, {
          primary: !!tab.selected, accent: tab.selected ? color : null, fontSize: UI.type.body,
          onPress: () => { if (!tab.selected) { services.audio.play('ui_click'); this.switchModal(tab.onClick); } },
        }); body.add(bt.parts);
      });
    }
    if (opts.tabs?.length) {
      const tw = (pw - 80) / 2, tabTop = top + ph - 24 - btnBlock - tabBlock;
      opts.tabs.forEach((tab, i) => {
        const bt = addButton(this, left + 36 + tw / 2 + (i % 2) * (tw + 8), tabTop + Math.floor(i / 2) * (btnH + 12) + btnH / 2, tw, btnH, tab.label, {
          primary: !!tab.selected, accent: tab.selected ? color : null, fontSize: UI.type.body,
          onPress: () => { if (!tab.selected) this.switchModal(tab.onClick); },
        }); body.add(bt.parts);
      });
    }
    this.modal = { swapFrom: swap?.from, container: c, body, overlay, buttons, views, scroll, top, height: ph, final: !!opts.final, tempKeys: [panel.texKey], opts };
    if (!swap) {
      c.setAlpha(0);
      this.tweens.add({ targets: c, alpha: 1, duration: 150 });
      this.bus.emit(MSG.MODAL_OPEN);
    } else if (swap.instant) {
      this.discardModalParts(swap.from);   // обновление того же окна: старое убираем в тот же кадр — мигать нечему
    } else {
      // смена вкладки: затемнение остаётся на месте, старое содержимое растворяется, новое проявляется
      body.setAlpha(0);
      this.tweens.add({ targets: body, alpha: 1, duration: SWAP_MS });
      this.tweens.add({ targets: swap.from.body, alpha: 0, duration: SWAP_MS, onComplete: () => this.discardModalParts(swap.from) });
    }
  }

  /** Убрать то, что осталось от старого окна после замены (прокрутка, объекты, текстуры панели — кроме тех, что берёт новое окно). */
  discardModalParts(old) {
    if (!old || old.discarded) return;
    old.discarded = true;
    this.tweens.killTweensOf(old.body);
    old.scroll?.destroy();
    old.container.destroy();
    const keep = new Set(this.modal?.tempKeys || []);
    for (const k of old.tempKeys || []) if (!keep.has(k)) releaseTexture(this, k);
  }

  /** Заменить открытое окно новым: окно считается тем же (без звука, без MODAL_CLOSED/OPEN). */
  startSwap(instant) {
    const old = this.modal;
    if (!old?.opts || old.dom || !old.body) return null;
    this.discardModalParts(old.swapFrom);   // прошлая смена ещё не закончилась — завершить сразу
    old.scroll?.destroy();
    old.scroll = null;
    // старое окно ещё видно, но уже ничего не нажимает
    const off = o => { if (o.input) o.disableInteractive?.(); if (Array.isArray(o.list)) o.list.forEach(off); };
    off(old.body);
    old.container.remove(old.overlay, false);
    this.swapping = { from: old, overlay: old.overlay, instant };
    this.modal = null;
    services.modalOpen = false;
    return old;
  }

  /** Нажата вкладка: onClick открывает новое окно (openModal), а старое плавно сменяется им. Если нового окна не открылось — обычное закрытие. */
  switchModal(onClick) {
    if (!this.startSwap(false)) { this.closeModal({ onClick }); return; }
    const swap = this.swapping;
    onClick?.();
    if (this.swapping === swap) {   // onClick ничего не открыл
      this.swapping = null;
      this.dropSwap(swap);
    }
  }

  /** Окно закрывается насовсем (замены не вышло): убрать старое, сообщить о закрытии, показать следующее из очереди. */
  dropSwap(swap) {
    if (!swap) return;
    swap.from.container.add(swap.overlay);
    this.discardModalParts(swap.from);
    if (!this.modal) {
      services.modalOpen = false;
      this.bus.emit(MSG.MODAL_CLOSED);
      if (!this.shuttingDown && this.modalQueue.length) this.openModal(this.modalQueue.shift());
    }
  }

  openVictory(opts) {
    services.modalOpen = true;
    this.resetJoystick();
    const modal = this.modal = { victory: true, dom: true, opts };
    const victoryWindow = showVictory({ result: opts.victory, heroId: currentHeroId(), audio: services.audio,
      onClose: advance => {
        if (this.modal !== modal) return;
        this.modal = null; services.modalOpen = false;
        this.bus.emit(MSG.MODAL_CLOSED);
        if (advance && !this.shuttingDown) (opts.buttons?.find(b => b.primary) || opts.buttons?.[0])?.onClick?.();
        if (!this.shuttingDown && !this.modal && this.modalQueue.length) this.openModal(this.modalQueue.shift());
      } });
    modal.close = victoryWindow.close; modal.destroy = victoryWindow.destroy;
    this.bus.emit(MSG.MODAL_OPEN);
  }

  /** Перерисовать то же окно (например, алхимия после варки) без звука открытия и без очереди. */
  reopenModal() {
    if (!this.modal?.opts || this.modal.dom) return;
    const opts = this.modal.opts;
    const offset = this.modal.scroll?.offset || 0;
    if (!this.startSwap(true)) return;
    this.openModal({ ...opts, silent: true });
    this.modal?.scroll?.scrollTo(offset);
  }

  pressModalButton(primary) {
    if (!this.modal) return;
    if (this.modal.dom || this.modal.heroProfile) { this.modal.close?.(); return; }
    if (this.modal.chat) { if (!primary) this.chatWindow?.back(); return; }
    if (this.modal.dialogue) { if (primary) this.modal.onPrimary(); else this.modal.onCancel(); return; }
    const bs = this.modal.buttons;
    const b = primary ? (bs.find(x => x.primary) || bs[0]) : (bs.find(x => x.cancel) || bs.find(x => !x.primary) || bs[0]);
    this.closeModal(b);
  }

  closeModal(button) {
    if (!this.modal) return;
    if (this.modal.dom || this.modal.heroProfile) { this.modal.close?.(); return; }
    if (this.modal.chat) { this.chatWindow?.close(); return; }
    if (this.modal.dialogue) { this.closeDialogue(true); return; }
    const { container, tempKeys, scroll } = this.modal;
    this.discardModalParts(this.modal.swapFrom);
    scroll?.destroy();
    container.destroy();
    for (const k of tempKeys || []) releaseTexture(this, k);   // панели окон разного размера не копим
    this.modal = null;
    services.modalOpen = false;
    this.bus.emit(MSG.MODAL_CLOSED);
    if (button?.onClick) button.onClick();
    if (!this.modal && this.modalQueue.length) this.openModal(this.modalQueue.shift());
  }

  // ================================================================== Книга (новая версия, этап 4)
  /**
   * Книга Ясны (DOM, этап 4): журнал, история, силы, фамильяры, травник, бестиарий, настройки — одно окно с закладками.
   * Кнопка «Книга», клавиша J, Esc без открытых окон.
   */
  openBook(tab = 'journal') {
    if (this.modal || services.modalOpen || this.mode !== 'exploration') return;
    services.audio.play('journal');
    this.pointer?.setVisible(false);
    if (this.goalBanner) { this.goalBanner.destroy(); this.goalBanner = null; }   // уведомление не просвечивает сквозь Книгу
    this.registry.get('ui')?.openBook(typeof tab === 'string' ? tab : 'journal');
  }

  /** Сумка (DOM, этап 5): вещи, кошелёк, сундук дома, трофеи. Кнопка «Сумка», клавиши B и I, сундук в доме. */
  openBag(tab = 'bag') {
    if (this.modal || services.modalOpen || this.mode !== 'exploration') return;
    services.tutorial.complete('bag');
    services.audio.play('ui_click');
    this.pointer?.setVisible(false);
    if (this.goalBanner) { this.goalBanner.destroy(); this.goalBanner = null; }
    this.registry.get('ui')?.openBag(typeof tab === 'string' ? tab : 'bag');
  }

  /** Лунный колодец (DOM, этап 6): призыв фамильяров за песни колодца или сапфиры. Открывается только у колодца. */
  openWell() {
    if (this.modal || services.modalOpen || this.mode !== 'exploration') return;
    this.pointer?.setVisible(false);
    if (this.goalBanner) { this.goalBanner.destroy(); this.goalBanner = null; }
    this.registry.get('ui')?.openWell();
  }

  /** Кот Варфоломей говорит одну строку (иней растаял, подсказка у печи): уведомление с его портретом по настроению. */
  catSay(text, mood = 'proud') {
    if (!text || this.mode !== 'exploration') return;
    this.showGoalBanner(text, 'Варфоломей', mood);
  }

  /** Выпить зелье маны мира из Сумки: проверку и расход делает действие мира. Возвращает { ok, text }. */
  async drinkForBag(id) {
    const p = POTIONS[id];
    if (!p?.outside || p.effect?.type !== 'mana') return { ok: false, text: 'Это зелье — для боя отряда: возьми его в «Сборах».' };
    if (services.actions.busy) return { ok: false, text: '' };
    const r = await services.actions.drink(id);
    if (!r.ok) {
      services.audio.play('locked');
      return { ok: false, text: r.reason === 'full' ? 'Мана уже полная — эликсир не потрачен.' : r.reason === 'none' ? 'Такого зелья нет в сумке.' : 'Не получилось выпить. Попробуй ещё раз.' };
    }
    services.audio.play('potion');
    this.refreshHud();
    return { ok: true, text: `${p.name}: +${Math.round(r.amount)} маны` };
  }

  /** Прежний Журнал основной игры (кнопки диалогов, J) — теперь закладка «Журнал» Книги. */
  openJournal() { this.openBook('journal'); }

  /** Книга → «Силы» (этап 3): уровни сил, приёмы и прокачка. */
  openPowers() { this.openBook('powers'); }

  /**
   * Изучения по таймеру нет. Лунный алтарь прежнего леса (до карты главы 1) сразу укрепляет Телекинез: шаги сюжета
   * «изучение» и «ожидание» засчитываются, сюжетная глыба поддаётся силе любого уровня. Остальное — уровни сил в Книге.
   */
  openUpgrade(upgradeId) {
    const up = UPGRADES[upgradeId];
    const q = services.quests;
    if (up?.startEvent && up.completeEvent && !q.has(up.completeEvent)) {
      q.complete(up.startEvent, { upgradeId }, { mirror: false });
      q.complete(up.completeEvent, { upgradeId }, { mirror: false });
      services.audio.play('unlock_magic');
      this.toast('Алтарь отозвался: Телекинез окреп. Тяжёлая глыба за алтарём теперь поддастся.', COLORS.telekinesis);
      return;
    }
    this.openPowers();
  }

  confirmReset() {
    this.openModal({
      title: 'Сбросить прогресс?', color: COLORS.danger,
      text: 'Все события, дары и предметы будут удалены. Игра начнётся с дома ведьмы.' + (services.session?.registered ? ' Аккаунт и никнейм останутся.' : ''),
      buttons: [{ label: 'Отмена', primary: true }, { label: 'Сбросить', onClick: () => this.hardReset() }],
    });
  }

  async hardReset() {
    services.resetting = true;
    try { await resetProgress(); } catch (e) { services.resetting = false; this.toast('Не удалось связаться с сервером', COLORS.fire); return; }
    window.location.reload();
  }

  /** Профиль — HTML-окно поверх игры; пока оно открыто, игра на паузе. */
  openAccount() {
    const ses = services.session;
    if (!ses || this.modal) return;
    services.modalOpen = true;
    this.resetJoystick();
    this.bus.emit(MSG.MODAL_OPEN);
    const close = () => { services.modalOpen = false; this.bus.emit(MSG.MODAL_CLOSED); this.refreshHud(); };
    showProfile(ses, {
      onClose: close,
      onLogout: () => reloadToMenu(),     // выход — на стартовый экран
      onSwitched: () => reloadToMenu(),   // вошли в другой аккаунт — мир перезагружается с его прогрессом
      onRegistered: () => this.refreshHud(),
    });
  }

  /** v0.25.0: окно Ковенов (HTML). Нужен онлайн-аккаунт; материалы и награда недели — через сервер (player_action). */
  openCovens() {
    if (this.modal || this.mode === 'combat') return;
    const ses = services.session;
    if (!ses?.signedIn) { this.toast('Ковены доступны в онлайн-аккаунте.'); return; }
    const svc = services.covens || (services.covens = new CovenService(ses));
    this.modal = { covens: true };
    services.modalOpen = true; this.resetJoystick();
    const keyboard = this.input.keyboard, enabled = keyboard.enabled;
    keyboard.enabled = false;
    this.bus.emit(MSG.MODAL_OPEN);
    showCovens(svc, {
      item: (id) => services.state.item(id),
      give: (item, qty) => services.actions.covenGive(item, qty),
      claim: () => services.actions.covenClaim(),
      payout: () => services.actions.covenPayout(),
      onChange: () => this.refreshHud?.(),
    }, {
      onClose: () => {
        this.modal = null; services.modalOpen = false;
        keyboard.resetKeys(); keyboard.enabled = enabled;
        this.bus.emit(MSG.MODAL_CLOSED);
        if (!this.shuttingDown && this.mode === 'exploration' && this.modalQueue.length) this.openModal(this.modalQueue.shift());
      },
    });
  }

  openChat() {
    if (this.modal || this.mode === 'combat') return;
    const chat = services.chat || (services.chat = new ChatService(services.session));
    this.modal = { chat: true };
    services.modalOpen = true; this.resetJoystick(); this.controls?.scene.input.keyboard.resetKeys();
    const keyboard = this.input.keyboard, enabled = keyboard.enabled;
    keyboard.enabled = false;
    this.bus.emit(MSG.MODAL_OPEN);
    this.chatWindow = showChat(chat, {
      onClose: () => {
        this.chatWindow = null; this.modal = null; services.modalOpen = false;
        keyboard.resetKeys(); keyboard.enabled = enabled;
        this.bus.emit(MSG.MODAL_CLOSED);
        if (!this.shuttingDown && this.mode === 'exploration' && this.modalQueue.length) this.openModal(this.modalQueue.shift());
      },
      onLogout: () => reloadToMenu(),
    });
  }

  // ================================================================== меню и настройки
  /** Прежняя «Пауза» теперь — раскрывающееся меню (кнопка «Меню», Esc, MSG.OPEN_PAUSE). */
  openPause() { this.openBook(); }

  /**
   * Рабочие настройки (ui/SettingsPanel.js). В исследовании доступен «Сбросить прогресс» (в бою его нет).
   * Действие сначала закрывает окно настроек, потом выполняется.
   */
  openSettings() {
    if (this.modal) return;
    services.modalOpen = true;
    this.resetJoystick();
    const done = { label: 'Готово', primary: true };
    const extra = this.mode === 'combat' ? [] : [
      { label: 'Сбросить прогресс', onClick: () => this.confirmReset() },
    ];
    const container = buildSettingsPanel(this, {
      onDone: () => this.closeModal(done), depth: 10000,
      extra: extra.map(b => ({ label: b.label, onPress: () => this.closeModal(b) })),
    });
    this.modal = { container, buttons: [done], views: [], final: false, settings: true };
    this.bus.emit(MSG.MODAL_OPEN);
  }

  // ================================================================== обучение
  buildTutorial() {
    this.tut = this.add.container(0, 0).setDepth(8500).setVisible(false);
    this.tutBg = this.add.graphics();
    this.tutText = this.add.text(300, 0, '', { fontFamily: FONT, fontSize: UI.type.body, color: '#fdf4e0', align: 'left', wordWrap: { width: 394 }, lineSpacing: 3 }).setOrigin(0.5);
    this.tutArrow = this.add.graphics();
    this.tutArrow.fillStyle(COLORS.telekinesis).fillTriangle(-22, -26, 22, -26, 0, 8).lineStyle(3, 0x000000, 0.6).strokeTriangle(-22, -26, 22, -26, 0, 8);
    this.tutHand = this.add.image(0, 0, 'icon_hand').setScale(1.4).setAlpha(0.9);
    // Новая версия (этап 4): подсказки говорит кот Варфоломей — его портрет на уголке таблички
    this.tutCat = this.add.image(0, 0, this.textures.exists('portrait_cat_keeper') ? 'portrait_cat_keeper' : 'icon_hand');
    this.tutCat.setScale(84 / Math.max(this.tutCat.width, this.tutCat.height, 1)).setVisible(this.textures.exists('portrait_cat_keeper'));
    this.tut.add([this.tutBg, this.tutText, this.tutArrow, this.tutHand, this.tutCat]);
    this.tutClose = addNoticeClose(this, this.tut, () => {
      if (this.tutHint) services.tutorial.complete(this.tutHint.id);
    });
    this.tutHint = null;
  }

  onTutorial(h) {
    this.tweens.killTweensOf(this.tutHand);
    this.tweens.killTweensOf(this.tut);
    if (!h) {
      this.tutHint = null;
      this.tut.setVisible(false);
      return;
    }
    this.tutHint = h;
    this.viewport?.assign(this.tut, 'top');
    this.tutText.setText(h.text);
    this.tutHeight = Math.max(110, this.tutText.height + 32);
    drawPlate(this.tutBg, 576, this.tutHeight, { accent: COLORS.gold, fill: 0x19141c, alpha: .95 });
    const y = UI.hud.top + this.tutHeight / 2;
    this.tutBg.setPosition(308, y);
    this.tutText.setPosition(128 + this.tutText.width / 2, y);
    this.tutClose.setPosition(560, UI.hud.top + 36);
    this.tutCat.setPosition(74, y);
    this.tutHand.setVisible(false);
    if (h.target === 'swipe') {
      this.tutHand.setVisible(true).setPosition(260, 500);
      this.tweens.add({ targets: this.tutHand, x: 440, y: 460, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    const context = h.target === 'context';
    const target = context ? this.ctx : this.buttons[h.target];
    this.tutArrow.setVisible(!!target);
    if (target) {
      this.tutArrow.x = target.x;
      this.tutArrowBase = context ? 906 : BTN_Y - BTN_R - 22;
    }
    this.tut.setVisible(true).setAlpha(0);
    this.tweens.add({ targets: this.tut, alpha: 1, duration: 200 });
    services.audio.play('hint');
    this.tutLeft = h.ttl;
  }

  updateTutorial(time, delta) {
    const h = this.tutHint;
    if (!h || !this.tut.visible) return;
    if (h.ttl && (this.tutLeft -= delta) <= 0) { services.tutorial.complete(h.id); return; }
    if (this.tutArrow.visible) this.tutArrow.y = this.tutArrowBase - (this.viewport?.cameras.bottom.scrollY || 0) + Math.sin(time / 140) * 8;
    const b = this.buttons[h.target];
    if (b) b.glow.setAlpha(0.55 + Math.sin(time / 120) * 0.35);
    if (h.id === 'move') {
      const body = this.scene.get('ExplorationScene')?.player?.sprite?.body;
      if (body && body.speed > 20) this.moveT += delta;
      if (this.moveT > 700) services.tutorial.complete('move');
    }
  }

  levelFx() {
    const r = this.add.image(UI.hud.portraitX, UI.hud.portraitY, 'fx_ring').setTint(COLORS.gold).setBlendMode('ADD').setScale(0.4).setDepth(8000);
    this.viewport?.assign(r, 'top');
    this.tweens.add({ targets: r, scale: 3, alpha: 0, duration: 800, ease: 'Quad.easeOut', onComplete: () => r.destroy() });
    this.tweens.add({ targets: this.levelText, scale: { from: 1.6, to: 1 }, duration: 500, ease: 'Back.easeOut' });
  }

  // ================================================================== финал прототипа
  /** v0.10.0: финал первой главы — сердце рощи исцелено (Целебный сбор + Астрал). Награда уже выдана операцией сервера. */
  openFinal(info = {}) {
    // не открываем второй финальный экран, если он уже показан или стоит в очереди
    if (this.modal?.final || this.modalQueue.some(m => m.final)) return;
    const d = services.state.data;
    const wins = d.stats.combats.filter(c => c.result === 'victory');
    const lines = [
      T(fm('Вы вынимаете иглу — и кристалл вздыхает светом. Корни отпускают тропы, звери затихают, и лес снова узнаёт вас — теперь уже как свою.',
        'Вы вынимаете иглу — и кристалл вздыхает светом. Корни отпускают тропы, звери затихают, и лес снова узнаёт вас — теперь уже как своего.')),
      'Игла остаётся у вас в ладони: светлый металл, у основания — крошечное клеймо мастерской. В лесу так не делают.', '',
      `★ ${CHAPTER_1_FINAL}`, '',
      ...(info.reward ? [`Награда: ${info.reward}.`, ''] : []),
      `Время игры: ${fmtTime(d.stats.playTimeMs)}`,
      T(fm(`Уровень героини: ${d.heroLevel}`, `Уровень героя: ${d.heroLevel}`)),
      `Побед: ${wins.length}`, '',
      'Мирра ждёт рассказа — поговорите с ней, и начнётся глава II «Город под инеем».',
    ];
    this.openModal({
      final: true, title: 'Глава I завершена\nЛес, который забыл нас', color: 0x7be2c8, text: lines.join('\n'),
      buttons: [{ label: 'Продолжить', primary: true }, { label: 'Открыть журнал', onClick: () => this.bus.emit(MSG.OPEN_JOURNAL) }],
    });
  }
}

Object.assign(UIScene.prototype, windows08, hud082, windows09, windows17, windows19, windows23, windows27, windows28);
