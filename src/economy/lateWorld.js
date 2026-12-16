// Days 4–10: original world units, not expanded copies of the concept sheets.
// Every interaction has separate hit and walk loci; the floor is built from
// the same Catmull–Rom roads, riverbanks, yards and footprints as the renderer.
import { buildNav } from '../world/nav.js';
import { buildTerrain, distToRoad, distToWater } from '../world/terrain.js';
import { mulberry32 } from '../world/geometry.js';

const path = 'assets/economy/late/';
const names = 'inn stable wagon waystone bridge-broken root-bridge pump valve conservatory warehouse arch apothecary bakery council fair-stall house npc-innkeeper npc-daughter npc-mechanic npc-apothecary kryazh trel shop mushroom-log still cliff rocks plant-bed pedestal lamp wheel fountain town-gate annex hive shop-shelf kryazh-step trel-step npc-seller npc-clerk seedrack runeburner glassseedbed herbarium insulatedcellar sortingtray'.split(' ');
export const LATE_ART = Object.freeze({
  ...Object.fromEntries(names.map(k => [k, path + k + '.webp'])),
  paving:'assets/sprites/stone_path_01.webp', shrineDesk:'assets/city-interiors/archive_desk.webp',
  campfire:'assets/sprites/campfire_01.webp',
  wall:'assets/city-cozy/wall_face.webp', pillar:'assets/city-cozy/wall_post.webp',
  awning:'assets/chapter2/market_stall.webp',
  shelf:'assets/city-interiors/archive_shelf.webp', notes:'assets/chapter2/archive_document.webp',
  drinks:'assets/chapter2/potion_stable.webp', mechanicTable:'assets/city-interiors/society_workbench.webp',
  cargo:'assets/chapter2/crate.webp', guildHall:'assets/city-final/archive_exterior-v1.webp',
  craft:'assets/city-final/north_workshop_exterior-v1.webp', cottages:'assets/chapter2/city_house.webp',
  pier:'assets/city-cozy/hedge.webp', guest:'assets/chapter2/resident_man.webp',
  trader:'assets/v2/npcs/npc_trader.webp', millhand:'assets/v2/npcs/npc_mitya.webp',
  hawker:'assets/chapter2/merchant.webp', lab:'assets/chapter2/lab_machine.webp',
  ...Object.fromEntries(['cottage','interior','mint','mint-empty','stall','caravan'].map(k=>['road-'+k,path+'road-'+k+'.webp'])),
  roadGlass:'assets/economy/expansion/greenhouse.webp', roadGemGlass:'assets/economy/expansion/gemglass.webp',
});

const pos = (x,y) => ({x,y});
const ctrl = (id, label, x,y, choice='talk', kind='tap', approach=[0,128], extra={}) =>
  ({id,label,x,y,choice,kind,approach,w:108,h:112,...extra});
const person = (id,label,x,y,art) =>
  ctrl(id,label,x,y,'talk','tap',[82,111],{actor:art,h:142});
const gate = (x,y,dest,label,landing) => {
  const exit = !landing;
  return ctrl(exit ? 'scene-exit' : 'passage-'+dest, label, x,y,null,exit ? 'exit':'passage',
    [0,exit ? -35:44],{destination:dest,landing,trail:true,w:206,h:118});
};
const area = (title,width,height,spawn,exit,items) => ({
  title,width,height,spawn,exit,controls:Object.fromEntries([...items,exit].map(p=>[p.id,p]))
});
const wheel = (id,label,x,y) => ctrl(id,label,x,y,'turn','lever',[76,126]);
const trace = [[875,1660],[884,1594],[992,1568],[1032,1497],[996,1438],[1082,1376]].map(p=>pos(...p));
const riverX = 695, riverY = 2180, bridgeRail = 49;
const bank = ctrl('bridge-roots','Корневая переправа',riverX,2350,'life','hold',[27,121]);
const channels = [['west','запад',1070,1900],['center','центр',1655,1410],['east','восток',2290,1900]];
const sample = ([key,label,x,y])=>ctrl('sample-'+key,'Ветка · '+label,x+202,y-10,'life','hold',[58,124]);
const memory = (id,label,x,y,dx,dy,key,w,h) => ctrl('fair-'+id,label,x,y,'place','drag',[dx>0?60:-60,138],
  {drop:pos(x+dx,y+dy),key,w,h});
