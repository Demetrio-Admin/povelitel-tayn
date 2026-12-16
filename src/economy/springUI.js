import { springStatus, RUNES, BRAZIERS } from './springAdventure.js';

// One step for the map, the book and the cat. The ledger, not the HUD,
// owns progress: leaving mid-gesture or reloading never awards a rune.
const steps = {
  locked: {
    hint: 'На юго-востоке от доски кто-то скулит. Сдадим один заказ и заглянем к роднику?',
  },
  available: {
    link: 'К Спящему роднику',
    hint: 'Слышишь? Подо льдом скулит зверёк. Спящий родник к юго-востоку от доски заказов.',
  },
  stones: {
    link: 'Вернуться к камням', spell: 'telekinesis',
    hint: 'Видишь узоры? Перетащи камень в выемку с таким же знаком.',
  },
  heat: {
    link: 'Вернуться к огням', spell: 'fire',
    hint: 'Отпусти огонь в зелёной зоне. У каждой жаровни она своя.',
  },
  awaken: {
    link: 'Пробудить родник',
    hint: 'У меня лапы насквозь промокли. Коснись родника, лёд вот-вот треснет!',
  },
  sense: {
    link: 'Капель · Чутьё источника',
    hint: 'Водяной лисёнок! Капель тебе доверяет. Нажми «Чутьё» и посмотри, куда ведут капли.',
  },
  cache: {
    link: 'По следам Капеля',
    hint: 'Капель нашёл тайник. Видишь капли? Иди по следу и загляни внутрь.',
  },
  done: {
    link: 'Капель · найти рунный камень',
    hint: 'На крышке тайника герб Гильдии. Зачем им прятать здесь светящийся гриб?',
  },
};
export function springGuide(s,exploring=false) {
  if (!s.free?.adventure) return null;
  const status = springStatus(s);
  const step = steps[status.stage];
  if(exploring)return {...step,...status,target:status.stage==='sense'?'kapel':status.target,action:status.claimed?'fox-sense':'spring-go'};
  let title = status.title, detail = status.detail;
  switch (status.stage) {
    case 'stones':
      title = 'Телекинез · ' + status.stones.length + '/' + RUNES.length;
      detail = 'Перетащи камни к парным знакам.';
      break;
    case 'heat':
      title = 'Огонь · ' + status.flames.length + '/' + BRAZIERS.length;
      detail = 'Удерживай жаровню. Отпусти в зелёной зоне.';
      break;
    case 'awaken': detail = 'Коснись родника, чтобы пробудить его.'; break;
    case 'sense': detail = 'Нажми «Чутьё». Капель учуял след!'; break;
    case 'cache': detail = 'Иди за каплями. Осмотри тайник.'; break;
  }
  return { ...status, ...step, title, detail,
    action: status.stage === 'sense' || status.claimed ? 'fox-sense' : 'spring-go' };
}
