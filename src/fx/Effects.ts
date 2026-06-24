import * as THREE from 'three';

interface Shard {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  angularVelocity: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface Particle {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface DentTween {
  mesh: THREE.Object3D;
  baseScale: THREE.Vector3;
  axis: THREE.Vector3;
  strength: number;
  t: number;
  duration: number;
}

const shardGeometry = new THREE.BoxGeometry(0.08, 0.08, 0.08);
const particleGeometry = new THREE.SphereGeometry(0.05, 6, 6);

/**
 * Faked material FX driven by contact-force events: glass shatters into
 * scattering shards, wood scorches with rising embers, metal dents with a
 * quick squash-and-recover. Self-contained — call update(dt) every frame.
 */
export class Effects {
  private readonly scene: THREE.Scene;
  private readonly shards: Shard[] = [];
  private readonly particles: Particle[] = [];
  private readonly dents: DentTween[] = [];

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  shatter(position: THREE.Vector3, color: number, count = 14): void {
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(shardGeometry, new THREE.MeshStandardMaterial({ color, transparent: true }));
      mesh.position.copy(position);
      this.scene.add(mesh);

      const dir = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 1.4, Math.random() * 2 - 1).normalize();
      this.shards.push({
        mesh,
        velocity: dir.multiplyScalar(2 + Math.random() * 3),
        angularVelocity: new THREE.Vector3(
          (Math.random() - 0.5) * 12,
          (Math.random() - 0.5) * 12,
          (Math.random() - 0.5) * 12,
        ),
        life: 0,
        maxLife: 0.8 + Math.random() * 0.4,
      });
    }
  }

  burn(position: THREE.Vector3, count = 8): void {
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(
        particleGeometry,
        new THREE.MeshBasicMaterial({ color: 0xff8a3d, transparent: true }),
      );
      mesh.position.copy(position).add(new THREE.Vector3((Math.random() - 0.5) * 0.3, 0, (Math.random() - 0.5) * 0.3));
      this.scene.add(mesh);

      this.particles.push({
        mesh,
        velocity: new THREE.Vector3((Math.random() - 0.5) * 0.5, 1 + Math.random(), (Math.random() - 0.5) * 0.5),
        life: 0,
        maxLife: 0.6 + Math.random() * 0.5,
      });
    }
  }

  /** Quick squash along the impact axis, then spring back — a cheap stand-in for metal denting. */
  dent(mesh: THREE.Object3D, impactDirWorld: THREE.Vector3, strength: number): void {
    this.dents.push({
      mesh,
      baseScale: mesh.scale.clone(),
      axis: impactDirWorld.clone().normalize(),
      strength: THREE.MathUtils.clamp(strength, 0, 0.35),
      t: 0,
      duration: 0.35,
    });
  }

  update(dt: number): void {
    this.updateShards(dt);
    this.updateParticles(dt);
    this.updateDents(dt);
  }

  private updateShards(dt: number): void {
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i]!;
      s.life += dt;
      s.velocity.y -= 9.81 * dt;
      s.mesh.position.addScaledVector(s.velocity, dt);
      s.mesh.rotation.x += s.angularVelocity.x * dt;
      s.mesh.rotation.y += s.angularVelocity.y * dt;
      s.mesh.rotation.z += s.angularVelocity.z * dt;

      const fade = 1 - s.life / s.maxLife;
      (s.mesh.material as THREE.MeshStandardMaterial).opacity = Math.max(fade, 0);

      if (s.life >= s.maxLife) {
        this.scene.remove(s.mesh);
        s.mesh.geometry.dispose();
        (s.mesh.material as THREE.Material).dispose();
        this.shards.splice(i, 1);
      }
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]!;
      p.life += dt;
      p.mesh.position.addScaledVector(p.velocity, dt);
      p.velocity.y += 0.6 * dt; // embers accelerate upward slightly

      const fade = 1 - p.life / p.maxLife;
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(fade, 0);

      if (p.life >= p.maxLife) {
        this.scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
      }
    }
  }

  private updateDents(dt: number): void {
    for (let i = this.dents.length - 1; i >= 0; i--) {
      const d = this.dents[i]!;
      d.t += dt;
      const progress = Math.min(d.t / d.duration, 1);
      // squash quickly then spring back out (sine envelope)
      const envelope = Math.sin(progress * Math.PI) * d.strength;
      d.mesh.scale.set(
        d.baseScale.x - Math.abs(d.axis.x) * envelope,
        d.baseScale.y - Math.abs(d.axis.y) * envelope,
        d.baseScale.z - Math.abs(d.axis.z) * envelope,
      );

      if (progress >= 1) {
        d.mesh.scale.copy(d.baseScale);
        this.dents.splice(i, 1);
      }
    }
  }
}
