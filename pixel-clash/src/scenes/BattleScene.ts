import Phaser from 'phaser';
import {
  TILE_SIZE,
  GRID_WIDTH,
  GRID_HEIGHT,
  ARENA_OFFSET_X,
  ARENA_OFFSET_Y,
  GAME_WIDTH,
  GAME_HEIGHT,
  PLAYER_HP,
  ROUND_TIME,
  ROUNDS_TO_WIN,
  SPRITE_SCALE,
  Direction,
  DIRECTION_VECTORS,
  CARDINAL_DIRECTION,
} from '../config/GameConfig';
import {
  CHARACTERS,
  CHARACTER_IDS,
  CharacterId,
  CharacterConfig,
} from '../config/BalanceConfig';
import { InputManager } from '../systems/InputManager';
import { PhysicsSystem, TileEntity } from '../systems/PhysicsSystem';
import { AbilitySystem, AbilityState } from '../systems/AbilitySystem';
import { tileToPixel } from '../utils/MathUtils';
import { ObjectPool } from '../utils/ObjectPool';
import { CountdownTimer } from '../utils/Timer';

// ---------------------------------------------------------------------------
// Interfaces
// ---------------------------------------------------------------------------

/** Represents a projectile in flight. */
interface Projectile {
  active: boolean;
  x: number;
  y: number;
  gridX: number;
  gridY: number;
  direction: Direction;
  speed: number;
  damage: number;
  sourcePlayer: 1 | 2;
  sprite: Phaser.GameObjects.Image | null;
  distanceTraveled: number;
  maxRange: number;
  bounces: number;
  bouncesLeft: number;
  type: string;
}

/** Represents an active area-of-effect zone. */
interface AoEZone {
  x: number;
  y: number;
  radius: number;
  duration: number;
  elapsed: number;
  damagePerSecond: number;
  pullStrength: number;
  sourcePlayer: 1 | 2;
  type: string;
  particles: boolean;
  graphic: Phaser.GameObjects.Graphics | null;
}

/** Simple player entity for the battle scene. */
interface Player {
  gridX: number;
  gridY: number;
  pixelX: number;
  pixelY: number;
  hp: number;
  maxHp: number;
  direction: Direction;
  charId: CharacterId;
  config: CharacterConfig;
  sprite: Phaser.GameObjects.Image | null;
  isMoving: boolean;
  moveTimer: number;
  moveCooldown: number;
  isDodging: boolean;
  dodgeTimer: number;
  iFramesTimer: number;
  isBlinking: boolean;
  blinkTimer: number;
  isCasting: boolean;
  castTimer: number;
  hpBarFill: Phaser.GameObjects.Graphics | null;
  hpBarDamage: Phaser.GameObjects.Graphics | null;
  hpText: Phaser.GameObjects.Text | null;
  ultBarFill: Phaser.GameObjects.Graphics | null;
  displayHp: number;
  playerNum: 1 | 2;
  shadow: Phaser.GameObjects.Ellipse | null;
  // Phase 2: Hold-to-charge ultimate
  isChargingUltimate: boolean;
  ultimateChargeProgress: number;
  ultimateChargeGraphic: Phaser.GameObjects.Graphics | null;
  // Phase 3: Parry
  isParrying: boolean;
  parryTimer: number;
  parryOnCooldown: boolean;
  parryCooldownTimer: number;
  parryStunTimer: number;
  parryFailTimer: number;
  // Phase 4: Combo
  lastSkillUsed: number;
  lastSkillTimestamp: number;
  comboCount: number;
}

// ---------------------------------------------------------------------------
// BattleScene
// ---------------------------------------------------------------------------

/**
 * BattleScene - The core gameplay scene. Manages the arena, players,
 * projectiles, AoE zones, abilities, and the round/match lifecycle.
 */
export class BattleScene extends Phaser.Scene {
  // Systems
  private inputManager!: InputManager;
  private physicsSystem!: PhysicsSystem;
  private abilitySystem!: AbilitySystem;

  // Entities
  private player1!: Player;
  private player2!: Player;
  private projectilePool!: ObjectPool<Projectile>;
  private activeProjectiles: Projectile[] = [];
  private activeZones: AoEZone[] = [];

  // Match state
  private roundTimer!: CountdownTimer;
  private currentRound: number = 1;
  private p1RoundsWon: number = 0;
  private p2RoundsWon: number = 0;
  private roundActive: boolean = false;
  private matchOver: boolean = false;
  private p1CharId!: CharacterId;
  private p2CharId!: CharacterId;

  // UI elements
  private timerText!: Phaser.GameObjects.Text;
  private roundText!: Phaser.GameObjects.Text;
  private announcementText!: Phaser.GameObjects.Text;
  private p1RoundPips: Phaser.GameObjects.Arc[] = [];
  private p2RoundPips: Phaser.GameObjects.Arc[] = [];
  private p1CooldownIcons: Phaser.GameObjects.Container[] = [];
  private p2CooldownIcons: Phaser.GameObjects.Container[] = [];
  private arenaGraphics!: Phaser.GameObjects.Graphics;
  private vignetteGraphics!: Phaser.GameObjects.Graphics;

  // Visual effects
  private screenShakeIntensity: number = 0;
  private screenShakeDecay: number = 0.9;
  private hitFlashTimers: Map<number, number> = new Map();
  private flashOverlay: Phaser.GameObjects.Graphics | null = null;

  // Phase 5: Arena shrink
  private arenaShrinkStage: number = 0;
  private arenaShrinkTimer: number = 0;
  private shrinkWarningActive: boolean = false;
  private shrinkWarningGraphics: Phaser.GameObjects.Graphics | null = null;
  private arenaRoundElapsed: number = 0;

  constructor() {
    super('BattleScene');
  }

  // -----------------------------------------------------------------------
  // Lifecycle
  // -----------------------------------------------------------------------

  init(data: { p1: CharacterId; p2: CharacterId }): void {
    this.p1CharId = data.p1 || 'kael';
    this.p2CharId = data.p2 || 'sora';
  }

  create(): void {
    // Fade in
    this.cameras.main.fadeIn(500, 0, 0, 0);
    this.cameras.main.setBackgroundColor('#0a0a0a');

    // Initialize systems
    this.inputManager = new InputManager(this);
    this.physicsSystem = new PhysicsSystem();
    this.abilitySystem = new AbilitySystem();

    // Reset match state
    this.currentRound = 1;
    this.p1RoundsWon = 0;
    this.p2RoundsWon = 0;
    this.matchOver = false;
    this.activeProjectiles = [];
    this.activeZones = [];
    this.hitFlashTimers.clear();

    // Draw arena
    this.drawArena();

    // Create players
    this.createPlayers();

    // Register ability system
    this.registerAbilities();

    // Initialize projectile pool
    this.initProjectilePool();

    // Create HUD
    this.createHUD();

    // Start first round
    this.startRound();
  }

  update(time: number, delta: number): void {
    if (!this.roundActive) return;

    // --- Input ---
    const dir1 = this.inputManager.getMovementDirection(1);
    const dir2 = this.inputManager.getMovementDirection(2);

    // --- Player movement ---
    this.handlePlayerMovement(this.player1, dir1, delta);
    this.handlePlayerMovement(this.player2, dir2, delta);

    // --- Abilities ---
    this.handleAbilities(1, this.player1, this.player2);
    this.handleAbilities(2, this.player2, this.player1);

    // --- Update projectiles ---
    this.updateProjectiles(delta);

    // --- Update AoE zones ---
    this.updateZones(delta);

    // --- Update systems ---
    this.abilitySystem.update(delta);
    this.updatePlayerTimers(this.player1, delta);
    this.updatePlayerTimers(this.player2, delta);

    // --- Phase 5: Arena shrink ---
    this.updateArenaShrink(delta);

    // --- Update round timer ---
    this.roundTimer.update(delta);
    this.updateTimerDisplay();

    if (this.roundTimer.isExpired) {
      // Time's up - higher HP wins
      if (this.player1.hp > this.player2.hp) {
        this.endRound(1);
      } else if (this.player2.hp > this.player1.hp) {
        this.endRound(2);
      } else {
        this.endRound('tie');
      }
      return;
    }

    // --- Check death ---
    if (this.player1.hp <= 0) {
      this.spawnDeathBurst(this.player1);
      if (this.player1.sprite) this.player1.sprite.setVisible(false);
      this.endRound(2);
      return;
    }
    if (this.player2.hp <= 0) {
      this.spawnDeathBurst(this.player2);
      if (this.player2.sprite) this.player2.sprite.setVisible(false);
      this.endRound(1);
      return;
    }

    // --- Screen shake ---
    this.updateScreenShake();

    // --- Update HUD ---
    this.updateHUD(delta);

    // --- Clear just-pressed flags (must be last) ---
    this.inputManager.update();
  }

  // -----------------------------------------------------------------------
  // Arena rendering
  // -----------------------------------------------------------------------

  private drawArena(): void {
    this.arenaGraphics = this.add.graphics();

    // Draw floor tiles
    for (let y = 0; y < GRID_HEIGHT; y++) {
      for (let x = 0; x < GRID_WIDTH; x++) {
        const px = ARENA_OFFSET_X + x * TILE_SIZE;
        const py = ARENA_OFFSET_Y + y * TILE_SIZE;
        const isWall = this.physicsSystem.isWall(x, y);

        if (isWall) {
          // Wall tiles - darker with border pattern
          this.arenaGraphics.fillStyle(0x1a1a2e, 1);
          this.arenaGraphics.fillRect(px, py, TILE_SIZE, TILE_SIZE);
          this.arenaGraphics.lineStyle(1, 0x111122, 0.8);
          this.arenaGraphics.strokeRect(px, py, TILE_SIZE, TILE_SIZE);

          // Inner wall detail
          this.arenaGraphics.fillStyle(0x222244, 0.5);
          this.arenaGraphics.fillRect(px + 2, py + 2, TILE_SIZE - 4, TILE_SIZE - 4);
        } else {
          // Floor tiles - subtle checkerboard
          const isLight = (x + y) % 2 === 0;
          const floorColor = isLight ? 0x1c1c28 : 0x181824;
          this.arenaGraphics.fillStyle(floorColor, 1);
          this.arenaGraphics.fillRect(px, py, TILE_SIZE, TILE_SIZE);

          // Subtle grid lines
          this.arenaGraphics.lineStyle(1, 0x222233, 0.3);
          this.arenaGraphics.strokeRect(px, py, TILE_SIZE, TILE_SIZE);
        }
      }
    }

    // Draw arena sprites if available (torches at corners)
    this.createTorches();

    // Vignette overlay
    this.createVignette();
  }

