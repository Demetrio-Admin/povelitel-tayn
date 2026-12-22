// The art on each large map is split by function. Only visible terrain tiles
// are retained; interactive sprites, actors, depth sorting and effects remain
// live. The 3600+ pixel concept sheets are never shipped as game textures.
import { LATE_ART, latePlan, ROAD_WORKS, inRoadHouse } from './lateWorld.js';
import { glow, sprite, oval, smallRing, fingerpost, drawSceneSources, drawSceneHand, paintResident,
  seamless, paintHero, paintSceneCompanion, loadOptionalArt, artProgress } from './worldArt.js';
import { mulberry32 } from '../world/geometry.js';

const tau=Math.PI*2;
const side=512, pad=2, cacheLimit=18;
const fallback={
  'npc-mechanic':'gordey', 'npc-innkeeper':'agafya','npc-daughter':'npc_ilaria','npc-apothecary':'savva',
  'fair-stall':'stall', wagon:'city_walk_cart', inn:'iva_hut', house:'iva_hut', stable:'city_final_cellar_exterior',
  'town-gate':'signpost_01',arch:'city_final_lab_exterior', 'root-bridge':'resin_log_01','bridge-broken':'city_walk_woodpile',
  waystone:'rune-stone',cliff:'moss-rock',rocks:'rock_medium_01',pedestal:'rune-stone',lamp:'light',pump:'well',
  valve:'mortar', wheel:'rune_sigil_01','plant-bed':'city_walk_herbbed',conservatory:'iva_hut',warehouse:'city_final_cellar_exterior',
  apothecary:'city_final_lab_exterior',bakery:'city_final_cellar_exterior',council:'city_final_lab_exterior',fountain:'well',
  kryazh:'bush',trel:'robin','trel-step':'robin',
  'road-cottage':'cottage','road-interior':'interior','road-mint':'bed','road-stall':'stall','road-caravan':'city_walk_cart',
};

export async function loadLateMap(id,images,onProgress) {
  const progress=artProgress(value=>onProgress?.(value));
  const plan=latePlan(id), art=Object.create(images);
  const keys=new Set([...plan.props.map(p=>p.k),...Object.values(plan.controls).map(p=>p.key||p.actor)]);
  if(id==='road')for(const key of ['road-cottage','road-interior','road-stall','road-mint','road-mint-empty','road-caravan',
    'roadGlass','roadGemGlass','shop-shelf','runeburner','seedrack','npc-seller','insulatedcellar'])keys.add(key);
  if(id==='station')for(const key of ['arch','guildHall','pillar','shelf','lamp','mechanicTable'])keys.add(key);
  if(id==='town' && images.light){
    // The light hangs from a hook instead of carrying the street post
    // across the square when the player drags it.
    const pendant=document.createElement('canvas');
    pendant.width=50;pendant.height=60;
    pendant.getContext('2d').drawImage(images.light,0,0,50,59,0,0,50,59);
    art.pendant=pendant;
  }
  for(const key of id==='road'?['lamp','wagon','campfire']:id==='town'?['drinks','paving','shop','wheel','trel-step']:['paving','wheel','rocks','kryazh-step'])keys.add(key);
  await Promise.all([...keys].filter(k=>Object.hasOwn(LATE_ART,k)).map(async k=>{
    const img=images['late-'+k] || await loadOptionalArt(LATE_ART[k],progress.part());
    if(img || images[fallback[k]])art[k]=img || images[fallback[k]];
  }));
  if(id==='station' && art.guildHall && art.shelf && art.pillar && art.light)art.archive=archiveFront(art);
  if(id==='town' && !art.pendant)art.pendant=art.lamp;
  const textures={meadow:seamless(images.meadow), path:seamless(images.path),water:seamless(images.water)};
  if(art.paving){
    const stone=document.createElement('canvas');
    stone.width=stone.height=art.paving.width;
    const floor=stone.getContext('2d',{alpha:false});
    floor.drawImage(art.paving,0,0);
    // Keep the shadows between individual stones, warm the paving in
    // sunlight, and mingle a little of the same dirt as the caravan road.
    floor.globalCompositeOperation='screen';
    floor.fillStyle=id==='station'?'#554438':'#8c6140';
    floor.fillRect(0,0,stone.width,stone.height);
    floor.globalCompositeOperation='soft-light';
    floor.drawImage(images.path,0,0,stone.width,stone.height);
    textures.paving=stone;
  }
  // Every tile shares exact world-anchored edges and lighting; switching a
  // valve or flipping a lantern never causes the ground to be regenerated.
  const roads=new Path2D(), waters=new Path2D();
  const add=(path,polygon)=>{
    // Match the winding of the counter-clockwise courts, including paths
    // whose centre line is authored from the opposite direction.
    const delta=polygon.reduce((sum,[x,y],i)=>{
      const [u,v]=polygon[(i+1)%polygon.length];
      return sum+x*v-y*u;
    },0);
    const points=delta>0 ? polygon.slice().reverse():polygon;
    path.moveTo(...points[0]);
    for(let i=1;i<points.length;i++)path.lineTo(...points[i]);
    path.closePath();
  };
  for (const {poly} of plan.terrain.roads) add(roads,poly);
  for (const [x,y,w,h,r] of plan.yards){
    if(r)roads.roundRect(x+w,y-h,-2*w,2*h,r);
    else {roads.moveTo(x+w,y);roads.ellipse(x,y,w,h,0,0,tau,true);roads.closePath();}
  }
  const verge=streetMask(plan,roads);
  for (const {poly} of plan.terrain.waters)add(waters,poly);
  const patches=[], rng=mulberry32(plan.seed*69);
  for(let i=0;i<195;i++)patches.push([rng()*plan.width,rng()*plan.height,rng()*247+89,
    ['#1d224556','#f0a34635','#314b193d','#ffc36338','#2a131b34'][i%5]]);
  return {id,plan,art,textures,verge,waters,patches,tiles:new Map()};
}
// The dirt lanes and courtyards meet at shallow angles. Outline their
// union just once at 1:6 scale, rounding small wedges with a separable
// neighbourhood average. Full-resolution stone and dirt stay world-tiled;
// the mask stores only edge opacity, never colour or obstacles.
function streetMask(plan,roads) {
  const scale=6, mask=document.createElement('canvas');
  const w=mask.width=Math.ceil(plan.width/scale), h=mask.height=Math.ceil(plan.height/scale);
  const c=mask.getContext('2d',{willReadFrequently:true});
  c.scale(1/scale,1/scale);
  c.fill(roads);
  const pixels=c.getImageData(0,0,w,h), data=pixels.data;
  const r=6, n=r*2+1, strip=new Uint16Array(w*h);
  for(let y=0;y<h;y++){
    let sum=0;
    for(let x=-r;x<w;x++){
      sum+=data[(y*w+Math.min(x+r,w-1))*4+3];
      if(x>r)sum-=data[(y*w+x-r-1)*4+3];
      if(x>=0)strip[y*w+x]=sum;
    }
  }
  for(let x=0;x<w;x++){
    let sum=0;
    for(let y=-r;y<h;y++){
      sum+=strip[Math.min(y+r,h-1)*w+x];
      if(y>r)sum-=strip[(y-r-1)*w+x];
      if(y>=0)data[(y*w+x)*4+3]=(sum/(n*n)-82)*4;
    }
  }
  c.putImageData(pixels,0,0);
  return {mask,scale};
}
let pavement;
function paintStreets(c,view,ox,oy) {
  if(!pavement) {
    pavement=document.createElement('canvas');
    pavement.width=pavement.height=side+2*pad;
  }
  const g=pavement.getContext('2d'), {mask,scale}=view.verge;
  const size=pavement.width, town=view.textures.paving;
  g.save();
  g.clearRect(0,0,size,size);
  g.translate(-ox,-oy);
  g.drawImage(mask,0,0,mask.width*scale,mask.height*scale);
  g.globalCompositeOperation='source-in';
  g.fillStyle=grain(g,town||view.textures.path,town?157:569);
  g.fillRect(ox,oy,size,size);
  g.globalCompositeOperation='source-atop';
  g.fillStyle=town?'#ecba721f':'#e9b0652e';
  g.fillRect(ox,oy,size,size);
  g.restore();
  c.drawImage(pavement,ox,oy);
}
function grain(c,t,w){
  const pattern=c.createPattern(t,'repeat');
  const scale=w/t.width;
  pattern.setTransform({a:scale,b:0,c:0,d:scale,e:0,f:0});
  return pattern;
}
function stairs(c,step,a){
  const {x,y,w,n}=step;
  c.save();
  c.translate(x,y);
  // Warm sandstone treads flare out toward the near end. Breaking the joints
  // and landing into separate stones keeps the steps readable when zoomed out.
  const rng=mulberry32(x+13*y), height=n*13;
  const paving=a.paving?grain(c,a.paving,142):'#7c583c';
  const edge=c.createLinearGradient(-w*.5,0,w*.5,0);
  edge.addColorStop(0,'#37221fb6');edge.addColorStop(.51,'#f1aa4b14');edge.addColorStop(1,'#482318a8');
  glow(c,0,height*.4,w*.85,'#2d120ec4');
  for(let j=0;j<n;j++){
    const tw=w*(.78+j*.22/n), ty=j*13;
    c.fillStyle=paving;c.fillRect(-tw/2,ty,tw,15);
    c.fillStyle='#f9c67884';c.fillRect(-tw/2,ty,tw,9);
    c.fillStyle='#442821c5';c.fillRect(-tw/2,ty+9,tw,5);
    c.fillRect(tw*(rng()*.52-.26),ty,2,11);
    c.fillStyle='#ffe9b2b5'; c.fillRect(-tw/2,ty+6,tw,2.4);
    c.fillStyle=edge;c.fillRect(-tw/2,ty,tw,14);
    for (const dir of [-1,1]){
      const rx=dir*(tw*.5+9);
      c.fillStyle='#493427'; c.fillRect(rx-13,ty-18,26,34);
      c.fillStyle='#c19b6b'; c.fillRect(rx-12,ty-19,24,14);
      c.fillStyle='#f3cb8b'; c.fillRect(rx-11,ty-18,5,12);
      c.fillStyle='#816040'; c.fillRect(rx-8,ty-5,16,13);
    }
  }
  for(const dir of [-1,1]){
    const cx=dir*(w*.5+19);
    sprite(c,a['moss-rock'],cx, height+12,76,51,dir<0,false);
    sprite(c,a.flora,cx+dir*27,height+13,81,58,dir>0,false);
    if(a.lamp)sprite(c,a.lamp,cx,height-13,42,80,dir<0,false);
    glow(c,cx,height-59,64,'#ffd2628a');
  }
  c.restore();
}

