import Phaser from 'phaser';
import {
  Direction,
  TILE_SIZE,
  ARENA_OFFSET_X,
  ARENA_OFFSET_Y,
  DIRECTION_VECTORS,
  GRID_WIDTH,
  GRID_HEIGHT,
} from '../config/GameConfig';

// ---------------------------------------------------------------------------
// Projectile configuration (passed to fire())
// ---------------------------------------------------------------------------

export interface ProjectileConfig {
  damage: number;
  speed: number;          // tiles per second
  direction: Direction;
  range: number;          // max tiles to travel
  piercing: boolean;      // passes through enemies?
  bounces: number;        // number of wall bounces remaining
  sourcePlayer: number;   // 1 or 2
  color: number;          // tint color as a hex number (0xRRGGBB)
  size: number;           // pixel radius
}

// ---------------------------------------------------------------------------
// Reflect direction helpers
// ---------------------------------------------------------------------------

/** Reverse horizontal component of a direction. */
function reflectHorizontal(dir: Direction): Direction {
  if (dir === Direction.LEFT) return Direction.RIGHT;
  if (dir === Direction.RIGHT) return Direction.LEFT;
  return dir; // UP / DOWN unchanged
}

/** Reverse vertical component of a direction. */
function reflectVertical(dir: Direction): Direction {
  if (dir === Direction.UP) return Direction.DOWN;
  if (dir === Direction.DOWN) return Direction.UP;
  return dir; // LEFT / RIGHT unchanged
}

// ---------------------------------------------------------------------------
// Projectile entity
// ---------------------------------------------------------------------------

export class Projectile {
  // -- State ------------------------------------------------------------------
  public active: boolean = false;
  public gridX: number = 0;
  public gridY: number = 0;
  public visualX: number = 0;
  public visualY: number = 0;

  // -- Damage / behaviour -----------------------------------------------------
  public damage: number = 0;
  public speed: number = 0; // tiles per second
  public direction: Direction = Direction.RIGHT;
  public distanceTraveled: number = 0;
  public maxRange: number = 0;
  public piercing: boolean = false;
  public bouncesLeft: number = 0;
  public sourcePlayer: number = 0;
  public hasHit: boolean = false;

  // -- Rendering --------------------------------------------------------------
  public graphics: Phaser.GameObjects.Graphics;
  private color: number = 0xffffff;
  private size: number = 6;

  // -- Internal tracking for sub-tile movement --------------------------------
  private subX: number = 0; // precise float position in tile-space
  private subY: number = 0;

  // -- Trail effect -----------------------------------------------------------
  private trailPositions: { x: number; y: number }[] = [];
  private readonly MAX_TRAIL = 5;

  // ---------------------------------------------------------------------------
  // Constructor
  // ---------------------------------------------------------------------------

  constructor(scene: Phaser.Scene) {
    this.graphics = scene.add.graphics();
    this.graphics.setVisible(false);
  }

  // ---------------------------------------------------------------------------
  // Fire
  // ---------------------------------------------------------------------------

  /**
   * Initialise and launch the projectile from a grid position.
   */
  fire(startGridX: number, startGridY: number, config: ProjectileConfig): void {
    this.active = true;
    this.hasHit = false;
    this.distanceTraveled = 0;

    this.damage = config.damage;
    this.speed = config.speed;
    this.direction = config.direction;
    this.maxRange = config.range;
    this.piercing = config.piercing;
    this.bouncesLeft = config.bounces;
    this.sourcePlayer = config.sourcePlayer;
    this.color = config.color;
    this.size = config.size;

    // Set logical grid position
    this.gridX = startGridX;
    this.gridY = startGridY;

    // Set sub-tile position (centre of the starting tile)
    this.subX = startGridX;
    this.subY = startGridY;

    // Calculate visual position from grid coordinates
    this.visualX = ARENA_OFFSET_X + startGridX * TILE_SIZE + TILE_SIZE / 2;
    this.visualY = ARENA_OFFSET_Y + startGridY * TILE_SIZE + TILE_SIZE / 2;

    // Reset trail
    this.trailPositions = [];

    this.graphics.setVisible(true);
  }

  // ---------------------------------------------------------------------------
  // Update
  // ---------------------------------------------------------------------------

