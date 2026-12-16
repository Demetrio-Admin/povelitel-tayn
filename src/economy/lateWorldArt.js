// The art on each large map is split by function. Only visible terrain tiles
// are retained; interactive sprites, actors, depth sorting and effects remain
// live. The 3600+ pixel concept sheets are never shipped as game textures.
import { LATE_ART, latePlan } from './lateWorld.js';
import { glow, sprite, oval, smallRing, fingerpost, drawSceneSources, drawSceneHand, paintResident,
  seamless, paintHero, paintSceneCompanion, loadOptionalArt } from './worldArt.js';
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
};

export async function loadLateMap(id,images) {
  const plan=latePlan(id), art=Object.create(images);
  const keys=new Set([...plan.props.map(p=>p.k),...Object.values(plan.controls).map(p=>p.key||p.actor)]);
  for(const key of id==='road'?['lamp','wagon','campfire']:id==='town'?['drinks','paving','shop','wheel','trel-step']:['paving','wheel','rocks','kryazh-step'])keys.add(key);
  await Promise.all([...keys].filter(k=>Object.hasOwn(LATE_ART,k)).map(async k=>{
    const img=images['late-'+k] || await loadOptionalArt(LATE_ART[k]);
    if(img || images[fallback[k]])art[k]=img || images[fallback[k]];
  }));
  const textures={meadow:seamless(images.meadow), path:seamless(images.path),water:seamless(images.water)};
  if(art.paving){
    const stone=document.createElement('canvas');
    stone.width=stone.height=art.paving.width;
    const floor=stone.getContext('2d',{alpha:false});
    floor.drawImage(art.paving,0,0);
    // Keep the shadows between individual stones, warm the paving in
    // sunlight, and mingle a little of the same dirt as the caravan road.
    floor.globalCompositeOperation='screen';
    floor.fillStyle=id==='station'?'#794721':'#9b683e';
    floor.fillRect(0,0,stone.width,stone.height);
    floor.globalCompositeOperation='soft-light';
    floor.drawImage(images.path,0,0,stone.width,stone.height);
    textures.paving=stone;
  }
  // Every tile shares exact world-anchored edges and lighting; switching a
  // valve or flipping a lantern never causes the ground to be regenerated.
  const roads=new Path2D(), waters=new Path2D();
  const add=(path,polygon)=>{
    path.moveTo(...polygon[0]);
    for(let i=1;i<polygon.length;i++)path.lineTo(...polygon[i]);
    path.closePath();
  };
  for (const {poly} of plan.terrain.roads) add(roads,poly);
  for (const [x,y,w,h] of plan.yards){
    roads.moveTo(x+w,y);roads.ellipse(x,y,w,h,0,0,tau,true);roads.closePath();
  }
  for (const {poly} of plan.terrain.waters)add(waters,poly);
  const patches=[], rng=mulberry32(plan.seed*69);
  for(let i=0;i<195;i++)patches.push([rng()*plan.width,rng()*plan.height,rng()*247+89,
    ['#1d224556','#f0a34635','#314b193d','#ffc36338','#2a131b34'][i%5]]);
  return {id,plan,art,textures,roads,waters,patches,tiles:new Map()};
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
function terrainTile(view,key,i,j){
  const {id,tiles,plan,textures,art,roads,waters}=view;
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
  const town=textures.paving;
  c.strokeStyle=town?'#392514ad':'#4a2d18a6';
  c.lineWidth=town?42:17; c.stroke(roads);
  c.fillStyle=grain(c,town||textures.path,town?135:569);
  if (town) {
    c.strokeStyle='#997852';c.lineWidth=33;c.stroke(roads);
    c.strokeStyle='#efcf94';c.lineWidth=27;c.stroke(roads);
    c.strokeStyle='#966444';c.lineWidth=21;c.stroke(roads);
    c.strokeStyle=c.fillStyle;c.lineWidth=16;c.stroke(roads);
    c.fill(roads);
  } else {
    c.strokeStyle=c.fillStyle;
    for (const w of [47,32,18,8]) {
      c.lineWidth=w; c.globalAlpha=.13+(47-w)/136;c.stroke(roads);
    }
    c.globalAlpha=.87;c.fill(roads);c.globalAlpha=1;
    c.fillStyle='#ffae4c27';c.fill(roads);
  }
  for(const [x,y,r,tint] of view.patches)if(visible(x,y,r))glow(c,x,y,r,tint);
  c.lineWidth=31;c.strokeStyle='#403422a6';c.stroke(waters);
  c.lineWidth=14;c.strokeStyle='#a89c6574';c.stroke(waters);
  c.fillStyle=grain(c,textures.water,586);c.fill(waters);
  c.strokeStyle='#2e2925bf';c.lineWidth=5;c.stroke(waters);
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
    const posts=[[1249,1760],[1510,1600],[1821,1493],[2093,1540],[2334,1570],[2566,1767]];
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
      oval(c,x,y,8,7,'#fec37b');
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

function prop(c,a,p,t,q,hero,trade){
  const {x,y,w,h,k,tag=''}=p;
  if((tag==='secret' && !q.done) || (tag==='root' && q.roots) || (tag==='bridge' && !q.roots))return;
  if(k==='old-mill'){
    const atlas=a.riverside;
    c.drawImage(atlas,3,0,780,668,x-w/2,y-h,w,h);
    c.save();c.translate(x+w*.455,y-h*.17);c.rotate(t*.44);
    c.drawImage(atlas,785,143,464,486,-h*.19,-h*.19,h*.38,h*.38);
    c.restore();return;
  }
  const asset=a[k];
  if(!asset)return;
  if(tag==='bridge' || tag==='ground'){
    // Narrow, foreshortened timber and root decks, aligned with the bank cut.
    c.drawImage(asset,x-w*.5,y-h,w,h);return;
  }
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
  if(tag==='terrace'){
    terrace(c,a,p);
  }else if(tag==='stall' && x!==1390){
    // Accents for neighbouring traders use produce and not colour-swapped clones.
    sprite(c,asset,x,y,w,h,p.flip);
    const goods={1650:'city_walk_pumpkins',1940:'flora',2220:'drinks',2450:'city_walk_herbbed'}[x];
    if(a[goods])sprite(c,a[goods],x-24,y-6,104,75,false,false);
  }else sprite(c,asset,x,y,w,h,p.flip,tag!=='bridge' && tag!=='ground');
  c.restore();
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
    let color=sample==='feed'?'#a0f692':sample==='drain'?'#d18bff':'#8ae8ed';
    c.save();c.lineJoin=c.lineCap='round';
    c.beginPath();c.moveTo(...pts[0]);for(const p of pts.slice(1))c.lineTo(...p);
    for(const [weight,hue] of [[29,'#442d24'],[23,'#b57639'],[15,'#f5cb6b'],[10,stream?color:'#756050']]){
      c.lineWidth=weight;c.strokeStyle=hue;c.stroke();
    }
    if(stream){
      c.strokeStyle='#f9ffffc0';c.lineWidth=4;c.setLineDash([11,28]);c.lineDashOffset=-t*42;c.stroke();
    }
    for(const [x,y] of pts.slice(1,-1)){
      oval(c,x,y,18,17,'#693a1c');oval(c,x,y-1,15,14,'#deaa50');oval(c,x,y-2,10,9,stream?color:'#603e27');
    }
    c.restore();
  }
}
function wayBeam(c,p,info,t){
  const {x,y}=p,rot=Number(info?.value||0)*Math.PI*.5;
  c.save(); c.translate(x,y); c.rotate(rot);
  const tint=info?.solved?'#ffdf87':'#afffff';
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
  if (id.startsWith('waystone-'))wayBeam(c,p,info,t);
  if (id.startsWith('valve-')||id.endsWith('-lock'))wheel(c,a,x,y,info?.value==='open'||info?.solved);
  if (id.startsWith('sample-') && info?.solved && !q.stopped){
    if(info.value==='feed')sprite(c,a.flora,x,y+11,96,98,false,false);
    if(info.value==='drain')sprite(c,a.frost,x,y+10,100,100,false,false);
    if(info.value==='clear')sprite(c,a.waterlily,x,y+5,58,50,false,false);
    glow(c,x,y,74,{feed:'#92fba17c',clear:'#adfaff67',drain:'#bcacff73'}[info.value]||'#e4fabc47');
  }
  if (p.kind==='exit' || p.kind==='passage'){
    fingerpost(c,x,y,p.label,p.kind==='exit'?'down':'up',false,t);
    return;
  }
  if (p.kind==='trace'){
    dotRoute(c,p.trace,'#edc0ff',7,t);
    for(const k of p.trace){oval(c,k.x,k.y,11,10,'#39265dbf');smallRing(c,k.x,k.y,11,10,'#ecd8ff',3);}
    glow(c,x,y,49,'#efaaff85');
  }
  if (p.kind==='drag' && (focus || near) && info?.available){
    dotRoute(c,[p,p.drop],'#a0ffdd',6,t);
    smallRing(c,p.drop.x,p.drop.y,53,35,'#c4ffe1',4);
    c.save();c.globalAlpha=.34;sprite(c,a[p.key]||a.stall,p.drop.x,p.drop.y+p.h*.5,p.w,p.h,true,false);c.restore();
  }
  if (light && !focus) glowTarget(c,p,t,'#a7c7ff');
  if (info?.available && !info.solved && (focus || light || near))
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
    if(q.track)dotRoute(c,plan.controls['wheel-track'].trace,'#d7f0ff98',6);
    if(visible({x:2910,y:3460,w:455,h:375}))glow(c,2910,3310,172,'#8ad6ec92');
  }
  const layers=[hero];
  if(pet)layers.push(pet);
  if(id==='road' && q.lit && !e.late?.station?.done)
    layers.push({x:3215,y:814,w:205,h:148,k:'wagon',tag:'arrival'});
  for(const p of plan.props) {
    if(p.y<top)continue;
    if(p.y>bottom+690)break;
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
    else if(p.tag==='critter') {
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
  for(const p of points){
    if(!visible(p)) continue;
    const info=scene.controls.find(o=>o.id===p.id);
    paintButton(c,a,p,t,hero,info,p.id===scene.focus,scene.lights?.includes(p.id),q);
    if(p.id===tip?.p?.id || (p.id===scene.focus && !info?.solved && !p.actor && !p.destination))glowTarget(c,p,t,'#ffd688');
  }
  drawSceneHand(c,a,hand,now);
}

