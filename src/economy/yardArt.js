// Positions of the visible centres in the same space as the walkable map.
export const sites={
  rain:[862,4619], barrel:[648,4751], flowers:[648,4751], hive:[648,4751],
  basket:[867,4542],
  baker:[772,4736], oven:[1060,4576], crate:[1193,4796], pool:[862,4671]
};
export const destination={
  rain:'rain',barrel:'barrel',baker:'baker',land:'flowers',hive:'flowers',
  swarm:'basket',lid:'basket',ice:'oven',honey:'hive',apprentice:'baker',mentor:'baker',lesson:'hive',ward:'oven',letter:'baker'
};
export const artFiles={
  yardWilt:'economy/expansion/moonflower-wilt',yardBloom:'economy/expansion/moonflower-bloom',
  yardBaker:'v2/npcs/npc_tikhon',yardOven:'v2/props/prop_baker_hearth',
  yardLit:'v2/props/prop_baker_hearth_lit',villageHive:'economy/late/hive',
  yardBarrel:'chapter2/barrel',yardRock:'sprites/rock_medium_01',yardBox:'chapter2/crate'
};
export function yardHit(s,pt,stage,zoom){
  const q=s.seal;
  if(stage==='ice'&&Math.abs(pt.x-sites.oven[0])<24&&Math.abs(pt.y-sites.oven[1]-17)<25)return 'mouth';
  const list=[!q?.bell?'rain':'pool',q?.barrel?(q.bonds[0]>=50?'hive':'flowers'):'barrel'];
  if(stage==='swarm'||stage==='lid')list.push('basket');
  if(q?.barrel)list.push('baker');
  if(q?.bell)list.push('crate');
  if(q?.bonds[0]>=50)list.push('oven');
  const radius=Math.max(48,23/zoom);
  return list.map(id=>{
    const [x,y]=sites[id];
    return {id,d:Math.hypot(pt.x-x,(pt.y-y)*(id==='baker'?.75:1))};
  }).filter(({d,id})=>d<=radius+(id===destination[stage]?12:0)).sort((a,b)=>a.d-b.d)[0]?.id;
}

