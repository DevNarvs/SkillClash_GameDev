import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT } from '../config/GameConfig';
import { CharacterConfig } from '../config/BalanceConfig';

/** HUD key-label mapping for Player 1 abilities */
const P1_ABILITY_LABELS: string[] = ['Z', 'X', 'C', 'Shift', 'V'];
/** HUD key-label mapping for Player 2 abilities */
const P2_ABILITY_LABELS: string[] = ['1', '2', '3', 'RShift', '0'];
/** Ability slot names (display) */
const ABILITY_NAMES: string[] = ['Skill1', 'Skill2', 'Ult', 'Dodge', 'Blink'];

const HP_BAR_WIDTH = 250;
const HP_BAR_HEIGHT = 20;
const ULT_BAR_HEIGHT = 8;
const COOLDOWN_BOX_W = 50;
const COOLDOWN_BOX_H = 40;

const COLOR_P1 = 0x00d4ff;       // cyan
const COLOR_P2 = 0xff69b4;       // magenta
const COLOR_HP_HIGH = 0x2ecc71;   // green
const COLOR_HP_MID = 0xf1c40f;    // yellow
const COLOR_HP_LOW = 0xe74c3c;    // red
const COLOR_ULT = 0x8e44ad;       // purple
const COLOR_BAR_BG = 0x333333;    // dark grey
const COLOR_WHITE = 0xffffff;
const COLOR_READY = 0x2ecc71;     // bright green for ready state

const FONT_FAMILY = '"Press Start 2P"';

/**
 * Draws all HUD elements during battle: HP bars, ultimate charge,
 * timer, round pips, cooldown indicators, and player name labels.
 */
export class UIRenderer {
  private scene: Phaser.Scene;

  // ── HP bars ──
  private p1HpBarBg!: Phaser.GameObjects.Rectangle;
  private p1HpBarFill!: Phaser.GameObjects.Rectangle;
  private p1HpBarBorder!: Phaser.GameObjects.Rectangle;
  private p1HpText!: Phaser.GameObjects.Text;
  private p2HpBarBg!: Phaser.GameObjects.Rectangle;
  private p2HpBarFill!: Phaser.GameObjects.Rectangle;
  private p2HpBarBorder!: Phaser.GameObjects.Rectangle;
  private p2HpText!: Phaser.GameObjects.Text;

  // Smooth HP tracking (lerped bar animation)
  private p1DisplayHp: number = 100;
  private p2DisplayHp: number = 100;

  // ── Ultimate charge bars ──
  private p1UltBarBg!: Phaser.GameObjects.Rectangle;
  private p1UltBarFill!: Phaser.GameObjects.Rectangle;
  private p1UltTickMarks: Phaser.GameObjects.Rectangle[] = [];
  private p2UltBarBg!: Phaser.GameObjects.Rectangle;
  private p2UltBarFill!: Phaser.GameObjects.Rectangle;
  private p2UltTickMarks: Phaser.GameObjects.Rectangle[] = [];
  private p1UltGlowTween: Phaser.Tweens.Tween | null = null;
  private p2UltGlowTween: Phaser.Tweens.Tween | null = null;
  private p1UltFullyCharged: boolean = false;
  private p2UltFullyCharged: boolean = false;

  // ── Skill cooldown indicators ──
  private p1CooldownBgs: Phaser.GameObjects.Rectangle[] = [];
  private p1CooldownOverlays: Phaser.GameObjects.Rectangle[] = [];
  private p1CooldownTexts: Phaser.GameObjects.Text[] = [];
  private p1CooldownKeyLabels: Phaser.GameObjects.Text[] = [];
  private p1CooldownBorders: Phaser.GameObjects.Rectangle[] = [];
  private p2CooldownBgs: Phaser.GameObjects.Rectangle[] = [];
  private p2CooldownOverlays: Phaser.GameObjects.Rectangle[] = [];
  private p2CooldownTexts: Phaser.GameObjects.Text[] = [];
  private p2CooldownKeyLabels: Phaser.GameObjects.Text[] = [];
  private p2CooldownBorders: Phaser.GameObjects.Rectangle[] = [];

