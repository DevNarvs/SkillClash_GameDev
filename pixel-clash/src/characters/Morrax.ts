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
// Morrax the Bone Reaper -- high-risk assassin
// ---------------------------------------------------------------------------

export class Morrax extends CharacterBase {
  /** Death Harvest self-buff active flag. */
  public deathHarvestActive: boolean = false;

  /** Remaining time on Death Harvest (seconds). */
  public deathHarvestTimer: number = 0;

  constructor() {
    super(CHARACTERS.morrax);
  }

  // -------------------------------------------------------------------------
  // Skill 1 -- Soul Rend
  // -------------------------------------------------------------------------
  // 3-tile line attack in the facing direction, 25 damage.
  // Heals Morrax for 8 HP on hit.
  // If Death Harvest is active: damage doubled, heals 50% of damage dealt.
  // Red slash VFX, green heal particles.

  skill1(
    scene: Phaser.Scene,
    caster: Player,
    target: Player,
    physics: PhysicsSystem,
    particles: ParticleSystem,
  ): AbilityResult {
    let damage = this.config.skill1.damage;
    let healAmount = this.config.skill1.healAmount ?? 8;
    const range = this.config.skill1.range ?? 3;

    // Death Harvest buff doubles damage and gives 50% lifesteal
    if (this.deathHarvestActive) {
      damage *= 2;
    }

    // Get tiles in the line
    const lineTiles = physics.getTilesInLine(
      caster.gridX,
      caster.gridY,
      caster.facing,
      range,
    );

    let damageDealt = 0;
    const hit = this.isTargetOnTiles(target, lineTiles);

    if (hit) {
      damageDealt = this.applyDamage(scene, caster, target, damage, particles);

      // Calculate heal
      if (this.deathHarvestActive) {
        healAmount = Math.floor(damageDealt * 0.5);
      }

      // Apply heal
      if (damageDealt > 0) {
        caster.heal(healAmount);

        // Green heal particles at caster
        const casterPixel = this.gridToPixel(caster.gridX, caster.gridY);
        particles.emit(casterPixel.x, casterPixel.y, 0x27ae60, 6, {
          speedMin: 10,
          speedMax: 30,
          lifespanMin: 300,
          lifespanMax: 600,
          sizeMin: 2,
          sizeMax: 4,
          gravity: -30,
        });
      }
    }

    // VFX: red slash along the line tiles
    for (const tile of lineTiles) {
      const px = this.gridToPixel(tile.x, tile.y);

      // Dark red slash
      particles.emit(px.x, px.y, 0xe74c3c, 4, {
        speedMin: 15,
        speedMax: 50,
        lifespanMin: 150,
        lifespanMax: 350,
        sizeMin: 2,
        sizeMax: 5,
        spread: 60,
      });

      // Bone-white accents
      particles.emit(px.x, px.y, 0xf5f5dc, 2, {
        speedMin: 10,
        speedMax: 35,
        lifespanMin: 200,
        lifespanMax: 400,
        sizeMin: 1,
        sizeMax: 3,
        spread: 90,
      });
    }

    caster.state = PlayerState.CASTING;

    return { hit, damageDealt };
  }

  // -------------------------------------------------------------------------
  // Skill 2 -- Bone Prison
  // -------------------------------------------------------------------------
  // Immobilise the enemy for 2 seconds (stun state).
  // Emit bone cage particles around the enemy position.
  // Deals no damage.

