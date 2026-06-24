import * as THREE from 'three';
import GUI from 'lil-gui';
import { Physics, RAPIER } from './core/Physics';
import { Loop } from './core/Loop';
import { SlingshotInput, type SlingshotTuning } from './core/Input';
import { Flipper, type FlipperOptions } from './gameplay/Flipper';
import { Scoring } from './gameplay/Scoring';
import { Hud } from './ui/Hud';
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
camera.position.set(0, 3, 7);
camera.lookAt(0, 1.5, 0);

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

const hudEl = document.createElement('div');
hudEl.id = 'hud';
app.appendChild(hudEl);
const hud = new Hud(hudEl);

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

  // the flipper: spawns resting on the ground, launched by the slingshot drag
  const flipperOpts: FlipperOptions = {
    spawnPoint: new THREE.Vector3(0, 0.5, 0),
    restLinThreshold: 0.05,
    restAngThreshold: 0.05,
    restSteps: 20,
    minAirTimeBeforeRest: 0.3,
  };
  const flipper = new Flipper(physics, scene, flipperOpts);
  loop.register(flipper.body, flipper.mesh);

  const scoring = new Scoring();
  hud.setScore(scoring.total);

  flipper.onLanded = ({ rotations, upright }) => {
    const result = scoring.recordFlip(rotations, upright);
    hud.setScore(scoring.total);
    hud.showResult(
      `+${result.points} pts — ${rotations.toFixed(1)} rotations${upright ? ' • STUCK IT!' : ''}`,
    );
    setTimeout(() => flipper.reset(), 1200);
  };

  loop.onFixedStep = (dt) => flipper.update(dt);

  // slingshot input
  const inputTuning: SlingshotTuning = {
    maxDragPx: 220,
    maxLaunchSpeed: 9,
    maxSidewaysSpeed: 3,
    maxSpinX: 14,
    maxSpinY: 6,
  };
  const input = new SlingshotInput(renderer.domElement, inputTuning);
  input.onDragUpdate = (active, power, start, drag) => {
    if (flipper.state !== 'ready') return;
    hud.updateDrag(active, power, start, drag);
  };
  input.onRelease = ({ linvel, angvel }) => {
    if (flipper.state !== 'ready') return;
    flipper.launch(linvel, angvel);
    hud.updateDrag(false, 0, new THREE.Vector2(), new THREE.Vector2());
    hud.showResult('');
  };

  // debug tuning panel
  const gui = new GUI({ title: 'Phase 1 debug' });
  const physicsFolder = gui.addFolder('Physics');
  physicsFolder
    .add({ gravityY: -9.81 }, 'gravityY', -20, 0, 0.1)
    .name('gravity')
    .onChange((v: number) => (physics.world.gravity = { x: 0, y: v, z: 0 }));

  const launchFolder = gui.addFolder('Launch');
  launchFolder.add(inputTuning, 'maxDragPx', 50, 500, 10).name('max drag (px)');
  launchFolder.add(inputTuning, 'maxLaunchSpeed', 1, 20, 0.5).name('max launch speed');
  launchFolder.add(inputTuning, 'maxSidewaysSpeed', 0, 10, 0.5).name('max sideways speed');
  launchFolder.add(inputTuning, 'maxSpinX', 0, 30, 1).name('max tumble spin');
  launchFolder.add(inputTuning, 'maxSpinY', 0, 30, 1).name('max twist spin');

  const restFolder = gui.addFolder('Rest detection');
  restFolder.add(flipperOpts, 'restLinThreshold', 0.01, 0.5, 0.01).name('lin threshold');
  restFolder.add(flipperOpts, 'restAngThreshold', 0.01, 0.5, 0.01).name('ang threshold');
  restFolder.add(flipperOpts, 'restSteps', 1, 60, 1).name('rest steps');

  // fps readout
  let frames = 0;
  let fpsTimer = 0;
  loop.onTick = (dt) => {
    frames++;
    fpsTimer += dt;
    if (fpsTimer >= 0.5) {
      hud.setFps(Math.round(frames / fpsTimer));
      frames = 0;
      fpsTimer = 0;
    }
  };

  loop.start();
}

main();
