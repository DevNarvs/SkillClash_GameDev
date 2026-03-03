# Pixel Clash — Detailed Implementation Plan

## Tech Stack

| Layer | Technology | Notes |
|-------|-----------|-------|
| **Engine** | Phaser 3.80+ | 2D game framework, arcade physics, sprite system |
| **Language** | TypeScript (strict mode) | Type safety, better DX, IDE support |
| **Build** | Vite 5 | Fast HMR, native TS support |
| **Rendering** | Canvas 2D (via Phaser) | `pixelated` rendering, no WebGL dependency |
| **Font** | Press Start 2P (Google Fonts) | Retro pixel UI text |
| **Hosting** | GitHub Pages / itch.io | Static site, zero backend |
| **Package Manager** | npm | Standard Node tooling |

---

## Project Structure

```
pixel-clash/
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── public/
│   └── fonts/
│       └── PressStart2P.woff2
├── src/
│   ├── main.ts                    # Phaser game config & boot
│   ├── config/
│   │   ├── GameConfig.ts          # Global constants (tile size, grid, FPS)
│   │   ├── BalanceConfig.ts       # All damage/cooldown/speed values
│   │   └── KeyBindings.ts         # P1 & P2 key mappings
│   ├── scenes/
│   │   ├── BootScene.ts           # Preload fonts, generate sprite assets
│   │   ├── TitleScene.ts          # Title screen with "Press Start"
│   │   ├── CharSelectScene.ts     # Dual character selection
│   │   ├── BattleScene.ts         # Main gameplay arena
│   │   ├── RoundEndScene.ts       # Round result overlay
│   │   └── MatchEndScene.ts       # Final results, rematch option
│   ├── entities/
│   │   ├── Player.ts              # Player class (HP, position, state machine)
│   │   └── Projectile.ts          # Base projectile class
│   ├── characters/
│   │   ├── CharacterBase.ts       # Abstract base with shared ability interface
│   │   ├── Kael.ts                # Flame Knight abilities
│   │   ├── Zyn.ts                 # Void Mage abilities
│   │   ├── Pip.ts                 # Clockwork abilities
│   │   ├── Morrax.ts              # Bone Reaper abilities
│   │   └── Sora.ts                # Storm Fox abilities
│   ├── systems/
│   │   ├── InputManager.ts        # Polls keyboard state, maps to actions
│   │   ├── PhysicsSystem.ts       # Tile collision, knockback, projectile movement
│   │   ├── AbilitySystem.ts       # Cooldowns, state machines, AoE resolution
│   │   ├── AnimationSystem.ts     # Sprite frame counters, directional selection
│   │   ├── ParticleSystem.ts      # Pooled particles (256 max), VFX
│   │   ├── UIRenderer.ts          # HUD — HP bars, cooldowns, timer, charge bar
│   │   └── MatchManager.ts        # Round tracking, state transitions, win logic
│   ├── sprites/
│   │   ├── SpriteGenerator.ts     # Programmatic pixel art generation
│   │   ├── KaelSprite.ts          # Kael pixel data + animations
│   │   ├── ZynSprite.ts           # Zyn pixel data + animations
│   │   ├── PipSprite.ts           # Pip pixel data + animations
│   │   ├── MorraxSprite.ts        # Morrax pixel data + animations
│   │   ├── SoraSprite.ts          # Sora pixel data + animations
│   │   └── ArenaSprite.ts         # Arena tiles, walls, torches
│   ├── effects/
│   │   ├── HitFlash.ts            # White flash on damage (2 frames)
│   │   ├── DamageNumbers.ts       # Floating numbers, rise + fade (0.8s)
│   │   ├── ShockwaveEffect.ts     # Full-screen ripple on kill
│   │   └── UltimateGlow.ts        # Pulsing outline when ult ready
│   └── utils/
│       ├── ObjectPool.ts          # Generic object pool to avoid GC stutters
│       ├── Timer.ts               # Cooldown & round timer utility
│       └── MathUtils.ts           # Tile-to-pixel, distance, direction helpers
```

---

## Phase 1 — Project Setup & Core Engine (Week 1)