export const LATE_LAYOUT = Object.freeze({
  road:area('Тракт, который забыл дорогу',3600,4200,pos(839,3420),gate(552,3660,'village','К мельнице'),[
    person('innkeeper','Настасья',1520,2920,'npc-innkeeper'), bank,
    ctrl('wheel-track','Исчезнувшая колея',trace[0].x,trace[0].y,'astral','trace',[78,91],{trace}),
    wheel('waystone-bridge','Камень у моста',1760,1270),
    wheel('waystone-pine','Камень у сосны',1160,581),
    wheel('waystone-inn','Камень у двора',2710,1400),
    person('driver','Ульяна',2980,763,'npc-daughter'),
    ctrl('road-seal','Клеймо Гильдии',576,1010,'astral','hold',[82,115]),
    person('coachman','Обозник',1980,3050,'guest'),
    gate(494,684,'station','На станцию',pos(578,851)),
    gate(1910,453,'town','В городок',pos(1920,670)),
  ]),
  station:area('Станция под сухим оврагом',3400,4000,pos(1650,3190),gate(1650,3460,'road','На тракт'),[
    person('keeper','Прохор',1510,2930,'npc-mechanic'),
    ...channels.map(sample),
    ...channels.map(([key,label,x,y])=>wheel('valve-'+key,'Вентиль · '+label,x,y)),
    ctrl('dispatch','Приказ Гильдии',1050,695,'inspect','tap',[80,129]),
    person('workshop','Прохор',900,2480,'npc-mechanic'),
    ctrl('kryazh','Кряж',2470,785,'ritual','hold',[72,116],{actor:'kryazh'}),
    wheel('kryazh-lock','Затвор',2260,808),
    person('archivist','Архивариус',730,849,'trader'),
  ]),
  town:area('Торговый городок',3800,4400,pos(1880,3480),gate(1880,3830,'road','На тракт'),[
    person('fair-driver','Ульяна',1750,2890,'npc-daughter'),
    ctrl('vial','Пустой флакон',2140,2630,'astral','hold',[-80,88]),
    memory('stall','Прилавок',2200,2110,-176,70,'fair-stall',165,142),
    memory('cart','Тележка',960,2300,190,-72,'city_walk_cart',151,121),
    memory('lantern','Фонарь',1100,1630,-142,-155,'pendant',66,80),
    wheel('balance-lock','Противовес',740,2260),
    person('apothecary','Лавр',2660,2700,'npc-apothecary'),
    ctrl('council','Торговый совет',1990,842,'inspect','tap',[57,122]),
    ctrl('trill','Трель',2750,1670,'inspect','tap',[86,125],{actor:'trel'}),
    person('baker','Пекарня',780,2110,'baker'),
    person('artisan','Ремесленник',3130,1580,'millhand'),
    person('neighbor','Горожанка',1180,2990,'npc-marfa'),
  ]),
});
export const LATE_RESOURCES = { road:[ctrl('mistmint','Туманная мята',2910,3310,null,'resource',[-72,89])] };
const reunion = { x:2780,y:780 };

// A real walk-in cabin on the same road, not a second map or a teleport.
// Anchors are bottom centres; the controls below describe the clickable art.
export const ROAD_WORKS = Object.freeze({
  house:{x:1390,y:3680,w:514,h:532}, stall:{x:930,y:3660,w:236,h:274},
  plot:{x:1820,y:3700,w:209,h:139}, contracts:{x:1650,y:2960,w:116,h:131},
  caravan:{x:2140,y:2840,w:244,h:238}, rain:{x:2170,y:3000,w:119,h:123},
  brew:{x:1240,y:3535,w:111,h:106}, stock:{x:1540,y:3535,w:105,h:89},
});
export const inRoadHouse = (hero,e) => !!(hero && e?.late?.road?.done && e.regional?.owned?.house &&
  Math.abs(hero.x-ROAD_WORKS.house.x)<230 && hero.y>3456 && hero.y<=ROAD_WORKS.house.y);
const local = (id,label,dy,approach,w,h,extra) => {
  const place=ROAD_WORKS[id];
  return ctrl('reg-'+id,label,place.x,place.y-dy,null,'regional',approach,
    {w:w||place.w,h:h||place.h,...extra});
};
export function regionalTargets(e) {
  if (!e?.late?.road?.done) return [];
  const r=e.regional || {}, o=r.owned || {};
  const out=[
    local('contracts','Заказы тракта',60,[0,125]),
    local('caravan','Обоз у развилки',90,[0,130]),
    local('stall',o.stall?'Лавка':'Место для лавки',80,[0,150],234,181),
    local('plot',o.plot?'Мятная грядка':'Участок под мяту',60,[0,130]),
    local('house',o.house?'Войти в дом':'Дом на тракте',110,[0,170],495,244,
      {outside:true,door:o.house?pos(1390,3590):null,reach:208}),
  ];
  // The innkeeper accompanies the daughter during the fair investigation,
  // then resumes her work. This is a conversation, not the old rescue task.
  const town=e.late.town;
  if(town?.done || (!town?.driver && e.scene!=='town'))
    out.push({...LATE_LAYOUT.road.controls.innkeeper,...reunion,approach:[12,156],kind:'regional',id:'reg-host'});
  if (o.house) out.push(
    local('brew','Дорожный котёл',75,[70,130],135,163,{indoor:true}),
    local('stock','Запасы',75,[-70,130],135,163,{indoor:true}),
    ctrl('reg-exit','Во двор',1390,3680,null,'regional',[0,-63],
      {indoor:true,door:pos(1390,3760),w:136,h:78}),
  );
  if ((r.caravan==='city' || r.caravan==='inn') && r.rain!=='done')
    out.push(local('rain','Груз под дождём',60,[0,125]));
  return out;
}

