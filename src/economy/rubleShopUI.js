import { purchasedSection } from './catalogueUI.js';

const sprite = file => './assets/sprites/icon_'+file+'.webp';
const site = (file,part='late') => './assets/economy/'+part+'/'+file+'.webp';
const safe = value => String(value??'').replace(/[<>"'&]/g,c=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[c]));
const icons = {
  bag:'bundle', knife:'gather', floor:'ember', roadPack:'bundle', runeBed:'moon_herb', forestPack:'moon_herb',
  waxPack:'alchemy', carrier:'city', clerk:'bank', firstBrew:'alchemy', greenCorner:'moon_herb', marketStall:'bank',
  warmHome:'ember', masterGreenhouse:'moon_herb', dockWarehouse:'bundle', guild:'city', luxuryHome:'ember',
};
const pretty = {
  waxPack: [site('swamp-wax-hearth'),site('swamp-wax-hearth-premium')],
};
export const rublePreviews = id => ({
  floor: [['gemfloor','floor','Пол']],
  warmHome:[['warmHome','warmHome','Дом и печь']],
  luxuryHome:[['luxuryHome','luxuryHome','Интерьер'],['luxuryHome','luxuryExterior','Вход']],
  firstBrew:[['firstBrew','firstBrew','Полка у котла']],
  masterGreenhouse:[['masterGreenhouse','masterGreenhouse','Теплица']],
  runeBed:[['runeBed','runeBed','Грядка']],
  greenCorner:[['greenCorner','greenCorner','Рассада']],
  marketStall:[['marketStall','marketStall','Прилавок']],
  forestPack:[['forestPack','forestPack','Лесной питомник']],
  dockWarehouse:[['dockWarehouse','dockWarehouse','Причальный склад']],
  guild:[['guild','guild','Вывеска артели']],
})[id]||[];
// Relevance is local to the player's existing progression, not a timer or
// a monetization gate. The catalogue still shows locked offers in one list.
const picks = [
  'luxuryHome','dockWarehouse','guild','masterGreenhouse','forestPack','waxPack','marketStall',
  'warmHome','greenCorner','firstBrew','roadPack','bag','knife','floor',
];
const pets = new Set(['salamander','griffin','dragon']);
export const displayRublePrice = o => (o.currentPrice??o.price)+' ₽';
export const rubleIcon = id => sprite(icons[id]||'bank');
const buyable = o => !o.owned&&o.available;
const entry = (o,{full=false}={}) => `<button type="button" class="ruble-card${full?' is-featured':''}" data-action="ruble-open-${safe(o.id)}">
  <img src="${rubleIcon(o.id)}" alt="" width="37" height="37" decoding="async">
  <span class="ruble-copy"><strong>${safe(o.title)}</strong>
  ${full?`<span>${safe(o.text)}</span>`:''}
  <small>${safe(o.owned?'Уже есть':o.available?'Доступно':o.reason||'Ещё не открыто')}</small></span>
  <span class="ruble-price">${o.owned?'Куплено':safe(displayRublePrice(o))}</span></button>`;

export function rubleShopMarkup(offers,{ownedOpen=false}={}){
  const featured=picks.map(id=>offers.find(o=>o.id===id)).filter(o=>o&&buyable(o)).slice(0,3);
  const items=offers.filter(o=>!pets.has(o.id));
  const owned=items.filter(o=>o.owned);
  const featuredIds=new Set(featured.map(o=>o.id));
  const remaining=items.filter(o=>!o.owned&&!o.obsolete&&!featuredIds.has(o.id));
  const petCount=offers.filter(o=>pets.has(o.id)).length;
  return `<section class="ruble-shop" aria-label="Рублёвые предложения">
    <p class="ruble-test"><b>Тестовая витрина.</b> Цены указаны в рублях. При тестовой покупке списание 0 ₽.</p>
    ${featured.length?`<h3>Подойдёт сейчас</h3><div class="ruble-list">${featured.map(o=>entry(o,{full:true})).join('')}</div>`:''}
    <h3>Всё остальное</h3>
    <div class="ruble-list catalog-stock">${remaining.map(o=>entry(o)).join('')}
      <button type="button" class="secondary ruble-pet-link" data-action="shop-familiars">Фамильяры · ${petCount} за ₽ и 4 за сапфиры</button>
    </div>
    ${purchasedSection('shop-rubles',owned.map(o=>entry(o)),{open:ownedOpen})}
  </section>`;
}
const choicesOf = o => Array.isArray(o.choices) ? o.choices.map(c=>typeof c==='string'?c:c?.id).filter(Boolean) : [];
const roadPairs = ids => ids.flatMap((id,i)=>ids.slice(i+1).map(next=>[id,next]));
export function rubleDetailMarkup(o,offers,{btn,actions}){
  const price=displayRublePrice(o), pairs=roadPairs(choicesOf(o));
  const preview=pretty[o.id];
  const currentPreviews=rublePreviews(o.id);
  const art=currentPreviews.length?currentPreviews.map(([,focus,title])=>`<div class="ruble-preview" data-ruble-preview="${focus}" role="group" aria-label="${title}">
    ${(o.owned?['Сейчас']:['Сейчас','После']).map((part,i)=>`<figure><canvas width="240" height="136" data-ruble-phase="${i?'after':'before'}" aria-label="${title} · ${part}"></canvas><figcaption>${part}</figcaption></figure>`).join('')}</div>`).join('')
    : preview ?`<div class="ruble-preview">${preview.map((src,i)=>`<figure><img src="${src}" alt=""><figcaption>${i?'Печь с улучшением':'Обычная печь'}</figcaption></figure>`).join('')}</div>`
    :`<div class="ruble-emblem"><img src="${rubleIcon(o.id)}" alt="" width="65" height="65" decoding="async"></div>`;
  const controls= o.owned ? '' : !o.available ? btn('Тестовая покупка · 0 ₽','ruble-buy',{disabled:true})
    : o.id==='roadPack' ? pairs.map(ids=>{
      const labels=ids.map(id=>offers.find(i=>i.id===id)?.title||id);
      return btn(safe(labels.join(' + '))+' · 0 ₽','ruble-pair-'+ids.join(','));
    }) : btn('Попробовать · 0 ₽','ruble-buy');
  return `<section class="ruble-detail">${art}
    <p>${safe(o.text)}</p>
    ${o.owned?`<p class="ruble-test" role="status">Уже есть. Повторно покупать не нужно.</p>`
       : `<p class="ruble-test"><b>Цена: ${safe(price)}.</b> В тестовой игре 0 ₽. Платёж не создаётся.</p>
         ${!o.available&&o.reason?`<p class="ruble-lock">${safe(o.reason)}</p>`:''}`}
    ${actions(...(Array.isArray(controls)?controls:[controls]),btn('К витрине','ruble-back',{secondary:true}))}
  </section>`;
}
