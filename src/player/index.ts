import type { GameContext, Player, WorldBuild } from '../contracts';
import { RapierWorld } from '../physics/world';
import { CameraOrbit, FollowCamera } from './camera';
import { SnowmanController, type PlayerModel } from './controller';
import { CanvasInput } from './input';

class CanvasPlayer extends SnowmanController {
  readonly orbit = new CameraOrbit();
  private readonly canvasInput: CanvasInput;

  constructor(physics: RapierWorld, canvas: HTMLCanvasElement, world: WorldBuild, model: PlayerModel, freeAim: boolean) {
    const input = new CanvasInput(canvas, freeAim);
    super(physics, world, model, input);
    this.canvasInput = input;
    super.setEnabled(false);
  }

  override update(dt: number, _time?: number): void {
    if (!this.canvasInput.enabled || dt <= 0) return;
    if (this.isHeld) {
      this.canvasInput.clearLook();
      return;
    }
    this.orbit.update(dt, this.canvasInput, this);
    this.movementHeading = this.orbit.yaw.value;
  }

  override setEnabled(enabled: boolean): void {
    this.canvasInput.setEnabled(enabled);
    super.setEnabled(enabled);
  }

  takeInteract(): boolean { return this.canvasInput.takeInteract(); }
  takeJournal(): boolean { return this.canvasInput.takeJournal(); }
  get aimingFreely(): boolean { return this.canvasInput.aimingFreely; }

  override dispose(): void {
    this.canvasInput.dispose();
    super.dispose();
  }
}

export function createPlayer(context: GameContext, world: WorldBuild, body: PlayerModel, freeAim = false): CanvasPlayer {
  if (!(context.physics instanceof RapierWorld)) throw new Error('The player requires a Rapier world.');
  return new CanvasPlayer(context.physics, context.renderer.domElement, world, body, freeAim);
}

export function createCameraRig(context: GameContext, player: Player): FollowCamera {
  if (!(context.physics instanceof RapierWorld)) throw new Error('The camera requires a Rapier world.');
  const orbit = player instanceof CanvasPlayer ? player.orbit : new CameraOrbit();
  return new FollowCamera(context.camera, player, context.physics, orbit, player instanceof SnowmanController ? player.modelRoot : undefined);
}
