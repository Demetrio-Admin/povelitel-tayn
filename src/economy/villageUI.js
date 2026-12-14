import './village.css';
import { art, entities } from './worldData.js';
import { neighbours, villageStatus } from './village.js';
import { getOrder, dailyStatus } from './state.js';

const portrait = key => './' + art[key];
const source = { herb: 'К лунной траве', mushroom: 'К лесному грибу', resin: 'К смоле · нужен Огонь', dust: 'К рунической пыли' };
const money = coins => coins + (coins === 3 ? ' монеты' : ' монет');
const locals = {
  daughter: ['Лада', 'Дочь паромщика', 'npc_ilaria',
    'Слышишь, как скрипит причал? Я по этому звуку узнаю, что папа вернулся. Даже когда за речкой уже темно.',
    'Вчера папа два раза мигнул мне с другого берега. Теперь у нас есть свой тайный язык!'],
  ferryman: ['Савва', 'Паромщик', 'savva',
    'У меня пассажиры разные. За эту неделю через реку перебрались две козы, бочка мёда и один очень сердитый гусь.',
    'Теперь я вижу, куда править. Лада уже придумала, как передавать мне сигналы с берега.'],
};

// The noticeboard only routes the hero. All transactions require a conversation
// opened on arrival in the world, not a remote hand-in from the menu.
export function villageUI({ read, place, walk, closeSheet, sheet, btn, actions, dispatch, itemImg, name, toast, lanternSheet }) {
  const status = (s, id) => villageStatus(s, id, getOrder(s), dailyStatus(s).resetAt);
  function visit(id) {
    closeSheet();
    if (!walk(id)) toast('Сейчас туда не пройти.', true);
  }
  function board() {
    const s = read();
    const rows = neighbours.map(({ id }) => {
      const job = status(s, id);
      const note = job.completed ? 'Выполнено' : job.accepted ? job.ready ? 'Можно отдать' : 'В работе'
        : job.locked ? 'Познакомиться' : money(job.pay);
      return `<button type="button" class="neighbour-row" data-action="visit-${id}">
        <img src="${portrait(job.k)}" alt=""><span><b>${job.name} · ${job.role}</b>
        <small>${job.title}</small><em>${note}</em></span><i aria-hidden="true">›</i></button>`;
    }).join('');
    sheet('village', 'Соседи', 'Деревня у мельницы', `<p class="small">Дорога идёт на восток от тележки лекаря. Выбери жителя, чтобы дойти до него.</p>
      <div class="neighbours">${rows}</div>
      ${actions(btn('На площадь · колодец', 'visit-well', { secondary: true }), btn('К причалу · Лада и Савва', 'visit-daughter', { secondary: true }), btn('Вернуться к делу', 'go', { secondary: true }))}`);
  }
  function talk(job, chat = false) {
    const s = read();
    const line = chat || job.locked ? job.greeting : job.completed ? job.thanks : job.count ? job.again : job.ask;
    const cost = job.goods.map(({ item, enough, reserved }) =>
      `<div class="errand-item">${itemImg(item)}<span>${name(item)}${reserved ? `<small>Для главного дела: ${reserved}</small>` : ''}</span>
      <b class="${enough ? 'ready' : 'missing'}">${Number(enough)} / 1</b></div>`).join('');
    const hunt = job.goods.filter(g => !g.enough).map(g => btn(source[g.item], 'errand-source-' + g.item, { secondary: true }));
    let body;
    if (job.locked) body = `<div class="notice">${job.locked}</div>`;
    else if (chat) body = actions(btn('О поручении', 'errand-details'));
    else if (job.completed) body = `<div class="notice">✓ ${job.title} · получено ${money(job.pay)}.
      ${job.repeat ? s.settlement ? 'Новое поручение будет завтра.' : 'После истории у причала появятся ежедневные заказы.' : ''}</div>`;
    else body = `<h3>${job.title}</h3>${cost}<div class="notice">Награда: ${money(job.pay)}. ${job.accepted ? 'Вернись к жителю через «Соседи».' : 'Займись этим, когда удобно.'}</div>
      ${job.accepted ? actions(btn('Передать · +' + money(job.pay), 'errand-give', { disabled: !job.ready }), ...hunt)
        : actions(btn('Взять поручение', 'errand-accept'))}`;
    sheet('neighbour', job.name, job.role,
      `<div class="villager"><img src="${portrait(job.k)}" alt=""><p>«${line}»</p></div>${body}
      ${actions(!chat && !job.locked ? btn('Поговорить', 'errand-chat', { secondary: true }) : '',
        btn('Соседи и поручения', 'village', { secondary: true }), btn('До встречи', 'close', { secondary: true }))}`,
      { data: { id: job.id, orderId: job.orderId } });
  }
  function encounter(id) {
    const s = read();
    if (id === 'board') board();
    else if (id === 'well') {
      sheet('well', 'Старинный колодец', 'Деревенская площадь',
        '<p>По краю сруба идут четыре зарубки. Когда мельница молчит, вода в колодце стоит зеркалом. В деревне говорят, это один и тот же подземный ручей.</p>' +
        (s.village?.miller?.count ? '<p>Теперь по воде расходятся маленькие круги в такт колесу.</p>' : '') +
        actions(btn('Дойти до мельницы', 'visit-miller'), btn('К доске объявлений', 'visit-board', { secondary: true }), btn('Соседи и поручения', 'village', { secondary: true })));
    } else if (Object.hasOwn(locals, id)) {
      const r = getOrder(s), daughter = id === 'daughter';
      const hasBusiness = r?.target === 'lantern' && ['contract', 'sell'].includes(s.stage) && daughter === (r.kind === 'F');
      if (s.stage === (daughter ? 'lantern' : 'complaint') || hasBusiness) lanternSheet();
      else {
        const [title, role, key, before, after] = locals[id];
        sheet('river', title, role, `<div class="villager"><img src="${portrait(key)}" alt=""><p>«${s.settlement ? after : before}»</p></div>` +
          actions(btn(daughter ? 'Подойти к Савве' : 'Подойти к Ладе', daughter ? 'visit-ferryman' : 'visit-daughter'),
            btn('К жителям деревни', 'village', { secondary: true }), btn('До встречи', 'close', { secondary: true })));
      }
    } else if (neighbours.some(job => job.id === id)) talk(status(s, id));
    else return false;
    return true;
  }
  function action(key, panel, data) {
    if (key === 'village') board();
    else if (key.startsWith('visit-')) visit(key.slice(6));
    else if (key.startsWith('errand-') && panel === 'neighbour') {
      const s = read(), job = status(s, data.id);
      if (key === 'errand-chat' || key === 'errand-details') talk(job, key === 'errand-chat');
      else if (key.startsWith('errand-source-')) {
        const item = key.slice(14), from = place();
        const distance = p => Math.hypot(p.x - from.x, p.y - from.y);
        const point = entities(s).filter(p => p.id.startsWith(item)).sort((a, b) => distance(a) - distance(b))[0];
        if (point) visit(point.id);
        else if (item === 'herb' && s.bed) visit('bed');
        else toast('Всё собрано. Загляни сюда чуть позже: запасы восстановятся.', true);
      } else if (key === 'errand-give' || key === 'errand-accept') {
        const step = key === 'errand-give' ? 'give' : 'accept';
        if (dispatch({ type: 'VILLAGE', id: data.id, orderId: data.orderId, step }, { keep: true, silent: true })) {
          talk(status(read(), data.id));
        }
      }
    } else return false;
    return true;
  }
  return { encounter, action };
}
