import * as THREE from 'three';

export interface LaunchParams {
  linvel: THREE.Vector3;
  angvel: THREE.Vector3;
  power: number; // 0..1
}

/** Tunable constants for mapping a screen-space drag into a launch. Exposed live via lil-gui. */
export interface SlingshotTuning {
  maxDragPx: number;
  maxLaunchSpeed: number; // vertical toss speed at full power
  maxSidewaysSpeed: number; // horizontal toss speed from horizontal drag
  maxForwardSpeed: number; // toss distance into the scene (away from camera) at full power
  maxSpinX: number; // tumble spin (the "flip" axis) at full power
  maxSpinY: number; // twist/yaw spin from horizontal drag
}

/**
 * Click-drag-release slingshot control. The drag vector (from press point to
 * release point) sets launch power, sideways direction, and spin in one
 * gesture — pulling back and releasing flings the object the opposite way,
 * like a catapult.
 */
export class SlingshotInput {
  private dragging = false;
  private start = new THREE.Vector2();
  private current = new THREE.Vector2();

  onDragUpdate: ((active: boolean, power: number, start: THREE.Vector2, drag: THREE.Vector2) => void) | null = null;
  onRelease: ((params: LaunchParams) => void) | null = null;

  private readonly el: HTMLElement;
  private readonly tuning: SlingshotTuning;

  constructor(el: HTMLElement, tuning: SlingshotTuning) {
    this.el = el;
    this.tuning = tuning;
    el.addEventListener('pointerdown', this.handleDown);
    window.addEventListener('pointermove', this.handleMove);
    window.addEventListener('pointerup', this.handleUp);
  }

  private get dragVector(): THREE.Vector2 {
    return this.current.clone().sub(this.start);
  }

  private get power(): number {
    return Math.min(this.dragVector.length() / this.tuning.maxDragPx, 1);
  }

  private handleDown = (e: PointerEvent): void => {
    this.dragging = true;
    this.start.set(e.clientX, e.clientY);
    this.current.copy(this.start);
    this.onDragUpdate?.(true, 0, this.start, new THREE.Vector2());
  };

  private handleMove = (e: PointerEvent): void => {
    if (!this.dragging) return;
    this.current.set(e.clientX, e.clientY);
    this.onDragUpdate?.(true, this.power, this.start, this.dragVector);
  };

  private handleUp = (): void => {
    if (!this.dragging) return;
    this.dragging = false;
    const drag = this.dragVector;
    const power = this.power;
    this.onDragUpdate?.(false, power, this.start, drag);

    if (power < 0.05) return; // ignore taps/jitter

    const { maxDragPx, maxLaunchSpeed, maxSidewaysSpeed, maxForwardSpeed, maxSpinX, maxSpinY } = this.tuning;
    const sidewaysFrac = THREE.MathUtils.clamp(drag.x / maxDragPx, -1, 1);

    const linvel = new THREE.Vector3(-sidewaysFrac * maxSidewaysSpeed, power * maxLaunchSpeed, -power * maxForwardSpeed);
    const angvel = new THREE.Vector3(-power * maxSpinX, -sidewaysFrac * maxSpinY, 0);

    this.onRelease?.({ linvel, angvel, power });
  };

  dispose(): void {
    this.el.removeEventListener('pointerdown', this.handleDown);
    window.removeEventListener('pointermove', this.handleMove);
    window.removeEventListener('pointerup', this.handleUp);
  }
}
