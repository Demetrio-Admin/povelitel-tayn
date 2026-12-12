// Один Web Audio микшер для мира, окон и боя. Музыка и речь — местные MP3,
// короткие эффекты — синтез. Ошибка звука никогда не блокирует игру.
import { MUSIC, voiceFor } from './chapterAudio.js';

const midi = n => 440 * Math.pow(2, (n - 69) / 12);

export function musicThemeFor(loc) {
  const id = typeof loc === 'string' ? loc : loc?.id;
  return ['A', 'B', 'village', 'home', 'city'].includes(id) || loc?.parent === 'city' ? 'home' : 'forest';
}

export class AudioManager {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.unlocked = false;
    this.area = 'home';
    this.wantedMusic = null;
    this.musicMode = null;
    this.musicTheme = null;
    this.track = null;
    this.pendingTrack = null;
    this.voice = null;
    this.held = false;
    this.last = {};
    this.played = [];
    // Ранний переключатель DOM хранился отдельно. Изменение любой громкости
    // выше нуля в настройках также возвращает звук после такого отключения.
    this.muted = false;
    try { this.muted = settings?.storage?.getItem('koldovstvo_next_muted') === '1'; } catch { /* private mode */ }
    settings?.onChange((key, value) => {
      if (!['sfx', 'music', 'voice'].includes(key)) return;
      if (value > 0 && this.muted) this.setMuted(false);
      else this.applyVolumes();
    });
  }

  installUnlock() {
    if (typeof window === 'undefined') return;
    const h = () => this.unlock();
    for (const event of ['pointerdown', 'touchend', 'keydown']) {
      window.addEventListener(event, h, { capture: true, passive: true });
    }
    const pause = () => {
      this.stopVoice(); // подпись может исчезнуть, пока вкладка скрыта
      this.ctx?.suspend?.().catch(() => {});
    };
    const resume = () => { if (this.unlocked && !document.hidden) this.unlock(); };
    document.addEventListener('visibilitychange', () => document.hidden ? pause() : resume());
    window.addEventListener('pagehide', pause);
    window.addEventListener('pageshow', resume);
  }

  unlock() {
    try {
      if (document.hidden) return false;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        this.ctx = new AC();
        this.build();
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
      if (!this.unlocked) {
        // iOS: короткий тихий буфер внутри жеста «разблокирует» вывод.
        const s = this.ctx.createBufferSource();
        s.buffer = this.ctx.createBuffer(1, 1, 22050);
        s.connect(this.ctx.destination); s.start();
        this.unlocked = true;
        this.setMusic(this.wantedMusic);
      }
      return true;
    } catch { return false; }
  }

  get ready() { return !!(this.ctx && this.unlocked && this.ctx.state !== 'closed'); }

  build() {
    const c = this.ctx;
    this.master = c.createDynamicsCompressor();
    this.master.threshold.value = -10; this.master.ratio.value = 4;
    this.master.knee.value = 12;
    this.master.connect(c.destination);
    this.sfxBus = c.createGain(); this.sfxBus.connect(this.master);
    this.musicBus = c.createGain(); this.musicBus.connect(this.master);
    this.voiceBus = c.createGain(); this.voiceBus.connect(this.master);
    this.noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.applyVolumes(true);
  }

  setMuted(muted) {
    this.muted = muted;
    try { this.settings?.storage?.setItem('koldovstvo_next_muted', muted ? '1' : '0'); } catch { /* private mode */ }
    this.applyVolumes();
  }

  level(name) {
    if (this.muted) return 0;
    const value = Number(this.settings?.get(name) ?? (name === 'music' ? 0.5 : 0.75));
    return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
  }

  applyVolumes(initial = false) {
    if (!this.ctx) return;
    if (!this.level('voice')) this.stopVoice();
    const t = this.ctx.currentTime;
    const gain = (node, value) => {
      if (initial || !value) {
        node.gain.cancelScheduledValues(0);
        node.gain.value = value;
      } else node.gain.setTargetAtTime(value, t, 0.05);
    };
    gain(this.sfxBus, this.level('sfx') * 0.64);
    gain(this.voiceBus, this.level('voice'));
    this.balance(initial);
    if (!initial) this.setMusic(this.wantedMusic);
  }

  balance(initial = false) {
    // Оставляем место словам. Пульсация затихает, пока игрок выбирает приём.
    if (!this.ctx) return;
    const factor = this.voice?.source ? 0.28 : this.held ? 0.45 : 1;
    const value = this.level('music') * 0.76 * factor;
    if (initial) this.musicBus.gain.value = value;
    else this.musicBus.gain.setTargetAtTime(value, this.ctx.currentTime, !value ? 0.009 : factor < 1 ? 0.06 : 0.23);
  }

  holdCombat(held) {
    if (this.held === held) return;
    this.held = held;
    this.balance();
  }

  async loadClip(path, signal) {
    const response = await fetch(path, { signal });
    if (!response.ok) throw new Error('Audio: ' + response.status);
    const data = await response.arrayBuffer();
    if (signal.aborted) return null;
    return this.ctx.decodeAudioData(data);
  }

  setArea(loc) {
    const area = musicThemeFor(loc);
    if (this.area === area) return;
    this.area = area;
    if (this.wantedMusic === 'explore') this.setMusic('explore');
  }

  setMusic(mode) {
    this.wantedMusic = mode;
    if (mode === 'combat') this.stopVoice();
    if (mode !== 'combat') this.holdCombat(false);
    if (!this.ready) return;
    this.musicMode = mode;
    const theme = mode === 'explore' ? this.area : mode === 'menu' ? 'home' : mode;
    const target = this.level('music') && MUSIC[theme] ? theme : null;
    if (this.pendingTrack?.theme === target) return;
    this.pendingTrack?.abort.abort();
    this.pendingTrack = null;
    if (target === this.musicTheme) return;
    if (!target) { this.fadeOut(); return; }
    // Не копим на телефоне три распакованных стереозаписи. В памяти только
    // текущая тема и на время перехода следующая; MP3 кэширует браузер.
    const request = this.pendingTrack = { theme, abort: new AbortController() };
    this.loadClip(MUSIC[theme], request.abort.signal).then(buffer => {
      if (request !== this.pendingTrack || !buffer) return;
      const c = this.ctx;
      const source = c.createBufferSource();
      const gain = c.createGain();
      source.buffer = buffer;
      source.loop = true;
      gain.gain.value = 0;
      gain.gain.linearRampToValueAtTime(1, c.currentTime + (theme === 'combat' ? 0.55 : 1.15));
      source.connect(gain); gain.connect(this.musicBus);
      source.onended = () => { source.disconnect(); gain.disconnect(); };
      source.start();
      this.fadeOut();
      this.track = { source, gain };
      this.musicTheme = theme;
      this.pendingTrack = null;
    }).catch(() => {
      if (request !== this.pendingTrack) return;
      this.pendingTrack = null;
      this.fadeOut();
    });
  }

  fadeOut() {
    if (!this.track) return;
    const { source, gain } = this.track;
    const t = this.ctx.currentTime;
    const current = gain.gain.value;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(current, t);
    gain.gain.setTargetAtTime(0, t, 0.21);
    source.stop(t + 1.2);
    this.track = null;
    this.musicTheme = null;
  }

  // Возвращает функцию для владельца субтитров. Закрытие старого окна
  // не должно обрывать новый голос или запускать уже пропущенную реплику.
  // Срок жизни реплики задаёт окно, а не скорость сети. beforePlay получает
  // оставшееся время до конца записи в мс и может отклонить уже исчезающий титр.
  speak(text, delay = 0, beforePlay) {
    const path = voiceFor(text);
    if (!path || !this.ready || !this.level('voice') || document.hidden) return null;
    this.stopVoice();
    const request = this.voice = { path, abort: new AbortController(), source: null };
    const cancel = () => { if (this.voice === request) this.stopVoice(); };
    const started = performance.now();
    this.loadClip(path, request.abort.signal).then(buffer => {
      if (this.voice !== request) return;
      if (!buffer || document.hidden || !this.ready || !this.level('voice')) { cancel(); return; }
      const elapsed = (performance.now() - started) / 1000;
      const wait = Math.max(0.055, delay - elapsed);
      if (beforePlay?.((wait + buffer.duration) * 1000) === false) { cancel(); return; }
      const c = this.ctx;
      const source = request.source = c.createBufferSource();
      source.buffer = buffer;
      source.connect(this.voiceBus);
      source.onended = () => {
        source.disconnect();
        if (this.voice === request) { this.voice = null; this.balance(); }
      };
      this.balance();
      source.start(c.currentTime + wait);
    }).catch(cancel);
    return cancel;
  }

  stopVoice() {
    if (!this.voice) return;
    this.voice.abort.abort();
    this.voice.source?.stop();
    this.voice = null;
    this.balance();
  }

  // ---------------------------------------------------------------- примитивы
  env(g, t, a, peak, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dur);
  }

  tone({ f = 440, to = null, dur = 0.15, type = 'sine', vol = 0.3, a = 0.005, at = 0, out = null, detune = 0 }) {
    const c = this.ctx; const t = c.currentTime + at;
    const o = c.createOscillator(); const g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune;
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + a + dur);
    this.env(g, t, a, vol, dur);
    o.connect(g); g.connect(out || this.sfxBus);
    o.start(t); o.stop(t + a + dur + 0.05);
    return g;
  }

  noise({ dur = 0.2, vol = 0.3, type = 'bandpass', f = 1000, to = null, q = 1, a = 0.005, at = 0, out = null }) {
    const c = this.ctx; const t = c.currentTime + at;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf;
    s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const fl = c.createBiquadFilter(); fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t);
    if (to) fl.frequency.exponentialRampToValueAtTime(to, t + a + dur);
    const g = c.createGain(); this.env(g, t, a, vol, dur);
    s.connect(fl); fl.connect(g); g.connect(out || this.sfxBus);
    s.start(t, Math.random() * 1.5); s.stop(t + a + dur + 0.05);
  }

  // ---------------------------------------------------------------- SFX
  /** Играет звук по имени. opts.minGap — минимальный интервал повтора (мс). */
  play(name, opts = {}) {
    this.played.push(name); if (this.played.length > 50) this.played.shift();
    if (!this.ready || !this.level('sfx') || document.hidden) return;
    const now = performance.now();
    const gap = opts.minGap ?? 40;
    if (this.last[name] && now - this.last[name] < gap) return;
    this.last[name] = now;
    const fn = SFX[name];
    if (!fn) { console.warn('[audio] unknown sfx', name); return; }
    try { fn(this, opts); } catch (e) { console.warn('[audio] sfx failed', name, e); }
  }

  vibrate(pattern) {
    if (!this.settings?.get('vibration')) return;
    try { navigator.vibrate?.(pattern); } catch (e) { /* not supported */ }
  }

}

