import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {test} from 'node:test';
import {loadState,reduce} from '../src/economy/state.js';
import {forestView,regionView,swampView} from '../src/economy/regionalEconomy.js';

// Use the browser controller and its action markup in isolation. The actual
// DOM, camera, approaches and taps are tested separately in Playwright.
registerHooks({load(url,ctx,next){return url.endsWith('.css')?{format:'module',shortCircuit:true,source:''}:next(url,ctx);}});
const {createRegionalUI,atlasRoute}=await import('../src/economy/regionalUI.js');
const {SCENES,waypoint}=await import('../src/economy/expansionUI.js');
const {eventAttrs}=await import('../src/economy/lateUI.js');
const diary=readFileSync(new URL('./fixtures/economy-estate-6a6898e.json',import.meta.url),'utf8');
const start=JSON.parse(diary).now;
globalThis.document={querySelector:()=>null};

function harness(){
  let state=loadState({getItem:()=>diary},start),html='',p=null,data=null,near=[],clearing=false,spell=null,marked=null,casts=0;
  const fire=a=>{
    const r=reduce(state,a);
    assert.ok(r.ok,JSON.stringify(a)+' · '+r.message);
    state=r.state;
    return r.message;
  };
  const close=()=>{p=null;data=null;html='';};
  const ui=createRegionalUI({
    read:()=>state,modal:{querySelector:()=>({scrollTop:0})},close,
    img:file=>'<img src="'+file+'" alt="">',
    btn:(label,action,o={})=>'<button data-action="'+action+'" '+(o.event?eventAttrs(o.event):'')+
      (o.disabled?' disabled':'')+'>'+label+'</button>',
    sheet:(kind,_title,_sub,body,options={})=>{p=kind;data=options.data;html=body;},
    dispatch:(a,{keep,receipt}={})=>{const msg=fire(a);casts++;receipt?.(msg);if(!keep)close();return true;},
    world:()=>({regionalReach:id=>near.includes(id),inForestClearing:()=>clearing,inSwampOutpost:()=>clearing}),
    suggestPlace:id=>{marked=id;return true;},toast:()=>{},
    activeMagic:()=>spell,clearMagic:()=>{spell=null;},
  });
  const click=key=>assert.ok(ui.action(key,p,data),key);
  const open=(id,spots=[id])=>{near=spots;assert.ok(ui.encounter(id),id);};
  const perform=(type,args={})=>{
    const target=[...html.matchAll(/<button[^>]+>/g)].map(m=>m[0])
      .find(t=>t.includes('data-event="REGION_'+type+'"')&&Object.entries(args).every(([k,v])=>t.includes('data-'+k+'="'+v+'"')));
    assert.ok(target,JSON.stringify([type,args]));
    assert.doesNotMatch(target,/sdisabled(?:s|>)/);
    click(target.match(/data-action="([^"]+)"/)[1]);
  };
  const walk=(id,target)=>{
    fire({type:'EXP_WALK',id,target});
    clearing=false;near=[];close();
  };
  return {
    ui,click,open,perform,walk,fire,close,
    setReach:(...ids)=>{near=ids;},inClearing:v=>{clearing=v;},selectSpell:id=>{spell=id;},
    get state(){return state;},get html(){return html;},get panel(){return p;},get data(){return data;},
    get mark(){return marked;},get spell(){return spell;},get casts(){return casts;},
  };
}
const forest = h=>forestView(h.state);
const ready = ()=>{const h=harness();h.walk('village','forest');h.inClearing(true);return h;};
const swamp = h=>swampView(h.state);
const atSwamp = ()=>{const h=ready();h.walk('forest','swamp');return h;};
function atSkyMinute(h,minute) {
  const epoch=h.state.history.find(a=>a.type==='EXPANSION_START').now,day=24*60_000;
  let now=epoch+minute*60_000+Math.floor((h.state.now-epoch)/day)*day;
  if(now<h.state.now)now+=day;
  h.fire({type:'TICK',now,active:false});
}

