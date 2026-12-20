// World-space targets. Keep the entrance, harvest plots and Goran's hit area clear.
const points={rain:[869,4660],barrel:[630,4795],crate:[1195,4824]};
export function sealHit(s,p){
  if(!s.free?.expansion||s.free.expansion.scene)return;
  for(const [id,[x,y]] of Object.entries(points)){
    if(id!=='rain'&&!s.seal?.bell)continue;
    if(id==='barrel'&&s.seal.barrel&&s.seal.bonds[0]>=50&&Math.abs(p.x-x)<48&&Math.abs(p.y-(y-40))<47)return 'hive';
    if(Math.abs(p.x-x)<39&&Math.abs(p.y-(y-29))<44)return id;
  }
}
function dot(c,x,y,r,color){
  c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
}
function oval(c,x,y,rx,ry,color){
  c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill();
}
function glow(c,x,y,t){
  c.save();
  c.strokeStyle='#ffdc87';c.lineWidth=3;c.shadowBlur=9;c.shadowColor='#ffb135';
  const radius=40+3*Math.sin(t*3);
  c.beginPath();c.arc(x,y,radius,0,Math.PI*2);c.stroke();
  for(let i=0;i<5;i++){
    const angle=t*.6+i*Math.PI*.4;
    dot(c,x+Math.cos(angle)*radius,y+Math.sin(angle)*radius,i%2?2:4,'#fff5b7');
  }
  c.restore();
}
export function paintDominion(c,a,s,t,focus){
  if(!s.free?.expansion||s.free.expansion.scene)return;
  const q=s.seal;
  c.save();
  const [x,y]=points.rain;
  oval(c,x,y,43,13,'#172d33a6');oval(c,x,y-3,38,10,'#357880db');oval(c,x-5,y-4,23,5,'#8de6edb8');
  for(let i=0;i<8;i++){
    const f=(t*.47+i*.37)%1;
    oval(c,x+Math.sin(i*9.23)*32,y-f*87,1.8,4,'#bcfaffde');
  }
  if(!q?.bell){
    const cy=y-54+Math.sin(t*2.7)*6;
    c.shadowBlur=14;c.shadowColor='#70edff';
    dot(c,x,cy,26,'#86ecf1ee');dot(c,x,cy,23,'#24627e');
    dot(c,x-12,cy-13,4,'#fffde6');
    c.shadowBlur=0;dot(c,x,cy+10,4,'#ffe899');dot(c,x,cy-10,4,'#ffd869');
    c.fillStyle='#ffcb56';c.beginPath();c.moveTo(x-13,cy+8);c.quadraticCurveTo(x-9,cy+4,x-9,cy-3);
    c.bezierCurveTo(x-9,cy-14,x+9,cy-14,x+9,cy-3);c.quadraticCurveTo(x+9,cy+4,x+13,cy+8);c.fill();
    if(focus==='rain')glow(c,x,cy,t);
    c.restore();return;
  }
  const [bx,by]=points.barrel,[cx,cy]=points.crate;
  const hive=q.barrel&&q.bonds[0]>=50;
  if(hive&&a.villageHive)c.drawImage(a.villageHive,bx-51,by-97,102,102);
  else if(a.city_barrel)c.drawImage(a.city_barrel,bx-35,by-70,70,70);
  else oval(c,bx,by-32,26,32,'#83472a');
  if(!q.barrel){
    oval(c,bx,by-58,21,10,'#63645c');oval(c,bx-3,by-62,17,5,'#999a84');
  }
  if(focus==='barrel'||hive&&(focus==='honey'||focus==='apprentice'))glow(c,bx,by-36,t);
  c.save();c.shadowColor='#ffd748';c.shadowBlur=10;
  for(let i=0;i<8;i++){
    const u=q.barrel&&!hive?945:bx,v=q.barrel&&!hive?4880:by-35;
    dot(c,u+Math.sin(i*87+t)*25,v+Math.sin(i*7+t*.7)*16,2+Math.cos(i+t),'#fff4a8');
  }
  c.restore();
  const left=cx+(q.crate?41:0);
  if(q.crate&&a.robin)c.drawImage(a.robin,cx-31,cy-46,45,43);
  c.fillStyle='#542f1c';c.fillRect(left-32,cy-49,64,49);
  for(let i=0;i<3;i++){c.fillStyle=['#a66635','#b07944','#895430'][i];c.fillRect(left-29,cy-46+i*15,58,13);}
  c.strokeStyle='#55311f';c.lineWidth=6;c.beginPath();c.moveTo(left-26,cy-5);c.lineTo(left+26,cy-44);c.stroke();
  for(const dx of [-24,24])dot(c,left+dx,cy-40,2,'#ffd364');
  if(q.bonds[0]>=50){
    c.fillStyle='#583520';c.fillRect(800,4773,6,94);c.fillStyle='#164739';
    c.beginPath();c.moveTo(767,4778);c.lineTo(839,4778);c.lineTo(839,4833);c.lineTo(803,4850);c.lineTo(767,4833);c.closePath();c.fill();
    c.strokeStyle='#e2b562';c.lineWidth=3;c.stroke();
    if(a.robin)c.drawImage(a.robin,778,4783,50,48);
    const stars=q.bonds.filter(n=>n===100).length;
    for(let i=0;i<stars;i++)dot(c,773+i*7.5,4775,3,'#ffec89');
  }
  c.restore();
}
