export const SAPPHIRE_FAMILIARS = Object.freeze({
  hedgehog:{title:'Моховой ёж',role:'Знаток растений',price:100,
    unlock:'Запусти лесной питомник.', ability:'Определяет, почему редкому растению не хватает воды или магии Жизни.'},
  moth:{title:'Чернильный мотылёк',role:'Чтец выцветших рецептов',price:175,
    unlock:'Перебери первые ингредиенты и закончи ручную варку по рецепту.', ability:'Проявляет выцветшую строку рецепта. Иногда открывает замену травы.'},
  magpie:{title:'Янтарная сорока',role:'Собирает новости ярмарки',price:275,
    unlock:'Восстанови тракт и открой торговлю.', ability:'Приносит слух о следующем заказе, чтобы можно было подготовить товар.'},
  hare:{title:'Туманный заяц',role:'Следопыт пристани',price:400,
    unlock:'Восстанови пристань: дом, прилавок и камышовый садок.', ability:'Показывает, где заметны свежие следы. Разгадывать их нужно самому.'},
});
export function sapphireOffer(s,id){
  const u=Object.hasOwn(SAPPHIRE_FAMILIARS,id)&&SAPPHIRE_FAMILIARS[id];
  const e=s.free?.expansion;
  if(!u||!e)return null;
  const owned=!!e.pets?.licensed?.[id];
  const f=e.forestRegion, w=e.swampRegion;
  const unlocked=({hedgehog:!!f?.owned?.plot, moth:(s.history||[]).some(a=>a.type==='FREE_BREW')&&(s.history||[]).some(a=>a.type==='COLLECT'&&a.orderId?.startsWith('pot-')), magpie:!!e.trade?.opened, hare:!!(w?.owned?.house&&w.owned.stall&&w.owned.plot)})[id];
  return {id,...u,owned,unlocked,available:!owned&&unlocked&&s.sapphires>=u.price,
    reason:owned?'В коллекции':!unlocked?u.unlock:s.sapphires<u.price?'Не хватает '+(u.price-s.sapphires)+' сапф.':'Доступно'};
}
export function applySapphireFamiliar(s,a,ok,fail){
  const row=sapphireOffer(s,a.id);
  if(!row?.available||!s.free?.expansion?.pets||a.choice!==undefined)
    return fail(row?.reason||'Нет такого фамильяра.');
  const e=s.free.expansion;
  return ok('free',row.title+' теперь в коллекции. −'+row.price+' сапф.',{
    sapphires:s.sapphires-row.price,free:{...s.free,expansion:{...e,pets:{...e.pets,licensed:{...e.pets.licensed,[a.id]:true}}}},
  });
}

export function mothRecipe(s,r,stock){
  const e=s.free?.expansion;
  if(e?.active!=='moth'||!e.pets?.licensed?.moth||e.scene||!r?.unlocked||r.kind!=='P'||!r.needs.herb||!s.springOpen)return null;
  const needs={...r.needs,frost:(r.needs.frost||0)+1};
  if(--needs.herb===0)delete needs.herb;
  const missing=Object.entries(needs).filter(([id,n])=>(stock[id]||0)<n).map(([id])=>id);
  return {...r,needs,available:!s.brewing&&!missing.length,missing,reason:s.brewing?'Котёл занят.':missing.length?'Не хватает ингредиентов по новой записи.':''};
}