function regionalSolids(solids,e) {
  if (!e?.late?.road?.done) return;
  const solid=(x,y,w,h)=>solids.push({x:x-w*.5,y:y-h,w,h});
  const {house,stall,plot,contracts,brew,stock}=ROAD_WORKS;
  solid(contracts.x,contracts.y,92,55);
  solid(stall.x,stall.y,212,90);
  solid(plot.x,plot.y,164,72);
  // The foundation remains occupied until the construction site opens.
  if (!e.regional?.owned?.house) {solid(house.x,house.y,480,250);return;}
  solid(house.x,3456,480,26);
  for (const dir of [-1,1]) {
    solid(house.x+dir*225,house.y,30,249);
    solid(house.x+dir*155,house.y,170,41);
  }
  solid(brew.x,brew.y,106,65);
  solid(stock.x,stock.y,104,61);
}

export function lateTargets(id,e) {
  const q = e.late?.[id] || {};
  const out=[];
  for(const p of Object.values(LATE_LAYOUT[id].controls)){
    if(p.id==='innkeeper' && q.done || (p.id==='innkeeper' || p.id==='driver') && e.late?.station?.done)continue;
    if (p.id === 'innkeeper' && q.lit) out.push({...p,...reunion,approach:[12,156]});
    else if (p.id === 'driver' && !q.lit || p.id === 'keeper' && q.stopped ||
      p.id === 'workshop' && !q.stopped || p.id === 'apothecary' && q.done ||
      p.id === 'bridge-roots' && q.roots || p.id === 'wheel-track' && q.track ||
      p.id === 'kryazh' && q.kryazh || p.id === 'trill' && q.trill ||
      p.kind === 'drag' && q[p.id.slice(5)]) continue;
    else if (p.id==='kryazh' && q.trial==='ready') out.push({...p,label:'Договор · 220 + травы'});
    else out.push(p);
  }
  if (id==='road') out.push(...regionalTargets(e));
  return out;
}

