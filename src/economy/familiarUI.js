import './familiarUI.css';
import { familiarStatus, WATER_ITEM } from './familiarProgress.js';
import { expansionFamiliars } from './expansionProgress.js';

const SPRITES = './assets/sprites/';
const SPRING = './assets/economy/world/spring/';
export const WATER_LILY_ART = './assets/v2/icons/icon_res_night_bloom.webp';
const FOX = SPRING + 'fox-sit.webp';
const COIN = SPRITES + 'icon_coin.webp';
const branchArt = {
  sense: SPRITES + 'icon_astral_lens.webp',
  water: WATER_LILY_ART,
  garden: SPRITES + 'icon_moon_herb.webp',
};
const plainMaterial = { herb: 'лунной травы', mushroom: 'лесной гриб' };
const roman = ['', 'I', 'II', 'III', 'IV', 'V'];
const secondary = {secondary:true};
const num = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f');
const pic = (src,alt='') => `<img src="${src}" alt="${alt}" draggable="false">`;

export function familiarHUD(s, now) {
  if (!s.free?.adventure?.claimed) return '';
  const f = familiarStatus(s,now);
  const canImprove = Object.values(f.branches).some(b=>b.next?.available);
  const canChooseII = Object.values(f.branches).some(b=>b.level===1);
  const detail = canImprove ? 'Можно усилить'
    : f.cache2.sensed && !f.cache2.claimed ? 'Тайник найден'
    : !canChooseII ? 'Открытые умения'
    : f.xp < 15 ? 'Связь · '+f.xp+'/15'
    : s.coins < 50 ? 'На умение · '+s.coins+'/50'
    : 'Подготовь ресурсы';
  return `<button class="spring-control familiar-chip${canImprove?' is-upgrade':''}" type="button" data-action="familiar" aria-label="Капель · ${detail}">
    ${pic(FOX)}<span><strong>Капель · ${f.rankLabel}</strong><small>${detail}</small></span></button>`;
}

const gardenText = (g,clock) => g.available
  ? 'До урожая '+clock(g.remainingMs)+'; роса снимет около '+Math.ceil(g.savedMs/1000)+' с.'
  : g.reason;

export function gardenBlessing(s, now, clock, btn) {
  if (!s.free?.adventure?.claimed) return '';
  const f = familiarStatus(s,now);
  if (s.free?.expansion && expansionFamiliars(s).active!=='kapel') return '';
  if (f.branches.garden.level < 2) return '';
  return `<div class="familiar-ability familiar-garden">${pic(FOX)}<div>
      <strong>Садовая роса</strong><small data-fox-garden-reason>${gardenText(f.garden,clock)}</small>
    </div>${btn('Попросить росу','fox-bless',{disabled:!f.garden.available})}</div>`;
}

