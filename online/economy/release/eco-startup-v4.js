/* Visual boot companion for the published economy game. It does not own saves,
   authentication, the game loop, or asset readiness. */
(() => {
  // Read before the main module loads so the splash uses the same setting.
  try {
    const mode=localStorage.getItem('koldovstvo.economy.motion');
    document.documentElement.dataset.motion=mode==='off'||(mode==='auto'&&
      window.matchMedia('(prefers-reduced-motion:reduce)').matches)?'off':'on';
  } catch {}
  const view=document.getElementById('eco-startup');
  const app=document.getElementById('eco-app');
  const intro=document.getElementById('eco-intro');
  const world=document.getElementById('eco-world');
  const hud=document.getElementById('eco-hud');
  const journey=new URLSearchParams(location.search).get('journey');
  if(!view||!app||!intro||!world||!hud||!(journey===null||journey==='trial7')){if(view)view.hidden=true;return;}

  const LOAD_LIMIT=20000, ART_HOLD=420, MAX_READY_WAIT=900;
  const frame=view.querySelector('.eco-startup-frame');
  const art=view.querySelector('.eco-startup-art');
  const status=view.querySelector('[data-startup-status]');
  const progress=view.querySelector('[data-startup-progress]');
  const percent=view.querySelector('[data-startup-percent]');
  const issue=view.querySelector('[data-startup-error]');
  const retry=issue.querySelector('button');
  const mainScript=document.querySelector('script[type="module"][src^="./assets/economy-"]');

  // The hero picker/film is interactive without a map. A save is playable
  // only when the game both mounts its canvas and publishes the world HUD.
  const entranceReady=()=>!intro.hidden&&!!intro.firstElementChild;
  const gameReady=()=>intro.hidden&&!hud.hidden&&!!world.querySelector('canvas');
  const ready=()=>entranceReady()||gameReady();

  const inertBefore=app.inert;
  let initTimer,finishTimer,readyAt=null,artAt=null,finished=false;
  app.inert=true;
  view.hidden=false;

  function setProgress(value, stage){
    progress.value=value;
    percent.textContent=value+'%';
    progress.setAttribute('aria-valuetext',value+'%, '+stage);
  }

  function done(){
    if(finished)return;
    const returnFocus=document.activeElement===retry;
    finished=true;
    clearTimeout(initTimer);clearTimeout(finishTimer);observer.disconnect();
    window.removeEventListener('error',handleError,true);
    setProgress(100,'игра готова');
    view.dataset.phase='ready';app.inert=inertBefore;
    if(document.documentElement.dataset.motion==='off') view.hidden=true;
    else {
      const hide=()=>{view.hidden=true;};
      view.addEventListener('transitionend',hide,{once:true});
      setTimeout(hide,200);
    }
    if(returnFocus)(intro.querySelector('[data-action="start-story"]')||world.querySelector('canvas'))?.focus({preventScroll:true});
  }

  function settle(){
    if(finished)return;
    const now=performance.now();
    if(readyAt===null){readyAt=now;setProgress(100,'игра готова');clearTimeout(initTimer);}
    clearTimeout(finishTimer);
    const deadline=Math.min(readyAt+MAX_READY_WAIT,artAt===null?Infinity:artAt+ART_HOLD);
    if(now>=deadline){done();return;}
    finishTimer=setTimeout(settle,Math.ceil(deadline-now));
  }
  function showError(text){
    if(finished||view.dataset.phase==='error')return;
    if(ready()){settle();return;}
    clearTimeout(initTimer);
    view.dataset.phase='error';
    status.textContent='Не удалось открыть «Колдовство»';
    frame.removeAttribute('data-art');
    art.hidden=true;
    progress.hidden=true;
    issue.hidden=false;
    issue.querySelector('p').textContent=text;
    retry.focus({preventScroll:true});
  }
  function handleError(event){
    if(event.target===mainScript)showError('Не загрузились файлы игры. Обнови страницу: сохранение останется на месте.');
  }
  function update(){
    if(ready()){settle();return;}
    if(view.dataset.phase==='error')return;
    if(!world.children.length&&/Не удалось загрузить карту/.test(world.textContent||'')){
      showError('Не удалось открыть карту. Обнови страницу, чтобы снова открыть своё сохранение.');
      return;
    }
    // Percentages count completed startup milestones, not downloaded bytes.
    // First: game module initialized. Second: first interactive screen ready.
    if(app.dataset.journey==='trial7'&&view.dataset.phase==='boot'){
      view.dataset.phase='world';
      setProgress(50,'игра запущена, открывается мир');
    }
  }

  const observer=new MutationObserver(update);
  observer.observe(app,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','data-journey']});
  retry.addEventListener('click',()=>location.reload());
  window.addEventListener('error',handleError,true);
  initTimer=setTimeout(()=>showError('Загрузка занимает слишком долго. Попробуй снова: сохранение не сбросится.'),LOAD_LIMIT);
  const revealArt=()=>{
    if(!finished&&view.dataset.phase!=='error'){
      art.hidden=false;frame.dataset.art='ready';artAt=performance.now();
      if(readyAt!==null)settle();
    }
  };
  if(art.complete&&art.naturalWidth)revealArt();
  else {
    art.addEventListener('load',revealArt,{once:true});
    art.addEventListener('error',()=>{
      artAt=performance.now()-ART_HOLD;
      if(readyAt!==null)settle();
    },{once:true});
  }
  update();
})();