const dot=(c,x,y,r,color,h=r)=>{
  c.fillStyle=color;c.beginPath();c.ellipse(x,y,r,h,0,0,Math.PI*2);c.fill();
};
function aura(c,x,y,r,color){
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');dot(c,x,y,r,g);
}
function sprite(c,img,x,y,w,h){
  if(!img)return;
  const scale=Math.min(w/img.width,h/img.height),iw=img.width*scale,ih=img.height*scale;
  c.drawImage(img,x-iw/2,y-ih/2,iw,ih);
}
function sparkle(c,x,y,r,col){
  c.fillStyle=col;c.beginPath();
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4,d=i%2?r*.24:r;
    c.lineTo(x+Math.cos(a)*d,y+Math.sin(a)*d*1.35);
  }
  c.closePath();c.fill();
}
function bell(c,x,y,angle){
  c.save();c.translate(x,y);c.rotate(angle);
  const gold=c.createLinearGradient(-18,0,18,0);
  ['#7f4210','#fff695','#d99218','#fff4a8','#9d430d'].forEach((v,i)=>gold.addColorStop(i/4,v));
  c.strokeStyle='#794017';c.lineWidth=2;
  dot(c,0,-13,5,gold,7);dot(c,0,16,5,gold);
  c.fillStyle=gold;c.beginPath();c.moveTo(-18,12);c.bezierCurveTo(-8,1,-17,-12,0,-13);
  c.bezierCurveTo(17,-12,8,1,18,12);c.closePath();c.fill();c.stroke();
  dot(c,0,11,18,gold,3);dot(c,-6,-5,2,'#ffffe4',4);
  c.restore();
}
function droplet(c,x,y,t){
  const lift=6*Math.sin(2*t);y+=lift;
  aura(c,x,y,91,'#60fffcbf');
  c.save();c.translate(x,y);
  c.beginPath();c.moveTo(0,-62);c.bezierCurveTo(0,-50,-38,-18,-38,3);
  c.bezierCurveTo(-38,53,38,53,38,3);c.bezierCurveTo(38,-19,7,-46,0,-62);
  const water=c.createRadialGradient(-5,0,3,-4,-1,43);
  water.addColorStop(0,'#0e4356de');water.addColorStop(.63,'#10679eef');water.addColorStop(1,'#85fff6');
  c.fillStyle=water;c.fill();c.strokeStyle='#d2ffff';c.lineWidth=2;c.stroke();
  c.save();c.rotate(.49);dot(c,-24,-4,4,'#ffffffde',11);c.restore();
  sparkle(c,22,17,5,'#fff');bell(c,0,5,.24*Math.sin(t*3));c.restore();
}
export function paintYard(c,a,s,t,stage,chosen,fx,now,hero){
  const q=s.seal, n=q?.bonds[0]||0, focus=destination[stage];
  if(!focus)return;
  const [rx,ry]=sites.rain,[x,y]=sites.barrel,[ox,oy]=sites.oven;
  const f=fx?Math.min(1,(now-fx.at)/fx.ms):1;
  c.save();
  dot(c,rx,ry+55,52,'#103b40cc',11);dot(c,rx,ry+52,47,'#5cf5ee9e',8);
  c.strokeStyle='#acfef7';c.lineWidth=1.6;
  c.beginPath();c.ellipse(rx,ry+51,22+10*Math.sin(t*3),5,0,0,Math.PI*2);c.stroke();
  for(let i=0;i<16;i++){
    const p=(t*.54+i*.37)%1;
    dot(c,rx+Math.sin(i*9.23)*45,ry+48-p*110,1.3+i%2,'#c4ffffe6',4);
  }
  if(!q?.bell)droplet(c,rx,ry,t);
  const free=q?.barrel, release=fx?.result==='release'&&f<1;
  dot(c,x,y+39,50,'#23170886',12);
  if(!free||release){
    const jump=release?Math.sin(f*Math.PI):0;
    c.save();if(release)c.globalAlpha=1-f;
    sprite(c,a.yardBarrel||a.city_barrel,x,y+2,91,92);
    const sy=y-35-jump*122+(fx?.site==='barrel'&&!release?-Math.sin(f*Math.PI)*18:0);
    if(a.yardRock)sprite(c,a.yardRock,x,sy,76,51);
    else dot(c,x,sy,32,'#77716b',15);
    c.restore();
  }
  if(!free||n<50){
    for(let i=0;i<3;i++){
      const size=free?74:55;
      sprite(c,free?a.yardBloom:a.yardWilt,x+[-46,35,0][i],y+[19,32,28][i],size,size);
    }
  }else sprite(c,a.villageHive,x,y,117,118);
  if(free){
    const [bx,by]=sites.baker;
    dot(c,bx,by+59,32,'#23170886',8);
    sprite(c,a.yardBaker||a.baker,bx,by,116,142);
    if(stage==='baker'){
      dot(c,bx,by-82,23,'#ffe5ae',15);
      for(const i of [-1,0,1])dot(c,bx+i*10,by-82,3,'#65310e');
    }
  }
  if(stage==='swarm'||stage==='lid'){
    const [u,v]=sites.basket;
    aura(c,u,v,76,stage==='lid'?'#ffcd49ee':'#a0eaffbb');
    sprite(c,a.yardBox,u,v,96,88);
    c.lineCap='round';c.lineWidth=7;c.strokeStyle=stage==='lid'?'#ffb32a':'#a9eeff';
    c.beginPath();c.moveTo(u-34,v-17);c.lineTo(u+35,v-17);c.stroke();
    if(stage==='swarm')for(const [dx,dy] of [[-25,12],[-5,24],[9,9],[26,15]]){
      c.beginPath();c.moveTo(u+dx,v-17);c.lineTo(u+dx,v-17+dy);c.stroke();
    }
  }
  if(n>=50||stage==='swarm'||stage==='lid'||q?.swarm==='paid'){
    const [u,v]=stage==='swarm'||stage==='lid'?sites.basket:sites.hive;
    for(let i=0;i<6;i++){
      const angle=t*1.6+i*2.7;
      const xx=u+Math.sin(angle)*(30+7*i),yy=v-41+Math.cos(angle*1.48+i)*23;
      dot(c,xx-3,yy-5,4,'#e3ffffce',6);dot(c,xx+3,yy-5,4,'#e3ffffce',6);
      dot(c,xx,yy,7,'#3b1a0e',5);dot(c,xx+1,yy,4,'#ffb928',4);
    }
  }
  if(stage==='letter'&&a.robin){
    aura(c,772,4650,64,'#ffd966ee');sprite(c,a.robin,772,4650,79,64);
  }
  if(q?.bell){
    const [cx,cy]=sites.crate;
    if(q.crate&&a.robin)sprite(c,a.robin,cx,cy,62,54);
    else if(a.yardBox)sprite(c,a.yardBox,cx,cy,81,75);
    else{
      c.fillStyle='#542f1c';c.fillRect(cx-32,cy-24,64,49);
      for(let i=0;i<3;i++){c.fillStyle=['#a66635','#b07944','#895430'][i];c.fillRect(cx-29,cy-21+i*15,58,13);}
      c.strokeStyle='#55311f';c.lineWidth=6;c.beginPath();c.moveTo(cx-26,cy+21);c.lineTo(cx+26,cy-19);c.stroke();
    }
  }
  if(n>=50){
    const ice=n===50;
    aura(c,ox,oy,90,ice?'#58e2ffee':'#ffb84ecc');
    sprite(c,ice?a.yardOven:a.yardLit,ox,oy,143,156);
    if(ice){
      for(let i=-2;i<=2;i++){
        const xx=ox+i*18,yy=oy-40+6*Math.abs(i);
        c.beginPath();c.moveTo(xx-12,yy);c.lineTo(xx+9,yy-3);c.lineTo(xx,yy+(i%2?70:51));
        c.closePath();c.fillStyle='#68d8f6c4';c.fill();c.strokeStyle='#cdffff';c.stroke();
      }
      for(const side of [-1,1]){
        aura(c,ox+side*50,oy+14,24,'#fecc6aac');
        sparkle(c,ox+side*50,oy+14,7+2*Math.sin(t*5),'#fff4b8');
      }
    }else aura(c,ox,oy+25,47+Math.sin(t*7)*4,'#ffb74ad9');
  }
  if(q?.bell){
    for(let i=0;i<13;i++){
      const reach=free?1:0.31,u=x+Math.sin(t+i*13)*(45+i*7)*reach,v=y-26+Math.cos(t*1.8+i*7)*reach*53;
      aura(c,u,v,13,'#fff153b0');dot(c,u,v,2.7,'#ffffa7');
    }
  }
  const [tx,ty]=sites[chosen==='mouth'?'oven':chosen||focus];
  for(let i=0;i<6;i++){
    const r=t*.49+Math.PI*i/3;
    sparkle(c,tx+Math.cos(r)*58,ty+Math.sin(r)*56,3.8+1.6*Math.sin(i+t*3),'#fff2a1');
  }
  if(chosen){
    c.strokeStyle='#fff0a2';c.lineWidth=3;c.beginPath();c.ellipse(tx,ty+32,53,18,0,0,Math.PI*2);c.stroke();
  }
  if(fx&&f<1){
    const [ex,ey]=sites[fx.site==='mouth'?'oven':fx.site],color=fx.color,flight=Math.min(1,f*3);
    const px=hero.x+(ex-hero.x)*flight,py=hero.y-55+(ey-hero.y+55)*flight-85*Math.sin(flight*Math.PI);
    if(flight<1){
      aura(c,px,py,43,color+'ee');dot(c,px,py,9,'#fffbe1');
      c.beginPath();c.moveTo(hero.x,hero.y-55);c.quadraticCurveTo((hero.x+px)*.5,py-15,px,py);
      c.strokeStyle=color+'a6';c.lineWidth=4;c.stroke();
    }
    const p=Math.max(0,(f-.2)/.8);
    c.globalAlpha=1-p;
    aura(c,ex,ey,99,color+'bf');
    for(let i=0;i<23;i++){
      const u=ex+Math.sin(i*8)*p*(55+i*3),v=ey+Math.cos(i*8)*p*80-78*p;
      if(fx.kind==='fire')dot(c,u,v,3+i%5,'#fff2c4ae',6+i%9);
      else sparkle(c,u,v,6,color);
    }
    if(fx.site==='pool'){
      for(let i=0;i<16;i++){
        const a=i*1.7+p*8,u=ex+Math.sin(a)*(i+1)*3,v=ey-p*(75+6*i)+Math.cos(a)*14;
        if(fx.kind==='fire')dot(c,u,v,12+16*p,'#fffae6a1');
        else dot(c,u,v,4+i%4,'#8cffff',10);
      }
    }
    if(fx.result==='bell')bell(c,ex+(hero.x-ex)*p,ey+(hero.y-ey-47)*p-115*Math.sin(p*Math.PI),p*7);
  }
  c.restore();
}
