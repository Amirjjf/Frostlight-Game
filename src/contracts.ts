/** Interfaces between modules. Owned by the lead; see docs/ARCHITECTURE.md. */
import type { Material, Object3D, PerspectiveCamera, Quaternion, Scene, Vector3, WebGLRenderer } from 'three';

// ---------------------------------------------------------------- basics

export type DistrictId = 'square' | 'row' | 'market' | 'lane' | 'lake' | 'hill';
/** Homes and shops that Pip can go into. */
export type InteriorId = 'bakery' | 'christmas' | 'cocoa';
export type QualityLevel = 'low' | 'medium' | 'high' | 'ultra';
export type Vec3 = readonly [x: number, y: number, z: number];

/** Anything updated every frame. `dt` is seconds, clamped to 0.1. `time` is seconds since start. */
export interface System {
  update(dt: number, time: number): void;
  dispose(): void;
}

export interface GameContext {
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly renderer: WebGLRenderer;
  readonly events: EventBus;
  readonly materials: MaterialLibrary;
  readonly lights: LightDirector;
  readonly physics: PhysicsWorld;
  readonly quality: QualityLevel;
  /** Seeded generator for one named purpose, so adding a consumer never changes another's results. */
  random(stream: string): () => number;
}

// ---------------------------------------------------------------- events

export interface GameEvents {
  'interact': { id: string };
  'prompt': { id: string; text: string } | null;
  'dialogue:open': { npc: string };
  'dialogue:close': { npc: string };
  'quest:changed': { quest: QuestId; step: number };
  'fragment:collected': { quest: QuestId };
  'item:collected': { kind: 'present' | 'candy'; id: string };
  'activity:start': { activity: ActivityId };
  'activity:progress': { activity: ActivityId; done: number; total: number };
  'activity:complete': { activity: ActivityId; score: number };
  'snowball:hit': { target: string | null; position: Vec3; normal?: Vec3 };
  'district:restoring': { district: DistrictId; seconds: number; origin?: Vec3 };
  'district:restored': { district: DistrictId };
  'finale:start': Record<string, never>;
  'finale:end': Record<string, never>;
  'quality:changed': { quality: QualityLevel };
  'pause': { paused: boolean };
  /** Sent behind the closed fade, when Pip is already standing inside or outside. */
  'interior:enter': { id: InteriorId };
  'interior:leave': { id: InteriorId };
  /** Pip gets warmer (0 cold, 1 dripping, 2 as melted as it gets) or freezes again. */
  'melt:stage': { stage: 0 | 1 | 2 };
}

export interface EventBus {
  on<K extends keyof GameEvents>(type: K, handler: (payload: GameEvents[K]) => void): () => void;
  emit<K extends keyof GameEvents>(type: K, payload: GameEvents[K]): void;
}

// ---------------------------------------------------------------- rendering (codex1)

export type SurfaceId =
  | 'snow' | 'snowPacked' | 'cobble' | 'plaster' | 'timber' | 'planks' | 'stone' | 'brick' | 'roofTile'
  | 'metal' | 'glass' | 'ice' | 'pine' | 'bark' | 'knit' | 'felt' | 'cloth' | 'paint' | 'coal' | 'carrot';

export interface SurfaceOptions {
  color?: string;
  /** Texture repeats per metre. Surfaces use world or triplanar mapping unless geometry supplies UVs. */
  scale?: number;
  /** Multiply by the `color` vertex attribute, used for baked ambient occlusion and tint. */
  vertexColors?: boolean;
}

/** Same arguments return the same shared material. Callers never modify or dispose the result. */
export interface MaterialLibrary {
  surface(id: SurfaceId, options?: SurfaceOptions): Material;
  /** Emissive material whose brightness follows the district's restoration. `twinkle` is 0 to 1. */
  glow(color: string, district: DistrictId, options?: { intensity?: number; twinkle?: number }): Material;
  /** Lit window with fake interior depth. `variant` picks curtains and sill objects. */
  window(district: DistrictId, variant: number): Material;
  /**
   * Thousands of tiny lights in one Points object, with the attributes `position`, `color` (linear) and `spark`
   * (radius in metres, seed 0..1). `dormant` is the share that is lit before the restoration; 1 never goes dark.
   */
  sparks(district: DistrictId, options?: { dormant?: number; intensity?: number }): Material;
}

