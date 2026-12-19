import * as THREE from 'three';
import { buildTrolleyMesh, TrolleyRig } from './models/trolleyMesh';
import { createInitialState, getActiveStops, resetForRun } from './state/trolleyState';
import { InputState, resetPhysicsTrackers, stepTrolleyPhysics } from './systems/trolleyPhysics';
import { bindTrolleyHud } from './ui/trolleyHud';
import { buildTallinnWorld, WorldHandles } from './world/tallinnWorld';

const worldEl = document.getElementById('world')!;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.2, 400);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
worldEl.appendChild(renderer.domElement);

const state = createInitialState();
const input: InputState = { gas: false, brake: false, handbrake: false, left: false, right: false };

let worldHandles: WorldHandles | null = null;
let trolleyRig: TrolleyRig | null = null;

function rebuildScene() {
  if (worldHandles) scene.remove(worldHandles.group);
  if (trolleyRig) scene.remove(trolleyRig.group);
  const stops = getActiveStops(state);
  worldHandles = buildTallinnWorld(scene, stops, state.timeOfDay, state.weather);
  trolleyRig = buildTrolleyMesh(state.trolleySize);
  scene.add(trolleyRig.group);
}

function playHorn() {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = 340;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
  } catch {
    // ignore audio errors
  }
}

const { updateHud } = bindTrolleyHud(state, input, {
  onStart: (demo) => {
    resetPhysicsTrackers();
    resetForRun(state, demo);
    rebuildScene();
  },
  onLeave: () => {
    state.running = false;
  },
  onHorn: playHorn,
});

rebuildScene();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

let last = performance.now();
function animate(now: number) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;

  stepTrolleyPhysics(state, input, t, dt);
  worldHandles?.update(t, dt, state.z);

  if (trolleyRig) {
    trolleyRig.group.position.set(state.x, 0, state.z);
    trolleyRig.group.rotation.y = state.heading;
    trolleyRig.polesGroup.rotation.x = state.polesUp ? 0 : 0.45;
    trolleyRig.doorsGroup.position.x = state.doorsOpen ? 0.35 : 0;

    // Camera modes
    const sinH = Math.sin(state.heading);
    const cosH = Math.cos(state.heading);
    if (state.cameraMode === 'cab') {
      camera.position.set(state.x - 0.5 * cosH, 2.35, state.z + 4.2 * cosH);
      camera.lookAt(state.x + sinH * 25, 1.8, state.z + cosH * 25);
    } else if (state.cameraMode === 'overhead') {
      camera.position.set(state.x, 22, state.z - 12);
      camera.lookAt(state.x, 0, state.z + 10);
    } else {
      camera.position.set(state.x - sinH * 14, 5.5, state.z - cosH * 14);
      camera.lookAt(state.x + sinH * 10, 1.8, state.z + cosH * 10);
    }
  }

  updateHud();
  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
