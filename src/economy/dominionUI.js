import {regions,schools,sealOf,dominion,localTask,production,contract,trialFor,study,phenomenon,paths,
  titles,itemNames,relics,specialties,tierNames,artPrice,garden,season,supply,featherBatch} from './dominion.js';
import {homeInventory} from './expansionInventory.js';
import {hasExpansionUpgrade as built} from './expansionEconomy.js';
import {apiaryLink,apiaryStep,createApiary} from './apiaryStory.js';
import './dominion.css';

const icon=name=>`<img alt="" src="./assets/sprites/icon_${name}.webp">`;
const button=(id,label,off=false,muted=false)=>`<button type="button" class="${muted?'secondary':'primary'}" data-action="pv/${id}" ${off?'disabled':''}>${label}</button>`;
const more=(id,label,desc,art)=>`<button class="pv-link" data-action="pv/${id}">${icon(art)}<span><b>${label}</b><small>${desc}</small></span><i>›</i></button>`;
const note=t=>t?`<div class="pv-note">${t}</div>`:'';
const meter=n=>`<div class="pv-bar"><i style="width:${n}%"></i></div>`;
const group=(...x)=>`<div class="pv-actions">${x.join('')}</div>`;
const explain=(t,body)=>`<h3>${t}</h3><p>${body}</p>`;
const wait=ms=>ms>=60000?Math.ceil(ms/60000)+' мин':Math.max(1,Math.ceil(ms/1000))+' с';
const seal=`<span class="pv-stamp"><img src="./assets/economy/world/robin.webp" alt=""></span>`;
const adjectives=['Янтарная','Медовая','Хрустальная','Лунная'];
const specimens=['ветвь','роса','лилия'];
const finds=Array.from({length:12},(_,i)=>adjectives[i%4]+' '+specimens[Math.floor(i/4)]);
const back=button('home','К владениям',false,true);
export function dominionLink(s){
  const d=dominion(s);if(!d)return '';
  return `<button class="pv-banner" data-action="pv/home">${seal}<span><b>Печать власти</b><small>${d.title} · ${d.pts} влияния</small></span><i>›</i></button>`;
}

