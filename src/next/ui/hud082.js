// v0.8.2 — компактный мобильный HUD: портрет (профиль героя), уровень и опыт, ресурсы, мана во весь ряд,
// правая колонка и временное уведомление о цели. Новая версия (этап 4): в колонке только «Книга» и «Карта» (дизайн, раздел 6),
// уведомление «Новая цель» говорит голосом кота.
// Методы подмешиваются в UIScene (как windows08), поэтому `this` — UIScene. Размеры — UI.hud / UI.side / UI.menu.
import { mapOpen } from '../config/prologue.js';
import { showHeroProfile } from './heroProfileUI.js';
import { VIEW, COLORS } from '../config/game.config.js';
import { UI } from '../config/ui.config.js';
import { MSG } from '../state/EventBus.js';
import { services } from '../services.js';
import { xpToNext } from '../game/systems/familiars.js';
import { addNoticeClose } from './noticeClose.js';
import { ensureTexture, drawPlate, UIBar } from './widgets.js';
import { addCraftMedallion, addCraftPortrait } from './witchcraftUI.js';

const FONT = UI.font;
const SH = UI.shadow;
const W = VIEW.width;
const H = VIEW.height;
const fit = (img, size) => { img.setScale(size / Math.max(img.width, img.height, 1)); return img; };
const STROKE = { stroke: '#120b07', strokeThickness: 5 };

