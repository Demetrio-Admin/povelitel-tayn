// One continuous forest region at the starting map scale. World coordinates
// are ground anchors (centre of the object's feet), not artwork rectangles.
// The forest ledger and scene/control IDs are unchanged across the redraw.
export const FOREST_MAP = Object.freeze({ x:0, y:0, width:3184, height:1960 });
export const FOREST_MAP_ART = 'assets/economy/late/forest-estate-map.webp';
const asset = 'assets/economy/late/forest-';
export const FOREST_WORK_ART = Object.freeze({
  ...Object.fromEntries(['cottage','interior','stall','nursery','nursery-empty','sluice','sluice-dry','seeds',
    'caretaker','workbench','display','hearth'].map(k => [k,asset+k+'.webp'])),
  rack:'assets/economy/late/seedrack.webp',
  moonHearth:'assets/economy/late/runeburner.webp',
  seller:'assets/economy/late/npc-seller.webp',
  glass:'assets/economy/expansion/gemglass.webp',
});
const p = (x,y) => ({x,y});
const box = (x,y,w,h) => ({x,y,w,h});
const rect = (x,y,w,h) => [[x-w/2,y-h],[x+w/2,y-h],[x+w/2,y],[x-w/2,y]];
const px = pairs => pairs.map(([x,y])=>[Math.round(x*FOREST_MAP.width/1600),Math.round(y*FOREST_MAP.height/984)]);

export const forestClearingOpen = e => !!e?.forest?.restored;
export const inForestClearing = (hero,e) => !!hero && forestClearingOpen(e) && hero.x <= 1560;
// Same hero-centred framing as the starting location. No building focus
// or scale changes as the player crosses a doorway or passes the oak.
export function forestCameraX(heroX, viewWidth) {
  return viewWidth >= FOREST_MAP.width ? (FOREST_MAP.width-viewWidth)*.5
    : Math.max(0,Math.min(FOREST_MAP.width-viewWidth,heroX-viewWidth*.5));
}

// Width and height are draw boxes (sprite draws fit without stretching).
export const FOREST_WORKS = Object.freeze({
  house: box(758,793,340,350),
  stall: box(1250,1028,184,184),
  contracts: box(1494,1006,90,120),
  caretaker: box(984,1024,79,128),
  plot: box(567,1345,184,126),
  plot2: box(805,1345,176,120),
  irrigation: box(354,1300,163,145),
  roots: box(465,1449,105,73),
  lever: box(399,1235,74,94),
  seeds: box(1130,1341,88,89),
  fern: box(871,1432,84,82),
  heather: box(1439,1484,83,91),
  bell: box(1012,1379,83,91),
  brew: box(664,703,88,91),
  stock: box(852,702,85,81),
});
export const FOREST_HOUSE_DOOR_X = FOREST_WORKS.house.x + 51;

const node = (id,x,y,label,approach,extra={}) => ({id,x,y,label,approach,w:97,h:96,...extra});
const rootPath = [p(2160,996),p(2137,952),p(2199,909),p(2202,860),p(2169,800),p(2189,738)];
const sceneExit = node('scene-exit',1920,1710,'В деревню',[0,34],{
  kind:'exit',destination:'village',w:148,h:102,
});
const forestControls = [
  node('root-trace',rootPath[0].x,rootPath[0].y,'Живые корни',[-12,96],{kind:'trace',trace:rootPath,choice:'inspect'}),
  node('fawn',1876,933,'Вереск',[0,118],{kind:'hold',choice:'life'}),
  node('tree-stones',1980,1014,'Завал у дерева',[-18,86],{kind:'drag',drop:p(1795,904),choice:'telekinesis'}),
  node('tree-bramble',2778,851,'Сухие путы',[-59,99],{kind:'hold',choice:'fire'}),
  node('tree-roots',2294,955,'Придавленные корни',[-54,108],{choice:'veresk'}),
  node('tree-heart',2200,813,'Сердце дуба',[-13,238],{kind:'hold',choice:'life',reach:252}),
  node('swamp-trace',2910,804,'След под аркой',[0,46],{choice:'inspect'}),
  // The return landing is far enough from the threshold to avoid retriggering it.
  node('passage-swamp',2910,804,'На болота',[0,46],{
    kind:'passage',destination:'swamp',landing:p(2848,903),w:154,h:108,
  }),
  sceneExit,
];
export const FOREST_SCENE = Object.freeze({
  title:'Лес, который забыл весну', spawn:p(2030,1590), exit:sceneExit,
  controls:Object.freeze(Object.fromEntries(forestControls.map(n=>[n.id,n]))),
});
const resource = (id,x,y,label,approach,reach) =>
  node(id,x,y,label,approach,{kind:'resource',w:77,h:89,reach,outside:true});
