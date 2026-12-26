/**
 * Neighbours greet each other by name, and stallholders call out what they sell: a small warm card over the head of
 * whoever says it. The cards are painted once, when the street is made.
 */
import { CanvasTexture, Group, type Object3D, Sprite, SpriteMaterial, SRGBColorSpace } from 'three';

const WORDS = ['Evening', 'Hello', 'Merry night'];
const SECONDS = 2.2;
/** A greeting further from the camera than this is not worth reading. */
const EARSHOT = 17;

function card(text: string, canvas: HTMLCanvasElement): void {
  const g = canvas.getContext('2d')!;
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.font = '600 38px Alegreya, Georgia, serif';
  const width = Math.min(canvas.width - 8, g.measureText(text).width + 40);
  const left = (canvas.width - width) / 2;
  g.fillStyle = 'rgba(32, 28, 58, 0.82)';
  g.beginPath();
  g.roundRect(left, 4, width, 58, 24);
  g.fill();
  g.beginPath();
  g.moveTo(canvas.width / 2 - 10, 61);
  g.lineTo(canvas.width / 2, 76);
  g.lineTo(canvas.width / 2 + 10, 61);
  g.fill();
  g.fillStyle = '#e8d3a2';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, canvas.width / 2, 35, width - 24);
}

export interface Bubbles {
  readonly root: Object3D;
  /** Every greeting card there is, so that they can be loaded before the first is shown. */
  readonly cards: readonly SpriteMaterial[];
  /**
   * `speaker` says hello to `name` from here, or calls out, if `name` is one of the calls. The card hangs `x`, `z`
   * metres to the side of them, for those who stand under a roof.
   */
  say(name: string, speaker: Object3D, height: number, distance: number, x?: number, z?: number): void;
  update(dt: number): void;
  clear(): void;
  dispose(): void;
}

export function createBubbles(names: readonly string[], calls: readonly string[] = []): Bubbles {
  const root = new Group();
  root.name = 'greetings';
  const cards = new Map<string, SpriteMaterial>();
  // Without a page, as in tests, there is nothing to paint on.
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const words = names.map((name, i) => [name, `${WORDS[i % WORDS.length]}, ${name}!`] as const);
    const painted = [...words, ...calls.map((call) => [call, call] as const)].map(([name, text]) => {
      const canvas = document.createElement('canvas');
      canvas.width = 384;
      canvas.height = 80;
      card(text, canvas);
      const map = new CanvasTexture(canvas);
      map.colorSpace = SRGBColorSpace;
      cards.set(name, new SpriteMaterial({ map, depthWrite: false, transparent: true, fog: false }));
      return { text, canvas, map };
    });
    // Painted again should the game's lettering arrive late.
    void document.fonts?.ready.then(() => {
      for (const { text, canvas, map } of painted) {
        card(text, canvas);
        map.needsUpdate = true;
      }
    });
  }
  const sprite = new Sprite();
  const blank = sprite.material;
  sprite.visible = false;
  sprite.scale.set(1.25, 0.26, 1);
  root.add(sprite);
  let speaker: Object3D | null = null;
  let left = 0;
  let height = 0;
  let x = 0;
  let z = 0;
  const clear = () => {
    speaker = null;
    sprite.visible = false;
  };

  return {
    root,
    cards: [...cards.values()],
    say(name, who, top, distance, dx = 0, dz = 0) {
      // Only one card in the camera's earshot, even if speakers line up at different depths.
      if (speaker || distance > EARSHOT || !who.parent) return;
      const material = cards.get(name);
      if (!material) return;
      sprite.material = material;
      speaker = who;
      height = top;
      x = dx;
      z = dz;
      left = SECONDS;
      sprite.visible = true;
    },
    update(dt) {
      if (!speaker) return;
      left -= dt;
      if (left <= 0 || !speaker.parent) {
        clear();
        return;
      }
      const { position } = speaker;
      sprite.position.set(position.x + x, position.y + height + 0.3 + Math.min(0.1, (SECONDS - left) * 0.4), position.z + z);
    },
    clear,
    dispose() {
      root.removeFromParent();
      blank.dispose();
      for (const material of cards.values()) {
        material.map?.dispose();
        material.dispose();
      }
    },
  };
}
