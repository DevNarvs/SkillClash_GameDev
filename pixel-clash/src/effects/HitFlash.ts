import Phaser from 'phaser';

/**
 * White (or custom-colour) flash effect applied to a sprite when
 * a character takes damage.  Uses the Phaser tint API so there is
 * no additional game-object allocation.
 */
export class HitFlash {
  /**
   * Apply a full-white tint to a sprite for a brief duration.
   *
   * @param sprite    The sprite to flash.
   * @param duration  How long the flash lasts in ms (default ~2 frames at 60 fps).
   */
  static apply(sprite: Phaser.GameObjects.Sprite, duration: number = 33): void {
    if (!sprite || !sprite.scene) return;

    sprite.setTintFill(0xffffff);

    sprite.scene.time.delayedCall(duration, () => {
      if (sprite && sprite.active) {
        sprite.clearTint();
      }
    });
  }

  /**
   * Apply a custom-colour tint flash.
   *
   * @param sprite    The sprite to flash.
   * @param color     Hex colour value (e.g. 0xe74c3c for red).
   * @param duration  How long the flash lasts in ms.
   */
  static applyColor(
    sprite: Phaser.GameObjects.Sprite,
    color: number,
    duration: number = 33
  ): void {
    if (!sprite || !sprite.scene) return;

    sprite.setTintFill(color);

    sprite.scene.time.delayedCall(duration, () => {
      if (sprite && sprite.active) {
        sprite.clearTint();
      }
    });
  }
}
