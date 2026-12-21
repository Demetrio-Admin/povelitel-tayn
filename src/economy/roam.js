import './roam.css';
import {freeUpgrades,freeTrial} from './freeEconomy.js';
import {apiaryStep} from './apiaryStory.js';
import {homeInventory} from './expansionInventory.js';
import {yardWork,localTask,villageReady} from './dominion.js';

const projects={
  bed:'Две травы каждые 90 секунд. Собирай их для зелий или для Веды.',
  hearth:'Обычные настои варятся на четверть быстрее. Ускорится и текущая варка.',
  sickle:'После каждой варки с первой дикой травы получишь два листа вместо одного.',
  mortar:'Откроет смоляную пропитку и заказы по 70 монет.',
  growth:'Трава на грядке созреет за минуту вместо полутора.',
  tk:'Поднимай валуны и добывай светогриб. За фонарь будут платить 28 монет. Нужна 1 пыль.',
  fire:'Разбуди ледяной источник и собирай морозник. За отогретый цветок дадут 20 монет. Нужна 1 пыль.',
  pot:'Позволит варить сразу четыре настоя.'
};
const marker=(key,image,title)=>`<button class="wander-site" data-site="${key}" aria-label="${title}">
  ${image?`<img draggable="false" alt="" data-src="./assets/${image}.webp">`:'<i></i>'}<span></span></button>`;
const time=ms=>{const n=Math.ceil(Math.max(0,ms)/1000);return Math.floor(n/60)+':'+String(n%60).padStart(2,'0');};

