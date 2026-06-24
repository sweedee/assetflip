import RAPIER from '@dimforge/rapier3d-compat';

/**
 * Thin wrapper around a Rapier physics world.
 *
 * Rapier ships as WASM, so it needs an async init step before any RAPIER.*
 * class can be constructed. Call `Physics.create()` once at startup and
 * await it before building the rest of the scene.
 */
export class Physics {
  readonly world: RAPIER.World;

  /** Fixed timestep (seconds). Rapier defaults to 1/60 as well, set explicitly for clarity. */
  static readonly STEP = 1 / 60;

  private constructor(world: RAPIER.World) {
    this.world = world;
    this.world.timestep = Physics.STEP;
  }

  static async create(gravity = { x: 0, y: -9.81, z: 0 }): Promise<Physics> {
    await RAPIER.init();
    const world = new RAPIER.World(gravity);
    return new Physics(world);
  }

  step(): void {
    this.world.step();
  }
}

export { RAPIER };
