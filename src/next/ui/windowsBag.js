import { COLORS } from '../config/game.config.js';
import { UI } from '../config/ui.config.js';
import { BAG, bagView, takesBagSpace } from '../config/bag.js';
import { ITEMS } from '../config/balance.progression.js';
import { RESOURCES, POTIONS, CRAFT_ITEMS, RESOURCE_ORDER, POTION_ORDER, potionLoadout } from '../config/resources.js';
import { STORY_ITEMS } from '../config/storyItems.js';
import { AMULETS } from '../config/build.js';
import { services } from '../services.js';
import { addButton, drawPlate } from './widgets.js';
import { sapphireFailText } from '../systems/wallet.js';

// Новая версия (этап 3): вкладок «Дары» и «Амулеты» нет — силы живут в Книге, амулетов и слотов больше нет
const TABS = [['resources', 'Ресурсы'], ['consumables', 'Расходники']];
const hex = n => '#' + n.toString(16).padStart(6, '0');
const fit = (img, size) => img.setScale(size / Math.max(img.width, img.height, 1));
const text = (s, c, x, y, str, w, style = {}) => {
  const t = s.add.text(x, y, str, { fontFamily: UI.font, fontSize: UI.type.small, color: COLORS.text, shadow: UI.shadow, wordWrap: { width: w }, lineSpacing: 2, ...style }); c.add(t); return t;
};
const button = (s, c, x, y, w, label, action, primary = false, enabled = true) => {
  const b = addButton(s, x, y + UI.touch.button / 2, w, UI.touch.button, label, { primary, accent: primary ? COLORS.gold : null, fontSize: UI.type.small, onPress: () => { if (enabled && s.modal?.scroll?.canTap()) action(); } });
  if (!enabled) b.text.setAlpha(0.5); c.add(b.parts); return UI.touch.button;
};
const wallet = (s, c, x, y, w) => {
  const plate = s.add.graphics().setPosition(x + w / 2, y + 36); drawPlate(plate, w, 72, { accent: COLORS.gold, fill: 0x21160f, alpha: 0.85 }); c.add(plate);
  for (const [i, [icon, n]] of [['icon_coin', services.state.item('coins')], ['icon_sapphire', services.state.sapphires()]].entries()) {
    const bx = x + 28 + i * w / 2; c.add(fit(s.add.image(bx + 20, y + 36, icon), 40));
    text(s, c, bx + 48, y + 20, n.toLocaleString('ru-RU'), w / 2 - 88, { fontSize: UI.type.body, fontStyle: 'bold' });
  }
  return y + 88;
};
const info = id => ({ ...ITEMS[id], ...(RESOURCES[id] || POTIONS[id] || CRAFT_ITEMS[id] || STORY_ITEMS[id] || {}) });
const failure = r => r?.reason === 'sapphires' ? sapphireFailText(r)
  : ({ bag_full: 'В сумке не хватает места. Освободите его или расширьте сумку.', combat: 'Сумкой можно управлять после боя.', missing: 'Такого количества предметов уже нет.', unknown: 'Покупки временно недоступны. Попробуйте позже.', network: 'Нет связи с сервером. Попробуйте ещё раз.' }[r?.reason] || 'Действие не выполнено. Попробуйте ещё раз.');

