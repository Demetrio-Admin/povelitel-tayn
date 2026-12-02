/**
 * src/v2/scenes/BootScene.js — загрузчик v2.0 по единому манифесту config/assets.manifest.json.
 * Создаёт 8-кадровые анимации ходьбы lunar-v1 и с 1-й секунды запускает HubScene (без экрана логина).
 */

import Phaser from 'phaser';
import manifest from '../../../config/assets.manifest.json';
import { gameState } from '../state/GameState.js';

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

    // Лаконичный прогресс-бар поверх тёмного дуба (пока грузятся ассеты)
    const barBg = this.add.rectangle(w / 2, h / 2 + 120, 320, 18, 0x3b2316)
      .setStrokeStyle(2, 0xd4a44c);
    const barFill = this.add.rectangle(w / 2 - 156, h / 2 + 120, 4, 12, 0xffbe55)
      .setOrigin(0, 0.5);
    const title = this.add.text(w / 2, h / 2 + 78, 'Колдовство — загрузка Лунного края…', {
      fontFamily: '"Philosopher", serif',
      fontSize: '20px',
      color: '#eae2d3',
    }).setOrigin(0.5);

    this.load.on('progress', (p) => {
      barFill.width = Math.max(4, Math.round(312 * p));
    });
    this.load.on('complete', () => {
      barBg.destroy();
      barFill.destroy();
      title.destroy();
    });

    for (const [key, entry] of Object.entries(manifest.assets)) {
      if (WALK_SHEETS.includes(key)) {
        this.load.spritesheet(key, entry.path, { frameWidth: 166, frameHeight: 240 });
      } else {
        this.load.image(key, entry.path);
      }
    }
  }

  create() {
    this._registerWalkAnims();

    const loc = gameState.data.worldState.currentLocation;
    if (gameState.data.onboardingStep >= 4 && loc && loc.startsWith('glade_')) {
      this.scene.start('GladeScene', { gladeId: loc });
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
