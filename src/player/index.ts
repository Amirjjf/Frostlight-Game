import type { CameraRig, GameContext, Player, Snowfolk, WorldBuild } from '../contracts';
import { RapierWorld } from '../physics/world';
import { CameraOrbit, FollowCamera } from './camera';
import { SnowmanController } from './controller';
import { CanvasInput } from './input';

class CanvasPlayer extends SnowmanController {
  readonly orbit = new CameraOrbit();
  private readonly canvasInput: CanvasInput;

  constructor(
    physics: RapierWorld, canvas: HTMLCanvasElement, world: WorldBuild, model: Snowfolk, requestPause: () => void,
  ) {
    const input = new CanvasInput(canvas, requestPause);
    super(physics, world, model, input);
    this.canvasInput = input;
    super.setEnabled(false);
  }

  override update(dt: number, _time?: number): void {
    if (!this.canvasInput.enabled || dt <= 0) return;
    this.orbit.update(dt, this.canvasInput, this);
    this.movementHeading = this.orbit.yaw.value;
  }

  override setEnabled(enabled: boolean): void {
    this.canvasInput.setEnabled(enabled);
    super.setEnabled(enabled);
  }

  takeInteract(): boolean { return this.canvasInput.takeInteract(); }
  takeJournal(): boolean { return this.canvasInput.takeJournal(); }

  override dispose(): void {
    this.canvasInput.dispose();
    super.dispose();
  }
}

export function createPlayer(
  context: GameContext, world: WorldBuild, body: Snowfolk,
  requestPause = () => context.events.emit('pause', { paused: true }),
): CanvasPlayer {
  if (!(context.physics instanceof RapierWorld)) throw new Error('The player requires a Rapier world.');
  return new CanvasPlayer(context.physics, context.renderer.domElement, world, body, requestPause);
}

export function createCameraRig(context: GameContext, player: Player): CameraRig {
  if (!(context.physics instanceof RapierWorld)) throw new Error('The camera requires a Rapier world.');
  const orbit = player instanceof CanvasPlayer ? player.orbit : new CameraOrbit();
  return new FollowCamera(context.camera, player, context.physics, orbit);
}
