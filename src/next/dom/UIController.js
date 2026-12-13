import { bindPersonalGoal, pinControl } from './book/personalGoalUi.js';
/**
 * src/v2/ui/UIController.js — полный HTML/CSS контроллер HUD и всех окон «Колдовство v2.0» (Спринты 2–5).
 *
 * Реализует:
 *   - HUD мира (верхняя панель, валюты, звук, триггер-акция 2ч, уведомление Арены, Взгляд, 4 медальона, цель 1:00–3:00);
 *   - HUD боя (стабильный DOM без мигания, Волна X/Y, таймер, Авто, ×2, фамильяры, 0..4 Искры, заклинания, зелья);
 *   - Котёл (Возвышение 6 слотов + Сила магии 1–30 + Очередь варки зелий 1–3 слота и Ночной цвет);
 *   - Отряд и Амулеты (Ведьма/Колдун, привязка аккаунта, 2 стихии, боевой пояс зелий, Звёзды 1★–6★, 6 Амулетов 1–20);
 *   - Алтарь Призыва (Лунный ×1/×10, Звёздный ×1/×10 + Пробник Пепельного Волка 30/50, Лавка Звёздной пыли);
 *   - Круг ведьм (бывшая Арена, этап 9): окно в ui/circle/circleUi.js;
 *   - Магазин, Статус Архимага 1–12 и Заезжий торговец (14 SKU, лимит 3/нед, ×2 первый раз, VIP 1–12, обмен трав 2→1);
 *   - Карта Лунного края и Башня 1–25 (Поляны 1–4, 12-ч урожай, VIP 1 «Собрать все», Рейды 6⚡/12⚡, будущие главы);
 *   - Гримуар (Чужая печать + нить в Ведьмин городок, 4 дела Доски поручений, Коллекция);
 *   - Моральная развилка Старой мельницы (Изгнать vs Уговор) и модалка 2-часовых триггер-акций.
 */

import { victoryProgress } from '../config/chapter1.guide.js';
import { CHAPTER_BATTLES, isFirstGladeFight } from '../config/chapterCombat.js';
import balanceConfig from '../game/config.js';
import contentConfig from '../../../config/content.config.json';
import { getRankDef } from '../../../engine/combatSim.js';
import { gameState } from '../game/GameState.js';
import { POWERS, powerOfSpell } from '../config/powers.js';
import { TROPHIES, itemInfo } from '../config/items.js';
import { platformSDK } from '../game/PlatformSDK.js';
import { audioAnchors } from './audio/AudioAnchors.js';
import { YASNA_LETTER } from '../config/chapter1.finale.js';

import { ITEM_NAMES, RARITY_LABELS, SPELL_ICONS, SLOT_LABELS, TRIGGER_SKU_MAP, HERB_LIST, assetUrl, esc, fmtDur } from './uiKit.js';
import { bindBook, bookHtml } from './book/bookOfYasna.js';
import { bagWindowHtml, bindBagWindow } from './bag/bagWindow.js';
import { bindWellWindow, wellRevealTake, wellWindowHtml } from './hub/wellWindow.js';
import { bindPauseCard, bindPrep, pauseCardHtml, prepHtml, whatWorkedHtml, fireProgressHtml } from './combat/decisions.js';
import { CAT_IDLE_MS, catPeekHtml, contextBtnHtml, groupOfTab, menuHtml, nextGoalHtml, sightBtnHtml, topBarHtml } from './hud.js';
import { bindStoryUi, brewRecipeHtml, caseStoryHtml, wellChoiceHtml } from './story/storyUi.js';
import { bindFinaleUi, chapterEndHtml, mirraScrollHtml, yasnaLetterHtml } from './story/finaleUi.js';
import { caseById } from '../game/systems/story.js';
import { DAILY } from '../game/systems/daily.js';
import { bindGrowthUi, depthRowHtml, diaryHtml, profileHtml, ratingHtml, riftHtml, towerHtml } from './growth/growthUi.js';
import { bindCircleUi, circleHtml, circleLetterHtml, dreamsBookHtml } from './circle/circleUi.js';
import { bindDailyUi, frolHtml, gardenHtml, huntHtml, itemName, tasksHtml, wellOddsHtml } from './daily/dailyUi.js';
import { bindGrowthWindows, depthWindowHtml, greenhouseHtml, riftWindowHtml, towerWindowHtml } from './growth/growthWindows.js';

/** Счётчик находок поляны (v3.4, 9.7) и значки сил для замков, которые пока нечем открыть. */
function findsRowHtml(gladeId) {
  const f = gameState.gladeFinds(gladeId);
  const icons = f.closed.map((pw) => `<img src="${assetUrl(pw.icon)}" alt="${esc(pw.name)}" title="${esc(pw.name)}: ${esc(pw.where)}" />`).join('');
  return `
    <div class="v2-finds-row" data-finds="${gladeId}">
      <span>Найдено <b>${f.found}</b> из ${f.total}</span>
      ${icons ? `<span class="v2-finds-locks" aria-label="Замки ждут сил">${icons}</span>` : ''}
    </div>`;
}

export class UIController {
  constructor(rootEl) {
    this.root = rootEl;
    // CSS собирается в assets/, URL картинки — от входной страницы, в том числе под /repo/.
    if (rootEl?.ownerDocument) {
      const paper = new URL(assetUrl('ui_book_page'), rootEl.ownerDocument.baseURI);
      rootEl.style.setProperty('--nx-paper', `url("${paper.href}")`);
    }
    this.mode = 'none';
    this.worldCtx = null;
    this.combatCtx = null;
    this.combatState = null;
    this.dialogue = null;
    this.modal = null;
    this.toast = null;
    this.lastSummonDrops = null;

    this.cauldronTab = 'potions';
    this.cauldronUnitId = 'hero';
    this.squadTab = 'squad';
    this.altarTab = 'lunar';
    this.arenaTab = 'arena';
    this.raceKind = 'arena';
    this.shopTab = 'shop';
    this.mapTab = 'map';
    this.grimoireTab = 'seals';
    this.exchangeFrom = 'lunar_herb';
    this.exchangeTo = 'glow_mushroom';
    this.bookTab = 'story';
    this.bookGroup = 'journal';
    this.worldFocus = null; // что сделает круглая кнопка действия (рядом с предметом), см. WorldStage
    this.stage = null;
    this.catPeek = null;
    this.catSeed = 0;
    this.noIdleNudge = true;
    /** Новая версия: мир узнаёт, что открыто окно (ввод в мире стоит), — см. main.js. */
    this.onModalChange = null;
    this._modalWasOpen = false;

    gameState.subscribe(() => {
      if (this.mode === 'world' || (this.mode === 'overlay' && this.modal)) this.render();
    });

    // Кот выглядывает из угла, если игрок стоит без дела 20 секунд (дизайн v3.3, раздел 18)
    this.lastInputAt = Date.now();
    globalThis.document?.addEventListener?.('pointerdown', () => {
      this.lastInputAt = Date.now();
    }, { capture: true });
    setInterval(() => this._tickCatPeek(), 1000);
    // Клавиатура как в основной игре: Esc — меню, E / Пробел / Enter — действие рядом (ходьба — WorldStage)
    globalThis.addEventListener?.('keydown', (e) => this._onKey(e));

    // Живое обновление таймеров (очередь варки, отсчёт 20:00 МСК, акции 2ч) без лишних перерисовок
    setInterval(() => {
      if (this.mode !== 'world' || !this.modal) return;
      const needTick = (this.modal.name === 'cauldron' && this.cauldronTab === 'potions' && gameState.data.cauldronQueue.length > 0)
        || (this.modal.name === 'arena' && this.arenaTab === 'arena')
        || this.modal.name === 'trigger_offers';
      if (needTick) this.render();
    }, 1000);
  }

  setMode(mode, ctx = {}) {
    this.mode = mode;
    if (mode === 'world') {
      this.worldCtx = ctx;
      this.combatCtx = null;
      this.modal = null;
    } else if (mode === 'combat') {
      this.combatCtx = ctx;
      this.dialogue = null;
      this.modal = null;
      this.companionCard = null;
    } else if (mode === 'intro') {
      this.introCtx = ctx;
      this.dialogue = null;
      this.modal = null;
    }
    this.render();
  }

  setSightHighlight(on) {
    if (this.worldCtx) {
      this.worldCtx.highlightSight = !!on;
      this.render();
    }
  }