  skill2(
    scene: Phaser.Scene,
    caster: Player,
    target: Player,
    physics: PhysicsSystem,
    particles: ParticleSystem,
  ): AbilityResult {
    const duration = this.config.skill2.duration ?? 2;

    // Stun the target
    target.stun(duration);

    // VFX: bone cage particles around the enemy
    const targetPixel = this.gridToPixel(target.gridX, target.gridY);

    // Bone pillars rising around target
    for (let angle = 0; angle < 360; angle += 45) {
      const rad = (angle * Math.PI) / 180;
      const px = targetPixel.x + Math.cos(rad) * 16;
      const py = targetPixel.y + Math.sin(rad) * 16;

      // Bone-white rising particles
      particles.emit(px, py, 0xf5f5dc, 3, {
        speedMin: 15,
        speedMax: 40,
        lifespanMin: 500,
        lifespanMax: 1000,
        sizeMin: 2,
        sizeMax: 5,
        gravity: -20,
      });

      // Dark accent
      particles.emit(px, py, 0x1a1a1a, 2, {
        speedMin: 5,
        speedMax: 20,
        lifespanMin: 400,
        lifespanMax: 800,
        sizeMin: 1,
        sizeMax: 3,
      });
    }

    // Central dark energy
    particles.emit(targetPixel.x, targetPixel.y, 0x1a1a1a, 8, {
      speedMin: 5,
      speedMax: 15,
      lifespanMin: 600,
      lifespanMax: 1200,
      sizeMin: 3,
      sizeMax: 6,
      spread: 180,
    });

    caster.state = PlayerState.CASTING;

    return { hit: false, damageDealt: 0 };
  }

  // -------------------------------------------------------------------------
  // Ultimate -- Death Harvest
  // -------------------------------------------------------------------------
  // Self buff for 5 seconds.
  // All damage doubled, 50% lifesteal on all damage.
  // Dark aura particles around Morrax, red eye glow.

  ultimate(
    scene: Phaser.Scene,
    caster: Player,
    target: Player,
    physics: PhysicsSystem,
    particles: ParticleSystem,
  ): AbilityResult {
    const duration = this.config.ultimate.duration ?? 5;

    // Activate Death Harvest
    this.deathHarvestActive = true;
    this.deathHarvestTimer = duration;

    // VFX: dark aura activation around Morrax
    const casterPixel = this.gridToPixel(caster.gridX, caster.gridY);

    // Dark expanding ring
    for (let angle = 0; angle < 360; angle += 15) {
      const rad = (angle * Math.PI) / 180;
      const radius = 20;
      const px = casterPixel.x + Math.cos(rad) * radius;
      const py = casterPixel.y + Math.sin(rad) * radius;

      particles.emit(px, py, 0x1a1a1a, 2, {
        speedMin: 10,
        speedMax: 30,
        lifespanMin: 500,
        lifespanMax: 1000,
        sizeMin: 3,
        sizeMax: 6,
        angle: angle,
        spread: 20,
      });
    }

    // Red eye glow at caster centre
    particles.emit(casterPixel.x, casterPixel.y - 4, 0xe74c3c, 6, {
      speedMin: 2,
      speedMax: 8,
      lifespanMin: 400,
      lifespanMax: 800,
      sizeMin: 2,
      sizeMax: 4,
      gravity: -10,
    });

    // Dark purple soul energy
    particles.emit(casterPixel.x, casterPixel.y, 0x8e44ad, 10, {
      speedMin: 20,
      speedMax: 60,
      lifespanMin: 300,
      lifespanMax: 700,
      sizeMin: 2,
      sizeMax: 5,
      spread: 180,
    });

    // Reset ultimate charge
    caster.ultimateCharge = 0;
    caster.state = PlayerState.CASTING;

    return { hit: false, damageDealt: 0 };
  }

  // -------------------------------------------------------------------------
  // Update Death Harvest timer (called by BattleScene each frame)
  // -------------------------------------------------------------------------

  /**
   * Update the Death Harvest buff timer.
   * @param delta Frame delta in milliseconds.
   * @param caster The Morrax player.
   * @param particles Particle system for ongoing aura VFX.
   */
  updateDeathHarvest(
    delta: number,
    caster: Player,
    particles: ParticleSystem,
  ): void {
    if (!this.deathHarvestActive) return;

    const dt = delta / 1000;
    this.deathHarvestTimer -= dt;

    // Ongoing dark aura particles while active
    const casterPixel = this.gridToPixel(caster.gridX, caster.gridY);
    particles.emit(casterPixel.x, casterPixel.y, 0x1a1a1a, 1, {
      speedMin: 5,
      speedMax: 20,
      lifespanMin: 200,
      lifespanMax: 400,
      sizeMin: 2,
      sizeMax: 4,
      spread: 180,
    });

    if (this.deathHarvestTimer <= 0) {
      this.deathHarvestActive = false;
      this.deathHarvestTimer = 0;
    }
  }

