// Run node tools/economy/build-yard-preview.mjs before this file.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {SAVE_KEY} from '../../src/economy/state.js';

const url=pathToFileURL(resolve('dist-economy-yard/index.html')).href;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROME_PATH});
async function check(width,height){
  const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true});
  page.setDefaultTimeout(16000);
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  page.on('requestfailed',r=>errors.push(r.url().slice(0,120)));
  const oldKeys=[SAVE_KEY,SAVE_KEY+'.trial7',SAVE_KEY+'.trial7.offline.yard'];
  await page.addInitScript(keys=>{
    for(const k of keys)if(!localStorage.getItem(k))localStorage.setItem(k,'unrelated');
  },oldKeys);
  const tap=sel=>page.locator(sel).tap();
  const ready=async label=>{
    await page.locator('#eco-startup').waitFor({state:'hidden'});
    await page.locator('.yard-point',{hasText:label}).waitFor();
  };
  const replay=async(id,label)=>{
    await tap('#yard-restart');
    await Promise.all([page.waitForEvent('domcontentloaded'),tap('#restart-'+id)]);
    await ready(label);
  };
  await page.goto(url);await ready('Коснись капли');
  assert.equal(await page.locator('.yard-spells:visible').count(),0);
  await tap('.yard-point');await tap('[data-charm="telekinesis"]');
  await ready('Осмотри бочку');
  await page.reload();await ready('Осмотри бочку');
  await tap('#yard-restart');await tap('#restart-cancel');await ready('Осмотри бочку');
  await replay('now','Коснись капли');
  await replay('prev','Осмотри бочку');
  await tap('.yard-point');await tap('[data-charm="trial"]');await ready('Поговори с Тихоном');
  await replay('now','Коснись капли');
  await replay('prev','Поговори с Тихоном');
  assert.deepEqual(await page.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),oldKeys),oldKeys.map(()=>'unrelated'));
  assert.deepEqual(errors,[]);
  console.log('Повтор и возврат, локальный файл',width,height,'OK');
  await page.close();
}
try{
  await check(320,568);
  await check(390,844);
}finally{await browser.close();}
