import Phaser from 'phaser';

/**
 * Full-screen shockwave ripple played when a player is eliminated.
 * Creates an expanding circle that fades out, combined with a
 * camera shake and a brief white flash.
 */
export class ShockwaveEffect {
  /**
   * Play the shockwave at the given world position.
   *
   * @param scene  The active Phaser scene.
   * @param x      World X origin of the shockwave.
   * @param y      World Y origin of the shockwave.
   * @param color  Hex colour of the ring (default white).
   */
  static play(
    scene: Phaser.Scene,
    x: number,
    y: number,
    color: number = 0xffffff
  ): void {
    // ── Expanding ring ──
    const gfx = scene.add.graphics().setDepth(180);

    const startRadius = 5;
    const endRadius = 400;
    const duration = 500;

    // We animate a custom object and redraw the circle each frame
    const anim = { radius: startRadius, alpha: 0.6 };

    scene.tweens.add({
      targets: anim,
      radius: endRadius,
      alpha: 0,
      duration,
      ease: 'Quad.easeOut',
      onUpdate: () => {
        gfx.clear();
        gfx.lineStyle(3, color, anim.alpha);
        gfx.strokeCircle(x, y, anim.radius);
      },
      onComplete: () => {
        gfx.destroy();
      },
    });

    // ── Camera shake ──
    scene.cameras.main.shake(300, 0.01);

    // ── Brief white flash ──
    scene.cameras.main.flash(100, 255, 255, 255);
  }
}
