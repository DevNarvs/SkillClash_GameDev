import Phaser from 'phaser';
import { SpriteGenerator } from '../sprites/SpriteGenerator';
import { generateKaelSprites } from '../sprites/KaelSprite';
import { generateZynSprites } from '../sprites/ZynSprite';
import { generatePipSprites } from '../sprites/PipSprite';
import { generateMorraxSprites } from '../sprites/MorraxSprite';
import { generateSoraSprites } from '../sprites/SoraSprite';
import { generateArenaSprites } from '../sprites/ArenaSprite';
import { GAME_WIDTH, GAME_HEIGHT } from '../config/GameConfig';

export class BootScene extends Phaser.Scene {
  private ready = false;
  private waitFrames = 0;

  constructor() {
    super('BootScene');
  }

  create(): void {
    this.add.text(
      GAME_WIDTH / 2,
      GAME_HEIGHT / 2,
      'LOADING...',
      {
        fontFamily: '"Press Start 2P"',
        fontSize: '16px',
        color: '#ffffff',
      }
    ).setOrigin(0.5);

    const gen = new SpriteGenerator(this);

    generateKaelSprites(gen);
    generateZynSprites(gen);
    generatePipSprites(gen);
    generateMorraxSprites(gen);
    generateSoraSprites(gen);
    generateArenaSprites(gen);
    this.generateCommonTextures(gen);

    // Use setTimeout as fallback since requestAnimationFrame may be throttled
    // in background tabs
    setTimeout(() => {
      this.scene.start('TitleScene');
    }, 300);

    this.ready = true;
    this.waitFrames = 0;
  }

  update(): void {
    if (this.ready) {
      this.waitFrames++;
      // Wait a few frames so the loading text renders, then transition
      if (this.waitFrames > 10) {
        this.ready = false;
        this.scene.start('TitleScene');
      }
    }
  }

  private generateCommonTextures(gen: SpriteGenerator): void {
    gen.generateCircleTexture('particle-white', 2, '#ffffff');
    gen.generateCircleTexture('particle-red', 2, '#e74c3c');
    gen.generateCircleTexture('particle-orange', 2, '#e67e22');
    gen.generateCircleTexture('particle-yellow', 2, '#f1c40f');
    gen.generateCircleTexture('particle-cyan', 2, '#00d4ff');
    gen.generateCircleTexture('particle-purple', 2, '#8e44ad');
    gen.generateCircleTexture('particle-green', 2, '#2ecc71');
    gen.generateCircleTexture('particle-blue', 2, '#3498db');
    gen.generateCircleTexture('particle-large-white', 4, '#ffffff');
    gen.generateCircleTexture('particle-large-red', 4, '#e74c3c');
    gen.generateCircleTexture('projectile-default', 3, '#ffffff');
    gen.generateCircleTexture('projectile-fire', 3, '#e67e22');
    gen.generateCircleTexture('projectile-void', 3, '#8e44ad');
    gen.generateCircleTexture('projectile-lightning', 3, '#f1c40f');
    gen.generateCircleTexture('projectile-gear', 3, '#d4a017');
    gen.generateRectTexture('hp-bar-bg', 200, 16, '#1a1a1a');
    gen.generateRectTexture('hp-bar-fill', 200, 16, '#2ecc71');
    gen.generateRectTexture('hp-bar-damage', 200, 16, '#e74c3c');
    gen.generateRectTexture('ult-bar-bg', 200, 8, '#1a1a1a');
    gen.generateRectTexture('ult-bar-fill', 200, 8, '#f1c40f');
    gen.generateRectTexture('cooldown-overlay', 40, 40, '#000000');
  }
}