// Each straight footprint is capped with a different section of the old
// ravine. The large overhangs recede into the rocky face; the feet, lamps
// and alcoves stop on the same line as the collision geometry.
function terrace(c,a,p) {
  const {x,y,w,h,flip}=p;
  const seed=Math.floor(x+y*7), r=mulberry32(seed);
  const bay=[843,1106,2108,2356,1420,848,2538,1200,2318,1051].includes(x);
  const high=h*(.84+r()*.42);
  c.save();c.translate(x,y);
  c.save();c.rotate((r()-.5)*.24);
  sprite(c,a['moss-rock'],14,-26,w*1.12,high,flip,false);
  sprite(c,a.cliff,r()*38-18,-7,w*1.24,high*1.05,!flip,false);
  c.restore();
  if(bay) {
    oval(c,0,-88,59,80,'#271b19');
    glow(c,4,-94,106,'#f5a431e3');
    sprite(c,a.arch,0,-2,201,181,flip,false);
    sprite(c,seed%2?a.shelf:a.mechanicTable,0,-22,82,92,false,false);
    sprite(c,a.lamp,flip?-61:60,-9,45,95,flip,false);
    glow(c,flip?-66:66,-74,75,'#ffb233b3');
  } else {
    sprite(c,a['moss-rock'],(flip?-1:1)*44,5,138,88,flip,false);
    sprite(c,a.rocks,(flip?1:-1)*60,37,120,117,!flip,false);
  }
  sprite(c,a.flora,(flip?1:-1)*(72+r()*33),6,111,85,!flip,false);
  c.restore();
}
// A cutaway ground-floor arcade. The slate from the archive roof continues
// over the book niches, instead of leaving furniture out in the rain.
function archiveFront(a){
  const front=document.createElement('canvas');
  const w=front.width=811,h=front.height=558;
  const c=front.getContext('2d');
  c.drawImage(a.guildHall,0,0,w,h);
  c.fillStyle='#32201b';c.fillRect(141,356,529,163);
  for(let i=0;i<3;i++){
    const x=156+i*166;
    c.fillStyle='#170f16';c.fillRect(x,370,167,147);
    if(i===1)c.drawImage(a.guildHall,559,736,300,310,x-1,367,169,159);
    else c.drawImage(a.shelf,x+10,369,145,152);
  }
  for(const x of [133,313,479,658]){
    c.drawImage(a.pillar,x,334,25,194);
    c.fillStyle='#5435297a';c.fillRect(x,357,25,163);
  }
  for(let i=0;i<4;i++)
    c.drawImage(a.guildHall,892,314,178,150,117+i*144,311,145,64);
  c.fillStyle='#301316';c.fillRect(116,373,579,9);
  c.fillStyle='#d2a166';c.fillRect(116,375,579,2);
  for(const x of [132,669])sprite(c,a.light,x,449,35,77,false,false);
  return front;
}
function abutments(c,a,x,y){
  for(const side of [-1,1]){
    const end=y+side*186;
    c.save();c.translate(x,end);
    c.scale(1,.44);glow(c,0,0,183,'#25160fdd');c.restore();
    for(const dir of [-1,1]){
      sprite(c,a['moss-rock'],x+dir*88,end+11,91,67,dir<0,false);
      sprite(c,a.rocks,x+dir*110,end+25,104,68,dir>0,false);
      sprite(c,a.flora,x+dir*134,end+18,75,56,dir===side,false);
      sprite(c,a.reeds_01,x+dir*99,y+side*128,62,54,dir<0,false);
    }
  }
}
function marketClues(c,controls){
  // Scuff marks made by the two front legs; cart tracks in spilled flour.
  // Both are scenery. There is no glowing outline before a drag starts.
  const stall=controls['fair-stall'].drop, cart=controls['fair-cart'];
  const rand=mulberry32(891);
  c.save();
  for(const dir of [-1,1]){
    const x=stall.x+dir*58,y=stall.y+47;
    oval(c,x,y,27,13,'#8954316e');
    oval(c,x,y-4,23,9,'#f9d79c99');
    for(let n=0;n<6;n++)oval(c,x-3+rand()*12,y+rand()*6,9,1.4,'#61351994');
    for(let j=0;j<=76;j++){
      const u=j/76;
      const x=cart.x+u*(cart.drop.x-cart.x),y=cart.y+u*(cart.drop.y-cart.y)+dir*22+u*(1-u)*69;
      oval(c,x+rand()*16-8,y+rand()*18-8,3+rand()*8,2+rand()*5,'#fff7d848');
      oval(c,x,y,2,2,'#9b795963');
    }
  }
  for(let j=0;j<110;j++){
    const d=rand()*tau,r=rand()*39;
    oval(c,cart.drop.x+Math.cos(d)*r,cart.drop.y+Math.sin(d)*r*.85,2+rand()*5,2+rand()*3,'#fff7d84f');
  }
  c.restore();
}
function lanternHook(c,spot,lit){
  c.save();c.translate(spot.x,spot.y-36);
  c.lineCap=c.lineJoin='round';
  for(const [ink,width] of [['#30190f',10],['#deaa57',4]]){
    c.strokeStyle=ink;c.lineWidth=width;
    c.beginPath();c.moveTo(-30,-21);c.lineTo(-30,20);c.moveTo(-30,9);
    c.lineTo(-12,-13);c.moveTo(-30,-13);c.lineTo(1,-13);
    c.bezierCurveTo(16,-12,8,7,0,0);c.stroke();
  }
  if(lit)glow(c,0,31,96,'#ffb743b0');
  c.restore();
}
function terrainTile(view,key,i,j){
  const {id,tiles,plan,textures,art,waters}=view;
  let tile=tiles.get(key);
  if(tile){
    tiles.delete(key); tiles.set(key,tile); return tile;
  }
  if(tiles.size>=cacheLimit) {
    const [old,canvas]=tiles.entries().next().value;
    tiles.delete(old); tile=canvas;
  } else {
    tile=document.createElement('canvas');tile.width=tile.height=side+2*pad;
  }
  const c=tile.getContext('2d',{alpha:false}), ox=side*i-pad,oy=side*j-pad;
  c.save(); c.setTransform(1,0,0,1,-ox,-oy);
  const visible=(x,y,r)=>x+r>=ox && y+r>=oy && x-r<=ox+tile.width && y-r<=oy+tile.height;
  c.fillStyle=grain(c,textures.meadow,795);c.fillRect(ox,oy,tile.width,tile.height);
  c.lineCap=c.lineJoin='round';
  paintStreets(c,view,ox,oy);
  for(const [x,y,r,tint] of view.patches)if(visible(x,y,r))glow(c,x,y,r,tint);
  c.lineWidth=31;c.strokeStyle='#403422a6';c.stroke(waters);
  c.lineWidth=14;c.strokeStyle='#a89c6574';c.stroke(waters);
  c.strokeStyle='#2e2925bf';c.lineWidth=7;c.stroke(waters);
  c.fillStyle=grain(c,textures.water,586);c.fill(waters);
  if(id==='road')for(const p of plan.props){
    if((p.tag==='bridge' || p.tag==='ground') && visible(p.x,p.y-p.h*.5,300))
      abutments(c,art,p.x,p.y-p.h*.5);
  }
  if(id==='town' && visible(1520,2240,710))marketClues(c,plan.controls);
  for(const st of plan.steps)if(!st.tag && visible(st.x,st.y,240))stairs(c,st,art);
  for (const p of plan.details)if(visible(p.x,p.y,p.w+p.h)) sprite(c,art[p.k],p.x,p.y,p.w,p.h,p.flip,false);
  for (const p of plan.props){
    if(p.trunk || p.tag==='bridge' || p.tag==='ground' || !visible(p.x,p.y,p.w))continue;
    if(p.w>155 || p.k==='lamp') {
      c.save();c.translate(p.x+8,p.y-7);c.scale(1,.48);
      glow(c,0,0,p.w*.85,'#230d1093');
      c.restore();
    }
    if(p.k==='lamp')glow(c,p.x,p.y-36,162,'#ffb34172');
    if(id==='town' && ['house','cottages','iva_hut','council','bakery','apothecary'].includes(p.k)){
      for(const dir of [-1,1]){
        sprite(c,art.bush,p.x+p.w*.415*dir,p.y+5,p.w*.35,71,dir<0,false);
        sprite(c,art.flora,p.x+p.w*.367*dir,p.y+29,97,62,dir>0,false);
      }
    }
  }
  if(id==='town'&&visible(1865,1740,780)) {
    // One cable bow between each pair of trestles, with little alternating
    // canvas pennants. Drawn once into the cobble layer rather than every tick.
    const posts=[[1274,1810],[1510,1600],[1821,1493],[2093,1540],[2334,1570],[2525,1767]];
    for(let i=1;i<posts.length;i++){
      const [x0,y0]=posts[i-1],[x1,y1]=posts[i];
      c.strokeStyle='#422827';c.lineWidth=4;
      c.beginPath();c.moveTo(x0,y0);c.quadraticCurveTo((x0+x1)/2,(y0+y1)/2+72,x1,y1);c.stroke();
      for(let j=1;j<=10;j++){
        const u=j/11,x=x0+u*(x1-x0),y=y0+u*(y1-y0)+144*u*(1-u);
        c.fillStyle=['#a43531','#714389','#f6b85d','#75926e'][(j+i)%4];
        c.lineWidth=1.5;
        c.beginPath();c.moveTo(x-10,y);c.lineTo(x+10,y);c.lineTo(x+6,y+26);c.closePath();c.fill();c.stroke();
      }
    }
    for(const [x,y] of posts){
      c.lineWidth=7;c.beginPath();c.moveTo(x,y);c.lineTo(x,y+143);c.stroke();
      oval(c,x,y,8,7,'#fec37b');oval(c,x,y+144,13,6,'#4526128a');
    }
  }
  if(id==='station') {
    // Brass plate in the loading yard; a second one denotes the pump floor.
    for(const [cx,cy,r] of [[1655,3130,132],[1668,1930,362],[963,902,91]]){
      if(!visible(cx,cy,r+18))continue;
      c.save();c.translate(cx,cy);c.scale(1,.70);
      smallRing(c,0,0,r,r,'#5e3a238d',18);
      smallRing(c,0,0,r,r,'#ffd582b9',5);
      smallRing(c,0,0,r-20,r-20,'#7242239a',7);
      c.fillStyle='#ad742f9f';
      for(let j=0;j<12;j++){c.rotate(tau/12);c.beginPath();c.moveTo(0,-r+18);c.lineTo(13,-r*.63);c.lineTo(0,-r*.21);c.lineTo(-13,-r*.63);c.closePath();c.fill();}
      c.restore();
    }
  }
  c.restore();
  tiles.set(key,tile);
  return tile;
}

