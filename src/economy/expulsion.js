/**
 * A sequence of living illustrations, following next/dom/story/coldOpen.js:
 * a slow drift towards the focal point, light and fog, one line at a time.
 * This module owns only presentation. Starting over or replaying never writes
 * into the event journal; main.js alone decides whether to dispatch INTRO.
 */
import './expulsion.css';

function story(hero, trial6) {
  const boy = hero === 'warlock';
  return [
    {
      picture:'guild-exile', alt:'Мастер держит печать перед всей гильдией.',
      voice:'Мастер гильдии', line:trial6
        ? `«Встань, пусть все тебя видят. Ты ${boy?'нарушил':'нарушила'} запрет Гильдии. Кому достался последний флакон?»`
        : `«Это правда, что за зелье ты не ${boy ? 'взял' : 'взяла'} ни монеты?»`,
      focus:'55% 27%', light:[71,25], tint:'#ffc575', duration:trial6 ? 6800 : 5200,
    },
    {
      picture:boy ? 'mercy-warlock' : 'mercy-witch', alt:'В ту ночь у постели больного мальчика засиял флакон с настоем.',
      voice:boy ? 'Колдун' : 'Ведьма', line:trial6
        ? '«Мальчику у ворот. Он бы до утра не дожил. Его мать всю ночь стучала. Вы ведь тоже слышали».'
        : `«У мальчика был жар. Я не ${boy ? 'мог' : 'могла'} ждать, пока его мать соберёт деньги».`,
      focus:'64% 42%', light:[57,45], tint:'#ff985f', duration:6200,
    },
    {
      picture:'guild-entry', alt:'Створки гильдии захлопнулись.',
      voice:'Мастер гильдии', line:trial6
        ? `«Кто за ${boy?'него':'неё'} поручится? Никто? Тогда сдай печать. Ты больше не маг Гильдии».`
        : '«Печать останется здесь. Тебе в гильдии больше нет места».',
      after:trial6 ? 'Даже друзья отвели глаза.' : '',
      focus:'50% 30%', tint:'#a2beff', duration:trial6 ? 7300 : 5300,
    },
    {
      picture:'moonlit-porch', alt:'Уголёк ждёт на крыльце старой хибары.',
      voice:'Уголёк', line:trial6
        ? '«Эй, у порога! Тут сухо. А если зажжёшь печку, будет ещё и тепло. Я Уголёк. Заходи, я подвинусь».'
        : '«Печать они забрали, а магия при тебе. Заходи! Я тут… немножко намусорил».',
      focus:'59% 46%', light:[76,38], tint:'#bacdff', duration:8800,
    },
  ];
}

function effects({light, tint}) {
  const particles = [];
  for (let i=0; i<5; i++) {
    particles.push(`<i class="eco-fog" style="top:${14 + (i*37)%70}%;left:${-24 + (i*51)%83}%;animation-delay:-${i * 1.3}s"></i>`);
  }
  for (let i=0; i<16; i++) {
    particles.push(`<i class="eco-mote" style="left:${4 + (i*67)%91}%;animation-delay:-${i * .71}s;animation-duration:${6 + i%5}s"></i>`);
  }
  if (light) particles.push(`<i class="eco-candle" style="left:${light[0]}%;top:${light[1]}%"></i>`);
  return `<div aria-hidden="true" class="eco-mist" style="--tint:${tint}">${particles.join('')}</div>`;
}

export function playExpulsion(host, hero, replay, finish, trial6 = false, deferLater = false) {
  const pages = story(hero, trial6);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const last = pages.length - 1;
  host.innerHTML = `
    <div id="eco-exile-animation" data-hero="${hero}" data-reduced="${still}">
      ${pages.map((page,i)=>`
        <div class="eco-dream" data-art="${page.picture}" style="--focus:${page.focus};--dur:${page.duration}ms">
          <img alt="${page.alt}" ${deferLater&&i?"data-src":"src"}="./assets/economy/ui/${page.picture}.webp">
          ${effects(page)}
        </div>`).join('')}
    </div>
    <div id="eco-cutscene-card" aria-live="polite" aria-atomic="true"></div>
    <button type="button" class="eco-advance" data-action="cutscene-next"><span></span></button>
    <button type="button" class="eco-skip" data-action="skip-cutscene">Пропустить</button>`;

  const frames = [...host.querySelectorAll('.eco-dream')];
  const caption = host.querySelector('#eco-cutscene-card');
  const advance = host.querySelector('.eco-advance');
  const skip = host.querySelector('.eco-skip');
  let step = -1, timer, warmTimer, due, remaining, cancelled = false;
  function showImage(index) {
    const picture=frames[index]?.querySelector('img');
    if(picture?.dataset.src){
      picture.src=picture.dataset.src;
      delete picture.dataset.src;
    }
    return picture;
  }
  function warmNext(){
    clearTimeout(warmTimer);
    if(deferLater&&!cancelled&&!document.hidden&&step<last)
      warmTimer=setTimeout(()=>showImage(step+1),1500);
  }
  function resume() {
    if (cancelled || still || document.hidden || !remaining || timer) return;
    due = performance.now() + remaining;
    timer = setTimeout(()=>show(step + 1), remaining);
  }
  function visibility() {
    if (document.hidden) {
      clearTimeout(warmTimer);
      if(timer){
        clearTimeout(timer);
        timer = null;
        remaining = Math.max(1, due - performance.now());
      }
    } else {
      resume();warmNext();
    }
  }
  function show(index) {
    if (cancelled) return;
    clearTimeout(timer);clearTimeout(warmTimer);
    timer = null;
    remaining = 0;
    step = index;
    const page = pages[index];
    const end = index === last;
    frames.forEach((frame, i)=>{
      frame.classList.toggle('is-current',i===index);
      frame.setAttribute('aria-hidden',String(i!==index));
    });
    caption.dataset.step = String(index);
    caption.innerHTML = `<div class="eco-voice"><p>${page.line}</p><span>${page.voice}</span>
      ${page.after ? '<span class="eco-after">'+page.after+'</span>' : ''}</div>
      ${end ? '<div class="eco-chapter"><strong>Колдовство</strong><span>Глава I · '+(trial6?'Из пепла':'Печать власти')+'</span></div>' : ''}`;
    advance.querySelector('span').textContent = end ? (replay ? 'Вернуться в игру' : 'Войти в хибару') : 'Коснись, чтобы продолжить';
    advance.classList.toggle('is-last',end);
    skip.hidden = end;
    // Do not advance while the art is downloading. A failed image still
    // leaves legible dialogue, a working next tap and the skip control.
    const picture = showImage(index);
    const ready = ()=>{
      if (cancelled || step!==index) return;
      if (!picture.naturalWidth) picture.hidden = true;
      if (!end) { remaining = page.duration; resume(); warmNext(); }
    };
    if (picture.complete) ready();
    else {
      picture.addEventListener('load',ready,{once:true});
      picture.addEventListener('error',ready,{once:true});
    }
  }
  document.addEventListener('visibilitychange',visibility);
  show(0);
  advance.focus({preventScroll:true});
  return {
    next() {
      if (cancelled) return;
      if (step === last) finish();
      else show(step+1);
    },
    cancel() {
      cancelled = true;
      clearTimeout(timer);clearTimeout(warmTimer);
      document.removeEventListener('visibilitychange',visibility);
    },
  };
}
