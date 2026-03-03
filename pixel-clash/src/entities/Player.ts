import Phaser from 'phaser';
import {
  Direction,
  TILE_SIZE,
  ARENA_OFFSET_X,
  ARENA_OFFSET_Y,
  SPRITE_SCALE,
  DIRECTION_VECTORS,
  GRID_WIDTH,
  GRID_HEIGHT,
} from '../config/GameConfig';
import { CharacterConfig, CharacterId } from '../config/BalanceConfig';
import { lerp, clamp } from '../utils/MathUtils';

// ---------------------------------------------------------------------------
// Player state machine
// ---------------------------------------------------------------------------

export enum PlayerState {
  IDLE,
  WALKING,
  CASTING,
  DODGING,
  BLINKING,
  STUNNED,
  DEAD,
}

// ---------------------------------------------------------------------------
// Facing direction -> animation suffix mapping
// ---------------------------------------------------------------------------

const FACING_SUFFIX: Record<Direction, string> = {
  [Direction.UP]: 'up',
  [Direction.DOWN]: 'down',
  [Direction.LEFT]: 'left',
  [Direction.RIGHT]: 'right',
  [Direction.UP_LEFT]: 'left',
  [Direction.UP_RIGHT]: 'right',
  [Direction.DOWN_LEFT]: 'down',
  [Direction.DOWN_RIGHT]: 'down',
};

// ---------------------------------------------------------------------------
// Player entity
// ---------------------------------------------------------------------------

export class Player {
  // -- Identity --------------------------------------------------------------
  public playerIndex: 1 | 2;
  public characterId: CharacterId;
  public config: CharacterConfig;

  // -- Grid position (logical) -----------------------------------------------
  public gridX: number;
  public gridY: number;

  // -- Visual position (pixel, smoothly interpolated) -------------------------
  public visualX: number;
  public visualY: number;

  // -- Combat -----------------------------------------------------------------
  public hp: number;
  public maxHp: number = 100;
  public state: PlayerState = PlayerState.IDLE;
  public facing: Direction = Direction.DOWN;
  public isInvincible: boolean = false;
  public invincibilityTimer: number = 0;

  // -- Movement ---------------------------------------------------------------
  public speed: number; // tiles per second
  public moveTimer: number = 0; // time accumulator for rate-limiting grid moves

  // -- Sprite -----------------------------------------------------------------
  public sprite: Phaser.GameObjects.Sprite;

  // -- Animation --------------------------------------------------------------
  public currentAnim: string = '';
  public flashTimer: number = 0; // hit flash countdown (seconds)
  public isFlashing: boolean = false;

  // -- Ultimate ---------------------------------------------------------------
  public ultimateCharge: number = 0;
  public ultimateChargesNeeded: number = 4;

  // -- Shield (used by Kael, but available to all players) --------------------
  public shieldActive: boolean = false;
  public shieldTimer: number = 0;

  // -- Slow debuff ------------------------------------------------------------
  public slowMultiplier: number = 1;
  public slowTimer: number = 0;

  // ---------------------------------------------------------------------------
  // Constructor
  // ---------------------------------------------------------------------------

  constructor(
    scene: Phaser.Scene,
    playerIndex: 1 | 2,
    characterId: CharacterId,
    config: CharacterConfig,
    startGridX: number,
    startGridY: number,
  ) {
    this.playerIndex = playerIndex;
    this.characterId = characterId;
    this.config = config;

    // Grid position
    this.gridX = startGridX;
    this.gridY = startGridY;

    // Combat stats from config
    this.hp = this.maxHp;
    this.speed = config.speed;
    this.ultimateChargesNeeded = config.ultimate.chargesNeeded ?? 4;

    // Calculate initial visual (pixel) position from grid coordinates
    this.visualX = ARENA_OFFSET_X + startGridX * TILE_SIZE + TILE_SIZE / 2;
    this.visualY = ARENA_OFFSET_Y + startGridY * TILE_SIZE + TILE_SIZE / 2;

    // Create sprite at the calculated visual position
    this.sprite = scene.add.sprite(this.visualX, this.visualY, `${characterId}-idle-down`);
    this.sprite.setScale(SPRITE_SCALE);
    this.sprite.setOrigin(0.5, 0.5);

    // Default facing for P1 vs P2
    this.facing = playerIndex === 1 ? Direction.RIGHT : Direction.LEFT;
  }

  // ---------------------------------------------------------------------------
  // Movement
  // ---------------------------------------------------------------------------