function drawFloor(c,view,{x,y,w,h}){
  // Draw with an overlap to absorb fractional offsets on high-density phones.
  for(let j=Math.floor(y/side);j<=Math.floor((y+h)/side);j++)
    for(let i=Math.floor(x/side);i<=Math.floor((x+w)/side);i++){
      const tile=terrainTile(view,i+j*16,i,j);
      c.drawImage(tile,i*side-pad,j*side-pad);
    }
}

function mailChute(c,a,x,y,q){
  c.save();
  c.translate(x,y);
  c.lineJoin=c.lineCap='round';
  c.beginPath();c.moveTo(132,-83);c.lineTo(132,-44);
  c.quadraticCurveTo(132,-17,110,-17);c.lineTo(60,-17);
  for(const [w,color] of [[27,'#281916'],[24,'#935733'],[18,'#dca456'],[10,'#7b431d'],[5,'#ffc265']]){
    c.strokeStyle=color;c.lineWidth=w;c.stroke();
  }
  for(const dx of [61,99]){
    c.fillStyle='#372017';c.fillRect(dx,-35,11,36);
    c.fillStyle='#ebba5a';c.fillRect(dx+2,-33,6,30);
  }
  if(q.stopped&&!q.dispatch){
    glow(c,65,-15,66,'#ffb631ba');
    sprite(c,a.notes,15,4,99,81,false,false);
  }
  c.restore();
}
function prop(c,a,p,t,q,hero,trade){
  const {x,y,w,h,k,tag=''}=p;
  if((tag==='secret' && !q.done) || (tag==='root' && q.roots) || (tag==='bridge' && !q.roots) || (tag==='family' && q.done))return;
  if(k==='old-mill'){
    const atlas=a.riverside;
    c.save();
    if(p.flip){c.translate(2*x,0);c.scale(-1,1);}
    c.drawImage(atlas,3,0,780,668,x-w/2,y-h,w,h);
    c.save();c.translate(x+w*.455,y-h*.17);c.rotate(t*.44);
    c.drawImage(atlas,785,143,464,486,-h*.19,-h*.19,h*.38,h*.38);
    c.restore();c.restore();return;
  }
  const asset=a[k];
  if(!asset)return;
  if(tag==='bridge' || tag==='ground'){
    // Narrow, foreshortened timber and root decks, aligned with the bank cut.
    c.drawImage(asset,x-w*.5,y-h,w,h);return;
  }
  if(tag==='dispatch')return; // Paint the capsule above the archive desk.
  if(tag==='family' || tag==='citizen'){
    const px=tag==='family' && q.lantern ? x+148 : x;
    paintResident(c,a,{...p,x:px},t);return;
  }
  if(tag==='shop-slot' && q.done) {
    sprite(c,trade?.owned?.stall?a.shop:a['fair-stall'],x,y,180,160);
    return;
  }
  c.save();
  if(!['bridge','ground'].includes(tag) && hero.y<y && Math.abs(x-hero.x)<w*.41+22 && y-hero.y<h+16)
    c.globalAlpha*=tag==='gate'?.58:.42;
  if(!q.stopped && (tag==='glass' || tag.startsWith('sample-') && q.samples?.[tag.slice(7)]==='drain')) c.globalAlpha*=.6;
  if(tag==='archive'){
    sprite(c,a.archive||a.guildHall,x,y,w,h);
  }else if(tag==='terrace'){
    terrace(c,a,p);
  }else if(tag==='stall' && x!==1390){
    // Accents for neighbouring traders use produce and not colour-swapped clones.
    sprite(c,asset,x,y,w,h,p.flip);
    const goods={1650:'city_walk_pumpkins',1940:'flora',2450:'city_walk_herbbed'}[x];
    if(a[goods])sprite(c,a[goods],x-24,y-6,104,75,false,false);
  }else sprite(c,asset,x,y,w,h,p.flip,tag!=='bridge' && tag!=='ground');
  c.restore();
  if (k==='shrineDesk' && a.notes)mailChute(c,a,x,y-56,q);
  if (k==='lamp'){
    glow(c,x,y-h*.75,104+Math.sin(t*2+x)*6,'#ffb53775');
    oval(c,x,y-h*.75,5,7,'#ffeba0b4');
  }
  if ((tag==='glass' || tag.startsWith('sample-')) && q.stopped) {
    glow(c,x,y-h*.42,w*.64,'#acff6568');sprite(c,a.flora,x+5,y-21,w*.61,h*.57,false,false);
  }
  if(k==='apothecary' && q.done){
    c.fillStyle='#3e1b14';c.fillRect(x-w*.26,y-80,95,11);
    smallRing(c,x-w*.18,y-72,20,20,'#c42216',21);
    smallRing(c,x-w*.18,y-72,13,13,'#ffd58c',2);
  }
}

