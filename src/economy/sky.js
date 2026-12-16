// One game day is 24 minutes from the original EXPANSION_START receipt.
// Nothing here advances the simulation, changes saves, or grants daily gifts.
const minute = 60_000;
const phases = { morning: 'Утро', day: 'День', evening: 'Вечер', night: 'Ночь' };

// Interpolate a single veil over the painted world. Keep noon clear, and
// carry midnight blue over the wrap so that dawn never flashes white.
const light = [
  [0, 39, 48, 96, .18], [1, 255, 164, 94, .08], [4, 255, 164, 94, 0],
  [14, 255, 129, 68, 0], [16, 255, 129, 68, .12], [18, 30, 43, 86, .24],
  [23, 30, 43, 86, .24], [24, 39, 48, 96, .18],
];
function tone(t) {
  if (t >= 4 && t <= 14) return null;
  const i = light.findIndex(([at]) => at > t);
  const a = light[i - 1], b = light[i];
  const f = (t - a[0]) / (b[0] - a[0]);
  const lerp = k => a[k] + (b[k] - a[k]) * f;
  const rgb = [1, 2, 3].map(k => Math.round(lerp(k))).join(',');
  return { outdoor: 'rgba('+rgb+','+lerp(4).toFixed(3)+')', indoor: 'rgba('+rgb+','+(lerp(4)*.3).toFixed(3)+')' };
}

export function skyAt(elapsedMs) {
  const t = Math.max(0, elapsedMs) % (24 * minute) / minute;
  const phase = t < 4 ? 'morning' : t < 14 ? 'day' : t < 18 ? 'evening' : 'night';
  const moon = phase === 'night';
  const x = moon ? (t - 18) / 6 : t / 18;
  // Matches the quadratic arc in the HUD; percentages adapt to its width.
  const y = .59 - .68 * x * (1 - x);
  return { phase, label: phases[phase], moon, x, y, tone: tone(t) };
}

export function createSkyClock(ribbon) {
  const sun = ribbon.querySelector('.sky-sun');
  const moon = ribbon.querySelector('.sky-moon');
  const sunrise = { ...skyAt(0), tone: null };
  let epoch = null, previous;
  ribbon.hidden = false;
  return (state, now) => {
    if (state.free?.expansion) epoch ??= state.history.find(a => a.type === 'EXPANSION_START')?.now ?? state.now;
    else epoch = null;
    // The prologue takes place at dawn; the clock starts with free play.
    const sky = epoch === null ? sunrise : skyAt(now - epoch);
    if (previous !== sky) {
      // Only animate adjacent ticks. Never send an orb flying backwards on
      // save resume, or right across the screen when the other one rises.
      const current = sky.moon ? moon : sun;
      const glide = previous && previous.moon === sky.moon && sky.x >= previous.x && sky.x - previous.x < .005;
      current.classList.toggle('glide', !!glide);
      current.style.transform = 'translate3d('+(100*sky.x).toFixed(4)+'%, '+(100*sky.y).toFixed(4)+'%, 0)';
      if (previous?.phase !== sky.phase) ribbon.dataset.phase = sky.phase;
      previous = sky;
    }
    return sky;
  };
}
