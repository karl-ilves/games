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

function playCrashSound() {
  if (state.muted) return;
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(38, ctx.currentTime + 0.45);
    gain.gain.setValueAtTime(0.22, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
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
    polePitch = 1;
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

const tmpTurretPos = new THREE.Vector3();
const tmpWirePos = new THREE.Vector3();

function updatePoleToWire(
  arm: PoleArm,
  polesBase: THREE.Group,
  wireX: number,
  wireZ: number,
  liftFrac: number,
  wireBounce: number,
  sparking: boolean
) {
  arm.pivot.getWorldPosition(tmpTurretPos);
  tmpWirePos.set(wireX, 5.45 + wireBounce, wireZ);
  // Express target relative to turret in polesBase local frame
  polesBase.worldToLocal(tmpTurretPos);
  polesBase.worldToLocal(tmpWirePos);
  const dx = tmpWirePos.x - tmpTurretPos.x;
  const dy = tmpWirePos.y - tmpTurretPos.y;
  const dz = tmpWirePos.z - tmpTurretPos.z;

  const targetYaw = Math.max(-0.85, Math.min(0.85, Math.atan2(-dx, -dz))) * liftFrac;
  const horiz = Math.hypot(dx, dz) || 1;
  const wirePitch = Math.atan2(dy, horiz);
  const pitch = 0.03 + (wirePitch - 0.03) * liftFrac;

  arm.pivot.rotation.y = targetYaw;
  arm.shaft.rotation.x = pitch;
  const dist3d = Math.hypot(horiz, dy);
  const lenRatio = liftFrac > 0.85 ? Math.max(0.85, Math.min(1.22, dist3d / 4.65)) : 1;
  arm.shaft.scale.z = lenRatio;
  arm.shoe.rotation.x = -pitch;
  (arm.spark.material as THREE.MeshBasicMaterial).opacity = sparking ? 0.9 : 0;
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

    if (
      state.running &&
      !state.paused &&
      !state.finished &&
      !state.demoMode &&
      worldHandles?.checkVehicleCrash(state.x, state.z, state.heading, TROLLEY_SPECS[state.trolleySize].length)
    ) {
      state.crashed = true;
      state.crashReason = 'You crashed into traffic in Tallinn!';
      state.finished = true;
      state.running = false;
      state.speed = 0;
      playCrashSound();
    }
  }

  if (trolleyRig && activeRoute) {
    trolleyRig.group.position.set(state.x, 0, state.z);
    trolleyRig.group.rotation.y = state.heading;

    if (trolleyRig.rearGroup) {
      trolleyRig.rearGroup.rotation.y = state.articulation;
    }

    const braking = input.brake || input.handbrake || state.doorsOpen;
    const targetPitch = braking && Math.abs(state.speed) > 0.5 ? 0.018 : input.gas ? -0.012 : Math.sin(t * 2.2) * 0.002;
    chassisPitch += (targetPitch - chassisPitch) * Math.min(1, 6 * dt);
    trolleyRig.chassisGroup.rotation.x = chassisPitch;
    trolleyRig.group.updateMatrixWorld(true);

    // Smooth damped spring pole lift/drop (0 = roof rest, 1 = tracking overhead wire)
    const targetLift = state.polesUp ? 1.0 : 0.0;
    const springForce = (targetLift - polePitch) * 28.0 - polePitchVel * 6.0;
    polePitchVel += springForce * dt;
    polePitch = Math.max(0, Math.min(1.08, polePitch + polePitchVel * dt));

    // Exact overhead wire positions ~3.8m behind roof turret
    const wireBackS = Math.max(0, state.s - 3.9);
    const wireSample = sampleRouteAtS(activeRoute.samples, wireBackS);
    const rightWireX = wireSample.x + wireSample.rx * (WIRE_D + 0.35);
    const rightWireZ = wireSample.z + wireSample.rz * (WIRE_D + 0.35);
    const leftWireX = wireSample.x + wireSample.rx * (WIRE_D - 0.35);
    const leftWireZ = wireSample.z + wireSample.rz * (WIRE_D - 0.35);

    const bounce = Math.sin(t * 3.1) * 0.025;
    const movingSpark = state.wireConnected && Math.abs(state.speed) > 2 && Math.sin(t * 29) > 0.96;
    updatePoleToWire(trolleyRig.poleLeft, trolleyRig.polesBase, rightWireX, rightWireZ, polePitch, bounce, movingSpark);
    updatePoleToWire(
      trolleyRig.poleRight,
      trolleyRig.polesBase,
      leftWireX,
      leftWireZ,
      polePitch,
      bounce * 0.8,
      movingSpark && Math.cos(t * 17) > 0.2
    );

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
