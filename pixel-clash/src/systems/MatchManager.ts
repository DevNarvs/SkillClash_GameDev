import Phaser from 'phaser';
import { ROUNDS_TO_WIN, ROUND_TIME } from '../config/GameConfig';

const FONT_FAMILY = '"Press Start 2P"';

/** Snapshot of a single round's outcome. */
export interface RoundResult {
  winner: 1 | 2 | 'tie';
  p1HpRemaining: number;
  p2HpRemaining: number;
  roundNumber: number;
}

/**
 * Tracks rounds, match state, and manages transitions between rounds.
 * Does **not** own any gameplay logic -- it only records outcomes and
 * provides authoritative state about who has won.
 */
export class MatchManager {
  private scene: Phaser.Scene;

  public currentRound: number = 1;
  public p1RoundsWon: number = 0;
  public p2RoundsWon: number = 0;
  public roundTimer: number = ROUND_TIME;
  public isRoundActive: boolean = false;
  public isMatchOver: boolean = false;
  public matchWinner: 1 | 2 | null = null;

  private roundResults: RoundResult[] = [];
  private announcementText: Phaser.GameObjects.Text | null = null;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  // ═══════════════════════ ROUND LIFECYCLE ═══════════════════════

  /** Reset the timer, flag the round as active, and show the announcement. */
  startRound(): void {
    this.roundTimer = ROUND_TIME;
    this.isRoundActive = true;
    this.showRoundAnnouncement(`ROUND ${this.currentRound}`);
  }

  /**
   * Tick the round timer down.
   * @param delta  Frame delta in **milliseconds** (Phaser convention).
   */
  updateTimer(delta: number): void {
    if (!this.isRoundActive) return;

    this.roundTimer -= delta / 1000;

    if (this.roundTimer <= 0) {
      this.roundTimer = 0;
      // Timer ran out -- the scene should call resolveTimeout() and endRound().
    }
  }

  /** Returns true when the timer has expired during an active round. */
  isTimedOut(): boolean {
    return this.isRoundActive && this.roundTimer <= 0;
  }

  // ═══════════════════════ ROUND RESOLUTION ═════════════════════

  /**
   * End the current round and record the result.
   *
   * @param winner  Which player won (1, 2, or 'tie').
   * @param p1Hp    P1 HP at the moment the round ended.
   * @param p2Hp    P2 HP at the moment the round ended.
   */
  endRound(winner: 1 | 2 | 'tie', p1Hp: number, p2Hp: number): void {
    this.isRoundActive = false;

    // Record the result
    const result: RoundResult = {
      winner,
      p1HpRemaining: p1Hp,
      p2HpRemaining: p2Hp,
      roundNumber: this.currentRound,
    };
    this.roundResults.push(result);

    // Award the win
    if (winner === 1) {
      this.p1RoundsWon++;
    } else if (winner === 2) {
      this.p2RoundsWon++;
    }
    // 'tie' awards no win to either player (could trigger sudden death later).

    // Check for match completion
    if (this.isMatchComplete()) {
      this.isMatchOver = true;
      this.matchWinner = this.p1RoundsWon >= ROUNDS_TO_WIN ? 1 : 2;
      this.showRoundAnnouncement(
        this.matchWinner === 1 ? 'PLAYER 1 WINS!' : 'PLAYER 2 WINS!'
      );
    } else {
      // Advance to the next round
      this.currentRound++;
    }
  }

  /**
   * Determine the winner when the timer expires.
   * Higher HP wins; exact tie = 'tie'.
   */
  resolveTimeout(p1Hp: number, p2Hp: number): 1 | 2 | 'tie' {
    if (p1Hp > p2Hp) return 1;
    if (p2Hp > p1Hp) return 2;
    return 'tie';
  }

  // ═══════════════════════ MATCH STATE QUERIES ══════════════════

  /** Has either player accumulated enough round wins? */
  isMatchComplete(): boolean {
    return this.p1RoundsWon >= ROUNDS_TO_WIN || this.p2RoundsWon >= ROUNDS_TO_WIN;
  }

  /** Return the match winner (1 or 2) or null if the match is not yet over. */
  getMatchWinner(): 1 | 2 | null {
    return this.matchWinner;
  }

  /** All recorded round results so far. */
  getRoundResults(): RoundResult[] {
    return [...this.roundResults];
  }

  // ═══════════════════════ RESET ════════════════════════════════

  /** Completely reset for a brand-new match. */
  reset(): void {
    this.currentRound = 1;
    this.p1RoundsWon = 0;
    this.p2RoundsWon = 0;
    this.roundTimer = ROUND_TIME;
    this.isRoundActive = false;
    this.isMatchOver = false;
    this.matchWinner = null;
    this.roundResults = [];

    if (this.announcementText) {
      this.announcementText.destroy();
      this.announcementText = null;
    }
  }

  // ═══════════════════════ ANNOUNCEMENTS ════════════════════════

  /**
   * Display a large centered text that scales in, holds, then fades out.
   */
  private showRoundAnnouncement(message: string): void {
    // Clean up any lingering announcement
    if (this.announcementText) {
      this.announcementText.destroy();
    }

    const cam = this.scene.cameras.main;
    const cx = cam.width / 2;
    const cy = cam.height / 2;

    this.announcementText = this.scene.add.text(cx, cy, message, {
      fontFamily: FONT_FAMILY,
      fontSize: '24px',
      color: '#ffffff',
      stroke: '#000000',
      strokeThickness: 4,
      align: 'center',
    })
      .setOrigin(0.5, 0.5)
      .setDepth(200)
      .setAlpha(0)
      .setScale(0.3);

    // Scale up + fade in, hold, then fade out
    this.scene.tweens.add({
      targets: this.announcementText,
      alpha: 1,
      scaleX: 1,
      scaleY: 1,
      duration: 400,
      ease: 'Back.easeOut',
      hold: 1200,
      yoyo: true,
      onComplete: () => {
        if (this.announcementText) {
          this.announcementText.destroy();
          this.announcementText = null;
        }
      },
    });
  }
}
