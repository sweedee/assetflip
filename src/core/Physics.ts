import RAPIER from '@dimforge/rapier3d-compat';

export interface ContactForceEvent {
  collider1: RAPIER.Collider;
  collider2: RAPIER.Collider;
  maxForceMagnitude: number;
}

/**
 * Thin wrapper around a Rapier physics world.
 *
 * Rapier ships as WASM, so it needs an async init step before any RAPIER.*
 * class can be constructed. Call `Physics.create()` once at startup and
 * await it before building the rest of the scene.
 */
export class Physics {
  readonly world: RAPIER.World;
  private readonly eventQueue: RAPIER.EventQueue;

  /** Fixed timestep (seconds). Rapier defaults to 1/60 as well, set explicitly for clarity. */
  static readonly STEP = 1 / 60;

  private constructor(world: RAPIER.World) {
    this.world = world;
    this.world.timestep = Physics.STEP;
    this.eventQueue = new RAPIER.EventQueue(true);
  }

  static async create(gravity = { x: 0, y: -9.81, z: 0 }): Promise<Physics> {
    await RAPIER.init();
    const world = new RAPIER.World(gravity);
    return new Physics(world);
  }

  step(): void {
    this.world.step(this.eventQueue);
  }

  /** Drain sensor/collider start-touch and stop-touch events recorded by the last step. */
  drainCollisionEvents(onEvent: (handle1: number, handle2: number, started: boolean) => void): void {
    this.eventQueue.drainCollisionEvents(onEvent);
  }

  /** Drain hard-impact events (colliders need ActiveEvents.CONTACT_FORCE_EVENTS + a force threshold). */
  drainContactForceEvents(onEvent: (event: ContactForceEvent) => void): void {
    this.eventQueue.drainContactForceEvents((rawEvent) => {
      const collider1 = this.world.getCollider(rawEvent.collider1());
      const collider2 = this.world.getCollider(rawEvent.collider2());
      onEvent({ collider1, collider2, maxForceMagnitude: rawEvent.maxForceMagnitude() });
    });
  }
}

export { RAPIER };
