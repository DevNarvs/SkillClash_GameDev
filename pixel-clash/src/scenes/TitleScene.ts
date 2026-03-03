import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT } from '../config/GameConfig';
import { CHARACTER_IDS } from '../config/BalanceConfig';
import { SPRITE_SCALE } from '../config/GameConfig';

/**
 * TitleScene - The main title screen with game logo, decorative elements,
 * and a blinking "Press ENTER to Start" prompt.
 */
export class TitleScene extends Phaser.Scene {
  private blinkTimer?: Phaser.Time.TimerEvent;
  private particles: { x: number; y: number; vx: number; vy: number; alpha: number; graphic: Phaser.GameObjects.Arc }[] = [];

  constructor() {
    super('TitleScene');
  }

  create(): void {
    // Fade in from black
    this.cameras.main.fadeIn(500, 0, 0, 0);

    // Dark background
    this.cameras.main.setBackgroundColor('#0a0a0a');

    // --- Pixel art border frame ---
    this.drawBorderFrame();

    // --- Floating corner particles ---
    this.createFloatingParticles();

    // --- Title text with glow ---
    const titleText = this.add.text(
      GAME_WIDTH / 2,
      160,
      'PIXEL CLASH',
      {
        fontFamily: '"Press Start 2P"',
        fontSize: '32px',
        color: '#ffffff',
        shadow: {
          offsetX: 0,
          offsetY: 0,
          color: '#3498db',
          blur: 12,
          stroke: true,
          fill: true,
        },
      }
    );
    titleText.setOrigin(0.5);

    // Subtle floating animation on title
    this.tweens.add({
      targets: titleText,
      y: titleText.y - 6,
      duration: 2000,
      ease: 'Sine.easeInOut',
      yoyo: true,
      repeat: -1,
    });

    // --- Subtitle ---
    const subtitleText = this.add.text(
      GAME_WIDTH / 2,
      210,
      'Top-Down Pixel Art Fighting Game',
      {
        fontFamily: '"Press Start 2P"',
        fontSize: '10px',
        color: '#666666',
      }
    );
    subtitleText.setOrigin(0.5);

    // --- Decorative separator line ---
    const separatorLine = this.add.graphics();
    separatorLine.lineStyle(1, 0x333333);
    separatorLine.lineBetween(200, 240, GAME_WIDTH - 200, 240);

    // --- Character sprite previews ---
    this.createCharacterPreviews();

    // --- Blinking "Press ENTER to Start" ---
    const startText = this.add.text(
      GAME_WIDTH / 2,
      550,
      'Press ENTER to Start',
      {
        fontFamily: '"Press Start 2P"',
        fontSize: '14px',
        color: '#ffffff',
      }
    );
    startText.setOrigin(0.5);

    this.blinkTimer = this.time.addEvent({
      delay: 500,
      loop: true,
      callback: () => {
        startText.setVisible(!startText.visible);
      },
    });

    // --- Controls hint ---
    const controlsText = this.add.text(
      GAME_WIDTH / 2,
      620,
      'P1: WASD + ZXC   |   P2: Arrows + Numpad',
      {
        fontFamily: '"Press Start 2P"',
        fontSize: '7px',
        color: '#444444',
      }
    );
    controlsText.setOrigin(0.5);

    // --- Version text ---
    const versionText = this.add.text(
      GAME_WIDTH - 30,
      GAME_HEIGHT - 20,
      'v0.1',
      {
        fontFamily: '"Press Start 2P"',
        fontSize: '6px',
        color: '#333333',
      }
    );
    versionText.setOrigin(1, 1);

    // --- ENTER key listener ---
    if (this.input.keyboard) {
      this.input.keyboard.once('keydown-ENTER', () => {
        this.transitionToCharSelect();
      });
    }
  }

  update(_time: number, _delta: number): void {
    // Update floating particles
    for (const p of this.particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.alpha += Math.sin(Date.now() * 0.003 + p.x * 0.01) * 0.01;
      p.alpha = Phaser.Math.Clamp(p.alpha, 0.1, 0.6);
      p.graphic.setPosition(p.x, p.y);
      p.graphic.setAlpha(p.alpha);

      // Wrap around screen edges
      if (p.x < -10) p.x = GAME_WIDTH + 10;
      if (p.x > GAME_WIDTH + 10) p.x = -10;
      if (p.y < -10) p.y = GAME_HEIGHT + 10;
      if (p.y > GAME_HEIGHT + 10) p.y = -10;
    }
  }

