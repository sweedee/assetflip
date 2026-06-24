import * as THREE from 'three';
import { Physics, RAPIER } from '../core/Physics';
import { RotationTracker, isUpright } from './Trackers';
import { buildAsset, type ShapeId, type AssetBuild } from '../assets/AssetFactory';
import type { MaterialId } from '../assets/materials';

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

/** The single active flippable object: owns its body/mesh and the launch -> airborne -> settled/shattered state machine. */
export class Flipper {
  mesh: THREE.Mesh;
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  asset: AssetBuild;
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
  private shapeId: ShapeId;
  private materialId: MaterialId;
  private restStepCount = 0;
  private airTime = 0;

  constructor(physics: Physics, scene: THREE.Scene, opts: FlipperOptions, shapeId: ShapeId, materialId: MaterialId) {
    this.physics = physics;
    this.scene = scene;
    this.opts = opts;
    this.spawnPoint = opts.spawnPoint.clone();
    this.shapeId = shapeId;
    this.materialId = materialId;

    const built = this.build();
    this.asset = built.asset;
    this.mesh = built.mesh;
    this.body = built.body;
    this.collider = built.collider;
  }

  private build(): { asset: AssetBuild; mesh: THREE.Mesh; body: RAPIER.RigidBody; collider: RAPIER.Collider } {
    const asset = buildAsset(this.shapeId, this.materialId);
    const mesh = new THREE.Mesh(asset.geometry, new THREE.MeshStandardMaterial({ color: asset.material.color }));
    mesh.castShadow = true;
    this.scene.add(mesh);

    const body = this.physics.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(this.spawnPoint.x, this.spawnPoint.y, this.spawnPoint.z),
    );
    const events = asset.material.shatters || asset.material.dents
      ? RAPIER.ActiveEvents.COLLISION_EVENTS | RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS
      : RAPIER.ActiveEvents.COLLISION_EVENTS;
    const colliderDesc = asset.colliderDesc.setActiveEvents(events).setContactForceEventThreshold(CONTACT_FORCE_THRESHOLD);
    const collider = this.physics.world.createCollider(colliderDesc, body);

    return { asset, mesh, body, collider };
  }

  private teardown(): void {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.physics.world.removeRigidBody(this.body);
  }

  private rebuild(): void {
    this.teardown();
    const built = this.build();
    this.asset = built.asset;
    this.mesh = built.mesh;
    this.body = built.body;
    this.collider = built.collider;
    this.state = 'ready';
  }

  /** Swap shape/material — only while resting between flips. Destroys and recreates the body/mesh. */
  setAsset(shapeId: ShapeId, materialId: MaterialId): void {
    if (this.state === 'airborne') return;
    this.shapeId = shapeId;
    this.materialId = materialId;
    this.rebuild();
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
    if (this.state !== 'airborne' || !this.asset.material.burns || this.burnedThisFlight) return false;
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

  /** Return to the ready state at the spawn point with a fresh asset for the next flip. */
  reset(): void {
    this.rebuild();
  }
}
