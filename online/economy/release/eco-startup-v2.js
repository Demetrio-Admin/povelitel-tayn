/* Visual boot companion for the published economy game. It does not own saves,
   authentication, the game loop, or asset readiness. */
(() => {
  const view=document.getElementById('eco-startup');
  const app=document.getElementById('eco-app');
  const intro=document.getElementById('eco-intro');
  const world=document.getElementById('eco-world');
  const hud=document.getElementById('eco-hud');
  const journey=new URLSearchParams(location.search).get('journey');
  if(!view||!app||!intro||!world||!hud||!(journey===null||journey==='trial7'))return;

  const ART_DELAY=160, LOAD_LIMIT=20000;
  const frame=view.querySelector('.eco-startup-frame');
  const art=view.querySelector('.eco-startup-art');
  const status=view.querySelector('[data-startup-status]');
  const progress=view.querySelector('[data-startup-progress]');
  const percent=view.querySelector('[data-startup-percent]');
  const issue=view.querySelector('[data-startup-error]');
  const retry=issue.querySelector('button');
  const mainScript=document.querySelector('script[type="module"][src^="./assets/economy-"]');

  function beginDesktopBackdrop() {
    if(view.dataset.wallpaper!=='enabled')return;
    const wide=window.matchMedia('(min-width:900px) and (orientation:landscape)');
    let queued=false;
    const schedule=()=>{
      if(!wide.matches||queued||document.documentElement.dataset.ecoWallpaper==='ready')return;
      queued=true;
      requestAnimationFrame(()=>{
        const apply=()=>{
          queued=false;
          if(wide.matches)document.documentElement.dataset.ecoWallpaper='ready';
        };
        if(typeof window.requestIdleCallback==='function')window.requestIdleCallback(apply,{timeout:1500});
        else setTimeout(apply,180);
      });
    };
    if(wide.addEventListener)wide.addEventListener('change',schedule);
    else wide.addListener(schedule);
    schedule();
  }

  // The hero picker/film is interactive without a map. A save is playable
  // only when the game both mounts its canvas and publishes the world HUD.
  const entranceReady=()=>!intro.hidden&&!!intro.firstElementChild;
  const gameReady=()=>intro.hidden&&!hud.hidden&&!!world.querySelector('canvas');
  const ready=()=>entranceReady()||gameReady();
  if(ready()){view.dataset.phase='ready';beginDesktopBackdrop();return;}

  const inertBefore=app.inert;
  let initTimer,artTimer,finished=false;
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
    clearTimeout(initTimer);clearTimeout(artTimer);observer.disconnect();
    window.removeEventListener('error',handleError,true);
    setProgress(100,'игра готова');
    view.dataset.phase='ready';view.hidden=true;app.inert=inertBefore;
    if(returnFocus)(intro.querySelector('[data-action="start-story"]')||world.querySelector('canvas'))?.focus({preventScroll:true});
    beginDesktopBackdrop();
  }

  function showError(text){
    if(finished||view.dataset.phase==='error')return;
    if(ready()){done();return;}
    clearTimeout(initTimer);clearTimeout(artTimer);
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
    if(ready()){done();return;}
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
  artTimer=setTimeout(()=>{
    // This request is decoration only, and is never needed on a fast start.
    if(finished||view.dataset.phase==='error'||navigator.connection?.saveData)return;
    art.addEventListener('load',()=>{
      if(!finished&&view.dataset.phase!=='error'){art.hidden=false;frame.dataset.art='ready';}
    },{once:true});
    art.src='./assets/economy/ui/ugolyok-startup.webp';
  },ART_DELAY);
  update();
})();
