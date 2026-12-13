/**
 * src/next/objects/ZoneEnemy.js — кошмары участков главы 1 в мире (этап 7 новой версии; дизайн, разделы 9 и 10).
 *
 * zone_group  бродячая группа кошмаров участка: медленно бродит у своего места, нападает при встрече; после победы
 *             возвращается через 30 минут (хранилище: worldState.zones[участок].groups, zones.json respawn).
 *             Матёрый (tier veteran) крупнее и тёплого цвета, сам не нападает — бой по кнопке «Сразиться», раз в час.
 * zone_guard  страж поляны: стоит у логова, нападает при встрече; побеждённый уходит навсегда (defeatedGuards),
 *             после него Сердце поляны можно пробудить.
 *
 * Бой — отрядом прототипа (CombatScene): «Сборы», карты паузы, «Чары». Итог записывает само хранилище (combat_result),
 * сцена мира после боя только показывает его (ExplorationScene.zoneWake). Контракт для сцены — как у EnemyTrigger:
 * update() → true начинает бой; после поражения враг ждёт «Сразиться снова» (worldObjects 'enc:<id>').
 */
import { BUD_BUSH } from '../config/chapter1.trail.js';
import { UI } from '../config/ui.config.js';
import { COLORS, DEPTH } from '../config/game.config.js';
import { VITALS } from '../config/balance.hero.js';
import { services } from '../services.js';
import * as vitals from '../state/vitals.js';
import { encKey } from './EnemyTrigger.js';

const VET = 0xff9a3c;
const GUARD = 0xffcf5a;

