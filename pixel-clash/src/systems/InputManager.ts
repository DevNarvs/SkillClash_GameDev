import Phaser from 'phaser';
import { P1_KEYS, P2_KEYS, PlayerKeyBindings, PlayerAction } from '../config/KeyBindings';
import { Direction } from '../config/GameConfig';

/**
 * Manages keyboard input for both players simultaneously.
 * Uses KeyboardEvent.code for layout-independent key identification.
 * Tracks held keys and provides per-frame "just pressed" detection.
 */
export class InputManager {
  private scene: Phaser.Scene;

  /** Tracks whether each key (by KeyboardEvent.code) is currently held down. */
  private keyStates: Map<string, boolean> = new Map();

  /** Tracks keys that were pressed this frame (cleared every update). */
  private justPressedStates: Map<string, boolean> = new Map();

  /** Tracks the order in which movement keys were pressed so last-pressed wins. */
  private keyOrder: string[] = [];

  private onKeyDown: (event: KeyboardEvent) => void;
  private onKeyUp: (event: KeyboardEvent) => void;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;

    this.onKeyDown = (event: KeyboardEvent) => {
      const code = event.code;

      // Only mark justPressed on the initial press, not on repeat
      if (!this.keyStates.get(code)) {
        this.justPressedStates.set(code, true);

        // Track key order for movement priority
        const orderIdx = this.keyOrder.indexOf(code);
        if (orderIdx !== -1) {
          this.keyOrder.splice(orderIdx, 1);
        }
        this.keyOrder.push(code);
      }

      this.keyStates.set(code, true);
    };

    this.onKeyUp = (event: KeyboardEvent) => {
      const code = event.code;
      this.keyStates.set(code, false);

      // Remove from order tracking
      const orderIdx = this.keyOrder.indexOf(code);
      if (orderIdx !== -1) {
        this.keyOrder.splice(orderIdx, 1);
      }
    };

    if (this.scene.input.keyboard) {
      this.scene.input.keyboard.on('keydown', this.onKeyDown);
      this.scene.input.keyboard.on('keyup', this.onKeyUp);
    }
  }

  /**
   * Returns the key bindings object for the given player.
   */
  private getBindings(player: 1 | 2): PlayerKeyBindings {
    return player === 1 ? P1_KEYS : P2_KEYS;
  }

  /**
   * Returns true if the key for the specified player action is currently held down.
   */
  isActionDown(player: 1 | 2, action: PlayerAction): boolean {
    const bindings = this.getBindings(player);
    const code = bindings[action];
    return this.keyStates.get(code) === true;
  }

  /**
   * Returns true only on the first frame the key was pressed.
   * After update() is called, all justPressed flags are cleared.
   */
  isActionJustPressed(player: 1 | 2, action: PlayerAction): boolean {
    const bindings = this.getBindings(player);
    const code = bindings[action];
    return this.justPressedStates.get(code) === true;
  }

  /**
   * Returns the movement direction for a player, or null if no movement key is held.
   * Supports 8-directional movement — when both a vertical and horizontal key are
   * held simultaneously, returns the corresponding diagonal direction.
   */
  getMovementDirection(player: 1 | 2): Direction | null {
    const bindings = this.getBindings(player);

    const up = this.keyStates.get(bindings.up) === true;
    const down = this.keyStates.get(bindings.down) === true;
    const left = this.keyStates.get(bindings.left) === true;
    const right = this.keyStates.get(bindings.right) === true;

    // Resolve conflicting axes: if both up+down or left+right, use last-pressed
    let vertical: 'up' | 'down' | null = null;
    if (up && down) {
      // Use whichever was pressed more recently
      const upIdx = this.keyOrder.indexOf(bindings.up);
      const downIdx = this.keyOrder.indexOf(bindings.down);
      vertical = downIdx > upIdx ? 'down' : 'up';
    } else if (up) {
      vertical = 'up';
    } else if (down) {
      vertical = 'down';
    }

    let horizontal: 'left' | 'right' | null = null;
    if (left && right) {
      const leftIdx = this.keyOrder.indexOf(bindings.left);
      const rightIdx = this.keyOrder.indexOf(bindings.right);
      horizontal = rightIdx > leftIdx ? 'right' : 'left';
    } else if (left) {
      horizontal = 'left';
    } else if (right) {
      horizontal = 'right';
    }

    // Combine into 8-directional result
    if (vertical && horizontal) {
      if (vertical === 'up' && horizontal === 'left') return Direction.UP_LEFT;
      if (vertical === 'up' && horizontal === 'right') return Direction.UP_RIGHT;
      if (vertical === 'down' && horizontal === 'left') return Direction.DOWN_LEFT;
      if (vertical === 'down' && horizontal === 'right') return Direction.DOWN_RIGHT;
    }

    if (vertical === 'up') return Direction.UP;
    if (vertical === 'down') return Direction.DOWN;
    if (horizontal === 'left') return Direction.LEFT;
    if (horizontal === 'right') return Direction.RIGHT;

    return null;
  }

  /**
   * Called once per frame after all input processing is done.
   * Clears the justPressed flags so they only fire for a single frame.
   */
  update(): void {
    this.justPressedStates.clear();
  }

  /**
   * Removes all event listeners. Call when the scene shuts down.
   */
  destroy(): void {
    if (this.scene.input.keyboard) {
      this.scene.input.keyboard.off('keydown', this.onKeyDown);
      this.scene.input.keyboard.off('keyup', this.onKeyUp);
    }
    this.keyStates.clear();
    this.justPressedStates.clear();
    this.keyOrder = [];
  }
}