// ------------------------------------------------------------------ рецепты эффектов
const SFX = {
  ice_cast: a => {
    a.noise({ f: 4200, to: 1600, a: 0.035, dur: 0.42, vol: 0.09 });
    [74, 81, 88].forEach((n, i) => a.tone({ f: midi(n), vol: 0.075, dur: 0.54, at: i * 0.049 }));
  },
  whirlwind_cast: a => {
    a.noise({ f: 340, to: 2600, a: 0.11, dur: 0.36, vol: 0.21 });
    a.noise({ f: 1800, to: 540, a: 0.08, dur: 0.34, vol: 0.14, at: 0.19 });
  },
  reaction_hit: a => {
    a.tone({ f: 195, to: 73, dur: 0.26, vol: 0.23 });
    a.noise({ f: 1680, to: 470, dur: 0.23, vol: 0.145 });
    a.tone({ f: 587, to: 880, dur: 0.29, vol: 0.087, at: 0.07 });
  },
  clue: a => {
    [69, 74, 76].forEach((n, i) => a.tone({ f: midi(n), vol: 0.087, dur: 0.8, at: i * 0.115 }));
  },
  // ворона на крыше: два коротких хриплых «кар» (город, world/cityLife.js)
  crow_caw: a => {
    for (const at of [0, 0.22]) {
      a.tone({ f: 520, to: 300, dur: 0.14, vol: 0.05, type: 'triangle', a: 0.01, at });
      a.noise({ dur: 0.14, vol: 0.05, f: 1500, q: 2.5, a: 0.01, at });
    }
  },
  ui_click: a => { a.tone({ f: 620, to: 365, dur: 0.082, vol: 0.085, type: 'triangle' }); },
  ui_back: a => { a.tone({ f: 430, to: 285, dur: 0.082, vol: 0.082, type: 'triangle' }); },
  modal_open: a => { a.tone({ f: 523, dur: 0.18, vol: 0.08, type: 'sine' }); a.tone({ f: 784, dur: 0.22, vol: 0.06, at: 0.05 }); },
  footstep: a => { a.noise({ dur: 0.05, vol: 0.05, type: 'lowpass', f: 500 + Math.random() * 300 }); },
  pickup: a => { a.tone({ f: 880, dur: 0.08, vol: 0.12, type: 'triangle' }); a.tone({ f: 1320, dur: 0.12, vol: 0.1, type: 'triangle', at: 0.06 }); },
  coin: a => { a.tone({ f: 1175, dur: 0.17, vol: 0.074 }); a.tone({ f: 1760, dur: 0.41, vol: 0.051, at: 0.05 }); },
  chest: a => {
    a.noise({ dur: 0.18, vol: 0.2, type: 'lowpass', f: 700 });
    [523, 659, 784, 1047].forEach((f, i) => a.tone({ f, dur: 0.2, vol: 0.1, type: 'triangle', at: 0.12 + i * 0.07 }));
  },
  telekinesis_cast: a => {
    a.tone({ f: 300, to: 900, dur: 0.35, vol: 0.12, type: 'sine', a: 0.04 });
    a.tone({ f: 450, to: 1350, dur: 0.35, vol: 0.06, type: 'triangle', a: 0.04, detune: 12 });
    a.noise({ dur: 0.35, vol: 0.06, f: 1500, to: 4000, q: 4, a: 0.05 });
  },
  telekinesis_impact: (a, o) => {
    const heavy = o.heavy;
    a.tone({ f: heavy ? 110 : 180, to: 40, dur: heavy ? 0.4 : 0.22, vol: heavy ? 0.5 : 0.35 });
    a.noise({ dur: heavy ? 0.35 : 0.18, vol: heavy ? 0.35 : 0.22, type: 'lowpass', f: heavy ? 600 : 1200 });
  },
  fire_cast: a => {
    a.noise({ dur: 0.45, vol: 0.25, f: 400, to: 2500, q: 0.8, a: 0.03 });
    a.tone({ f: 160, to: 320, dur: 0.3, vol: 0.08, type: 'triangle' });
  },
  // Первая руна: пламя набирает силу, затем отвечает мотив Ясны (ля, ре, ми, фа).
  kindle: a => {
    a.noise({ dur: .56, vol: .16, f: 420, to: 2800, q: .68, a: .045 });
    a.tone({ f: 110, to: 220, dur: .48, vol: .09, type: 'triangle' });
    [69, 74, 76, 77].forEach((n, i) => a.tone({ f: midi(n), dur: 1.05, vol: .085, at: .15 + i * .12 }));
  },
  fire_hit: a => {
    a.noise({ dur: 0.35, vol: 0.32, type: 'lowpass', f: 3000, to: 300 });
    a.tone({ f: 140, to: 60, dur: 0.25, vol: 0.25 });
  },
  burn_tick: a => { a.noise({ dur: 0.08, vol: 0.06, f: 2200, q: 2 }); },
  roots_burn: a => {
    a.noise({ dur: 1.0, vol: 0.25, f: 900, to: 300, q: 0.6, a: 0.05 });
    for (let i = 0; i < 5; i++) a.noise({ dur: 0.04, vol: 0.18, type: 'highpass', f: 3000, at: 0.1 + Math.random() * 0.8 });
  },
  auto_hit: a => { a.noise({ dur: 0.06, vol: 0.12, f: 2500, q: 1.5 }); a.tone({ f: 660, to: 330, dur: 0.06, vol: 0.06, type: 'triangle' }); },
  enemy_hit: a => { a.tone({ f: 220, to: 90, dur: 0.12, vol: 0.25, type: 'triangle' }); a.noise({ dur: 0.1, vol: 0.2, type: 'lowpass', f: 1500 }); },
  hero_hurt: a => {
    a.tone({ f: 300, to: 120, dur: 0.18, vol: 0.25, type: 'triangle' });
    a.noise({ dur: 0.15, vol: 0.25, type: 'lowpass', f: 900 });
  },
  strong_hurt: a => {
    a.tone({ f: 90, to: 30, dur: 0.6, vol: 0.6 });
    a.tone({ f: 200, to: 60, dur: 0.4, vol: 0.25, type: 'triangle' });
    a.noise({ dur: 0.5, vol: 0.4, type: 'lowpass', f: 1200, to: 200 });
  },
  warning: a => {
    for (let i = 0; i < 3; i++) a.tone({ f: 740, dur: 0.09, vol: 0.14, type: 'triangle', at: i * 0.16 });
    a.tone({ f: 70, dur: 0.6, vol: 0.2, type: 'triangle', a: 0.1 });
  },
  interrupt: a => {
    a.noise({ dur: 0.08, vol: 0.4, type: 'highpass', f: 2000 });
    a.tone({ f: 1200, to: 300, dur: 0.3, vol: 0.2, type: 'triangle' });
    a.tone({ f: 1800, dur: 0.5, vol: 0.08, type: 'sine', at: 0.05 });
  },
  fail: a => { a.tone({ f: 200, dur: 0.12, vol: 0.15, type: 'triangle' }); a.tone({ f: 150, dur: 0.2, vol: 0.15, type: 'triangle', at: 0.12 }); },
  armor_break: a => {
    for (let i = 0; i < 6; i++) a.tone({ f: 1500 + Math.random() * 2500, dur: 0.25, vol: 0.07, type: 'triangle', at: i * 0.03 });
    a.noise({ dur: 0.4, vol: 0.3, type: 'highpass', f: 2500 });
  },
  victory: a => {
    [523, 659, 784].forEach((f, i) => a.tone({ f, dur: 0.18, vol: 0.14, type: 'triangle', at: i * 0.12 }));
    [1047, 1319, 1568].forEach(f => a.tone({ f, dur: 1.0, vol: 0.07, type: 'triangle', at: 0.38 }));
  },
  defeat: a => { [392, 349, 311, 262].forEach((f, i) => a.tone({ f, dur: 0.35, vol: 0.13, type: 'triangle', at: i * 0.22 })); },
  unlock_magic: a => {
    a.noise({ dur: 1.2, vol: 0.08, f: 3000, to: 8000, q: 3, a: 0.3 });
    [0, 4, 7, 11, 14].forEach((s, i) => a.tone({ f: midi(69 + s), dur: 1.2, vol: 0.08, type: 'sine', at: i * 0.09 }));
  },
  level_up: a => { [0, 4, 7, 12, 16].forEach((s, i) => a.tone({ f: midi(72 + s), dur: 0.3, vol: 0.11, type: 'triangle', at: i * 0.07 })); },
  quest_update: a => { a.tone({ f: 784, dur: 0.12, vol: 0.08, type: 'triangle' }); a.tone({ f: 1175, dur: 0.3, vol: 0.08, type: 'triangle', at: 0.1 }); },
  zone: a => { a.tone({ f: 330, dur: 1.2, vol: 0.06, a: 0.2 }); a.tone({ f: 495, dur: 1.2, vol: 0.05, a: 0.3, at: 0.15 }); },
  locked: a => { a.tone({ f: 160, dur: 0.08, vol: 0.18, type: 'triangle' }); a.noise({ dur: 0.08, vol: 0.12, type: 'lowpass', f: 600 }); },
  combat_start: a => { a.tone({ f: 110, to: 55, dur: 0.8, vol: 0.4, type: 'triangle' }); a.noise({ dur: 0.7, vol: 0.2, f: 300, to: 3000, a: 0.2 }); },
  heartbeat: a => { a.tone({ f: 70, to: 45, dur: 0.12, vol: 0.4 }); a.tone({ f: 65, to: 42, dur: 0.14, vol: 0.32, at: 0.22 }); },
  // v0.8: сбор, разговоры, варка
  gather: a => { a.noise({ dur: 0.32, vol: 0.14, type: 'bandpass', f: 1800, to: 900, q: 1.2, a: 0.03 }); a.noise({ dur: 0.2, vol: 0.08, type: 'highpass', f: 3500, at: 0.12 }); },
  gather_done: a => { [784, 988, 1319].forEach((f, i) => a.tone({ f, dur: 0.22, vol: 0.09, type: 'triangle', at: i * 0.07 })); a.tone({ f: 2093, dur: 0.35, vol: 0.04, at: 0.2 }); },
  talk_open: a => { a.tone({ f: 440, dur: 0.14, vol: 0.06, type: 'sine' }); a.tone({ f: 660, dur: 0.2, vol: 0.05, at: 0.07 }); },
  talk_blip: a => { a.tone({ f: 520 + Math.random() * 140, dur: 0.035, vol: 0.035, type: 'triangle' }); },
  hero_say: a => { a.tone({ f: 740, to: 820, dur: 0.09, vol: 0.05, type: 'sine' }); },
  journal: a => { a.noise({ dur: 0.14, vol: 0.09, type: 'bandpass', f: 2600, to: 1200, q: 0.8 }); a.tone({ f: 587, dur: 0.14, vol: 0.05, at: 0.05, type: 'triangle' }); },
  brew: a => {
    for (let i = 0; i < 6; i++) a.tone({ f: 300 + Math.random() * 300, to: 700 + Math.random() * 400, dur: 0.07, vol: 0.07, type: 'sine', at: i * 0.07 });
    a.noise({ dur: 0.5, vol: 0.07, type: 'lowpass', f: 700, to: 1500 });
    [523, 659, 784, 1047].forEach((f, i) => a.tone({ f, dur: 0.28, vol: 0.08, type: 'triangle', at: 0.4 + i * 0.08 }));
  },
  potion: a => { a.tone({ f: 260, to: 520, dur: 0.18, vol: 0.12, type: 'sine' }); a.tone({ f: 523, to: 784, dur: 0.22, vol: 0.09, type: 'triangle', at: 0.12 }); a.noise({ dur: 0.18, vol: 0.06, f: 1800, q: 2 }); },
  purr: a => { for (let i = 0; i < 6; i++) a.tone({ f: 70 + (i % 2) * 8, dur: 0.1, vol: 0.06, type: 'triangle', at: i * 0.11 }); },
  hint: a => { a.tone({ f: 1047, dur: 0.15, vol: 0.06 }); a.tone({ f: 1568, dur: 0.25, vol: 0.05, at: 0.08 }); },
  // новая версия, этап 6: иней тает на предмете Дома-хаба; песня Лунного колодца
  thaw: a => {
    a.noise({ dur: 0.9, vol: 0.07, type: 'highpass', f: 5200, to: 2600, a: 0.05 });
    [0, 3, 7, 10, 14].forEach((s, i) => a.tone({ f: midi(84 + s), dur: 0.5, vol: 0.045, type: 'sine', at: 0.1 + i * 0.09 }));
    a.tone({ f: midi(72), to: midi(79), dur: 0.9, vol: 0.05, type: 'triangle', at: 0.2, a: 0.2 });
  },
  well_song: a => {
    a.noise({ dur: 1.4, vol: 0.05, type: 'bandpass', f: 900, to: 2400, q: 2, a: 0.4 });
    [0, 7, 12, 16, 19].forEach((s, i) => a.tone({ f: midi(64 + s), dur: 1.3, vol: 0.06, type: 'sine', at: i * 0.16, a: 0.08 }));
  },
  // новая версия, этап 8: пролог — стук в калитку, ночной голос Ясны (низкий тёплый аккорд), утро после сна
  knock: a => { [0, 0.2, 0.36].forEach((at) => { a.noise({ dur: 0.07, vol: 0.22, type: 'lowpass', f: 420, at }); a.tone({ f: 120, to: 80, dur: 0.08, vol: 0.12, type: 'sine', at }); }); },
  night: a => {
    a.noise({ dur: 2.4, vol: 0.04, type: 'lowpass', f: 500, to: 260, a: 0.8 });
    [0, 7, 12, 15].forEach((s, i) => a.tone({ f: midi(50 + s), dur: 2.6, vol: 0.05, type: 'sine', at: i * 0.35, a: 0.6 }));
  },
  morning: a => { [0, 4, 7, 12, 16].forEach((s, i) => a.tone({ f: midi(67 + s), dur: 0.7, vol: 0.05, type: 'triangle', at: i * 0.12, a: 0.05 })); },
};

export const SFX_NAMES = Object.keys(SFX);
