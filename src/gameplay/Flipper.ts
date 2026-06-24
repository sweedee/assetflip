import * as THREE from 'three';
import { Physics, RAPIER } from '../core/Physics';
import { RotationTracker, isUpright } from './Trackers';
import type { ShapeId } from '../assets/AssetFactory';
import type { MaterialId } from '../assets/materials';
import { buildCompound, singlePart, type FusionPart, type BlendedMaterial } from '../fusion/CompoundAsset';

export type FlipperState = 'ready' | 'airborne' | 'settled' | 'shattered';

export interface FlipperOptions {
  spawnPoint: THREE.Vector3;
  restLinThreshold: number;
  restAngThreshold: number;
  restSteps: number; // consecutive fixed steps under threshold before considering settled
  minAirTimeBeforeRest: number; // seconds, avoid an instant false-rest right after launch
}

export interface LandingResult {
  rotations: number;
  upright: boolean;
  bounces: number;
  hoopCount: number;
  coinCount: number;
  burned: boolean;
  shattered: boolean;
}

const CONTACT_FORCE_THRESHOLD = 3;

/**
 * The single active flippable object. Owns one rigid body which may carry several
 * colliders (a fused/compound build) and the launch -> airborne -> settled/shattered
 * state machine. A plain single asset is just a one-part compound.
 */
export class Flipper {
  object: THREE.Object3D;
  body: RAPIER.RigidBody;
  colliders: RAPIER.Collider[];
  blended: BlendedMaterial;
  state: FlipperState = 'ready';

  // per-flight trick tallies, reset on each launch
  bounceCount = 0;
  hoopHandlesScored = new Set<number>();
  coinHandlesScored = new Set<number>();
  burnedThisFlight = false;

  onLanded: ((result: LandingResult) => void) | null = null;
  onShattered: ((result: LandingResult) => void) | null = null;

  private readonly physics: Physics;
  private readonly scene: THREE.Scene;
  private readonly opts: FlipperOptions;
  private readonly spawnPoint: THREE.Vector3;
  private readonly tracker = new RotationTracker();
  private parts: FusionPart[];
  private colliderHandles = new Set<number>();
  private restStepCount = 0;
  private airTime = 0;

  constructor(physics: Physics, scene: THREE.Scene, opts: FlipperOptions, parts: FusionPart[]) {
    this.physics = physics;
    this.scene = scene;
    this.opts = opts;
    this.spawnPoint = opts.spawnPoint.clone();
    this.parts = parts;

    const built = this.build();
    this.blended = built.blended;
    this.object = built.object;
    this.body = built.body;
    this.colliders = built.colliders;
  }

  private build(): { blended: BlendedMaterial; object: THREE.Object3D; body: RAPIER.RigidBody; colliders: RAPIER.Collider[] } {
    const compound = buildCompound(this.parts);
    this.scene.add(compound.object);

    const body = this.physics.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(this.spawnPoint.x, this.spawnPoint.y, this.spawnPoint.z),
    );
    const events = compound.blended.shatters || compound.blended.dents
      ? RAPIER.ActiveEvents.COLLISION_EVENTS | RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS
      : RAPIER.ActiveEvents.COLLISION_EVENTS;

    this.colliderHandles = new Set<number>();
    const colliders = compound.colliderDescs.map((desc) => {
      const collider = this.physics.world.createCollider(
        desc.setActiveEvents(events).setContactForceEventThreshold(CONTACT_FORCE_THRESHOLD),
        body,
      );
      this.colliderHandles.add(collider.handle);
      return collider;
    });

