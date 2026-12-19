import * as THREE from 'three';
import { TROLLEY_SPECS, WIRE_D } from './catalog';
import { buildTrolleyMesh, PoleArm, TrolleyRig } from './models/trolleyMesh';
import { alignStateToRouteStart, createInitialState, resetForRun } from './state/trolleyState';
import { CityData, RoutePath } from './types';
import { InputState, resetPhysicsTrackers, stepTrolleyPhysics } from './systems/trolleyPhysics';
import { bindTrolleyHud } from './ui/trolleyHud';
import { buildRoutePath, loadTallinnCityData, sampleRouteAtS } from './world/routeGeometry';
import { buildTallinnWorld, WorldHandles } from './world/tallinnWorld';

const worldEl = document.getElementById('world')!;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.08, 650);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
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

// Realistic damped pole spring state
let polePitch = 0.41;
let polePitchVel = 0;
let chassisPitch = 0;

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
    polePitch = 0.41;
    polePitchVel = 0;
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

function updatePoleArm(arm: PoleArm, yawTarget: number, pitchRad: number, sparking: boolean) {
  arm.pivot.rotation.y += (yawTarget - arm.pivot.rotation.y) * 0.22;
  arm.shaft.rotation.x = pitchRad;
  arm.shoe.rotation.x = -pitchRad; // keep shoe horizontal along wire
  (arm.spark.material as THREE.MeshBasicMaterial).opacity = sparking ? 0.85 : 0;
}

let wheelSpin = 0;
let last = performance.now();
const camTarget = new THREE.Vector3();

function animate(now: number) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;

  if (activeRoute) {
    stepTrolleyPhysics(state, activeRoute, input, t, dt);
    worldHandles?.update(t, dt, state.x, state.z, state.s, state.doorsOpen);
  }

  if (trolleyRig && activeRoute) {
    trolleyRig.group.position.set(state.x, 0, state.z);
    trolleyRig.group.rotation.y = state.heading;

    if (trolleyRig.rearGroup) {
      trolleyRig.rearGroup.rotation.y = state.articulation;
    }

    // Realistic suspension pitch (nose dive on brake, compressor breath when stopped)
    const braking = input.brake || input.handbrake || state.doorsOpen;
    const targetPitch = braking && Math.abs(state.speed) > 0.5 ? 0.018 : input.gas ? -0.012 : Math.sin(t * 2.2) * 0.002;
    chassisPitch += (targetPitch - chassisPitch) * Math.min(1, 6 * dt);
    trolleyRig.chassisGroup.rotation.x = chassisPitch;

    // Spring-damper trolley poles moving realistically even when standing still!
    const targetPolePitch = state.polesUp ? 0.41 + Math.sin(t * 3.1) * 0.008 : 0.03;
    const springForce = (targetPolePitch - polePitch) * 34.0 - polePitchVel * 6.5;
    polePitchVel += springForce * dt;
    polePitch += polePitchVel * dt;

    // Point shoes accurately at curved wire ~4.2m behind turret
    const wireBack = sampleRouteAtS(activeRoute.samples, Math.max(0, state.s - 4.2));
    const headDiff = Math.atan2(
      wireBack.x + wireBack.rx * WIRE_D - state.x,
      wireBack.z + wireBack.rz * WIRE_D - state.z
    );
    let poleYaw = state.polesUp ? Math.sin(headDiff - state.heading) * 0.4 + state.wireLateralDiff * 0.14 : 0;
    poleYaw = Math.max(-0.55, Math.min(0.55, poleYaw));

    const movingSpark = state.wireConnected && Math.abs(state.speed) > 2 && Math.sin(t * 29) > 0.96;
    updatePoleArm(trolleyRig.poleLeft, poleYaw, polePitch, movingSpark);
    updatePoleArm(trolleyRig.poleRight, poleYaw, polePitch, movingSpark && Math.cos(t * 17) > 0.2);

    trolleyRig.doorsGroup.position.x = state.doorsOpen ? -0.36 : 0;

    wheelSpin += (state.speed / 0.49) * dt;
    for (const w of trolleyRig.allWheelMeshes) w.rotation.x = wheelSpin;
    for (const fw of trolleyRig.frontWheels) fw.rotation.y = state.steer * 0.45;
    trolleyRig.steeringPivot.rotation.z = state.steer * 2.2;

    const wiperAngle = state.wipersOn ? Math.sin(state.wiperPhase) * 0.75 : -0.8;
    trolleyRig.wiperLeft.rotation.z = wiperAngle;
    trolleyRig.wiperRight.rotation.z = wiperAngle;

    for (const bl of trolleyRig.brakeLights) {
      (bl.material as THREE.MeshBasicMaterial).color.setHex(braking ? 0xff3b30 : 0x6b1111);
    }
    for (const rl of trolleyRig.reverseLights) {
      (rl.material as THREE.MeshBasicMaterial).color.setHex(state.reverseGear ? 0xf8fafc : 0x475569);
    }

    const sinH = Math.sin(state.heading);
    const cosH = Math.cos(state.heading);
    const rightX = -cosH;
    const rightZ = sinH;
    const frontZ = state.trolleySize === '18' ? 5.5 : TROLLEY_SPECS[state.trolleySize].length / 2;
    const isCab = state.running && state.cameraMode === 'cab';
    trolleyRig.driverHead.visible = !isCab;
    trolleyRig.driverTorso.visible = !isCab;

    if (!state.running) {
      const camBack = 14.5;
      const camRight = 7.5;
      camera.position.set(
        state.x - sinH * camBack + rightX * camRight,
        5.2,
        state.z - cosH * camBack + rightZ * camRight
      );
      camera.lookAt(state.x + sinH * 6, 2.2, state.z + cosH * 6);
    } else if (state.cameraMode === 'cab') {
      const eyeZ = frontZ - 1.24;
      camera.position.set(
        state.x + sinH * eyeZ - rightX * 0.62,
        2.12,
        state.z + cosH * eyeZ - rightZ * 0.62
      );
      camera.lookAt(state.x + sinH * 28 - rightX * 0.62, 1.8, state.z + cosH * 28 - rightZ * 0.62);
    } else if (state.cameraMode === 'overhead') {
      camera.position.set(state.x - sinH * 10, 28, state.z - cosH * 10);
      camera.lookAt(state.x + sinH * 14, 0, state.z + cosH * 14);
    } else {
      const desiredPos = new THREE.Vector3(state.x - sinH * 14.5, 5.4, state.z - cosH * 14.5);
      camera.position.lerp(desiredPos, Math.min(1, 8 * dt));
      camTarget.set(state.x + sinH * 11, 2.1, state.z + cosH * 11);
      camera.lookAt(camTarget);
    }
  }

  updateHud();
  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
