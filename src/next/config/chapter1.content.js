// Новая версия, этап 7 — наполнение карты главы 1: участки прототипа (config/chapter1/zones.json) в мире первой версии.
//
// Каждый предмет участка — объект мира со своим id из прототипа (g1a_herb_1, g1a_group_1, guard_1, g1b_heart…):
// на эти id ссылается хранилище отряда (worldState.zones, defeatedGuards, awakenedGlades), поэтому они не меняются.
// Координаты прототипа (участок 1536×2304) переносятся в прямоугольник участка карты (chapter1.plan.js, protoPoint).
// Действия игрока — через gameState.act (сбор, сундук, замок, находка, кокон, ритуал, тайник): сервер появится на этапе 13.
// Без Phaser и DOM: список читают сцена мира, редактор карты, наведение и тесты.

import { DAILY_ART } from './ladder.js';
import { placeOnGlade } from './emberTrail.js';
import zonesConfig from '../../../config/chapter1/zones.json' with { type: 'json' };
import chapterConfig from '../../../config/chapter1/chapter.json' with { type: 'json' };
import manifest from './prototypeArt.js';
import {
  CH1_AREAS, CH1_GATES, CH1_VILLAGE, CH1_KEEP, GLADE_IDS, gladeById, prevGlade, protoPoint, protoView, areaEnds,
} from './chapter1.plan.js';

const Z = zonesConfig.zones;
const has = (k) => !!manifest.assets[k];
const pick = (...keys) => keys.find(has) || keys[keys.length - 1];

/** Картинки замков (как в прототипе, src/v2/scenes/regions/zoneRegion.js). */
export const CH1_PUZZLE_TEX = {
  burn_bramble: 'prop_bramble_cursed', freeze_stream: 'prop_hot_spring', push_stone: 'prop_boulder_moss', reveal_sign: 'prop_alien_seal',
  root_passage: 'world_roots', poison_puddle: 'world_poison_puddle', dark_lantern: 'world_lantern_dark',
  high_ledge: 'world_nest_ledge', fetch_key: 'world_key_tree',
};
/** Замки, что лежат на земле (на них можно наступить): знак и лужа. */
export const CH1_FLAT = new Set(['reveal_sign', 'poison_puddle']);
/** Что делает сила с замком — глагол кнопки. */
export const CH1_LOCK_VERB = {
  burn_bramble: 'Сжечь', freeze_stream: 'Заморозить', push_stone: 'Сдвинуть', reveal_sign: 'Прочесть', root_passage: 'Пролезть',
  poison_puddle: 'Очистить', dark_lantern: 'Зажечь', high_ledge: 'Достать', fetch_key: 'Принести ключ',
};

/** Названия полян и стражей (глава 1 прототипа). */
export const gladeTitle = (g) => gladeById(g)?.title || g;
export const guardOf = (g) => {
  const gl = gladeById(g);
  const zid = gl?.zones?.find((z) => Z[z]?.story?.kind === 'guard');
  return gl ? { ...gl.guard, label: Z[zid]?.story?.label || gl.guard.id, zoneId: zid } : null;
};
/** Сердце поляны: на Поляне 1 — сюжетный объект участка б, на 2–4 — отдельный предмет участка в. */
export const heartOf = (g) => {
  for (const zid of gladeById(g)?.zones || []) {
    const z = Z[zid];
    if (z.story?.kind === 'heart') return { ...z.story, zoneId: zid };
    if (z.heart) return { ...z.heart, zoneId: zid };
  }
  return null;
};

const point = (zoneId, o) => protoPoint(zoneId, o.x, o.y);
/** Размер картинки прототипа в мире (protoView); у картинок без heightR — размер на экране из манифеста. */
const sized = (key, mul = 1) => {
  const v = protoView(key, mul);
  if (v) return { size: [v.w, v.h], view: v };
  const a = manifest.assets[key];
  return a?.displayW ? { size: [Math.round(a.displayW * mul), Math.round(a.displayH * mul)] } : {};
};

