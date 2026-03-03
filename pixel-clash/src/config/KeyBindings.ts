export interface PlayerKeyBindings {
  up: string;
  down: string;
  left: string;
  right: string;
  skill1: string;
  skill2: string;
  ultimate: string;
  dodge: string;
  blink: string;
  parry: string;
  charge: string;
}

export const P1_KEYS: PlayerKeyBindings = {
  up: 'KeyW',
  down: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  skill1: 'KeyZ',
  skill2: 'KeyX',
  ultimate: 'KeyC',
  dodge: 'ShiftLeft',
  blink: 'KeyV',
  parry: 'KeyQ',
  charge: 'KeyF',
};

export const P2_KEYS: PlayerKeyBindings = {
  up: 'ArrowUp',
  down: 'ArrowDown',
  left: 'ArrowLeft',
  right: 'ArrowRight',
  skill1: 'Numpad1',
  skill2: 'Numpad2',
  ultimate: 'Numpad3',
  dodge: 'ShiftRight',
  blink: 'Numpad0',
  parry: 'Numpad4',
  charge: 'Numpad5',
};

export type PlayerAction = keyof PlayerKeyBindings;

export const MOVEMENT_ACTIONS: PlayerAction[] = ['up', 'down', 'left', 'right'];
export const ABILITY_ACTIONS: PlayerAction[] = ['skill1', 'skill2', 'ultimate', 'dodge', 'blink', 'parry', 'charge'];
