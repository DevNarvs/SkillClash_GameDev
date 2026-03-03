import Phaser from 'phaser';
import {
  GAME_WIDTH,
  GAME_HEIGHT,
  SPRITE_SCALE,
} from '../config/GameConfig';
import {
  CHARACTERS,
  CHARACTER_IDS,
  CharacterId,
} from '../config/BalanceConfig';

/**
 * CharSelectScene - Dual character selection screen for P1 and P2.
 * Players navigate character cards with their respective controls
 * and lock in selections before proceeding to battle.
 */
export class CharSelectScene extends Phaser.Scene {
  // Selection state
  private p1Selection: number = 0;
  private p2Selection: number = 4;
  private p1Locked: boolean = false;
  private p2Locked: boolean = false;

  // UI references
  private cards: Phaser.GameObjects.Container[] = [];
  private p1Highlight!: Phaser.GameObjects.Graphics;
  private p2Highlight!: Phaser.GameObjects.Graphics;
  private p1Label!: Phaser.GameObjects.Text;
  private p2Label!: Phaser.GameObjects.Text;
  private p1LockedText!: Phaser.GameObjects.Text;
  private p2LockedText!: Phaser.GameObjects.Text;
  private tooltipContainer!: Phaser.GameObjects.Container;
  private tooltipTexts: Phaser.GameObjects.Text[] = [];
  private fightText!: Phaser.GameObjects.Text;
  private charSprites: (Phaser.GameObjects.Image | null)[] = [];

  // Background particles
  private bgParticles: { graphic: Phaser.GameObjects.Arc; vx: number; vy: number }[] = [];

  // Card layout constants
  private readonly CARD_WIDTH = 120;
  private readonly CARD_HEIGHT = 160;
  private readonly CARD_SPACING = 12;
  private readonly CARD_Y = 220;

  constructor() {
    super('CharSelectScene');
  }

  create(): void {
    // Reset state
    this.p1Selection = 0;
    this.p2Selection = 4;
    this.p1Locked = false;
    this.p2Locked = false;
    this.cards = [];
    this.charSprites = [];
    this.bgParticles = [];
    this.tooltipTexts = [];

    // Fade in
    this.cameras.main.fadeIn(500, 0, 0, 0);
    this.cameras.main.setBackgroundColor('#0a0a0a');

    // Background particles
    this.createBackgroundParticles();

    // Title
    const title = this.add.text(
      GAME_WIDTH / 2,
      40,
      'SELECT YOUR FIGHTER',
      {
        fontFamily: '"Press Start 2P"',
        fontSize: '18px',
        color: '#ffffff',
        shadow: {
          offsetX: 0,
          offsetY: 0,
          color: '#3498db',
          blur: 8,
          stroke: true,
          fill: true,
        },
      }
    );
    title.setOrigin(0.5);

    // Create character cards
    this.createCharacterCards();

    // Create selection highlights
    this.createHighlights();

    // Create tooltip panel
    this.createTooltipPanel();

    // Create fight text (hidden initially)
    this.fightText = this.add.text(
      GAME_WIDTH / 2,
      GAME_HEIGHT / 2,
      'FIGHT!',
      {
        fontFamily: '"Press Start 2P"',
        fontSize: '48px',
        color: '#ff4444',
        shadow: {
          offsetX: 0,
          offsetY: 0,
          color: '#ff0000',
          blur: 20,
          stroke: true,
          fill: true,
        },
      }
    );
    this.fightText.setOrigin(0.5);
    this.fightText.setVisible(false);
    this.fightText.setDepth(100);

    // Controls hint
    const controlsHint = this.add.text(
      GAME_WIDTH / 2,
      90,
      'P1: A/D + Z to lock   |   P2: Left/Right + Num1 to lock',
      {
        fontFamily: '"Press Start 2P"',
        fontSize: '7px',
        color: '#444444',
      }
    );
    controlsHint.setOrigin(0.5);

    // Register input
    this.registerInput();

    // Initial UI update
    this.updateHighlights();
    this.updateTooltip();
  }

