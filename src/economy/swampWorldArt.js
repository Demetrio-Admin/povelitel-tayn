// The actual raised planks are the collision geometry, not a second
// illustration underneath it. Render the deck once, then crop the viewport.
import { tile, glow, sprite, oval, smallRing, fingerpost, paintHero, paintSceneCompanion, paintResident } from './worldArt.js';
import { SWAMP_EXTENSION, SWAMP_WORKS, SWAMP_PLANKS, SWAMP_HIDDEN_PLANKS, SWAMP_DRY_FLOORS,
  SWAMP_HOUSE_DOOR_X, swampBoardsOpen, inSwampHouse } from './swampWorld.js';
import { mulberry32 } from '../world/geometry.js';

const decks=new WeakMap(), streams=new WeakMap(), fallbackGround=new WeakMap(), baskets=new WeakMap();
const dims=(p)=>[p.x,p.y,p.w,p.h];
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const art=(a,k)=>a['swamp-'+k];
function strip(c,pts,w,ink){
  c.beginPath();c.moveTo(...pts[0]);
  for(let i=1;i<pts.length;i++)c.lineTo(...pts[i]);
  c.lineCap=c.lineJoin='round';c.lineWidth=w;c.strokeStyle=ink;c.stroke();
}
function terrainPatch(c,points){
  c.beginPath();c.moveTo(...points[0]);points.slice(1).forEach(p=>c.lineTo(...p));c.closePath();
}
function ground(a) {
  if(art(a,'clearing'))return art(a,'clearing');
  if(fallbackGround.has(a.water))return fallbackGround.get(a.water);
  const {x,width,height}=SWAMP_EXTENSION, plate=document.createElement('canvas');
  plate.width=width;plate.height=height;
  const c=plate.getContext('2d');c.translate(-x,0);
  c.fillStyle=tile(c,a.water,344);c.fillRect(x,0,width,height);
  c.fillStyle='#173e42a0';c.fillRect(x,0,width,height);
  for(const island of SWAMP_DRY_FLOORS){
    terrainPatch(c,island);
    c.strokeStyle='#352b289c';c.lineJoin='round';c.lineWidth=44;c.stroke();
    c.strokeStyle='#626644aa';c.lineWidth=25;c.stroke();
    c.fillStyle=tile(c,a.meadow,420);c.fill();
    c.fillStyle='#5e503f37';c.fill();
  }
  const random=mulberry32(936);
  for(let i=0;i<64;i++){
    const u=x+random()*width,v=random()*height;
    if((v<400||v>1206||u>1730)&&!(u>1560&&v>330&&v<460))
      sprite(c,a[i%3===0?'ivy':'reeds_01']||a.reeds_01,u,v,90+65*random(),102+104*random(),i%2===0,false);
  }
  fallbackGround.set(a.water,plate);
  return plate;
}

// Old water meets the new plate under a small strip of mirrored reflection.
// The only traversable opening through the seam is the supported boardwalk.
function seam(old) {
  if(streams.has(old))return streams.get(old);
  const strip=document.createElement('canvas'), w=89, h=SWAMP_EXTENSION.height;
  strip.width=w;strip.height=h;
  const c=strip.getContext('2d');
  c.translate(w,0);c.scale(-1,1);
  c.drawImage(old,SWAMP_EXTENSION.x-w,0,w,h,0,0,w,h);
  c.resetTransform();c.globalCompositeOperation='destination-in';
  const mask=c.createLinearGradient(0,0,w,0);
  mask.addColorStop(0,'#fff');mask.addColorStop(1,'#fff0');
  c.fillStyle=mask;c.fillRect(0,0,w,h);
  streams.set(old,strip);return strip;
}

