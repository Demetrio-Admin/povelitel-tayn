/**
 * src/v2/state/systems/zones.js — этап 4 «Поляна 1 из трёх зон» (дизайн v3.3, разделы 9.1–9.2 и 13.3).
 * Зоны 1536×2304, сон и пробуждение, места сбора с отрастанием, живые травы, золотые травы, бродячие
 * группы кошмаров (возвращаются через 30 минут), матёрый (раз в час), сундуки, загадки стихий, находки,
 * случайные события. Данные — config/chapter1/zones.json. Методы подмешиваются в GameStateStore.
 */

import zonesConfig from '../../../../config/chapter1/zones.json' with { type: 'json' };
import { calcEnemyStats } from '../../../../engine/combatSim.js';
import { GLADE_REWARDS, isFirstGladeFight } from '../../config/chapterCombat.js';
import { mskDateInfo } from '../time.js';

const H = 3600 * 1000;

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619) >>> 0;
  return h;
}

export const ZONES = zonesConfig;

export function zonesOfGlade(gladeId) {
  return zonesConfig.glades[gladeId] || null;
}

export class ZoneSystem {
  zoneDef(zoneId) {
    return zonesConfig.zones[zoneId] || null;
  }

  zoneState(zoneId) {
    const ws = this.data.worldState;
    ws.zones ||= {};
    return (ws.zones[zoneId] ||= { nodes: {}, groups: {}, chests: {}, puzzles: {}, finds: {}, visits: 0 });
  }

  /** Зона спит, пока поляна не пробуждена ритуалом у Сердца поляны (этап 5; ритуал — после стража). */
  zoneAwake(zoneId) {
    const z = this.zoneDef(zoneId);
    if (!z) return false;
    return (this.data.worldState.awakenedGlades || []).includes(z.glade);
  }

  enterZone(zoneId) {
    const z = this.zoneDef(zoneId);
    if (!z) return { ok: false, reason: 'unknown_zone' };
    const st = this.zoneState(zoneId);
    st.visits += 1;
    this.data.worldState.currentZone = zoneId;
    this.setLocation(z.glade);
    this._emit('zone_enter', { zoneId });
    return { ok: true, visits: st.visits, events: this.zoneEvents(zoneId) };
  }

  /** Место сбора отросло? */
  nodeReady(zoneId, node, now = Date.now()) {
    const at = this.zoneState(zoneId).nodes[node.id];
    return !at || now - at >= (node.respawnHours || 10) * H;
  }

  /** Золотая трава: примерно каждая двадцатая, своя на каждый день (13.3). */
  isGoldenNode(zoneId, nodeId, now = Date.now()) {
    const day = mskDateInfo(now).dateStr;
    return hash(`${zoneId}:${nodeId}:${day}`) % (zonesConfig.respawn.goldenEvery || 20) === 0;
  }

  /** Сколько даёт место сбора сейчас: золото ×2, роса утром ×2, смола по зрелости. */
  nodeYield(zoneId, node, now = Date.now()) {
    let qty = node.qty || 1;
    const golden = this.isGoldenNode(zoneId, node.id, now);
    if (golden) qty *= 2;
    if (node.live === 'dew') {
      const hour = mskDateInfo(now).hour;
      if (hour >= 5 && hour < 11) qty *= 2;
    }
    if (node.live === 'ripen') {
      const at = this.zoneState(zoneId).nodes[node.id];
      const ripe = !at ? 1 : Math.min(1, (now - at) / ((node.respawnHours + 4) * H));
      qty = Math.max(1, Math.round(qty * (1 + ripe)));
    }
    return { qty, golden };
  }

  /** Почему трава пока не берётся (живые травы): null — можно брать. */
  nodeBlocker(zoneId, node) {
    if (node.live === 'ice' && !this.data.unlockedSpells.includes('spell_fire')) return 'need_fire';
    return null;
  }

