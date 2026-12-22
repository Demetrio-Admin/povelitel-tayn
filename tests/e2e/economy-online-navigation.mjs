/** Mobile social navigation smoke; Auth, data and mutations are synthetic.
 * Run after an economy build with the test Supabase ref / publishable key,
 * then prepare-preview.mjs. No request goes to a real account or database. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { SAVE_KEY,loadState } from '../../src/economy/state.js';
import { watchPhysicalWorld } from './economy-walk.mjs';

const dist=path.resolve(process.env.ECONOMY_DIST||'dist-economy-preview');
const origin='https://economy-navigation.invalid';
const ref='abcdefghijklmnopqrst', supabase='https://'+ref+'.supabase.co';
const owner='10000000-0000-4000-8000-000000000001';
const key=SAVE_KEY+'.trial7';
const raw=JSON.parse(await fs.readFile(new URL('../fixtures/economy-forest-bb89b61.json',import.meta.url),'utf8'));
const end=raw.history.findIndex(e=>e.type==='EXPANSION_START');
const seed={version:raw.version,now:raw.history[end].now,history:raw.history.slice(0,end+1)};
const initial=loadState({getItem:()=>JSON.stringify(seed)},seed.now);
assert.equal(initial.stage,'free');
assert.ok(initial.free.expansion);

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined});
function opts(width,height){return {viewport:{width,height},isMobile:width<600,hasTouch:true,locale:'ru-RU',reducedMotion:'reduce'};}
async function play(width,height,account,legacy=false){
  const page=await browser.newPage(opts(width,height));
  page.setDefaultTimeout(9000);
  const hits=[], errors=[], funnelMarks=[];
  const id='40000000-0000-4000-8000-000000000001';
  const date=new Date(seed.now).toISOString();
  const letters=[
    {id:'20000000-0000-4000-8000-000000000001',counterpart_id:'cp-private-1',nickname:'Веда',subject:'Семена',body:'Оставила немного семян.',direction:'in',created_at:date,read_at:null},
    {id:'20000000-0000-4000-8000-000000000002',counterpart_id:'cp-private-1',nickname:'Веда',subject:'Семена',body:'Спасибо за письмо.',direction:'out',created_at:date,read_at:null},
    {id:'20000000-0000-4000-8000-000000000003',counterpart_id:'cp-private-2',nickname:'Горан',subject:'Тропа',body:'Видел малиновку.',direction:'in',created_at:date,read_at:null},
  ];
  let member=false;
  const rank={public_id:'mage-a',nickname:'Ведьма',rank:24,xp:10};
  const unread=()=>letters.filter(x=>x.read_at===null&&x.direction==='in').length;
  const coven=()=>({id,name:'Лунный круг',description:'Добро пожаловать.',emblem:'moon',member_count:member?1:0,capacity:20,is_member:member,joinable:!member});
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(watchPhysicalWorld);
  await page.addInitScript(({account,key,seed,owner})=>{
    if(!localStorage.getItem(account?key+'.account.'+owner:key))
      localStorage.setItem(account?key+'.account.'+owner:key,JSON.stringify(seed));
    if(account&&!sessionStorage.getItem('koldovstvo.story-account.v1'))
      sessionStorage.setItem('koldovstvo.story-account.v1',JSON.stringify({id:owner,access:'local-test',refresh:'local-refresh',until:seed.now+10_000_000}));
    localStorage.setItem('koldovstvo.economy.alpha.settings.trial7',JSON.stringify({music:false,effects:false}));
    // Follow reducedMotion above: a fading sheet keeps its own dock for a moment.
    localStorage.setItem('koldovstvo.economy.motion','auto');
  },{account,key,seed,owner});
  await page.clock.setFixedTime(new Date(seed.now));
  await page.route('**/*',async r=>{
    const url=new URL(r.request().url());
    if(url.origin===origin){
      const file=path.resolve(dist,url.pathname==='/'?'index.html':'.'+url.pathname);
      if(path.relative(dist,file).startsWith('..')||!(await fs.stat(file).catch(()=>null))?.isFile()){
        errors.push('Missing: '+url.pathname);return r.fulfill({status:404});
      }
      return r.fulfill({path:file});
    }
    if(url.origin!==supabase){errors.push('Unexpected request: '+url.origin);return r.abort();}
    const headers={'access-control-allow-origin':origin,'access-control-allow-headers':'apikey,authorization,content-type','access-control-allow-methods':'POST,OPTIONS'};
    if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});
    // Anonymous funnel (migration 007): publishable key only, never the player's session.
    if(url.pathname==='/rest/v1/rpc/economy_funnel_mark'){
      const body=r.request().postDataJSON();
      assert.equal(r.request().headers().authorization,'Bearer '+r.request().headers().apikey);
      assert.notEqual(body.p_install,owner);
      assert.deepEqual(Object.keys(body).sort(),['p_build','p_hero','p_install','p_since_ms','p_step','p_viewport']);
      funnelMarks.push(body.p_step);
      return r.fulfill({status:200,headers,json:true});
    }
    assert.equal(r.request().headers().authorization,'Bearer local-test');
    const rpc=url.pathname.split('/').at(-1), body=r.request().postDataJSON();
    hits.push({rpc,body});
    if(legacy&&['economy_social_mail_unread','economy_social_mail_v2','economy_social_rank_v2','economy_coven_list'].includes(rpc))
      return r.fulfill({status:404,headers,json:{code:'PGRST202'}});
    if(rpc==='economy_coven_join')member=true;
    if(rpc==='economy_coven_leave')member=false;
    if(rpc==='economy_social_mail_read')letters.find(x=>x.id===body.message_id).read_at=date;
    if(rpc==='economy_social_mail_reply'){
      const to=letters.find(x=>x.id===body.message_id);
      assert.equal(to?.counterpart_id,'cp-private-1');
      letters.push({...to,id:'20000000-0000-4000-8000-000000000004',direction:'out',body:body.body,created_at:date});
    }
    const data={
      economy_story_read:{revision:1,snapshot:seed},economy_story_write:2,
      // Verified progress (migration 006): the cloud already holds this ledger.
      economy_progress_read:{revision:1,snapshot:seed,verified:{xp:initial.xp,events:seed.history.length}},
      'economy-progress':{revision:2,count:seed.history.length,verified:{xp:initial.xp}},
      economy_social_mail_unread:unread(),economy_social_mail_v2:{letters,unread:unread()},
      economy_social_mail:letters.map(({counterpart_id,...row})=>row),
      economy_social_mail_read:true,economy_social_mail_reply:true,
      economy_social_chat:[{id:'one',nickname:'Лесник',body:'Добрый вечер!',created_at:date}],
      economy_social_profile:{nickname:'Ведьма',visible:true,accept_mail:true,xp:10},
      economy_social_rank_v2:{me:rank,mages:[{public_id:'mage-b',nickname:'Травница',rank:1,xp:50}],covens:[{id,name:'Лунный круг',rank:1,xp:10}]},
      economy_social_rank:[{nickname:'Травница',rank:1,xp:50}],
      economy_coven_list:{available:true,own_id:member?id:null,covens:[coven()]},
      economy_coven_detail:{...coven(),members:[]},
      economy_coven_join:{...coven(),members:[{nickname:'Ведьма',public_id:'mage-a'}]},
      economy_coven_leave:{...coven(),members:[]},
    }[rpc];
    if(data===undefined){errors.push('Unknown RPC '+rpc);return r.fulfill({status:404,headers,json:{code:'PGRST202'}});}
    await r.fulfill({status:200,headers,json:data});
  });
  const button=(name,root=page)=>root.getByRole('button',{name,exact:typeof name==='string'});
  const tap=async(name,root)=>button(name,root).tap();
  const dock=()=>page.getByRole('navigation',{name:'Основные разделы'});
  const sheet=()=>page.getByRole('dialog');
  const box=sel=>page.locator(sel).boundingBox();
  const widthFits=async()=>assert.ok(await page.evaluate(()=>[...document.querySelectorAll('.online-section,.sheet-body,.coven-dock,.social-pane,.coven-view')]
    .filter(x=>x.getClientRects().length).every(x=>x.scrollWidth<=x.clientWidth+1)),'Visible component overflows phone viewport');
  try{
    await page.goto(origin+'/');
    await page.locator('#eco-hud').waitFor();
    await page.waitForFunction(()=>!!window.economyPhysical.hero);
    const start=await page.evaluate(()=>{const p=window.economyPhysical.hero;return [p.x,p.y,p.scene];});
    assert.equal(await dock().count(),1);
    assert.deepEqual(await dock().locator('button>span').allTextContents(),['Мир','Сумка','Журнал','Общение','Ещё']);
    assert.ok((await box('.coven-world-nav')).height>44);
    await widthFits();
    if(account&&!legacy)await button('Общение · непрочитанных: 2',dock()).waitFor();
    await tap(/Банк · \d+ сапфиров/);
    await sheet().getByRole('heading',{name:'Банк',exact:true}).waitFor();
    await button('Сапфиры',sheet()).waitFor();
    await tap('Наборы за ₽',sheet());
    await sheet().getByText(/Списание 0 ₽/i).waitFor();
    await tap('Мир',dock());
    await sheet().waitFor({state:'hidden'});
    await tap('Профиль игрока');
    await sheet().getByRole('heading',{name:'Профиль',exact:true}).waitFor();
    if(!account)await sheet().getByText(/играешь гостем/).waitFor();
    await tap('Сумка',dock());
    await sheet().getByRole('heading',{name:'Сумка',exact:true}).waitFor();
    await tap('Журнал',dock());await tap('Заказы',sheet());
    await button('Первый контракт',sheet()).waitFor();
    await tap('Ещё',dock());
    await widthFits();
    await tap('Рейтинг Маги и ковены',sheet());
    if(account){
      await sheet().getByText('Травница',{exact:true}).waitFor();
      await sheet().getByText('Моё место',{exact:true}).waitFor();
      if(legacy)await sheet().getByText(/Личное место появится/).waitFor();
      else{
        await sheet().getByText('24-е',{exact:true}).waitFor();
        await tap('Ковены',sheet());
        await sheet().getByText('Лунный круг',{exact:true}).waitFor();
      }
    }else await button('Войти или создать аккаунт',sheet()).waitFor();
    await tap('Назад',sheet());
    await tap('Ковены Найти единомышленников',sheet());
    if(account){
      if(legacy){
        await sheet().getByText('Ковены пока не подключены к базе этого теста.').waitFor();
      }else{
        await tap('Подробнее о ковене «Лунный круг»',sheet());
        await tap('Вступить',sheet());
        await sheet().getByText('Ты вступил в ковен.').waitFor();
        await tap('Подробнее о ковене «Лунный круг»',sheet());
        await tap('Выйти из ковена',sheet());
        await tap('Да, выйти',sheet());
        await sheet().getByText('Ты вышел из ковена.').waitFor();
        await tap('Подробнее о ковене «Лунный круг»',sheet());
        await button('Вступить',sheet()).waitFor();
      }
    }
    await tap(/^Общение/,dock());
    assert.equal(await page.getByRole('button',{name:'Форум',exact:true}).count(),0);
    if(!account){
      await button('Войти или создать аккаунт',sheet()).waitFor();
      assert.equal(hits.length,0);
    }else{
      await sheet().getByText('Добрый вечер!',{exact:true}).waitFor();
      await tap(/^Почта/,sheet());
      const threads=sheet().locator('[data-thread]');
      await threads.first().waitFor();
      assert.equal(await threads.count(),legacy?3:2);
      await threads.filter({hasText:'Веда'}).first().tap();
      await sheet().getByText('Оставила немного семян.',{exact:true}).waitFor();
      if(legacy){
        await sheet().getByText(/Для безопасного ответа обнови базу/).waitFor();
        assert.equal(await button('Ответить',sheet()).count(),0);
      }else{
        await button('Общение · непрочитанных: 1',dock()).waitFor();
        await sheet().getByLabel('Ответ',{exact:true}).fill('Привет!');
        await widthFits();
        await tap('Мир',dock());
        await tap(/^Общение/,dock());
        assert.equal(await sheet().getByLabel('Ответ',{exact:true}).inputValue(),'Привет!');
        await tap('Ответить',sheet());await sheet().getByText('Письмо отправлено.').waitFor();
        await sheet().getByText('Привет!',{exact:true}).waitFor();
        assert.ok(hits.some(e=>e.rpc==='economy_social_mail_reply'&&e.body.body==='Привет!'));
      }
    }
    await tap('Мир',dock());await sheet().waitFor({state:'hidden'});
    const finish=await page.evaluate(()=>{const p=window.economyPhysical.hero;return [p.x,p.y,p.scene];});
    assert.deepEqual(finish,start,'Menu navigation moved the hero');
    await widthFits();
    assert.deepEqual(errors,[]);
    // The seed ledger reached the opening steps through the first expansion;
    // each step is reported once, plus one daily open (and the sign-in).
    for(const step of ['open','start','intro','first_task','fire','robin','order1','expansion'])assert.ok(funnelMarks.includes(step),'Funnel missed '+step);
    assert.equal(new Set(funnelMarks).size,funnelMarks.length,'Funnel step reported twice');
    assert.equal(funnelMarks.includes('account'),account);
    console.log('PASS',width+'×'+height,account?(legacy?'v3 fallback':'online'):'guest');
  }finally{await page.close();}
}
try{await play(320,568,true);await play(390,844,true);await play(390,844,true,true);await play(360,640,false);await play(1280,800,false);}
finally{await browser.close();}
