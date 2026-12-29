import * as THREE from 'three';
import { createPlayerAvatar } from './models/avatarRig';
import { readPlayardProfile, TreehouseState } from './state/treehouseState';
import { PlayerController } from './systems/playerController';
import { TreehouseHud } from './ui/hud';
import { TerrainWorld } from './world/terrainEngine';

function bootstrap(): void {
  const container = document.getElementById('game-canvas-wrap');
  if (!container) return;

  const profile = readPlayardProfile();
  const state = new TreehouseState(profile.isOwner);
  const world = new TerrainWorld(state);

  const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 200);
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const avatar = createPlayerAvatar(profile.isOwner);
  world.scene.add(avatar.group);

  let hud: TreehouseHud;
  const player = new PlayerController(
    camera,
    renderer.domElement,
    state,
    world,
    avatar,
    () => hud?.updateStats(),
    (idx) => hud?.setSelectedSlot(idx),
    (msg) => hud?.showToast(msg)
  );

  const dayBtn = document.getElementById('btn-daynight');
  hud = new TreehouseHud(profile, state, player, {
    onSelectSlot: (idx) => hud.setSelectedSlot(idx),
    onSave: () => state.save(),
    onReset: () => {
      state.reset();
      world.syncTerrainMesh();
      world.rebuildAllProps();
      world.rebuildAllTrees();
      player.pos.set(-4.5, 0.2, 4.5);
      player.vel.set(0, 0, 0);
      hud.updateStats();
    },
    onToggleCam: () => player.toggleCameraMode(),
    onToggleDayNight: () => {
      const night = world.toggleDayNight();
      if (dayBtn) dayBtn.textContent = night ? '🌙 Night' : '☀️ Day';
    },
    onRotate: () => player.rotatePlacement(),
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  let lastTime = performance.now();
  function animate(now: number): void {
    requestAnimationFrame(animate);
    const dt = (now - lastTime) / 1000;
    lastTime = now;
    player.update(dt);
    hud.updateFrame();
    renderer.render(world.scene, camera);
  }

  requestAnimationFrame(animate);
}

bootstrap();