  update(_time: number, _delta: number): void {
    // Update background particles
    for (const p of this.bgParticles) {
      p.graphic.x += p.vx;
      p.graphic.y += p.vy;

      if (p.graphic.x < -10) p.graphic.x = GAME_WIDTH + 10;
      if (p.graphic.x > GAME_WIDTH + 10) p.graphic.x = -10;
      if (p.graphic.y < -10) p.graphic.y = GAME_HEIGHT + 10;
      if (p.graphic.y > GAME_HEIGHT + 10) p.graphic.y = -10;
    }

    // Animate character sprites (gentle bob)
    for (let i = 0; i < this.charSprites.length; i++) {
      const sprite = this.charSprites[i];
      if (sprite) {
        const baseY = this.CARD_Y - this.CARD_HEIGHT / 2 + 50;
        sprite.y = baseY + Math.sin(Date.now() * 0.003 + i * 0.8) * 3;
      }
    }
  }

  // -----------------------------------------------------------------------
  // Card creation
  // -----------------------------------------------------------------------

  private createCharacterCards(): void {
    const totalWidth =
      CHARACTER_IDS.length * this.CARD_WIDTH +
      (CHARACTER_IDS.length - 1) * this.CARD_SPACING;
    const startX = (GAME_WIDTH - totalWidth) / 2 + this.CARD_WIDTH / 2;

    for (let i = 0; i < CHARACTER_IDS.length; i++) {
      const charId = CHARACTER_IDS[i];
      const config = CHARACTERS[charId];
      const cardX = startX + i * (this.CARD_WIDTH + this.CARD_SPACING);

      const container = this.add.container(cardX, this.CARD_Y);

      // Card background
      const cardBg = this.add.graphics();
      cardBg.fillStyle(0x111122, 0.9);
      cardBg.fillRoundedRect(
        -this.CARD_WIDTH / 2,
        -this.CARD_HEIGHT / 2,
        this.CARD_WIDTH,
        this.CARD_HEIGHT,
        4
      );
      cardBg.lineStyle(1, 0x333355);
      cardBg.strokeRoundedRect(
        -this.CARD_WIDTH / 2,
        -this.CARD_HEIGHT / 2,
        this.CARD_WIDTH,
        this.CARD_HEIGHT,
        4
      );
      container.add(cardBg);

      // Character sprite
      const textureKey = `${charId}-idle-down`;
      let charSprite: Phaser.GameObjects.Image | null = null;
      if (this.textures.exists(textureKey)) {
        charSprite = this.add.image(0, -this.CARD_HEIGHT / 2 + 50, textureKey);
        charSprite.setScale(SPRITE_SCALE);
        container.add(charSprite);
      }
      this.charSprites.push(charSprite);

      // Character name
      const displayName = config.name.split(' ')[0]; // First name only for card
      const nameText = this.add.text(0, 20, displayName, {
        fontFamily: '"Press Start 2P"',
        fontSize: '8px',
        color: '#ffffff',
      });
      nameText.setOrigin(0.5);
      container.add(nameText);

      // Archetype label
      const archetypeText = this.add.text(0, 36, config.archetype, {
        fontFamily: '"Press Start 2P"',
        fontSize: '6px',
        color: '#888888',
      });
      archetypeText.setOrigin(0.5);
      container.add(archetypeText);

      // Difficulty stars
      const maxStars = 5;
      const starsStr =
        '\u2605'.repeat(config.difficulty) +
        '\u2606'.repeat(maxStars - config.difficulty);
      const starsText = this.add.text(0, 52, starsStr, {
        fontFamily: '"Press Start 2P"',
        fontSize: '8px',
        color: '#f1c40f',
      });
      starsText.setOrigin(0.5);
      container.add(starsText);

      // Speed indicator
      const speedText = this.add.text(0, 66, `SPD: ${config.speed}`, {
        fontFamily: '"Press Start 2P"',
        fontSize: '6px',
        color: '#2ecc71',
      });
      speedText.setOrigin(0.5);
      container.add(speedText);

      this.cards.push(container);
    }
  }

  // -----------------------------------------------------------------------
  // Highlights
  // -----------------------------------------------------------------------

