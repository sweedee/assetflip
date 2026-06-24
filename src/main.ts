import * as THREE from 'three';
import GUI from 'lil-gui';
import { Physics, RAPIER } from './core/Physics';
import { Loop } from './core/Loop';
import { SlingshotInput, type SlingshotTuning } from './core/Input';
import { Flipper, type FlipperOptions } from './gameplay/Flipper';
import { Scoring } from './gameplay/Scoring';
import { Hud } from './ui/Hud';
import { Effects } from './fx/Effects';
import { Sound } from './audio/Sound';
import { buildLevel1 } from './levels/Level1';
import { getHighScore, setHighScoreIfBetter } from './core/Storage';
import type { ShapeId } from './assets/AssetFactory';
import type { MaterialId } from './assets/materials';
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
camera.position.set(0, 4, 8);
camera.lookAt(0, 1.2, -0.5);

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

// --- sound (unlocked on first user gesture, browsers require this) ----------------

const sound = new Sound();
window.addEventListener('pointerdown', () => sound.unlock(), { once: true });

// --- bootstrap -------------------------------------------------------------------

async function main() {
  const physics = await Physics.create();
  const loop = new Loop(physics, renderer, scene, camera);
  const level = buildLevel1(physics, scene);
  const effects = new Effects(scene);

  let currentShape: ShapeId = 'brick';
  let currentMaterial: MaterialId = 'rubber';

  const flipperOpts: FlipperOptions = {
    spawnPoint: new THREE.Vector3(0, 0.5, 0),
    restLinThreshold: 0.05,
    restAngThreshold: 0.05,
    restSteps: 20,
    minAirTimeBeforeRest: 0.3,
  };
  const flipper = new Flipper(physics, scene, flipperOpts, currentShape, currentMaterial);
  loop.register(flipper.body, flipper.mesh);

  const scoring = new Scoring();

  const hudEl = document.createElement('div');
  hudEl.id = 'hud';
  app.appendChild(hudEl);
  let muted = false;
  const hud = new Hud(hudEl, {
    onSelectShape: (id) => {
      if (flipper.state !== 'ready' || id === currentShape) return;
      currentShape = id;
      const oldBody = flipper.body;
      flipper.setAsset(currentShape, currentMaterial);
      loop.unregister(oldBody);
      loop.register(flipper.body, flipper.mesh);
      hud.setSelectedShape(id);
    },
    onSelectMaterial: (id) => {
      if (flipper.state !== 'ready' || id === currentMaterial) return;
      currentMaterial = id;
      const oldBody = flipper.body;
      flipper.setAsset(currentShape, currentMaterial);
      loop.unregister(oldBody);
      loop.register(flipper.body, flipper.mesh);
      hud.setSelectedMaterial(id);
    },
    onToggleMute: () => {
      muted = !muted;
      sound.setMuted(muted);
      hud.setMuted(muted);
    },
  });
  hud.setScore(scoring.total);
  hud.setHighScore(getHighScore());
  hud.setSelectedShape(currentShape);
  hud.setSelectedMaterial(currentMaterial);
  hud.setPickerEnabled(true);

  function resetFlipper(): void {
    const oldBody = flipper.body;
    flipper.reset();
    loop.unregister(oldBody);
    loop.register(flipper.body, flipper.mesh);
    hud.setPickerEnabled(true);
  }

  function describeResult(rotations: number, upright: boolean, bounces: number, hoopCount: number, coinCount: number, burned: boolean): string {
    const parts = [`${rotations.toFixed(1)} rotations`];
    if (upright) parts.push('STUCK IT!');
    if (bounces > 0) parts.push(`${bounces} bounce${bounces > 1 ? 's' : ''}`);
    if (hoopCount > 0) parts.push(`${hoopCount} hoop${hoopCount > 1 ? 's' : ''}`);
    if (coinCount > 0) parts.push(`${coinCount} coin${coinCount > 1 ? 's' : ''}`);
    if (burned) parts.push('SCORCHED');
    return parts.join(' • ');
  }

  /** Common bookkeeping after any flip ends: scoring, combo/high-score HUD, then a delayed reset. */
  function finishFlip(result: Parameters<typeof scoring.recordFlip>[0], summary: string): void {
    const flipResult = scoring.recordFlip(result);
    hud.setScore(scoring.total);
    hud.setCombo(scoring.combo);

    const isNewHigh = setHighScoreIfBetter(scoring.total);
    if (isNewHigh) hud.setHighScore(scoring.total);

    hud.showResult(`+${flipResult.points} pts — ${summary}${isNewHigh ? ' • NEW HIGH SCORE!' : ''}`);
    setTimeout(resetFlipper, 1400);
  }

  flipper.onLanded = (result) => {
    sound.thud(flipper.asset.material.density);
    if (result.upright) sound.upright();
    const summary = describeResult(result.rotations, result.upright, result.bounces, result.hoopCount, result.coinCount, result.burned);
    finishFlip(result, summary);
  };

  flipper.onShattered = (result) => {
    effects.shatter(flipper.mesh.position.clone(), flipper.asset.material.color);
    flipper.mesh.visible = false;
    sound.shatter();
    finishFlip(result, 'SHATTERED!');
  };

  // --- material FX tuning (impact-force thresholds) -------------------------------
  const fxTuning = { shatterThreshold: 15, dentThreshold: 6 };

  loop.onFixedStep = (dt) => {
    flipper.update(dt);
    effects.update(dt);

    physics.drainCollisionEvents((h1, h2, started) => {
      if (!started) return;
      const isFlipperHandle = (h: number) => h === flipper.collider.handle;
      if (!isFlipperHandle(h1) && !isFlipperHandle(h2)) return;
      const obstacle = level.byHandle.get(isFlipperHandle(h1) ? h2 : h1);
      if (!obstacle) return;

      switch (obstacle.kind) {
        case 'ground':
        case 'ramp':
          flipper.registerGroundTouch();
          if (flipper.state === 'airborne') sound.bounce();
          break;
        case 'hoop':
          if (flipper.registerHoopTouch(obstacle.collider.handle)) sound.hoop();
          break;
        case 'coin':
          if (obstacle.collider.isEnabled() && flipper.registerCoinTouch(obstacle.collider.handle)) {
            sound.coin();
            obstacle.collider.setEnabled(false);
            obstacle.mesh.visible = false;
            obstacle.respawnCooldown = 5;
          }
          break;
        case 'firepit':
          if (flipper.registerFireTouch()) {
            effects.burn(flipper.mesh.position.clone());
            sound.burn();
          }
          break;
      }
    });

    physics.drainContactForceEvents(({ collider1, collider2, maxForceMagnitude }) => {
      const isFlipper = (c: RAPIER.Collider) => c.handle === flipper.collider.handle;
      if (flipper.state !== 'airborne' || (!isFlipper(collider1) && !isFlipper(collider2))) return;

      const material = flipper.asset.material;
      if (material.shatters && maxForceMagnitude > fxTuning.shatterThreshold) {
        flipper.shatter();
      } else if (material.dents && maxForceMagnitude > fxTuning.dentThreshold) {
        const v = flipper.body.linvel();
        const dir = new THREE.Vector3(v.x, v.y, v.z).normalize();
        effects.dent(flipper.mesh, dir, Math.min(maxForceMagnitude / 100, 0.3));
      }
    });
  };

  // coin pickups re-enable after their cooldown
  loop.onTick = (dt) => {
    for (const obstacle of level.obstacles) {
      if (obstacle.kind !== 'coin' || !obstacle.respawnCooldown) continue;
      obstacle.respawnCooldown -= dt;
      if (obstacle.respawnCooldown <= 0) {
        obstacle.respawnCooldown = 0;
        obstacle.collider.setEnabled(true);
        obstacle.mesh.visible = true;
      }
    }
  };

  // --- slingshot input -------------------------------------------------------------
  const inputTuning: SlingshotTuning = {
    maxDragPx: 220,
    maxLaunchSpeed: 9,
    maxSidewaysSpeed: 3,
    maxForwardSpeed: 4,
    maxSpinX: 14,
    maxSpinY: 6,
  };
  const input = new SlingshotInput(renderer.domElement, inputTuning);
  input.onDragUpdate = (active, power, start, drag) => {
    if (flipper.state !== 'ready') return;
    hud.updateDrag(active, power, start, drag);
  };
  input.onRelease = ({ linvel, angvel, power }) => {
    if (flipper.state !== 'ready') return;
    flipper.launch(linvel, angvel);
    sound.launch(power);
    hud.updateDrag(false, 0, new THREE.Vector2(), new THREE.Vector2());
    hud.showResult('');
    hud.setPickerEnabled(false);
  };

  // --- debug tuning panel -----------------------------------------------------------
  const gui = new GUI({ title: 'Phase 2 debug' });
  if (window.matchMedia('(max-width: 700px), (pointer: coarse)').matches) gui.hide();
  const physicsFolder = gui.addFolder('Physics');
  physicsFolder
    .add({ gravityY: -9.81 }, 'gravityY', -20, 0, 0.1)
    .name('gravity')
    .onChange((v: number) => (physics.world.gravity = { x: 0, y: v, z: 0 }));

  const launchFolder = gui.addFolder('Launch');
  launchFolder.add(inputTuning, 'maxDragPx', 50, 500, 10).name('max drag (px)');
  launchFolder.add(inputTuning, 'maxLaunchSpeed', 1, 20, 0.5).name('max launch speed');
  launchFolder.add(inputTuning, 'maxSidewaysSpeed', 0, 10, 0.5).name('max sideways speed');
  launchFolder.add(inputTuning, 'maxForwardSpeed', 0, 10, 0.5).name('max forward speed');
  launchFolder.add(inputTuning, 'maxSpinX', 0, 30, 1).name('max tumble spin');
  launchFolder.add(inputTuning, 'maxSpinY', 0, 30, 1).name('max twist spin');

  const restFolder = gui.addFolder('Rest detection');
  restFolder.add(flipperOpts, 'restLinThreshold', 0.01, 0.5, 0.01).name('lin threshold');
  restFolder.add(flipperOpts, 'restAngThreshold', 0.01, 0.5, 0.01).name('ang threshold');
  restFolder.add(flipperOpts, 'restSteps', 1, 60, 1).name('rest steps');

  const fxFolder = gui.addFolder('Material FX');
  fxFolder.add(fxTuning, 'shatterThreshold', 1, 60, 1).name('shatter force');
  fxFolder.add(fxTuning, 'dentThreshold', 1, 60, 1).name('dent force');

  // fps readout
  let frames = 0;
  let fpsTimer = 0;
  const baseOnTick = loop.onTick;
  loop.onTick = (dt) => {
    baseOnTick?.(dt);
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