/** Предметы одного участка: травы, сундуки, замки, находки, сюжет, тайник с возвратом. */
function zoneInteractives(zoneId) {
  const z = Z[zoneId];
  const glade = z.glade;
  const base = (o) => ({ zoneId, glade, ...point(zoneId, o) });
  const out = [];
  // места сбора: обычные и скрытые (видны во Взгляде)
  for (const [n, hidden] of [...z.nodes.map((n) => [n, false]), ...z.hidden.map((n) => [n, true])]) {
    const tex = pick(`node_${n.herb}`, 'node_lunar_herb');
    out.push({ id: n.id, kind: 'zone_node', ...base(n), herb: n.herb, label: n.label, live: n.live || null, hidden, sight: hidden || n.live === 'sight',
      texture: tex, ...sized(tex), radius: 100 });
  }
  // замки (загадки стихий и умений фамильяров)
  for (const p of z.puzzles) {
    const tex = pick(CH1_PUZZLE_TEX[p.kind], 'prop_boulder_moss');
    const s = sized(tex);
    out.push({ id: p.id, kind: 'zone_lock', ...base(p), puzzle: p.kind, label: p.label, hint: p.hint, requires: p.requires || {}, opens: p.opens,
      texture: tex, ...s, flat: CH1_FLAT.has(p.kind), radius: 140,
      collide: CH1_FLAT.has(p.kind) || !s.view?.foot ? null : { w: s.view.foot.w, h: s.view.foot.d } });
  }
  // сундуки и тайники (тайник за замком — до решения замка заперт)
  for (const c of z.chests) {
    const stash = c.kind === 'stash';
    const tex = stash ? 'world_stash' : 'prop_chest_closed';
    out.push({ id: c.id, kind: 'zone_chest', ...base(c), stash, lockedBy: c.lockedBy || null, reward: c.reward, texture: tex, ...sized(tex), radius: 110,
      collide: stash ? null : { w: 44, h: 18 } });
  }
  // находки: оберег (редкая) и обрывок страницы
  for (const f of z.finds) {
    const tex = f.kind === 'page' ? 'prop_paper_bird' : 'node_rune_dust';
    out.push({ id: f.id, kind: 'zone_find', ...base(f), find: f.kind, label: f.label, reward: f.reward, lockedBy: f.lockedBy || null,
      texture: tex, ...sized(tex), radius: 100 });
  }
  // сюжет участка
  const s = z.story;
  if (s?.kind === 'cocoon') {
    out.push({ id: s.id, kind: 'zone_cocoon', ...base(s), familiar: s.familiar, label: s.label, texture: 'prop_cocoon_burrow', ...sized('prop_cocoon_burrow'), radius: 150,
      collide: { w: 70, h: 26 } });
  } else if (s?.kind === 'free') {
    const tex = pick(s.tex, `${s.familiar}_idle`);
    out.push({ id: s.id, kind: 'zone_free', ...base(s), familiar: s.familiar, requires: s.requires || {}, sight: !!s.sight, label: s.label,
      tex: s.tex, texOpen: s.texOpen, texture: tex, ...sized(tex), radius: 160, collide: s.sight ? null : { w: 70, h: 26 } });
  }
  const heart = s?.kind === 'heart' ? s : z.heart;
  if (heart) {
    const baseKey = heart.tex || 'prop_heart_oak';
    const tex = pick(`${baseKey}_sleep`, 'prop_heart_oak_sleep');
    const v = protoView(tex);
    out.push({ id: heart.id, kind: 'zone_heart', ...base(heart), label: heart.label, texBase: baseKey, texture: tex, ...sized(tex), radius: 220,
      // блок — только у ствола (колесо мельницы в прототипе широкое: полный след закрыл бы угол участка)
      collide: v?.foot ? { w: Math.round(Math.min(240, Math.max(80, v.foot.w * 0.55))), h: Math.round(Math.min(60, Math.max(30, v.foot.d * 0.6))) } : { w: 90, h: 34 } });
  }
  // тайник с возвратом (9.3): Лёд на П1, Вихрь на П2, Астрал на П3, ключ Ковена на П4
  if (z.barrier) {
    const b = z.barrier;
    const tex = pick(b.tex, 'prop_hot_spring');
    out.push({ id: b.id, kind: 'zone_barrier', ...base(b), requires: b.requires || { spell: 'spell_ice' }, label: b.label || 'Горячий ключ',
      hint: b.hint || 'Нужен Лёд', sight: !!b.sight, legacy: !b.tex, tex: b.tex || 'prop_hot_spring', texOpen: b.tex === 'prop_coven_cellar' ? 'prop_coven_cellar_open' : (b.texOpen || 'prop_frozen_spring'),
      texture: tex, ...sized(tex), radius: 150 });
    out.push({ id: `${b.id}_chest`, kind: 'zone_secret_chest', zoneId, glade, ...point(zoneId, b.chest), barrier: b.id,
      texture: 'prop_chest_closed', ...sized('prop_chest_closed'), radius: 110, collide: { w: 44, h: 18 } });
  }
  // улики дел и чужая печать — видны во Взгляде; собираются, когда дело открыто (сюжет — этапы 8 и 11)
  for (const c of z.clues || []) {
    const tex = pick(c.tex, 'prop_alien_seal');
    out.push({ id: c.id, kind: 'zone_clue', ...base(c), clue: c.id, label: c.label, texture: tex, ...sized(tex), flat: true, sight: true, radius: 120 });
  }
  if (z.seal) out.push({ id: z.seal.id, kind: 'zone_clue', ...base(z.seal), clue: 'clue_seal_stone', seal: z.seal.id, label: 'Чужая печать',
    texture: 'prop_alien_seal', ...sized('prop_alien_seal'), flat: true, sight: true, radius: 120 });
  if (s?.kind === 'guard' && glade === 'glade_1') {
    // улика 3 дела пекаря: шипы и сажа у логова Терновницы
    const p = point(zoneId, { x: s.x + 140, y: s.y + 300 });
    out.push({ id: 'clue_thorns_soot', kind: 'zone_clue', zoneId, glade, ...p, clue: 'clue_thorns_soot', label: 'Шипы и сажа',
      texture: 'prop_thorn_soot_tracks', ...sized('prop_thorn_soot_tracks'), flat: true, sight: true, radius: 120 });
  }
  return out;
}

