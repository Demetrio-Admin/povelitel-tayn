// First village story. Its cursor is a projection of the existing ledger.
// Never grant supplies, replay one-off effects or require a new save version.
import {sealOf,localTask,production,swarmJob,honeyPrice,villageReady,openVillage} from './dominion.js';
import {homeInventory} from './expansionInventory.js';

export function apiaryStep(s){
  if(!s.free?.expansion||s.free.expansion.scene)return null;
  const q=sealOf(s),n=q.bonds[0]||10;
  if((n>65&&!q.waxSale)||q.waxRead)return null;
  const step=(id,num,title,detail,cta)=>({id:'apiary-'+id,apiary:id,num,title,detail,cta});
  if(!q.bell)return step('rain',1,'Что звенит у крыльца?','Коснись капли с колокольчиком','Осмотреть каплю');
  if(!q.barrel)return step('barrel',2,'Кто стучит в бочке?','Открой бочку слева от крыльца','Осмотреть бочку');
  if(n===10)return step('baker',3,'Светлячки на свободе','Поговори с пекарем Тихоном','Поговорить с Тихоном');
  if(swarmJob(s))
    return q.swarm==='warm'?step('lid',4,'Освободи рой','Подними крышку телекинезом','К крышке'):
      step('swarm',4,'Заказ Тихона','Размягчи смолу на переноске','К пчёлам');
  if(n===25)return step('land',4,'Своя пасека',!villageReady(s)?(openVillage(s)?'Улучши хозяйство или магию':'Разбей грядку для лунной травы'):s.coins<30?'На участок не хватает '+(30-s.coins)+' мон.':'Выкупи поляну под ульи','Осмотреть поляну');
  if(n===40)return step('hive',5,'Первый улей',!homeInventory(s).resin?'Найди смолу для улья':s.coins<45?'До постройки не хватает '+(45-s.coins)+' мон.':'Поставь улей на своей поляне','Поставить улей');
  if(n===50)return step('ice',6,'Пекарня во льду','Сними чары Гильдии с печи','Спасти пекарню');
  if(n===100)return step('letter',7,'Восковое письмо','Медная малиновка хранит голос отправителя','Прочитать письмо');
  if(n===80){
    if(q.stock[0]>=2)return step('ward',7,'Защита деревни','Отогрей зерно, сохранив ростки','К печи');
    return step('lesson',7,'Первый урок Аси','Верни пчёл к улью и собери две порции мёда','На пасеку');
  }
  if(q.waxSale)return step('mentor',7,'Ася и письмо','Возьми Асю в ученицы за 60 монет','Взять Асю в ученицы');
  if(q.stock[0])return step('apprentice',7,'Ася нашла письмо','Тихон купит первый мёд за '+honeyPrice(s)+' мон.','Отнести мёд Тихону');
  const left=production(s,0).pending;
  return step('honey',7,'Первая партия мёда',left?'Мёд будет готов через '+Math.ceil(left/1000)+' с':'Забери мёд на своей пасеке','На пасеку');
}
const art={
  cat:'economy/world/cat',baker:'v2/portraits/portrait_tikhon',
  hive:'economy/late/hive',oven:'economy/late/bakery',
  robin:'economy/world/robin',resin:'sprites/icon_resin',coin:'sprites/icon_coin'
};
const img=id=>`<img alt="" src="./assets/${art[id]}.webp">`;
const btn=(action,text,sub=false)=>`<button type="button" class="${sub?'secondary':'primary'}" data-action="${action}">${text}</button>`;
const speak=(id,name,words)=>`<div class="pv-talk">${img(id)}<div><b>${name}</b><p>${words}</p></div></div>`;
const baker=text=>speak('baker','Пекарь Тихон',text);
const cat=text=>speak('cat','Уголёк',text);
const scene=(key,mode='')=>`<div class="pv-illustration ${mode}">${img(key)}</div>`;
const storyButton=(id,label,secondary)=>btn('pv/chapter/'+id,label,secondary);
const hint=(text,flag='')=>`<details ${flag}><summary>Намёк Уголька</summary><p>${text}</p></details>`;
const detail=text=>`<p class="pv-note">${text}</p>`;
const caption=(num,title)=>`<div class="pv-chapter-line" aria-label="Шаг ${num} из 7">${Array.from({length:7},(_,i)=>'<i class="'+(i<num?'done':'')+'"></i>').join('')}</div><h3>${title}</h3>`;
export function apiaryLink(s){
  const step=apiaryStep(s);
  return step?`<button type="button" class="pv-banner" data-action="pv/story">${img('cat')}<span><b>Мёд для Тихона · ${step.num}/7</b><small>${step.cta}</small></span><i>›</i></button>`:'';
}

