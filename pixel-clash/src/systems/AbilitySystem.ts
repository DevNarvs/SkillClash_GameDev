/**
 * Manages ability cooldowns, state machines, and ultimate charge for all players.
 * Each player has 5 ability slots: skill1, skill2, ultimate, dodge, blink.
 */

export enum AbilityState {
  READY,
  CASTING,
  ACTIVE,
  COOLDOWN,
}

export interface AbilityInstance {
  id: string;
  state: AbilityState;
  cooldownTimer: number;       // seconds remaining on cooldown
  cooldownDuration: number;    // total cooldown in seconds
  castTime: number;            // time remaining in casting state (seconds)
  castDuration: number;        // total casting time (seconds)
  activeTime: number;          // time remaining in active state (seconds)
  activeDuration: number;      // total active duration (seconds)
}

export interface UltimateCharge {
  current: number;
  required: number;            // typically 4
  isReady: boolean;
}

/** Ability slot names matching KeyBindings action names. */
export const ABILITY_SLOTS = ['skill1', 'skill2', 'ultimate', 'dodge', 'blink'] as const;
export type AbilitySlot = typeof ABILITY_SLOTS[number];

/** Default cooldown durations per slot (can be overridden per character). */
const DEFAULT_COOLDOWNS: Record<AbilitySlot, number> = {
  skill1: 3,
  skill2: 7,
  ultimate: 0,    // ultimate has no cooldown; gated by charge instead
  dodge: 1.5,
  blink: 4,
};

/** Default cast times per slot. */
const DEFAULT_CAST_TIMES: Record<AbilitySlot, number> = {
  skill1: 0.1,
  skill2: 0.15,
  ultimate: 0.3,
  dodge: 0,
  blink: 0,
};

/** Default active durations per slot. */
const DEFAULT_ACTIVE_DURATIONS: Record<AbilitySlot, number> = {
  skill1: 0.2,
  skill2: 0.3,
  ultimate: 0.5,
  dodge: 0.3,
  blink: 0.1,
};

export class AbilitySystem {
  /** Ability instances keyed by playerId. Each player has ABILITY_SLOTS.length entries. */
  private abilities: Map<string, AbilityInstance[]> = new Map();

  /** Ultimate charge state keyed by playerId. */
  private ultimateCharges: Map<string, UltimateCharge> = new Map();

  /**
   * Registers a player with 5 ability slots and an ultimate charge tracker.
   * Optionally accepts custom cooldowns/durations per slot.
   */
  registerPlayer(
    playerId: string,
    chargesNeeded: number,
    overrides?: Partial<Record<AbilitySlot, { cooldown?: number; castTime?: number; activeDuration?: number }>>
  ): void {
    const instances: AbilityInstance[] = ABILITY_SLOTS.map((slot) => {
      const slotOverride = overrides?.[slot];
      return {
        id: slot,
        state: AbilityState.READY,
        cooldownTimer: 0,
        cooldownDuration: slotOverride?.cooldown ?? DEFAULT_COOLDOWNS[slot],
        castTime: 0,
        castDuration: slotOverride?.castTime ?? DEFAULT_CAST_TIMES[slot],
        activeTime: 0,
        activeDuration: slotOverride?.activeDuration ?? DEFAULT_ACTIVE_DURATIONS[slot],
      };
    });

    this.abilities.set(playerId, instances);

    this.ultimateCharges.set(playerId, {
      current: 0,
      required: chargesNeeded,
      isReady: false,
    });
  }

  /**
   * Returns whether the ability at the given index can be used right now.
   * For ultimate (index 2), also checks that the charge is full.
   */
  canUseAbility(playerId: string, abilityIndex: number): boolean {
    const instances = this.abilities.get(playerId);
    if (!instances || abilityIndex < 0 || abilityIndex >= instances.length) {
      return false;
    }

    const ability = instances[abilityIndex];
    if (ability.state !== AbilityState.READY) {
      return false;
    }

    // Ultimate slot (index 2) requires full charge
    if (abilityIndex === 2) {
      const charge = this.ultimateCharges.get(playerId);
      if (!charge || !charge.isReady) {
        return false;
      }
    }

    return true;
  }

