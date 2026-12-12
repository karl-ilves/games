import * as THREE from 'three';
import { DEFAULT_AVATAR_CONFIG } from '../../shared/avatar/catalog';
import { AvatarConfig } from '../../shared/avatar/types';
import { friendService } from '../../shared/friends/friendService';
import { CYCLE_SEC, INTERMISSION_SEC, MAP_CATALOG, MAX_LAVA_HEIGHT, ROUND_DURATION_SEC } from './catalog';
friendService.autoTrackCurrentGame();
import { createInitialGameState, saveProgress } from './state/gameState';
import { LavaInput } from './systems/input';
import { LavaMultiplayer } from './systems/multiplayer';
import { PlayerPhysicsState, stepPlayerPhysics } from './systems/physics';
import { LavaHUD } from './ui/hud';
import { buildLavaArena } from './world/arena';

function readLocalPlayerInfo(): { name: string; avatarConfig: AvatarConfig } {
    let name = 'Player';
    let avatarConfig: AvatarConfig = { ...DEFAULT_AVATAR_CONFIG };
    try {
        const rawUser =
            localStorage.getItem('playard_current_user_profile') ||
            localStorage.getItem('playard_current_user') ||
            localStorage.getItem('playard_username');
        if (rawUser) {
            name = rawUser.startsWith('{') ? String(JSON.parse(rawUser)?.username || 'Player') : rawUser;
        }
        const avatarKey = Object.keys(localStorage).find((k) => k.startsWith('playard_avatar_'));
        if (avatarKey) {
            const parsedAv = JSON.parse(localStorage.getItem(avatarKey) || '{}');
            if (parsedAv && typeof parsedAv === 'object') {
                avatarConfig = { ...DEFAULT_AVATAR_CONFIG, ...parsedAv };
            }
        }
    } catch {
        // ignore
    }
    return { name, avatarConfig };
}

function initFloorIsLava(): void {
    const state = createInitialGameState();
    const { name: localName, avatarConfig: localAvatarCfg } = readLocalPlayerInfo();

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 220);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    document.body.appendChild(renderer.domElement);

    const hemi = new THREE.HemisphereLight(0xffffff, 0x334155, 0.9);
    scene.add(hemi);
    const dirLight = new THREE.DirectionalLight(0xfff7ed, 1.1);
    dirLight.position.set(20, 45, 25);
    dirLight.castShadow = true;
    scene.add(dirLight);

    let arena = buildLavaArena(scene, state.selectedMapId);
    state.playerPos.set(
        arena.spawnPoint.x + (Math.random() - 0.5) * 8,
        arena.spawnPoint.y,
        arena.spawnPoint.z + (Math.random() - 0.5) * 4,
    );
    const phys: PlayerPhysicsState = { velocityY: 0, grounded: true };
    let yaw = 0;
    let pitch = 0;
    let remoteAliveCount = 0;

    const multiplayer = new LavaMultiplayer(scene, localName, localAvatarCfg, (realCount, aliveRemotes) => {
        state.realPlayerCount = realCount;
        remoteAliveCount = aliveRemotes;
        state.alivePlayerCount = (state.alive ? 1 : 0) + remoteAliveCount;
    });

    const input = new LavaInput(renderer.domElement);
    const hud = new LavaHUD();
    document.getElementById('lava-loading')?.remove();

    renderer.domElement.addEventListener('click', () => {
        if (!input.isMobile && document.pointerLockElement !== renderer.domElement) {
            renderer.domElement.requestPointerLock?.();
        }
    });

    const onResize = () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('resize', onResize);

    let lastTime = performance.now();
    let roundStartMs = Date.now() - Math.max(0, ((Date.now() / 1000) % CYCLE_SEC) - INTERMISSION_SEC) * 1000;
    let intermissionUntilMs = ((Date.now() / 1000) % CYCLE_SEC) < INTERMISSION_SEC
        ? Date.now() + (INTERMISSION_SEC - ((Date.now() / 1000) % CYCLE_SEC)) * 1000
        : 0;

    const animate = () => {
        requestAnimationFrame(animate);
        const now = performance.now();
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;

        const nowMs = Date.now();
        const prevPhase = state.phase;

        if (nowMs < intermissionUntilMs) {
            state.phase = 'intermission';
            state.phaseTimeRemainingSec = (intermissionUntilMs - nowMs) / 1000;
            state.lavaHeight = -0.6;
        } else {
            if (prevPhase === 'intermission') {
                roundStartMs = nowMs;
            }
            state.phase = 'round_active';
            const elapsed = (nowMs - roundStartMs) / 1000;
            state.phaseTimeRemainingSec = Math.max(0, ROUND_DURATION_SEC - elapsed);
            state.lavaHeight = -0.6 + (elapsed / ROUND_DURATION_SEC) * MAX_LAVA_HEIGHT;

            if (elapsed >= ROUND_DURATION_SEC || (elapsed > 2 && state.alivePlayerCount === 0)) {
                if (state.alive) {
                    state.wins += 1;
                    state.coins += 50;
                    saveProgress(state);
                }
                state.alive = true;
                state.playerPos.copy(arena.spawnPoint);
                phys.velocityY = 0;
                state.lavaHeight = -0.6;
                intermissionUntilMs = nowMs + INTERMISSION_SEC * 1000;
                const nextMap = MAP_CATALOG[(MAP_CATALOG.findIndex((m) => m.id === state.selectedMapId) + 1) % MAP_CATALOG.length].id;
                state.selectedMapId = nextMap;
                scene.remove(arena.group);
                arena = buildLavaArena(scene, state.selectedMapId);
            }
        }

        arena.lavaMesh.position.y = state.lavaHeight;

        const inp = input.poll();
        yaw += inp.yawDelta;
        pitch = Math.max(-1.2, Math.min(1.2, pitch + inp.pitchDelta));

        if (state.alive) {
            const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
            const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
            const move = new THREE.Vector3().addScaledVector(forward, -inp.moveZ).addScaledVector(right, inp.moveX);
            if (move.lengthSq() > 0.001) move.normalize();

            stepPlayerPhysics(state.playerPos, phys, move, inp.jump, arena.platforms, arena.bounds, dt);
            state.heightMeters = Math.max(0, state.playerPos.y);
            state.bestHeightMeters = Math.max(state.bestHeightMeters, state.heightMeters);

            if (state.phase === 'round_active' && state.playerPos.y < state.lavaHeight + 0.15) {
                state.alive = false;
            }
        }

        state.alivePlayerCount = (state.alive ? 1 : 0) + remoteAliveCount;

        if (state.alive) {
            camera.position.set(state.playerPos.x, state.playerPos.y + 1.7, state.playerPos.z);
        } else {
            const specY = Math.max(12, state.lavaHeight + 10);
            camera.position.set(Math.sin(now * 0.0003) * 24, specY, Math.cos(now * 0.0003) * 24);
        }
        camera.rotation.order = 'YXZ';
        camera.rotation.y = yaw;
        camera.rotation.x = pitch;

        multiplayer.trackLocal(state.playerPos, yaw + Math.PI, state.alive);
        hud.update(state);
        renderer.render(scene, camera);
    };

    animate();
}

initFloorIsLava();
