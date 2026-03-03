import Phaser from 'phaser';
import { Player, PlayerState } from '../entities/Player';
import { PhysicsSystem } from '../systems/PhysicsSystem';
import {
  Direction,
  DIRECTION_VECTORS,
  GRID_WIDTH,
  GRID_HEIGHT,
} from '../config/GameConfig';
import { CHARACTERS } from '../config/BalanceConfig';
import {
  CharacterBase,
  ParticleSystem,
  AbilityResult,
  LightningStrikeData,
} from './CharacterBase';

// ---------------------------------------------------------------------------
// Sora the Storm Fox -- swift hit-and-run
// ---------------------------------------------------------------------------

export class Sora extends CharacterBase {
  constructor() {
    super(CHARACTERS.sora);
  }

  // -------------------------------------------------------------------------
  // Skill 1 -- Thunder Paw
  // -------------------------------------------------------------------------
  // Quick melee, 1-tile range, 12 damage.
  // Applies 0.5s slow to the enemy (reduces their speed temporarily).
  // Yellow lightning spark particles.

  skill1(
    scene: Phaser.Scene,
    caster: Player,
    target: Player,
    physics: PhysicsSystem,
    particles: ParticleSystem,
  ): AbilityResult {
    const damage = this.config.skill1.damage;
    const range = this.config.skill1.range ?? 1;
    const slowDuration = this.config.skill1.slowDuration ?? 0.5;

    // Get the tile directly in front of the caster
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

      // Apply slow debuff
      if (damageDealt > 0) {
        target.applySlow(0.5, slowDuration); // 50% speed for 0.5s
      }
    }

    // VFX: yellow lightning sparks in the attack area
    for (const tile of lineTiles) {
      const px = this.gridToPixel(tile.x, tile.y);

      // Bright yellow sparks
      particles.emit(px.x, px.y, 0xf1c40f, 6, {
        speedMin: 30,
        speedMax: 80,
        lifespanMin: 80,
        lifespanMax: 200,
        sizeMin: 1,
        sizeMax: 3,
        spread: 180,
      });

      // White lightning flashes
      particles.emit(px.x, px.y, 0xffffff, 3, {
        speedMin: 50,
        speedMax: 120,
        lifespanMin: 50,
        lifespanMax: 150,
        sizeMin: 1,
        sizeMax: 2,
        spread: 180,
      });
    }

    caster.state = PlayerState.CASTING;