### 1.1 Initialize Project
- [ ] `npm create vite@latest pixel-clash -- --template vanilla-ts`
- [ ] Install Phaser: `npm install phaser`
- [ ] Configure `tsconfig.json` with strict mode, ES2020 target
- [ ] Configure `vite.config.ts` with base path for deployment
- [ ] Set up `index.html` with single canvas container, Press Start 2P font import
- [ ] Add CSS: `image-rendering: pixelated` on canvas, centered layout

### 1.2 Game Config & Constants (`src/config/`)
- [ ] `GameConfig.ts` — Define all global constants:
  ```
  TILE_SIZE = 40
  GRID_WIDTH = 15
  GRID_HEIGHT = 15
  ARENA_PX = 600       (15 × 40)
  TARGET_FPS = 60
  PLAYER_HP = 100
  ROUND_TIME = 90
  ROUNDS_TO_WIN = 2    (best of 3)
  PARTICLE_POOL_SIZE = 256
  ```
- [ ] `BalanceConfig.ts` — Centralized balance object per character:
  ```typescript
  export const CHARACTERS = {
    kael: {
      speed: 4.0,          // tiles/sec
      skill1: { damage: 18, cooldown: 3, range: 2, arc: 'horizontal' },
      skill2: { blockDuration: 1.5, reflectDamage: 8, cooldown: 7 },
      ultimate: { damage: 35, radius: 3, duration: 2, chargesNeeded: 4 },
      dodge: { distance: 2, iFrames: 0.3, cooldown: 1.5 },
      blink: { distance: 3, cooldown: 4 }
    },
    // ... zyn, pip, morrax, sora
  }
  ```
- [ ] `KeyBindings.ts` — Dual key mapping:
  ```typescript
  P1: { up: 'W', down: 'S', left: 'A', right: 'D',
        skill1: 'Z', skill2: 'X', ult: 'C', dodge: 'ShiftLeft', blink: 'V' }
  P2: { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight',
        skill1: 'Numpad1', skill2: 'Numpad2', ult: 'Numpad3', dodge: 'ShiftRight', blink: 'Numpad0' }
  ```

### 1.3 Boot Scene & Sprite Generation (`BootScene.ts`)
- [ ] Create `SpriteGenerator.ts` — Utility to draw 16×16 pixel sprites onto off-screen canvases and convert to Phaser textures
- [ ] Generate all character sprites programmatically (no external image files):
  - 4-directional walk animations (4 frames each = 16 frames per character)
  - Idle frame per direction
  - Attack frame per direction
  - Dodge/blink frame
- [ ] Generate arena tiles: floor, wall, torch (animated 3-frame flicker)
- [ ] Generate projectile sprites per character
- [ ] Generate particle textures (small squares/circles in character colors)
- [ ] Register all generated textures with Phaser's texture manager

### 1.4 Grid & Arena Rendering
- [ ] Create arena tilemap: 15×15 grid with wall border
- [ ] Render dark stone floor tiles with subtle grid lines
- [ ] Render outer wall ring (impassable)
- [ ] Add corner torch sprites with looping flame animation
- [ ] Add edge vignette overlay (dark gradient at edges)

### 1.5 Player Movement & Collision
- [ ] `InputManager.ts` — Poll `KeyboardEvent.code` each frame, map to player actions
  - Handle simultaneous P1 + P2 input without conflicts
  - Track key-down state (not just events) for smooth continuous movement
- [ ] `Player.ts` — Tile-based movement with **smooth interpolation**:
  - Store logical grid position AND visual pixel position
  - Interpolate visual position toward grid position each frame using lerp
  - Respect speed tiers (tiles/sec from BalanceConfig)
  - Clamp to grid bounds, collide with walls
- [ ] `PhysicsSystem.ts` — Tile collision detection:
  - Player-to-wall collision
  - Player-to-player collision (no overlap)
  - Axis-aligned movement on grid

### 1.6 Smooth Animation Foundation
- [ ] **Fixed timestep game loop**: Use Phaser's built-in `fixedStep` config or implement accumulator pattern for deterministic physics at 60Hz
- [ ] `AnimationSystem.ts`:
  - Frame-rate independent sprite animation using elapsed time (not frame counting)
  - Smooth direction transitions (no snapping)
  - Animation blending: idle ↔ walk ↔ attack with proper frame queuing
  - Sub-pixel rendering disabled (`roundPixels: true` in Phaser config) for crisp pixel art

