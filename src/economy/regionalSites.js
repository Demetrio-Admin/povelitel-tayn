// Где стоят дальние хозяйства и как подписаны их места. Нужно карте сразу,
// поэтому лежит отдельно от окон краёв (regionalUI.js), которые приходят позже.
const roadLabels={house:'Домик',brew:'Котёл',stock:'Склад',stall:'Лавка',plot:'Мята',
  contracts:'Заказы',caravan:'Обоз',rain:'Груз',exit:'Наружу',host:'Настасья'};
const forestLabels={house:'Лесной дом',brew:'Котёл',stock:'Кладовая',stall:'Лавка',plot:'Питомник',plot2:'Грядка II',
  contracts:'Заказы',irrigation:'Поливальня',roots:'Корни',lever:'Рычаг',seeds:'Семена',clearing:'Поляна',trail:'К дубу',exit:'Наружу',
  caretaker:'Лесничая','seed-fern':'Папоротник','seed-heather':'Куст вереска','seed-bell':'Колокольчик'};
const swampLabels={house:'Дом на сваях',brew:'Котёл',stock:'Кладовая',stall:'Лавка',plot:'Камыш',
  contracts:'Заказы',outpost:'Заводь',trail:'К травнице',exit:'Наружу',
  'view-lower':'Нижний берег','view-upper':'Верхние мостки','lantern-ring':'Кольцо','lantern-notch':'Насечка',
  'false-light':'Огонёк',channel:'Канал',niche:'Ниша','basket-current':'Следы течения','basket-ring':'Корзина'};
export const REGIONS={
  road:{prefix:'reg-',labels:roadLabels,stateKey:'regional'},
  forest:{prefix:'forest-',labels:forestLabels,stateKey:'forestRegion'},
  swamp:{prefix:'swamp-',labels:swampLabels,stateKey:'swampRegion'},
};
export function siteOf(id){
  if(typeof id!=='string')return null;
  for(const [region,d] of Object.entries(REGIONS)){
    const key=id.slice(d.prefix.length);
    if(id.startsWith(d.prefix)&&Object.hasOwn(d.labels,key))return {region,key};
  }
  return null;
}
export const isRegionalSite=id=>!!siteOf(id);
export function regionalLabel(id,s){
  const spot=siteOf(id);
  if(!spot)return '';
  const {key}=spot,d=REGIONS[spot.region];
  return key==='house'&&s?.free?.expansion?.[d.stateKey]?.owned.house?'Войти':d.labels[key];
}
