// The original swamp plate stays unscaled. Its new eastern bank uses the
// same world-space feet and joins only at the low trail, behind the herbalist.
const paths='assets/economy/late/swamp-';
export const SWAMP_EXTENSION=Object.freeze({x:720,y:0,width:1080,height:1280});
export const SWAMP_WORK_ART=Object.freeze({
  ...Object.fromEntries([
    'clearing','cottage','interior','stall','reedbed','reedbed-empty','reinforced-bed',
    'wax-hearth','wax-hearth-premium','workbench','lantern','lantern-lit','lantern-false','basket','niche','rack','marker',
  ].map(k=>[k,paths+k+'.webp'])),
  seller:'assets/economy/late/npc-seller.webp',
});

export const swampOutpostOpen=e=>!!e?.swamp?.owl;
export const swampLightsAligned=e=>(e?.swampRegion?.lights?.lanterns||[]).length===2;
export const swampBoardsOpen=e=>!!e?.swampRegion?.boards||swampLightsAligned(e);
const ease=n=>{const t=Math.max(0,Math.min(1,n));return t*t*(3-2*t);};
export function swampCameraX(hero,viewW,originalW){
  const max=SWAMP_EXTENSION.x+SWAMP_EXTENSION.width-viewW;
  const base=originalW-viewW;
  const aim=Math.max(base,Math.min(max,hero.x-viewW*.5));
  // In the old upper swamp the ruins and the pools never pan sideways.
  // Release the clamp only on the low boardwalk leading to the new bank.
  return base+(aim-base)*ease((hero.x-480)/(SWAMP_EXTENSION.x-480))*
    (hero.x>=SWAMP_EXTENSION.x?1:ease((hero.y-776)/111));
}

const spot=(x,y,w,h)=>({x,y,w,h}), pt=(x,y)=>({x,y});
export const SWAMP_WORKS=Object.freeze({
  house:spot(1055,651,342,350), brew:spot(957,556,95,96), stock:spot(1152,555,92,87),
  stall:spot(1346,781,207,220), contracts:spot(1535,789,89,116),
  plot:spot(1012,998,193,142), viewLower:spot(1220,943,95,92), viewUpper:spot(1228,418,93,105),
  ring:spot(1439,445,84,131), notch:spot(1308,365,84,136),
  falseLight:spot(1431,310,75,108),
  channel:spot(1542,386,105,127), niche:spot(1649,353,154,161),
  basket:spot(1286,1068,85,80), basketRing:spot(1387,1105,67,86),
});
export const SWAMP_HOUSE_DOOR_X=SWAMP_WORKS.house.x;
export const inSwampHouse=(hero,e)=>!!(hero && swampOutpostOpen(e)&&e.swampRegion?.owned?.house &&
  Math.abs(hero.x-SWAMP_WORKS.house.x)<147&&hero.y>514&&hero.y<=SWAMP_WORKS.house.y);

// Draw and collision use these same centre lines and radii. Each railing is
// further outside than the traversable feet, including on diagonal planks.
const walk=(radius,pts)=>({radius,pts});
export const SWAMP_PLANKS=Object.freeze([
  walk(50,[[319,991],[386,990],[479,962],[576,925],[665,920],[736,925],[809,907],[871,864],[951,799]]),
  walk(47,[[951,799],[934,907],[940,1018],[980,1080],[1085,1137],[1198,1168],[1283,1145],[1398,1112],[1409,1070],[1374,997],[1330,938]]),
  walk(46,[[1055,716],[SWAMP_HOUSE_DOOR_X,651]]),
  walk(43,[[1329,457],[1300,419],[1295,391]]),
  walk(43,[[1417,482],[1420,441],[1451,417]]),
]);
export const SWAMP_HIDDEN_PLANKS=Object.freeze([
  walk(46,[[1451,417],[1504,417],[1544,394],[1595,369],[1646,346]]),
]);
export const swampBoards=e=>swampBoardsOpen(e)?[...SWAMP_PLANKS,...SWAMP_HIDDEN_PLANKS]:SWAMP_PLANKS;