  /**
   * Attempt to move one tile in the given direction.
   * Returns true if the move succeeds (tile is in bounds, not a wall, not
   * occupied by the other player, and the move-rate cooldown has expired).
   */
  tryMove(direction: Direction, otherPlayer: Player, walls: boolean[][]): boolean {
    // Rate-limit: moves are gated by speed (1/speed seconds between moves)
    if (this.moveTimer > 0) {
      return false;
    }

    // Cannot move while stunned, casting, dodging, blinking, or dead
    if (
      this.state === PlayerState.STUNNED ||
      this.state === PlayerState.CASTING ||
      this.state === PlayerState.DODGING ||
      this.state === PlayerState.BLINKING ||
      this.state === PlayerState.DEAD
    ) {
      return false;
    }

    const vec = DIRECTION_VECTORS[direction];
    const targetX = this.gridX + vec.x;
    const targetY = this.gridY + vec.y;

    // Bounds check
    if (targetX < 0 || targetX >= GRID_WIDTH || targetY < 0 || targetY >= GRID_HEIGHT) {
      return false;
    }

    // Wall check
    if (walls[targetY] && walls[targetY][targetX]) {
      return false;
    }

    // Other player collision
    if (otherPlayer.gridX === targetX && otherPlayer.gridY === targetY) {
      return false;
    }

    // Move succeeded
    this.gridX = targetX;
    this.gridY = targetY;
    this.state = PlayerState.WALKING;
    this.facing = direction;

    // Apply move rate cooldown (affected by slow debuff)
    const effectiveSpeed = this.speed * this.slowMultiplier;
    this.moveTimer = effectiveSpeed > 0 ? 1 / effectiveSpeed : 0.25;

    return true;
  }

  // ---------------------------------------------------------------------------
  // Combat
  // ---------------------------------------------------------------------------

  /**
   * Apply damage to the player.
   * Returns the actual damage dealt (0 if invincible).
   */
  takeDamage(amount: number): number {
    if (this.isInvincible || this.state === PlayerState.DEAD) {
      return 0;
    }

    // Shield block check (Kael Ember Shield)
    if (this.shieldActive) {
      this.shieldActive = false;
      this.shieldTimer = 0;
      return 0; // damage was blocked; reflect logic is handled by the character class
    }

    const actualDamage = Math.min(amount, this.hp);
    this.hp = clamp(this.hp - amount, 0, this.maxHp);

    // Trigger hit flash
    this.flashTimer = 0.1;
    this.isFlashing = true;

    if (this.hp <= 0) {
      this.state = PlayerState.DEAD;
    }

    return actualDamage;
  }

  /**
   * Heal the player, clamping to maxHp.
   */
  heal(amount: number): void {
    if (this.state === PlayerState.DEAD) return;
    this.hp = clamp(this.hp + amount, 0, this.maxHp);
  }

  /**
   * Grant invincibility for a duration (in seconds).
   */
  setInvincible(duration: number): void {
    this.isInvincible = true;
    this.invincibilityTimer = duration;
  }

  /**
   * Returns true if the player is dead.
   */
  isDead(): boolean {
    return this.hp <= 0 || this.state === PlayerState.DEAD;
  }

  /**
   * Apply a slow debuff to this player.
   * @param multiplier Speed multiplier (e.g. 0.5 = half speed).
   * @param duration   Duration in seconds.
   */
  applySlow(multiplier: number, duration: number): void {
    this.slowMultiplier = multiplier;
    this.slowTimer = duration;
  }

  /**
   * Stun the player for a duration (in seconds).
   */
  stun(duration: number): void {
    if (this.state === PlayerState.DEAD) return;
    this.state = PlayerState.STUNNED;
    this.moveTimer = duration; // prevent movement for stun duration
  }

  // ---------------------------------------------------------------------------
  // Frame update
  // ---------------------------------------------------------------------------