test('Map follows the real nine-location exits; the forest marker goes via the clearing',()=>{
  const ids=['village',...Object.keys(SCENES)];
  for(const a of ids)for(const b of ids){
    const path=atlasRoute(a,b);
    assert.deepEqual([path[0],path.at(-1),new Set(path).size],[a,b,path.length]);
    if(a!==b)assert.equal(waypoint(a==='village'?null:a,b).place,SCENES[path[1]]?.place||'Деревня');
  }
  const h=harness(),diary=h.state.history;
  h.click('atlas');
  h.click('atlas-forest');
  assert.match(h.html,/Лесное хозяйство/);
  assert.doesNotMatch(h.html,/data-event="REGION_/);
  h.click('atlas-mark');
  assert.equal(h.mark,'forest-gate');
  assert.equal(h.state.history,diary);
  h.walk('village','forest');
  h.click('atlas-forest');
  assert.match(h.html,/atlas-mark-forest-clearing/);
  assert.doesNotMatch(h.html,/atlas-mark-forest-house/);
  h.click('atlas-mark-forest-clearing');
  assert.equal(h.mark,'forest-clearing');
  h.inClearing(true);
  h.click('atlas-forest');
  assert.match(h.html,/atlas-mark-forest-house/);
  h.click('atlas-mark-forest-house');
  assert.equal(h.mark,'forest-house');
  assert.equal(h.casts,0);
});

test('Local building and cabin tabs never authorize other regions or remote purchase',()=>{
  const h=ready(),cash=h.state.coins;
  assert.equal(h.ui.encounter('forest-house'),false);
  h.open('forest-house');
  assert.match(h.html,/data-region="forest"/);
  h.click('region-use-REGION_BUY-stall-forest');
  h.click('region-use-REGION_BUY-house');
  assert.equal(h.state.coins,cash);
  h.perform('BUY',{target:'forest',id:'house'});
  assert.equal(h.panel,null);
  assert.equal(h.state.coins,cash-120);
  assert.equal(forest(h).capacity,12);
  assert.equal(regionView(h.state).owned.house,undefined);

  h.open('forest-brew',['forest-house','forest-brew','forest-stock']);
  h.click('region-tab-stock');
  h.perform('DEPOSIT',{target:'forest',item:'resin',choice:'one'});
  assert.equal(forest(h).stock.resin,1);
  h.click('region-tab-house');
  assert.match(h.html,/data-owned-scope="forest-house"/);
  assert.match(h.html,/Кладовая: 12 → 16/);
  const after=h.state;
  h.setReach('forest-plot');
  h.click('region-use-REGION_BUY-rack-forest');
  assert.equal(h.panel,null);
  assert.equal(h.state,after);
});

test('Each forest spell is tied to its fixture; inspecting a false seed trail changes nothing',()=>{
  const h=ready(),wallet=h.state.coins;
  h.open('forest-irrigation');
  h.perform('EVENT',{target:'forest',id:'irrigation',choice:'look'});
  h.selectSpell('life');
  h.setReach('forest-irrigation');
  assert.equal(h.ui.encounter('forest-roots'),false);
  assert.equal(forest(h).irrigation,'seen');
  h.open('forest-roots');
  assert.equal(forest(h).irrigation,'roots');
  assert.equal(h.spell,null);
  h.open('forest-lever');
  h.perform('EVENT',{target:'forest',id:'irrigation',choice:'lever'});
  assert.equal(forest(h).irrigation,'lifted');
  h.open('forest-irrigation');
  h.perform('EVENT',{target:'forest',id:'irrigation',choice:'public'});
  assert.equal(forest(h).irrigation,'public');
  assert.equal(h.state.coins,wallet);

  h.open('forest-seeds');
  h.perform('EVENT',{target:'forest',id:'seeds',choice:'look'});
  h.open('forest-seed-heather');
  assert.doesNotMatch(h.html,/data-event="REGION_/);
  assert.equal(forest(h).seeds,'seen');
  h.open('forest-seed-bell');
  h.perform('EVENT',{target:'forest',id:'seeds',choice:'bell'});
  h.selectSpell('life');
  h.open('forest-seed-bell');
  assert.equal(forest(h).seeds,'restored');
  h.open('forest-seed-bell');
  h.perform('EVENT',{target:'forest',id:'seeds',choice:'leave'});
  assert.equal(forest(h).seeds,'leave');
  assert.equal(h.state.coins,wallet);
});

test('One explicit sapphire confirmation, one purchased upgrade, no stacked counterpart',()=>{
  const h=ready();
  h.walk('forest','village');
  h.fire({type:'ECON_TRIAL_GIFT',id:'estate'});
  h.walk('village','forest');
  h.open('forest-house');
  h.perform('BUY',{target:'forest',id:'house'});
  h.open('forest-house');
  const gems=h.state.sapphires;
  h.click('region-use-REGION_BUY-gemhearth-forest');
  assert.equal(h.state.sapphires,gems);
  h.click('region-confirm-gemhearth');
  assert.match(h.html,/Сапфиры: /);
  h.perform('BUY',{target:'forest',id:'gemhearth'});
  assert.equal(h.state.sapphires,gems-190);
  h.open('forest-house');
  assert.match(h.html,/data-region-project="gemhearth"/);
  assert.doesNotMatch(h.html,/data-region-project="hearth"/);
  assert.ok(h.ui.premium().some(o=>o.region==='forest'&&o.id==='gemhearth'&&o.owned));
});

test('Swamp map points to the existing forest passage, then the lower bank and local board only',()=>{
  const h=harness(),history=h.state.history;
  h.click('atlas-swamp');
  assert.match(h.html,/Деревня · Лес · Болота/);
  assert.doesNotMatch(h.html,/data-event="REGION_/);
  h.click('atlas-mark');
  assert.equal(h.mark,'forest-gate');
  assert.equal(h.state.history,history);
  h.walk('village','forest');
  h.click('atlas-swamp');
  h.click('atlas-mark');
  assert.equal(h.mark,'passage-swamp');
  h.walk('forest','swamp');
  h.click('atlas-swamp');
  assert.match(h.html,/atlas-mark-swamp-outpost/);
  assert.doesNotMatch(h.html,/atlas-mark-swamp-house/);
  h.click('atlas-mark-swamp-outpost');
  assert.equal(h.mark,'swamp-outpost');
  assert.match(h.ui.herbalist().link,/walk-swamp-outpost/);
  h.inClearing(true);
  h.click('atlas-swamp');
  h.click('atlas-mark-swamp-contracts');
  assert.equal(h.mark,'swamp-contracts');
  assert.equal(h.casts,0);
});

test('Views start at dusk, then each swamp spell and branch requires a different physical fixture',()=>{
  const h=atSwamp();
  h.inClearing(true);
  assert.equal(swamp(h).lightsOpen,false);
  h.open('swamp-view-lower');
  h.click('region-use-REGION_EVENT-lights-swamp-look-lower');
  assert.equal(h.casts,0);
  atSkyMinute(h,15);
  h.open('swamp-view-lower');
  h.perform('EVENT',{target:'swamp',id:'lights',choice:'look-lower'});
  const lower=h.state.history;
  h.click('region-use-REGION_EVENT-lights-swamp-look-upper');
  assert.equal(h.state.history,lower,'Upper viewpoint was triggered from lower viewpoint');
  atSkyMinute(h,20);
  assert.ok(swamp(h).lightsOpen,'The started puzzle cannot expire after dusk');
  h.open('swamp-view-upper');
  h.perform('EVENT',{target:'swamp',id:'lights',choice:'look-upper'});
  h.selectSpell('astral');
  h.open('swamp-view-upper');
  assert.equal(h.spell,null);
  assert.ok(swamp(h).lights.revealed);
  h.open('swamp-false-light');
  assert.match(h.html,/swamp-lantern-false\.webp/);
  assert.doesNotMatch(h.html,/data-event="REGION_EVENT"/);
  h.open('swamp-lantern-ring');
  assert.match(h.html,/swamp-lantern\.webp/);
  assert.doesNotMatch(h.html,/choice="align-notch"/);
  h.selectSpell('telekinesis');
  h.open('swamp-lantern-ring');
  assert.deepEqual(swamp(h).lights.lanterns,['ring']);
  h.open('swamp-lantern-notch');
  h.perform('EVENT',{target:'swamp',id:'lights',choice:'align-notch'});
  assert.deepEqual(swamp(h).lights.lanterns,['ring','notch']);
  assert.equal(h.ui.encounter('swamp-niche'),false);
  h.open('swamp-channel');
  h.click('region-use-REGION_EVENT-lights-swamp-niche');
  assert.equal(swamp(h).lights.route,null);
  h.perform('EVENT',{target:'swamp',id:'lights',choice:'safe'});
  assert.equal(swamp(h).lights.route,'safe');
  assert.equal(h.panel,null);
});

test('Basket spells use the current and ring separately; return cannot be collected twice',()=>{
  const h=atSwamp(),coins=h.state.coins;
  h.inClearing(true);
  assert.ok(swamp(h).basketOpen);
  h.fire({type:'EXP_FAMILIAR',id:'kapel'});
  h.open('swamp-basket-current');
  h.perform('EVENT',{target:'swamp',id:'basket',choice:'trace'});
  assert.equal(swamp(h).basket,'traced');
  h.open('swamp-basket-current');
  h.click('region-use-REGION_EVENT-basket-swamp-pull');
  assert.equal(swamp(h).basket,'traced');
  h.selectSpell('telekinesis');
  h.open('swamp-basket-ring');
  assert.equal(swamp(h).basket,'retrieved');
  h.open('swamp-basket-current');
  h.perform('EVENT',{target:'swamp',id:'basket',choice:'return'});
  assert.equal(swamp(h).basket,'returned');
  assert.equal(h.state.coins,coins);
  h.open('swamp-basket-current');
  assert.doesNotMatch(h.html,/data-event="REGION_EVENT"/);
});

test('Swamp board needs no construction, while the cellar and sapphire fitting are local',()=>{
  const h=atSwamp();
  h.inClearing(true);
  h.open('swamp-contracts');
  h.perform('ACCEPT',{target:'swamp',id:'swamp-wax'});
  assert.deepEqual(swamp(h).owned,{});
  assert.match(h.ui.journalMarkup(),/walk-swamp-contracts/);
  assert.match(h.ui.localOrders(),/Доска на заводи/);
  h.walk('swamp','forest');h.walk('forest','village');
  h.fire({type:'ECON_TRIAL_GIFT',id:'estate'});
  h.walk('village','forest');h.walk('forest','swamp');
  h.open('swamp-house');
  const coins=h.state.coins;
  h.perform('BUY',{target:'swamp',id:'house'});
  assert.equal(h.state.coins,coins-140);
  h.open('swamp-brew',['swamp-house','swamp-brew','swamp-stock']);
  h.click('region-tab-stock');
  h.perform('DEPOSIT',{target:'swamp',item:'marshreed',choice:'one'});
  assert.equal(swamp(h).stock.marshreed,1);
  assert.equal(forest(h).stock.marshreed,undefined);
  h.click('region-tab-house');
  const gems=h.state.sapphires;
  h.click('region-use-REGION_BUY-gemhearth-swamp');
  assert.equal(h.state.sapphires,gems);
  h.click('region-confirm-gemhearth');
  assert.match(h.html,/swamp-wax-hearth-premium\.webp/);
  h.perform('BUY',{target:'swamp',id:'gemhearth'});
  assert.equal(h.state.sapphires,gems-190);
  h.open('swamp-house');
  assert.match(h.html,/data-owned-scope="swamp-house"/);
  assert.match(h.html,/data-region-project="gemhearth"/);
  assert.doesNotMatch(h.html,/data-region-project="hearth"/);
});
