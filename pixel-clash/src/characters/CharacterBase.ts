import Phaser from 'phaser';
import { Player, PlayerState } from '../entities/Player';
import { Projectile } from '../entities/Projectile';
import { PhysicsSystem } from '../systems/PhysicsSystem';
import { Direction, DIRECTION_VECTORS, TILE_SIZE, ARENA_OFFSET_X, ARENA_OFFSET_Y } from '../config/GameConfig';
import { CharacterConfig } from '../config/BalanceConfig';

// ---------------------------------------------------------------------------
// Particle system interface
// ---------------------------------------------------------------------------
// The actual ParticleSystem class will implement this interface.
// Defined here so character classes can reference it without circular deps.

export interface ParticleSystem {
  /** Emit a burst of particles at a world (pixel) position. */
  emit(
    x: number,
    y: number,
    color: number,
    count: number,
    options?: {
      speedMin?: number;
      speedMax?: number;
      lifespanMin?: number;
      lifespanMax?: number;
      sizeMin?: number;
      sizeMax?: number;
      angle?: number;       // degrees, centre of emission arc
      spread?: number;      // degrees, half-width of arc
      gravity?: number;
    },
  ): void;
}

// ---------------------------------------------------------------------------
// Zone data returned by abilities that create persistent area effects
// ---------------------------------------------------------------------------

export interface ZoneData {
  x: number;
  y: number;
  radius: number;
  duration: number;        // seconds
  elapsed: number;         // seconds elapsed (start at 0)
  dps: number;             // damage per second to enemies inside
  pullStrength: number;    // tiles per second toward centre (0 = no pull)
  sourcePlayer: number;    // 1 or 2
  color: number;           // visual color
}

// ---------------------------------------------------------------------------
// Mine data returned by Pip's abilities
// ---------------------------------------------------------------------------

export interface MineData {
  x: number;
  y: number;
  damage: number;
  active: boolean;
  sourcePlayer: number;
}

// ---------------------------------------------------------------------------
// Lightning strike data returned by Sora's ultimate
// ---------------------------------------------------------------------------

export interface LightningStrikeData {
  x: number;
  y: number;
  delay: number;       // seconds before strike
  damage: number;
  struck: boolean;
  sourcePlayer: number;
}

// ---------------------------------------------------------------------------
// Result types for ability methods
// ---------------------------------------------------------------------------

export interface AbilityResult {
  hit: boolean;
  damageDealt: number;
  projectile?: Projectile;
  zone?: ZoneData;
  mines?: MineData[];
  lightningStrikes?: LightningStrikeData[];
}

// ---------------------------------------------------------------------------
// Abstract character base class
// ---------------------------------------------------------------------------

export abstract class CharacterBase {
  protected config: CharacterConfig;

  constructor(config: CharacterConfig) {
    this.config = config;
  }

  // -------------------------------------------------------------------------
  // Abstract methods -- each character must implement
  // -------------------------------------------------------------------------

  abstract skill1(
    scene: Phaser.Scene,
    caster: Player,
    target: Player,
    physics: PhysicsSystem,
    particles: ParticleSystem,
  ): AbilityResult;

  abstract skill2(
    scene: Phaser.Scene,
    caster: Player,
    target: Player,
    physics: PhysicsSystem,
    particles: ParticleSystem,
  ): AbilityResult;

  abstract ultimate(
    scene: Phaser.Scene,
    caster: Player,
    target: Player,
    physics: PhysicsSystem,
    particles: ParticleSystem,
  ): AbilityResult;

  // -------------------------------------------------------------------------
  // Shared implementations
  // -------------------------------------------------------------------------