function members(c,route,step,render) {
  let total=0;
  for(let i=1;i<route.length;i++){
    const [x,y]=route[i-1],[u,v]=route[i], dx=u-x,dy=v-y,len=Math.hypot(dx,dy);
    for(let d=(step-total%step)%step;d<len;d+=step){
      const t=d/len;
      render(c,x+dx*t,y+dy*t,-dy/len,dx/len,dx/len,dy/len);
    }
    total+=len;
  }
}
function piles(c,pts,radius){
  members(c,pts,100,(ctx,x,y,nx,ny)=>{
    for(const dir of [-1,1]){
      const sx=x+dir*nx*(radius-10), sy=y+dir*ny*(radius-10);
      oval(ctx,sx+3,sy+40,19,6,'#1c322f88');
      ctx.fillStyle='#312824';ctx.fillRect(sx-8,sy-10,15,51);
      ctx.fillStyle='#96764e';ctx.fillRect(sx-6,sy-9,6,47);
      ctx.fillStyle='#5e7b6b';ctx.fillRect(sx-6,sy+29,11,7);
    }
  });
}
function capRails(c,pts,radius){
  members(c,pts,100,(ctx,x,y,nx,ny)=>{
    for(const dir of [-1,1]){
      const sx=x+dir*nx*(radius-10), sy=y+dir*ny*(radius-10);
      ctx.fillStyle='#483128';ctx.fillRect(sx-7,sy-17,14,24);
      ctx.fillStyle='#aa8c60';ctx.fillRect(sx-5,sy-17,4,22);
      ctx.fillStyle='#786048';ctx.fillRect(sx-7,sy-11,14,4);
      oval(ctx,sx,sy-17,6.6,4,'#c7a978');
    }
  });
}

function bakeDeck(a,routes,bounds,revealed=false) {
  const {x,y,w,h}=bounds,plate=document.createElement('canvas');
  plate.width=w;plate.height=h;
  const c=plate.getContext('2d');c.translate(-x,-y);
  // Legs continue visibly below the top boards and cast a soft reflection.
  for(const {pts,radius} of routes){
    c.save();c.translate(4,27);strip(c,pts,radius*2+10,'#0d292545');c.restore();
    piles(c,pts,radius);
    c.save();c.translate(0,8);strip(c,pts,radius*2+4,'#403220');c.restore();
  }
  for(const {pts,radius} of routes){
    strip(c,pts,radius*2,'#746044');
    strip(c,pts,radius*2-4,tile(c,a.floor,204));
    strip(c,pts,radius*2-4,revealed?'#4673685e':'#71563c4c');
    members(c,pts,19,(ctx,px,py,nx,ny,tx,ty)=>{
      const span=radius-3;
      const A=[px+nx*span,py+ny*span], B=[px-nx*span,py-ny*span];
      strip(ctx,[A,B],1.7,'#3f2a22ed');
      strip(ctx,[[A[0]+tx*2,A[1]+ty*2],[B[0]+tx*2,B[1]+ty*2]],1,'#d7ad777e');
      for(const side of [-.88,.88])oval(ctx,px+nx*span*side+5*tx,py+ny*span*side+5*ty,1.9,1.8,'#412f29');
    });
  }
  for(const {pts,radius} of routes)capRails(c,pts,radius);
  return {...bounds,plate};
}
function deckLayers(a) {
  if(!decks.has(a.floor))decks.set(a.floor,{
    common:bakeDeck(a,SWAMP_PLANKS,{x:235,y:326,w:1338,h:945}),
    hidden:bakeDeck(a,SWAMP_HIDDEN_PLANKS,{x:1380,y:282,w:350,h:218},true),
  });
  return decks.get(a.floor);
}
function cropPlate(c,img,b,view) {
  const x=Math.max(b.x,view.x), y=Math.max(b.y,view.y),
    hiX=Math.min(b.x+b.w,view.x+view.w), hiY=Math.min(b.y+b.h,view.y+view.h);
  if(x>=hiX || y>=hiY)return;
  const mx=img.width/b.w,my=img.height/b.h,w=hiX-x,h=hiY-y;
  c.drawImage(img,(x-b.x)*mx,(y-b.y)*my,w*mx,h*my,x,y,w,h);
}