  // -------------------------------------------------------------------------
  // Override: dodge -- shadow sink effect
  // -------------------------------------------------------------------------

  override dodge(
    caster: Player,
    physics: PhysicsSystem,
    particles: ParticleSystem,
  ): void {
    const originPixel = this.gridToPixel(caster.gridX, caster.gridY);

    // Perform base dodge
    super.dodge(caster, physics, particles);

    // Shadow sink particles at origin (dark tendrils going down)
    particles.emit(originPixel.x, originPixel.y, 0x1a1a1a, 8, {
      speedMin: 5,
      speedMax: 20,
      lifespanMin: 300,
      lifespanMax: 700,
      sizeMin: 3,
      sizeMax: 7,
      gravity: 30, // sink downward
      spread: 120,
    });

    // Shadow emerge at destination
    const destPixel = this.gridToPixel(caster.gridX, caster.gridY);
    particles.emit(destPixel.x, destPixel.y, 0x1a1a1a, 8, {
      speedMin: 10,
      speedMax: 30,
      lifespanMin: 200,
      lifespanMax: 500,
      sizeMin: 3,
      sizeMax: 6,
      gravity: -20, // rise upward
      spread: 120,
    });
  }

  // -------------------------------------------------------------------------
  // Override: blink -- swap positions with enemy
  // -------------------------------------------------------------------------

  override blink(
    caster: Player,
    target: Player,
    physics: PhysicsSystem,
    particles: ParticleSystem,
  ): void {
    // Store original positions
    const casterOriginX = caster.gridX;
    const casterOriginY = caster.gridY;
    const targetOriginX = target.gridX;
    const targetOriginY = target.gridY;

    const casterOriginPixel = this.gridToPixel(casterOriginX, casterOriginY);
    const targetOriginPixel = this.gridToPixel(targetOriginX, targetOriginY);

    // Swap positions
    caster.gridX = targetOriginX;
    caster.gridY = targetOriginY;
    target.gridX = casterOriginX;
    target.gridY = casterOriginY;

    caster.state = PlayerState.BLINKING;

    // VFX: dark swap particles at both positions
    // Caster origin -> red/dark disappear
    particles.emit(casterOriginPixel.x, casterOriginPixel.y, 0xe74c3c, 12, {
      speedMin: 30,
      speedMax: 80,
      lifespanMin: 200,
      lifespanMax: 500,
      sizeMin: 2,
      sizeMax: 5,
      spread: 180,
    });
    particles.emit(casterOriginPixel.x, casterOriginPixel.y, 0x1a1a1a, 8, {
      speedMin: 20,
      speedMax: 60,
      lifespanMin: 300,
      lifespanMax: 600,
      sizeMin: 3,
      sizeMax: 6,
      spread: 180,
    });

    // Target origin -> red/dark disappear
    particles.emit(targetOriginPixel.x, targetOriginPixel.y, 0xe74c3c, 12, {
      speedMin: 30,
      speedMax: 80,
      lifespanMin: 200,
      lifespanMax: 500,
      sizeMin: 2,
      sizeMax: 5,
      spread: 180,
    });
    particles.emit(targetOriginPixel.x, targetOriginPixel.y, 0x1a1a1a, 8, {
      speedMin: 20,
      speedMax: 60,
      lifespanMin: 300,
      lifespanMax: 600,
      sizeMin: 3,
      sizeMax: 6,
      spread: 180,
    });
  }

  // -------------------------------------------------------------------------
  // Reset (new round)
  // -------------------------------------------------------------------------

  /**
   * Reset Death Harvest state for a new round.
   */
  resetState(): void {
    this.deathHarvestActive = false;
    this.deathHarvestTimer = 0;
  }
}