  harvestZoneNode(zoneId, nodeId, now = Date.now()) {
    const z = this.zoneDef(zoneId);
    const node = z && [...z.nodes, ...z.hidden].find((n) => n.id === nodeId);
    if (!node) return { ok: false, reason: 'unknown_node' };
    if (!this.nodeReady(zoneId, node, now)) return { ok: false, reason: 'not_ready' };
    const blocker = this.nodeBlocker(zoneId, node);
    if (blocker) return { ok: false, reason: blocker };
    const { qty, golden } = this.nodeYield(zoneId, node, now);
    this.addItem(node.herb, qty);
    if (node.coins) this.data.coins += node.coins;
    this.zoneState(zoneId).nodes[nodeId] = now;
    if (golden) (this.data.goldenHerbarium ||= {})[node.herb] = (this.data.goldenHerbarium[node.herb] || 0) + 1;
    this._emit('zone_harvest', { zoneId, nodeId, herb: node.herb, qty, golden });
    return { ok: true, reward: { [node.herb]: qty, ...(node.coins ? { coins: node.coins } : {}) }, golden };
  }

  // --- Кошмары зоны ---

  groupDef(zoneId, groupId) {
    const z = this.zoneDef(zoneId);
    if (!z) return null;
    if (z.veteran?.id === groupId) return z.veteran;
    return z.groups.find((g) => g.id === groupId) || null;
  }

  groupReady(zoneId, groupId, now = Date.now()) {
    const g = this.groupDef(zoneId, groupId);
    if (!g) return false;
    const at = this.zoneState(zoneId).groups[groupId];
    const mins = g.tier === 'veteran' ? zonesConfig.respawn.veteranMinutes : zonesConfig.respawn.groupMinutes;
    return !at || now - at >= mins * 60 * 1000;
  }

  /** Бой с группой зоны: meta для CombatScene (уровень и состав из zones.json). */
  zoneGroupMeta(zoneId, groupId) {
    const g = this.groupDef(zoneId, groupId);
    const z = this.zoneDef(zoneId);
    if (!g || !z) return null;
    return {
      mode: 'glade', gladeId: z.glade, zoneId, groupId,
      enemies: g.enemies, tier: g.tier || 'common', enemyLevel: g.level + (this.depthLevelBonus?.(z.glade) || 0),
      title: g.tier === 'veteran' ? 'Матёрый кошмар' : z.title,
      returnScene: 'MapScene', returnData: {},
    };
  }

  /** Волна группы: первый — матёрый, если группа матёрая. */
  zoneGroupWaves(meta) {
    return [meta.enemies.map((eid, i) => calcEnemyStats(this.cfg, eid, { level: meta.enemyLevel, tier: i === 0 ? meta.tier || 'common' : 'common' }))];
  }

  firstGladeReward(meta) {
    if (!isFirstGladeFight(meta)) return null;
    if (meta.guardId === 'guard_1') return GLADE_REWARDS.guard;
    if (this.depthLevelBonus?.(meta.gladeId)) return null;
    const g = this.groupDef(meta.zoneId, meta.groupId);
    return g ? GLADE_REWARDS[g.tier || 'common'] : null;
  }

  /** До проверки вместимости сумки. Один расчёт для «Сборов» и выдачи. */
  zoneGroupRewards(meta) {
    const g = this.groupDef(meta.zoneId, meta.groupId);
    if (!g) return null;
    const trial = this.firstGladeReward(meta);
    if (trial) return { coins: trial.coins, rune_dust: trial.rune_dust };
    const lvl = g.level || 1;
    const rewards = { coins: 20 + 8 * lvl * g.enemies.length, rune_dust: 1 + Math.floor(lvl / 3) };
    if (g.tier === 'veteran') {
      rewards.coins *= 2;
      rewards.lunar_herb = 3;
      rewards.sapphires = 5;
    }
    // Этап 7: глубина сна множит добычу
    const z = this.zoneDef(meta.zoneId);
    const mult = z ? this.depthLootMult?.(z.glade) || 1 : 1;
    if (mult !== 1) for (const k of Object.keys(rewards)) rewards[k] = Math.round(rewards[k] * mult);
    return rewards;
  }