function raisedLot(c,a,p,key){
  const w=key==='house'?p.w-22:key==='stall'?p.w-38:p.w-18,h=key==='house'?148:key==='stall'?70:60;
  const {x,y}=p;
  for(const sx of [x-w*.42,x+w*.42]){
    c.fillStyle='#422f24';c.fillRect(sx-6,y-11,12,30);
    c.fillStyle='#9f8052';c.fillRect(sx-4,y-10,3,28);
  }
  c.beginPath();c.roundRect(x-w*.5,y-h,w,h,8);
  c.fillStyle=tile(c, key==='plot'?a.meadow:a.floor,155);c.fill();
  c.fillStyle='#583e3366';c.fill();
  c.lineWidth=7;c.strokeStyle='#4b392b';c.stroke();
  c.lineWidth=2;c.strokeStyle='#a98a5c';c.stroke();
  const asset={house:'cottage',stall:'stall',plot:'reedbed'}[key];
  const img=art(a,asset)||(key==='house'?a.cottage:key==='stall'?a.stall:a.bed);
  c.save();c.globalAlpha*=.65;
  sprite(c,img,x,y-6,key==='house'?139:96,key==='house'?130:73,false,false);
  c.restore();
}
function stilts(c,p){
  for(const side of [-1,1]){
    const sx=p.x+side*p.w*.35;
    oval(c,sx,p.y+29,20,6,'#2f493c80');
    c.fillStyle='#4d352b';c.fillRect(sx-8,p.y-25,16,56);
    c.fillStyle='#8c7655';c.fillRect(sx-6,p.y-25,6,52);
  }
}
function sightGlyph(c,type,x,y,ink){
  c.save();c.strokeStyle=ink;c.lineWidth=4;c.lineCap='round';c.lineJoin='round';
  c.beginPath();
  if(type==='ring')c.arc(x,y,11,0,Math.PI*2);
  else {c.moveTo(x-12,y+7);c.lineTo(x,y-8);c.lineTo(x+12,y+7);}
  c.stroke();c.restore();
}
function sight(c,a,p,already,upper){
  // A low framed sight, pegged to the bank, like a surveyor's range.
  const {x,y}=p;
  oval(c,x,y-2,33,8,'#264e418c');
  for(const u of [-25,25]){
    c.fillStyle='#49382a';c.fillRect(x+u-6,y-76,12,79);
    c.fillStyle='#a08361';c.fillRect(x+u-5,y-76,4,76);
  }
  c.fillStyle='#655141';c.fillRect(x-31,y-76,62,12);
  c.fillStyle='#cba873';c.fillRect(x-30,y-76,60,3);
  if(already)glow(c,x,y-54,36,'#d1e5ab48');
  sightGlyph(c,upper?'notch':'ring',x,y-54,already?'#deedb9':'#b8ab83');
}
function bankside(c,a,key,p,r,t,boardsOpen){
  const q=r.lights||{}, shown=q.revealed, selected=q.lanterns?.includes(key);
  if(key==='viewUpper' || key==='viewLower'){
    const upper=key==='viewUpper';
    sight(c,a,p,q.views?.some(k=>k===(upper?'upper':'lower')||k===(upper?'look-upper':'look-lower')),upper);
  } else if(key==='ring'||key==='notch'){
    const {x,y,w,h}=p;
    // Both genuine lights have a feet anchor and a differently shaped
    // brass plate, so the player needn't distinguish hue or brightness.
    stilts(c,{x,y,w:w*.45});
    const station=art(a,selected?'lantern-lit':'lantern')||a.light;
    if(shown || boardsOpen){
      if(selected)glow(c,x,y-h*.74,86,'#fff0a18b');
      sprite(c,station,x,y,w,h);
      sightGlyph(c,key,x+13,y-52,selected?'#fff3b7':'#dbc6a0');
    } else {
      c.fillStyle='#633f31';c.fillRect(x-7,y-59,14,60);
      c.fillStyle='#937954';c.fillRect(x-5,y-58,4,57);
      oval(c,x,y-60,8,4,'#bc9e6d');
    }
  } else if(key==='falseLight'){
    const x=p.x+(t?16*Math.sin(t*.85):0),y=p.y-58+(t?9*Math.cos(t*1.13):0);
    glow(c,x,y,54,'#88fce36b');
    if(art(a,'lantern-false'))sprite(c,art(a,'lantern-false'),x,y+27,62,62,false,false);
    else {oval(c,x,y,10,8,'#9bffcaaa');oval(c,x-1,y-2,4,4,'#f8ffda');}
  } else if(key==='channel'){
    if(!boardsOpen)return;
    sprite(c,art(a,q.route==='safe'?'lantern-lit':'lantern')||a.light,...dims(p));
    if(q.route==='safe')glow(c,p.x,p.y-98,95,'#edec87a8');
  } else if(key==='niche'){
    if(!boardsOpen)return;
    sprite(c,art(a,'niche')||a['moss-rock'],...dims(p));
    if(q.route==='niche') {
      glow(c,p.x-8,p.y-61,49,'#b7d5ff96');
      sprite(c,a['cache-open']||a.shelf,p.x,p.y-3,73,71,false,false);
    }
  }
}
function basket(c,a,p,r,t) {
  if(r.basket==='returned'||r.basket==='sown')return;
  const recovered=r.basket==='retrieved', to=SWAMP_WORKS.basketRing;
  let u=recovered?1:0;
  if(t){
    const last=baskets.get(c);
    if(last?.recovered!==recovered)baskets.set(c,{recovered,started:last?t:t-1});
    if(recovered)u=clamp((t-baskets.get(c).started)*1.25,0,1);
  }
  u=u*u*(3-2*u);
  const x=p.x+(to.x-p.x)*u, y=p.y+(to.y-p.y)*u+Math.sin(t*2.7)*3*(1-u);
  const img=art(a,'basket')||a.city_walk_sacks;
  if(u<1)smallRing(c,x,y-5,48+6*Math.sin(t*1.4),13,'#c1e3c765',2.2);
  if(r.basket==='traced') {
    smallRing(c,x-42,y+9,38,10,'#8bdcca64',2.6);
    smallRing(c,x-92,y+24,24,7,'#96dedf50',1.8);
  }
  sprite(c,img,x,y,p.w,p.h,false,u===1);
}
function swampWork(c,a,p,k,r,t,now,open) {
  const {x,y,w,h}=p,o=r.owned||{};
  const draw=(img)=>sprite(c,img,x,y,w,h);
  if(k==='house'||k==='stall'||k==='plot'){
    if(!o[k]){raisedLot(c,a,p,k);return;}
    if(k!=='plot')stilts(c,p);
  }
  if(k==='house')draw(art(a,'cottage')||a.cottage);
  else if(k==='stall'){
    if(o.seller && r.duty && art(a,'seller'))
      paintResident(c,a,{k:'swamp-seller',x,y:y-53,w:74,h:124},t);
    draw(art(a,'stall')||a.stall);
  } else if(k==='contracts')draw(a.board);
  else if(k==='brew'){
    const upgraded=o.hearth||o.gemhearth;
    if(art(a,'workbench'))sprite(c,art(a,'workbench'),x-17,y-13,102,98);
    sprite(c,upgraded?art(a,o.gemhearth?'wax-hearth-premium':'wax-hearth')||a['pot-upgrade']:a['pot-good'],
      x+23,y+2,upgraded?88:63,upgraded?93:64);
    if(r.brew){
      const ready=r.brew.at<=now;
      glow(c,x,y-70,59,ready?'#f4d184aa':'#a0ddd091');
      for(let i=0;i<5;i++){
        const u=(t*.49+i*.20)%1;
        oval(c,x+Math.sin(u*6+i)*16,y-64-u*43,2.4,2.4,ready?'#fff9b8':'#dbfff5');
      }
    }
  } else if(k==='stock'){
    if(o.rack)sprite(c,art(a,'rack')||a.shelf,x,y-58,89,82);
    draw(a['cache-closed']||a.shelf);
    if(r.cargo)sprite(c,a.city_walk_sacks,x+40,y+3,56,48);
  } else if(k==='plot'){
    const done=r.crop?.at<=now;
    draw(art(a,done?'reedbed':'reedbed-empty')||a.bed);
    if(r.crop&&!done)for(let i=-1;i<=1;i++)sprite(c,a.reeds_01,x+i*31,y-27,28,44,i===1,false);
    if(o.glass||o.gemglass) {
      const shield=art(a,'reinforced-bed');
      if(shield)sprite(c,shield,x+14,y+3,w*.88,h*.34,false,false);
      if(o.gemglass){
        glow(c,x,y-39,91,'#b5ebf588');smallRing(c,x,y-9,w*.47,12,'#b8f5f9a0',2.3);
      }
    }
    if(done)glow(c,x,y-71,62,'#d9fa9470');
  } else if(k==='basket')basket(c,a,p,r,t);
  else if(k==='basketRing'){
    if(art(a,'marker'))sprite(c,art(a,'marker'),x,y,61,83,false,false);
    else {
      c.fillStyle='#574233';c.fillRect(x-9,y-57,18,57);
      c.fillStyle='#ad8860';c.fillRect(x-6,y-55,5,50);
    }
    smallRing(c,x,y-44,14,15,'#2f2c2d',6);
    smallRing(c,x,y-45,13,14,'#b9b3a5',2);
  } else bankside(c,a,k,p,r,t,open);
}

