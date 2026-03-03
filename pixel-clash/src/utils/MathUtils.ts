import {
  TILE_SIZE,
  GRID_WIDTH,
  GRID_HEIGHT,
  ARENA_OFFSET_X,
  ARENA_OFFSET_Y,
  Direction,
  DIRECTION_VECTORS,
} from '../config/GameConfig';

// ---------------------------------------------------------------------------
// Tile / Pixel conversion
// ---------------------------------------------------------------------------

/** Convert a grid position to the centre-pixel of that tile. */
export function tileToPixel(
  tileX: number,
  tileY: number
): { x: number; y: number } {
  return {
    x: ARENA_OFFSET_X + tileX * TILE_SIZE + TILE_SIZE / 2,
    y: ARENA_OFFSET_Y + tileY * TILE_SIZE + TILE_SIZE / 2,
  };
}

/** Convert pixel coordinates back to the grid tile they fall within. */
export function pixelToTile(
  px: number,
  py: number
): { x: number; y: number } {
  return {
    x: Math.floor((px - ARENA_OFFSET_X) / TILE_SIZE),
    y: Math.floor((py - ARENA_OFFSET_Y) / TILE_SIZE),
  };
}

// ---------------------------------------------------------------------------
// Grid helpers
// ---------------------------------------------------------------------------

/** Manhattan distance between two tile positions. */
export function gridDistance(
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  return Math.abs(x2 - x1) + Math.abs(y2 - y1);
}

/**
 * Check whether a tile coordinate is inside the playable arena.
 * Border tiles (row/col 0 and row/col max) are treated as walls.
 */
export function isValidTile(x: number, y: number): boolean {
  return x > 0 && y > 0 && x < GRID_WIDTH - 1 && y < GRID_HEIGHT - 1;
}

/**
 * Return the closest cardinal Direction from one tile to another.
 * Ties are broken by the axis with the larger delta (or defaults to RIGHT).
 */
export function directionBetween(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number
): Direction {
  const dx = toX - fromX;
  const dy = toY - fromY;

  if (dx === 0 && dy === 0) return Direction.RIGHT;

  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx > 0 ? Direction.RIGHT : Direction.LEFT;
  }
  return dy > 0 ? Direction.DOWN : Direction.UP;
}

/** Return an array of tile positions extending in a cardinal direction. */
export function tilesInLine(
  startX: number,
  startY: number,
  direction: Direction,
  length: number
): { x: number; y: number }[] {
  const vec = DIRECTION_VECTORS[direction];
  const tiles: { x: number; y: number }[] = [];

  for (let i = 1; i <= length; i++) {
    const x = startX + vec.x * i;
    const y = startY + vec.y * i;
    tiles.push({ x, y });
  }

  return tiles;
}

/** Return all tiles within a Manhattan-distance radius of the centre. */
export function tilesInRadius(
  centerX: number,
  centerY: number,
  radius: number
): { x: number; y: number }[] {
  const tiles: { x: number; y: number }[] = [];

  for (let dx = -radius; dx <= radius; dx++) {
    for (let dy = -radius; dy <= radius; dy++) {
      if (Math.abs(dx) + Math.abs(dy) <= radius) {
        tiles.push({ x: centerX + dx, y: centerY + dy });
      }
    }
  }

  return tiles;
}

/**
 * Return tiles in a forward-facing arc from a position.
 * The arc covers 3 columns/rows wide for each step of range,
 * expanding outward in the given direction.
 */
export function tilesInArc(
  x: number,
  y: number,
  direction: Direction,
  range: number
): { x: number; y: number }[] {
  const vec = DIRECTION_VECTORS[direction];
  const tiles: { x: number; y: number }[] = [];
  const isHorizontal = vec.x !== 0;

  for (let step = 1; step <= range; step++) {
    // The spread widens by 1 on each side per step
    const spread = step;
    for (let offset = -spread; offset <= spread; offset++) {
      let tx: number;
      let ty: number;

      if (isHorizontal) {
        tx = x + vec.x * step;
        ty = y + offset;
      } else {
        tx = x + offset;
        ty = y + vec.y * step;
      }

      tiles.push({ x: tx, y: ty });
    }
  }

  return tiles;
}

// ---------------------------------------------------------------------------
// General math
// ---------------------------------------------------------------------------

/** Linear interpolation between a and b by factor t (0..1). */
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Clamp value to the inclusive [min, max] range. */
export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

// ---------------------------------------------------------------------------
// Easing
// ---------------------------------------------------------------------------

/** Quadratic ease-out: decelerates toward the target. */
export function easeOutQuad(t: number): number {
  return t * (2 - t);
}

/** Quadratic ease-in-out: accelerates then decelerates. */
export function easeInOutQuad(t: number): number {
  return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
}

// ---------------------------------------------------------------------------
// Random
// ---------------------------------------------------------------------------

/** Return a random floating-point number in [min, max). */
export function randomInRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}