---

## Phase 2 — Combat System (Week 2)

### 2.1 Ability System Architecture
- [ ] `AbilitySystem.ts` — Core ability manager:
  - Cooldown tracking per ability (decrement by delta time each frame)
  - Ability state machine: `READY → CASTING → ACTIVE → COOLDOWN`
  - Ultimate charge counter (fills after 4 skill hits)
  - Input buffering: queue ability during cast animation, execute when possible
- [ ] `CharacterBase.ts` — Abstract ability interface:
  ```typescript
  abstract class CharacterBase {
    abstract skill1(player: Player, target: Player): void;
    abstract skill2(player: Player, target: Player): void;
    abstract ultimate(player: Player, target: Player): void;
    dodge(player: Player): void { /* shared dodge logic */ }
    blink(player: Player): void { /* shared blink logic */ }
  }
  ```

### 2.2 Dodge & Blink (Shared Abilities)
- [ ] **Dodge Roll**:
  - Move player 1–3 tiles (character-specific) in current facing direction
  - Apply i-frames (0.2–0.35s) — player takes no damage during this window
  - Smooth roll animation: rapid position interpolation with squash/stretch
  - Visual: alternating opacity (blink effect) during i-frames
- [ ] **Blink Teleport**:
  - Instant teleport 3–5 tiles in aimed direction
  - Visual: fade-out at origin + particle burst, fade-in at destination
  - Cannot blink into walls or outside grid

### 2.3 Projectile System
- [ ] `Projectile.ts` — Base class:
  - Position, velocity, direction, damage, lifetime
  - Tile-based collision with walls (destroy or bounce based on type)
  - Hit detection against player hitbox (1-tile)
  - Object-pooled (pre-allocate, reuse on despawn)
- [ ] Projectile variants:
  - **Void Bolt** (Zyn): slow, pierces 1 tile
  - **Gear Toss** (Pip): bounces off walls once
  - **Lightning bolts** (Sora ult): random tile strikes

### 2.4 Area-of-Effect (AoE) System
- [ ] AoE zone data structure: position, radius, duration, damage/tick, effect
- [ ] AoE types needed:
  - **Flame Slash** (Kael): 2-tile arc in front, instant
  - **Inferno Burst** (Kael ult): 3-tile radius ring, 2s duration
  - **Dark Singularity** (Zyn): 1-tile pull zone, 1.5s, 8 dps
  - **Event Horizon** (Zyn ult): 5-tile pull zone, 3s, 50 dmg total
  - **Spring Mine** (Pip): 1-tile proximity trigger, 28 dmg
  - **Soul Rend** (Morrax): 3-tile line, instant
  - **Bone Prison** (Morrax): immobilize enemy 2s
  - **Death Harvest** (Morrax ult): 5s self-buff (2x damage, 50% lifesteal)
  - **Storm Dash** (Sora): dash-through damage + trail
  - **Lightning Storm** (Sora ult): 6 random tile strikes over 4s

### 2.5 Hit Detection & Damage
- [ ] Tile-based hit detection (no sub-pixel — clean grid collisions)
- [ ] Damage application: reduce HP, trigger hit flash, spawn damage number
- [ ] Knockback: push hit player 1 tile away from damage source
- [ ] Life-steal (Morrax): heal attacker on damage dealt
- [ ] Damage immunity during dodge i-frames

---

## Phase 3 — Character Implementation (Weeks 3–4)

### 3.1 Kael the Flame Knight
- [ ] Sprite: crimson + charcoal palette, animated flame shoulder pads (2-frame loop)
- [ ] Walk animation: 4 directions × 4 frames, standard speed (4.0 t/s)
- [ ] **Flame Slash**: 2-tile arc hitbox in front, orange slash VFX, screen shake on hit
- [ ] **Ember Shield**: golden barrier sprite in front of player, blocks 1 hit, reflects 8 dmg
- [ ] **Inferno Burst**: expanding fire ring particles, red-orange glow, camera pulse
- [ ] Dodge: standard roll, fire trail particles
- [ ] Blink: flame burst at both ends

