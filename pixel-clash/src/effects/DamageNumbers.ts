import Phaser from 'phaser';

const FONT_FAMILY = '"Press Start 2P"';
const DEFAULT_DURATION = 0.8;   // seconds
const RISE_DISTANCE = 30;       // pixels the number floats upward
const POP_SCALE_START = 1.2;
const POP_SCALE_END = 1.0;
const RANDOM_X_RANGE = 10;      // pixels of random horizontal offset

/** Internal bookkeeping for a pooled damage number. */
interface DamageNumber {
  text: Phaser.GameObjects.Text;
  startY: number;
  elapsed: number;
  duration: number;
  active: boolean;
}

/**
 * Object-pooled floating damage numbers that rise and fade out.
 * Pre-allocates text objects so no garbage is created per hit.
 */
export class DamageNumbers {
  private scene: Phaser.Scene;
  private pool: DamageNumber[] = [];
  private poolSize: number;

  /**
   * @param scene     The owning Phaser scene.
   * @param poolSize  How many text objects to pre-allocate (default 20).
   */
  constructor(scene: Phaser.Scene, poolSize: number = 20) {
    this.scene = scene;
    this.poolSize = poolSize;

    // Pre-create the pool
    for (let i = 0; i < this.poolSize; i++) {
      const text = this.scene.add.text(0, 0, '', {
        fontFamily: FONT_FAMILY,
        fontSize: '10px',
        color: '#ffffff',
        stroke: '#000000',
        strokeThickness: 2,
      })
        .setDepth(150)
        .setVisible(false)
        .setOrigin(0.5, 0.5);

      this.pool.push({
        text,
        startY: 0,
        elapsed: 0,
        duration: DEFAULT_DURATION,
        active: false,
      });
    }
  }

  /**
   * Spawn a floating damage number at the given world position.
   *
   * @param x       World X position.
   * @param y       World Y position.
   * @param amount  Damage (or heal) value to display.
   * @param color   CSS colour string. Defaults are contextual:
   *                - `'#ffffff'` for normal damage
   *                - `'#2ecc71'` for heals (pass explicitly)
   *                - `'#e74c3c'` for crits (pass explicitly)
   */
  spawn(x: number, y: number, amount: number, color: string = '#ffffff'): void {
    const entry = this.getInactive();

    // Random horizontal jitter
    const offsetX = Phaser.Math.Between(-RANDOM_X_RANGE, RANDOM_X_RANGE);

    entry.text.setPosition(x + offsetX, y);
    entry.text.setText(amount.toString());
    entry.text.setColor(color);
    entry.text.setAlpha(1);
    entry.text.setScale(POP_SCALE_START);
    entry.text.setVisible(true);

    entry.startY = y;
    entry.elapsed = 0;
    entry.duration = DEFAULT_DURATION;
    entry.active = true;
  }

  /**
   * Advance all active damage numbers (call once per frame).
   *
   * @param delta  Frame delta in milliseconds.
   */
  update(delta: number): void {
    const dt = delta / 1000; // convert to seconds

    for (let i = 0; i < this.pool.length; i++) {
      const entry = this.pool[i];
      if (!entry.active) continue;

      entry.elapsed += dt;
      const progress = Math.min(entry.elapsed / entry.duration, 1);

      // Rise upward
      entry.text.y = entry.startY - RISE_DISTANCE * progress;

      // Fade alpha: 1 -> 0
      entry.text.setAlpha(1 - progress);

      // Pop scale: 1.2 -> 1.0 (ease-out in the first 20%, then hold)
      const scaleProg = Math.min(progress / 0.2, 1);
      const scale = POP_SCALE_START + (POP_SCALE_END - POP_SCALE_START) * scaleProg;
      entry.text.setScale(scale);

      // Deactivate when done
      if (progress >= 1) {
        entry.active = false;
        entry.text.setVisible(false);
      }
    }
  }

  /** Immediately deactivate and hide all numbers. */
  clear(): void {
    for (const entry of this.pool) {
      entry.active = false;
      entry.text.setVisible(false);
    }
  }

  /** Destroy all pooled text objects. */
  destroy(): void {
    for (const entry of this.pool) {
      entry.text.destroy();
    }
    this.pool = [];
  }

  // ──────────────────── internals ────────────────────────────────

  /**
   * Return an inactive pool entry, or recycle the oldest active one
   * if the pool is exhausted.
   */
  private getInactive(): DamageNumber {
    // Prefer an inactive slot
    for (const entry of this.pool) {
      if (!entry.active) return entry;
    }

    // Pool exhausted -- recycle the one with the most elapsed time
    let oldest = this.pool[0];
    for (let i = 1; i < this.pool.length; i++) {
      if (this.pool[i].elapsed > oldest.elapsed) {
        oldest = this.pool[i];
      }
    }
    oldest.active = false;
    oldest.text.setVisible(false);
    return oldest;
  }
}
