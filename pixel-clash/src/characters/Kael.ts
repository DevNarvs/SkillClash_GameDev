import Phaser from 'phaser';
import { Player, PlayerState } from '../entities/Player';
import { PhysicsSystem } from '../systems/PhysicsSystem';
import { CHARACTERS } from '../config/BalanceConfig';
import {
  CharacterBase,
  ParticleSystem,
  AbilityResult,
} from './CharacterBase';

// ---------------------------------------------------------------------------
// Kael the Flame Knight -- aggressive melee brawler
// ---------------------------------------------------------------------------

export class Kael extends CharacterBase {
  constructor() {
    super(CHARACTERS.kael);
  }

  // -------------------------------------------------------------------------
  // Skill 1 -- Flame Slash
  // -------------------------------------------------------------------------
  // 2-tile arc attack in front of the caster.
  // Deals 18 damage to the target if they are within the arc tiles.

  skill1(
    scene: Phaser.Scene,
    caster: Player,
    target: Player,
    physics: PhysicsSystem,
    particles: ParticleSystem,
  ): AbilityResult {
    const damage = this.config.skill1.damage;
    const range = this.config.skill1.range ?? 2;

    // Get tiles in the forward arc
    const arcTiles = physics.getTilesInArc(
      caster.gridX,
      caster.gridY,
      caster.facing,
      range,
    );

    let damageDealt = 0;
    const hit = this.isTargetOnTiles(target, arcTiles);

    if (hit) {
      damageDealt = this.applyDamage(scene, caster, target, damage, particles);
    }

    // VFX: orange/red slash particles across all arc tiles
    for (const tile of arcTiles) {
      const px = this.gridToPixel(tile.x, tile.y);
      // Orange fire sparks
      particles.emit(px.x, px.y, 0xe67e22, 4, {
        speedMin: 20,
        speedMax: 60,
        lifespanMin: 150,
        lifespanMax: 350,
        sizeMin: 2,
        sizeMax: 5,
        spread: 90,
      });
      // Red embers
      particles.emit(px.x, px.y, 0xc0392b, 3, {
        speedMin: 10,
        speedMax: 40,
        lifespanMin: 200,
        lifespanMax: 400,
        sizeMin: 1,
        sizeMax: 3,
        spread: 120,
      });
    }

    caster.state = PlayerState.CASTING;

    return { hit, damageDealt };
  }

  // -------------------------------------------------------------------------
  // Skill 2 -- Ember Shield
  // -------------------------------------------------------------------------
  // Activates a shield on the caster for 1.5 seconds.
  // While active, the next incoming hit is blocked and reflects 8 damage
  // back to the attacker.
  // Shield state is tracked on the Player entity (shieldActive / shieldTimer).

  skill2(
    scene: Phaser.Scene,
    caster: Player,
    target: Player,
    physics: PhysicsSystem,
    particles: ParticleSystem,
  ): AbilityResult {
    const blockDuration = this.config.skill2.blockDuration ?? 1.5;
    const reflectDamage = this.config.skill2.reflectDamage ?? 8;

    // Activate shield
    caster.shieldActive = true;
    caster.shieldTimer = blockDuration;

    // Store reflect damage on the caster so BattleScene can apply it on block.
    // We use a transient property -- the scene reads shieldActive and applies
    // reflectDamage to the attacker when a hit is blocked.
    (caster as Player & { _reflectDamage?: number })._reflectDamage = reflectDamage;

    // VFX: golden shield particles circling the caster
    const casterPixel = this.gridToPixel(caster.gridX, caster.gridY);
    for (let angle = 0; angle < 360; angle += 45) {
      const rad = (angle * Math.PI) / 180;
      const px = casterPixel.x + Math.cos(rad) * 14;
      const py = casterPixel.y + Math.sin(rad) * 14;

      particles.emit(px, py, 0xf1c40f, 2, {
        speedMin: 5,
        speedMax: 15,
        lifespanMin: 400,
        lifespanMax: 800,
        sizeMin: 2,
        sizeMax: 4,
        angle: angle + 90,
        spread: 30,
      });
    }

    // Central golden glow
    particles.emit(casterPixel.x, casterPixel.y, 0xffd700, 6, {
      speedMin: 5,
      speedMax: 20,
      lifespanMin: 300,
      lifespanMax: 600,
      sizeMin: 3,
      sizeMax: 6,
      spread: 180,
    });

    caster.state = PlayerState.CASTING;

    return { hit: false, damageDealt: 0 };
  }

