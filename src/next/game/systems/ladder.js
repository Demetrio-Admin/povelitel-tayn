/**
 * src/next/game/systems/ladder.js — лестница открытий после Поляны 1 (новая версия, этап 9; дизайн, раздел 10.3).
 *
 * data.ladder: { seen: { [id]: true } — строка открытия сказана, first: { [id]: true } — первое действие сделано,
 * legacy — прошедшим главу 1 в старом лесу открыто всё }. Ступень открыта, когда прошлая объявлена и случилось её
 * событие сюжета (config/ladder.js, поле after): ступени идут вперемешку с делами главы, сюжет их не ждёт. Объявленная
 * ступень остаётся открытой навсегда (старые сохранения с прежним порядком ничего не теряют). Первое действие ступени ставят методы
 * ежедневных занятий (daily.js), сил (powers.js) и роста (growth.js: этаж Башни, глубина II). Этап 10: после седьмой
 * ступени — свободное плавание (ladderComplete); открытия роста (Разломы, Оранжерея) объявляются так же, по одному.
 * Методы подмешиваются в GameStateStore; `this` — хранилище.
 */

import { LADDER, LADDER_IDS, GARDEN_STARTER_SEED, GROWTH_OPENS, GROWTH_OPEN_IDS } from '../../config/ladder.js';

/** Дела главы 1 по номерам (1 — дело пекаря). */
const LADDER_CASES = ['case_hearth_ember', 'case_invisible_thief', 'case_lying_miller_hand', 'case_poisoned_well'];

export class LadderSystem {
  get ladder() {
    const d = this.data;
    d.ladder ||= { seen: {}, first: {}, legacy: false };
    d.ladder.seen ||= {};
    d.ladder.first ||= {};
    return d.ladder;
  }

  /** Первое действие ступени сделано (у «Сил» — Огонь не ниже 2-го уровня). */
  ladderDone(id) {
    if (id === 'powers') return this.powerLevel('fire') >= 2 || !!this.ladder.first.powers;
    if (id === 'tower') return (this.data.maxTowerFloor || 0) >= 1 || !!this.ladder.first.tower;
    if (id === 'depth') return !!this.ladder.first.depth || Object.values(this.data.growth?.depth || {}).some((d) => d.current >= 2);
    return !!this.ladder.first[id];
  }

  /** Вся лестница пройдена (или открыта прошедшим главу 1 в старом лесу): свободное плавание. */
  get ladderComplete() {
    return this.ladder.legacy || (this.ladderOpen('depth') && this.ladderDone('depth'));
  }

  /** Ступень открыта: прошлая объявлена и случилось событие ступени (after). Открытия роста — по своим условиям. */
  ladderOpen(id) {
    if (id === 'rift') return this.riftOpen;
    if (id === 'greenhouse') return this.greenhouseOpen;
    if (this.ladder.legacy) return true;
    const i = LADDER_IDS.indexOf(id);
    if (i < 0) return false;
    if (this.ladder.seen[id]) return true;
    if (i > 0 && !this.ladder.seen[LADDER_IDS[i - 1]]) return false;
    return this._ladderGate(LADDER[i].after);
  }

  /** Событие сюжета ступени: дело закрыто, дело взято у жителя или первое действие другой ступени сделано. */
  _ladderGate(after) {
    if (!after) return true;
    if (after.case) return (this.data.casesCompleted || []).includes(after.case);
    if (after.caseOpen) return this.storyFlag(`case_${after.caseOpen}_opened`) || this._laterCaseStarted(after.caseOpen);
    if (after.done) return this.ladderDone(after.done);
    return false;
  }

  /** Дело с этим номером или позже уже взято либо закрыто (флаг открытия мог не стоять у старых сохранений). */
  _laterCaseStarted(no) {
    const done = this.data.casesCompleted || [];
    return LADDER_CASES.slice(no - 1).some((id, k) => done.includes(id) || this.storyFlag(`case_${no + k}_opened`));
  }

  /** Есть ли открытая, но ещё не сделанная ступень (журнал: «Рост и дела дня»). */
  get ladderCurrent() {
    return this.ladderRungs.find((r) => r.open && !r.done) || null;
  }

  /** Ступени для журнала и режиссёра. */
  get ladderRungs() {
    return LADDER.map((r) => ({ ...r, open: this.ladderOpen(r.id), done: this.ladderDone(r.id), seen: !!this.ladder.seen[r.id] }));
  }

  /** Открытая, но ещё не объявленная ступень или открытие роста (их строку скажет режиссёр). */
  get ladderFresh() {
    return this.ladderRungs.find((r) => r.open && !r.seen)
      || GROWTH_OPENS.find((r) => !this.ladder.seen[r.id] && this.ladderOpen(r.id)) || null;
  }

  /** Строка открытия сказана; огород — Спорик находит первое семя. */
  markLadderSeen(id) {
    if (!LADDER_IDS.includes(id) && !GROWTH_OPEN_IDS.includes(id)) return { ok: false, reason: 'unknown' };
    if (!this.ladderOpen(id)) return { ok: false, reason: 'locked' };
    if (this.ladder.seen[id]) return { ok: false, reason: 'already' };
    this.ladder.seen[id] = true;
    if (id === 'garden') this._learnSeed(GARDEN_STARTER_SEED);
    if (id === 'greenhouse') this._giftGreenhouseSeed();   // этап 10: Агафья приносит первое семя
    this._emit('ladder_seen', { id });
    return { ok: true };
  }

  /** Первое действие ступени (зовут daily.js и powers.js). Возвращает true, если это было первое. */
  _ladderFirst(id) {
    if (this.ladder.first[id]) return false;
    this.ladder.first[id] = true;
    return true;
  }

  /** Первое действие ступени ещё даром (первая охота, первая покупка у Фрола). */
  ladderFree(id) {
    return this.ladderOpen(id) && !this.ladder.first[id];
  }

  /** Прошедшим главу 1 в старом лесу (мир знает событие) лестница не нужна — открыто всё. */
  openLadderLegacy() {
    if (this.ladder.legacy) return { ok: false, reason: 'already' };
    this.ladder.legacy = true;
    for (const id of LADDER_IDS) this.ladder.seen[id] = true;
    this._emit('ladder_seen', { id: 'legacy' });
    return { ok: true };
  }
}
