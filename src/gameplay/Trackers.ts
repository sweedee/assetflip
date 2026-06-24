/** Integrates angular speed over time to approximate total rotation during a flip. */
export class RotationTracker {
  private totalRadians = 0;

  reset(): void {
    this.totalRadians = 0;
  }

  update(angvel: { x: number; y: number; z: number }, dt: number): void {
    const speed = Math.hypot(angvel.x, angvel.y, angvel.z);
    this.totalRadians += speed * dt;
  }

  get rotations(): number {
    return this.totalRadians / (2 * Math.PI);
  }
}

/** True if the body's local up axis is pointing close to world-up — a "stuck" landing. */
export function isUpright(rotation: { x: number; y: number; z: number; w: number }, threshold = 0.85): boolean {
  const { x, z } = rotation;
  const worldUpY = 1 - 2 * (x * x + z * z); // Y component of the rotated (0,1,0) axis
  return worldUpY > threshold;
}