  // ── Timer ──
  private timerText!: Phaser.GameObjects.Text;
  private timerFlashing: boolean = false;
  private timerFlashTween: Phaser.Tweens.Tween | null = null;

  // ── Round pips ──
  private p1RoundPips: Phaser.GameObjects.Arc[] = [];
  private p2RoundPips: Phaser.GameObjects.Arc[] = [];

  // ── Player name labels ──
  private p1NameText!: Phaser.GameObjects.Text;
  private p2NameText!: Phaser.GameObjects.Text;

  // Config refs
  private p1Config: CharacterConfig;
  private p2Config: CharacterConfig;

  constructor(scene: Phaser.Scene, p1Config: CharacterConfig, p2Config: CharacterConfig) {
    this.scene = scene;
    this.p1Config = p1Config;
    this.p2Config = p2Config;
  }

  /** Build every HUD element. Call once after the scene creates. */
  create(): void {
    this.createHpBars();
    this.createUltBars();
    this.createTimer();
    this.createRoundPips();
    this.createCooldownIndicators();
    this.createNameLabels();
  }

  // ─────────────────────────── HP BARS ───────────────────────────

  private createHpBars(): void {
    const p1X = 20;
    const p2X = GAME_WIDTH - 270;
    const barY = 15;

    // ── P1 ──
    this.p1HpBarBg = this.scene.add.rectangle(
      p1X + HP_BAR_WIDTH / 2, barY + HP_BAR_HEIGHT / 2,
      HP_BAR_WIDTH, HP_BAR_HEIGHT, COLOR_BAR_BG
    ).setDepth(100);

    this.p1HpBarFill = this.scene.add.rectangle(
      p1X + HP_BAR_WIDTH / 2, barY + HP_BAR_HEIGHT / 2,
      HP_BAR_WIDTH, HP_BAR_HEIGHT, COLOR_HP_HIGH
    ).setDepth(101).setOrigin(0.5, 0.5);

    this.p1HpBarBorder = this.scene.add.rectangle(
      p1X + HP_BAR_WIDTH / 2, barY + HP_BAR_HEIGHT / 2,
      HP_BAR_WIDTH, HP_BAR_HEIGHT
    ).setDepth(102).setStrokeStyle(2, COLOR_WHITE).setFillStyle();

    this.p1HpText = this.scene.add.text(
      p1X, barY + HP_BAR_HEIGHT + 4,
      '100',
      { fontFamily: FONT_FAMILY, fontSize: '8px', color: '#ffffff' }
    ).setDepth(100);

    // ── P2 ──
    this.p2HpBarBg = this.scene.add.rectangle(
      p2X + HP_BAR_WIDTH / 2, barY + HP_BAR_HEIGHT / 2,
      HP_BAR_WIDTH, HP_BAR_HEIGHT, COLOR_BAR_BG
    ).setDepth(100);

    this.p2HpBarFill = this.scene.add.rectangle(
      p2X + HP_BAR_WIDTH / 2, barY + HP_BAR_HEIGHT / 2,
      HP_BAR_WIDTH, HP_BAR_HEIGHT, COLOR_HP_HIGH
    ).setDepth(101).setOrigin(0.5, 0.5);

    this.p2HpBarBorder = this.scene.add.rectangle(
      p2X + HP_BAR_WIDTH / 2, barY + HP_BAR_HEIGHT / 2,
      HP_BAR_WIDTH, HP_BAR_HEIGHT
    ).setDepth(102).setStrokeStyle(2, COLOR_WHITE).setFillStyle();

    this.p2HpText = this.scene.add.text(
      p2X + HP_BAR_WIDTH - 24, barY + HP_BAR_HEIGHT + 4,
      '100',
      { fontFamily: FONT_FAMILY, fontSize: '8px', color: '#ffffff', align: 'right' }
    ).setDepth(100);
  }

