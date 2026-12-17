import './socialTabs.css';

const polls = { chat: 12_000, mail: 20_000, rank: 45_000 };
const messages = {
  missing: 'Социальные функции ещё не подключены к базе.',
  guest: 'Войди в аккаунт, чтобы открыть этот раздел.',
  offline: 'Нет связи с сервером. Черновики остались на этой странице.',
  profile_required: 'Сначала выбери имя во вкладке «Профиль».',
  recipient_unavailable: 'Не удалось доставить письмо этому игроку. Проверь ник или выбери другого получателя.',
  message_not_found: 'Письмо больше недоступно. Обнови список.',
  invalid_body: 'Проверь длину и формат сообщения.',
  invalid_subject: 'Тема письма должна занимать одну строку, до 80 символов.',
  invalid_query: 'Введи не больше 24 символов для поиска.',
  chat_rate_limit: 'Сообщения отправляются не чаще одного раза в 3 секунды.',
  mail_rate_limit: 'Письма отправляются не чаще одного раза в 10 секунд.',
};
const titles = {
  chat: ['Общий чат', 'В общем чате пока тихо.'],
  mail: ['Игровая почта', 'Во входящих пока нет писем.'],
  rank: ['Рейтинг по опыту', 'В рейтинге пока никто не появился.'],
};
const stamp = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const integer = new Intl.NumberFormat('ru-RU');

function node(tag, className = '', text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}
function button(label, className = 'secondary', type = 'button') {
  const el = node('button', className, label);
  el.type = type;
  return el;
}
function status(className = 'social-status') {
  const el = node('p', className);
  el.setAttribute('role', 'status');
  return el;
}
function time(value) {
  const el = node('time');
  const date = new Date(value);
  if (value && Number.isFinite(date.getTime())) {
    el.dateTime = date.toISOString();
    el.textContent = stamp.format(date);
  }
  return el;
}
function text(value, fallback = '') {
  return typeof value === 'string' ? value : fallback;
}
function number(value, fallback = 0) {
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= 0 ? n : fallback;
}
function errorText(error) {
  if (navigator.onLine === false) return messages.offline;
  const code = error?.code, http = Number(error?.status), label = error?.reason || error?.message;
  if (typeof label === 'string' && Object.hasOwn(messages, label)) return messages[label];
  if (code === 'PGRST202' || http === 404) return messages.missing;
  if (http === 401 || http === 403 || code === '28000') return messages.guest;
  if (http === 429 || code === 'PT429') return 'Подожди немного и попробуй снова.';
  if (http >= 400 && http < 500) return 'Не удалось выполнить запрос. Проверь данные и попробуй снова.';
  return messages.offline;
}
const inbound = direction => ['in','incoming','inbox'].includes(direction);
const outbound = direction => ['out','outgoing','outbox'].includes(direction);
const byTime = (a,b) => (Date.parse(a.created_at)||0) - (Date.parse(b.created_at)||0);
const names = row => text(row.nickname, 'Игрок');
function field(label, value, max, multiline = false) {
  const group = node('label', 'social-field', label);
  const input = node(multiline ? 'textarea' : 'input');
  if (multiline) input.rows = 3;
  input.maxLength = max; input.required = true; input.value = value;
  group.append(input);
  return [group, input];
}

