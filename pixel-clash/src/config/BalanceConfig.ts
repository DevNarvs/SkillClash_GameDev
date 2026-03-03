export interface SkillConfig {
  damage: number;
  cooldown: number;
  range?: number;
  duration?: number;
  radius?: number;
  arc?: string;
  healAmount?: number;
  reflectDamage?: number;
  blockDuration?: number;
  slowDuration?: number;
  pullDuration?: number;
  dps?: number;
  bounces?: number;
  chargesNeeded?: number;
  projectileSpeed?: number;
}

export interface DodgeConfig {
  distance: number;
  iFrames: number;
  cooldown: number;
}

export interface BlinkConfig {
  distance: number;
  cooldown: number;
  special?: string;
}

export interface CharacterConfig {
  name: string;
  archetype: string;
  difficulty: number;
  speed: number;
  skill1: SkillConfig;
  skill2: SkillConfig;
  ultimate: SkillConfig;
  dodge: DodgeConfig;
  blink: BlinkConfig;
  palette: { primary: string; secondary: string; accent: string };
}

export const CHARACTERS: Record<string, CharacterConfig> = {
  kael: {
    name: 'Kael the Flame Knight',
    archetype: 'Fantasy Warrior',
    difficulty: 2,
    speed: 3.0,
    skill1: { damage: 18, cooldown: 3, range: 2, arc: 'horizontal' },
    skill2: { reflectDamage: 8, blockDuration: 1.5, cooldown: 7, damage: 0 },
    ultimate: { damage: 35, radius: 3, duration: 2, cooldown: 0, chargesNeeded: 4 },
    dodge: { distance: 2, iFrames: 1.0, cooldown: 6 },
    blink: { distance: 3, cooldown: 4 },
    palette: { primary: '#c0392b', secondary: '#2c3e50', accent: '#e67e22' },
  },
  zyn: {
    name: 'Zyn the Void Mage',
    archetype: 'Sci-fi / Arcane',
    difficulty: 4,
    speed: 2.0,
    skill1: { damage: 22, cooldown: 2.5, range: 8, projectileSpeed: 3 },
    skill2: { damage: 8, cooldown: 8, duration: 1.5, dps: 8, pullDuration: 1.5, radius: 1 },
    ultimate: { damage: 50, radius: 5, duration: 3, cooldown: 0, chargesNeeded: 4 },
    dodge: { distance: 2, iFrames: 1.0, cooldown: 7 },
    blink: { distance: 5, cooldown: 5 },
    palette: { primary: '#8e44ad', secondary: '#1a1a2e', accent: '#00d4ff' },
  },
  pip: {
    name: 'Pip the Clockwork',
    archetype: 'Cute Chibi Inventor',
    difficulty: 3,
    speed: 3.5,
    skill1: { damage: 14, cooldown: 2, range: 6, bounces: 1, projectileSpeed: 5 },
    skill2: { damage: 28, cooldown: 9, range: 0 },
    ultimate: { damage: 28, cooldown: 0, chargesNeeded: 4 },
    dodge: { distance: 1, iFrames: 1.0, cooldown: 5 },
    blink: { distance: 0, cooldown: 6, special: 'teleportToMine' },
    palette: { primary: '#d4a017', secondary: '#1abc9c', accent: '#ecf0f1' },
  },
  morrax: {
    name: 'Morrax the Bone Reaper',
    archetype: 'Dark Gothic',
    difficulty: 5,
    speed: 2.0,
    skill1: { damage: 25, cooldown: 4, range: 3, healAmount: 8 },
    skill2: { damage: 0, cooldown: 10, duration: 2 },
    ultimate: { damage: 0, cooldown: 0, duration: 5, chargesNeeded: 4 },
    dodge: { distance: 2, iFrames: 1.0, cooldown: 8 },
    blink: { distance: 0, cooldown: 8, special: 'swapWithEnemy' },
    palette: { primary: '#1a1a1a', secondary: '#f5f5dc', accent: '#e74c3c' },
  },
  sora: {
    name: 'Sora the Storm Fox',
    archetype: 'Elemental Spirit',
    difficulty: 3,
    speed: 4.0,
    skill1: { damage: 12, cooldown: 1.5, range: 1, slowDuration: 0.5 },
    skill2: { damage: 20, cooldown: 5, range: 4 },
    ultimate: { damage: 12, cooldown: 0, duration: 4, chargesNeeded: 4 },
    dodge: { distance: 3, iFrames: 1.0, cooldown: 6 },
    blink: { distance: 0, cooldown: 5, special: 'teleportBehindEnemy' },
    palette: { primary: '#ecf0f1', secondary: '#f1c40f', accent: '#3498db' },
  },
};

export type CharacterId = keyof typeof CHARACTERS;
export const CHARACTER_IDS: CharacterId[] = ['kael', 'zyn', 'pip', 'morrax', 'sora'];