export const windowsBag = {
  openBag(tab = 'resources') {
    if (this.mode !== 'exploration' || this.modal) return;
    services.tutorial.complete('bag');
    this.bagTab = TABS.some(([id]) => id === tab) ? tab : 'resources';
    const content = { build: (c, x, y, w) => {
      const { state } = services, b = bagView(state);
      let cy = wallet(this, c, x, y, w);
      if (this.bagTab === 'resources' || this.bagTab === 'consumables') {
        const cap = text(this, c, x, cy, `Место в сумке: ${b.used} / ${b.capacity}`, w, { fontSize: UI.type.body, color: b.used > b.capacity ? '#eeab8d' : COLORS.textGold }); cy += cap.height + 10;
        const bar = this.add.graphics(); bar.fillStyle(0x120d09, 1).fillRoundedRect(x, cy, w, 14, 7); bar.fillStyle(b.used > b.capacity ? 0xc5764a : COLORS.gold, 1).fillRoundedRect(x, cy, Math.max(1, w * Math.min(1, b.used / b.capacity)), 14, 7); c.add(bar); cy += 28;
        button(this, c, x + w / 2, cy, w, `+${BAG.increment} мест — ${BAG.price} сапфиров`, () => this.confirmBagExpand(), false); cy += UI.touch.button + 18;
        if (b.used > b.capacity) { const note = text(this, c, x, cy, 'Все предметы сохранены. Освободите место, чтобы собирать новые.', w, { color: '#eeab8d' }); cy += note.height + 14; }
        const ids = this.bagTab === 'resources'
          ? [...RESOURCE_ORDER, 'reinforced_resin', 'crimson_ember', 'moonstone'].filter(id => state.item(id) > 0)
          : [...POTION_ORDER, 'astral_lens'].filter(id => state.item(id) > 0);
        if (!ids.length) { const empty = text(this, c, x, cy + 16, this.bagTab === 'resources' ? 'Ресурсов пока нет. Собирайте растения и находите материалы в мире.' : 'Расходников пока нет. Их можно сварить в котле или купить в лавке.', w, { color: COLORS.textDim }); cy += empty.height + 42; }
        else cy = this.bagItemGrid(c, x, cy, w, ids);
        if (this.bagTab === 'resources') {
          const story = Object.entries(state.data.inventory).filter(([id, n]) => n > 0 && id !== 'coins' && !takesBagSpace(id) && !AMULETS[id]).map(([id]) => id);
          if (story.length) { button(this, c, x + w / 2, cy, w, `Сюжетные предметы · ${story.length}`, () => this.openStoryBag(story)); cy += UI.touch.button + 16; }
        }
        if (Object.keys(b.pending).length) {
          const h = text(this, c, x, cy, 'Незабранные награды', w, { fontSize: UI.type.heading, color: COLORS.textGold }); cy += h.height + 6;
          const n = text(this, c, x, cy, 'Награды сохранены. Освободите место и заберите их — новые бои доступны.', w, { color: COLORS.textDim }); cy += n.height + 10;
          for (const [id, qty] of Object.entries(b.pending)) { button(this, c, x + w / 2, cy, w, `${info(id).name} · ${qty}`, () => this.openBagItem(id, true)); cy += UI.touch.button + 10; }
        }
      }
      return cy - y;
    } };
    this.openModal({ title: 'Сумка', color: COLORS.gold, text: '', content,
      tabs: TABS.map(([id, label]) => ({ label, selected: id === this.bagTab, onClick: () => this.openBag(id) })),
      buttons: [{ label: 'Закрыть', primary: true }],
    });
  },
  bagItemGrid(c, x, y, w, ids, story = false) {
    const cell = w / 3;
    for (let start = 0; start < ids.length; start += 3) {
      const entries = ids.slice(start, start + 3).map((id, i) => {
        const cx = x + cell * (i + 0.5), it = info(id);
        const name = text(this, c, cx, y + 112, it.name || 'Предмет', cell - 24, { align: 'center' }).setOrigin(0.5, 0);
        return { id, cx, it, name };
      });
      const h = Math.max(...entries.map(e => e.name.height)) + 130;
      for (const { id, cx, it } of entries) {
        const plate = this.add.graphics().setPosition(cx, y + h / 2); drawPlate(plate, cell - 12, h, { accent: it.color || COLORS.gold, fill: 0x251b13, alpha: 0.9, radius: 10 }); c.add(plate); c.sendToBack(plate);
        c.add(fit(this.add.image(cx, y + 65, it.icon || 'icon_shard'), 76));
        text(this, c, cx + cell / 2 - 22, y + 8, `${services.state.item(id)}`, cell - 28, { fontSize: UI.type.body, fontStyle: 'bold', color: '#fff', align: 'right' }).setOrigin(1, 0);
        const hit = this.add.rectangle(cx, y + h / 2, cell - 12, h, 0, 0).setInteractive(); c.add(hit);
        hit.on('pointerup', () => { if (this.modal?.scroll?.canTap()) this.openBagItem(id, false, story); });
      }
      y += h + 12;
    }
    return y + 8;
  },
  openStoryBag(ids) {
    this.closeModal(null);
    this.openModal({ title: 'Сюжетные предметы', color: COLORS.gold, text: 'Не занимают место в сумке.', content: { build: (c, x, y, w) => this.bagItemGrid(c, x, y, w, ids, true) - y }, buttons: [{ label: 'К ресурсам', primary: true, onClick: () => this.openBag('resources') }] });
  },
  openBagItem(id, pending = false, story = false) {
    const it = info(id), state = services.state, have = pending ? bagView(state).pending[id] || 0 : state.item(id), tab = this.bagTab || 'resources';
    this.closeModal(null);
    this.openModal({ title: it.name || 'Предмет', color: it.color || COLORS.gold, text: `Количество: ${have}${pending ? ' · награда' : ''}\n\n${it.hint || it.text || it.purpose || ''}${story ? '\n\nНе занимает место в сумке.' : '\n\n1 штука занимает 1 место.'}`,
      buttons: [
        ...(POTIONS[id] && !pending ? [{ label: potionLoadout(state.data.inventory, state.getObject('player_build')).includes(id) ? 'Убрать из быстрых' : 'В быстрые (до 4)', onClick: async () => {
          const cur = potionLoadout(state.data.inventory, state.getObject('player_build'));
          if (!cur.includes(id) && cur.length >= 4) { this.toast('Сначала убери один из четырёх быстрых типов.'); return; }
          await services.actions.potionLoadout(cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id]); this.openBag(tab);
        } }] : []),
        ...(pending ? [{ label: 'Забрать', primary: true, onClick: () => this.chooseBagQuantity(id, 'claim', true) }] : POTIONS[id]?.outside ? [{ label: 'Выпить', primary: true, onClick: async () => { await this.drinkFromBag(id); if (!this.modal) this.openBag(tab); } }] : []),
        ...(!story ? [{ label: 'Выбросить', onClick: () => this.chooseBagQuantity(id, 'discard', pending) }] : []),
        { label: 'Назад', onClick: () => this.openBag(tab) },
      ],
    });
  },
  chooseBagQuantity(id, op, pending = false) {
    this.closeModal(null);
    const b = bagView(services.state), have = pending ? b.pending[id] || 0 : services.state.item(id), max = op === 'claim' ? Math.min(have, b.free) : have;
    if (max < 1) { this.toast('В сумке нет свободного места.'); this.openBag(this.bagTab); return; }
    let qty = 1;
    this.openModal({ title: op === 'claim' ? 'Забрать награду' : 'Выбросить предметы?', color: COLORS.gold, text: `${info(id).name}\n${op === 'claim' ? 'Выберите количество.' : 'Выброшенные предметы нельзя вернуть.'}`, content: { build: (c, x, y, w) => {
      text(this, c, x, y, `Количество: ${qty} из ${max}`, w, { fontSize: UI.type.heading, align: 'center' });
      const bw = (w - 24) / 3;
      for (const [i, [label, next]] of [['−1', Math.max(1, qty - 1)], ['+1', Math.min(max, qty + 1)], ['Все', max]].entries()) button(this, c, x + bw / 2 + i * (bw + 12), y + 56, bw, label, () => { qty = next; this.reopenModal(); });
      return 56 + UI.touch.button + 12;
    } }, buttons: [{ label: op === 'claim' ? 'Забрать' : 'Выбросить', primary: true, onClick: () => this.doBagAction(op, id, qty, pending) }, { label: 'Отмена', onClick: () => this.openBag(this.bagTab) }] });
  },
  confirmBagExpand() {
    this.closeModal(null);
    const b = bagView(services.state);
    this.openModal({ title: 'Расширить сумку?', color: COLORS.gold, text: `Вместимость: ${b.capacity} → ${b.capacity + BAG.increment}.\n\nЦена: ${BAG.price} сапфиров. У вас: ${services.state.sapphires()}.\nРасширение остаётся навсегда.`, buttons: [{ label: 'Купить', primary: true, onClick: () => this.doBagAction('expand') }, { label: 'Отмена', onClick: () => this.openBag(this.bagTab) }] });
  },
  async doBagAction(op, id, qty, pending) {
    const r = await (op === 'expand' ? services.actions.bagExpand() : op === 'claim' ? services.actions.bagClaim(id, qty) : services.actions.bagDiscard(id, qty, pending));
    if (!r?.ok) { services.audio.play('locked'); this.toast(failure(r)); }
    else { services.audio.play('coin'); this.toast(op === 'expand' ? `Вместимость сумки: ${r.capacity}` : op === 'claim' ? `Награда получена: ${qty}` : `Выброшено: ${qty}`, COLORS.gold); }
    this.refreshHud(); if (!this.modal) this.openBag(this.bagTab);
  },
};