function swampSigns(c,points,r,hero,t,now,visible) {
  for(const p of points) {
    if(p.kind!=='regional'||!visible(p))continue;
    if(p.trail){
      fingerpost(c,p.x,p.y,p.label,p.id==='swamp-outpost'?'right':'left',false,t);
      continue;
    }
    const {x,y}=p;
    if(Math.abs(x-hero.x)>211 || Math.abs(y-hero.y)>235)continue;
    const k=p.id.slice(6), timer=v=>v.at<=now?'Готово':Math.ceil((v.at-now)/1000)+' с';
    const o=r.owned||{}, q=r.lights||{};
    const label=({
      'plot':r.crop?'Камыш · '+timer(r.crop):o.plot?'Камышовая грядка':'Установить грядку',
      'brew':r.brew?'Воск · '+timer(r.brew):'Воскотопка',
      'house':o.house?'Войти':'Дом на сваях','contracts':'Заказы',
      'view-lower':'Нижний створ','view-upper':'Верхний створ',
      'lantern-ring':q.lanterns?.includes('ring')?'Кольцо ✓':'Кольцо',
      'lantern-notch':q.lanterns?.includes('notch')?'Насечка ✓':'Насечка',
      'basket-current':'След течения','basket-ring':'Кольцо причала',
      'false-light':q.revealed?'Ложный огонёк':'Блуждающий огонёк',
      'exit':'На настил','stock':'Кладовая','channel':'Рукав','niche':'Ниша','stall':o.stall?'Лавка':'Место для лавки',
    })[k]||p.label;
    const yy=y+(k==='exit'?22:p.indoor?-56:47);
    if(Math.abs(x-hero.x)<69 && Math.abs(yy-hero.y+82)<46)continue;
    c.save();c.font='bold 22px Philosopher, Georgia, serif';c.textAlign='center';c.textBaseline='middle';
    const w=clamp(c.measureText(label).width+29,62,235);
    c.beginPath();c.roundRect(x-w*.5,yy-17,w,34,14);
    c.fillStyle='#26271dec';c.fill();c.strokeStyle='#d3b27e';c.lineWidth=2;c.stroke();
    c.fillStyle='#fff0c8';c.fillText(label,x,yy+1,w-15);c.restore();
  }
}