const plans = {};
// Geometry of villages at crossroads, plazas and parallel countryside trails.
const definitions = {
  road:{
    seed:183, waters:[
      [113,19,[[-300,1975],[354,2160],[695,2180],[1200,2212],[1950,2180],[2570,2100],[3080,2020],[3920,1630]]],
      [49,15,[[46,350],[115,685],[130,1106],[246,1400],[302,1670],[347,2170]]],
      [53,10,[[-150,2700],[62,2920],[157,3140],[206,3290],[155,3500],[-150,3740]]],
    ],
    ways:[
      [144,[[185,4090],[552,3660],[850,3420],[1300,3270],[1805,3200],[1920,2930],[1815,2600],[1930,2300]]],
      [112,[[1910,3030],[1500,3070],[1075,2930],[1280,2553],[1815,2500],[2320,2528],[2480,2940],[2230,3130],[1850,3210]]],
      [125,[[1330,2580],[1055,2600],[732,2510],[695,2320]]],
      [110,[[2460,2890],[2960,2610],[3300,2780],[3140,3160],[2880,3370],[2450,3630],[2010,3560],[1770,3200]]],
      [86,[[3020,3480],[3275,3280],[3130,3140],[2790,3120],[2610,3230],[2485,3625]]],
      [128,[[695,2040],[655,1860],[970,1640],[1050,1490],[1310,1350],[1970,1490],[1930,2060]]],
      [123,[[1870,1470],[2310,1190],[2700,1070],[2880,939],[3030,681]]],
      [127,[[1830,1460],[2460,1570],[2800,1510],[3100,1330],[2870,895]]],
      [100,[[1300,1350],[1310,1040],[1145,665],[1440,480]]],
      [96,[[1290,1180],[915,1110],[640,1190],[500,935],[494,601]]],
      [135,[[2700,1070],[2200,984],[1920,665],[1910,453],[1970,115]]],
    ],
    yards:[[1850,2930,565,282],[2840,743,485,210],[2750,1450,222,127],[1180,618,138,130],
      [1730,1290,181,160],[2970,3290,187,172],[533,868,149,233],[590,3360,249,163]],
  },
  station:{
    seed:674, waters:[[82,20,[[3380,260],[3090,819],[3200,1300],[2930,1800],[3100,2150],[3000,2450],[3180,2860],[3580,3020]]]],
    // Terraces have their own paving. Stairs join the courtyards across
    // grass or rock; the maintenance tracks skirt their sides.
    ways:[
      [168,[[1650,3900],[1650,3460],[1650,3170],[1650,2720],[1660,2280],[1660,2080]]],
      [103,[[721,3110],[420,3040],[289,2860],[330,2660],[613,2596]]],
      [110,[[2550,3170],[2890,3190],[2900,2780],[2770,2590],[2460,2580]]],
      [98,[[620,2560],[432,2360],[477,2170],[794,2020]]],
      [105,[[2480,2590],[2650,2340],[2590,2110],[2440,2010]]],
      [117,[[1345,1830],[1354,1655],[1354,1570],[1493,1480]]],
      [117,[[2030,1840],[2030,1640],[2030,1540],[1910,1480]]],
      [140,[[1780,1360],[1800,1203],[1800,900]]],
      [103,[[875,1930],[629,1800],[547,1540],[872,1390],[931,1198],[941,970]]],
      [101,[[2460,1810],[2680,1640],[2660,1420],[2590,1160],[2500,925]]],
      [115,[[1010,920],[1540,899],[1950,876]]],
    ],
    // Fifth coordinate = radius of a rounded, man-made courtyard.
    yards:[[1660,3087,1060,248,112],[1650,3330,418,99,66],
      [1590,2530,1038,160,52],[1670,1935,926,259,92],
      [1700,1422,352,174,49],[971,755,436,266,45],[2166,782,590,251,87],
      [727,1428,235,173,56],[2572,1295,152,119,57]],

  },
  town:{
    seed:548, waters:[
      [61,17,[[366,-300],[275,350],[350,860],[213,1240],[-100,1510]]],
      [60,18,[[3860,1100],[3570,1550],[3494,1880],[3590,2390],[3705,2990],[3400,3550],[3230,3800],[2860,4470]]],
      [54,16,[[-300,3220],[280,3440],[700,3870],[880,4490]]],
    ],
    // A gate promenade, baker's lane and smithy lane meet at the fair.
    // Courtyards stop short of the through streets, leaving room for planting.
    ways:[
      [178,[[1880,4390],[1880,3780],[1880,3390],[1850,2920],[1930,2570],[1870,2300]]],
      [126,[[1890,3350],[1660,3600],[1280,3620],[905,3380],[536,3160],[340,2880],[452,2530],[845,2430]]],
      [117,[[1840,3490],[2190,3650],[2600,3680],[3040,3500],[3160,3260],[3030,2990],[2820,2830]]],
      [118,[[550,3150],[965,3030],[1440,3010],[1810,2990],[2160,3100],[2610,2890],[2890,2790]]],
      [158,[[1850,2420],[1530,2280],[1160,2240],[780,2190]]],
      [109,[[550,2390],[462,2220],[676,2106],[1008,2054],[1170,1850],[1160,1670]]],
      [103,[[484,2070],[296,1880],[401,1540],[705,1420],[854,1190],[895,895]]],
      [111,[[680,1430],[708,1570],[876,1670],[1140,1660],[1370,1480],[1580,1260],[1620,1010]]],
      [144,[[1490,1820],[1460,1580],[1630,1330],[1980,1020]]],
      [141,[[2230,1770],[2320,1510],[2270,1260],[2080,1020]]],
      [113,[[790,913],[941,749],[1320,735],[1440,927],[1730,1010]]],
      [100,[[818,1230],[1170,1210],[1420,1140],[1490,990]]],
      [124,[[2120,1000],[2430,1030],[2720,1190],[3130,1180],[3325,1410],[3120,1710]]],
      [120,[[2350,1900],[2640,1780],[2960,1750],[2970,1910],[3100,2110],[2970,2260],[2500,2260],[2320,2140]]],
      [121,[[3190,2070],[3330,2380],[3230,2700],[2920,2830]]],
      [128,[[1910,2660],[2140,2630],[2420,2790],[2760,2820]]],
      [105,[[2430,1050],[2570,736],[2790,673],[2950,778],[3150,736]]],
    ],
    yards:[[1840,1970,651,357,182],[1830,2270,421,160,119],[1830,2890,446,213,122],
      [1990,984,407,176,81],[915,2260,286,187,86],[2750,2725,280,150,78],
      [2930,1650,288,136,68],[823,915,178,132],[3100,1980,181,98],
      [1880,3400,299,170],[1320,3480,174,143],[2700,3490,184,158],[1290,2910,221,141]],

  },
};

