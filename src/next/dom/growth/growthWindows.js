/**
 * src/next/dom/growth/growthWindows.js — окна роста без сюжета из мира (новая версия, этап 10; дизайн, разделы 4.4, 6.1, 10.3).
 *
 * У режимов роста нет кнопок меню — их открывают места: отражение Башни у Лунного колодца (окно «Башня снов» со строкой
 * Селены), Сердце пробуждённой поляны (глубина сна I–V и вожак), трещина в инее на карте края (Разломы) и колпаки за
 * Хижиной (Оранжерея Ясны). Числа и правила — в хранилище (systems/growth.js, systems/greenhouse.js); здесь только вид.
 */
import balanceConfig from '../../game/config.js';
import { gameState } from '../../game/GameState.js';
import { GROWTH } from '../../game/systems/growth.js';
import { PLANTS, GREENHOUSE_SLOTS, plantGrowHours } from '../../config/greenhouse.js';
import { gladeTitle } from '../../config/chapter1.content.js';
import { itemIcon, itemName, modal } from '../daily/dailyUi.js';
import { assetUrl, esc, fmtDur } from '../uiKit.js';
import { depthRowHtml, riftHtml, towerHtml } from './growthUi.js';

const chips = (reward) => Object.entries(reward || {})
  .map(([k, v]) => `<span class="v2-reward-chip"><img src="${itemIcon(k)}" alt="" />${v}</span>`).join('');
const speaker = (portrait, who, line, attr = '') => `
  <div class="v2-prep-cat nx-grow-say" ${attr}><img src="${assetUrl(portrait)}" alt="" /><span><b>${esc(who)}:</b> «${esc(line)}»</span></div>`;
const pct = (v) => `+${Math.round(v * 1000) / 10}%`;
const STAT_WORD = { hpPct: 'здоровье', atkPct: 'урон', defPct: 'защита' };
const ELEMENT_NAME = (el) => balanceConfig.familiars?.elements?.[el]?.name || el;

/** «Земля: здоровье +3%, защита +3%» — что растение даёт сейчас. */
export function bonusLine(plantId, bonus) {
  const p = PLANTS[plantId];
  const who = p.bonus.hero ? 'весь отряд' : p.bonus.elements.map(ELEMENT_NAME).join(', ');
  const parts = Object.entries(bonus || {}).map(([k, v]) => `${STAT_WORD[k]} ${pct(v)}`);
  return `${who}: ${parts.join(', ') || '—'}`;
}

// --- Башня снов: отражение в колодце ---

export function towerWindowHtml() {
  const s = gameState.data;
  const line = s.maxTowerFloor < 1
    ? 'Сто этажей чужих снов. Энергии Башня не просит — только силы. Начни с первого.'
    : s.maxTowerFloor < 15 ? 'На пятнадцатом этаже спит Астрал. Ясна дошла до него — и ты дойдёшь.'
      : 'Выше — тише и страшнее. Дневник Ткача шепчет, что наверху кто-то ждёт.';
  return modal('Башня снов', `
    ${speaker('portrait_selena', 'Селена', line, 'data-tower-selena')}
    ${towerHtml()}`, 'nx-tower-window');
}

// --- Глубина сна у Сердца поляны ---

export function depthWindowHtml(gladeId) {
  if (!gladeId || !gameState.depthOpen(gladeId)) {
    return modal('Глубина сна', '<div class="v2-muted">Глубина откроется у пробуждённой поляны.</div>');
  }
  const st = gameState.depthState(gladeId);
  const D = GROWTH.depth;
  const depth = st.current;
  const reward = Object.fromEntries(Object.entries(D.leaderReward).map(([k, v]) => [k, Math.round(v * depth)]));
  const fresh = depth >= st.unlocked && st.unlocked < D.steps;
  const line = st.unlocked < 2 ? 'Вожак держит сон на глубине. Победишь — откроется вторая, там добыча богаче.'
    : st.current < st.unlocked ? `Открыта глубина ${D.names[st.unlocked - 1]}. Спускайся — кошмары злее, зато и трав больше.`
      : st.unlocked >= D.steps ? 'Пятая — самое дно сна. Хозяйкой поляны тебя назовут здесь.'
        : 'Глубже — злее и богаче. Вожак ждёт.';
  return modal(`Глубина сна · ${gladeTitle(gladeId)}`, `
    ${speaker('portrait_cat_keeper', 'Варфоломей', line, 'data-depth-cat')}
    <div class="v2-card">${depthRowHtml(gladeId, { leader: false })}</div>
    <div class="v2-card nx-leader-card" data-leader-card="${gladeId}">
      <div class="v2-row"><b>Вожак глубины ${D.names[depth - 1]}</b><span class="v2-tag-chip">ур. ${gameState.leaderLevel(gladeId)}</span></div>
      <div class="v2-task-reward">${chips(reward)}${depth >= 4 && fresh ? `<span class="v2-tag-chip">семя Плакун-травы</span>` : ''}</div>
      <div class="v2-muted">${fresh ? `Победа откроет глубину ${D.names[depth]}.` : 'Победа идёт в «Лучшую победу».'} Кошмары поляны на этой глубине: +${gameState.depthLevelBonus(gladeId)} ур., добыча ×${gameState.depthLootMult(gladeId)}.</div>
      <button class="v2-btn" data-leader="${gladeId}">В бой с вожаком</button>
    </div>`, 'nx-depth-window');
}