function dotRoute(c,pts,color,width,t=0){
  c.save();c.beginPath();c.moveTo(pts[0].x,pts[0].y);
  for(const p of pts.slice(1))c.lineTo(p.x,p.y);
  c.lineWidth=width;c.strokeStyle=color;c.lineJoin=c.lineCap='round';
  c.setLineDash([2,16]);c.lineDashOffset=-t*15;c.stroke();c.restore();
}
function pipes(c,q,t) {
  const pipes=[
    ['west',[[1070,1900],[1040,1990],[1360,1990],[1440,1920],[1550,1920]]],
    ['center',[[1655,1410],[1580,1520],[1590,1650],[1668,1840]]],
    ['east',[[2290,1900],[2160,1950],[1990,1900],[1750,1945]]],
  ];
  for (const [key,pts] of pipes){
    const sample=q.samples?.[key], stream=q.valves?.[key]==='open';
    const color=sample==='feed'?'#a0f692':sample==='drain'?'#d18bff':'#8ae8ed';
    c.save();c.lineJoin=c.lineCap='round';
    c.beginPath();c.moveTo(...pts[0]);for(const p of pts.slice(1))c.lineTo(...p);
    for(const [weight,hue] of [[32,'#31180f50'],[25,'#452817'],[21,'#85603a'],[16,'#c49354'],[13,'#5e3d2c'],[8,stream?color:'#6e5245']]){
      c.lineWidth=weight;c.strokeStyle=hue;c.stroke();
    }
    if(stream){
      c.strokeStyle='#f9ffffc0';c.lineWidth=4;c.setLineDash([11,28]);c.lineDashOffset=-t*42;c.stroke();
    }
    for(const [x,y] of pts.slice(1,-1)){
      oval(c,x,y,16,15,'#482817');oval(c,x,y-1,14,13,'#be8948');oval(c,x,y-2,10,9,'#774924');oval(c,x,y-3,7,6,stream?color:'#b6803f');
    }
    c.restore();
  }
}
function wayBeam(c,p,info,t,near){
  const {x,y}=p,rot=Number(info?.value||0)*Math.PI*.5;
  c.save(); c.translate(x,y);
  // All four directions stay identical until all three posts are aligned.
  // Never colour a correct individual answer differently.
  if(near){
    smallRing(c,0,0,108,108,'#432a18a3',5);
    smallRing(c,0,0,108,108,'#e1ba76dd',2);
    c.font='bold 24px Georgia, serif'; c.textAlign='center'; c.textBaseline='middle';
    ['С','В','Ю','З'].forEach((letter,j)=>{
      const x=Math.sin(j*tau/4)*108,y=-Math.cos(j*tau/4)*108;
      oval(c,x,y,17,17,'#452516e8');smallRing(c,x,y,17,17,'#efca82',2);
      c.fillStyle='#ffebb9';c.fillText(letter,x,y+1);
    });
  }
  c.rotate(rot);
  const tint='#bffaff';
  const g=c.createLinearGradient(0,-22,0,-226);g.addColorStop(0,tint+'c0');g.addColorStop(1,tint+'00');
  c.fillStyle=g;c.beginPath();c.moveTo(-7,-22);c.lineTo(-38,-224);c.lineTo(38,-224);c.lineTo(7,-22);c.fill();
  for(let i=0;i<4;i++)oval(c,0,-42-((t*42+i*42)%168),3,3,tint);
  c.fillStyle=tint;c.strokeStyle='#352917';c.lineWidth=3.5;
  c.beginPath();c.moveTo(0,-87);c.lineTo(12,-54);c.lineTo(0,-60);c.lineTo(-12,-54);c.closePath();c.fill();c.stroke();
  c.restore();
}