/** Кошмары участка: бродячие группы, матёрый и страж поляны (бой — отрядом прототипа). */
function zoneEnemies(zoneId) {
  const z = Z[zoneId];
  const glade = z.glade;
  const out = [];
  for (const g of [...z.groups, ...(z.veteran ? [z.veteran] : [])]) {
    const veteran = g.tier === 'veteran';
    const tex = pick(`${g.enemies[0]}_idle`, 'enemy_briar_idle');
    const p = point(zoneId, g);
    out.push({ id: g.id, kind: 'zone_group', zoneId, glade, groupId: g.id, enemies: [...g.enemies], level: g.level, tier: g.tier || 'common', veteran,
      wander: Math.round((g.wander || 60) * 0.6), texture: tex, ...sized(tex, veteran ? 1.25 : 1), ...p, radius: veteran ? 120 : 92 });
  }
  if (z.story?.kind === 'guard') {
    const s = z.story;
    const gl = gladeById(glade);
    const tex = pick(`${gl.guard.template}_idle`, 'guardian_thornmother_idle');
    out.push({ id: s.id, kind: 'zone_guard', zoneId, glade, guardId: s.id, label: s.label, template: gl.guard.template, level: gl.guard.level,
      texture: tex, ...sized(tex), ...point(zoneId, s), radius: 175 });
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ ворота, фонари, деревня
/** Стены инея на тропах к полянам 2–4: тают, когда пробуждена предыдущая поляна. */
export const CH1_FROST_GATES = GLADE_IDS.filter((g) => CH1_GATES[g].kind === 'frost').map((g) => ({
  id: CH1_GATES[g].object, kind: 'ch1_frost', glade: g, prev: prevGlade(g), x: CH1_GATES[g].x, y: CH1_GATES[g].y + CH1_GATES[g].h - 6,
  // блок стены шире и выше проёма: заходит на деревья по краям, щели между лесом и инеем нет (проверка проходимости, world/check.js)
  w: CH1_GATES[g].w, texture: 'world_ice_wall', ...sized('world_ice_wall'), radius: 170, collide: { w: CH1_GATES[g].w + 40, h: CH1_GATES[g].h + 20 },
  hint: `Стена инея. Иней спадёт, когда проснётся ${gladeTitle(prevGlade(g))}.`,
}));

/** Фонари-переходы: горят, когда Сердце поляны пробуждено; с карты края к ним можно перенестись. */
export const CH1_LANTERNS = GLADE_IDS.map((g) => {
  const h = heartOf(g);
  const p = protoPoint(h.zoneId, h.x + 260, h.y + 240);
  return { id: `lantern_${g}`, kind: 'ch1_lantern', glade: g, zoneId: h.zoneId, x: p.x, y: p.y, texture: 'world_lantern_dark', ...sized('world_lantern_dark'),
    radius: 130, collide: { w: 26, h: 14 } };
}).map(placeOnGlade);

/** Жители Светлого Брода (этап 7 — короткие строки; дела и Лавка — этапы 8, 9 и 11). */
export const CH1_VILLAGERS = [
  { id: 'ch1_tikhon', who: 'tikhon', name: 'Тихон', texture: 'ch1_npc_tikhon', src: 'npc_tikhon', x: 2290, y: 4640,
    lines: ['Глянь, на самом дне печи белеет. Я сунулся было кочергой, а она примёрзла.', 'Третью ночь не сплю, всё дрова подкладываю. Скоро топить будет нечем.'] },
  { id: 'ch1_agafya', who: 'agafya', name: 'Агафья', texture: 'npc_agafya', src: 'npc_agafya', x: 2190, y: 5170,
    lines: ['Тихон с утра без шапки мимо пробежал. Уж не стряслось ли у него чего?', 'Собиралась нынче за грибами, да иней такой, что корзина к рукам липнет.'] },
  { id: 'ch1_savva', who: 'savva', name: 'Савва', texture: 'npc_savva', src: 'npc_savva', x: 2790, y: 5230,
    lines: ['До обеда лодку не спущу. Не хватало ещё по такому льду днище распороть.', 'Мельницу видно с причала. Колесо стоит, а скрип по ночам слышен.'] },
  { id: 'ch1_gordey', who: 'gordey', name: 'Гордей', texture: 'npc_gordey', src: 'npc_gordey', x: 3060, y: 5300,
    lines: ['Ты здешнюю воду-то не пей. С утра зачерпнул, а она горше полыни.', 'Старая мельница вниз по реке. Туда без нужды не ходи.'] },
  { id: 'ch1_frol', who: 'frol', name: 'Фрол', texture: 'npc_frol', src: 'npc_frol', x: 3180, y: 4700,
    lines: ['Мне бы телегу с места сдвинуть, тогда и лавку открою. Колёса за ночь примёрзли.', 'Травы, склянки, лакомства — всё будет. Заглядывай.'] },
  { id: 'ch1_mitya', who: 'mitya', name: 'Митя', texture: 'npc_mitya', src: 'npc_mitya', x: 2560, y: 4920, walk: true,
    lines: ['Я на заборе сажей кота нарисовал. А теперь у него крылья! Хочешь покажу?', 'А твой кот правда разговаривает? Мой только орёт, когда его моют.'] },
].map((v) => ({ ...v, kind: 'ch1_villager', ...sized(v.src), radius: 130 }));

// ------------------------------------------------------------------------------------------------ сборка
export const CH1_ZONE_IDS = Object.keys(CH1_AREAS);

/** Все интерактивные объекты главы 1 (по порядку участков). */
export const CH1_INTERACTIVES = [
  ...CH1_ZONE_IDS.flatMap(zoneInteractives).map(placeOnGlade),
  ...['g1_ember_pass', 'g1_oak_pass'].map((id, i) => placeOnGlade({
    id, kind: 'ch1_ember_pass', glade: 'glade_1', zoneId: i ? 'glade_1_b' : 'glade_1_c',
    texture: 'prop_bramble_cursed', ...sized('prop_bramble_cursed', 1.25), radius: 145,
    collide: i ? null : { w: 98, h: 34 },
  })),
  ...CH1_FROST_GATES,
  ...CH1_LANTERNS,
  ...CH1_VILLAGERS,
];

/** Все кошмары и стражи главы 1. */
export const CH1_ENEMY_SPAWNS = CH1_ZONE_IDS.flatMap(zoneEnemies).map(placeOnGlade);

/** Зоны мира для смены зоны (подпись, безопасная точка): деревня и двенадцать участков. Двор и дом — прежние (A, B). */
export const CH1_ZONES = [
  { id: 'village', name: 'Светлый Брод', sub: 'деревня у брода', ...CH1_VILLAGE, safePoint: { x: 2000, y: 4600 } },
  ...CH1_ZONE_IDS.map((id) => {
    const a = CH1_AREAS[id];
    const e = areaEnds(id).entry;
    const safe = a.dir === 'up' ? { x: e.x, y: e.y - 110 } : { x: e.x - 110, y: e.y };
    return { id, name: a.title, sub: gladeTitle(a.glade), glade: a.glade, area: true, x: a.x, y: a.y, w: a.w, h: a.h, safePoint: safe };
  }),
];

// ------------------------------------------------------------------------------------------------ состояние
/** Флаги главы 1, которые видит расстановка (декор с requires / until): ch1_<поляна>_awake — Сердце поляны пробуждено. */
export function ch1Flag(game, key) {
  const m = /^ch1_(glade_\d)_awake$/.exec(String(key || ''));
  if (m) return !!game?.data?.worldState?.awakenedGlades?.includes(m[1]);
  return false;
}
export const isCh1Flag = (key) => /^ch1_/.test(String(key || ''));

/** Стена инея растаяла (предыдущая поляна пробуждена). */
export const frostOpen = (game, glade) => {
  const prev = prevGlade(glade);
  return !prev || !!game?.data?.worldState?.awakenedGlades?.includes(prev);
};

/** Где поляна сейчас: locked (за инеем или корнями), sleep (серебряная), awake (золотая). */
export function gladeStatus(game, world, glade) {
  const ws = game?.data?.worldState || {};
  if ((ws.awakenedGlades || []).includes(glade)) return 'awake';
  if (glade === 'glade_1') return world?.hasEvent?.('fire_gate_open') ? 'sleep' : 'locked';
  return frostOpen(game, glade) ? 'sleep' : 'locked';
}

/** Сколько полян пробуждено (подпись «Край пробуждён: N из 4»). */
export const awakeCount = (game) => GLADE_IDS.filter((g) => game?.data?.worldState?.awakenedGlades?.includes(g)).length;

// ------------------------------------------------------------------------------------------------ арт
/** Картинки прототипа, которые нужны главе 1 сразу (Поляна 1 и общее), — грузятся до входа в край. */
const NEAR_KEYS = [
  'prop_tree_autumn_1', 'prop_tree_autumn_2', 'prop_tree_autumn_1_frost', 'prop_tree_autumn_2_frost',
  'prop_tree_dark_1', 'prop_tree_dark_2', 'ch1_spruce_frost', 'ch1_spruce_awake', 'yasna_hut_cutaway', 'prop_yasna_letter', 'prop_mirra_scroll',
  'node_lunar_herb', 'node_lunar_herb_frost', 'node_silver_dew', 'node_glow_mushroom', 'node_amber_resin', 'node_lunar_shard', 'node_rune_dust',
  'enemy_briar_idle', 'enemy_dream_moth_idle', 'guardian_thornmother_idle',
  ...Object.values(CH1_PUZZLE_TEX), 'prop_bramble_burnt', 'prop_frozen_spring', 'world_lantern_lit',
  'prop_chest_closed', 'prop_chest_open', 'world_stash', 'world_stash_empty', 'prop_paper_bird',
  'prop_cocoon_burrow', 'prop_cocoon_burrow_open', 'prop_heart_oak_sleep', 'prop_heart_oak_awake', 'prop_thorn_soot_tracks',
  // значки трав над местами сбора и в наградах
  'icon_res_lunar_herb', 'icon_res_glow_mushroom', 'icon_res_amber_resin', 'icon_res_silver_dew', 'icon_res_rune_dust', 'icon_res_lunar_shard',
  'icon_res_mill_pollen', 'icon_res_night_bloom', 'icon_res_mandrake', 'prop_alien_seal', 'world_lantern_dark',
  'world_ice_wall', 'fam_badger_idle', 'fam_hedgehog_idle', 'fam_snow_ermine_idle', 'npc_mandrake',
  'bg_world_map',   // карта края (второй уровень карты мира, ui/windows27.js)
  // этап 8: пролог — Барсук в терне, Куст-воришка, печать, травы для отвара, печь Тихона и уголёк
  'fam_badger_trapped', 'prop_baker_hearth', 'prop_baker_hearth_lit', 'icon_item_baker_ember', 'icon_det_warmth',
  // этап 9: места каждого дня — тропа Охоты, огород, доска просьб, каравай, сонный тайник
  ...DAILY_ART,
  // этап 11: колодец деревни (дело №4) и склянки дел 2–4 над жителями
  'prop_village_well', 'icon_det_insight', 'icon_det_truth', 'icon_det_cleanse',
];
/** Остальное (поляны 2–4, деревня, мельница) — подкачивается в фоне после входа (объекты ждут свою картинку). */
const FAR_KEYS = [
  'node_mill_pollen', 'node_night_bloom',
  'enemy_stump_idle', 'enemy_sporeling_idle', 'enemy_wisp_idle', 'enemy_mirrorling_idle', 'enemy_golem_idle', 'enemy_flour_ghost_idle',
  'guardian_resin_bear_idle', 'guardian_pond_mistress_idle', 'boss_miller_idle',
  'prop_heart_mushroom_sleep', 'prop_heart_mushroom_awake', 'prop_heart_willow_sleep', 'prop_heart_willow_awake', 'prop_heart_wheel_sleep', 'prop_heart_wheel_awake',
  'prop_amber_fox', 'prop_amber_fox_open', 'prop_owl_reflection', 'prop_owl_reflection_open', 'prop_ice_cage', 'prop_ice_cage_open',
  'prop_spore_cloud', 'prop_spore_cloud_gone', 'prop_star_door', 'prop_star_door_open', 'prop_coven_cellar', 'prop_coven_cellar_open',
  'prop_basket_tracks', 'prop_spore_trail', 'prop_boat_knot', 'prop_night_boat', 'prop_golden_flour', 'prop_torn_sacks', 'prop_miller_ledger',
  'world_house_bakery', 'world_house_bakery_frost', 'world_house_tall', 'world_house_agafya', 'world_house_agafya_frost', 'world_house_savva',
  'world_house_savva_frost', 'world_house_gordey', 'world_house_gordey_frost', 'world_house_frol', 'world_house_hut',
  'npc_agafya', 'npc_savva', 'npc_gordey', 'npc_frol', 'npc_mitya',
  'fam_fox_idle', 'fam_owl_idle', 'fam_raven_idle', 'fam_herb_toad_idle', 'fam_ember_salamander_idle',
];
/** Ключи-двойники: у первой версии свой npc_tikhon (доброволец города), пекарь прототипа грузится под другим ключом. */
const ALIAS = { ch1_npc_tikhon: 'npc_tikhon', ch1_portrait_tikhon: 'portrait_tikhon' };

const packOf = (keys) => Object.fromEntries(keys.filter(has).map((k) => [k, manifest.assets[k].path]));
const aliasPack = () => Object.fromEntries(Object.entries(ALIAS).filter(([, src]) => has(src)).map(([k, src]) => [k, manifest.assets[src].path]));
// этап 8: пекарь Тихон стучит в калитку двора ещё в прологе — его картинка грузится сразу
export const CH1_PACK = { ...packOf(NEAR_KEYS), ...aliasPack() };
export const CH1_FAR_PACK = { ...packOf(FAR_KEYS) };

/** Точка в деревне или во дворе (не на участке): для тестов и наведения. */
export const inKeep = (p) => p.x >= CH1_KEEP.x && p.x < CH1_KEEP.x + CH1_KEEP.w && p.y >= CH1_KEEP.y && p.y <= CH1_KEEP.y + CH1_KEEP.h;
export const CH1_CHAPTER = chapterConfig;