  private createHighlights(): void {
    // P1 highlight (cyan)
    this.p1Highlight = this.add.graphics();
    this.p1Highlight.setDepth(10);

    // P2 highlight (magenta)
    this.p2Highlight = this.add.graphics();
    this.p2Highlight.setDepth(10);

    // P1 label
    this.p1Label = this.add.text(0, 0, 'P1', {
      fontFamily: '"Press Start 2P"',
      fontSize: '10px',
      color: '#00ffff',
    });
    this.p1Label.setOrigin(0.5);
    this.p1Label.setDepth(11);

    // P2 label
    this.p2Label = this.add.text(0, 0, 'P2', {
      fontFamily: '"Press Start 2P"',
      fontSize: '10px',
      color: '#ff44ff',
    });
    this.p2Label.setOrigin(0.5);
    this.p2Label.setDepth(11);

    // Locked text labels (hidden by default)
    this.p1LockedText = this.add.text(0, 0, 'LOCKED', {
      fontFamily: '"Press Start 2P"',
      fontSize: '8px',
      color: '#00ffff',
    });
    this.p1LockedText.setOrigin(0.5);
    this.p1LockedText.setVisible(false);
    this.p1LockedText.setDepth(12);

    this.p2LockedText = this.add.text(0, 0, 'LOCKED', {
      fontFamily: '"Press Start 2P"',
      fontSize: '8px',
      color: '#ff44ff',
    });
    this.p2LockedText.setOrigin(0.5);
    this.p2LockedText.setVisible(false);
    this.p2LockedText.setDepth(12);
  }

  private updateHighlights(): void {
    const getCardCenter = (index: number): { x: number; y: number } => {
      const card = this.cards[index];
      return { x: card.x, y: card.y };
    };

    // P1 highlight
    this.p1Highlight.clear();
    const p1Pos = getCardCenter(this.p1Selection);
    const p1Color = this.p1Locked ? 0x00ffff : 0x00aaaa;
    const p1Alpha = this.p1Locked ? 1 : 0.7;
    const p1LineWidth = this.p1Locked ? 3 : 2;
    this.p1Highlight.lineStyle(p1LineWidth, p1Color, p1Alpha);
    this.p1Highlight.strokeRoundedRect(
      p1Pos.x - this.CARD_WIDTH / 2 - 3,
      p1Pos.y - this.CARD_HEIGHT / 2 - 3,
      this.CARD_WIDTH + 6,
      this.CARD_HEIGHT + 6,
      6
    );

    // P1 label position
    this.p1Label.setPosition(p1Pos.x, p1Pos.y - this.CARD_HEIGHT / 2 - 18);

    // P1 locked text position
    this.p1LockedText.setPosition(p1Pos.x, p1Pos.y + this.CARD_HEIGHT / 2 + 14);
    this.p1LockedText.setVisible(this.p1Locked);

    // P2 highlight
    this.p2Highlight.clear();
    const p2Pos = getCardCenter(this.p2Selection);
    const p2Color = this.p2Locked ? 0xff44ff : 0xaa44aa;
    const p2Alpha = this.p2Locked ? 1 : 0.7;
    const p2LineWidth = this.p2Locked ? 3 : 2;
    this.p2Highlight.lineStyle(p2LineWidth, p2Color, p2Alpha);
    this.p2Highlight.strokeRoundedRect(
      p2Pos.x - this.CARD_WIDTH / 2 - 6,
      p2Pos.y - this.CARD_HEIGHT / 2 - 6,
      this.CARD_WIDTH + 12,
      this.CARD_HEIGHT + 12,
      8
    );

    // P2 label position (offset if same card as P1)
    let p2LabelY = p2Pos.y - this.CARD_HEIGHT / 2 - 18;
    if (this.p1Selection === this.p2Selection) {
      p2LabelY -= 14; // Stack labels if on same card
    }
    this.p2Label.setPosition(p2Pos.x, p2LabelY);

    // P2 locked text position
    let p2LockedY = p2Pos.y + this.CARD_HEIGHT / 2 + 14;
    if (this.p1Selection === this.p2Selection) {
      p2LockedY += 14;
    }
    this.p2LockedText.setPosition(p2Pos.x, p2LockedY);
    this.p2LockedText.setVisible(this.p2Locked);
  }

