import * as THREE from 'three';
import { WEAPON_CATALOG } from './catalog';
import { CombatEffects } from './effects/combatEffects';
import { buildViewWeapon } from './models/weaponModels';
import { createInitialGameState, pushKillFeed } from './state/gameState';
import { CombatSystem } from './systems/combatSystem';
import { BotEntity, collidesWithObstacles, spawnBots, updateBots } from './systems/enemyAI';
import { GunGameInput } from './systems/input';
import { GunGameHUD } from './ui/hud';
import { buildArena } from './world/arena';

export function startGunGame(): () => void {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f172a);
    scene.fog = new THREE.Fog(0x0f172a, 30, 85);

    const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 160);
    scene.add(camera);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.domElement.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block;z-index:10;';
    document.body.appendChild(renderer.domElement);

    const arena = buildArena(scene);
    const state = createInitialGameState();
    const effects = new CombatEffects(scene);
    const combat = new CombatSystem(effects);
    const input = new GunGameInput(renderer.domElement);
    const bots: BotEntity[] = spawnBots(scene, arena.spawnPoints);

    let viewWeapon = buildViewWeapon(WEAPON_CATALOG[0]);
    camera.add(viewWeapon);

    const playerPos = arena.spawnPoints[0].clone();
    let yaw = 0;
    let pitch = 0;
    let velY = 0;
    let grounded = true;

    const refreshWeaponModel = () => {
        camera.remove(viewWeapon);
        viewWeapon = buildViewWeapon(WEAPON_CATALOG[state.playerWeaponIndex]);
        camera.add(viewWeapon);
    };

    const hud = new GunGameHUD(() => {
        if (state.gameOver) {
            Object.assign(state, createInitialGameState());
            refreshWeaponModel();
        }
        state.started = true;
        if (!input.isMobile) {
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
    let rafId = 0;

    const animate = () => {
        rafId = requestAnimationFrame(animate);
        const now = performance.now();
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;

        const inp = input.poll();

        if (state.started && !state.gameOver) {
            state.matchTimeSec += dt;
            yaw += inp.yawDelta;
            pitch = Math.max(-1.35, Math.min(1.35, pitch + inp.pitchDelta));

            const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
            const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
            const move = new THREE.Vector3()
                .addScaledVector(forward, -inp.moveZ)
                .addScaledVector(right, inp.moveX);

            if (move.lengthSq() > 0) {
                move.normalize().multiplyScalar(8.5 * dt);
                const nextPos = playerPos.clone().add(move);
                nextPos.x = Math.max(-arena.bounds, Math.min(arena.bounds, nextPos.x));
                nextPos.z = Math.max(-arena.bounds, Math.min(arena.bounds, nextPos.z));
                if (!collidesWithObstacles(nextPos, 0.5, arena.obstacles)) {
                    playerPos.copy(nextPos);
                }
            }

            if (inp.jump && grounded) {
                velY = 7.2;
                grounded = false;
            }
            velY -= 18 * dt;
            playerPos.y += velY * dt;
            if (playerPos.y <= 1.7) {
                playerPos.y = 1.7;
                velY = 0;
                grounded = true;
            }

            if (inp.firing) {
                combat.tryPlayerFire(camera, bots, state, refreshWeaponModel);
            }

            updateBots(bots, playerPos, arena.obstacles, arena.spawnPoints, arena.bounds, dt, (bot, dist) => {
                if (Math.random() < Math.max(0.15, 0.55 - dist * 0.01)) {
                    state.playerHp -= 12;
                    if (state.playerHp <= 0) {
                        state.playerHp = state.playerMaxHp;
                        state.playerDeaths += 1;
                        const sp = arena.spawnPoints[Math.floor(Math.random() * arena.spawnPoints.length)];
                        playerPos.copy(sp);
                        pushKillFeed(state, `${bot.state.name} -> Sina`);
                    }
                }
            });
        }

        camera.position.copy(playerPos);
        camera.rotation.order = 'YXZ';
        camera.rotation.y = yaw;
        camera.rotation.x = pitch;

        effects.update(dt);
        hud.update(state);
        renderer.render(scene, camera);
    };

    animate();

    return () => {
        cancelAnimationFrame(rafId);
        window.removeEventListener('resize', onResize);
        input.destroy();
        hud.destroy();
        renderer.dispose();
        renderer.domElement.remove();
    };
}