  /**
   * Initiates ability use: transitions from READY -> CASTING.
   * The update loop will advance CASTING -> ACTIVE -> COOLDOWN automatically.
   */
  useAbility(playerId: string, abilityIndex: number): void {
    const instances = this.abilities.get(playerId);
    if (!instances || abilityIndex < 0 || abilityIndex >= instances.length) {
      return;
    }

    const ability = instances[abilityIndex];
    if (ability.state !== AbilityState.READY) {
      return;
    }

    // For abilities with zero cast time, skip straight to ACTIVE
    if (ability.castDuration <= 0) {
      ability.state = AbilityState.ACTIVE;
      ability.activeTime = ability.activeDuration;
    } else {
      ability.state = AbilityState.CASTING;
      ability.castTime = ability.castDuration;
    }
  }

  /**
   * Increments the ultimate charge for a player (called when a skill lands a hit).
   */
  addUltimateCharge(playerId: string): void {
    const charge = this.ultimateCharges.get(playerId);
    if (!charge) {
      return;
    }

    if (charge.current < charge.required) {
      charge.current++;
    }
    charge.isReady = charge.current >= charge.required;
  }

  /**
   * Consumes the ultimate charge (called when ultimate is activated).
   */
  consumeUltimateCharge(playerId: string): void {
    const charge = this.ultimateCharges.get(playerId);
    if (!charge) {
      return;
    }

    charge.current = 0;
    charge.isReady = false;
  }

  /**
   * Returns the AbilityInstance for the given player and ability index.
   * Returns a default READY instance if not found (defensive).
   */
  getAbilityState(playerId: string, abilityIndex: number): AbilityInstance {
    const instances = this.abilities.get(playerId);
    if (!instances || abilityIndex < 0 || abilityIndex >= instances.length) {
      return {
        id: 'unknown',
        state: AbilityState.READY,
        cooldownTimer: 0,
        cooldownDuration: 0,
        castTime: 0,
        castDuration: 0,
        activeTime: 0,
        activeDuration: 0,
      };
    }
    return instances[abilityIndex];
  }

  /**
   * Returns cooldown progress as a 0-1 value (0 = just entered cooldown, 1 = ready).
   */
  getCooldownProgress(playerId: string, abilityIndex: number): number {
    const ability = this.getAbilityState(playerId, abilityIndex);

    if (ability.state !== AbilityState.COOLDOWN || ability.cooldownDuration <= 0) {
      return 1;
    }

    return 1 - ability.cooldownTimer / ability.cooldownDuration;
  }

  /**
   * Returns the UltimateCharge state for a player.
   */
  getUltimateCharge(playerId: string): UltimateCharge {
    return (
      this.ultimateCharges.get(playerId) ?? {
        current: 0,
        required: 4,
        isReady: false,
      }
    );
  }

  /**
   * Advances all ability state machines. Call once per frame.
   * @param delta Time elapsed in milliseconds (Phaser convention).
   */
  update(delta: number): void {
    const dt = delta / 1000; // convert ms to seconds

    this.abilities.forEach((instances) => {
      for (const ability of instances) {
        switch (ability.state) {
          case AbilityState.CASTING:
            ability.castTime -= dt;
            if (ability.castTime <= 0) {
              ability.state = AbilityState.ACTIVE;
              ability.activeTime = ability.activeDuration;
            }
            break;

          case AbilityState.ACTIVE:
            ability.activeTime -= dt;
            if (ability.activeTime <= 0) {
              // Transition to cooldown (or straight to ready if no cooldown)
              if (ability.cooldownDuration > 0) {
                ability.state = AbilityState.COOLDOWN;
                ability.cooldownTimer = ability.cooldownDuration;
              } else {
                ability.state = AbilityState.READY;
              }
            }
            break;

          case AbilityState.COOLDOWN:
            ability.cooldownTimer -= dt;
            if (ability.cooldownTimer <= 0) {
              ability.cooldownTimer = 0;
              ability.state = AbilityState.READY;
            }
            break;

          case AbilityState.READY:
            // No update needed
            break;
        }
      }
    });
  }

  /**
   * Resets all abilities to READY and clears all ultimate charges.
   */
  reset(): void {
    this.abilities.forEach((instances) => {
      for (const ability of instances) {
        ability.state = AbilityState.READY;
        ability.cooldownTimer = 0;
        ability.castTime = 0;
        ability.activeTime = 0;
      }
    });

    this.ultimateCharges.forEach((charge) => {
      charge.current = 0;
      charge.isReady = false;
    });
  }
}
