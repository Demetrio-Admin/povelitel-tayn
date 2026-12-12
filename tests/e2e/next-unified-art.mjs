/** Visual regression of chapter art, the real geography map and each distinct boss arena. */
import assert from 'node:assert/strict';
import { withNextBrowser, skipPrologue } from './next-harness.mjs';
const T=60000;
await withNextBrowser(async ({page,open,shot})=>{
 await open('?reset&skipmenu','ExplorationScene',T); await skipPrologue(page);
 await page.waitForFunction(()=>{const s=window.__game.scene.getScene('ExplorationScene');return !s.lazyObjects.length&&!s.lazyEnemies.length&&!s.lazyProps.length;},null,{timeout:T});
 const art=await page.evaluate(()=>{const s=window.__game.scene.getScene('ExplorationScene');return {hut:s.children.list.some(x=>x.texture?.key==='yasna_hut_cutaway'),spruces:s.children.list.filter(x=>x.texture?.key==='ch1_spruce_awake').length,ice:s.children.list.filter(x=>x.texture?.key==='ch1_spruce_frost').length,villagers:['ch1_agafya','ch1_savva','ch1_gordey'].map(id=>s.objects.find(x=>x.id===id)?.sprite?.texture.key),hearts:['g1b_heart','g2b_amber','g3b_reflection','g4b_cage'].map(id=>s.objects.find(x=>x.id===id)?.sprite?.texture.key)};});
 assert.ok(art.hut&&art.spruces>0&&art.ice>0,JSON.stringify(art));assert.deepEqual(art.villagers,['npc_agafya','npc_savva','npc_gordey']); assert.deepEqual(art.hearts,['prop_heart_oak_sleep','prop_amber_fox','prop_owl_reflection','prop_ice_cage']);
 const go=async(x,y)=>{await page.evaluate(([x,y])=>{const s=window.__game.scene.getScene('ExplorationScene');s.combatBlockedUntil=1e12;s.player.stop();s.player.setPosition(x,y);s.cameras.main.centerOn(x,y-s.followOffsetY);},[x,y]);await page.waitForTimeout(500);};
 await go(895,5130);await shot('unified-hut');
 await go(2220,4700);await shot('unified-village');
 await page.evaluate(()=>{const u=window.__game.scene.getScene('UIScene');u.openRegion({});});await page.waitForTimeout(600);
 assert.equal(await page.evaluate(()=>(()=>{const u=window.__game.scene.getScene('UIScene'); const has=c=>c?.name==='region-geography'||(c?.list||[]).some(has);return has(u.modal?.container);})()),true,'rendered map');
 await shot('unified-region-map');await page.evaluate(()=>{const u=window.__game.scene.getScene('UIScene');u.closeModal();});
 for(const [glade,guard,bg] of [['glade_2','guard_2','bg_combat_mushroom'],['glade_3','guard_3','bg_combat_pond'],['glade_4','guard_4','bg_combat_mill']]){
  await page.evaluate(([glade,guard])=>{const s=window.__game.scene.getScene('ExplorationScene'),g=window.__witch.game;g.data.heroLevel=25;g.data.coins=10000;s.combatBlockedUntil=0;s.startCombat(s.enemies.find(x=>x.id===guard));},[glade,guard]);
  const ui=page.locator('#v2-ui');await ui.locator('[data-act=prep-go]').waitFor({timeout:T});await ui.locator('[data-act=prep-go]').click();await page.waitForFunction(()=>{const s=window.__game.scene.getScene('CombatScene');return s?.engine&&!s.paused;},null,{timeout:T});
  const actual=await page.evaluate(()=>window.__game.scene.getScene('CombatScene').children.list.find(x=>/^bg_combat/.test(x.texture?.key))?.texture.key);assert.equal(actual,bg,guard);await shot('unified-arena-'+glade);
  await page.evaluate(()=>window.__game.scene.getScene('CombatScene')._leave('retreat')); await page.waitForFunction(()=>window.__game.scene.isActive('ExplorationScene'),null,{timeout:T}); await page.waitForTimeout(450);
 }
 console.log('  ✓ New hut, frost sprites, village identities and rescue objects; true region map and three arenas.');
}, {viewport:{width:390,height:844}});