  // -----------------------------------------------------------------------
  // Tooltip panel
  // -----------------------------------------------------------------------

  private createTooltipPanel(): void {
    this.tooltipContainer = this.add.container(GAME_WIDTH / 2, 440);

    // Panel background
    const panelBg = this.add.graphics();
    panelBg.fillStyle(0x0a0a1a, 0.9);
    panelBg.fillRoundedRect(-350, -50, 700, 200, 6);
    panelBg.lineStyle(1, 0x333355);
    panelBg.strokeRoundedRect(-350, -50, 700, 200, 6);
    this.tooltipContainer.add(panelBg);

    // Create tooltip text objects (we will update their content dynamically)
    const textStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: '"Press Start 2P"',
      fontSize: '7px',
      color: '#cccccc',
      wordWrap: { width: 300 },
    };

    // Left side - P1 selected character info
    const p1Header = this.add.text(-330, -35, 'P1 SELECTION', {
      fontFamily: '"Press Start 2P"',
      fontSize: '8px',
      color: '#00ffff',
    });
    this.tooltipContainer.add(p1Header);

    // Right side - P2 selected character info
    const p2Header = this.add.text(30, -35, 'P2 SELECTION', {
      fontFamily: '"Press Start 2P"',
      fontSize: '8px',
      color: '#ff44ff',
    });
    this.tooltipContainer.add(p2Header);

    // P1 skill texts
    for (let i = 0; i < 5; i++) {
      const text = this.add.text(-330, -15 + i * 25, '', textStyle);
      this.tooltipContainer.add(text);
      this.tooltipTexts.push(text);
    }