function wheel(c,a,x,y,open){
  c.save();c.translate(x,y);c.rotate(open?Math.PI*.45:0);
  if(a.wheel)sprite(c,a.wheel,0,30,74,69,false,false);
  else smallRing(c,0,0,34,32,'#d39b33',8);
  c.lineWidth=8;c.lineCap='round';c.strokeStyle=open?'#92ffd2':'#ffb385';
  c.beginPath();c.moveTo(-19,0);c.lineTo(19,0);c.stroke();c.restore();
}

function glowTarget(c,p,t,ink){
  const r=Math.min(62,p.w*.5)+Math.cos(t*2.7)*3;
  glow(c,p.x,p.y,r+31,ink+'65');smallRing(c,p.x,p.y,r,r,ink+'be',3.3);
}
function marker(c,p,t,ink){
  c.save();c.translate(p.x,p.y-(p.h||110)*.57-18+Math.cos(t*2.4)*3);
  c.beginPath();c.moveTo(-11,-9);c.lineTo(0,8);c.lineTo(11,-9);c.lineCap='round';c.lineJoin='round';
  c.strokeStyle='#4c2315';c.lineWidth=11;c.stroke();c.strokeStyle=ink;c.lineWidth=6;c.stroke();c.restore();
}
function paintButton(c,a,p,t,hero,info,focus,light,q) {
  const {x,y,id}=p;
  const near=Math.hypot(x-hero.x,y-hero.y)<238;
  if (id.startsWith('waystone-') && q.track)wayBeam(c,p,info,t,near && !q.lit);
  // A valve indicates its *actual* direction, never whether it is correct.
  if (id.startsWith('valve-'))wheel(c,a,x,y,info?.value==='open');
  if (id.endsWith('-lock'))wheel(c,a,x,y,!!info?.solved);
  if (id.startsWith('sample-') && info?.solved && !q.stopped){
    if(info.value==='feed')sprite(c,a.flora,x,y+11,96,98,false,false);
    if(info.value==='drain')sprite(c,a.frost,x,y+10,100,100,false,false);
    if(info.value==='clear')sprite(c,a.waterlily,x,y+5,58,50,false,false);
    glow(c,x,y,74,{feed:'#92fba17c',clear:'#adfaff67',drain:'#bcacff73'}[info.value]||'#e4fabc47');
    if(near) {
      // The sprout, unchanged drop and wilted leaf remain legible without
      // turning the camera into a colour-matching test.
      const color={feed:'#baf6a3',clear:'#9deffc',drain:'#dcbafa'}[info.value];
      c.save(); c.translate(x,y-71);
      oval(c,0,0,24,24,'#31201be1');smallRing(c,0,0,24,24,'#d7a855',2);
      c.lineCap=c.lineJoin='round';c.lineWidth=4;c.strokeStyle=c.fillStyle=color;
      c.beginPath();
      if(info.value==='clear'){
        c.moveTo(0,-16);c.bezierCurveTo(32,23,-32,23,0,-16);c.fill();
      }else if(info.value==='feed'){
        c.moveTo(0,14);c.lineTo(0,-2);c.stroke();
        c.beginPath();c.moveTo(0,2);c.quadraticCurveTo(-15,3,-15,-12);c.quadraticCurveTo(0,-11,0,2);
        c.moveTo(0,-3);c.quadraticCurveTo(0,-16,16,-14);c.quadraticCurveTo(15,-2,0,-3);c.fill();
      }else{
        c.moveTo(-10,14);c.bezierCurveTo(-12,-19,8,-17,9,-4);c.stroke();
        c.beginPath();c.moveTo(9,-7);c.quadraticCurveTo(0,4,14,13);c.quadraticCurveTo(19,1,9,-7);c.fill();
      }
      c.restore();
    }
  }
  if (p.kind==='exit' || p.kind==='passage'){
    fingerpost(c,x,y,p.label,p.kind==='exit'?'down':'up',false,t);
    return;
  }
  if (p.kind==='trace' && (focus || near || light)){
    dotRoute(c,p.trace,'#edc0ff',7,t);
    for(const k of p.trace){oval(c,k.x,k.y,11,10,'#39265dbf');smallRing(c,k.x,k.y,11,10,'#ecd8ff',3);}
    glow(c,x,y,49,'#efaaff85');
  }
  // A placement outline is only drawn by drawSceneHand during a drag.
  if (light && !focus) glowTarget(c,p,t,'#a7c7ff');
  if (info?.available && !info.solved && (focus || light))
    marker(c,p,t,light?'#bbdcff':'#ffe6a9');
  if (p.actor && !info?.solved && !focus && !light && !near){
    oval(c,x,y-89,16,16,'#41220ee6');smallRing(c,x,y-89,16,16,'#e4b979',2);
    for(let i=-1;i<=1;i++)oval(c,x+7*i,y-89,2,2,'#ffd67d');
  }
  if (id==='kryazh' && q.trial==='lured')glowTarget(c,p,t,'#ffcc75');
  if (id==='trill' && q.done) {
    // Two short, one long, with an extended pause; readable with sound off.
    const phase=t%3.8;
    for(const [n,start,span] of [[0,0,.37],[1,.54,.37],[2,1.08,1.5]]){
      const on=!t || phase>=start && phase<start+span;
      c.fillStyle=on?'#fff9b6':'#51414c';
      c.beginPath();c.roundRect(x-36+n*20,y-72,n===2?34:14,10,5);c.fill();
    }
  }
}


