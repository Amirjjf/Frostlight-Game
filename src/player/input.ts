export interface MovementInput {
  readonly moveX: number;
  readonly moveZ: number;
  readonly running: boolean;
  readonly jumpHeld: boolean;
  takeJump(): boolean;
}

const gameKeys = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight',
  'ShiftLeft', 'ShiftRight', 'Space', 'KeyE', 'KeyJ',
]);
const FREE_AIM_HOLD_MS = 180;

export class CanvasInput implements MovementInput {
  lookX = 0;
  lookY = 0;
  wheel = 0;
  private readonly held = new Set<string>();
  private readonly pressed = new Set<string>();
  private readonly document: Document;
  private readonly window: Window;
  private active = false;
  private locked = false;
  private dragPointer: number | null = null;
  private dragged = false;
  private freeAimReleased = false;
  private pressedAt = 0;
  private lastX = 0;
  private lastY = 0;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly freeAim = false) {
    this.document = canvas.ownerDocument;
    this.window = this.document.defaultView!;
    this.window.addEventListener('keydown', this.keyDown);
    this.window.addEventListener('keyup', this.keyUp);
    this.window.addEventListener('blur', this.clear);
    this.document.addEventListener('pointerlockchange', this.lockChange);
    this.document.addEventListener('mousemove', this.lockedMove);
    canvas.addEventListener('pointerdown', this.dragStart);
    canvas.addEventListener('pointermove', this.dragMove);
    this.window.addEventListener('pointerup', this.dragEnd);
    this.window.addEventListener('pointercancel', this.dragEnd);
    canvas.addEventListener('lostpointercapture', this.dragEnd);
    canvas.addEventListener('click', this.click);
    canvas.addEventListener('wheel', this.scroll, { passive: false });
  }

  get moveX(): number {
    return Number(this.down('KeyD', 'ArrowRight')) - Number(this.down('KeyA', 'ArrowLeft'));
  }

  get moveZ(): number {
    return Number(this.down('KeyW', 'ArrowUp')) - Number(this.down('KeyS', 'ArrowDown'));
  }

  get running(): boolean { return this.down('ShiftLeft', 'ShiftRight'); }
  get jumpHeld(): boolean { return this.held.has('Space'); }
  get enabled(): boolean { return this.active; }
  /** A stationary hold aims outside pointer lock. A short click still captures the mouse. */
  get aimingFreely(): boolean {
    return this.freeAim && this.dragPointer !== null && !this.dragged
      && this.window.performance.now() - this.pressedAt >= FREE_AIM_HOLD_MS;
  }
  takeJump(): boolean { return this.pressed.delete('Space'); }
  takeInteract(): boolean { return this.pressed.delete('KeyE'); }
  takeJournal(): boolean { return this.pressed.delete('KeyJ'); }

  clearLook(): void {
    this.lookX = 0;
    this.lookY = 0;
    this.wheel = 0;
  }

  setEnabled(enabled: boolean): void {
    if (this.active === enabled) return;
    this.active = enabled;
    if (!enabled) {
      this.locked = false;
      this.clear();
      this.releaseLock();
    }
  }

  dispose(): void {
    this.setEnabled(false);
    this.window.removeEventListener('keydown', this.keyDown);
    this.window.removeEventListener('keyup', this.keyUp);
    this.window.removeEventListener('blur', this.clear);
    this.document.removeEventListener('pointerlockchange', this.lockChange);
    this.document.removeEventListener('mousemove', this.lockedMove);
    this.canvas.removeEventListener('pointerdown', this.dragStart);
    this.canvas.removeEventListener('pointermove', this.dragMove);
    this.window.removeEventListener('pointerup', this.dragEnd);
    this.window.removeEventListener('pointercancel', this.dragEnd);
    this.canvas.removeEventListener('lostpointercapture', this.dragEnd);
    this.canvas.removeEventListener('click', this.click);
    this.canvas.removeEventListener('wheel', this.scroll);
  }

  private down(a: string, b: string): boolean {
    return this.held.has(a) || this.held.has(b);
  }

  private readonly keyDown = (event: KeyboardEvent): void => {
    if (!this.enabled || !gameKeys.has(event.code) || event.ctrlKey || event.metaKey || event.altKey) return;
    // Let focused menu controls and editable fields keep their native keys.
    const target = event.target as HTMLElement | null;
    if (target?.closest?.('button, a[href], input, textarea, select, [contenteditable]')) return;
    event.preventDefault();
    if (event.repeat || this.held.has(event.code)) return;
    this.held.add(event.code);
    if (event.code === 'Space' || event.code === 'KeyE' || event.code === 'KeyJ') {
      this.pressed.add(event.code);
    }
  };

  private readonly keyUp = (event: KeyboardEvent): void => {
    this.held.delete(event.code);
  };

  private readonly clear = (): void => {
    this.held.clear();
    this.pressed.clear();
    this.clearLook();
    this.releaseDrag();
    this.dragged = false;
    this.freeAimReleased = false;
  };

  private releaseLock(): void {
    if (this.document.pointerLockElement === this.canvas) this.document.exitPointerLock();
  }

  private readonly lockChange = (): void => {
    const ownsLock = this.document.pointerLockElement === this.canvas;
    if (!this.enabled) {
      if (ownsLock) this.releaseLock();
      return;
    }
    const lostLock = this.locked && !ownsLock;
    this.locked = ownsLock;
    if (ownsLock) this.releaseDrag();
    if (lostLock) this.clear();
  };

  private readonly click = (): void => {
    if (!this.enabled || this.locked || this.dragged || this.freeAimReleased) return;
    try {
      // Older browsers return void. Rejection leaves drag controls available.
      void this.canvas.requestPointerLock?.()?.catch(() => undefined);
    } catch {
      // Pointer lock can also fail synchronously on some browsers.
    }
  };

  private readonly lockedMove = (event: MouseEvent): void => {
    if (!this.enabled || !this.locked) return;
    this.lookX += event.movementX;
    this.lookY += event.movementY;
  };

  private readonly dragStart = (event: PointerEvent): void => {
    if (!this.enabled || this.locked || event.button !== 0 || this.dragPointer !== null) return;
    this.canvas.focus({ preventScroll: true });
    this.dragPointer = event.pointerId;
    this.dragged = false;
    this.freeAimReleased = false;
    this.pressedAt = this.window.performance.now();
    this.lastX = event.clientX;
    this.lastY = event.clientY;
    try {
      this.canvas.setPointerCapture(event.pointerId);
    } catch (error) {
      // Chrome can retire this pointer as it grants pointer lock. Keep the aim
      // state for the throw listener and let the window handle pointerup.
      if (!(error instanceof DOMException) || (error.name !== 'InvalidStateError' && error.name !== 'NotFoundError')) throw error;
    }
  };

  private readonly dragMove = (event: PointerEvent): void => {
    if (!this.enabled || this.locked || this.dragPointer !== event.pointerId) return;
    const dx = event.clientX - this.lastX;
    const dy = event.clientY - this.lastY;
    this.lastX = event.clientX;
    this.lastY = event.clientY;
    this.dragged ||= dx !== 0 || dy !== 0;
    this.lookX += dx;
    this.lookY += dy;
  };

  private releaseDrag(): void {
    const pointer = this.dragPointer;
    this.dragPointer = null;
    if (pointer !== null && this.canvas.hasPointerCapture(pointer)) this.canvas.releasePointerCapture(pointer);
  }

  private readonly dragEnd = (event: PointerEvent): void => {
    if (this.dragPointer !== event.pointerId) return;
    this.freeAimReleased = event.type === 'pointerup' && this.aimingFreely;
    this.releaseDrag();
  };

  private readonly scroll = (event: WheelEvent): void => {
    if (!this.enabled) return;
    event.preventDefault();
    const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? this.canvas.clientHeight : 1;
    this.wheel += event.deltaY * scale;
  };
}