function dressRoad(add,gate,steps) {
  // Mill crossing, caravan circle, second (ruined) bridge and the mint hollow.
  add('old-mill',500,3340,427,363,true);
  add('city_walk_sacks',719,3350,117,84);
  add('city_walk_herbbed',393,3438,121,91);
  add('lamp',431,3521,70,151);
  add('wagon',1630,2780,246,188);
  add('wagon',2140,2840,240,182,true,.86,.60,'trade-wagon');
  add('stable',1320,2960,234,189);
  add('well',1855,2980,187,190);
  add('cargo',2170,3000,119,123,false,.86,.60,'trade-cargo');
  add('city_barrel',2266,3010,83,105);
  add('city_walk_sacks',1930,2820,120,93);
  add('city_walk_woodpile',1230,3090,146,101);
  // A hitching rail behind each wagon. The road in front of the well
  // remains open; a lamp on either bank frames both ends of each bridge.
  for(const x of [1470,1625,2090,2245])add('city_walk_fence_wood',x,2686,158,75);
  for(const [x,y] of [[1382,2800],[2300,3000],[1810,2440],[2070,2440],[553,2442],[840,2442]])
    add('lamp',x,y,68,154);
  add('red-maple',316,2690,330,401);
  add('resin_log_01',731,2423,163,120,false,0,0,'root');
  add('bridge-broken',1940,riverY+223,190,446,false,0,0,'ground');
  add('root-bridge',riverX,riverY+223,190,446,false,0,0,'bridge');
  add('cliff',2925,3210,346,290);
  add('forest-pine',3115,3220,240,274);
  add('rocks',2650,3470,224,153);
  add('flora',2790,3398,118,102,true,0);
  add('flora',3050,3440,157,122,false,0);
  // Three signal posts spread across both forks of the upper road.
  for(const name of ['bridge','inn','pine']){
    const {x,y}=LATE_LAYOUT.road.controls['waystone-'+name];
    add('waystone',x,y+80,142,176);
    add('rocks',x-133,y+63,109,91);
    add('rock_medium_01',x+113,y+16,77,98);
    add('flora',x-83,y+75,80,74,true,0);
  }
  add('forest-pine',966,592,296,386);
  add('forest-pine',1580,1040,288,353,true);
  for(const [x,y] of [[410,1200],[556,1477],[638,1695],[342,645],[763,793]])add('cliff',x,y,265,233,x>565);
  add('cargo',761,980,127,116);
  add('city_barrel',866,963,82,94);
  add('city_walk_sacks',801,1055,115,91);
  add('pedestal',576,1074,106,144);
  add('arch',494,664,241,207,false,.84,.42,'secret');
  steps(494,684,146,10,'secret');
  add('inn',3075,664,586,438);
  add('stable',2530,620,349,274,true);
  add('city_walk_cart',2578,735,151,108);
  add('city_walk_woodpile',2780,640,127,83);
  for(const x of [2450,2650,3200,3400])add('city_walk_fence_wood',x,949,204,82);
  add('city_walk_herbbed',3250,904,146,102);
  add('pier',2580,891,234,103);
  add('lamp',2704,961,78,157);
  add('lamp',3140,961,78,157);
  gate(1910,418,375,251);
}
function dressStation(add,gate,steps){
  steps(1650,3430,245,12);
  for(const x of [1225,1425,1875,2075])add('wall',x,3444,205,88,false,.97,.48,'wall');
  for(const x of [1123,1517,1783,2177])add('pillar',x,3448,43,122,false,.84,.38,'wall');
  for(const x of [1472,1828])add('lamp',x,3510,85,158);
  add('warehouse',955,3010,492,340);
  add('warehouse',2260,2990,432,307,true);
  add('stable',2690,3083,311,267);
  add('wagon',2090,3265,217,165,true);
  add('city_walk_cart',1255,3220,167,134);
  for(const [x,y] of [[1154,3065],[1069,3100],[2411,3077],[2494,3123],[1987,3045]])add('cargo',x,y,105,114);
  for(const x of [781,853,1240,2600])add('city_barrel',x,3060,80,94);
  // High shelves and rock banks leave open stairs between each terrace.
  for(const [start,count,y] of [[484,5,2800],[1948,4,2800],[586,4,2410],[1920,4,2410],
      [720,2,1710],[2310,2,1710],[1150,1,1520],[1250,2,1260],[2110,2,1260]]) {
    for(let i=0;i<count;i++)add('cliff',start+i*218,y+(i%2)*14,277,236,i%2,.9,.42,'terrace');
  }
  for(const [x,y,w] of [[1650,2695,222],[1660,2185,201],[1354,1570,161],[2030,1570,151],
     [1800,1150,179],[931,1070,141]])steps(x,y,w,9);
  add('mechanicTable',722,2540,241,159);
  add('mechanicTable',1083,2490,176,141,true);
  add('lab',2110,2540,163,168);
  add('city_barrel',2555,2553,98,116);
  add('cargo',2460,2604,100,102);
  add('city_walk_cart',2257,2566,136,107);
  add('pump',1668,2040,390,387);
  for(const [name,,x,y] of channels){
    add('valve',x,y+63,122,162);
    add('plant-bed',x+202,y+41,142,119,false,.84,.48,'sample-'+name);
    if(name!=='center')add('mechanicTable',x+106,y-126,219,129,name==='west');
  }
  // The cutaway archive arcade and its cabinets share a single footprint.
  add('guildHall',977,633,811,558,false,.80,.38,'archive');
  add('shrineDesk',1050,760,228,136);
  add('notes',1050,704,95,85,false,0,0,'dispatch');
  add('city_walk_porch_pots',1286,633,112,106);
  add('city_walk_porch_pots',671,635,119,107,true);
  add('conservatory',2180,654,784,501);
  add('plant-bed',1784,744,180,130,false,.82,.59,'glass');
  add('plant-bed',2010,921,230,156,false,.82,.59,'glass');
  add('plant-bed',2620,779,211,172,false,.82,.59,'glass');
  add('valve',2260,864,105,142);
  add('rocks',2400,1520,219,147);
  add('warehouse',580,1400,320,216,true);
  add('city_walk_herbbed',730,1530,180,122);
  for(const [x,y] of [[640,3100],[1940,3140],[1480,2690],[1840,2690],[1420,2260],[1900,2260],
    [863,2010],[2644,1960],[2020,1440],[1430,1310],[605,843],[1320,843],[2690,946],[2400,2575],[580,2650]])
    add('lamp',x,y,65,161);
}
function dressTown(add,gate,steps){
  gate(1880,3820,496,405);
  const houses=[[1280,3480,305],[2474,3500,307],[2860,3360,312],[2600,3120,266],[955,3235,277],
    [525,2980,302],[1174,2860,315],[644,2765,284],[3300,3085,309],[488,1854,271],
    [990,1575,269],[620,1300,281],[2709,1089,304],[3120,1070,252],[3000,585,286]];
  houses.forEach(([x,y,w],i)=>{
    add(['house','cottages','house','iva_hut'][i%4],x,y,w,w*.94,i%3===0);
    add(i%2?'city_walk_porch_pots':'city_walk_pumpkins',x-w*.44,y+36,94,77);
  });
  // Small gardens belong to a particular house and frame a clear door.
  for(const [x,y,dir] of [[1280,3480,1],[2474,3500,-1],[955,3235,-1],[1174,2860,-1],
    [3300,3085,-1],[488,1854,1],[2709,1089,-1],[3120,1070,1]]){
    const edge=x+dir*197;
    add('city_walk_herbbed',edge,y+3,130,92);
    add('pier',edge,y+74,188,85,dir<0);
  }
  for(const [x,y] of [[1580,3440],[2160,3440],[1460,2820],[2290,2840],[2300,1130],[1700,1130],
    [2540,2030],[1340,2040],[1480,2410],[2260,2490],[3260,2320],[988,915],[491,2120]])
    add('city_walk_flowerbed',x,y,142,88);
  for(const x of [1718,2262]){
    add('pier',x,921,163,85);
    add('city_walk_flowerbed',x,991,149,84);
  }
  add('council',1990,813,810,578);
  steps(1990,823,312,11);
  add('city_walk_tree_plum',1460,823,319,333);
  add('guildHall',1080,1100,422,355);
  add('apothecary',2810,2620,611,455);
  add('city_walk_herbbed',3050,2720,153,119);
  add('city_walk_porch_pots',2515,2723,125,109);
  add('bakery',777,1995,447,373);
  add('city_walk_sacks',624,2128,121,99);
  add('city_barrel',895,2055,80,102);
  add('valve',740,2320,119,143);
  add('craft',2945,1480,544,378);
  add('oven-lit',2960,1570,129,161);
  add('city_walk_woodpile',2720,1560,161,96);
  add('old-mill',3245,1930,363,297);
  add('city_walk_sacks',3310,2002,123,95);
  add('fountain',1830,2110,330,289);
  add('fountain',804,913,188,171,true);
  add('gold-oak',3220,827,521,615);
  add('pedestal',2750,1734,127,131);
  for(const [x,y] of [[1390,1860],[1650,1750],[1940,1720],[2220,1790],[2450,1900]]){
    add(x===1650 || x===2220?'awning':'fair-stall',x,y,238,202,x<1800,.9,.48,'stall');
    add(x%3?'city_barrel':'city_walk_sacks',x-88,y+67,80,90);
  }
  add('guest',1470,1930,88,133,false,.47,.21,'citizen');
  add('trader',1730,1830,89,136,true,.47,.21,'citizen');
  add('npc-marfa',2105,1863,86,133,false,.47,.21,'citizen');
  add('hawker',2500,2020,90,132,true,.47,.21,'citizen');
  add('npc-innkeeper',1520,2830,105,144,true,0,0,'family');
  add('city_walk_cart',2430,3350,171,127);
  add('cargo',2174,2402,143,108,true,.86,.54,'shop-slot');
  for(const [x,y] of [[1644,3870],[2116,3870],[1690,3140],[2060,3140],[1350,2560],[2450,2540],[1278,2020],[2586,2140],
    [1610,1420],[2380,1400],[1608,963],[2370,963],[3010,2910],[1320,1700],[995,2150],[2720,1820],[2220,3560],[1390,3300]])
    add('lamp',x,y,79,179);
}

