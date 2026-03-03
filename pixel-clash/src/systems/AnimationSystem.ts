/**
 * Manages sprite animations with smooth, frame-rate-independent timing.
 * Entities register named animations (sequences of spritesheet frame indices),
 * and the system advances them each frame based on elapsed time.
 */

export interface AnimationConfig {
  key: string;
  frames: number[];     // frame indices in the spritesheet
  frameRate: number;    // frames per second
  repeat: number;       // -1 = loop forever, 0 = play once, N = play N+1 times total
}

export interface SpriteAnimation {
  key: string;
  frames: number[];
  frameRate: number;
  repeat: number;
  currentFrame: number;  // index into the frames array
  elapsed: number;       // accumulated time in seconds
  isPlaying: boolean;
  timesPlayed: number;   // how many complete cycles have played
}

/**
 * Internal record: each entity can have multiple registered animations,
 * but only one can be active at a time.
 */
interface EntityAnimations {
  registered: Map<string, AnimationConfig>;
  current: SpriteAnimation | null;
}

export class AnimationSystem {
  /** Animation data keyed by entityId. */
  private animations: Map<string, EntityAnimations> = new Map();

  /**
   * Ensures the internal record for an entity exists.
   */
  private ensureEntity(entityId: string): EntityAnimations {
    let entry = this.animations.get(entityId);
    if (!entry) {
      entry = { registered: new Map(), current: null };
      this.animations.set(entityId, entry);
    }
    return entry;
  }

  /**
   * Registers an animation configuration for an entity.
   * Multiple animations can be registered under different keys.
   */
  registerAnimation(entityId: string, config: AnimationConfig): void {
    const entry = this.ensureEntity(entityId);
    entry.registered.set(config.key, { ...config });
  }

  /**
   * Starts playing the specified animation for an entity.
   * If the animation is already playing and forceRestart is false, does nothing
   * (prevents flicker from restarting the same animation every frame).
   */
  play(entityId: string, animKey: string, forceRestart: boolean = false): void {
    const entry = this.ensureEntity(entityId);
    const config = entry.registered.get(animKey);
    if (!config) {
      return;
    }

    // If already playing this animation and not forcing restart, skip
    if (
      !forceRestart &&
      entry.current &&
      entry.current.key === animKey &&
      entry.current.isPlaying
    ) {
      return;
    }

    entry.current = {
      key: config.key,
      frames: [...config.frames],
      frameRate: config.frameRate,
      repeat: config.repeat,
      currentFrame: 0,
      elapsed: 0,
      isPlaying: true,
      timesPlayed: 0,
    };
  }

  /**
   * Stops the current animation for the entity. The current frame is preserved
   * so the sprite doesn't disappear.
   */
  stop(entityId: string): void {
    const entry = this.animations.get(entityId);
    if (entry?.current) {
      entry.current.isPlaying = false;
    }
  }

  /**
   * Returns the current spritesheet frame index for the entity, or 0 if
   * no animation is active.
   */
  getCurrentFrame(entityId: string): number {
    const entry = this.animations.get(entityId);
    if (!entry?.current || entry.current.frames.length === 0) {
      return 0;
    }
    return entry.current.frames[entry.current.currentFrame];
  }

  /**
   * Returns the animation key currently playing for the entity, or null.
   */
  getCurrentAnimationKey(entityId: string): string | null {
    const entry = this.animations.get(entityId);
    if (!entry?.current || !entry.current.isPlaying) {
      return null;
    }
    return entry.current.key;
  }

  /**
   * Returns true if the entity has an animation currently playing.
   */
  isPlaying(entityId: string): boolean {
    const entry = this.animations.get(entityId);
    return entry?.current?.isPlaying === true;
  }

  /**
   * Advances all active animations by the elapsed time.
   * @param delta Time elapsed in milliseconds (Phaser convention).
   */
  update(delta: number): void {
    const dt = delta / 1000; // convert to seconds

    this.animations.forEach((entry) => {
      const anim = entry.current;
      if (!anim || !anim.isPlaying || anim.frames.length === 0) {
        return;
      }

      anim.elapsed += dt;

      // Duration of a single frame in seconds
      const frameDuration = 1 / anim.frameRate;

      // Calculate which frame we should be on based on total elapsed time
      const totalFrameIndex = Math.floor(anim.elapsed / frameDuration);
      const frameCount = anim.frames.length;

      if (anim.repeat === -1) {
        // Infinite loop: wrap around
        anim.currentFrame = totalFrameIndex % frameCount;
      } else {
        // Total frames across all allowed plays (repeat=0 means play once)
        const totalAllowedFrames = frameCount * (anim.repeat + 1);

        if (totalFrameIndex >= totalAllowedFrames) {
          // Animation has completed all its cycles
          anim.currentFrame = frameCount - 1; // stay on last frame
          anim.isPlaying = false;
          anim.timesPlayed = anim.repeat + 1;
        } else {
          anim.currentFrame = totalFrameIndex % frameCount;
          anim.timesPlayed = Math.floor(totalFrameIndex / frameCount);
        }
      }
    });
  }

  /**
   * Removes all animation data for a specific entity.
   */
  removeEntity(entityId: string): void {
    this.animations.delete(entityId);
  }

  /**
   * Cleans up all animation data.
   */
  destroy(): void {
    this.animations.clear();
  }
}
