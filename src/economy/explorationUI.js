// Exploration help only describes or marks. It never writes to the
// ledger, chooses a spell or asks the player controller to move.
import './explorationUI.css';

const escape=s=>String(s??'').replace(/[<>"'&]/g,c=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[c]));
const messages={
  cauldron:'Над очагом пахнет травами. Если настой уже на огне, Уголёк присмотрит за ним.',
  board:'У большой дороги жители оставляют просьбы, когда не могут справиться сами.',
  seal:'Холод от плиты пробивается даже сквозь мох. Похоже, он здесь вырос не зря.',
  'house-chest':'Не все запасы приходится носить с собой. Дома есть место, где их можно пересчитать.',
  'late-shop':'Савва подыскивал доски у нашей новой ставни. Хотел кое-что показать.',
  'trade-road':'Когда-то повозки шли в город через мельничную дорогу. Давно не слышно стука колёс.',
  'forest-gate':'В лесу кое-что видно только в лунном свете. Вспомни, что осталось у мельника.',
  'veda-garden':'У Веды за оградой всякие растения, которых нет на поляне.',
  'bed-site':'У усадьбы есть расчищенная земля. Там растениям хватит света.',
  hearth:'Начни с дома: даже у скромной печки можно найти, что улучшить.',
};
export function hintText(s,g){
  if(g.hint)return g.hint;
  const id=g.target;
  if(id==='seal'&&s.free?.chapter?.rune===1)return 'Край плиты очистился. Что, если метка осталась на её нижней стороне?';
  if(g.scene)return 'Загляни в журнал. Там остались названия знакомых мест и имена жителей.';
  if(id&&messages[id])return messages[id];
  if(/^(herb|mushroom|dust|resin|bed|rare|spring|frost)/.test(id||''))
    return 'Осмотри поляну и домашние запасы. В сумке можно вспомнить, где растёт нужное сырьё.';
  return s.free?.accepted?.length?
    'Загляни в свой заказ в журнале. Там осталось имя того, кто попросил о помощи.' :
    'Присмотрись к тому, что изменилось вокруг. В журнале остаются разговоры и знакомые тропы.';
}

export function hintMarkup(text,canMark){
  return '<strong>Уголёк</strong><p tabindex="-1" aria-live="polite">'+escape(text)+'</p><div class="explore-hint-actions">'+
    (canMark?'<button type="button" class="secondary" data-action="show-goal-marker">Отметить место</button>':'')+
    '<button type="button" class="secondary" data-action="close-goal-hint" aria-label="Свернуть подсказку">Свернуть</button>'+
    '</div>';
}
