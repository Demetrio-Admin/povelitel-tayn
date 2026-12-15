import './expansionUI.css';
import { expansionStatus } from './expansionProgress.js';
import * as economy from './expansionEconomy.js';
import * as inventory from './expansionInventory.js';
import * as pets from './expansionFamiliars.js';

export const SCENES = Object.freeze({
  garden: { day:1, title:'Зачарованный сад Веды', entrance:'veda-garden', place:'Сад Веды', detail:'Поверни лунные зеркала к увядшему цветку.',
    clue:'Телекинезом поверни зеркала. Смотри, куда падает луч: оба должны освещать цветок.' },
  mill: { day:1, title:'Затихшая мельница', entrance:'mill', place:'Мельница Гордея', detail:'Направь воду к колесу.',
    clue:'Подвинь валуны к берегам и меняй заслонки. Проследи, из какого русла вода уходит мимо колеса.' },
  chamber: { day:1, title:'Тайная комната мельника', entrance:'chamber', place:'Тайная комната', detail:'Осмотри фреску и старую запись.',
    clue:'С рисунка на стене и из записи можно узнать порядок. Затем зажги Огнём отмеченные жаровни.' },
  forest: { day:2, title:'Лес, который забыл весну', entrance:'forest-gate', place:'Лесная тропа', detail:'Исследуй корни и найди Вереска.',
    clue:'Лунная линза различает скрытые следы. Расчистить переплетённые корни поможет Огонь, Телекинез и живой свет.' },
  swamp: { day:3, title:'Болота шепчущих огней', entrance:'swamp-gate', place:'Болотная тропа', detail:'Открой проходы и сравни отражения.',
    clue:'Капель помогает у воды, Вереск у корней. У стел смотри на отражения на воде, а не только на камни.' },
});
const DAY=['','Жизнь без печати','Лес, который забыл весну','Болота шепчущих огней'];
export const FAMILIARS=Object.freeze({
  kapel: { title:'Капель', role:'Водяной лисёнок', art:'./assets/economy/world/spring/fox-sit.webp', unlock:'Пробуди Спящий родник.', ability:'Чутьё, водные проходы и садовая роса.' },
  veresk: { title:'Вереск', role:'Лесной оленёнок', unlock:'Освободи Вереска в лесу.', ability:'Корневые тропы и восстановление леса.' },
  owl: { title:'Лунная сова', role:'Хранительница отражений', unlock:'Освободи сову в болотных руинах.', ability:'Астральные следы и скрытые знаки.' },
  salamander: { title:'Огненная саламандра', role:'Тестовый премиум', unlock:'Тестовая лавка.', ability:'Ручная помощь у котла.' },
  griffin: { title:'Серебряный грифон', role:'Тестовый премиум', unlock:'Тестовая лавка.', ability:'Чутьё на редкое сырьё и усиление сбора.' },
  dragon: { title:'Астральный дракон', role:'Тестовый премиум', unlock:'Тестовая лавка.', ability:'Находки среди астральных следов.' },
});
const art=id=>'./assets/economy/expansion/'+id+'.webp';
export const petImage=id=>FAMILIARS[id]?.art||art(id);
const escape=s=>String(s??'').replace(/[<>"'&]/g,c=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[c]));
const roman=n=>['','I','II','III','IV','V'][n]||'';
const cash=n=>Number(n||0).toLocaleString('ru-RU');
const secondary={secondary:true};
const emptySto={bagUsed:0,bagLimit:50,chestUsed:0,chestLimit:100,chestReady:false,chest:{},overflow:{},upgrades:[]};
export const hasExpansion=s=>!!s.free?.expansion;
export const expView=(s,now)=>hasExpansion(s)?expansionStatus(s,now):null;
export const expStorage=s=>hasExpansion(s)?inventory.storageStatus(s):null;
export const expGarden=(s,now)=>hasExpansion(s)?economy.expandedGardenStatus(s,now):null;
export const iconFile=id=>!id?'./assets/sprites/icon_bundle.webp':id.includes('/')?'./'+id.replace(/^\.\//,''):
  './assets/sprites/'+(id.startsWith('icon_')?'':'icon_')+id+(id.endsWith('.webp')?'':'.webp');
export const expHouse=(s,now)=>hasExpansion(s)?economy.expansionShop(s,now):null;
export function expItem(id) {
  const x = economy.expansionItemDefinitions?.[id];
  return x ? (typeof x==='string'?{title:x}:x) : null;
}

function readChest(obj){return Object.entries(obj||{}).filter(([,n])=>Number(n)>0)}
export function compactFamiliar(s,now) {
  const a=expView(s,now), id=a?.familiar?.active;
  if (!id || id==='kapel' || !FAMILIARS[id]) return '';
  const p=FAMILIARS[id];
  return `<button class="spring-control familiar-chip" data-action="exp-familiars" type="button" aria-label="${p.title} · Фамильяры">
    <img alt="" src="${petImage(id)}"><span><strong>${p.title}</strong><small>Сменить спутника</small></span></button>`;
}

export function createExpansionUI({read,now,clock,btn,actions,img,note,sheet,close,dispatch,walk,world,toast,itemImg,name,settings,saveSettings,workTasks,openKapel,openMainGarden,openRecipe}) {
  const a=()=>expView(read(),now());
  const sto=()=>expStorage(read())||emptySto;
  const shop=()=>expHouse(read(),now());
  const hero=()=>read().hero==='warlock'?'Колдун':'Ведьма';
  const heading=t=>`<h3 class="folio-heading">${t}</h3>`;
  const line=(t,small,status,key,pic,disabled=false)=>
    `<button type="button" class="folio-row exp-choice${disabled?' is-locked':''}" data-action="${key}" ${disabled?'disabled':''}>
      ${pic?img(pic):''}<span><strong>${escape(t)}</strong><small>${escape(small)}</small>${status?'<em>'+escape(status)+'</em>':''}</span><i aria-hidden="true">›</i></button>`;
  const section=(items)=>`<div class="folio-list">${items.join('')}</div>`;
  const status=(scene)=>a()?.scenes?.[scene];
  const sceneNow=()=>a()?.scene;
  const active=()=>a()?.familiar?.active;
  const canAct=(scene)=>sceneNow()===scene && !!status(scene)?.available && world()?.getScene?.()===scene;
  const transaction=(event,again)=>{if(dispatch(event,{keep:true,silent:true}))again?.();};
  const petSettings=(id)=>pets.expansionPetStatus?.(read(),id,now());
  let hintScene, hintCount=0;
  const taskLabel=(deadline,t=now())=>deadline>t?clock(deadline-t):'Готово';
  function workCue() {
    const tasks=workTasks(), t=now();
    const ready=tasks.filter(([, ,entry])=>entry.readyAt<=t);
    if(ready.length>1)return 'Готово: '+ready.length;
    if(ready.length)return ready[0][0]==='cauldron'?'Котёл готов':'Урожай готов';
    const next=tasks.reduce((best,row)=>!best||row[2].readyAt<best[2].readyAt?row:best,null);
    return next?(next[0]==='cauldron'?'Варка · ':'Грядка · ')+taskLabel(next[2].readyAt,t):'';
  }
  function workMarkup() {
    const tasks=workTasks();
    return !tasks.length?'':heading('В усадьбе')+'<div class="exp-work-list">'+tasks.map(([id,title,entry])=>
      `<button type="button" class="secondary" data-action="walk-${id}"><span>${title}</span> <b data-exp-task-time="${entry.readyAt}">${taskLabel(entry.readyAt)}</b></button>`).join('')+
      '</div><p class="small">Производство идёт и здесь. По нажатию ты вернёшься к выбранному месту, а ход испытания сохранится.</p>';
  }

  function displaySceneGoal() {
    const id=sceneNow();
    if(!id || !SCENES[id])return null;
    const d=SCENES[id], q=status(id), e=read().free.expansion;
    let detail=q?.done?'Испытание пройдено. Можно продолжить исследование.':q?.objective||d.detail;
    if(id==='chamber'&&!e.chamber.done){
      detail=e.chamber.mural&&e.chamber.record?'Зажги жаровни по записи мельника.':'Найди фреску и запись мельника.';
    }
    if(id==='forest'&&!e.forest.done){
      const f=e.forest;
      detail=!f.trace?e.lens.equipped?'Найди след Лунной линзой.':'Надень Лунную линзу в артефактах.'
        : !f.veresk?'Освободи Вереска: проведи свет по живым корням.'
        : !f.stones||!f.bramble?'Очисти корни Огнём и Телекинезом.'
        : !f.roots?'Позови Вереска к корневой сети.'
        : !f.restored?'Направь Жизнь в сердце дуба.':'Рассмотри болотный след у озеленевших корней.';
    }
    if(id==='swamp'){
      const f=e.swamp;
      detail=!f.water?'Позови Капеля, чтобы пройти через воду.'
        : !f.roots?'Позови Вереска, чтобы вырастить переправу.'
        : !f.reflected?'Сравни три знака с отражениями.'
        : !f.owl?'Освободи лунную сову.'
        : !f.echo?'Примени Астрал I к эху у руин.':detail;
    }
    return {title:d.title,detail,target:id};
  }
  function drawHUD(panel,placing,palette,atShrine) {
    const root=document.getElementById('eco-expansion');
    if(!root)return;
    const data=a(), id=data?.scene, activeScene=!!id;
    const app=document.getElementById('eco-app');
    if(id)app.dataset.scene=id;else delete app.dataset.scene;
    root.hidden=!data||!!panel||placing||(!activeScene&&(palette||atShrine));
    root.classList.toggle('in-scene',activeScene);
    const next=Object.entries(data?.scenes||{}).find(([,e])=>e.available&&!e.done);
    const shortcut=activeScene?`<button type="button" data-action="exp-hint" aria-label="Подсказка Уголька в этой локации">Намёк</button>
      <button type="button" data-action="exp-controls"><span class="exp-controls-title">Действия</span><small class="exp-work-cue" hidden></small></button>
      ${['forest','swamp'].includes(id)?'<button type="button" data-action="exp-familiars">Спутники</button>':''}
      <button type="button" data-action="exp-exit" aria-label="Вернуться в деревню">В деревню</button>`:
      `<button type="button" data-action="exp-travel">${next?'Приключения':'Карта приключений'} <span aria-hidden="true">›</span></button>`;
    if(root.dataset.markup!==shortcut){root.dataset.markup=shortcut;root.innerHTML=shortcut;}
    if(activeScene&&!root.hidden){
      const cue=root.querySelector('.exp-work-cue'), line=workCue();
      if(cue.textContent!==line)cue.textContent=line;
      cue.hidden=!line;
    }
  }
  function upcoming() {
    const data=a();if(!data)return '';
    const next=Object.entries(data.scenes).find(([,q])=>q.available&&!q.done);
    if(!next)return line('Первые три дня','История и открытые локации','Журнал','exp-travel',art('forest'));
    const [id,q]=next,d=SCENES[id];
    return line(d.title,q.objective||d.detail,'День '+d.day,'exp-go-'+id,art(id));
  }
  function journalMarkup() {
    if(!a())return '';
    return heading('Тайна Великой Печати')+section([upcoming()])+actions(
      btn('Путь по трём дням','exp-travel',secondary),
      a()?.lens?.owned?btn('Лунная линза','exp-gear',secondary):'');
  }
  function travel() {
    const data=a();if(!data)return;
    const body=[1,2,3].map(day=>
      heading('День '+day+' · '+DAY[day])+section(Object.entries(SCENES).filter(([,d])=>d.day===day)
        .map(([id,d])=>{
          const q=data.scenes[id], current=data.scene===id;
          const detail=q?.done?'Можно вернуться к находкам и источникам.':q?.objective||q?.intro||d.detail;
          return line(d.title,detail,current?'Ты здесь':q?.done?'Пройдено':q?.available?'Открыто':q?.reason||'Ещё закрыто','exp-go-'+id,art(id),!q?.available);
        }))).join('');
    sheet('exp-travel','Приключения',data.complete?'Первые три дня пройдены':'Глава I · Тайна Великой Печати',
      `<p class="small">Дни означают главы истории. Ждать смены настоящих суток не нужно. Котёл и грядки работают, пока тебя нет.</p>${body}
      ${note(data.complete?'Найдена улика Гильдии. След ведёт дальше, к новой территории. Продолжение появится позже.':'Выбери открытое место. Заказы, которые уже взяты, останутся в журнале.')}
      ${actions(data.lens?.owned?btn('Артефакты','exp-gear',secondary):'',
        data.lens?.owned&&!data.scenes.forest.available?btn('Изучить Огонь II','grow-fire',secondary):'',
        data.lens?.owned&&!data.scenes.forest.available?btn('Изучить Телекинез II','grow-tk',secondary):'',
        cluesReady()?btn('Записи и улики','exp-clues',secondary):'',btn('К журналу','book',secondary))}`);
  }
  function enter(scene,chosenRoute) {
    const q=status(scene);
    if(!q?.available){toast(q?.reason||'Место ещё закрыто.');return false;}
    if(sceneNow()===scene){close();return true;}
    const paths=(q.routes||[]).filter(r=>r.available);
    let route=chosenRoute;
    if(scene==='forest'&&!q.route) {
      if(!route && paths.length>1){
        sheet('exp-forest-route','Лесная тропа','Два прохода',
          note('Лунная линза подсказала тропу. Достаточно расчистить один проход.')+
          actions(...paths.map(p=>btn(escape(p.label||p.title),'exp-forest-route-'+p.id)),btn('Отойти','close',secondary)));
        return true;
      }
      route=route||paths[0]?.id;
    }
    close();
    const ok=dispatch({type:'EXP_ENTER',target:scene,...(route?{choice:route}:{})},{silent:true});
    if(ok){
      toast(SCENES[scene].detail);
    }
    return ok;
  }
  function leave() {
    if(!sceneNow())return true;
    close();
    const ok=dispatch({type:'EXP_EXIT'},{silent:true});
    if(ok)toast('Снова в деревне. Находки и шаги испытания сохранены.');
    return ok;
  }
  function go(scene){
    const q=status(scene);
    if(!q?.available)return;
    if(sceneNow()===scene){close();return;}
    close();
    if(sceneNow()&&!leave())return;
    if(!walk(SCENES[scene].entrance))toast('Путь к '+SCENES[scene].place.toLowerCase()+' пока не найден.');
  }
  function hint(){
    const scene=sceneNow();
    if(!scene)return;
    if(hintScene!==scene){hintScene=scene;hintCount=0;}
    const current=status(scene);
    hintCount++;
    world()?.hintScene?.();
    toast(hintCount>1 ? SCENES[scene].clue : current?.hint || current?.objective || SCENES[scene].detail);
  }
  function puzzle(event) {
    if(!event || !['EXP_PUZZLE','EXP_GATHER'].includes(event.type) || !canAct(event.target))return false;
    const ok=dispatch(event);
    if(ok && event.target==='swamp' && event.id==='herbalist')herbalist();
    return ok;
  }
  const actionId=(c,k)=>'exp-act-'+c.id+'-'+k.id;
  function sceneControls() {
    const scene=sceneNow(),q=status(scene);
    if(!scene || !q)return;
    const controls=q.controls||[],resources=q.resources||[];
    const parts=controls.map(c=>{
      const choices=c.choices||[];
      return `<div class="exp-ritual-control"><strong>${escape(c.label||c.title||c.id)}</strong>
        <small>${escape(c.available?(c.status||c.valueLabel||(c.solved?'Сделано':'')):c.reason||'Сделано')}</small>
        ${actions(...choices.map(k=>btn(escape(k.title||k.label||k.id),actionId(c,k),{secondary:true,disabled:!c.available||k.available===false})))}</div>`;
    });
    const pickups=resources.map(r=>line(r.title||name(r.item),r.ready?'Можно собрать':r.remainingMs?'Снова через '+clock(r.remainingMs):r.reason||'Закрыто',
      r.ready?'Собрать вручную':'', 'exp-gather-'+r.id,null,!r.ready));
    sheet('exp-controls',SCENES[scene].place,hero()+' · Действия на месте',
      `${workMarkup()}<p class="small">Можно взаимодействовать на самой карте или воспользоваться этими кнопками. Ошибочная попытка не отнимает ресурсы.</p>
       ${parts.join('')}${pickups.length?heading('Находки')+section(pickups):''}
       ${actions(scene==='mill'&&q.done?btn('Ручной помол','exp-process',secondary):'',
        scene==='forest'&&lifeRestoreReady()?btn('Жизнь II · пробудить сок','exp-life-restore',secondary):'',btn('Фамильяры','exp-familiars',secondary),a()?.lens?.owned?btn('Лунная линза','exp-gear',secondary):'',
        cluesReady()?btn('Записи и улики','exp-clues',secondary):'',btn('Вернуться в локацию','close',secondary))}`,{data:{scene}});
  }
  function handleSceneAction(key,panel,data){
    if(key==='exp-travel')travel();
    else if(key.startsWith('exp-go-') && Object.hasOwn(SCENES,key.slice(7)))go(key.slice(7));
    else if(key==='exp-exit')leave();
    else if(key==='exp-clues')clues();
    else if(key.startsWith('exp-forest-route-')&&panel==='exp-forest-route'){
      const route=key.slice(17);
      if(status('forest')?.routes?.some(r=>r.id===route&&r.available))enter('forest',route);
    } else if(key.startsWith('exp-hint-source-')&&sceneNow()){
      close();world()?.hintScene?.(key.slice(16));
    } else if(key==='exp-hint'){close();hint();}
    else if(key==='exp-controls')sceneControls();
    else if(key.startsWith('exp-act-') && panel==='exp-controls' && canAct(data?.scene)){
      for(const c of status(data.scene).controls||[]){
        const choice=(c.choices||[]).find(k=>key===actionId(c,k));
        if(choice && c.available){if(dispatch({type:'EXP_PUZZLE',target:data.scene,id:c.id,choice:String(choice.id)},{keep:true}))sceneControls();break;}
      }
    } else if(key.startsWith('exp-gather-') && panel==='exp-controls' && canAct(data?.scene)){
      const r=status(data.scene).resources?.find(q=>q.id===key.slice(11));
      if(r?.ready && dispatch({type:'EXP_GATHER',target:data.scene,id:r.id},{keep:true}))sceneControls();
    } else return false;
    return true;
  }
  function encounter(id){
    if(!a())return false;
    const scene=Object.entries(SCENES).find(([,v])=>v.entrance===id)?.[0];
    if(scene){enter(scene);return true;}
    if(id==='house-chest'){storage('chest',true);return true;}
    if(id==='familiar'){collection();return true;}
    if(id==='bog-herbalist'){herbalist();return true;}
    if(id==='bed2'||id==='bed3'){garden(id);return true;}
    return false;
  }
  function capacityMarkup() {
    if(!a())return '';
    const q=sto(), count=q.bagUsed / q.bagLimit;
    return `<div class="exp-capacity${count>=1?' is-full':''}">
        <strong>Сумка · ${q.bagUsed}/${q.bagLimit}</strong>
        <progress value="${Math.min(q.bagUsed,q.bagLimit)}" max="${q.bagLimit}" aria-label="Занято в сумке"></progress>
        <small>${q.overBy?'Старые вещи в безопасности. Освободи '+q.overBy+' ед. для нового сбора.':
          q.bagFree===0?'Сумка полна. Освободи место перед сбором.':'Свободно: '+q.bagFree+' ед.'}</small>
      </div>${actions(btn(q.chestReady?'К сундуку · '+q.chestUsed+'/'+q.chestLimit:'Сумка и хранилище','exp-storage',secondary),
        q.overflowUsed?btn('Вещи на хранении · '+q.overflowUsed,'exp-overflow'):'')}`;
  }
  function storage(tab='chest',atChest=false) {
    if(!a())return;
    const q=sto(), full=q.bagFree===0;
    const title={chest:'Домашний сундук',bag:'Запасы в сумке',overflow:'Вещи на хранении'}[tab];
    const stores={chest:q.chest,bag:read().inventory,overflow:q.overflow};
    const rules={chest:'Забрать в сумку',bag:'Оставить в сундуке',overflow:'Принять в сумку'};
    const mode={chest:'withdraw',bag:'deposit',overflow:'claim'}[tab];
    const space=mode==='deposit'?q.chestLimit-q.chestUsed:q.bagFree;
    const canUse=tab==='overflow'||(q.available&&atChest);
    const listed=canUse?readChest(stores[tab]).map(([id,n])=>
      `<button class="folio-row" type="button" data-action="store-${mode}-${id}" ${space?'':'disabled'}>
        ${itemImg(id)}<span><strong>${escape(name(id))}</strong><small>${rules[tab]}</small></span><i>${n} ед.</i></button>`):[];
    const nav=`<nav class="exp-tabs" aria-label="Разделы хранилища">
      ${['bag','chest','overflow'].map(key=>`<button type="button" class="secondary" data-action="storage-tab-${key}" aria-pressed="${tab===key}">${{bag:'Сумка',chest:'Сундук',overflow:'Ожидают'}[key]}</button>`).join('')}</nav>`;
    const detail=tab==='overflow'?'Здесь ждут награды и готовые изделия, которым не хватило места. Ничего не пропадает.'
      : q.chestReady ? 'Варка у дома учитывает сумку и сундук. На вылазке и для сдачи заказа нужны вещи в сумке.'
      : 'Сундук откроется после находки Лунной линзы, перед дорогой в лес.';
    const bag=q.upgrades?.find(u=>u.id==='bag'),chest=q.upgrades?.find(u=>u.id==='chest');
    sheet('exp-storage',title,`Сумка ${q.bagUsed}/${q.bagLimit} · Сундук ${q.chestUsed}/${q.chestLimit}`,
      nav+`<p>${detail}</p>`+
      (listed.length?section(listed):canUse?note('В этом разделе пока пусто.'):
        q.chestReady?actions(btn('Подойти к сундуку','exp-chest-walk')):'')+
      (canUse&&full&&mode!=='deposit'?note('В сумке нет свободных мест. Часть вещей можно оставить дома.'): '')+
      actions(bag&&!bag.final?btn('Сумка +10 · '+bag.price+' сапф.','store-expand-bag',secondary):'',
        chest&&!chest.final?btn('Сундук +25 · достижение','store-expand-chest',secondary):'',btn('К сумке','bag',secondary)),{data:{tab,atChest}});
  }
  function transfer(mode,id,atChest) {
    const q=sto(), from=mode==='deposit'?read().inventory:mode==='claim'?q.overflow:q.chest;
    const have=from?.[id]||0, available=mode==='deposit'?q.chestLimit-q.chestUsed:q.bagFree;
    if(!have || mode!=='claim' && (!q.available || !atChest))return;
    const title=mode==='deposit'?'Оставить в сундуке':'Забрать в сумку';
    const max=Math.min(have,available);
    const tab=mode==='deposit'?'bag':mode==='claim'?'overflow':'chest';
    sheet('exp-transfer',title,name(id),
      `<div class="item-summary">${itemImg(id)}<p>В наличии: ${have} ед.<br>Свободно в ${mode==='deposit'?'сундуке':'сумке'}: ${available} ед.</p></div>`+
      actions(btn('1 ед.','store-one',{disabled:!max}),btn('Всё, что поместится · '+max+' ед.','store-all',{disabled:!max}),
        btn('Назад','storage-tab-'+tab,secondary)),{data:{mode,id,tab,atChest}});
  }
  function expandStorage(id,atChest) {
    const q=sto().upgrades?.find(u=>u.id===id);
    if(!q||q.final)return;
    const currency=q.currency==='sapphire'?q.price+' сапфиров':'за достижение';
    const can=q.available&&(id==='bag'||atChest);
    sheet('exp-storage-upgrade',q.title,currency,
      note('Вместимость: '+q.limit+' → '+(q.limit+q.add)+' ед.')+
      (q.achievement?`<p>Достижение: «${escape(q.achievement)}».</p>`:'')+
      (!can?note(q.reason||'Сначала подойди к сундуку.'): '')+
      actions(btn(id==='bag'?'Расширить · '+currency:'Получить расширение','store-expand-confirm',{disabled:!can}),
        !atChest&&id==='chest'&&sto().chestReady?btn('К сундуку','exp-chest-walk',secondary):'',
        btn('Назад','storage-tab-chest',secondary)),{data:{id,step:q.step,atChest}});
  }

  function shopCurrency(o){return cash(o.price)+' монет';}
  function pinned() {
    const id=settings.expSaving;
    return id?shop()?.offers?.find(u=>u.id===id&&!u.owned&&!u.building):null;
  }
  function repairList() {
    const q=shop();if(!q)return '';
    const all=q.offers||[];
    const visible=all.filter(o=>o.building || o.day<=(q.day||1));
    const selected=pinned();
    const heroArt=q.stage!==undefined?img(art('house-'+Math.max(0,Math.min(2,(Number(q.stage)||0)-1)))):'';
    const badge=o=>o.owned?'Готово':o.building?'Строится':o.available?'Можно улучшить':o.reason;
    const rows=visible.length?section(visible.map(o=>line(o.title,o.effect||o.text||'Изменение усадьбы',o.owned?'Готово':shopCurrency(o)+' · '+badge(o),'exp-repair-'+o.id,null))):'';
    return heading('Облик и развитие усадьбы')+`<div class="exp-preview">${heroArt}<p><b>${escape(q.stageName||'Усадьба')}</b><br>Выбери, что даст больше пользы сейчас: ремонт, удобство производства или развитие магии.</p></div>`+
      (selected?note('Цель накопления: '+selected.title+' · '+shopCurrency(selected)):'')+rows;
  }
  function repair(id,notice='') {
    const q=shop(),o=q?.offers?.find(x=>x.id===id);
    if(!o)return;
    const combined=inventory.homeInventory(read());
    const cost=Object.entries(o.materials||{}).map(([k,n])=>`<span>${itemImg(k)} ${escape(name(k))} ${combined[k]||0}/${n}</span>`).join('');
    const image=o.icon?iconFile(o.icon):null;
    const built=o.owned||o.building;
    const showHouse=['floor','window','roof','facade'].includes(id);
    const stage=Math.max(0,Math.min(2,(Number(q.stage)||0)-1));
    const style=showHouse?`<div class="art-compare exp-house-compare"><div>${img(art('house-'+stage))}<strong>Сейчас</strong></div><b class="arrow">→</b>
      <div>${img(art('house-'+Math.min(2,stage+1)))}<strong>Следующая стадия</strong></div></div>`:image?`<div class="item-showcase">${img(image)}</div>`:'';
    sheet('exp-repair',o.title,built?o.building?'Работа начата':'Уже освоено':'Улучшения · День '+o.day,
      style+(notice?note(notice):'')+`<p>${escape(o.effect||o.text)}</p>
      ${o.building?`<p data-exp-build-time="${o.finishAt}">Осталось ${clock(o.finishAt-now())}</p>`:''}
      ${!built?`<p class="exp-cost">${shopCurrency(o)} · ${cash(read().coins)} в кошельке</p><div class="exp-materials">${cost}</div>
        ${o.buildMs?`<small>Работа: ${clock(o.buildMs)}. Можно уйти и продолжить игру.</small>`:''}` : ''}`+
      (!built&&!o.available?note(o.reason):'')+
      actions(o.id==='life'&&!built&&economy.lifeTrial?.(read())?.available?btn('Испытание Жизни','exp-life-trial'):'',
        !built?btn('Улучшить · '+shopCurrency(o),'exp-repair-buy',{disabled:!o.available}):'',
        !built?btn(settings.expSaving===id?'Не отслеживать':'Копить на это','exp-repair-pin',secondary):'',
        o.id==='workshop'&&o.owned?btn('Ручное измельчение','exp-process',secondary):'',btn('Все улучшения','homestead',secondary)),{data:{id}});
  }

  function equipment() {
    const lens=economy.artifactStatus?.(read())||a()?.lens;if(!lens)return;
    const tuning=shop()?.offers.find(o=>o.building&&['lens','artifact'].includes(o.id));
    sheet('exp-gear','Артефакты','1 слот · смена бесплатна',
      `<div class="exp-preview">${img('./assets/sprites/icon_astral_lens.webp')}
        <div><h3>Лунная линза ${roman(lens.tier)}</h3><p>${escape(lens.effect||'Показывает следы, скрытые магией.')} Её нельзя продать или потерять.</p></div></div>`+
      note(lens.owned?(lens.equipped?'Линза в активном слоте.':'Линза в коллекции. Перед поиском следов надень её.'):'Найди линзу за дверью в тайной комнате мельника.')+
      (tuning?`<p><b>${escape(tuning.title)}</b> · <span data-exp-build-time="${tuning.finishAt}">${clock(tuning.finishAt-now())}</span></p>`:'')+
      actions(lens.owned?btn(lens.equipped?'Убрать из слота':'Надеть линзу','exp-equip'):'',lens.owned?btn('Улучшения линзы',lens.tier>=2?'exp-repair-artifact':'exp-repair-lens',secondary):'',btn('К приключениям','exp-travel',secondary)));
  }
  function collection() {
    const f=a()?.familiar;if(!f)return;
    const keys=Object.keys(FAMILIARS);
    const visual=keys.filter(id=>!['salamander','griffin','dragon'].includes(id)||f.owned[id]).map(id=>{
      const t=FAMILIARS[id],owned=f.owned[id],selected=f.active===id;
      return `<div class="exp-pet-line${selected?' is-active':''}">
        ${img(petImage(id))}<div><strong>${t.title}</strong><small>${t.role} · ${selected?'Рядом':owned?'В коллекции':'Ещё не найден'}</small>
        <p>${owned?t.ability:t.unlock}</p></div>
        ${owned?actions(btn('Подробнее','exp-pet-'+id,secondary),
          !selected?btn('Позвать','exp-familiar-'+id):''):''}
        </div>`;
    }).join('');
    sheet('exp-familiars','Фамильяры','1 активный спутник · смена бесплатна',
      `<p class="small">Спутники помогают разными способами. Уголёк остаётся рядом и не занимает слот.</p>${visual}`+
      actions(btn('Тестовая лавка','premium',secondary),btn('Закрыть','close',secondary)));
  }
  function petCard(id,notice='') {
    const f=a()?.familiar,t=FAMILIARS[id];if(!t||!f?.owned?.[id])return;
    if(id==='kapel'){openKapel();return;}
    const v=petSettings(id)||{}, selected=f.active===id;
    const branches=Array.isArray(v.branches)?v.branches:Object.values(v.branches||{});
    const rows=branches.map(b=>{
      const u=b.next?.future?b.tiers?.[Math.max(0,b.level-1)]||b:b.next||b;
      const afford=u.available && !(u.owned||u.future);
      const text=b.effect+(b.level===1&&u.effect?' На II: '+u.effect:'');
      const requirements=Object.entries(u.materials||{}).map(([item,n])=>name(item)+' × '+n).join(', ');
      return `<article class="exp-pet-branch"><strong>${escape(b.title||u.title)}</strong><p>${escape(text)}</p>
        <small>${u.owned?'Освоено':u.future?'В разработке':[u.xp?'Опыт связи: '+u.xp:'',u.price?cash(u.price)+' монет':'',requirements].filter(Boolean).join(' · ')}</small>
        ${!u.owned&&u.reason?note(escape(u.reason)):''}
        ${b.ability&&!b.ability.available&&b.level>=2?note(escape(b.ability.reason)):''}
        ${afford?btn('Изучить · '+cash(u.price)+' монет','exp-pet-upgrade-'+b.id):''}</article>`;
    }).join('');
    sheet('exp-pet',t.title,selected?'Активный спутник':t.role,
      `<div class="exp-preview">${img(petImage(id))}<div><h3>Связь ${v.rankLabel||roman(v.rank)||'I'}</h3>
        <p>${v.xp!=null?cash(v.xp)+(v.nextXP?' / '+cash(v.nextXP):'')+' опыта связи. ':''}${t.ability}</p>
        ${v.charges?'<small>Осталось действий с ускорением: '+v.charges+'</small>':''}</div></div>`+
      (notice?note(notice):'')+rows+actions(...petActions(id,v,selected),!selected?btn('Позвать бесплатно','exp-familiar-'+id):'',
        id==='griffin'&&selected?btn('Открытые редкие источники','exp-griffin-sources',secondary):'',
        btn('Все 5 ступеней','exp-pet-tiers',secondary),
        v.boost?.available?btn('Обучение · '+v.boost.price+' сапф.','exp-pet-boost',secondary):'',
        btn('Все фамильяры','exp-familiars',secondary)),{data:{id}});
  }
  function petTiers(id){
    const t=FAMILIARS[id],v=petSettings(id);
    if(!t||!v?.owned)return;
    const rows=pets.PET_RANKS.map((xp,i)=>`<article class="familiar-tier${v.rank>=i+1?' is-reached':''}" data-familiar-tier="${i+1}">
      <span class="familiar-step">${roman(i+1)}</span><div><strong>${i===0?'При знакомстве':i===1?'Доступна в этой игре':'В разработке'}</strong>
      <small>${xp} опыта связи · ${i?cash(pets.PET_PRICES[i])+' монет за ветку':'Бесплатно'}</small></div></article>`);
    sheet('exp-pet-tiers','Ступени · '+t.title,'Цена за одну ветку',`<div class="familiar-timeline">${rows.join('')}</div>`+
      note('Опыт связи не расходуется. Сейчас действуют I и II. Остальные ступени показаны как план.')+
      actions(btn('К умениям','exp-pet-'+id,secondary)));
  }
  function griffinSources(){
    const v=petSettings('griffin');
    if(!v?.owned||!v.active)return;
    const aRows=Object.values(a().scenes).flatMap(q=>(q.resources||[]).filter(r=>!r.locked).map(r=>[q.id,r]));
    const lines=aRows.map(([area,r])=>line(r.title,SCENES[area].place,v.branches.vision.level>=2?
      r.ready?'Можно собрать':'Снова через '+clock(r.remainingMs):'Источник открыт',
      area===sceneNow()?'exp-hint-source-'+r.id:'exp-go-'+area));
    sheet('exp-griffin','Острый взор','Только уже открытые источники',
      (lines.length?section(lines):note('Грифон пока не видит открытых редких источников в расширении.'))+
      actions(btn('Назад к грифону','exp-pet-griffin',secondary)));
  }
  function lifeRestoreReady(){
    const s=read(),e=s.free?.expansion;
    return s.magic.life>=2 && e?.scene==='forest' && (e.nodes?.treesap||0)>now() && (e.economy.lastRestore===undefined||e.economy.lastRestore+300000<=now());
  }
  function brewHelper(){
    const b=petSettings('salamander')?.branches?.heat?.ability;
    return active()==='salamander'&&b?.available?btn('Жар сердца · −'+Math.ceil(b.savedMs/1000)+' с','exp-brew-heat',secondary):'';
  }
  function premiumMarkup() {
    if(!a())return '';
    const offers=economy.expansionPremium?.(read(),now())||[];
    return heading('Дополнения для теста')+
      `<p class="small">Все покупки локальные. Настоящих платежей, списаний с карты и покупок за ₽ здесь нет.</p>`+
      section(offers.map(o=>line(o.title,o.text||o.effect,
        o.owned?'Получено':o.available?(o.currency==='ruble'?cash(o.price)+' ₽ в плане · бесплатно в тесте':cash(o.price)+' сапф.') :o.reason,'exp-offer-'+o.id,
        FAMILIARS[o.id]?petImage(o.id):null)));
  }
  function premiumOffer(id) {
    const o=(economy.expansionPremium?.(read(),now())||[]).find(x=>x.id===id);if(!o)return;
    const isDemo=o.currency==='ruble';
    sheet('exp-offer',o.title,isDemo?cash(o.price)+' ₽ в проектном каталоге':'Цена: '+cash(o.price)+' сапф.',
      (FAMILIARS[id]?`<div class="item-showcase">${img(petImage(id))}</div>`:'')+`<p>${escape(o.text||o.effect)}</p>`+
      note(isDemo?'Это пробный доступ на этом устройстве. Платёж не создаётся и денег не спишут.':'Используются только заработанные в тесте сапфиры.')+
      (!o.available&&!o.owned?note(o.reason):'')+
      actions(o.owned?btn('Смотреть фамильяров','exp-familiars',secondary):btn(isDemo?'Попробовать · 0 ₽':'Получить · '+cash(o.price)+' сапф.','exp-offer-buy',{disabled:!o.available}),
        btn('К витрине','premium',secondary)),{data:{id}});
  }
  function petActions(id,v,selected){
    if(!selected)return [];
    return Object.values(v.branches||{}).filter(b=>b.ability).map(b=>btn(
      escape(b.title)+(b.ability?.savedMs>0?' · −'+Math.ceil(b.ability.savedMs/1000)+' с':''),
      'exp-pet-use-'+b.id,{secondary:true,disabled:!b.ability.available}));
  }
  function lifeTrial(){
    const t=economy.lifeTrial?.(read(),now());
    if(!t)return;
    const choices=t.choices||t.trial?.choices||[];
    sheet('exp-life','Жизнь II',t.title||'Урок древнего дерева',
      `<p>${escape(t.text||t.trial?.text||t.reason||'Сохрани живой росток.')}</p>`+
      actions(...choices.map(k=>btn(escape(k.title||k.label),'exp-life-choice-'+k.id,{disabled:t.available===false})),btn('К улучшению','exp-repair-life',secondary)));
  }
  function processSheet(){
    const q=shop(), allowed=q?.offers?.find(o=>o.id==='workshop')?.owned;
    const prep=economy.millStatus(read());
    sheet('exp-process','Ручное измельчение','Мастерская · корневой порошок',
      `<div class="item-summary">${itemImg('forestroot')}<p>1 живой корень → ${prep.amount} ед. порошка для новых рецептов.</p></div>`+
      (prep.reason||!allowed?note(prep.reason||'Сначала построй мастерскую.'): '')+
      actions(btn(prep.label||'Измельчить корень','exp-process-do',{disabled:!allowed||prep.available===false}),
        btn('К улучшениям','homestead',secondary)));
  }
  const growthName=id=>id==='herb'?'Лунная трава':name(id);
  function plot(id){
    const q=economy.expandedGardenStatus?.(read(),now());
    return (q?.plots||[]).find(p=>p.id===id);
  }
  function gardenExtra(id='bed') {
    const p=plot(id);if(!p)return '';
    const options=(p.plants||[]).filter(x=>id!=='bed'||x.id!=='herb').filter(x=>x.available||x.seed);
    const crop=p.crop, stage=crop||p;
    const controls=crop?[
      id!=='bed'||(p.item||crop.item)!=='herb'?btn('Собрать · '+growthName(p.item||crop.item),'exp-harvest-'+id,{disabled:!(p.ready??crop.readyAt<=now())}):'',
      p.canWater||p.water?.available?btn('Полить вручную · −'+Math.ceil((p.water?.savedMs||0)/1000)+' с','exp-water-'+id,secondary):'',
    ]:options.map(k=>btn(escape(k.title||growthName(k.item||k.id))+' · '+Math.ceil(k.ms/1000)+' с','exp-plant-'+id+'-'+(k.item||k.id),{secondary:true,disabled:k.available===false}));
    const waiting=crop&&(id!=='bed'||p.item!=='herb')&&stage.readyAt>now();
    if(!controls.some(Boolean)&&!waiting)return '';
    return `<div class="exp-ritual-control"><strong>${id==='bed'?'Новые семена и уход':p.title}</strong>
      ${!crop?options.filter(k=>!k.available).map(k=>'<small>'+escape(k.reason)+'</small>').join(''):''}
      ${waiting?`<small data-exp-build-time="${stage.readyAt}">${clock(stage.readyAt-now())}</small>`:''}
      ${actions(...controls)}</div>`;
  }
  function garden(id) {
    if(id==='bed'){openMainGarden();return;}
    const p=plot(id);if(!p)return;
    sheet('exp-bed',p.title,'Новые культуры',
      gardenExtra(id)+actions(btn('К улучшениям','homestead',secondary),btn('Закрыть','close',secondary)),{data:{id}});
  }
  const cluesReady=()=>!!a()?.memories?.length;
  function clues(){
    const notes=a()?.memories||[];
    sheet('exp-clues','Записи и улики','Тайна Великой Печати',notes.map(n=>note(escape(n.text))).join('')+
      actions(btn(sceneNow()?'Вернуться к действиям':'К карте',sceneNow()?'exp-controls':'exp-travel',secondary)));
  }
  function herbalist() {
    sheet('exp-herbalist','Болотная травница','Болота шепчущих огней',
      `<p>«Огни повторяют только часть правды. Настоящие знаки видны в воде. Посмотри, что стоит на земле, кто глядит в сумерках и что светит над ними».</p>`+
      actions(btn('К отражениям','close'),btn('Рецепты','walk-cauldron',secondary)));
  }
  function accessStorage() {
    const q=sto();
    storage(q.chestReady?'chest':'overflow',false);
  }

  function action(key,panel,data){
    if(!a())return false;
    if(handleSceneAction(key,panel,data))return true;
    if(key==='exp-storage')accessStorage();
    else if(key==='exp-life-restore'&&panel==='exp-controls'&&lifeRestoreReady())
      transaction({type:'ECON_LIFE_RESTORE',target:'treesap'},sceneControls);
    else if(key==='exp-brew-heat'&&panel==='recipe'){
      const ability=petSettings('salamander')?.branches?.heat?.ability;
      if(ability?.available)transaction({type:'PET_ABILITY',target:'salamander',id:'heat',orderId:ability.orderId},openRecipe);
    }
    else if(key==='exp-overflow')storage('overflow',false);
    else if(key==='exp-chest-walk'&&sto().chestReady){close();if(!walk('house-chest'))toast('Сундук стоит в доме. Подойди ближе.');}
    else if(key.startsWith('storage-tab-')&&['bag','chest','overflow'].includes(key.slice(12)))storage(key.slice(12),data?.atChest);
    else if(/^store-(deposit|withdraw|claim)-/.test(key)&&panel==='exp-storage'){
      const [,mode,id]=key.match(/^store-(deposit|withdraw|claim)-(.+)$/);
      transfer(mode,id,data.atChest);
    } else if((key==='store-all'||key==='store-one')&&panel==='exp-transfer'){
      const mode={deposit:'STORE_DEPOSIT',withdraw:'STORE_WITHDRAW',claim:'STORE_CLAIM'}[data.mode];
      if(mode)transaction({type:mode,item:data.id,choice:key.slice(6)},()=>storage(data.tab,data.atChest));
    } else if(/^store-expand-(bag|chest)$/.test(key)){
      expandStorage(key.slice(13),data?.atChest);
    } else if(key==='store-expand-confirm'&&panel==='exp-storage-upgrade'){
      transaction({type:'STORE_EXPAND',id:data.id,step:String(data.step)},()=>storage(data.id==='bag'?'bag':'chest',data.atChest));
    } else if(key==='exp-gear')equipment();
    else if(key==='exp-equip'&&panel==='exp-gear'){
      transaction({type:'EXP_EQUIP',id:'lunar-lens',choice:a().lens.equipped?'remove':'equip'},equipment);
    } else if(key==='exp-familiars')collection();
    else if(key==='exp-pet-tiers'&&panel==='exp-pet')petTiers(data.id);
    else if(key==='exp-griffin-sources')griffinSources();
    else if(key==='exp-pet-boost'&&panel==='exp-pet'){
      sheet('exp-pet-boost','Ускорить обучение?',FAMILIARS[data.id]?.title||'Фамильяр',
        note('+50% опыта связи за следующие пять новых успешных действий. Не истекает со временем, не заменяет задания.')+
        actions(btn('Потратить 20 сапфиров','exp-pet-boost-confirm'),btn('Назад','exp-pet-'+data.id,secondary)),{data});
    } else if(key==='exp-pet-boost-confirm'&&panel==='exp-pet-boost'){
      transaction({type:'PET_BOOST',target:data.id},()=>petCard(data.id,'Ускорение на 5 действий активно.'));
    } else if(key.startsWith('exp-pet-upgrade-')&&panel==='exp-pet'){
      transaction({type:'PET_UPGRADE',target:data.id,id:key.slice(16),step:'2'},()=>petCard(data.id,'Умение усилено.'));
    } else if(key.startsWith('exp-pet-use-')&&panel==='exp-pet'){
      const id=key.slice(12),ability=petSettings(data.id)?.branches?.[id]?.ability;
      if(ability?.available){
        const {step,orderId}=ability;
        const event={type:'PET_ABILITY',target:data.id,id,...(step!=null?{step}:{}),...(orderId!=null?{orderId}:{})};
        close();dispatch(event);
      }
    } else if(key.startsWith('exp-pet-')&&Object.hasOwn(FAMILIARS,key.slice(8))){
      petCard(key.slice(8));
    } else if(key.startsWith('exp-familiar-')&&Object.hasOwn(FAMILIARS,key.slice(13))){
      if(active()!==key.slice(13))transaction({type:'EXP_FAMILIAR',id:key.slice(13)},collection);
    } else if(key==='exp-life-trial')lifeTrial();
    else if(key.startsWith('exp-life-choice-')&&panel==='exp-life'){
      const response=economy.lifeTrial(read());
      transaction({type:'ECON_LIFE_TRIAL',choice:key.slice(16),step:String(response.step)},()=>{
        if(economy.lifeTrial?.(read())?.passed)repair('life','Испытание пройдено.');else lifeTrial();
      });
    } else if(key==='exp-repair-buy'&&panel==='exp-repair'){
      const u=shop()?.offers.find(o=>o.id===data.id);
      if(u?.plots?.length)sheet('exp-plot','Место для грядки','Выбери свободный участок',
        actions(...u.plots.map(p=>btn(({plot1:'Слева от дома',plot2:'Перед домом',plot3:'Справа от дома'})[p.id]||'Участок '+p.id,'exp-plot-'+p.id)),
          btn('Назад','exp-repair-'+data.id,secondary)),{data});
      else transaction({type:'ECON_BUY',id:data.id},()=>repair(data.id,'Работа оплачена.'));
    } else if(key.startsWith('exp-plot-')&&panel==='exp-plot'){
      transaction({type:'ECON_BUY',id:data.id,target:key.slice(9)},()=>repair(data.id,'Новая грядка готова.'));
    } else if(key==='exp-renovate'){
      sheet('exp-renovate','Обновить усадьбу','Ремонт, удобство и новые возможности',
        repairList()+actions(btn('Все улучшения','homestead',secondary)));
    } else if(key==='exp-repair-pin'&&panel==='exp-repair'){
      const id=data.id;
      settings.expSaving=settings.expSaving===id?null:id;
      if(settings.expSaving){settings.saving=null;settings.investmentVisible=true;}
      saveSettings();repair(id);
    } else if(key.startsWith('exp-repair-'))repair(key.slice(11));
    else if(key==='exp-process')processSheet();
    else if(key==='exp-process-do'&&panel==='exp-process')transaction({type:'ECON_PROCESS',id:'rootpowder'},processSheet);
    else if(key.startsWith('exp-offer-')&&key!=='exp-offer-buy')premiumOffer(key.slice(10));
    else if(key==='exp-offer-buy'&&panel==='exp-offer'){
      const id=data.id;
      if(id==='bag')expandStorage('bag',false);
      else {
        const o=(economy.expansionPremium?.(read(),now())||[]).find(x=>x.id===id);
        if(o?.available) {
          const event=o.currency==='ruble'?{type:'PET_DEMO',id}:id==='bondboost'?{type:'PET_BOOST',target:active()}:{type:'ECON_PREMIUM',id};
          transaction(event,()=>premiumOffer(id));
        }
      }
    } else if(key.startsWith('exp-plant-')&&(panel==='bed'||panel==='exp-bed')) {
      const [,id,item]=key.match(/^exp-plant-(bed[23]?)-(.+)$/)||[];
      if(id&&item)transaction({type:'ECON_PLANT',target:id,item},()=>garden(id));
    } else if(key.startsWith('exp-harvest-')&&(panel==='bed'||panel==='exp-bed')){
      const id=key.slice(12);transaction({type:'ECON_HARVEST',target:id},()=>garden(id));
    } else if(key.startsWith('exp-water-')&&(panel==='bed'||panel==='exp-bed')){
      const id=key.slice(10),p=plot(id);
      if(p?.crop)transaction({type:'ECON_WATER',target:id,step:String(p.crop.plantedAt)},()=>garden(id));
    } else return false;
    return true;
  }
  function tick(root) {
    if(!a())return;
    for(const node of root.querySelectorAll('[data-exp-task-time]')){
      const label=taskLabel(Number(node.dataset.expTaskTime));
      if(node.textContent!==label)node.textContent=label;
    }
    for(const node of root.querySelectorAll('[data-exp-build-time]')){
      const left=Math.max(0,Number(node.dataset.expBuildTime)-now()), text=left?'Осталось '+clock(left):'Готово';
      if(node.textContent!==text)node.textContent=text;
      const button=node.parentElement.querySelector('[data-action^="exp-harvest-"]');
      if(!left && button)button.disabled=false;
    }
  }
  return {drawHUD,displaySceneGoal,journalMarkup,travel,enter,leave,hint,puzzle,action,encounter,tick,
    capacityMarkup,repairList,shopPinned:pinned,active,collection,equipment,premiumMarkup,gardenExtra,garden,herbalist,brewHelper};
}