// --- Разломы сна: трещина на карте края ---

export function riftWindowHtml() {
  return modal('Разломы сна', `
    ${speaker('portrait_cat_keeper_alarm', 'Варфоломей', 'Трещина в инее. Оттуда тянет чужим сном — каждый уровень злее прошлого. Рекорд кормит сапфирами.', 'data-rift-cat')}
    ${gameState.riftOpen ? riftHtml() : '<div class="v2-muted">Разломы откроются после Поляны 2 или «Лучшей победы» 15.</div>'}`, 'nx-rift-window');
}

// --- Оранжерея Ясны ---

function slotHtml(s, now) {
  if (s.empty) {
    const seeds = Object.keys(PLANTS).filter((p) => gameState.seedQty(p) > 0 && !gameState.greenhouse.slots.some((x) => x?.plant === p));
    const opts = seeds.length
      ? seeds.map((p) => `<button class="v2-mini-btn emerald nx-seed-btn" data-gh-plant="${s.idx}:${p}"><img src="${itemIcon(`seed_${p}`)}" alt="" />${esc(PLANTS[p].name)}</button>`).join('')
      : '<span class="v2-muted">Семян нет: вехи Башни, рекорды Разломов, вожаки глубины, Лавка знаков.</span>';
    return `<div class="v2-card nx-jar is-empty" data-gh-slot="${s.idx}">
      <div class="nx-jar-head"><img src="${assetUrl('glass_jar_empty')}" alt="" /><div><b>Пустой колпак</b><span class="v2-muted">Посади семя — растение даст силу навсегда</span></div></div>
      <div class="nx-jar-seeds">${opts}</div></div>`;
  }
  const p = PLANTS[s.plant];
  let act = '';
  if (s.max) act = '<span class="v2-tag-chip">Высший уровень</span>';
  else if (s.growing) {
    const seed = gameState.seedQty(s.plant);
    act = `<div class="nx-jar-grow"><span>Растёт до ${s.level + 1}-го: <b>${fmtDur((s.readyAt - now) / 1000)}</b></span>
      <button class="v2-mini-btn accent" data-gh-speed="${s.idx}" ${gameState.data.sapphires >= s.speedup ? '' : 'disabled'}>Сейчас · ${s.speedup} <img src="${itemIcon('sapphires')}" alt="сапфиров" /></button>
      ${seed ? `<button class="v2-mini-btn emerald" data-gh-seed="${s.idx}">Семя: вырастить сразу</button>` : ''}</div>`;
  } else {
    const can = Object.entries(s.cost).every(([k, v]) => (k === 'coins' ? gameState.data.coins : gameState.itemQty(k)) >= v);
    act = `<div class="nx-jar-up"><div class="v2-task-reward">${chips(s.cost)}</div>
      <button class="v2-mini-btn ${can ? 'emerald' : ''}" data-gh-up="${s.idx}" ${can ? '' : 'disabled'}>Растить до ${s.level + 1}-го · ${plantGrowHours(s.level)} ч</button></div>`;
  }
  return `<div class="v2-card nx-jar ${s.growing ? 'is-growing' : ''}" data-gh-slot="${s.idx}" style="--pt:#${p.tint.toString(16).padStart(6, '0')}">
    <div class="nx-jar-head"><img src="${assetUrl('glass_jar_flower')}" alt="" /><div>
      <b>${esc(p.name)} <span class="nx-jar-lvl">ур. ${s.level}</span></b>
      <span>${esc(bonusLine(s.plant, s.bonus))}</span>
      <span class="v2-muted">Каждый день: ${esc(itemName(s.yield))} ×${s.daily}</span></div></div>
    ${act}</div>`;
}

