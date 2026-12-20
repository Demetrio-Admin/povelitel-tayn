import './yard.css';
import {localTask,production} from './dominion.js';
import {destination} from './yardArt.js';

const arts={
  fire:['Огонь','icon_fire','#ff984b'],
  telekinesis:['Телекинез','icon_telekinesis','#c3a3ff'],
  trial:['Капля','icon_potion_mana','#78efff']
};
const labels={rain:'Капля',barrel:'Бочка',baker:'Тихон',flowers:'Поляна',oven:'Печь',hive:'Пасека',crate:'Ящик',pool:'Лужа'};
const clues={
  rain:'Мой бубенчик застрял в капле над крыльцом. Достанешь?',
  barrel:'Дзинь! Из бочки ответили стуком. Камень тяжёлый, а эта капля поднимает всё вверх…',
  baker:'Светлячки на воле! Смотри, лунная трава расцвела. Кажется, пекарь хочет с тобой поговорить.',
  land:'Без этих цветов у меня нет мёда для пряников. Выкупим поляну слева под свою пасеку?',
  hive:'Поляна твоя! Здесь, среди цветов, самое место для улья.',
  ice:'Гильдия заморозила печь! Согрей её сбоку. Внутри живая закваска, ей огонь навредит.',
  apprentice:'Вот это мёд! Моя племянница Ася хочет работать у тебя. Она ждёт у улья.'
};
export function createYard({hud,world,read,dispatch,show,sound,mark}){
  let stage,selected,armed,notice,expanded=false,confirm='',drag,model,root;
  let missed=0;
  let resetNotice;
  function mount(){
    root=document.createElement('section');
    root.className='yard';root.setAttribute('aria-label','Волшебство во дворе');
    root.innerHTML=`<div class="yard-corners">
      <button type="button" class="yard-fold" aria-label="Показать все действия">☰</button>
      <button type="button" data-action="book" aria-label="Журнал"><img src="./assets/v2/ui/ui_icon_grimoire.webp" alt=""></button>
    </div>
    <button type="button" class="yard-return" hidden><span>➜</span> <b></b></button>
    <div class="yard-bottom">
      <div class="yard-chat"><img alt=""><p aria-live="polite"></p></div>
      <div class="yard-spells"></div>
      <small></small>
    </div>
    <div class="yard-drag" hidden></div>`;
    hud.append(root);
    get('.yard-return').onclick=()=>{clear();world().returnToYard();};
    get('.yard-fold').onclick=()=>{expanded=!expanded;clear();};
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
      if(b.dataset.back)clear();
    });
  }
  const get=sel=>root.querySelector(sel);
  function stop(){
    drag=null;
    get('.yard-drag').hidden=true;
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
      stage=next;missed=0;stop();clear();
      if(stage==='rain')mark('rain_view');
    }else if(stage==='honey')say();
  }
  function locate(pos,w,h){
    const b=get('.yard-return');
    const off=!pos||pos.x<20||pos.x>w-20||pos.y<51||pos.y>h-Math.min(h*.29,174);
    if(b.hidden===off)b.hidden=!off;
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
    toggle.textContent=expanded?'К чарам':'☰';
    toggle.setAttribute('aria-label',expanded?'Вернуться к чарам':'Показать все действия');
    if(!active){model=null;world()?.setYard(null);return;}
    model={stage,chosen:drag?.target||selected,armed,locate,apply,clear};
    world()?.setYard(model);
    const s=read(),slots=get('.yard-spells');
    let html='';
    if(confirm){
      const buyText=confirm==='25'?'Купить · 30 мон.':'Поставить · 45 мон. и смола';
      html=`<button data-deed="${confirm}">${buyText}</button><button data-back="1">Позже</button>`;
    }else{
      for(const [id,[name,file,color]] of Object.entries(arts)){
        if(id==='trial'?(!s.seal?.trial||s.seal.barrel):!s.magic[id])continue;
        html+=`<button type="button" data-charm="${id}" aria-pressed="${armed===id}" style="--tint:${color}"><img draggable="false" alt="" src="./assets/sprites/${file}.webp"><span>${name}</span></button>`;
      }
    }
    if(slots.dataset.last!==html&&!drag){slots.innerHTML=html;slots.dataset.last=html;}
    say();
  }
  function say(){
    const talk=get('.yard-chat'),s=read();
    let line=notice||clues[stage];
    const baker=!notice&&['land','ice','honey','apprentice'].includes(stage);
    if(!notice&&stage==='honey'){
      const left=Math.ceil(production(s,0).pending/1000);
      line=left?'Печь снова греет. Первый мёд поспеет через '+left+' с. Пчёлы уже кружат над ульем.':'Можно собирать мёд! Загляни в улей слева.';
    }
    const portrait=baker?'v2/portraits/portrait_tikhon':'economy/world/cat';
    if(talk.dataset.face!==portrait){talk.dataset.face=portrait;talk.firstElementChild.src='./assets/'+portrait+'.webp';}
    const title=baker?'Тихон':'Уголёк';
    const words=title+'  ·  '+line;
    if(talk.lastElementChild.textContent!==words){
      talk.lastElementChild.replaceChildren(Object.assign(document.createElement('b'),{textContent:title+'  ·  '}),line);
    }
    const hint=confirm?'В кошельке '+s.coins+' мон.':selected?labels[selected]+' · выбери чары':armed?arts[armed][0]+' · коснись цели или отмени повторным касанием':
      ({baker:'Коснись пекаря у цветов',land:'Осмотри цветущую поляну',hive:'Коснись цветов, чтобы поставить улей',apprentice:'Коснись улья',honey:'Мёд можно забрать из улья'}[stage]||'Перетащи чары на предмет или выбери их касанием');
    if(get('small').textContent!==hint)get('small').textContent=hint;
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
  function apply(site,key=armed){
    if(!stage||expanded)return;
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
    if(site==='baker'){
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
      if(stage==='honey'&&!production(s,0).pending)return play({id:'collect',target:'0'},site);
      return sync();
    }
    if(site==='crate')return show('crate');
    if(site==='flowers'||site==='pool')return sync();
    selected=site;
    tell(site==='rain'?'Можно испарить воду или вытянуть бубенчик из неё.':site==='barrel'?(s.seal?.bell?'На крышке камень. Капля из флакона поднимает всё вверх.':'Кто-то стучит в такт бубенчику. Откуда этот звон?'):stage==='ice'?'По кирпичам ползёт лёд. Чем растопим его?':'Печь уже горит.');
  }
  return {update};
}
