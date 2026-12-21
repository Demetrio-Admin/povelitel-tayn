// Audio consumes successful actions/actual strides, never writes the ledger.
const ROOT = './assets/economy/audio/';
const percent = (n, fallback) => Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : fallback;
export function audioSettings(saved = {}) {
  return { music: saved.music !== false, musicVolume: percent(saved.musicVolume, 35),
    effects: saved.effects !== false, effectsVolume: percent(saved.effectsVolume, 55) };
}
export function audioCue(s, p, last, replay = false) {
  if (s.stage === 'select') return null;
  if (!s.free || replay) return 'cozy';
  const scene = s.free.expansion?.scene;
  if (scene) return scene === 'mill' || scene === 'garden' || scene === 'town' ? 'shop' : 'forest';
  if (p?.near === 'late-shop') return 'shop';
  if (!p) return 'cozy';
  // Hysteresis on the village road. Keep the homestead and its glade together.
  if (p.atShrine || (p.x > 2200 && p.y > (last === 'forest' ? 4875 : 4925))) return 'forest';
  if(p.x<1900 && p.y>(last==='cozy'?4615:4660))return 'cozy';
  return p.x > (last === 'shop' ? 1580 : 1660) ? 'shop' : 'cozy';
}
const craft = new Set(['FREE_BREW','BREW','BATCH','CRAFT','COLLECT','ECON_PROCESS']);
const upgrade = new Set(['FREE_BUY','FREE_PREMIUM','ECON_BUY','ECON_PREMIUM','STORE_EXPAND','PET_UPGRADE','FOX_UPGRADE',
  'PET_DEMO','POT_UPGRADE','GARDEN_UPGRADE','BUY_BELLOWS','REPAIR','PLACE','UPGRADE','BREW_ACCELERATE']);
