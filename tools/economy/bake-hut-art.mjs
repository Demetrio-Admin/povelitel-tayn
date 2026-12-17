/** Bake only layers which the original renderer already draws to pixels.
 * Requires ImageMagick with lossless WebP. From the repo root:
 * node tools/economy/bake-hut-art.mjs
 * CHROMIUM_EXECUTABLE_PATH can select a local Chromium instead of Playwright's.
 */
import fs from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {chromium} from 'playwright';

const origin='https://hut-art.invalid';
const root=process.cwd();
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH});
try{
  const page=await browser.newPage();
  await page.route('**/*',async r=>{
    const url=new URL(r.request().url()), pathname='.'+url.pathname;
    if(url.origin!==origin||path.relative(root,path.resolve(root,pathname)).startsWith('..'))return r.abort();
    if(pathname==='./')return r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8">'});
    await r.fulfill({path:path.resolve(root,pathname.startsWith('./assets/')?'public/'+pathname.slice(2):pathname)});
  });
  await page.goto(origin+'/');
  const rasters=await page.evaluate(async()=>{
    const {createSurfaceArt,roomPlate}=await import('/src/economy/worldArt.js');
    const art=createSurfaceArt(true,'witch');
    await art.load(['interior','floor','bedroom-bed','shelf','candle_group_01','riverside']);
    const room=roomPlate(art.images);
    const boat=document.createElement('canvas');
    boat.width=217;boat.height=122;
    boat.getContext('2d').drawImage(art.images.riverside,162,722,928,521,0,0,217,122);
    return Object.fromEntries([['hut-room',room],['hut-boat',boat]].map(([k,c])=>[k,c.toDataURL('image/png').split(',')[1]]));
  });
  for (const [key,base64] of Object.entries(rasters)){
    const dest=path.join(root,'public/assets/economy/world',key+'.webp');
    const bytes=Buffer.from(base64,'base64');
    const options={input:bytes,encoding:'utf8'};
    const encode=spawnSync('magick',['png:-','-define','webp:lossless=true','-define','webp:method=6','-define','webp:exact=true',dest],options);
    if(encode.status!==0)throw new Error(encode.error||encode.stderr);
    const compare=spawnSync('magick',['compare','-metric','AE','png:-',dest,'null:'],options);
    if(compare.status!==0)throw new Error('Raster changed: '+compare.stderr);
    console.log(path.relative(root,dest),(await fs.stat(dest)).size,'bytes; 0 changed pixels');
  }
}finally{await browser.close();}
