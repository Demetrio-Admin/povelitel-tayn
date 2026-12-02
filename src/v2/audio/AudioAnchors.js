/**
 * src/v2/audio/AudioAnchors.js — процедурные звуковые якоря v2.0 на Web Audio API (без внешних MP3).
 *
 * Раздел 6.5 ТЗ v2.0:
 *   - тёплое бульканье Котла (cauldron);
 *   - сочный хруст «Треска брони» и вспышки реакций (reaction);
 *   - чистый звон найденной улики (clue);
 *   - вспышка рун Алтаря Призыва (summon);
 *   - каст заклинания (spell), звон монет победы (victory), клик интерфейса (click).
 */

const MUTE_KEY = 'koldovstvo_v2_muted';

class AudioAnchors {
  constructor() {
    this.ctx = null;
    this.muted = false;
    try {
      this.muted = globalThis.localStorage?.getItem(MUTE_KEY) === '1';
    } catch { /* noop */ }
  }

  _ensureCtx() {
    if (this.muted) return null;
    const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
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
    return this.muted;
  }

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
    g.connect(ctx.destination);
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
    // Сочный хруст «Треска брони» / вспышка реакции
    this._tone(180, 0.16, 'sawtooth', 0.1, 0, 75);
    this._tone(580, 0.18, 'triangle', 0.08, 0.03, 920);
    this._tone(880, 0.22, 'sine', 0.07, 0.08, 1280);
  }

  playClueChime() {
    // Чистый хрустальный звон найденной улики
    this._tone(784, 0.24, 'sine', 0.08, 0);
    this._tone(1046, 0.28, 'sine', 0.08, 0.1);
    this._tone(1318, 0.36, 'triangle', 0.07, 0.2);
  }

  playSummonFlash() {
    // Вспышка рун Алтаря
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