    return { blended: compound.blended, object: compound.object, body, colliders };
  }

  private teardown(): void {
    this.scene.remove(this.object);
    this.object.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    });
    this.physics.world.removeRigidBody(this.body); // also removes its colliders
  }

  private rebuild(): void {
    this.teardown();
    const built = this.build();
    this.blended = built.blended;
    this.object = built.object;
    this.body = built.body;
    this.colliders = built.colliders;
    this.state = 'ready';
  }

  /** True if the given collider handle belongs to this flipper (any of its parts). */
  ownsCollider(handle: number): boolean {
    return this.colliderHandles.has(handle);
  }

  /** Swap to a (possibly fused) build — only while resting between flips. Recreates the body/mesh. */
  setParts(parts: FusionPart[]): void {
    if (this.state === 'airborne') return;
    this.parts = parts;
    this.rebuild();
  }

  /** Convenience for the play-mode shape/material pickers: a single-part build. */
  setAsset(shapeId: ShapeId, materialId: MaterialId): void {
    this.setParts(singlePart(shapeId, materialId));
  }

  launch(linvel: THREE.Vector3, angvel: THREE.Vector3): void {
    if (this.state !== 'ready') return;
    this.body.setLinvel(linvel, true);
    this.body.setAngvel(angvel, true);
    this.tracker.reset();
    this.airTime = 0;
    this.restStepCount = 0;
    this.bounceCount = 0;
    this.hoopHandlesScored.clear();
    this.coinHandlesScored.clear();
    this.burnedThisFlight = false;
    this.state = 'airborne';
  }

  /** Call every fixed physics step (dt = Physics.STEP) while airborne to track rotation and detect settling. */
  update(dt: number): void {
    if (this.state !== 'airborne') return;

    this.airTime += dt;
    const angvel = this.body.angvel();
    this.tracker.update(angvel, dt);

    if (this.airTime < this.opts.minAirTimeBeforeRest) return;

    const linvel = this.body.linvel();
    const linSpeed = Math.hypot(linvel.x, linvel.y, linvel.z);
    const angSpeed = Math.hypot(angvel.x, angvel.y, angvel.z);

    if (linSpeed < this.opts.restLinThreshold && angSpeed < this.opts.restAngThreshold) {
      this.restStepCount++;
    } else {
      this.restStepCount = 0;
    }

    if (this.restStepCount >= this.opts.restSteps) {
      this.settle();
    }
  }

  /** A ground/ramp contact started while airborne. Counted as a "bounce" unless it's the touch that leads to rest. */
  registerGroundTouch(): void {
    if (this.state === 'airborne') this.bounceCount++;
  }

  registerHoopTouch(handle: number): boolean {
    if (this.state !== 'airborne' || this.hoopHandlesScored.has(handle)) return false;
    this.hoopHandlesScored.add(handle);
    return true;
  }

  registerCoinTouch(handle: number): boolean {
    if (this.state !== 'airborne' || this.coinHandlesScored.has(handle)) return false;
    this.coinHandlesScored.add(handle);
    return true;
  }

  registerFireTouch(): boolean {
    if (this.state !== 'airborne' || !this.blended.burns || this.burnedThisFlight) return false;
    this.burnedThisFlight = true;
    return true;
  }

  /** Forcibly ends the flight: triggered by a hard contact-force impact on a material that shatters. */
  shatter(): void {
    if (this.state !== 'airborne') return;
    const result = this.buildResult(true);
    this.state = 'shattered';
    this.onShattered?.(result);
  }

  private settle(): void {
    const result = this.buildResult(false);
    this.state = 'settled';
    this.onLanded?.(result);
  }

  private buildResult(shattered: boolean): LandingResult {
    return {
      rotations: this.tracker.rotations,
      upright: shattered ? false : isUpright(this.body.rotation()),
      // the touch that causes the final rest isn't itself a "bounce"
      bounces: Math.max(this.bounceCount - (shattered ? 0 : 1), 0),
      hoopCount: this.hoopHandlesScored.size,
      coinCount: this.coinHandlesScored.size,
      burned: this.burnedThisFlight,
      shattered,
    };
  }

  /** Return to the ready state at the spawn point with a fresh build for the next flip. */
  reset(): void {
    this.rebuild();
  }
}