export interface LampDesc {
  position: Vec3;
  color: string;
  /** Candela, before restoration scaling. */
  intensity: number;
  /** Metres. */
  range: number;
  district: DistrictId;
  /** Stays lit before the district is restored. */
  alwaysOn?: boolean;
}

export interface LightDirector extends System {
  addLamp(lamp: LampDesc): void;
  /** 0 is dormant, 1 is fully restored. Animates over `seconds`, spreading outward from `origin` when given. */
  setRestoration(district: DistrictId, value: number, seconds: number, origin?: Vec3): void;
  getRestoration(district: DistrictId): number;
}

// ---------------------------------------------------------------- characters (codex1)

export interface SnowfolkLook {
  height: number;
  /** 0 is slim, 1 is round. */
  roundness: number;
  hat: 'pompom' | 'tophat' | 'beret' | 'earmuffs' | 'bonnet' | 'baker' | 'postal' | 'none';
  hatColor: string;
  wrap: 'scarf' | 'shawl' | 'bowtie' | 'apron' | 'none';
  wrapColor: string;
  wrapAccent: string;
  mittenColor: string;
  prop?: 'basket' | 'lantern' | 'broom' | 'parcel' | 'mug' | 'telescope' | 'wrench';
}

export type Gesture = 'wave' | 'nod' | 'talk' | 'cheer' | 'point' | 'think' | 'throw' | 'pickup' | 'work'
  | 'sweep' | 'warm';
export type Mood = 'neutral' | 'happy' | 'sad' | 'surprised' | 'curious';

export interface Motion {
  /** Horizontal speed in metres per second. */
  speed: number;
  /** Radians per second, positive is left. */
  turn: number;
  grounded: boolean;
  verticalSpeed: number;
  skating: boolean;
}

export interface Snowfolk extends System {
  /** Origin at ground level, facing +Z. The caller moves and rotates it. */
  readonly root: Object3D;
  setMotion(motion: Motion): void;
  play(gesture: Gesture): void;
  setMood(mood: Mood): void;
  lookAt(target: Vector3 | null): void;
  setLook(look: SnowfolkLook): void;
  /** 0 is frozen, 1 is a little melted: lower, rounder, wet and dripping, with a puddle. Never less cute. */
  setMelt?(amount: number): void;
}

// ---------------------------------------------------------------- world (claude2)

export type ColliderDesc =
  | { shape: 'box'; position: Vec3; halfSize: Vec3; rotationY?: number }
  | { shape: 'cylinder'; position: Vec3; radius: number; halfHeight: number }
  | { shape: 'mesh'; vertices: Float32Array; indices: Uint32Array };

export interface Spot {
  id: string;
  position: Vec3;
  /** Heading in radians around Y. 0 faces +Z. */
  facing: number;
  district: DistrictId;
}

/**
 * A room Pip can enter. It stands far outside the city (x of 400 and more) with its floor at y = 0, so that it may be
 * roomier than its house. `root` is hidden until Pip is inside; the city is hidden meanwhile.
 */
export interface InteriorBuild {
  readonly id: InteriorId;
  readonly root: Object3D;
  /** The spot in the street outside the door. Pip comes back out here. */
  readonly doorSpot: string;
  /** Where Pip stands after coming in, looking into the room. The way out is behind them. */
  readonly entry: Vec3;
  readonly entryFacing: number;
  /** The middle of the threshold on the inside, for the prompt that leads out. */
  readonly exit: Vec3;
  /** The open fire. Pip melts faster the closer they are. */
  readonly fire: Vec3;
  /** Where the host stands, and the way they face. */
  readonly host: { readonly npc: string; readonly position: Vec3; readonly facing: number };
  /** Inner size on the floor. */
  readonly bounds: { readonly min: readonly [x: number, z: number]; readonly max: readonly [x: number, z: number] };
  readonly height: number;
  readonly colliders: readonly ColliderDesc[];
  /** Always on. Registered with the light director by the world. */
  readonly lamps: readonly LampDesc[];
  readonly views: ReadonlyMap<string, { position: Vec3; target: Vec3; fov?: number }>;
  update(dt: number, time: number): void;
}