// The plot, shop and cottage all face the same little lane. It joins the
// mill road to the mint trail, without paving over anyone's foundations.
function paintLane(c,view) {
  if(!view.footpath){
    const lane=new Path2D();
    lane.moveTo(690,3530);
    lane.bezierCurveTo(744,3800,1030,3748,1320,3745);
    lane.bezierCurveTo(1590,3740,1880,3920,2010,3560);
    view.footpath=lane;
  }
  c.save();
  c.strokeStyle=grain(c,view.textures.path,569);
  for(const [w,opacity] of [[121,.13],[95,.20],[73,.35],[54,.55]]) {
    c.lineWidth=w;c.globalAlpha=opacity;c.stroke(view.footpath);
  }
  c.restore();
}

// Keep short names at the actual tap sites, with no route arrows or
// objective colours. Hide a sign rather than cover the passing mage's face.
function roadSign(c,hero,x,y,label) {
  if(Math.abs(x-hero.x)<116 && Math.abs(y-hero.y+83)<64)return;
  c.save();
  c.font='bold 23px Philosopher, Georgia, serif';
  c.textAlign='center';c.textBaseline='middle';
  const w=Math.ceil(c.measureText(label).width)+32;
  c.beginPath();c.roundRect(x-w*.5,y-19,w,38,15);
  c.fillStyle='#27180ee6';c.fill();
  c.strokeStyle='#ebc780';c.lineWidth=2;c.stroke();
  c.fillStyle='#fff0c8';c.fillText(label,x,y+1);
  c.restore();
}

// Surveyed sites occupy the same space before and after purchase. The
// illustration on the plan identifies what will stand there, not a pile
// of resources which the player could mistake for a collectable.
function foundation(c,a,p,key) {
  const {x,y}=p, house=key==='house', plot=key==='plot';
  const w=house?480:plot?164:212,h=house?250:plot?72:90;
  c.save(); c.translate(x,y);
  c.fillStyle=grain(c,plot?a.path:a.floor,house?460:238);
  c.beginPath();c.roundRect(-w/2,-h,w,h,14);c.fill();
  c.fillStyle=plot?'#46201577':'#623b1844';c.fill();
  c.strokeStyle='#402615';c.lineWidth=8;c.stroke();
  c.strokeStyle='#dfb974';c.lineWidth=3;c.stroke();
  for(const px of [8-w/2,w/2-8])for(const py of [9-h,-9]){
    c.fillStyle='#5e3820';c.fillRect(px-7,py-36,14,39);
    c.fillStyle='#b78549';c.fillRect(px-5,py-36,4,36);
    oval(c,px,py-36,8,5,'#ecc587');
  }
  const icon=a[house?'road-cottage':plot?'road-mint':'road-stall'];
  const size=house?179:100;
  c.globalAlpha=.73;
  sprite(c,icon,0,house?-57:-18,size,size,false,false);
  c.restore();
}

