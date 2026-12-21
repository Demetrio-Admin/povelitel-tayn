import {build} from 'vite';
import {readdirSync,readFileSync as read, writeFileSync as write, unlinkSync} from 'node:fs';
import {SAVE_KEY,reduce,replayLedger} from '../../src/economy/state.js';
import road from '../../tests/fixtures/economy-road-f74c7f9.json' with {type:'json'};
// Replay a real free-play checkpoint, collect the existing brew and deliver to Veda.
import {firstBed} from './first-bed.mjs';
const paths=process.argv.includes('--paths');
const fresh=process.argv.includes('--new-game'),wax=process.argv.includes('--apiary');
const n=110;
let sample=replayLedger({...road,history:road.history.slice(0,n)});
if(!n||!sample?.bed||sample.free.expansion.scene)throw Error('Missing checkpoint');
for(const a of [{type:'COLLECT',orderId:sample.brewing.orderId},{type:'FREE_SELL',target:'veda',orderId:sample.free.accepted[0]}]){
 const r=reduce(sample,a);
 if(!r.ok)throw Error(r.message);
 sample=r.state;
}
if(sample.coins<135||!sample.inventory.resin||sample.free.accepted.length||sample.brewing||!replayLedger(sample))throw Error('Bad checkpoint');
// file:// cannot fetch adjacent audio for Web Audio. Embed the MP3 tracks in this preview only.
const tracks={};
const audioRoot='public/assets/economy/audio/';
for(const file of readdirSync(audioRoot,{recursive:true})){
  if(file.endsWith('.mp3'))tracks[file.slice(0,-4).replaceAll('\\','/')]='data:audio/mpeg;base64,'+read(audioRoot+file).toString('base64');
}
if(wax||paths)sample=firstBed(undefined,paths);
const data=fresh?null:{version:sample.version,now:sample.now,history:sample.history};
await build({configFile:'vite.economy.config.js',logLevel:'error',plugins:[{name:'offline-slots',enforce:'pre',transform(s,id){
if(id.endsWith('/src/economy/estateAudio.js')){
  const original="env.fetch(ROOT + path + '.' + codec)";
  if(!s.includes(original))throw Error('Missing audio fetch');
  return 'const previewTracks='+JSON.stringify(tracks)+';\n'+s.replace(original,'env.fetch(previewTracks[path])');
}
if(id.endsWith('/src/economy/main.js'))return s.replace("const slot=trialProfile?'.'+journey:''", "const slot='.trial7.offline.'+(document.documentElement.dataset.slot||'story')").replace("const journey=params.get('journey')??(testHome?'trial7':null);","const journey='trial7';");
}}],build:{outDir:'dist-economy-yard',emptyOutDir:true,cssCodeSplit:false,rollupOptions:{output:{inlineDynamicImports:true,format:'iife'}}}});
const original=read('dist-economy-yard/economy.html','utf8').replace('type="module" crossorigin','defer').replaceAll(' crossorigin','');
unlinkSync('dist-economy-yard/economy.html');

