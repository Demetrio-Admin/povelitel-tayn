/**
 * src/v2/scenes/travel.js — переход между местами мира (этап 5): Хижина, деревня, зоны полян, старые поляны.
 *   hub · village · zone:glade_1_b · glade_N
 */

import { gameState } from '../state/GameState.js';
import { zonesOfGlade } from '../state/systems/zones.js';

export function travelTo(scene, loc) {
  if (!loc) return;
  if (loc === 'hub') {
    gameState.setLocation('hub');
    scene.scene.start('HubScene');
  } else if (loc === 'village') {
    gameState.setLocation('village');
    scene.scene.start('VillageScene');
  } else if (loc.startsWith('zone:')) {
    const zoneId = loc.slice(5);
    scene.scene.start('ZoneScene', { zoneId });
  } else if (zonesOfGlade(loc)) {
    gameState.setLocation(loc);
    scene.scene.start('ZoneScene', { zoneId: zonesOfGlade(loc)[0] });
  } else {
    gameState.setLocation(loc);
    scene.scene.start('GladeScene', { gladeId: loc });
  }
}
