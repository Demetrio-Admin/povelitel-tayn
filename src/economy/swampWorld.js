// One measured map for the old owl story and the working pier. Units are
// shared with the estate: anchors are at the feet, not at a sprite centre.
import { buildNav } from '../world/nav.js';

const paths='assets/economy/late/swamp-';
export const SWAMP_MAP=Object.freeze({x:0,y:0,width:3375,height:2078});
export const SWAMP_EXTENSION=Object.freeze({x:1378,y:0,width:1997,height:2078});
export const SWAMP_WORK_ART=Object.freeze({
  ...Object.fromEntries([
    'cottage','interior','stall','reedbed','reedbed-empty','reinforced-bed',
    'wax-hearth','wax-hearth-premium','workbench','lantern','lantern-lit','lantern-false','basket','niche','rack','marker',
  ].map(k=>[k,paths+k+'.webp'])),
  seller:'assets/economy/late/npc-seller.webp',
});
export const swampOutpostOpen=e=>!!e?.swamp?.owl;
export const swampLightsAligned=e=>(e?.swampRegion?.lights?.lanterns||[]).length===2;
export const swampBoardsOpen=e=>!!e?.swampRegion?.boards||swampLightsAligned(e);
export const inSwampOutpost=(hero,e)=>!!hero&&swampOutpostOpen(e)&&
  (hero.x>=SWAMP_EXTENSION.x || (swampBoardsOpen(e)&&hero.x>1060&&hero.y<689));
export const swampCameraX=(hero,w)=>Math.max(0,Math.min(SWAMP_MAP.width-w,hero.x-w*.5));

const spot=(x,y,w,h)=>({x,y,w,h}), pt=(x,y)=>({x,y});
const herb=pt(298,1079);
export const SWAMP_WORKS=Object.freeze({
  house:spot(1950,999,520,492), brew:spot(1940,866,100,98), stock:spot(2192,866,92,87),
  stall:spot(2438,952,221,225), contracts:spot(2639,916,110,148),
  plot:spot(2086,1522,306,286), viewLower:spot(1463,1236,83,82), viewUpper:spot(1794,581,85,96),
  ring:spot(2873,659,75,126), notch:spot(3093,718,75,126),
  falseLight:spot(1605,588,75,105), channel:spot(1482,501,75,117), niche:spot(1240,485,136,113),
  basket:spot(1440,1412,89,82), basketRing:spot(1798,1522,67,86),
});
// The front steps sit at 71% of the exterior's width, not in the middle.
// The cutaway's centred door projects onto the same physical threshold.
export const SWAMP_HOUSE_DOOR_X=Math.round(SWAMP_WORKS.house.x+SWAMP_WORKS.house.w*.21);
const doorX=SWAMP_HOUSE_DOOR_X,sill=SWAMP_WORKS.house.y;
export const inSwampHouse=(hero,e)=>!!(hero && swampOutpostOpen(e)&&e.swampRegion?.owned?.house &&
  Math.abs(hero.x-doorX)<182&&hero.y>sill-174&&hero.y<=sill);

export function swampLayout(area,p,exit,c){
  return area('Болота шепчущих огней',p(363,1526),exit(233,1664,'В лес','forest'),[
    c('swamp-water',798,1174,'Вода у косы',[-155,0],{choice:'kapel',w:148}),
    c('swamp-roots',1247,1174,'Корни над водой',[-151,0],{choice:'veresk',w:154}),
    c('reflect-leaf',859,1063,'Отражение листа',[-58,111],{choice:'inspect'}),
    c('reflect-eye',1021,1049,'Отражение глаза',[-58,125],{choice:'inspect'}),
    c('reflect-moon',1183,1063,'Отражение луны',[-58,111],{choice:'inspect'}),
    c('owl',2995,477,'Лунная сова',[-3,152],{choice:'rescue'}),
    c('astral-echo',1018,1321,'Отблеск Печати',[0,-147],{kind:'hold',choice:'astral'}),
    c('herbalist',herb.x,herb.y,'Болотная травница',[88,71],{choice:'talk',actor:true}),
  ]);
}
export const swampResources=resource=>[
  resource('marshreed',617,854,'Болотный камыш',[-86,48]),
  resource('mistflower',2626,1524,'Туманница',[-70,-52]),
  resource('astraldust',2552,481,'Астральная пыль',[-40,89]),
];

