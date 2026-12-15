// Спящий родник не связан с ледяным источником (Огонь II). В журнал
// попадают только удачные действия, а не кадры перетаскивания или нагрева.
export const RUNES = Object.freeze(['crescent', 'star', 'spiral']);
export const BRAZIERS = Object.freeze([
  Object.freeze({ id: 'left', min: 25, max: 55 }),
  Object.freeze({ id: 'center', min: 40, max: 70 }),
  Object.freeze({ id: 'right', min: 55, max: 85 }),
]);

export function newAdventure() {
  return { started: false, stones: [], flames: [], fox: false, sensed: false, claimed: false };
}

function springStage(s, a) {
  if (!a) return 'off';
  if (!s.orders) return 'locked';
  if (!a.started) return 'available';
  if (a.stones.length < RUNES.length) return 'stones';
  if (a.flames.length < BRAZIERS.length) return 'heat';
  if (!a.fox) return 'awaken';
  if (!a.sensed) return 'sense';
  return a.claimed ? 'done' : 'cache';
}

const details = {
  off: '', locked: 'Выполни первый заказ', available: 'Осмотри Спящий родник',
  stones: 'Положи камни на парные знаки', heat: 'Зажги жаровни Огнём I',
  awaken: 'Пробуди родник', sense: 'Попроси Капеля найти тайник',
  cache: 'Загляни в тайник у родника', done: 'Родник ожил. Капель свободен.',
};

export function springStatus(s) {
  const a = s.free?.adventure;
  const stage = springStage(s, a);
  const progress = stage === 'stones' ? ' · ' + a.stones.length + '/' + RUNES.length
    : stage === 'heat' ? ' · ' + a.flames.length + '/' + BRAZIERS.length : '';
  return {
    stage, stones: a?.stones ?? [], flames: a?.flames ?? [],
    awake: !!a?.fox, fox: !!a?.fox, sensed: !!a?.sensed, claimed: !!a?.claimed,
    title: a?.fox ? 'Чутьё источника' : 'Спящий родник', detail: details[stage] + progress,
    target: stage === 'cache' ? 'fox-cache' : 'shrine',
  };
}

export function applySpring(s, action, ok, fail) {
  const a = s.free.adventure;
  const stage = springStage(s, a);
  const { type, target, id, choice, spell } = action;
  if (stage === 'off') return fail('Приключение недоступно.');
  if (stage === 'locked') return fail('Сначала выполни один заказ жителя.');
  if (target !== undefined && target !== (type === 'FOX_CACHE' ? 'fox-cache' : 'shrine'))
    return fail('Здесь нет такого знака.');
  const advance = (change, message, reward) => ok('free', message, {
    free: { ...s.free, adventure: { ...a, ...change } }, ...reward,
  });
  if (type === 'SPRING_START' && stage === 'available')
    return advance({ started: true }, 'Телекинезом перенеси каждый камень на такой же знак.');
  if (type === 'SPRING_MOVE' && stage === 'stones') {
    if (s.magic.telekinesis < 1 || (spell !== undefined && spell !== 'telekinesis' && spell !== 'tk'))
      return fail('Чтобы сдвинуть камень, нужен Телекинез I.');
    if (!RUNES.includes(id) || id !== choice) return fail('Знаки разные. Попробуй другую выемку.');
    if (a.stones.includes(id)) return fail('Этот камень уже на месте.');
    const stones = [...a.stones, id];
    return advance({ stones }, stones.length === RUNES.length ? 'Знаки соединились. Зажги три жаровни.' : 'Камень встал на место.');
  }
  if (type === 'SPRING_HEAT' && stage === 'heat') {
    if (s.magic.fire < 1 || (spell !== undefined && spell !== 'fire')) return fail('Нужен Огонь I.');
    const brazier = BRAZIERS.find(b => b.id === id);
    if (!brazier || !/^(?:0|[1-9]\d?|100)$/.test(choice)) return fail('Выбери жаровню и отрегулируй огонь.');
    if (a.flames.includes(id)) return fail('Эта жаровня уже горит.');
    if (Number(choice) < brazier.min) return fail('Слишком рано. Дай огню разгореться и попробуй ещё раз.');
    if (Number(choice) > brazier.max) return fail('Жар слишком сильный. Попробуй ещё раз, чуть раньше.');
    const flames = [...a.flames, id];
    return advance({ flames }, flames.length === BRAZIERS.length ? 'Под камнями журчит вода. Пробуди родник!' : 'Пламя держится.');
  }
  // Родник просыпается и Капель приходит в одном событии. Нельзя
  // получить второго лисёнка при перезагрузке или повторном касании.
  if (type === 'SPRING_AWAKEN' && stage === 'awaken')
    return advance({ fox: true }, 'Родник ожил! Капель свободен. Его чутьё укажет на тайник.');
  if (type === 'FOX_SENSE' && stage === 'sense')
    return advance({ sensed: true }, 'Капель ведёт к тайнику. Посмотри, куда падают капли!');
  if (type === 'FOX_CACHE' && stage === 'cache')
    return advance({ claimed: true }, 'Светящийся гриб +1 · +5 опыта. На крышке герб Гильдии…', {
      inventory: { ...s.inventory, rare: s.inventory.rare + 1 }, xp: s.xp + 5,
    });
  return fail(a.claimed ? 'Тайник уже открыт.' : 'Сейчас нужен другой шаг. ' + details[stage] + '.');
}