  // ─────────────────────────── ULT BARS ───────────────────────────

  private createUltBars(): void {
    const p1X = 20;
    const p2X = GAME_WIDTH - 270;
    const ultY = 42;

    // P1 ult bar
    this.p1UltBarBg = this.scene.add.rectangle(
      p1X + HP_BAR_WIDTH / 2, ultY + ULT_BAR_HEIGHT / 2,
      HP_BAR_WIDTH, ULT_BAR_HEIGHT, COLOR_BAR_BG
    ).setDepth(100);

    this.p1UltBarFill = this.scene.add.rectangle(
      p1X, ultY,
      0, ULT_BAR_HEIGHT, COLOR_ULT
    ).setDepth(101).setOrigin(0, 0);

    // 4 segment tick marks for P1
    for (let i = 1; i < 4; i++) {
      const tickX = p1X + (HP_BAR_WIDTH / 4) * i;
      const tick = this.scene.add.rectangle(
        tickX, ultY + ULT_BAR_HEIGHT / 2,
        1, ULT_BAR_HEIGHT, 0x555555
      ).setDepth(102);
      this.p1UltTickMarks.push(tick);
    }

    // P2 ult bar
    this.p2UltBarBg = this.scene.add.rectangle(
      p2X + HP_BAR_WIDTH / 2, ultY + ULT_BAR_HEIGHT / 2,
      HP_BAR_WIDTH, ULT_BAR_HEIGHT, COLOR_BAR_BG
    ).setDepth(100);

    this.p2UltBarFill = this.scene.add.rectangle(
      p2X, ultY,
      0, ULT_BAR_HEIGHT, COLOR_ULT
    ).setDepth(101).setOrigin(0, 0);

    // 4 segment tick marks for P2
    for (let i = 1; i < 4; i++) {
      const tickX = p2X + (HP_BAR_WIDTH / 4) * i;
      const tick = this.scene.add.rectangle(
        tickX, ultY + ULT_BAR_HEIGHT / 2,
        1, ULT_BAR_HEIGHT, 0x555555
      ).setDepth(102);
      this.p2UltTickMarks.push(tick);
    }
  }

  // ─────────────────────────── TIMER ───────────────────────────

  private createTimer(): void {
    this.timerText = this.scene.add.text(
      GAME_WIDTH / 2, 20,
      '90',
      { fontFamily: FONT_FAMILY, fontSize: '20px', color: '#ffffff', align: 'center' }
    ).setDepth(100).setOrigin(0.5, 0);
  }

  // ─────────────────────── ROUND PIPS ───────────────────────────

  private createRoundPips(): void {
    const centerX = GAME_WIDTH / 2;
    const pipY = 50;
    const pipRadius = 6;
    const pipGap = 16;

    // P1 pips (left of center)
    for (let i = 0; i < 2; i++) {
      const px = centerX - 30 - i * pipGap;
      const pip = this.scene.add.circle(px, pipY, pipRadius, COLOR_BAR_BG)
        .setDepth(100)
        .setStrokeStyle(1, COLOR_P1);
      this.p1RoundPips.push(pip);
    }

    // P2 pips (right of center)
    for (let i = 0; i < 2; i++) {
      const px = centerX + 30 + i * pipGap;
      const pip = this.scene.add.circle(px, pipY, pipRadius, COLOR_BAR_BG)
        .setDepth(100)
        .setStrokeStyle(1, COLOR_P2);
      this.p2RoundPips.push(pip);
    }
  }

  // ───────────────────── COOLDOWN INDICATORS ─────────────────────