export class ZoneEnemy {
  constructor(scene, cfg) {
    this.scene = scene;
    this.cfg = cfg;
    this.id = cfg.id;
    this.guard = cfg.kind === 'zone_guard';
    this.veteran = !!cfg.veteran;
    // На опушке игрок сам решает, идти ли к кошмару за опытом.
    this.manual = this.veteran || (!this.guard && cfg.glade === 'glade_1');
    // Уголёк виден на груди стража: можно нажать на него или войти в круг.
    this.tappable = cfg.id === 'guard_1' || cfg.id === BUD_BUSH;
    this.grace = 0;
    this.mustLeave = false;
    this.checkT = 1 + Math.random() * 2;
    this.pos = { x: cfg.x, y: cfg.y };
    this.target = null;
    this.wanderT = 1 + Math.random() * 3;

    const color = this.id === BUD_BUSH ? 0x86efac : this.guard ? GUARD : this.veteran ? VET : COLORS.danger;
    const r = this.manual && cfg.glade === 'glade_1' ? cfg.radius * .56 : cfg.radius;
    this.ring = scene.add.ellipse(cfg.x, cfg.y, r * 2, r * 1.1)
      .setStrokeStyle(2, color, this.guard ? 0.5 : 0.32).setFillStyle(color, this.guard ? 0.07 : 0.04).setDepth(DEPTH.path + 1);
    const [w, h] = cfg.size || [110, 110];
    // У обычных кошмаров маленький силуэт; растёт только рисунок, не зона агрессии.
    const size = this.guard ? 1 : 1.14;
    const visW = (cfg.view?.visW || w) * size;
    this.shadow = scene.add.ellipse(cfg.x, cfg.y - 2, visW * 0.7, Math.max(14, visW * 0.16), 0x000000, 0.3).setDepth(DEPTH.path + 1.5);
    this.sprite = scene.add.image(cfg.x, cfg.y, cfg.texture).setOrigin(cfg.view?.ox ?? 0.5, cfg.view?.oy ?? 1).setDisplaySize(w * size, h * size)
      .setDepth(DEPTH.mainBase + cfg.y);
    if (this.veteran) this.sprite.setTint(0xffe6c0);
    this.visH = (cfg.view?.visH || h) * size;
    this.nameText = scene.add.text(cfg.x, cfg.y - this.visH - 10, this.caption(), {
      fontFamily: UI.font, fontSize: '24px', align: 'center', color: this.id === BUD_BUSH ? '#abf5b0' : this.guard ? '#ffd98a' : this.veteran ? '#ffb070' : '#ffc5b0',
      stroke: '#1c1015', strokeThickness: 5,
    }).setOrigin(0.5, 1).setDepth(DEPTH.markers - 3);
    this.baseScaleY = this.sprite.scaleY;
    this.idle = scene.tweens.add({ targets: this.sprite, scaleY: this.baseScaleY * 1.04, duration: 650 + Math.random() * 250, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.defeated = !this.present();
    if (this.defeated) this.hide(false);
  }

  get game() { return services.game; }
  get visuals() { return [this.shadow, this.sprite, this.nameText, this.ring].filter((o) => o?.active); }

  /** Стоит ли враг сейчас на месте: страж — пока не побеждён, группа — когда вернулась. */
  present() {
    const ws = this.game.data.worldState || {};
    if (this.guard) return !(ws.defeatedGuards?.[this.cfg.glade]?.[this.cfg.guardId] || (ws.masteredGlades || []).includes(this.cfg.glade));
    return this.game.groupReady(this.cfg.zoneId, this.cfg.groupId);
  }

  level() {
    if (this.guard) return this.cfg.level;
    return this.game.zoneGroupMeta(this.cfg.zoneId, this.cfg.groupId)?.enemyLevel ?? this.cfg.level;
  }

  caption() {
    const lvl = this.level();
    if (this.id === BUD_BUSH) return 'Лечащий бутон · ур. ' + lvl;
    if (this.guard) return `Страж: ${this.cfg.label}\nур. ${lvl}`;
    if (this.veteran) return `◆ Матёрый · ур. ${lvl}`;
    const n = this.cfg.enemies?.length || 1;
    return `${n > 1 ? `Кошмары ×${n}` : 'Кошмар'} · ур. ${lvl}`;
  }

  /** Описание боя для CombatScene: группа участка (уровень и состав из zones.json) или страж поляны. */
  combatMeta() {
    const c = this.cfg;
    if (this.guard) return { mode: 'glade', gladeId: c.glade, guardId: c.guardId, title: `Страж: ${c.label}`, returnScene: 'ExplorationScene', spawnId: this.id };
    const m = this.game.zoneGroupMeta(c.zoneId, c.groupId) || { mode: 'glade', gladeId: c.glade, zoneId: c.zoneId, groupId: c.groupId, enemies: c.enemies, tier: c.tier, enemyLevel: c.level, title: 'Кошмары' };
    return { ...m, returnScene: 'ExplorationScene', returnData: null, spawnId: this.id };
  }

  get combatToast() {
    if (this.guard) return `${this.cfg.label} выходит навстречу!`;
    return this.veteran ? 'Матёрый кошмар принимает бой!' : 'Кошмары заметили тебя!';
  }

  // ------------------------------------------------------------------ появление и уход
  hide(animate = true) {
    this.defeated = true;
    const objs = this.visuals;
    if (animate) this.scene.tweens.add({ targets: objs, alpha: 0, duration: 700, onComplete: () => objs.forEach((o) => o.setVisible(false)) });
    else objs.forEach((o) => o.setVisible(false).setAlpha(0));
  }

  /** Группа вернулась. Если героиня стоит рядом, бой не начнётся, пока она не отойдёт. */
  respawn(player = this.scene.player) {
    this.defeated = false;
    this.pos = { x: this.cfg.x, y: this.cfg.y };
    this.target = null;
    this.place();
    this.nameText.setText(this.caption());
    this.mustLeave = !!player && this.inside(player, 1.4);
    this.visuals.forEach((o) => o.setVisible(true).setAlpha(0));
    this.scene.tweens.add({ targets: this.visuals, alpha: 1, duration: 900 });
    this.scene.twinkle?.(this.cfg.x, this.cfg.y - 40, COLORS.danger);
    if (this.manual && !this.scene.interaction.objects.includes(this)) this.scene.interaction.add(this);
  }

  /** Победа: группа уходит до возвращения, страж — навсегда. */
  clear(animate = true) {
    if (!this.guard) { this.hide(animate); return; }
    this.defeated = true;
    this.idle?.stop();
    const objs = this.visuals;
    if (animate) this.scene.tweens.add({ targets: objs, alpha: 0, duration: 800, onComplete: () => objs.forEach((o) => o.destroy()) });
    else objs.forEach((o) => o.destroy());
  }

  refresh() {
    if (this.defeated) return;
    this.visuals.forEach((o) => o.setVisible(true));
  }

  requirementsMet() { return true; }
  isActive() { return !this.defeated; }

  inside(p, k = 1) {
    const dx = (p.x - this.pos.x) / (this.cfg.radius * k);
    const dy = (p.y - this.pos.y) / (this.cfg.radius * 0.55 * k);
    return dx * dx + dy * dy <= 1;
  }

  // ------------------------------------------------------------------ контракт объекта взаимодействия (матёрый, повтор)
  get enc() { return services.state.getObject(encKey(this.id)); }
  get awaitingRetry() { return this.enc?.state === 'lost'; }
  get x() { return this.pos.x; }
  get y() { return this.pos.y; }
  get baseY() { return this.pos.y; }
  get radius() { return Math.max(150, this.cfg.radius + 60); }
  get ability() { return null; }
  get removed() { return this.defeated; }
  get markerIcon() { return 'icon_fight'; }
  get markerColor() { return this.veteran ? VET : COLORS.danger; }
  get label() { return this.awaitingRetry ? 'Сразиться снова' : 'Сразиться'; }
  get title() { return this.guard ? `Страж: ${this.cfg.label}` : this.veteran ? 'Матёрый кошмар' : 'Кошмары'; }
  get markerY() { return this.pos.y - this.visH - 56; }
  // На опушке имя и уровень уже видны вблизи, второй значок заслонял имя.
  get markerDistance() { return this.cfg.glade === 'glade_1' ? 0 : 560; }
  manaCost() { return 0; }
  isDone() { return false; }
  isAvailable() { return !this.defeated && !this.scene.inTransition && (this.manual || this.tappable || this.awaitingRetry); }
  onFocus() {}
  focusPop() { this.scene.tweens.add({ targets: this.sprite, scaleY: this.baseScaleY * 1.1, duration: 120, yoyo: true }); }

  /** «Сразиться» / «Сразиться снова». При HP ниже 40% — сначала предупреждение. */
  interact() {
    if (!this.isAvailable()) return;
    const st = services.state, cur = vitals.hp(st), max = vitals.maxHp(st);
    const go = () => { if (this.isAvailable() && this.scene.canAct()) this.scene.startCombat(this, { manual: true }); };
    if (cur < max * VITALS.lowHpRetryWarn) {
      this.scene.dialog({
        title: 'Мало здоровья', color: COLORS.danger,
        text: `Здоровье: ${Math.ceil(cur)} / ${max}.\n\nОтойди, чтобы здоровье восстановилось, или выпей Настой жизни из сумки. Дома, в Хижине, силы возвращаются быстрее.`,
        buttons: [{ label: 'Подготовиться', primary: true, cancel: true }, { label: 'Всё равно сразиться', onClick: go }],
      });
      return;
    }
    go();
  }

  // ------------------------------------------------------------------ жизнь
  update(dt, player) {
    this.checkT -= dt;
    if (this.defeated) {
      if (!this.guard && this.checkT <= 0) { this.checkT = 3; if (this.present()) this.respawn(player); }
      return false;
    }
    this.wander(dt);
    const near = Math.hypot(player.x - this.pos.x, player.y - this.pos.y);
    if (this.cfg.glade === 'glade_1') {
      const rect = this.scene.cameras.main.worldView;
      const margin = this.nameText.width / 2 + 8;
      const fits = this.pos.x > rect.x + margin && this.pos.x < rect.right - margin
        && this.nameText.y - this.nameText.height > rect.y + rect.height * .24;
      this.nameText.setVisible(fits && (this.guard || this.id === BUD_BUSH || near < 208));
    } else {
      this.nameText.setVisible(this.guard || this.manual || this.awaitingRetry || (this.scene.sightUntil || 0) > this.scene.time.now || near < 360);
    }
    if (this.manual || this.awaitingRetry) return false;
    this.grace = Math.max(0, this.grace - dt);
    if (this.grace > 0) return false;
    if (this.mustLeave) { if (!this.inside(player, 1.4)) this.mustLeave = false; return false; }
    return this.inside(player);
  }

  /** Медленное блуждание у своего места (страж стоит). Картинки кошмаров смотрят влево. */
  wander(dt) {
    const R = this.cfg.wander || 0;
    if (!R || this.guard) return;
    if (!this.target) {
      this.wanderT -= dt;
      if (this.wanderT > 0) return;
      const a = Math.random() * Math.PI * 2, r = R * (0.4 + Math.random() * 0.6);
      this.target = { x: this.cfg.x + Math.cos(a) * r, y: this.cfg.y + Math.sin(a) * r * 0.6 };
      return;
    }
    const dx = this.target.x - this.pos.x, dy = this.target.y - this.pos.y, d = Math.hypot(dx, dy), step = 24 * dt;
    if (d <= step) { this.pos = { ...this.target }; this.target = null; this.wanderT = 1.5 + Math.random() * 3; }
    else {
      this.pos.x += (dx / d) * step;
      this.pos.y += (dy / d) * step;
      if (Math.abs(dx) > 1) this.sprite.setFlipX(dx > 0);
    }
    this.place();
  }

  place() {
    const { x, y } = this.pos;
    this.sprite.setPosition(x, y).setDepth(DEPTH.mainBase + y);
    this.shadow.setPosition(x, y - 2);
    this.ring.setPosition(x, y);
    this.nameText.setPosition(x, y - this.visH - 10);
  }
}
