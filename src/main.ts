import * as THREE from 'three';
import GUI from 'lil-gui';
import { Physics, RAPIER } from './core/Physics';
import { Loop } from './core/Loop';
import './style.css';

const app = document.querySelector<HTMLDivElement>('#app')!;

// --- renderer / scene / camera -------------------------------------------------

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a1d23);

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(6, 5, 8);
camera.lookAt(0, 0, 0);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// --- lighting -------------------------------------------------------------------

scene.add(new THREE.AmbientLight(0xffffff, 0.4));

const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.position.set(5, 10, 5);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
scene.add(sun);

// --- HUD shell ---------------------------------------------------------------

const hud = document.createElement('div');
hud.id = 'hud';
hud.innerHTML = '<div class="stat" id="fps-stat">-- fps</div>';
app.appendChild(hud);
const fpsStat = hud.querySelector<HTMLDivElement>('#fps-stat')!;

// --- bootstrap -------------------------------------------------------------------

async function main() {
  const physics = await Physics.create();
  const loop = new Loop(physics, renderer, scene, camera);

  // ground: static collider + matching mesh
  const groundMesh = new THREE.Mesh(
    new THREE.BoxGeometry(20, 0.5, 20),
    new THREE.MeshStandardMaterial({ color: 0x3a3f4b }),
  );
  groundMesh.position.y = -0.25;
  groundMesh.receiveShadow = true;
  scene.add(groundMesh);

  const groundBody = physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.25, 0));
  physics.world.createCollider(RAPIER.ColliderDesc.cuboid(10, 0.25, 10), groundBody);

  // one dynamic box, dropped with a spin to prove the pipeline end-to-end
  const boxMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xc084fc }),
  );
  boxMesh.castShadow = true;
  scene.add(boxMesh);

  const boxBody = physics.world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(0, 4, 0)
      .setAngvel({ x: 4, y: 1, z: 2 }),
  );
  const boxCollider = RAPIER.ColliderDesc.cuboid(0.5, 0.5, 0.5).setRestitution(0.3).setFriction(0.7);
  physics.world.createCollider(boxCollider, boxBody);

  loop.register(boxBody, boxMesh);

  // debug tuning panel
  const gui = new GUI({ title: 'Phase 0 debug' });
  const params = { gravityY: -9.81, restitution: 0.3 };
  gui
    .add(params, 'gravityY', -20, 0, 0.1)
    .name('gravity')
    .onChange((v: number) => (physics.world.gravity = { x: 0, y: v, z: 0 }));
  gui
    .add(params, 'restitution', 0, 1, 0.05)
    .name('box restitution')
    .onChange((v: number) => boxCollider.setRestitution(v));

  // fps readout
  let frames = 0;
  let fpsTimer = 0;
  loop.onTick = (dt) => {
    frames++;
    fpsTimer += dt;
    if (fpsTimer >= 0.5) {
      fpsStat.textContent = `${Math.round(frames / fpsTimer)} fps`;
      frames = 0;
      fpsTimer = 0;
    }
  };

  loop.start();
}

main();