  private createTorches(): void {
    // Place torch indicators at the inner corners of the arena
    const torchPositions = [
      { gx: 1, gy: 1 },
      { gx: GRID_WIDTH - 2, gy: 1 },
      { gx: 1, gy: GRID_HEIGHT - 2 },
      { gx: GRID_WIDTH - 2, gy: GRID_HEIGHT - 2 },
    ];

    for (const pos of torchPositions) {
      const pixel = tileToPixel(pos.gx, pos.gy);

      // Check if torch texture exists; otherwise draw a simple animated glow
      if (this.textures.exists('arena-torch')) {
        const torch = this.add.image(pixel.x, pixel.y, 'arena-torch');
        torch.setScale(SPRITE_SCALE);
        torch.setDepth(2);
      }

      // Flickering glow circle regardless
      const glow = this.add.circle(pixel.x, pixel.y, 14, 0xe67e22, 0.15);
      glow.setDepth(1);

      this.tweens.add({
        targets: glow,
        alpha: { from: 0.1, to: 0.25 },
        scaleX: { from: 0.9, to: 1.1 },
        scaleY: { from: 0.9, to: 1.1 },
        duration: 600 + Phaser.Math.Between(0, 200),
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
  }

  private createVignette(): void {
    this.vignetteGraphics = this.add.graphics();
    this.vignetteGraphics.setDepth(50);

    // Darken edges of the arena for atmosphere
    const cx = ARENA_OFFSET_X + (GRID_WIDTH * TILE_SIZE) / 2;
    const cy = ARENA_OFFSET_Y + (GRID_HEIGHT * TILE_SIZE) / 2;
    const radius = Math.max(GRID_WIDTH, GRID_HEIGHT) * TILE_SIZE * 0.6;

    // We simulate a vignette with a semi-transparent border overlay
    this.vignetteGraphics.fillStyle(0x000000, 0.15);
    this.vignetteGraphics.fillRect(
      ARENA_OFFSET_X - 2,
      ARENA_OFFSET_Y - 2,
      GRID_WIDTH * TILE_SIZE + 4,
      3
    );
    this.vignetteGraphics.fillRect(
      ARENA_OFFSET_X - 2,
      ARENA_OFFSET_Y + GRID_HEIGHT * TILE_SIZE - 1,
      GRID_WIDTH * TILE_SIZE + 4,
      3
    );
    this.vignetteGraphics.fillRect(
      ARENA_OFFSET_X - 2,
      ARENA_OFFSET_Y,
      3,
      GRID_HEIGHT * TILE_SIZE
    );
    this.vignetteGraphics.fillRect(
      ARENA_OFFSET_X + GRID_WIDTH * TILE_SIZE - 1,
      ARENA_OFFSET_Y,
      3,
      GRID_HEIGHT * TILE_SIZE
    );
  }

  // -----------------------------------------------------------------------
  // Player creation
  // -----------------------------------------------------------------------

  private createPlayers(): void {
    this.player1 = this.createPlayer(1, this.p1CharId, 2, 7);
    this.player2 = this.createPlayer(2, this.p2CharId, 12, 7);
  }

  private createPlayer(
    playerNum: 1 | 2,
    charId: CharacterId,
    startGridX: number,
    startGridY: number
  ): Player {
    const config = CHARACTERS[charId];
    const pixel = tileToPixel(startGridX, startGridY);

    // Create sprite
    const textureKey = `${charId}-idle-down`;
    let sprite: Phaser.GameObjects.Image | null = null;
    if (this.textures.exists(textureKey)) {
      sprite = this.add.image(pixel.x, pixel.y, textureKey);
      sprite.setScale(SPRITE_SCALE);
      sprite.setDepth(10);
    }

    // Shadow beneath character
    const shadow = this.add.ellipse(
      pixel.x,
      pixel.y + TILE_SIZE * 0.35,
      TILE_SIZE * 0.6,
      TILE_SIZE * 0.2,
      0x000000,
      0.3
    );
    shadow.setDepth(9);

    return {
      gridX: startGridX,
      gridY: startGridY,
      pixelX: pixel.x,
      pixelY: pixel.y,
      hp: PLAYER_HP,
      maxHp: PLAYER_HP,
      direction: playerNum === 1 ? Direction.RIGHT : Direction.LEFT,
      charId,
      config,
      sprite,
      isMoving: false,
      moveTimer: 0,
      moveCooldown: 1000 / (config.speed * 2), // ms between moves based on speed
      isDodging: false,
      dodgeTimer: 0,
      iFramesTimer: 0,
      isBlinking: false,
      blinkTimer: 0,
      isCasting: false,
      castTimer: 0,
      hpBarFill: null,
      hpBarDamage: null,
      hpText: null,
      ultBarFill: null,
      displayHp: PLAYER_HP,
      playerNum,
      shadow,
      // Phase 2: Ultimate charge
      isChargingUltimate: false,
      ultimateChargeProgress: 0,
      ultimateChargeGraphic: null,
      // Phase 3: Parry
      isParrying: false,
      parryTimer: 0,
      parryOnCooldown: false,
      parryCooldownTimer: 0,
      parryStunTimer: 0,
      parryFailTimer: 0,
      // Phase 4: Combo
      lastSkillUsed: -1,
      lastSkillTimestamp: 0,
      comboCount: 0,
    };
  }

  private resetPlayer(player: Player, gridX: number, gridY: number): void {
    player.gridX = gridX;
    player.gridY = gridY;
    const pixel = tileToPixel(gridX, gridY);
    player.pixelX = pixel.x;
    player.pixelY = pixel.y;
    player.hp = PLAYER_HP;
    player.displayHp = PLAYER_HP;
    player.isMoving = false;
    player.moveTimer = 0;
    player.isDodging = false;
    player.dodgeTimer = 0;
    player.iFramesTimer = 0;
    player.isBlinking = false;
    player.blinkTimer = 0;
    player.isCasting = false;
    player.castTimer = 0;
    player.direction = player.playerNum === 1 ? Direction.RIGHT : Direction.LEFT;
    player.isChargingUltimate = false;
    player.ultimateChargeProgress = 0;
    if (player.ultimateChargeGraphic) {
      player.ultimateChargeGraphic.destroy();
      player.ultimateChargeGraphic = null;
    }
    player.isParrying = false;
    player.parryTimer = 0;
    player.parryOnCooldown = false;
    player.parryCooldownTimer = 0;
    player.parryStunTimer = 0;
    player.parryFailTimer = 0;
    player.lastSkillUsed = -1;
    player.lastSkillTimestamp = 0;
    player.comboCount = 0;

    if (player.sprite) {
      player.sprite.setPosition(pixel.x, pixel.y);
      player.sprite.setAlpha(1);
      player.sprite.setTint(0xffffff);
    }
    if (player.shadow) {
      player.shadow.setPosition(pixel.x, pixel.y + TILE_SIZE * 0.35);
    }
  }

  // -----------------------------------------------------------------------
  // Abilities registration
  // -----------------------------------------------------------------------

  private registerAbilities(): void {
    const p1Config = CHARACTERS[this.p1CharId];
    const p2Config = CHARACTERS[this.p2CharId];

    this.abilitySystem.registerPlayer(
      'p1',
      p1Config.ultimate.chargesNeeded ?? 4,
      {
        skill1: { cooldown: p1Config.skill1.cooldown },
        skill2: { cooldown: p1Config.skill2.cooldown },
        dodge: { cooldown: p1Config.dodge.cooldown },
        blink: { cooldown: p1Config.blink.cooldown },
      }
    );

    this.abilitySystem.registerPlayer(
      'p2',
      p2Config.ultimate.chargesNeeded ?? 4,
      {
        skill1: { cooldown: p2Config.skill1.cooldown },
        skill2: { cooldown: p2Config.skill2.cooldown },
        dodge: { cooldown: p2Config.dodge.cooldown },
        blink: { cooldown: p2Config.blink.cooldown },
      }
    );
  }

  // -----------------------------------------------------------------------
  // Projectile pool
  // -----------------------------------------------------------------------

  private initProjectilePool(): void {
    this.projectilePool = new ObjectPool<Projectile>(
      () => ({
        active: false,
        x: 0,
        y: 0,
        gridX: 0,
        gridY: 0,
        direction: Direction.RIGHT,
        speed: 3,
        damage: 10,
        sourcePlayer: 1,
        sprite: null,
        distanceTraveled: 0,
        maxRange: 8,
        bounces: 0,
        bouncesLeft: 0,
        type: 'default',
      }),
      (proj) => {
        proj.active = false;
        proj.distanceTraveled = 0;
        if (proj.sprite) {
          proj.sprite.setVisible(false);
        }
      },
      10
    );
  }

  // -----------------------------------------------------------------------
  // Player movement
  // -----------------------------------------------------------------------

  private handlePlayerMovement(
    player: Player,
    direction: Direction | null,
    delta: number
  ): void {
    // Don't move during dodge, blink, casting, charging ult, parry stun/fail
    if (player.isDodging || player.isBlinking || player.isCasting) return;
    if (player.isChargingUltimate) return;
    if (player.parryStunTimer > 0 || player.parryFailTimer > 0) return;

    // Movement cooldown
    player.moveTimer -= delta;
    if (player.moveTimer > 0) return;

    if (!direction) return;

    player.direction = direction;
    this.updatePlayerSprite(player);

    const vec = DIRECTION_VECTORS[direction];
    const newX = player.gridX + vec.x;
    const newY = player.gridY + vec.y;

    // Check collision with walls and other player
    const otherPlayer = player.playerNum === 1 ? this.player2 : this.player1;
    const otherEntities: TileEntity[] = [{ gridX: otherPlayer.gridX, gridY: otherPlayer.gridY }];

    if (this.physicsSystem.canMoveTo(newX, newY, otherEntities)) {
      const oldPixel = { x: player.pixelX, y: player.pixelY };
      player.gridX = newX;
      player.gridY = newY;

      const targetPixel = tileToPixel(newX, newY);

      // Phase 6: Squash-stretch on movement start
      if (player.sprite) {
        this.tweens.add({
          targets: player.sprite,
          scaleX: SPRITE_SCALE * 0.85,
          scaleY: SPRITE_SCALE * 1.15,
          duration: 40,
          yoyo: true,
          ease: 'Sine.easeOut',
        });
      }

      // Phase 6: Dust particles at origin
      this.spawnParticleBurst(oldPixel.x, oldPixel.y, '#888888', 2);

      // Smooth movement tween with better easing
      if (player.sprite) {
        this.tweens.add({
          targets: player.sprite,
          x: targetPixel.x,
          y: targetPixel.y,
          duration: player.moveCooldown * 0.8,
          ease: 'Cubic.easeInOut',
        });
      }
      if (player.shadow) {
        this.tweens.add({
          targets: player.shadow,
          x: targetPixel.x,
          y: targetPixel.y + TILE_SIZE * 0.35,
          duration: player.moveCooldown * 0.8,
          ease: 'Cubic.easeInOut',
        });
      }

      player.pixelX = targetPixel.x;
      player.pixelY = targetPixel.y;
      player.moveTimer = player.moveCooldown;
    }
  }

  private updatePlayerSprite(player: Player): void {
    if (!player.sprite) return;

    const dirMap: Record<string, string> = {
      [Direction.UP]: 'up',
      [Direction.DOWN]: 'down',
      [Direction.LEFT]: 'left',
      [Direction.RIGHT]: 'right',
    };

    // Map diagonal directions to nearest cardinal for sprite display
    const cardinal = CARDINAL_DIRECTION[player.direction];
    const textureKey = `${player.charId}-idle-${dirMap[cardinal]}`;
    if (this.textures.exists(textureKey)) {
      player.sprite.setTexture(textureKey);
    }
  }

  private updatePlayerTimers(player: Player, delta: number): void {
    const dt = delta / 1000;

    // iFrames countdown
    if (player.iFramesTimer > 0) {
      player.iFramesTimer -= dt;
      // Ghost visual during dodge (Phase 1), flicker otherwise
      if (player.isDodging) {
        if (player.sprite) player.sprite.setAlpha(0.4);
      } else if (player.sprite) {
        player.sprite.setAlpha(Math.sin(Date.now() * 0.02) > 0 ? 1 : 0.3);
      }
    } else {
      if (player.sprite && player.sprite.alpha < 1 && !player.isParrying) {
        player.sprite.setAlpha(1);
      }
    }

    // Dodge timer
    if (player.isDodging) {
      player.dodgeTimer -= dt;
      if (player.dodgeTimer <= 0) {
        player.isDodging = false;
        // Phase 1: Landing shake
        this.screenShakeIntensity = Math.max(this.screenShakeIntensity, 3);
        // Restore alpha
        if (player.sprite) player.sprite.setAlpha(1);
      }
    }

    // Blink timer
    if (player.isBlinking) {
      player.blinkTimer -= dt;
      if (player.blinkTimer <= 0) {
        player.isBlinking = false;
      }
    }

    // Cast timer
    if (player.isCasting) {
      player.castTimer -= dt;
      if (player.castTimer <= 0) {
        player.isCasting = false;
      }
    }

    // Phase 3: Parry window timer
    if (player.isParrying) {
      player.parryTimer -= dt;
      if (player.parryTimer <= 0) {
        // Parry window expired without being hit = failure
        player.isParrying = false;
        player.parryFailTimer = 0.5;
        if (player.sprite) {
          player.sprite.setTint(0x666666);
        }
      }
    }

    // Phase 3: Parry fail recovery
    if (player.parryFailTimer > 0) {
      player.parryFailTimer -= dt;
      if (player.parryFailTimer <= 0) {
        player.parryFailTimer = 0;
        if (player.sprite) player.sprite.clearTint();
      }
    }

    // Phase 3: Parry stun timer (on the attacker who got parried)
    if (player.parryStunTimer > 0) {
      player.parryStunTimer -= dt;
      if (player.parryStunTimer <= 0) {
        player.parryStunTimer = 0;
        if (player.sprite) player.sprite.clearTint();
      }
    }

    // Phase 3: Parry cooldown
    if (player.parryOnCooldown) {
      player.parryCooldownTimer -= dt;
      if (player.parryCooldownTimer <= 0) {
        player.parryOnCooldown = false;
        player.parryCooldownTimer = 0;
      }
    }

    // Manual ult charge: hold charge button to build ult bar
    const playerNum = player.playerNum;
    if (player.isChargingUltimate) {
      if (this.inputManager.isActionDown(playerNum, 'charge')) {
        const playerId = playerNum === 1 ? 'p1' : 'p2';
        const ultCharge = this.abilitySystem.getUltimateCharge(playerId);
        const chargesNeeded = ultCharge.required;
        // Fill all charges over 2.5s total
        player.ultimateChargeProgress += dt / 2.5;
        if (player.ultimateChargeProgress >= 1) {
          player.ultimateChargeProgress = 0;
          // Add all remaining charges at once
          for (let i = ultCharge.current; i < chargesNeeded; i++) {
            this.abilitySystem.addUltimateCharge(playerId);
          }
        }
        // Update charge ring graphic
        this.drawUltimateChargeRing(player);
        // Sprite glow intensifies
        if (player.sprite) {
          const t = player.ultimateChargeProgress;
          const r = Math.floor(255 * t);
          const g = Math.floor(255 * t);
          const b = Math.floor(100 * (1 - t));
          player.sprite.setTint(Phaser.Display.Color.GetColor(r, g, b));
        }
      } else {
        // Released charge button
        this.cancelUltimateCharge(player);
      }
    }
  }

  // -----------------------------------------------------------------------
  // Ability handling
  // -----------------------------------------------------------------------

  private handleAbilities(
    playerNum: 1 | 2,
    caster: Player,
    target: Player
  ): void {
    const playerId = playerNum === 1 ? 'p1' : 'p2';

    // Block all abilities during parry stun/fail
    if (caster.parryStunTimer > 0 || caster.parryFailTimer > 0) return;

    // Skill 1 (index 0)
    if (
      this.inputManager.isActionJustPressed(playerNum, 'skill1') &&
      this.abilitySystem.canUseAbility(playerId, 0) &&
      !caster.isDodging &&
      !caster.isBlinking &&
      !caster.isChargingUltimate
    ) {
      this.executeSkill1(caster, target);
      this.abilitySystem.useAbility(playerId, 0);
      // Phase 4: Track combo
      this.trackCombo(caster, 0);
    }

    // Skill 2 (index 1)
    if (
      this.inputManager.isActionJustPressed(playerNum, 'skill2') &&
      this.abilitySystem.canUseAbility(playerId, 1) &&
      !caster.isDodging &&
      !caster.isBlinking &&
      !caster.isChargingUltimate
    ) {
      this.executeSkill2(caster, target);
      this.abilitySystem.useAbility(playerId, 1);
      // Phase 4: Track combo
      this.trackCombo(caster, 1);
    }

    // Ultimate - instant press (index 2)
    if (
      this.inputManager.isActionJustPressed(playerNum, 'ultimate') &&
      this.abilitySystem.canUseAbility(playerId, 2) &&
      !caster.isDodging &&
      !caster.isBlinking
    ) {
      this.executeUltimate(caster, target);
      this.abilitySystem.useAbility(playerId, 2);
      this.abilitySystem.consumeUltimateCharge(playerId);
    }

    // Charge button: hold to charge ult bar
    if (!caster.isChargingUltimate &&
      this.inputManager.isActionJustPressed(playerNum, 'charge') &&
      !caster.isDodging &&
      !caster.isBlinking &&
      !caster.isCasting
    ) {
      caster.isChargingUltimate = true;
      caster.ultimateChargeProgress = 0;
    }

    // Dodge (index 3)
    if (
      this.inputManager.isActionJustPressed(playerNum, 'dodge') &&
      this.abilitySystem.canUseAbility(playerId, 3) &&
      !caster.isDodging &&
      !caster.isBlinking &&
      !caster.isChargingUltimate
    ) {
      this.executeDodge(caster);
      this.abilitySystem.useAbility(playerId, 3);
    }

    // Blink (index 4)
    if (
      this.inputManager.isActionJustPressed(playerNum, 'blink') &&
      this.abilitySystem.canUseAbility(playerId, 4) &&
      !caster.isDodging &&
      !caster.isBlinking &&
      !caster.isChargingUltimate
    ) {
      this.executeBlink(caster, target);
      this.abilitySystem.useAbility(playerId, 4);
    }

    // Phase 3: Parry
    if (
      this.inputManager.isActionJustPressed(playerNum, 'parry') &&
      !caster.parryOnCooldown &&
      !caster.isDodging &&
      !caster.isBlinking &&
      !caster.isChargingUltimate &&
      !caster.isParrying &&
      caster.parryFailTimer <= 0
    ) {
      caster.isParrying = true;
      caster.parryTimer = 0.3; // 0.3s parry window
      caster.parryOnCooldown = true;
      caster.parryCooldownTimer = 9; // 9s cooldown
      // Gold tint during parry window
      if (caster.sprite) {
        caster.sprite.setTint(0xffd700);
      }
      // Gold particles
      this.spawnParticleBurst(caster.pixelX, caster.pixelY, '#ffd700', 5);
    }
  }

  private executeSkill1(caster: Player, target: Player): void {
    const config = caster.config.skill1;
    const playerId = caster.playerNum === 1 ? 'p1' : 'p2';

    // If projectile-based (has projectileSpeed)
    if (config.projectileSpeed) {
      this.spawnProjectile(caster, config.damage, config.range ?? 8, config.projectileSpeed, config.bounces ?? 0);
    } else {
      // Melee / arc attack
      const range = config.range ?? 1;
      const tiles = config.arc === 'horizontal'
        ? this.physicsSystem.getTilesInArc(caster.gridX, caster.gridY, caster.direction, range)
        : this.physicsSystem.getTilesInLine(caster.gridX, caster.gridY, caster.direction, range);

      // Check if target is in affected tiles
      const hit = tiles.some((t) => t.x === target.gridX && t.y === target.gridY);
      if (hit) {
        this.applyDamage(target, config.damage, caster);
        this.abilitySystem.addUltimateCharge(playerId);

        // Life steal if applicable
        if (config.healAmount) {
          caster.hp = Math.min(caster.hp + config.healAmount, caster.maxHp);
        }
      }

      // Visual effect for attack area
      this.flashTiles(tiles, caster.config.palette.accent, 200);
    }

    // Brief cast animation
    caster.isCasting = true;
    caster.castTimer = 0.15;
  }

  private executeSkill2(caster: Player, target: Player): void {
    const config = caster.config.skill2;
    const playerId = caster.playerNum === 1 ? 'p1' : 'p2';

    // Check for AoE / zone abilities (e.g., Zyn's gravity well)
    if (config.dps !== undefined && config.radius !== undefined) {
      // Create AoE zone at target's position or caster's direction
      this.createAoEZone({
        x: target.gridX,
        y: target.gridY,
        radius: config.radius,
        duration: config.duration ?? 2,
        elapsed: 0,
        damagePerSecond: config.dps,
        pullStrength: config.pullDuration ? 1 : 0,
        sourcePlayer: caster.playerNum,
        type: 'skill2-zone',
        particles: true,
        graphic: null,
      });
    } else if (config.blockDuration) {
      // Shield/reflect ability (e.g., Kael's flame shield)
      caster.iFramesTimer = config.blockDuration;
      // Visual indicator
      if (caster.sprite) {
        this.tweens.add({
          targets: caster.sprite,
          tint: 0x44aaff,
          duration: 100,
          yoyo: true,
          repeat: Math.floor(config.blockDuration * 5),
        });
      }
    } else if (config.range === 0 || config.range === undefined) {
      // Self-centered ability (e.g., Pip's mine, Morrax's soul cage)
      const tiles = this.physicsSystem.getTilesInRadius(
        caster.gridX,
        caster.gridY,
        2
      );
      const hit = tiles.some(
        (t) => t.x === target.gridX && t.y === target.gridY
      );
      if (hit) {
        this.applyDamage(target, config.damage, caster);
        this.abilitySystem.addUltimateCharge(playerId);
      }
      this.flashTiles(tiles, caster.config.palette.secondary, 300);
    } else {
      // Ranged skill 2 (e.g., Sora's lightning bolt)
      const tiles = this.physicsSystem.getTilesInLine(
        caster.gridX,
        caster.gridY,
        caster.direction,
        config.range
      );
      const hit = tiles.some(
        (t) => t.x === target.gridX && t.y === target.gridY
      );
      if (hit) {
        this.applyDamage(target, config.damage, caster);
        this.abilitySystem.addUltimateCharge(playerId);
      }
      this.flashTiles(tiles, caster.config.palette.accent, 250);
    }

    caster.isCasting = true;
    caster.castTimer = 0.2;
  }

  private executeUltimate(caster: Player, target: Player): void {
    const config = caster.config.ultimate;
    const playerId = caster.playerNum === 1 ? 'p1' : 'p2';

    // Large AoE ultimate
    if (config.radius) {
      const tiles = this.physicsSystem.getTilesInRadius(
        caster.gridX,
        caster.gridY,
        config.radius
      );
      const hit = tiles.some(
        (t) => t.x === target.gridX && t.y === target.gridY
      );
      if (hit) {
        this.applyDamage(target, config.damage, caster);
      }
      this.flashTiles(tiles, caster.config.palette.primary, 500);
    } else {
      // Targeted/line ultimate
      const tiles = this.physicsSystem.getTilesInLine(
        caster.gridX,
        caster.gridY,
        caster.direction,
        Math.max(GRID_WIDTH, GRID_HEIGHT)
      );
      const hit = tiles.some(
        (t) => t.x === target.gridX && t.y === target.gridY
      );
      if (hit) {
        this.applyDamage(target, config.damage, caster);
      }
      this.flashTiles(tiles, caster.config.palette.primary, 500);
    }

    // Screen flash
    this.cameras.main.flash(300, 255, 255, 255, false, undefined, this);

    // Phase 7: Bigger screen shake + camera zoom
    this.screenShakeIntensity = Math.max(this.screenShakeIntensity, 10);

    // Phase 7: Camera zoom on ultimate
    this.cameras.main.setZoom(1.05);
    this.tweens.add({
      targets: this.cameras.main,
      zoom: 1,
      duration: 300,
      ease: 'Power2',
    });

    caster.isCasting = true;
    caster.castTimer = 0.3;
  }

  private executeDodge(player: Player): void {
    const config = player.config.dodge;

    // In-place dodge: no displacement, just i-frames
    // Visual feedback: sprite flickers/ghosts in place
    if (player.sprite) {
      player.sprite.setAlpha(0.4);
    }

    // Burst particles at current position to indicate dodge
    this.spawnParticleBurst(player.pixelX, player.pixelY, '#ffffff', 5);

    player.isDodging = true;
    player.dodgeTimer = config.iFrames;
    player.iFramesTimer = config.iFrames;
  }

  private executeBlink(caster: Player, target: Player): void {
    const config = caster.config.blink;

    let destX = caster.gridX;
    let destY = caster.gridY;

    if (config.special === 'teleportBehindEnemy') {
      // Teleport behind the opponent
      const vec = DIRECTION_VECTORS[target.direction];
      const behindX = target.gridX - vec.x;
      const behindY = target.gridY - vec.y;
      if (this.physicsSystem.isWalkable(behindX, behindY)) {
        destX = behindX;
        destY = behindY;
      }
    } else if (config.special === 'swapWithEnemy') {
      // Swap positions with enemy
      const tempX = caster.gridX;
      const tempY = caster.gridY;
      destX = target.gridX;
      destY = target.gridY;
      target.gridX = tempX;
      target.gridY = tempY;
      const targetPixel = tileToPixel(tempX, tempY);
      target.pixelX = targetPixel.x;
      target.pixelY = targetPixel.y;
      if (target.sprite) {
        this.tweens.add({
          targets: target.sprite,
          x: targetPixel.x,
          y: targetPixel.y,
          duration: 150,
          ease: 'Power2',
        });
      }
      if (target.shadow) {
        this.tweens.add({
          targets: target.shadow,
          x: targetPixel.x,
          y: targetPixel.y + TILE_SIZE * 0.35,
          duration: 150,
          ease: 'Power2',
        });
      }
    } else if (config.special === 'teleportToMine') {
      // Teleport forward by distance tiles
      const result = this.physicsSystem.getTargetTile(
        caster.gridX,
        caster.gridY,
        caster.direction,
        config.distance || 3
      );
      destX = result.x;
      destY = result.y;
    } else {
      // Standard blink forward
      const result = this.physicsSystem.getTargetTile(
        caster.gridX,
        caster.gridY,
        caster.direction,
        config.distance
      );
      destX = result.x;
      destY = result.y;
    }

    // Spawn vanish particles at old position
    this.spawnParticleBurst(caster.pixelX, caster.pixelY, caster.config.palette.accent, 6);

    caster.gridX = destX;
    caster.gridY = destY;
    const pixel = tileToPixel(destX, destY);
    caster.pixelX = pixel.x;
    caster.pixelY = pixel.y;

    // Instant teleport (no tween, just position)
    if (caster.sprite) {
      caster.sprite.setPosition(pixel.x, pixel.y);
    }
    if (caster.shadow) {
      caster.shadow.setPosition(pixel.x, pixel.y + TILE_SIZE * 0.35);
    }

    // Spawn appear particles at new position
    this.spawnParticleBurst(pixel.x, pixel.y, caster.config.palette.accent, 6);

    caster.isBlinking = true;
    caster.blinkTimer = 0.1;
  }

  // -----------------------------------------------------------------------
  // Projectiles
  // -----------------------------------------------------------------------

  private spawnProjectile(
    caster: Player,
    damage: number,
    range: number,
    speed: number,
    bounces: number
  ): void {
    const proj = this.projectilePool.get();
    proj.active = true;
    proj.gridX = caster.gridX;
    proj.gridY = caster.gridY;
    proj.direction = caster.direction;
    proj.speed = speed;
    proj.damage = damage;
    proj.sourcePlayer = caster.playerNum;
    proj.distanceTraveled = 0;
    proj.maxRange = range;
    proj.bounces = bounces;
    proj.bouncesLeft = bounces;
    proj.type = caster.charId;

    const pixel = tileToPixel(caster.gridX, caster.gridY);
    proj.x = pixel.x;
    proj.y = pixel.y;

    // Create or reuse sprite
    const textureKey = 'projectile-default';
    if (!proj.sprite && this.textures.exists(textureKey)) {
      proj.sprite = this.add.image(pixel.x, pixel.y, textureKey);
      proj.sprite.setScale(2);
      proj.sprite.setDepth(15);
    }
    if (proj.sprite) {
      proj.sprite.setPosition(pixel.x, pixel.y);
      proj.sprite.setVisible(true);
      // Tint based on character
      const tintColor = Phaser.Display.Color.HexStringToColor(
        caster.config.palette.accent
      ).color;
      proj.sprite.setTint(tintColor);
    }

    this.activeProjectiles.push(proj);
  }

  private updateProjectiles(delta: number): void {
    const dt = delta / 1000;
    const target1 = this.player1;
    const target2 = this.player2;

    for (let i = this.activeProjectiles.length - 1; i >= 0; i--) {
      const proj = this.activeProjectiles[i];
      if (!proj.active) {
        this.activeProjectiles.splice(i, 1);
        this.projectilePool.release(proj);
        continue;
      }

      // Move projectile
      const vec = DIRECTION_VECTORS[proj.direction];
      const moveAmount = proj.speed * dt * TILE_SIZE;
      proj.x += vec.x * moveAmount;
      proj.y += vec.y * moveAmount;
      proj.distanceTraveled += proj.speed * dt;

      // Update grid position
      proj.gridX = Math.round((proj.x - ARENA_OFFSET_X) / TILE_SIZE);
      proj.gridY = Math.round((proj.y - ARENA_OFFSET_Y) / TILE_SIZE);

      if (proj.sprite) {
        proj.sprite.setPosition(proj.x, proj.y);
      }

      // Check range limit
      if (proj.distanceTraveled >= proj.maxRange) {
        proj.active = false;
        continue;
      }

      // Check wall collision
      if (this.physicsSystem.isWall(proj.gridX, proj.gridY)) {
        if (proj.bouncesLeft > 0) {
          // Bounce: reverse direction
          proj.bouncesLeft--;
          if (vec.x !== 0) {
            proj.direction =
              proj.direction === Direction.LEFT
                ? Direction.RIGHT
                : Direction.LEFT;
          } else {
            proj.direction =
              proj.direction === Direction.UP
                ? Direction.DOWN
                : Direction.UP;
          }
        } else {
          proj.active = false;
          continue;
        }
      }

      // Check hit against opponent
      const opponent = proj.sourcePlayer === 1 ? target2 : target1;
      if (proj.gridX === opponent.gridX && proj.gridY === opponent.gridY) {
        if (opponent.iFramesTimer <= 0) {
          this.applyDamage(opponent, proj.damage, proj.sourcePlayer === 1 ? target1 : target2);
          const srcId = proj.sourcePlayer === 1 ? 'p1' : 'p2';
          this.abilitySystem.addUltimateCharge(srcId);
        }
        proj.active = false;
        this.spawnParticleBurst(proj.x, proj.y, '#ffffff', 4);
      }
    }
  }

  // -----------------------------------------------------------------------
  // AoE zones
  // -----------------------------------------------------------------------

  private createAoEZone(zone: AoEZone): void {
    // Create visual representation
    const pixel = tileToPixel(zone.x, zone.y);
    const g = this.add.graphics();
    g.setDepth(5);
    zone.graphic = g;

    this.activeZones.push(zone);
  }

  private updateZones(delta: number): void {
    const dt = delta / 1000;

    for (let i = this.activeZones.length - 1; i >= 0; i--) {
      const zone = this.activeZones[i];
      zone.elapsed += dt;

      if (zone.elapsed >= zone.duration) {
        // Remove expired zone
        if (zone.graphic) {
          zone.graphic.destroy();
        }
        this.activeZones.splice(i, 1);
        continue;
      }

      // Redraw zone visual
      if (zone.graphic) {
        zone.graphic.clear();
        const pixel = tileToPixel(zone.x, zone.y);
        const alpha = 0.2 * (1 - zone.elapsed / zone.duration);
        zone.graphic.fillStyle(0x8e44ad, alpha);
        zone.graphic.fillCircle(
          pixel.x,
          pixel.y,
          zone.radius * TILE_SIZE
        );
      }

      // Apply damage per second to players in zone
      const target =
        zone.sourcePlayer === 1 ? this.player2 : this.player1;
      const dist =
        Math.abs(target.gridX - zone.x) + Math.abs(target.gridY - zone.y);
      if (dist <= zone.radius && target.iFramesTimer <= 0) {
        this.applyDamage(target, zone.damagePerSecond * dt, zone.sourcePlayer === 1 ? this.player1 : this.player2);
      }

      // Pull effect
      if (zone.pullStrength > 0 && dist <= zone.radius + 1 && dist > 0) {
        // Gently pull toward zone center (handled every ~0.5s)
        if (Math.random() < dt * 2) {
          const dx = zone.x - target.gridX;
          const dy = zone.y - target.gridY;
          let pullDir: Direction;
          if (Math.abs(dx) >= Math.abs(dy)) {
            pullDir = dx > 0 ? Direction.RIGHT : Direction.LEFT;
          } else {
            pullDir = dy > 0 ? Direction.DOWN : Direction.UP;
          }
          const pullVec = DIRECTION_VECTORS[pullDir];
          const newX = target.gridX + pullVec.x;
          const newY = target.gridY + pullVec.y;
          if (this.physicsSystem.isWalkable(newX, newY)) {
            target.gridX = newX;
            target.gridY = newY;
            const pixel = tileToPixel(newX, newY);
            target.pixelX = pixel.x;
            target.pixelY = pixel.y;
            if (target.sprite) {
              this.tweens.add({
                targets: target.sprite,
                x: pixel.x,
                y: pixel.y,
                duration: 200,
                ease: 'Power1',
              });
            }
            if (target.shadow) {
              this.tweens.add({
                targets: target.shadow,
                x: pixel.x,
                y: pixel.y + TILE_SIZE * 0.35,
                duration: 200,
                ease: 'Power1',
              });
            }
          }
        }
      }
    }
  }

  // -----------------------------------------------------------------------
  // Damage and effects
  // -----------------------------------------------------------------------

  private applyDamage(target: Player, amount: number, source: Player): void {
    if (target.iFramesTimer > 0) return;

    // Phase 3: Parry check
    if (target.isParrying) {
      // Successful parry! Reflect 1.5x damage back to attacker
      target.isParrying = false;
      if (target.sprite) target.sprite.clearTint();

      const reflectedDamage = amount * 1.5;
      source.hp = Math.max(0, source.hp - reflectedDamage);
      source.parryStunTimer = 1.0; // Stun attacker for 1s
      if (source.sprite) source.sprite.setTint(0xffd700);

      // Big gold VFX
      this.spawnParticleBurst(target.pixelX, target.pixelY, '#ffd700', 8);
      this.spawnParticleBurst(source.pixelX, source.pixelY, '#ffd700', 5);
      this.showDamageNumber(source.pixelX, source.pixelY, Math.round(reflectedDamage));

      // Screen flash + shake
      this.cameras.main.flash(200, 255, 215, 0, false, undefined, this);
      this.screenShakeIntensity = Math.max(this.screenShakeIntensity, 6);

      // "PARRY!" popup
      const parryText = this.add.text(target.pixelX, target.pixelY - 30, 'PARRY!', {
        fontFamily: '"Press Start 2P"',
        fontSize: '12px',
        color: '#ffd700',
      });
      parryText.setOrigin(0.5).setDepth(60);
      this.tweens.add({
        targets: parryText,
        y: target.pixelY - 60,
        alpha: 0,
        scale: 1.5,
        duration: 800,
        ease: 'Power2',
        onComplete: () => parryText.destroy(),
      });
      return;
    }

    // Phase 2: Interrupt ultimate charge
    if (target.isChargingUltimate) {
      this.cancelUltimateCharge(target);
    }

    target.hp = Math.max(0, target.hp - amount);

    // Hit flash on sprite
    if (target.sprite) {
      target.sprite.setTint(0xff0000);
      this.time.delayedCall(100, () => {
        if (target.sprite) target.sprite.clearTint();
      });
    }

    // Phase 7: Scaled screen shake
    this.screenShakeIntensity = Math.max(this.screenShakeIntensity, Math.min(amount * 0.25, 6));

    // Phase 7: Hit-stop (50ms freeze)
    this.time.timeScale = 0;
    this.time.delayedCall(1, () => {
      setTimeout(() => {
        if (this.time) this.time.timeScale = 1;
      }, 50);
    });

    // Phase 7: Flash overlay on heavy hits (>= 20 damage)
    if (amount >= 20) {
      this.cameras.main.flash(150, 255, 255, 255, false, undefined, this);
    }

    // Spawn hit particles
    this.spawnParticleBurst(target.pixelX, target.pixelY, '#ff4444', 4);

    // Phase 8: Ground impact mark
    const mark = this.add.circle(target.pixelX, target.pixelY + 10, 6, 0x222222, 0.4);
    mark.setDepth(3);
    this.tweens.add({
      targets: mark,
      alpha: 0,
      duration: 2000,
      onComplete: () => mark.destroy(),
    });

    // Damage number popup
    this.showDamageNumber(target.pixelX, target.pixelY, Math.round(amount));
  }

  private showDamageNumber(x: number, y: number, amount: number): void {
    const dmgText = this.add.text(x, y - 10, `-${amount}`, {
      fontFamily: '"Press Start 2P"',
      fontSize: '10px',
      color: '#ff4444',
      shadow: {
        offsetX: 1,
        offsetY: 1,
        color: '#000000',
        blur: 0,
        stroke: false,
        fill: true,
      },
    });
    dmgText.setOrigin(0.5);
    dmgText.setDepth(60);

    this.tweens.add({
      targets: dmgText,
      y: y - 40,
      alpha: 0,
      duration: 800,
      ease: 'Power2',
      onComplete: () => {
        dmgText.destroy();
      },
    });
  }

  private flashTiles(
    tiles: { x: number; y: number }[],
    colorHex: string,
    duration: number
  ): void {
    const color = Phaser.Display.Color.HexStringToColor(colorHex).color;
    const g = this.add.graphics();
    g.setDepth(4);

    for (const tile of tiles) {
      const px = ARENA_OFFSET_X + tile.x * TILE_SIZE;
      const py = ARENA_OFFSET_Y + tile.y * TILE_SIZE;
      g.fillStyle(color, 0.35);
      g.fillRect(px, py, TILE_SIZE, TILE_SIZE);
    }

    this.tweens.add({
      targets: g,
      alpha: 0,
      duration,
      ease: 'Power2',
      onComplete: () => {
        g.destroy();
      },
    });
  }

  private spawnParticleBurst(
    x: number,
    y: number,
    colorHex: string,
    count: number
  ): void {
    const color = Phaser.Display.Color.HexStringToColor(colorHex).color;

    for (let i = 0; i < count; i++) {
      const particle = this.add.circle(
        x,
        y,
        Phaser.Math.Between(2, 4),
        color,
        0.8
      );
      particle.setDepth(20);

      const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
      const dist = Phaser.Math.Between(15, 40);

      this.tweens.add({
        targets: particle,
        x: x + Math.cos(angle) * dist,
        y: y + Math.sin(angle) * dist,
        alpha: 0,
        scale: 0.2,
        duration: Phaser.Math.Between(300, 600),
        ease: 'Power2',
        onComplete: () => {
          particle.destroy();
        },
      });
    }
  }

  // -----------------------------------------------------------------------
  // Phase 2: Ultimate charge helpers
  // -----------------------------------------------------------------------

  private cancelUltimateCharge(player: Player): void {
    player.isChargingUltimate = false;
    player.ultimateChargeProgress = 0;
    if (player.ultimateChargeGraphic) {
      player.ultimateChargeGraphic.destroy();
      player.ultimateChargeGraphic = null;
    }
    if (player.sprite) {
      player.sprite.clearTint();
    }
  }

  private drawUltimateChargeRing(player: Player): void {
    if (!player.ultimateChargeGraphic) {
      player.ultimateChargeGraphic = this.add.graphics();
      player.ultimateChargeGraphic.setDepth(25);
    }
    const g = player.ultimateChargeGraphic;
    g.clear();

    const cx = player.pixelX;
    const cy = player.pixelY - TILE_SIZE * 0.6;
    const radius = 14;
    const progress = player.ultimateChargeProgress;

    // Background ring
    g.lineStyle(2, 0x333333, 0.5);
    g.strokeCircle(cx, cy, radius);

    // Progress arc
    g.lineStyle(3, 0xf1c40f, 0.9);
    g.beginPath();
    g.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2, false);
    g.strokePath();

    // Center glow
    if (progress >= 1) {
      g.fillStyle(0xf1c40f, 0.3);
      g.fillCircle(cx, cy, radius * 0.6);
    }
  }

  // -----------------------------------------------------------------------
  // Phase 4: Combo system
  // -----------------------------------------------------------------------

  private trackCombo(player: Player, skillIndex: number): void {
    const now = Date.now();
    const timeSinceLast = now - player.lastSkillTimestamp;

    if (player.lastSkillUsed !== -1 && player.lastSkillUsed !== skillIndex && timeSinceLast < 1500) {
      // Combo! Different skill within 1.5s
      player.comboCount++;
      const multiplier = player.lastSkillUsed === 0 && skillIndex === 1 ? 1.5 : 1.25;

      // Show combo popup
      const comboText = this.add.text(player.pixelX, player.pixelY - 35, `COMBO x${player.comboCount + 1}!`, {
        fontFamily: '"Press Start 2P"',
        fontSize: '10px',
        color: '#f1c40f',
      });
      comboText.setOrigin(0.5).setDepth(60);
      this.tweens.add({
        targets: comboText,
        y: player.pixelY - 65,
        alpha: 0,
        scale: 1.3,
        duration: 800,
        ease: 'Power2',
        onComplete: () => comboText.destroy(),
      });

      // Combo particles + brief flash
      this.spawnParticleBurst(player.pixelX, player.pixelY, '#f1c40f', 4);

      // Apply bonus damage to the target (handled via combo multiplier in applyDamage context)
      // Store multiplier for the current frame's damage
      (player as any).__comboMultiplier = multiplier;
    } else {
      player.comboCount = 0;
      (player as any).__comboMultiplier = 1;
    }

    player.lastSkillUsed = skillIndex;
    player.lastSkillTimestamp = now;
  }

  // -----------------------------------------------------------------------
  // Phase 5: Arena shrink
  // -----------------------------------------------------------------------

  private updateArenaShrink(delta: number): void {
    const dt = delta / 1000;
    this.arenaRoundElapsed += dt;

    // Shrink stages at 20s, 40s, 60s
    const SHRINK_INTERVAL = 20;
    const MAX_STAGES = 3;
    const targetStage = Math.min(Math.floor(this.arenaRoundElapsed / SHRINK_INTERVAL), MAX_STAGES);

    // Warning: 3s before next shrink
    const timeToNextShrink = (targetStage < MAX_STAGES)
      ? ((targetStage + 1) * SHRINK_INTERVAL) - this.arenaRoundElapsed
      : Infinity;

    if (timeToNextShrink <= 3 && timeToNextShrink > 0 && !this.shrinkWarningActive) {
      this.shrinkWarningActive = true;
      this.showShrinkWarning(targetStage + 1);
    }

    if (targetStage > this.arenaShrinkStage) {
      this.arenaShrinkStage = targetStage;
      this.shrinkWarningActive = false;
      this.performArenaShrink(this.arenaShrinkStage);
    }
  }

  private showShrinkWarning(stage: number): void {
    // Flash tiles that will become walls
    const shrinkTiles = this.getShrinkTiles(stage);
    if (shrinkTiles.length === 0) return;

    // Create warning flashing graphics
    if (this.shrinkWarningGraphics) this.shrinkWarningGraphics.destroy();
    this.shrinkWarningGraphics = this.add.graphics();
    this.shrinkWarningGraphics.setDepth(6);

    // Flash red warning
    let flashCount = 0;
    const flashTimer = this.time.addEvent({
      delay: 300,
      callback: () => {
        if (!this.shrinkWarningGraphics) return;
        this.shrinkWarningGraphics.clear();
        if (flashCount % 2 === 0) {
          this.shrinkWarningGraphics.fillStyle(0xe74c3c, 0.3);
          for (const tile of shrinkTiles) {
            const px = ARENA_OFFSET_X + tile.x * TILE_SIZE;
            const py = ARENA_OFFSET_Y + tile.y * TILE_SIZE;
            this.shrinkWarningGraphics.fillRect(px, py, TILE_SIZE, TILE_SIZE);
          }
        }
        flashCount++;
        if (flashCount > 9) {
          flashTimer.destroy();
          if (this.shrinkWarningGraphics) {
            this.shrinkWarningGraphics.destroy();
            this.shrinkWarningGraphics = null;
          }
        }
      },
      repeat: 9,
    });
  }

  private getShrinkTiles(stage: number): { x: number; y: number }[] {
    // Each stage shrinks by 1 tile on each side
    // Stage 1: row/col 1 and 13 become walls (13x13 → 11x11 walkable)
    // Stage 2: row/col 2 and 12 become walls (11x11 → 9x9)
    // Stage 3: row/col 3 and 11 become walls (9x9 → 7x7)
    const tiles: { x: number; y: number }[] = [];
    const inner = stage; // 1, 2, or 3

    for (let x = 0; x < GRID_WIDTH; x++) {
      for (let y = 0; y < GRID_HEIGHT; y++) {
        if (x === inner || x === GRID_WIDTH - 1 - inner ||
            y === inner || y === GRID_HEIGHT - 1 - inner) {
          // Only add tiles that aren't already walls
          if (!this.physicsSystem.isWall(x, y)) {
            tiles.push({ x, y });
          }
        }
      }
    }
    return tiles;
  }

  private performArenaShrink(stage: number): void {
    const tiles = this.getShrinkTiles(stage);

    // Push players out of shrinking tiles
    for (const player of [this.player1, this.player2]) {
      if (tiles.some(t => t.x === player.gridX && t.y === player.gridY)) {
        // Push toward center
        const centerX = Math.floor(GRID_WIDTH / 2);
        const centerY = Math.floor(GRID_HEIGHT / 2);
        const dx = centerX - player.gridX;
        const dy = centerY - player.gridY;
        const pushX = dx !== 0 ? (dx > 0 ? 1 : -1) : 0;
        const pushY = dy !== 0 ? (dy > 0 ? 1 : -1) : 0;
        const newX = player.gridX + pushX;
        const newY = player.gridY + pushY;
        if (this.physicsSystem.isWalkable(newX, newY)) {
          player.gridX = newX;
          player.gridY = newY;
          const pixel = tileToPixel(newX, newY);
          player.pixelX = pixel.x;
          player.pixelY = pixel.y;
          if (player.sprite) player.sprite.setPosition(pixel.x, pixel.y);
          if (player.shadow) player.shadow.setPosition(pixel.x, pixel.y + TILE_SIZE * 0.35);
        }
      }
    }

    // Set new walls
    for (const tile of tiles) {
      this.physicsSystem.setWall(tile.x, tile.y, true);
    }

    // Redraw arena with new walls
    this.arenaGraphics.clear();
    for (let y = 0; y < GRID_HEIGHT; y++) {
      for (let x = 0; x < GRID_WIDTH; x++) {
        const px = ARENA_OFFSET_X + x * TILE_SIZE;
        const py = ARENA_OFFSET_Y + y * TILE_SIZE;
        const isWall = this.physicsSystem.isWall(x, y);

        if (isWall) {
          // Check if this is a newly added wall (lava-ish)
          const isNew = tiles.some(t => t.x === x && t.y === y);
          if (isNew) {
            this.arenaGraphics.fillStyle(0x2a1a1a, 1);
          } else {
            this.arenaGraphics.fillStyle(0x1a1a2e, 1);
          }
          this.arenaGraphics.fillRect(px, py, TILE_SIZE, TILE_SIZE);
          this.arenaGraphics.lineStyle(1, 0x111122, 0.8);
          this.arenaGraphics.strokeRect(px, py, TILE_SIZE, TILE_SIZE);
          if (!isNew) {
            this.arenaGraphics.fillStyle(0x222244, 0.5);
            this.arenaGraphics.fillRect(px + 2, py + 2, TILE_SIZE - 4, TILE_SIZE - 4);
          } else {
            // Lava glow on new walls
            this.arenaGraphics.fillStyle(0xe74c3c, 0.15);
            this.arenaGraphics.fillRect(px + 2, py + 2, TILE_SIZE - 4, TILE_SIZE - 4);
          }
        } else {
          const isLight = (x + y) % 2 === 0;
          const floorColor = isLight ? 0x1c1c28 : 0x181824;
          this.arenaGraphics.fillStyle(floorColor, 1);
          this.arenaGraphics.fillRect(px, py, TILE_SIZE, TILE_SIZE);
          this.arenaGraphics.lineStyle(1, 0x222233, 0.3);
          this.arenaGraphics.strokeRect(px, py, TILE_SIZE, TILE_SIZE);
        }
      }
    }

    // Screen shake on shrink
    this.screenShakeIntensity = Math.max(this.screenShakeIntensity, 8);

    // Announcement
    this.showAnnouncement('ARENA SHRINKS!', 800);
  }

  // -----------------------------------------------------------------------
  // Phase 8: Death pixel burst
  // -----------------------------------------------------------------------

  private spawnDeathBurst(player: Player): void {
    const cx = player.pixelX;
    const cy = player.pixelY;
    const color = Phaser.Display.Color.HexStringToColor(player.config.palette.primary).color;

    for (let i = 0; i < 20; i++) {
      const size = Phaser.Math.Between(3, 6);
      const fragment = this.add.rectangle(cx, cy, size, size, color, 0.9);
      fragment.setDepth(30);

      const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
      const dist = Phaser.Math.Between(30, 80);
      const dur = Phaser.Math.Between(400, 800);

      this.tweens.add({
        targets: fragment,
        x: cx + Math.cos(angle) * dist,
        y: cy + Math.sin(angle) * dist - Phaser.Math.Between(10, 40),
        alpha: 0,
        rotation: Phaser.Math.FloatBetween(-3, 3),
        duration: dur,
        ease: 'Power2',
        onComplete: () => fragment.destroy(),
      });
    }
  }

  // -----------------------------------------------------------------------
  // Screen shake
  // -----------------------------------------------------------------------

  private updateScreenShake(): void {
    if (this.screenShakeIntensity > 0.1) {
      const shakeX = (Math.random() - 0.5) * this.screenShakeIntensity * 2;
      const shakeY = (Math.random() - 0.5) * this.screenShakeIntensity * 2;
      this.cameras.main.setScroll(shakeX, shakeY);
      this.screenShakeIntensity *= this.screenShakeDecay;
    } else {
      this.screenShakeIntensity = 0;
      this.cameras.main.setScroll(0, 0);
    }
  }

  // -----------------------------------------------------------------------
  // HUD
  // -----------------------------------------------------------------------

  private createHUD(): void {
    // --- Timer ---
    this.timerText = this.add.text(GAME_WIDTH / 2, 20, '90', {
      fontFamily: '"Press Start 2P"',
      fontSize: '20px',
      color: '#ffffff',
    });
    this.timerText.setOrigin(0.5, 0);
    this.timerText.setDepth(100);

    // --- Round text (below timer) ---
    this.roundText = this.add.text(GAME_WIDTH / 2, 48, `ROUND ${this.currentRound}`, {
      fontFamily: '"Press Start 2P"',
      fontSize: '8px',
      color: '#888888',
    });
    this.roundText.setOrigin(0.5, 0);
    this.roundText.setDepth(100);

    // --- Round indicator pips ---
    this.createRoundPips();

    // --- P1 HP bar (top-left) ---
    this.createHPBar(this.player1, 20, 15);

    // --- P2 HP bar (top-right) ---
    this.createHPBar(this.player2, GAME_WIDTH - 220, 15);

    // --- Cooldown icons ---
    this.createCooldownIcons();

    // --- Announcement text (center, for round starts etc.) ---
    this.announcementText = this.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 2, '', {
      fontFamily: '"Press Start 2P"',
      fontSize: '28px',
      color: '#ffffff',
      shadow: {
        offsetX: 0,
        offsetY: 0,
        color: '#000000',
        blur: 8,
        stroke: true,
        fill: true,
      },
    });
    this.announcementText.setOrigin(0.5);
    this.announcementText.setDepth(200);
    this.announcementText.setVisible(false);

    // --- Player name labels ---
    const p1NameLabel = this.add.text(20, 3, `P1 ${CHARACTERS[this.p1CharId].name.split(' ')[0]}`, {
      fontFamily: '"Press Start 2P"',
      fontSize: '7px',
      color: '#00ffff',
    });
    p1NameLabel.setDepth(100);

    const p2NameLabel = this.add.text(GAME_WIDTH - 20, 3, `P2 ${CHARACTERS[this.p2CharId].name.split(' ')[0]}`, {
      fontFamily: '"Press Start 2P"',
      fontSize: '7px',
      color: '#ff44ff',
    });
    p2NameLabel.setOrigin(1, 0);
    p2NameLabel.setDepth(100);
  }

  private createHPBar(player: Player, x: number, y: number): void {
    const barWidth = 200;
    const barHeight = 16;
    const ultHeight = 6;

    // HP bar background
    const hpBg = this.add.graphics();
    hpBg.fillStyle(0x1a1a1a, 1);
    hpBg.fillRect(x, y, barWidth, barHeight);
    hpBg.lineStyle(1, 0x333333);
    hpBg.strokeRect(x, y, barWidth, barHeight);
    hpBg.setDepth(100);

    // HP bar damage layer (shows recent damage as red that shrinks)
    player.hpBarDamage = this.add.graphics();
    player.hpBarDamage.setDepth(101);

    // HP bar fill
    player.hpBarFill = this.add.graphics();
    player.hpBarFill.setDepth(102);

    // HP text
    player.hpText = this.add.text(
      x + barWidth / 2,
      y + barHeight / 2,
      `${player.hp}/${player.maxHp}`,
      {
        fontFamily: '"Press Start 2P"',
        fontSize: '7px',
        color: '#ffffff',
      }
    );
    player.hpText.setOrigin(0.5);
    player.hpText.setDepth(103);

    // Ultimate charge bar background
    const ultBg = this.add.graphics();
    ultBg.fillStyle(0x1a1a1a, 1);
    ultBg.fillRect(x, y + barHeight + 3, barWidth, ultHeight);
    ultBg.lineStyle(1, 0x333333);
    ultBg.strokeRect(x, y + barHeight + 3, barWidth, ultHeight);
    ultBg.setDepth(100);

    // Ultimate charge bar fill
    player.ultBarFill = this.add.graphics();
    player.ultBarFill.setDepth(102);
  }

  private createRoundPips(): void {
    const pipSpacing = 20;
    const startX = GAME_WIDTH / 2 - pipSpacing;
    const y = 64;

    // P1 round pips (left side)
    this.p1RoundPips = [];
    for (let i = 0; i < ROUNDS_TO_WIN; i++) {
      const pip = this.add.circle(
        startX - 40 - i * pipSpacing,
        y,
        5,
        0x333333,
        1
      );
      pip.setStrokeStyle(1, 0x00ffff);
      pip.setDepth(100);
      this.p1RoundPips.push(pip);
    }

    // P2 round pips (right side)
    this.p2RoundPips = [];
    for (let i = 0; i < ROUNDS_TO_WIN; i++) {
      const pip = this.add.circle(
        startX + 60 + i * pipSpacing,
        y,
        5,
        0x333333,
        1
      );
      pip.setStrokeStyle(1, 0xff44ff);
      pip.setDepth(100);
      this.p2RoundPips.push(pip);
    }
  }

  private createCooldownIcons(): void {
    const iconSize = 32;
    const iconSpacing = 8;
    const slotLabels = ['S1', 'S2', 'ULT', 'DGE', 'BLK', 'PRY'];

    // P1 cooldowns (bottom-left)
    this.p1CooldownIcons = [];
    for (let i = 0; i < 6; i++) {
      const x = 20 + i * (iconSize + iconSpacing);
      const y = GAME_HEIGHT - 50;
      const container = this.createCooldownIcon(x, y, slotLabels[i], 0x00ffff);
      this.p1CooldownIcons.push(container);
    }

    // P2 cooldowns (bottom-right)
    this.p2CooldownIcons = [];
    for (let i = 0; i < 6; i++) {
      const x = GAME_WIDTH - 20 - (6 - i) * (iconSize + iconSpacing);
      const y = GAME_HEIGHT - 50;
      const container = this.createCooldownIcon(x, y, slotLabels[i], 0xff44ff);
      this.p2CooldownIcons.push(container);
    }
  }

  private createCooldownIcon(
    x: number,
    y: number,
    label: string,
    accentColor: number
  ): Phaser.GameObjects.Container {
    const container = this.add.container(x, y);
    container.setDepth(100);

    const size = 32;

    // Background
    const bg = this.add.graphics();
    bg.fillStyle(0x111122, 0.9);
    bg.fillRect(0, 0, size, size);
    bg.lineStyle(1, accentColor, 0.5);
    bg.strokeRect(0, 0, size, size);
    container.add(bg);

    // Cooldown overlay (fills from bottom to top)
    const overlay = this.add.graphics();
    overlay.setAlpha(0.6);
    container.add(overlay);

    // Label text
    const text = this.add.text(size / 2, size / 2, label, {
      fontFamily: '"Press Start 2P"',
      fontSize: '6px',
      color: '#ffffff',
    });
    text.setOrigin(0.5);
    container.add(text);

    return container;
  }

  private updateTimerDisplay(): void {
    const remaining = Math.ceil(this.roundTimer.getRemainingSeconds());
    this.timerText.setText(String(remaining));

    // Flash red when under 10 seconds
    if (remaining <= 10) {
      this.timerText.setColor(remaining % 2 === 0 ? '#ff4444' : '#ffffff');
    } else {
      this.timerText.setColor('#ffffff');
    }
  }

  private updateHUD(delta: number): void {
    // --- Update HP bars ---
    this.updateHPBar(this.player1, 20, 15);
    this.updateHPBar(this.player2, GAME_WIDTH - 220, 15);

    // --- Update ultimate charge bars ---
    this.updateUltBar(this.player1, 'p1', 20, 34);
    this.updateUltBar(this.player2, 'p2', GAME_WIDTH - 220, 34);

    // --- Update cooldown icons ---
    this.updateCooldownIcons('p1', this.p1CooldownIcons);
    this.updateCooldownIcons('p2', this.p2CooldownIcons);

    // --- Update round pips ---
    for (let i = 0; i < ROUNDS_TO_WIN; i++) {
      this.p1RoundPips[i].setFillStyle(
        i < this.p1RoundsWon ? 0x00ffff : 0x333333
      );
      this.p2RoundPips[i].setFillStyle(
        i < this.p2RoundsWon ? 0xff44ff : 0x333333
      );
    }
  }

  private updateHPBar(player: Player, x: number, y: number): void {
    const barWidth = 200;
    const barHeight = 16;

    // Smooth HP display (lerp toward actual HP)
    const lerpSpeed = 0.1;
    player.displayHp += (player.hp - player.displayHp) * lerpSpeed;

    const hpPercent = player.hp / player.maxHp;
    const displayPercent = player.displayHp / player.maxHp;

    // Damage bar (red, shows recent damage)
    if (player.hpBarDamage) {
      player.hpBarDamage.clear();
      player.hpBarDamage.fillStyle(0xe74c3c, 0.8);
      player.hpBarDamage.fillRect(
        x + 1,
        y + 1,
        Math.max(0, displayPercent * (barWidth - 2)),
        barHeight - 2
      );
    }

    // Fill bar (green -> yellow -> red based on HP)
    if (player.hpBarFill) {
      player.hpBarFill.clear();
      let fillColor = 0x2ecc71; // Green
      if (hpPercent <= 0.5) fillColor = 0xf1c40f; // Yellow
      if (hpPercent <= 0.25) fillColor = 0xe74c3c; // Red

      player.hpBarFill.fillStyle(fillColor, 1);
      player.hpBarFill.fillRect(
        x + 1,
        y + 1,
        Math.max(0, hpPercent * (barWidth - 2)),
        barHeight - 2
      );
    }

    // HP text
    if (player.hpText) {
      player.hpText.setText(`${Math.ceil(player.hp)}/${player.maxHp}`);
    }
  }

  private updateUltBar(
    player: Player,
    playerId: string,
    x: number,
    y: number
  ): void {
    const barWidth = 200;
    const barHeight = 6;

    const charge = this.abilitySystem.getUltimateCharge(playerId);
    const chargePercent = charge.current / charge.required;

    if (player.ultBarFill) {
      player.ultBarFill.clear();

      const fillColor = charge.isReady ? 0xf1c40f : 0x887700;
      player.ultBarFill.fillStyle(fillColor, 1);
      player.ultBarFill.fillRect(
        x + 1,
        y + 1,
        Math.max(0, chargePercent * (barWidth - 2)),
        barHeight - 2
      );

      // Charge pip dividers
      player.ultBarFill.lineStyle(1, 0x1a1a1a, 0.8);
      for (let i = 1; i < charge.required; i++) {
        const pipX = x + (i / charge.required) * barWidth;
        player.ultBarFill.lineBetween(pipX, y, pipX, y + barHeight);
      }
    }
  }

  private updateCooldownIcons(
    playerId: string,
    icons: Phaser.GameObjects.Container[]
  ): void {
    const size = 32;
    const player = playerId === 'p1' ? this.player1 : this.player2;

    for (let i = 0; i < 6; i++) {
      const container = icons[i];
      if (!container || container.list.length < 2) continue;

      const overlay = container.list[1] as Phaser.GameObjects.Graphics;

      // Phase 9: Get or create countdown text (4th element in container)
      let cdText = container.list[3] as Phaser.GameObjects.Text | undefined;
      if (!cdText) {
        cdText = this.add.text(size / 2, size / 2 + 8, '', {
          fontFamily: '"Press Start 2P"',
          fontSize: '5px',
          color: '#ff4444',
        });
        cdText.setOrigin(0.5).setDepth(105);
        container.add(cdText);
      }

      // Handle parry slot (index 5) separately - not in AbilitySystem
      if (i === 5) {
        overlay.clear();
        cdText.setText('');

        if (player.parryOnCooldown) {
          const cdRemaining = player.parryCooldownTimer;
          // Phase 9: Pie/sweep timer
          overlay.fillStyle(0x000000, 0.7);
          const sweepProgress = 1 - (cdRemaining / 9);
          // Draw pie sweep
          overlay.beginPath();
          overlay.moveTo(size / 2, size / 2);
          overlay.arc(size / 2, size / 2, size / 2, -Math.PI / 2, -Math.PI / 2 + (1 - sweepProgress) * Math.PI * 2, false);
          overlay.closePath();
          overlay.fillPath();

          // Phase 9: Numerical countdown
          cdText.setText(cdRemaining.toFixed(1));
          cdText.setColor('#ff4444');
        } else if (player.isParrying) {
          overlay.fillStyle(0xffd700, 0.3);
          overlay.fillRect(0, 0, size, size);
        }
        continue;
      }

      // Existing ability slots (0-4)
      const progress = this.abilitySystem.getCooldownProgress(playerId, i);
      const abilityState = this.abilitySystem.getAbilityState(playerId, i);

      overlay.clear();
      cdText.setText('');

      if (abilityState.state === AbilityState.COOLDOWN) {
        // Phase 9: Pie/sweep timer overlay
        const sweepProgress = progress; // 0 = just entered, 1 = ready
        overlay.fillStyle(0x000000, 0.7);
        overlay.beginPath();
        overlay.moveTo(size / 2, size / 2);
        overlay.arc(size / 2, size / 2, size / 2, -Math.PI / 2, -Math.PI / 2 + (1 - sweepProgress) * Math.PI * 2, false);
        overlay.closePath();
        overlay.fillPath();

        // Phase 9: Numerical countdown
        const remaining = abilityState.cooldownTimer;
        cdText.setText(remaining.toFixed(1));
        cdText.setColor('#ff4444');
      } else if (abilityState.state === AbilityState.CASTING || abilityState.state === AbilityState.ACTIVE) {
        // Active/casting glow
        overlay.fillStyle(0xffff00, 0.2);
        overlay.fillRect(0, 0, size, size);
      }

      // Special handling for ultimate (index 2): dim if not charged
      if (i === 2) {
        const charge = this.abilitySystem.getUltimateCharge(playerId);
        if (!charge.isReady && abilityState.state === AbilityState.READY) {
          overlay.fillStyle(0x000000, 0.5);
          overlay.fillRect(0, 0, size, size);
        }
      }

      // Phase 9: Flash + bounce when ability comes off cooldown
      if (abilityState.state === AbilityState.READY && progress === 1) {
        // Check if we just came off cooldown (cooldownTimer was just reset)
        // We detect this by checking if there's still a cdText showing
        if (container.getData('wasCooling') === true) {
          container.setData('wasCooling', false);
          // Bounce animation
          this.tweens.add({
            targets: container,
            scaleX: 1.3,
            scaleY: 1.3,
            duration: 150,
            yoyo: true,
            ease: 'Back.easeOut',
          });
          cdText.setColor('#ffd700');
          cdText.setText('RDY');
          this.time.delayedCall(500, () => {
            if (cdText) cdText.setText('');
          });
        }
      }
      if (abilityState.state === AbilityState.COOLDOWN) {
        container.setData('wasCooling', true);
      }
    }
  }

  // -----------------------------------------------------------------------
  // Round management
  // -----------------------------------------------------------------------

  private startRound(): void {
    this.roundActive = false;
    this.roundTimer = new CountdownTimer(ROUND_TIME);

    // Phase 5: Reset arena shrink
    this.arenaShrinkStage = 0;
    this.arenaRoundElapsed = 0;
    this.shrinkWarningActive = false;
    if (this.shrinkWarningGraphics) {
      this.shrinkWarningGraphics.destroy();
      this.shrinkWarningGraphics = null;
    }
    // Re-initialize physics (resets walls to original border-only)
    this.physicsSystem = new PhysicsSystem();
    // Redraw arena
    this.drawArena();

    // Reset players
    this.resetPlayer(this.player1, 2, 7);
    this.resetPlayer(this.player2, 12, 7);

    // Reset abilities
    this.abilitySystem.reset();

    // Clear projectiles and zones
    this.projectilePool.releaseAll();
    this.activeProjectiles = [];
    for (const zone of this.activeZones) {
      if (zone.graphic) zone.graphic.destroy();
    }
    this.activeZones = [];

    // Update round text
    this.roundText.setText(`ROUND ${this.currentRound}`);

    // Show round announcement
    this.showAnnouncement(`ROUND ${this.currentRound}`, 1500, () => {
      this.showAnnouncement('FIGHT!', 600, () => {
        this.roundActive = true;
        this.roundTimer.start();
      });
    });
  }

  private showAnnouncement(
    text: string,
    duration: number,
    onComplete?: () => void
  ): void {
    this.announcementText.setText(text);
    this.announcementText.setVisible(true);
    this.announcementText.setAlpha(0);
    this.announcementText.setScale(0.5);

    this.tweens.add({
      targets: this.announcementText,
      alpha: 1,
      scale: 1,
      duration: 200,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.time.delayedCall(duration - 400, () => {
          this.tweens.add({
            targets: this.announcementText,
            alpha: 0,
            scale: 1.5,
            duration: 200,
            ease: 'Power2',
            onComplete: () => {
              this.announcementText.setVisible(false);
              if (onComplete) onComplete();
            },
          });
        });
      },
    });
  }