const target=(id,label,p,dy,ax,ay,extra={})=>({...p,id:'swamp-'+id,label,y:p.y-dy,approach:[ax,ay],
  kind:'regional',outside:true,...extra});
export function swampTargets(e){
  if(!swampOutpostOpen(e))return [];
  const r=e.swampRegion||{},o=r.owned||{},q=r.lights||{},p=SWAMP_WORKS;
  const out=[
    target('outpost','К заводи',spot(527,1070,164,82),0,19,100,{door:pt(1562,1162),trail:true}),
    target('trail','К травнице',spot(1569,1044,166,88),0,28,101,{door:pt(546,1179),trail:true}),
    target('house',o.house?'Войти в дом':'Дом на сваях',p.house,115,doorX-p.house.x,185,
      {w:456,h:278,reach:240,door:o.house?pt(doorX,sill-50):null}),
    target('stall',o.stall?'Болотная лавка':'Участок под лавку',p.stall,98,-2,173,{w:210,h:200,reach:206}),
    target('contracts','Заказы заводи',p.contracts,66,-28,120),
    target('plot',o.plot?'Камышовая грядка':'Участок под камыш',p.plot,120,0,180,{w:302,h:256,reach:207}),
    target('view-lower','Нижний створ',p.viewLower,39,41,-14),
    target('view-upper','Верхний створ',p.viewUpper,49,61,73),
    target('basket-current','След течения',p.basket,40,252,-108,{w:100,h:91,reach:290}),
    target('false-light','Блуждающий огонёк',p.falseLight,53,127,80,{w:80,h:90}),
  ];
  if(o.house)out.push(
    target('brew','Воскотопка',p.brew,52,61,103,{outside:false,indoor:true}),
    target('stock','Кладовая',p.stock,53,-63,105,{outside:false,indoor:true}),
    target('exit','За порог',spot(doorX,sill,100,77),0,0,-46,
      {outside:false,indoor:true,door:pt(doorX,sill+72)}),
  );
  if(q.revealed)out.push(
    target('lantern-ring','Фонарь с кольцом',p.ring,64,34,112),
    target('lantern-notch','Фонарь с насечкой',p.notch,64,-37,112),
  );
  if(swampLightsAligned(e))out.push(
    target('channel','Безопасный рукав',p.channel,54,57,51),
    target('niche','Затонувшая ниша',p.niche,55,90,67),
  );
  if(r.basket==='traced'||r.basket==='retrieved')
    out.push(target('basket-ring','Причальное кольцо',p.basketRing,48,59,-2));
  return out;
}

// Direct tracings of the two banks on the clean plate, before foot inset.
// None of the foreground, river, decorative reed banks or arch masonry
// becomes walkable just because it falls inside the scene bounds.
export const SWAMP_DRY_FLOORS=Object.freeze([
  [[423,275],[545,250],[649,235],[783,236],[849,315],[757,369],[706,422],[774,497],
    [761,562],[653,610],[608,683],[649,791],[664,870],[588,949],[553,1012],
    [615,1091],[693,1131],[712,1207],[643,1248],[582,1279],[529,1418],[531,1533],
    [646,1628],[790,1738],[748,1781],[710,1753],[620,1732],[578,1673],[445,1658],
    [360,1732],[322,1823],[475,1853],[534,1921],[402,1929],[331,1910],[140,1889],
    [99,1704],[54,1644],[57,1577],[186,1561],[255,1481],[261,1421],[232,1337],
    [221,1292],[206,1225],[145,1120],[45,1053],[72,1000],[233,988],[297,901],
    [282,838],[134,813],[70,710],[134,640],[276,639],[340,600],[451,544],[432,488]],
  [[1655,312],[1875,303],[1944,334],[2073,343],[2228,312],[2354,283],[2523,297],
    [2650,227],[2823,195],[2981,206],[3139,288],[3236,367],[3333,391],
    [3318,664],[3294,775],[3235,886],[3117,967],[3123,1058],[3284,1094],[3248,1221],
    [3025,1280],[2905,1390],[2858,1536],[2816,1673],[2792,1704],[2650,1670],[2559,1778],
    [2562,1912],[2451,1942],[2357,1897],[2248,1940],[2178,1964],[2067,1953],
    [2004,1840],[2025,1711],[1944,1635],[1821,1539],[1732,1431],[1703,1345],
    [1522,1244],[1403,1214],[1368,1167],[1476,1011],[1514,890],[1576,822],
    [1554,697],[1609,617],[1712,518],[1730,413]],
]);
export const SWAMP_NICHE_FLOOR=Object.freeze([[1166,474],[1238,426],[1331,435],[1383,487],[1359,528],[1198,523]]);
export const SWAMP_PLANKS=Object.freeze([{radius:34,pts:[[638,1174],[1463,1174]]}]);
export const SWAMP_HIDDEN_PLANKS=Object.freeze([{radius:43,pts:[[1329,496],[1505,496],[1753,496]]}]);
export const swampBoards=e=>swampBoardsOpen(e)?[...SWAMP_PLANKS,...SWAMP_HIDDEN_PLANKS]:SWAMP_PLANKS;

