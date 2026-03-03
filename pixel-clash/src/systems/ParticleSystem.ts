import Phaser from 'phaser';
import { PARTICLE_POOL_SIZE } from '../config/GameConfig';

/**
 * A single particle in the pool.
 */
export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;        // remaining life in seconds
  maxLife: number;
  color: string;       // hex color string, e.g. '#ff0000'
  size: number;        // pixel radius
  alpha: number;
  active: boolean;
  decay: number;       // alpha decay rate per second (higher = fades faster)
  gravity: number;     // pixels/s^2 added to vy each frame
}

/**
 * Configuration for emitting a burst of particles.
 */
export interface ParticleEmitConfig {
  x: number;
  y: number;
  count: number;
  color: string | string[];     // single color or random pick from array
  speedMin: number;
  speedMax: number;
  sizeMin: number;
  sizeMax: number;
  lifeMin: number;               // seconds
  lifeMax: number;               // seconds
  gravity?: number;              // pixels/s^2 (default 0)
  spread?: number;               // angle spread in radians (default 2*PI = full circle)
  direction?: number;            // base angle in radians (default 0 = right)
}

/**
 * Lightweight pooled particle system for visual effects.
 * Renders using a Phaser Graphics object for pixel-art-friendly drawing.
 */
export class ParticleSystem {
  private pool: Particle[] = [];
  private scene: Phaser.Scene;
  private graphics: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.graphics = scene.add.graphics();
    this.graphics.setDepth(100); // render particles above most game objects