function cargo(c,a,r,p,t) {
  const {x,y,w,h}=p, shelter=!!r.rain;
  const wet=r.rain!=='done' && (r.caravan==='city' || r.caravan==='inn');
  if(shelter) {
    c.fillStyle='#46250e';c.fillRect(x-55,y-h,9,h);c.fillRect(x+46,y-h,9,h);
    c.fillStyle='#8c5431';c.fillRect(x-54,y-36,108,11);
    c.fillStyle='#4d7271';c.beginPath();c.moveTo(x-70,y-128);c.lineTo(x,y-161);
    c.lineTo(x+70,y-128);c.closePath();c.fill();
    c.strokeStyle='#cb9759';c.lineWidth=5;c.stroke();
  }
  sprite(c,a.cargo,x,y-(shelter?30:0),w*.82,h*.77);
  if(wet) {
    c.save();c.lineWidth=2.7;c.strokeStyle='#b2e0ffc7';
    c.beginPath();
    for(let i=0;i<17;i++){
      const dy=(t*279+47*i)%(shelter?67:188);
      const dx=x+(i*59)%124-51-dy*.12;
      c.moveTo(dx,y-217+dy);c.lineTo(dx-2,y-201+dy);
    }
    c.stroke();c.restore();
  }
  if(r.rain==='done')glow(c,x,y-80,60,'#ffb74787');
}

function paintRoadWork(c,a,p,r,t,now) {
  const {x,y,w,h,key}=p, o=r.owned||{};
  const art=(img,box=p)=>sprite(c,img,box.x,box.y,box.w,box.h);
  if((key==='house'||key==='stall'||key==='plot')&&!o[key]){
    foundation(c,a,p,key);
  } else if(key==='house'){
    art(a['road-cottage']);
    if(o.gemhearth)glow(c,x,y-160,108,'#85defbc2');
  } else if(key==='stock'){
    if(o.rack)sprite(c,a.seedrack||a.shelf,x,y-76,105,82);
    art(a.insulatedcellar||a['cache-closed']||a.shelf);
    if(r.cargo)sprite(c,a.city_walk_sacks,x-51,y+1,60,55);
  } else if(key==='brew'){
    if(o.hearth)sprite(c,a['hearth-lit'],x,y-41,130,128);
    art(o.gemhearth&&a.runeburner || a[o.hearth?'pot-upgrade':'pot-good']);
    if(r.brew){
      const ready=r.brew.at<=now;
      glow(c,x,y-h*.81,61,ready?'#ffcd5fcf':'#65efbfb0');
      for(let i=0;i<5;i++){
        const u=(t*.56+i*.2)%1;
        oval(c,x+Math.sin(7*u+i)*26,y-80-56*u,3,3,ready?'#fff5b4':'#afffce');
      }
    }
  } else if(key==='stall'){
    if(o.gemshelf)glow(c,x,y-120,133,'#a4e7ffff');
    // The painted awning and counter are a single cutout. The vendor
    // goes behind the counter, in the transparent opening between posts.
    if(o.seller && r.duty)paintResident(c,a,{k:'npc-seller',x,y:y-64,w:83,h:136},t);
    art(a['road-stall']);
    if(o.shelf && a['shop-shelf'])sprite(c,a['shop-shelf'],x+79,y,88,102);
    if(o.gemshelf)smallRing(c,x+80,y-7,46,9,'#94eaffbb',3);
  } else if(key==='plot'){
    const glass=o.gemglass?a.roadGemGlass:o.glass&&a.roadGlass;
    if(glass)sprite(c,glass,x,y-28,207,167);
    const bed=glass?{x,y,w:131,h:90}:p;
    const ready=r.crop && now>=r.crop.at;
    if(!ready)art(a['road-mint-empty']||a.bed,bed);
    if(r.crop) {
      if(!ready)c.globalAlpha*=.53;
      art(a['road-mint'],bed);
      if(ready)glow(c,x,y-69,70,'#daff778e');
      if(r.crop.assisted)sprite(c,a.seedrack||a.herb,x-72,y,67,48);
    }
  } else if(key==='contracts'){
    art(a.board);
  } else if(key==='caravan'){
    sprite(c,a['road-caravan'],x,y,w,h,r.caravan==='city');
    if(r.caravan==='seen'){
      sprite(c,a.flora,x-8,y+5,126,60,false,false);
      glow(c,x-2,y-40,62,'#cdff898b');
    }
    if(r.caravan==='inn')glow(c,x-51,y-118,65,'#ffbb4982');
  } else if(key==='rain')cargo(c,a,r,p,t);
}

function roadLayers(c,view,layers,state,hero,visible) {
  const e=state.free.expansion,o=e.regional?.owned||{};
  if(visible({x:1350,y:3910,w:1480,h:480}))paintLane(c,view);
  const house=ROAD_WORKS.house;
  // Fade on the actual threshold only; passing by the rear or side of
  // the building neither reveals the interior nor moves the camera.
  const inside=inRoadHouse(hero,e);
  const entry=o.house && hero.y>=house.y && hero.y<=house.y+42;
  const weight=Math.max(0,Math.min(1,(90-Math.abs(hero.x-house.x))/32));
  const cutaway=inside?1:entry?(1-(hero.y-house.y)/42)*weight:0;
  if(cutaway){
    c.save();c.globalAlpha=cutaway;
    sprite(c,view.art['road-interior'],house.x,house.y,536,370,false,false);
    c.restore();
  }
  for(const [key,p] of Object.entries(ROAD_WORKS)){
    if(!visible(p))continue;
    const indoor=key==='stock' || key==='brew';
    if(indoor&&!cutaway || key==='house'&&inside)continue;
    const behind=hero.y<p.y && p.y-hero.y<p.h && Math.abs(hero.x-p.x)<p.w*.44+21;
    const opacity=(key==='house'?1-cutaway:indoor?cutaway:1)*(behind?.39:1);
    layers.push({...p,tag:'regional',key,opacity});
  }
}

function roadCaption(c,p,r,hero,now) {
  const {x,y}=p;
  if(Math.abs(hero.x-x)>380 || Math.abs(hero.y-y)>445)return;
  const o=r.owned||{};
  const when=timer=>timer.at<=now?'Готово':Math.ceil((timer.at-now)/1000)+' с';
  const labels={
    'reg-contracts':'Заказы','reg-house':o.house?'Войти':'Построить дом','reg-host':'Настасья',
    'reg-stall':o.stall?'Лавка':'Открыть лавку',
    'reg-plot':r.crop?'Мята · '+when(r.crop):o.plot?'Посадить':'Разбить грядку',
    'reg-brew':r.brew?'Масло · '+when(r.brew):'Котёл','reg-stock':'Запасы',
    'reg-exit':'Во двор','reg-caravan':'Обоз','reg-rain':r.rain==='raised'?'Просушить':'Поднять груз',
  };
  roadSign(c,hero,x,y+(p.id==='reg-exit'?21:p.indoor?-54:p.id==='reg-house'?57:43),labels[p.id]);
}