/** A house door that really opens, with a short lit hallway behind it, so that people can walk in and out of sight. */
export interface Door {
  /** The middle of the threshold, on the floor. */
  readonly position: Vec3;
  /** The way somebody faces who comes out. */
  readonly facing: number;
  /** Clear width of the opening. */
  readonly width: number;
  /** How far the way in goes straight on behind the threshold, before it turns to `inside`. */
  readonly depth: number;
  /** Round the corner of the hallway, where nobody in the street can see. */
  readonly inside: Vec3;
  /** Fills the way in while the door is shut. It is one of the world's colliders and has to be taken away for Pip. */
  readonly leaf: ColliderDesc;
  /** 0 is closed, 1 is wide open. Moves the leaf at once, so the caller eases it. Allocates nothing. */
  setOpen(amount: number): void;
}

/** Something that carries Pip, such as the carousel. */
export interface Ride {
  /** Where Pip gets on and off. */
  readonly entry: Vec3;
  /** Writes the seat Pip gets, in world space, into the two targets. Allocates nothing. */
  seat(position: Vector3, rotation: Quaternion): void;
}

export interface WorldBuild {
  /** Everything outdoors. Rooms are not in it. */
  readonly root: Object3D;
  readonly colliders: readonly ColliderDesc[];
  /** Named places for NPCs, collectibles, quest items and the player start. */
  readonly spots: ReadonlyMap<string, Spot>;
  /** Walkable routes for NPCs, as point lists. */
  readonly paths: ReadonlyMap<string, readonly Vec3[]>;
  /** Named camera views for screenshots and the menu. */
  readonly views: ReadonlyMap<string, { position: Vec3; target: Vec3; fov?: number }>;
  groundHeight(x: number, z: number): number;
  groundKind(x: number, z: number): 'snow' | 'cobble' | 'wood' | 'ice';
  districtAt(x: number, z: number): DistrictId;
  readonly interiors: ReadonlyMap<InteriorId, InteriorBuild>;
  /** Doors that open, by the name of the spot outside them, such as `row-door-bakery`. */
  readonly doors?: ReadonlyMap<string, Door>;
  readonly rides?: ReadonlyMap<string, Ride>;
  update(dt: number, time: number): void;
}

// ---------------------------------------------------------------- physics and player (codex2)

export interface PhysicsWorld extends System {
  addColliders(colliders: readonly ColliderDesc[]): () => void;
  /** Calls back when the player enters or leaves the sphere. Returns a remover. */
  addTrigger(position: Vec3, radius: number, onChange: (inside: boolean) => void): () => void;
  /** First hit against the static world, or null. */
  raycast(from: Vector3, direction: Vector3, maxDistance: number): { point: Vector3; normal: Vector3; distance: number } | null;
}

export interface Player extends System {
  readonly position: Vector3;
  readonly heading: number;
  readonly motion: Motion;
  teleport(position: Vec3, heading?: number): void;
  /** Disabled during dialogue, menus and cinematics. */
  setEnabled(enabled: boolean): void;
}

export interface Interactable {
  id: string;
  position: Vector3;
  radius: number;
  prompt: string;
  enabled(): boolean;
}

/** Implemented in core. Shows the prompt and emits 'interact' when the player presses E. */
export interface Interactions extends System {
  add(item: Interactable): () => void;
}

// ---------------------------------------------------------------- story and state (claude3)

export type QuestId = 'parcels' | 'market' | 'snowballs' | 'ice' | 'star';
export type ActivityId = 'lightPuzzle' | 'snowballRange' | 'iceTrail' | 'beacons';

