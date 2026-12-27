import type { GameContext, Player, WorldBuild } from '../contracts';
import { createLakePlay } from '../activities/lakePlay';
import { laneWall } from '../activities/lane-wall';
import { createMarketPlay } from '../activities/market';
import type { SnowballThrowing } from '../activities/snowballs';
import { RapierWorld } from '../physics/world';
import { gameStore } from '../state';
import { CameraOrbit, FollowCamera } from './camera';
import { SnowmanController, type PlayerModel } from './controller';
import { CanvasInput } from './input';
import { createSkateEffects } from './skateEffects';

class CanvasPlayer extends SnowmanController {
  readonly orbit = new CameraOrbit();
  private readonly canvasInput: CanvasInput;
  private readonly market: ReturnType<typeof createMarketPlay>;
  private readonly lake: ReturnType<typeof createLakePlay>;
  private readonly skateEffects: ReturnType<typeof createSkateEffects>;
  private readonly removeLaneWall: () => void;
  private readonly removeActivitySave: () => void;

  constructor(context: GameContext, physics: RapierWorld, world: WorldBuild, model: PlayerModel, freeAim: boolean) {
    const input = new CanvasInput(context.renderer.domElement, freeAim);
    super(physics, world, model, input);
    this.canvasInput = input;
    super.setEnabled(false);
    this.removeLaneWall = laneWall(context, world);
    this.market = createMarketPlay(context, world, this, (heading, pitch) => this.orbit.snap(heading, true, pitch),
      (look) => model.setLook(look));
    this.lake = createLakePlay(context, world, this, () => input.enabled);
    this.skateEffects = createSkateEffects(context, this);
    this.removeActivitySave = gameStore.getState().addSaveSource(() => {
      const { save } = gameStore.getState();
      const market = this.market?.saveCheckpoint(save) ?? save;
      const next = this.lake?.saveCheckpoint(market) ?? market;
      return next === save ? {} : { quests: next.quests };
    });
  }

  override update(dt: number, time = 0): void {
    this.market?.update(dt, time);
    this.lake?.update(dt, time);
    this.skateEffects.update(dt, time, this.canvasInput.enabled, gameStore.getState().settings.reducedMotion);
    if (!this.canvasInput.enabled || dt <= 0) return;
    if (this.isHeld) {
      this.canvasInput.clearLook();
      return;
    }
    this.orbit.update(dt, this.canvasInput, this, !!this.riding);
    this.movementHeading = this.orbit.yaw.value;
  }

  override setEnabled(enabled: boolean): void {
    this.canvasInput.setEnabled(enabled);
    super.setEnabled(enabled);
  }

  takeInteract(): boolean {
    const pressed = this.canvasInput.takeInteract();
    return !this.market?.interact(pressed) && !this.lake?.interact(pressed) && pressed;
  }
  setSnowballRangeThrower(thrower: SnowballThrowing | null): void { this.market?.setThrower(thrower); }
  takeJournal(): boolean { return this.canvasInput.takeJournal(); }
  get aimingFreely(): boolean { return this.canvasInput.aimingFreely; }

  override dispose(): void {
    this.market?.dispose();
    this.lake?.dispose();
    this.skateEffects.dispose();
    this.removeActivitySave();
    this.removeLaneWall();
    this.canvasInput.dispose();
    super.dispose();
  }
}

export function createPlayer(context: GameContext, world: WorldBuild, body: PlayerModel, freeAim = false): CanvasPlayer {
  if (!(context.physics instanceof RapierWorld)) throw new Error('The player requires a Rapier world.');
  return new CanvasPlayer(context, context.physics, world, body, freeAim);
}

export function createCameraRig(context: GameContext, player: Player): FollowCamera {
  if (!(context.physics instanceof RapierWorld)) throw new Error('The camera requires a Rapier world.');
  const orbit = player instanceof CanvasPlayer ? player.orbit : new CameraOrbit();
  return new FollowCamera(context.camera, player, context.physics, orbit, player instanceof SnowmanController ? player.modelRoot : undefined);
}