const rect=(x,y,w,h)=>[[x-w/2,y-h],[x+w/2,y-h],[x+w/2,y],[x-w/2,y]];
export const SWAMP_DRY_FLOORS=Object.freeze([
  [[899,583],[879,531],[906,461],[973,393],[1070,352],[1159,350],[1236,376],[1315,423],
    [1422,432],[1518,446],[1593,506],[1640,589],[1651,671],[1640,751],[1590,822],
    [1496,875],[1418,890],[1373,945],[1336,981],[1254,974],[1174,931],[1079,908],
    [987,877],[921,834],[887,779],[880,700]],
]);
export const SWAMP_NICHE_FLOOR=Object.freeze([[1575,315],[1609,263],[1690,258],[1743,290],[1736,348],
  [1702,378],[1622,376],[1588,349]]);

const target=(id,label,p,dy,ax,ay,extra={})=>({...p,id:'swamp-'+id,label,y:p.y-dy,approach:[ax,ay],
  kind:'regional',outside:true,...extra});
export function swampTargets(e){
  if(!swampOutpostOpen(e))return [];
  const r=e.swampRegion||{},o=r.owned||{},q=r.lights||{},p=SWAMP_WORKS;
  const out=[
    target('outpost','К заводи',spot(381,970,144,82),0,-102,33,{door:pt(809,907),trail:true}),
    target('trail','К травнице',spot(806,907,142,88),0,49,-6,{door:pt(291,1009),trail:true}),
    target('house',o.house?'Войти в дом':'Дом на сваях',p.house,102,0,158,
      {w:327,h:228,reach:208,door:o.house?pt(SWAMP_HOUSE_DOOR_X,608):null}),
    target('stall',o.stall?'Болотная лавка':'Участок под лавку',p.stall,98,-2,173,{w:201,h:194,reach:206}),
    target('contracts','Заказы заводи',p.contracts,61,-62,95),
    target('plot',o.plot?'Камышовая грядка':'Участок под камыш',p.plot,45,19,152),
    target('view-lower','Нижний створ',p.viewLower,39,12,39,{w:85,h:87}),
    target('view-upper','Верхний створ',p.viewUpper,55,34,81,{w:85,h:105}),
    target('basket-current','След течения',p.basket,40,18,-88,{w:95,h:90}),
    target('false-light','Блуждающий огонёк',p.falseLight,4,-33,144,{w:80,h:90}),
  ];
  if(o.house)out.push(
    target('brew','Воскотопка',p.brew,52,61,103,{outside:false,indoor:true}),
    target('stock','Кладовая',p.stock,53,-63,105,{outside:false,indoor:true}),
    target('exit','На настил',spot(SWAMP_HOUSE_DOOR_X,651,100,77),0,0,-43,
      {outside:false,indoor:true,door:pt(SWAMP_HOUSE_DOOR_X,710)}),
  );
  if(q.revealed)out.push(
    target('lantern-ring','Фонарь с кольцом',p.ring,83,-19,109),
    target('lantern-notch','Фонарь с насечкой',p.notch,74,13,121),
  );
  if(swampLightsAligned(e))out.push(
    target('channel','Безопасный рукав',p.channel,49,-28,86),
    target('niche','Затонувшая ниша',p.niche,55,-38,88),
  );
  if(r.basket==='traced'||r.basket==='retrieved')
    out.push(target('basket-ring','Причальное кольцо',p.basketRing,48,2,54));
  return out;
}

export function swampSolidPolygons(e){
  const {house,stall,plot,contracts,brew,stock}=SWAMP_WORKS;
  const o=e.swampRegion?.owned||{}, x=house.x, y=house.y;
  const solids=[rect(stall.x,stall.y,181,85),rect(plot.x,plot.y,177,70),rect(contracts.x,contracts.y,63,38)];
  if(swampBoardsOpen(e))solids.push(rect(SWAMP_WORKS.niche.x,SWAMP_WORKS.niche.y,104,57));
  if(!o.house)solids.push(rect(x,y,326,184));
  else {
    solids.push(rect(x,512,326,28),rect(x-152,y,24,168),rect(x+152,y,24,168),
      rect(x-108,y,110,33),rect(x+108,y,110,33),
      rect(brew.x,brew.y+4,88,69),rect(stock.x,stock.y+4,81,66));
  }
  return solids;
}
