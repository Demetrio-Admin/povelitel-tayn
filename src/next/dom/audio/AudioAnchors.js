/**
 * src/v2/audio/AudioAnchors.js — гибридный процедурный звук v1 + v2 на Web Audio API (без внешних MP3).
 *
 * Объединяет лучшее из обеих версий:
 *   - Атмосферная процедурная музыка из v1 (src/systems/AudioManager.js):
 *       * 'city'   — уютный лютневый вальс Хижины чародея (Dm – B♭ – F – C);
 *       * 'forest' — спокойный лесной пэд и пентатоника Полян 1–2 и крыльца;
 *       * 'grove'  — стеклянные лидийские переливы Полян 3–4 (Зеркальный пруд и Старая мельница);
 *       * 'combat' — боевая пульсация с барабаном и басовым остинато.
 *   - Звуковые якоря v2.0 (Раздел 6.5 ТЗ):
 *       * бульканье Котла, сочный хруст реакций, хрустальный звон улики, вспышка рун Алтаря,
 *         касты стихий, звон монет победы, клик интерфейса.
 */

const MUTE_KEY = 'koldovstvo_next_muted';
const PENTA = [0, 3, 5, 7, 10];
const midi = (n) => 440 * (2 ** ((n - 69) / 12));

// Уютная тема Хижины (из v1 cityStep): мягкий лютневый вальс в ре миноре
const CITY_CHORDS = [[50, 'm'], [46, 'M'], [53, 'M'], [48, 'M']];
const CITY_MELODY = [
  [69, null, 72, null, 74, null, 72, 69], [70, null, null, null, 69, null, 65, null],
  [72, null, 69, null, 65, null, 69, 72], [67, null, null, null, 64, null, null, null],
  [74, null, 72, null, 69, null, 72, null], [74, null, 70, null, 74, null, 77, null],
  [77, null, 72, null, 69, null, 72, null], [76, null, 72, null, 67, null, null, null],
];
const CITY_ARP = [0, 1, 2, 1, 2, 1, 2, 1];

// Загадочная тема Зеркального пруда и Старой мельницы (из v1 groveStep)
const GROVE_ROOTS = [40, 37, 33, 35];
const GROVE_SCALE = [0, 2, 4, 6, 7, 9, 11];

class AudioAnchors {
  constructor() {
    this.ctx = null;
    this.unlocked = false;
    this.unlockInstalled = false;
    this.muted = false;
    this.musicTheme = null;
    this.wantedTheme = null;
    this.musicOut = null;
    this.wind = null;
    this.timer = null;
    this.step = 0;
    this.nextNoteAt = 0;

    try {
      this.muted = globalThis.localStorage?.getItem(MUTE_KEY) === '1';
    } catch { /* noop */ }
  }

