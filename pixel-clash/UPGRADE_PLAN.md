# Pixel Clash - Mechanics & Juice Upgrade Plan

## Context
The game works but feels flat — movement lacks weight, combat lacks impact, and there aren't enough strategic options. This upgrade adds depth (hold-to-charge ult, parry, combos, arena shrink) and polish (hit-stop, screen effects, particles, cooldown UI).

**Critical architecture note:** BattleScene.ts has its OWN inline `Player` interface and implements all abilities inline — it does NOT use `entities/Player.ts` or `characters/CharacterBase.ts`. All gameplay changes target BattleScene.ts.

**Known bug:** Dodge doesn't visually move the character (fixed in Phase 1).

---

## Phase 1: Dodge Fix + Rework
**Files:** `BattleScene.ts`, `BalanceConfig.ts`

- **Fix dodge movement:** `executeDodge()` already tweens the sprite but the tween may not be firing properly. Verify and fix the tween to smoothly move sprite to new grid position.
- **Full invulnerability:** Change dodge from brief i-frames (0.2-0.5s) to full 1s invulnerability
- **Ghost visual:** Set sprite alpha to 0.4 during dodge, restore on end
- **Trail particles:** Spawn fading afterimage circles during dodge tween
- **Longer cooldowns:** Update BalanceConfig — dodge CDs from 1-3s to 5-8s per character
- **Landing shake:** Small screen shake when dodge ends

## Phase 2: Hold-to-Charge Ultimate
**Files:** `BattleScene.ts`

- Add to Player interface: `isChargingUltimate`, `ultimateChargeProgress`, charge graphics
- Change ultimate from `isActionJustPressed` to `isActionDown` (hold detection)
- 2.5s hold to fully charge → release fires ultimate, release early cancels
- **Fully vulnerable** while charging — damage interrupts the charge
- **Visuals:** Circular charge ring above head, character glow intensifies with progress, sprite tint shifts yellow
- Block movement while charging
- `cancelUltimateCharge()` cleans up graphics/tint on interrupt or release

## Phase 3: Parry/Counter Mechanic
**Files:** `KeyBindings.ts`, `BalanceConfig.ts`, `BattleScene.ts`

- New keys: **Q** (P1), **Numpad 4** (P2)
- Add `parry` to `PlayerKeyBindings` interface and both key maps
- Add to Player interface: `isParrying`, `parryTimer`, `parryOnCooldown`, `parryCooldownTimer`, `parryStunTimer`
- **0.3s parry window** — gold tint + particles during window
- **Success** (hit during window): reflect 1.5x damage back, stun attacker 1s, big gold VFX + screen flash
- **Failure** (window expires without hit): 0.5s vulnerability (can't move/act), grey tint
- **9s cooldown** — high risk, high reward strategic tool
- Check in `applyDamage()` before applying damage: if target is parrying → trigger counter

## Phase 4: Combo System
**Files:** `BattleScene.ts`

- Track per-player: `lastSkillUsed`, `lastSkillTimestamp`, `comboCount`
- Skill1 → Skill2 within 1.5s = **1.5x damage** on Skill2
- Skill2 → Skill1 within 1.5s = **1.25x damage** on Skill1
- "COMBO x2!" popup text (yellow, rises + fades)
- Extra particles + brief screen flash on combo
- Reset combo counter after 1.5s of no skill hits

## Phase 5: Progressive Arena Shrink
**Files:** `BattleScene.ts`

- Arena walls close in every **20 seconds** (3 shrink stages)
  - 0-20s: 13x13 walkable → 20-40s: 11x11 → 40-60s: 9x9 → 60s+: 7x7
- **3s warning:** Tiles that will become walls flash red
- Players standing on shrinking tiles get pushed toward center
- New wall tiles drawn with dark color + lava particles
- Screen shake on shrink event
- Uses `physicsSystem.setWall()` (already exists) to add walls
- Reset arena on new round (re-initialize PhysicsSystem)

## Phase 6: Movement Juice
**Files:** `BattleScene.ts`

- Change movement tween easing to `Cubic.easeInOut`
- Squash-stretch on movement start (brief scale 0.85x/1.15y then back)
- Dust particles at origin on each move
- Afterimage sprites during dodge/blink (fading tinted copies of character sprite)

## Phase 7: Screen Effects & Hit-Stop
**Files:** `BattleScene.ts`

- **Hit-stop:** `this.time.timeScale = 0` for 50ms on every hit
- **Camera zoom** on ultimates (1.05x, ease back over 300ms)
- **Scaled screen shake:** `amount * 0.25` (up from 0.15)
- **Flash overlay** on heavy hits (>= 20 damage)

## Phase 8: Visual Feedback
**Files:** `BattleScene.ts`

- Ground impact marks (dark circles that fade over 2s) on damage
- Pixel death animation: character breaks into 20 flying pixel fragments
- Character glow when buffed (Morrax Death Harvest, etc.)

## Phase 9: Cooldown Counter UI
**Files:** `BattleScene.ts`

- Show **numerical countdown** (e.g., "3.2s") on each ability icon when on cooldown
- **Pie/sweep timer** overlay (dark circle that reveals clockwise as CD expires)
- **Flash + bounce** animation when ability comes off cooldown (scale to 1.3x, Back.easeOut)
- Color: red text on CD, white/gold when ready
- Add 6th icon slot for Parry (PRY) with its own CD display

---

## Verification
1. Run `npx tsc --noEmit` — zero errors
2. Run `npx vite build` — successful build
3. Start dev server, test each feature:
   - Dodge: character visibly moves + ghost trail + 1s invuln + 6s+ cooldown
   - Ultimate: hold C to charge ring, release full → fires, release early → cancels, take damage → interrupted
   - Parry: press Q, gold flash, get hit → counter (damage reflected + stun), miss → brief vulnerability
   - Combo: Skill1 then Skill2 fast → "COMBO!" popup + bonus damage
   - Arena: walls close in at 20/40/60s with warning flashes
   - Juice: hit-stop on damage, squash-stretch on move, dust, death pixel burst
   - UI: numerical cooldown timers, pie sweep, bounce on ready
