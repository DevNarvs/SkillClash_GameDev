import { GRID_WIDTH, GRID_HEIGHT, Direction, DIRECTION_VECTORS } from '../config/GameConfig';

/**
 * Represents any entity that occupies a position on the tile grid.
 */
export interface TileEntity {
  gridX: number;
  gridY: number;
}

/**
 * Tile-based collision and movement system for the 15x15 arena grid.
 * Border tiles are walls; interior tiles are walkable floor.
 */
export class PhysicsSystem {
  /** true = wall tile, false = walkable floor. Indexed as walls[y][x]. */
  private walls: boolean[][] = [];

  constructor() {
    // Initialize the grid: border tiles are walls, interior tiles are floor.
    for (let y = 0; y < GRID_HEIGHT; y++) {
      this.walls[y] = [];
      for (let x = 0; x < GRID_WIDTH; x++) {
        const isBorder = x === 0 || x === GRID_WIDTH - 1 || y === 0 || y === GRID_HEIGHT - 1;
        this.walls[y][x] = isBorder;
      }
    }
  }

  /**
   * Returns true if the tile at (x, y) is a wall.
   */
  isWall(x: number, y: number): boolean {
    if (!this.isInBounds(x, y)) {
      return true;
    }
    return this.walls[y][x];
  }

  /**
   * Returns true if the coordinates are within the grid boundaries.
   */
  isInBounds(x: number, y: number): boolean {
    return x >= 0 && x < GRID_WIDTH && y >= 0 && y < GRID_HEIGHT;
  }

  /**
   * Returns true if the tile is in bounds and not a wall.
   */
  isWalkable(x: number, y: number): boolean {
    return this.isInBounds(x, y) && !this.walls[y][x];
  }

  /**
   * Sets a specific tile as a wall or floor. Useful for dynamic obstacles.
   */
  setWall(x: number, y: number, isWall: boolean): void {
    if (this.isInBounds(x, y)) {
      this.walls[y][x] = isWall;
    }
  }

  /**
   * Returns true if the tile at (x, y) is walkable and no other entity occupies it.
   */
  canMoveTo(x: number, y: number, otherEntities: TileEntity[]): boolean {
    if (!this.isWalkable(x, y)) {
      return false;
    }
    for (const entity of otherEntities) {
      if (entity.gridX === x && entity.gridY === y) {
        return false;
      }
    }
    return true;
  }

  /**
   * Returns the farthest walkable tile from (fromX, fromY) in the given direction,
   * up to the specified distance. Stops at walls and grid boundaries.
   */
  getTargetTile(
    fromX: number,
    fromY: number,
    direction: Direction,
    distance: number
  ): { x: number; y: number } {
    const vec = DIRECTION_VECTORS[direction];
    let lastX = fromX;
    let lastY = fromY;

    for (let step = 1; step <= distance; step++) {
      const nextX = fromX + vec.x * step;
      const nextY = fromY + vec.y * step;

      if (!this.isWalkable(nextX, nextY)) {
        break;
      }
      lastX = nextX;
      lastY = nextY;
    }

    return { x: lastX, y: lastY };
  }

  /**
   * Returns an array of tiles from (startX, startY) in the given direction,
   * up to length tiles. Stops at walls. Does not include the starting tile.
   */
  getTilesInLine(
    startX: number,
    startY: number,
    dir: Direction,
    length: number
  ): { x: number; y: number }[] {
    const vec = DIRECTION_VECTORS[dir];
    const tiles: { x: number; y: number }[] = [];

    for (let step = 1; step <= length; step++) {
      const tx = startX + vec.x * step;
      const ty = startY + vec.y * step;

      if (!this.isWalkable(tx, ty)) {
        break;
      }
      tiles.push({ x: tx, y: ty });
    }

    return tiles;
  }

  /**
   * Returns all walkable tiles within Manhattan distance of (cx, cy).
   * Includes the center tile if it is walkable.
   */
  getTilesInRadius(cx: number, cy: number, radius: number): { x: number; y: number }[] {
    const tiles: { x: number; y: number }[] = [];

    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (Math.abs(dx) + Math.abs(dy) > radius) {
          continue;
        }
        const tx = cx + dx;
        const ty = cy + dy;
        if (this.isWalkable(tx, ty)) {
          tiles.push({ x: tx, y: ty });
        }
      }
    }

    return tiles;
  }

  /**
   * Returns tiles in a forward-facing arc (cone) in the given direction.
   * The cone extends 'range' tiles forward and fans out to the sides.
   * For UP/DOWN directions, the cone expands horizontally.
   * For LEFT/RIGHT directions, the cone expands vertically.
   */
  getTilesInArc(
    x: number,
    y: number,
    dir: Direction,
    range: number
  ): { x: number; y: number }[] {
    const tiles: { x: number; y: number }[] = [];
    const vec = DIRECTION_VECTORS[dir];

    for (let step = 1; step <= range; step++) {
      // The cone widens by 1 tile on each side per step forward
      const spread = step;

      for (let offset = -spread; offset <= spread; offset++) {
        let tx: number;
        let ty: number;

        if (vec.x === 0) {
          // Moving vertically (UP or DOWN): spread is horizontal
          tx = x + offset;
          ty = y + vec.y * step;
        } else {
          // Moving horizontally (LEFT or RIGHT): spread is vertical
          tx = x + vec.x * step;
          ty = y + offset;
        }

        if (this.isWalkable(tx, ty)) {
          // Avoid duplicates (shouldn't happen with this geometry, but be safe)
          if (!tiles.some((t) => t.x === tx && t.y === ty)) {
            tiles.push({ x: tx, y: ty });
          }
        }
      }
    }

    return tiles;
  }

  /**
   * Resolves knockback by pushing a target away from a source position.
   * The push direction is determined from (fromX, fromY) -> (targetX, targetY).
   * Stops at walls. Returns the final position after knockback.
   */
  resolveKnockback(
    targetX: number,
    targetY: number,
    fromX: number,
    fromY: number,
    distance: number
  ): { x: number; y: number } {
    // Calculate the push direction vector
    const dx = targetX - fromX;
    const dy = targetY - fromY;

    // If the target is on the same tile as the source, push down by default
    if (dx === 0 && dy === 0) {
      return this.getTargetTile(targetX, targetY, Direction.DOWN, distance);
    }

    // Determine the primary direction of knockback.
    // Use the axis with the larger absolute difference, or both if equal.
    let pushX = 0;
    let pushY = 0;

    if (Math.abs(dx) >= Math.abs(dy)) {
      pushX = dx > 0 ? 1 : -1;
    }
    if (Math.abs(dy) >= Math.abs(dx)) {
      pushY = dy > 0 ? 1 : -1;
    }

    // Walk tile by tile in the push direction, stopping at walls
    let lastX = targetX;
    let lastY = targetY;

    for (let step = 1; step <= distance; step++) {
      const nextX = targetX + pushX * step;
      const nextY = targetY + pushY * step;

      if (!this.isWalkable(nextX, nextY)) {
        break;
      }
      lastX = nextX;
      lastY = nextY;
    }

    return { x: lastX, y: lastY };
  }
}
