/** Copy the exact isolated Vite bundle and its runtime assets, without main, next or admin. */
import fs from 'node:fs/promises';
import path from 'node:path';
import { WORLD_ASSETS } from '../../src/economy/world.js';
import {PORTRAIT_ASSETS} from '../../src/economy/portraits.js';
// node tools/economy/prepare-preview.mjs [dest] [source]
const source=path.resolve(process.argv[3]||'dist-economy');
const dest=path.resolve(process.argv[2]||'dist-economy-preview');
if(source===dest)throw new Error('Choose a separate output directory');
await fs.mkdir(dest,{recursive:true});
await fs.copyFile(path.join(source,'economy.html'),path.join(dest,'index.html'));
// The boot screen is a plain deferred script and style outside the bundle.
for(const name of ['eco-startup-v4.js','eco-startup-v4.css'])
  await fs.copyFile(path.join(source,name),path.join(dest,name));
// Backward-compatible direct link into the one maintained test profile.
await fs.writeFile(path.join(dest,'trial7.html'), '<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=./?journey=trial7"><title>Колдовство · Тестовая игра</title></head><body><a href="./?journey=trial7">Открыть тестовую игру</a></body></html>');
const assets=await fs.readdir(path.join(source,'assets'),{withFileTypes:true});
const uiArt=await fs.readdir(path.join(source,'assets/economy/ui'),{withFileTypes:true});
const files=new Set([...assets.filter(e=>e.isFile()).map(e=>'assets/'+e.name),...WORLD_ASSETS,...PORTRAIT_ASSETS,
  ...['sleep','awake','moon','star','spiral','socket','cold','lit','fox','fox-walk','fox-step','fox-sit'].map(k=>'assets/economy/world/spring/'+k+'.webp'),
  'favicon.ico','assets/ui/craft-bag.webp','assets/chapter3/icon_companion_robin.webp','next/audio/home.mp3',
  'assets/v2/icons/icon_res_night_bloom.webp','assets/v2/ui/ui_tab_hero.webp','assets/v2/ui/ui_tab_tasks.webp','assets/v2/ui/ui_tab_settings.webp','assets/v2/ui/ui_icon_grimoire.webp',
  'assets/v2/ui/ui_icon_map.webp','assets/v2/ui/ui_icon_crown.webp','assets/v2/ui/ui_icon_squad.webp','assets/sprites/icon_chat.webp',
  ...uiArt.filter(e=>e.isFile()&&e.name.endsWith('.webp')).map(e=>'assets/economy/ui/'+e.name),
  ...['hearth-broken','hearth-repaired','hearth-lit','pot-old','pot-good','pot-upgrade','cobweb','rubbish','broom','bed','mortar','dryer','cat','cat-play','robin','robin-hurt','bellows','npc-goran','npc-veda'].map(k=>'assets/economy/world/'+k+'.webp'),
  ...['herb_bundle_01','rock_small_01','rune_sigil_01','icon_moon_herb','icon_mushroom','icon_resin','icon_dust','mushroom_blue_01','icon_potion_life','icon_reinforced_resin','icon_potion_mana','icon_coin','icon_sapphire','icon_fire','icon_telekinesis','icon_journal','icon_menu','icon_hand','portrait_goran','portrait_veda',
    'icon_potion_warm','icon_potion_guard','icon_potion_brittle','icon_frost_herb','icon_amulet_lunar','icon_amulet_focus','icon_amulet_forest','icon_amulet_frost','icon_astral_lens','icon_gather','icon_alchemy','icon_heart','icon_seal','icon_bundle','icon_city','icon_bank','icon_wick','icon_ember','icon_compound','icon_map','icon_drop','icon_potion_stable','life_leaf'].map(k=>'assets/sprites/'+k+'.webp')]);
// New areas are lazily decoded by the game. Include the bounded, separately
// optimized expansion asset directory in the same private build.
async function addExpansionAssets(dir) {
  let children;
  try { children=await fs.readdir(path.join(source,dir),{withFileTypes:true}); }
  catch(e) { if(e.code==='ENOENT') return; throw e; }
  for(const entry of children){
    const rel=dir+'/'+entry.name;
    if(entry.isDirectory())await addExpansionAssets(rel);
    else if(entry.isFile() && /\.(webp|png|jpg|jpeg|mp3|ogg)$/i.test(entry.name))files.add(rel);
  }
}
await addExpansionAssets('assets/economy/expansion');
await addExpansionAssets('assets/economy/late');
await addExpansionAssets('assets/economy/audio');
await addExpansionAssets('assets/economy/wilds');
await addExpansionAssets('assets/economy/home');
for(const filename of files){
 const dst=path.join(dest,filename);
 await fs.mkdir(path.dirname(dst),{recursive:true});
 await fs.copyFile(path.join(source,filename),dst);
}
console.log(`Prepared ${files.size+4} files for an isolated preview at ${dest}`);
