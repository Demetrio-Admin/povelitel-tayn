import assert from 'node:assert/strict';
import {withNextBrowser} from './next-harness.mjs';
await withNextBrowser(async ({open,page})=>{
  const files=[];
  page.on('request',req=>{if(req.url().includes('next/audio/')) files.push(req.url().split('/').pop());});
  const snapshot = () => page.evaluate(()=>{
    const a=window.__witch.audio,u=window.__game.scene.getScene('UIScene');
    return {scene:window.__witch.mode,ctx:a.ctx?.state,zone:a.area,music:a.musicTheme,musicMode:a.musicMode,vol:a.musicBus?.gain.value,sfx:a.sfxBus?.gain.value,voice:a.voice?.source?.buffer?.duration,caption:document.querySelector('.v2-so-voice p')?.textContent || u?.goalBanner?.bannerText};
  });
  const until=async(fn)=>{try {await page.waitForFunction(fn,null,{timeout:13000});}catch(e){console.error('timeout',await snapshot(),files);throw e;}};
  await open('?reset','MenuScene');
  assert.equal(await page.evaluate(()=>window.__witch.audio.ctx===null),true);
  assert.deepEqual(files,[]);
  await page.keyboard.press('Enter');
  await until(()=>window.__witch.audio.voice?.source?.buffer && window.__witch.audio.musicTheme==='home');
  console.log('Intro',await snapshot(),files);
  assert.ok(files.includes('yasna.mp3'));
  const check=await page.evaluate(async ()=>{
    const a=window.__witch.audio;
    const nodes=[a.voiceBus,a.musicBus,a.sfxBus].map(bus=>{const meter=a.ctx.createAnalyser(); bus.connect(meter); return meter});
    const peaks=[0,0,0];
    const f=new Float32Array(2048);
    for(let i=0;i<38;i++){
      await new Promise(resolve=>setTimeout(resolve,42));
      if(i===5) a.play('clue');
      nodes.forEach((meter,k)=>{meter.getFloatTimeDomainData(f);peaks[k]=Math.max(peaks[k],Math.max(...f))});
    }
    return peaks;
  });
  console.log('Analyser peaks voice/music/sfx',check);
  assert.ok(check.every(v=>v>.001));
  await page.touchscreen.tap(188,414);
  assert.equal(await page.evaluate(()=>window.__witch.audio.voice),null);
  await until(()=>window.__witch.audio.voice?.source?.buffer);
  console.log('Wake',await snapshot(),files);
  assert.ok(files.includes('wake.mp3'));
  await page.evaluate(()=>window.__game.scene.getScene('UIScene').goalBanner.destroy());
  assert.equal(await page.evaluate(()=>window.__witch.audio.voice),null);
  await page.evaluate(()=>window.__game.scene.getScene('UIScene').openModal({title:'Тихон',text:'«Печь горит! Каждое утро — каравай на твоё крыльцо!»\n\nДело №1 закрыто.'}));
  await until(()=>window.__witch.audio.voice?.source?.buffer);
  assert.ok(files.includes('bread.mp3'));
  await page.evaluate(()=>window.__game.scene.getScene('UIScene').closeModal());
  assert.equal(await page.evaluate(()=>window.__witch.audio.voice),null);
  for (const [file,line] of [
    ['yasna-note.mp3', 'Не жги нити, если внутри кто-то дышит. Согрей его отваром. И присмотрись к золе в пекарне. Ясна.'],
    ['baker.mp3', 'Я к Ясне. У меня хлеб в печи заледенел! А на золе отпечаталось крыло, будто мотылёк там спал.'],
  ]) {
    await page.evaluate(line=>window.__game.scene.getScene('UIScene').openModal({title:'Запись',text:'«'+line+'»\n\nРемарка.'}),line);
    await until(()=>window.__witch.audio.voice?.source?.buffer);
    assert.ok(files.includes(file));
    await page.evaluate(()=>window.__game.scene.getScene('UIScene').closeModal());
    assert.equal(await page.evaluate(()=>window.__witch.audio.voice),null);
  }
  await page.evaluate(()=>window.__nextUi.openModal('yasna_letter'));
  await until(()=>window.__witch.audio.voice?.source?.buffer);
  assert.ok(files.includes('letter.mp3'));
  await page.evaluate(()=>window.__nextUi.closeModal());
  assert.equal(await page.evaluate(()=>window.__witch.audio.voice),null);
  await page.evaluate(()=>window.__witch.bus.emit('world:zone',{name:'Грибная тропа',id:'glade_2_b'}));
  await until(()=>window.__witch.audio.musicTheme==='forest');
  console.log('Forest',await snapshot());
  await page.evaluate(()=>window.__witch.audio.setMusic('combat'));
  await until(()=>window.__witch.audio.musicTheme==='combat');
  console.log('Combat',await snapshot());
  await page.evaluate(()=>window.__witch.audio.holdCombat(true));
  await until(()=>window.__witch.audio.musicBus.gain.value<.19);
  await page.evaluate(()=>window.__witch.audio.setMusic('explore'));
  await until(()=>window.__witch.audio.musicTheme==='forest');
  const stale=await page.evaluate(async()=>{
    const a=window.__witch.audio;
    const say1=a.speak('Одна нить оборвалась. Ничего. У меня их тысячи.');
    const say2=a.speak('Странно. Печать стоит изнутри. Как же Ясна вышла?');
    say1();
    await new Promise(r=>setTimeout(r,370));
    const duration=a.voice?.source?.buffer?.duration;
    window.__witch.settings.set('voice',0);
    return {duration,cancelled:!a.voice,subtitlesOnly:!a.speak('Странно. Печать стоит изнутри. Как же Ясна вышла?')};
  });
  console.log('Cancel / voice mute',stale);
  assert.ok(stale.duration>3.7&&stale.duration<3.95&&stale.cancelled&&stale.subtitlesOnly);
  await page.evaluate(()=>{window.__witch.settings.set('music',0); window.__witch.settings.set('sfx',0);});
  await until(()=>!window.__witch.audio.track&&window.__witch.audio.musicBus.gain.value<.0005&&window.__witch.audio.sfxBus.gain.value<.0005);
  await page.evaluate(()=>window.__witch.settings.set('music',.5));
  await until(()=>window.__witch.audio.musicTheme==='forest');
  await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
  await until(()=>window.__witch.audio.ctx.state==='suspended');
  await page.evaluate(()=>window.dispatchEvent(new Event('pageshow')));
  await until(()=>window.__witch.audio.ctx.state==='running');
  await page.evaluate(()=>window.__witch.audio.setMusic('combat'));
  await page.evaluate(()=>window.__witch.audio.setMusic('explore'));
  await page.waitForTimeout(600);
  assert.equal(await page.evaluate(()=>window.__witch.audio.musicTheme),'forest');
  console.log('OK: no unsolicited audio, gesture, skip, cat, dialogue, letter, zone, combat, duck, mute, suspend/resume, race',files);
});
