import Phaser from 'phaser';
import { Player, PlayerState } from '../entities/Player';
import { Projectile, ProjectileConfig } from '../entities/Projectile';
import { PhysicsSystem } from '../systems/PhysicsSystem';
import { CHARACTERS } from '../config/BalanceConfig';
import {
  CharacterBase,
  ParticleSystem,
  AbilityResult,
  MineData,
} from './CharacterBase';

// ---------------------------------------------------------------------------
// Pip the Clockwork -- trap-setting inventor
// ---------------------------------------------------------------------------

export class Pip extends CharacterBase {
  /** Placed mines that Pip can teleport to and that explode on enemy contact. */
  public mines: MineData[] = [];

  constructor() {
    super(CHARACTERS.pip);
  }

  // -------------------------------------------------------------------------
  // Skill 1 -- Gear Toss
  // -------------------------------------------------------------------------
  // Projectile that bounces off walls once, deals 14 damage.
  // Brass/teal coloured, spark particles on bounce.

  skill1(
    scene: Phaser.Scene,
    caster: Player,
    target: Player,
    physics: PhysicsSystem,
    particles: ParticleSystem,
  ): AbilityResult {
    const damage = this.config.skill1.damage;
    const speed = this.config.skill1.projectileSpeed ?? 5;
    const range = this.config.skill1.range ?? 6;
    const bounces = this.config.skill1.bounces ?? 1;

    const projectile = new Projectile(scene);
    const projectileConfig: ProjectileConfig = {
      damage,
      speed,
      direction: caster.facing,
      range,
      piercing: false,
      bounces,
      sourcePlayer: caster.playerIndex,
      color: 0xd4a017, // brass/gold
      size: 5,
    };

    projectile.fire(caster.gridX, caster.gridY, projectileConfig);

    // Muzzle flash: teal spark
    const casterPixel = this.gridToPixel(caster.gridX, caster.gridY);
    particles.emit(casterPixel.x, casterPixel.y, 0x1abc9c, 4, {
      speedMin: 20,
      speedMax: 50,
      lifespanMin: 80,
      lifespanMax: 200,
      sizeMin: 2,
      sizeMax: 4,
      spread: 45,
    });

    caster.state = PlayerState.CASTING;

    return { hit: false, damageDealt: 0, projectile };
  }

  // -------------------------------------------------------------------------
  // Skill 2 -- Spring Mine
  // -------------------------------------------------------------------------
  // Places a mine on the caster's current tile.
  // The mine explodes for 28 damage when the enemy steps on it.
  // Mine position is stored for blink teleport.

  skill2(
    scene: Phaser.Scene,
    caster: Player,
    target: Player,
    physics: PhysicsSystem,
    particles: ParticleSystem,
  ): AbilityResult {
    const damage = this.config.skill2.damage;

    const mine: MineData = {
      x: caster.gridX,
      y: caster.gridY,
      damage,
      active: true,
      sourcePlayer: caster.playerIndex,
    };

    this.mines.push(mine);

    // VFX: small gear particles on placement
    const minePixel = this.gridToPixel(mine.x, mine.y);
    particles.emit(minePixel.x, minePixel.y, 0xd4a017, 6, {
      speedMin: 10,
      speedMax: 30,
      lifespanMin: 200,
      lifespanMax: 500,
      sizeMin: 2,
      sizeMax: 4,
      spread: 180,
    });
    particles.emit(minePixel.x, minePixel.y, 0x1abc9c, 4, {
      speedMin: 5,
      speedMax: 20,
      lifespanMin: 300,
      lifespanMax: 600,
      sizeMin: 1,
      sizeMax: 3,
      spread: 180,
    });

    caster.state = PlayerState.CASTING;

    return { hit: false, damageDealt: 0, mines: [mine] };
  }

  // -------------------------------------------------------------------------
  // Ultimate -- Gadget Overload
  // -------------------------------------------------------------------------
  // Places 5 mines in a cross pattern (up/down/left/right/centre).
  // Each mine deals standard damage (28).