  /** Победа над группой зоны: добыча и время возвращения. Поляну не пробуждает. */
  resolveZoneGroup(meta, now = Date.now()) {
    const rewards = this.zoneGroupRewards(meta);
    if (!rewards) return {};
    this.zoneState(meta.zoneId).groups[meta.groupId] = now;
    for (const [k, v] of Object.entries(rewards)) {
      if (k === 'coins') this.data.coins += v;
      else if (k === 'sapphires') this.data.sapphires += v;
      else this.addItem(k, v);
    }
    return rewards;
  }

  // --- Сундуки, загадки, находки ---

  puzzleSolvable(p) {
    if (p.requires?.spell) return this.data.unlockedSpells.includes(p.requires.spell);
    if (p.requires?.familiar) return !!this.data.units[p.requires.familiar]?.unlocked;
    if (p.requires?.anyFamiliar) return p.requires.anyFamiliar.some((id) => this.data.units[id]?.unlocked);
    if (p.requires?.item) return this.itemQty(p.requires.item) > 0;
    return true;
  }

  /**
   * Замок на тропе (v3.4, 9.6): чем открыть, кто из фамильяров «прибегает» и строка кота у закрытого замка.
   * Умение работает у любого открытого фамильяра, даже если его нет в отряде.
   */
  lockInfo(p) {
    const req = p.requires || {};
    const ids = req.spell ? [req.spell] : req.item ? [req.item] : req.familiar ? [req.familiar] : req.anyFamiliar || [];
    const src = zonesConfig.lockSources || {};
    const powers = ids.map((id) => ({ id, name: src[id]?.name || id, fem: !!src[id]?.fem, icon: src[id]?.icon || (id.startsWith('fam_') ? `${id}_icon` : 'prop_coven_cellar'), where: src[id]?.where || '' }));
    const open = this.puzzleSolvable(p);
    const helper = ids.find((id) => id.startsWith('fam_') && this.data.units[id]?.unlocked) || null;
    const names = powers.map((x) => x.name).join(' или ');
    const where = powers.map((x) => x.where).filter(Boolean).join('. ');
    return { open, powers, helper, line: open ? '' : `Тут ${powers[0]?.fem ? 'нужна' : 'нужен'} ${names}. ${where}.` };
  }

  /**
   * Счётчик находок поляны для карты края (v3.4, 9.7): «Найдено 9 из 14». Считаются сундуки и тайники,
   * находки, замки и тайник с возвратом. closed — силы, которых пока нет: значки на карте.
   */
  gladeFinds(gladeId) {
    let found = 0;
    let total = 0;
    const closed = new Map();
    for (const zid of zonesConfig.glades[gladeId] || []) {
      const z = ZONES.zones[zid];
      const st = this.zoneState(zid);
      for (const c of z.chests) { total++; if (st.chests[c.id]) found++; }
      for (const f of z.finds) { total++; if (st.finds[f.id]) found++; }
      for (const p of z.puzzles) {
        total++;
        if (st.puzzles[p.id]) { found++; continue; }
        const info = this.lockInfo(p);
        if (!info.open) for (const pw of info.powers.slice(0, 1)) closed.set(pw.id, pw);
      }
      if (z.barrier) {
        total++;
        if (this.data.worldState.openedSecrets?.[gladeId]) found++;
        else {
          const info = this.lockInfo({ requires: z.barrier.requires || { spell: 'spell_ice' } });
          if (!info.open) closed.set(info.powers[0].id, info.powers[0]);
        }
      }
    }
    return { found, total, closed: [...closed.values()] };
  }

