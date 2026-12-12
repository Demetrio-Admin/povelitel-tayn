// A map of the real explorable region, not the pre-merge prototype illustration.
// Coordinates are taken from the same world data as movement and collisions.
import { CH1_RECT, CH1_AREAS, CH1_KEEP, CH1_VILLAGE, chapter1MapData } from './chapter1.plan.js';
import { CH1_INTERACTIVES, gladeTitle } from './chapter1.content.js';

export const MAP_MARGIN = 0.075;
export const regionProjection = (x, y) => ({
  fx: MAP_MARGIN + x / CH1_RECT.w * (1 - 2 * MAP_MARGIN),
  fy: MAP_MARGIN + y / CH1_RECT.h * (1 - 2 * MAP_MARGIN),
});
const GLADE_ART = { glade_1: 'prop_heart_oak', glade_2: 'prop_heart_mushroom', glade_3: 'prop_heart_willow', glade_4: 'prop_heart_wheel' };
const SHORT = {glade_1: 'Светлячковая\nопушка', glade_2: 'Грибная\nтропа', glade_3: 'Зеркальный\nпруд', glade_4: 'Старая\nмельница'};
export const REGION_PINS = [
  { id: 'home', name: 'Хижина', icon: 'map_marker_forest', ...regionProjection(900, 5080) },
  { id: 'village', name: 'Светлый Брод', icon: 'world_house_bakery', alt: 'map_marker_city', ...regionProjection(2670, 4780) },
  ...Object.entries(GLADE_ART).map(([id, icon]) => {
    const heart = CH1_INTERACTIVES.find(o => o.kind === 'zone_heart' && o.glade === id);
    return { id, name: gladeTitle(id), short: SHORT[id], icon, ...regionProjection(heart.x, heart.y) };
  }),
];
export const REGION_MAP = {
  areas: [...Object.values(CH1_AREAS), { ...CH1_KEEP, glade: 'home' }, { ...CH1_VILLAGE, glade: 'village' }],
  // The legacy yard's path is outside chapter1MapData, but links to the same gates.
  roads: [...chapter1MapData().roads, { id: 'home-yard', pts: [[900,5080],[900,4640],[1100,4520],[1625,4585]] }, { id: 'home-gate', pts: [[900,4640],[600,4500],[400,4140]] }],
  waters: chapter1MapData().waters,
};
