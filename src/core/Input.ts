export class InputState {
  readonly keys = new Set<string>();
  readonly mouse = { dx: 0, dy: 0, left: false, right: false };
  readonly wheel = { delta: 0 };
  readonly justPressed = new Set<string>();
  private canvas: HTMLCanvasElement | null = null;
  private enabled = true;
  private disposed = false;
  private aimedWeapon?:string;

  get aiming(){return this.mouse.right || this.aimedWeapon!==undefined;}

  // Resolve before movement so a tap can interrupt sprint on the same tick.
  updateAim(weapon:string|undefined){
    if(this.aimedWeapon!==weapon||this.pressed('ShiftLeft')||this.pressed('KeyH'))this.aimedWeapon=undefined;
    if(this.pressed('KeyZ')&&weapon)this.aimedWeapon=this.aimedWeapon?undefined:weapon;
  }

  constructor() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('wheel', this.onWheel, { passive: true });
  }

  attachCanvas(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    canvas.addEventListener('mousedown', this.onMouseDown);
    canvas.addEventListener('contextmenu', this.onContextMenu);
  }

  setEnabled(v: boolean): void {
    this.enabled = v;
    if (!v) {
      this.aimedWeapon=undefined;
      this.keys.clear();
      this.mouse.left = false;
      this.mouse.right = false;
      this.endFrame();
    }
  }

  isDown(code: string): boolean {
    return this.enabled && this.keys.has(code);
  }

  pressed(code: string): boolean {
    return this.justPressed.has(code);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (!this.enabled || (e.target as HTMLElement | null)?.tagName==='INPUT') return;
    if(e.code==='KeyZ' && (e.metaKey||e.ctrlKey))return;
    if (['KeyZ', 'Space', 'KeyR', 'KeyF', 'KeyV', 'KeyG', 'KeyC', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9'].includes(e.code)) {
      e.preventDefault();
    }
    if (!e.repeat) this.justPressed.add(e.code);
    this.keys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onBlur = (): void => {
    this.aimedWeapon=undefined;
    this.endFrame();
    this.keys.clear();
    this.mouse.left = false;
    this.mouse.right = false;
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (!this.enabled) return;
    this.mouse.dx += e.movementX;
    this.mouse.dy += e.movementY;
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (!this.enabled) return;
    if (e.button === 0) this.mouse.left = true;
    if (e.button === 2) {
      this.aimedWeapon=undefined;
      this.mouse.right=true;
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) this.mouse.left = false;
    if (e.button === 2) this.mouse.right = false;
  };

  private onContextMenu = (e: Event): void => {
    e.preventDefault();
  };

  private onWheel = (e: WheelEvent): void => {
    if (!this.enabled) return;
    this.wheel.delta += e.deltaY;
  };

  /** Call once per fixed step after all systems have consumed input. */
  endFrame(): void {
    this.mouse.dx = 0;
    this.mouse.dy = 0;
    this.wheel.delta = 0;
    this.justPressed.clear();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('wheel', this.onWheel);
    if (this.canvas) {
      this.canvas.removeEventListener('mousedown', this.onMouseDown);
      this.canvas.removeEventListener('contextmenu', this.onContextMenu);
    }
  }
}