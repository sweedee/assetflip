import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { Physics } from './Physics';

/**
 * Drives the game loop: steps physics at a fixed timestep, then syncs every
 * registered Rapier rigid body's transform onto its three.js mesh.
 *
 * This registry is the single link between the physics world and the
 * render world — gameplay code reads rigid body state directly from Rapier,
 * never from the mesh.
 */
export class Loop {
  private readonly physics: Physics;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.Camera;

  private readonly bodies: Map<RAPIER.RigidBody, THREE.Object3D> = new Map();

  private accumulator = 0;
  private lastTime = 0;
  private running = false;

  /** Called once per render frame, after physics has been stepped/synced for this frame. */
  onTick: ((dt: number) => void) | null = null;

  /** Called after every fixed physics sub-step (with dt = Physics.STEP), before mesh sync. */
  onFixedStep: ((dt: number) => void) | null = null;

  constructor(physics: Physics, renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    this.physics = physics;
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
  }

  /** Link a rigid body to a mesh so its transform gets synced every frame. */
  register(body: RAPIER.RigidBody, object: THREE.Object3D): void {
    this.bodies.set(body, object);
  }

  unregister(body: RAPIER.RigidBody): void {
    this.bodies.delete(body);
  }

  start(): void {
    this.running = true;
    this.lastTime = performance.now();
    requestAnimationFrame(this.frame);
  }

  stop(): void {
    this.running = false;
  }

  private frame = (now: number): void => {
    if (!this.running) return;

    const dt = Math.min((now - this.lastTime) / 1000, 0.1); // clamp to avoid spiral-of-death on tab-switch
    this.lastTime = now;
    this.accumulator += dt;

    while (this.accumulator >= Physics.STEP) {
      this.physics.step();
      this.onFixedStep?.(Physics.STEP);
      this.accumulator -= Physics.STEP;
    }

    this.syncMeshes();
    this.onTick?.(dt);
    this.renderer.render(this.scene, this.camera);

    requestAnimationFrame(this.frame);
  };

  private syncMeshes(): void {
    for (const [body, object] of this.bodies) {
      const t = body.translation();
      const r = body.rotation();
      object.position.set(t.x, t.y, t.z);
      object.quaternion.set(r.x, r.y, r.z, r.w);
    }
  }
}