export function greenhouseHtml() {
  const now = Date.now();
  if (!gameState.greenhouseOpen) return modal('Оранжерея Ясны', '<div class="v2-muted">Иней ещё держит стекло.</div>');
  const slots = gameState.greenhouseSlots(now);
  const planted = slots.filter((s) => !s.empty);
  const awake = gameState.data.worldState.awakenedGlades || [];
  const locked = GREENHOUSE_SLOTS.glades.filter((g) => !awake.includes(g))
    .map((g) => `<div class="v2-card nx-jar is-locked"><div class="nx-jar-head"><img src="${assetUrl('glass_jar_empty')}" alt="" /><div><b>Колпак во льду</b><span class="v2-muted">Оттает, когда проснётся «${esc(gladeTitle(g))}»</span></div></div></div>`).join('');
  const line = !planted.length ? 'Колпаки Ясны. Посади семечко Агафьи — Барсук давно чешет спину.'
    : gameState.greenhouseHarvestReady ? 'Под стеклом созрело. Собери, пока Спорик не добрался.'
      : 'Растения растут медленно, зато сила от них — навсегда.';
  const seeds = Object.keys(PLANTS).filter((p) => gameState.seedQty(p) > 0);
  return modal('Оранжерея Ясны', `
    ${speaker('portrait_cat_keeper_proud', 'Варфоломей', line, 'data-gh-cat')}
    ${gameState.greenhouseHarvestReady ? `<button class="v2-btn" data-gh-harvest>Собрать травы дня</button>`
      : planted.length ? '<div class="v2-muted nx-gh-note">Сбор — раз в день. Следующий — завтра.</div>' : ''}
    <div class="nx-jars">${slots.map((s) => slotHtml(s, now)).join('')}${locked}</div>
    ${seeds.length ? `<div class="v2-card"><b>Семена</b><div class="v2-task-reward">${seeds.map((p) => `<span class="v2-reward-chip"><img src="${itemIcon(`seed_${p}`)}" alt="" />${esc(PLANTS[p].name)} ×${gameState.seedQty(p)}</span>`).join('')}</div></div>` : ''}
    <div class="v2-muted">Растения дают силу фамильярам своей стихии — и в Башне, и на полянах. Мощь отряда: ${gameState.squadPower}.</div>`, 'nx-greenhouse');
}

export function bindGrowthWindows(ui) {
  const q = (sel) => ui.root.querySelectorAll(sel);
  const r = (fn) => (el) => el.addEventListener('click', () => { fn(el); ui.render(); });
  q('[data-gh-plant]').forEach(r((el) => {
    const [slot, plant] = el.dataset.ghPlant.split(':');
    const res = gameState.act('greenhouse_plant', { slot: Number(slot), plant });
    if (res.ok) ui.showToast(`${PLANTS[plant].name} — под стеклом`);
  }));
  q('[data-gh-up]').forEach(r((el) => {
    const res = gameState.act('greenhouse_upgrade', { slot: Number(el.dataset.ghUp) });
    if (res.ok) ui.showToast(`Растёт: ${res.hours} ч`);
  }));
  q('[data-gh-speed]').forEach(r((el) => {
    const res = gameState.act('greenhouse_speedup', { slot: Number(el.dataset.ghSpeed) });
    if (res.ok) ui.showToast(`Дорос: ${res.level}-й уровень`);
  }));
  q('[data-gh-seed]').forEach(r((el) => {
    const res = gameState.act('greenhouse_speedup', { slot: Number(el.dataset.ghSeed), seed: true });
    if (res.ok) ui.showToast(`Семя проросло: ${res.level}-й уровень`);
  }));
  q('[data-gh-harvest]').forEach(r(() => {
    const res = gameState.act('greenhouse_harvest');
    if (res.ok) ui.showToast(`Травы дня: ${Object.entries(res.reward).map(([k, v]) => `${itemName(k)} ×${v}`).join(', ')}`);
  }));
}

// --- Журнал: «Рост и дела дня» — открытое помимо сюжета (дизайн, раздел 10.3) ---

