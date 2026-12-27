import type { GameContext, GameEvents, Player, SnowfolkLook, WorldBuild } from '../contracts';
import { createCollectibles } from '../activities/collectibles';
import { createHillPlay } from '../activities/hillPlay';
import { createLakePlay } from '../activities/lakePlay';
import { laneWall } from '../activities/lane-wall';
import { createMarketPlay } from '../activities/market';
import type { SnowballThrowing } from '../activities/snowballs';
import { RapierWorld } from '../physics/world';
import { gameStore } from '../state';
import { createActivityInput } from './activityInput';
import { CameraOrbit, FollowCamera } from './camera';
import { SnowmanController, type PlayerModel } from './controller';
import { CanvasInput } from './input';
import { createSkateEffects } from './skateEffects';

class CanvasPlayer extends SnowmanController {
  readonly orbit = new CameraOrbit();
  private readonly canvasInput: CanvasInput;
  private readonly market: ReturnType<typeof createMarketPlay>;
  private readonly lake: ReturnType<typeof createLakePlay>;
  private readonly hill: ReturnType<typeof createHillPlay>;
  private readonly collectibles: ReturnType<typeof createCollectibles>;
  private readonly activityInput: ReturnType<typeof createActivityInput>;
  private readonly skateEffects: ReturnType<typeof createSkateEffects>;
  private readonly removeLaneWall: () => void;
  private readonly removeActivitySave: () => void;

  constructor(context: GameContext, physics: RapierWorld, world: WorldBuild, model: PlayerModel, freeAim: boolean) {
    const input = new CanvasInput(context.renderer.domElement, freeAim);
    super(physics, world, model, input);
    this.canvasInput = input;
    super.setEnabled(false);
    this.removeLaneWall = laneWall(context, world);
    this.activityInput = createActivityInput(context.events, this);
    const { interactions } = this.activityInput;
    let carrying = false;
    const dress = (look: SnowfolkLook) => model.setLook(carrying ? { ...look, prop: 'lantern' } : look);
    this.market = createMarketPlay(context, world, this, (heading, pitch) => this.orbit.snap(heading, true, pitch), dress, interactions);
    this.lake = createLakePlay(context, world, this, () => input.enabled);
    this.hill = createHillPlay(context, world, this, interactions, () => input.enabled, (hold) => {
      carrying = hold;
      dress(gameStore.getState().save.look);
    });
    this.collectibles = createCollectibles(context, world, this, () => input.enabled);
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
    this.hill?.update(dt, time);
    this.collectibles?.update(dt, time);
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

  private readonly priorityPrompt = (native: GameEvents['prompt']) => this.market?.priorityPrompt(native);

  takeInteract(): boolean {
    const pressed = this.canvasInput.takeInteract();
    return !this.activityInput.interact(pressed, this.priorityPrompt) && !this.lake?.interact(pressed) && pressed;
  }
  setSnowballRangeThrower(thrower: SnowballThrowing | null): void { this.market?.setThrower(thrower); }
  takeJournal(): boolean { return this.canvasInput.takeJournal(); }
  get aimingFreely(): boolean { return this.canvasInput.aimingFreely; }

  override dispose(): void {
    this.market?.dispose();
    this.lake?.dispose();
    this.hill?.dispose();
    this.collectibles?.dispose();
    this.activityInput.dispose();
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
