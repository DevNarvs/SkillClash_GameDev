/**
 * Base timer that tracks elapsed time against a fixed duration.
 * Counts UP from 0 toward the duration.
 * All delta values are in milliseconds (Phaser convention).
 */
export class Timer {
  protected _elapsed: number = 0;
  protected _duration: number;
  protected _running: boolean = false;

  /** @param duration Duration in seconds. */
  constructor(duration: number) {
    this._duration = duration;
  }

  /** Total time elapsed in seconds. */
  get elapsed(): number {
    return this._elapsed;
  }

  /** Target duration in seconds. */
  get duration(): number {
    return this._duration;
  }

  /** True once elapsed >= duration. */
  get isComplete(): boolean {
    return this._elapsed >= this._duration;
  }

  /** Progress from 0 (just started) to 1 (complete). */
  get progress(): number {
    if (this._duration <= 0) return 1;
    return Math.min(this._elapsed / this._duration, 1);
  }

  /**
   * Advance the timer.
   * @param delta Time step in milliseconds (from Phaser scene update).
   */
  update(delta: number): void {
    if (!this._running || this.isComplete) return;
    this._elapsed += delta / 1000;

    if (this._elapsed > this._duration) {
      this._elapsed = this._duration;
    }
  }

  /** Reset elapsed to 0 and stop the timer. */
  reset(): void {
    this._elapsed = 0;
    this._running = false;
  }

  /** Start (or resume) the timer. */
  start(): void {
    this._running = true;
  }

  /** Seconds remaining until completion. */
  getRemainingTime(): number {
    return Math.max(this._duration - this._elapsed, 0);
  }
}

/**
 * A cooldown timer that can be queried for readiness.
 * Starts complete (ready) so the first use is immediate.
 * After triggering, it counts toward the cooldown duration
 * and becomes ready again once complete.
 */
export class CooldownTimer extends Timer {
  constructor(duration: number) {
    super(duration);
    // Start fully elapsed so the ability is ready immediately
    this._elapsed = duration;
  }

  /** True when the cooldown has finished and the ability can be used. */
  get isReady(): boolean {
    return this.isComplete;
  }

  /**
   * Trigger the cooldown: resets elapsed to 0 and starts counting.
   * Call this when the player uses an ability.
   */
  trigger(): void {
    this._elapsed = 0;
    this._running = true;
  }

  /** Override update to auto-stop when complete. */
  update(delta: number): void {
    if (!this._running) return;
    this._elapsed += delta / 1000;

    if (this._elapsed >= this._duration) {
      this._elapsed = this._duration;
      this._running = false;
    }
  }
}

/**
 * A countdown timer for round clocks and timed events.
 * Counts DOWN from the given duration toward 0.
 */
export class CountdownTimer extends Timer {
  /**
   * Advance the countdown.
   * @param delta Time step in milliseconds.
   */
  update(delta: number): void {
    if (!this._running || this.isExpired) return;
    this._elapsed += delta / 1000;

    if (this._elapsed > this._duration) {
      this._elapsed = this._duration;
    }
  }

  /** True when the countdown has reached zero. */
  get isExpired(): boolean {
    return this._elapsed >= this._duration;
  }

  /** Seconds remaining, suitable for display (always >= 0). */
  getRemainingSeconds(): number {
    return Math.max(this._duration - this._elapsed, 0);
  }

  /** Progress from 0 (full time left) to 1 (expired). */
  get progress(): number {
    if (this._duration <= 0) return 1;
    return Math.min(this._elapsed / this._duration, 1);
  }
}
