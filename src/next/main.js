import './ui/heroProfile.css';
import './ui/shop.css';
import './ui/victory.css';
import '@fontsource/pt-sans/cyrillic-400.css';
import '@fontsource/pt-sans/cyrillic-700.css';
import '@fontsource/pt-sans/latin-400.css';
import '@fontsource/pt-sans/latin-700.css';
import '@fontsource/philosopher/cyrillic-700.css';
import '@fontsource/philosopher/latin-700.css';
import './ui/chat.css';
import './ui/page.css';
import './ui/loadingScreen.css';
import '@fontsource/philosopher/cyrillic-400.css';
import '@fontsource/philosopher/latin-400.css';
import Phaser from 'phaser';
import { services } from './services.js';
import { MSG } from './state/EventBus.js';
import { VIEW } from './config/game.config.js';
import { GAME_TITLE } from './config/branding.js';
import { BootScene } from './scenes/BootScene.js';
import { PreloadScene } from './scenes/PreloadScene.js';
import { ExplorationScene } from './scenes/ExplorationScene.js';
import { CombatScene } from './combat/SquadCombatScene.js';
import { UIController } from './dom/UIController.js';
import { bindDomFrame } from './dom/frame.js';
import './dom/v2.css';
import './dom/yasna.css';
import { UIScene } from './scenes/UIScene.js';
import { MenuScene } from './scenes/MenuScene.js';
import { loadUIFont } from './ui/fonts.js';
import { showLoadingScreen } from './ui/loadingScreen.js';
import { bindBrowserViewport, viewportScaleMode } from './ui/viewport.js';

const debug = new URLSearchParams(window.location.search).has('debug');
const editor = new URLSearchParams(window.location.search).has('edit');   // map editor: the map fills the free space
document.title = GAME_TITLE;

const config = {
  title: GAME_TITLE,
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: VIEW.background,
  // Portrait screens show more map instead of letterboxing; wide screens retain the portrait frame.
  scale: {
    mode: viewportScaleMode(document.getElementById('game'), { editor }),
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: VIEW.width,
    height: VIEW.height,
    expandParent: false,
  },
  physics: {
    default: 'arcade',
    arcade: { gravity: { x: 0, y: 0 }, debug },
  },
  input: { activePointers: 3 },
  render: { pixelArt: false, antialias: true },
  scene: [BootScene, PreloadScene, MenuScene, ExplorationScene, CombatScene, UIScene],
};

// Шрифт интерфейса грузится до старта игры (макс. 2 с), иначе Canvas нарисует текст запасным шрифтом навсегда.
{
showLoadingScreen();
loadUIFont().then(() => {
  const game = new Phaser.Game(config);
  window.__game = game;
  // Новая версия: окна и HUD боя прототипа — слой DOM поверх холста (src/next/dom), один на всю игру
  const ui = new UIController(document.getElementById('v2-ui'));
  game.registry.set('ui', ui);
  window.__nextUi = ui;
  // Окно прототипа открыто — ввод в мире стоит, как у окон основной игры (services.modalOpen, MODAL_OPEN/CLOSED)
  ui.onModalChange = (open) => {
    if (services.mode === 'combat') return;
    services.modalOpen = open;
    services.bus.emit(open ? MSG.MODAL_OPEN : MSG.MODAL_CLOSED);
  };
  game.events.once(Phaser.Core.Events.READY, () => {
    bindBrowserViewport(game, document.getElementById('game'), { editor });
    bindDomFrame(game, document.getElementById('v2-frame'));
  });
});

}
