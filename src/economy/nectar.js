import {nectarPath,production} from './dominion.js';

// The trail is a local gesture. Only a complete, validated flight enters
// the ledger. Waiting for the existing timer is always another solution.
export function createNectar(root,read,finish,sound){
  const field=document.createElement('div');
  field.className='nectar';field.hidden=true;root.append(field);
  const bee=document.createElement('span');bee.className='nectar-bee';bee.setAttribute('aria-hidden','true');
  let done='',path='',stage='',pointer=null,previous=-1;
  const flowers=[0,1,2].map((id)=>{
    const flower=document.createElement('button');
    flower.type='button';flower.dataset.flower=id;
    flower.innerHTML='<img alt="" src="./assets/economy/expansion/moonflower-bloom.webp">';
    flower.onclick=e=>{if(!e.detail)visit(id);};
    field.append(flower);return flower;
  });
  field.append(bee);
  function paint(){
    const target=Number(path[done.length]);
    flowers.forEach((f,i)=>{
      f.classList.toggle('nectar-next',i===target);
      f.classList.toggle('nectar-lit',done.includes(String(i)));
      f.setAttribute('aria-label',['Левый','Средний','Правый'][i]+' цветок'+(i===target?' · веди сюда':''));
    });
    bee.dataset.at=done.at(-1)??'home';
  }
  function visit(i){
    if(field.hidden||!path||i===previous)return;
    previous=i;
    if(path[done.length]!==String(i)){
      flowers[Number(path[done.length])].animate([{opacity:.4},{opacity:1}],330);
      return;
    }
    done+=i;paint();sound?.play('water');
    if(done.length===path.length){
      if(!finish(done)){done='';paint();}
    }
  }
  field.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    sound?.unlock();pointer=e.pointerId;previous=-1;
    field.setPointerCapture(pointer);
    const f=e.target.closest('button');
    if(f)visit(+f.dataset.flower);
  };
  field.onpointermove=e=>{
    if(e.pointerId!==pointer)return;
    for(const [i,f] of flowers.entries()){
      const r=f.getBoundingClientRect();
      if(Math.hypot(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2)<r.width*.55)visit(i);
    }
  };
  field.onlostpointercapture=()=>{pointer=null;previous=-1;};
  field.onkeydown=()=>{previous=-1;};
  return {
    active:()=>!field.hidden,
    progress:()=>done.length+' из '+path.length,
    update(next){
      const s=read(),lesson=next==='lesson';
      const visible=(lesson||next==='honey')&&production(s,0).pending>0&&
        !(lesson?s.seal.lesson:s.seal.firstFlight);
      if(!visible){field.hidden=true;stage='';return;}
      if(stage!==next){
        stage=next;path=nectarPath(s);done='';previous=-1;
        field.hidden=false;paint();
      }
    }
  };
}
