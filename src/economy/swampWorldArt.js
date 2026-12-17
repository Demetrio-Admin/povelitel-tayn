// The shore, old arch and the single river bridge are a continuous plate.
// Only the short, revealed landing has a second (cached) deck. Buildings,
// people and puzzles are grounded objects independent of the scenery.
import { tile, glow, sprite, oval, smallRing, paintWarehouse, fingerpost, paintHero, paintSceneCompanion, paintResident,
  paintSceneMap, magicGlyph, drawSceneSources, drawSceneHand } from './worldArt.js';
import { SCENE_LAYOUT } from './expansionWorld.js';
import { SWAMP_MAP, SWAMP_WORKS, SWAMP_HIDDEN_PLANKS, SWAMP_HOUSE_DOOR_X,
  swampBoardsOpen, swampOutpostOpen, inSwampHouse } from './swampWorld.js';

const decks=new WeakMap(), baskets=new WeakMap();
const dims=p=>[p.x,p.y,p.w,p.h];
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const art=(a,k)=>a['swamp-'+k];
function strip(c,pts,w,ink){
  c.beginPath();c.moveTo(...pts[0]);
  for(let i=1;i<pts.length;i++)c.lineTo(...pts[i]);
  c.lineCap=c.lineJoin='round';c.lineWidth=w;c.strokeStyle=ink;c.stroke();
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
function secretDeck(c,a,view){
  const {pts,radius}=SWAMP_HIDDEN_PLANKS[0];
  const x=pts[0][0]-radius-9,y=pts[0][1]-radius-25;
  const w=pts[pts.length-1][0]-x+radius+9,h=radius*2+90;
  if(x>view.x+view.w||x+w<view.x||y>view.y+view.h||y+h<view.y)return;
  if(!decks.has(a.floor))decks.set(a.floor,bakeDeck(a,SWAMP_HIDDEN_PLANKS,{x,y,w,h},true));
  c.drawImage(decks.get(a.floor).plate,x,y);
}

function raisedLot(c,a,p,key){
  const {x,y}=p,w=key==='house'?452:key==='stall'?202:292,h=key==='house'?174:key==='stall'?106:202;
  c.save();
  oval(c,x,y-h/2,w*.48,h*.5,'#69401d39');
  oval(c,x,y-h/2,w*.42,h*.43,'#3616081f');
  for(const v of [y-h+7,y-5]){
    c.beginPath();c.moveTo(x-w/2,v-20);c.quadraticCurveTo(x,v+2,x+w/2,v-20);
    c.lineWidth=2.3;c.strokeStyle='#c2a16e';c.stroke();
    for(const u of [x-w/2,x+w/2]){
      oval(c,u,v,13,4,'#352c214e');
      c.fillStyle='#553523';c.fillRect(u-5,v-33,10,35);
      c.fillStyle='#b98143';c.fillRect(u-4,v-32,4,30);
      oval(c,u,v-33,6,3,'#e1ba7d');
      c.fillStyle='#b44935';c.fillRect(u-6,v-26,12,8);
    }
  }
  if(key==='plot'){
    for(let i=0;i<3;i++)oval(c,x,y-46-i*48,117,12,'#46231255');
    sprite(c,a.reeds_01,x-102,y-13,44,55,false,false);
  } else {
    sprite(c,a.city_walk_woodpile,x-w*.26,y-11,key==='house'?110:62,key==='house'?76:42);
    sprite(c,key==='house'?a['moss-rock']:a.city_walk_porch_pots,x+w*.25,y-22,53,43);
  }
  c.restore();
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
    const station=art(a,selected?'lantern-lit':'lantern')||a.light;
    if(selected)glow(c,x,y-h*.74,86,'#fff0a18b');
    sprite(c,station,x,y,w,h,key==='notch');
    if(shown || boardsOpen)sightGlyph(c,key,x,y-54,selected?'#fff3b7':'#dbc6a0');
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
  }
  if(k==='house'){
    draw(art(a,'cottage')||a.cottage);
    if(r.crates)paintWarehouse(c,a,x,y);
  }
  else if(k==='stall'){
    if(o.seller && r.duty && art(a,'seller'))
      paintResident(c,a,{k:'swamp-seller',x,y:y-30,w:72,h:112},t);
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
    if(r.crates) {
      for(const [slot,dx] of [['local',-26],['freight',26]]){
        sprite(c,a['cache-closed']||a.shelf,x+dx,y,56,52);
        if(Object.values(r.crates[slot]).some(Boolean))glow(c,x+dx,y-24,25,dx<0?'#dca4569c':'#70c8d89c');
      }
    } else draw(a['cache-closed']||a.shelf);
    if(r.cargo)sprite(c,a.city_walk_sacks,x+40,y+3,56,48);
  } else if(k==='plot'){
    const done=r.crop?.at<=now;
    // Two aligned rows are one crop, with a single harvest and timer.
    for(const v of [y-133,y]){
      sprite(c,art(a,done?'reedbed':'reedbed-empty')||a.bed,x,v,w,158);
      if(r.crop&&!done)for(let i=-2;i<=2;i++)
        sprite(c,a.reeds_01,x+i*49,v-33,49,61,i%2!==0,false);
      if(o.glass||o.gemglass) {
        const shield=art(a,'reinforced-bed');
        if(shield)sprite(c,shield,x,v-3,w*.92,58,false,false);
        if(o.gemglass){
          glow(c,x,v-39,91,'#b5ebf588');smallRing(c,x,v-9,w*.47,12,'#b8f5f9a0',2.3);
        }
      }
      if(done)glow(c,x,v-71,62,'#d9fa9470');
    }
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
      'exit':'За порог','stock':'Кладовая','channel':'Рукав','niche':'Ниша','stall':o.stall?'Лавка':'Место для лавки',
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

const pairs=[['leaf','moon'],['eye','leaf'],['moon','eye']];
function crossing(c,a,phase,cfg,t){
  const water=cfg['swamp-water'],root=cfg['swamp-roots'];
  if(!phase.water){
    const {x,y}=water;
    c.save();c.translate(x,y);
    const wash=c.createLinearGradient(-84,0,84,0);
    wash.addColorStop(0,'#16646000');wash.addColorStop(.21,'#174944ee');
    wash.addColorStop(.75,'#0e4544ee');wash.addColorStop(1,'#16646000');
    c.fillStyle=wash;c.fillRect(-84,-44,168,112);
    for(let i=0;i<7;i++){
      const v=-38+i*15,u=Math.sin(t*1.6+i*2.7)*11;
      c.beginPath();c.moveTo(-44+u,v);c.quadraticCurveTo(-7,v+9,48+u,v);
      c.lineWidth=1.6;c.strokeStyle='#c1ffdf72';c.stroke();
    }
    const spread=6*Math.sin(t*2.2);
    glow(c,0,0,53,'#83bed974');smallRing(c,0,0,51+spread,18,'#b5dfd888',2);
    magicGlyph(c,'tide',0,0,21,'#dbfff9');
    c.restore();
  }
  if(!phase.roots){
    const {x,y}=root;
    c.save();c.translate(x,y);c.lineCap='round';
    for(let i=0;i<5;i++){
      const u=i*31-65;
      c.beginPath();c.moveTo(u+14,58);
      c.bezierCurveTo(u+62,11,u-43,3,u+5,-45+i*2);
      c.strokeStyle='#39281b';c.lineWidth=19;c.stroke();
      c.strokeStyle='#855429';c.lineWidth=13;c.stroke();
      c.strokeStyle='#c18b4e';c.lineWidth=3;c.stroke();
      if(i%2===0)sprite(c,a.herb,u+4,-28,43,39,false,false);
    }
    if(phase.water){
      glow(c,0,0,67,'#86e189a8');smallRing(c,0,0,41,27,'#c1ed9680');
      magicGlyph(c,'roots',0,0,20,'#effebd');
    }
    c.restore();
  }
  if(phase.roots&&phase.water&&!phase.reflected)for(const [real,carved] of pairs){
    const p=cfg['reflect-'+real],lit=phase.reflections.includes(p.id);
    // Crop below an elliptical waterline so the stones sit in the
    // river, not on it. The reflected signs remain the tap targets.
    const x=p.x, line=p.y-61, width=real==='eye'?92:real==='moon'?86:82;
    oval(c,x+3,line+2,width*.54,10,'#072c349e');
    oval(c,x,line,width*.49,7,'#092426c7');
    c.save();c.beginPath();c.moveTo(x-54,line-6);
    c.quadraticCurveTo(x,line+9,x+54,line-6);
    c.lineTo(x+54,line-74);c.lineTo(x-54,line-74);c.closePath();c.clip();
    sprite(c,a['moss-rock'],x,line+20,width,78,real==='eye',false);
    c.restore();
    c.save();c.beginPath();c.ellipse(x,line-3,width*.50,7,0,0,Math.PI);
    c.strokeStyle='#c2efe595';c.lineWidth=2.1;c.stroke();c.restore();
    smallRing(c,x,line+1,width*.61,10,'#a6dbd657',1.6);
    magicGlyph(c,carved,x,line-22,16,'#ffe3afdc');
    glow(c,p.x,p.y+3,51+Math.cos(t*1.9+p.x)*7,lit?'#99fbbb82':'#78dff46b');
    smallRing(c,p.x,p.y+9,42,16,lit?'#f4ffc0':'#c6f4fee5');
    magicGlyph(c,real,p.x,p.y,19,lit?'#eeffc6':'#b5fcff');
  }
  if(phase.owl){
    const p=cfg['astral-echo'];
    glow(c,p.x,p.y,72,phase.echo?'#adaeff49':'#adaeffaa');
    magicGlyph(c,phase.echo?'roots':'moon',p.x,p.y,23,'#eee6ff');
  }
}

const objects=Object.entries(SWAMP_WORKS);
export function paintSwampOutpost(c,a,state,points,t,view,hero,pet,petId,plate,hand,frameTime,hint) {
  const e=state.free.expansion,q=e.swamp,r=e.swampRegion||{},o=r.owned||{}, now=Math.max(state.now,Date.now());
  const {x,y,w,h}=view,right=x+w;
  const visible=(p)=>p.x+p.w*.5>=x-44&&p.x-p.w*.5<=right+44&&p.y>=y-40&&p.y-p.h<=y+h+40;
  const cfg=SCENE_LAYOUT.swamp.controls,open=swampBoardsOpen(e),outpost=swampOutpostOpen(e);
  paintSceneMap(c,plate,SWAMP_MAP,view);
  if(open)secretDeck(c,a,view);
  if(right>693&&x<1390)crossing(c,a,q,cfg,t);
  if(q.reflected&&!q.owl&&a['familiar-owl']&&visible(cfg.owl)){
    const p=cfg.owl;
    sprite(c,a['familiar-owl'],p.x,p.y+23+Math.sin(t*2.9)*4,112,112,true);
    glow(c,p.x,p.y-19,72,'#acebff87');
  }
  drawSceneSources(c,a,points,state,t);
  const house=SWAMP_WORKS.house,inside=inSwampHouse(hero,e),dy=hero.y-house.y;
  const cut=inside?1:o.house&&dy>=0&&dy<37?(1-dy/37)*clamp((81-Math.abs(hero.x-SWAMP_HOUSE_DOOR_X))/40,0,1):0;
  if(cut){
    c.save();c.globalAlpha=cut;
    sprite(c,art(a,'interior')||a.interior,SWAMP_HOUSE_DOOR_X,house.y,408,280,false,false);
    c.restore();
  }
  const layers=[hero];
  if(pet)layers.push(pet);
  const herb=cfg.herbalist;
  if(visible(herb))layers.push({...herb,key:'herbalist',y:herb.y+51,w:91,h:136});
  if(outpost)for(const [key,p] of objects){
    const indoor=key==='brew'||key==='stock';
    if(!visible(p)||key==='house'&&inside||indoor&&!cut)continue;
    const hide=hero.y<p.y&&p.y-hero.y<p.h&&Math.abs(hero.x-p.x)<p.w*.44;
    layers.push({...p,key,opacity:(key==='house'?1-cut:indoor?cut:1)*(hide?.44:1)});
  }
  for(const p of layers.sort((l,v)=>l.y-v.y)){
    if(p===hero)paintHero(c,a,hero,state.hero,t);
    else if(p===pet)paintSceneCompanion(c,a,pet,petId,t);
    else if(p.key==='herbalist'){
      sprite(c,a.city_walk_porch_pots,p.x-31,p.y-1,48,38,false,false);
      paintResident(c,a,{...p,k:a['npc-herbalist']?'npc-herbalist':'npc-veda'},t);
    } else {
      c.save();c.globalAlpha*=p.opacity;
      swampWork(c,a,p,p.key,r,t,now,open);
      c.restore();
    }
  }
  if(outpost)swampSigns(c,points,r,hero,t,now,visible);
  if(visible(cfg['scene-exit'])){
    const p=cfg['scene-exit'];
    fingerpost(c,p.x,p.y,p.label,'down',false,t);
  }
  if(hint?.p){
    const {x,y,w}=hint.p;
    smallRing(c,x,y,w*.55+Math.sin(t*3)*3,w*.38,'#fff0aaca',3.6);
  }
  drawSceneHand(c,a,hand,frameTime);
}
