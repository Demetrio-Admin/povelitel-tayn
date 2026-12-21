import './firstFlight.css';
import {getOrder,brewStatus} from './state.js';
import {freeBoard,freeSource} from './freeEconomy.js';

const agafya='job-story-agafya';
const step=(key,target,verb,line,action)=>({key,target,verb,line,action});
const gather=(id,verb,line)=>step(id,id,verb,line,{type:'GATHER',id});
const fire={type:'CAST',spell:'fire',target:'hearth'};
const lift={type:'CAST',spell:'telekinesis',target:'log'};

// Reconstruct the guidance from the real save. No tutorial counter, separate
// wallet, free materials, or timer that could get out of sync after a reload.
function next(s,now,atSpring){
  const inv=s.inventory, f=s.free;
  if(s.seal?.waxRead){
    const a=f?.adventure;
    if(!a||a.claimed||f.expansion?.scene||f.accepted.length||s.brewing)return;
    if(!a.started||!atSpring&&!a.fox)
      return step('spring','shrine','К Спящему роднику','Медная малиновка зовёт к воде. Слышишь? Подо льдом кто-то скулит.',a.started?null:{type:'SPRING_START'});
    if(a.stones.length<3)return step('stones','shrine','','Перетащи камни к таким же знакам у воды. На месте '+a.stones.length+' из 3.');
    if(a.flames.length<3)return step('flamepots','shrine','','Удерживай жаровню и отпусти в зелёной зоне. Горят '+a.flames.length+' из 3.');
    if(!a.fox)return step('wake','shrine','Пробудить родник','Лёд треснул! Коснись воды, чтобы выпустить зверька.',{type:'SPRING_AWAKEN'});
    if(!a.sensed)return step('fox','kapel','Позвать Капеля','Лисёнок узнал печать из письма. Коснись его, чтобы он взял след.');
    return step('cache','fox-cache','Открыть тайник','Капель нашёл тайник с гербом Гильдии. Что они спрятали у родника?',{type:'FOX_CACHE'});
  }
  const paths=s.history[0]?.id==='paths1';
  if(paths&&s.orders)return;
  if(f&&(!paths&&(s.harvested||s.planted||s.orders>1)||f.expansion?.scene||!f.chapter||
    f.accepted.some(id=>id!==agafya)||f.adventure?.started))return;
  if(s.stage==='cleanup')return step('lift','rubbish','Поднять доски','Птице нужен настой. Котёл треснул! Потяни доски вверх — под ними обруч для починки.',{type:'CLEAN',id:'rubbish'});
  if(s.stage==='repair'){
    if(!s.hearthRepaired&&!inv.wood)return gather('wood1','Взять дрова','Обруч нашёлся! Нагреем его в печи, чтобы он плотно сел на котёл. Дрова у крыльца.');
    if(!s.hearthRepaired)return step('fuel','hearth','Положить дрова','Печь холодная. Перенеси в неё дрова со двора.',{type:'REPAIR',target:'hearth'});
    if(!s.hearthLit)return step('flame','hearth','Зажечь огонь','Помнишь, как растаял лёд? Проведи пальцем по печи.',fire);
    return step('ring','cauldron','Надеть обруч','Теперь обруч горячий. Стяни им трещину на котле.',{type:'REPAIR',target:'cauldron'});
  }
  if(s.stage==='heal')return step('heal','goran','Вылечить крыло','Горан у крыльца. Капни настой на рану малиновки.',{type:'HEAL'});
  if(s.stage!=='first'&&!f)return;
  if(s.brewing){
    if(f&&(!f.accepted.includes(agafya)||s.brewing.product!=='potion'))return;
    const b=brewStatus(s,now);
    if(b.ready)return step('take','cauldron',f?'Забрать оба настоя':'Забрать настой',f?'Оба флакона готовы. У Агафьи совсем замёрзли руки.':'Настой засветился. Теперь крыло заживёт!',{type:'COLLECT',orderId:b.orderId});
    return step(b.tended?'simmer':'heat','cauldron','К котлу',b.canTend?'Нажми на шкалу, когда искра войдёт в золотую полоску. Настой сварится быстрее.':
      (b.tendHit?'Жар пойман! ':'Жар ускользнул, настой всё равно получится. ')+(f?'За оба флакона Агафья заплатит 40 монет. Пока настой варится, можно выйти во двор.':'В пару мерцают три искры.'));
  }
  if(!f){
    if(!inv.mushroom&&!s.logMoved)return step('log','log','Поднять бревно','Для настоя нужны гриб и лунная трава. Подними бревно, как доски в доме. Под ним гриб.',lift);
    if(!inv.mushroom)return gather('mushroom1','Взять гриб','Вот он! Гриб затягивает раны, а лунная трава снимает боль.');
    if(!inv.herb)return gather('herb1','Сорвать траву','Гриб у нас. Осталось найти серебристые листья лунной травы.');
    const item=getOrder(s).steps[s.brew.length];
    if(item)return step(item,'cauldron',item==='herb'?'Добавить траву':'Добавить гриб',item==='herb'?'Возвращаемся к котлу. Сначала опусти траву в горячую воду.':'Вода позеленела. Теперь раскроши гриб над котлом.',{type:'ADD',item});
    return step('brew','cauldron','Сварить настой','Трава и гриб уже в котле. Разбуди огонь под ним.',{type:'BREW'});
  }
  if(f.chapter.done.includes('agafya')){
    if(s.bed)return step('plant','bed','Посеять траву','Своя земля! Посей лунную траву. Через полторы минуты соберёшь сразу две.',{type:'PLANT'});
    if(s.coins<40)return;
    return step('garden','bed-site','Грядка за 40 монет','Агафья крепко держит чашку. «Смотри, ни капли мимо!» У тебя '+s.coins+' монет. Где посадим свою траву?',{type:'PLACE',valid:true,position:{x:1185,y:4714}});
  }
  const q=freeBoard(s).find(row=>row.id===agafya);
  if(!q||s.orders||q.stored||q.reserved)return;
  if(!q.accepted)return step('visit','gardener','Помочь Агафье','Малиновка летит! Горан дал 20 монет. Агафья зовёт вслед. «Руки от холода не слушаются. Сваришь два настоя за 40 монет?»',{type:'FREE_ACCEPT',orderId:agafya});
  if(q.ready)return step('deliver','gardener','Отдать настои','Отнеси оба флакона Агафье. За работу она отдаст 40 монет.',{type:'FREE_SELL',orderId:agafya,target:'gardener'});
  if(!q.missing.length)return step('batch','cauldron','Сварить два настоя','У тебя всё для двух флаконов. Котёл запомнил рецепт, теперь сваришь оба за раз.',{type:'FREE_BREW',kind:'P'});
  const item=q.missing[0], herb=item==='herb';
  const id=(herb?['herb4','herb3','herb2','herb1','herb5']:['mushroom3','mushroom2','mushroom4','mushroom1','mushroom5','mushroom6'])
    .find(id=>freeSource(s,id,now)?.ready&&(id!=='mushroom1'||s.logMoved));
  if(id)return gather(id,herb?'Сорвать траву':'Взять гриб','Два настоя для Агафьи. Трава '+Math.min(2,inv.herb)+'/2, грибы '+Math.min(2,inv.mushroom)+'/2. Можно собирать в любом порядке.');
}