export const FOREST_RESOURCES = Object.freeze([
  resource('forestroot',1784,1114,'Живой корешок',[61,-20]),
  resource('pollen',1578,1274,'Серебряная пыльца',[-88,46]),
  resource('treesap',2420,851,'Живица',[86,112]),
]);

// The map plate is uncropped 1599×984 (nominal concept grid 1600×984).
// Rasterize its meadow and the visible path, then subtract rocks, water and
// feet-space obstacles before the shared hero-footprint inset. No color
// picking, invisible navigation gates or generated dirt trail overlays.
export const FOREST_YARD_FLOOR = Object.freeze(px([
  [875,975],[841,920],[771,883],[693,895],[607,904],[535,906],[427,900],[378,852],[282,813],
  [218,732],[171,699],[143,562],[116,534],[139,476],[114,420],[108,369],[119,344],[121,268],
  [196,235],[240,169],[322,115],[442,116],[525,205],[640,197],[741,214],[800,165],[859,161],
  [891,277],[817,341],[858,405],[897,450],[925,421],[1033,431],[1102,501],[1179,490],[1298,414],
  [1332,448],[1411,422],[1424,370],[1494,370],[1494,438],[1535,488],[1572,484],[1552,581],
  [1478,602],[1416,653],[1356,688],[1312,710],[1232,732],[1205,792],[1140,840],[1084,872],
  [1034,900],[971,950],[950,976],
]));
const forestGroundSolids = [
  // Mossy boulder group beside, not across, the only path.
  px([[795,680],[842,625],[913,598],[975,614],[1006,665],[955,706],[866,712]]),
  // Nonwalkable low log/groundcover island. Grass around its edges is open.
  px([[385,829],[437,781],[486,706],[601,704],[741,751],[762,783],[724,829],[642,848],[547,851],
    [476,839],[409,818],[382,810]]),
  // Boulder toes at the sunlit northern treeline.
  px([[503,193],[522,171],[570,156],[612,164],[642,198],[621,222],[581,230],[538,221],[513,209]]),
  px([[615,211],[634,188],[660,186],[700,203],[721,225],[712,250],[668,257],[631,249]]),
  px([[699,238],[714,211],[742,212],[767,226],[768,250],[743,262],[720,255]]),
  // The two visible foundations of the stone arch.
  px([[1349,390],[1385,371],[1411,379],[1422,426],[1374,436],[1349,418]]),
  px([[1494,386],[1535,397],[1556,424],[1544,459],[1502,447],[1495,420]]),
  // Creek-side rocks inviting neither a false bridge nor a walk through water.
  px([[132,455],[170,426],[199,446],[201,475],[184,499],[149,499]]),
  px([[129,574],[149,551],[179,557],[188,584],[157,603],[131,601]]),
];
export const FOREST_SPRING_BASIN = Object.freeze([
  [274,1238],[287,1205],[344,1200],[386,1211],[419,1241],[427,1282],[412,1301],[358,1308],[298,1298],[276,1278],
]);
export const FOREST_FX = Object.freeze({
  restored:[[2135,981,63],[2285,1000,54],[2392,978,48],[2056,955,53]],
  glow:p(2191,837),
  archSeal:[p(2818,858),p(2978,858)],
  irrigation:{
    start:[381,1292],
    common:[403,1305,418,1329,457,1331],
    private:[487,1334,518,1315,549,1325],
    public:[488,1355,509,1385,548,1396],
  },
});

export const inForestHouse = (hero,e) => !!(hero && e?.forestRegion?.owned?.house && forestClearingOpen(e) &&
  Math.abs(hero.x-FOREST_WORKS.house.x)<143 && hero.y>FOREST_WORKS.house.y-134 && hero.y<=FOREST_WORKS.house.y);
