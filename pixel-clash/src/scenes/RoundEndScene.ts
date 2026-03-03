import Phaser from 'phaser';
import {
  GAME_WIDTH,
  GAME_HEIGHT,
  ROUNDS_TO_WIN,
} from '../config/GameConfig';
import { CharacterId } from '../config/BalanceConfig';

/**
 * Data passed from BattleScene when a round ends.
 */
interface RoundEndData {
  winner: 1 | 2 | 'tie';
  round: number;
  p1Rounds: number;
  p2Rounds: number;
  p1Char: CharacterId;
  p2Char: CharacterId;
  matchOver: boolean;
}

/**
 * RoundEndScene - Brief overlay shown between rounds.
 * Displays the round winner, round pips, and auto-transitions
 * to the next round or the MatchEndScene.
 */
export class RoundEndScene extends Phaser.Scene {
  private roundData!: RoundEndData;
  private confettiParticles: { graphic: Phaser.GameObjects.Arc; vx: number; vy: number; gravity: number }[] = [];

  constructor() {
    super('RoundEndScene');
  }

  init(data: RoundEndData): void {
    this.roundData = data;
  }

  create(): void {
    this.confettiParticles = [];

    // Fade in
    this.cameras.main.fadeIn(300, 0, 0, 0);

    // Semi-transparent dark overlay
    const overlay = this.add.graphics();
    overlay.fillStyle(0x000000, 0.75);
    overlay.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    overlay.setDepth(0);

    // --- "ROUND X" text at top ---
    const roundText = this.add.text(
      GAME_WIDTH / 2,
      140,
      `ROUND ${this.roundData.round}`,
      {
        fontFamily: '"Press Start 2P"',
        fontSize: '16px',
        color: '#888888',
      }
    );
    roundText.setOrigin(0.5);
    roundText.setDepth(1);

    // --- Winner announcement ---
    let winnerStr: string;
    let winnerColor: string;

    if (this.roundData.winner === 'tie') {
      winnerStr = 'TIE!';
      winnerColor = '#f1c40f';
    } else {
      winnerStr = `PLAYER ${this.roundData.winner} WINS!`;
      winnerColor = this.roundData.winner === 1 ? '#00ffff' : '#ff44ff';
    }

    const winnerText = this.add.text(
      GAME_WIDTH / 2,
      GAME_HEIGHT / 2 - 20,
      winnerStr,
      {
        fontFamily: '"Press Start 2P"',
        fontSize: '24px',
        color: winnerColor,
        shadow: {
          offsetX: 0,
          offsetY: 0,
          color: winnerColor,
          blur: 16,
          stroke: true,
          fill: true,
        },
      }
    );
    winnerText.setOrigin(0.5);
    winnerText.setDepth(1);

    // Scale-in animation
    winnerText.setScale(0.1);
    winnerText.setAlpha(0);
    this.tweens.add({
      targets: winnerText,
      scale: 1,
      alpha: 1,
      duration: 500,
      ease: 'Back.easeOut',
    });

    // --- Round indicator pips ---
    this.createRoundPips();

    // --- Score display ---
    const scoreText = this.add.text(
      GAME_WIDTH / 2,
      GAME_HEIGHT / 2 + 50,
      `P1  ${this.roundData.p1Rounds} - ${this.roundData.p2Rounds}  P2`,
      {
        fontFamily: '"Press Start 2P"',
        fontSize: '14px',
        color: '#ffffff',
      }
    );
    scoreText.setOrigin(0.5);
    scoreText.setDepth(1);

    // --- Confetti particles for winner's color ---
    if (this.roundData.winner !== 'tie') {
      this.spawnConfetti(winnerColor);
    }

    // --- Transition logic ---
    if (this.roundData.matchOver) {
      // Show "Match over" hint
      const matchOverHint = this.add.text(
        GAME_WIDTH / 2,
        GAME_HEIGHT - 100,
        'MATCH DECIDED!',
        {
          fontFamily: '"Press Start 2P"',
          fontSize: '10px',
          color: '#f1c40f',
        }
      );
      matchOverHint.setOrigin(0.5);
      matchOverHint.setDepth(1);

      // Blink
      this.tweens.add({
        targets: matchOverHint,
        alpha: 0.3,
        duration: 500,
        yoyo: true,
        repeat: -1,
      });

      // Auto-transition to MatchEndScene after 2.5s
      this.time.delayedCall(2500, () => {
        this.transitionToScene('MatchEndScene', {
          winner: this.roundData.winner,
          p1Char: this.roundData.p1Char,
          p2Char: this.roundData.p2Char,
          p1Rounds: this.roundData.p1Rounds,
          p2Rounds: this.roundData.p2Rounds,
        });
      });
    } else {
      // Show "Next round" hint
      const nextRoundHint = this.add.text(
        GAME_WIDTH / 2,
        GAME_HEIGHT - 100,
        `NEXT ROUND IN...`,
        {
          fontFamily: '"Press Start 2P"',
          fontSize: '10px',
          color: '#888888',
        }
      );
      nextRoundHint.setOrigin(0.5);
      nextRoundHint.setDepth(1);

      // Auto-transition back to BattleScene after 2s for next round
      this.time.delayedCall(2000, () => {
        this.transitionToScene('BattleScene', {
          p1: this.roundData.p1Char,
          p2: this.roundData.p2Char,
          // Pass along match state so BattleScene can resume
          _roundState: {
            currentRound: this.roundData.round + 1,
            p1RoundsWon: this.roundData.p1Rounds,
            p2RoundsWon: this.roundData.p2Rounds,
          },
        });
      });
    }
  }

