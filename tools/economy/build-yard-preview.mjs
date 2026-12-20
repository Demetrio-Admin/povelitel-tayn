import {build} from 'vite';
import {readdirSync,readFileSync as read, writeFileSync as write, unlinkSync} from 'node:fs';
import {SAVE_KEY,reduce,replayLedger} from '../../src/economy/state.js';
import road from '../../tests/fixtures/economy-road-f74c7f9.json' with {type:'json'};
// Replay a real free-play checkpoint, collect the existing brew and deliver to Veda.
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
const data={version:sample.version,now:sample.now,history:sample.history};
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
const slot='yard';
const key=SAVE_KEY+'.trial7.offline.'+slot;
const init='<script>try{const k='+JSON.stringify(key)+';if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify('+JSON.stringify(data)+'))}catch{}</script>';
write('dist-economy-yard/index.html',original.replace('<html lang="ru">','<html lang="ru" data-slot="'+slot+'">').replace('</head>',init+'</head>'));
