/**
 * Drive the actual canvas by touch/mouse, including after journal directions
 * stopped moving the player. Read source geometry only to pick visible tap
 * coordinates; the page receives ordinary input and applies its own collisions,
 * movement and transaction rules. No state writes, teleports, or reducer calls.
 */
import assert from 'node:assert/strict';
import { approach, entities, navigation, salesCart, millWheel, floor } from '../../src/economy/worldData.js';
import { sceneApproach, sceneNav, sceneHit, sceneTargets, isThreshold } from '../../src/economy/expansionWorld.js';
import { expansionStatus } from '../../src/economy/expansionProgress.js';
import { walkPath } from '../../src/economy/world.js';

const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

export function watchPhysicalWorld(){
  const view=window.economyPhysical={frame:0,types:{}};
  const ctx=CanvasRenderingContext2D.prototype,{scale,translate,drawImage}=ctx;
  let fresh=false;
  ctx.scale=function(x,y){
    scale.call(this,x,y);
    if(this.canvas.parentElement?.id==='eco-world'&&x>0&&x===y){
      const m=this.getTransform();
      fresh=m.e===0&&m.f===0&&Math.abs(720*m.a-this.canvas.width)<2;
    }
  };
  ctx.translate=function(x,y){
    translate.call(this,x,y);
    if(!fresh||this.canvas.parentElement?.id!=='eco-world')return;
    fresh=false;
    const m=this.getTransform();
    view.transform={a:m.a,d:m.d,e:m.e,f:m.f};view.frame++;view.pets=[];
    view.scene=document.querySelector('#eco-app').dataset.scene||null;
  };
  ctx.drawImage=function(image,...rest){
    drawImage.call(this,image,...rest);
    if(!view.transform||this.canvas.parentElement?.id!=='eco-world')return;
    const source=image.src;
    if(!source)return;
    if(rest.length<4)return;
    const m=this.getTransform(), t=view.transform;
    // The owl or fox can wander into a proposed path. Measure its painted
    // position rather than guessing which side of the hero it occupies.
    if(/\/(?:owl(?:[-_.][a-z]+)?|fox(?:-sit|-look|-walk[^.]*)|veresk|kryazh(?:-step)?|dragon|griffin|salamander)\.webp(?:\?|$)/i.test(source)){
      const [x,y,w,h]=rest.slice(-4);
      const project=(x,y)=>[(m.a*x+m.c*y+m.e-t.e)/t.a,(m.b*x+m.d*y+m.f-t.f)/t.d];
      const corners=[project(x,y),project(x+w,y),project(x,y+h),project(x+w,y+h)];
      const l=Math.min(...corners.map(p=>p[0])),r=Math.max(...corners.map(p=>p[0]));
      const o=Math.min(...corners.map(p=>p[1])),b=Math.max(...corners.map(p=>p[1]));
      view.pets.push({l,r,o,b});
    }
    if(!/\/(hero|warlock)_(side|up|down|walk)/.test(source))return;
    view.hero={x:(m.e-t.e)/t.a,y:(m.f-t.f)/t.d,moving:source.includes('_walk_'),
      frame:view.frame,scene:view.scene,screenX:m.e,screenY:m.f};
  };
  document.addEventListener('pointerdown',e=>{
    if(e.isTrusted&&e.target.matches('#eco-world canvas')){
      const key=[view.scene||'surface',e.pointerType].join(':');
      view.types[key]=(view.types[key]||0)+1;
    }
  },true);
}

