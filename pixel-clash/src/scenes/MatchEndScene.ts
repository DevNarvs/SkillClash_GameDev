import Phaser from 'phaser';
import {
  GAME_WIDTH,
  GAME_HEIGHT,
  SPRITE_SCALE,
} from '../config/GameConfig';
import {
  CHARACTERS,
  CharacterId,
} from '../config/BalanceConfig';

/**
 * Data passed from RoundEndScene when the match is decided.
 */
interface MatchEndData {
  winner: 1 | 2;
  p1Char: CharacterId;
  p2Char: CharacterId;
  p1Rounds: number;
  p2Rounds: number;
}

/**
 * MatchEndScene - Final results screen shown after a player wins the match.
 * Displays the winner, their character, score, and rematch/character select options.
 */
export class MatchEndScene extends Phaser.Scene {
  private matchData!: MatchEndData;
  private fireworks: { graphic: Phaser.GameObjects.Arc; vx: number; vy: number; gravity: number; life: number }[] = [];
  private fireworkTimer: number = 0;

  constructor() {
    super('MatchEndScene');
  }

  init(data: MatchEndData): void {
    this.matchData= data;
  }

  create(): void {
    this.fireworks = [];
    this.fireworkTimer = 0;

    // Fade in
    this.cameras.main.fadeIn(500, 0, 0, 0);
    this.cameras.main.setBackgroundColor('#050510');

    const winnerNum = this.matchData.winner;
    const winnerColor = winnerNum === 1 ? '#00ffff' : '#ff44ff';
    const winnerColorHex = winnerNum === 1 ? 0x00ffff : 0xff44ff;
    const winnerCharId = winnerNum === 1 ? this.matchData.p1Char : this.matchData.p2Char;
    const winnerConfig = CHARACTERS[winnerCharId];

    // --- Decorative background glow ---
    const bgGlow = this.add.graphics();
    bgGlow.fillStyle(winnerColorHex, 0.05);
    bgGlow.fillCircle(GAME_WIDTH / 2, GAME_HEIGHT / 2, 300);
    bgGlow.setDepth(0);

    // --- "PLAYER X WINS THE MATCH!" ---
    const winnerText = this.add.text(
      GAME_WIDTH / 2,
      80,
      `PLAYER ${winnerNum}`,
      {
        fontFamily: '"Press Start 2P"',
        fontSize: '28px',
        color: winnerColor,
        shadow: {
          offsetX: 0,
          offsetY: 0,
          color: winnerColor,
          blur: 20,
          stroke: true,
          fill: true,
        },
      }
    );
    winnerText.setOrigin(0.5);
    winnerText.setDepth(10);

    const winsText = this.add.text(
      GAME_WIDTH / 2,
      120,
      'WINS THE MATCH!',
      {
        fontFamily: '"Press Start 2P"',
        fontSize: '20px',
        color: '#ffffff',
        shadow: {
          offsetX: 0,
          offsetY: 0,
          color: winnerColor,
          blur: 12,
          stroke: true,
          fill: true,
        },
      }
    );
    winsText.setOrigin(0.5);
    winsText.setDepth(10);

    // Pulse animation on win text
    this.tweens.add({
      targets: [winnerText, winsText],
      scale: 1.05,
      duration: 800,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // --- Winner character sprite (large, centered) ---
    const spriteY = 280;
    const textureKey = `${winnerCharId}-idle-down`;
    if (this.textures.exists(textureKey)) {
      const charSprite = this.add.image(GAME_WIDTH / 2, spriteY, textureKey);
      charSprite.setScale(SPRITE_SCALE * 2); // Double size for victory display
      charSprite.setDepth(10);

      // Gentle floating animation
      this.tweens.add({
        targets: charSprite,
        y: spriteY - 8,
        duration: 1200,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    // --- Character name ---
    const charNameText = this.add.text(
      GAME_WIDTH / 2,
      spriteY + 60,
      winnerConfig.name,
      {
        fontFamily: '"Press Start 2P"',
        fontSize: '10px',
        color: winnerColor,
      }
    );
    charNameText.setOrigin(0.5);
    charNameText.setDepth(10);

    // --- Score display ---
    const scoreText = this.add.text(
      GAME_WIDTH / 2,
      420,
      `P1  ${this.matchData.p1Rounds}  -  ${this.matchData.p2Rounds}  P2`,
      {
        fontFamily: '"Press Start 2P"',
        fontSize: '16px',
        color: '#ffffff',
      }
    );
    scoreText.setOrigin(0.5);
    scoreText.setDepth(10);

    // --- P1 / P2 character labels under score ---
    const p1CharLabel = this.add.text(
      GAME_WIDTH / 2 - 100,
      450,
      CHARACTERS[this.matchData.p1Char].name.split(' ')[0],
      {
        fontFamily: '"Press Start 2P"',
        fontSize: '7px',
        color: '#00ffff',
      }
    );
    p1CharLabel.setOrigin(0.5);
    p1CharLabel.setDepth(10);

    const p2CharLabel = this.add.text(
      GAME_WIDTH / 2 + 100,
      450,
      CHARACTERS[this.matchData.p2Char].name.split(' ')[0],
      {
        fontFamily: '"Press Start 2P"',
        fontSize: '7px',
        color: '#ff44ff',
      }
    );
    p2CharLabel.setOrigin(0.5);
    p2CharLabel.setDepth(10);

    // --- Options ---
    const rematchText = this.add.text(
      GAME_WIDTH / 2,
      530,
      'Press ENTER for REMATCH',
      {
        fontFamily: '"Press Start 2P"',
        fontSize: '11px',
        color: '#ffffff',
      }
    );
    rematchText.setOrigin(0.5);
    rematchText.setDepth(10);

    // Blink effect
    this.tweens.add({
      targets: rematchText,
      alpha: 0.3,
      duration: 600,
      yoyo: true,
      repeat: -1,
    });

    const charSelectText = this.add.text(
      GAME_WIDTH / 2,
      560,
      'Press BACKSPACE for CHARACTER SELECT',
      {
        fontFamily: '"Press Start 2P"',
        fontSize: '9px',
        color: '#888888',
      }
    );
    charSelectText.setOrigin(0.5);
    charSelectText.setDepth(10);

    // --- Decorative border ---
    this.drawDecorativeBorder(winnerColorHex);

    // --- Input listeners ---
    if (this.input.keyboard) {
      this.input.keyboard.on('keydown-ENTER', () => {
        this.transitionToScene('BattleScene', {
          p1: this.matchData.p1Char,
          p2: this.matchData.p2Char,
        });
      });

      this.input.keyboard.on('keydown-BACKSPACE', () => {
        this.transitionToScene('CharSelectScene', {});
      });
    }
  }

  update(_time: number, delta: number): void {
    // Spawn fireworks periodically
    this.fireworkTimer += delta;
    if (this.fireworkTimer > 400) {
      this.fireworkTimer = 0;
      this.spawnFirework();
    }

    // Update firework particles
    for (let i = this.fireworks.length - 1; i >= 0; i--) {
      const p = this.fireworks[i];
      p.graphic.x += p.vx;
      p.graphic.y += p.vy;
      p.vy += p.gravity;
      p.life -= delta / 1000;
      p.graphic.setAlpha(Math.max(0, p.life));

      if (p.life <= 0) {
        p.graphic.destroy();
        this.fireworks.splice(i, 1);
      }
    }
  }

  // -----------------------------------------------------------------------
  // Visual effects
  // -----------------------------------------------------------------------

  private spawnFirework(): void {
    const x = Phaser.Math.Between(100, GAME_WIDTH - 100);
    const y = Phaser.Math.Between(50, GAME_HEIGHT / 2);
    const winnerColorHex = this.matchData.winner === 1 ? 0x00ffff : 0xff44ff;
    const colors = [winnerColorHex, 0xf1c40f, 0xffffff, 0xe74c3c, 0x2ecc71];

    const particleCount = Phaser.Math.Between(8, 16);
    for (let i = 0; i < particleCount; i++) {
      const angle = (i / particleCount) * Math.PI * 2;
      const speed = Phaser.Math.FloatBetween(1, 3);
      const color = colors[Phaser.Math.Between(0, colors.length - 1)];
      const size = Phaser.Math.Between(1, 3);

      const graphic = this.add.circle(x, y, size, color, 1);
      graphic.setDepth(5);

      this.fireworks.push({
        graphic,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        gravity: 0.04,
        life: Phaser.Math.FloatBetween(0.8, 1.5),
      });
    }
  }

  private drawDecorativeBorder(accentColor: number): void {
    const g = this.add.graphics();
    g.setDepth(1);

    const margin = 15;

    // Outer border
    g.lineStyle(2, accentColor, 0.3);
    g.strokeRect(margin, margin, GAME_WIDTH - margin * 2, GAME_HEIGHT - margin * 2);

    // Corner accents
    const cornerSize = 8;
    const corners = [
      { x: margin, y: margin },
      { x: GAME_WIDTH - margin - cornerSize, y: margin },
      { x: margin, y: GAME_HEIGHT - margin - cornerSize },
      { x: GAME_WIDTH - margin - cornerSize, y: GAME_HEIGHT - margin - cornerSize },
    ];

    for (const corner of corners) {
      g.fillStyle(accentColor, 0.4);
      g.fillRect(corner.x, corner.y, cornerSize, cornerSize);
    }

    // Accent lines along sides
    for (let i = 0; i < 15; i++) {
      const lx = margin + 20 + i * ((GAME_WIDTH - margin * 2 - 40) / 14);
      g.fillStyle(accentColor, 0.1);
      g.fillRect(lx, margin + 2, 2, 2);
      g.fillRect(lx, GAME_HEIGHT - margin - 4, 2, 2);
    }
  }

  // -----------------------------------------------------------------------
  // Transition
  // -----------------------------------------------------------------------

  private transitionToScene(sceneName: string, data: object): void {
    // Prevent double transition
    if (this.input.keyboard) {
      this.input.keyboard.removeAllListeners();
    }

    this.cameras.main.fadeOut(500, 0, 0, 0);

    this.cameras.main.once(
      Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE,
      () => {
        this.scene.start(sceneName, data);
      }
    );
  }
}