  ultimate(
    scene: Phaser.Scene,
    caster: Player,
    target: Player,
    physics: PhysicsSystem,
    particles: ParticleSystem,
  ): AbilityResult {
    const damage = this.config.ultimate.damage;
    const cx = caster.gridX;
    const cy = caster.gridY;

    // Cross pattern: centre + 4 cardinal directions
    const positions = [
      { x: cx, y: cy },         // centre
      { x: cx, y: cy - 1 },     // up
      { x: cx, y: cy + 1 },     // down
      { x: cx - 1, y: cy },     // left
      { x: cx + 1, y: cy },     // right
    ];

    const newMines: MineData[] = [];

    for (const pos of positions) {
      // Only place if the tile is walkable
      if (!physics.isWalkable(pos.x, pos.y)) continue;

      const mine: MineData = {
        x: pos.x,
        y: pos.y,
        damage,
        active: true,
        sourcePlayer: caster.playerIndex,
      };

      this.mines.push(mine);
      newMines.push(mine);

      // VFX: deployment particles per mine
      const minePixel = this.gridToPixel(pos.x, pos.y);
      particles.emit(minePixel.x, minePixel.y, 0xd4a017, 5, {
        speedMin: 15,
        speedMax: 40,
        lifespanMin: 200,
        lifespanMax: 500,
        sizeMin: 2,
        sizeMax: 5,
        spread: 180,
      });
      particles.emit(minePixel.x, minePixel.y, 0xecf0f1, 3, {
        speedMin: 20,
        speedMax: 50,
        lifespanMin: 150,
        lifespanMax: 350,
        sizeMin: 1,
        sizeMax: 3,
        spread: 180,
      });
    }

    // Reset ultimate charge
    caster.ultimateCharge = 0;
    caster.state = PlayerState.CASTING;

    return { hit: false, damageDealt: 0, mines: newMines };
  }

  // -------------------------------------------------------------------------
  // Mine trigger check (called by BattleScene each frame)
  // -------------------------------------------------------------------------

  /**
   * Check if the enemy is standing on any active mine. If so, trigger the
   * explosion and return the damage dealt.
   */
  checkMines(
    scene: Phaser.Scene,
    target: Player,
    caster: Player,
    particles: ParticleSystem,
  ): number {
    let totalDamage = 0;

    for (const mine of this.mines) {
      if (!mine.active) continue;
      if (target.gridX === mine.x && target.gridY === mine.y) {
        mine.active = false;

        // Apply damage
        const dealt = this.applyDamage(scene, caster, target, mine.damage, particles);
        totalDamage += dealt;

        // Explosion VFX
        const minePixel = this.gridToPixel(mine.x, mine.y);
        particles.emit(minePixel.x, minePixel.y, 0xff6600, 14, {
          speedMin: 40,
          speedMax: 120,
          lifespanMin: 200,
          lifespanMax: 500,
          sizeMin: 3,
          sizeMax: 7,
          spread: 180,
        });
        particles.emit(minePixel.x, minePixel.y, 0xd4a017, 10, {
          speedMin: 30,
          speedMax: 80,
          lifespanMin: 300,
          lifespanMax: 600,
          sizeMin: 2,
          sizeMax: 5,
          spread: 180,
        });

        // Small screen shake
        scene.cameras.main.shake(150, 0.006);
      }
    }

    return totalDamage;
  }

  // -------------------------------------------------------------------------
  // Override: blink -- teleport to most recently placed mine
  // -------------------------------------------------------------------------

  override blink(
    caster: Player,
    target: Player,
    physics: PhysicsSystem,
    particles: ParticleSystem,
  ): void {
    // Find the most recently placed active mine
    const activeMine = this.getLastActiveMine();

    if (!activeMine) {
      // No active mines -- fall back to base blink (does nothing since distance is 0)
      super.blink(caster, target, physics, particles);
      return;
    }

    const originPixel = this.gridToPixel(caster.gridX, caster.gridY);

    // Teleport to mine position
    caster.gridX = activeMine.x;
    caster.gridY = activeMine.y;
    caster.state = PlayerState.BLINKING;

    // Remove the mine (consumed by blink)
    activeMine.active = false;

    const destPixel = this.gridToPixel(caster.gridX, caster.gridY);

    // Disappear particles at origin
    particles.emit(originPixel.x, originPixel.y, 0x1abc9c, 10, {
      speedMin: 20,
      speedMax: 60,
      lifespanMin: 200,
      lifespanMax: 500,
      sizeMin: 2,
      sizeMax: 5,
      spread: 180,
    });

    // Appear particles at destination
    particles.emit(destPixel.x, destPixel.y, 0xd4a017, 10, {
      speedMin: 20,
      speedMax: 60,
      lifespanMin: 200,
      lifespanMax: 500,
      sizeMin: 2,
      sizeMax: 5,
      spread: 180,
    });

    // Gear-burst at destination
    particles.emit(destPixel.x, destPixel.y, 0xecf0f1, 6, {
      speedMin: 30,
      speedMax: 70,
      lifespanMin: 150,
      lifespanMax: 350,
      sizeMin: 1,
      sizeMax: 3,
      spread: 180,
    });
  }

  // -------------------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------------------

  /**
   * Return the most recently placed active mine, or null if none exist.
   */
  private getLastActiveMine(): MineData | null {
    for (let i = this.mines.length - 1; i >= 0; i--) {
      if (this.mines[i].active) {
        return this.mines[i];
      }
    }
    return null;
  }

  /**
   * Clear all mines (called on round reset).
   */
  clearMines(): void {
    this.mines = [];
  }
}