export function createRoam({hud,world,read,dispatch,settings,saveSettings,mode,now,sound,toast,act}){
  const root=document.createElement('section');
  root.className='wander';root.hidden=true;
  root.innerHTML=`<button class="wander-back">Во двор</button><div class="wander-bar">
    <button class="wander-all" aria-label="Открыть все действия">☰</button><b></b>
    <button class="wander-story"></button>
  </div>
  <button class="wander-home" hidden>К дому</button>
  ${marker('lamp','sprites/lantern_01','Фонарь')}
  ${marker('bloom','economy/expansion/moonflower-bloom','Растопить лёд на цветке')}
  ${marker('spark','','Телекинез · перенести искру')}
  ${marker('herbs','economy/world/herb','Отдать Веде две травы')}
  <div class="wander-foot">
    <div class="wander-speech" aria-live="polite"></div>
    <div class="wander-links"><button class="wander-plan"></button><button class="wander-board">Заказы</button></div>
  </div>
  <div class="wander-shop" hidden>
    <button class="wander-close" aria-label="Закрыть">×</button>
    <div class="wander-options"><button aria-label="Предыдущая цель">‹</button><strong></strong><button aria-label="Следующая цель">›</button></div>
    <p></p><progress></progress><small></small>
    <div class="wander-choices"></div>
  </div>`;
  hud.append(root);
  const el=sel=>root.querySelector(sel);
  const shop=el('.wander-shop'),speech=el('.wander-speech'),plan=el('.wander-plan');
  const sites=Object.fromEntries([...root.querySelectorAll('[data-site]')].map(b=>[b.dataset.site,b]));
  const coords={lamp:[670,4890],spark:[867,4770],bloom:[1140,4870],herbs:[685,4445]};
  let frame,drag,held=false,message='',messageEnd=0,index=0,expanded=false,home=false;
  const text=(node,t)=>{if(node.textContent!==t)node.textContent=t;};
  const label=(id,t)=>text(sites[id].querySelector('span'),t);
  function tell(line,ms=4300){expanded=false;message=line;messageEnd=performance.now()+ms;refresh();}
  function stateOf(s){
    const jobs=yardWork(s),at=now();
    for(const job of Object.values(jobs))job.left=Math.max(0,job.until-at);
    return jobs;
  }
  function lead(s){
    if(s.free.accepted.length||s.brewing)return s.free.accepted.includes('job-story-agafya')?'К Агафье':'Мой заказ';
    if(s.seal?.waxRead)return s.free.adventure?.claimed?'Дальше':'К роднику';
    if(!s.orders)return 'Агафья · +40';
    if(!s.seal?.bell)return 'Капля';
    return ({rain:'Капля',barrel:'К бочке',baker:'Тихон',swarm:'Спасти рой',lid:'К рою',land:'Поляна',hive:'Улей',ice:'К печи',honey:'Мёд',apprentice:'К Тихону',mentor:'Ася',lesson:'Урок',ward:'Защита',letter:'Письмо'})[apiaryStep(s)?.apiary]||'Дальше';
  }
  function missing(s){
    if(!s.orders||!s.seal?.barrel||s.free.accepted.length||s.brewing)return;
    const part=apiaryStep(s)?.apiary;
    if(!['land','hive','mentor'].includes(part))return;
    if(!villageReady(s))return {id:'project',title:'Улучшение'};
    const task=localTask(s,0);
    if(task.reason)return {title:{land:'Поляна',hive:'Улей',mentor:'Урок Аси'}[part],price:task.price,resin:part==='hive'&&!homeInventory(s).resin};
  }
  function story(){
    shop.hidden=true;
    const s=read(),need=missing(s);
    if(need){
      if(need.id)return openShop();
      return tell(need.title+' · '+s.coins+' из '+need.price+' монет.'+(need.resin?' Направь искру в цветок ради смолы.':' Выполни заказ или помоги во дворе.'));
    }
    if(s.seal?.waxRead&&s.free.adventure?.claimed)return act('book');
    if((s.brewing||s.free.accepted.length)&&!s.free.accepted.includes('job-story-agafya'))return act('book');
    mode('story');
  }
  const upgrades=()=>freeUpgrades(read()).filter(u=>projects[u.id]&&!u.owned);
  function refresh(){
    if(root.hidden)return;
    const s=read(),jobs=stateOf(s),need=missing(s);
    text(el('.wander-bar b'),'✦ '+s.coins+' мон.');
    text(el('.wander-story'),(need?(need.id?'К пасеке':need.title+' · '+s.coins+'/'+need.price):lead(s))+' ›');
    const target=upgrades().find(u=>u.id===settings.saving);
    text(plan,target?(target.available?'✓ ':'')+target.title+' · '+s.coins+'/'+target.price:'На что копить?');
    plan.classList.toggle('ready',!!target?.available);
    const spark=jobs.spark.left>0,frost=jobs.bloom.left>0;
    sites.lamp.classList.toggle('lit',spark&&s.seal?.lanternWish==='lamp');
    sites.bloom.classList.toggle('warm',frost);
    label('spark',held?'Куда?':'Искра');
    label('lamp',spark?time(jobs.spark.left):'+'+jobs.spark.pay);
    label('bloom',held?'Смола +9':frost?time(jobs.bloom.left):'+'+jobs.bloom.pay);
    label('herbs',jobs.herbs.left?time(jobs.herbs.left):'Веда · +18');
    let line='';
    if(held)line='Неси искру в фонарь за '+jobs.spark.pay+' мон. или в цветок за смолу и 9 мон.';
    else if(performance.now()<messageEnd)line=message;
    else if(!home)line='Исследуй деревню. Касайся жителей, растений и построек.';
    else if(!spark&&!frost)line='Перетащи искру в фонарь за монеты или в цветок за смолу. Лёд можно стереть пальцем.';
    else if(!frost)line='Потри замёрзший цветок, чтобы вернуть ему тепло. Награда — '+jobs.bloom.pay+' мон.';
    else if(!spark)line='Искра ещё здесь. Отнеси её в фонарь за монеты или в цветок за смолу.';
    else line='Веда даёт 18 монет за две травы. Ищи её к северу от дома или возьми другой заказ.';
    if(!held&&performance.now()>=messageEnd&&s.brewing)line=s.brewing.readyAt<=now()?'Настой готов. Загляни в котёл.':'Настой варится · '+time(s.brewing.readyAt-now())+'. Можно заняться другими делами.';
    text(speech,line);
    if(!shop.hidden)renderShop();
  }
  function paint(){
    if(root.hidden)return;
    const w=hud.clientWidth,h=hud.clientHeight;
    let sparkVisible=false;
    for(const [id,[x,y]] of Object.entries(coords)){
      const p=world()?.yardPosition(x,y),b=sites[id];
      if(!p){b.hidden=true;continue;}
      if(drag?.id!==id){
        const left=Math.round(p.x)+'px',top=Math.round(p.y)+'px';
        if(b.style.left!==left)b.style.left=left;
        if(b.style.top!==top)b.style.top=top;
      }
      const hidden=!p.visible||p.y<86||p.y>h-116||p.x<25||p.x>w-25;
      if(id==='spark')sparkVisible=!hidden;
      else if(b.hidden!==hidden)b.hidden=hidden;
    }
    const here=!sites.lamp.hidden&&!sites.bloom.hidden&&sparkVisible;
    if(here!==home){home=here;refresh();}
    const available=(read().seal?.errands?.spark||0)<=now();
    const hideSpark=!here||!available;
    if(sites.spark.hidden!==hideSpark)sites.spark.hidden=hideSpark;
    const back=el('.wander-home');
    if(back.hidden!==(here||!shop.hidden))back.hidden=here||!shop.hidden;
    frame=requestAnimationFrame(paint);
  }
  function stop(){
    held=false;drag=null;root.classList.remove('holding');
    sites.bloom.style.removeProperty('--heat');
  }
  function complete(id,choice){
    const job=stateOf(read())[id];
    stop();
    if(job.left)return tell('Снова через '+time(job.left));
    const a={type:'SEAL',id:'errand',target:id,step:String(job.until)};
    if(id==='herbs')a.item='herb';
    else Object.assign(a,{choice,spell:id==='spark'?'telekinesis':'fire'});
    if(dispatch(a,{silent:true})){
      sound?.play(id==='bloom'?'cast':'upgrade');
      tell(choice==='resin'?'Искра превратилась в смолу. +9 монет и одна смола.':
        ({lamp:'Фонарь зажёгся!',thaw:'Цветок оттаял!',herbs:'Веда забрала травы.'}[choice]||'')+' +'+job.pay+' мон.');
    }
  }
  function choose(id){
    if(id==='herbs'){
      if(stateOf(read()).herbs.left)return tell('Новая просьба через '+time(stateOf(read()).herbs.left));
      if(homeInventory(read()).herb<2)return tell('Веде нужны две травы. Собери их на поляне или вырасти на грядке.');
      if(expanded&&performance.now()<messageEnd){expanded=false;return complete('herbs','herbs');}
      tell('Коснись травы у Веды ещё раз, чтобы отдать две травы за 18 монет.',6000);expanded=true;return;
    }
    expanded=false;
    const j=stateOf(read());
    if(id==='spark'&&!j.spark.left){held=!held;root.classList.toggle('holding',held);refresh();return;}
    if(held&&id!=='spark')return complete('spark',id==='lamp'?'lamp':'resin');
    if(id==='lamp')return tell(j.spark.left?'Новая искра через '+time(j.spark.left):'Поднеси сюда золотую искру. Тихон заплатит '+j.spark.pay+' мон.');
    if(id==='bloom')return tell(j.bloom.left?'Цветок распустился. Снова через '+time(j.bloom.left):'Проведи пальцем туда и обратно по ледяным лепесткам.');
  }
  for(const [id,b] of Object.entries(sites)){
    b.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0)return;
      sound?.unlock();
      b.setPointerCapture(e.pointerId);
      drag={id,pointer:e.pointerId,x:e.clientX,y:e.clientY,distance:0};
    };
    b.onpointermove=e=>{
      if(!drag||drag.pointer!==e.pointerId)return;
      const d=Math.hypot(e.clientX-drag.x,e.clientY-drag.y);
      drag.distance+=d;drag.x=e.clientX;drag.y=e.clientY;
      if(id==='spark'&&drag.distance>6){
        if(!held){held=true;refresh();}root.classList.add('holding');
        const r=hud.getBoundingClientRect();b.style.left=(e.clientX-r.left)+'px';b.style.top=(e.clientY-r.top)+'px';
        text(speech,'Фонарь приносит монеты. Цветок даёт смолу и 9 монет.');
      }
      if(id==='bloom'&&!held&&!stateOf(read()).bloom.left){
        const r=b.getBoundingClientRect();
        if(Math.hypot(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2)>r.width*.8){drag.distance-=d;return;}
        const heat=Math.min(1,drag.distance/(r.width*1.6));
        b.style.setProperty('--heat',heat);
        if(heat===1)complete('bloom','thaw');
      }
    };
    b.onpointerup=e=>{
      if(!drag||drag.pointer!==e.pointerId)return;
      const moved=drag.distance>6;drag=null;
      if(id==='spark'&&moved){
        for(const target of ['lamp','bloom']){
          const r=sites[target].getBoundingClientRect();
          if(!sites[target].hidden&&Math.hypot(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2)<r.width*.88)
            return complete('spark',target==='lamp'?'lamp':'resin');
        }
        stop();return tell('Искра вернулась. Поднеси её ближе к фонарю или цветку.');
      }
      if(!moved||held)choose(id);
      b.style.removeProperty('--heat');
    };
    b.onpointercancel=stop;
    b.onclick=e=>{if(!e.detail){if(id==='bloom'&&!held)complete(id,'thaw');else choose(id);}};
  }
  el('.wander-home').onclick=()=>world().returnToYard();
  el('.wander-story').onclick=story;
  el('.wander-all').onclick=()=>mode('all');
  el('.wander-back').onclick=()=>mode('roam');
  el('.wander-board').onclick=()=>{expanded=false;act('village');};
  function openShop(id=settings.saving){
    last='';expanded=false;
    const list=upgrades();
    if(!list.length)return act('homestead');
    index=Math.max(0,list.findIndex(u=>u.id===id));shop.hidden=false;stop();renderShop();
  }
  const choices=el('.wander-choices');
  let last='';
  function renderShop(){
    const list=upgrades();
    if(!list.length){shop.hidden=true;return;}
    index=(index+list.length)%list.length;
    const u=list[index],s=read(),pinned=settings.saving===u.id;
    text(el('.wander-options strong'),u.title+' · '+u.price+' мон.');
    text(shop.querySelector('p'),(missing(s)?.id&&['bed','hearth','sickle','mortar','tk','fire','pot'].includes(u.id)?'Подходит для пасеки. ':'')+projects[u.id]);
    const meter=shop.querySelector('progress');meter.max=u.price;meter.value=Math.min(u.price,s.coins);
    text(shop.querySelector('small'),s.coins+' мон. в кошельке · '+(s.coins<u.price?'осталось собрать '+(u.price-s.coins):u.available?'хватает на покупку':u.reason));
    const trial=freeTrial(s,u.id)?.available;
    const key=[u.id,u.available,pinned,trial].join('/');
    if(last===key)return;
    last=key;
    choices.innerHTML=`<button data-plan="${u.id}">${pinned?'Снять цель':'Копить'}</button>${trial?'<button data-trial="'+u.id+'">Испытание</button>':''}${u.available?`<button data-spend="${u.id}">${u.id==='bed'?'Выбрать место':'Купить за '+u.price}</button>`:''}`;
  }
  choices.onclick=e=>{
    const b=e.target.closest('button');
    if(!b)return;
    if(b.dataset.trial){shop.hidden=true;return act('trial-'+b.dataset.trial);}
    if(b.dataset.plan){
      const id=b.dataset.plan;
      settings.saving=settings.saving===id?null:id;
      settings.expSaving=null;settings.investmentVisible=!!settings.saving;saveSettings();
      shop.hidden=true;refresh();return;
    }
    const id=b.dataset.spend;
    if(!upgrades().some(u=>u.id===id&&u.available))return;
    if(id==='bed'){
      choices.innerHTML=[1050,1185,1320].map((x,i)=>`<button data-plot="${x}">${['Слева','В центре','Справа'][i]}</button>`).join('');
      return;
    }
    buy(id);
  };
  choices.addEventListener('click',e=>{if(e.target.dataset.plot)buy('bed',Number(e.target.dataset.plot));});
  function buy(id,x){
    const u=upgrades().find(u=>u.id===id&&u.available);
    if(!u)return;
    if(!dispatch(id==='bed'?{type:'PLACE',valid:true,position:{x,y:4714}}:{type:'FREE_BUY',id},{silent:true}))return;
    if(settings.saving===id){settings.saving=null;settings.investmentVisible=false;saveSettings();}
    shop.hidden=true;tell(u.title+' · −'+u.price+' мон. '+projects[id],6500);
  }
  el('.wander-options button:first-child').onclick=()=>{index--;renderShop();};
  el('.wander-options button:last-child').onclick=()=>{index++;renderShop();};
  el('.wander-close').onclick=()=>{shop.hidden=true;last='';};
  plan.onclick=()=>openShop();
  function update(active,all){
    hud.classList.toggle('wandering',active);
    hud.classList.toggle('wander-full',all);
    root.hidden=!active&&!all;
    if(!active){
      if(frame){expanded=false;cancelAnimationFrame(frame);frame=null;shop.hidden=true;stop();}
      return;
    }
    if(!frame){
      for(const img of root.querySelectorAll('img[data-src]')){img.src=img.dataset.src;delete img.dataset.src;}
      paint();
    }
    refresh();
  }
  return {update,story,tell};
}
