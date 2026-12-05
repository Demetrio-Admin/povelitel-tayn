/**
 * src/v2/scenes/travel.js — переход по миру (этап 5; v3.4 — одна карта главы 1).
 *   hub · village · zone:glade_1_b · glade_N
 * На карте главы 1 переход делает сама карта (MapScene.travel): Хижина и деревня — сразу, проснувшаяся
 * поляна — к фонарю, остальное — пешком по тропе. Из других сцен (бой, вступление) — старт карты в точке.
 */

import { gameState } from '../state/GameState.js';

export function travelTo(scene, loc) {
  if (!loc) return;
  if (typeof scene.travel === 'function') {
    scene.travel(loc);
    return;
  }
  if (loc === 'hub') gameState.setLocation('hub');
  else if (loc === 'village') gameState.setLocation('village');
  scene.scene.start('MapScene', { at: loc });
}
