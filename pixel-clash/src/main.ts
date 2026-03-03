import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT, TARGET_FPS } from './config/GameConfig';
import { BootScene } from './scenes/BootScene';
import { TitleScene } from './scenes/TitleScene';
import { CharSelectScene } from './scenes/CharSelectScene';
import { BattleScene } from './scenes/BattleScene';
import { RoundEndScene } from './scenes/RoundEndScene';
import { MatchEndScene } from './scenes/MatchEndScene';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.CANVAS,
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  parent: 'game-container',
  backgroundColor: '#0a0a0a',
  pixelArt: true,
  roundPixels: true,
  fps: {
    target: TARGET_FPS,
    forceSetTimeOut: false,
  },
  scene: [BootScene, TitleScene, CharSelectScene, BattleScene, RoundEndScene, MatchEndScene],
};

const game = new Phaser.Game(config);
(window as any).__PHASER_GAME__ = game;