export function createDominionUI({read,sheet,dispatch,toast,mark,track,closeSheet}){
  const story=createApiary({read,sheet,dispatch,mark,track,closeSheet,show});
  let route='',week=-1;
  function show(key){
    const s=read(),d=dominion(s);if(!d)return;
    const q=sealOf(s),inv=homeInventory(s),away=!!s.free.expansion.scene;
    const [page,id]=key.split('/');
    if(page==='story'){
      if(apiaryStep(s))track(true);
      story.present();return;
    }
    const open=(title,sub,html)=>sheet('pv-'+page+(page==='land'?id:''),title,sub,'<div class="pv">'+html+'</div>');
    const help=away?note('Сейчас ты в путешествии. Для дел усадьбы вернись в деревню.'):'';
    const contest=()=>more('garden','Сад трёх огней',q.week===season(s.now)?'Рекорд недели · '+q.best:'Состязание без боя','ember');
    if(page==='home'){
      const [event]=phenomenon(s).facts;
      const next=!q.bell?'Над крыльцом что-то звенит':!q.barrel?'Вода поднимает всё, чего касается':!q.crate?'На старом ящике мелькнул знак':'Записи о чудесах';
      open('Печать власти','Твой орден · '+d.title,
        apiaryLink(s)+`<div class="pv-banner">${seal}<span><b>${d.title}</b><small>${d.next?'Дальше · '+d.next:'Все земли носят печать малиновки'}</small></span></div>
        <div class="pv-stats"><span>${d.value}<small>Сила владений</small></span><span>${d.pts}<small>Влияние</small></span><span>${d.students}<small>Ученики</small></span></div>`+
        more('rain','Дождь наоборот',next,'drop')+
        more('atlas','Карта влияния','Филиалы · '+d.businesses+' · '+d.count+' из 9 земель под защитой','map')+
        more('school','Мастерство и котёл','Изучено приёмов · '+d.research+' из 12','alchemy')+
        (q.bell?more('event',event,phenomenon(s).ready?'Явление у дома':'Новое явление через '+wait(q.nextEvent-s.now),'seal'):'')+
        more('collection','Сокровищница','Реликвии и находки · '+(q.relics.length+q.variants.length)+' из 21','dust')+
        contest()+more('status','История ордена','Ступени роста и ученики','bundle'));
      return;
    }
    if(page==='status'){
      open('История ордена','Знак малиновки',
        note(d.count===9?'Уголёк: «Нам предлагали вернуть печать. А наши мастера уже сами учат весь мир».':d.count?'Гильдия теряет покровительство деревень. Совет вызвал тебя на переговоры.':'Гильдия отняла печать. Первой на нашей вывеске будет малиновка.')+
        titles.map((t,i)=>`<div class="pv-stat">${i<=d.tier?'✦':'◇'} ${t}<small>${i===d.tier?'Сейчас':i+1}</small></div>`).join('')+
        explain('Как растёт сила','Улучшения хозяйства дают по 100, каждый процент влияния — 10, ступень котла — 150, приём — 125, расширение филиала — 90, реликвия — 50, находка — 75.')+
        explain('Хартии ордена · '+d.charters,'Каждые пять контрактов приносят 50 дополнительных монет и 200 силы владений. Хартии остаются после завоевания всех земель.')+
        meter(q.deliveries%5*20)+
        explain('Ученики',regions.filter((r,i)=>q.bonds[i]>=80).map(r=>r[6]+' · '+r[0]).join('<br>')||'Подними влияние до 65% и пригласи первого ученика.')+back);return;
    }
    if(page==='atlas'){
      open('Карта влияния','Малиновка и Гильдия · '+d.pts+' из 900',
        note('Зелёный цвет — твоя доля. Медный — доля Гильдии. За время отдыха контроль не убывает.')+
        regions.map(([title,product,,,goal],i)=>{
          const n=d.influence[i];
          return `<button class="pv-land" data-action="pv/land/${i}"><strong>${title}<em>${n? n+'%':'◇'}</em></strong>${meter(n)}<small>${!n?goal:n===100?'Под защитой · '+product:n>=50?product+' · '+q.stock[i]+' шт.':localTask(s,i).title}</small></button>`;
        }).join('')+back);return;
    }
    if(page==='land'&&/^[0-8]$/.test(id)){
      const i=Number(id),[title,product,,,lock,story,student]=regions[i],t=localTask(s,i),n=t.n,p=production(s,i),job=contract(s,i),trial=trialFor(i);
      const cost=[t.price?t.price+' мон.':'',...Object.keys(t.need).map(k=>itemNames[k]+' × 1')].filter(Boolean).join(' · ');
      const submit='deed/'+id+'/'+n+'/';
      let pageBody=`<div class="pv-duel"><b>Твоя печать ${n}%</b><b>Гильдия ${100-n}%</b></div>${meter(n)}`;
      if(!n)pageBody+=note(lock)+explain('Что ждёт в экспедиции',story+' Местный товар — '+product.toLowerCase()+'.');
      else{
        pageBody+=help+explain(t.title,t.note);
        if(n===100)pageBody+=note('Реликвия · '+relics[i]+'. Совет признаёт твоё право на эту землю.');
        else if(n===50)pageBody+=note(t.reason)+group(...Object.entries(schools).filter(([k])=>s.magic[k]).map(([k,name])=>button(submit+k,name+' · '+({fire:'нагреть',life:'пробудить',astral:'увидеть след',telekinesis:'поднять'})[k],away,true)));
        else if(n===80)pageBody+=t.reason?note(t.reason):explain('Испытание',trial[0])+group(button(submit+'0',trial[1],away),button(submit+'1',trial[2],away,true));
        else pageBody+=note(t.reason)+button(submit+'ok',(cost?cost+' · ':'')+'Влияние до '+t.next+'%',away||!!t.reason);
        if(n>=50){
          const ready=p.pending?'Готово через '+wait(p.pending):q.stock[i]>=50?'Склад заполнен':'Забрать партию';
          pageBody+=explain(product,'На складе '+q.stock[i]+' из 50 · партия '+p.amount+' шт. за '+wait(p.duration)+'. '+(n>=80?student+' ведёт смену.':''))+
            group(button('collect/'+i,ready,away||!!p.pending||q.stock[i]>=50),button('land/'+i,'Обновить',false,true))+
            (p.level<4?button('expand/'+i+'/'+p.level,'+1 к партии · '+p.price+' мон.',away||s.coins<p.price,true):note('Мастерская полностью развита.'))+
            explain('Контракт № '+(job.number+1)+' · до хартии '+(5-job.number%5),product+' × '+job.quantity+' и '+itemNames[job.item]+' × 1. В запасе снадобий · '+(inv[job.item]||0)+'.')+
            button('order/'+i+'/'+job.number,'Передать за '+job.pay+' мон.',away||q.stock[i]<job.quantity||!inv[job.item]);
        }
      }
      open(title,i>=5?'Дальняя экспедиция':'Земли ордена',pageBody+group(button('atlas','К карте',false,true),back));return;
    }
    if(page==='rain'){
      mark?.('rain_view');
      let html=help;
      if(!q.bell)html+=`<div class="pv-scene">${icon('drop')}<strong>Дождь идёт вверх</strong></div>`+
        explain('Уголёк','«Вчера я потерял колокольчик в луже. А теперь слышу его над головой…»')+
        note('Вода поднимает металл. Колокольчик застрял в капле над крыльцом.')+
        '<details data-rain-hint><summary>Намёк Уголька</summary><p>«Можно потянуть за сам колокольчик. Или убрать воду. Что бывает с лужей на жаре?»</p></details>'+
        group(button('bell/fire','Испарить воду · Огонь I',away||!s.magic.fire),button('bell/telekinesis','Вытянуть металл · Телекинез I',away||!s.magic.telekinesis,true));
      else html+=note((q.bell==='fire'?'Капля испарилась, и колокольчик упал в траву.':'Колокольчик выскользнул из капли.')+' Уголёк снова звенит на каждом шагу.')+
        explain('Запись в гримуаре','Обратный дождь лишает предметы веса. '+(q.trial?'Пробный флакон поднимет крышку бочки.':'Пробный флакон уже использован.')+' Зелье «Лёгкое перо» · '+(inv.feather||0)+'.')+
        more('barrel','Старая бочка',q.barrel?'Светлячки освещают дом':'Из щели пробивается свет','ember')+
        more('crate','Ящик у стены',q.crate?'Под ним вырезана малиновка':'На камне виднеется резьба','bundle')+
        (q.barrel?more('shadow','Сбежавшая тень',q.shadow?'Мельник узнал свой силуэт':'Фонарь отбрасывает лишнюю тень','astral_lens'):'')+
        explain('Лёгкое перо','Образец дождя + лунная трава. Котёл даст '+featherBatch(s)[2]+' шт. '+(built(s,'roof')?'Водосток сам ловит дождь.':''))+
        (supply(s)?note('Образец собран. Открой рецепт у котла.'):button('sample',q.rainAt>s.now?'Дождь через '+wait(q.rainAt-s.now):'Набрать воды',away||q.rainAt>s.now))+
        group(button('rain','Обновить',false,true),'<button class="secondary" data-action="recipe-book">Рецепты</button>');
      open('Дождь наоборот','У крыльца · тайна дома',html+back);return;
    }
    if(page==='barrel'||page==='crate'){
      const box=page==='crate';
      open(box?'Старый ящик':'Старая бочка','Во дворе',help+(q[page]?note(box?'На камне старая малиновка. Кто жил здесь до нас?':'Каждую ночь светлячки возвращаются к твоему дому.'):
        note(box?'Ящик не сдвинуть с места. Под ним виднеется резьба.':'Крышку придавил камень. Изнутри доносится тихий стук.')+
        group(button('use/'+page+'/lift','Телекинез '+(s.magic.telekinesis>=2?'II':'I'),away),
          button('use/'+page+'/heat','Огонь',away,true),
          q.trial&&!box?button('use/'+page+'/trial','Пробный флакон × 1',away,true):'',
          inv.feather?button('confirm/'+page,(box?'Телекинез I + ':'')+'Лёгкое перо × 1',away||box&&!s.magic.telekinesis,true):''))+
        button('rain','К луже',false,true));return;
    }
    if(page==='confirm'&&['barrel','crate'].includes(id)){
      const crate=id==='crate';
      open('Применить зелье?',crate?'Ящик у стены':'Крышка бочки',
        note('Лёгкое перо × 1 · останется '+Math.max(0,(inv.feather||0)-1))+
        explain(crate?'Телекинез и капля':'Капля обратного дождя',crate?'Облегчи ящик, затем сдвинь его Телекинезом I.':'Облегчи камень на крышке, чтобы выпустить светлячков.')+
        group(button('use/'+id+'/elixir','Применить',away||!inv.feather||!!q[id]),button(id,'Отмена',false,true)));return;
    }
    if(page==='shadow'){
      open('Сбежавшая тень','У фонаря',help+(q.shadow?note('На мельнице снова стучит колесо. Теперь у мельника ровно одна тень.'):
        explain('Два силуэта','Уголёк замер. Его вторая тень продолжает молоть зерно. Как узнать, кого она ищет?')+
        group(button('unmask/echo','Астрал I · услышать эхо',away||!s.magic.astral),button('unmask/light','Светящийся состав × 1',away||!inv.lantern,true)))+
        button('rain','К луже',false,true));return;
    }
    if(page==='event'){
      const {facts:[title,body,k,item,verb],ready}=phenomenon(s);
      open(title,'Явление у дома',help+note(body)+
        (ready?group(...Object.entries(schools).filter(([key])=>s.magic[key]).map(([key,name])=>button('cast/'+key+'/'+q.cycle,name,away,true))):
          note('Новое явление через '+wait(q.nextEvent-s.now))+button('event','Обновить'))+
        '<details><summary>Намёк Уголька</summary><p>'+verb+'. Пригодится '+schools[k]+'. Награда · '+itemNames[item]+'.</p></details>'+back);return;
    }
    if(page==='collection'){
      const grid=(names,ids)=>'<div class="pv-grid">'+names.map((t,i)=>'<div class="'+(ids.includes(i)?'found':'')+'">'+
        (ids.includes(i)?'✦ '+t:'◇ '+(names===relics?regions[i][0]:'Не открыто'))+'</div>').join('')+'</div>';
      open('Сокровищница','Открыто '+(q.relics.length+q.variants.length)+' из 21',
        explain('Реликвии','Каждая земля под твоей защитой оставляет тебе один дар.')+grid(relics,q.relics)+
        explain('Редкости','Ищи их во время явлений у дома. Дух хаоса поможет в поисках.')+grid(finds,q.variants)+back);return;
    }
    if(page==='school'){
      const effects={fire:'Флаконы варятся на 2 с быстрее. За контракт платят на 3 монеты больше.',life:'На 2 мин раньше приходит новое явление.',astral:'Образец дождя появляется на минуту раньше.',telekinesis:'Погрузка и производство идут на 30 с быстрее.'};
      open('Мастерство','Усадьба · '+s.coins+' мон.',help+
        more('pot','Дух котла · '+q.art+' / 10',q.spec||'Улучшения и специализация','potion_mana')+
        note('После каждого явления вновь доступны все изученные чары. Для первого приёма нужна II ступень школы.')+
        Object.entries(schools).map(([k,name])=>{
          const st=study(s,k),level=q.mastery[k];
          const use='invoke/'+k+'/'+q.cycle;
          const spent=q.used[k]===q.cycle;
          const verb={fire:'Сократить варку на '+20*level+' с',life:'Увидеть узоры растений · до '+level,
            telekinesis:'Забрать партии · до '+2*level+' филиалов'};
          const action=k==='astral'?Array.from({length:level},(_,i)=>button(use+'/'+(i+1),
            'Призвать · '+phenomenon({...s,seal:{...q,shift:q.shift+i+1}}).facts[0],away||!phenomenon(s).ready,true)).join(''):
            button(use,verb[k],away||k==='fire'&&!(s.brewing?.readyAt>s.now),true);
          return explain(name+' · '+level+' / 3',st.title?'<b>'+st.title+'</b>. '+effects[k]:'Школа освоена.')+
            (level?note(paths[k][level-1])+(spent?note('Сила вернётся после явления'):action):'')+
            (st.title?note(st.reason||(!inv.dust?'Нужна руническая пыль':''))+button('study/'+k+'/'+st.level,
              'Изучить · '+st.price+' мон. и 1 пыль',away||!!st.reason||!inv.dust):'');
        }).join('')+group('<button class="secondary" data-action="grimoire">Гримуар</button>',back));return;
    }
    if(page==='pot'){
      const lock=!q.bell?'Спаси колокольчик':q.art>=8&&!d.students?'Пригласи ученика':q.art>=5&&!d.businesses?'Открой филиал':q.art>=2&&!s.bed?'Разбей грядку':'';
      const costs=['Ещё один флакон в партии','Новые приёмы обходятся дешевле','Находка при каждом явлении','Образец дождя раз в минуту'];
      open('Дух котла',q.art+' из 10 · '+s.coins+' мон.',help+meter(q.art*10)+
        explain('Лёгкое перо','Базовая варка · '+featherBatch(s)[2]+' шт. за '+featherBatch(s)[4]+' с до бонусов. Каждое улучшение сокращает варку. На IV ступени в партии появится ещё один флакон. На VI растёт добыча явлений, с IX чаще попадаются редкости.')+
        (q.art<10?note(lock)+button('art/'+q.art,tierNames[q.art]+' · '+artPrice(s)+' мон.',!!lock||away||s.coins<artPrice(s)):
          note('Первый выбор бесплатный. Смена духа стоит 90 монет.')+specialties.map((name,i)=>button('spec/'+i,name+' · '+costs[i],away||name===q.spec||!!q.spec&&s.coins<90,name!==q.spec)).join(''))+
        group(button('school','Мастерство',false,true),back));return;
    }
    if(page==='garden'){
      if(week!==season(s.now)){route='';week=season(s.now);}
      const g=garden(s.now,route),best=q.week===week?q.best:0;
      const lights=[0,1,2].map(j=>{
        const bit=1<<((j+3-g.layout)%3);
        return `<button class="pv-lamp ${g.lit&bit?'lit':''}" data-action="pv/turn/${j}" aria-label="Фонарь ${j+1}">${icon(g.lit&bit?'ember':'wick')}${bit===2?'У очага':'У цветов'}</button>`;
      }).join('');
      open('Сад трёх огней','Неделя · лучший результат '+best,
        note('Зажги три фонаря. Прямой огонь у цветов будит сад. Два зеркала могут отразить свет от очага, если повернуть их до зажигания.')+
        `<div class="pv-garden">${lights}</div>`+
        group(...['Левое','Правое'].map((t,i)=>button('turn/'+(i?'b':'a'),t+' зеркало · '+(g.mirrors&(1<<i)?'к цветам':'в небо'),false,true)))+
        note('Ходов '+g.moves+' / 14 · разбужено цветов '+g.awake+'. '+(g.all?'Результат '+g.score+'.':'Цена хода — 1 очко, цветка — 100.'))+
        (g.score>best?button('record','Сохранить рекорд · '+g.score):'')+
        group(button('reset','Сначала',false,true),back));return;
    }
  }
  function handle(key){
    const s=read(),q=sealOf(s),[id,arg,step,choice]=key.split('/');
    const play=(data,page)=>{if(dispatch({type:'SEAL',...data},{keep:true}))show(page);};
    if(id==='turn'||id==='reset'){
      if(id==='reset')route='';
      else if(route.length<14)route+=arg;
      else toast('Лимит ходов. Начни заново.');
      show('garden');return;
    }
    if(id==='chapter')return story.handle(arg);
    if(id==='record'){play({id:'garden',choice:route,step:String(week)},'garden');return;}
    if(id==='bell'){play({id,spell:arg},'rain');return;}
    if(id==='sample'){play({id},'rain');return;}
    if(id==='use'){
      if(step==='heat')return toast(arg==='crate'?'Дерево закоптилось. Нужна другая сила.':'Обруч нагрелся, внутри застучали громче.');
      if(step==='lift'&&s.magic.telekinesis<2)return toast('Слишком тяжело. Попробуй изменить вес.');
      play({id:arg,choice:step},arg);return;
    }
    if(id==='unmask'){play({id:'shadow',choice:arg},'shadow');return;}
    if(id==='invoke'){
      play({id,spell:arg,step,choice,orderId:arg==='fire'?s.brewing?.orderId:undefined},arg==='astral'?'event':'school');return;
    }
    if(id==='study'){play({id,spell:arg,step},'school');return;}
    if(id==='art'||id==='spec'){play(id==='art'?{id,step:arg}:{id,choice:specialties[Number(arg)]},'pot');return;}
    if(id==='cast'){
      if(phenomenon(s).facts[2]!==arg)return toast('Сила отозвалась, но явление осталось. Загляни в намёк.');
      play({id:'event',spell:arg,step},'event');return;
    }
    if(['deed','expand','collect','order'].includes(id)){
      play({id,target:arg,step,...(step==='50'&&id==='deed'?{spell:choice}:{choice})},'land/'+arg);return;
    }
    show(key);
  }
  function visit(key){
    const step=apiaryStep(read());
    show(step&&(key===step.apiary||key==='hive'||key==='rain'&&step.apiary==='barrel')?'story':key==='hive'?'land/0':key);
  }
  return {show,handle,visit,tick:story.tick};
}