function construct(id) {
  const size = LATE_LAYOUT[id], data = definitions[id];
  const roads = data.ways.map(([w,pts],i)=>({id:id+i,w,pts,kind:id==='road'?'dirt':'stone',seamless:true,urban:id!=='road'}));
  const waters = data.waters.map(([base,extra,pts],i)=>({id:'water'+i,type:'river',base,extra,pts}));
  const terrain=buildTerrain({ROADS:roads,WATERS:waters});
  const rng=mulberry32(data.seed), props=[], solids=[], details=[], steps=[];
  const solid=(x,y,w,h)=>solids.push({x:x-w*.5,y:y-h,w,h});
  const add=(k,x,y,w,h,flip=false,footW=.86,footH=.60,tag='')=>{
    props.push({k,x,y,w,h,flip,tag});
    if (footW>0) solid(x,y-2,w*footW,h*footH);
  };
  const gate=(x,y,w,h)=>{
    add('town-gate',x,y,w,h,false,0,0,'gate');
    for(const dir of [-1,1])solid(x+w*.377*dir,y-6,w*.205,h*.39);
  };
  const stair=(x,y,w,n,tag)=>steps.push({x,y,w,n,tag});
  ({road:dressRoad,station:dressStation,town:dressTown})[id](add,gate,stair);
  const nodes = [...Object.values(size.controls),...LATE_RESOURCES[id]||[]];
  const clear=[];
  for(const p of nodes) {
    clear.push(p,pos(p.x+p.approach[0],p.y+p.approach[1]));
    if (p.landing) clear.push(p.landing);
    if (p.drop) clear.push(p.drop);
    if (p.trace) clear.push(...p.trace);
  }
  clear.push(size.spawn);
  const nearTown = (x,y,extra=0) => data.yards.some(([cx,cy,w,h,r])=>r
    ? Math.abs(x-cx)<w+extra && Math.abs(y-cy)<h+extra
    : ((x-cx)/(w+extra))**2+((y-cy)/(h+extra))**2<1);
  const reserve=(x,y,r) => clear.some(p=>Math.abs(p.x-x)<r && Math.abs(p.y-y)<r);
  // Fill the forest from the outside in. No dense backdrop or invisible mask
  // is painted across open ground. Each physical trunk has its own footprint.
  const trees=['forest-pine','gold-oak','pine','red-maple','maple','forest-cedar','birch'];
  for(let y=-20; y<size.height+320; y+=109) for(let x=-100;x<size.width+120;x+=128){
    const px=x+rng()*80, py=y+rng()*69;
    if (distToWater(terrain,px,py,96)<83 || distToRoad(terrain,px,py,145)<119 || nearTown(px,py,43) ||
        reserve(px,py,185) || (id==='station' && px>=873 && px<=2052 && py<1280 && py>972) || props.some(p=>!p.trunk && Math.abs(px-p.x)<p.w*.5+45 && py>p.y-p.h*.62 && py<p.y+140)) continue;
    const h=245+rng()*138, w=h*(.77+rng()*.16);
    const k=trees[Math.floor(rng()*trees.length)];
    const tree={k,x:px,y:py,w,h,flip:rng()<.5,trunk:true};
    const size=60+rng()*72;
    const bush={k:rng()<.34?'flora':'bush',x:px+(rng()-.5)*195,y:py+20,w:size*1.25,h:size*.77,flip:rng()<.5};
    // Keep the original seed sequence (and every distant tree) unchanged.
    // Clear the front walk too; otherwise a tree south of the yard hides it.
    if(id==='road' && px>=741 && px<=2055 && py>=3320 && py<=4140)continue;
    props.push(tree);
    solid(px,py-2,w*.41,h*.31);
    details.push(bush);
  }
  // Irregular reed beds interspersed with bare banks. Keep both approaches
  // and the two mill wheels clear, even where river polylines join.
  for(const w of terrain.waters) for(let j=0;j<w.poly.length;){
    const start=j,[x,y]=w.poly[start];
    j+=5+Math.floor(rng()*12);
    if(reserve(x,y,177) || distToRoad(terrain,x,y,44)<44 || (id==='road' &&
      ((Math.abs(y-riverY)<260 && (Math.abs(x-riverX)<175 || Math.abs(x-1940)<175)) ||
        (x<296 && Math.abs(y-3280)<110))) || (id==='town' && x>3320 && Math.abs(y-1880)<110))continue;
    const count=rng()<.45 ? 1:3;
    for(let n=0;n<count;n++){
      const side=22+rng()*43, [px,py]=w.poly[Math.min(start+n*2,w.poly.length-1)];
      if(distToRoad(terrain,px,py,45)<45 || distToWater(terrain,px,py,18)>16)continue;
      details.push({k:rng()<.37?'moss-rock':'reeds_01',x:px,y:py+6,w:side*1.16,h:side,flip:rng()<.5});
    }
  }
  // Speckle both edges of the path without ever blocking a tap or walking lane.
  for (const r of terrain.roads) for(const [x,y] of r.poly) {
    if(rng()<.82 || distToWater(terrain,x,y,35)<23) continue;
    const size=4+rng()*11;
    details.push({k:'life_leaf',x:x+rng()*14,y:y+rng()*10,w:size*1.62,h:size,flip:rng()<.5});
  }
  // Flowers and low clover break up the grass at a junction. They are
  // ground cover, not another batch of resources to collect or collide with.
  for(let i=0;i<3200;i++){
    const x=rng()*size.width,y=rng()*size.height;
    if(nearTown(x,y) || reserve(x,y,75) || distToWater(terrain,x,y,45)<34)continue;
    const edge=distToRoad(terrain,x,y,154);
    if(edge<17 || edge>144)continue;
    const key=['flora','bush','flower_white_01','flower_purple_01','flora'][i%5];
    const h=(key==='bush'?60:19)+rng()*(key==='flora'?64:37);
    details.push({k:key,x,y,w:h*1.6,h,flip:rng()<.5});
  }
  if(id==='town'){
    for(let i=0;i<34;i++){
      const f=i*2*Math.PI/34;
      details.push({k:['flora','flower_white_01','flower_purple_01'][i%3],
        x:1830+Math.cos(f)*146,y:2078+Math.sin(f)*57,w:71,h:57,flip:i%2});
    }
  }
  if(id==='road'){
    for(let i=0;i<49;i++){
      const f=i*Math.PI*2/49;
      details.push({k:i%4?'flora':'flower_purple_01',x:2910+Math.cos(f)*(110+rng()*110),
        y:3310+Math.sin(f)*(80+rng()*76), w:36+rng()*43,h:33+rng()*23,flip:i%2});
    }
  }
  props.sort((a,b)=>a.y-b.y);
  return {...size,terrain,props,solids,details,steps,yards:data.yards,seed:data.seed};
}
export function latePlan(id) {
  return plans[id] ||= construct(id);
}
export function lateNav(id,e) {
  const plan=latePlan(id), q=e.late?.[id] || {};
  const solids=plan.solids.slice();
  if (id==='road') regionalSolids(solids,e);
  for (const r of plan.terrain.waterRects) {
    if (id!=='road' || !q.roots || r.y<riverY-180 || r.y>riverY+180 || r.x>=riverX+bridgeRail || r.x+r.w<=riverX-bridgeRail) {
      solids.push(r);
      continue;
    }
    const l=riverX-bridgeRail, h=riverX+bridgeRail;
    if (r.x<l) solids.push({...r,w:l-r.x});
    if (r.x+r.w>h) solids.push({...r,x:h,w:r.x+r.w-h});
  }
  for (const p of lateTargets(id,e)) if(p.actor)
    solids.push({x:p.x-21,y:p.y+30,w:42,h:p.actor==='trel'?24:38});
  if(id==='road' && q.lit && !e.late?.station?.done)
    solids.push({x:3131,y:734,w:168,h:80});
  if(id==='town'){
    if(!q.done)solids.push({x:(q.lantern?1668:1520)-21,y:2797,w:42,h:33});
    for(const p of Object.values(plan.controls)) if (p.drop) {
      const where=q[p.id.slice(5)] ? p.drop:p;
      solids.push({x:where.x-p.w*.41,y:where.y-p.h*.12,w:p.w*.82,h:p.h*.54});
    }
  }
  // Fogged borders remain beyond the tall canopies. Both sides of the
  // river reach past the map edge; walking around the crossing is impossible.
  const {width,height}=plan;
  solids.push({x:0,y:0,w:width,h:296},{x:0,y:height-300,w:width,h:300},
    {x:0,y:0,w:160,h:height},{x:width-176,y:0,w:176,h:height});
  return buildNav({width,height,solids,cell:12,pad:17});
}

