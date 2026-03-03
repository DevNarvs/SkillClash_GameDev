/**
 * SpriteGenerator - Core utility for generating pixel art textures programmatically.
 * All sprites in Pixel Clash are 16x16 pixels, drawn on off-screen canvases
 * and registered as Phaser textures / spritesheets.
 */
export class SpriteGenerator {
  private scene: Phaser.Scene;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  /**
   * Generate a single-frame texture from a 2D pixel data array.
   * @param key        Texture key to register in Phaser's texture manager.
   * @param pixelData  2D array of palette indices (0 = transparent).
   * @param palette    Map of palette index -> hex color string (e.g. '#ff0000').
   * @param frameWidth  Width of the frame in pixels (default 16).
   * @param frameHeight Height of the frame in pixels (default 16).
   */
  generateTexture(
    key: string,
    pixelData: number[][],
    palette: Record<number, string>,
    frameWidth: number = 24,
    frameHeight: number = 24
  ): void {
    if (this.scene.textures.exists(key)) {
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = frameWidth;
    canvas.height = frameHeight;
    const ctx = canvas.getContext('2d')!;

    ctx.clearRect(0, 0, frameWidth, frameHeight);

    for (let y = 0; y < pixelData.length; y++) {
      for (let x = 0; x < pixelData[y].length; x++) {
        const index = pixelData[y][x];
        if (index === 0) continue; // transparent
        const color = palette[index];
        if (!color) continue;
        ctx.fillStyle = color;
        ctx.fillRect(x, y, 1, 1);
      }
    }

    this.scene.textures.addCanvas(key, canvas);
  }

  /**
   * Generate a spritesheet texture from multiple frames laid out horizontally.
   * @param key         Texture key to register.
   * @param frames      Array of 2D pixel data arrays (one per frame).
   * @param palette     Palette mapping.
   * @param frameWidth  Width of each frame (default 16).
   * @param frameHeight Height of each frame (default 16).
   */
  generateSpriteSheet(
    key: string,
    frames: number[][][],
    palette: Record<number, string>,
    frameWidth: number = 24,
    frameHeight: number = 24
  ): void {
    if (this.scene.textures.exists(key)) {
      return;
    }

    const totalWidth = frameWidth * frames.length;
    const canvas = document.createElement('canvas');
    canvas.width = totalWidth;
    canvas.height = frameHeight;
    const ctx = canvas.getContext('2d')!;

    ctx.clearRect(0, 0, totalWidth, frameHeight);

    for (let f = 0; f < frames.length; f++) {
      const frame = frames[f];
      const offsetX = f * frameWidth;
      for (let y = 0; y < frame.length; y++) {
        for (let x = 0; x < frame[y].length; x++) {
          const index = frame[y][x];
          if (index === 0) continue;
          const color = palette[index];
          if (!color) continue;
          ctx.fillStyle = color;
          ctx.fillRect(offsetX + x, y, 1, 1);
        }
      }
    }

    this.scene.textures.addSpriteSheet(key, canvas as unknown as HTMLImageElement, {
      frameWidth,
      frameHeight,
    });
  }

  /**
   * Generate a simple filled circle texture.
   * @param key    Texture key.
   * @param radius Circle radius in pixels.
   * @param color  Hex color string.
   */
  generateCircleTexture(key: string, radius: number, color: string): void {
    if (this.scene.textures.exists(key)) {
      return;
    }

    const size = radius * 2;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(radius, radius, radius, 0, Math.PI * 2);
    ctx.fill();

    this.scene.textures.addCanvas(key, canvas);
  }

  /**
   * Generate a simple filled rectangle texture.
   * @param key    Texture key.
   * @param width  Rectangle width.
   * @param height Rectangle height.
   * @param color  Hex color string.
   */
  generateRectTexture(
    key: string,
    width: number,
    height: number,
    color: string
  ): void {
    if (this.scene.textures.exists(key)) {
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = color;
    ctx.fillRect(0, 0, width, height);

    this.scene.textures.addCanvas(key, canvas);
  }
}
