import './communityFeatures.css';

function el(tag, label, cn) {
  const x = document.createElement(tag);
  if (label != null) x.textContent = label;
  if (cn) x.className = cn;
  return x;
}
function btn(label, onClick, className = 'secondary') {
  const x = el('button', label, className);
  x.type = 'button';
  x.addEventListener('click', onClick);
  return x;
}
const emblem = (value) => ['moon','lunar','crescent'].includes(value) ? '☾'
  : ['heather','forest','sprig'].includes(value) ? '❧' : '✧';
function errorMessage(error) {
  const text = String(error?.reason || error?.message || error || '');
  if (error?.code === 'PGRST202' || /PGRST202|schema cache|could not find.*function/i.test(text))
    return 'Ковены пока не подключены к базе этого теста.';
  if (/not_authenticated|unauthorized|authentication/i.test(text)) return 'Войди в аккаунт, чтобы открыть ковены.';
  if (/coven_full/i.test(text)) return 'Свободных мест не осталось.';
  if (/already.*member|already_in_coven/i.test(text)) return 'Сначала выйди из своего ковена.';
  if (/profile_required/i.test(text)) return 'Сначала создай имя в профиле игрока.';
  if (/coven_not_found/i.test(text)) return 'Этот ковен больше недоступен.';
  if (/not_joinable|coven_closed/i.test(text)) return 'Этот ковен не принимает новых участников.';
  return 'Не удалось связаться с ковенами. Попробуй ещё раз.';
}
export function mountCovenView(pane, {rpc}) {
  let alive = true, request = 0, list = null;
  const root = el('section', null, 'coven-view');
  const announcement = el('p', '', 'coven-status');
  announcement.setAttribute('role','status');
  const content = el('div', null, 'coven-content');
  root.append(content, announcement);
  pane.append(root);
  function paintList() {
    content.replaceChildren(el('p','Выбери один ковен. Вступить можно, если есть свободные места.','coven-caption'));
    if (!list?.available) {
      content.replaceChildren(el('p','Ковены пока закрыты.','coven-caption'));
      return;
    }
    const items = Array.isArray(list.covens) ? list.covens : [];
    if (!items.length) content.append(el('p','Открытых ковенов пока нет.'));
    for (const c of [...items].sort((a,b)=>Number(b.id===list.own_id)-Number(a.id===list.own_id))) {
      const row = el('article', null, 'coven-card');
      const flag = el('span', emblem(c.emblem), 'coven-flag');
      if(c.emblem==='moon') flag.classList.add('coven-flag-moon');
      flag.setAttribute('aria-hidden','true');
      const copy = el('div',null,'coven-card-copy');
      const own = c.is_member || c.id === list.own_id;
      copy.append(el('h3',c.name),el('p',own?'Твой ковен · '+c.member_count+'/'+c.capacity:'Участники: '+c.member_count+'/'+c.capacity));
      const link = btn('Подробнее',()=>open(c.id));
      link.setAttribute('aria-label','Подробнее о ковене «'+c.name+'»');
      copy.append(link);
      row.append(flag,copy); content.append(row);
    }
  }
  async function load() {
    const n=++request;
    announcement.textContent='Загружаю ковены…';
    try {
      const value=await rpc('economy_coven_list',{});
      if(!alive || n!==request) return;
      list=value; paintList(); announcement.textContent='';
    } catch (error) {
      if(!alive || n!==request) return;
      content.replaceChildren(btn('Обновить',load));
      announcement.textContent=errorMessage(error);
    }
  }
  function showDetail(c) {
    const goBack = btn('← Все ковены',()=>{paintList();announcement.textContent='';});
    const details = el('article',null,'coven-detail');
    const heading=el('h3',c.name);
    heading.tabIndex=-1;
    details.append(heading,el('p',c.description || 'У этого ковена пока нет описания.'),el('p','Участники: '+c.member_count+'/'+c.capacity));
    const own=c.is_member || c.id===list?.own_id;
    if (own) {
      const leave=btn('Выйти из ковена',()=>{
        const confirmation = el('div',null,'coven-confirm');
        confirmation.append(el('p','Выйти из ковена «'+c.name+'»?'),
          btn('Остаться',()=>{confirmation.replaceWith(leave);leave.focus();}),
          btn('Да, выйти',()=>change(c.id,'leave'),'primary'));
        leave.replaceWith(confirmation);
        confirmation.querySelector('button').focus();
      });
      details.append(leave);
    } else if (list?.own_id) {
      details.append(el('p','Чтобы вступить сюда, сначала выйди из своего ковена.'));
    } else if (c.joinable === false || c.member_count >= c.capacity) {
      details.append(el('p',c.member_count >= c.capacity?'Свободных мест нет.':'Набор закрыт.'));
    } else {
      details.append(btn('Вступить',()=>change(c.id,'join'),'primary'));
    }
    if (Array.isArray(c.members) && c.members.length) {
      const members=el('ul',null,'coven-members');
      for(const m of c.members) members.append(el('li',m.nickname));
      details.append(el('h4','Имена открытых профилей'),members);
    }
    content.replaceChildren(goBack,details);
    heading.focus({preventScroll:true});
  }
  async function open(id) {
    const n=++request;
    announcement.textContent='Загружаю ковен…';
    try {
      const value=await rpc('economy_coven_detail',{coven_id:id});
      if(!alive || n!==request) return;
      showDetail(value.coven??value); announcement.textContent='';
    } catch (error) {
      if(alive && n===request) announcement.textContent=errorMessage(error);
    }
  }
  async function change(id, verb) {
    const n=++request;
    const controls=[...content.querySelectorAll('button')];
    controls.forEach(x=>{x.disabled=true;});
    announcement.textContent='Сохраняю…';
    try {
      const result=await rpc('economy_coven_'+verb,{coven_id:id});
      if(!alive || n!==request) return;
      // Preserve the confirmed state even if the subsequent read fails.
      if(list) {
        const joined=verb==='join', card=result?.coven ?? result;
        list={...list,own_id:joined?id:null,covens:list.covens.map(c=>c.id!==id?c:{...c,...card,is_member:joined})};
      }
      paintList();
      announcement.textContent=verb==='join'?'Ты вступил в ковен.':'Ты вышел из ковена.';
      content.querySelector('button')?.focus({preventScroll:true});
    } catch (error) {
      if(alive && n===request) announcement.textContent=errorMessage(error);
    } finally {
      controls.forEach(x=>{x.disabled=false;});
    }
  }
  load();
  return ()=>{alive=false;request++;root.remove();};
}