export function createFlight({hud,world,read,dispatch,now,menu,leave}){
  let current,frame,plot=1185;
  const root=document.createElement('div');
  root.className='flight';root.hidden=true;hud.append(root);
  root.innerHTML=`<button class="ff-menu" aria-label="Меню">☰</button><button class="ff-exit">Свободная игра</button>
    <button class="ff-cast"><span></span></button>
    <section><p aria-live="polite"></p><div class="ff-extra"></div></section>`;
  const at=q=>root.querySelector(q);
  const marker=at('.ff-cast'),caption=at('p'),extra=at('.ff-extra'),box=at('section');
  at('.ff-menu').onclick=menu;at('.ff-exit').onclick=leave;
  function paint(){
    if(!current)return;
    const point=world()?.getTarget(current.target);
    const w=hud.clientWidth,h=hud.clientHeight;
    const close=point?.visible&&point.y>122&&point.y<h-box.offsetHeight-40&&point.x>15&&point.x<w-15;
    const half=marker.offsetWidth/2+6;
    const x=close?Math.min(w-half,Math.max(half,point.x)):w/2;
    marker.classList.toggle('ff-away',!close);
    marker.style.left=x+'px';marker.style.top=(close?point.y-40:108)+'px';
    marker.style.setProperty('--pin',close?(point.x-x)+'px':'0px');
    if(current.key==='heat'){
      const b=read().brewing;
      if(b)at('.ff-dial i').style.left=((now()-b.startedAt)%cycle/cycle*100)+'%';
    }
    frame=requestAnimationFrame(paint);
  }
  // A clue, never a gate. The kettle keeps running even if the player
  // ignores the constellation or leaves the page.
  let cycle,clue;
  function sparks(second){
    const sky=document.createElement('div');
    sky.className='ff-sparks';root.append(sky);
    let count=0;
    clue='Коснись искр от самой маленькой до самой большой.';
    const layout=second?[[78,65],[21,52],[53,20]]:[[22,70],[52,19],[78,60]];
    const stars=layout.map(([x,y],i)=>{
      const el=document.createElement('button');el.textContent='✦';
      el.setAttribute('aria-label',['Малая искра','Средняя искра','Большая искра'][i]);
      el.style.cssText='left:'+x+'%;top:'+y+'%;font-size:'+(23+17*i)+'px';
      sky.append(el);
      el.onclick=()=>{
        if(i!==count){
          clue='Сначала меньшая искра. Попробуй ещё раз.';
          stars[count].classList.add('ff-next');
        }else{
          el.disabled=true;count++;
          clue='Осталось искр — '+(3-count)+'. Коснись следующей по размеру.';
          if(count===3){
            clue=second?'«Ключ звенит у крыльца». Уголёк трогает пустой ошейник. Куда делся бубенчик?':'«Забрали дар. Печать осталась». Уголёк прижимает уши. «Это почерк главы Гильдии!»';
            sky.classList.add('ff-solved');
          }
        }
        caption.textContent=clue;
      };
      return el;
    });
  }
  function update(enabled,atSpring){
    const s=read(),q=enabled&&next(s,now(),atSpring);
    if(!q){
      if(current){at('.ff-sparks')?.remove();current=null;cancelAnimationFrame(frame);root.hidden=true;root.dataset.step='';hud.classList.remove('flying');}
      return false;
    }
    const changed=current?.key!==q.key;
    current=q;
    if(changed){
      root.hidden=false;hud.classList.add('flying');root.dataset.step=q.key;
      at('.ff-exit').hidden=!s.free;
      marker.firstChild.textContent=q.verb;
      marker.hidden=!q.verb||['heat','simmer'].includes(q.key);
      extra.replaceChildren();
      at('.ff-sparks')?.remove();clue='';
      if(q.key==='simmer')sparks(!!s.free);
      if(q.key==='garden'){
        for(const [x,name] of [[1050,'Слева'],[1185,'В центре'],[1320,'Справа']]){
          const btn=document.createElement('button');btn.textContent=name;btn.dataset.plot=x;
          btn.onclick=()=>{plot=x;for(const b of extra.children)b.setAttribute('aria-pressed',String(b===btn));};
          extra.append(btn);if(x===plot)btn.click();
        }
      }
      if(q.key==='heat'){
        const b=brewStatus(s,now());cycle=b.cycleMs;
        extra.innerHTML=`<button class="ff-dial" aria-label="Поймать жар"><span style="left:${100*b.zoneStart}%;width:${100*(b.zoneEnd-b.zoneStart)}%"></span><i></i></button>`;
        at('.ff-dial').onclick=()=>dispatch({type:'BREW_TEND',orderId:b.orderId,startedAt:b.startedAt},{silent:true});
      }
      if(q.key==='heat'||q.key==='simmer')extra.append(document.createElement('strong'));
      cancelAnimationFrame(frame);paint();
    }
    const line=clue?(s.brewing?.tendHit?'Жар пойман! ':'Настой варится. ')+clue:q.line;
    if(caption.textContent!==line)caption.textContent=line;
    const timer=at('strong');
    if(timer&&s.brewing)timer.textContent='До готовности '+Math.ceil((s.brewing.readyAt-now())/1000)+' с';
    return true;
  }
  function flash(q,p){
    if(!p?.visible||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const el=document.createElement('div');el.className='ff-flash';
    el.style.cssText=`left:${p.x}px;top:${p.y}px`;
    const bird=q.key==='heal',lift=q.key==='lift';
    if(bird||lift)el.innerHTML=`<img alt="" src="./assets/economy/world/${bird?'robin':'rubbish'}.webp">`;
    root.append(el);
    const animation=el.animate([{opacity:1,transform:'scale(.55)'},{opacity:1,offset:.4,transform:'translateY(-28px) scale(1.25)'},{opacity:0,transform:bird?'translate(92px,-225px) scale(.8)':'translateY(-92px) rotate(25deg) scale(1.5)'}],{duration:bird?1900:770});
    animation.onfinish=()=>el.remove();
  }
  function interact(id){
    const q=current;if(!q)return false;
    if(id===q.target){
      if(!q.action)return q.key!=='fox';
      const p=world().getTarget(id);
      if(q.key==='garden')q.action.position.x=plot;
      if(dispatch(q.action,{silent:q.key!=='plant'}))flash(q,p);
      return true;
    }
    const s=read();
    if(/^(herb|mushroom)\d+$/.test(id)&&!s.brewing&&(s.stage==='first'||q.action?.type==='GATHER'&&s.free)){
      dispatch({type:'GATHER',id});return true;
    }
    if(s.stage==='first'&&id==='log'){dispatch(lift);return true;}
    if(s.free)return false;
    world().reactCat();box.animate([{opacity:.55},{opacity:1}],340);return true;
  }
  marker.onclick=()=>{if(current&&performance.now()>suppressUntil)world().interact(current.target);};
  let drag,suppressUntil=0;
  marker.onpointerdown=e=>{
    if(!['lift','log','flame'].includes(current?.key))return;
    marker.setPointerCapture(e.pointerId);drag={id:e.pointerId,y:e.clientY,key:current.key};
  };
  marker.onpointermove=e=>{
    if(e.pointerId===drag?.id)marker.style.translate='0 '+Math.min(0,Math.max(-55,e.clientY-drag.y))+'px';
  };
  marker.onpointercancel=()=>{drag=null;marker.style.translate='';};
  marker.onpointerup=e=>{
    if(e.pointerId!==drag?.id)return;
    const raised=drag.key===current?.key&&e.clientY<drag.y-12;marker.onpointercancel();
    if(raised){
      suppressUntil=performance.now()+240;
      world().interact(current.target);
    }
  };
  return {update,interact,active:()=>!!current};
}