  showToast(text) {
    // поверх мира без открытого окна — общей лентой уведомлений мира (не перекрывает «Новую цель» и задания)
    if (this.mode === 'overlay' && !this.modal && this.worldCtx?.toast) { this.worldCtx.toast(text); return; }
    this.toast = text;
    this.render();
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.toast = null;
      if (this.mode === 'world' || this.mode === 'overlay') this.render();
    }, 2600);
  }

  /** Карточка нового спутника (эффект владения: имя, роль, «теперь он с тобой»), гаснет сама. */
  showCompanionCard(card, ms = 2400) {
    // Над миром эту карточку и речь кота показывает один диспетчер. Время в окне не тратит показ.
    if (this.mode === 'overlay') {
      (this.companionQueue ??= []).push({ card, ms });
      return;
    }
    this.companionCard = card;
    if (this.mode === 'world' || this.mode === 'overlay') this.render();
    clearTimeout(this._companionTimer);
    this._companionTimer = setTimeout(() => {
      this.companionCard = null;
      if (this.mode === 'world' || this.mode === 'overlay') this.render();
    }, ms);
  }

  tickCompanionCard(canShow, delta) {
    if (this.mode !== 'overlay') return false;
    const queue = this.companionQueue;
    if (!queue?.length && !this.companionCard) return false;
    const pending = queue?.[0];
    const show = canShow && !this.modal && pending;
    const next = show ? pending.card : null;
    if (this.companionCard !== next) {
      this.companionCard = next;
      // Открытое окно уже скрывает карточку. Не сбрасывать скролл и фокус его повторным render.
      if (!this.modal) this.render();
    }
    if (show && (pending.ms -= delta) <= 0) queue.shift();
    return !!next;
  }

  showDialogue(dlg) {
    this.dialogue = dlg;
    this.render();
  }

  hideDialogue() {
    this.dialogue = null;
    this.render();
  }

  openModal(name, opts = {}) {
    this.stopLetter?.();
    this.stopLetter = name === 'yasna_letter' ? audioAnchors.playLine(YASNA_LETTER.text, 0.26) : null;
    this.dialogue = null;
    audioAnchors.playUiClick();
    if (opts.tab) {
      if (name === 'cauldron') this.cauldronTab = opts.tab;
      if (name === 'squad') this.squadTab = opts.tab;
      if (name === 'altar') this.altarTab = opts.tab;
      if (name === 'arena') this.arenaTab = opts.tab;
      if (name === 'shop') this.shopTab = opts.tab;
      if (name === 'map_tower') this.mapTab = opts.tab;
      if (name === 'grimoire') this.grimoireTab = opts.tab;
    }
    this.modal = { name, opts };
    this.render();
  }

  closeModal() {
    this.stopLetter?.();
    this.stopLetter = null;
    const onClose = this.modal?.opts?.onClose;
    this.modal = null;
    this.render();
    onClose?.();
  }

  openPreBattle({ title, enemyTip, rewards, onFight }) {
    this.modal = { name: 'prebattle', opts: { title, enemyTip, rewards, onFight } };
    this.render();
  }

  updateCombatHud(state) {
    this.combatState = state;
    if (this.mode === 'combat' && !this.modal) {
      this._renderCombatHudOnly();
    }
  }

  /** «Сборы» перед боем (этап 3). */
  openPrep(meta, handlers) {
    this.modal = { name: 'prep', opts: { meta, handlers } };
    this.render();
  }

  /** Карта паузы в бою (этап 3). */
  showPauseCard(card, onChoose) {
    this.modal = { name: 'pause_card', opts: { card, onChoose } };
    this.render();
  }

  showCombatResult(payload) {
    this.modal = { name: 'combat_result', opts: payload };
    this.render();
  }

  /**
   * Открывает Книгу Ясны на закладке tab (этап 4: одно окно со всеми закладками; group оставлен для старых вызовов).
   * Без tab — Журнал.
   */
  openBook(tab = null, group = null) {
    void group;
    this.bookGroup = groupOfTab(tab);
    this.bookTab = tab || 'journal';
    this.famCard = null;
    this.morePages = false;
    this.catPeek = null;
    this.journalSeed = (this.journalSeed || 0) + 1;   // кот в Журнале говорит разное
    this.openModal('book');
  }

  /** Сумка (этап 5): tab — 'bag' | 'chest' | 'trophies'. */
  openBag(tab = 'bag') {
    this.bagTab = tab || 'bag';
    this.bagSel = null;
    this.bagWallet = null;
    this.bagConfirm = null;
    this.openModal('bag');
  }

  /** Лунный колодец (этап 6): лунная шторка снизу у колодца во дворе — над ней в мире видны колодец и Селена. */
  openWell() {
    this.wellDrops = null;
    this.wellLine = null;
    this.wellConfirm = null;
    this.wellSeed = (this.wellSeed || 0) + 1;   // Селена говорит разное
    this.openModal('well');
  }

  /** «Меню» как в основной игре: окно с круглыми кнопками; повторное касание закрывает. */
  toggleMenu() {
    if (this.modal?.name === 'menu') this.closeModal();
    else if (!this.modal && this.mode === 'world') this.openModal('menu');
  }

  onMenuItem(id) {
    this.modal = null;
    if (id === 'map') this.openModal('map_tower', { tab: 'map' });
    else if (id === 'arena') this.openModal('arena');
    else this.openBook(id === 'familiars' ? 'familiars' : id, id);
  }

  /** Круглая кнопка действия: WorldStage сообщает, что рядом (или null), кнопка перерисовывается отдельно. */
  setWorldFocus(focus) {
    const key = focus ? `${focus.id}|${focus.label}|${focus.icon}` : '';
    if (key === this.worldFocusKey) return;
    this.worldFocusKey = key;
    this.worldFocus = focus;
    const slot = this.mode === 'world' ? this.root.querySelector('.v2-ctx-slot') : null;
    if (!slot) return;
    slot.innerHTML = contextBtnHtml(this.dialogue ? null : focus);
    slot.querySelector('[data-act="world-action"]')?.addEventListener('click', () => this.stage?.actOnFocus());
  }

  _onKey(e) {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (this.mode === 'overlay') return;   // Esc поверх мира обрабатывает InputController основной игры (UIScene)
    if (this.mode !== 'world') return;
    if (e.key === 'Escape') {
      e.preventDefault();
      if (this.modal) this.closeModal();
      else if (this.dialogue) this.hideDialogue();
      else this.toggleMenu();
      return;
    }
    if (e.repeat || this.modal || this.dialogue) return;
    if (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') {
      if (this.stage?.actOnFocus()) e.preventDefault();
    }
  }

  /** Касание по строке «Что дальше»: ведёт к цели. */
  followNextGoal() {
    const goal = gameState.nextGoal;
    if (!goal) return;
    audioAnchors.playUiClick();
    const a = goal.act;
    if (a.type === 'book') this.openBook(a.tab);
    else if (a.type === 'modal') this.openModal(a.name, a.tab ? { tab: a.tab } : {});
    else if (a.type === 'travel') {
      const ws = gameState.data.worldState;
      const here = a.loc.startsWith('zone:') ? `zone:${ws.currentZone}` === a.loc && ws.currentLocation?.startsWith('glade_') : ws.currentLocation === a.loc;
      if (here) this.showToast('Цель здесь — ищи кольцо.');
      else this.worldCtx?.onTravel?.(a.loc);
    }
  }

  _tickCatPeek(now = Date.now()) {
    // Новая версия: если игрок долго стоит без дела, игра его не подталкивает (дизайн объединённой игры, раздел 11)
    if (this.noIdleNudge) return;
    if (this.mode !== 'world' || this.modal || this.dialogue || this.catPeek) return;
    if (gameState.data.onboardingStep < 4) return;
    if (now - this.lastInputAt < CAT_IDLE_MS) return;
    this.catPeek = gameState.catIdleLine(this.catSeed++);
    if (this.catPeek) this.render();
  }

  isMuted() {
    return audioAnchors.muted;
  }

  playClick() {
    audioAnchors.playUiClick();
  }

  _grimoireBodyHtmlFor(tab) {
    const prev = this.grimoireTab;
    this.grimoireTab = tab;
    const html = this._grimoireBodyHtml();
    this.grimoireTab = prev;
    return html;
  }

  _cauldronBodyHtmlFor(tab) {
    const prev = this.cauldronTab;
    this.cauldronTab = tab;
    const html = this._cauldronBodyHtml();
    this.cauldronTab = prev;
    return html;
  }

  // -------------------------------------------------------------------------
  // Основной рендер
  // -------------------------------------------------------------------------

  render() {
    const open = !!this.modal;
    if (open !== this._modalWasOpen) { this._modalWasOpen = open; this.onModalChange?.(open); }
    if (this.mode === 'world') {
      this.root.innerHTML = this._worldHtml() + this._companionCardHtml() + this._dialogueHtml() + this._modalHtml();
      this._bindWorldEvents();
      this._bindDialogueEvents();
      this._bindModalEvents();
    } else if (this.mode === 'intro') {
      const c = this.introCtx || {};
      // Этап 9: утренний сон — та же основа, подпись внизу проявляется и тает
      if (c.variant === 'dream') {
        this.root.innerHTML = `
          <div class="v2-cold-open v2-dream-open v2-interactive" data-act="skip-intro" data-dream-open role="button" aria-label="Пропустить сон">
            <div class="v2-dream-caption">
              <b>${esc(c.title)}</b>
              <p>${esc(c.subtitle)}</p>
            </div>
            <span class="v2-dream-hint">${esc(c.hint || '')}</span>
          </div>`;
        this.root.querySelector('[data-act="skip-intro"]')?.addEventListener('pointerdown', () => this.introCtx?.onSkip?.());
        return;
      }
      this.root.innerHTML = `
        <div class="v2-cold-open v2-interactive" data-act="skip-intro" role="button" aria-label="Пропустить вступление">
          <div class="v2-cold-veil"></div>
          <div class="v2-cold-title">
            <h1>${esc(c.title)}</h1>
            <p>${esc(c.subtitle)}</p>
          </div>
        </div>`;
      this.root.querySelector('[data-act="skip-intro"]')?.addEventListener('pointerdown', () => this.introCtx?.onSkip?.());
    } else if (this.mode === 'overlay') {
      // Новая версия: мир и HUD основной игры (Phaser), поверх — только окна прототипа и короткие подсказки
      // Смена счётчика, тост или таймер варки не должны возвращать читателя наверх.
      const screen = this.modal ? [this.modal.name, this.bookTab, this.famCard, this.bagTab, this.cauldronTab,
        this.squadTab, this.altarTab, this.mapTab, this.shopTab].join(':') : null;
      const prev = screen && screen === this.screenKey ? this.root.querySelector('.v2-book-page, .v2-modal-body, .nx-well') : null;
      const offset = prev?.scrollTop || 0;
      const expanded = [...(prev?.querySelectorAll('details[open][data-fold]') || [])].map(d => d.dataset.fold);
      this.screenKey = screen;
      this.root.innerHTML = this._companionCardHtml() + (this.toast ? `<div class="v2-toast v2-overlay-toast">${esc(this.toast)}</div>` : '') + this._modalHtml();
      this._bindModalEvents();
      if (prev) {
        const next = this.root.querySelector('.v2-book-page, .v2-modal-body, .nx-well');
        for (const d of next?.querySelectorAll('details[data-fold]') || []) d.open = expanded.includes(d.dataset.fold);
        if (next) next.scrollTop = offset;
      }
    } else if (this.mode === 'combat') {
      this.root.innerHTML = `<div id="v2-combat-hud" style="display:flex;flex-direction:column;justify-content:space-between;height:100%;"></div>` + this._modalHtml();
      this._renderCombatHudOnly();
      this._bindModalEvents();
    } else {
      this.root.innerHTML = '';
    }
  }

  _worldHtml() {
    gameState.tickClock();
    const s = gameState.data;
    const isOnboarding = s.onboardingStep < 4;
    // Пока Хижина не обустроена, интерфейс раскрывается по шагу: ни Арены, ни Магазина, ни акций.
    const setup = gameState.hutSetup;
    const settling = !isOnboarding && !setup.complete;

    const activeOffers = gameState.getActiveTriggerOffers();
    const notice = s.arena.pendingNotice;

    const f = gameState.features;
    const notes = [
      !isOnboarding && !settling && f.arena && notice ? `
          <div class="v2-alert-banner v2-interactive">
            <span>⚔ ${esc(notice.by)} обогнал вас на Арене (#${notice.oldRank}→#${notice.newRank})!</span>
            <div style="display:flex;gap:4px;">
              <button class="v2-mini-btn accent" style="min-height:30px" data-act="open-arena">Отбить</button>
              <button class="v2-mini-btn" style="min-width:30px;min-height:30px" data-act="dismiss-arena-notice">✕</button>
            </div>
          </div>` : '',
      !isOnboarding && !settling && f.triggerOffers && activeOffers.length ? '<button class="v2-mini-btn offer-pulse v2-interactive" data-act="open-trigger-offer">🔥 Акция</button>' : '',
      this.toast ? `<div class="v2-goal-strip v2-interactive" style="border-color:var(--magic-amber)"><span>✦ ${esc(this.toast)}</span></div>` : '',
    ].filter(Boolean).join('');
    return `
      ${topBarHtml(this)}
      ${notes ? `<div class="v2-hud-notes">${notes}</div>` : ''}
      ${(!isOnboarding || s.onboardingStep >= 2) ? sightBtnHtml(this.worldCtx?.highlightSight) : ''}
      <div class="v2-ctx-slot">${contextBtnHtml(this.dialogue ? null : this.worldFocus)}</div>
      ${!isOnboarding ? nextGoalHtml() : ''}
      ${catPeekHtml(this)}
    `;
  }

  /** Полоса «Обустройство Хижины»: фора 2/5, один понятный следующий шаг и кнопка к нему. */
  _hutSetupHtml(setup) {
    const cur = setup.current;
    if (!cur) return '';
    return `
      <div class="v2-setup-strip v2-interactive" role="region" aria-label="${esc(contentConfig.hutSetup.title)}">
        <div class="v2-setup-head">
          <b>${esc(contentConfig.hutSetup.title)}</b>
          <span class="v2-setup-count">${setup.doneCount}/${setup.total}</span>
        </div>
        <div class="v2-setup-pips" aria-hidden="true">
          ${setup.steps.map((st) => `<i class="${st.done ? 'done' : st.id === cur.id ? 'cur' : ''}"></i>`).join('')}
        </div>
        <div class="v2-setup-next">
          <span><b>${esc(cur.label)}</b>${cur.hint ? `<span>${esc(cur.hint)}</span>` : ''}</span>
          ${cur.act ? `<button class="v2-mini-btn accent coach" data-act="${cur.act}">${esc(cur.cta)}</button>` : ''}
        </div>
      </div>`;
  }

  _companionCardHtml() {
    const c = this.companionCard;
    if (!c || this.modal) return '';
    return `
      <div class="v2-companion-card" role="status">
        <img src="${assetUrl(c.icon)}" alt="" />
        <div>
          <div class="v2-companion-line">${esc(c.line)}</div>
          <div class="v2-companion-name">${esc(c.name)}</div>
          <div class="v2-companion-role">${esc(c.role)}</div>
        </div>
      </div>`;
  }

  _dialogueHtml() {
    if (!this.dialogue) return '';
    const d = this.dialogue;
    return `
      <div class="v2-dialogue v2-interactive${gameState.data.onboardingStep < 4 ? ' is-intro' : ''}" role="region" aria-label="Реплика персонажа">
        <img src="${assetUrl(d.portrait) || assetUrl('portrait_cat_keeper')}" alt="" />
        <div class="v2-dialogue-body">
          <div class="v2-dialogue-name">${esc(d.speaker)}</div>
          <div class="v2-dialogue-text">${esc(d.text)}</div>
          ${d.hint ? `<div class="v2-dialogue-hint">${esc(d.hint)}</div>` : ''}
        </div>
        ${d.ctaLabel
          ? `<button class="v2-btn v2-dialogue-cta${d.ctaIcon ? ' is-spell' : ''}" data-act="dlg-cta">${d.ctaIcon ? `<img src="${assetUrl(d.ctaIcon)}" alt="" />` : ''}${esc(d.ctaLabel)}</button>`
          : `<button class="v2-close-btn" data-act="dlg-close" aria-label="Закрыть реплику">✕</button>`}
      </div>
    `;
  }

  _mountCombatHud(host) {
    const ctx = this.combatCtx;
    if (!host || !ctx) return;

    const spellsHtml = (ctx.spells || []).map((sid) => {
      const sp = balanceConfig.spells[sid];
      const power = powerOfSpell(sid);
      const lvl = power ? gameState.powerLevel(power) : 0;   // этап 3: уровень силы на кнопке
      return `
        <button class="v2-cast-btn v2-interactive" data-spell="${sid}"${power ? ` style="--pw:${POWERS[power].css}"` : ''}>
          <span class="rx-tag" style="display:none"></span>
          <span class="cost">✦${sp.sparkCost}</span>
          ${lvl ? `<span class="v2-cast-lvl">${lvl}</span>` : ''}
          <img src="${assetUrl(SPELL_ICONS[sid])}" alt="" />
          <span class="v2-cast-name">${esc(sp.name)}</span>
        </button>
      `;
    }).join('');
    const deckCount = (ctx.spells || []).length + (ctx.decisions ? 1 : Math.min(2, Object.keys(ctx.potions || {}).filter((pid) => (ctx.potions[pid] || 0) > 0).length));

    const potionIds = Object.keys(ctx.potions || {}).filter((pid) => (ctx.potions[pid] || 0) > 0).slice(0, 2);
    const potionsHtml = potionIds.map((pid) => {
      const p = balanceConfig.potions[pid];
      return `
        <button class="v2-cast-btn v2-interactive" data-potion="${pid}">
          <span class="cost">×${ctx.potions[pid]}</span>
          <img src="${assetUrl(`icon_${pid}`)}" alt="" />
          <span style="font-size:11px">${esc(p.name.split(' ')[0])}</span>
        </button>
      `;
    }).join('');

    const sparksHtml = Array.from({ length: balanceConfig.combat.maxSparks }, (_, i) =>
      `<img class="v2-spark" data-spark-idx="${i}" src="${assetUrl('ui_spark_empty')}" alt="" />`,
    ).join('');

    host.innerHTML = `
      <div class="v2-combat-top">
        <div class="v2-combat-info">
          <span class="v2-combat-wave" data-ref="wave">${esc(ctx.title)}</span>
          <span class="v2-combat-timer" data-ref="timer">⏱ -- с</span>
        </div>
        <div class="v2-combat-controls v2-interactive">
          ${!ctx.isTutorial && (!ctx.decisions || ctx.catDecides) ? `<button class="v2-toggle-btn" data-act="toggle-auto">${ctx.decisions ? 'Кот решает' : 'Авто'}</button>` : ''}
          <button class="v2-toggle-btn" data-act="toggle-speed">×1</button>
        </div>
      </div>

      <div class="v2-combat-bottom">
        <div class="v2-coach-line${ctx.firstGlade ? ' nx-glade-cue' : ''}" data-ref="coach" role="status" hidden></div>
        <div class="v2-fam-strip" data-ref="fam-strip"></div>
        <div class="v2-sparks-row">
          ${sparksHtml}
          <div class="v2-spark-meter"><span data-ref="spark-fill" style="width:0%"></span></div>
          <div class="v2-chain" data-ref="chain" role="status" hidden><b data-ref="chain-n"></b><i><span data-ref="chain-fill"></span></i></div>
        </div>
        <div class="v2-action-deck${deckCount >= 5 ? ' is-tight' : deckCount === 4 ? ' is-four' : ''}">
          ${spellsHtml}
          ${ctx.decisions
            ? `<button class="v2-cast-btn v2-interactive v2-charms-btn" data-act="charms" disabled>
                 <span class="cost" data-ref="charms-n">0</span><b>Чары</b><i><span data-ref="charms-fill"></span></i></button>`
            : potionsHtml}
        </div>
      </div>
    `;

    host.dataset.mounted = '1';
    host.querySelectorAll('[data-spell]').forEach((btn) => {
      btn.addEventListener('click', () => this.combatCtx?.onCastSpell(btn.dataset.spell));
    });
    host.querySelectorAll('[data-potion]').forEach((btn) => {
      btn.addEventListener('click', () => this.combatCtx?.onUsePotion(btn.dataset.potion));
    });
    host.querySelector('[data-act="charms"]')?.addEventListener('click', () => this.combatCtx?.onCharms?.());
    host.querySelector('[data-act="toggle-auto"]')?.addEventListener('click', () => {
      this.combatCtx?.onToggleAuto();
      this._renderCombatHudOnly();
    });
    host.querySelector('[data-act="toggle-speed"]')?.addEventListener('click', () => {
      this.combatCtx?.onToggleSpeed();
      this._renderCombatHudOnly();
    });
  }

  _renderCombatHudOnly() {
    const host = this.root.querySelector('#v2-combat-hud');
    const st = this.combatState;
    const ctx = this.combatCtx;
    if (!host || !st || !ctx) return;

    if (!host.dataset.mounted) this._mountCombatHud(host);

    const rem = Math.max(0, Math.ceil(st.maxTimeSec - st.timeSec));
    const waveEl = host.querySelector('[data-ref="wave"]');
    if (waveEl) waveEl.textContent = `${ctx.title} • Волна ${st.wave}/${st.totalWaves}`;
    const timerEl = host.querySelector('[data-ref="timer"]');
    if (timerEl) timerEl.textContent = st.isTutorial ? `Искры магии: ${st.sparks}/${st.maxSparks}` : `⏱ ${rem} с • Искр: ${st.sparks}/${st.maxSparks}`;

    const coachEl = host.querySelector('[data-ref="coach"]');
    if (coachEl) {
      const text = st.coach?.text || '';
      coachEl.hidden = !text;
      const signal = st.coach?.signal || '';
      if (coachEl.dataset.signal !== signal) coachEl.dataset.signal = signal;
      if (coachEl.textContent !== text) coachEl.textContent = text;
    }

    const charmsBtn = host.querySelector('[data-act="charms"]');
    if (charmsBtn && st.decisions) {
      const full = st.charms >= st.maxCharms;
      charmsBtn.disabled = !full;
      charmsBtn.classList.toggle('ready', full);
      charmsBtn.querySelector('[data-ref="charms-n"]').textContent = `${st.charms}/${st.maxCharms}`;
      charmsBtn.querySelector('[data-ref="charms-fill"]').style.width = `${Math.round((st.charms / st.maxCharms) * 100)}%`;
    }
    const autoBtn = host.querySelector('[data-act="toggle-auto"]');
    if (autoBtn) autoBtn.classList.toggle('active', !!st.autoEnabled);
    const spdBtn = host.querySelector('[data-act="toggle-speed"]');
    if (spdBtn) {
      spdBtn.classList.toggle('active', st.speedMult === 2);
      spdBtn.textContent = `×${st.speedMult}`;
    }

    const fullSrc = assetUrl('ui_spark_full');
    const emptySrc = assetUrl('ui_spark_empty');
    host.querySelectorAll('[data-spark-idx]').forEach((img) => {
      const idx = Number(img.dataset.sparkIdx);
      const isFull = idx < st.sparks;
      img.classList.toggle('full', isFull);
      const targetSrc = isFull ? fullSrc : emptySrc;
      if (img.getAttribute('src') !== targetSrc) img.setAttribute('src', targetSrc);
    });
    const sparkFill = host.querySelector('[data-ref="spark-fill"]');
    if (sparkFill) sparkFill.style.width = `${Math.round(st.sparkProgress * 100)}%`;

    // Цепочка реакций: сколько уже подряд и сколько осталось до конца окна
    const chainEl = host.querySelector('[data-ref="chain"]');
    if (chainEl) {
      chainEl.hidden = !st.chain;
      if (st.chain) {
        const label = contentConfig.combatView.chain.hud.replace('{n}', st.chain.n);
        const nEl = chainEl.querySelector('[data-ref="chain-n"]');
        if (nEl.textContent !== label) nEl.textContent = label;
        chainEl.querySelector('[data-ref="chain-fill"]').style.width = `${st.chain.pct}%`;
        chainEl.classList.toggle('hot', st.chain.n >= 2);
      }
    }

    const famStrip = host.querySelector('[data-ref="fam-strip"]');
    if (famStrip) {
      if (famStrip.children.length !== st.familiars.length) {
        famStrip.innerHTML = st.familiars.map((f) => `
          <div class="v2-fam-mini" data-fam-card="${f.id}" title="${esc(f.name)}">
            <img src="${assetUrl(`${f.id}_icon`)}" alt="" />
            <div class="v2-fam-bars">
              <div class="v2-mini-bar hp"><span data-bar="hp" style="width:${f.hpPct}%"></span></div>
              <div class="v2-mini-bar pass"><span data-bar="pass" style="width:${f.passPct}%"></span></div>
            </div>
            ${f.passTag ? `<span class="v2-fam-pass" aria-label="Пас: ${esc(contentConfig.combatView.tags[f.passTag]?.label || '')}">
              <img src="${assetUrl(`tag_${f.passTag}`)}" alt="" /><b data-ref="pass-sec"></b>
            </span>` : ''}
          </div>
        `).join('');
      } else {
        for (const f of st.familiars) {
          const card = famStrip.querySelector(`[data-fam-card="${f.id}"]`);
          if (!card) continue;
          card.classList.toggle('dead', !f.alive);
          const hp = card.querySelector('[data-bar="hp"]');
          const ps = card.querySelector('[data-bar="pass"]');
          if (hp) hp.style.width = `${f.hpPct}%`;
          if (ps) ps.style.width = `${f.passPct}%`;
          // Секунды до паса: игрок планирует искры под метку спутника
          const sec = card.querySelector('[data-ref="pass-sec"]');
          if (sec) {
            const txt = f.alive && f.passSec != null ? `${Math.ceil(f.passSec)}` : '';
            if (sec.textContent !== txt) sec.textContent = txt;
          }
          card.classList.toggle('pass-soon', f.alive && f.passSec != null && f.passSec <= 1.2);
        }
      }
    }

    host.querySelectorAll('[data-spell]').forEach((btn) => {
      const sid = btn.dataset.spell;
      const sp = balanceConfig.spells[sid];
      const can = st.sparks >= sp.sparkCost;
      const rxName = st.readyReactions[sid];
      const locked = !!st.coach?.locked;
      btn.disabled = !can || locked;
      btn.classList.toggle('ready-rx', !!(can && rxName && !locked));
      btn.classList.toggle('coach', st.coach?.spell === sid);
      const rxTag = btn.querySelector('.rx-tag');
      if (rxTag) {
        if (rxName) {
          rxTag.textContent = `${rxName}!`;
          rxTag.style.display = '';
        } else {
          rxTag.style.display = 'none';
        }
      }
    });

    host.querySelectorAll('[data-potion]').forEach((btn) => {
      const pid = btn.dataset.potion;
      const p = balanceConfig.potions[pid];
      const qty = st.potions[pid] || 0;
      const used = st.potionsUsed[pid] || 0;
      btn.disabled = !(qty > 0 && used < p.limitPerBattle);
      const costEl = btn.querySelector('.cost');
      if (costEl) costEl.textContent = `×${qty}`;
    });
  }

  // -------------------------------------------------------------------------
  // Модальные окна
  // -------------------------------------------------------------------------

  /** Закладка «Задания» в Книге (этап 6). */
  dreamsBodyHtml() {
    return dreamsBookHtml();
  }

  tasksBodyHtml() {
    return tasksHtml();
  }

  /** Профиль и рейтинг «Сильнейшие ведьмы края» на странице героя (этап 7). */
  profileBodyHtml() {
    return gameState.features.tower ? profileHtml() + ratingHtml() : '';
  }

  _modalHtml() {
    if (!this.modal) return '';
    const { name, opts } = this.modal;
    if (name === 'book') return bookHtml(this);
    if (name === 'bag') return bagWindowHtml(this);
    if (name === 'well') return wellWindowHtml(this);
    if (name === 'menu') return menuHtml(this);
    if (name === 'prep') return prepHtml(this);
    if (name === 'pause_card') return pauseCardHtml(this);
    if (name === 'hero_choice') return this._heroChoiceHtml(opts);
    if (name === 'summon_reveal') return this._summonRevealHtml(opts);
    if (name === 'well_choice') return wellChoiceHtml(opts);
    if (name === 'brew_recipe') return brewRecipeHtml(opts);
    if (name === 'frol') return frolHtml();
    if (name === 'hunt') return huntHtml();
    if (name === 'garden') return gardenHtml(this);
    // этап 10: рост без сюжета — окна из мира (отражение Башни, Сердце поляны, трещина на карте, Оранжерея)
    if (name === 'tower') return towerWindowHtml();
    if (name === 'depth') return depthWindowHtml(opts.gladeId);
    if (name === 'rift') return riftWindowHtml();
    if (name === 'greenhouse') return greenhouseHtml();
    if (name === 'diary') return diaryHtml(opts.floor);
    if (name === 'circle_letter') return circleLetterHtml(opts.letterId);
    // этап 11: финал главы 1 — письмо Ясны, свиток Мирры, итог главы
    if (name === 'yasna_letter') return yasnaLetterHtml();
    if (name === 'mirra_scroll') return mirraScrollHtml();
    if (name === 'chapter_end') return chapterEndHtml();
    let title = '';
    let tabsHtml = '';
    let bodyHtml = '';

    if (name === 'cauldron') {
      // Новая версия: котёл у печи — зелья, лакомства и вещи ранга («Сила магии» уступила место уровням сил, этап 3)
      if (this.cauldronTab === 'power') this.cauldronTab = 'potions';
      title = 'Котёл';
      tabsHtml = `
        <div class="v2-tabs">
          <button class="v2-tab ${this.cauldronTab === 'potions' ? 'active' : ''}" data-tab="potions">Зелья</button>
          <button class="v2-tab ${this.cauldronTab === 'treats' ? 'active' : ''}" data-tab="treats">Лакомства</button>
          <button class="v2-tab ${this.cauldronTab === 'ascend' ? 'active' : ''}" data-tab="ascend">Вещи ранга</button>
        </div>`;
      bodyHtml = this._cauldronBodyHtml();
    } else if (name === 'altar') {
      title = 'Алтарь Призыва';
      tabsHtml = `
        <div class="v2-tabs">
          <button class="v2-tab ${this.altarTab === 'lunar' ? 'active' : ''}" data-tab="lunar">Лунный</button>
          ${gameState.features.starAltar ? `<button class="v2-tab ${this.altarTab === 'star' ? 'active' : ''}" data-tab="star">Звёздный</button>` : ''}
          ${gameState.features.starDustShop ? `<button class="v2-tab ${this.altarTab === 'dust' ? 'active' : ''}" data-tab="dust">Знаки (${gameState.data.signs || 0})</button>` : ''}
        </div>`;
      if (!gameState.features.starAltar && this.altarTab !== 'lunar') this.altarTab = 'lunar';
      bodyHtml = this._altarBodyHtml();
    } else if (name === 'squad') {
      title = 'Отряд и Амулеты';
      tabsHtml = `
        <div class="v2-tabs">
          <button class="v2-tab ${this.squadTab === 'squad' ? 'active' : ''}" data-tab="squad">Отряд и Звёзды</button>
          ${gameState.features.amulets ? `<button class="v2-tab ${this.squadTab === 'amulets' ? 'active' : ''}" data-tab="amulets">Амулеты (${gameState.data.amulets.length}/6)</button>` : ''}
        </div>`;
      bodyHtml = this._squadBodyHtml();
    } else if (name === 'map_tower') {
      title = 'Лунный край и Башня';
      tabsHtml = `
        <div class="v2-tabs">
          <button class="v2-tab ${this.mapTab === 'map' ? 'active' : ''}" data-tab="map">Поляны 1–4</button>
          <button class="v2-tab ${this.mapTab === 'tower' ? 'active' : ''}" data-tab="tower">Башня снов</button>
          ${gameState.riftOpen ? `<button class="v2-tab ${this.mapTab === 'rift' ? 'active' : ''}" data-tab="rift">Разломы</button>` : ''}
        </div>`;
      if (this.mapTab === 'rift' && !gameState.riftOpen) this.mapTab = 'tower';
      bodyHtml = this._mapTowerBodyHtml();
    } else if (name === 'grimoire') {
      title = 'Гримуар и Доска дел';
      tabsHtml = `
        <div class="v2-tabs">
          <button class="v2-tab ${this.grimoireTab === 'seals' ? 'active' : ''}" data-tab="seals">Печать</button>
          <button class="v2-tab ${this.grimoireTab === 'cases' ? 'active' : ''}" data-tab="cases">Доска дел</button>
          <button class="v2-tab ${this.grimoireTab === 'collection' ? 'active' : ''}" data-tab="collection">Коллекция</button>
        </div>`;
      bodyHtml = this._grimoireBodyHtml();
    } else if (name === 'arena') {
      // Этап 9: Арена стала Кругом ведьм с одним рейтингом
      title = 'Круг ведьм';
      bodyHtml = circleHtml();
    } else if (name === 'shop') {
      title = 'Магазин, Архимаг и Торговец';
      tabsHtml = `
        <div class="v2-tabs">
          ${gameState.features.shop ? `<button class="v2-tab ${this.shopTab === 'shop' ? 'active' : ''}" data-tab="shop">Магазин</button>
          <button class="v2-tab ${this.shopTab === 'vip' ? 'active' : ''}" data-tab="vip">Архимаг ${gameState.data.archmageLevel}</button>` : ''}
          <button class="v2-tab ${this.shopTab === 'trader' ? 'active' : ''}" data-tab="trader">Торговец</button>
        </div>`;
      if (!gameState.features.shop) this.shopTab = 'trader';
      bodyHtml = this._shopBodyHtml();
    } else if (name === 'mill_choice') {
      title = contentConfig.millMoralChoice.title;
      bodyHtml = this._millChoiceBodyHtml();
    } else if (name === 'trigger_offers') {
      title = 'Срочные предложения (2 ч)';
      bodyHtml = this._triggerOffersBodyHtml();
    } else if (name === 'prebattle') {
      title = `Перед боем: ${opts.title}`;
      bodyHtml = `
        <div class="v2-card">
          <div><b>Тактика:</b> ${esc(opts.enemyTip)}</div>
          <div class="v2-muted">Награда: ${Object.entries(opts.rewards || {}).map(([k, v]) => `${ITEM_NAMES[k] || k} ×${v}`).join(', ')}</div>
        </div>
        <button class="v2-btn emerald" data-act="start-prebattle">В бой! (Мощь ${gameState.squadPower})</button>
      `;
    } else if (name === 'combat_result') {
      const { meta, result, rewards, replayMatched, defeatHint } = opts;
      title = result.victory ? 'Победа!' : 'Поражение';
      const guard = meta?.mode === 'glade' && meta.guardId && CHAPTER_BATTLES[meta.gladeId];
      const first = isFirstGladeFight(meta);
      const hint = result.triggerRevengeOffer && !first
        ? `Осталось ${Math.round(result.remainingEnemyHpPct * 100)}% HP врага — открыта срочная акция «Реванш»! Возьмите Флакон Стужи или поднимите силы в Книге.` + (guard && defeatHint ? ' ' + defeatHint : '')
        : defeatHint || contentConfig.defeatSmartHints.find((h) => h.condition === 'default')?.text;
      // Разбор боя: какие реакции сработали и сколько ударов сорвано
      const rxColors = contentConfig.combatView.reactionColors;
      const rxChips = Object.entries(result.stats.reactionCounts || {})
        .filter(([, n]) => n > 0)
        .sort((a, b) => b[1] - a[1])
        .map(([id, n]) => {
          const rx = balanceConfig.reactions.find((r) => r.id === id);
          return `<span class="v2-rx-chip" style="--rx:${rxColors[id] || '#ffd36e'}">${esc(rx?.name || id)} <b>×${n}</b></span>`;
        });
      const st = result.stats;
      if (st.telegraphsInterrupted) rxChips.push(`<span class="v2-rx-chip" style="--rx:#8fd8ff">Прервано <b>×${st.telegraphsInterrupted}</b></span>`);
      if (st.movesCancelled) rxChips.push(`<span class="v2-rx-chip" style="--rx:#8fd8ff">Сорвано ходов <b>×${st.movesCancelled}</b></span>`);
      if (st.bestChain >= 2) rxChips.push(`<span class="v2-rx-chip" style="--rx:#ffd36e">Лучшая цепочка <b>×${st.bestChain}</b></span>`);
      if (st.telegraphsDodged) rxChips.push(`<span class="v2-rx-chip" style="--rx:#d8e6ee">Уклонение <b>×${st.telegraphsDodged}</b></span>`);
      const breakdownHtml = rxChips.length ? `<div class="v2-rx-chips">${rxChips.join('')}</div>` : '';

      let rewardLine = '';
      if (meta?.mode === 'arena') {
        rewardLine = result.victory
          ? `Место в Круге: #${rewards?.oldRank ?? gameState.data.arena.rankPos} → <b>#${rewards?.newRank ?? gameState.data.arena.rankPos}</b> (+120 монет, +${rewards?.circle?.circle_sign ?? 3} знака Круга)${rewards?.circle?.letter ? ' · новое письмо Матрёны' : ''}`
          : 'Место в Круге сохранено.';
      } else if (result.victory) {
        // этап 5: трофей — отдельной строкой (на полку дома), «Сумка полна» — что пропало
        const { lost, trophy, ...shown } = rewards || {};
        const parts = Object.entries(shown).filter(([, v]) => v > 0).map(([k, v]) => `<span class="v2-victory-chip">${esc(ITEM_NAMES[k] || itemName(k))} <b>+${v}</b></span>`);
        rewardLine = parts.length ? `<div class="v2-victory-chips">${parts.join('')}</div>` : 'Этап уже пройден ранее.';
        if (guard && rewards?.rune_dust) {
          const after = first && gameState.powerLevel('fire') >= 5
            ? 'Теперь «Поджог» сожжёт и чёрные корни на поляне. За ними короткий путь к пекарне.'
            : guard.after;
          rewardLine = `<div class="nx-guard-prize">${esc(after)}</div>${rewardLine}`;
          if (gameState.bagUsed() > gameState.bagCapacity()) rewardLine += '<div class="v2-muted">Пыль стража сохранена сверх лимита сумки.</div>';
        }
        if (trophy && TROPHIES[trophy]) {
          rewardLine += `<div class="nx-trophy-line"><img src="${assetUrl(TROPHIES[trophy].icon)}" alt="" /><span><b>Трофей: ${esc(TROPHIES[trophy].name)}</b> — на полку дома. Сундук: +${TROPHIES[trophy].chest} мест.</span></div>`;
        }
        if (lost && Object.keys(lost).length) {
          const what = Object.entries(lost).map(([k, v]) => `${esc(ITEM_NAMES[k] || itemInfo(k).name)} ×${v}`).join(', ');
          rewardLine += `<div class="nx-lost-line"><b>Сумка полна</b> — не влезло: ${what}. Освободи место: сундук дома или «Выбросить» в Сумке.</div>`;
        }
      }

      const crestKey = gameState.data.heroGender === 'warlock' ? 'ui_victory_warlock' : 'ui_victory_witch';
      const crestHtml = result.victory
        ? `<div class="v2-victory-crest-wrap"><img class="v2-victory-crest" src="${assetUrl(crestKey)}" alt="" /></div>`
        : '';

      bodyHtml = `
        ${crestHtml}
        <div class="v2-card ${result.victory ? 'v2-victory-card-inner' : ''}">
          ${meta?.mode === 'tutorial'
            ? (result.stats.reactionsTriggered
              ? '<div class="v2-what-worked"><b>Моховой Барсук теперь с тобой</b><br>Он сбивает врага с ног, а твой Огонь наносит дополнительный урон.</div>'
              : '<div class="v2-what-worked">Моховой Барсук теперь с тобой.</div>')
            : guard || first ? '' : `<div class="v2-row">
                 <span>Время боя: <b>${result.elapsedSec} с</b></span>
                 <span>Реакций: <b>${result.stats.reactionsTriggered}</b></span>
               </div>
               ${breakdownHtml}
               ${whatWorkedHtml(result)}`}
          <span hidden data-replay="${replayMatched ? 'verified' : 'mismatch'}" data-digest="${esc(result.digest)}"></span>
          ${result.victory
            ? `<div>${rewardLine}</div>
               ${first && rewards?.xp ? fireProgressHtml() : `<div class="v2-muted">${esc(victoryProgress(gameState, rewards, meta?.mode === 'tutorial'))}</div>`}`
            : `<div style="color:#ffbe55">${esc(hint)}</div>`}
          ${guard || first ? `<details class="nx-guard-report"><summary>Ход боя · ${result.elapsedSec} с · реакций: ${st.reactionsTriggered}</summary>
            ${breakdownHtml}${whatWorkedHtml(result)}</details>` : ''}
        </div>
        <div class="v2-row${guard || first ? ' nx-guard-actions' : ''}">
          ${!result.victory ? `<button class="v2-btn" style="flex:1" data-act="combat-retry">${guard ? 'К сборам' : 'Реванш'}</button>` : ''}
          <button class="v2-btn ${result.victory ? 'gold' : 'emerald'}" style="flex:1" data-act="combat-continue">Продолжить</button>
        </div>
      `;
    }

    // Вкладка одна (например, у Алтаря до Звёздного) — полоса вкладок не нужна
    if (tabsHtml && (tabsHtml.match(/data-tab=/g) || []).length < 2) tabsHtml = '';
    const hideClose = name === 'combat_result' || name === 'mill_choice';
    const isVictoryModal = name === 'combat_result' && opts?.result?.victory;
    return `
      <div class="v2-modal-backdrop v2-interactive" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="v2-modal ${isVictoryModal ? 'v2-modal-victory' : ''} ${tabsHtml ? 'has-tabs' : ''}">
          <div class="v2-modal-header">
            <span class="v2-modal-title">${esc(title)}</span>
            ${!hideClose ? '<button class="v2-close-btn" data-act="close-modal" aria-label="Закрыть">✕</button>' : ''}
          </div>
          ${tabsHtml}
          <div class="v2-modal-body">${bodyHtml}</div>
        </div>
      </div>
    `;
  }

  /** Выбор героя одним касанием: два портрета, без экрана настроек (эффект владения). */
  _heroChoiceHtml(opts) {
    const hc = contentConfig.hutSetup.heroChoice;
    const card = (g, label) => `
      <button class="v2-hero-pick" data-pick-hero="${g}" aria-label="${label}">
        <img src="${assetUrl(`hero_${g}_portrait`)}" alt="" />
        <span>${label}</span>
      </button>`;
    return `
      <div class="v2-modal-backdrop v2-interactive v2-hero-choice" role="dialog" aria-label="Выбор героя">
        <div class="v2-hero-choice-in">
          <div class="v2-hero-choice-line"><b>${esc(opts?.speaker || hc.speaker)}</b>${esc(opts?.text || hc.text)}</div>
          <div class="v2-hero-picks">${card('witch', 'Ведьма')}${card('warlock', 'Колдун')}</div>
        </div>
      </div>`;
  }

  /** Показ нового спутника после призыва: пик эмоции на конце сцены (правило «пик-конец»). */
  _summonRevealHtml(opts) {
    const id = opts.unitId;
    const blurb = contentConfig.familiarBlurbs?.[id] || {};
    const name = balanceConfig.units[id]?.name || id;
    return `
      <div class="v2-modal-backdrop v2-interactive v2-summon-reveal" role="dialog" aria-label="Новый спутник: ${esc(name)}">
        <div class="v2-reveal-rays" aria-hidden="true"></div>
        <div class="v2-reveal-in">
          <div class="v2-reveal-kicker">Новый спутник!</div>
          <img class="v2-reveal-art" src="${assetUrl(`${id}_idle`)}" alt="" />
          <div class="v2-reveal-name">${esc(name)}</div>
          ${blurb.role ? `<div class="v2-reveal-role">${esc(blurb.role)}</div>` : ''}
          ${blurb.pass ? `<div class="v2-reveal-pass"><b>Пас:</b> ${esc(blurb.pass)}</div>` : ''}
          <button class="v2-btn gold" data-act="reveal-take">Забрать</button>
        </div>
      </div>`;
  }

  // --- Котёл ---
  _cauldronBodyHtml() {
    const s = gameState.data;
    if (this.cauldronTab === 'ascend') {
      const unlockedUnits = Object.values(s.units).filter((u) => u.unlocked);
      if (!s.units[this.cauldronUnitId]?.unlocked) this.cauldronUnitId = 'hero';
      const u = s.units[this.cauldronUnitId];
      const rankDef = getRankDef(balanceConfig, u.rank);
      const st = gameState.unitStats(this.cauldronUnitId);
      const allDone = rankDef.slots.length > 0 && u.cauldronSlots.every(Boolean);

      return `
        <div class="v2-row" style="flex-wrap:wrap;">
          ${unlockedUnits.map((unit) => `
            <button class="v2-mini-btn ${unit.id === this.cauldronUnitId ? 'accent' : ''}" data-pick-unit="${unit.id}">
              ${esc(balanceConfig.units[unit.id].name.split(' ')[0])}
            </button>`).join('')}
        </div>
        <div class="v2-card">
          <div class="v2-row">
            <b>${esc(balanceConfig.units[u.id].name)}</b>
            <span class="v2-tag-chip">Ранг: ${esc(rankDef.name)} (×${rankDef.statMult})</span>
          </div>
          <div class="v2-muted">HP ${st.maxHp} • ATK ${st.atk} • DEF ${st.def} • SPD ${st.spd}</div>
        </div>
        <div class="v2-slot-grid">
          ${rankDef.slots.map((sl, idx) => {
            const done = !!u.cauldronSlots[idx];
            const check = gameState.canBrewCauldronSlot(u.id, idx);
            const costStr = `${sl.coins}м, ` + Object.entries(sl.items).map(([k, v]) => `${(ITEM_NAMES[k] || k).split(' ')[0]} ${gameState.itemQty(k)}/${v}`).join(', ');
            return `
              <button class="v2-cauldron-slot ${done ? 'done' : check.ok ? 'can' : ''}" data-brew-slot="${idx}" ${done || !check.ok ? 'disabled' : ''}>
                <b>${done ? '✓ ' : ''}${esc(balanceConfig.rankItems?.items?.[sl.item]?.name || SLOT_LABELS[sl.kind] || sl.kind)}</b>
                <span style="font-size:10px;opacity:.9">${done ? 'Впитано' : esc(costStr)}</span>
              </button>
            `;
          }).join('')}
        </div>
        <button class="v2-btn gold" data-act="ascend-unit" ${allDone ? '' : 'disabled'}>
          ${rankDef.nextRank ? `Возвысить → ${getRankDef(balanceConfig, rankDef.nextRank).name}` : 'Высший ранг MVP достигнут'}
        </button>
      `;
    }

    if (this.cauldronTab === 'treats') {
      return `<div class="v2-muted">Лакомства дают фамильяру опыт. Выше уровня героя не поднимут.</div>
        ${Object.entries(balanceConfig.levels.treats).map(([tid, t]) => {
          const can = gameState.canCraftTreat(tid).ok;
          const need = `${t.coins} м., ` + Object.entries(t.ingredients).map(([k, v]) => `${(ITEM_NAMES[k] || k).split(' ')[0]} ${gameState.itemQty(k)}/${v}`).join(', ');
          return `<div class="v2-card"><div class="v2-row"><b>${esc(t.name)}</b><span class="v2-tag-chip">+${t.xp} опыта • есть ${gameState.itemQty(tid)}</span></div>
            <div class="v2-muted">${esc(need)}</div>
            <button class="v2-mini-btn ${can ? 'accent' : ''}" data-craft-treat="${tid}" ${can ? '' : 'disabled'}>Сварить</button></div>`;
        }).join('')}`;
    }

    // Вкладка Зелья + живая очередь варки (1–3 слота)
    const now = Date.now();
    const vipBrewNote = gameState.vipInfo.instantCombatBrew
      ? 'VIP 10: боевые зелья варятся мгновенно!'
      : gameState.vipInfo.brewTimeReductionPct > 0
        ? `Ускорение варки VIP: -${Math.round(gameState.vipInfo.brewTimeReductionPct * 100)}%`
        : '';

    const queueHtml = `
      <div class="v2-card">
        <div class="v2-row">
          <b>Очередь варки (${s.cauldronQueue.length} / ${gameState.maxCauldronSlots})</b>
          <span class="v2-tag-chip">${gameState.vipInfo.instantCombatBrew ? 'Мгновенно' : `Слотов: ${gameState.maxCauldronSlots}`}</span>
        </div>
        ${vipBrewNote ? `<div class="v2-muted">${vipBrewNote}</div>` : ''}
        ${s.cauldronQueue.map((job) => {
          const leftSec = Math.ceil((job.completesAt - now) / 1000);
          const ready = leftSec <= 0;
          const pName = balanceConfig.potions[job.potionId]?.name || job.potionId;
          return `
            <div class="v2-row">
              <span>${esc(pName)} — ${ready ? '<b style="color:#5ec46a">Готово!</b>' : fmtDur(leftSec)}</span>
              <button class="v2-mini-btn ${ready ? 'emerald' : ''}" data-claim-brew="${job.id}" ${ready ? '' : 'disabled'}>Забрать</button>
            </div>`;
        }).join('') || '<div class="v2-muted">Котёл свободен — можно ставить боевые зелья.</div>'}
      </div>
    `;

    // Нужный по сюжету отвар не надо искать среди боевых зелий; недостающее видно до траты.
    const objective = this.worldCtx?.objective?.();
    const wanted = objective?.recipe;
    const groups = { story: [], ready: [], other: [] };
    for (const [pid, p] of Object.entries(balanceConfig.potions)) {
      if (p.found) continue;
      const ingredients = Object.entries({ coins: p.coins, ...p.ingredients }).map(([key, required]) => {
        const have = key === 'coins' ? s.coins : gameState.itemQty(key);
        return `<span class="${have < required ? 'short' : ''}">${esc(ITEM_NAMES[key] || key)} ${have}/${required}</span>`;
      }).join(' · ');
      const can = s.coins >= p.coins && Object.entries(p.ingredients).every(([k, v]) => gameState.itemQty(k) >= v)
        && (p.craftSec === 0 || gameState.vipInfo.instantCombatBrew || s.cauldronQueue.length < gameState.maxCauldronSlots);
      const canAlt = p.altIngredients && s.coins >= p.coins
        && Object.entries(p.altIngredients).every(([k, v]) => gameState.itemQty(k) >= v)
        && (gameState.vipInfo.instantCombatBrew || s.cauldronQueue.length < gameState.maxCauldronSlots);
      const group = wanted === pid ? 'story' : (can || canAlt) ? 'ready' : 'other';
      groups[group].push(`
        <div class="v2-card nx-brew">
          <div class="v2-row">
            <img src="${assetUrl(`icon_${pid}`)}" width="38" height="38" alt="" />
            <div class="nx-brew-title">
              <b>${esc(p.name)}</b>
              <div class="v2-muted">${p.type === 'combat' ? 'В бой' : 'Для дела'} · ${p.craftSec ? fmtDur(p.craftSec) : 'сразу'} · есть ${gameState.itemQty(pid)}</div>
            </div>
            <button class="v2-mini-btn ${can ? 'accent' : ''}" data-brew-potion="${pid}" ${can ? '' : 'disabled'}>Сварить</button>
          </div>
          <div class="v2-muted">${ingredients}</div>
          ${!can && !canAlt ? pinControl('recipe', pid) : ''}
          ${p.altIngredients ? `
            <div class="v2-row">
              <span class="v2-muted">Уговор Мельницы: Ночной цвет ${gameState.itemQty('night_bloom')}/2, Осколки ${gameState.itemQty('lunar_shard')}/3, Пыль ${gameState.itemQty('rune_dust')}/2</span>
              <button class="v2-mini-btn ${canAlt ? 'emerald' : ''}" data-brew-potion-alt="${pid}" ${canAlt ? '' : 'disabled'}>Ночн. цвет</button>
            </div>` : ''}
        </div>
      `);
    }
    const recipes = groups.other.length ? `<details class="v2-card" data-fold="recipes">
      <summary>Остальные рецепты · ${groups.other.length}</summary>${groups.other.join('')}</details>` : '';
    return `${groups.story.length ? `<h3 class="nx-journal-head">${objective.personal ? 'Моя цель' : 'Для главной цели'}</h3>` + groups.story.join('') : ''}
      ${queueHtml}
      ${groups.ready.length ? '<h3 class="nx-journal-head">Можно сварить</h3>' + groups.ready.join('') : ''}
      ${groups.ready.length || groups.story.length ? recipes : groups.other.join('')}`;
  }

  // --- Алтарь Призыва ---
  _altarBodyHtml() {
    const s = gameState.data;
    const lunar = balanceConfig.altars.lunar;
    const star = balanceConfig.altars.star;

    let resultBanner = '';
    if (this.lastSummonDrops?.length) {
      const items = this.lastSummonDrops.map((r) => {
        if (r.unitId) return `${balanceConfig.units[r.unitId].name} (${r.isNew ? 'НОВЫЙ!' : `+${r.shards} оск.`})`;
        if (r.amuletId) return `Амулет «${balanceConfig.amulets.catalog[r.amuletId]?.name}» (${RARITY_LABELS[r.rarity] || r.rarity})`;
        return `${ITEM_NAMES[r.itemId] || r.itemId} ×${r.qty}`;
      });
      resultBanner = `<div class="v2-card" style="border-color:#5ec46a"><b>Выпало (${items.length}):</b> ${esc(items.join(' • '))}</div>`;
    }

    if (this.altarTab === 'lunar') {
      const tokens = gameState.itemQty('lunar_token');
      const can1 = tokens >= 1 || s.sapphires >= lunar.singleSapphires;
      const can10 = tokens >= 10 || s.sapphires >= lunar.tenSapphires;
      const pityLeft = Math.max(1, lunar.pityInterval - s.altars.lunarPity);

      return `
        ${resultBanner}
        <div class="v2-card">
          <div class="v2-row">
            <b>Лунный Алтарь</b>
            <span class="v2-tag-chip">До гарантии: ${pityLeft}</span>
          </div>
          <div class="v2-progress-track"><div class="v2-progress-fill" style="width:${Math.round((s.altars.lunarPity / lunar.pityInterval) * 100)}%"></div></div>
          <div class="v2-muted">Жетонов: <b>${tokens}</b> • Сапфиры: <b>${s.sapphires}</b></div>
          <div class="v2-row">
            <button class="v2-btn gold" style="flex:1" data-act="summon-lunar" ${can1 ? '' : 'disabled'}>
              ${tokens >= 1 ? 'Призвать ×1 (1 жетон)' : `×1 (${lunar.singleSapphires} сапф.)`}
            </button>
            <button class="v2-btn emerald" style="flex:1" data-act="summon-lunar-10" ${can10 ? '' : 'disabled'}>
              ${tokens >= 10 ? '×10 (10 жетонов)' : `×10 (${lunar.tenSapphires} сапф.)`}
            </button>
          </div>
        </div>
        ${wellOddsHtml()}
      `;
    }

    if (this.altarTab === 'star') {
      const bannerUnit = star.rotation[s.altars.starBannerIdx % star.rotation.length];
      const bannerName = balanceConfig.units[bannerUnit].name;
      const tokens = gameState.itemQty('star_token');
      const can1 = tokens >= 1 || s.sapphires >= star.singleSapphires;
      const can10 = tokens >= 10 || s.sapphires >= star.tenSapphires;
      const pityLeft = Math.max(1, star.hardPity - s.altars.starPity);
      const wolfShards = s.units.fam_ash_wolf.shards;

      return `
        ${resultBanner}
        ${!s.mythicTrialDone ? `
          <div class="v2-card" style="border-color:var(--rank-gold)">
            <div class="v2-row">
              <b>🔥 Пробный бой с Пепельным Волком!</b>
              <span class="v2-tag-chip">30 / 50 оск.</span>
            </div>
            <div class="v2-muted">Испытай Мифического 3★ Пепельного Волка в реальном бою и забери подарок 30 осколков из 50!</div>
            <button class="v2-btn gold" data-act="start-mythic-trial">Испытать Пепельного Волка!</button>
          </div>` : `
          <div class="v2-card">
            <div class="v2-row">
              <b>Пепельный Волк</b>
              <span class="v2-tag-chip">${s.units.fam_ash_wolf.unlocked ? `${s.units.fam_ash_wolf.stars}★ (В коллекции)` : `${wolfShards} / 50 осколков`}</span>
            </div>
          </div>`}
        <div class="v2-card">
          <div class="v2-row">
            <b>Звёздный Алтарь: ${esc(bannerName)}</b>
            <span class="v2-tag-chip">До гаранта: ${pityLeft}</span>
          </div>
          <div class="v2-progress-track"><div class="v2-progress-fill" style="width:${Math.round((s.altars.starPity / star.hardPity) * 100)}%"></div></div>
          <div class="v2-muted">Звёздных жетонов: <b>${tokens}</b> • Сапфиры: <b>${s.sapphires}</b> • Счётчик: ${s.altars.starPity}/${star.hardPity}</div>
          <div class="v2-row">
            <button class="v2-btn gold" style="flex:1" data-act="summon-star" ${can1 ? '' : 'disabled'}>
              ${tokens >= 1 ? '×1 (1 жетон)' : `×1 (${star.singleSapphires} сапф.)`}
            </button>
            <button class="v2-btn emerald" style="flex:1" data-act="summon-star-10" ${can10 ? '' : 'disabled'}>
              ${tokens >= 10 ? '×10 (10 жетонов)' : `×10 (${star.tenSapphires} сапф.)`}
            </button>
          </div>
        </div>
        <div class="v2-card">
          <b>Шансы Звёздного Алтаря</b>
          <div class="v2-muted">Базовый шанс Мифического: 1.5%, мягкий гарант с 36-го (+5%/бросок), 100% на 50-м призыве. Остальное: 18% оск. Мифического, 35% оск. базовых, 15.5% Редкий/Эпический амулет, 20% старшие ресурсы, 10% Второе Дыхание.</div>
        </div>
      `;
    }

    // Лавка знаков (этап 5: звёздная пыль стала знаками, ящиков амулетов больше нет)
    const signLabels = {
      pot_second_breath: 'Эликсир Второго Дыхания ×1',
      mythic_shards_10: '10 осколков Пепельного Волка',
    };
    const signs = s.signs || 0;
    return `
      <div class="v2-card">
        <div class="v2-row">
          <b>Лавка знаков</b>
          <span class="v2-tag-chip">${signs} знаков</span>
        </div>
        <div class="v2-muted">Знаки — одни на все режимы: Башня, Разломы, Круг, вылазки. Лишние осколки фамильяров на 6★ становятся знаками (×${balanceConfig.stars.starDustConversion.base}, мифические ×${balanceConfig.stars.starDustConversion.mythic}).</div>
      </div>
      ${Object.entries(balanceConfig.stars.starDustShop).filter(([k]) => signLabels[k]).map(([k, offer]) => `
        <div class="v2-card">
          <div class="v2-row">
            <div>
              <b>${signLabels[k]}</b>
              <div class="v2-muted">Цена: ${offer.price} знаков</div>
            </div>
            <button class="v2-mini-btn ${signs >= offer.price ? 'accent' : ''}" data-buy-dust="${k}" ${signs >= offer.price ? '' : 'disabled'}>Обменять</button>
          </div>
        </div>
      `).join('')}
    `;
  }

  // --- Отряд, Звёзды 1★–6★ и 6 Амулетов ---
  _squadBodyHtml() {
    const s = gameState.data;
    if (this.squadTab === 'amulets') {
      const equippedCount = s.amulets.filter((a) => a.equipped).length;
      return `
        <div class="v2-card">
          <div class="v2-row">
            <b>6 слотов амулетов билда</b>
            <span class="v2-tag-chip">Надето: ${equippedCount} / 6</span>
          </div>
          <div class="v2-muted">При получении более редкого амулета того же вида уровень (1–20) сохраняется!</div>
        </div>
        ${Object.entries(balanceConfig.amulets.catalog).map(([aid, def]) => {
          const owned = s.amulets.find((a) => a.id === aid);
          if (!owned) {
            return `
              <div class="v2-card" style="opacity:0.55">
                <div class="v2-row">
                  <div style="display:flex;align-items:center;gap:8px;">
                    <img src="${assetUrl(`icon_${aid}`)}" style="width:36px;height:36px;" alt="" />
                    <div>
                      <b>${esc(def.name)}</b>
                      <div class="v2-muted">Не найден • добывается в Башне, тайниках Полян и Алтаре</div>
                    </div>
                  </div>
                </div>
              </div>`;
          }
          const mult = balanceConfig.amulets.rarityMultipliers[owned.rarity] || 1;
          const pct = Math.round((def.basePct + def.perLevelPct * (owned.level - 1)) * mult * 100);
          const statLabels = {
            fireAndBurnDmgPct: 'урон Огня и горения',
            dmgVsFrostPct: 'урон по целям с Инеем',
            sparkRegenPct: 'скорость Искр магии',
            waveStartShieldPct: 'щит отряду на старте волны',
            heroBasicDmgPct: 'урон базовых атак героя',
            allAttackDmgPct: 'урон всех атак отряда',
          };
          const cost = gameState.amuletUpgradeCost(aid);
          const canUp = cost && s.coins >= cost.coins && gameState.itemQty(cost.resource) >= cost.resourceQty && gameState.itemQty('rune_dust') >= cost.rune_dust;
          return `
            <div class="v2-card">
              <div class="v2-row">
                <div style="display:flex;align-items:center;gap:8px;">
                  <img src="${assetUrl(`icon_${aid}`)}" style="width:40px;height:40px;" alt="" />
                  <div>
                    <b>${esc(def.name)}</b>
                    <span class="v2-tag-chip v2-rarity-${owned.rarity}">${RARITY_LABELS[owned.rarity]} • Ур.${owned.level}/20</span>
                    <div class="v2-muted">Эффект: +${pct}% (${statLabels[def.stat] || def.stat})</div>
                  </div>
                </div>
                <button class="v2-mini-btn ${owned.equipped ? 'emerald' : ''}" data-equip-amu="${aid}">${owned.equipped ? 'Надет' : 'Надеть'}</button>
              </div>
              ${cost ? `
                <div class="v2-row">
                  <span class="v2-muted">Улучшить: ${cost.coins}м, ${ITEM_NAMES[cost.resource]} ${gameState.itemQty(cost.resource)}/${cost.resourceQty}, Пыль ${gameState.itemQty('rune_dust')}/${cost.rune_dust}</span>
                  <button class="v2-mini-btn ${canUp ? 'accent' : ''}" data-upgrade-amu="${aid}" ${canUp ? '' : 'disabled'}>+1 Ур.</button>
                </div>` : '<div class="v2-muted">Максимальный уровень 20 достигнут!</div>'}
            </div>
          `;
        }).join('')}
      `;
    }

    const famIds = ['fam_badger', 'fam_hedgehog', 'fam_fox', 'fam_owl', 'fam_raven', 'fam_ash_wolf', 'fam_mirror_lynx'];
    const combatPotIds = Object.keys(balanceConfig.potions).filter((pid) => balanceConfig.potions[pid].type === 'combat');
    return `
      <div class="v2-card">
        <div class="v2-row">
          <b>Герой • Мощь ${gameState.squadPower}</b>
          <div style="display:flex;gap:5px;">
            <button class="v2-mini-btn ${s.heroGender === 'witch' ? 'accent' : ''}" data-gender="witch">Ведьма</button>
            <button class="v2-mini-btn ${s.heroGender === 'warlock' ? 'accent' : ''}" data-gender="warlock">Колдун</button>
          </div>
        </div>
        <div class="v2-row">
          <input class="v2-input" style="flex:1" id="v2-nick-input" value="${esc(s.nickname)}" maxlength="20" placeholder="Имя чародея" />
          <button class="v2-mini-btn emerald" data-act="link-account">${s.isGuest ? 'Сохранить' : 'Имя ✓'}</button>
        </div>
        <div class="v2-muted">Площадка: <b>${platformSDK.adapter}</b> • Слотов фамильяров: ${s.squadSlots.length}/${s.squadFamiliarCap} • Знаки: ${s.signs || 0}</div>
      </div>

      <div class="v2-card">
        <b>Силы в бою:</b>
        <div class="v2-muted">Слотов нет — в бой идут все открытые силы: ${gameState.openPowers.map((id) => `${esc(POWERS[id].name)} ${gameState.powerLevel(id)}`).join(' · ') || 'пока ни одной'}. Уровни поднимаются в Книге, «Силы».</div>
        <b>Боевой пояс зелий (до 2 видов):</b>
        <div class="v2-subtabs">
          ${combatPotIds.map((pid) => {
            const p = balanceConfig.potions[pid];
            const active = s.combatPotions.includes(pid);
            return `<button class="v2-mini-btn ${active ? 'accent' : ''}" data-toggle-belt="${pid}">
              ${active ? '✓ ' : ''}${esc(p.name.split(' ')[0])} (×${gameState.itemQty(pid)})
            </button>`;
          }).join('')}
        </div>
      </div>

      ${famIds.map((fid) => {
        const u = s.units[fid];
        const def = balanceConfig.units[fid];
        const inSquad = s.squadSlots.includes(fid);
        const needShards = gameState.nextStarShardsCost(fid);
        const canPromote = needShards != null && u.shards >= needShards;
        return `
          <div class="v2-card" style="opacity:${u.unlocked || u.shards > 0 ? 1 : 0.58}">
            <div class="v2-row">
              <div style="display:flex;align-items:center;gap:8px;">
                <img src="${assetUrl(`${fid}_icon`)}" style="width:42px;height:42px;border-radius:10px;" alt="" />
                <div>
                  <b>${esc(def.name)}</b>
                  ${u.unlocked ? `<span class="v2-tag-chip">${u.stars}★ • ${getRankDef(balanceConfig, u.rank).name}</span>` : `<span class="v2-tag-chip">Осколки: ${u.shards}/${needShards}</span>`}
                  <div class="v2-muted">Роль: ${def.role} • Пас: ${def.passTag} (${def.passIntervalSec}с)${def.rarity === 'mythic' ? ' • Мифик' : ''}</div>
                </div>
              </div>
              <div style="display:flex;flex-direction:column;gap:4px;align-items:flex-end;">
                ${u.unlocked ? `<button class="v2-mini-btn ${inSquad ? 'emerald' : ''}" data-toggle-fam="${fid}">${inSquad ? 'В отряде' : 'Взять'}</button>` : ''}
                ${needShards != null ? `
                  <button class="v2-mini-btn ${canPromote ? 'accent' : ''}" data-promote-star="${fid}" ${canPromote ? '' : 'disabled'}>
                    ${u.unlocked ? `★→${u.stars + 1} (${u.shards}/${needShards})` : `Собрать (${u.shards}/${needShards})`}
                  </button>` : '<span class="v2-tag-chip">6★ МАКС</span>'}
              </div>
            </div>
          </div>
        `;
      }).join('')}
    `;
  }

  // --- Карта Полян 1–4 и Башня 1–25 ---
  _mapTowerBodyHtml() {
    const s = gameState.data;
    if (this.mapTab === 'map') {
      const energyPrice = balanceConfig.worldAndEnergy.energyRefillSapphires[
        Math.min(balanceConfig.worldAndEnergy.energyRefillSapphires.length - 1, s.shop.energyRefillsToday || 0)
      ];

      const curLoc = s.worldState.currentLocation || 'hub';
      const mapPins = [
        { id: 'hub', label: 'Хижина', x: 18, y: 74, icon: 'map_marker_forest', unlocked: true },
        { id: 'glade_1', label: 'Поляна 1', x: 35, y: 61, icon: 'map_marker_forest', unlocked: s.worldState.gladesUnlocked.includes('glade_1') },
        { id: 'glade_2', label: 'Поляна 2', x: 24, y: 42, icon: 'map_marker_forest', unlocked: s.worldState.gladesUnlocked.includes('glade_2') },
        { id: 'glade_3', label: 'Поляна 3', x: 52, y: 55, icon: 'map_marker_grove', unlocked: s.worldState.gladesUnlocked.includes('glade_3') },
        { id: 'glade_4', label: 'Мельница', x: 76, y: 73, icon: 'map_marker_graveyard', unlocked: s.worldState.gladesUnlocked.includes('glade_4') },
        { id: 'future_city', label: 'Городок (Гл.2)', x: 56, y: 33, icon: 'map_marker_city', unlocked: false, future: true },
        { id: 'future_frost', label: 'Роща (Гл.3)', x: 80, y: 24, icon: 'map_marker_frostwood', unlocked: false, future: true },
      ];

      return `
        <div class="v2-worldmap-canvas">
          <img class="v2-worldmap-img" src="${assetUrl('bg_world_map')}" alt="Карта Лунного края" />
          ${mapPins.map((p) => {
            const isHere = curLoc === p.id;
            const ready = p.id.startsWith('glade_') && s.worldState.gladesUnlocked.includes(p.id) && !s.worldState.masteredGlades.includes(p.id);
            return `
              <button
                class="v2-map-pin ${p.unlocked ? 'open' : 'locked'} ${isHere ? 'here' : ''} ${p.future ? 'future' : ''} ${(s.worldState.awakenedGlades || []).includes(p.id) ? 'golden' : ''}"
                style="left:${p.x}%;top:${p.y}%;"
                ${p.unlocked ? `data-map-pin="${p.id}"` : 'disabled'}
                title="${esc(p.label)}"
              >
                <img src="${assetUrl(p.icon)}" alt="" />
                ${ready ? '<span class="v2-pin-dot"></span>' : ''}
                <span class="v2-pin-label">${esc(p.label)}</span>
              </button>
            `;
          }).join('')}
        </div>
        <div class="v2-map-caption" data-map-awake>Край пробуждён: ${(s.worldState.awakenedGlades || []).filter((g) => g.startsWith('glade_')).length} из 4</div>
        <div class="v2-card">
          <div class="v2-row">
            <b>Лунная сила: ⚡ ${s.moonEnergy} / ${gameState.maxMoonEnergy}</b>
            <button class="v2-mini-btn ${s.sapphires >= energyPrice ? 'accent' : ''}" data-act="refill-energy" ${s.sapphires >= energyPrice ? '' : 'disabled'}>+120 (${energyPrice} сапф.)</button>
          </div>
          <div class="v2-row">
            <button class="v2-mini-btn accent" data-travel="hub">В Хижину</button>
          </div>
        </div>
        ${balanceConfig.worldAndEnergy.glades.map((g, idx) => {
          const unlocked = s.worldState.gladesUnlocked.includes(g.id);
          const mastered = s.worldState.masteredGlades.includes(g.id);
          const hg = DAILY.hunt.glades[g.id];
          const huntList = hg ? [`монеты ×${hg.coins}`, ...Object.entries(hg.herbs).map(([k, v]) => `${ITEM_NAMES[k] || k} ×${v}`)].join(', ') : '';
          return `
            <div class="v2-card" style="opacity:${unlocked ? 1 : 0.55}">
              <div class="v2-row">
                <b>Поляна ${idx + 1}: ${esc(g.name)}</b>
                ${unlocked
                  ? `<button class="v2-mini-btn accent" data-travel="${g.id}">Войти</button>`
                  : `<span class="v2-muted">Пройдите Поляну ${idx}</span>`}
              </div>
              ${unlocked ? findsRowHtml(g.id) : ''}
              <div class="v2-muted">Охота: ${esc(huntList)}</div>
              ${mastered ? `
                <div class="v2-subtabs">
                  <button class="v2-mini-btn emerald" data-open-hunt="${g.id}">Охота (${DAILY.hunt.energyCost}⚡)</button>
                </div>
                ${depthRowHtml(g.id)}` : ''}
            </div>
          `;
        }).join('')}
        <div class="v2-card" style="opacity:0.75">
          <b>Будущие главы мира (за туманом)</b>
          <div class="v2-muted">Глава 2: Ведьмин городок • Глава 3: Стеклянная роща • Глава 4: Облачная башня • Ковен и Рейды ковена.</div>
        </div>
      `;
    }

    // Этап 7: Башня снов на 100 этажей и Разломы сна (growthUi.js)
    if (this.mapTab === 'rift') return riftHtml();
    return towerHtml();
  }

  // --- Гримуар, Доска дел, Коллекция ---
  _grimoireBodyHtml() {
    const s = gameState.data;
    if (this.grimoireTab === 'seals') {
      const clues = [
        ['seal_porch_01', 'Крыльцо Хижины'],
        ['seal_glade_1', 'Светлячковая опушка'],
        ['seal_glade_2', 'Грибная тропа'],
        ['seal_glade_3', 'Зеркальный пруд'],
        ['seal_glade_4', 'Старая мельница'],
      ];
      const found = new Set(s.worldState.alienSealsFound);
      const count = clues.filter(([id]) => found.has(id)).length;
      return `
        <section class="v2-card v2-investigation" aria-labelledby="v2-seal-title">
          <div class="v2-investigation-lead">
            <img src="${assetUrl('prop_alien_seal')}" alt="" />
            <div>
              <h2 id="v2-seal-title">Чужая печать</h2>
              <span>${count} / ${clues.length} улик</span>
            </div>
          </div>
          <p>Кто-то пометил Хижину. Используй «Взгляд сквозь морок» на полянах, чтобы проявить следы.</p>
          <ul class="v2-clue-list">
            ${clues.map(([id, name]) => `<li class="${found.has(id) ? 'is-found' : ''}"><span aria-hidden="true">${found.has(id) ? '✦' : '◇'}</span>${name}<small>${found.has(id) ? 'Найдена' : 'Не найдена'}</small></li>`).join('')}
          </ul>
          ${count === clues.length ? '<p class="v2-seal-result"><b>Светящаяся нить сошлась.</b> Все печати указывают на Ведьмин Град.</p>' : ''}
        </section>
      `;
    }

    if (this.grimoireTab === 'cases') {
      return contentConfig.noticeBoardCases.map((c) => {
        // Этап 5 и 8: дела главы — улики картинками и выбор виновника (storyUi.js); дела закрытых полян скрыты
        if (c.glade !== 'glade_1' && !s.worldState.gladesUnlocked.includes(c.glade)) return '';
        if (caseById(c.id)) return caseStoryHtml(this, c.id);
        const done = s.casesCompleted.includes(c.id);
        const hasSpell = !c.requiresSpell || s.unlockedSpells.includes(c.requiresSpell);
        const hasPot = !c.requiresPotion || gameState.itemQty(c.requiresPotion) >= 1;
        const can = !done && hasSpell && hasPot;
        const inWorld = c.id === 'case_hearth_ember';
        const reqLabel = c.requiresPotion
          ? `Нужно зелье: ${ITEM_NAMES[c.requiresPotion]} (${gameState.itemQty(c.requiresPotion)}/1)`
          : `Нужна стихия: ${balanceConfig.spells[c.requiresSpell]?.name}`;
        return `
          <div class="v2-card" style="opacity:${done ? 0.65 : 1}">
            <div class="v2-row">
              <b>${done ? '✓ ' : ''}${esc(c.title)}</b>
              <span class="v2-tag-chip">${c.kind === 'detective' ? 'Детектив' : 'Мирное'}</span>
            </div>
            <div class="v2-muted">${esc(c.replica)}</div>
            <div class="v2-muted">${esc(reqLabel)} • Награда: ${Object.entries(c.rewards).map(([k, v]) => `${ITEM_NAMES[k] || k} +${v}`).join(', ')}</div>
            ${!done ? `
              <div class="v2-row">
                ${inWorld
                  ? `<button class="v2-mini-btn accent" data-hearth-travel="${c.glade}" ${can ? '' : 'disabled'}>К погасшему очагу</button>`
                  : `<button class="v2-mini-btn ${can ? 'emerald' : ''}" data-complete-case="${c.id}" ${can ? '' : 'disabled'}>Выполнить дело</button>`}
                ${!hasPot && c.requiresPotion ? `<button class="v2-mini-btn" data-act="go-brew-potions">Сварить в Котле →</button>` : ''}
              </div>` : ''}
          </div>
        `;
      }).join('');
    }

    // Коллекция (Бестиарий + 6 стихийных реакций)
    return `
      <div class="v2-card">
        <b>6 Стихийных реакций боя</b>
        ${balanceConfig.reactions.map((r) => `
          <div class="v2-muted"><b>${esc(r.name)}</b> (×${r.dmgMult}): метка [${r.tag.join('/')}] + ${r.spell.map((sp) => balanceConfig.spells[sp].name).join('/')}</div>
        `).join('')}
      </div>
      <div class="v2-card">
        <b>Бестиарий Лунного края</b>
        ${Object.entries(balanceConfig.enemies).map(([, e]) => `
          <div class="v2-muted">• <b>${esc(e.name)}</b> — HP ${e.hp}, ATK ${e.atk}, DEF ${e.def}${e.isBoss ? ' (БОСС)' : ''}</div>
        `).join('')}
      </div>
    `;
  }

  // --- Магазин 100k+, VIP 1–12 и Заезжий торговец ---
  _shopBodyHtml() {
    const s = gameState.data;
    const msk = gameState.mskInfo;

    if (this.shopTab === 'vip') {
      const nextThreshold = balanceConfig.arenaAndShop.archmageThresholds[s.archmageLevel] || 150000;
      const canSub = gameState.subscriptionActive && s.shop.subLastClaimDate !== msk.dateStr;
      const canDaily = gameState.vipInfo.dailyChest && s.shop.vipDailyClaimedDate !== msk.dateStr;
      const canWeekly = s.archmageLevel >= 9 && s.shop.vipWeeklyMythicWeek !== msk.weekKey;
      return `
        <div class="v2-card">
          <div class="v2-row">
            <b>Статус Архимага: Ур. ${s.archmageLevel} / 12</b>
            <span class="v2-tag-chip">${s.archmageXp.toLocaleString('ru-RU')} / ${nextThreshold.toLocaleString('ru-RU')}</span>
          </div>
          <div class="v2-progress-track"><div class="v2-progress-fill" style="width:${Math.min(100, Math.round((s.archmageXp / nextThreshold) * 100))}%"></div></div>
          <div class="v2-muted">1 ₽ покупок = 1 очко статуса (несгораемо). Слоты Котла: ${gameState.maxCauldronSlots} • Кап энергии: ${gameState.maxMoonEnergy}</div>
          <div class="v2-subtabs">
            ${gameState.subscriptionActive ? `<button class="v2-mini-btn ${canSub ? 'emerald' : ''}" data-act="claim-sub-daily" ${canSub ? '' : 'disabled'}>Подписка +100 сапф.</button>` : ''}
            <button class="v2-mini-btn ${canDaily ? 'emerald' : ''}" data-act="claim-vip-daily" ${canDaily ? '' : 'disabled'}>Сундук дня (VIP 4)</button>
            <button class="v2-mini-btn ${canWeekly ? 'accent' : ''}" data-act="claim-vip-weekly" ${canWeekly ? '' : 'disabled'}>Миф. сундук (VIP 9/12)</button>
          </div>
        </div>
        ${balanceConfig.arenaAndShop.archmageLevels.map((lv) => `
          <div class="v2-lb-row ${s.archmageLevel >= lv.level ? 'me' : ''}">
            <span><b>VIP ${lv.level}</b> (${lv.xp.toLocaleString('ru-RU')} ₽)</span>
            <span class="v2-muted">
              ${lv.level === 1 ? 'Сбор со всех полян' :
                lv.level === 2 ? '-15% варка, +1 Арена' :
                lv.level === 3 ? '+10 энергия, +1 босс-рейд' :
                lv.level === 4 ? '-30% варка, +2 Арена, сундук дня' :
                lv.level === 5 ? '2-й слот Котла, рамка' :
                lv.level === 6 ? '-15% Торговец, +25 энергия' :
                lv.level === 7 ? '+10% монеты рейдов, +3 Арена' :
                lv.level === 8 ? '+40 энергия, значок' :
                lv.level === 9 ? 'Нед. сундук 30 миф. оск.' :
                lv.level === 10 ? 'Мгновенная варка, +5 Арена' :
                lv.level === 11 ? '+20% монеты/пыль, зол. рамка' :
                '60 миф. оск., +8 Арена, Титул'}
            </span>
          </div>
        `).join('')}
      `;
    }

    if (this.shopTab === 'trader') {
      const offers = gameState.getTraderOffers();
      return `
        <div class="v2-card">
          <div class="v2-row">
            <b>Заезжий торговец</b>
            ${gameState.vipInfo.traderDiscountPct > 0 ? '<span class="v2-tag-chip">VIP 6: -15%</span>' : '<span class="v2-muted">Обновляется ежедневно</span>'}
          </div>
          ${offers.map((o) => {
            const bought = !!s.shop.traderBoughtToday[o.id];
            const can = !bought && s.coins >= o.coins;
            return `
              <div class="v2-row">
                <span>${esc(o.label)} — <b>${o.coins} монет</b></span>
                <button class="v2-mini-btn ${can ? 'emerald' : ''}" data-buy-trader="${o.id}" ${can ? '' : 'disabled'}>${bought ? 'Куплено' : 'Купить'}</button>
              </div>`;
          }).join('')}
        </div>
        <div class="v2-card">
          <b>Обмен трав 2 → 1</b>
          <div class="v2-row">
            <select class="v2-select" id="v2-ex-from" style="flex:1">
              ${HERB_LIST.map((h) => `<option value="${h}" ${h === this.exchangeFrom ? 'selected' : ''}>${ITEM_NAMES[h]} (${gameState.itemQty(h)})</option>`).join('')}
            </select>
            <span>→</span>
            <select class="v2-select" id="v2-ex-to" style="flex:1">
              ${HERB_LIST.map((h) => `<option value="${h}" ${h === this.exchangeTo ? 'selected' : ''}>${ITEM_NAMES[h]} (${gameState.itemQty(h)})</option>`).join('')}
            </select>
          </div>
          <button class="v2-btn emerald" data-act="trader-exchange" ${gameState.itemQty(this.exchangeFrom) >= 2 && this.exchangeFrom !== this.exchangeTo ? '' : 'disabled'}>
            Обменять 2 × ${ITEM_NAMES[this.exchangeFrom]} → 1 × ${ITEM_NAMES[this.exchangeTo]}
          </button>
        </div>
      `;
    }

    // Вкладка Магазин (все 4 эшелона, 14 SKU, чекаут PlatformSDK)
    const tiers = [
      { title: '1. Старт и подписки', filter: (x) => ['once', 'monthly', 'season'].includes(x.limit) },
      { title: '2. Срочные триггер-акции (2ч)', filter: (x) => x.limit === 'trigger_24h' },
      { title: '3. Наборы Гонки (до 3/нед)', filter: (x) => x.limit === 'weekly_3' },
      { title: '4. Сапфиры (×2 на 1-ю покупку)', filter: (x) => x.limit === 'unlimited' },
    ];
    return `
      <div class="v2-muted">Оплата через <b>${platformSDK.adapter}</b> (тест-чекаут активен до подключения ключей шлюза). Все покупки дают очки Архимага (1 ₽ = 1 очко).</div>
      ${tiers.map((tier) => {
        const list = balanceConfig.arenaAndShop.skus.filter(tier.filter);
        return `
          <div class="v2-tier-head">${tier.title}</div>
          ${list.map((sku) => {
            const capKey = `${msk.weekKey}:${sku.sku}`;
            const boughtWk = s.shop.weeklyCaps[capKey] || 0;
            const boughtOnce = sku.limit === 'once' && Object.values(s.shop.orders).some((o) => o.sku === sku.sku);
            const atCap = boughtOnce || (sku.limit === 'weekly_3' && boughtWk >= 3);
            const isX2 = sku.firstPurchaseDouble && !s.shop.firstGemBought[sku.sku];
            const descParts = [];
            if (sku.sapphires || sku.sapphiresInstant || sku.sapphiresTotal) {
              const g = sku.sapphires || sku.sapphiresInstant || sku.sapphiresTotal;
              descParts.push(`${isX2 ? `${g * 2} (×2!)` : g} сапф.`);
            }
            if (sku.lunarTokens) descParts.push(`${sku.lunarTokens} Лунн. жет.`);
            if (sku.starTokens) descParts.push(`${sku.starTokens} Звёздн. жет.`);
            if (sku.mythicShards) descParts.push(`${sku.mythicShards} миф. оск.`);
            if (sku.amuletRarity) descParts.push(`Амулет`);
            if (sku.limit === 'weekly_3') descParts.push(`Нед: ${boughtWk}/3`);
            return `
              <div class="v2-card">
                <div class="v2-row">
                  <div>
                    <b>${esc(sku.name)}</b> ${isX2 ? '<span class="v2-tag-chip">×2!</span>' : ''}
                    <div class="v2-muted">${esc(descParts.join(' • '))}</div>
                  </div>
                  <button class="v2-mini-btn ${atCap ? '' : 'accent'}" data-buy-sku="${sku.sku}" ${atCap ? 'disabled' : ''}>
                    ${atCap ? 'Лимит' : `${sku.priceRub.toLocaleString('ru-RU')} ₽`}
                  </button>
                </div>
              </div>`;
          }).join('')}
        `;
      }).join('')}
    `;
  }

  // --- Моральная развилка Старой мельницы ---
  _millChoiceBodyHtml() {
    const mc = contentConfig.millMoralChoice;
    return `
      <div class="v2-card">
        <div>${esc(mc.prompt)}</div>
      </div>
      ${mc.options.map((opt) => `
        <div class="v2-card" style="border-color:${opt.id === 'exile' ? 'var(--rank-green)' : 'var(--astral)'}">
          <b>${esc(opt.title)}</b>
          <div class="v2-muted">${esc(opt.summary)}</div>
          <button class="v2-btn ${opt.id === 'exile' ? 'emerald' : 'gold'}" data-mill-choice="${opt.id}">Выбрать: ${esc(opt.title)}</button>
        </div>
      `).join('')}
    `;
  }

  // --- Срочные 2-часовые триггер-акции ---
  _triggerOffersBodyHtml() {
    const now = Date.now();
    const offers = gameState.getActiveTriggerOffers(now);
    if (!offers.length) {
      return '<div class="v2-card"><div class="v2-muted">Сейчас нет активных срочных акций.</div></div>';
    }
    return offers.map((o) => {
      const meta = TRIGGER_SKU_MAP[o.key];
      const sku = balanceConfig.arenaAndShop.skus.find((x) => x.sku === meta?.sku);
      if (!sku) return '';
      const remSec = Math.ceil((o.expiresAt - now) / 1000);
      return `
        <div class="v2-card" style="border-color:var(--danger)">
          <div class="v2-row">
            <b>🔥 ${esc(sku.name)}</b>
            <span class="v2-countdown-urgent">⏱ ${fmtDur(remSec)}</span>
          </div>
          <div class="v2-muted">${esc(meta.headline)}</div>
          <button class="v2-btn gold" data-buy-sku="${sku.sku}">Забрать за ${sku.priceRub.toLocaleString('ru-RU')} ₽</button>
        </div>
      `;
    }).join('');
  }

  // -------------------------------------------------------------------------
  // Привязка обработчиков
  // -------------------------------------------------------------------------

  _bindWorldEvents() {
    const on = (sel, fn) => this.root.querySelector(sel)?.addEventListener('click', fn);
    on('[data-act="sight"]', () => this.worldCtx?.onSight?.());
    on('[data-act="open-squad"]', () => this.openBook('familiars'));
    on('[data-act="open-hero"]', () => this.openBook('hero', 'hero'));
    on('[data-act="open-book"]', () => this.openBook(null, 'journal'));
    on('[data-act="open-menu"]', () => { audioAnchors.playUiClick(); this.toggleMenu(); });
    on('[data-act="world-action"]', () => this.stage?.actOnFocus());
    on('[data-act="next-goal"]', () => this.followNextGoal());
    on('[data-act="cat-peek"]', () => {
      this.catPeek = null;
      this.lastInputAt = Date.now();
      this.render();
    });
    this.root.querySelectorAll('[data-act="open-cauldron"]').forEach((el) => {
      el.addEventListener('click', () => this.openModal('cauldron'));
    });
    on('[data-act="open-altar"]', () => this.openModal('altar', { tab: 'lunar' }));
    on('[data-act="open-magic-power"]', () => this.openBook('powers', 'hero'));   // этап 3: силы — в Книге
    on('[data-act="open-grimoire"]', () => this.openBook('story'));
    on('[data-act="open-map"]', () => this.openModal('map_tower'));
    on('[data-act="open-arena"]', () => this.openModal('arena'));
    on('[data-act="open-shop"]', () => this.openModal('shop'));
    on('[data-act="open-trigger-offer"]', () => this.openModal('trigger_offers'));
    on('[data-act="dismiss-arena-notice"]', () => gameState.dismissArenaNotice());
    on('[data-act="toggle-mute"]', () => {
      audioAnchors.toggleMute();
      this.render();
    });
  }

  _bindDialogueEvents() {
    this.root.querySelector('[data-act="dlg-close"]')?.addEventListener('click', () => this.hideDialogue());
    this.root.querySelector('[data-act="dlg-cta"]')?.addEventListener('click', () => {
      const fn = this.dialogue?.onCta;
      this.hideDialogue();
      if (fn) fn();
    });
  }

  _bindModalEvents() {
    if (!this.modal) return;
    if (this.modal.name === 'book' || this.modal.name === 'cauldron') bindPersonalGoal(this);
    if (this.modal.name === 'book') bindBook(this);
    if (this.modal.name === 'bag') bindBagWindow(this);
    if (this.modal.name === 'well') bindWellWindow(this);
    if (this.modal.name === 'menu') {
      const bg = this.root.querySelector('[data-menu-backdrop]');
      bg?.addEventListener('click', (e) => { if (e.target === bg) this.closeModal(); });
      this.root.querySelectorAll('[data-menu]').forEach((el) => {
        el.addEventListener('click', () => this.onMenuItem(el.dataset.menu));
      });
    }
    if (this.modal.name === 'prep') bindPrep(this);
    if (this.modal.name === 'pause_card') bindPauseCard(this);
    bindStoryUi(this);
    bindDailyUi(this);
    bindGrowthUi(this);
    bindGrowthWindows(this);
    bindCircleUi(this);
    bindFinaleUi(this);

    this.root.querySelector('[data-act="close-modal"]')?.addEventListener('click', () => this.closeModal());

    // Вкладки
    this.root.querySelectorAll('[data-tab]').forEach((el) => {
      el.addEventListener('click', () => {
        audioAnchors.playUiClick();
        const t = el.dataset.tab;
        if (this.modal.name === 'cauldron') this.cauldronTab = t;
        else if (this.modal.name === 'squad') this.squadTab = t;
        else if (this.modal.name === 'altar') this.altarTab = t;
        else if (this.modal.name === 'arena') this.arenaTab = t;
        else if (this.modal.name === 'shop') this.shopTab = t;
        else if (this.modal.name === 'map_tower') this.mapTab = t;
        else if (this.modal.name === 'grimoire') this.grimoireTab = t;
        this.render();
      });
    });

    // Котёл
    this.root.querySelectorAll('[data-pick-unit]').forEach((el) => {
      el.addEventListener('click', () => { this.cauldronUnitId = el.dataset.pickUnit; this.render(); });
    });
    this.root.querySelectorAll('[data-craft-treat]').forEach((el) => {
      el.addEventListener('click', () => {
        const res = gameState.act('craft_treat', { treatId: el.dataset.craftTreat });
        if (res.ok) audioAnchors.playCauldronBubble();
        this.render();
      });
    });
    this.root.querySelectorAll('[data-brew-slot]').forEach((el) => {
      el.addEventListener('click', () => {
        const res = gameState.brewCauldronSlot(this.cauldronUnitId, Number(el.dataset.brewSlot));
        if (res.ok) audioAnchors.playCauldronBubble();
        this.render();
      });
    });
    this.root.querySelector('[data-act="ascend-unit"]')?.addEventListener('click', () => {
      const res = gameState.ascendUnit(this.cauldronUnitId);
      if (res.ok) {
        audioAnchors.playSummonFlash();
        this.showToast(`Возвышение выполнено! Новый ранг: ${getRankDef(balanceConfig, res.rank).name}`);
      }
      this.render();
    });
    this.root.querySelectorAll('[data-brew-potion]').forEach((el) => {
      el.addEventListener('click', () => {
        const res = gameState.brewPotion(el.dataset.brewPotion);
        if (res.ok) {
          audioAnchors.playCauldronBubble();
          this.showToast(res.instant ? 'Зелье сварено мгновенно!' : `Зелье поставлено в Котёл (${res.brewSec}с)`);
        }
        this.render();
      });
    });
    this.root.querySelectorAll('[data-brew-potion-alt]').forEach((el) => {
      el.addEventListener('click', () => {
        const res = gameState.brewPotion(el.dataset.brewPotionAlt, { useAltRecipe: true });
        if (res.ok) {
          audioAnchors.playCauldronBubble();
          this.showToast('Сварено из Ночного цвета!');
        }
        this.render();
      });
    });
    this.root.querySelectorAll('[data-claim-brew]').forEach((el) => {
      el.addEventListener('click', () => {
        const res = gameState.claimBrewJob(el.dataset.claimBrew);
        if (res.ok) {
          audioAnchors.playVictoryCoins();
          this.showToast(`Получено: ${ITEM_NAMES[res.potionId] || res.potionId}`);
        }
        this.render();
      });
    });

    // Алтарь
    const doSummon = (type, count) => {
      const res = gameState.summonAltar(type, count);
      if (res.ok) {
        audioAnchors.playSummonFlash();
        this.lastSummonDrops = res.drops;
        // Новый спутник получает собственный показ; остальной улов виден в Алтаре.
        const fresh = res.drops.find((d) => d.kind === 'familiar' && d.isNew);
        if (fresh) {
          this.modal = { name: 'summon_reveal', opts: { unitId: fresh.unitId } };
        }
      }
      this.render();
    };
    this.root.querySelector('[data-act="reveal-take"]')?.addEventListener('click', () => {
      audioAnchors.playUiClick();
      this.lastSummonDrops = null;
      if (wellRevealTake(this)) return;   // этап 6: показ из Лунного колодца — следующий новый друг или снова колодец
      this.closeModal();
    });
    this.root.querySelectorAll('[data-pick-hero]').forEach((el) => {
      el.addEventListener('click', () => {
        const fn = this.modal?.opts?.onPick;
        gameState.chooseHero(el.dataset.pickHero);
        this.closeModal();
        fn?.(el.dataset.pickHero);
      });
    });
    this.root.querySelector('[data-act="summon-lunar"]')?.addEventListener('click', () => doSummon('lunar', 1));
    this.root.querySelector('[data-act="summon-lunar-10"]')?.addEventListener('click', () => doSummon('lunar', 10));
    this.root.querySelector('[data-act="summon-star"]')?.addEventListener('click', () => doSummon('star', 1));
    this.root.querySelector('[data-act="summon-star-10"]')?.addEventListener('click', () => doSummon('star', 10));
    this.root.querySelector('[data-act="start-mythic-trial"]')?.addEventListener('click', () => {
      this.closeModal();
      this.worldCtx?.onStartCombat?.({
        mode: 'mythic_trial',
        title: 'Пробник: Пепельный Волк 3★',
        returnScene: 'HubScene',
      });
    });
    this.root.querySelectorAll('[data-buy-dust]').forEach((el) => {
      el.addEventListener('click', () => {
        const res = gameState.buyStarDustItem(el.dataset.buyDust);
        if (res.ok) {
          audioAnchors.playVictoryCoins();
          this.showToast('Обмен за Звёздную пыль выполнен!');
        }
        this.render();
      });
    });

    // Отряд, профиль, Звёзды и Амулеты
    this.root.querySelectorAll('[data-gender]').forEach((el) => {
      el.addEventListener('click', () => { gameState.setHeroGender(el.dataset.gender); this.render(); });
    });
    this.root.querySelector('[data-act="link-account"]')?.addEventListener('click', async () => {
      const input = this.root.querySelector('#v2-nick-input');
      if (!input) return;
      const res = await platformSDK.linkAccount(input.value);
      if (res.ok) {
        gameState.setNickname(input.value);
        this.showToast('Профиль привязан и сохранён!');
      }
    });
    this.root.querySelectorAll('[data-toggle-fam]').forEach((el) => {
      el.addEventListener('click', () => { gameState.toggleSquadFamiliar(el.dataset.toggleFam); this.render(); });
    });
    this.root.querySelectorAll('[data-promote-star]').forEach((el) => {
      el.addEventListener('click', () => {
        const res = gameState.promoteFamiliarStar(el.dataset.promoteStar);
        if (res.ok) {
          audioAnchors.playSummonFlash();
          this.showToast(res.unlocked ? 'Спутник собран (1★)!' : `Звёздность повышена до ${res.stars}★!`);
        }
        this.render();
      });
    });
    this.root.querySelectorAll('[data-toggle-belt]').forEach((el) => {
      el.addEventListener('click', () => { gameState.toggleCombatPotion(el.dataset.toggleBelt); this.render(); });
    });
    this.root.querySelectorAll('[data-equip-amu]').forEach((el) => {
      el.addEventListener('click', () => { gameState.toggleEquipAmulet(el.dataset.equipAmu); this.render(); });
    });
    this.root.querySelectorAll('[data-upgrade-amu]').forEach((el) => {
      el.addEventListener('click', () => {
        const res = gameState.upgradeAmulet(el.dataset.upgradeAmu);
        if (res.ok) {
          audioAnchors.playCauldronBubble();
          this.showToast(`Амулет усилен до Ур. ${res.level}!`);
        }
        this.render();
      });
    });

    // Карта, Урожай, Рейды и Башня
    this.root.querySelectorAll('[data-travel], [data-map-pin]').forEach((el) => {
      el.addEventListener('click', () => {
        const loc = el.dataset.travel || el.dataset.mapPin;
        if (!loc) return;
        this.closeModal();
        this.worldCtx?.onTravel?.(loc);
      });
    });
    this.root.querySelector('[data-act="refill-energy"]')?.addEventListener('click', () => {
      const res = gameState.refillMoonEnergy();
      if (res.ok) {
        audioAnchors.playVictoryCoins();
        this.showToast('+120 Лунной силы!');
      }
      this.render();
    });
    this.root.querySelector('[data-act="collect-all-glades"]')?.addEventListener('click', () => {
      const res = gameState.collectAllMasteredGlades();
      if (res.ok) {
        audioAnchors.playVictoryCoins();
        this.showToast(`Собран урожай с ${res.collected.length} полян!`);
      }
      this.render();
    });
    this.root.querySelectorAll('[data-open-hunt]').forEach((el) => {
      el.addEventListener('click', () => this.openModal('hunt'));
    });
    this.root.querySelectorAll('[data-harvest-glade]').forEach((el) => {
      el.addEventListener('click', () => {
        const res = gameState.collectGladeHarvest(el.dataset.harvestGlade);
        if (res.ok) {
          audioAnchors.playVictoryCoins();
          this.showToast('12-часовой урожай собран!');
        }
        this.render();
      });
    });
    this.root.querySelectorAll('[data-raid-glade]').forEach((el) => {
      el.addEventListener('click', () => {
        const res = gameState.raidGlade(el.dataset.raidGlade, { boss: false });
        if (res.ok) {
          audioAnchors.playVictoryCoins();
          this.showToast('Рейд выполнен!');
        }
        this.render();
      });
    });
    this.root.querySelectorAll('[data-boss-raid]').forEach((el) => {
      el.addEventListener('click', () => {
        const res = gameState.raidGlade(el.dataset.bossRaid, { boss: true });
        if (res.ok) {
          audioAnchors.playVictoryCoins();
          this.showToast('Босс-рейд выполнен!');
        }
        this.render();
      });
    });
    this.root.querySelectorAll('[data-tower-floor]').forEach((el) => {
      el.addEventListener('click', () => {
        const floor = Number(el.dataset.towerFloor);
        this.closeModal();
        this.worldCtx?.onStartCombat?.({
          mode: 'tower',
          floor,
          title: `Башня • Этаж ${floor}`,
          returnScene: 'HubScene',
        });
      });
    });

    // Арена и Гонка
    this.root.querySelectorAll('[data-race-kind]').forEach((el) => {
      el.addEventListener('click', () => { this.raceKind = el.dataset.raceKind; this.render(); });
    });
    this.root.querySelector('[data-act="buy-arena-attempt"]')?.addEventListener('click', () => {
      const res = gameState.buyArenaAttempt();
      if (res.ok) this.showToast('+1 попытка Арены!');
      this.render();
    });
    this.root.querySelector('[data-act="claim-arena-payout"]')?.addEventListener('click', () => {
      const res = gameState.claimDailyArenaPayout();
      if (res.ok) {
        audioAnchors.playVictoryCoins();
        this.showToast(`Выплата Круга 20:00: +${res.tier.sapphires} сапфиров`);
      }
      this.render();
    });
    this.root.querySelectorAll('[data-arena-fight]').forEach((el) => {
      el.addEventListener('click', () => {
        const opp = gameState.data.arena.roster.find((r) => r.id === el.dataset.arenaFight);
        if (!opp) return;
        this.closeModal();
        this.worldCtx?.onStartCombat?.({
          mode: 'arena',
          title: `Круг ведьм • #${opp.rankPos} ${opp.nickname}`,
          returnScene: 'HubScene',
          defender: opp,
          defenderSquad: opp.defenseSquad,
        });
      });
    });

    // Магазин, VIP и Торговец
    this.root.querySelectorAll('[data-buy-sku]').forEach((el) => {
      el.addEventListener('click', async () => {
        const skuId = el.dataset.buySku;
        const sku = balanceConfig.arenaAndShop.skus.find((x) => x.sku === skuId);
        if (!sku) return;
        const pay = await platformSDK.purchase(skuId, sku.priceRub);
        if (!pay.ok) return;
        const res = gameState.purchaseSku(skuId, { orderId: pay.orderId });
        if (res.ok) {
          audioAnchors.playVictoryCoins();
          this.showToast(`Куплено: ${sku.name} • VIP ${res.archmageLevel}`);
        }
        this.render();
      });
    });
    this.root.querySelector('[data-act="claim-sub-daily"]')?.addEventListener('click', () => {
      if (gameState.claimSubscriptionDaily().ok) {
        audioAnchors.playVictoryCoins();
        this.showToast('+100 ежедневных сапфиров!');
      }
      this.render();
    });
    this.root.querySelector('[data-act="claim-vip-daily"]')?.addEventListener('click', () => {
      if (gameState.claimVipDailyChest().ok) {
        audioAnchors.playVictoryCoins();
        this.showToast('Ежедневный сундук Архимага получен!');
      }
      this.render();
    });
    this.root.querySelector('[data-act="claim-vip-weekly"]')?.addEventListener('click', () => {
      const res = gameState.claimVipWeeklyMythicChest();
      if (res.ok) {
        audioAnchors.playSummonFlash();
        this.showToast(`Еженедельный мифический сундук: +${res.shards} оск.!`);
      }
      this.render();
    });
    this.root.querySelectorAll('[data-buy-trader]').forEach((el) => {
      el.addEventListener('click', () => {
        const res = gameState.buyTraderOffer(el.dataset.buyTrader);
        if (res.ok) {
          audioAnchors.playVictoryCoins();
          this.showToast(`Куплено: ${res.offer.label}`);
        }
        this.render();
      });
    });
    this.root.querySelector('#v2-ex-from')?.addEventListener('change', (e) => {
      this.exchangeFrom = e.target.value;
      this.render();
    });
    this.root.querySelector('#v2-ex-to')?.addEventListener('change', (e) => {
      this.exchangeTo = e.target.value;
      this.render();
    });
    this.root.querySelector('[data-act="trader-exchange"]')?.addEventListener('click', () => {
      if (gameState.exchangeTraderHerb(this.exchangeFrom, this.exchangeTo).ok) {
        audioAnchors.playCauldronBubble();
        this.showToast(`Обмен выполнен: +1 ${ITEM_NAMES[this.exchangeTo]}`);
      }
      this.render();
    });

    // Гримуар и Дела
    this.root.querySelectorAll('[data-hearth-travel]').forEach((el) => el.addEventListener('click', (e) => {
      const glade = e.currentTarget.dataset.hearthTravel;
      this.closeModal();
      if (gameState.data.worldState.currentLocation === glade) {
        this.showToast('Печь Тихона — посреди деревни.');
      } else {
        this.worldCtx?.onTravel?.(glade);
      }
    }));
    this.root.querySelectorAll('[data-complete-case]').forEach((el) => {
      el.addEventListener('click', () => {
        const res = gameState.completeCase(el.dataset.completeCase);
        if (res.ok) {
          audioAnchors.playClueChime();
          this.showToast('Дело закрыто! Награда получена.');
        }
        this.render();
      });
    });
    this.root.querySelectorAll('[data-act="go-brew-potions"]').forEach((el) => el.addEventListener('click', () => {
      this.openModal('cauldron', { tab: 'potions' });
    }));

    // Моральная развилка Старой мельницы
    this.root.querySelectorAll('[data-mill-choice]').forEach((el) => {
      el.addEventListener('click', () => {
        const ch = el.dataset.millChoice;
        const res = gameState.chooseMillOutcome(ch);
        if (res.ok) {
          audioAnchors.playSummonFlash();
          this.closeModal();
          this.showToast(ch === 'exile'
            ? 'Дух изгнан! Получен Редкий амулет «Корень дуба» и 1 200 монет.'
            : 'Уговор заключён! Каждые 12ч расцветает Ночной цвет (+3).');
        }
      });
    });

    // Предбой
    this.root.querySelector('[data-act="start-prebattle"]')?.addEventListener('click', () => {
      const fn = this.modal?.opts?.onFight;
      this.closeModal();
      if (fn) fn();
    });

    // Итог боя
    this.root.querySelector('[data-act="combat-continue"]')?.addEventListener('click', () => {
      const fn = this.modal?.opts?.onContinue;
      this.closeModal();
      if (fn) fn();
    });
    this.root.querySelector('[data-act="combat-retry"]')?.addEventListener('click', () => {
      const fn = this.modal?.opts?.onRetry;
      this.closeModal();
      if (fn) fn();
    });
  }
}