  private endRound(winner: 1 | 2 | 'tie'): void {
    this.roundActive = false;

    // Award round win
    if (winner === 1) {
      this.p1RoundsWon++;
    } else if (winner === 2) {
      this.p2RoundsWon++;
    }

    // Screen shake on kill
    if (winner !== 'tie') {
      this.screenShakeIntensity = 8;
    }

    // Slow-mo effect
    this.time.timeScale = 0.3;
    this.time.delayedCall(500, () => {
      this.time.timeScale = 1;
    });

    // Check if match is over
    const matchOver =
      this.p1RoundsWon >= ROUNDS_TO_WIN ||
      this.p2RoundsWon >= ROUNDS_TO_WIN;

    // Transition to RoundEndScene after brief delay
    this.time.delayedCall(1000, () => {
      this.cameras.main.fadeOut(400, 0, 0, 0);

      this.cameras.main.once(
        Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE,
        () => {
          // Clean up
          this.inputManager.destroy();

          this.scene.start('RoundEndScene', {
            winner,
            round: this.currentRound,
            p1Rounds: this.p1RoundsWon,
            p2Rounds: this.p2RoundsWon,
            p1Char: this.p1CharId,
            p2Char: this.p2CharId,
            matchOver,
          });
        }
      );
    });
  }
}