  update(_time: number, _delta: number): void {
    // Update confetti
    for (const p of this.confettiParticles) {
      p.graphic.x += p.vx;
      p.graphic.y += p.vy;
      p.vy += p.gravity;
      p.graphic.setAlpha(Math.max(0, p.graphic.alpha - 0.003));

      if (p.graphic.y > GAME_HEIGHT + 20) {
        p.graphic.y = -10;
        p.vy = Phaser.Math.FloatBetween(0.5, 2);
      }
    }
  }

  // -----------------------------------------------------------------------
  // Round pips
  // -----------------------------------------------------------------------

  private createRoundPips(): void {
    const pipSpacing = 20;
    const y = GAME_HEIGHT / 2 + 90;

    // P1 pips (left)
    const p1Label = this.add.text(GAME_WIDTH / 2 - 80, y, 'P1', {
      fontFamily: '"Press Start 2P"',
      fontSize: '8px',
      color: '#00ffff',
    });
    p1Label.setOrigin(0.5);
    p1Label.setDepth(1);

    for (let i = 0; i < ROUNDS_TO_WIN; i++) {
      const pip = this.add.circle(
        GAME_WIDTH / 2 - 50 + i * pipSpacing,
        y,
        6,
        i < this.roundData.p1Rounds ? 0x00ffff : 0x333333,
        1
      );
      pip.setStrokeStyle(1, 0x00ffff);
      pip.setDepth(1);
    }

    // P2 pips (right)
    const p2Label = this.add.text(GAME_WIDTH / 2 + 80, y, 'P2', {
      fontFamily: '"Press Start 2P"',
      fontSize: '8px',
      color: '#ff44ff',
    });
    p2Label.setOrigin(0.5);
    p2Label.setDepth(1);

    for (let i = 0; i < ROUNDS_TO_WIN; i++) {
      const pip = this.add.circle(
        GAME_WIDTH / 2 + 30 + i * pipSpacing,
        y,
        6,
        i < this.roundData.p2Rounds ? 0xff44ff : 0x333333,
        1
      );
      pip.setStrokeStyle(1, 0xff44ff);
      pip.setDepth(1);
    }
  }

  // -----------------------------------------------------------------------
  // Confetti
  // -----------------------------------------------------------------------

  private spawnConfetti(colorHex: string): void {
    const baseColor = Phaser.Display.Color.HexStringToColor(colorHex);
    this.confettiParticles = [];

    for (let i = 0; i < 40; i++) {
      // Vary the confetti colors slightly
      const hue = baseColor.h + Phaser.Math.Between(-20, 20);
      const color = Phaser.Display.Color.HSLToColor(hue / 360, 0.8, 0.6);

      const x = Phaser.Math.Between(100, GAME_WIDTH - 100);
      const y = Phaser.Math.Between(-50, GAME_HEIGHT / 2);
      const size = Phaser.Math.Between(2, 5);

      const graphic = this.add.circle(x, y, size, color.color, 0.8);
      graphic.setDepth(2);

      this.confettiParticles.push({
        graphic,
        vx: Phaser.Math.FloatBetween(-1, 1),
        vy: Phaser.Math.FloatBetween(0.5, 2),
        gravity: 0.03,
      });
    }
  }

  // -----------------------------------------------------------------------
  // Transition
  // -----------------------------------------------------------------------

  private transitionToScene(sceneName: string, data: object): void {
    this.cameras.main.fadeOut(400, 0, 0, 0);

    this.cameras.main.once(
      Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE,
      () => {
        this.scene.start(sceneName, data);
      }
    );
  }
}