### 3.2 Zyn the Void Mage
- [ ] Sprite: deep purple + cyan runes floating around body (orbiting particle)
- [ ] Walk animation: 4 directions × 4 frames, slow speed (3.0 t/s)
- [ ] **Void Bolt**: dark purple projectile with trailing particles, slow speed, pierces 1 tile
- [ ] **Dark Singularity**: swirling purple vortex sprite, pull effect (move enemy toward it each frame)
- [ ] **Event Horizon**: massive black hole sprite with distortion particles, strong pull
- [ ] Dodge: ghostly phase-step, semi-transparent afterimage
- [ ] Blink: 5-tile range, void rift VFX

### 3.3 Pip the Clockwork
- [ ] Sprite: brass + teal + white, spinning gear hat (rotating animation)
- [ ] Walk animation: 4 directions × 4 frames, fast speed (5.0 t/s)
- [ ] **Gear Toss**: brass gear projectile, bounces off walls once, spark particles on bounce
- [ ] **Spring Mine**: small gear mine placed on tile, blinking light, explosion on trigger
- [ ] **Gadget Overload**: 5 mines in cross pattern, rapid deployment animation
- [ ] Dodge: quick-hop sideways, spring coil VFX
- [ ] Blink: teleport to mine location, gear teleport particles

### 3.4 Morrax the Bone Reaper
- [ ] Sprite: black + bone-white, red soul particles trailing behind (constant particle emitter)
- [ ] Walk animation: 4 directions × 4 frames, slow speed (3.0 t/s)
- [ ] **Soul Rend**: 3-tile red slash line, lifesteal heal VFX (green numbers floating up)
- [ ] **Bone Prison**: bone cage sprites surround enemy tile, crumble animation on expire
- [ ] **Death Harvest**: dark aura around Morrax, red glow eyes, damage numbers doubled
- [ ] Dodge: sink into shadow (scale Y to 0 then back), reappear 2 tiles away
- [ ] Blink: swap positions with enemy, soul tether VFX between both

### 3.5 Sora the Storm Fox
- [ ] Sprite: white + electric yellow, animated lightning ears and tail (2-frame crackle)
- [ ] Walk animation: 4 directions × 4 frames, very fast speed (6.0 t/s)
- [ ] **Thunder Paw**: quick yellow melee strike, brief slow debuff on enemy
- [ ] **Storm Dash**: dash through enemy, lightning trail sprites on tiles passed
- [ ] **Lightning Storm**: 6 random lightning bolt strikes, bright flash per strike, tile highlight warning
- [ ] Dodge: electro-hop 3 tiles, electric spark trail
- [ ] Blink: teleport behind enemy, lightning flash

---

## Phase 4 — UI & Screens (Week 5)

### 4.1 Title Screen
- [ ] "PIXEL CLASH" title in Press Start 2P font, large centered
- [ ] Animated pixel art subtitle or character silhouettes
- [ ] "Press ENTER to Start" blinking prompt
- [ ] Background: dark arena preview with ambient torch flicker

### 4.2 Character Select Screen
- [ ] Split-screen layout: P1 (left, cyan highlight) / P2 (right, pink highlight)
- [ ] 5 character cards in a row, each showing:
  - Animated pixel sprite (idle animation playing)
  - Character name
  - Archetype label
  - Difficulty stars (★ filled, ☆ empty)
- [ ] Hover/select tooltip panel: skill descriptions with icons
- [ ] Confirm selection mechanic: press skill1 key to lock in
- [ ] Mirror match allowed (same character both sides)
- [ ] "FIGHT!" button appears when both locked in
- [ ] Smooth transitions: fade/slide between screens

### 4.3 In-Game HUD
- [ ] **HP Bars**: top-left (P1) and top-right (P2)
  - Colored fill bar with smooth depletion animation (lerp, not instant)
  - Color shifts: green → yellow → red as HP decreases
  - Numeric HP value below bar, updates in real-time
- [ ] **Ultimate Charge Bar**: below HP bar
  - Purple fill, 4 segment markers (1 per skill hit needed)
  - Glow pulse animation when fully charged
