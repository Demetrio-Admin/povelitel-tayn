/**
 * src/v2/scenes/BootScene.js — загрузчик v2.0 по единому манифесту config/assets.manifest.json.
 * Создаёт 8-кадровые анимации ходьбы lunar-v1 и с 1-й секунды запускает HubScene (без экрана логина).
 */

import Phaser from 'phaser';
import manifest from '../../../config/assets.manifest.json';
import { gameState } from '../state/GameState.js';
import { audioAnchors } from '../audio/AudioAnchors.js';
import { installSpellArt, SPELL_ART_KEYS } from '../ui/spellArt.js';

const WALK_SHEETS = [
  'hero_witch_walk_down',
  'hero_witch_walk_side',
  'hero_witch_walk_up',
  'hero_warlock_walk_down',
  'hero_warlock_walk_side',
  'hero_warlock_walk_up',
];

export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  preload() {
    const w = 540;
    const h = 960;

    let coverImg = null;
    const shade = this.add.rectangle(w / 2, h - 130, 440, 120, 0x1f140e, 0.72)
      .setStrokeStyle(1.5, 0xd4a44c, 0.6)
      .setDepth(5);
    const barBg = this.add.rectangle(w / 2, h - 108, 340, 18, 0x3b2316)
      .setStrokeStyle(2, 0xd4a44c)
      .setDepth(6);
    const barFill = this.add.rectangle(w / 2 - 166, h - 108, 4, 12, 0xffbe55)
      .setOrigin(0, 0.5)
      .setDepth(7);
    const title = this.add.text(w / 2, h - 148, 'Колдовство — загрузка Лунного края…', {
      fontFamily: '"Philosopher", serif',
      fontSize: '20px',
      color: '#f5ebd6',
      stroke: '#1f140e',
      strokeThickness: 4,
    }).setOrigin(0.5).setDepth(7);

    this.load.once('filecomplete-image-ui_welcome_cover', () => {
      if (!this.textures.exists('ui_welcome_cover')) return;
      coverImg = this.add.image(w / 2, h / 2, 'ui_welcome_cover')
        .setDisplaySize(w, h)
        .setDepth(0);
    });

    this.load.on('progress', (p) => {
      barFill.width = Math.max(4, Math.round(332 * p));
    });
    this.load.on('complete', () => {
      coverImg?.destroy();
      shade.destroy();
      barBg.destroy();
      barFill.destroy();
      title.destroy();
    });

    // Грузим обложку первой, чтобы экран загрузки мгновенно стал атмосферным
    const coverEntry = manifest.assets.ui_welcome_cover;
    if (coverEntry) {
      this.load.image('ui_welcome_cover', coverEntry.path);
    }

    for (const [key, entry] of Object.entries(manifest.assets)) {
      if (key === 'ui_welcome_cover' || SPELL_ART_KEYS.has(key)) continue;
      // Картины полян грузит GladeScene при входе (lazy): старт игры на телефоне не ждёт их
      if (entry.lazy) continue;
      if (WALK_SHEETS.includes(key)) {
        // Герой из пакета арта ходит одной позой: старый покадровый лист не нужен
        const gender = key.includes('warlock') ? 'warlock' : 'witch';
        if (manifest.assets[`hero_${gender}_down`]?.walk === 'still') continue;
        this.load.spritesheet(key, entry.path, { frameWidth: 166, frameHeight: 240 });
      } else {
        this.load.image(key, entry.path);
      }
    }
  }

  create() {
    audioAnchors.installUnlock();
    installSpellArt(this.textures);
    this._registerWalkAnims();

    const devGo = this.registry.get('devGo');
    if (devGo) {
      this.scene.start(devGo.scene, devGo.data);
      return;
    }
    const loc = gameState.data.worldState.currentLocation;
    if (gameState.data.onboardingStep >= 4 && loc && loc.startsWith('glade_')) {
      this.scene.start('GladeScene', { gladeId: loc });
    } else if (gameState.data.onboardingStep >= 4 && loc === 'village') {
      this.scene.start('VillageScene');
    } else {
      this.scene.start('HubScene');
    }
  }

  _registerWalkAnims() {
    const map = [
      ['witch_walk_down', 'hero_witch_walk_down'],
      ['witch_walk_side', 'hero_witch_walk_side'],
      ['witch_walk_up', 'hero_witch_walk_up'],
      ['warlock_walk_down', 'hero_warlock_walk_down'],
      ['warlock_walk_side', 'hero_warlock_walk_side'],
      ['warlock_walk_up', 'hero_warlock_walk_up'],
    ];
    for (const [animKey, sheetKey] of map) {
      if (this.anims.exists(animKey) || !this.textures.exists(sheetKey)) continue;
      this.anims.create({
        key: animKey,
        frames: this.anims.generateFrameNumbers(sheetKey, { start: 0, end: 7 }),
        frameRate: 11,
        repeat: -1,
      });
    }
  }
}
