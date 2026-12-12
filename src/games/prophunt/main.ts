import * as THREE from 'three';
import { DEFAULT_AVATAR_CONFIG } from '../../shared/avatar/catalog';
import { AvatarConfig } from '../../shared/avatar/types';
import { CYCLE_SEC, HIDE_SEC, SEEK_SEC } from './catalog';
import { buildPropMesh } from './models/propModels';
import { createInitialGameState, saveProgress } from './state/gameState';
import { PropHuntInput } from './systems/input';
import { PropHuntMultiplayer } from './systems/multiplayer';
import { PropHuntHUD } from './ui/hud';
import { buildPropHuntArena } from './world/arena';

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

function initPropHunt(): void {
    const state = createInitialGameState();
    const { name: localName, avatarConfig: localAvatarCfg } = readLocalPlayerInfo();

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 180);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    document.body.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x334155, 0.95));
    const dirLight = new THREE.DirectionalLight(0xffffff, 1.0);
    dirLight.position.set(18, 35, 22);
    dirLight.castShadow = true;
    scene.add(dirLight);

    const arena = buildPropHuntArena(scene);
    state.playerPos.copy(arena.hiderSpawn);

    let localPropMesh = buildPropMesh(state.propType);
    scene.add(localPropMesh);

    const setPropType = (id: typeof state.propType) => {
        if (state.role !== 'hider' || state.caught) return;
        state.propType = id;
        scene.remove(localPropMesh);
        localPropMesh = buildPropMesh(id);
        scene.add(localPropMesh);
    };

    let yaw = 0;
    let pitch = 0.2;
    let velY = 0;
    let grounded = true;
    let remoteAliveHiders = 0;

    const multiplayer = new PropHuntMultiplayer(
        scene,
        localName,
        localAvatarCfg,
        (realCount, aliveHiders) => {
            state.realPlayerCount = realCount;
            remoteAliveHiders = aliveHiders;
        },
        () => {
            if (state.role === 'hider' && !state.caught) {
                state.caught = true;
                localPropMesh.visible = false;
            }
        },
    );

    const input = new PropHuntInput(renderer.domElement);
    const hud = new PropHuntHUD(setPropType);
    document.getElementById('ph-loading')?.remove();

    renderer.domElement.addEventListener('click', () => {
        if (!input.isMobile && document.pointerLockElement !== renderer.domElement) {
            renderer.domElement.requestPointerLock?.();
        }
    });

    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });

    let lastTime = performance.now();
    const animate = () => {
        requestAnimationFrame(animate);
        const now = performance.now();
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;

        const cycleIdx = Math.floor(Date.now() / 1000 / CYCLE_SEC);
        const secInCycle = (Date.now() / 1000) % CYCLE_SEC;
        const prevPhase = state.phase;

        if (secInCycle < HIDE_SEC) {
            state.phase = 'hide';
            state.phaseTimeRemainingSec = HIDE_SEC - secInCycle;
            if (prevPhase === 'intermission') {
                state.caught = false;
                state.locked = false;
                state.role = (cycleIdx + multiplayer.localId.charCodeAt(multiplayer.localId.length - 1)) % 4 === 0 ? 'seeker' : 'hider';
                state.playerPos.copy(state.role === 'seeker' ? arena.seekerSpawn : arena.hiderSpawn);
                localPropMesh.visible = state.role === 'hider';
            }
        } else if (secInCycle < HIDE_SEC + SEEK_SEC) {
            state.phase = 'seek';
            state.phaseTimeRemainingSec = HIDE_SEC + SEEK_SEC - secInCycle;
        } else {
            state.phase = 'intermission';
            state.phaseTimeRemainingSec = CYCLE_SEC - secInCycle;
            if (prevPhase === 'seek') {
                if (state.role === 'hider' && !state.caught) {
                    state.wins += 1;
                    state.coins += 50;
                    saveProgress(state);
                }
            }
        }

        const inp = input.poll();
        yaw += inp.yawDelta;
        pitch = Math.max(-0.9, Math.min(1.1, pitch + inp.pitchDelta));

        if (inp.lockToggle && state.role === 'hider' && !state.caught) {
            state.locked = !state.locked;
        }

        const canMove = !state.caught && !(state.role === 'seeker' && state.phase === 'hide') && !state.locked;
        if (canMove) {
            const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
            const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
            const move = new THREE.Vector3().addScaledVector(forward, -inp.moveZ).addScaledVector(right, inp.moveX);
            if (move.lengthSq() > 0.001) {
                move.normalize().multiplyScalar(8.5 * dt);
                const nx = Math.max(-arena.bounds, Math.min(arena.bounds, state.playerPos.x + move.x));
                const nz = Math.max(-arena.bounds, Math.min(arena.bounds, state.playerPos.z + move.z));
                const testBox = new THREE.Box3(
                    new THREE.Vector3(nx - 0.5, state.playerPos.y + 0.1, nz - 0.5),
                    new THREE.Vector3(nx + 0.5, state.playerPos.y + 1.6, nz + 0.5),
                );
                if (!arena.obstacles.some((o) => o.box.intersectsBox(testBox))) {
                    state.playerPos.x = nx;
                    state.playerPos.z = nz;
                }
            }

            if (inp.jump && grounded) {
                velY = 9.5;
                grounded = false;
            }
            velY -= 24 * dt;
            state.playerPos.y += velY * dt;
            if (state.playerPos.y <= 0) {
                state.playerPos.y = 0;
                velY = 0;
                grounded = true;
            }
        }

        // Seeker tag action
        if (inp.action && state.role === 'seeker' && state.phase === 'seek') {
            for (const rp of multiplayer.getRemoteList()) {
                if (rp.state.role === 'hider' && !rp.state.caught) {
                    const dist = state.playerPos.distanceTo(rp.root.position);
                    if (dist < 3.6) {
                        multiplayer.broadcastTag(rp.state.id);
                        state.coins += 25;
                        saveProgress(state);
                    }
                }
            }
        }

        localPropMesh.position.copy(state.playerPos);
        if (!state.locked) {
            localPropMesh.rotation.y = yaw;
        }
        localPropMesh.visible = state.role === 'hider' && !state.caught;

        if (state.role === 'hider' && !state.caught) {
            // 3rd person camera for Hider
            const camOffset = new THREE.Vector3(Math.sin(yaw) * 4.5, 2.2 + pitch * 2.0, Math.cos(yaw) * 4.5);
            camera.position.copy(state.playerPos).add(camOffset);
            camera.lookAt(state.playerPos.x, state.playerPos.y + 0.9, state.playerPos.z);
        } else {
            // 1st person camera for Seeker or Spectator
            camera.position.set(state.playerPos.x, state.playerPos.y + 1.7, state.playerPos.z);
            camera.rotation.order = 'YXZ';
            camera.rotation.y = yaw;
            camera.rotation.x = pitch;
        }

        state.aliveHidersCount = (state.role === 'hider' && !state.caught ? 1 : 0) + remoteAliveHiders;
        multiplayer.trackLocal(state.playerPos, localPropMesh.rotation.y, state.role, state.propType, state.caught);
        hud.update(state);
        renderer.render(scene, camera);
    };

    animate();
}

initPropHunt();