- [ ] **Skill Cooldown Icons**: bottom-left (P1), bottom-right (P2)
  - Skill icon with grey overlay + countdown number when on cooldown
  - Bright + slight bounce when ability comes off cooldown
- [ ] **Round Timer**: top-center, large retro font
  - Counts down from 90s
  - Flashes red when < 10s remaining
- [ ] **Round Indicator**: below timer
  - Pip dots showing rounds won per player
  - Filled = won, empty = not yet won

### 4.4 Visual Feedback Effects
- [ ] **Hit Flash**: damaged character turns white for 2 frames (shader tint or pre-generated white sprite)
- [ ] **Damage Numbers**: floating text that rises 20px and fades over 0.8s, colored by damage type
- [ ] **Invincibility Blink**: alternating opacity (0.3 ↔ 1.0) every 3 frames during i-frames
- [ ] **Ultimate Ready Glow**: pulsing colored outline around character sprite (sin wave opacity)
- [ ] **Kill Shockwave**: full-screen white circle expanding outward + brief camera shake
- [ ] **Screen Shake**: on heavy hits and ultimates (small random offset, decaying over 0.3s)
- [ ] **Scanline Overlay** (optional): subtle CRT scanline effect via transparent overlay image

### 4.5 Round & Match End Screens
- [ ] **Round End Overlay**: "ROUND 1 — P1 WINS" with dramatic text animation
  - Brief slow-mo before death (last hit in slow motion for 0.5s)
  - 2s display, auto-proceed to next round
- [ ] **Match End Screen**:
  - "PLAYER X WINS!" large text with particle fireworks
  - Character sprite doing victory pose
  - Stats: damage dealt, abilities used, rounds won
  - "REMATCH" and "MAIN MENU" buttons

---

## Phase 5 — Animation & Performance Polish (Week 5–6)

### 5.1 Smooth Animation Priorities
- [ ] **Sprite interpolation**: All movement uses time-based lerp, never teleport between tiles
- [ ] **Animation blending**: Smooth transitions between idle/walk/attack states
  - No abrupt frame jumps — queue next animation to start after current completes or at blend point
- [ ] **Anticipation frames**: 1–2 frame wind-up before attacks for readability
- [ ] **Follow-through**: Ability VFX persist slightly after damage resolves for visual satisfaction
- [ ] **Easing functions**: Use ease-out for projectiles arriving, ease-in for charges, sine for idle bobbing
- [ ] **Sub-frame animation**: Particle positions update with sub-frame interpolation for buttery smooth VFX at 60fps

### 5.2 Performance Optimization
- [ ] **Object pooling**: Pre-allocate all projectiles, particles, damage numbers — zero runtime allocations during gameplay
- [ ] **Particle pool**: Fixed 256 particles max, oldest particles recycled when pool exhausted
- [ ] **Texture atlas**: Pack all generated sprites into a single texture atlas to minimize draw calls
- [ ] **Dirty rect rendering**: Only redraw tiles/sprites that changed (Phaser handles this with camera culling)
- [ ] **GC prevention**: Avoid creating objects in the game loop — reuse vectors, temp objects
- [ ] **Fixed timestep**: Physics and ability timers run at fixed 60Hz regardless of frame rate variance
- [ ] **Profile target**: Verify < 4ms frame time in Chrome DevTools Performance tab

### 5.3 Camera & Juice
- [ ] Screen shake system: configurable intensity + duration, used on hits/ults
- [ ] Hit-stop (freeze frames): 2-frame pause on heavy hits for impact feel
- [ ] Slow-mo on kill: time scale drops to 0.3 for 0.5s on final blow
- [ ] Smooth camera: slight zoom-in during ultimates, ease back out

---

## Phase 6 — Balance & QA (Week 6)

### 6.1 Balance Testing
- [ ] Run 50+ internal rounds per character matchup (10 matchups × 5 rounds min)
- [ ] Track win rates — target 45–55% per character
- [ ] Adjust values in `BalanceConfig.ts` (single source of truth):
  - Damage numbers
  - Cooldown timers
  - Movement speeds
  - AoE sizes and durations
  - Ultimate charge requirements
