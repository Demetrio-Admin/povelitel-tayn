/** Числа и причины берём из расчёта самой кнопки улучшения, а не из отдельной цепочки подсказок. */
import { xpToNext } from '../../game/systems/familiars.js';
import { gameState as game } from '../../game/GameState.js';
import { POWERS } from '../../config/powers.js';
import { esc, assetUrl } from '../uiKit.js';

export function levelProgress(compact = false) {
  const level = game.heroLevel;
  const need = xpToNext(game.cfg, level);
  const xp = Math.max(0, game.data.heroXp || 0);
  const open = game.openPowers;
  const ready = open.find(id => game.powerUpgradeInfo(id).ok);
  const hint = ready
    ? `Можно улучшить силу «${esc(POWERS[ready].name)}» за монеты и рунную пыль.`
    : !open.length ? 'Первые силы откроются по сюжету.'
      : open.every(id => game.powerLevel(id) >= level)
        ? `Побеждай кошмары. Ещё ${Math.max(0, need - xp)} опыта до уровня ${level + 1} и новых улучшений.`
        : 'Побеждай кошмары ради опыта, рунной пыли и монет. Они нужны для улучшения сил.';
  return `<section class="v2-card nx-growth-step">
    <div class="nx-level-row"><b>Уровень ${level}</b><span>${xp} / ${need} опыта</span></div>
    <div class="nx-goal-bar"><i style="width:${Math.min(100, 100 * xp / Math.max(1, need))}%"></i></div>
    <p>${hint}</p>
    ${compact ? `<button class="v2-mini-btn" data-open-powers>
      <img src="${assetUrl(POWERS[ready || open[0]]?.icon || 'ui_tab_hero')}" alt="">
      ${ready ? 'Выбрать улучшение' : 'Как усилить магию'}</button>` : ''}
  </section>`;
}
