import './thaw.css';

// Nothing is credited before SELECT. A refresh here only restarts the rescue.
export function thaw(root,{heroFile,account,classic,begin,sound}){
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  root.className='intro-screen thaw';root.hidden=false;
  root.innerHTML=`<div class="thaw-hut"></div><div class="thaw-snow"></div>
    <div class="thaw-head"><h1>Колдовство</h1><p>Печать власти</p></div>
    <button class="thaw-ice" aria-label="Растопить лёд вокруг малиновки">
      <img draggable="false" alt="" src="./assets/economy/world/robin-hurt.webp">
      <canvas width="580" height="520"></canvas><i></i>
    </button>
    <div class="thaw-line" aria-live="polite">
      <b>Она замерзает!</b><span>Проведи пальцем по льду</span>
      <div class="thaw-meter"><i></i></div>
    </div>
    <div class="thaw-links"><button class="thaw-history">Предыстория</button>${account?'<button data-action="story-profile">Уже играли? Войти</button>':''}</div>`;
  const ice=root.querySelector('.thaw-ice'), canvas=ice.querySelector('canvas'),c=canvas.getContext('2d');
  const bar=root.querySelector('.thaw-meter i'),sentence=root.querySelector('.thaw-line');
  let saved=false,active,last,heat=0;
  root.querySelector('.thaw-history').onclick=classic;
  const snow=root.querySelector('.thaw-snow');
  for(let i=0;i<38;i++){
    const f=document.createElement('i');
    f.style.cssText=`left:${(i*57)%101}%;animation-delay:-${i%9+.77}s;animation-duration:${5+i%6}s;opacity:${.36+i%5*.1};width:${2+i%4}px`;
    snow.append(f);
  }
  // An ice crust with adjoining facets. Erasing along the stroke reveals
  // the actual bird underneath, independently of the direction of the swipe.
  const path=[[22,372],[56,245],[137,119],[268,47],[406,32],[532,121],[564,258],[521,401],[414,475],[205,484],[73,444]];
  const core=[304,273];
  function polygon(vertices,fill,stroke,width=2){
    c.beginPath();for(const [x,y] of vertices)c.lineTo(x,y);
    c.closePath();c.fillStyle=fill;c.fill();c.strokeStyle=stroke;c.lineWidth=width;c.stroke();
  }
  const g=c.createRadialGradient(320,238,88,308,249,282);
  g.addColorStop(0,'#52b9ee26');g.addColorStop(.68,'#64cdf5a1');g.addColorStop(1,'#e2ffffe8');
  polygon(path,g,'#ccffff',6);
  path.forEach(([x,y],i)=>{
    const a=path[(i+1)%path.length],p=[(x+a[0]+core[0]*.45)/2.45,(y+a[1]+core[1]*.45)/2.45];
    polygon([[x,y],a,p],i%2?'#e7ffff8e':'#559debd1','#e1ffff90');
    polygon([[x,y],p,[core[0]+(x-290)*.53,core[1]+(y-240)*.42]],i%2?'#bcffff4c':'#2c81c448','#dbffff91');
    const end=[x+(core[0]-x)*.43,y+(core[1]-y)*.43];
    polygon([[x,y],[end[0],end[1]],[(x+end[0])/2+7,(y+end[1])/2]],'#f5ffffa6','#efffff8a',1);
  });
  for(let i=0;i<38;i++){
    const a=i*1.72,x=295+Math.cos(a)*(170+i%9*8),y=258+Math.sin(a)*(128+i%5*14),r=3+i%6;
    polygon([[x-r,y],[x-1,y-1],[x,y-r*1.8],[x+2,y-1],[x+r,y],[x+1,y+1],[x,y+r*1.8],[x-1,y+1]],'#ffffffce','#b7fdff85',1);
  }
  function rescue(){
    saved=true;root.classList.add('thaw-saved');
    ice.disabled=true;
    sound?.play('upgrade');
    ice.querySelector('img').src='./assets/economy/world/robin.webp';
    sentence.innerHTML=`<b>Лёд растаял. Крыло ранено.</b>
      <span>Уголёк шепчет: «Гильдия забрала твой дар… Тогда кто зажёг этот огонь?»</span>
      <div class="thaw-heroes" role="group" aria-label="Выбери героя">${['witch','warlock'].map(id=>`<button data-ember="${id}"><img alt="" src="${heroFile(id)}">${id==='witch'?'Ведьма':'Колдун'}</button>`).join('')}</div>
      <small>Выбери героя, чтобы войти в дом</small>`;
    for(const button of sentence.querySelectorAll('button')){
      button.onclick=()=>{
        for(const b of sentence.querySelectorAll('button'))b.disabled=true;
        sentence.innerHTML='<b>Входим в дом…</b><span>Птице нужен целебный настой.</span>';
        begin(button.dataset.ember);
      };
    }
  }
  function warm(x,y,amount){
    if(saved)return;
    const brush=c.createRadialGradient(x,y,21,x,y,98);
    brush.addColorStop(0,'#000');brush.addColorStop(1,'#0000');
    c.save();c.globalCompositeOperation='destination-out';c.fillStyle=brush;
    c.fillRect(x-100,y-100,200,200);c.restore();
    heat=Math.min(1,heat+amount);
    root.style.setProperty('--warm',heat);
    bar.style.width=100*heat+'%';
    if(!reduced){
      const flame=ice.querySelector('i');flame.style.left=x/5.8+'%';flame.style.top=y/5.2+'%';
    }
    if(heat>=.999)rescue();
  }
  function rub(e){
    if(saved||active!==e.pointerId)return;
    const r=ice.getBoundingClientRect(),x=(e.clientX-r.left)*580/r.width,y=(e.clientY-r.top)*520/r.height;
    if(x<0||x>580||y<0||y>520){last=null;return;}
    const len=last?Math.hypot(x-last.x,y-last.y):0,n=Math.max(1,Math.ceil(len/24));
    for(let i=1;i<=n;i++)warm(last?last.x+(x-last.x)*i/n:x,last?last.y+(y-last.y)*i/n:y,len/(n*434));
    last={x,y};
  }
  ice.onpointerdown=e=>{
    if(saved||!e.isPrimary||e.button!==0)return;
    sound?.unlock();sound?.play('cast');
    active=e.pointerId;ice.setPointerCapture(active);last=null;rub(e);
    if(last)warm(last.x,last.y,1/3);
  };
  ice.onpointermove=rub;
  ice.onlostpointercapture=()=>{last=null;active=null;};
  ice.onclick=e=>{if(!e.detail&&!saved){sound?.unlock();warm(293,260,1);}};
}