export function createApiary({read,sheet,dispatch,mark,track,closeSheet,show}){
  const open=(num,title,body,pause=true)=>{
    sheet('pv-story','Мёд для Тихона','Родная деревня · '+num+' из 7',
      '<div class="pv pv-story">'+caption(num,title)+body+
      (pause?'<button class="pv-pause" data-action="pv/chapter/pause">Продолжить позже</button>':'')+'</div>');
  };
  function present(){
    const s=read(),step=apiaryStep(s);
    if(!step)return show('home');
    const q=sealOf(s),n=q.bonds[0]||10,part=step.apiary;
    const dialog=(title,body)=>open(step.num,title,body);
    if(['swarm','lid','lesson','ward','letter'].includes(part))
      return dialog(step.title,cat(step.detail+'.')+storyButton('map','Продолжить во дворе'));
    if(part==='mentor')return dialog('Восковое письмо',baker('Ася слышит голоса в воске. Возьмёшь её в ученицы?')+
      (s.coins<60?btn('village','Заработать на заказах'):storyButton('mentor','Взять Асю в ученицы · 60 монет')));
    if(part==='rain'){
      mark?.('rain_view');
      return dialog('Дождь летит вверх',cat('Пекарю Тихону нужен мёд для пряников. А лунная трава не цветёт без светлячков! Я пошёл их искать и потерял колокольчик.')+
        detail('В капле над крыльцом звенит медный колокольчик. Как достать его?')+
        (s.magic.fire?storyButton('fire','Огонь · испарить воду'):'')+
        (s.magic.telekinesis?storyButton('lift','Телекинез · вытянуть металл',true):'')+
        hint('Попробуй воздействовать на воду или на то, что в ней застряло.','data-rain-hint'));
    }
    if(part==='barrel'){
      return dialog('Под тяжёлой крышкой',cat('Слышишь? Внутри кто-то отвечает на звон!')+
        detail('Из щели бьёт золотой свет. Крышку придавил камень. В пробном флаконе осталась капля дождя, который летит вверх.')+
        (q.trial?storyButton('trial','Капнуть на камень · 1 флакон'):'')+
        storyButton('stone','Поднять камень · Телекинез '+(s.magic.telekinesis>=2?'II':'I'),true)+
        storyButton('warm','Прогреть обруч · Огонь',true)+
        '<p data-pv-feedback role="status"></p>');
    }
    if(part==='baker'){
      return dialog('Светлячки вернулись',baker('А вот и мои беглецы! Огоньки уже кружат над твоими цветами. Гильдия забрала мои ульи и теперь втридорога продаёт мне мёд.')+
        detail('Тихон предлагает открыть общую пасеку. Ты ставишь ульи, он берёт мёд для своих пряников.')+
        (s.orders?storyButton('10','Договориться с Тихоном'):detail('Чтобы Тихон доверил тебе дело, выполни первый заказ на доске.')+btn('village','Взять первый заказ')));
    }
    if(part==='land'||part==='hive'){
      const land=n===25,task=localTask(s,0),inv=homeInventory(s);
      const cost=`<div class="pv-cost">${img('coin')}${s.coins} / ${task.price} мон.${land?'':img('resin')+(inv.resin||0)+' / 1 смолы'}</div>`;
      const next=!villageReady(s)?(openVillage(s)?btn('homestead','Выбрать улучшение'):btn('project-bed','Выбрать место для грядки')):s.coins<task.price?btn('village','Заработать на заказах'):
        !land&&!inv.resin?btn('item-resin','Где найти смолу?'):
        storyButton(String(n),land?'Выкупить поляну · 30 мон.':'Поставить улей · 45 мон. и смола');
      return dialog(land?'Поляна у дома':'Земля твоя. Пора за дело',scene(land?'robin':'hive',land?'glade':'')+
        (land?baker('Староста согласен продать поляну рядом с домом. Зацветёт лунная трава, и пчёлам хватит нектара.'):
        cat('Я нашёл старый улей! Заплатим плотнику за починку, а щели заделаем смолой. Скоро у нас будет свой мёд.'))+
        cost+(task.reason?detail(task.reason):'')+next);
    }
    if(part==='ice'){
      return dialog('Гильдия нанесла ответный удар',scene('oven','frozen')+baker('Улей стоит, а мне нечем печь. Инспектор сковал печь льдом. Внутри живая закваска. Если перегреть её, хлеб уже не поднимется.')+
        storyButton('ember','Пустить огонь по стенкам')+storyButton('blast','Разжечь сильный огонь внутри',true)+
        '<p data-pv-feedback role="status"></p>');
    }
    if(part==='apprentice'){
      return dialog('Первый мёд в кладовой',scene('hive')+
        baker('Дай-ка попробовать капельку… Да у него вкус липового цвета! Ася, моя племянница, мечтает учиться у тебя. Возьмёшь её на пасеку?')+
        storyButton('sell','Продать Тихону одну порцию · '+honeyPrice(s)+' мон.')+
        (s.coins<60?btn('village','Заработать на заказах'):btn('pv/land/0','Встретиться с Асей'))+btn('close','Вернуться домой',true));
    }
    const p=production(s,0);
    dialog('В деревне снова пекут хлеб',scene('oven','warm')+baker('Корочка хрустит! Первый пряник твой. А за мёдом я теперь буду ходить к тебе.')+
      detail('Твоя пасека работает. В деревне за тебя уже 65%, за Гильдию 35%. На карте у крыльца появился улей.')+
      `<button class="primary" data-action="pv/chapter/take" data-pv-honey ${p.pending?'disabled':''}>${p.pending?step.detail:'Забрать первый мёд'}</button>`+
      btn('close','Посмотреть пасеку во дворе',true));
  }
  function handle(id){
    if(id==='pause'){track(false);closeSheet();return;}
    const s=read(),stage=apiaryStep(s)?.apiary;
    if(!stage)return show('home');
    const tell=text=>{const el=document.querySelector('[data-pv-feedback]');if(el)el.textContent=text;};
    const play=data=>dispatch({type:'SEAL',...data},{keep:true,silent:true});
    if(id==='map'){track(true);closeSheet();return;}
    if(stage==='apprentice'&&id==='sell'&&play({id:'wax-sale'}))return present();
    if(stage==='mentor'&&id==='mentor'&&play({id:'deed',target:'0',step:'65'}))return present();
    if(stage==='rain'&&['fire','lift'].includes(id)){
      if(!play({id:'bell',spell:id==='fire'?'fire':'telekinesis'}))return;
      open(1,'Дзинь! Колокольчик у кота',cat((id==='fire'?'Вода обратилась в пар, а колокольчик упал мне в лапы.':'Колокольчик выскользнул прямо из капли.')+' Слышишь стук у крыльца?')+
        detail('Ты ловишь ещё одну каплю во флакон. Вода тянет вверх всё, чего касается.')+
        storyButton('yard','Вернуться во двор к бочке'));
      return;
    }
    if(stage==='barrel'){
      if(id==='yard'){closeSheet();return;}
      if(id==='warm')return tell('Обруч горячий, а камень всё ещё на месте. Как сделать его легче?');
      if(id==='stone'&&s.magic.telekinesis<2)return tell('Камень тяжеловат. Уголёк лапой подталкивает к тебе флакон.');
      if(['trial','stone'].includes(id)&&play({id:'barrel',choice:id==='trial'?'trial':'lift'}))return present();
    }
    if(id&&({baker:'10',land:'25',hive:'40'})[stage]===id&&play({id:'deed',target:'0',step:id}))return present();
    if(stage==='ice'){
      if(id==='blast')return tell('Закваска зашипела. Ты вовремя гасишь пламя. Пусть тепло пройдёт сквозь глину.');
      if(id==='ember'&&play({id:'deed',target:'0',step:'50',spell:'fire'}))return present();
    }
    if(stage==='honey'&&id==='take'&&play({id:'collect',target:'0'})){
      return present();
    }
  }
  function tick(root){
    const button=root.querySelector('[data-pv-honey]');
    if(!button)return;
    const ms=production(read(),0).pending;
    button.disabled=ms>0;
    const label=ms?'Мёд будет готов через '+Math.ceil(ms/1000)+' с':'Забрать первый мёд';
    if(button.textContent!==label)button.textContent=label;
  }
  return {present,handle,tick};
}
