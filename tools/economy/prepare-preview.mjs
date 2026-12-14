/** Copy the exact isolated Vite bundle and its runtime assets, without main, next or admin. */
import fs from 'node:fs/promises';
import path from 'node:path';
import { WORLD_ASSETS } from '../../src/economy/world.js';
const source=path.resolve('dist-economy');
const dest=path.resolve(process.argv[2]||'dist-economy-preview');
if(source===dest)throw new Error('Choose a separate output directory');
await fs.mkdir(dest,{recursive:true});
await fs.copyFile(path.join(source,'economy.html'),path.join(dest,'index.html'));
const assets=await fs.readdir(path.join(source,'assets'),{withFileTypes:true});
const files=new Set([...assets.filter(e=>e.isFile()).map(e=>'assets/'+e.name),...WORLD_ASSETS,
  'favicon.ico','assets/ui/craft-bag.webp','assets/chapter3/icon_companion_robin.webp','next/audio/home.mp3',
  ...['guild-entry','guild-exile','parchment','portrait-goran','portrait-veda'].map(k=>'assets/economy/ui/'+k+'.webp'),
  'assets/economy/ui/expulsion-witch.gif','assets/economy/ui/expulsion-warlock.gif',
  ...['hearth-broken','hearth-repaired','hearth-lit','pot-old','pot-good','pot-upgrade','cobweb','rubbish','broom','bed','mortar','dryer','cat','cat-play','robin','robin-hurt','bellows','npc-goran','npc-veda'].map(k=>'assets/economy/world/'+k+'.webp'),
  ...['herb_bundle_01','rock_small_01','icon_moon_herb','icon_mushroom','icon_resin','icon_dust','mushroom_blue_01','icon_potion_life','icon_reinforced_resin','icon_potion_mana','icon_coin','icon_sapphire','icon_fire','icon_telekinesis','icon_journal','icon_menu','icon_hand','portrait_goran','portrait_veda'].map(k=>'assets/sprites/'+k+'.webp')]);
for(const filename of files){
 const dst=path.join(dest,filename);
 await fs.mkdir(path.dirname(dst),{recursive:true});
 await fs.copyFile(path.join(source,filename),dst);
}
console.log(`Prepared ${files.size+1} files for an isolated preview at ${dest}`);