const target = (id,label,art,centerY,dx,dy,extra={}) => ({
  ...art,id:'forest-'+id,label,y:art.y-centerY,approach:[dx,dy],kind:'regional',outside:true,...extra,
});
export function forestTargets(e) {
  if(!forestClearingOpen(e))return [];
  const o=e.forestRegion?.owned||{}, w=FOREST_WORKS, {house}=w;
  const out=[
    // Landmark only. There is no transition, tap teleport, or second path.
    target('clearing','Хозяйство',box(1589,1071,89,116),0,-37,53,{trail:true}),
    target('house',o.house?'Войти в дом':'Лесной дом',house,84,51,147,
      {w:304,h:208,door:o.house?p(FOREST_HOUSE_DOOR_X,house.y-49):null}),
    target('stall',o.stall?'Лесная лавка':'Участок под лавку',w.stall,94,0,147,{w:182,h:179}),
    target('contracts','Заказы леса',w.contracts,57,-12,109),
    target('caretaker','Лесничая',w.caretaker,68,0,112,{actor:'forest-caretaker'}),
    target('plot',o.plot?'Питомник':'Участок под питомник',w.plot,52,2,106),
    target('irrigation','Родник',w.irrigation,74,103,112,{w:146,h:125}),
    target('seeds','След из семян',w.seeds,35,0,91,{w:94,h:81}),
  ];
  if(o.plot2||o.gemplot2)out.push(target('plot2','Вторая грядка',w.plot2,50,5,109));
  const stage=e.forestRegion?.irrigation;
  if(stage==='seen')out.push(target('roots','Корни у воды',w.roots,32,72,64));
  if(stage==='roots')out.push(target('lever','Заслонка',w.lever,34,43,-42));
  if(o.house)out.push(
    target('brew','Лесной котёл',w.brew,47,45,87,{w:112,h:102,indoor:true,outside:false}),
    target('stock','Кладовая',w.stock,48,-45,88,{w:112,h:102,indoor:true,outside:false}),
    target('exit','Во двор',box(FOREST_HOUSE_DOOR_X,house.y,91,66),0,0,-49,
      {indoor:true,outside:false,door:p(FOREST_HOUSE_DOOR_X,house.y+60)}),
  );
  if(e.forestRegion?.seeds==='seen')out.push(
    target('seed-fern','Папоротник',w.fern,36,71,-53),
    target('seed-heather','Куст вереска',w.heather,34,-8,-57),
  );
  if(e.forestRegion?.seeds && !['take','leave'].includes(e.forestRegion.seeds))
    out.push(target('seed-bell','Серебряный колокольчик',w.bell,33,12,-65));
  return out;
}

export function forestSolidPolygons(e) {
  const q=e.forest||{}, solids=[...forestGroundSolids], cfg=FOREST_SCENE.controls;
  if(!q.restored){
    const [left,right]=FOREST_FX.archSeal;
    solids.push(rect((left.x+right.x)/2,left.y+7,right.x-left.x,61));
  }
  if(!q.stones&&!q.restored)solids.push(rect(cfg['tree-stones'].x,cfg['tree-stones'].y+26,86,54));
  if(q.stones)solids.push(rect(cfg['tree-stones'].drop.x,cfg['tree-stones'].drop.y+26,86,54));
  if(!q.bramble&&!q.restored)solids.push(rect(cfg['tree-bramble'].x+8,cfg['tree-bramble'].y+40,128,64));
  if(q.trace&&!q.veresk&&!q.restored)solids.push(rect(cfg.fawn.x,cfg.fawn.y+45,65,41));
  if(!forestClearingOpen(e))return solids;
  const {house,stall,plot,plot2,roots,contracts,caretaker,brew,stock}=FOREST_WORKS;
  const o=e.forestRegion?.owned||{}, {x,y}=house;
  solids.push(FOREST_SPRING_BASIN,rect(stall.x,stall.y,152,74),rect(contracts.x,contracts.y,63,38),
    rect(plot.x,plot.y,153,69),rect(caretaker.x,caretaker.y,38,38),
    rect(roots.x,roots.y,68,35));
  if(o.plot2||o.gemplot2)solids.push(rect(plot2.x,plot2.y,145,67));
  if(!o.house)solids.push(rect(x,y,318,186));
  else solids.push(rect(x,y-134,318,29),rect(x-149,y,24,148),rect(x+149,y,24,148),
    rect(x-75,y,168,31),rect(x+126,y,66,31),
    rect(brew.x,brew.y+4,85,70),rect(stock.x,stock.y+4,77,64));
  return solids;
}