const casting = new Set(['CAST','SPRING_MOVE','SPRING_HEAT','SPRING_AWAKEN','ECON_LIFE_RESTORE','ECON_LIFE_TRIAL','BREW_TEND']);
export function actionSound(action, before, after) {
  const {type, id = '', choice, target} = action;
  if (['SELECT','INTRO','FREE_START','EXPANSION_START','TICK'].includes(type)) return null;
  if (after.coins > before.coins || after.sapphires > before.sapphires) return 'coins';
  if(type==='SEAL')return ['art','deed','study','expand'].includes(id)?'upgrade':id==='sample'?'water':'cast';
  if (type==='REGION_BUY') return 'upgrade';
  if (type==='REGION_EVENT'&&target==='forest') {
    if (choice==='private'||choice==='public') return 'water';
    if (choice==='take') return 'herb';
    if (choice==='bell'||choice==='leave') return 'tap';
  }
  if (type==='REGION_EVENT'&&target==='swamp') {
    if (choice==='look-lower'||choice==='look-upper'||choice==='return') return 'tap';
    if (choice==='trace'||choice==='safe') return 'water';
    if (choice==='sow'||choice==='niche') return 'herb';
  }
  if (type==='REGION_EVENT') return choice==='look'?'tap':'cast';
  if (type==='REGION_BREW'||type==='REGION_COLLECT'||type==='REGION_PROCESS') return 'potion';
  if (type==='REGION_HARVEST'||type==='REGION_PLANT'||type==='REGION_ASSIGN') return 'herb';
  if (type?.startsWith('REGION_')) return 'tap';
  if (craft.has(type)||['TRADE_DISTILL','TRADE_BLEND','TRADE_CELLAR'].includes(type)) return 'potion';
  if (upgrade.has(type)||type==='TRADE_BUY') return 'upgrade';
  if (type==='TRADE_LOG') return 'mushroom';
  if (type?.startsWith('TRADE_')) return 'tap';
  if (type === 'ECON_WATER' || type === 'FOX_WATER' || type === 'FOX_WATER_HARVEST' ||
      (type === 'PET_ABILITY' && (id === 'dew' || id === 'water'))) return 'water';
  if (type==='CAST'&&/^resin/.test(target||'')&&(after.inventory.resin||0)>(before.inventory.resin||0)) return 'resin';
  if (casting.has(type)) return 'cast';
  if (type === 'EXP_WALK') return null;
  if (type === 'EXP_PUZZLE') return choice==='talk'||['herbalist','mural','record'].includes(id) ? null : 'cast';
  if (type === 'PET_ABILITY') return 'cast';
  if (type === 'GATHER' || type === 'EXP_GATHER') {
    const item = id || target || '';
    if (/^(resin|treesap)/.test(item)) return 'resin';
    if (/^(mushroom|rare|astralmoss)/.test(item)) return 'mushroom';
    if (/^(herb|frost|pollen|forestroot|mistflower|mistmint|lunarflower|seed|marshreed)/.test(item)) return 'herb';
    if (/^(water|lily|moonwater)/.test(item)) return 'water';
    return 'tap';
  }
  if (['HARVEST','ECON_HARVEST','PLANT','ECON_PLANT'].includes(type)) return 'herb';
  return null;
}
const sample = {
  tap: [115,.46], footstep: [245,.42], cast: [245,.58], herb: [220,.68], mushroom: [220,.65],
  resin: [225,.66], potion: [240,.66], coins: [250,.64], upgrade: [280,.62], water: [245,.68],
};
export function createEstateAudio(initial, env = globalThis) {
  const Context = env.AudioContext || env.webkitAudioContext;
  let prefs = audioSettings(initial), shown = !env.document.hidden, cue, ctx, master, music, effects, song, outgoing, ext;
  let ticket = 0, pending, warmed = false, effectEpoch = 0, step = 0;
  const clips = new Map(), tracks = new Map(), voices = new Set(), lastPlayed = new Map();
  const audible = () => shown && !env.document.hidden;
  const realTime = () => env.performance.now();
  function mixer() {
    const now = ctx.currentTime;
    music.gain.setTargetAtTime(prefs.music ? prefs.musicVolume / 100 : 0, now, .045);
    effects.gain.setTargetAtTime(prefs.effects ? prefs.effectsVolume / 100 : 0, now, .035);
  }
  function load(path) {
    const cache = path.startsWith('E/') ? clips : tracks;
    if (cache.has(path)) return cache.get(path);
    const decoded = (async () => {
      for (const codec of [ext, ext === 'ogg' ? 'mp3' : 'ogg']) {
        try {
          const response = await env.fetch(ROOT + path + '.' + codec);
          if (response.ok) return await ctx.decodeAudioData(await response.arrayBuffer());
        } catch { /* Missing/unsupported codec: try the alternative. */ }
      }
      return null;
    })();
    cache.set(path, decoded);
    decoded.then(buffer => { if (!buffer && cache.get(path)===decoded) cache.delete(path); });
    if (cache === tracks && tracks.size > 2) {
      const victim = [...tracks.keys()].find(key => key !== path && key !== song?.key);
      tracks.delete(victim);
    }
    return decoded;
  }
  function stop(v, when = ctx.currentTime) {
    try { v?.source.stop(when); } catch { /* Already ended. */ }
  }
  function fade(v, to, seconds) {
    const now = ctx.currentTime;
    const a = v.envelope;
    const from = a ? a.value + (a.to - a.value) * Math.max(0, Math.min(1, (now - a.at) / a.seconds)) : 0;
    const g = v.gain.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(from, now);
    g.linearRampToValueAtTime(to, now + seconds);
    v.envelope = { value: from, to, at: now, seconds };
  }
  function releaseSong(seconds) {
    stop(outgoing);
    outgoing = song;
    song = null;
    if (!outgoing) return;
    if (seconds) fade(outgoing, 0, seconds);
    stop(outgoing, ctx.currentTime + seconds);
  }
  function sync() {
    if (!ctx || !audible() || ctx.state !== 'running') return;
    if (!prefs.music || !prefs.musicVolume || !cue) {
      if (pending) { pending = null; ticket++; }
      if (song) releaseSong(.2);
    } else if (song?.key !== cue && pending !== cue) {
      const key = cue, rev = ++ticket;
      pending = key;
      load(key).then(buffer => {
        if (rev !== ticket) return;
        pending = null;
        if (!buffer || !audible() || ctx.state !== 'running' || !prefs.music || !prefs.musicVolume || cue !== key) return;
        const source = ctx.createBufferSource(), gain = ctx.createGain();
        const length = song ? .85 : .5;
        releaseSong(length);
        const voice = { source, gain, key };
        source.buffer = buffer;
        source.loop = true;
        source.connect(gain); gain.connect(music);
        source.onended = () => { source.disconnect(); gain.disconnect(); if (outgoing === voice) outgoing = null; };
        fade(voice, 1, length);
        source.start();
        song = voice;
      }).catch(() => { /* An audio failure must never block the game. */ });
    }
    // Browsing heroes only needs the tap clip requested by play().
    if (cue && !warmed && prefs.effects && prefs.effectsVolume) {
      warmed = true;
      for (const key of Object.keys(sample)) load('E/' + key);
    }
  }
  function resume() {
    if (!ctx || !audible()) return;
    if (ctx.state === 'running') sync();
    else ctx.resume().then(sync, () => {});
  }
  function unlock() {
    // Keep inside the trusted pointer/keyboard activation call stack.
    if (!Context || !audible() || !(prefs.music && prefs.musicVolume || prefs.effects && prefs.effectsVolume)) return;
    try {
      if (!ctx) {
        ctx = new Context();
        ext = env.document.createElement('audio').canPlayType('audio/ogg; codecs="vorbis"') ? 'ogg' : 'mp3';
        master = ctx.createGain(); music = ctx.createGain(); effects = ctx.createGain();
        master.connect(ctx.destination); music.connect(master); effects.connect(master);
        master.gain.value = 1; music.gain.value = 0; effects.gain.value = 0;
        mixer();
      }
      resume();
    } catch { /* No audio support: the game still works. */ }
  }
  function setCue(key) {
    if (key === cue) return;
    cue = key;
    pending = null;
    ticket++;
    sync();
  }
  function setSettings(next) {
    const settings = audioSettings(next);
    if ((prefs.effects && prefs.effectsVolume) && !(settings.effects && settings.effectsVolume)) {
      effectEpoch++;
      for (const v of voices) stop(v);
    }
    prefs = settings;
    if (ctx) mixer();
    sync();
  }
  function visible(value) {
    if (shown === value) return;
    shown = value;
    if (!ctx) return;
    if (!value) {
      ticket++; pending = null; effectEpoch++;
      master.gain.value = 0;
      for (const v of voices) stop(v);
      ctx.suspend().then(() => { if (audible()) resume(); }, () => {});
    } else {
      if (song && (song.key !== cue || !prefs.music || !prefs.musicVolume)) releaseSong(0);
      master.gain.value = 1;
      resume();
    }
  }
  function play(key) {
    if (!ctx || !audible() || !prefs.effects || !prefs.effectsVolume || !Object.hasOwn(sample, key)) return;
    const [debounce, volume] = sample[key], at = realTime(), epoch = effectEpoch;
    if (at - (lastPlayed.get(key) ?? -Infinity) < debounce) return;
    lastPlayed.set(key, at);
    load('E/' + key).then(buffer => {
      if (!buffer || epoch !== effectEpoch || !audible() || ctx.state !== 'running' || !prefs.effects || !prefs.effectsVolume ||
          realTime() - at > 240 || voices.size >= 4) return;
      const source = ctx.createBufferSource(), gain = ctx.createGain();
      const v = { source };
      source.buffer = buffer;
      source.connect(gain); gain.connect(effects);
      gain.gain.value = volume;
      if (key === 'footstep') source.playbackRate.value = [.96,1.04,1][step++ % 3];
      source.onended = () => { voices.delete(v); source.disconnect(); gain.disconnect(); };
      voices.add(v);
      source.start();
    }).catch(() => {});
  }
  return { unlock, setCue, setSettings, visible, play };
}