/** One mounted tab at a time; drafts live only in this page/account instance. */
export function createSocialTabs({ api, afterChange = () => {} } = {}) {
  const drafts = { chat: '', mail: { recipient: '', subject: '', body: '' } };
  const writes = new Set();
  let active, folder = 'in', composing = false;
  const guest = !api || api.isGuest === true;
  const opened = new Set(), read = new Set(), reading = new Set();

  function mounted(v) { return active === v && v.host.isConnected; }
  function visible(v) { return mounted(v) && !document.hidden && !v.host.closest('[hidden]'); }
  function connected() { return !guest && navigator.onLine !== false; }
  function notify(v, type) {
    // A listener must not turn a successful write into a displayed error.
    try { Promise.resolve(afterChange({ tab:v.tab, type })).catch(() => {}); } catch { /* optional observer */ }
  }
  function schedule(v, delay = polls[v.tab]) {
    clearTimeout(v.timer);
    if (connected() && visible(v)) v.timer = setTimeout(() => refresh(v), delay);
  }
  function inputs(v) {
    const busy = writes.has(v.tab);
    for (const control of v.actions) control.disabled = !connected() || busy;
    v.refresh.disabled = !connected() || v.fetching;
  }
  async function refresh(v, manual = false) {
    if (!visible(v) || v.fetching) return;
    if (!connected()) {
      v.state.textContent = guest ? messages.guest : messages.offline;
      inputs(v);
      return;
    }
    clearTimeout(v.timer);
    v.fetching = true; inputs(v);
    if (manual || !v.rows) v.state.textContent = 'Обновляем…';
    let delay = polls[v.tab];
    try {
      const result = await api[v.tab]();
      if (!mounted(v)) return;
      if (!Array.isArray(result)) throw new Error('incomplete');
      v.rows = result.filter(row => row && typeof row === 'object').slice(0,100);
      v.draw();
      v.state.textContent = manual ? 'Обновлено.' : '';
    } catch (error) {
      if (mounted(v)) {
        v.state.textContent = errorText(error);
        if (!v.rows) v.list.replaceChildren(node('p','social-empty','Список пока недоступен.'));
      }
      delay = Math.max(delay, 30_000);
    } finally {
      v.fetching = false;
      if (mounted(v)) {
        inputs(v);
        if (v.refreshAfter) { v.refreshAfter = false; void refresh(v); }
        else schedule(v, delay);
      }
    }
  }
  async function write(v, type, work, committed) {
    if (!visible(v) || !connected() || writes.has(v.tab)) return;
    writes.add(v.tab);
    inputs(v); v.notice.textContent = 'Отправляем…';
    try {
      await work();
      committed();
      if (mounted(v)) {
        v.notice.textContent = type === 'chat' ? 'Сообщение отправлено.' : 'Письмо отправлено.';
        // An older poll may finish first. Its result cannot duplicate a
        // send; immediately read again only once that request has settled.
        if (v.fetching) v.refreshAfter = true; else void refresh(v);
      }
      notify(v, type);
    } catch (e) {
      if (mounted(v)) v.notice.textContent = errorText(e);
    } finally {
      writes.delete(v.tab);
      if (active) inputs(active);
    }
  }
  function init(v) {
    const controls = node('div', 'social-toolbar');
    const heading = node('h3', 'social-heading', titles[v.tab][0]);
    const refreshButton = button('Обновить','secondary social-refresh');
    refreshButton.addEventListener('click', () => refresh(v, true));
    controls.append(heading, refreshButton);
    v.state = status('social-status social-fetch-status');
    v.notice = status();
    v.list = node('div', 'social-feed');
    v.list.tabIndex = 0;
    v.list.setAttribute('role', 'region');
    v.list.setAttribute('aria-label',titles[v.tab][0]);
    v.list.append(node('p','social-empty','Загружаем…'));
    v.refresh = refreshButton; v.actions = [];
    v.panel.append(controls,v.state,v.list,v.notice);
  }
  function chat(v) {
    const form = node('form','social-form social-chat-form');
    const [label, body] = field('Сообщение в общий чат',drafts.chat,300);
    const send = button('Отправить','primary','submit');
    const latest = button('К новым сообщениям','secondary social-latest');
    latest.hidden = true;
    const bottom = () => v.list.scrollHeight - v.list.clientHeight - v.list.scrollTop < 34;
    latest.addEventListener('click',()=>{
      v.list.scrollTop = v.list.scrollHeight;
      latest.hidden = true;
    });
    v.list.addEventListener('scroll',()=>{ if (bottom()) latest.hidden = true; },{passive:true});
    v.list.after(latest);
    body.addEventListener('input',()=>{ drafts.chat=body.value; });
    form.addEventListener('submit',e=>{
      e.preventDefault();
      const value=body.value.trim();
      if (!value) { v.notice.textContent='Напиши сообщение.'; return; }
      void write(v,'chat',()=>api.chatSend(value),()=>{
        if (drafts.chat.trim()!==value) return;
        drafts.chat='';
        if (active?.tab==='chat' && active.clear) active.clear(value);
      });
    });
    v.clear = value => { if (body.value.trim()===value) body.value=''; };
    v.actions.push(send);
    form.append(label,send); v.panel.append(form);
    v.draw=()=>{
      const rows = [...v.rows].sort(byTime), mark = JSON.stringify(rows);
      if (mark===v.mark) return;
      const follow = !v.mark || bottom();
      const first = [...v.list.children].find(r=>r.offsetTop+r.offsetHeight>v.list.scrollTop);
      const anchor = first?.dataset.message, offset = first ? first.offsetTop-v.list.scrollTop : 0;
      const tail = rows.at(-1)?.id;
      v.list.replaceChildren(...rows.map(row=>{
        const item=node('article','social-chat-item'), head=node('header','social-meta');
        item.dataset.message=text(row.id,String(row.id ?? ''));
        head.append(node('strong','',names(row)), time(row.created_at));
        item.append(head,node('p','social-message',text(row.body)));
        return item;
      }));
      if (!rows.length) v.list.append(node('p','social-empty',titles.chat[1]));
      if (follow) { v.list.scrollTop=v.list.scrollHeight;latest.hidden=true; }
      else {
        const previous = [...v.list.children].find(child=>anchor && child.dataset.message===anchor);
        if (previous) v.list.scrollTop=previous.offsetTop-offset;
        if(tail && v.tail!==tail)latest.hidden=false;
      }
      v.mark=mark;v.tail=tail;
    };
  }
  function mail(v) {
    const tools = node('div','social-mail-tools');
    const incoming = button('Входящие'), outgoing = button('Исходящие');
    const compose = button(composing?'Свернуть':'Написать','primary');
    const box = node('form','social-form social-mail-form');
    const [whom,recipient] = field('Кому (ник)',drafts.mail.recipient,24);
    recipient.autocomplete='off';
    const find=button('Найти');
    const findRow=node('div','social-find');
    const searchHint=status();
    const matches=node('ul','social-matches');
    matches.hidden=true;
    const [subjectLabel,subject]=field('Тема',drafts.mail.subject,80);
    const [bodyLabel,body]=field('Текст письма',drafts.mail.body,800,true);
    const send=button('Отправить письмо','primary','submit');
    let search=0, searchPending;
    const controls = {recipient,subject,body};
    for (const [key,input] of Object.entries(controls)) {
      input.addEventListener('input',()=>{
        drafts.mail[key]=input.value;
        if (key==='recipient') {
          search++; matches.hidden=true;matches.replaceChildren();searchHint.textContent='';
        }
      });
    }
    find.addEventListener('click',async()=>{
      if (!visible(v) || !connected()) return;
      const query=recipient.value.trim();
      if (!query) { searchHint.textContent='Введи начало ника.'; return; }
      if (searchPending?.query===query && searchPending.turn===search) return;
      const turn=++search;
      searchPending={query,turn};
      searchHint.textContent='Ищем игроков…';
      matches.hidden=true;
      try {
        const result=await api.directory(query);
        if (!mounted(v)||turn!==search||recipient.value.trim()!==query) return;
        if (!Array.isArray(result)) throw new Error('incomplete');
        const found=result.filter(row=>text(row?.nickname)).slice(0,20);
        matches.replaceChildren(...found.map(row=>{
          const li=node('li'), choose=button(row.nickname);
          choose.addEventListener('click',()=>{
            search++;
            drafts.mail.recipient=recipient.value=row.nickname;
            matches.hidden=true;
            searchHint.textContent='Кому: '+row.nickname;
            subject.focus();
          });
          li.append(choose);return li;
        }));
        matches.hidden=!found.length;
        searchHint.textContent=found.length?'Выбери получателя.':'Игроки не найдены.';
      } catch (e) {
        if (mounted(v)&&turn===search) searchHint.textContent=errorText(e);
      } finally {
        if (searchPending?.turn===turn) searchPending=null;
      }
    });
    box.addEventListener('submit',e=>{
      e.preventDefault();
      const original=Object.fromEntries(Object.entries(controls).map(([key,input])=>[key,input.value]));
      const {recipient:to,subject:title,body:message}=Object.fromEntries(Object.entries(original).map(([key,value])=>[key,value.trim()]));
      if (!to || !title || !message) { v.notice.textContent='Заполни ник, тему и текст письма.';return; }
      void write(v,'mail',()=>api.mailSend(to,title,message),()=>{
        // Don't erase any part of a new letter composed while this one
        // was in flight, even if some of its fields happen to match.
        if (Object.keys(original).some(key=>drafts.mail[key]!==original[key])) return;
        for (const key of Object.keys(original)) {
          drafts.mail[key]='';
          if (active?.tab==='mail') active.fields[key].value='';
        }
        if (mounted(v)) { search++;matches.hidden=true;searchHint.textContent=''; }
      });
    });
    v.fields=controls;
    compose.addEventListener('click',()=>{
      composing=!composing;box.hidden=!composing;
      compose.textContent=composing?'Свернуть':'Написать';
      compose.setAttribute('aria-expanded',String(composing));
      if (composing) recipient.focus();
    });
    compose.setAttribute('aria-expanded',String(composing)); box.hidden=!composing;
    incoming.addEventListener('click',()=>selectFolder('in'));
    outgoing.addEventListener('click',()=>selectFolder('out'));
    function selectFolder(next) {
      folder=next;
      incoming.setAttribute('aria-pressed',String(folder==='in'));
      outgoing.setAttribute('aria-pressed',String(folder==='out'));
      if (v.rows) v.draw();
    }
    findRow.append(whom,find);
    box.append(findRow,searchHint,matches,subjectLabel,bodyLabel,send);
    tools.append(incoming,outgoing,compose);
    v.state.after(tools); v.panel.append(box);
    v.actions.push(find,send);
    selectFolder(folder);
    function unread(row) { return inbound(row.direction) && row.read_at==null && !read.has(row.id); }
    v.draw = () => {
      const isIn=folder==='in', rows=v.rows.filter(row=>(isIn?inbound:outbound)(row.direction)).sort((a,b)=>byTime(b,a));
      const mark=JSON.stringify([folder,rows,rows.map(unread)]);
      if (v.mark===mark) return;
      const scroll=v.drawnFolder===folder ? v.list.scrollTop : 0;
      const focus=document.activeElement?.dataset?.letter;
      v.list.setAttribute('aria-label',isIn?'Входящие письма':'Отправленные письма');
      v.list.replaceChildren(...rows.map(row=>{
        const item=node('article','social-letter'), toggle=button('', 'social-letter-toggle');
        const head = node('span','social-meta'), subject = node('strong','social-letter-subject',text(row.subject,'Без темы'));
        const badge = node('span','social-unread','Новое'), body = node('p','social-message',text(row.body));
        head.append(node('span','',(isIn?'От: ':'Кому: ')+names(row)), time(row.created_at));
        toggle.dataset.letter=text(row.id,String(row.id ?? ''));
        toggle.append(subject,head,badge);
        const update=()=>{
          body.hidden=!opened.has(row.id);
          toggle.setAttribute('aria-expanded',String(!body.hidden));
          badge.hidden=!unread(row);
        };
        update();
        toggle.addEventListener('click',async()=>{
          if (opened.has(row.id)) { opened.delete(row.id);update();return; }
          opened.add(row.id);update();
          if (!mounted(v)||!connected()||!unread(row)||reading.has(row.id)||row.id==null)return;
          reading.add(row.id);
          try {
            await api.mailRead(row.id);
            read.add(row.id);
            if (active?.tab==='mail' && active.rows && mounted(active)) active.draw();
            notify(v,'read');
          } catch (e) {
            if (mounted(v)) v.notice.textContent=errorText(e);
          } finally { reading.delete(row.id); }
        });
        item.append(toggle,body);
        return item;
      }));
      if (!rows.length) v.list.append(node('p','social-empty',isIn?titles.mail[1]:'Отправленных писем пока нет.'));
      if (focus) [...v.list.querySelectorAll('button[data-letter]')].find(btn=>btn.dataset.letter===focus)?.focus({preventScroll:true});
      v.list.scrollTop=scroll;
      v.mark=mark;v.drawnFolder=folder;
    };
  }
  function rank(v) {
    v.draw=()=>{
      const rows=[...v.rows].sort((a,b)=>number(a.rank,1e9)-number(b.rank,1e9));
      const mark=JSON.stringify(rows);
      if (mark===v.mark) return;
      const scroll=v.list.scrollTop;
      const table=node('ol','social-ranks');
      rows.forEach((row,i)=>{
        const item=node('li','social-rank');
        const place=number(row.rank,i+1);
        item.append(node('span','social-place',place+'-е'),node('strong','',names(row)),
          node('span','social-xp',integer.format(number(row.xp))+' опыта'));
        table.append(item);
      });
      v.list.replaceChildren(rows.length?table:node('p','social-empty',titles.rank[1]));
      v.list.scrollTop=scroll;v.mark=mark;
    };
  }

  const setup={chat,mail,rank};
  function destroy() {
    if (!active) return;
    const v=active; active=null;
    clearTimeout(v.timer); v.events.abort(); v.panel.remove();
  }
  function mount(host, tab) {
    destroy();
    if (!host || !Object.hasOwn(setup,tab)) return;
    const v={host,tab,panel:node('section','social-pane'),events:new AbortController()};
    v.panel.dataset.section=tab;
    active=v;
    host.replaceChildren(v.panel);
    init(v);
    if (guest) {
      v.refresh.hidden=true;
      v.list.replaceChildren(node('p','social-empty',messages.guest));
      return;
    }
    setup[tab](v);
    const link=()=>{
      clearTimeout(v.timer);
      if (!mounted(v)) return;
      inputs(v);
      if (!connected()) {
        v.state.textContent=messages.offline;
        if (!v.rows) v.list.replaceChildren(node('p','social-empty','Данные появятся, когда вернётся связь.'));
      } else if (visible(v)) void refresh(v);
    };
    const options={signal:v.events.signal};
    document.addEventListener('visibilitychange',link,options);
    window.addEventListener('online',link,options);
    window.addEventListener('offline',link,options);
    link();
  }
  return { mount,destroy };
}