/** Вертикальное затемнение: from — непрозрачность у края, к другому краю — 0. */
function shade(scene, key, h, from, up) {
  ensureTexture(scene, key, W, h, (ctx, w, hh) => {
    const g = ctx.createLinearGradient(0, up ? hh : 0, 0, up ? 0 : hh);
    g.addColorStop(0, `rgba(12,7,4,${from})`);
    g.addColorStop(0.5, `rgba(12,7,4,${from * 0.55})`);
    g.addColorStop(1, 'rgba(12,7,4,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, hh);
  }, 0);
  return key;
}

export const hud082 = {
  // ================================================================== верхний HUD
  buildTopHud() {
    const T = UI.hud;
    this.topShade = this.add.image(0, 0, shade(this, 'ui:shade:top', 250, T.shade, false)).setOrigin(0).setDisplaySize(W, 250).setDepth(-4);
    this.bottomShade = this.add.image(0, H - 270, shade(this, 'ui:shade:bottom', 270, T.bottomShade, true)).setOrigin(0).setDisplaySize(W, 270).setDepth(-4);

    // портрет — кнопка профиля героя
    this.portraitGlow = this.add.image(T.portraitX, T.portraitY, 'fx_glow').setTint(COLORS.gold).setBlendMode('ADD').setScale(1.1).setAlpha(0.18);
    this.portrait = addCraftPortrait(this, T.portraitX, T.portraitY, T.portrait);
    this.portraitHit = this.add.zone(T.portraitX, T.portraitY, T.portraitHit, T.portraitHit).setInteractive({ useHandCursor: true });
    this.portraitHit.on('pointerdown', () => {
      if (this.modal) return;
      services.audio.play('ui_click');
      this.tweens.add({ targets: this.portrait, scale: '*=0.94', duration: 70, yoyo: true });
      this.openHeroProfile();
    });
    this.syncDot = this.add.circle(T.portraitX + 40, T.portraitY + 40, 8, 0x5fd68a).setStrokeStyle(2, 0x120b07, 0.9).setVisible(false);

    // уровень, полоса опыта, сколько осталось
    const x0 = T.portraitX + T.portrait / 2 + 14;          // 138
    this.levelText = this.add.text(x0, 38, '', { fontFamily: FONT, fontSize: T.level, fontStyle: 'bold', color: '#fbefd2', shadow: SH, ...STROKE }).setOrigin(0, 0.5);
    this.xpBarX = x0 + 92;
    this.xpBar = new UIBar(this, this.xpBarX, 34, T.xp.w, T.xp.h, 'xp');
    this.xpCaption = this.add.text(this.xpBarX - 2, 70, '', { fontFamily: FONT, fontSize: T.caption, color: '#fbefd2', shadow: SH, ...STROKE, strokeThickness: 4 }).setOrigin(0, 0.5);

    // ресурсы: монеты и сапфиры — столбиком, чтобы длинные числа не наезжали на соседей
    const rx = this.xpBarX + T.xp.w + 36;                  // центр иконок (≈ 446): справа до колонки — место под 7 цифр
    this.resX = rx;
    this.coinIcon = fit(this.add.image(rx, 32, 'icon_coin'), T.resIcon);
    this.coinText = this.add.text(rx + 24, 32, '0', { fontFamily: FONT, fontSize: T.resNumber, fontStyle: 'bold', color: '#fbefd2', shadow: SH, ...STROKE, strokeThickness: 4 }).setOrigin(0, 0.5);
    this.sapphireIcon = fit(this.add.image(rx, 74, 'icon_sapphire'), T.resIcon);
    this.sapphireText = this.add.text(rx + 24, 74, '0', { fontFamily: FONT, fontSize: T.resNumber, fontStyle: 'bold', color: '#fbefd2', shadow: SH, ...STROKE, strokeThickness: 4 }).setOrigin(0, 0.5);

    // Мана — во весь ряд. Новая версия (этап 3): здоровья в мире нет — бой идёт отрядом, поражение ничего не отнимает
    const rowY = 124, right = UI.side.x - UI.side.hitW / 2 - 8;   // правая граница — до колонки Журнал/Меню
    const bw = Math.floor(right - x0);
    const stat = (x, kind, icon) => {
      const bar = new UIBar(this, x, rowY, bw, T.statH, kind);
      const ic = fit(this.add.image(x + 24, rowY, icon), T.statIcon);
      const tx = this.add.text(x + bw / 2 + 16, rowY, '', { fontFamily: FONT, fontSize: T.number, fontStyle: 'bold', color: '#ffffff', stroke: '#000', strokeThickness: 4 }).setOrigin(0.5);
      return { bar, ic, tx };
    };
    const mana = stat(x0, 'mana', 'icon_drop');
    this.hpBar = null; this.hpText = null; this.hpIcon = null;
    this.manaBar = mana.bar; this.manaText = mana.tx; this.manaIcon = mana.ic;
    this.statRow = { x0, right, y: rowY, h: T.statH };
  },

  /** Уровень, опыт и ресурсы из состояния игры (после опыта, нового уровня, загрузки и восстановления с сервера). */
  refreshTopHud() {
    // Новая версия (этап 1): уровень героини без предела, опыт, монеты и сапфиры — у хранилища отряда (src/next/game)
    const g = services.game;
    const level = g.data.heroLevel || 1;
    const need = xpToNext(g.cfg, level);
    const cur = Math.max(0, g.data.heroXp || 0);
    const xp = { level, progress: need > 0 ? Math.min(1, cur / need) : 1, caption: `До ${level + 1} ур.: ${Math.max(0, need - cur)} опыта` };
    this.levelText.setText(`Ур. ${xp.level}`);
    this.levelText.setScale(Math.min(1, (this.xpBarX - this.levelText.x - 6) / this.levelText.width));
    const showStats = (g.data.onboardingStep || 0) >= 2;
    this.xpBar.setVisible(showStats).setFraction(xp.progress);
    for (const part of [this.xpCaption, this.coinIcon, this.coinText, this.sapphireIcon, this.sapphireText]) part.setVisible(showStats);
    this.xpCaption.setText(xp.caption);
    // подпись под полосой; если длинная (например, «Максимальный уровень») — начинается под «Ур. N», чтобы не задеть ресурсы
    const roomUnderBar = this.resX - UI.hud.resIcon / 2 - 10 - this.xpBarX;
    this.xpCaption.setX(this.xpCaption.width <= roomUnderBar ? this.xpBarX - 2 : this.levelText.x);
    this.coinText.setText(String(g.data.coins || 0));
    this.sapphireText.setText(String(g.data.sapphires || 0));
    const maxRight = UI.side.x - UI.side.hitW / 2 - 8;
    this.xpCaption.setScale(Math.min(1, (this.resX - UI.hud.resIcon / 2 - 8 - this.xpCaption.x) / this.xpCaption.width));
    for (const tx of [this.coinText, this.sapphireText]) tx.setScale(Math.min(1, (maxRight - tx.x) / tx.width));
    const ses = services.session;
    const st = ses?.ready ? ses.saving : null;
    this.syncDot.setVisible(!!st).setFillStyle(st === 'saved' ? 0x5fd68a : st === 'offline' ? 0xff6a5a : 0xe8c56a);
    this.xpInfo = xp;
  },

  // ================================================================== правая колонка: Книга над Картой
  buildSideColumn() {
    const S = UI.side;
    const make = (y, icon, label, onPress) => {
      const c = this.add.container(S.x, y).setDepth(60);
      const orb = addCraftMedallion(this, 0, 0, S.orb);
      const ic = fit(this.add.image(0, -2, icon), S.icon);
      const text = this.add.text(0, S.orb / 2 + 4, label, { fontFamily: FONT, fontSize: S.label, color: '#fbefd2', shadow: SH, ...STROKE, strokeThickness: 4 }).setOrigin(0.5, 0);
      const hitH = S.orb / 2 + 4 + 30 + S.orb / 2 + 4;     // кружок + подпись
      const hit = this.add.zone(0, hitH / 2 - S.orb / 2 - 4, S.hitW, hitH).setInteractive({ useHandCursor: true });
      hit.on('pointerdown', () => {
        if (!this.canOpenSide()) return;
        services.audio.play('ui_click');
        this.tweens.add({ targets: [orb, ic], scale: '*=0.92', duration: 70, yoyo: true });
        onPress();
      });
      c.add([orb, ic, text, hit]);
      return { c, orb, ic, text, hit, hitH, homeY: y };
    };
    // Книга Ясны: журнал, история, силы, фамильяры, травник, бестиарий, настройки. Красная точка — в Книге есть дело.
    this.bookBtn = make(S.journalY, 'icon_journal', 'Книга', () => this.openBook());
    this.bookDot = this.add.circle(34, -34, S.badgeR * 0.62, 0xc8443a).setStrokeStyle(3, 0xf6e3a1).setVisible(false);
    this.bookBtn.c.add(this.bookDot);
    // Карта мира: посмотреть край и вернуться домой одним касанием
    this.mapBtn = make(S.menuY, 'icon_map', 'Карта', () => this.openMap());
    this.layoutSideColumn();
  },

  /** Касание по окну Книги (DOM поверх холста) доходит и до холста: под открытым окном кнопки колонки молчат. */
  canOpenSide() {
    return !this.modal && !services.modalOpen && !this.registry.get('ui')?.modal && this.mode === 'exploration';
  },

  /** В бою колонки нет: Книга и Карта — только в мире. */
  layoutSideColumn() {
    if (!this.bookBtn) return;
    const combat = this.mode === 'combat';
    // этап 8: «Карта» появляется, когда постучит Тихон (пролог) — до этого в колонке только Книга
    const mapOk = mapOpen(services.game, services.state);
    for (const b of [this.bookBtn, this.mapBtn]) {
      const on = !combat && (b !== this.mapBtn || mapOk);
      b.c.setVisible(on);
      if (!on) b.hit.disableInteractive(); else b.hit.setInteractive({ useHandCursor: true });
    }
    if (mapOk && this.mapShown === false && !combat) {   // карта открылась на глазах — кружок вспыхивает
      this.mapBtn.c.setScale(0.3);
      this.tweens.add({ targets: this.mapBtn.c, scale: 1, duration: 420, ease: 'Back.easeOut' });
      this.flashSide?.(this.mapBtn);
    }
    if (!combat) this.mapShown = mapOk;
    this.refreshSideBadge();
  },

  /** Этап 8: «Карта» открылась (Тихон постучал) — колонка пересобирается сразу, кружок вспыхивает. */
  syncSideColumn() {
    if (this.bookBtn && this.mode !== 'combat' && this.mapShown !== mapOpen(services.game, services.state)) this.layoutSideColumn();
  },

  /** Кружок колонки вспыхивает (новое в колонке). */
  flashSide(b) {
    const r = this.add.image(b.c.x, b.c.y, 'fx_ring').setTint(0xffe08a).setBlendMode('ADD').setDepth(61).setDisplaySize(60, 60);
    this.tweens.add({ targets: r, displayWidth: 200, displayHeight: 200, alpha: 0, duration: 900, repeat: 2, onComplete: () => r.destroy() });
  },

  /** Красная точка на Книге: силу можно поднять, у фамильяра хватает осколков, поручение готово к сдаче. */
  refreshSideBadge() {
    if (!this.bookDot) return;
    const log = services.log;
    const ready = !!log && log.active().some((id) => log.status(id) === 'ready');
    this.bookDot.setVisible(ready || !!services.game?.hasBookAlert);
  },

  /** Где начинается свободное поле под колонкой справа (подсказки, тосты, стрелка). */
  fieldTop() {
    const S = UI.side;
    return S.menuY + S.orb / 2 + 4 + 30 + 20;            // ≈ 314
  },

  // ================================================================== временное уведомление о цели
  /**
   * Уведомление «Новая цель» на UI.banner.ms (3–5 с; дизайн, раздел 11) — голосом кота Варфоломея: его портрет и строка.
   * Цель на экране не висит: полный текст — в Книге → «Журнал».
   */
  showGoalBanner(text, title = 'Новая цель', mood = 'proud') {
    if (!text || this.mode === 'combat') return;
    services.guidance?.hush();
    this.goalBanner?.destroy();
    const w = UI.side.x - UI.side.hitW / 2 - 8 - 20;      // слева от колонки Книга/Карта
    const cx = 20 + w / 2;
    // этап 6: кот говорит с разным настроением (portrait_cat_keeper_<mood>), по умолчанию — гордый
    const catKey = [`portrait_cat_keeper_${mood}`, 'portrait_cat_keeper_proud'].find((k) => this.textures.exists(k)) || null;
    const textX = -w / 2 + (catKey ? 120 : 26), wrap = w - (catKey ? 195 : 102);
    const head = this.add.text(textX, 0, '✦ ' + title, { fontFamily: FONT, fontSize: UI.type.small, fontStyle: 'bold', color: COLORS.textGold }).setOrigin(0);
    const body = this.add.text(textX, 0, text, { fontFamily: "'PT Sans', sans-serif", fontSize: UI.type.body, color: '#fdf4e0', wordWrap: { width: wrap }, lineSpacing: 2 }).setOrigin(0);
    const h = Math.max(catKey ? 128 : 0, head.height + body.height + 30);
    head.setY(-(head.height + body.height + 4) / 2); body.setY(head.y + head.height + 4);
    const bg = drawPlate(this.add.graphics(), w, h, { accent: COLORS.gold, fill: 0x141118, alpha: 0.95, radius: 18 });
    const parts = [bg, head, body];
    if (catKey) {
      const cat = fit(this.add.image(-w / 2 + 60, 0, catKey), 92);
      const ring = this.add.circle(-w / 2 + 60, 0, 46).setStrokeStyle(3, 0xe8c56a, 0.9);
      parts.push(cat, ring);
    }
    const top = UI.hud.top;
    const c = this.add.container(cx, top + h / 2, parts).setDepth(8200).setAlpha(0);
    const isCat = title === 'Варфоломей';
    const stopVoice = isCat && services.audio.speak(text, 0.14, remaining => {
      if (this.goalBanner !== c || !c.visible || !c.timer?.getRemaining()) return false;
      if (remaining > c.timer.getRemaining()) {
        c.timer.remove(false);
        c.timer = this.time.delayedCall(remaining, dismiss);
      }
    });
    if (stopVoice) c.once('destroy', stopVoice);
    else if (isCat) services.audio.play('hint', { minGap: 600 });
    c.bannerText = text;
    c.noticeHeight = h;
    this.goalBanner = c;
    addNoticeClose(this, c, () => {
      this.tweens.killTweensOf(c);
      if (this.goalBanner === c) this.goalBanner = null;
      c.destroy();
    }, { x: w / 2 - 34, y: -h / 2 + 34 });
    this.viewport?.assign(c, 'top');
    this.tweens.add({ targets: c, alpha: 1, y: { from: top + h / 2 - 10, to: top + h / 2 }, duration: 220 });
    // Без звука оставляем время на чтение; при поздней загрузке даём коту договорить.
    const ms = isCat ? Math.max(UI.banner.ms, Math.min(6500, text.length * 80 + 720)) : UI.banner.ms;
    const dismiss = () => {
      if (this.goalBanner !== c) return;
      this.tweens.add({ targets: c, alpha: 0, duration: 300, onComplete: () => { if (this.goalBanner === c) this.goalBanner = null; c.destroy(); } });
    };
    c.timer = this.time.delayedCall(ms, dismiss);
  },

  // ================================================================== профиль героя (по портрету)
  openHeroProfile() {
    if (this.modal || services.modalOpen) return;
    const modal = this.modal = { heroProfile: true };
    services.modalOpen = true;
    this.resetJoystick();
    this.bus.emit(MSG.MODAL_OPEN);
    const profile = showHeroProfile({ state: services.state, session: services.session,
      onClose: () => { if (this.modal === modal) this.modal = null; services.modalOpen = false; this.bus.emit(MSG.MODAL_CLOSED); this.refreshHud(); },
      onAccount: services.session && this.mode === 'exploration' ? () => this.openAccount() : null,
    });
    modal.close = profile.close;
    return profile;
  },
};
