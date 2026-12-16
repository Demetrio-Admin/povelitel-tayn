/**
 * Companion to economy-polish.mjs:
 * ECONOMY_POLISH_MODE=regions node tests/e2e/economy-polish.mjs
 * Begin from the genuine pre-market save. Only idle crop/brew deadlines are
 * advanced; physical travel, spell gestures and customer visits run in real time.
 */
import assert from 'node:assert/strict';
import {inRoadHouse,regionalTargets} from '../../src/economy/lateWorld.js';

const expansion=s=>s.free.expansion;
const region=s=>expansion(s).regional;
const count=(s,item)=>s.inventory[item]||0;

async function supplyRoad(T){
  const {step,read,press,close,walk,away,event,shopOpen,travel,use,comp}=T;
  const before=await read();
  assert.ok(expansion(before).swamp.owl);
  assert.ok(!expansion(before).late?.road?.done&&!expansion(before).trade?.opened);
  step('grow a lunar flower at home');
  await walk.approach('bed');await walk.interact('bed');
  const planted=await event('ECON_PLANT',null,()=>press('exp-plant-bed-lunarflower'));
  assert.equal(planted.s.crop.item,'lunarflower');
  await close();
  await walk.approach('cauldron');await walk.interact('cauldron');
  await press('formula-P');
  const pot=await event('FREE_BREW',null,()=>press('cook-P'));
  await away(pot.s.brewing.readyAt);
  const picked=await event('COLLECT',null,()=>press('collect'));
  assert.equal(count(picked.s,'potion')-count(before,'potion'),2);
  await close();
  await away(planted.s.crop.readyAt);
  await walk.approach('bed');await walk.interact('bed');
  const harvest=await event('ECON_HARVEST',null,()=>press('exp-harvest-bed'));
  assert.ok(count(harvest.s,'lunarflower')>0&&count(harvest.s,'resin')>0);
  await close();
  await shopOpen();
  await atlas(T,'village','atlas-mark','trade-road');
  await travel('road');
  await use('innkeeper');
  const seed=await use('mistmint');
  assert.equal(count(seed.s,'mistmint')-count(seed.before,'mistmint'),1);
  await comp('veresk');await use('bridge-roots');
  await comp('owl');await use('wheel-track');
  for(const [stone,n] of [['bridge',1],['pine',3],['inn',2]]){
    for(let i=0;i<n;i++)await use('waystone-'+stone);
  }
  await use('driver');await use('road-seal');
  const road=await read();
  assert.equal(road.magic.astral,2);
  assert.ok(expansion(road).late.road.done);
}

async function atlas(T,here,button,marker){
  const {page,el,ctl,read,step,press,shot,walk}=T;
  const before=await read(),p=await walk.pos();
  await press('menu');await press('atlas');
  const map=el('#eco-modal .atlas-land');
  assert.equal(await map.locator('button').count(),9,'World map lost a location');
  assert.equal(await map.locator('[aria-current="location"]').getAttribute('data-action'),'atlas-'+here);
  await press('atlas-town');
  assert.equal(await ctl('atlas-mark').count(),0,'Locked town offered a passage');
  await press('atlas-road');
  assert.equal(await ctl('atlas-road').getAttribute('aria-pressed'),'true');
  assert.equal(await el('#eco-modal button[data-event^="REGION_"]').count(),0,'Remote building/order in atlas');
  if(here==='road'){
    assert.equal(await ctl('atlas-mark-reg-rain').count(),0,'Rain offered before caravan choice');
    assert.equal(await ctl('atlas-mark-reg-house').count(),1);
  }
  await shot('atlas-'+here);
  await press(button);
  await el('#eco-world canvas[data-suggestion="'+marker+'"]').waitFor();
  step('map marker must not move the hero');
  await page.waitForTimeout(600);
  const end=await walk.pos();
  assert.ok(!end.moving&&p.scene===end.scene&&Math.hypot(p.x-end.x,p.y-end.y)<1);
  assert.deepEqual((await read()).history,before.history);
}

