import './online.css';
import {createOnlineApi, createOnlinePlayer, readOnlineConfig} from './onlineApi.js';

const element=id=>document.getElementById(id);
const form=element('login'), workshop=element('workshop'), status=element('online-status');
const commandButtons=[...workshop.querySelectorAll('[data-command]')];
const known={
  revision_conflict:'На другом устройстве уже что-то изменилось. Состояние обновилось; проверь его перед новым действием.',
  request_id_reused:'Этот запрос нельзя использовать для другого действия. Состояние обновлено.',
  invalid_request:'Сервер не принял запрос.', invalid_action:'Это действие недоступно.',
  bag_full:'В сумке нет свободного места.', brew_busy:'В котле уже есть партия.',
  ingredient_complete:'Этот ингредиент уже собран.', batch_complete:'Партия уже готова к сдаче.',
  missing_ingredients:'Нужны трава и грибы по рецепту.', no_brew:'В котле нет партии.',
  not_ready:'Зелье ещё варится.', already_delivered:'Этот заказ уже выполнен.', missing_potion:'Сначала свари и забери зелье.',
  authentication:'Не удалось подтвердить вход. Проверь данные тестового аккаунта.',
  network:'Ответ сервера не получен. Не создавай новое действие; можно повторить тот же запрос.',
  protocol:'Не удалось прочитать ответ стенда. Возможно, схема базы ещё не установлена.',
  rate_limit:'Слишком много запросов. Подожди немного.',
  busy:'Запрос уже выполняется.', pending:'Сначала заверши предыдущий запрос.',
};
const success={gather_herb:'Трава в сумке.',gather_mushroom:'Гриб в сумке.',start_brew:'Варка началась.',
  collect_brew:'Зелье в сумке.',deliver_order:'Заказ сдан. Награда зачислена.'};
let api=null, player=null, busy=false, sample=null;
function note(message,error=false){
  status.textContent=message;
  status.toggleAttribute('data-error',error);
}
function left(s){
  if(!s?.brew||!sample)return null;
  return Math.max(0,Math.ceil((Date.parse(s.brew.ready_at)-sample.at-(performance.now()-sample.tick))/1000));
}
function redraw(){
  const s=player?.state;
  workshop.hidden=!s;
  for(const button of form.querySelectorAll('button,input'))button.disabled=busy;
  if(!s)return;
  for(const key of ['herb','mushroom','potion'])element(key).textContent=String(s.inventory[key]);
  for(const key of ['coins','xp'])element(key).textContent=String(s[key]);
  const {recipe:r,reward}=s, wait=left(s);
  element('recipe').textContent='Рецепт: трава × '+r.herb+', гриб × '+r.mushroom+' → зелье × '+r.potion+'. Варка: '+r.seconds+' с.';
  element('brew').textContent=wait===null?'Котёл свободен.':wait?'Варится: '+wait+' с.':'Партия готова к сбору.';
  element('order').textContent=s.order_delivered?'Заказ выполнен.':'Заказ: зелье × '+s.order_potions+' за '+reward.coins+' монет и '+reward.xp+' опыта.';
  const earned=(s.achievements||[]).flatMap(id=>({first_brew:['Первый настой'],first_order:['Первый покупатель']})[id]||[]);
  element('achievements').hidden=!earned.length;
  element('achievements').textContent=earned.length?'Достижения: '+earned.join(' · '):'';
  const made=!!s.brew||s.inventory.potion>=r.potion||s.order_delivered;
  const reasons={
    gather_herb:made||s.inventory.herb>=r.herb,
    gather_mushroom:made||s.inventory.mushroom>=r.mushroom,
    start_brew:made||s.inventory.herb<r.herb||s.inventory.mushroom<r.mushroom,
    collect_brew:!s.brew||wait>0,
    deliver_order:s.order_delivered||s.inventory.potion<s.order_potions,
  };
  for(const button of commandButtons)button.disabled=busy||!!player.pending||!!reasons[button.dataset.command];
  element('sync').disabled=busy||!!player.pending;
  element('retry').hidden=!player.pending;
  element('retry').disabled=busy;
  element('logout').disabled=busy;
}
async function run(fn,action=null){
  if(busy)return;
  busy=true;redraw();note('Связываюсь с тестовым сервером…');
  try {
    const r=await fn();
    sample={at:Date.parse(r.state.server_now),tick:performance.now()};
    note(r.ok?(r.replayed?'Сервер уже обработал этот запрос. Повторного начисления нет.':success[action]||'Состояние получено с сервера.'):
      known[r.code]||'Действие не подтверждено.',!r.ok);
  }catch(error){
    if(error?.kind==='authentication'){
      api?.signOut();player=null;form.hidden=false;
    }
    note(known[error?.kind]||'Не удалось получить подтверждение от сервера.',true);
  }finally{busy=false;redraw();}
}
try {
  const config=readOnlineConfig(import.meta.env);
  if(!config)note('Стенд не подключён. Нужен отдельный тестовый проект Supabase.');
  else {
    api=createOnlineApi({config});
    form.hidden=false;note('Войди с учётной записью из отдельного тестового проекта.');
    form.addEventListener('submit',event=>{
      event.preventDefault();
      if(busy)return;
      const email=form.elements.email.value.trim(),password=form.elements.password.value;
      form.elements.password.value='';
      run(async()=>{
        await api.signIn(email,password);
        player=createOnlinePlayer({api});
        const r=await player.read();
        if(r.ok)form.hidden=true;
        return r;
      });
    });
    for(const button of commandButtons)button.addEventListener('click',()=>{
      const action=button.dataset.command;
      run(()=>player.send(action),action);
    });
    element('sync').addEventListener('click',()=>run(()=>player.read()));
    element('retry').addEventListener('click',()=>run(()=>player.retry(),player.pending));
    element('logout').addEventListener('click',()=>{
      api.signOut();player=null;sample=null;form.hidden=false;
      note('Ты вышел. Прогресс остаётся на тестовом сервере.');redraw();
    });
    setInterval(()=>{if(player?.state?.brew)redraw();},1000);
  }
}catch{note('Настройка тестового подключения не прошла проверку. Рабочая игра не подключена.',true);}
