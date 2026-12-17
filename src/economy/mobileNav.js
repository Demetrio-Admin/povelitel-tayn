import './mobileNav.css';

const UI='./assets/v2/ui/';
const ITEMS=Object.freeze([
  ['world','Мир',UI+'ui_icon_map.webp','nav-world'],
  ['bag','Сумка','./assets/ui/craft-bag.webp','bag'],
  ['journal','Журнал',UI+'ui_icon_grimoire.webp','book'],
  ['community','Общение','./assets/sprites/icon_chat.webp','nav-community'],
  ['more','Ещё',null,'menu'],
]);
export const dockMarkup=(current='world',defer=false)=>`<nav class="coven-dock" aria-label="Основные разделы">${ITEMS.map(([id,label,art,action])=>
  `<button type="button" data-action="${action}" data-destination="${id}"${current===id?' aria-current="page"':''}>
    ${art?`<img ${defer?'data-hud-icon':'src'}="${art}" width="32" height="32" alt="" decoding="async">`:'<i class="coven-more-dot" aria-hidden="true">•••</i>'}
    <span>${label}</span>${id==='community'?'<small data-unread-badge hidden aria-hidden="true"></small>':''}
  </button>`).join('')}</nav>`;

export const bankPill=(sapphires)=>`<button class="coven-bank-pill" type="button" data-action="nav-bank" aria-label="Банк · ${sapphires} сапфиров">
  <img src="./assets/sprites/icon_sapphire.webp" width="21" height="21" alt=""><b data-sapphire-balance>${sapphires}</b><span aria-hidden="true">+</span>
</button>`;

export const moreCard=(action,label,icon,copy='')=>`<button type="button" class="coven-more-card" data-action="${action}">
  <img src="${UI+icon}.webp" width="44" height="44" decoding="async" alt=""><span><strong>${label}</strong>${copy?`<small>${copy}</small>`:''}</span><b aria-hidden="true">›</b>
</button>`;

export const COMM_TABS=Object.freeze([['chat','Чат'],['mail','Почта']]);
export const communityTabs=(current)=>`<nav class="social-nav online-social-nav" aria-label="Общение">${COMM_TABS.map(([id,label])=>
  `<button class="secondary" type="button" data-action="social-${id}"${current===id?' aria-current="page"':''}>${label}
    ${id==='mail'?'<small data-unread-badge hidden aria-hidden="true"></small>':''}</button>`).join('')}</nav>`;

export function drawOnlineBadges(root,unread,balance,daily=false){
  const count=Number.isSafeInteger(unread)?Math.max(0,unread):0;
  const display=count>99?'99+':String(count);
  const unreadLabel=count?' · непрочитанных: '+count:'';
  for(const badge of root.querySelectorAll('[data-unread-badge]')){
    badge.hidden=!count;
    if(badge.textContent!==display)badge.textContent=display;
    const btn=badge.closest('button');
    const label=(btn.dataset.action==='social-mail'?'Почта':'Общение')+unreadLabel;
    if(btn.getAttribute('aria-label')!==label)btn.setAttribute('aria-label',label);
  }
  for(const b of root.querySelectorAll('[data-sapphire-balance]')){
    if(b.textContent!==String(balance))b.textContent=String(balance);
    const title='Банк · '+balance+' сапфиров';
    const button=b.closest('button');
    if(button.getAttribute('aria-label')!==title)button.setAttribute('aria-label',title);
  }
  root.querySelectorAll('.coven-dock [data-destination="more"]').forEach(b=>b.classList.toggle('has-daily',daily));
}

// Safari's on-screen keyboard often resizes only the visual viewport.
// Refit only the online sheets and only while a text editor has focus.
export function fitOnlineKeyboard(app,modal){
  const view=window.visualViewport;
  if(!view)return;
  let frame=0;
  const update=()=>{
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(()=>{
      const e=document.activeElement;
      const editing=!modal.hidden&&modal.contains(e)&&e.matches('input:not([type="checkbox"]):not([type="range"]),textarea')&&!!modal.querySelector('.online-section');
      const room=Math.min(app.clientHeight,view.height);
      const shouldFit=editing&&app.clientHeight-room>80&&Math.abs(view.scale-1)<.01;
      if(shouldFit)app.style.setProperty('--online-keyboard-height',Math.max(140,room)+'px');
      else app.style.removeProperty('--online-keyboard-height');
    });
  };
  view.addEventListener('resize',update);
  modal.addEventListener('focusin',update);
  modal.addEventListener('focusout',update);
  new MutationObserver(update).observe(modal,{attributes:true,attributeFilter:['hidden']});
}