export function createFamiliarUI({read,now,clock,sheet,btn,actions,close,dispatch,walk,focus,toast,itemImg,showGarden,findRare,collection,getActive}) {
  const active=()=>!read().free?.expansion || getActive?.()==='kapel';
  const view = () => familiarStatus(read(),now());
  const canOpen = () => read().free?.adventure?.claimed === true;
  const say = words => words ? `<p class="familiar-result" role="status">${words}</p>` : '';
  const heading = label => `<h3 class="familiar-heading">${label}</h3>`;

  function bonding(f,s) {
    const ceiling=f.branches.sense.tiers[4].xp;
    const goal=f.nextXP??ceiling;
    return `<section class="familiar-banner">
      ${pic(FOX,'Капель')}
      <div class="familiar-bond">
        <small>Связь с фамильяром</small>
        <strong>Ступень ${f.rankLabel}</strong>
        <progress value="${Math.min(f.xp,goal)}" max="${goal}" aria-label="Опыт связи до следующей ступени"></progress>
        <small class="familiar-amount">${num(f.xp)} / ${num(goal)} опыта связи</small>
      </div>
      <span class="familiar-wallet" aria-label="${num(s.coins)} монет">${pic(COIN)} ${num(s.coins)}</span>
    </section>`;
  }

  function cost(s,offer) {
    const material = ([id, count]) => {
      const have = s.inventory[id] ?? 0;
      const label = count===1 ? 'лесной гриб' : plainMaterial[id];
      return `<span class="${have<count?'is-missing':''}" aria-label="${have} из ${count}, ${label}">${itemImg(id)} ${count} ${label}</span>`;
    };
    return `<div class="familiar-cost" aria-label="Цена улучшения">
      <span class="${s.coins<offer.price?'is-missing':''}">${pic(COIN)} ${num(offer.price)} монет</span>
      ${Object.entries(offer.materials).map(material).join('')}
      </div>`;
  }

  function ability(s,f,id) {
    if (!active())return '';
    if (s.free?.expansion?.scene)return '';
    if (id==='sense') {
      const q = f.cache2;
      if (q.claimed) return `<p class="familiar-ability-note">Тайник у старой ели открыт. Капель теперь может найти готовые к сбору редкости.</p>`+btn('Искать магические следы','fox-rare');
      return btn(q.sensed?'К тайнику у старой ели':'Применить Чутьё II',
        q.sensed?'fox-find-cache2':'fox-sense2', {disabled:!q.sensed&&!q.canSense});
    }
    if (id==='water') return btn(f.water.ready?'К Тихому омуту':'К испытанию у Тихого омута','fox-water');
    if (id==='garden'){
      return gardenBlessing(s,now(),clock,btn) + (!s.bed?btn('Разбить грядку','grow-bed',secondary)
        : !s.crop?btn('К грядке','walk-bed',secondary):'');
    }
    return '';
  }

  function branch(s,f,b) {
    const offer=b.tiers[1], learned=offer.owned, material=Object.entries(offer.materials).find(([id,n])=>(s.inventory[id]??0)<n);
    const badge = learned ? 'Изучено' : offer.available ? 'Доступно' : 'Ступень II';
    return `<section class="familiar-branch${learned?' is-learned':''}" data-familiar-branch="${b.id}">
      <header>${pic(branchArt[b.id])}<div><h4>${b.title}</h4><small>${badge}</small></div><b>${roman[b.level]}</b></header>
      <p>${offer.effect}</p>
      ${learned?ability(s,f,b.id):cost(s,offer)+
        (offer.available?'':`<small class="familiar-need">${offer.reason}</small>`)+
        btn('Улучшить до II','fox-upgrade-'+b.id,{disabled:!offer.available})+
        (material&&f.xp>=offer.xp&&s.coins>=offer.price
          ? btn(material[0]==='herb'?'Где взять траву?':'Где взять гриб?','item-'+material[0],secondary):'')}
    </section>`;
  }

  function open(message='') {
    if (!canOpen()) return;
    const s = read(), f = view(), least = f.branches.sense.tiers[1];
    sheet('familiar','Капель','Водяной лисёнок',
      bonding(f,s)+say(message)+(s.free?.expansion?actions(
        btn('Сменить спутника','exp-familiars',secondary),!active()?btn('Позвать Капеля','exp-familiar-kapel'):''):'')+
      `<section class="familiar-tip">${f.xp<least.xp
        ? `<p><b>Первое усиление близко.</b> Примени Телекинез к новому рунному камню вместе с Капелем: +5 опыта связи.</p>`
        : '<p>Опыт связи не тратится. Ветки можно освоить все, решай, какую усилить первой.</p>'}
        ${s.free?.expansion?.scene?'<p>Чутьё, роса и омут доступны на поляне.</p>':''}
        ${actions(s.free?.expansion?.scene?'':btn(f.xp<least.xp?'Найти рунный камень · +5 связи':'Найти руническую пыль','fox-sense',{secondary:true,disabled:!active()}),
          btn('Все 5 ступеней','fox-tiers',secondary))}</section>`+
      heading('Три направления')+
      Object.values(f.branches).map(b=>branch(s,f,b)).join('')+
      actions(btn('Вернуться в игру','close',secondary)),
      {data:{plantedAt:f.garden.plantedAt}});
  }

  function tiers() {
    const s = read(), f = view();
    const ranks = f.branches.sense.tiers.map(t => {
      const status = t.future?'В разработке':t.level===1?'С тобой':'Можно изучить в этой игре';
      const reached = f.rank>=t.level;
      return `<article class="familiar-tier${reached?' is-reached':''}" data-familiar-tier="${t.level}">
        <span class="familiar-step">${t.rankLabel}</span><div>
          <strong>${status}</strong><small>${num(t.xp)} опыта связи · ${t.price?num(t.price)+' монет':'Без оплаты'}</small>
          ${t.future?`<p>${t.effect} ${f.branches.water.tiers[t.level-1].effect} ${f.branches.garden.tiers[t.level-1].effect}</p>`:''}
        </div></article>`;
    });
    sheet('familiar-tiers','Ступени Капеля','Уровень связи и цена за одну ветку',
      bonding(f,s)+`<div class="familiar-timeline">${ranks.join('')}</div>
      <p class="familiar-tiers-note">На II ступени кроме монет нужны 2 лунные травы или 1 лесной гриб, в зависимости от умения. Ступени III–V и их цены показаны как план развития.</p>`+
      actions(btn('К умениям Капеля','familiar',secondary)));
  }

  function water(message='') {
    if(!active()){
      sheet('familiar-water','Тихий омут','Водная магия',
        `<p>Для испытания и сбора позови Капеля.</p>${actions(btn('Фамильяры','exp-familiars'))}`);return;
    }
    const q = view().water;
    const art = `<div class="familiar-pool">${pic(q.ready?WATER_LILY_ART:SPRING+'sleep.webp')}</div>`;
    if (q.canTrial && q.trial) {
      sheet('familiar-water',q.trial.title,'Тихий омут · '+(q.step+1)+' из 2',
        art+say(message)+`<p>${q.trial.text}</p>`+
        actions(...q.trial.choices.map(ch=>btn(ch.title,'fox-water-choice-'+ch.id)),btn('Отойти','close',secondary)));
      return;
    }
    const stock = read().inventory[WATER_ITEM] ?? 0;
    sheet('familiar-water','Тихий омут','Водная магия Капеля',
      art+say(message)+(q.ready
        ? `<p>На воде распускается кувшинка. Цветок можно продать за 22 монеты.</p>
           <p class="familiar-water-stock">В сумке: ${stock}</p><p data-fox-water-reason>${q.reason||'Цветок можно собрать.'}</p>`+
          actions(btn('Собрать кувшинку','fox-water-harvest',{disabled:!q.canHarvest}),
            stock?btn('Кувшинка в сумке','item-'+WATER_ITEM,secondary):'',btn('Отойти','close',secondary))
        : `<p>${q.reason}</p>`+actions(canOpen()?btn('Открыть Капеля','familiar'):btn('Вернуться','close',secondary))));
  }

  function action(key, panel, data) {
    if (!canOpen()) return false;
    if(!active()&&/^fox-(sense2|rare|water|bless|find-cache2)/.test(key)){
      collection?.();return true;
    }
    if (key==='familiar') open();
    else if (key==='fox-tiers') tiers();
    else if (key.startsWith('fox-upgrade-') && panel==='familiar') {
      const id=key.slice('fox-upgrade-'.length), b=view().branches[id];
      if (b?.next?.available && dispatch({type:'FOX_UPGRADE',id},{keep:true,silent:true})) {
        open(b.title+' II изучено. Теперь это умение можно применить.');
        // Keep the focus near the choice that was just replaced.
        const active=document.querySelector('[data-familiar-branch="'+id+'"] button:not(:disabled)');
        active?.focus({preventScroll:true});
      }
    } else if (key==='fox-sense2' && panel==='familiar') {
      close();dispatch({type:'FOX_SENSE2'});
    } else if (key==='fox-rare' && panel==='familiar' && view().cache2.claimed) {
      close();findRare();
    } else if (key==='fox-find-cache2' && panel==='familiar') {
      const {cache2} = view();
      if (cache2.sensed && !cache2.claimed) {
        close();
        if (focus(cache2.target)) toast('Капель заметил след у старой ели. Коснись тайника на месте.');
        else toast('Тайник у старой ели. Попробуй подойти ближе.');
      }
    } else if (key==='fox-water' && panel==='familiar' && view().branches.water.level>=2) {
      const target = view().water.target;
      close();
      if (!walk(target)) toast('Пройди к Тихому омуту у родника.');
    } else if (key.startsWith('fox-water-choice-') && panel==='familiar-water') {
      const {water:q} = view(), choice=key.slice('fox-water-choice-'.length);
      if (q.trial?.choices.some(ch=>ch.id===choice) &&
          dispatch({type:'FOX_WATER',choice,target:q.target},{keep:true,silent:true})) {
        water(q.step===0?'Ветка поднялась. Капель пустил круг по освободившейся воде.':'Кувшинка распустилась!');
      }
    } else if (key==='fox-water-harvest' && panel==='familiar-water') {
      const target=view().water.target;
      if (dispatch({type:'FOX_WATER_HARVEST',target},{keep:true,silent:true})) water('Кувшинка +1.');
    } else if (key==='fox-bless' && (panel==='familiar'||panel==='bed')) {
      const {garden:g}=view();
      if (g.available && data?.plantedAt===g.plantedAt &&
          dispatch({type:'FOX_BLESS',target:'bed',step:String(g.plantedAt)},{keep:true,silent:true})) {
        if (panel==='bed') showGarden();
        else open('Капель оставил росу. До урожая теперь '+clock(view().garden.remainingMs)+'.');
      }
    } else return false;
    return true;
  }

  function tick(root) {
    const garden=root.querySelector('[data-fox-garden-reason]'), inWater=root.querySelector('[data-fox-water-reason]');
    if (!garden && !inWater) return;
    const f=view();
    function set(el,text,actionName,disabled) {
      if (el.textContent!==text) el.textContent=text;
      const b=root.querySelector('[data-action="'+actionName+'"]');
      if(b) b.disabled=disabled;
    }
    if (garden) set(garden,gardenText(f.garden,clock),'fox-bless',!f.garden.available);
    if (inWater) set(inWater,f.water.reason||'Цветок можно собрать.','fox-water-harvest',!f.water.canHarvest);
  }

  return {open,water,action,tick};
}
