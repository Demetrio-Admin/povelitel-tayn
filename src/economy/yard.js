import './yard.css';
import {createNectar} from './nectar.js';
import {localTask,production,openVillage,honeyPrice} from './dominion.js';
import {destination} from './yardArt.js';

const arts={
  fire:['Огонь','icon_fire','#ff984b'],
  telekinesis:['Телекинез','icon_telekinesis','#c3a3ff'],
  trial:['Капля','icon_potion_mana','#78efff']
};
const labels={basket:'Переноска',rain:'Капля',barrel:'Бочка',baker:'Тихон',flowers:'Поляна',oven:'Печь',hive:'Пасека',crate:'Ящик',pool:'Лужа'};
const clues={
  rain:'Слышишь звон? Это мой бубенчик! Он застрял в капле. Поможешь его достать?',
  barrel:'Бубенчик у меня! Из бочки кто-то стучит в ответ. Крышку придавило камнем.',
  baker:'Вот кто стучал! Светлячки разбудили цветы. А к ним уже спешит пекарь Тихон.',
  land:'Мне нужен мёд для пряников. Здесь цветёт лунная трава. Заведём пасеку?',
  hive:'Теперь поляна наша. Осталось поставить на ней улей.',
  ice:'Гильдия заморозила печь! Согрей её сбоку. Внутри живая закваска, ей огонь навредит.',
  swarm:'В переноске заперт последний рой. Освободи пчёл, и я оплачу пасеку. Крышку склеила ледяная смола.',
  lid:'Смола поддалась! Тихонько подними крышку. Жар пчёлам навредит.',
  apprentice:'Моя племянница Ася услышала в сотах чей-то голос. Принеси мне первый мёд за 60 монет, посмотрим, что там внутри.',
  mentor:'В воске спрятан приказ заморозить все посевы. Моя племянница Ася умеет слышать пчёл. Возьмёшь её в ученицы?',
  ward:'Слышишь хруст? Лёд уже в горшке с зерном. Вспомни, как мы спасли закваску. На защитную печать уйдут две порции мёда.',
  letter:'Деревня под твоей защитой! Из воска выпорхнула медная малиновка. Под крылом письмо с твоей печатью.'
};
export function createYard({hud,world,read,dispatch,show,sound,mark,leave}){
  let stage,selected,armed,notice,expanded=false,confirm='',drag,model,root;
  let missed=0, anchor=null,inspected=false;
  const prompts={rain:'Коснись капли',barrel:'Осмотри бочку',baker:'Поговори с Тихоном',
    land:'Осмотри поляну',hive:'Поставь улей',ice:'Осмотри печь',honey:'Забери мёд',swarm:'Осмотреть переноску',lid:'Снять крышку',apprentice:'Продать мёд · 60 мон.',mentor:'Встретиться с Асей',lesson:'Взять мёд с Асей',ward:'Защитить зерно',letter:'Открыть письмо'};
  let resetNotice,nectar;
  function mount(){
    root=document.createElement('section');
    root.className='yard';root.setAttribute('aria-label','Волшебство во дворе');
    root.innerHTML=`<div class="yard-corners">
      <button type="button" class="yard-fold" aria-label="Показать все действия">☰</button>
      <button type="button" data-action="book" aria-label="Журнал"><img src="./assets/v2/ui/ui_icon_grimoire.webp" alt=""></button>
    </div>
    <button type="button" class="yard-return" hidden><span>➜</span> <b></b></button>
    <button type="button" class="yard-point" hidden></button>
    <article class="wax-paper" hidden><small>Распоряжение Гильдии</small><strong>До рассвета заморозить все посевы в деревне.</strong>
      <span>Исполнить завтра</span><i><img alt="Печать малиновки" src="./assets/economy/world/robin.webp"></i></article>
    <div class="yard-bottom">
      <div class="yard-chat"><img alt=""><p aria-live="polite"></p></div>
      <div class="yard-spells"></div>
      <small></small>
    </div>
    <div class="yard-drag" hidden></div>`;
    hud.append(root);
    nectar=createNectar(root,read,choice=>play({id:'nectar',step:String(read().seal.bonds[0]),choice},'hive','trial'),sound);
    get('.yard-point').onclick=()=>{
      sound?.unlock();
      apply(destination[stage]);
    };
    get('.yard-return').onclick=()=>{clear();world().returnToYard();};
    get('.yard-fold').onclick=()=>{if(openVillage(read()))return leave();expanded=!expanded;clear();};
    get('.yard-spells').addEventListener('pointerdown',begin);
    get('.yard-spells').addEventListener('pointermove',move);
    get('.yard-spells').addEventListener('pointerup',end);
    get('.yard-spells').addEventListener('pointercancel',stop);
    get('.yard-spells').addEventListener('lostpointercapture',stop);
    get('.yard-spells').addEventListener('click',e=>{
      const b=e.target.closest('button');
      if(!b)return;
      if(b.dataset.charm&&!e.detail)choose(b.dataset.charm);
      if(b.dataset.deed)buy(b.dataset.deed);
      if(b.dataset.wax)decide(b.dataset.wax);
      if(b.dataset.back){if(openVillage(read()))leave();else clear();}
    });
  }
  const get=sel=>root.querySelector(sel);
  function stop(){
    const cancelled=!!drag?.target;
    drag=null;
    get('.yard-drag').hidden=true;
    if(cancelled)sync();
  }
  function begin(e){
    const id=e.target.closest('[data-charm]')?.dataset.charm;
    if(!id||drag||e.button!==0||!e.isPrimary)return;
    sound?.unlock();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag={key:id,x:e.clientX,y:e.clientY,id:e.pointerId};
  }
  function move(e){
    if(drag?.id!==e.pointerId)return;
    if(!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<10)return;
    drag.moved=true;
    const r=hud.getBoundingClientRect(),orb=get('.yard-drag');
    orb.hidden=false;
    orb.style.cssText=`--tint:${arts[drag.key][2]};left:${e.clientX-r.left}px;top:${e.clientY-r.top}px`;
    const id=world().yardTarget(e);
    if(id!==drag.target){drag.target=id;sync();}
  }
  function end(e){
    if(drag?.id!==e.pointerId)return;
    const {key,moved}=drag;stop();
    if(moved)apply(world().yardTarget(e),key);else choose(key);
  }
  function choose(key){
    if(selected)return apply(selected,key);
    armed=armed===key?null:key;
    notice='';sync();
  }
  function clear(){
    clearTimeout(resetNotice);
    selected=armed=confirm=notice='';
    sync();
  }
  function update(next){
    if(!next&&!stage)return;
    if(!root)mount();
    if(stage!==next){
      if(!stage||!next)expanded=false;
      stop();stage=next;anchor=null;inspected=false;missed=0;clear();
      if(stage==='rain')mark('rain_view');
    }else if(stage==='honey'||stage==='lesson'){nectar.update(expanded?null:stage);say();}
  }
  // One short instruction anchored to the object. Its label has the same
  // action as the object and disappears when the next decision is a spell.
  function point(){
    const pin=get('.yard-point');
    const waiting=(stage==='honey'||stage==='lesson')&&production(read(),0).pending>0;
    pin.hidden=!anchor||!!confirm||!!selected||!!drag?.moved||waiting;
    if(pin.hidden)return;
    const {x,y,w}=anchor;
    let label=stage==='apprentice'?'Продать мёд · '+honeyPrice(read())+' мон.':prompts[stage];
    if(armed)label=({rain:'На каплю',barrel:'На камень',ice:'На стенку печи'})[stage]||label;
    if(pin.textContent!==label)pin.textContent=label;
    const side=x>w*.68?-1:x<w*.30?1:0;
    const below=!side&&y<169;
    const left=side>0?x+41:side<0?x-42:x;
    const top=Math.max(84,side?y-20:below?y+42:y-91);
    pin.dataset.direction=side>0?'right':side<0?'left':below?'below':'above';
    const pos='translate('+Math.round(left)+'px,'+Math.round(top)+'px)';
    if(pin.style.transform!==pos)pin.style.transform=pos;
  }
  function locate(pos,w,h){
    const b=get('.yard-return');
    const off=!pos||pos.x<20||pos.x>w-20||pos.y<51||pos.y>h-Math.min(h*.29,174);
    if(b.hidden===off)b.hidden=!off;
    if(off){anchor=null;get('.yard-point').hidden=true;}
    else if(!anchor||anchor.x!==pos.x||anchor.y!==pos.y||anchor.w!==w){
      anchor={x:pos.x,y:pos.y,w};point();
    }
    if(!off||!pos)return;
    const text=labels[destination[stage]];
    if(b.lastElementChild.textContent!==text)b.lastElementChild.textContent=text;
    b.firstElementChild.style.transform='rotate('+Math.atan2(pos.y-h*.45,pos.x-w/2)+'rad)';
  }
  function sync(){
    const active=!!stage&&!expanded;
    hud.classList.toggle('in-yard',active);
    root.hidden=!stage;
    root.classList.toggle('yard-expanded',expanded);
    const toggle=get('.yard-fold');
    toggle.textContent=openVillage(read())?'⤺':expanded?'К чарам':'☰';
    toggle.setAttribute('aria-label',openVillage(read())?'Вернуться во двор':expanded?'Вернуться к чарам':'Показать все действия');
    nectar.update(active?stage:null);
    if(!active){model=null;world()?.setYard(null);return;}
    model={stage,chosen:drag?.target||selected,armed,locate,apply,clear};
    world()?.setYard(model);
    const s=read(),slots=get('.yard-spells');
    get('.wax-paper').hidden=confirm!=='letter';
    const hidden=!confirm&&!selected&&!inspected;
    slots.hidden=hidden;
    root.dataset.stage=stage;
    root.dataset.selected=selected||'';
    const meanings=selected==='basket'?{fire:'Согреть смолу',telekinesis:'Поднять крышку'}:selected==='rain'?{fire:'Испарить воду',telekinesis:'Вытянуть бубенчик'}:
      selected==='barrel'?{fire:'Нагреть',telekinesis:'Поднять',trial:'Облегчить'}:
      selected==='oven'?{fire:'Согреть стенку',telekinesis:'Сдвинуть лёд'}:{};
    let html='';
    const option=(id,text)=>'<button data-wax="'+id+'">'+text+'</button>';
    if(confirm==='mentor')html=option('hire','Обучить Асю · 60 мон.')+option('back','Позже');
    else if(confirm==='ward')html=option('grain','Нагреть зерно')+option('clay','Согреть глину');
    else if(confirm==='letter')html=option('spring','Идти к роднику')+option('back','Остаться');
    else if(confirm){
      const buyText=confirm==='25'?'Купить · 30 мон.':'Поставить · 45 мон. и смола';
      html=`<button data-deed="${confirm}">${buyText}</button><button data-back="1">Позже</button>`;
    }else{
      for(const [id,[name,file,color]] of Object.entries(arts)){
        if(id==='trial'?(!s.seal?.trial||s.seal.barrel):!s.magic[id])continue;
        html+=`<button type="button" data-charm="${id}" aria-pressed="${armed===id}" style="--tint:${color}"><img draggable="false" alt="" src="./assets/sprites/${file}.webp"><span>${meanings[id]||name}</span></button>`;
      }
    }
    if(slots.dataset.last!==html&&!drag){slots.innerHTML=html;slots.dataset.last=html;}
    say();
  }
  function say(){
    const talk=get('.yard-chat'),s=read();
    let line=notice||clues[stage];
    const baker=!notice&&['land','ice','honey','apprentice','mentor','swarm','lid'].includes(stage);
    if(openVillage(s)&&!notice&&stage==='swarm')line='Пчёлы задыхаются! Освободи рой, дам 20 монет и смолу для улья. Крышка примёрзла.';
    if(!openVillage(s)&&!notice&&stage==='land'&&s.seal.swarm==='paid')line='Рой спасён! За работу тебе 75 монет и смола. Поляна обойдётся в 30 монет, улей ещё в 45.';
    if(openVillage(s)&&!notice&&stage==='land')line='Поляну продают за 30 монет. Улей стоит ещё 45. Можешь накопить на всё сразу или выкупить землю сейчас.';
    if(!notice&&stage==='hive')line='Поляна твоя! Скрепим улей смолой. На работу плотника уйдёт 45 монет.';
    if(!notice&&stage==='lesson')line=production(s,0).pending?'Ася впервые ведёт рой. Помоги пчеле добраться до сияющих цветов.':'Получилось! Забери мёд для защиты деревни.';
    if(!notice&&stage==='honey'){
      const left=Math.ceil(production(s,0).pending/1000);
      line=left?'Печь снова греет. Первый мёд поспеет через '+left+' с. Пчёлы уже кружат над ульем.':'Можно собирать мёд! Загляни в улей слева.';
    }
    if(!notice&&stage==='apprentice')line='Моя племянница Ася услышала в сотах чей-то голос. Куплю мёд за '+honeyPrice(s)+' мон. Или оставь его для контрактов.';
    if(!notice&&stage==='mentor')line='Дядя купил мёд. В воске приказ заморозить посевы. Научишь меня защищать деревню? За обучение надо внести 60 монет.';
    if(nectar.active())line=(stage==='lesson'?'Мой первый рой! ':'Печь спасена! ')+'Веди пчелу по сияющим цветам. Можно касаться их по очереди.';
    const asya=stage==='mentor'||stage==='lesson';
    const portrait=asya?'economy/expansion/moonflower-bloom':baker?'v2/portraits/portrait_tikhon':'economy/world/cat';
    if(talk.dataset.face!==portrait){talk.dataset.face=portrait;talk.firstElementChild.src='./assets/'+portrait+'.webp';}
    const title=asya?'Ася':baker?'Тихон':'Уголёк';
    const words=title+'  ·  '+line;
    if(talk.lastElementChild.textContent!==words){
      talk.lastElementChild.replaceChildren(Object.assign(document.createElement('b'),{textContent:title+'  ·  '}),line);
    }
    const hint=nectar.active()?'Цветы · '+nectar.progress()+' · Без помощи ещё '+Math.ceil(production(s,0).pending/1000)+' с':
      confirm==='letter'?'Медная малиновка · влияние в деревне 100%':confirm==='ward'?'Если обжечь семена, они не взойдут':confirm?'В кошельке '+s.coins+' мон.':selected==='rain'?'Выбери один способ':selected==='barrel'?'Капля из флакона делает камень невесомым':
      selected?'Выбери чары':armed?'Коснись предмета на карте':
      stage==='barrel'&&inspected?'Во флаконе осталась капля волшебного дождя':
      stage==='ice'&&inspected?'Приложи огонь к краю печи':
      stage==='apprentice'?'Первый мёд собран · влияние 65%':stage==='lesson'?'Ася на пасеке · влияние 80%':'';
    get('.yard-bottom small').hidden=!hint;
    if(get('.yard-bottom small').textContent!==hint)get('.yard-bottom small').textContent=hint;
    point();
  }
  function play(action,site,kind='light',result=''){
    if(!dispatch({type:'SEAL',...action},{silent:true}))return false;
    sound?.play(kind==='trial'?'water':kind==='light'?'upgrade':'cast');
    world().yardEffect(site,kind,result,arts[kind]?.[2]||'#fff093');
    sync();return true;
  }
  function buy(id){
    if(id!==confirm||!['25','40'].includes(id))return;
    if(localTask(read(),0).reason){clear();show('story');return;}
    play({id:'deed',target:'0',step:id},'flowers');
  }
  function decide(id){
    if(id==='back')return openVillage(read())?leave():clear();
    if(confirm==='mentor'&&id==='hire')return play({id:'deed',target:'0',step:'65'},'baker');
    if(confirm==='ward'){
      if(id==='clay')return play({id:'deed',target:'0',step:'80',choice:'0'},'oven','fire');
      notice='Ростки свернулись от жара! Я отвёл пламя. Пусть тепло пройдёт сквозь стенки горшка.';return sync();
    }
    if(confirm==='letter'&&id==='spring'&&play({id:'wax-read'},'baker'))
      world().interact('shrine');
  }
  function apply(site,key=armed){
    if(!stage||expanded||nectar.active())return;
    const s=read();
    const tell=line=>{notice=line;sync();};
    clearTimeout(resetNotice);
    selected=armed=confirm=notice='';
    if(site==='mouth'&&!key)site='oven';
    if(!site){armed=key;return tell('Не долетело! Попробуй коснуться самого предмета.');}
    if(key){
      const miss=line=>{
        clearTimeout(resetNotice);
        resetNotice=setTimeout(()=>{if(stage&&!armed&&!selected&&!confirm&&!drag){notice='';say();}},5400);
        missed++;world().yardEffect(site,key,'miss',arts[key][2]);sound?.play('cast');tell(line);
      };
      if(site==='basket'){
        if(stage==='swarm'&&key!=='fire')return miss('Крышка не сдвинулась. Сначала растопи ледяную смолу.');
        if(stage==='lid'&&key!=='telekinesis')return miss('Довольно огня, там живые пчёлы! Попробуй поднять крышку.');
        return play({id:'swarm',spell:key},site,key);
      }
      if(site==='rain'&&key!=='trial')return play({id:'bell',spell:key},site,key,'bell');
      if(site==='barrel'){
        if(!s.seal?.bell)return miss('Слышишь звон над лужей? Это мой бубенчик, он застрял в капле.');
        if(key==='trial'||key==='telekinesis'&&s.magic.telekinesis>=2)
          return play({id:'barrel',choice:key==='trial'?'trial':'lift'},site,key,'release');
        return miss(key==='fire'&&!missed?'Обруч раскалился. Внутри кто-то живой! Как бы облегчить камень?':'Камень тяжёлый. Попробуй капнуть на него из голубого флакона.');
      }
      if(site==='mouth')return miss('Закваска зашипела! Я прикрыл её лопатой. Попробуй нагреть левую или правую стенку печи.');
      if(site==='oven'&&stage==='ice'){
        if(key!=='fire')return miss('Лёд врос в кирпичи. Тихон боится за закваску. Нужно тепло.');
        return play({id:'deed',target:'0',step:'50',spell:'fire'},site,key);
      }
      if(site==='crate'&&!s.seal.crate&&key==='telekinesis'&&s.magic.telekinesis>=2)
        return play({id:'crate',choice:'lift'},site,key);
      return miss(({pool:'Вода снова собирается в лужу и летит вверх.',crate:'Тяжёлый ящик. Пригодится Телекинез II или зелье лёгкости.',hive:'Тише, разбудишь пчёл! К улью лучше подойти без чар.',flowers:'Цветы тянутся к светлячкам. Тут можно поставить улей.',baker:'Тихон в испуге уронил пряник. Давай просто поговорим?',oven:'Печь уже горит. Пахнет свежим хлебом.'})[site]);
    }
    if(site==='basket'){
      inspected=true;selected=site;
      return tell(stage==='swarm'?'Смола на крышке застыла. Как её размягчить?':'Пчёлы зажужжали. Теперь крышку можно поднять.');
    }
    if(stage==='ward'&&site==='oven'){
      confirm='ward';return tell('В глиняном горшке замёрзло последнее зерно. Куда направишь огонь?');
    }
    if(site==='baker'){
      if(stage==='apprentice')return play({id:'wax-sale'},site);
      if(stage==='mentor'){
        if(s.coins<60)return openVillage(s)?leave():show('story');
        confirm='mentor';return tell('Я поведу второй рой. Будем собирать вдвое больше мёда, а пчёлы вернутся на минуту раньше.');
      }
      if(stage==='letter'){
        confirm='letter';return tell('Здесь твоя печать. Приказ от твоего имени, а дата… завтрашняя! Малиновка зовёт к роднику.');
      }
      if(stage==='baker'&&s.orders)return play({id:'deed',target:'0',step:'10'},site);
      if(stage==='baker')return show('story');
      return sync();
    }
    if(site==='flowers'&&['land','hive'].includes(stage)){
      const task=localTask(s,0);
      if(task.reason)return show('story');
      confirm=String(task.n);
      return tell(stage==='land'?'Выкупим эту поляну для пасеки?':'У плотника есть старый улей. Для починки нужна одна смола.');
    }
    if(site==='hive'){
      if(stage==='apprentice')return show('land/0');
      if((stage==='honey'||stage==='lesson')&&!production(s,0).pending)return play({id:'collect',target:'0'},site);
      return sync();
    }
    if(site==='crate')return show('crate');
    if(site==='flowers'||site==='pool')return sync();
    inspected=true;
    selected=site;
    tell(site==='rain'?'Огонь испарит воду. А телекинезом можно вытянуть сам бубенчик. Как попробуем?':site==='barrel'?(s.seal?.bell?'Огонь может обжечь того, кто внутри. Как снять камень с крышки?':'Кто-то стучит в такт бубенчику. Откуда этот звон?'):stage==='ice'?'По кирпичам ползёт лёд. Чем растопим его?':'Печь уже горит.');
  }
  return {update};
}