  installUnlock() {
    if (this.unlockInstalled || typeof window === 'undefined') return;
    this.unlockInstalled = true;
    const h = () => { this.unlock(); };
    window.addEventListener('pointerdown', h, { capture: true, passive: true });
    window.addEventListener('touchend', h, { capture: true, passive: true });
    window.addEventListener('keydown', h, { capture: true, passive: true });
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (!this.ctx) return;
        if (document.hidden) this.ctx.suspend?.().catch?.(() => {});
        else if (this.unlocked && !this.muted) this.ctx.resume?.().catch?.(() => {});
      });
    }
  }

  unlock() {
    try {
      if (!this.ctx) {
        const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!AudioCtx) return false;
        this.ctx = new AudioCtx();
        this._buildGraph();
      }
      if (!this.muted && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (!this.unlocked) {
        const b = this.ctx.createBuffer(1, 1, 22050);
        const s = this.ctx.createBufferSource();
        s.buffer = b;
        s.connect(this.ctx.destination);
        s.start(0);
        this.unlocked = true;
        if (!this.muted && this.wantedTheme) {
          this.setMusicTheme(this.wantedTheme);
        }
      }
      return true;
    } catch {
      return false;
    }
  }

  _buildGraph() {
    const c = this.ctx;
    this.master = c.createDynamicsCompressor();
    this.master.threshold.value = -14;
    this.master.ratio.value = 4;
    this.master.connect(c.destination);

    this.sfxBus = c.createGain();
    this.sfxBus.gain.value = 0.85;
    this.sfxBus.connect(this.master);

    this.musicBus = c.createGain();
    this.musicBus.gain.value = this.muted ? 0.0001 : 0.24;
    this.musicBus.connect(this.master);

    // Общий буфер белого шума (2 с) для мягкого ветра и перкуссии
    const len = Math.max(1, Math.floor(c.sampleRate * 2));
    this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    // Лёгкий реверб (delay + lowpass feedback) для тёплой атмосферы музыки
    this.delay = c.createDelay(1);
    this.delay.delayTime.value = 0.36;
    const fb = c.createGain();
    fb.gain.value = 0.32;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1800;
    this.delay.connect(lp);
    lp.connect(fb);
    fb.connect(this.delay);
    lp.connect(this.musicBus);
  }

  _ensureCtx() {
    if (this.muted) return null;
    const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
        this._buildGraph();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    try {
      globalThis.localStorage?.setItem(MUTE_KEY, this.muted ? '1' : '0');
    } catch { /* noop */ }
    if (this.muted) {
      this.stopMusic();
      if (this.musicBus && this.ctx) {
        this.musicBus.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05);
      }
    } else {
      this.unlock();
      if (this.musicBus && this.ctx) {
        this.musicBus.gain.setTargetAtTime(0.24, this.ctx.currentTime, 0.08);
      }
      if (this.wantedTheme) this.setMusicTheme(this.wantedTheme);
    }
    return this.muted;
  }

  // ------------------------------------------------------------------ Музыкальные темы v1
  setMusicTheme(theme) {
    this.wantedTheme = theme;
    if (this.muted) {
      this.stopMusic();
      return;
    }
    if (!this.ctx || !this.unlocked || this.ctx.state === 'closed') return;
    if (theme === this.musicTheme) return;

    this.stopMusic();
    this.musicTheme = theme;
    if (!theme) return;

    const c = this.ctx;
    this.musicOut = c.createGain();
    this.musicOut.gain.setValueAtTime(0.0001, c.currentTime);
    this.musicOut.gain.exponentialRampToValueAtTime(1, c.currentTime + 1.2);
    this.musicOut.connect(this.musicBus);
    this.musicOut.connect(this.delay);

    if (theme === 'city') this._startWind(0.025, 380, 0.7);
    else if (theme === 'grove') this._startWind(0.035, 1250, 2.2);
    else this._startWind(theme === 'combat' ? 0.02 : 0.048, 520, 0.8);

    this.step = 0;
    this.nextNoteAt = c.currentTime + 0.25;
    this.timer = setInterval(() => this._scheduleMusic(), 100);
  }

  stopMusic() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    const c = this.ctx;
    if (this.musicOut && c) {
      const out = this.musicOut;
      try {
        out.gain.cancelScheduledValues(c.currentTime);
        out.gain.setTargetAtTime(0.0001, c.currentTime, 0.2);
        setTimeout(() => { try { out.disconnect(); } catch { /* noop */ } }, 1200);
      } catch { /* noop */ }
    }
    if (this.wind && c) {
      try { this.wind.stop(c.currentTime + 0.8); } catch { /* noop */ }
      this.wind = null;
    }
    this.musicOut = null;
    this.musicTheme = null;
  }

  _startWind(vol, freq = 500, q = 0.7) {
    if (!this.ctx || !this.noiseBuf || !this.musicOut) return;
    try {
      const c = this.ctx;
      const s = c.createBufferSource();
      s.buffer = this.noiseBuf;
      s.loop = true;
      const f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = freq;
      f.Q.value = q;
      const lfo = c.createOscillator();
      lfo.frequency.value = 0.07;
      const lfoG = c.createGain();
      lfoG.gain.value = 260;
      lfo.connect(lfoG);
      lfoG.connect(f.frequency);
      const g = c.createGain();
      g.gain.value = vol;
      s.connect(f);
      f.connect(g);
      g.connect(this.musicOut);
      s.start();
      lfo.start();
      s.onended = () => { try { lfo.stop(); } catch { /* noop */ } };
      this.wind = s;
    } catch { /* noop */ }
  }

  _musicTone({ f = 440, to = null, dur = 0.15, type = 'sine', vol = 0.06, a = 0.01, at = 0, detune = 0 }) {
    if (!this.ctx || !this.musicOut) return;
    const c = this.ctx;
    const t = c.currentTime + at;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.detune.value = detune;
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + a + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dur);
    o.connect(g);
    g.connect(this.musicOut);
    o.start(t);
    o.stop(t + a + dur + 0.05);
  }

  _musicNoise({ dur = 0.1, vol = 0.03, type = 'bandpass', f = 1200, q = 1, a = 0.005, at = 0 }) {
    if (!this.ctx || !this.noiseBuf || !this.musicOut) return;
    const c = this.ctx;
    const t = c.currentTime + at;
    const s = c.createBufferSource();
    s.buffer = this.noiseBuf;
    s.playbackRate.value = 0.85 + Math.random() * 0.3;
    const fl = c.createBiquadFilter();
    fl.type = type;
    fl.Q.value = q;
    fl.frequency.setValueAtTime(f, t);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dur);
    s.connect(fl);
    fl.connect(g);
    g.connect(this.musicOut);
    s.start(t, Math.random() * 1.4);
    s.stop(t + a + dur + 0.05);
  }

  _scheduleMusic() {
    if (this.muted || !this.ctx || !this.unlocked || !this.musicOut) return;
    const c = this.ctx;
    while (this.nextNoteAt < c.currentTime + 0.4) {
      const at = Math.max(0, this.nextNoteAt - c.currentTime);
      if (this.musicTheme === 'combat') this._combatStep(at);
      else if (this.musicTheme === 'city') this._cityStep(at);
      else if (this.musicTheme === 'grove') this._groveStep(at);
      else this._forestStep(at);
      this.step++;
    }
  }

  _forestStep(at) {
    const beat = 0.75;
    const s = this.step;
    const root = [57, 53, 55, 52][Math.floor(s / 16) % 4];
    if (s % 16 === 0) {
      for (const iv of [0, 7, 12]) {
        this._musicTone({ f: midi(root - 12 + iv), dur: beat * 15, a: 1.8, vol: 0.05, type: 'triangle', at, detune: (Math.random() - 0.5) * 8 });
      }
    }
    if (Math.random() < (s % 4 === 0 ? 0.58 : 0.22)) {
      const n = root + 12 + PENTA[Math.floor(Math.random() * PENTA.length)] + (Math.random() < 0.3 ? 12 : 0);
      this._musicTone({ f: midi(n), dur: 1.6, a: 0.01, vol: 0.055, type: 'sine', at });
      this._musicTone({ f: midi(n) * 2, dur: 0.6, a: 0.01, vol: 0.014, type: 'sine', at });
    }
    this.nextNoteAt += beat;
  }

  _cityStep(at) {
    const eighth = 60 / 96 / 2;
    const s = this.step;
    const k = s % 8;
    const bar = Math.floor(s / 8) % 8;
    const [root, quality] = CITY_CHORDS[bar % 4];
    const triad = quality === 'm' ? [0, 3, 7] : [0, 4, 7];
    if (k === 0) {
      for (const iv of [...triad, 12]) {
        this._musicTone({ f: midi(root + iv), dur: eighth * 7.5, a: 0.5, vol: 0.025, type: 'triangle', at, detune: (Math.random() - 0.5) * 6 });
      }
      this._musicTone({ f: midi(root - 12), dur: 0.95, a: 0.01, vol: 0.1, type: 'sine', at });
    } else if (k === 4) {
      this._musicTone({ f: midi(root - 5), dur: 0.7, a: 0.01, vol: 0.065, type: 'sine', at });
    }
    this._musicTone({ f: midi(root + 12 + triad[CITY_ARP[k]]), dur: 0.45, a: 0.004, vol: k % 2 ? 0.024 : 0.032, type: 'triangle', at });
    const m = CITY_MELODY[bar][k];
    if (m) {
      this._musicTone({ f: midi(m), dur: 0.8, a: 0.008, vol: 0.07, type: 'triangle', at });
      this._musicTone({ f: midi(m + 12), dur: 0.35, a: 0.008, vol: 0.018, type: 'sine', at });
    }
    if (k === 2 || k === 6) this._musicNoise({ dur: 0.02, vol: 0.011, type: 'highpass', f: 7000, at });
    this.nextNoteAt += eighth;
  }

  _groveStep(at) {
    const stepLen = 1.2;
    const s = this.step;
    const k = s % 8;
    const phrase = Math.floor(s / 8) % 4;
    const root = GROVE_ROOTS[phrase];
    if (k === 0) {
      this._musicTone({ f: midi(root), dur: stepLen * 8, a: 2.8, vol: 0.048, type: 'triangle', at });
      this._musicTone({ f: midi(root + 7), dur: stepLen * 8, a: 3.2, vol: 0.032, type: 'sine', at });
      this._musicTone({ f: midi(root + 14), dur: stepLen * 8, a: 3.5, vol: 0.02, type: 'sine', at });
    }
    if (Math.random() < (k % 2 === 0 ? 0.5 : 0.2)) {
      const n = 64 + GROVE_SCALE[Math.floor(Math.random() * GROVE_SCALE.length)] + (Math.random() < 0.4 ? 12 : 0);
      this._musicTone({ f: midi(n), dur: 3.0, a: 0.02, vol: 0.048, type: 'sine', at });
      this._musicTone({ f: midi(n) * 2.756, dur: 1.3, a: 0.01, vol: 0.01, type: 'sine', at });
    }
    if (phrase % 2 === 0 && k < 6) {
      this._musicNoise({ dur: 0.024, vol: 0.025, f: 2400, q: 6, at });
    }
    this.nextNoteAt += stepLen;
  }

  _combatStep(at) {
    const sixteenth = 60 / 112 / 2;
    const s = this.step % 16;
    const bar = Math.floor(this.step / 16);
    const root = [45, 45, 41, 43][bar % 4];
    if (s % 4 === 0) this._musicTone({ f: 120, to: 40, dur: 0.22, vol: 0.26, type: 'sine', at });
    if (s === 4 || s === 12) this._musicNoise({ dur: 0.12, vol: 0.065, f: 1800, q: 0.8, at });
    if (s % 2 === 0) this._musicNoise({ dur: 0.03, vol: 0.02, type: 'highpass', f: 6000, at });
    const pat = [0, null, 0, 12, null, 0, 7, null, 0, null, 0, 10, null, 7, 3, null];
    if (pat[s] !== null) this._musicTone({ f: midi(root + pat[s]), dur: 0.16, vol: 0.06, type: 'sawtooth', at });
    this.nextNoteAt += sixteenth;
  }

  // ------------------------------------------------------------------ Звуковые якоря SFX v2.0
  _tone(freq, dur, type = 'sine', gain = 0.08, delay = 0, freqEnd = null) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd != null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + dur);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(this.sfxBus || ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  playUiClick() {
    this._tone(420, 0.06, 'triangle', 0.05, 0, 290);
  }

  playCauldronBubble() {
    this._tone(210, 0.12, 'sine', 0.08, 0, 440);
    this._tone(280, 0.14, 'sine', 0.07, 0.09, 560);
    this._tone(360, 0.16, 'triangle', 0.06, 0.19, 640);
  }

  playSpellCast(spellId = 'spell_fire') {
    if (spellId === 'spell_ice') {
      this._tone(880, 0.18, 'triangle', 0.08, 0, 1320);
      this._tone(660, 0.22, 'sine', 0.06, 0.05, 420);
    } else if (spellId === 'spell_astral') {
      this._tone(520, 0.24, 'sine', 0.08, 0, 1040);
      this._tone(780, 0.22, 'triangle', 0.05, 0.06, 1180);
    } else {
      this._tone(320, 0.18, 'sawtooth', 0.06, 0, 140);
      this._tone(540, 0.14, 'triangle', 0.06, 0.03, 240);
    }
  }

  playReactionHit() {
    this._tone(180, 0.16, 'sawtooth', 0.1, 0, 75);
    this._tone(580, 0.18, 'triangle', 0.08, 0.03, 920);
    this._tone(880, 0.22, 'sine', 0.07, 0.08, 1280);
  }

  playClueChime() {
    this._tone(784, 0.24, 'sine', 0.08, 0);
    this._tone(1046, 0.28, 'sine', 0.08, 0.1);
    this._tone(1318, 0.36, 'triangle', 0.07, 0.2);
  }

  playSummonFlash() {
    this._tone(330, 0.3, 'triangle', 0.07, 0, 660);
    this._tone(495, 0.3, 'sine', 0.07, 0.1, 990);
    this._tone(660, 0.45, 'sine', 0.09, 0.22, 1320);
  }

  playVictoryCoins() {
    this._tone(659, 0.16, 'triangle', 0.08, 0);
    this._tone(784, 0.16, 'triangle', 0.08, 0.1);
    this._tone(1046, 0.32, 'triangle', 0.09, 0.2);
  }
}

export const audioAnchors = new AudioAnchors();