const rect=(x,y,w,h)=>[[x-w/2,y-h],[x+w/2,y-h],[x+w/2,y],[x-w/2,y]];
export function swampSolidPolygons(e){
  const p=SWAMP_WORKS, o=e.swampRegion?.owned||{};
  const solids=[
    rect(herb.x-8,herb.y+52,88,49),
    // Tall cattails and stones, old gateway (the central arch is open).
    [[2224,432],[2344,408],[2436,454],[2442,505],[2271,496]],
    [[2619,470],[2754,425],[2775,353],[2832,355],[2851,419],[2914,421],
      [2921,292],[3067,285],[3059,417],[2970,414],[2966,502],[2900,553],[2675,554]],
    [[3032,236],[3184,258],[3209,342],[3215,392],[3290,395],[3325,596],[3200,633],[3014,594],[3014,538],[3046,496]],
    [[2817,1179],[2874,1148],[2955,1167],[2965,1224],[2904,1275],[2770,1276],[2733,1256]],
    rect(456,1219,80,40),
    [[2206,1723],[2315,1686],[2387,1728],[2435,1821],[2333,1844],[2171,1806]],
  ];
  if(!e.swamp?.water)solids.push(rect(798,1270,131,180));
  if(!e.swamp?.roots)solids.push(rect(1260,1270,160,180));
  if(!swampOutpostOpen(e))return solids;
  solids.push(rect(p.stall.x,p.stall.y-3,193,101),rect(p.plot.x,p.plot.y,294,216),rect(p.contracts.x,p.contracts.y,74,45));
  for(const key of ['viewUpper','viewLower','notch','ring','basketRing']) {
    const {x,y}=p[key];
    solids.push(rect(x,y,52,25));
  }
  if(swampBoardsOpen(e))solids.push(rect(p.niche.x,p.niche.y,104,57));
  if(!o.house)solids.push(rect(p.house.x+36,sill,512,201));
  else {
    solids.push(rect(p.house.x+36,sill-174,512,27),rect(p.house.x-146,sill,148,185),rect(p.house.x+293,sill,24,185),
      rect(doorX-121,sill,143,34),rect(doorX+121,sill,143,34),
      rect(p.brew.x,p.brew.y+4,95,71),rect(p.stock.x,p.stock.y+4,84,66));
  }
  return solids;
}

export function swampNav(e,polygon,bridge){
  const g=buildNav({...SWAMP_MAP,solids:[],cell:6});
  const {blocked,cols,rows}=g;
  blocked.fill(1);
  for(const shape of SWAMP_DRY_FLOORS)polygon(g,shape,0);
  if(swampBoardsOpen(e))polygon(g,SWAMP_NICHE_FLOOR,0);
  for(const {pts,radius} of swampBoards(e))bridge(g,pts,radius);
  for(const shape of swampSolidPolygons(e))polygon(g,shape,1);
  // Join paths first, then inset all surfaces by the mage's 34×22 feet.
  const mask=blocked.slice();
  for(let j=4;j<rows;j++)for(let i=3;i<cols-3;i++){
    const n=j*cols+i;
    if(mask[n])continue;
    for(let offset=n-4*cols;offset<=n;offset+=cols){
      if(mask[offset-3]||mask[offset-2]||mask[offset-1]||mask[offset]||mask[offset+1]||mask[offset+2]||mask[offset+3]){
        blocked[n]=1;break;
      }
    }
  }
  return g;
}