  /**
   * Per-frame update: move, check walls, track distance.
   * @param delta Frame delta in milliseconds.
   * @param walls 2D grid of wall tiles (true = wall). Indexed walls[y][x].
   */
  update(delta: number, walls: boolean[][]): void {
    if (!this.active) return;

    const dt = delta / 1000;
    const vec = DIRECTION_VECTORS[this.direction];
    const moveAmount = this.speed * dt; // tiles to move this frame

    // Store previous visual position for trail
    this.trailPositions.unshift({ x: this.visualX, y: this.visualY });
    if (this.trailPositions.length > this.MAX_TRAIL) {
      this.trailPositions.pop();
    }

    // Advance sub-tile position
    this.subX += vec.x * moveAmount;
    this.subY += vec.y * moveAmount;

    // Update logical grid position
    this.gridX = Math.round(this.subX);
    this.gridY = Math.round(this.subY);

    // Track total distance traveled
    this.distanceTraveled += moveAmount;

    // -- Wall collision -------------------------------------------------------
    const nextTileX = Math.round(this.subX + vec.x * 0.5);
    const nextTileY = Math.round(this.subY + vec.y * 0.5);

    const hitWall =
      nextTileX < 0 ||
      nextTileX >= GRID_WIDTH ||
      nextTileY < 0 ||
      nextTileY >= GRID_HEIGHT ||
      (walls[this.gridY] !== undefined && walls[this.gridY][this.gridX]);

    if (hitWall) {
      if (this.bouncesLeft > 0) {
        this.bouncesLeft--;

        // Determine which axis caused the collision and reflect
        if (vec.x !== 0) {
          this.direction = reflectHorizontal(this.direction);
        } else {
          this.direction = reflectVertical(this.direction);
        }

        // Push back inside bounds
        if (this.gridX <= 0) this.subX = 1;
        if (this.gridX >= GRID_WIDTH - 1) this.subX = GRID_WIDTH - 2;
        if (this.gridY <= 0) this.subY = 1;
        if (this.gridY >= GRID_HEIGHT - 1) this.subY = GRID_HEIGHT - 2;

        this.gridX = Math.round(this.subX);
        this.gridY = Math.round(this.subY);
      } else {
        this.deactivate();
        return;
      }
    }

    // -- Range check ----------------------------------------------------------
    if (this.distanceTraveled >= this.maxRange) {
      this.deactivate();
      return;
    }

    // -- Update visual position from sub-tile ---------------------------------
    this.visualX = ARENA_OFFSET_X + this.subX * TILE_SIZE + TILE_SIZE / 2;
    this.visualY = ARENA_OFFSET_Y + this.subY * TILE_SIZE + TILE_SIZE / 2;

    // -- Render ---------------------------------------------------------------
    this.render();
  }

  // ---------------------------------------------------------------------------
  // Hit detection
  // ---------------------------------------------------------------------------

  /**
   * Check if this projectile's current tile overlaps the target tile.
   * Uses a half-tile threshold for sub-tile accuracy.
   */
  checkHit(targetGridX: number, targetGridY: number): boolean {
    if (!this.active || this.hasHit) return false;

    const dx = Math.abs(this.subX - targetGridX);
    const dy = Math.abs(this.subY - targetGridY);

    // Overlap if within 0.6 tiles on both axes (slightly generous hitbox)
    return dx < 0.6 && dy < 0.6;
  }

  // ---------------------------------------------------------------------------
  // Deactivate
  // ---------------------------------------------------------------------------

  /**
   * Remove the projectile from play.
   */
  deactivate(): void {
    this.active = false;
    this.graphics.setVisible(false);
    this.graphics.clear();
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  /**
   * Draw the projectile at its current visual position with a trail effect.
   */
  render(): void {
    this.graphics.clear();

    if (!this.active) return;

    // Trail (fading circles)
    for (let i = 0; i < this.trailPositions.length; i++) {
      const pos = this.trailPositions[i];
      const alpha = 0.4 * (1 - i / this.MAX_TRAIL);
      const trailSize = this.size * (1 - i * 0.15);

      this.graphics.fillStyle(this.color, alpha);
      this.graphics.fillCircle(pos.x, pos.y, Math.max(trailSize, 1));
    }

    // Main body: glowing circle
    this.graphics.fillStyle(this.color, 0.9);
    this.graphics.fillCircle(this.visualX, this.visualY, this.size);

    // Inner bright core
    this.graphics.fillStyle(0xffffff, 0.7);
    this.graphics.fillCircle(this.visualX, this.visualY, this.size * 0.4);
  }

  // ---------------------------------------------------------------------------
  // Cleanup
  // ---------------------------------------------------------------------------

  /**
   * Remove the graphics object from the scene.
   */
  destroy(): void {
    this.graphics.destroy();
  }
}
