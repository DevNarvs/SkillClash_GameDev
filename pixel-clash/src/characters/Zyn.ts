import Phaser from 'phaser';
import { Player, PlayerState } from '../entities/Player';
import { Projectile, ProjectileConfig } from '../entities/Projectile';
import { PhysicsSystem } from '../systems/PhysicsSystem';
import { TILE_SIZE, DIRECTION_VECTORS } from '../config/GameConfig';
import { CHARACTERS } from '../config/BalanceConfig';
import {
  CharacterBase,
  ParticleSystem,
  AbilityResult,
  ZoneData,
} from './CharacterBase';

// ---------------------------------------------------------------------------
// Zyn the Void Mage -- long-range zone control
// ---------------------------------------------------------------------------

export class Zyn extends CharacterBase {
  constructor() {
    super(CHARACTERS.zyn);
  }

  // -------------------------------------------------------------------------
  // Skill 1 -- Void Bolt
  // -------------------------------------------------------------------------
  // Creates a slow projectile (3 t/s) that deals 22 damage.
  // Pierces through enemies (piercing = true).
  // Purple/cyan coloured.
  // Returns the projectile reference for BattleScene to manage.

  skill1(
    scene: Phaser.Scene,
    caster: Player,
    target: Player,
    physics: PhysicsSystem,
    particles: ParticleSystem,
  ): AbilityResult {
    const damage = this.config.skill1.damage;
    const speed = this.config.skill1.projectileSpeed ?? 3;
    const range = this.config.skill1.range ?? 8;

    // Create and fire the projectile
    const projectile = new Projectile(scene);
    const projectileConfig: ProjectileConfig = {
      damage,
      speed,
      direction: caster.facing,
      range,
      piercing: true,
      bounces: 0,
      sourcePlayer: caster.playerIndex,
      color: 0x8e44ad, // purple
      size: 7,
    };

    projectile.fire(caster.gridX, caster.gridY, projectileConfig);

    // Muzzle flash VFX
    const casterPixel = this.gridToPixel(caster.gridX, caster.gridY);
    particles.emit(casterPixel.x, casterPixel.y, 0x00d4ff, 6, {
      speedMin: 20,
      speedMax: 50,
      lifespanMin: 100,
      lifespanMax: 250,
      sizeMin: 2,
      sizeMax: 4,
      angle: this.facingToAngle(caster.facing),
      spread: 30,
    });

    caster.state = PlayerState.CASTING;

    return { hit: false, damageDealt: 0, projectile };
  }

  // -------------------------------------------------------------------------
  // Skill 2 -- Dark Singularity
  // -------------------------------------------------------------------------
  // Places a void zone 3 tiles in front of the caster.
  // Lasts 1.5 seconds, pulls enemy toward it each frame, deals 8 dps.
  // Returns zone data for BattleScene to track and update.

  skill2(
    scene: Phaser.Scene,
    caster: Player,
    target: Player,
    physics: PhysicsSystem,
    particles: ParticleSystem,
  ): AbilityResult {
    const duration = this.config.skill2.duration ?? 1.5;
    const dps = this.config.skill2.dps ?? 8;
    const radius = this.config.skill2.radius ?? 1;
    const pullDuration = this.config.skill2.pullDuration ?? 1.5;

    // Zone position: 3 tiles in front of the caster
    const vec = DIRECTION_VECTORS[caster.facing];
    const dest = physics.getTargetTile(caster.gridX, caster.gridY, caster.facing, 3);

    const zone: ZoneData = {
      x: dest.x,
      y: dest.y,
      radius,
      duration,
      elapsed: 0,
      dps,
      pullStrength: 2, // tiles per second pull toward centre
      sourcePlayer: caster.playerIndex,
      color: 0x8e44ad,
    };

    // VFX: swirling purple vortex at zone placement
    const zonePixel = this.gridToPixel(dest.x, dest.y);
    particles.emit(zonePixel.x, zonePixel.y, 0x8e44ad, 12, {
      speedMin: 10,
      speedMax: 40,
      lifespanMin: 400,
      lifespanMax: 800,
      sizeMin: 2,
      sizeMax: 5,
      spread: 180,
    });
    particles.emit(zonePixel.x, zonePixel.y, 0x00d4ff, 8, {
      speedMin: 15,
      speedMax: 35,
      lifespanMin: 300,
      lifespanMax: 600,
      sizeMin: 1,
      sizeMax: 3,
      spread: 180,
    });

    caster.state = PlayerState.CASTING;

    return { hit: false, damageDealt: 0, zone };
  }

  // -------------------------------------------------------------------------
  // Ultimate -- Event Horizon
  // -------------------------------------------------------------------------
  // Large 5-tile radius black hole zone for 3 seconds.
  // Strong pull effect + 50 total damage over duration.
  // Massive purple/black particle effect.