export function physicalWalk(page,{read,mobile=page.viewportSize()?.width<600}){
  const pos=()=>page.evaluate(()=>window.economyPhysical.hero);
  const sceneGeometry=(s,hero)=>{
    const scene=s.free?.expansion?.scene||null;
    const status=scene?expansionStatus(s):null;
    return {
      scene, items:scene?sceneTargets(scene,s,status,hero):entities(s),
      grid:scene?sceneNav(scene,s.free.expansion):navigation(s.bed,s),
    };
  };
  const rects=async p=>page.evaluate(points=>{
    const c=document.querySelector('#eco-world canvas'),m=window.economyPhysical.transform, r=c.getBoundingClientRect();
    const z=r.width/c.width;
    return points.map(({x,y})=>{
      const sx=Math.round(r.left+(x*m.a+m.e)*z), sy=Math.round(r.top+(y*m.d+m.f)*r.height/c.height);
      const top=document.elementFromPoint(sx,sy);
      const wx=((sx-r.left)/z-m.e)/m.a,wy=((sy-r.top)*c.height/r.height-m.f)/m.d;
      const pet=window.economyPhysical.pets?.some(p=>wx>p.l-68&&wx<p.r+68&&wy>p.o-36&&wy<p.b+45);
      return {x:sx,y:sy,visible:top===c,blocker:top?.id||top?.className||null,z:m.a*z,wx,wy,pet};
    });
  },p.map(({x,y})=>({x,y})));
  const tap=async({x,y})=>mobile?page.touchscreen.tap(x,y):page.mouse.click(x,y);
  const ready=async()=>{
    await page.locator('#eco-modal').waitFor({state:'hidden'});
    await page.waitForFunction(()=>window.economyPhysical?.hero);
    return pos();
  };
  async function dismissPet() {
    const card=page.locator('#eco-modal .sheet:is([data-kind="exp-familiars"],[data-kind="familiar"]):visible');
    if(!await card.count())return false;
    const close=card.locator('[data-action="close"]').first();
    if(mobile)await close.tap();else await close.click();
    await page.locator('#eco-modal').waitFor({state:'hidden'});
    return true;
  }
  async function tapPoint(p){
    const [xy]=await rects([p]);
    assert.ok(xy.visible,'Map tap is obscured: '+JSON.stringify({p,xy}));
    await tap(xy);
  }

  // The actual pointer chooses the closest visible hotspot, not an abstract
  // ID. When selecting ground, keep out of every touch hitbox and main door.
  function hit(items,at,z,scene){
    if(scene)return sceneHit(items,at,z);
    let winner=null, d=Infinity;
    function put(p,x,y,w,h,min=23){
      const dx=at.x-x,dy=at.y-y;
      if(Math.abs(dx)>Math.max(w/2,min/z)||Math.abs(dy)>Math.max(h/2,min/z))return;
      const n=Math.hypot(dx,dy);
      if(n<d){winner=p;d=n;}
    }
    for(const p of items){
      if(p.passive)continue;
      put(p,p.x,p.y-(p.h||0)/2,p.w,p.h);
      if(p.portal)put(p,p.x+p.signOffset[0],p.y+p.signOffset[1],182,68);
      if(p.home)put(p,p.home.x,p.home.y-p.home.h/2,p.home.w*.92,p.home.h*.9);
      if(p.id==='cart')put(p,p.x+salesCart.wagon[0],p.y+salesCart.wagon[1]-36,89,73);
      if(p.id==='ferryman')put(p,751,4129,205,107);
      if(p.id==='miller')put(p,millWheel.x,millWheel.y-millWheel.h/2,millWheel.w,millWheel.h);
      if(p.id==='baker')put(p,2520,4240,116,144);
    }
    return winner;
  }
  async function settled(prev){
    await page.waitForTimeout(140);
    await page.waitForFunction(h=>{
      const p=window.economyPhysical.hero;
      return p&&p.frame>h.frame&&!p.moving;
    },prev,{timeout:45000});
    return pos();
  }

  function pointsTo(grid,start,aim){
    const steps=walkPath(grid,start,aim);
    if(!steps?.points?.length)return [];
    const pts=[];
    let a=start;
    for(const b of steps.points) {
      const n=Math.ceil(gap(a,b)/23);
      for(let j=1;j<=n;j++)pts.push({x:a.x+(b.x-a.x)*j/n,y:a.y+(b.y-a.y)*j/n});
      a=b;
    }
    return pts;
  }
  function allowed(grid,pt){
    const x=Math.round((pt.x-grid.x)/grid.cell),y=Math.round((pt.y-grid.y)/grid.cell);
    return x>=0&&y>=0&&x<grid.cols&&y<grid.rows&&!grid.blocked[x+y*grid.cols];
  }
  async function walkGround(points, reach=32){
    let h=await ready();
    if(gap(h,points)<=reach)return h;
    const {scene,items,grid}=sceneGeometry(await read(),h);
    assert.equal(h.scene,scene,'Painted map is not current');
    const used=[];
    const cdp=mobile?await page.context().newCDPSession(page):null;
    try{
      for(let step=0;step<80;step++){
        if(gap(h,points)<=reach)return h;
        const initial=pointsTo(grid,h,points);
        const dir=initial.find(p=>gap(p,h)>grid.cell*1.1);
        assert.ok(dir,'No path to '+JSON.stringify({scene,points,h}));
        const candidates=initial.filter(p=>gap(p,h)>20&&used.every(q=>gap(q,p)>19)&&allowed(grid,p));
        const projection=await rects(candidates);
        const i=projection.findLastIndex(p=>p.visible&&!p.pet&&[-5,0,5].every(dx=>[-5,0,5].every(dy=>
          !hit(items,{x:p.wx+dx,y:p.wy+dy},p.z,scene))));
        if(i!==-1){
          const before=h;

          const old=await read();
          await tap(projection[i]); h=await settled(h);
          if(h.scene!==scene)assert.fail('A ground step entered another scene');
          // A moving companion can enter the tap between animation frames.
          // Close only its genuinely opened leaflet and try different ground.
          if(await dismissPet()){
            assert.deepEqual((await read()).history,old.history,'Walking advanced the ledger');
            used.push(candidates[i]);
            continue;
          }
          assert.equal(await page.locator('#eco-modal .sheet:visible').count(),0,'Ground tap opened an unexpected sheet');
          if(gap(before,h)>12){
            used.push(candidates[i]);
            continue;
          }
          used.push(candidates[i]);
        }
        // Under a wide sign, a little stick-drag advances through the aisle
        // without tapping the sign. Use trusted pointer movement on the canvas.
        const unit=gap(h,dir);
        if(unit<1)continue;
        const b=await page.locator('#eco-world canvas').boundingBox();
        const bases=[];
        for(const y of [.57,.70,.41,.83,.31])for(const x of [.28,.72,.48,.12,.87])bases.push({x:b.x+x*b.width,y:b.y+y*b.height});
        const dx=(dir.x-h.x)*55/unit, dy=(dir.y-h.y)*55/unit;
        const a=await page.evaluate(([bases,dx,dy])=>{
          const c=document.querySelector('#eco-world canvas');
          return bases.find(p=>document.elementFromPoint(p.x,p.y)===c&&document.elementFromPoint(p.x+dx,p.y+dy)===c);
        },[bases,dx,dy]);
        assert.ok(a,'No room to move at '+JSON.stringify({h,points,scene}));
        const touch=(type,p)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:p?[{...p,id:1}]:[]});
        if(mobile){
          await touch('touchStart',a);await touch('touchMove',{x:a.x+dx,y:a.y+dy});
          await page.waitForTimeout(175);await touch('touchEnd',null);
        }else{
          await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(a.x+dx,a.y+dy,{steps:4});
          await page.waitForTimeout(175);await page.mouse.up();
        }
        h=await settled(h);
      }
    }finally{await cdp?.detach();}
    assert.fail('Out of ground steps: '+JSON.stringify({h,points,scene}));
  }
  async function locate(id) {
    const hero=await ready();
    const s=await read(),{scene,items}=sceneGeometry(s,hero);
    const p=items.find(p=>p.id===(id==='bog-herbalist'?'herbalist':id));
    assert.ok(p,'No '+id+' in '+(scene||'the glade'));
    return {scene,items,p};
  }
  async function approachId(id){
    const {scene,p}=await locate(id);
    const q=scene?sceneApproach(p):approach(p);
    if(p.portal)q.y+=82;
    else if(isThreshold(p))q.y+=p.kind==='exit'?-69:69;
    return walkGround(q,scene?24:33);
  }
  async function interact(id){
    const {scene,items,p}=await locate(id);
    const main=scene?{x:p.x,y:p.y}:p.portal
      ?{x:p.x+p.signOffset[0],y:p.y+p.signOffset[1]}:{x:p.x,y:p.y-p.h/2};
    const hero=await pos(), indoors=q=>q.x<1795&&q.y>=floor.y+16;
    if(!scene&&(p.trade||indoors(p)&&!indoors(hero)))await approachId(id);
    const keys=[main];
    if(!scene){
      for(const dy of [28,54,-22,38,-38])for(const dx of [0,-19,19])keys.push({x:main.x+dx,y:main.y+dy});
    }
    const candidate=async()=>{
      const coords=await rects(keys);
      
      return coords.find(xy=>xy.visible&&!xy.pet&&hit(items,{x:xy.wx,y:xy.wy},xy.z,scene)?.id===p.id)
        || coords.find(xy=>xy.visible&&hit(items,{x:xy.wx,y:xy.wy},xy.z,scene)?.id===p.id);
    };
    let xy=await candidate();
    if(!xy){await approachId(id);xy=await candidate();}
    assert.ok(xy,'No visible '+id+' hotspot at '+JSON.stringify(await pos()));
    for(let i=0;i<4;i++){
      await tap(xy);
      await page.waitForTimeout(145);
      if(!await dismissPet())return;
      xy=await candidate();
      assert.ok(xy,'Pet obscured every '+id+' hotspot');
    }
    assert.fail('Could not tap '+id+' instead of a moving familiar');
  }
  return {pos,rects,tap,tapPoint,approach:approachId,walkGround,interact,settled};
}