  /**
   * Per-frame visual and timer update.
   * @param delta Frame delta in milliseconds (from Phaser).
   */
  update(delta: number): void {
    const dt = delta / 1000; // convert to seconds

    // -- Move timer -----------------------------------------------------------
    if (this.moveTimer > 0) {
      this.moveTimer -= dt;
      if (this.moveTimer <= 0) {
        this.moveTimer = 0;
        // Return to idle once movement cooldown expires
        if (this.state === PlayerState.WALKING) {
          this.state = PlayerState.IDLE;
        }
      }
    }

    // -- Stun timer -----------------------------------------------------------
    if (this.state === PlayerState.STUNNED && this.moveTimer <= 0) {
      this.state = PlayerState.IDLE;
    }

    // -- Slow debuff timer ----------------------------------------------------
    if (this.slowTimer > 0) {
      this.slowTimer -= dt;
      if (this.slowTimer <= 0) {
        this.slowTimer = 0;
        this.slowMultiplier = 1;
      }
    }

    // -- Shield timer ---------------------------------------------------------
    if (this.shieldActive) {
      this.shieldTimer -= dt;
      if (this.shieldTimer <= 0) {
        this.shieldActive = false;
        this.shieldTimer = 0;
      }
    }

    // -- Smooth visual interpolation toward grid position ---------------------
    const targetX = ARENA_OFFSET_X + this.gridX * TILE_SIZE + TILE_SIZE / 2;
    const targetY = ARENA_OFFSET_Y + this.gridY * TILE_SIZE + TILE_SIZE / 2;

    // Use a smoothing factor that gives responsive but smooth movement
    const smoothFactor = clamp(12 * dt, 0, 1);
    this.visualX = lerp(this.visualX, targetX, smoothFactor);
    this.visualY = lerp(this.visualY, targetY, smoothFactor);

    // Snap if very close to prevent eternal micro-drift
    if (Math.abs(this.visualX - targetX) < 0.5) this.visualX = targetX;
    if (Math.abs(this.visualY - targetY) < 0.5) this.visualY = targetY;

    // Update sprite world position
    this.sprite.setPosition(this.visualX, this.visualY);

    // -- Invincibility --------------------------------------------------------
    if (this.isInvincible) {
      this.invincibilityTimer -= dt;
      // Blink sprite alpha for visual feedback (toggle every ~60ms)
      this.sprite.setAlpha(Math.sin(this.invincibilityTimer * 50) > 0 ? 1 : 0.3);

      if (this.invincibilityTimer <= 0) {
        this.isInvincible = false;
        this.invincibilityTimer = 0;
        this.sprite.setAlpha(1);
      }
    }

    // -- Hit flash ------------------------------------------------------------
    if (this.isFlashing) {
      this.flashTimer -= dt;
      this.sprite.setTint(0xffffff); // white flash

      if (this.flashTimer <= 0) {
        this.flashTimer = 0;
        this.isFlashing = false;
        this.sprite.clearTint();
      }
    }

    // -- Animation ------------------------------------------------------------
    this.updateAnimation();
  }

  // ---------------------------------------------------------------------------
  // Animation helpers
  // ---------------------------------------------------------------------------

  /**
   * Play an animation only if it differs from the currently playing one,
   * preventing restart flicker.
   */
  playAnimation(key: string): void {
    if (this.currentAnim === key) return;
    this.currentAnim = key;

    // Only attempt to play if the animation exists in the animation manager
    if (this.sprite.scene.anims.exists(key)) {
      this.sprite.play(key);
    } else {
      // Fallback: set the texture frame directly (for single-frame textures)
      if (this.sprite.scene.textures.exists(key)) {
        this.sprite.setTexture(key);
      }
    }
  }

  /**
   * Select and play the correct animation based on current state and facing.
   */
  updateAnimation(): void {
    const suffix = FACING_SUFFIX[this.facing];
    const id = this.characterId;

    switch (this.state) {
      case PlayerState.IDLE:
        this.playAnimation(`${id}-idle-${suffix}`);
        break;
      case PlayerState.WALKING:
        this.playAnimation(`${id}-walk-${suffix}`);
        break;
      case PlayerState.CASTING:
        this.playAnimation(`${id}-cast-${suffix}`);
        break;
      case PlayerState.DODGING:
        this.playAnimation(`${id}-dodge-${suffix}`);
        break;
      case PlayerState.BLINKING:
        this.playAnimation(`${id}-blink-${suffix}`);
        break;
      case PlayerState.STUNNED:
        this.playAnimation(`${id}-stun-${suffix}`);
        break;
      case PlayerState.DEAD:
        this.playAnimation(`${id}-dead-${suffix}`);
        break;
    }
  }

  // ---------------------------------------------------------------------------
  // Reset (new round)
  // ---------------------------------------------------------------------------

  /**
   * Reset all state for a new round.
   */
  reset(startGridX: number, startGridY: number): void {
    this.gridX = startGridX;
    this.gridY = startGridY;
    this.visualX = ARENA_OFFSET_X + startGridX * TILE_SIZE + TILE_SIZE / 2;
    this.visualY = ARENA_OFFSET_Y + startGridY * TILE_SIZE + TILE_SIZE / 2;

    this.hp = this.maxHp;
    this.state = PlayerState.IDLE;
    this.facing = this.playerIndex === 1 ? Direction.RIGHT : Direction.LEFT;

    this.isInvincible = false;
    this.invincibilityTimer = 0;
    this.moveTimer = 0;
    this.flashTimer = 0;
    this.isFlashing = false;
    this.ultimateCharge = 0;

    this.shieldActive = false;
    this.shieldTimer = 0;
    this.slowMultiplier = 1;
    this.slowTimer = 0;

    this.sprite.setAlpha(1);
    this.sprite.clearTint();
    this.sprite.setPosition(this.visualX, this.visualY);
    this.sprite.setVisible(true);
  }

  // ---------------------------------------------------------------------------
  // Cleanup
  // ---------------------------------------------------------------------------

  /**
   * Remove the sprite from the scene and clean up references.
   */
  destroy(): void {
    this.sprite.destroy();
  }
}
