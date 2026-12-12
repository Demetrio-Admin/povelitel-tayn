import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import manifest from '../src/next/config/prototypeArt.js';
import replacements from '../src/next/config/chapterArtOverrides.json' with { type: 'json' };
import { CH1_INTERACTIVES, CH1_ENEMY_SPAWNS, CH1_PACK, CH1_FAR_PACK } from '../src/next/config/chapter1.content.js';
import { REGION_MAP, REGION_PINS, regionProjection } from '../src/next/config/regionMap.js';
const asset = k => manifest.assets[k];
let count=0; const ok=(name,fn)=>{fn();console.log('  ✓ '+name);count++};
ok('All chapter-one replacement files exist, have correct names and are prototype-only',()=>{
 for(const [key,a] of Object.entries(replacements)) {
  assert.equal(asset(key).status,'ready',key); assert.ok(existsSync(new URL('../public/'+a.path,import.meta.url)),key);
  if(!['npc_frol','portrait_frol'].includes(key)) assert.ok(a.path.startsWith('assets/next/chapter-one/'),key);
 }
});
ok('Story props, enemies and villagers actually have their own artwork rather than another character',()=>{
 const distinct = ['npc_agafya','npc_savva','npc_gordey','portrait_agafya','portrait_savva','portrait_gordey','prop_basket_tracks','prop_spore_trail','prop_boat_knot','prop_night_boat','prop_golden_flour','prop_torn_sacks','prop_miller_ledger','prop_yasna_letter','prop_mirra_scroll','guardian_resin_bear_idle','guardian_pond_mistress_idle','enemy_sporeling_idle','enemy_mirrorling_idle','enemy_flour_ghost_idle'];
 const hashes=distinct.map(k=>createHash('sha256').update(readFileSync(new URL('../public/'+asset(k).path,import.meta.url))).digest('hex'));
 assert.equal(new Set(hashes).size,distinct.length);
 for(const key of new Set([...CH1_INTERACTIVES,...CH1_ENEMY_SPAWNS].map(x=>x.texture))) if(!key.startsWith('ch1_')) assert.equal(asset(key)?.status,'ready',key);
});
ok('New hearts, rescue props and villages are loaded by the correct near/far packs',()=>{
 for(const k of ['prop_yasna_letter','prop_mirra_scroll','ch1_spruce_frost','ch1_spruce_awake','yasna_hut_cutaway']) assert.equal(CH1_PACK[k],asset(k).path,k);
 for(const k of ['prop_heart_mushroom_sleep','prop_heart_mushroom_awake','prop_heart_willow_sleep','prop_heart_willow_awake','prop_heart_wheel_sleep','prop_heart_wheel_awake','prop_amber_fox','prop_amber_fox_open','prop_owl_reflection','prop_owl_reflection_open','prop_ice_cage','prop_ice_cage_open','npc_agafya','npc_savva','npc_gordey']) assert.equal(CH1_FAR_PACK[k],asset(k).path,k);
});
ok('All three new boss-region battle backgrounds have their own art',()=>{
 const arts=['bg_combat_mushroom','bg_combat_pond','bg_combat_mill'].map(k=>asset(k));
 assert.equal(new Set(arts.map(a=>a.path)).size,3);for(const a of arts)assert.deepEqual([a.sourceW,a.sourceH],[720,1280]);
});
ok('Map pins are projected from actual heart positions, mill is south, three glades are to the north',()=>{
 const pin=id=>REGION_PINS.find(p=>p.id===id);
 for(const h of CH1_INTERACTIVES.filter(o=>o.kind==='zone_heart')) { const p=pin(h.glade);assert.deepEqual([p.fx,p.fy],Object.values(regionProjection(h.x,h.y))); }
 assert.ok(pin('glade_1').fx<pin('glade_2').fx&&pin('glade_2').fx<pin('glade_3').fx);
 for(const id of ['glade_1','glade_2','glade_3'])assert.ok(pin(id).fy<pin('village').fy);
 assert.ok(pin('glade_4').fy>pin('home').fy);assert.ok(REGION_MAP.roads.some(r=>r.id==='ch1_r_glade_4'));assert.ok(REGION_MAP.waters.some(r=>r.id==='ch1_w_river'));
});
console.log(`\n✓ Unified art: ${count} checks`);