    // Pre-allocate the entire particle pool
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      this.pool.push(this.createInactiveParticle());
    }
  }

  /**
   * Creates a default inactive particle.
   */
  private createInactiveParticle(): Particle {
    return {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 0,
      color: '#ffffff',
      size: 2,
      alpha: 1,
      active: false,
      decay: 1,
      gravity: 0,
    };
  }

  /**
   * Finds an inactive particle from the pool. If the pool is exhausted,
   * recycles the oldest active particle (the one with the least remaining life).
   */
  private acquireParticle(): Particle {
    // First pass: find an inactive particle
    for (const p of this.pool) {
      if (!p.active) {
        return p;
      }
    }

    // Pool exhausted: recycle the particle with the least remaining life
    let oldest = this.pool[0];
    for (let i = 1; i < this.pool.length; i++) {
      if (this.pool[i].life < oldest.life) {
        oldest = this.pool[i];
      }
    }
    oldest.active = false;
    return oldest;
  }

  /**
   * Converts a hex color string to a numeric value for Phaser graphics.
   */
  private colorToNumber(hex: string): number {
    return parseInt(hex.replace('#', ''), 16);
  }

  /**
   * Returns a random float in [min, max].
   */
  private randomRange(min: number, max: number): number {
    return min + Math.random() * (max - min);
  }

  /**
   * Picks a random color from the config's color field.
   */
  private pickColor(color: string | string[]): string {
    if (Array.isArray(color)) {
      return color[Math.floor(Math.random() * color.length)];
    }
    return color;
  }

  /**
   * Emits a burst of particles according to the given configuration.
   */
  emit(config: ParticleEmitConfig): void {
    const spread = config.spread ?? Math.PI * 2;
    const baseAngle = config.direction ?? 0;
    const gravity = config.gravity ?? 0;

    for (let i = 0; i < config.count; i++) {
      const p = this.acquireParticle();

      const angle = baseAngle + (Math.random() - 0.5) * spread;
      const speed = this.randomRange(config.speedMin, config.speedMax);

      p.x = config.x;
      p.y = config.y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.life = this.randomRange(config.lifeMin, config.lifeMax);
      p.maxLife = p.life;
      p.color = this.pickColor(config.color);
      p.size = this.randomRange(config.sizeMin, config.sizeMax);
      p.alpha = 1;
      p.active = true;
      p.decay = 1; // alpha fades linearly over lifetime
      p.gravity = gravity;
    }
  }

  // ── Preset effects ──────────────────────────────────────────────────

  /**
   * Small directional sparks when a hit lands.
   */
  emitHitSparks(x: number, y: number, color: string): void {
    this.emit({
      x,
      y,
      count: 8,
      color: [color, '#ffffff', '#ffcc00'],
      speedMin: 40,
      speedMax: 120,
      sizeMin: 1,
      sizeMax: 3,
      lifeMin: 0.15,
      lifeMax: 0.4,
      spread: Math.PI * 2,
    });
  }

  /**
   * Large radial burst for explosions and heavy impacts.
   */
  emitExplosion(x: number, y: number, color: string): void {
    this.emit({
      x,
      y,
      count: 24,
      color: [color, '#ff6600', '#ffcc00', '#ffffff'],
      speedMin: 60,
      speedMax: 200,
      sizeMin: 2,
      sizeMax: 5,
      lifeMin: 0.3,
      lifeMax: 0.8,
      spread: Math.PI * 2,
      gravity: 80,
    });
  }

  /**
   * A few small particles trailing behind a moving entity.
   */
  emitTrail(x: number, y: number, color: string): void {
    this.emit({
      x,
      y,
      count: 3,
      color,
      speedMin: 5,
      speedMax: 20,
      sizeMin: 1,
      sizeMax: 2,
      lifeMin: 0.1,
      lifeMax: 0.3,
    });
  }

  /**
   * Green rising particles for healing effects.
   */
  emitHeal(x: number, y: number): void {
    this.emit({
      x,
      y,
      count: 10,
      color: ['#27ae60', '#2ecc71', '#a8e6cf'],
      speedMin: 20,
      speedMax: 60,
      sizeMin: 2,
      sizeMax: 4,
      lifeMin: 0.4,
      lifeMax: 0.8,
      direction: -Math.PI / 2, // upward
      spread: Math.PI / 3,     // narrow upward cone
      gravity: -30,            // float upward
    });
  }

  /**
   * Shattering outward particles when a shield or barrier breaks.
   */
  emitShieldBreak(x: number, y: number): void {
    this.emit({
      x,
      y,
      count: 16,
      color: ['#3498db', '#85c1e9', '#ffffff'],
      speedMin: 80,
      speedMax: 180,
      sizeMin: 2,
      sizeMax: 4,
      lifeMin: 0.3,
      lifeMax: 0.6,
      spread: Math.PI * 2,
      gravity: 100,
    });
  }

  // ── Update & Render ─────────────────────────────────────────────────

  /**
   * Updates all active particles: moves them, applies gravity, fades alpha,
   * and deactivates expired particles.
   * @param delta Time elapsed in milliseconds (Phaser convention).
   */
  update(delta: number): void {
    const dt = delta / 1000; // convert to seconds

    for (const p of this.pool) {
      if (!p.active) {
        continue;
      }

      // Apply gravity
      p.vy += p.gravity * dt;

      // Move
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // Age
      p.life -= dt;

      // Fade alpha based on remaining life proportion
      if (p.maxLife > 0) {
        p.alpha = Math.max(0, p.life / p.maxLife);
      }

      // Deactivate expired particles
      if (p.life <= 0) {
        p.active = false;
      }
    }
  }

  /**
   * Clears the graphics and redraws all active particles.
   * Call this after update() each frame.
   */
  render(): void {
    this.graphics.clear();

    for (const p of this.pool) {
      if (!p.active || p.alpha <= 0) {
        continue;
      }

      const colorNum = this.colorToNumber(p.color);

      this.graphics.fillStyle(colorNum, p.alpha);

      // Draw small particles as rectangles for a pixel-art look,
      // larger particles as circles for smoother effects.
      if (p.size <= 2) {
        this.graphics.fillRect(
          Math.round(p.x - p.size / 2),
          Math.round(p.y - p.size / 2),
          Math.round(p.size),
          Math.round(p.size)
        );
      } else {
        this.graphics.fillCircle(Math.round(p.x), Math.round(p.y), p.size);
      }
    }
  }

  /**
   * Deactivates all particles immediately.
   */
  clear(): void {
    for (const p of this.pool) {
      p.active = false;
    }
    this.graphics.clear();
  }

  /**
   * Destroys the graphics object and clears the pool.
   */
  destroy(): void {
    this.clear();
    this.graphics.destroy();
    this.pool = [];
  }
}
