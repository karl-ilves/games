import * as THREE from 'three';
import { TROLLEY_SPECS } from './catalog';
import { buildTrolleyMesh, TrolleyRig } from './models/trolleyMesh';
import { alignStateToRouteStart, createInitialState, resetForRun } from './state/trolleyState';
import { CityData, RoutePath } from './types';
import { InputState, resetPhysicsTrackers, stepTrolleyPhysics } from './systems/trolleyPhysics';
import { bindTrolleyHud } from './ui/trolleyHud';
import { buildRoutePath, loadTallinnCityData } from './world/routeGeometry';
import { buildTallinnWorld, WorldHandles } from './world/tallinnWorld';

const worldEl = document.getElementById('world')!;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.2, 550);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
worldEl.appendChild(renderer.domElement);

const state = createInitialState();
const input: InputState = {
  gas: false,
  brake: false,
  handbrake: false,
  left: false,
  right: false,
  touchSteer: null,
};

let cityData: CityData | null = null;
let activeRoute: RoutePath | null = null;
let worldHandles: WorldHandles | null = null;
let trolleyRig: TrolleyRig | null = null;

function rebuildScene(resetStartPos = true) {
  if (!cityData) return;
  activeRoute = buildRoutePath(cityData, state.lineId, state.reversed, state.section);
  if (worldHandles) scene.remove(worldHandles.group);
  if (trolleyRig) scene.remove(trolleyRig.group);
  worldHandles = buildTallinnWorld(scene, activeRoute, cityData.buildings, state.timeOfDay, state.weather);
  trolleyRig = buildTrolleyMesh(state.trolleySize, state.lineId, state.reversed);
  scene.add(trolleyRig.group);
  if (resetStartPos && !state.running) {
    alignStateToRouteStart(state, activeRoute);
  }
}

function playHorn() {
  if (state.muted) return;
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = 330;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
  } catch {
    // ignore audio errors
  }
}

const { updateHud, refreshRoute } = bindTrolleyHud(state, input, {
  getRoute: () => activeRoute,
  onStart: (demo) => {
    rebuildScene(false);
    if (!activeRoute) return;
    resetPhysicsTrackers();
    resetForRun(state, activeRoute, demo);
  },
  onLeave: () => {
    state.running = false;
    rebuildScene(true);
  },
  onPreviewChange: () => {
    rebuildScene(true);
  },
  onHorn: playHorn,
});

loadTallinnCityData()
  .then((data) => {
    cityData = data;
    rebuildScene(true);
    refreshRoute();
  })
  .catch(() => {
    document.getElementById('best')!.textContent = 'Error loading Tallinn city map.';
  });

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

let wheelSpin = 0;
let last = performance.now();

function animate(now: number) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;

  if (activeRoute) {
    stepTrolleyPhysics(state, activeRoute, input, t, dt);
    worldHandles?.update(t, dt, state.x, state.z, state.s, state.doorsOpen);
  }

  if (trolleyRig) {
    trolleyRig.group.position.set(state.x, 0, state.z);
    trolleyRig.group.rotation.y = state.heading;

    if (trolleyRig.rearGroup) {
      trolleyRig.rearGroup.rotation.y = state.articulation;
    }

    // Poles track wire lateral difference & raise/lower cleanly
    trolleyRig.polesGroup.rotation.x = state.polesUp ? 0 : 0.48;
    trolleyRig.polesGroup.rotation.y = state.polesUp
      ? Math.max(-0.45, Math.min(0.45, state.wireLateralDiff * 0.16))
      : 0;

    trolleyRig.doorsGroup.position.x = state.doorsOpen ? -0.36 : 0;

    // Wheel spin + front steer knuckles + interior steering wheel
    wheelSpin += (state.speed / 0.49) * dt;
    for (const w of trolleyRig.allWheelMeshes) w.rotation.x = wheelSpin;
    for (const fw of trolleyRig.frontWheels) fw.rotation.y = state.steer * 0.45;
    trolleyRig.steeringWheel.rotation.z = state.steer * 2.2;

    const wiperAngle = state.wipersOn ? Math.sin(state.wiperPhase) * 0.75 : -0.8;
    trolleyRig.wiperLeft.rotation.z = wiperAngle;
    trolleyRig.wiperRight.rotation.z = wiperAngle;

    const braking = input.brake || input.handbrake || state.doorsOpen;
    for (const bl of trolleyRig.brakeLights) {
      (bl.material as THREE.MeshBasicMaterial).color.setHex(braking ? 0xff3b30 : 0x6b1111);
    }
    for (const rl of trolleyRig.reverseLights) {
      (rl.material as THREE.MeshBasicMaterial).color.setHex(state.reverseGear ? 0xf8fafc : 0x475569);
    }

    // Camera modes
    const sinH = Math.sin(state.heading);
    const cosH = Math.cos(state.heading);
    const rightX = -cosH;
    const rightZ = sinH;
    const frontLen = state.trolleySize === '18' ? 4.8 : TROLLEY_SPECS[state.trolleySize].length / 2 - 0.9;

    if (!state.running) {
      const camBack = 14;
      const camRight = 7;
      camera.position.set(
        state.x - sinH * camBack + rightX * camRight,
        5.5,
        state.z - cosH * camBack + rightZ * camRight
      );
      camera.lookAt(state.x + sinH * 8, 2.0, state.z + cosH * 8);
    } else if (state.cameraMode === 'cab') {
      camera.position.set(
        state.x + sinH * frontLen - rightX * 0.62,
        2.35,
        state.z + cosH * frontLen - rightZ * 0.62
      );
      camera.lookAt(state.x + sinH * 34, 1.85, state.z + cosH * 34);
    } else if (state.cameraMode === 'overhead') {
      camera.position.set(state.x - sinH * 10, 28, state.z - cosH * 10);
      camera.lookAt(state.x + sinH * 14, 0, state.z + cosH * 14);
    } else {
      camera.position.set(state.x - sinH * 15, 5.6, state.z - cosH * 15);
      camera.lookAt(state.x + sinH * 12, 2.0, state.z + cosH * 12);
    }
  }

  updateHud();
  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