  private createCooldownIndicators(): void {
    const bottomY = GAME_HEIGHT - 60;

    // P1 -- bottom-left
    const p1StartX = 10;
    for (let i = 0; i < 5; i++) {
      const bx = p1StartX + i * (COOLDOWN_BOX_W + 4);

      // Background box
      const bg = this.scene.add.rectangle(
        bx + COOLDOWN_BOX_W / 2, bottomY + COOLDOWN_BOX_H / 2,
        COOLDOWN_BOX_W, COOLDOWN_BOX_H, 0x1a1a2e
      ).setDepth(100);
      this.p1CooldownBgs.push(bg);

      // Border (ready state = bright, cooldown = dim)
      const border = this.scene.add.rectangle(
        bx + COOLDOWN_BOX_W / 2, bottomY + COOLDOWN_BOX_H / 2,
        COOLDOWN_BOX_W, COOLDOWN_BOX_H
      ).setDepth(103).setStrokeStyle(2, COLOR_READY).setFillStyle();
      this.p1CooldownBorders.push(border);

      // Grey overlay (hidden when ready)
      const overlay = this.scene.add.rectangle(
        bx + COOLDOWN_BOX_W / 2, bottomY + COOLDOWN_BOX_H / 2,
        COOLDOWN_BOX_W, COOLDOWN_BOX_H, 0x333333, 0.7
      ).setDepth(101).setVisible(false);
      this.p1CooldownOverlays.push(overlay);

      // Key label on top of box
      const keyLabel = this.scene.add.text(
        bx + COOLDOWN_BOX_W / 2, bottomY - 2,
        P1_ABILITY_LABELS[i],
        { fontFamily: FONT_FAMILY, fontSize: '7px', color: '#00d4ff', align: 'center' }
      ).setDepth(104).setOrigin(0.5, 1);
      this.p1CooldownKeyLabels.push(keyLabel);

      // Cooldown countdown text (hidden when ready)
      const cdText = this.scene.add.text(
        bx + COOLDOWN_BOX_W / 2, bottomY + COOLDOWN_BOX_H / 2,
        '',
        { fontFamily: FONT_FAMILY, fontSize: '10px', color: '#ffffff', align: 'center' }
      ).setDepth(102).setOrigin(0.5, 0.5).setVisible(false);
      this.p1CooldownTexts.push(cdText);
    }

    // P2 -- bottom-right
    const p2StartX = GAME_WIDTH - 10 - 5 * (COOLDOWN_BOX_W + 4) + 4;
    for (let i = 0; i < 5; i++) {
      const bx = p2StartX + i * (COOLDOWN_BOX_W + 4);

      const bg = this.scene.add.rectangle(
        bx + COOLDOWN_BOX_W / 2, bottomY + COOLDOWN_BOX_H / 2,
        COOLDOWN_BOX_W, COOLDOWN_BOX_H, 0x1a1a2e
      ).setDepth(100);
      this.p2CooldownBgs.push(bg);

      const border = this.scene.add.rectangle(
        bx + COOLDOWN_BOX_W / 2, bottomY + COOLDOWN_BOX_H / 2,
        COOLDOWN_BOX_W, COOLDOWN_BOX_H
      ).setDepth(103).setStrokeStyle(2, COLOR_READY).setFillStyle();
      this.p2CooldownBorders.push(border);

      const overlay = this.scene.add.rectangle(
        bx + COOLDOWN_BOX_W / 2, bottomY + COOLDOWN_BOX_H / 2,
        COOLDOWN_BOX_W, COOLDOWN_BOX_H, 0x333333, 0.7
      ).setDepth(101).setVisible(false);
      this.p2CooldownOverlays.push(overlay);

      const keyLabel = this.scene.add.text(
        bx + COOLDOWN_BOX_W / 2, bottomY - 2,
        P2_ABILITY_LABELS[i],
        { fontFamily: FONT_FAMILY, fontSize: '7px', color: '#ff69b4', align: 'center' }
      ).setDepth(104).setOrigin(0.5, 1);
      this.p2CooldownKeyLabels.push(keyLabel);

      const cdText = this.scene.add.text(
        bx + COOLDOWN_BOX_W / 2, bottomY + COOLDOWN_BOX_H / 2,
        '',
        { fontFamily: FONT_FAMILY, fontSize: '10px', color: '#ffffff', align: 'center' }
      ).setDepth(102).setOrigin(0.5, 0.5).setVisible(false);
      this.p2CooldownTexts.push(cdText);
    }
  }