  solveZonePuzzle(zoneId, puzzleId) {
    const p = this.zoneDef(zoneId)?.puzzles.find((x) => x.id === puzzleId);
    if (!p) return { ok: false, reason: 'unknown' };
    const st = this.zoneState(zoneId);
    if (st.puzzles[puzzleId]) return { ok: false, reason: 'done' };
    if (!this.puzzleSolvable(p)) return { ok: false, reason: 'requires', requires: p.requires };
    st.puzzles[puzzleId] = true;
    this._emit('zone_puzzle', { zoneId, puzzleId });
    return { ok: true, opens: p.opens };
  }

  _grant(reward) {
    for (const [k, v] of Object.entries(reward || {})) {
      if (k === 'coins') this.data.coins += v;
      else if (k === 'sapphires') this.data.sapphires += v;
      else this.addItem(k, v);
    }
  }

  openZoneChest(zoneId, chestId) {
    const c = this.zoneDef(zoneId)?.chests.find((x) => x.id === chestId);
    if (!c) return { ok: false, reason: 'unknown' };
    const st = this.zoneState(zoneId);
    if (st.chests[chestId]) return { ok: false, reason: 'opened' };
    if (c.lockedBy && !st.puzzles[c.lockedBy]) return { ok: false, reason: 'locked' };
    st.chests[chestId] = true;
    this._grant(c.reward);
    this._emit('zone_chest', { zoneId, chestId });
    return { ok: true, reward: c.reward };
  }

  collectZoneFind(zoneId, findId) {
    const f = this.zoneDef(zoneId)?.finds.find((x) => x.id === findId);
    if (!f) return { ok: false, reason: 'unknown' };
    const st = this.zoneState(zoneId);
    if (st.finds[findId]) return { ok: false, reason: 'taken' };
    if (f.lockedBy && !st.puzzles[f.lockedBy]) return { ok: false, reason: 'locked' };
    st.finds[findId] = true;
    this._grant(f.reward);
    this._emit('zone_find', { zoneId, findId });
    return { ok: true, reward: f.reward };
  }

  /** Случайные события визита (0–2): мандрагора-бегунья, золотая трава, заблудший фамильяр. */
  zoneEvents(zoneId) {
    const st = this.zoneState(zoneId);
    const E = zonesConfig.events;
    const out = [];
    for (let i = 0; i < E.maxPerVisit; i++) {
      const h = hash(`${zoneId}:${st.visits}:${i}:${this.data.userId || ''}`);
      if (h % 100 >= E.chancePct) continue;
      const kind = E.pool[(h >>> 8) % E.pool.length];
      if (!out.some((e) => e.kind === kind)) out.push({ kind, id: `${zoneId}_ev_${st.visits}_${i}`, seed: h });
    }
    return out;
  }

  claimZoneEvent(zoneId, ev) {
    const st = this.zoneState(zoneId);
    st.eventsTaken ||= {};
    if (st.eventsTaken[ev.id]) return { ok: false, reason: 'taken' };
    st.eventsTaken[ev.id] = true;
    let reward;
    if (ev.kind === 'mandrake') reward = { mandrake_root: 1, coins: 30 };
    else if (ev.kind === 'golden_herb') reward = { lunar_herb: 6 };
    else {
      const pool = this.cfg.familiars.order.filter((id) => this.data.units[id]?.unlocked);
      const fid = pool.length ? pool[ev.seed % pool.length] : 'fam_badger';
      this.addFamiliarShards(fid, 3);
      reward = { [`${fid}_shards`]: 3 };
      this._emit('zone_event', { zoneId, ev, reward });
      return { ok: true, reward };
    }
    this._grant(reward);
    this._emit('zone_event', { zoneId, ev, reward });
    return { ok: true, reward };
  }

  /** Сводка зоны для теста нормы наполнения 9.2. */
  zoneFill(zoneId) {
    const z = this.zoneDef(zoneId);
    return {
      nodes: z.nodes.length, hidden: z.hidden.length, groups: z.groups.length, veteran: z.veteran ? 1 : 0,
      chests: z.chests.length, puzzles: z.puzzles.length, finds: z.finds.length, story: z.story ? 1 : 0,
    };
  }
}