- [ ] Test edge cases:
  - Both players die same frame → tie resolution
  - Ability used at exact moment of death
  - Blink into wall / out of bounds
  - Mine placement on occupied tile
  - Morrax position swap edge cases

### 6.2 Input Testing
- [ ] Test keyboard ghosting: verify P1 + P2 can press 3+ keys simultaneously
- [ ] Test on common keyboard layouts (QWERTY, AZERTY for key code correctness)
- [ ] Verify no input conflicts between players
- [ ] Test rapid ability spam and input buffering

### 6.3 Cross-Browser QA
- [ ] Chrome 100+ ✓
- [ ] Firefox 100+ ✓
- [ ] Edge 100+ ✓
- [ ] Safari 16+ ✓
- [ ] Verify 60 FPS on all browsers (DevTools profiling)
- [ ] Verify Canvas 2D fallback works (no WebGL dependency)
- [ ] Test on low-end hardware: integrated GPU, 8GB RAM laptop

### 6.4 Bug Fix Pass
- [ ] Collision edge cases
- [ ] Ability interactions (e.g., Ember Shield vs Bone Prison)
- [ ] Timer accuracy (round timer, cooldowns)
- [ ] Memory leaks (monitor heap over 10 consecutive matches)
- [ ] Visual glitches (z-ordering, particle cleanup, HUD alignment)

---

## Phase 7 — Build & Deploy (Week 7)

### 7.1 Production Build
- [ ] Vite production build with minification
- [ ] Verify cold load time < 3s (Lighthouse audit)
- [ ] Final performance profiling: stable 60 FPS, no GC pauses
- [ ] Test production build locally before deploy

### 7.2 Deployment
- [ ] Deploy to GitHub Pages or itch.io
- [ ] Verify all features work on live URL
- [ ] Cross-browser test on deployed version

---

## Key Technical Decisions

### Why Phaser 3 (not raw Canvas as PRD suggests)
The PRD specifies vanilla JS + raw Canvas. We're using **Phaser 3** instead because:
1. Built-in arcade physics (collision, velocity, knockback) saves weeks of work
2. Sprite animation system with frame-rate independent timing
3. Scene management for screen flow (title → select → battle → results)
4. Input system handles keyboard polling, multi-key, and key code mapping
5. Tween system for smooth UI animations (HP bars, damage numbers, screen shake)
6. Object pooling built-in for particles and projectiles
7. Still renders to Canvas 2D — same output, much less boilerplate

### Programmatic Sprites (no external assets)
Per PRD requirement, all sprites are generated in code using Canvas 2D pixel grid. The `SpriteGenerator.ts` draws each 16×16 character frame as pixel data, creates sprite sheets, and registers them as Phaser textures during `BootScene`.

### Smooth Animation Strategy
- **Movement**: Grid-based logic + smooth pixel interpolation via lerp
- **Sprites**: Time-based frame advancing (not tied to game loop ticks)
- **VFX**: Eased tweens for all particles, damage numbers, UI transitions
- **Physics**: Fixed 60Hz timestep with visual interpolation for render frames
- **Camera**: Smooth shake decay, zoom easing on ultimates

---

## Risk Mitigations

| Risk | Mitigation |
|------|-----------|
| Keyboard ghosting (P1+P2 conflicts) | Use `KeyboardEvent.code`, test common keyboards, design key layout to minimize ghost-prone combos |
| Particle performance | Fixed 256 pool, per-ability particle caps, recycle oldest |
| Character imbalance | All values in `BalanceConfig.ts` — single file to adjust, rapid iteration |
| Scope creep | Strict v1.0 freeze — no online play, no AI, no sound (hooks only), no mobile |
| GC stutters | Object pooling for all runtime objects, zero allocations in game loop |
| Cross-browser issues | Canvas 2D only, `KeyboardEvent.code`, no localStorage dependency |

---

## Out of Scope (v1.0)

- Online multiplayer / networking
- AI opponents
- Sound effects and music (AudioContext hooks prepared for v1.1)
- Mobile / touch controls
- Multiple arenas / map variants
- Progression, unlocks, cosmetics
- Replay / spectate mode
- Key remapping UI (v1.1)
