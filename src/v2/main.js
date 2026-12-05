/**
 * src/v2/main.js — точка входа «Колдовство v2.0» (Phaser 4.2.1 + HTML/CSS UI + Vite).
 * Вертикальный Mobile-first 540×960 (9:16), мгновенный гостевой старт с 1-й секунды.
 */

import '@fontsource/pt-sans/cyrillic-400.css';
import '@fontsource/pt-sans/cyrillic-700.css';
import '@fontsource/pt-sans/latin-400.css';
import '@fontsource/pt-sans/latin-700.css';
import '@fontsource/philosopher/cyrillic-400.css';
import '@fontsource/philosopher/cyrillic-700.css';
import '@fontsource/philosopher/latin-400.css';
import '@fontsource/philosopher/latin-700.css';
import './ui/v2.css';

import Phaser from 'phaser';
import balanceConfig from '../../config/balance.config.json';
import { platformSDK } from './platform/PlatformSDK.js';
import { gameState } from './state/GameState.js';
import { VIEW_W, VIEW_H } from './scenes/fitView.js';
import { UIController } from './ui/UIController.js';
import { BootScene } from './scenes/BootScene.js';
import { HubScene } from './scenes/HubScene.js';
import { GladeScene } from './scenes/GladeScene.js';
import { MapScene } from './scenes/MapScene.js';
import { CombatScene } from './scenes/CombatScene.js';
import { applyPreset, parseDevLink, resolveGo } from './dev/devLinks.js';

async function bootstrap() {
  const params = new URLSearchParams(window.location.search);
  const reset = params.has('reset');

  await platformSDK.init();
  const guest = await platformSDK.authGuestOrPlatform();
  gameState.init(guest, { reset });
  const devLink = parseDevLink(window.location.search);
  if (devLink?.preset) {
    applyPreset(gameState, devLink.preset, guest);
    // Этап 9: пресеты не включают утренний сон сами (проверки двора стабильны); go=dream — включает
    if (devLink.go !== 'dream') gameState.dreams.lastDate = gameState.mskInfo.dateStr;
  }

  const uiRoot = document.getElementById('v2-ui');
  const ui = new UIController(uiRoot);

  const game = new Phaser.Game({
    title: 'Колдовство v2.0',
    type: Phaser.AUTO,
    parent: 'v2-game',
    backgroundColor: '#1F140E',
    scale: {
      // EXPAND: на вытянутых телефонах экран во всю высоту, ширина мира остаётся 540
      mode: Phaser.Scale.EXPAND,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      // Как в основной игре: 720 логических точек в ширину (раскладки 540×960 приближаются сами)
      width: VIEW_W,
      height: VIEW_H,
    },
    render: {
      pixelArt: false,
      antialias: true,
    },
    input: {
      activePointers: 2,
    },
    scene: [BootScene, HubScene, MapScene, GladeScene, CombatScene],
  });

  game.registry.set('ui', ui);
  game.registry.set('state', gameState);
  game.registry.set('devGo', resolveGo(devLink?.go));

  window.__koldovstvoV2 = { game, ui, state: gameState, sdk: platformSDK };
}

bootstrap();
