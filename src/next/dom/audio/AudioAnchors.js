// Окна и бой используют тот же микшер, жест разблокировки и настройки, что и мир.
// Сами по себе DOM-компоненты (в том числе в тестах) могут работать без звука.
const SPELL_SFX = {
  spell_ice: 'ice_cast', spell_astral: 'unlock_magic',
  spell_telekinesis: 'telekinesis_cast', spell_whirlwind: 'whirlwind_cast',
};
export const audioAnchors = {
  bind(audio) { this.audio = audio; },
  get muted() { return this.audio?.muted ?? false; },
  toggleMute() { this.audio?.setMuted(!this.muted); },
  playLine(text, delay, beforePlay) { return this.audio?.speak(text, delay, beforePlay); },
  playUiClick() { this.audio?.play('ui_click', { minGap: 85 }); },
  playCauldronBubble() { this.audio?.play('potion', { minGap: 240 }); },
  playSpellCast(id) { this.audio?.play(SPELL_SFX[id] || 'fire_cast', { minGap: 115 }); },
  playReactionHit() { this.audio?.play('reaction_hit', { minGap: 180 }); },
  playClueChime() { this.audio?.play('clue', { minGap: 350 }); },
  playFireLesson() { this.audio?.play('kindle', { minGap: 800 }); },
  playSummonFlash() { this.audio?.play('unlock_magic', { minGap: 400 }); },
  playVictoryCoins() { this.audio?.play('coin', { minGap: 280 }); },
};
