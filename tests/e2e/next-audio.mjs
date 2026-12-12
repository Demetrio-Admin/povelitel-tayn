import assert from 'node:assert/strict';
import {withNextBrowser} from './next-harness.mjs';
await withNextBrowser(async ({open,page})=>{
  const files=[];
  page.on('request',req=>{if(req.url().includes('next/audio/')) files.push(req.url().split('/').pop());});
  const snapshot = () => page.evaluate(()=>{
    const a=window.__witch.audio,u=window.__game.scene.getScene('UIScene');
    return {scene:window.__witch.mode,ctx:a.ctx?.state,zone:a.area,music:a.musicTheme,musicMode:a.musicMode,vol:a.musicBus?.gain.value,sfx:a.sfxBus?.gain.value,voice:a.voice?.source?.buffer?.duration,path:a.voice?.path,caption:document.querySelector('.v2-so-voice p')?.textContent || u?.goalBanner?.bannerText};
  });
  // Время до сцены включает первый WebGL-кадр. Web Audio работает независимо
  // от FPS: ждём запуска именно нужной записи, а не первый попавшийся буфер.
  const until=async(fn,arg=null)=>{try {await page.waitForFunction(fn,arg,{timeout:30000,polling:50});}catch(e){console.error('timeout',await snapshot(),files);throw e;}};
  const playing=file=>until(path=>{
    const a=window.__witch.audio;
    return a.voice?.path===path && !!a.voice.source?.buffer && a.ctx?.state==='running';
  },'next/audio/'+file);
  await open('?reset','MenuScene');
  assert.equal(await page.evaluate(()=>window.__witch.audio.ctx===null),true);
  assert.deepEqual(files,[]);
  // Медленная сеть: раньше при задержке >1,6 с Ясна оставалась без голоса.
  await page.route('**/next/audio/yasna.mp3',async route=>{
    await new Promise(resolve=>setTimeout(resolve,1850));
    await route.continue();
  },{times:1});
  await page.keyboard.press('Enter');
  await playing('yasna.mp3');
  await until(()=>window.__witch.audio.musicTheme==='home');
  assert.equal(await page.evaluate(()=>{
    const intro=document.querySelector('.v2-story-open.is-night:not(.is-out)');
    return !!intro && parseFloat(intro.style.getPropertyValue('--dur'))>7600
      && !window.__game.scene.isVisible('ExplorationScene');
  }),true,'медленная запись продлевает титр, мир не рисуется за заставкой');
  console.log('Intro',await snapshot(),files);
  assert.ok(files.includes('yasna.mp3'));
  const check=await page.evaluate(async ()=>{
    const a=window.__witch.audio;
    const nodes=[a.voiceBus,a.musicBus,a.sfxBus].map(bus=>{const meter=a.ctx.createAnalyser(); bus.connect(meter); return meter});
    const peaks=[0,0,0];
    const f=new Float32Array(2048);
    a.play('clue');
    const end=performance.now()+3500;
    while(performance.now()<end && peaks.some(peak=>peak<=.001)){
      await new Promise(resolve=>setTimeout(resolve,42));
      nodes.forEach((meter,k)=>{meter.getFloatTimeDomainData(f);peaks[k]=Math.max(peaks[k],Math.max(...f))});
    }
    [a.voiceBus,a.musicBus,a.sfxBus].forEach((bus,i)=>bus.disconnect(nodes[i]));
    return peaks;
  });
  console.log('Analyser peaks voice/music/sfx',check);
  assert.ok(check.every(v=>v>.001));
  // В медленном рендерере возврат tap() может прийти уже после первой фразы кота.
  // Проверяем остановку в том же событии, сразу за обработчиком пропуска.
  await page.evaluate(()=>{
    const intro=document.querySelector('.v2-story-open.is-night');
    intro.addEventListener('pointerdown',()=>{
      window.__introStopped=!!intro.classList.contains('is-out') && window.__witch.audio.voice===null
        && window.__game.scene.isVisible('ExplorationScene');
    },{once:true});
  });
  await page.touchscreen.tap(188,414);
  assert.equal(await page.evaluate(()=>window.__introStopped),true);
  await playing('wake.mp3');
  console.log('Wake',await snapshot(),files);
  assert.ok(files.includes('wake.mp3'));
  await page.evaluate(()=>window.__game.scene.getScene('UIScene').goalBanner.destroy());
  assert.equal(await page.evaluate(()=>window.__witch.audio.voice),null);
  // Вызвать ровно тот игровой диалог, который открывается после возвращения уголька.
  await page.evaluate(()=>window.__game.scene.getScene('ExplorationScene').prologue.onOvenLit());
  await until(()=>window.__game.scene.getScene('UIScene').modal?.opts?.text?.includes('Ну-ка, погляди, как поднялось тесто!'));
  await playing('bread.mp3');
  assert.ok(files.includes('bread.mp3'));
  await page.evaluate(()=>window.__game.scene.getScene('UIScene').closeModal());
  assert.equal(await page.evaluate(()=>window.__witch.audio.voice),null);
  for (const [file,line] of [
    ['yasna-note.mp3', 'Не жги нити, если внутри кто-то дышит. Согрей его отваром. И присмотрись к золе в пекарне. Ясна.'],
    ['baker.mp3', 'Я к Ясне. У меня хлеб в печи заледенел! А на золе отпечаталось крыло, будто мотылёк там спал.'],
  ]) {
    await page.evaluate(line=>window.__game.scene.getScene('UIScene').openModal({title:'Запись',text:'«'+line+'»\n\nРемарка.'}),line);
    await playing(file);
    assert.ok(files.includes(file));
    await page.evaluate(()=>window.__game.scene.getScene('UIScene').closeModal());
    assert.equal(await page.evaluate(()=>window.__witch.audio.voice),null);
  }
  await page.evaluate(()=>window.__nextUi.openModal('yasna_letter'));
  await playing('letter.mp3');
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
  await page.evaluate(()=>{
    const a=window.__witch.audio;
    const say1=a.speak('Одна нить оборвалась. Ничего. У меня их тысячи.');
    a.speak('Странно. Печать стоит изнутри. Как же Ясна вышла?');
    say1();
  });
  await playing('seal.mp3');
  const stale=await page.evaluate(()=>{
    const a=window.__witch.audio;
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
  const hidden=await page.evaluate(()=>{
    window.__witch.settings.set('voice',.7);
    const a=window.__witch.audio;
    a.speak('Одна нить оборвалась. Ничего. У меня их тысячи.');
    const pending=a.voice;
    window.dispatchEvent(new Event('pagehide'));
    return !!pending && pending.abort.signal.aborted && !a.voice;
  });
  assert.equal(hidden,true,'уход вкладки отменяет ещё не загруженную реплику');
  await until(()=>window.__witch.audio.ctx.state==='suspended');
  await page.evaluate(()=>window.dispatchEvent(new Event('pageshow')));
  await until(()=>window.__witch.audio.ctx.state==='running');
  const cancelled=await page.evaluate(()=>{
    const a=window.__witch.audio;
    a.setMusic('combat');
    const combat=a.pendingTrack;
    a.setMusic('explore');
    return combat?.abort.signal.aborted && !a.pendingTrack && !a.voice;
  });
  assert.equal(cancelled,true,'переключение отменяет отложенный бой, голос не возвращается');
  assert.equal(await page.evaluate(()=>window.__witch.audio.musicTheme),'forest');
  console.log('OK: no unsolicited audio, gesture, skip, cat, dialogue, letter, zone, combat, duck, mute, suspend/resume, race',files);
});
