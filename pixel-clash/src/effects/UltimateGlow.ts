import Phaser from 'phaser';

/**
 * Pulsing glow outline rendered around a character sprite when
 * their ultimate ability is fully charged.
 *
 * Uses a Phaser Graphics object to draw a rounded-rect stroke
 * that pulses in alpha via a sine wave, giving a breathing-light
 * effect without allocating new objects each frame.
 */
export class UltimateGlow {
  private scene: Phaser.Scene;
  private glowGraphics: Phaser.GameObjects.Graphics;
  private isActive: boolean = false;
  private pulseTime: number = 0;
  private targetSprite: Phaser.GameObjects.Sprite | null = null;
  private color: number;

  /**
   * @param scene  The owning Phaser scene.
   * @param color  Hex colour for the glow outline (e.g. 0x00d4ff).
   */
  constructor(scene: Phaser.Scene, color: number) {
    this.scene = scene;
    this.color = color;
    this.glowGraphics = scene.add.graphics().setDepth(90);
  }

  /**
   * Begin rendering the glow around the given sprite.
   */
  activate(sprite: Phaser.GameObjects.Sprite): void {
    this.targetSprite = sprite;
    this.isActive = true;
    this.pulseTime = 0;
  }

  /**
   * Stop rendering the glow and clear the graphics.
   */
  deactivate(): void {
    this.isActive = false;
    this.targetSprite = null;
    this.glowGraphics.clear();
  }

  /**
   * Called every frame to redraw the pulsing outline.
   *
   * @param delta  Frame delta in milliseconds.
   */
  update(delta: number): void {
    if (!this.isActive || !this.targetSprite || !this.targetSprite.active) {
      this.glowGraphics.clear();
      return;
    }

    // Advance pulse timer (convert ms -> seconds for the sine wave)
    this.pulseTime += delta / 1000;

    // Sine wave oscillation: maps sin output [-1, 1] to alpha [0.3, 0.8]
    const sinVal = Math.sin(this.pulseTime * 4);          // cycles ~0.6 Hz
    const alpha = 0.3 + (sinVal + 1) * 0.5 * (0.8 - 0.3); // 0.3 .. 0.8

    // Determine bounds of the target sprite
    const bounds = this.targetSprite.getBounds();
    const pad = 4; // extra padding around the sprite

    const rx = bounds.x - pad;
    const ry = bounds.y - pad;
    const rw = bounds.width + pad * 2;
    const rh = bounds.height + pad * 2;
    const cornerRadius = 4;

    // Pulsing line width between 2px and 3px
    const lineWidth = 2 + (sinVal + 1) * 0.5;

    // Redraw
    this.glowGraphics.clear();
    this.glowGraphics.lineStyle(lineWidth, this.color, alpha);
    this.glowGraphics.strokeRoundedRect(rx, ry, rw, rh, cornerRadius);
  }

  /** Destroy the underlying graphics object. */
  destroy(): void {
    this.isActive = false;
    this.targetSprite = null;
    this.glowGraphics.destroy();
  }
}
