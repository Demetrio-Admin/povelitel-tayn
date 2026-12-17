// The demo catalogue validates access, price and one-time ownership. These
// are physical fixtures; none adds demand or skips the story / craft gates.
import { storageStatus } from './expansionInventory.js';

export const runePoint = Object.freeze({ x:1493, y:4855 });
export const packPlots = Object.freeze({
  runeBed:{pack:'runeBed', host:'runeBed', title:'Рунная грядка'},
  seedA:{pack:'greenCorner', host:'bed', title:'Рассада I'},
  seedB:{pack:'greenCorner', host:'bed', title:'Рассада II'},
  glassTray:{pack:'masterGreenhouse', host:'greenhouse', title:'Боковой лоток'},
});
export const plotHost = id => packPlots[id]?.host || id;
export const seedBonus = (s,id) => (id==='seedA'||id==='seedB') && s.packFixtures?.seeds>0;

export function grantPackEffects(s,key) {
  const e=s.free?.expansion;
  if (!e || s.rubleOwned?.[key]!==true) return s;
  if (key==='firstBrew' && !s.packFixtures?.shelf)
    return {...s,packFixtures:{...s.packFixtures,shelf:{},vials:5}};
  if (key==='marketStall' && e.trade && !e.trade.owned.marketStall)
    return patch(s,{trade:{...e.trade,owned:{...e.trade.owned,marketStall:true},vials:6}});
  if (key==='dockWarehouse' && e.swampRegion && !e.swampRegion.crates)
    return patch(s,{swampRegion:{...e.swampRegion,crates:{local:{},freight:{}}}});
  if (key==='guild' && e.trade && !e.trade.sign) return patch(s,{trade:{...e.trade,sign:'sun'}});
  const q=e.economy;
  const ids=Object.keys(packPlots).filter(id=>packPlots[id].pack===key);
  if (!ids.length || !q || ids.some(id=>q.plots[id])) return s;
  const plots={...q.plots};
  // Trays use their parent's interaction point, not a second furniture
  // collider or any of the three player-selected plots.
  for(const id of ids) plots[id]={...(id==='runeBed'?runePoint:{x:null,y:null}),crop:null};
  const next=patch(s,{economy:{...q,plots}});
  return key==='greenCorner'?{...next,packFixtures:{...s.packFixtures,seeds:4}}:next;
}
function patch(s,expansion) {
  return {...s,free:{...s.free,expansion:{...s.free.expansion,...expansion}}};
}

const finished = new Set(['potion','tonic','balm','coating','lantern','essence','restorative',
  'soothingbalm','marshdraught','starlight','lilytea','rootlacquer','reedwax','mintoil','starcordial']);
export const shelfUsed = s => Object.values(s.packFixtures?.shelf||{}).reduce((n,x)=>n+x,0);
export const canReheat = (s,now=s.now) => !!(s.rubleOwned?.warmHome && s.brewing?.tendedAt!=null &&
  !s.brewing.tendHit && !s.brewing.reheated && s.brewing.readyAt>now);
export function applyPackAction(s,a,ok,fail) {
  const e=s.free?.expansion;
  if (!e || e.scene) return fail('Вернись к котлу в усадьбе.');
  if (a.type==='PACK_REHEAT') {
    if (!canReheat(s) || s.brewing.orderId!==a.orderId) return fail('Этот настой нельзя разогреть повторно.');
    const {tendedAt,...b}=s.brewing;
    return ok('free','Печь снова разгорелась. Поймай золотой жар!',{brewing:{...b,reheated:true}});
  }
  const {item,type}=a;
  const fixtures=s.packFixtures;
  if (!s.rubleOwned?.firstBrew || !fixtures?.shelf || !finished.has(item) || !['PACK_SHELVE','PACK_TAKE'].includes(type))
    return fail('У котла нет такой полки или зелья.');
  const shelf={...fixtures.shelf},inventory={...s.inventory};
  const put=type==='PACK_SHELVE';
  if (put && (shelfUsed(s)>=2 || !inventory[item])) return fail('Нужны готовое зелье и место на полке.');
  if (!put && (!shelf[item] || !storageStatus(s).bagFree)) return fail('Проверь полку и место в сумке.');
  inventory[item]=(inventory[item]||0)+(put?-1:1);
  shelf[item]=(shelf[item]||0)+(put?1:-1);
  if (!shelf[item]) delete shelf[item];
  return ok('free',put?'Зелье поставлено на полку.':'Зелье в сумке.',{inventory,packFixtures:{...fixtures,shelf}});
}
