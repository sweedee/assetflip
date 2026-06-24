import * as THREE from 'three';
import { Physics, RAPIER } from '../core/Physics';
import { RotationTracker, isUpright } from './Trackers';

export type FlipperState = 'ready' | 'airborne' | 'settled';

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
}

/** The single active flippable object: owns its body/mesh and the launch -> airborne -> settled state machine. */
export class Flipper {
  readonly mesh: THREE.Mesh;
  readonly body: RAPIER.RigidBody;
  readonly collider: RAPIER.Collider;

  state: FlipperState = 'ready';
  private readonly tracker = new RotationTracker();
  private restStepCount = 0;
  private airTime = 0;
  private spawnPoint: THREE.Vector3;
  private opts: FlipperOptions;

  onLanded: ((result: LandingResult) => void) | null = null;

  constructor(physics: Physics, scene: THREE.Scene, opts: FlipperOptions) {
    this.opts = opts;
    this.spawnPoint = opts.spawnPoint.clone();

    this.mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 1.0, 0.25),
      new THREE.MeshStandardMaterial({ color: 0xc084fc }),
    );
    this.mesh.castShadow = true;
    scene.add(this.mesh);

    this.body = physics.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(
        this.spawnPoint.x,
        this.spawnPoint.y,
        this.spawnPoint.z,
      ),
    );
    this.collider = physics.world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.2, 0.5, 0.125).setRestitution(0.2).setFriction(0.8),
      this.body,
    );
  }

  launch(linvel: THREE.Vector3, angvel: THREE.Vector3): void {
    if (this.state !== 'ready') return;
    this.body.setLinvel(linvel, true);
    this.body.setAngvel(angvel, true);
    this.tracker.reset();
    this.airTime = 0;
    this.restStepCount = 0;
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

  private settle(): void {
    const result: LandingResult = {
      rotations: this.tracker.rotations,
      upright: isUpright(this.body.rotation()),
    };
    this.state = 'settled';
    this.onLanded?.(result);
  }

  /** Return to the ready state at the spawn point for the next flip. */
  reset(): void {
    this.body.setTranslation(this.spawnPoint, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    this.state = 'ready';
  }
}
