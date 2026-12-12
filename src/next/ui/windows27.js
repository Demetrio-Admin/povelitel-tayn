// v0.27.0 — карта мира: нарисованная карта с точками локаций (главы и вылазки). Открыта у выхода (указатель «Карта мира») —
// можно отправиться в открытую локацию; с кнопки «Карта» — посмотреть и одним касанием вернуться «Домой» (новая версия, этап 4).
import { mapOpen } from '../config/prologue.js';
import Phaser from 'phaser';
import { WORLD_MAP } from '../config/worldMap.js';
import { COLORS } from '../config/game.config.js';
import { UI } from '../config/ui.config.js';
import { services } from '../services.js';
import { MSG } from '../state/EventBus.js';
import { addButton } from './widgets.js';
import { LOCATIONS, locationAt, locationById, locationOpen } from '../config/locations.js';
import { inHouse } from '../cloud/playerModel.js';
import { GLADE_IDS, prevGlade } from '../config/chapter1.plan.js';
import { gladeTitle, guardOf, gladeStatus, awakeCount } from '../config/chapter1.content.js';
import { REGION_MAP, REGION_PINS, regionProjection } from '../config/regionMap.js';

const FONT = UI.font;
const SH = UI.shadow;
const { width: MAP_W, height: MAP_H } = WORLD_MAP;