export async function regions(T){
  const {page,el,read,step,press,click,close,replay,event,walk,shot,away,travel}=T;
  await supplyRoad(T);
  await atlas(T,'road','atlas-mark-reg-caravan','reg-caravan');

  const button=(type,args={})=>el('#eco-modal button[data-event="REGION_'+type+'"]'+
    Object.entries(args).map(([k,v])=>'[data-'+k+'="'+v+'"]').join('')+':visible');
  async function submit(type,args={}){
    step('REGION_'+type+' '+JSON.stringify(args));
    const b=button(type,args);
    await b.waitFor();
    assert.ok(await b.isEnabled(),type+' unavailable: '+await b.innerText());
    const pair=await event('REGION_'+type,args.id,()=>click(b));
    const receipt=pair.s.history.slice(pair.before.history.length).find(e=>e.type==='REGION_'+type);
    for(const [k,v] of Object.entries(args))assert.equal(receipt[k],v);
    return pair;
  }
  async function visit(id,door=false){
    step('road / '+id);
    const target='reg-'+id;
    const before=await read(),e=expansion(before);
    assert.equal(e.scene,'road');
    const p=regionalTargets(e).find(p=>p.id===target);
    assert.ok(p,target+' has no physical map object');
    await walk.approach(target);
    const start=await walk.pos();
    await walk.interact(target);
    if(door){
      await page.waitForFunction(({x,y})=>{
        const hero=window.economyPhysical.hero;
        return hero.scene==='road'&&!hero.moving&&Math.hypot(hero.x-x,hero.y-y)<7;
      },p.door);
      const end=await walk.pos();
      assert.equal(inRoadHouse(end,e),id==='house');
      assert.ok(Math.abs(start.y-end.y)>65,'No motion across the actual doorway');
      assert.ok(await el('#eco-modal').isHidden(),'Walking through a door opened a modal');
    }else{
      // An unbuilt lot has only an offer card, not a production row yet.
      await el('#eco-modal .sheet:has([data-region-section="'+id+'"])').waitFor();
      const clipped=await el('#eco-modal .sheet').evaluate(node=>
        [...node.querySelectorAll('button')].filter(b=>b.offsetWidth&&b.scrollWidth>b.clientWidth+3).map(b=>b.textContent));
      assert.deepEqual(clipped,[],id+' clipped buttons');
    }
    assert.deepEqual((await read()).history,before.history,'Walk alone changed the ledger');
  }
  async function buy(id,price){
    await visit(id);
    await shot('before-'+id);
    const {s,before}=await submit('BUY',{id});
    assert.equal(before.coins-s.coins,price);
    assert.ok(region(s).owned[id]);
    await el('#eco-modal').waitFor({state:'hidden'});
    await page.waitForTimeout(330);
    await shot('built-'+id);
  }
  async function purchased(id){
    const owned=el('#eco-modal .catalog-owned[data-owned-scope="road-'+id+'"]');
    assert.match(await owned.locator('summary').innerText(),/Куплено/);
    if(await owned.getAttribute('open')===null)await click(owned.locator('summary'));
    assert.equal(await owned.locator('[data-region-project="'+id+'"]').count(),1);
    assert.equal(await button('BUY',{id}).count(),0);
    assert.equal(await el('#eco-modal .catalog-stock [data-region-project="'+id+'"]').count(),0);
    assert.ok(await el('#eco-modal .catalog-stock .is-sapphire').count()>0,'Premium upgrade not visible with regular stock');
  }

  // The resident continues to live on the road after the rescue. She can
  // point out the board, but cannot take a contract for the player.
  step('revisit the innkeeper');
  await walk.approach('reg-host');await walk.interact('reg-host');
  const host=el('#eco-modal .sheet[aria-label="Настасья"]');
  await host.waitFor();
  assert.match(await host.innerText(),/Хозяйка постоялого двора/);
  assert.equal(await host.locator('[data-event^="REGION_"]').count(),0);
  const beforeMarker=await read(),position=await walk.pos();
  await shot('host');await press('walk-reg-contracts');
  await el('#eco-world canvas[data-suggestion="reg-contracts"]').waitFor();
  await page.waitForTimeout(600);
  const afterMarker=await walk.pos();
  assert.ok(!afterMarker.moving&&Math.hypot(position.x-afterMarker.x,position.y-afterMarker.y)<1);
  assert.deepEqual((await read()).history,beforeMarker.history);

  await visit('caravan');
  const look=await submit('EVENT',{id:'caravan',choice:'look'});
  assert.equal(region(look.s).caravan,'seen');
  assert.ok(await button('EVENT',{id:'caravan',choice:'city'}).isEnabled());
  await shot('choose-route');
  const routed=await submit('EVENT',{id:'caravan',choice:'inn'});
  assert.equal(region(routed.s).caravan,'inn');
  assert.equal(routed.s.coins,look.before.coins,'Payment before a delivery');
  await close();
  await visit('rain');
  await submit('EVENT',{id:'rain',choice:'raise'});
  const rain=await submit('EVENT',{id:'rain',choice:'fire'});
  assert.ok(region(rain.s).dryResin);
  assert.equal(region(rain.s).rain,'done');
  await close();
  await visit('contracts');
  const lamp={id:'mint-lamp'};
  const signed=await submit('ACCEPT',lamp);
  const order=expansion(signed.s).trade.contracts[lamp.id];
  assert.deepEqual([order.event,order.item,order.n,order.net],['inn','mintoil',1,68]);
  assert.ok(await button('DELIVER',lamp).isDisabled(),'Empty hands completed an order');
  await shot('contract');
  await close();

  await buy('plot',90);
  await visit('plot');await purchased('plot');
  const planted=await submit('PLANT');
  const crop=region(planted.s).crop;
  assert.equal(crop.at-planted.s.now,150000);
  assert.equal(count(planted.before,'mistmint')-count(planted.s,'mistmint'),1);
  assert.ok(await button('HARVEST').isDisabled());
  await close();
  await buy('house',180);
  await buy('stall',120);
  const saved=await replay();
  assert.equal(signed.s.coins-saved.coins,390);
  assert.deepEqual(region(saved).crop,crop);
  assert.deepEqual(expansion(saved).trade.contracts[lamp.id],order);
  await visit('plot');await away(crop.at);
  const harvest=await submit('HARVEST');
  assert.equal(count(harvest.s,'mistmint')-count(harvest.before,'mistmint'),2);
  assert.equal(region(harvest.s).crop,null);
  await close();

  await visit('house',true);
  await shot('inside-road-home');
  await visit('stock');
  const mint={item:'mistmint',choice:'one'};
  const deposit=await submit('DEPOSIT',mint);
  assert.equal(count(deposit.s,'mistmint'),count(deposit.before,'mistmint')-1);
  assert.equal(region(deposit.s).stock.mistmint,1);
  assert.deepEqual(expansion(deposit.s).storage,expansion(deposit.before).storage);
  await shot('stock');
  await press('region-tab-house');await purchased('house');await close();
  await visit('brew');
  const started=await submit('BREW');
  const brew=region(started.s).brew;
  assert.equal(brew.at-started.s.now,85000);
  assert.equal(region(started.s).stock.mistmint||0,0,'Failed to use local mint first');
  assert.equal(count(started.s,'mistmint'),count(deposit.s,'mistmint'));
  assert.equal(count(started.s,'lunarflower'),count(started.before,'lunarflower')-1);
  assert.equal(count(started.s,'resin'),count(started.before,'resin'),'Rain reward ignored');
  assert.equal(region(started.s).dryResin,false);
  assert.ok(await button('COLLECT').isDisabled());
  await shot('brewing');await close();
  await visit('exit',true);
  const mid=await replay();
  assert.deepEqual(region(mid).brew,brew);
  assert.equal(region(mid).harvests,1);
  await visit('house',true);
  await visit('brew');await away(brew.at);
  const cooked=await submit('COLLECT');
  assert.equal(count(cooked.s,'mintoil')-count(cooked.before,'mintoil'),1);
  assert.equal(region(cooked.s).brew,null);
  await close();await visit('exit',true);
  await visit('contracts');
  const paid=await submit('DELIVER',lamp);
  assert.equal(paid.s.coins-paid.before.coins,68);
  assert.equal(count(paid.s,'mintoil'),count(paid.before,'mintoil')-1);
  assert.equal(await button('ACCEPT',lamp).count(),0);
  assert.equal(await button('DELIVER',lamp).count(),0);
  await shot('completed');await close();
  await visit('caravan');
  assert.equal(await button('EVENT').count(),0,'Caravan rewarded twice');
  await close();

  await visit('stall');await purchased('stall');
  const shelf=await submit('STOCK',{item:'potion',choice:'one'});
  assert.equal(region(shelf.s).shelf.potion,1);
  assert.equal(count(shelf.s,'potion'),count(shelf.before,'potion')-1);
  assert.equal(shelf.s.coins,shelf.before.coins);
  assert.equal(region(shelf.s).nextAt-shelf.s.now,45000);
  await shot('shop');await close();
  step('real-time personal sale');
  const sold=await event('REGION_SERVE',null,async()=>{
    await page.waitForFunction(()=>JSON.parse(localStorage['koldovstvo.economy.alpha.v1.trial7'])
      .free.expansion.regional.sold>0,null,{timeout:85000});
  });
  assert.equal(region(sold.s).sold,1);
  assert.equal(region(sold.s).shelf.potion||0,0);
  assert.equal(sold.s.coins-shelf.s.coins,24);
  assert.equal(expansion(shelf.s).trade.demand-expansion(sold.s).trade.demand,4);
  assert.ok(sold.s.now>=region(shelf.s).nextAt);
  await travel('village');await travel('road');
  const end=await replay();
  assert.deepEqual(region(end),region(sold.s),'Leaving and re-entering duplicated or lost progress');
  assert.equal(end.coins,sold.s.coins);
  assert.equal(expansion(end).scene,'road');
  console.log('Road: 390 coins invested, 2 mint harvested, 1 oil delivered +68, 1 personal sale +24; demand −4; final '+end.coins);
}
