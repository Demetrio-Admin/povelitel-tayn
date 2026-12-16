// The old wood remains at (0,0). This walkable clearing attaches on its
// western edge, so neither the familiar trail nor the swamp arch is moved.
export const FOREST_CLEARING = Object.freeze({x:-1080,y:0,width:1080,height:1280});
const asset='assets/economy/late/forest-';
export const FOREST_WORK_ART=Object.freeze({
  ...Object.fromEntries(['clearing','cottage','interior','stall','nursery','nursery-empty','sluice','sluice-dry','seeds',
    'caretaker','workbench','display','hearth']
    .map(k=>[k,asset+k+'.webp'])),
  rack:'assets/economy/late/seedrack.webp',
  moonHearth:'assets/economy/late/runeburner.webp',
  seller:'assets/economy/late/npc-seller.webp',
  glass:'assets/economy/expansion/gemglass.webp',
});

export const forestClearingOpen = e => !!e?.forest?.restored;
// Keep the original woodland framing until a mage really takes the west
// branch. Entering the wider area gradually releases the horizontal clamp.
export function forestCameraX(heroX, viewWidth, originalWidth) {
  const max=originalWidth-viewWidth;
  const aim=Math.min(max,Math.max(FOREST_CLEARING.x,heroX-viewWidth*.5));
  const t=Math.max(0,Math.min(1,(214-heroX)/214));
  return max+(aim-max)*t*t*(3-2*t);
}
const point=(x,y)=>({x,y});
const box=(x,y,w,h)=>({x,y,w,h});
export const FOREST_WORKS=Object.freeze({
  house: box(-756,570,340,350),
  stall: box(-432,714,184,211),
  contracts: box(-238,716,90,120),
  caretaker: box(-636,711,93,136),
  plot: box(-710,934,184,126),
  plot2: box(-927,986,176,120),
  irrigation: box(-292,974,163,145),
  roots: box(-396,891,111,85),
  lever: box(-252,909,74,94),
  seeds: box(-561,1076,88,89),
  fern: box(-765,1099,84,82),
  heather: box(-650,1132,83,91),
  bell: box(-422,1112,83,91),
  brew: box(-850,480,88,91),
  stock: box(-662,479,85,81),
});

// The western path crosses the old painted border at one place, not via a
// transition screen. The exposed sill is also on this terrain, not a portal.
export const FOREST_HOUSE_DOOR_X=FOREST_WORKS.house.x+51;
export const FOREST_JOIN = Object.freeze([[-209,369],[-137,350],[-47,344],[4,353],[46,365],[86,353],[121,341]]);
export const FOREST_YARD_FLOOR = Object.freeze([
  [-1023,784],[-1014,576],[-986,448],[-924,384],[-806,367],[-691,386],
  [-585,403],[-483,392],[-380,355],[-283,324],[-199,312],[-126,302],
  [-62,298],[4,304],[56,332],[122,309],[153,344],[86,405],[10,432],
  [-57,457],[-128,484],[-140,549],[-165,673],[-172,820],[-202,992],
  [-276,1135],[-365,1196],[-490,1207],[-704,1210],[-840,1187],[-964,1156],
  [-1031,1089],
]);
// Spring water sits in its own stone basin. Its bank remains the tap path
// whether the sluice is closed, lifted, or feeding a planting.
export const FOREST_SPRING_BASIN = Object.freeze([
  [-340,872],[-262,863],[-220,900],[-215,945],[-245,974],[-323,975],[-363,951],[-369,913],
]);

export const inForestHouse=(hero,e)=>!!(hero && e?.forestRegion?.owned?.house && forestClearingOpen(e) &&
  Math.abs(hero.x-FOREST_WORKS.house.x)<143 && hero.y>436 && hero.y<=FOREST_WORKS.house.y);
const target=(id,label,p,centerY,dx,dy,extra={})=>({
  ...p,id:'forest-'+id,label, y:p.y-centerY, approach:[dx,dy], kind:'regional',outside:true,...extra,
});
export function forestTargets(e){
  if(!forestClearingOpen(e))return [];
  const o=e.forestRegion?.owned||{};
  const p=FOREST_WORKS;
  const out=[
    target('clearing','Поляна',box(65,389,121,88),0,30,7,{door:point(-181,447),trail:true}),
    target('trail','К дубу',box(-123,436,118,86),0,-62,21,{door:point(96,390),trail:true}),
    target('house',o.house?'Войти в дом':'Лесной дом',p.house,84,51,147,
      {w:304,h:208,door:o.house?point(FOREST_HOUSE_DOOR_X,521):null}),
    target('stall',o.stall?'Лесная лавка':'Участок под лавку',p.stall,94,0,147,{w:182,h:179}),
    target('contracts','Заказы леса',p.contracts,57,-12,109),
    target('caretaker','Лесничая',p.caretaker,68,0,112,{actor:'forest-caretaker'}),
    target('plot',o.plot?'Питомник':'Участок под питомник',p.plot,52,2,106),
    target('irrigation','Родник',p.irrigation,74,-111,70,{w:146,h:125}),
    target('seeds','След из семян',p.seeds,35,0,91,{w:94,h:81}),
  ];
  if(o.plot2||o.gemplot2)out.push(target('plot2','Вторая грядка',p.plot2,50,5,109));
  const stage=e.forestRegion?.irrigation;
  if(stage==='seen')out.push(target('roots','Корни у воды',p.roots,32,-35,70));
  if(stage==='roots')out.push(target('lever','Заслонка',p.lever,34,19,-64));
  if(o.house)out.push(
    target('brew','Лесной котёл',p.brew,47,45,87,{w:112,h:102,indoor:true,outside:false}),
    target('stock','Кладовая',p.stock,48,-45,88,{w:112,h:102,indoor:true,outside:false}),
    target('exit','Во двор',box(FOREST_HOUSE_DOOR_X,570,91,66),0,0,-49,
      {indoor:true,outside:false,door:point(FOREST_HOUSE_DOOR_X,630)}),
  );
  if(e.forestRegion?.seeds==='seen')out.push(
    target('seed-fern','Папоротник',p.fern,36,14,-53),
    target('seed-heather','Куст вереска',p.heather,34,-8,-57),
  );
  if(e.forestRegion?.seeds && !['take','leave'].includes(e.forestRegion.seeds))
    out.push(target('seed-bell','Серебряный колокольчик',p.bell,33,12,-65));
  return out;
}

const rect=(x,y,w,h)=>[[x-w/2,y-h],[x+w/2,y-h],[x+w/2,y],[x-w/2,y]];
export function forestSolidPolygons(e){
  const {house,stall,plot,plot2,irrigation,contracts,caretaker,brew,stock}=FOREST_WORKS;
  const o=e.forestRegion?.owned||{}, x=house.x, y=house.y;
  const solids=[
    FOREST_SPRING_BASIN, rect(stall.x,stall.y,152,74),rect(contracts.x,contracts.y,63,38),
    rect(plot.x,plot.y,153,69),rect(caretaker.x,caretaker.y,38,38),
    rect(irrigation.x,irrigation.y-5,94,63),rect(FOREST_WORKS.roots.x,891,68,31),
  ];
  if(o.plot2||o.gemplot2)solids.push(rect(plot2.x,plot2.y,145,67));
  if(!o.house)solids.push(rect(x,y,318,186));
  else {
    solids.push(rect(x,436,318,29),rect(x-149,y,24,148),rect(x+149,y,24,148),
      rect(x-75,y,168,31),rect(x+126,y,66,31),
      rect(brew.x,brew.y+4,85,70),rect(stock.x,stock.y+4,77,64));
  }
  return solids;
}