    // P2 skill texts
    for (let i = 0; i < 5; i++) {
      const text = this.add.text(30, -15 + i * 25, '', textStyle);
      this.tooltipContainer.add(text);
      this.tooltipTexts.push(text);
    }
  }

  private updateTooltip(): void {
    const p1Char = CHARACTERS[CHARACTER_IDS[this.p1Selection]];
    const p2Char = CHARACTERS[CHARACTER_IDS[this.p2Selection]];

    // P1 skills (indices 0-4)
    this.tooltipTexts[0].setText(`Skill 1: DMG ${p1Char.skill1.damage} | CD ${p1Char.skill1.cooldown}s | RNG ${p1Char.skill1.range ?? 'melee'}`);
    this.tooltipTexts[1].setText(`Skill 2: DMG ${p1Char.skill2.damage} | CD ${p1Char.skill2.cooldown}s`);
    this.tooltipTexts[2].setText(`Ultimate: DMG ${p1Char.ultimate.damage} | Charges ${p1Char.ultimate.chargesNeeded ?? 4}`);
    this.tooltipTexts[3].setText(`Dodge: Dist ${p1Char.dodge.distance} | iFrames ${p1Char.dodge.iFrames}s`);
    this.tooltipTexts[4].setText(`Blink: Dist ${p1Char.blink.distance} | CD ${p1Char.blink.cooldown}s${p1Char.blink.special ? ' [' + p1Char.blink.special + ']' : ''}`);

    // P2 skills (indices 5-9)
    this.tooltipTexts[5].setText(`Skill 1: DMG ${p2Char.skill1.damage} | CD ${p2Char.skill1.cooldown}s | RNG ${p2Char.skill1.range ?? 'melee'}`);
    this.tooltipTexts[6].setText(`Skill 2: DMG ${p2Char.skill2.damage} | CD ${p2Char.skill2.cooldown}s`);
    this.tooltipTexts[7].setText(`Ultimate: DMG ${p2Char.ultimate.damage} | Charges ${p2Char.ultimate.chargesNeeded ?? 4}`);
    this.tooltipTexts[8].setText(`Dodge: Dist ${p2Char.dodge.distance} | iFrames ${p2Char.dodge.iFrames}s`);
    this.tooltipTexts[9].setText(`Blink: Dist ${p2Char.blink.distance} | CD ${p2Char.blink.cooldown}s${p2Char.blink.special ? ' [' + p2Char.blink.special + ']' : ''}`);
  }

  // -----------------------------------------------------------------------
  // Input
  // -----------------------------------------------------------------------

  private registerInput(): void {
    if (!this.input.keyboard) return;

    this.input.keyboard.on('keydown', (event: KeyboardEvent) => {
      // P1 navigation (A/D)
      if (!this.p1Locked) {
        if (event.code === 'KeyA') {
          this.p1Selection = (this.p1Selection - 1 + CHARACTER_IDS.length) % CHARACTER_IDS.length;
          this.updateHighlights();
          this.updateTooltip();
        } else if (event.code === 'KeyD') {
          this.p1Selection = (this.p1Selection + 1) % CHARACTER_IDS.length;
          this.updateHighlights();
          this.updateTooltip();
        }
      }

      // P1 confirm (Z)
      if (event.code === 'KeyZ') {
        if (!this.p1Locked) {
          this.p1Locked = true;
          this.updateHighlights();
          this.checkBothLocked();
        }
      }

      // P2 navigation (Arrow Left/Right)
      if (!this.p2Locked) {
        if (event.code === 'ArrowLeft') {
          this.p2Selection = (this.p2Selection - 1 + CHARACTER_IDS.length) % CHARACTER_IDS.length;
          this.updateHighlights();
          this.updateTooltip();
        } else if (event.code === 'ArrowRight') {
          this.p2Selection = (this.p2Selection + 1) % CHARACTER_IDS.length;
          this.updateHighlights();
          this.updateTooltip();
        }
      }

      // P2 confirm (Numpad1)
      if (event.code === 'Numpad1') {
        if (!this.p2Locked) {
          this.p2Locked = true;
          this.updateHighlights();
          this.checkBothLocked();
        }
      }

      // Allow unlock with Escape (optional QoL)
      if (event.code === 'Escape') {
        if (this.p1Locked && !this.p2Locked) {
          this.p1Locked = false;
          this.updateHighlights();
        }
        if (this.p2Locked && !this.p1Locked) {
          this.p2Locked = false;
          this.updateHighlights();
        }
      }
    });
  }

  // -----------------------------------------------------------------------
  // Transition
  // -----------------------------------------------------------------------

  private checkBothLocked(): void {
    if (!this.p1Locked || !this.p2Locked) return;

    // Show FIGHT! text with dramatic scale-in
    this.fightText.setVisible(true);
    this.fightText.setScale(0.1);
    this.fightText.setAlpha(0);

    this.tweens.add({
      targets: this.fightText,
      scale: 1,
      alpha: 1,
      duration: 400,
      ease: 'Back.easeOut',
      onComplete: () => {
        // Pulse effect
        this.tweens.add({
          targets: this.fightText,
          scale: 1.15,
          duration: 300,
          yoyo: true,
          repeat: 2,
          ease: 'Sine.easeInOut',
        });
      },
    });

    // Transition after delay
    this.time.delayedCall(1500, () => {
      this.cameras.main.fadeOut(500, 0, 0, 0);

      this.cameras.main.once(
        Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE,
        () => {
          const p1Char = CHARACTER_IDS[this.p1Selection] as CharacterId;
          const p2Char = CHARACTER_IDS[this.p2Selection] as CharacterId;

          this.scene.start('BattleScene', {
            p1: p1Char,
            p2: p2Char,
          });
        }
      );
    });
  }

  // -----------------------------------------------------------------------
  // Visual effects
  // -----------------------------------------------------------------------

  private createBackgroundParticles(): void {
    this.bgParticles = [];
    const colors = [0x3498db, 0xff44ff, 0x00ffff, 0x333366];

    for (let i = 0; i < 20; i++) {
      const x = Phaser.Math.Between(0, GAME_WIDTH);
      const y = Phaser.Math.Between(0, GAME_HEIGHT);
      const color = colors[i % colors.length];
      const alpha = Phaser.Math.FloatBetween(0.05, 0.2);
      const size = Phaser.Math.Between(1, 2);

      const graphic = this.add.circle(x, y, size, color, alpha);
      graphic.setDepth(-1);

      this.bgParticles.push({
        graphic,
        vx: Phaser.Math.FloatBetween(-0.2, 0.2),
        vy: Phaser.Math.FloatBetween(-0.15, 0.15),
      });
    }
  }
}