// In-world lamps work outdoors, unlike production equipment; they do not
// change any puzzle state or switch the active familiar.
export function paintTrailLight(c,trade,hero,t) {
  const key=trade?.slots?.research;
  if(key!=='waylamp' && key!=='moonlamp') return;
  const x=hero.x+(hero.flip?-39:39),y=hero.y-85+Math.sin(t*2.7)*5;
  glow(c,x,y,168,key==='moonlamp'?'#9ddcff78':'#ffe67972');
  glow(c,x,y,32,'#fff7c0e8');
  oval(c,x,y,6,9,'#ffffda');
}
export function drawLateMap(c,view,scene,state,points,t,hand,now,tip,viewport,hero,pet,petId) {
  const {id,art:a,plan}=view, e=state.free.expansion, q=e.late?.[id] || {}, trade=e.trade;
  const left=viewport.x-96, top=viewport.y-86, right=left+viewport.w+192,bottom=top+viewport.h+172;
  const visible=(p)=>p.x+p.w*.5>=left && p.x-p.w*.5<=right && p.y>=top && p.y-p.h<=bottom;
  drawFloor(c,view,viewport);
  if(id==='station' && bottom>1350 && top<2120)pipes(c,q,t);
  if(id==='road'){
    if(q.done)for(const step of plan.steps)if(step.tag==='secret')stairs(c,step,a);
    if(q.track&&!q.lit)dotRoute(c,plan.controls['wheel-track'].trace,'#d7f0ff98',6);
    if(visible({x:2910,y:3460,w:455,h:375}))glow(c,2910,3310,172,'#8ad6ec92');
  }
  const layers=[hero];
  if(pet)layers.push(pet);
  const roadOpen=id==='road' && q.done;
  // Match the HUD's validNow(): draw frames receive performance.now(),
  // while a saved batch has an absolute deadline and can outlast a reload.
  const roadTime=roadOpen?Math.max(state.now,Date.now()):0;
  if(roadOpen)roadLayers(c,view,layers,state,hero,visible);
  if(id==='road' && q.lit && !e.late?.station?.done)
    layers.push({x:3215,y:814,w:205,h:148,k:'wagon',tag:'arrival'});
  for(const p of plan.props) {
    if(p.y<top)continue;
    if(p.y>bottom+690)break;
    if(roadOpen && (p.tag==='trade-wagon' || p.tag==='trade-cargo'))continue;
    if(!visible(p))continue;
    if(p.tag==='ground' || p.tag==='bridge')prop(c,a,p,t,q,hero,trade);
    else layers.push(p);
  }
  for(const p of points) if(p.actor && visible(p)){
    if(p.actor==='trel' || p.actor==='kryazh'){
      const perch=p.actor==='trel';
      layers.push({x:p.x,y:p.y+(perch?1:55)+Math.sin(t*2.4)*(perch?5:1),
        w:perch?98:152,h:perch?95:129,k:p.actor,tag:'critter'});
    } else layers.push({...p,k:p.actor,y:p.y+64,w:101,h:141,tag:'citizen'});
  }
  if(id==='town'){
    for(const p of Object.values(plan.controls)){
      if(p.id==='fair-lantern' && q.lantern)continue;
      if(!p.drop || hand?.control===p)continue;
      const settled=q[p.id.slice(5)], spot=settled ? p.drop:p;
      layers.push({k:p.key, x:spot.x, y:spot.y+p.h*.5, w:p.w,h:p.h, flip:!!settled,tag:'memory'});
    }
    const vial=plan.controls.vial;
    if(!q.vial && visible(vial)){
      glow(c,vial.x,vial.y,78,'#b3edffad');
      sprite(c,a.drinks||a.frost,vial.x,vial.y+35,63,92);
    }
  }
  drawSceneSources(c,a,points,state,t);
  for(const p of layers.sort((l,r)=>l.y-r.y)){
    if(p===hero) {
      paintHero(c,a,hero,state.hero,t);
      paintTrailLight(c,trade,hero,t);
    } else if(p===pet){
      const behindFace=layers.some(n=>n.tag==='citizen' && Math.abs(pet.x-n.x)<78 &&
        Math.abs(pet.y-(pet.flightHeight||52)-n.y+103)<69);
      if (behindFace) { c.save();c.globalAlpha=.35; }
      paintSceneCompanion(c,a,pet,petId,t);
      if (behindFace)c.restore();
    }
    else if(p.tag==='regional') {
      c.save();c.globalAlpha*=p.opacity;
      paintRoadWork(c,a,p,e.regional||{},t,roadTime);
      c.restore();
    } else if(p.tag==='critter') {
      glow(c,p.x,p.y-40,72,'#e7d0ac72');
      const frame=p.k==='trel'?t%2.85>2.42:q.trial==='lured' && t%3>2.42;
      sprite(c,(frame && a[p.k+'-step']) || a[p.k]||a.robin,p.x,p.y,p.w,p.h);
      if(p.k==='kryazh' && q.trial!=='ready' && !q.kryazh){
        const base=p.y-(q.trial==='lured'?80:5);
        c.save();c.translate(p.x,base);
        for(let x=-70;x<=70;x+=28){
          c.fillStyle='#322e35'; c.fillRect(x-4,-105,8,105);
          c.fillStyle='#aba698'; c.fillRect(x-3,-105,2,104);
        }
        for(const y of [-96,-15]){
          c.fillStyle='#33272a';c.fillRect(-80,y,160,11);
          c.fillStyle='#c39a63';c.fillRect(-80,y,160,3);
          for(let x=-70;x<=70;x+=28)oval(c,x,y+5,3,3,'#d7ad6e');
        }
        c.restore();
      }
    } else prop(c,a,p,t,q,hero,trade);
  }
  if(id==='town'){
    const lantern=plan.controls['fair-lantern'], spot=lantern.drop;
    if(visible({...lantern,...spot})){
      lanternHook(c,spot,q.lantern);
      if(q.lantern)sprite(c,a.pendant,spot.x,spot.y+43,lantern.w,lantern.h,false,false);
    }
  }
  for(const p of points){
    if(!visible(p)) continue;
    if(p.kind==='regional'){
      roadCaption(c,p,e.regional||{},hero,roadTime);
      continue;
    }
    const info=scene.controls.find(o=>o.id===p.id);
    paintButton(c,a,p,t,hero,info,p.id===scene.focus,scene.lights?.includes(p.id),q);
    if(p.id===tip?.p?.id || (p.id===scene.focus && !info?.solved && !p.actor && !p.destination))glowTarget(c,p,t,'#ffd688');
  }
  drawSceneHand(c,a,hand,now);
}