  /**
   * Dodge: move the caster a number of tiles in their facing direction,
   * grant invincibility frames, and emit trail particles.
   */
  dodge(
    caster: Player,
    physics: PhysicsSystem,
    particles: ParticleSystem,
  ): void {
    const dodgeCfg = this.config.dodge;
    const origin = { x: caster.gridX, y: caster.gridY };

    // Find the farthest walkable tile in the facing direction
    const dest = physics.getTargetTile(
      caster.gridX,
      caster.gridY,
      caster.facing,
      dodgeCfg.distance,
    );

    // Move the caster
    caster.gridX = dest.x;
    caster.gridY = dest.y;
    caster.state = PlayerState.DODGING;

    // Grant invincibility
    caster.setInvincible(dodgeCfg.iFrames);

    // Trail particles along the path
    const originPixelX = ARENA_OFFSET_X + origin.x * TILE_SIZE + TILE_SIZE / 2;
    const originPixelY = ARENA_OFFSET_Y + origin.y * TILE_SIZE + TILE_SIZE / 2;
    const destPixelX = ARENA_OFFSET_X + dest.x * TILE_SIZE + TILE_SIZE / 2;
    const destPixelY = ARENA_OFFSET_Y + dest.y * TILE_SIZE + TILE_SIZE / 2;

    // Emit particles along the dodge trail
    const steps = Math.max(Math.abs(dest.x - origin.x), Math.abs(dest.y - origin.y), 1);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const px = originPixelX + (destPixelX - originPixelX) * t;
      const py = originPixelY + (destPixelY - originPixelY) * t;
      particles.emit(px, py, 0xcccccc, 3, {
        speedMin: 10,
        speedMax: 40,
        lifespanMin: 200,
        lifespanMax: 400,
        sizeMin: 2,
        sizeMax: 4,
      });
    }
  }

  /**
   * Blink: teleport the caster a number of tiles in their facing direction.
   * Emit particles at origin and destination.
   * Override for special blinks (Morrax swap, Sora behind enemy, Pip to mine).
   */
  blink(
    caster: Player,
    target: Player,
    physics: PhysicsSystem,
    particles: ParticleSystem,
  ): void {
    const blinkCfg = this.config.blink;
    const originPixelX = ARENA_OFFSET_X + caster.gridX * TILE_SIZE + TILE_SIZE / 2;
    const originPixelY = ARENA_OFFSET_Y + caster.gridY * TILE_SIZE + TILE_SIZE / 2;

    // Default: teleport in facing direction
    const dest = physics.getTargetTile(
      caster.gridX,
      caster.gridY,
      caster.facing,
      blinkCfg.distance,
    );

    caster.gridX = dest.x;
    caster.gridY = dest.y;
    caster.state = PlayerState.BLINKING;

    const destPixelX = ARENA_OFFSET_X + dest.x * TILE_SIZE + TILE_SIZE / 2;
    const destPixelY = ARENA_OFFSET_Y + dest.y * TILE_SIZE + TILE_SIZE / 2;

    // Particles at origin (disappear puff)
    particles.emit(originPixelX, originPixelY, 0x8888ff, 12, {
      speedMin: 30,
      speedMax: 80,
      lifespanMin: 200,
      lifespanMax: 500,
      sizeMin: 2,
      sizeMax: 5,
      spread: 180,
    });

    // Particles at destination (appear puff)
    particles.emit(destPixelX, destPixelY, 0x8888ff, 12, {
      speedMin: 30,
      speedMax: 80,
      lifespanMin: 200,
      lifespanMax: 500,
      sizeMin: 2,
      sizeMax: 5,
      spread: 180,
    });
  }

  // -------------------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------------------

  /**
   * Apply damage with visual effects and ultimate charge tracking.
   * Returns the actual damage dealt.
   */
  protected applyDamage(
    scene: Phaser.Scene,
    caster: Player,
    target: Player,
    damage: number,
    particles: ParticleSystem,
  ): number {
    const actualDamage = target.takeDamage(damage);

    if (actualDamage > 0) {
      // Hit sparks at the target position
      const targetPixelX = ARENA_OFFSET_X + target.gridX * TILE_SIZE + TILE_SIZE / 2;
      const targetPixelY = ARENA_OFFSET_Y + target.gridY * TILE_SIZE + TILE_SIZE / 2;

      particles.emit(targetPixelX, targetPixelY, 0xffffff, 8, {
        speedMin: 40,
        speedMax: 100,
        lifespanMin: 100,
        lifespanMax: 300,
        sizeMin: 1,
        sizeMax: 3,
        spread: 180,
      });

      // Add ultimate charge to caster (1 charge per successful hit)
      if (caster.ultimateCharge < caster.ultimateChargesNeeded) {
        caster.ultimateCharge++;
      }
    }

    return actualDamage;
  }

  /**
   * Helper to convert a grid position to pixel coordinates (centre of tile).
   */
  protected gridToPixel(gridX: number, gridY: number): { x: number; y: number } {
    return {
      x: ARENA_OFFSET_X + gridX * TILE_SIZE + TILE_SIZE / 2,
      y: ARENA_OFFSET_Y + gridY * TILE_SIZE + TILE_SIZE / 2,
    };
  }

  /**
   * Check whether a target is on any tile in an array of tile positions.
   */
  protected isTargetOnTiles(
    target: Player,
    tiles: { x: number; y: number }[],
  ): boolean {
    return tiles.some((t) => t.x === target.gridX && t.y === target.gridY);
  }
}