  ultimate(
    scene: Phaser.Scene,
    caster: Player,
    target: Player,
    physics: PhysicsSystem,
    particles: ParticleSystem,
  ): AbilityResult {
    const damage = this.config.ultimate.damage;
    const radius = this.config.ultimate.radius ?? 5;
    const duration = this.config.ultimate.duration ?? 3;

    // Zone centred 3 tiles in front of caster (or at caster if no room)
    const dest = physics.getTargetTile(caster.gridX, caster.gridY, caster.facing, 3);

    const zone: ZoneData = {
      x: dest.x,
      y: dest.y,
      radius,
      duration,
      elapsed: 0,
      dps: damage / duration, // total damage spread over duration
      pullStrength: 4,        // strong pull
      sourcePlayer: caster.playerIndex,
      color: 0x1a1a2e,
    };

    // VFX: massive purple/black vortex
    const zonePixel = this.gridToPixel(dest.x, dest.y);

    // Dark core
    particles.emit(zonePixel.x, zonePixel.y, 0x1a1a2e, 20, {
      speedMin: 20,
      speedMax: 80,
      lifespanMin: 500,
      lifespanMax: 1200,
      sizeMin: 4,
      sizeMax: 10,
      spread: 180,
    });

    // Purple ring
    for (let angle = 0; angle < 360; angle += 20) {
      const rad = (angle * Math.PI) / 180;
      const ringRadius = radius * TILE_SIZE * 0.6;
      const px = zonePixel.x + Math.cos(rad) * ringRadius;
      const py = zonePixel.y + Math.sin(rad) * ringRadius;

      particles.emit(px, py, 0x8e44ad, 3, {
        speedMin: 10,
        speedMax: 30,
        lifespanMin: 600,
        lifespanMax: 1000,
        sizeMin: 3,
        sizeMax: 6,
        angle: angle + 180, // pull inward
        spread: 30,
      });
    }

    // Cyan accents
    particles.emit(zonePixel.x, zonePixel.y, 0x00d4ff, 12, {
      speedMin: 30,
      speedMax: 70,
      lifespanMin: 300,
      lifespanMax: 700,
      sizeMin: 2,
      sizeMax: 4,
      spread: 180,
    });

    // Screen shake for impact
    scene.cameras.main.shake(400, 0.01);

    // Reset ultimate charge
    caster.ultimateCharge = 0;
    caster.state = PlayerState.CASTING;

    return { hit: false, damageDealt: 0, zone };
  }

  // -------------------------------------------------------------------------
  // Override: dodge -- ghostly afterimage
  // -------------------------------------------------------------------------

  override dodge(
    caster: Player,
    physics: PhysicsSystem,
    particles: ParticleSystem,
  ): void {
    const originPixel = this.gridToPixel(caster.gridX, caster.gridY);

    // Perform base dodge
    super.dodge(caster, physics, particles);

    // Ghostly afterimage at origin (large translucent puff)
    particles.emit(originPixel.x, originPixel.y, 0x8e44ad, 8, {
      speedMin: 5,
      speedMax: 15,
      lifespanMin: 400,
      lifespanMax: 800,
      sizeMin: 4,
      sizeMax: 8,
      spread: 180,
    });

    // Cyan wisps at the origin
    particles.emit(originPixel.x, originPixel.y, 0x00d4ff, 5, {
      speedMin: 10,
      speedMax: 25,
      lifespanMin: 300,
      lifespanMax: 600,
      sizeMin: 2,
      sizeMax: 4,
      spread: 180,
    });
  }

  // -------------------------------------------------------------------------
  // Override: blink -- extended 5-tile range
  // -------------------------------------------------------------------------

  override blink(
    caster: Player,
    target: Player,
    physics: PhysicsSystem,
    particles: ParticleSystem,
  ): void {
    // Zyn's blink has 5-tile range, which is already in the config
    // Use the base blink (which reads config.blink.distance = 5)
    const originPixel = this.gridToPixel(caster.gridX, caster.gridY);

    super.blink(caster, target, physics, particles);

    // Extra void rift particles at origin
    particles.emit(originPixel.x, originPixel.y, 0x1a1a2e, 10, {
      speedMin: 20,
      speedMax: 60,
      lifespanMin: 300,
      lifespanMax: 700,
      sizeMin: 3,
      sizeMax: 7,
      spread: 180,
    });

    // Void rift particles at destination
    const destPixel = this.gridToPixel(caster.gridX, caster.gridY);
    particles.emit(destPixel.x, destPixel.y, 0x8e44ad, 10, {
      speedMin: 20,
      speedMax: 60,
      lifespanMin: 300,
      lifespanMax: 700,
      sizeMin: 3,
      sizeMax: 7,
      spread: 180,
    });
  }

  // -------------------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------------------

  /**
   * Convert a Direction to an angle in degrees (for particle emission).
   */
  private facingToAngle(facing: string): number {
    switch (facing) {
      case 'right': return 0;
      case 'down':  return 90;
      case 'left':  return 180;
      case 'up':    return 270;
      default:      return 0;
    }
  }
}
