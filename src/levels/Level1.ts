import * as THREE from 'three';
import { Physics, RAPIER } from '../core/Physics';

export type ObstacleKind = 'ground' | 'ramp' | 'hoop' | 'coin' | 'firepit';

export interface Obstacle {
  kind: ObstacleKind;
  collider: RAPIER.Collider;
  mesh: THREE.Object3D;
  /** Coins disable on pickup and re-enable after this many seconds; tracked by main.ts. */
  respawnCooldown?: number;
}

export interface Level {
  obstacles: Obstacle[];
  /** Collider handle -> obstacle, for O(1) lookup when draining collision/contact events. */
  byHandle: Map<number, Obstacle>;
}

const COIN_RADIUS = 0.18;

/** A single obstacle-laden flip arena: a ramp, a hoop to fly through, a few coins, and a firepit that punishes wood. */
export function buildLevel1(physics: Physics, scene: THREE.Scene): Level {
  const obstacles: Obstacle[] = [];
  const byHandle = new Map<number, Obstacle>();

  const add = (o: Obstacle) => {
    obstacles.push(o);
    byHandle.set(o.collider.handle, o);
  };

  // ground
  const groundMesh = new THREE.Mesh(
    new THREE.BoxGeometry(20, 0.5, 20),
    new THREE.MeshStandardMaterial({ color: 0x3a3f4b }),
  );
  groundMesh.position.y = -0.25;
  groundMesh.receiveShadow = true;
  scene.add(groundMesh);

  const groundBody = physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.25, 0));
  const groundCollider = physics.world.createCollider(
    RAPIER.ColliderDesc.cuboid(10, 0.25, 10).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
    groundBody,
  );
  add({ kind: 'ground', collider: groundCollider, mesh: groundMesh });

  // ramp: a tilted static box off to one side, for sideways-toss variety
  const rampMesh = new THREE.Mesh(
    new THREE.BoxGeometry(2, 0.2, 1.5),
    new THREE.MeshStandardMaterial({ color: 0x4b5563 }),
  );
  rampMesh.position.set(2.2, 0.35, -1);
  rampMesh.rotation.z = -0.35;
  rampMesh.receiveShadow = true;
  rampMesh.castShadow = true;
  scene.add(rampMesh);

  const rampBody = physics.world.createRigidBody(
    RAPIER.RigidBodyDesc.fixed()
      .setTranslation(rampMesh.position.x, rampMesh.position.y, rampMesh.position.z)
      .setRotation(new THREE.Quaternion().setFromEuler(rampMesh.rotation)),
  );
  const rampCollider = physics.world.createCollider(
    RAPIER.ColliderDesc.cuboid(1, 0.1, 0.75).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
    rampBody,
  );
  add({ kind: 'ramp', collider: rampCollider, mesh: rampMesh });

  // hoop: a torus sensor hovering above the flip spot
  const hoopMesh = new THREE.Mesh(
    new THREE.TorusGeometry(0.55, 0.06, 12, 24),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0x553c00 }),
  );
  hoopMesh.position.set(0, 2.4, -1.5);
  hoopMesh.rotation.x = Math.PI / 2;
  scene.add(hoopMesh);

  const hoopBody = physics.world.createRigidBody(
    RAPIER.RigidBodyDesc.fixed().setTranslation(hoopMesh.position.x, hoopMesh.position.y, hoopMesh.position.z),
  );
  const hoopCollider = physics.world.createCollider(
    RAPIER.ColliderDesc.cylinder(0.05, 0.45).setSensor(true).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
    hoopBody,
  );
  add({ kind: 'hoop', collider: hoopCollider, mesh: hoopMesh });

  // coins: small sensor spheres scattered around the landing area
  const coinPositions = [
    new THREE.Vector3(-1.2, 0.3, 0.5),
    new THREE.Vector3(1.0, 0.3, 1.0),
    new THREE.Vector3(0, 1.6, -1.5), // through the hoop
  ];
  for (const pos of coinPositions) {
    const coinMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(COIN_RADIUS, COIN_RADIUS, 0.04, 16),
      new THREE.MeshStandardMaterial({ color: 0xffd700, metalness: 0.6, roughness: 0.3 }),
    );
    coinMesh.position.copy(pos);
    coinMesh.rotation.x = Math.PI / 2;
    scene.add(coinMesh);

    const coinBody = physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(pos.x, pos.y, pos.z));
    const coinCollider = physics.world.createCollider(
      RAPIER.ColliderDesc.ball(COIN_RADIUS).setSensor(true).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
      coinBody,
    );
    add({ kind: 'coin', collider: coinCollider, mesh: coinMesh, respawnCooldown: 0 });
  }

  // firepit: a glowing sensor patch on the ground that scorches wood
  const fireMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.6, 0.6, 0.05, 20),
    new THREE.MeshStandardMaterial({ color: 0xff4500, emissive: 0xff2200, emissiveIntensity: 0.8 }),
  );
  fireMesh.position.set(-2.2, 0.02, -0.5);
  scene.add(fireMesh);

  const fireBody = physics.world.createRigidBody(
    RAPIER.RigidBodyDesc.fixed().setTranslation(fireMesh.position.x, fireMesh.position.y, fireMesh.position.z),
  );
  const fireCollider = physics.world.createCollider(
    RAPIER.ColliderDesc.cylinder(0.05, 0.6).setSensor(true).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
    fireBody,
  );
  add({ kind: 'firepit', collider: fireCollider, mesh: fireMesh });

  return { obstacles, byHandle };
}