  /**
   * Draws a pixel-art style border frame around the screen.
   */
  private drawBorderFrame(): void {
    const g = this.add.graphics();
    const borderColor = 0x1a1a2e;
    const accentColor = 0x3498db;
    const margin = 12;

    // Outer border
    g.lineStyle(2, borderColor);
    g.strokeRect(margin, margin, GAME_WIDTH - margin * 2, GAME_HEIGHT - margin * 2);

    // Inner accent border
    g.lineStyle(1, accentColor, 0.3);
    g.strokeRect(margin + 4, margin + 4, GAME_WIDTH - (margin + 4) * 2, GAME_HEIGHT - (margin + 4) * 2);

    // Corner decorations (small pixel squares)
    const cornerSize = 6;
    const corners = [
      { x: margin, y: margin },
      { x: GAME_WIDTH - margin - cornerSize, y: margin },
      { x: margin, y: GAME_HEIGHT - margin - cornerSize },
      { x: GAME_WIDTH - margin - cornerSize, y: GAME_HEIGHT - margin - cornerSize },
    ];

    for (const corner of corners) {
      g.fillStyle(accentColor, 0.5);
      g.fillRect(corner.x, corner.y, cornerSize, cornerSize);
    }

    // Decorative pixel dots along top and bottom edges
    for (let i = 0; i < 20; i++) {
      const x = margin + 20 + i * ((GAME_WIDTH - margin * 2 - 40) / 19);
      g.fillStyle(accentColor, 0.15);
      g.fillRect(x, margin + 1, 2, 2);
      g.fillRect(x, GAME_HEIGHT - margin - 3, 2, 2);
    }
  }

  /**
   * Creates small floating particles in the corners and across the screen.
   */
  private createFloatingParticles(): void {
    this.particles = [];
    const colors = [0x3498db, 0xe74c3c, 0xf1c40f, 0x8e44ad, 0x2ecc71];

    for (let i = 0; i < 30; i++) {
      const x = Phaser.Math.Between(0, GAME_WIDTH);
      const y = Phaser.Math.Between(0, GAME_HEIGHT);
      const color = colors[i % colors.length];
      const alpha = Phaser.Math.FloatBetween(0.1, 0.4);
      const size = Phaser.Math.Between(1, 3);

      const graphic = this.add.circle(x, y, size, color, alpha);
      graphic.setDepth(-1);

      this.particles.push({
        x,
        y,
        vx: Phaser.Math.FloatBetween(-0.3, 0.3),
        vy: Phaser.Math.FloatBetween(-0.2, 0.2),
        alpha,
        graphic,
      });
    }
  }

  /**
   * Shows small character sprite previews animating in a row.
   */
  private createCharacterPreviews(): void {
    const startX = GAME_WIDTH / 2 - (CHARACTER_IDS.length - 1) * 50 / 2;
    const y = 360;

    for (let i = 0; i < CHARACTER_IDS.length; i++) {
      const charId = CHARACTER_IDS[i];
      const x = startX + i * 50;

      // Check if idle-down texture exists for this character
      const textureKey = `${charId}-idle-down`;
      if (this.textures.exists(textureKey)) {
        const sprite = this.add.image(x, y, textureKey);
        sprite.setScale(SPRITE_SCALE);
        sprite.setAlpha(0.7);

        // Staggered floating animation
        this.tweens.add({
          targets: sprite,
          y: y - 8,
          duration: 1500 + i * 200,
          ease: 'Sine.easeInOut',
          yoyo: true,
          repeat: -1,
          delay: i * 150,
        });
      }
    }

    // Label below previews
    const label = this.add.text(GAME_WIDTH / 2, y + 40, 'Choose Your Fighter', {
      fontFamily: '"Press Start 2P"',
      fontSize: '8px',
      color: '#555555',
    });
    label.setOrigin(0.5);
  }

  /**
   * Transitions to the character select screen with a fade effect.
   */
  private transitionToCharSelect(): void {
    // Prevent double-press
    if (this.input.keyboard) {
      this.input.keyboard.removeAllListeners();
    }

    this.cameras.main.fadeOut(600, 0, 0, 0);

    this.cameras.main.once(
      Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE,
      () => {
        if (this.blinkTimer) {
          this.blinkTimer.destroy();
        }
        this.scene.start('CharSelectScene');
      }
    );
  }
}