// This bootstrap only goes into the file preview. Two dedicated slots allow
// one-level undo without touching the old demo, account or campaign ledger.
function preview(saveKey,seed,wax,paths){
  const suffix='.trial7.offline.',base=paths?'free-village-':wax?'wax-letter-':seed?'courtyard-v2-':'first-flight-',current=saveKey+suffix+base+'current';
  const key=i=>saveKey+suffix+base+i;
  const checkpoint=JSON.stringify({...seed,familiarRevision:1});
  let i=0,available=true;
  try{
    if(localStorage.getItem(current)==='1')i=1;
    if(seed&&!localStorage.getItem(key(i))&&(!(wax||paths)||!localStorage.getItem(key(i)+'.new')))localStorage.setItem(key(i),checkpoint);
  }catch{available=false;}
  document.documentElement.dataset.slot=base+i;
  document.addEventListener('DOMContentLoaded',()=>{
    const app=document.getElementById('eco-app');
    const trigger=document.createElement('button');
    trigger.id='yard-restart';trigger.textContent='↻ Сначала';
    const modal=document.createElement('dialog');
    modal.id='yard-replay';modal.setAttribute('aria-labelledby','replay-title');
    modal.innerHTML=`<h2 id="replay-title">Переиграть историю?</h2>
      <p>Ты снова окажешься во дворе с Угольком. К текущей попытке можно будет вернуться.</p>
      <button id="restart-now">Начать с капли</button>
      <button id="restart-prev">Вернуться к прошлой попытке</button>
      <button id="restart-cancel" autofocus>Продолжить игру</button>`;
    app.append(trigger,modal);
    if(wax||paths){
      modal.querySelector('p').textContent=paths?'Открыть свободный двор после спасения птицы или начать историю с самого начала?':'Вернуться во двор после первого посева или начать с малиновки? Текущая игра сохранится в соседнем слоте.';
      modal.querySelector('#restart-now').textContent=paths?'Во двор после спасения птицы':'Начать с первой грядки';
      modal.querySelector('#restart-now').insertAdjacentHTML('afterend','<button id="restart-bird">Начать с малиновки</button>');
      modal.querySelector('#restart-bird').onclick=()=>switchSlot('bird');
    }
    if(!seed){
      modal.querySelector('p').textContent='Вернуться к спасению малиновки? Текущая игра сохранится в соседнем слоте.';
      modal.querySelector('#restart-now').textContent='Начать с малиновки';
    }
    const other=1-i,prev=modal.querySelector('#restart-prev');
    trigger.onclick=()=>{
      prev.hidden=!available||!localStorage.getItem(key(other));
      if(!prev.hidden)modal.querySelector('p').textContent='При новом старте текущая попытка сохранится вместо предыдущей.';
      if(!available)modal.querySelector('p').textContent='Браузер запретил сохранение. Попробуй открыть игру в обычном окне.';
      modal.showModal();
    };
    modal.oncancel=e=>e.stopPropagation();
    modal.onkeydown=e=>e.stopPropagation();
    modal.querySelector('#restart-cancel').onclick=()=>modal.close();
    const switchSlot=fresh=>{
      try{
        if(fresh){
          if((wax||paths)&&fresh==='bird')localStorage.setItem(key(other)+'.new','1');
          else if(wax||paths)localStorage.removeItem(key(other)+'.new');
          if(seed&&fresh!=='bird')localStorage.setItem(key(other),checkpoint);else localStorage.removeItem(key(other));
          localStorage.removeItem('koldovstvo.apiary.paused'+suffix+base+other);
          localStorage.removeItem('koldovstvo.economy.alpha.settings'+suffix+base+other);
        }
        localStorage.setItem(current,String(other));
        location.reload();
      }catch{modal.querySelector('p').textContent='Не удалось сохранить попытку. Текущая игра остаётся открытой.';}
    };
    prev.onclick=()=>switchSlot(false);
    modal.querySelector('#restart-now').onclick=()=>switchSlot(true);
  });
}
const replayCSS=`
#yard-restart{position:absolute;z-index:11;left:50%;transform:translateX(-50%);top:env(safe-area-inset-top,0px);padding:3px 13px;border:1px solid #c09e66;border-radius:20px;min-height:26px;color:#ffebc5;background:#21171cea;font:700 14px var(--title)}
#eco-app:has(.in-yard .yard-return[hidden]):has(#eco-modal[hidden]) #yard-restart{top:calc(var(--sky-height,24px) + 5px + env(safe-area-inset-top,0px));min-height:32px}
#yard-replay{width:min(90vw,340px);border:1px solid #dfb679;border-radius:17px;background:#271c21;color:#fff4d8;text-align:center;padding:20px;font-family:var(--body)}
#yard-replay::backdrop{background:#160f19a6}
#yard-replay h2{margin:0;font:700 23px var(--title)}
#yard-replay p{margin:12px 0 16px}
#yard-replay button{display:block;width:100%;margin-top:8px;min-height:45px;padding:7px;background:#41312a;color:#ffedc8;border:1px solid #bd955e;border-radius:12px}
#yard-replay button[hidden]{display:none}
#yard-replay #restart-now{background:#164a3e}
`;
const init='<style>'+replayCSS+'</style><script>('+preview.toString()+')('+JSON.stringify(SAVE_KEY)+','+JSON.stringify(data)+','+JSON.stringify(wax)+','+JSON.stringify(paths)+');</script>';
write('dist-economy-yard/index.html',original.replace('</head>',init+'</head>'));