/** Сердце каждой поляны — туда ведёт «Путь» глубины сна. */
const HEART_OF = { glade_1: 'g1b_heart', glade_2: 'g2c_heart', glade_3: 'g3c_heart', glade_4: 'g4c_heart' };

/** Значок новой ступени лестницы в журнале. */
const RUNG_ICON = { powers: 'prop_book_lectern', hunt: 'prop_hunt_trail', garden: 'prop_garden_bed', tower: 'prop_tower_portal',
  frol: 'portrait_frol', requests: 'prop_notice_board', depth: 'prop_heart_oak_awake' };

/**
 * Строки «Рост и дела дня»: что можно делать сейчас помимо сюжета. Сверху — новая ступень лестницы (объявлена, первое
 * действие не сделано), ниже — то, что уже открыто. Сюжет эти строки не ждёт.
 */
export function growthGoals() {
  const s = gameState.data;
  const out = [];
  const fresh = gameState.ladderCurrent;
  if (fresh?.seen) out.push({ id: `rung_${fresh.id}`, icon: RUNG_ICON[fresh.id] || 'prop_book_lectern', title: `Новое: ${fresh.title}`, line: fresh.goal, target: fresh.target, ready: true });
  const opened = (id) => gameState.ladder.legacy || (gameState.ladder.seen[id] && gameState.ladderDone(id));
  if (opened('tower')) {
    const floor = Math.min(gameState.towerMaxFloor, s.maxTowerFloor + 1);
    out.push({ id: 'tower', icon: 'prop_tower_portal', title: 'Башня снов', line: s.maxTowerFloor >= gameState.towerMaxFloor ? 'Все сто этажей пройдены' : `Следующий — этаж ${floor}${floor % 5 === 0 ? ' (босс и веха)' : ''}`, target: 'well_tower' });
  }
  const D = GROWTH.depth;
  for (const g of Object.keys(HEART_OF)) {
    if (!opened('depth') || !gameState.depthOpen(g)) continue;
    const st = gameState.depthState(g);
    out.push({ id: `depth_${g}`, icon: 'prop_heart_oak_awake', title: `Глубина сна · ${gladeTitle(g)}`, line: `Глубина ${D.names[st.current - 1]}, вожак ур. ${gameState.leaderLevel(g)}${st.unlocked >= D.steps ? '' : ` · открыто до ${D.names[st.unlocked - 1]}`}`, target: HEART_OF[g] });
  }
  if (gameState.riftOpen) out.push({ id: 'rift', icon: 'enemy_dream_moth_icon', title: 'Разломы сна', line: `Рекорд — уровень ${gameState.growth.rift.best}. Трещина — на карте края (стол в Хижине)`, target: 'hub_map' });
  if (gameState.greenhouseOpen && gameState.ladder.seen.greenhouse) {
    const slots = gameState.greenhouseSlots();
    const empty = slots.some((x) => x.empty) && Object.keys(PLANTS).some((p) => gameState.seedQty(p) > 0);
    out.push({ id: 'greenhouse', icon: 'glass_jar_flower', title: 'Оранжерея Ясны', ready: gameState.greenhouseHarvestReady || empty,
      line: gameState.greenhouseHarvestReady ? 'Созрели травы дня — собери' : empty ? 'Есть семя и пустой колпак' : slots.some((x) => x.growing) ? 'Растения растут' : 'Можно растить уровень', target: 'yard_greenhouse' });
  }
  if (opened('requests')) {
    const t = gameState.dailyTasks;
    const done = t.filter((x) => x.claimed).length;
    out.push({ id: 'tasks', icon: 'prop_notice_board', title: 'Дела дня', ready: t.some((x) => x.done && !x.claimed), line: `Задания дня: ${done} из ${t.length}. Просьбы — на доске во дворе`, target: 'yard_board' });
  }
  return out;
}

export function growthJournalHtml() {
  const rows = growthGoals();
  if (!rows.length) return '';
  return `
    <h3 class="nx-journal-head">Рост и дела дня</h3>
    <div class="nx-grow-goals" data-grow-goals>
      ${rows.map((r) => `
        <div class="v2-card nx-grow-row${r.ready ? ' is-ready' : ''}" data-grow-goal="${r.id}">
          <img src="${assetUrl(r.icon)}" alt="" />
          <div><b>${esc(r.title)}</b><span>${esc(r.line)}</span></div>
          <button class="v2-mini-btn emerald" data-goal-path="grow:${r.target}">Путь</button>
        </div>`).join('')}
    </div>`;
}