  // -------------------------------------------------------------------------
  // Ultimate -- Inferno Burst
  // -------------------------------------------------------------------------
  // 3-tile radius ring of fire around the caster lasting 2 seconds.
  // Deals 35 damage to the target if they are within the radius.
  // Screen shake effect.

  ultimate(
    scene: Phaser.Scene,
    caster: Player,
    target: Player,
    physics: PhysicsSystem,
    particles: ParticleSystem,
  ): AbilityResult {
    const damage = this.config.ultimate.damage;
    const radius = this.config.ultimate.radius ?? 3;

    // Get all tiles within the radius
    const radiusTiles = physics.getTilesInRadius(
      caster.gridX,
      caster.gridY,
      radius,
    );

    let damageDealt = 0;
    const hit = this.isTargetOnTiles(target, radiusTiles);

    if (hit) {
      damageDealt = this.applyDamage(scene, caster, target, damage, particles);
    }

    // VFX: massive fire particle explosion across all radius tiles
    for (const tile of radiusTiles) {
      const px = this.gridToPixel(tile.x, tile.y);

      // Bright orange fire
      particles.emit(px.x, px.y, 0xff6600, 6, {
        speedMin: 30,
        speedMax: 100,
        lifespanMin: 300,
        lifespanMax: 700,
        sizeMin: 3,
        sizeMax: 7,
        spread: 180,
        gravity: -20,
      });

      // Deep red embers
      particles.emit(px.x, px.y, 0xcc0000, 4, {
        speedMin: 20,
        speedMax: 60,
        lifespanMin: 400,
        lifespanMax: 800,
        sizeMin: 2,
        sizeMax: 5,
        spread: 180,
      });
    }

    // Central explosion at caster
    const casterPixel = this.gridToPixel(caster.gridX, caster.gridY);
    particles.emit(casterPixel.x, casterPixel.y, 0xffff00, 16, {
      speedMin: 60,
      speedMax: 150,
      lifespanMin: 200,
      lifespanMax: 500,
      sizeMin: 4,
      sizeMax: 8,
      spread: 180,
    });

    // Screen shake
    scene.cameras.main.shake(300, 0.012);

    // Reset ultimate charge
    caster.ultimateCharge = 0;
    caster.state = PlayerState.CASTING;

    return { hit, damageDealt };
  }

  // -------------------------------------------------------------------------
  // Override: dodge -- fire trail
  // -------------------------------------------------------------------------

  override dodge(
    caster: Player,
    physics: PhysicsSystem,
    particles: ParticleSystem,
  ): void {
    const originX = caster.gridX;
    const originY = caster.gridY;

    // Perform base dodge
    super.dodge(caster, physics, particles);

    // Additional fire trail particles along the dodge path
    const dx = caster.gridX - originX;
    const dy = caster.gridY - originY;
    const steps = Math.max(Math.abs(dx), Math.abs(dy), 1);

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const tileX = originX + dx * t;
      const tileY = originY + dy * t;
      const px = this.gridToPixel(Math.round(tileX), Math.round(tileY));

      particles.emit(px.x, px.y, 0xff4400, 4, {
        speedMin: 10,
        speedMax: 30,
        lifespanMin: 300,
        lifespanMax: 600,
        sizeMin: 2,
        sizeMax: 5,
        gravity: -10,
      });
    }
  }

  // -------------------------------------------------------------------------
  // Override: blink -- flame burst VFX
  // -------------------------------------------------------------------------

  override blink(
    caster: Player,
    target: Player,
    physics: PhysicsSystem,
    particles: ParticleSystem,
  ): void {
    const originPixel = this.gridToPixel(caster.gridX, caster.gridY);

    // Perform base blink
    super.blink(caster, target, physics, particles);

    // Additional flame burst at origin
    particles.emit(originPixel.x, originPixel.y, 0xff6600, 10, {
      speedMin: 40,
      speedMax: 100,
      lifespanMin: 200,
      lifespanMax: 500,
      sizeMin: 3,
      sizeMax: 6,
      spread: 180,
    });

    // Flame burst at destination
    const destPixel = this.gridToPixel(caster.gridX, caster.gridY);
    particles.emit(destPixel.x, destPixel.y, 0xff4400, 10, {
      speedMin: 40,
      speedMax: 100,
      lifespanMin: 200,
      lifespanMax: 500,
      sizeMin: 3,
      sizeMax: 6,
      spread: 180,
    });
  }
}
