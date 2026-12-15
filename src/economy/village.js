import { storyGreeting } from './firstOrders.js';

// Neighbours' errands are optional and have their own receipts. They do not
// occupy the pot, replace the active recipe or unlock story milestones.
export const neighbours = [
  { id: 'gardener', name: 'Агафья', role: 'Садовница', k: 'agafya', items: ['herb'], pay: 3, repeat: true,
    title: 'Вторая весна',
    greeting: 'Видишь эту веточку? На ней в марте лежал снег, а теперь целых три завязи. Деревья не всегда знают, когда им пора сдаваться.',
    ask: 'Самая яблонька у плетня не просыпается. Соседи уже точат пилу! Принеси лист лунной травы. Я положу его под кору, а там уж как получится.',
    thanks: 'Тише, не спугни! Смотри, почка лопнула. Весной я пришлю тебе первые яблоки.',
    again: 'Помнишь наш листок под корой? Теперь очередь соседской груши. Достанешь ещё один?' },
  { id: 'baker', name: 'Тихон', role: 'Пекарь', k: 'baker', items: ['mushroom', 'herb'], pay: 6, repeat: true,
    title: 'Пирожок для ночной смены',
    greeting: 'Для своих хлеб бесплатный. А как понять, кто свой? Кто вернул корзинку, тот и свой.',
    ask: 'Савва опять вышел на ночной рейс без ужина. Я-то думал, он не любит мои пирожки. А он, оказывается, отдаёт их дочке. Сделаем на двоих? С тебя гриб и щепотка лунной травы.',
    thanks: 'Вот два пирожка. И ещё один, про запас. У пристани, говорят, завелась очень голодная чайка.',
    again: 'Сегодня смена длинная. Заверну пирожки прямо с пылу с жару. Нужно ещё по одному грибу и листку.' },
  { id: 'scribe', name: 'Ровена', role: 'Писарь', k: 'npc_rowena', items: ['dust'], pay: 5,
    title: 'Письмо под дождём',
    greeting: 'Я пишу за тех, кому слова легче сказать, чем вывести на бумаге. Самые короткие письма обычно самые трудные.',
    ask: 'Есть у меня письмо из гильдии. Под дождём размыло подпись. Руническая пыль вытянет чернила из бумаги. Хочешь узнать, кто его прислал?',
    thanks: 'Подпись проступила. Твой бывший наставник. Всего одна строчка: «Узнайте, как у них там дела». Выходит, не всем в гильдии всё равно.' },
  { id: 'miller', name: 'Гордей', role: 'Мельник', k: 'gordey', items: ['resin', 'dust'], pay: 11,
    title: 'Замолкшая мельница',
    greeting: 'Когда колесо замолкает, слышно весь лес. Сначала мне даже понравилось. А потом пришёл Тихон за мукой.',
    ask: 'Между спицами трещина. Обычная смола воду не держит. Достанешь смолу и руническую пыль? Замажем трещину, попробуем пустить колесо.',
    thanks: 'Слышишь? Застучало! Ещё немного, и будет свежая мука. Первую мерку отвезу Тихону сам.' },
];

// New requests should beat selling the same resources raw. Old receipts are
// replayed at their original prices until the explicit FREE_START record.
const freePay = { gardener: 7, baker: 15, scribe: 17, miller: 24 };

export function villageStatus(s, id, order, resetAt) {
  const person = neighbours.find(p => p.id === id);
  if (!person) return null;
  // Sealing a leaking grain bin is not the sluice puzzle. Old players who
  // repaired the woodwork still keep that favour and its original payment.
  const job = !s.free?.expansion ? person : {
    ...person, greeting: storyGreeting(s, id) || person.greeting,
    ...(id === 'miller' ? {
      title: 'Сухое зерно',
      ask: 'В ларе для зерна разошёлся шов. Смолу вода смывает. Достанешь смолу и щепоть рунической пыли? Заделаю шов до дождя.',
      thanks: 'Ни капли не просочилось! За зерно теперь можно не бояться.',
    } : {}),
  };
  const receipt = s.village?.[id];
  const count = receipt?.count || 0;
  const accepted = Boolean(receipt?.accepted);
  const completed = count > 0 && !accepted && (!job.repeat || (!s.free && !s.settlement) || receipt.resetAt > s.now);
  const locked = !s.potLevel || s.bird === 'injured' ? 'Сначала помоги Горану с малиновкой.'
    : !s.free && !job.repeat && !s.trailOpen ? 'Сначала открой Грибную тропу.' : '';
  // Ingredients charged at the beginning of a brew are no longer in the bag.
  // Reserve the main recipe and protect the unique early dust and lamp repair.
  const paid = s.brewing || ['sell', 'deliver', 'complaint'].includes(s.stage);
  const goods = job.items.map(item => {
    const recipe = paid ? 0 : order?.needs[item] ?? 0;
    const reserve = s.free ? 0 : Math.max(recipe, Number(item === 'dust' && !s.trailOpen || item === 'resin' && !s.settlement));
    return { item, reserved: Math.min(reserve, s.inventory[item]), enough: s.inventory[item] > reserve };
  });
  return { ...job, pay: s.free ? freePay[id] : job.pay, count, accepted, completed, locked, goods, ready: goods.every(g => g.enough),
    orderId: 'v-' + id + '-' + (count + 1), resetAt };
}

export function applyVillage(s, a, ok, fail, order, resetAt) {
  const job = villageStatus(s, a.id, order, resetAt);
  if (!job || job.completed || job.orderId !== a.orderId) return fail('Это поручение уже недоступно.');
  if (job.locked) return fail(job.locked);
  const patch = receipt => ({ village: { ...s.village, [job.id]: receipt } });
  if (a.step === 'accept' && !job.accepted) {
    return ok(s.stage, 'Поручение принято: ' + job.title, patch({ count: job.count, accepted: true }));
  }
  if (a.step !== 'give' || !job.accepted) return fail('Сначала договорись с жителем.');
  if (!job.ready) return fail('Нужны ингредиенты сверх запаса для главного дела.');
  const inventory = { ...s.inventory };
  for (const { item } of job.goods) inventory[item]--;
  return ok(s.stage, 'Поручение выполнено. +' + job.pay + ' монет', {
    ...patch({ count: job.count + 1, resetAt }), coins: s.coins + job.pay, inventory,
  });
}
