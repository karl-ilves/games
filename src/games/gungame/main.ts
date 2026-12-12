import * as THREE from 'three';
import { getCurrentUserProfile } from '../../auth';
import { AvatarRig } from '../../shared/avatar/AvatarRig';
import { avatarService } from '../../shared/avatar/AvatarService';
import { WEAPON_CATALOG } from './catalog';
import { CombatEffects } from './effects/combatEffects';
import { buildViewWeapon } from './models/weaponModels';
import { advancePlayerWeapon, computeNpcCount, createInitialGameState, pushKillFeed } from './state/gameState';
import { BulletSystem } from './systems/bulletSystem';
import { CombatSystem } from './systems/combatSystem';
import { BotEntity, collidesWithObstacles, spawnBots, syncNpcCount, updateBots } from './systems/enemyAI';
import { GunGameInput } from './systems/input';
import { GunGameMultiplayer } from './systems/multiplayer';
import { GunGameHUD } from './ui/hud';
import { buildArena } from './world/arena';
import { buildGunHub } from './world/gunHub';

export function startGunGame(): () => void {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f172a);
    scene.fog = new THREE.Fog(0x0f172a, 35, 110);

    const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 200);
    scene.add(camera);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.domElement.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block;z-index:10;';
    document.body.appendChild(renderer.domElement);

    const arena = buildArena(scene);
    const hub = buildGunHub(scene);
    const state = createInitialGameState();
    const effects = new CombatEffects(scene);
    const bullets = new BulletSystem(scene);
    const combat = new CombatSystem(effects, bullets);
    const input = new GunGameInput(renderer.domElement);
    const bots: BotEntity[] = spawnBots(scene, arena.spawnPoints);
    syncNpcCount(bots, state.npcCount);

    const prof = getCurrentUserProfile();
    const localName = prof?.username || 'Mängija';
    const localAvatarCfg = avatarService.getConfig();
    const localRig = new AvatarRig(localAvatarCfg);
    scene.add(localRig.rootGroup);

    let viewWeapon = buildViewWeapon(WEAPON_CATALOG[0]);
    viewWeapon.visible = false; // GunHubis pole relva
    camera.add(viewWeapon);

    const refreshWeaponModel = () => {
        camera.remove(viewWeapon);
        viewWeapon = buildViewWeapon(WEAPON_CATALOG[state.playerWeaponIndex]);
        viewWeapon.visible = state.mode === 'arena';
        camera.add(viewWeapon);
    };

    const playerPos = hub.spawnPoint.clone();
    let yaw = 0;
    let pitch = 0;
    let velY = 0;
    let grounded = true;

    const multiplayer = new GunGameMultiplayer(
        scene,
        localName,
        localAvatarCfg,
        (realCount) => {
            state.realPlayerCount = realCount;
            state.npcCount = computeNpcCount(realCount);
            syncNpcCount(bots, state.npcCount);
        },
        (ownerId, origin, dir, speed, color) => {
            bullets.spawnBullet(origin, dir, speed, color, ownerId, false, 0, '');
        },
        (damage, attackerName, weaponName) => {
            if (state.mode !== 'arena' || state.gameOver) return;
            state.playerHp -= damage;
            if (state.playerHp <= 0) {
                state.playerHp = state.playerMaxHp;
                state.playerDeaths += 1;
                const sp = arena.spawnPoints[Math.floor(Math.random() * arena.spawnPoints.length)];
                playerPos.set(sp.x, 0, sp.z);
                pushKillFeed(state, `${attackerName} [${weaponName}] -> Sina`);
            }
        },
    );

    const enterArena = () => {
        state.mode = 'arena';
        state.gameOver = false;
        state.winnerName = null;
        state.playerHp = state.playerMaxHp;
        state.playerWeaponIndex = state.selectedStartWeaponIndex;
        const sp = arena.spawnPoints[Math.floor(Math.random() * arena.spawnPoints.length)];
        playerPos.set(sp.x, 0, sp.z);
        localRig.rootGroup.visible = false; // First-person areenil
        refreshWeaponModel();
        input.setMode('arena');
        if (!input.isMobile) {
            renderer.domElement.requestPointerLock?.();
        }
    };

    const returnToHub = () => {
        state.mode = 'gunhub';
        state.gameOver = false;
        playerPos.copy(hub.spawnPoint);
        yaw = 0;
        pitch = 0;
        localRig.rootGroup.visible = true; // Avatar nähtav GunHubis
        viewWeapon.visible = false;
        input.setMode('gunhub');
    };

    renderer.domElement.addEventListener('click', () => {
        if (state.mode === 'arena' && !input.isMobile && document.pointerLockElement !== renderer.domElement) {
            renderer.domElement.requestPointerLock?.();
        }
    });

    const hud = new GunGameHUD(
        (idx) => { state.selectedStartWeaponIndex = idx; },
        enterArena,
        returnToHub,
    );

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

        if (!state.gameOver) {
            yaw += inp.yawDelta;
            pitch = Math.max(-1.2, Math.min(1.2, pitch + inp.pitchDelta));

            const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
            const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
            const move = new THREE.Vector3()
                .addScaledVector(forward, -inp.moveZ)
                .addScaledVector(right, inp.moveX);

            if (move.lengthSq() > 0) {
                move.normalize().multiplyScalar((state.mode === 'gunhub' ? 6.5 : 8.5) * dt);
                const nextPos = playerPos.clone().add(move);

                if (state.mode === 'gunhub') {
                    nextPos.x = Math.max(hub.center.x - hub.halfSize, Math.min(hub.center.x + hub.halfSize, nextPos.x));
                    nextPos.z = Math.max(hub.center.z - hub.halfSize, Math.min(hub.center.z + hub.halfSize, nextPos.z));
                    playerPos.copy(nextPos);
                } else {
                    nextPos.x = Math.max(-arena.bounds, Math.min(arena.bounds, nextPos.x));
                    nextPos.z = Math.max(-arena.bounds, Math.min(arena.bounds, nextPos.z));
                    if (!collidesWithObstacles(nextPos, 0.5, arena.obstacles)) {
                        playerPos.copy(nextPos);
                    }
                }
            }

            if (inp.jump && grounded) {
                velY = 7.2;
                grounded = false;
            }
            velY -= 18 * dt;
            playerPos.y += velY * dt;
            if (playerPos.y <= 0) {
                playerPos.y = 0;
                velY = 0;
                grounded = true;
            }

            if (state.mode === 'arena' && inp.firing) {
                combat.tryPlayerFire(camera, state, multiplayer);
            }

            updateBots(bots, playerPos, state.mode === 'arena', arena.obstacles, arena.spawnPoints, arena.bounds, dt, (_bot, origin, dir) => {
                bullets.spawnBullet(origin, dir, 70, 0xef4444, _bot.state.id, false, 10, 'NPC');
                if (state.mode === 'arena' && origin.distanceTo(playerPos) < 30 && Math.random() < 0.28) {
                    state.playerHp -= 10;
                    if (state.playerHp <= 0) {
                        state.playerHp = state.playerMaxHp;
                        state.playerDeaths += 1;
                        const sp = arena.spawnPoints[Math.floor(Math.random() * arena.spawnPoints.length)];
                        playerPos.set(sp.x, 0, sp.z);
                        pushKillFeed(state, `${_bot.state.name} -> Sina`);
                    }
                }
            });
        }

        bullets.update(
            dt,
            arena.obstacles,
            bots,
            multiplayer.getRemoteList(),
            (bot, bullet) => {
                bot.state.hp -= bullet.damage;
                if (bot.state.hp <= 0) {
                    bot.state.alive = false;
                    bot.state.deaths += 1;
                    bot.state.respawnTimer = 2.5;
                    bot.mesh.visible = false;
                    state.playerKills += 1;
                    pushKillFeed(state, `Sina [${bullet.weaponName}] -> ${bot.state.name}`);
                    if (!advancePlayerWeapon(state)) refreshWeaponModel();
                }
            },
            (rp, bullet) => {
                multiplayer.broadcastHit(rp.state.id, bullet.damage, bullet.weaponName);
                rp.state.hp -= bullet.damage;
                if (rp.state.hp <= 0) {
                    state.playerKills += 1;
                    pushKillFeed(state, `Sina [${bullet.weaponName}] -> ${rp.state.name}`);
                    if (!advancePlayerWeapon(state)) refreshWeaponModel();
                }
            },
        );

        localRig.rootGroup.position.copy(playerPos);
        localRig.rootGroup.rotation.y = yaw + Math.PI;

        if (state.mode === 'gunhub') {
            // GunHubis kolmanda isiku kaamera (mitte first-person), hiir vaba
            const camOffset = new THREE.Vector3(0, 2.9, 4.6).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
            camera.position.copy(playerPos).add(camOffset);
            camera.lookAt(playerPos.x, playerPos.y + 1.4, playerPos.z);
        } else {
            // Areenil first-person kaamera
            camera.position.set(playerPos.x, playerPos.y + 1.7, playerPos.z);
            camera.rotation.order = 'YXZ';
            camera.rotation.y = yaw;
            camera.rotation.x = pitch;
        }

        void multiplayer.trackLocal(state.mode, playerPos, yaw + Math.PI, state.playerWeaponIndex, state.playerHp, true);

        effects.update(dt);
        hud.update(state);
        renderer.render(scene, camera);
    };

    animate();

    return () => {
        cancelAnimationFrame(rafId);
        window.removeEventListener('resize', onResize);
        multiplayer.destroy();
        input.destroy();
        hud.destroy();
        renderer.dispose();
        renderer.domElement.remove();
    };
}