    return { hit, damageDealt };
  }

  // -------------------------------------------------------------------------
  // Skill 2 -- Storm Dash
  // -------------------------------------------------------------------------
  // Dash 4 tiles through/past the enemy in the facing direction.
  // Deal 20 damage if passing through the enemy tile.
  // Leave lightning trail on tiles passed (visual only).

  skill2(
    scene: Phaser.Scene,
    caster: Player,
    target: Player,
    physics: PhysicsSystem,
    particles: ParticleSystem,
  ): AbilityResult {
    const damage = this.config.skill2.damage;
    const range = this.config.skill2.range ?? 4;

    const originX = caster.gridX;
    const originY = caster.gridY;

    // Get all tiles along the dash path
    const vec = DIRECTION_VECTORS[caster.facing];
    const dashTiles: { x: number; y: number }[] = [];

    let finalX = originX;
    let finalY = originY;

    for (let step = 1; step <= range; step++) {
      const tx = originX + vec.x * step;
      const ty = originY + vec.y * step;

      if (!physics.isWalkable(tx, ty)) break;

      dashTiles.push({ x: tx, y: ty });
      finalX = tx;
      finalY = ty;
    }

    // Check if the enemy is on any of the dash tiles
    let damageDealt = 0;
    const hit = this.isTargetOnTiles(target, dashTiles);

    if (hit) {
      damageDealt = this.applyDamage(scene, caster, target, damage, particles);
    }

    // Move caster to the end of the dash
    caster.gridX = finalX;
    caster.gridY = finalY;
    caster.state = PlayerState.DODGING; // dash acts like a dodge visually

    // Grant brief invincibility during dash
    caster.setInvincible(0.2);

    // VFX: lightning trail on each tile passed
    for (const tile of dashTiles) {
      const px = this.gridToPixel(tile.x, tile.y);

      // Lightning trail
      particles.emit(px.x, px.y, 0x3498db, 4, {
        speedMin: 10,
        speedMax: 30,
        lifespanMin: 200,
        lifespanMax: 500,
        sizeMin: 2,
        sizeMax: 4,
        spread: 180,
      });

      // Yellow sparks
      particles.emit(px.x, px.y, 0xf1c40f, 3, {
        speedMin: 20,
        speedMax: 50,
        lifespanMin: 100,
        lifespanMax: 300,
        sizeMin: 1,
        sizeMax: 3,
        spread: 180,
      });
    }

    caster.state = PlayerState.CASTING;

    return { hit, damageDealt };
  }

  // -------------------------------------------------------------------------
  // Ultimate -- Lightning Storm
  // -------------------------------------------------------------------------
  // Over 4 seconds, strike 6 random walkable tiles with lightning.
  // Each bolt deals 12 damage if the enemy is on that tile.
  // Brief warning flash on tile before strike.
  // Returns lightning strike data for BattleScene to manage over time.

  ultimate(
    scene: Phaser.Scene,
    caster: Player,
    target: Player,
    physics: PhysicsSystem,
    particles: ParticleSystem,
  ): AbilityResult {
    const damage = this.config.ultimate.damage;
    const duration = this.config.ultimate.duration ?? 4;
    const strikeCount = 6;

    // Collect all walkable tiles for random strike selection
    const walkableTiles: { x: number; y: number }[] = [];
    for (let y = 1; y < GRID_HEIGHT - 1; y++) {
      for (let x = 1; x < GRID_WIDTH - 1; x++) {
        if (physics.isWalkable(x, y)) {
          walkableTiles.push({ x, y });
        }
      }
    }

    // Generate 6 lightning strikes at random tiles with staggered delays
    const strikes: LightningStrikeData[] = [];
    const interval = duration / strikeCount;

    for (let i = 0; i < strikeCount; i++) {
      // Pick a random walkable tile
      const tileIndex = Math.floor(Math.random() * walkableTiles.length);
      const tile = walkableTiles[tileIndex];

      strikes.push({
        x: tile.x,
        y: tile.y,
        delay: interval * i + 0.3, // stagger each strike, with 0.3s initial delay
        damage,
        struck: false,
        sourcePlayer: caster.playerIndex,
      });
    }

    // Initial storm clouds VFX at caster position
    const casterPixel = this.gridToPixel(caster.gridX, caster.gridY);
    particles.emit(casterPixel.x, casterPixel.y, 0x3498db, 10, {
      speedMin: 20,
      speedMax: 60,
      lifespanMin: 300,
      lifespanMax: 700,
      sizeMin: 3,
      sizeMax: 6,
      spread: 180,
      gravity: -15,
    });

    // Reset ultimate charge
    caster.ultimateCharge = 0;
    caster.state = PlayerState.CASTING;

    return { hit: false, damageDealt: 0, lightningStrikes: strikes };
  }

  // -------------------------------------------------------------------------
  // Lightning strike processing (called by BattleScene each frame)
  // -------------------------------------------------------------------------

  /**
   * Process pending lightning strikes. Returns total damage dealt this frame.
   * @param delta     Frame delta in ms.
   * @param elapsed   Total elapsed time since ultimate started (seconds).
   * @param strikes   Array of strike data to process.
   * @param scene     Phaser scene.
   * @param target    Enemy player.
   * @param caster    Sora player.
   * @param particles Particle system.
   */
  processLightningStrikes(
    delta: number,
    elapsed: number,
    strikes: LightningStrikeData[],
    scene: Phaser.Scene,
    target: Player,
    caster: Player,
    particles: ParticleSystem,
  ): number {
    let totalDamage = 0;

    for (const strike of strikes) {
      if (strike.struck) continue;

      // Warning flash 0.3s before the strike
      const warningTime = strike.delay - 0.3;
      if (elapsed >= warningTime && elapsed < strike.delay) {
        const px = this.gridToPixel(strike.x, strike.y);

        // Brief yellow warning flash (emit once when first entering warning window)
        const warningProgress = (elapsed - warningTime) / 0.3;
        if (warningProgress < 0.1) {
          particles.emit(px.x, px.y, 0xf1c40f, 4, {
            speedMin: 2,
            speedMax: 8,
            lifespanMin: 250,
            lifespanMax: 300,
            sizeMin: 4,
            sizeMax: 8,
            spread: 180,
          });
        }
      }

      // Execute the strike
      if (elapsed >= strike.delay) {
        strike.struck = true;
        const px = this.gridToPixel(strike.x, strike.y);

        // Check if enemy is on the strike tile
        if (target.gridX === strike.x && target.gridY === strike.y) {
          const dealt = this.applyDamage(scene, caster, target, strike.damage, particles);
          totalDamage += dealt;
        }

        // Lightning bolt VFX
        // Bright white core
        particles.emit(px.x, px.y, 0xffffff, 10, {
          speedMin: 50,
          speedMax: 150,
          lifespanMin: 80,
          lifespanMax: 200,
          sizeMin: 2,
          sizeMax: 5,
          spread: 180,
        });

        // Yellow lightning tendrils
        particles.emit(px.x, px.y, 0xf1c40f, 8, {
          speedMin: 30,
          speedMax: 100,
          lifespanMin: 100,
          lifespanMax: 300,
          sizeMin: 1,
          sizeMax: 4,
          spread: 180,
        });

        // Blue electric afterglow
        particles.emit(px.x, px.y, 0x3498db, 5, {
          speedMin: 20,
          speedMax: 60,
          lifespanMin: 200,
          lifespanMax: 400,
          sizeMin: 2,
          sizeMax: 4,
          spread: 180,
        });

        // Small screen shake per bolt
        scene.cameras.main.shake(80, 0.004);
      }
    }

    return totalDamage;
  }

  // -------------------------------------------------------------------------
  // Override: dodge -- 3-tile electro-hop with spark trail
  // -------------------------------------------------------------------------

  override dodge(
    caster: Player,
    physics: PhysicsSystem,
    particles: ParticleSystem,
  ): void {
    const originPixel = this.gridToPixel(caster.gridX, caster.gridY);

    // Perform base dodge (config distance is 3)
    super.dodge(caster, physics, particles);

    // Electric spark trail at origin
    particles.emit(originPixel.x, originPixel.y, 0xf1c40f, 6, {
      speedMin: 30,
      speedMax: 70,
      lifespanMin: 100,
      lifespanMax: 300,
      sizeMin: 1,
      sizeMax: 3,
      spread: 180,
    });

    // Lightning crackle at destination
    const destPixel = this.gridToPixel(caster.gridX, caster.gridY);
    particles.emit(destPixel.x, destPixel.y, 0xffffff, 4, {
      speedMin: 40,
      speedMax: 90,
      lifespanMin: 60,
      lifespanMax: 150,
      sizeMin: 1,
      sizeMax: 2,
      spread: 180,
    });
    particles.emit(destPixel.x, destPixel.y, 0x3498db, 4, {
      speedMin: 20,
      speedMax: 50,
      lifespanMin: 150,
      lifespanMax: 350,
      sizeMin: 2,
      sizeMax: 4,
      spread: 180,
    });
  }

  // -------------------------------------------------------------------------
  // Override: blink -- teleport behind enemy
  // -------------------------------------------------------------------------

  override blink(
    caster: Player,
    target: Player,
    physics: PhysicsSystem,
    particles: ParticleSystem,
  ): void {
    const originPixel = this.gridToPixel(caster.gridX, caster.gridY);

    // Calculate position behind the enemy (opposite of the direction from
    // caster to target, i.e., one tile past the target away from the caster)
    const dx = target.gridX - caster.gridX;
    const dy = target.gridY - caster.gridY;

    let behindX = target.gridX;
    let behindY = target.gridY;

    // Determine the primary direction from caster to target
    if (Math.abs(dx) >= Math.abs(dy)) {
      behindX = target.gridX + (dx > 0 ? 1 : -1);
    } else {
      behindY = target.gridY + (dy > 0 ? 1 : -1);
    }

    // If the behind position is not walkable, fall back to the target's position,
    // then to a default blink
    if (physics.isWalkable(behindX, behindY)) {
      caster.gridX = behindX;
      caster.gridY = behindY;
    } else if (physics.isWalkable(target.gridX, target.gridY)) {
      // Cannot go behind, try adjacent to target
      const adjacentTiles = [
        { x: target.gridX + 1, y: target.gridY },
        { x: target.gridX - 1, y: target.gridY },
        { x: target.gridX, y: target.gridY + 1 },
        { x: target.gridX, y: target.gridY - 1 },
      ];
      let found = false;
      for (const adj of adjacentTiles) {
        if (
          physics.isWalkable(adj.x, adj.y) &&
          !(adj.x === target.gridX && adj.y === target.gridY)
        ) {
          caster.gridX = adj.x;
          caster.gridY = adj.y;
          found = true;
          break;
        }
      }
      if (!found) {
        // Absolute fallback: stay in place
        return;
      }
    } else {
      // Target tile also blocked, stay in place
      return;
    }

    caster.state = PlayerState.BLINKING;

    // Face toward the enemy after teleporting
    const newDx = target.gridX - caster.gridX;
    const newDy = target.gridY - caster.gridY;
    if (Math.abs(newDx) >= Math.abs(newDy)) {
      caster.facing = newDx > 0 ? Direction.RIGHT : Direction.LEFT;
    } else {
      caster.facing = newDy > 0 ? Direction.DOWN : Direction.UP;
    }

    const destPixel = this.gridToPixel(caster.gridX, caster.gridY);

    // Disappear particles at origin
    particles.emit(originPixel.x, originPixel.y, 0xf1c40f, 10, {
      speedMin: 30,
      speedMax: 70,
      lifespanMin: 150,
      lifespanMax: 400,
      sizeMin: 2,
      sizeMax: 4,
      spread: 180,
    });

    // Appear particles at destination (behind enemy)
    particles.emit(destPixel.x, destPixel.y, 0xffffff, 8, {
      speedMin: 30,
      speedMax: 70,
      lifespanMin: 100,
      lifespanMax: 300,
      sizeMin: 2,
      sizeMax: 4,
      spread: 180,
    });
    particles.emit(destPixel.x, destPixel.y, 0x3498db, 6, {
      speedMin: 20,
      speedMax: 50,
      lifespanMin: 200,
      lifespanMax: 500,
      sizeMin: 2,
      sizeMax: 5,
      spread: 180,
    });
  }
}
