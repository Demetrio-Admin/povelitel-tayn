import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
registerHooks({load(url,ctx,next){return url.endsWith('.css')?{format:'module',shortCircuit:true,source:''}:next(url,ctx);}});
const {rubleShopMarkup,rubleDetailMarkup}=await import('../src/economy/rubleShopUI.js');

const offer=(id, fields={})=>({id,title:id,text:'Итог строительства',price:100,available:true,owned:false,...fields});
const list=['bag','knife','floor','roadPack','runeBed','forestPack','waxPack','carrier','clerk','salamander','griffin','dragon',
  'firstBrew','greenCorner','marketStall','warmHome','masterGreenhouse','dockWarehouse','guild','luxuryHome'].map(id=>offer(id));
const btn=(label,action,options={})=>`<button data-action="${action}"${options.disabled?' disabled':''}>${label}</button>`;
const helpers={btn,actions:(...rows)=>rows.join('')};

test('The ruble shop is a single catalogue with exactly three relevant rows and no duplicate sales',()=>{
  const owned=list.map(o=>o.id==='bag'?{...o,owned:true}:o.id==='warmHome'?{...o,available:false,reason:'Сначала почини дом'}:o);
  const html=rubleShopMarkup(owned,{ownedOpen:true});
  assert.equal((html.match(/class="ruble-card is-featured"/g)||[]).length,3);
  assert.equal((html.match(/data-action="ruble-open-/g)||[]).length,17);
  assert.ok(html.indexOf('ruble-open-bag')>html.indexOf('data-owned-scope="shop-rubles" open'));
  assert.match(html,/Сначала почини дом/);
  assert.match(html,/3 за ₽ и 4 за сапфиры/);
  assert.match(html,/списание 0 ₽/);
  assert.doesNotMatch(html,/ruble-open-salamander/);
});

test('A road bundle offers each unordered eligible pair once and no buy now shortcut',()=>{
  const html=rubleDetailMarkup(offer('roadPack',{choices:['bag','floor','knife']}),list,helpers);
  assert.equal((html.match(/data-action="ruble-pair-/g)||[]).length,3);
  assert.match(html,/ruble-pair-bag,floor/);
  assert.doesNotMatch(html,/data-action="ruble-buy"/);
  const one=rubleDetailMarkup(offer('roadPack',{choices:['knife'],available:false,reason:'Остался нож'}),list,helpers);
  assert.doesNotMatch(one,/ruble-pair-/);
  assert.match(one,/data-action="ruble-buy" disabled/);
});

test('Paid offers use real labels and local-test language, distinguish owned and locked',()=>{
  const locked=rubleDetailMarkup(offer('floor',{available:false,reason:'Сначала почини пол <занавес>'}),list,helpers);
  assert.match(locked,/100 ₽/);
  assert.match(locked,/data-ruble-preview="floor"/);
  assert.equal((locked.match(/<canvas/g)||[]).length,2);
  assert.match(locked,/В тестовой игре 0 ₽/);
  assert.match(locked,/&lt;занавес&gt;/);
  assert.match(locked,/data-action="ruble-buy" disabled/);
  const purchased=rubleDetailMarkup(offer('floor',{owned:true}),list,helpers);
  assert.match(purchased,/Уже есть/);
  assert.equal((purchased.match(/<canvas/g)||[]).length,1);
  assert.doesNotMatch(purchased,/ruble-buy/);
});