export interface QuestProgress {
  status: 'locked' | 'available' | 'active' | 'done';
  step: number;
  /** Step-specific flags, such as which parcels were returned. */
  flags: Record<string, boolean>;
}

export interface Settings {
  quality: QualityLevel;
  mouseSensitivity: number;
  invertY: boolean;
  reducedMotion: boolean;
  /** Older callers may omit audio settings. The settings store fills in the defaults. */
  volume?: number;
  muted?: boolean;
  /** Volume of the music box in the background, within `volume`. */
  music?: number;
}

/** Everything that is saved. Plain JSON. Raise `version` and migrate when its shape changes. */
export interface SaveData {
  version: 1;
  quests: Record<QuestId, QuestProgress>;
  presents: string[];
  candy: string[];
  unlocked: string[];
  look: SnowfolkLook;
  finished: boolean;
  position: Vec3;
}

export type Phase = 'loading' | 'menu' | 'playing' | 'paused' | 'cinematic';

/** What the interface may ask of the running game. Implemented by core. */
export interface GameHandle {
  readonly events: EventBus;
  /** Starts from the save when `fresh` is false and one exists. */
  start(fresh: boolean): void;
  pause(): void;
  resume(): void;
  quitToMenu(): void;
  applySettings(settings: Settings): void;
}

// ---------------------------------------------------------------- module factories, called by core

/** Draws the frame. Owns sky, fog, moon, post-processing, snowfall and footprints. */
export interface RenderView extends System {
  /** Hands the driver what the first picture needs, while the scene's shaders still compile in the background. */
  prepare?(): void;
  render(dt: number): void;
  resize(width: number, height: number, pixelRatio: number): void;
  setQuality(quality: QualityLevel): void;
  /** Indoors there is no sky, fog, moon, snowfall or footprint, and the light is warm. Null is outdoors. */
  setInterior?(room: InteriorBuild | null): void;
}

export interface CameraRig extends System {
  /** When disabled the rig leaves the camera alone (menu, cinematics, named views). */
  setEnabled(enabled: boolean): void;
  /** Places the camera behind the player at once, without smoothing. */
  snap(): void;
  applySettings(settings: Settings): void;
}

export interface WorldInput {
  materials: MaterialLibrary;
  lights: LightDirector;
  quality: QualityLevel;
  random(stream: string): () => number;
}

// ---------------------------------------------------------------- testing

export interface FrameStats {
  gpu: string;
  fps: number;
  frameMsP95: number;
  drawCalls: number;
  triangles: number;
}

/** Available as `window.__frost` in development and test builds. */
export interface DebugApi {
  readonly ready: Promise<void>;
  views(): string[];
  showView(name: string): void;
  /** Override the camera until showView or teleport is called. */
  setCamera(position: Vec3, target: Vec3, fov?: number): void;
  teleport(position: Vec3, heading?: number): void;
  playerPosition(): Vec3;
  playerMotion(): Motion;
  /** Quality last applied through the game handle. */
  quality(): QualityLevel;
  setQuality(quality: QualityLevel): void;
  setRestoration(district: DistrictId, value: number): void;
  freeze(time: number | null): void;
  save(): SaveData;
  load(data: SaveData): void;
  measure(seconds: number): Promise<FrameStats>;
}

// ---------------------------------------------------------------- the ending

/** What the ending looks like: the star itself, its flight and the lights over the city. The staging in `src/finale` runs it. */
export interface FinaleShow {
  readonly root: Object3D;
  /** The star leaves `from`, flies to the top of the Great Tree and wakes. Takes `seconds` until it sits there. */
  begin(from: Vec3, seconds: number): void;
  /** The star is on the tree and glows, for a save that has finished the story. Also ends a flight at once. */
  settle(): void;
  /** No star on the tree, for a new game or an earlier save. */
  clear(): void;
  update(dt: number, time: number): void;
  dispose(): void;
}