export function paintSwampOutpost(c,a,state,points,t,view,hero,pet,petId,old) {
  const e=state.free.expansion,r=e.swampRegion||{},o=r.owned||{}, now=Math.max(state.now,Date.now());
  const {x,y,w,h}=view,right=x+w;
  const visible=(p)=>p.x+p.w*.5>=x-44&&p.x-p.w*.5<=right+44&&p.y>=y-40&&p.y-p.h<=y+h+40;
  const ext=SWAMP_EXTENSION, open=swampBoardsOpen(e);
  if(right>ext.x){
    cropPlate(c,ground(a),{x:ext.x,y:0,w:ext.width,h:ext.height},view);
    if(x<ext.x+89)c.drawImage(seam(old),ext.x,0);
  }
  const {common,hidden}=deckLayers(a);
  cropPlate(c,common.plate,common,view);
  if(open)cropPlate(c,hidden.plate,hidden,view);
  const house=SWAMP_WORKS.house,inside=inSwampHouse(hero,e),dy=hero.y-house.y;
  const cut=inside?1:o.house&&dy>=0&&dy<37?(1-dy/37)*clamp((81-Math.abs(hero.x-SWAMP_HOUSE_DOOR_X))/40,0,1):0;
  if(cut){
    c.save();c.globalAlpha=cut;
    sprite(c,art(a,'interior')||a.interior,house.x,house.y,348,240,false,false);
    c.restore();
  }
  const layers=[hero];
  if(pet)layers.push(pet);
  for(const [key,p] of Object.entries(SWAMP_WORKS)){
    const indoor=key==='brew'||key==='stock';
    if(!visible(p)||key==='house'&&inside||indoor&&!cut)continue;
    const hide=hero.y<p.y&&p.y-hero.y<p.h&&Math.abs(hero.x-p.x)<p.w*.44;
    layers.push({...p,key,opacity:(key==='house'?1-cut:indoor?cut:1)*(hide?.44:1)});
  }
  for(const p of layers.sort((l,v)=>l.y-v.y)){
    if(p===hero)paintHero(c,a,hero,state.hero,t);
    else if(p===pet)paintSceneCompanion(c,a,pet,petId,t);
    else {
      c.save();c.globalAlpha*=p.opacity;
      swampWork(c,a,p,p.key,r,t,now,open);
      c.restore();
    }
  }
  swampSigns(c,points,r,hero,t,now,visible);
}