export const windows27 = {
  /** opts.exit — id выхода, у которого открыта карта (тогда можно отправиться); без него — только посмотреть. */
  openMap(opts = {}) {
    if (this.mode === 'combat') { this.toast('Карта мира — после боя.'); return; }
    // этап 8: в прологе карты ещё нет — Ясна отмечала на ней поляны, а иней их стёр; откроется, когда постучит Тихон
    if (!mapOpen(services.game, services.state)) { this.catSay?.('Карта края пустая — иней стёр все отметки Ясны. Сначала разберись дома.', 'sleepy'); return; }
    if (opts.region) { this.openRegion(opts); return; }   // этап 7: карта края главы 1 (фонарь, стол в Хижине)
    if (this.modal) this.closeModal(null);
    const st = services.state;
    // где героиня сейчас (сохранённая позиция пишется раз в несколько секунд)
    const live = this.scene.get('ExplorationScene')?.player;
    const p = live?.active ? { x: live.x, y: live.y } : (st.data.player || { x: 0, y: 0 });
    const at = locationAt(p.x,p.y);
    const here = at.parent ? locationById(at.parent) : at;
    const canGo = !!opts.exit;
    const has = (k) => st.hasEvent(k);
    if (!this.mapSel || !locationById(this.mapSel) || locationById(this.mapSel).interior) this.mapSel = here.id;
    const sel = locationById(this.mapSel);
    services.audio.play('journal');
    const content = {
      height: 0,
      build: (c, x, y, w) => {
        const k = Math.min(w, 632) / MAP_W;
        const mw = MAP_W * k, mh = MAP_H * k, mx = x + (w - mw) / 2;
        const img = this.add.image(mx, y, 'world_map_01').setOrigin(0).setDisplaySize(mw, mh);
        c.add(img);
        c.add(this.add.rectangle(mx + mw / 2, y + mh / 2, mw, mh, 0, 0).setStrokeStyle(1.5, COLORS.gold, 0.8));
        for (const loc of LOCATIONS.filter(l=>!l.interior)) {
          const open = locationOpen(loc, has);
          const px = mx + loc.map.x * k, py = y + loc.map.y * k;
          const selected = loc.id === sel.id;
          // The medallion and nameplate share one generous touch target.
          const badge = this.add.image(px, py, `map_marker_${loc.id}`)
            .setDisplaySize(94 * k, 94 * k).setName(`map-marker-${loc.id}`);
          if (!open) badge.setTint(0x9d9aaf).setAlpha(0.85);
          else if (selected && this.game.renderer?.type === Phaser.WEBGL) {
            badge.enableFilters().filters.internal.addGlow(0xffdf85, 3, 0, 1, false, 0.15, 16);
          }
          c.add(badge);
          const label = loc.name;
          const probe = this.add.text(0, 0, label, { fontFamily: FONT, fontSize: `${UI.type.small}px` });
          const bw = Math.ceil((probe.width + 30 + (open ? 0 : 24)) / 20) * 20; probe.destroy();   // место для настоящей иконки замка
          const bx = Math.max(mx + bw / 2 + 4, Math.min(mx + mw - bw / 2 - 4, px));   // кнопка не вылезает за края карты
          const b = addButton(this, bx, py + 48 * k, bw, 40, label, {
            primary: selected, radius: 20, accent: open ? COLORS.gold : null, fontSize: UI.type.small,
            onPress: () => {
              if (this.modal?.scroll?.canTap?.() === false) return;
              // этап 7: касание выбранной главы открывает её поляны (дизайн, раздел 3: одна карта на два уровня)
              if (this.mapSel === loc.id) { if (loc.id === 'forest' && open) { services.audio.play('ui_click'); this.startSwap(true); this.openRegion(opts); } return; }
              this.mapSel = loc.id; services.audio.play('ui_click'); this.startSwap(true); this.openMap(opts);
            },
          });
          const hitLeft = Math.min(px - 48 * k, bx - bw / 2);
          const hitRight = Math.max(px + 48 * k, bx + bw / 2);
          b.hit.setPosition((hitLeft + hitRight) / 2, py + 10 * k).setSize(hitRight - hitLeft, 120 * k);
          b.hit.setData('mapLocation', loc.id);
          if (!open) {
            b.text.setAlpha(0.75).setX(bx - 12);
            b.parts.push(this.add.image(b.text.x + b.text.width / 2 + 14, py + 48 * k, 'icon_lock').setDisplaySize(18, 22));
          }
          c.add(b.parts);
          if (loc.id === here.id) {
            const ry = py - 63 * k;
            c.add(this.add.image(px, ry, 'map_current_ribbon').setDisplaySize(130 * k, 42 * k));
            c.add(this.add.text(px, ry - 2, 'вы здесь', {
              fontFamily: FONT, fontSize: UI.type.small, color: '#654315', fontStyle: 'bold',
            }).setOrigin(0.5).setName('map-current-location'));
          }
        }
        let cy = y + mh + 14;
        const text = (str, style = {}) => {
          const t = this.add.text(x, cy, str, { fontFamily: FONT, fontSize: UI.type.small, color: COLORS.text, shadow: SH, wordWrap: { width: w }, lineSpacing: 2, ...style });
          c.add(t); cy += t.height + 8; return t;
        };
        text(`${sel.name} · ${sel.subtitle}`, { fontSize: UI.type.body, fontStyle: 'bold', color: COLORS.textGold });
        text(sel.text);
        if (sel.id === 'forest') text(`Край пробуждён: ${awakeCount(services.game)} из 4. Касание по главе ещё раз — её поляны.`, { color: COLORS.textGold });
        if (!locationOpen(sel, has)) text(sel.lockedText || 'Пока закрыто.', { color: '#ffb0a0' });
        else if (sel.id !== here.id && !canGo) text('Отправиться можно у выхода из локации — указатель «Карта мира».', { color: COLORS.textDim });
        return cy - y;
      },
    };
    const go = canGo && sel.id !== here.id && locationOpen(sel, has);
    const region = sel.id === 'forest' && locationOpen(sel, has) ? [{ label: 'Поляны края', onClick: () => { this.time.delayedCall(0, () => this.openRegion(opts)); } }] : [];
    // Новая версия (этап 4): карта переносит героиню домой одним касанием (дизайн, раздел 6)
    const home = inHouse(p) ? [] : [{ label: 'Домой', onClick: () => { this.mapSel = null; this.bus.emit(MSG.GO_HOME); } }];
    this.openModal({
      title: 'Карта мира', color: COLORS.gold, text: '', content, worldMap: true,
      buttons: go
        ? [{ label: `Отправиться: ${sel.name}`, primary: true, onClick: () => { this.mapSel = null; this.bus.emit(MSG.MAP_TRAVEL, sel.id); } }, { label: 'Остаться', onClick: () => { this.mapSel = null; } }, ...home]
        : [{ label: 'Закрыть', primary: true, onClick: () => { this.mapSel = null; } }, ...region, ...home],
    });
  },

  /**
   * Этап 7: карта края главы 1 «Иней» — второй уровень карты мира. Поляны серебряные (спят), золотые (пробуждены) или
   * закрытые (корни, иней); «Край пробуждён: N из 4»; находки поляны. Из края можно перенестись на открытую поляну
   * (пробуждённая — к её фонарю, спящая — к началу тропы), в деревню и домой.
   */
  openRegion(opts = {}) {
    if (this.modal) this.closeModal(null);
    const game = services.game, st = services.state;
    const ex = this.scene.get('ExplorationScene');
    const live = ex?.player;
    const p = live?.active ? { x: live.x, y: live.y } : (st.data.player || { x: 0, y: 0 });
    const inChapter = locationAt(p.x, p.y)?.id === 'forest';
    const zone = inChapter ? ex?.zone : null;
    const hereId = !inChapter ? null : zone?.glade || (zone?.id === 'village' ? 'village' : 'home');
    const PINS = REGION_PINS.map(pin => ({ ...pin }));
    // этап 10: Разломы — трещина в инее на карте края (дизайн, раздел 4.4)
    if (game?.riftOpen) PINS.push({ id: 'rift', name: 'Разлом сна', fx: 0.65, fy: 0.83, icon: 'grove_rift', rift: true });
    const statusOf = (id) => (GLADE_IDS.includes(id) ? gladeStatus(game, st, id) : 'open');
    if (!this.regionSel || !PINS.some((x) => x.id === this.regionSel)) this.regionSel = hereId && hereId !== 'home' ? hereId : (GLADE_IDS.find((g) => statusOf(g) === 'sleep') || 'home');
    const sel = PINS.find((x) => x.id === this.regionSel);
    const RING = { awake: 0xffcf5a, sleep: 0xc9d6ea, locked: 0x6b6878, open: 0xe9c98a };
    const content = {
      height: 0,
      build: (c, x, y, w) => {
        // A readable atlas of the current playable geography, fitted to the portrait viewport.
        const dh = Math.min(w * 1.24, H_MAX), dw = dh / 1.24, mx = x + (w - dw) / 2;
        const cap = this.add.text(x + w / 2, y, `Край пробуждён: ${awakeCount(game)} из 4`, {
          fontFamily: FONT, fontSize: UI.type.body, fontStyle: 'bold', color: COLORS.textGold, shadow: SH,
        }).setOrigin(0.5, 0).setName('region-awake');
        c.add(cap);
        const my = y + cap.height + 10;
        const map = this.add.graphics().setName('region-geography'); c.add(map);
        const point = (wx, wy) => { const p = regionProjection(wx, wy); return [mx+p.fx*dw, my+p.fy*dh]; };
        map.fillStyle(0x171f29, 1).fillRoundedRect(mx, my, dw, dh, 16);
        const COLORS_BY_GLADE = { glade_1: 0x466049, glade_2: 0x514761, glade_3: 0x365661, glade_4: 0x62503e, home: 0x40513b, village: 0x6a563d };
        for (const a of REGION_MAP.areas) {
          const [ax,ay] = point(a.x,a.y), [bx,by] = point(a.x+a.w,a.y+a.h);
          const status = statusOf(a.glade), fill = COLORS_BY_GLADE[a.glade] || 0x384950;
          map.fillStyle(fill, status === 'locked' ? .43 : .86).fillRoundedRect(ax,ay,bx-ax-2,by-ay-2,8);
          map.lineStyle(1, status === 'awake' ? 0xb5a076 : 0x83929e, .18).strokeRoundedRect(ax,ay,bx-ax-2,by-ay-2,8);
        }
        const trace = (pts, color, size, alpha = 1) => {
          if (!pts?.length) return;
          map.lineStyle(size,color,alpha).beginPath(); const [sx,sy]=point(...pts[0]); map.moveTo(sx,sy);
          for (const p of pts.slice(1)) { const [xx,yy] = point(...p); map.lineTo(xx,yy); } map.strokePath();
        };
        for (const water of REGION_MAP.waters) {
          if (water.pts) { trace(water.pts, 0x102f45, 13); trace(water.pts, 0x699eb0, 5,.85); }
          else if (water.cx != null) { const [xx,yy]=point(water.cx,water.cy); map.fillStyle(0x24455c,.9).fillEllipse(xx,yy,water.rx/3600*dw*1.7,water.ry/7060*dh*1.7); }
        }
        for (const road of REGION_MAP.roads) { trace(road.pts,0x211c23,7,.6); trace(road.pts,0xd3b278,3,.78); }
        map.lineStyle(1.5, COLORS.gold, .7).strokeRoundedRect(mx,my,dw,dh,16);
        // Cardinal orientation remains visible even when the map is scaled down.
        c.add(this.add.text(mx+10,my+8,'С ↑',{fontFamily:FONT,fontSize:'18px',color:'#e4ce9d',shadow:SH}).setOrigin(0));
        const R = Math.max(26, Math.round(dw * 0.062));
        for (const pin of PINS) {
          const status = statusOf(pin.id), selected = pin.id === sel.id;
          const px = mx + pin.fx * dw, py = my + pin.fy * dh;
          if (pin.rift) { this.regionRiftPin(c, pin, px, py, dw, selected, opts); continue; }
          if (selected) {
            const halo = this.add.image(px, py, 'fx_glow').setTint(RING[status]).setBlendMode('ADD').setScale(R / 40).setAlpha(0.8);
            this.tweens.add({ targets: halo, alpha: 0.35, duration: 700, yoyo: true, repeat: -1 });
            c.add(halo);
          }
          c.add(this.add.circle(px, py, R, 0x1c1830, 0.88).setStrokeStyle(selected ? 5 : 3, RING[status], 1));
          const keys = pin.id.startsWith('glade_') ? [`${pin.icon}_${status === 'awake' ? 'awake' : 'sleep'}`, 'map_marker_forest'] : [pin.icon, pin.alt, 'map_marker_forest'];
          const key = keys.find((kk) => kk && this.textures.exists(kk));
          if (key) {
            const im = this.add.image(px, py + 2, key);
            const side = Math.max(im.width, im.height) || 1;
            im.setScale((R * 1.55) / side);
            if (status === 'locked') im.setTint(0x55526a);
            else if (status === 'sleep') im.setTint(0xd9e4f6);
            c.add(im);
          }
          if (status === 'locked') c.add(this.add.image(px + R * 0.62, py + R * 0.58, 'icon_lock').setDisplaySize(20, 24));
          if (status === 'awake') c.add(this.add.text(px + R * 0.66, py - R * 0.82, '★', { fontFamily: FONT, fontSize: '22px', color: '#ffd76a', stroke: '#2b1a08', strokeThickness: 4 }).setOrigin(0.5));
          const label = this.add.text(px, py + R + 4, pin.short || pin.name, {
            fontFamily: FONT, fontSize: '23px', color: status === 'locked' ? '#b8b2c8' : '#fff3d4', fontStyle: selected ? 'bold' : 'normal',
            stroke: '#1a1222', strokeThickness: 5, align: 'center', wordWrap: { width: R * 3.9 },
          }).setOrigin(0.5, 0);
          c.add(label);
          if (pin.id === hereId) {
            const ry = py - R - 18;
            c.add(this.add.image(px, ry, 'map_current_ribbon').setDisplaySize(118, 38));
            c.add(this.add.text(px, ry - 2, 'вы здесь', { fontFamily: FONT, fontSize: '19px', color: '#654315', fontStyle: 'bold' }).setOrigin(0.5));
          }
          const hit = this.add.zone(px, py + R * 0.4, R * 3.2, R * 2.8).setInteractive({ useHandCursor: true }).setName(`region-pin-${pin.id}`);
          hit.on('pointerup', () => {
            if (this.modal?.scroll?.canTap?.() === false || this.regionSel === pin.id) return;
            this.regionSel = pin.id; services.audio.play('ui_click'); this.startSwap(true); this.openRegion(opts);
          });
          c.add(hit);
        }
        let cy = my + dh + 14;
        const text = (str, style = {}) => {
          const t = this.add.text(x, cy, str, { fontFamily: FONT, fontSize: UI.type.small, color: COLORS.text, shadow: SH, wordWrap: { width: w }, lineSpacing: 2, ...style });
          c.add(t); cy += t.height + 8; return t;
        };
        const st0 = statusOf(sel.id);
        if (sel.id.startsWith('glade_')) {
          const n = GLADE_IDS.indexOf(sel.id) + 1, guard = guardOf(sel.id);
          text(`Поляна ${n} · ${sel.name}`, { fontSize: UI.type.body, fontStyle: 'bold', color: COLORS.textGold });
          if (st0 === 'awake') text('Пробуждена: Сердце бьётся, фонарь горит. Травы растут сами, кошмары возвращаются.', { color: '#ffe1a0' });
          else if (st0 === 'locked') text(sel.id === 'glade_1' ? 'Тропу держат чёрные корни за двором Хижины — их сожжёт Огонь.' : `Тропу держит иней: он сойдёт, когда проснётся ${gladeTitle(prevGlade(sel.id))}.`, { color: '#ffb0a0' });
          else text(`Спит под инеем. ${(game.data.worldState.masteredGlades || []).includes(sel.id) ? 'Страж ушёл — Сердце ждёт пробуждения.' : `Страж: ${guard.label}, ур. ${guard.level}.`}`, { color: '#dbe6f7' });
          if (st0 !== 'locked') {
            const f = game.gladeFinds?.(sel.id);
            if (f) text(`Найдено ${f.found} из ${f.total}${f.closed.length ? `. Ещё откроют: ${f.closed.map((pw) => pw.name).join(', ')}` : ''}.`);
          }
          // этап 10: у пробуждённой поляны — глубина сна (окно у Сердца, кнопка ниже)
          if (st0 === 'awake' && game.depthOpen?.(sel.id)) {
            const dst = game.depthState(sel.id), names = ['I', 'II', 'III', 'IV', 'V'];
            text(`Глубина сна: ${names[dst.current - 1]} (открыто до ${names[dst.unlocked - 1]}) · вожак ур. ${game.leaderLevel(sel.id)}`, { color: '#d9c8ff' });
          }
        } else if (sel.id === 'rift') {
          const rb = game.growth.rift;
          text('Разлом сна · трещина в инее', { fontSize: UI.type.body, fontStyle: 'bold', color: '#d9c8ff' });
          text(`Из трещины тянет чужим сном. Уровень выбираешь сам, в конце — босс. Рекорд: ${rb.best}, за неделю: ${rb.weekBest}.`);
        } else if (sel.id === 'village') {
          text('Светлый Брод · деревня у брода', { fontSize: UI.type.body, fontStyle: 'bold', color: COLORS.textGold });
          text('Печь Тихона, Лавка Фрола, жители и их просьбы. Отсюда тропы ведут на поляны 2–4.');
        } else {
          text('Хижина Ясны', { fontSize: UI.type.body, fontStyle: 'bold', color: COLORS.textGold });
          text('Книга, котёл, печь с котом, кровать и сундук; во дворе — Лунный колодец.');
        }
        if (!inChapter && sel.id !== 'home' && sel.id !== 'rift') text('Перенестись на поляну можно, когда вы в Заречье.', { color: COLORS.textDim });
        return cy - y;
      },
    };
    const H_MAX = 600;
    const canTravel = inChapter && sel.id !== hereId && statusOf(sel.id) !== 'locked' && sel.id !== 'rift';
    // этап 10: окна роста из карты — Разлом и глубина пробуждённой поляны (DOM, UIController)
    const domUi = () => this.registry.get('ui');
    const growth = sel.id === 'rift'
      ? [{ label: 'В Разлом', primary: true, onClick: () => { this.regionSel = null; domUi()?.openModal('rift'); } }]
      : statusOf(sel.id) === 'awake' && game.depthOpen?.(sel.id)
        ? [{ label: 'Глубина сна', onClick: () => domUi()?.openModal('depth', { gladeId: sel.id }) }] : [];
    const travel = () => {
      this.regionSel = null;
      if (sel.id === 'home') { this.bus.emit(MSG.GO_HOME); return; }
      ex?.onDomTravel?.(sel.id === 'village' ? 'village' : sel.id);
    };
    const home = inHouse(p) || sel.id === 'home' ? [] : [{ label: 'Домой', onClick: () => { this.regionSel = null; this.bus.emit(MSG.GO_HOME); } }];
    this.openModal({
      title: 'Заречье · глава 1 «Иней»', color: COLORS.gold, text: '', content, worldMap: true,
      buttons: [
        ...growth,
        ...(canTravel || (sel.id === 'home' && !inHouse(p)) ? [{ label: sel.id === 'home' ? 'Домой' : `Идти: ${sel.name}`, primary: true, onClick: travel }] : []),
        { label: 'Карта мира', primary: !canTravel && !growth.some((b) => b.primary), onClick: () => { this.regionSel = null; this.time.delayedCall(0, () => this.openMap({ ...opts, region: false })); } },
        ...home,
      ],
    });
  },
  /** Этап 10: трещина Разлома на карте края — светится лиловым, касание выбирает её (подпись и кнопка «В Разлом»). */
  regionRiftPin(c, pin, px, py, dw, selected, opts) {
    const w = dw * 0.36;
    const glow = this.add.image(px, py, 'fx_glow').setTint(0x9a7bff).setBlendMode('ADD').setScale(w / 50, 1.3).setRotation(-0.32).setAlpha(selected ? 0.95 : 0.7);
    this.tweens.add({ targets: glow, alpha: selected ? 0.5 : 0.35, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    c.add(glow);
    if (this.textures.exists(pin.icon)) {
      // трещина: тёмная щель и лиловый свет из неё (картинка разлома рощи, растянутая в толщину)
      const k = w / (this.textures.get(pin.icon).getSourceImage().width || 1);
      const dark = this.add.image(px, py, pin.icon).setTint(0x2a1640).setScale(k, k * 4.2).setRotation(-0.32);
      const lit = this.add.image(px, py, pin.icon).setTint(0xcbb2ff).setBlendMode('ADD').setScale(k, k * 2.4).setRotation(-0.32);
      this.tweens.add({ targets: lit, alpha: 0.45, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      c.add(dark); c.add(lit);
    }
    if (selected) c.add(this.add.circle(px, py, w * 0.55, 0, 0).setStrokeStyle(3, 0xd9c8ff, 0.9));
    c.add(this.add.text(px, py + 14, pin.name, {
      fontFamily: FONT, fontSize: '18px', color: '#e9dcff', fontStyle: selected ? 'bold' : 'normal', stroke: '#1a1222', strokeThickness: 5,
    }).setOrigin(0.5, 0));
    const hit = this.add.zone(px, py, w * 1.05, 64).setInteractive({ useHandCursor: true }).setName('region-pin-rift');
    hit.on('pointerup', () => {
      if (this.modal?.scroll?.canTap?.() === false || this.regionSel === pin.id) return;
      this.regionSel = pin.id; services.audio.play('ui_click'); this.startSwap(true); this.openRegion(opts);
    });
    c.add(hit);
  },
};
