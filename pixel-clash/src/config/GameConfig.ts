export const TILE_SIZE = 40;
export const GRID_WIDTH = 15;
export const GRID_HEIGHT = 15;
export const ARENA_WIDTH = GRID_WIDTH * TILE_SIZE;   // 600
export const ARENA_HEIGHT = GRID_HEIGHT * TILE_SIZE;  // 600
export const GAME_WIDTH = 800;
export const GAME_HEIGHT = 700;
export const TARGET_FPS = 60;
export const FIXED_TIMESTEP = 1000 / TARGET_FPS;     // ~16.67ms
export const PLAYER_HP = 100;
export const ROUND_TIME = 90;
export const ROUNDS_TO_WIN = 2;
export const PARTICLE_POOL_SIZE = 256;
export const ARENA_OFFSET_X = (GAME_WIDTH - ARENA_WIDTH) / 2;   // center arena
export const ARENA_OFFSET_Y = 80;                                // leave room for HUD top

export const SPRITE_SIZE = 24;
export const SPRITE_SCALE = TILE_SIZE / SPRITE_SIZE;  // ~1.67

export enum GameState {
  TITLE = 'title',
  CHAR_SELECT = 'charSelect',
  BATTLE = 'battle',
  ROUND_END = 'roundEnd',
  MATCH_END = 'matchEnd',
}

export enum Direction {
  UP = 'up',
  DOWN = 'down',
  LEFT = 'left',
  RIGHT = 'right',
  UP_LEFT = 'up_left',
  UP_RIGHT = 'up_right',
  DOWN_LEFT = 'down_left',
  DOWN_RIGHT = 'down_right',
}

export const DIRECTION_VECTORS: Record<Direction, { x: number; y: number }> = {
  [Direction.UP]: { x: 0, y: -1 },
  [Direction.DOWN]: { x: 0, y: 1 },
  [Direction.LEFT]: { x: -1, y: 0 },
  [Direction.RIGHT]: { x: 1, y: 0 },
  [Direction.UP_LEFT]: { x: -1, y: -1 },
  [Direction.UP_RIGHT]: { x: 1, y: -1 },
  [Direction.DOWN_LEFT]: { x: -1, y: 1 },
  [Direction.DOWN_RIGHT]: { x: 1, y: 1 },
};

/** Maps diagonal directions to their nearest cardinal for sprite display. */
export const CARDINAL_DIRECTION: Record<Direction, Direction> = {
  [Direction.UP]: Direction.UP,
  [Direction.DOWN]: Direction.DOWN,
  [Direction.LEFT]: Direction.LEFT,
  [Direction.RIGHT]: Direction.RIGHT,
  [Direction.UP_LEFT]: Direction.LEFT,
  [Direction.UP_RIGHT]: Direction.RIGHT,
  [Direction.DOWN_LEFT]: Direction.DOWN,
  [Direction.DOWN_RIGHT]: Direction.DOWN,
};
