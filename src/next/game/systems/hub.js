/**
 * src/next/game/systems/hub.js — Дом-хаб новой версии (этап 6; дизайн, раздел 6).
 * Методы подмешиваются в GameStateStore (см. GameState.js); `this` — хранилище состояния.
 *
 * Предметы Хижины и двора скрыты под инеем, пока не нужны (config/hub.js HUB_REVEALS). Когда условие выполнено и
 * игрок видит предмет, иней тает — сцена вызывает действие hub_reveal, и предмет остаётся оттаявшим навсегда.
 */
import { HUB_REVEALS, hubHidden } from '../../config/hub.js';

export class HubSystem {
  hubRevealed(id) { return !hubHidden(id, this); }

  /** Иней растаял на глазах у игрока. Повторно — ничего не меняет. */
  revealHub(id) {
    if (!HUB_REVEALS[id]) return { ok: false, reason: 'unknown' };
    if (id === 'well' && !HUB_REVEALS.well.when(this)) return { ok: false, reason: 'order' };
    const hub = (this.data.hub ||= { revealed: {} });
    hub.revealed ||= {};
    if (hub.revealed[id]) return { ok: true, already: true };
    hub.revealed[id] = true;
    this._emit('hub_reveal', { id });
    return { ok: true, id };
  }

  /** Кот уже сказал «дома что-то оттаяло» (один раз на предмет, пока героиня не дома). */
  markHubTold(id) {
    const hub = (this.data.hub ||= { revealed: {} });
    (hub.told ||= {})[id] = true;
    this._emit('hub_told', { id });
    return { ok: true };
  }
}