  // ─────────────────────── NAME LABELS ───────────────────────────

  private createNameLabels(): void {
    this.p1NameText = this.scene.add.text(
      20, 2,
      this.p1Config.name,
      { fontFamily: FONT_FAMILY, fontSize: '8px', color: '#00d4ff' }
    ).setDepth(100);

    this.p2NameText = this.scene.add.text(
      GAME_WIDTH - 270, 2,
      this.p2Config.name,
      { fontFamily: FONT_FAMILY, fontSize: '8px', color: '#ff69b4' }
    ).setDepth(100);
  }

  // ═══════════════════════════ UPDATE ════════════════════════════

  /**
   * Call each frame to synchronise HUD visuals with game state.
   *
   * @param p1Hp           Current HP for Player 1
   * @param p2Hp           Current HP for Player 2
   * @param p1MaxHp        Maximum HP for Player 1
   * @param p2MaxHp        Maximum HP for Player 2
   * @param roundTime      Seconds remaining in the round
   * @param p1Cooldowns    Array of 5 cooldown values [skill1, skill2, ult, dodge, blink]
   * @param p2Cooldowns    Array of 5 cooldown values
   * @param p1UltCharge    0..1 percentage of ultimate charge
   * @param p2UltCharge    0..1 percentage of ultimate charge
   * @param p1RoundsWon    Rounds won by P1
   * @param p2RoundsWon    Rounds won by P2
   */
  update(
    p1Hp: number,
    p2Hp: number,
    p1MaxHp: number,
    p2MaxHp: number,
    roundTime: number,
    p1Cooldowns: number[],
    p2Cooldowns: number[],
    p1UltCharge: number,
    p2UltCharge: number,
    p1RoundsWon: number,
    p2RoundsWon: number
  ): void {
    const dt = this.scene.game.loop.delta; // ms since last frame

    this.updateHpBars(p1Hp, p2Hp, p1MaxHp, p2MaxHp, dt);
    this.updateUltBars(p1UltCharge, p2UltCharge);
    this.updateTimer(roundTime);
    this.updateCooldowns(p1Cooldowns, p2Cooldowns);
    this.updateRoundPips(p1RoundsWon, p2RoundsWon);
  }

  // ────────────────────── HP bar update ──────────────────────────

  private updateHpBars(
    p1Hp: number, p2Hp: number,
    p1MaxHp: number, p2MaxHp: number,
    dt: number
  ): void {
    // Lerp display HP toward actual HP (smooth drain)
    const lerpSpeed = 0.08;
    this.p1DisplayHp = Phaser.Math.Linear(this.p1DisplayHp, p1Hp, lerpSpeed);
    this.p2DisplayHp = Phaser.Math.Linear(this.p2DisplayHp, p2Hp, lerpSpeed);

    // Snap if close enough to avoid sub-pixel jitter
    if (Math.abs(this.p1DisplayHp - p1Hp) < 0.5) this.p1DisplayHp = p1Hp;
    if (Math.abs(this.p2DisplayHp - p2Hp) < 0.5) this.p2DisplayHp = p2Hp;

    const p1Pct = Math.max(0, this.p1DisplayHp / p1MaxHp);
    const p2Pct = Math.max(0, this.p2DisplayHp / p2MaxHp);

    // -- P1 fill (depletes left-to-right, origin at left) --
    const p1FillW = HP_BAR_WIDTH * p1Pct;
    const p1X = 20;
    this.p1HpBarFill.setPosition(p1X + p1FillW / 2, this.p1HpBarFill.y);
    this.p1HpBarFill.setSize(p1FillW, HP_BAR_HEIGHT);
    this.p1HpBarFill.setFillStyle(this.hpColor(p1Pct));

    // -- P2 fill (depletes right-to-left, origin at right) --
    const p2FillW = HP_BAR_WIDTH * p2Pct;
    const p2X = GAME_WIDTH - 270;
    // Anchor bar to the right edge so it drains from the left side inward
    this.p2HpBarFill.setPosition(p2X + HP_BAR_WIDTH - p2FillW / 2, this.p2HpBarFill.y);
    this.p2HpBarFill.setSize(p2FillW, HP_BAR_HEIGHT);
    this.p2HpBarFill.setFillStyle(this.hpColor(p2Pct));

    // HP number text
    this.p1HpText.setText(Math.ceil(this.p1DisplayHp).toString());
    this.p2HpText.setText(Math.ceil(this.p2DisplayHp).toString());
  }

  /** Return the colour for an HP bar based on HP percentage. */
  private hpColor(pct: number): number {
    if (pct > 0.5) return COLOR_HP_HIGH;
    if (pct > 0.25) return COLOR_HP_MID;
    return COLOR_HP_LOW;
  }

  // ────────────────────── Ult bar update ─────────────────────────

  private updateUltBars(p1Charge: number, p2Charge: number): void {
    const p1X = 20;
    const p2X = GAME_WIDTH - 270;

    const p1Clamped = Phaser.Math.Clamp(p1Charge, 0, 1);
    const p2Clamped = Phaser.Math.Clamp(p2Charge, 0, 1);

    this.p1UltBarFill.setSize(HP_BAR_WIDTH * p1Clamped, ULT_BAR_HEIGHT);
    this.p2UltBarFill.setSize(HP_BAR_WIDTH * p2Clamped, ULT_BAR_HEIGHT);

    // Glow/pulse when fully charged
    this.handleUltGlow(p1Clamped >= 1, true);
    this.handleUltGlow(p2Clamped >= 1, false);
  }

  private handleUltGlow(isFull: boolean, isP1: boolean): void {
    if (isP1) {
      if (isFull && !this.p1UltFullyCharged) {
        this.p1UltFullyCharged = true;
        this.p1UltGlowTween = this.scene.tweens.add({
          targets: this.p1UltBarFill,
          alpha: { from: 1, to: 0.5 },
          duration: 400,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
      } else if (!isFull && this.p1UltFullyCharged) {
        this.p1UltFullyCharged = false;
        this.p1UltGlowTween?.stop();
        this.p1UltGlowTween = null;
        this.p1UltBarFill.setAlpha(1);
      }
    } else {
      if (isFull && !this.p2UltFullyCharged) {
        this.p2UltFullyCharged = true;
        this.p2UltGlowTween = this.scene.tweens.add({
          targets: this.p2UltBarFill,
          alpha: { from: 1, to: 0.5 },
          duration: 400,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
      } else if (!isFull && this.p2UltFullyCharged) {
        this.p2UltFullyCharged = false;
        this.p2UltGlowTween?.stop();
        this.p2UltGlowTween = null;
        this.p2UltBarFill.setAlpha(1);
      }
    }
  }

  // ────────────────────── Timer update ───────────────────────────

  private updateTimer(roundTime: number): void {
    const seconds = Math.ceil(Math.max(0, roundTime));
    this.timerText.setText(seconds.toString());

    // Flash red when < 10 seconds
    if (seconds < 10 && !this.timerFlashing) {
      this.timerFlashing = true;
      this.timerFlashTween = this.scene.tweens.add({
        targets: this.timerText,
        alpha: { from: 1, to: 0.3 },
        duration: 300,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
        onUpdate: () => {
          this.timerText.setColor('#e74c3c');
        },
      });
    } else if (seconds >= 10 && this.timerFlashing) {
      this.timerFlashing = false;
      this.timerFlashTween?.stop();
      this.timerFlashTween = null;
      this.timerText.setAlpha(1);
      this.timerText.setColor('#ffffff');
    }
  }

  // ────────────────── Cooldown indicators update ─────────────────

  private updateCooldowns(p1Cooldowns: number[], p2Cooldowns: number[]): void {
    for (let i = 0; i < 5; i++) {
      this.updateSingleCooldown(
        p1Cooldowns[i] ?? 0,
        this.p1CooldownOverlays[i],
        this.p1CooldownTexts[i],
        this.p1CooldownBorders[i],
        true
      );
      this.updateSingleCooldown(
        p2Cooldowns[i] ?? 0,
        this.p2CooldownOverlays[i],
        this.p2CooldownTexts[i],
        this.p2CooldownBorders[i],
        false
      );
    }
  }

  private updateSingleCooldown(
    remaining: number,
    overlay: Phaser.GameObjects.Rectangle,
    text: Phaser.GameObjects.Text,
    border: Phaser.GameObjects.Rectangle,
    isP1: boolean
  ): void {
    if (remaining > 0) {
      // On cooldown
      overlay.setVisible(true);
      text.setVisible(true);
      text.setText(Math.ceil(remaining).toString());
      border.setStrokeStyle(2, 0x555555);
    } else {
      // Ready
      overlay.setVisible(false);
      text.setVisible(false);
      const readyColor = isP1 ? COLOR_P1 : COLOR_P2;
      border.setStrokeStyle(2, readyColor);
    }
  }

  // ────────────────── Round pips update ──────────────────────────

  private updateRoundPips(p1RoundsWon: number, p2RoundsWon: number): void {
    for (let i = 0; i < 2; i++) {
      this.p1RoundPips[i].setFillStyle(i < p1RoundsWon ? COLOR_P1 : COLOR_BAR_BG);
      this.p2RoundPips[i].setFillStyle(i < p2RoundsWon ? COLOR_P2 : COLOR_BAR_BG);
    }
  }

  // ═══════════════════════════ CLEANUP ═══════════════════════════

  /** Remove all HUD game objects and tweens. */
  destroy(): void {
    // Stop tweens
    this.p1UltGlowTween?.stop();
    this.p2UltGlowTween?.stop();
    this.timerFlashTween?.stop();

    // Destroy HP elements
    this.p1HpBarBg.destroy();
    this.p1HpBarFill.destroy();
    this.p1HpBarBorder.destroy();
    this.p1HpText.destroy();
    this.p2HpBarBg.destroy();
    this.p2HpBarFill.destroy();
    this.p2HpBarBorder.destroy();
    this.p2HpText.destroy();

    // Destroy ult elements
    this.p1UltBarBg.destroy();
    this.p1UltBarFill.destroy();
    this.p2UltBarBg.destroy();
    this.p2UltBarFill.destroy();
    this.p1UltTickMarks.forEach((t) => t.destroy());
    this.p2UltTickMarks.forEach((t) => t.destroy());

    // Destroy timer
    this.timerText.destroy();

    // Destroy round pips
    this.p1RoundPips.forEach((p) => p.destroy());
    this.p2RoundPips.forEach((p) => p.destroy());

    // Destroy cooldown elements
    const destroyArr = (arr: (Phaser.GameObjects.Rectangle | Phaser.GameObjects.Text)[]) =>
      arr.forEach((obj) => obj.destroy());

    destroyArr(this.p1CooldownBgs);
    destroyArr(this.p1CooldownOverlays);
    destroyArr(this.p1CooldownTexts);
    destroyArr(this.p1CooldownKeyLabels);
    destroyArr(this.p1CooldownBorders);
    destroyArr(this.p2CooldownBgs);
    destroyArr(this.p2CooldownOverlays);
    destroyArr(this.p2CooldownTexts);
    destroyArr(this.p2CooldownKeyLabels);
    destroyArr(this.p2CooldownBorders);

    // Destroy name labels
    this.p1NameText.destroy();
    this.p2NameText.destroy();
  }
}
