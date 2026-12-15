import * as THREE from 'three';
import { AvatarRig } from '../../shared/avatar/AvatarRig';
import { MatchPodium } from './world/podium';
import { DeathSpectateOverlay } from './ui/deathOverlay';
import { MiniDuelsModal } from './ui/miniDuelsModal';
import { DuelHUD } from './ui/duelHud';
import { DEFAULT_AVATAR_CONFIG } from '../../shared/avatar/catalog';
import { AvatarConfig } from '../../shared/avatar/types';
import { friendService } from '../../shared/friends/friendService';
import { MATCH_DURATION_SEC, UTILITY_CATALOG, WEAPON_CATALOG } from './catalog';
import { CombatEffects } from './effects/combatEffects';
import { buildViewUtility, buildViewWeapon } from './models/weaponModels';
import { advancePlayerWeapon, computeKillReward, computeNpcCount, createInitialGameState, pushKillFeed, saveWeaponProgress } from './state/gameState';
import { BulletSystem } from './systems/bulletSystem';
import { CombatSystem } from './systems/combatSystem';
import { assignBotTeams, BotEntity, collidesWithObstacles, killBot, spawnBots, syncBotTeamVisuals, syncNpcCount, updateBots } from './systems/enemyAI';
import { GunGameInput } from './systems/input';
import { GunGameMultiplayer } from './systems/multiplayer';
import { UtilitySystem } from './systems/utilitySystem';
import { WeaponsCrateModal } from './ui/crateModal';
import { GunGameHUD } from './ui/hud';
import { buildArena } from './world/arena';
import { buildGunHub } from './world/gunHub';

friendService.autoTrackCurrentGame();

function readLocalPlayerInfo(): { name: string; isOwner: boolean; avatarConfig: AvatarConfig } {
    let name = 'Player';
    let isOwner = false;
    let avatarConfig: AvatarConfig = { ...DEFAULT_AVATAR_CONFIG };
    try {
        const rawUser =
            localStorage.getItem('playard_current_user_profile') ||
            localStorage.getItem('playard_current_user') ||
            localStorage.getItem('playard_username');
        if (rawUser) {
            if (rawUser.startsWith('{')) {
                const parsed = JSON.parse(rawUser);
                if (parsed?.username) name = String(parsed.username);
                if (parsed?.role === 'owner' || name.trim().toLowerCase() === 'playard owner') {
                    isOwner = true;
                }
            } else {
                name = rawUser;
                if (name.trim().toLowerCase() === 'playard owner') isOwner = true;
            }
        }
        const avatarKey = Object.keys(localStorage).find((k) => k.startsWith('playard_avatar_'));
        if (avatarKey) {
            const parsedAv = JSON.parse(localStorage.getItem(avatarKey) || '{}');
            if (parsedAv && typeof parsedAv === 'object') {
                avatarConfig = { ...DEFAULT_AVATAR_CONFIG, ...parsedAv };
            }
        }
    } catch {
        // Kasuta vaikeväärtusi
    }
    return { name, isOwner, avatarConfig };
}

export function startGunGame(): () => void {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x020617);
    scene.fog = new THREE.Fog(0x020617, 35, 115);

    const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 200);
    scene.add(camera);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.domElement.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block;z-index:10;';
    document.body.appendChild(renderer.domElement);

    const CYCLE_SEC = 30 + 15 + 15 + MATCH_DURATION_SEC; // 360s
    const ROUND_KEY = 'playard_gungame_round_v1';
    const saveRoundState = (cycleIdx: number, mapId: string, gameMode: string) => {
        try {
            localStorage.setItem(ROUND_KEY, JSON.stringify({ cycleIdx, mapId, gameMode }));
        } catch { /* ignore */ }
    };
    const loadRoundState = (cycleIdx: number): { mapId: string; gameMode: string } | null => {
        try {
            const raw = localStorage.getItem(ROUND_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (parsed?.cycleIdx === cycleIdx && parsed.mapId && parsed.gameMode) {
                return { mapId: String(parsed.mapId), gameMode: String(parsed.gameMode) };
            }
        } catch { /* ignore */ }
        return null;
    };

    const initialCycleIdx = Math.floor(Date.now() / 1000 / CYCLE_SEC);
    const savedRound = loadRoundState(initialCycleIdx);
    const state = createInitialGameState();
    if (savedRound) {
        state.selectedMapId = savedRound.mapId as typeof state.selectedMapId;
        state.activeGameMode = savedRound.gameMode as typeof state.activeGameMode;
    }

    let arena = buildArena(scene, state.selectedMapId);
    const hub = buildGunHub(scene);
    const effects = new CombatEffects(scene);
    const podium = new MatchPodium(scene);
    document.getElementById('gg-loading')?.remove();
    let playerDead = false;
    let deathFallTimer = 0;
    let spectateTargetId: string | null = null;
    const deathOverlay = new DeathSpectateOverlay(
        () => {
            playerDead = false;
            deathFallTimer = 0;
            spectateTargetId = null;
            deathOverlay.hide();
            state.playerHp = state.playerMaxHp;
            const sp = arena.spawnPoints[Math.floor(Math.random() * arena.spawnPoints.length)];
            playerPos.set(sp.x, 0, sp.z);
            camera.rotation.z = 0;
            if (!input.isMobile) renderer.domElement.requestPointerLock?.();
        },
        () => {
            playerDead = false;
            deathFallTimer = 0;
            spectateTargetId = null;
            deathOverlay.hide();
            camera.rotation.z = 0;
            returnToHub();
        },
    );
    const bullets = new BulletSystem(scene);
    const utilities = new UtilitySystem(scene);
    const combat = new CombatSystem(effects, bullets);
    const input = new GunGameInput(renderer.domElement);
    const bots: BotEntity[] = spawnBots(scene, arena.spawnPoints);
    if (state.activeGameMode === 'team') {
        state.npcCount = Math.max(0, 12 - state.realPlayerCount);
        assignBotTeams(bots, state.localTeam);
    }
    syncNpcCount(bots, state.npcCount);

    const { name: localName, isOwner, avatarConfig: localAvatarCfg } = readLocalPlayerInfo();
    const cleanName = localName.trim().toLowerCase().replace(/^@/, '');
    if (isOwner || cleanName === 'playard owner' || cleanName === 'taavi') {
        state.unlockedWeaponIds = WEAPON_CATALOG.map((w) => w.id);
        state.unlockedUtilityIds = UTILITY_CATALOG.map((u) => u.id);
    }
    const localRig = new AvatarRig(localAvatarCfg);
    localRig.rootGroup.scale.setScalar(0.68);
    scene.add(localRig.rootGroup);

    let viewWeapon = buildViewWeapon(WEAPON_CATALOG[0]);
    viewWeapon.visible = false;
    camera.add(viewWeapon);

    let lastEquippedUtilityId = state.equippedUtilityId;
    let viewUtility = buildViewUtility(state.equippedUtilityId);
    viewUtility.visible = false;
    camera.add(viewUtility);
    let isChargingUtility = false;
    let utilityChargeProgress = 0;

    const refreshWeaponModel = () => {
        camera.remove(viewWeapon);
        viewWeapon = buildViewWeapon(WEAPON_CATALOG[state.playerWeaponIndex]);
        viewWeapon.visible = state.mode === 'arena' && state.activeSlot === 1;
        camera.add(viewWeapon);
    };

    const refreshUtilityModel = () => {
        camera.remove(viewUtility);
        lastEquippedUtilityId = state.equippedUtilityId;
        viewUtility = buildViewUtility(state.equippedUtilityId);
        viewUtility.visible = state.mode === 'arena' && state.activeSlot === 2;
        camera.add(viewUtility);
    };

    const playerPos = hub.spawnPoint.clone();
    let yaw = 0;
    let hubAvatarYaw = Math.PI;
    let pitch = 0;
    let velY = 0;
    let grounded = true;
    let walkPhase = 0;

    let matchEndsAt = Date.now() + MATCH_DURATION_SEC * 1000;
    let phaseEndsAt = Date.now() + 30_000;

    const multiplayer = new GunGameMultiplayer(
        scene,
        localName,
        localAvatarCfg,
        (realCount) => {
            state.realPlayerCount = realCount;
            state.npcCount = state.activeGameMode === 'team'
                ? Math.max(0, 12 - realCount)
                : computeNpcCount(realCount);
            syncNpcCount(bots, state.npcCount);
            const cIdx = Math.floor(Date.now() / 1000 / CYCLE_SEC);
            if (state.lobbyPhase === 'pre_match' || state.lobbyPhase === 'match_active') {
                multiplayer.broadcastRoundState(cIdx, state.selectedMapId, state.activeGameMode);
            }
        },
        (ownerId, origin, dir, speed, color) => {
            bullets.spawnBullet(origin, dir, speed, color, ownerId, false, 0, '');
        },
        (damage, attackerName, weaponName, attackerX, attackerZ, attackerId, isHeadshot) => {
            if (state.mode !== 'arena' || state.gameOver) return;
            state.playerHp -= damage;
            hud.triggerDamageFlash();
            if (attackerX !== undefined && attackerZ !== undefined) {
                hud.triggerDamageDirection(attackerX, attackerZ, playerPos.x, playerPos.z, yaw);
            }
            if (state.playerHp <= 0 && !playerDead) {
                state.playerHp = 0;
                playerDead = true;
                deathFallTimer = 1.0;
                spectateTargetId = attackerId || null;
                state.playerDeaths += 1;
                killStreak = 0;
                if (attackerId) {
                    multiplayer.broadcastKillCredit(attackerId, weaponName, !!isHeadshot);
                }
                document.exitPointerLock?.();
                if (!duelActive) deathOverlay.show(attackerName || 'Player');
                addKillFeed(`${attackerName} [${weaponName}] -> You`);
            }
        },
        (remoteEndsAt) => {
            if (remoteEndsAt > Date.now()) {
                matchEndsAt = remoteEndsAt;
            }
        },
        (remotePhase, remotePhaseEndsAt, remoteMapId) => {
            if (remotePhaseEndsAt > Date.now()) {
                state.lobbyPhase = remotePhase as typeof state.lobbyPhase;
                phaseEndsAt = remotePhaseEndsAt;
                if (remoteMapId && remoteMapId !== state.selectedMapId) {
                    state.selectedMapId = remoteMapId as typeof state.selectedMapId;
                    scene.remove(arena.group);
                    arena = buildArena(scene, state.selectedMapId);
                }
            }
        },
        (mapId, prevMapId) => {
            const m = mapId as typeof state.selectedMapId;
            if (prevMapId) {
                const pm = prevMapId as typeof state.selectedMapId;
                state.mapVotes[pm] = Math.max(0, (state.mapVotes[pm] ?? 1) - 1);
            }
            state.mapVotes[m] = (state.mapVotes[m] ?? 0) + 1;
        },
        (modeId, prevModeId) => {
            const m = modeId as typeof state.activeGameMode;
            if (prevModeId) {
                const pm = prevModeId as typeof state.activeGameMode;
                state.modeVotes[pm] = Math.max(0, (state.modeVotes[pm] ?? 1) - 1);
            }
            state.modeVotes[m] = (state.modeVotes[m] ?? 0) + 1;
        },
        (text) => {
            pushKillFeed(state, text);
        },
        (victimName, weaponName, isHeadshot) => {
            recordPlayerKill(weaponName, victimName, isHeadshot);
        },
        (cycleIdx, mapId, gameMode) => {
            const curCycle = Math.floor(Date.now() / 1000 / CYCLE_SEC);
            if (cycleIdx !== curCycle) return;
            if (mapId && mapId !== state.selectedMapId) {
                state.selectedMapId = mapId as typeof state.selectedMapId;
                scene.remove(arena.group);
                arena = buildArena(scene, state.selectedMapId);
            }
            if (gameMode && gameMode !== state.activeGameMode) {
                state.activeGameMode = gameMode as typeof state.activeGameMode;
                state.npcCount = state.activeGameMode === 'team'
                    ? Math.max(0, 12 - state.realPlayerCount)
                    : computeNpcCount(state.realPlayerCount);
                syncNpcCount(bots, state.npcCount);
                if (state.activeGameMode === 'team') {
                    assignBotTeams(bots, state.localTeam);
                }
            }
            saveRoundState(curCycle, state.selectedMapId, state.activeGameMode);
        },
    );

    utilities.onFlashbangExplode = (pos) => {
        multiplayer.broadcastFlashbang(pos, state.localTeam);
    };
    multiplayer.onRemoteFlashbang = (pos, team) => {
        if (state.mode !== 'arena') return;
        if (state.activeGameMode === 'team' && team === state.localTeam) return;
        utilities.applyRemoteFlashbang(pos, camera, playerPos);
    };
    multiplayer.onRemotePodium = (top3) => {
        podium.show(top3.map((e) => ({
            name: e.name,
            kills: e.kills,
            isLocal: e.name === localName,
            avatarConfig: e.name === localName ? localAvatarCfg : undefined,
        })));
    };

    let killStreak = 0;
    const addKillFeed = (text: string) => {
        pushKillFeed(state, text);
        multiplayer.broadcastKillFeed(text);
    };
    const recordPlayerKill = (weaponLabel: string, victimName: string, isHeadshot: boolean) => {
        killStreak += 1;
        effects.playStreakSound(killStreak);
        state.playerKills += 1;
        state.money += computeKillReward(isHeadshot, killStreak);
        saveWeaponProgress(state);
        addKillFeed(`You [${weaponLabel}${isHeadshot ? ' HS' : ''}] -> ${victimName}`);
        hud.showKillPopup(isHeadshot, killStreak);
    };

    const crateModal = new WeaponsCrateModal(
        state,
        () => {
            state.playerWeaponIndex = state.selectedStartWeaponIndex;
            state.ammoInMag = WEAPON_CATALOG[state.playerWeaponIndex].magSize;
            saveWeaponProgress(state);
        },
        () => effects.playCrateTickSound(),
        () => effects.playCrateWinSound(),
    );

    const enterArena = () => {
        crateModal.close();
        state.mode = 'arena';
        state.gameOver = false;
        state.winnerName = null;
        state.playerHp = state.playerMaxHp;
        state.matchTimeRemainingSec = MATCH_DURATION_SEC;
        state.playerWeaponIndex = state.selectedStartWeaponIndex;
        state.ammoInMag = WEAPON_CATALOG[state.playerWeaponIndex].magSize;
        state.isReloading = false;
        const sp = arena.spawnPoints[Math.floor(Math.random() * arena.spawnPoints.length)];
        playerPos.set(sp.x, 0, sp.z);
        localRig.rootGroup.visible = false;
        refreshWeaponModel();
        refreshUtilityModel();
        isChargingUtility = false;
        utilityChargeProgress = 0;
        utilities.clearTrajectoryPreview();
        input.setMode('arena');
        if (!input.isMobile) {
            Promise.resolve(renderer.domElement.requestPointerLock?.()).catch(() => {});
        }
    };

    const returnToHub = () => {
        state.mode = 'gunhub';
        state.gameOver = false;
        state.isReloading = false;
        if (typeof duelActive !== 'undefined') {
            duelActive = false;
            duelHud.hideAll();
        }
        playerPos.copy(hub.spawnPoint);
        yaw = 0;
        pitch = 0;
        localRig.rootGroup.visible = true;
        viewWeapon.visible = false;
        viewUtility.visible = false;
        isChargingUtility = false;
        utilityChargeProgress = 0;
        utilities.clearTrajectoryPreview();
        input.setMode('gunhub');
    };

    renderer.domElement.addEventListener('click', () => {
        if (state.mode === 'arena' && !podium.active && !playerDead && !input.isMobile && document.pointerLockElement !== renderer.domElement) {
            renderer.domElement.requestPointerLock?.();
        }
    });

    const duelHud = new DuelHUD();
    let duelActive = false;
    let duelPhase: 'loadout' | 'fight' | 'round_end' = 'loadout';
    let duelTimer = 0;
    let duelYourScore = 0;
    let duelEnemyScore = 0;

    const startDuelRound = () => {
        duelActive = true;
        duelPhase = 'loadout';
        duelTimer = 15;
        playerDead = false;
        deathFallTimer = 0;
        spectateTargetId = null;
        deathOverlay.hide();
        state.playerHp = state.playerMaxHp;
        camera.rotation.z = 0;
        enterArena();
        state.activeGameMode = 'team';
        assignBotTeams(bots, state.localTeam);
        syncBotTeamVisuals(bots, 'team', state.localTeam);

        // Pick the two farthest spawn points for maximum distance between teams
        let blueBase = new THREE.Vector3(-arena.bounds + 5, 0, -arena.bounds + 5);
        let redBase = new THREE.Vector3(arena.bounds - 5, 0, arena.bounds - 5);
        let maxDist = -1;
        for (let i = 0; i < arena.spawnPoints.length; i++) {
            for (let j = i + 1; j < arena.spawnPoints.length; j++) {
                const d = arena.spawnPoints[i].distanceToSquared(arena.spawnPoints[j]);
                if (d > maxDist) {
                    maxDist = d;
                    blueBase = arena.spawnPoints[i];
                    redBase = arena.spawnPoints[j];
                }
            }
        }
        const myBase = state.localTeam === 'blue' ? blueBase : redBase;
        playerPos.set(myBase.x, 0, myBase.z);
        for (const b of bots) {
            if (!b.enabled) continue;
            const bBase = b.state.team === 'blue' ? blueBase : redBase;
            b.state.position.set(bBase.x, 0, bBase.z);
            b.state.hp = b.state.maxHp;
            b.state.alive = true;
            b.state.dying = false;
            b.state.fallProgress = 0;
            b.mesh.rotation.set(0, b.state.yaw, 0);
            b.mesh.position.copy(b.state.position);
            b.mesh.visible = true;
        }
        document.exitPointerLock?.();
        duelHud.showWeaponPicker(state, (wIdx, uId) => {
            state.playerWeaponIndex = wIdx;
            state.selectedStartWeaponIndex = wIdx;
            state.ammoInMag = WEAPON_CATALOG[wIdx].magSize;
            (state as any).selectedUtilityId = uId;
            refreshWeaponModel();
            refreshUtilityModel();
            if (!input.isMobile) {
                Promise.resolve(renderer.domElement.requestPointerLock?.()).catch(() => {});
            }
        });
    };

    const miniDuelsModal = new MiniDuelsModal(localName, (cfg) => {
        state.activeGameMode = 'team';
        state.npcCount = Math.max(0, cfg.teamSize * 2 - cfg.realPlayers.length);
        syncNpcCount(bots, state.npcCount);
        assignBotTeams(bots, state.localTeam);
        duelYourScore = 0;
        duelEnemyScore = 0;
        duelHud.showSplash(() => startDuelRound());
    });

    const hud = new GunGameHUD(
        () => crateModal.open(),
        enterArena,
        returnToHub,
        (mapId) => {
            if (state.lobbyPhase !== 'map_vote') return;
            const prev = state.myVotedMap;
            if (prev === mapId) return;
            if (prev) {
                state.mapVotes[prev] = Math.max(0, (state.mapVotes[prev] ?? 1) - 1);
            }
            state.myVotedMap = mapId;
            state.mapVotes[mapId] = (state.mapVotes[mapId] ?? 0) + 1;
            multiplayer.broadcastMapVote(mapId, prev);
        },
        (modeId) => {
            if (state.lobbyPhase !== 'pre_match') return;
            const prev = state.myVotedMode;
            if (prev === modeId) return;
            if (prev) {
                state.modeVotes[prev] = Math.max(0, (state.modeVotes[prev] ?? 1) - 1);
            }
            state.myVotedMode = modeId;
            state.modeVotes[modeId] = (state.modeVotes[modeId] ?? 0) + 1;
            multiplayer.broadcastModeVote(modeId, prev);
        },
        () => miniDuelsModal.open(),
    );
    document.getElementById('gg-loading')?.remove();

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

        if (!state.gameOver && !duelActive) {
            const curCycle = Math.floor(Date.now() / 1000 / CYCLE_SEC);
            const secInCycle = (Date.now() / 1000) % CYCLE_SEC;
            const prevPhase = state.lobbyPhase;

            if (secInCycle < 30) {
                state.lobbyPhase = 'intermission';
                state.phaseTimeRemainingSec = 30 - secInCycle;
                if (prevPhase === 'match_active' && !duelActive) {
                    const top3 = state.leaderboard.slice(0, 3);
                    podium.show(top3.map((e) => ({
                        ...e,
                        avatarConfig: e.isLocal ? localAvatarCfg : undefined,
                    })));
                    multiplayer.broadcastPodium(top3.map((e) => ({ name: e.name, kills: e.kills })));
                    state.playerKills = 0;
                    killStreak = 0;
                    for (const b of bots) {
                        b.state.kills = 0;
                        b.state.deaths = 0;
                    }
                    if (state.mode === 'arena') {
                        document.exitPointerLock?.();
                    }
                }
            } else if (secInCycle < 45) {
                state.lobbyPhase = 'map_vote';
                state.phaseTimeRemainingSec = 45 - secInCycle;
                if (prevPhase !== 'map_vote') {
                    state.mapVotes = { neon_arena: 0, desert_base: 0, night_lab: 0 };
                    state.myVotedMap = null;
                }
            } else if (secInCycle < 60) {
                state.lobbyPhase = 'pre_match';
                state.phaseTimeRemainingSec = 60 - secInCycle;
                if (prevPhase === 'map_vote') {
                    const entries = Object.entries(state.mapVotes) as [typeof state.selectedMapId, number][];
                    entries.sort((a, b) => b[1] - a[1]);
                    state.selectedMapId = entries[0]?.[0] ?? 'neon_arena';
                    scene.remove(arena.group);
                    arena = buildArena(scene, state.selectedMapId);
                    state.modeVotes = { ffa: 0, team: 0, random: 0 };
                    state.myVotedMode = null;
                    saveRoundState(curCycle, state.selectedMapId, state.activeGameMode);
                    multiplayer.broadcastRoundState(curCycle, state.selectedMapId, state.activeGameMode);
                }
            } else {
                state.lobbyPhase = 'match_active';
                state.matchTimeRemainingSec = CYCLE_SEC - secInCycle;
                state.phaseTimeRemainingSec = state.matchTimeRemainingSec;
                if (prevPhase !== 'match_active') {
                    const existing = loadRoundState(curCycle);
                    if (existing && prevPhase !== 'pre_match') {
                        if (existing.mapId !== state.selectedMapId) {
                            state.selectedMapId = existing.mapId as typeof state.selectedMapId;
                            scene.remove(arena.group);
                            arena = buildArena(scene, state.selectedMapId);
                        }
                        state.activeGameMode = existing.gameMode as typeof state.activeGameMode;
                    } else {
                        const mEntries = Object.entries(state.modeVotes) as [typeof state.activeGameMode, number][];
                        mEntries.sort((a, b) => b[1] - a[1]);
                        let chosenMode: string = mEntries[0]?.[0] ?? 'ffa';
                        if (chosenMode === 'random') {
                            chosenMode = curCycle % 2 === 0 ? 'ffa' : 'team';
                        }
                        state.activeGameMode = chosenMode as typeof state.activeGameMode;
                    }
                    state.localTeam = multiplayer.localId.charCodeAt(multiplayer.localId.length - 1) % 2 === 0 ? 'blue' : 'red';
                    state.npcCount = state.activeGameMode === 'team'
                        ? Math.max(0, 12 - state.realPlayerCount)
                        : computeNpcCount(state.realPlayerCount);
                    syncNpcCount(bots, state.npcCount);
                    assignBotTeams(bots, state.localTeam);
                    saveRoundState(curCycle, state.selectedMapId, state.activeGameMode);
                    multiplayer.broadcastRoundState(curCycle, state.selectedMapId, state.activeGameMode);
                }
            }

            if (state.mode === 'arena') {
                yaw += inp.yawDelta;
                pitch = Math.max(-1.2, Math.min(1.2, pitch + inp.pitchDelta));
            }

            const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
            const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
            const move = new THREE.Vector3().addScaledVector(forward, -inp.moveZ).addScaledVector(right, inp.moveX);

            const isMoving = move.lengthSq() > 0.001;
            if (isMoving) {
                move.normalize();
                if (state.mode === 'gunhub') {
                    const targetYaw = Math.atan2(move.x, move.z);
                    let diff = targetYaw - hubAvatarYaw;
                    while (diff > Math.PI) diff -= Math.PI * 2;
                    while (diff < -Math.PI) diff += Math.PI * 2;
                    hubAvatarYaw += diff * Math.min(1, dt * 12);
                    walkPhase += dt * 10;
                }

                move.multiplyScalar((state.mode === 'gunhub' ? 6.8 : 8.5) * dt);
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

            const swing = isMoving ? Math.sin(walkPhase) * 0.55 : 0;
            localRig.bones.leftLeg.rotation.x = swing;
            localRig.bones.rightLeg.rotation.x = -swing;
            localRig.bones.leftArm.rotation.x = -swing * 0.7;
            localRig.bones.rightArm.rotation.x = swing * 0.7;

            if (inp.jump && grounded) {
                velY = 7.2;
                grounded = false;
                effects.playJumpSound();
            }
            velY -= 18 * dt;
            playerPos.y += velY * dt;
            if (playerPos.y <= 0) {
                playerPos.y = 0;
                velY = 0;
                grounded = true;
            }

            if (state.mode === 'arena' && !podium.active && !(duelActive && duelPhase === 'loadout')) {
                if (inp.reload) combat.startReload(state);
                let shouldFire = inp.firing;
                if (!shouldFire && inp.autoFire) {
                    const camOrigin = new THREE.Vector3();
                    const camDir = new THREE.Vector3();
                    camera.getWorldPosition(camOrigin);
                    camera.getWorldDirection(camDir);
                    const ray = new THREE.Raycaster(camOrigin, camDir, 0.5, 90);
                    ray.camera = camera;
                    const isTeam = state.activeGameMode === 'team';
                    const targets = [
                        ...bots.filter((b) => b.enabled && b.state.alive && !b.state.dying && (!isTeam || b.state.team !== state.localTeam)).map((b) => b.mesh),
                        ...multiplayer.getRemoteList().filter((r) => r.state.alive && r.state.mode === 'arena' && (!isTeam || r.state.team !== state.localTeam)).map((r) => r.rig.rootGroup),
                    ];
                    if (targets.length > 0 && ray.intersectObjects(targets, true).length > 0) {
                        shouldFire = true;
                    }
                }
                if (state.equippedUtilityId !== lastEquippedUtilityId) {
                    refreshUtilityModel();
                }
                if (inp.slotSelect) {
                    state.activeSlot = inp.slotSelect;
                    if (state.activeSlot === 1) {
                        isChargingUtility = false;
                        utilityChargeProgress = 0;
                        utilities.clearTrajectoryPreview();
                    }
                }
                viewWeapon.visible = state.activeSlot === 1;
                viewUtility.visible = state.activeSlot === 2;

                if (inp.useUtility) {
                    if (utilities.tryUseUtility(camera, state)) {
                        state.activeSlot = 1;
                        isChargingUtility = false;
                        utilityChargeProgress = 0;
                        utilities.clearTrajectoryPreview();
                    }
                } else if (state.activeSlot === 2) {
                    if (inp.firing) {
                        if (state.utilityCooldownSec <= 0) {
                            if (state.equippedUtilityId === 'medkit') {
                                if (utilities.tryUseUtility(camera, state)) {
                                    state.activeSlot = 1;
                                }
                            } else {
                                isChargingUtility = true;
                                utilityChargeProgress = Math.min(1, utilityChargeProgress + dt * 4.5);
                                utilities.updateTrajectoryPreview(camera, state.equippedUtilityId, true);
                            }
                        } else {
                            isChargingUtility = false;
                            utilityChargeProgress = Math.max(0, utilityChargeProgress - dt * 6);
                            utilities.clearTrajectoryPreview();
                        }
                    } else if (isChargingUtility) {
                        isChargingUtility = false;
                        utilityChargeProgress = 0;
                        utilities.clearTrajectoryPreview();
                        if (utilities.tryUseUtility(camera, state)) {
                            state.activeSlot = 1;
                        }
                    } else {
                        utilityChargeProgress = Math.max(0, utilityChargeProgress - dt * 6);
                        utilities.clearTrajectoryPreview();
                    }

                    const bob = isMoving ? Math.sin(walkPhase) * 0.01 : 0;
                    viewUtility.position.set(
                        0.28 + utilityChargeProgress * 0.08,
                        -0.24 + bob + utilityChargeProgress * 0.09,
                        -0.45 + utilityChargeProgress * 0.24,
                    );
                    viewUtility.rotation.set(
                        utilityChargeProgress * 0.65,
                        0,
                        -utilityChargeProgress * 0.22,
                    );
                } else if (state.activeSlot === 1) {
                    isChargingUtility = false;
                    utilityChargeProgress = 0;
                    utilities.clearTrajectoryPreview();
                    if (shouldFire) {
                        combat.tryPlayerFire(camera, state, multiplayer);
                    }
                }
                combat.update(dt, state, viewWeapon, inp.aiming && state.activeSlot === 1);
                const targetFov = inp.aiming && state.activeSlot === 1 && !state.isReloading ? 50 : 75;
                if (Math.abs(camera.fov - targetFov) > 0.05) {
                    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 14);
                    camera.updateProjectionMatrix();
                }
            } else if (Math.abs(camera.fov - 75) > 0.05) {
                camera.fov = 75;
                camera.updateProjectionMatrix();
            }

            utilities.update(dt, state, playerPos, camera, bots, multiplayer, (bot, weaponLabel) => {
                recordPlayerKill(weaponLabel, bot.state.name, false);
            });

            if (!(duelActive && duelPhase === 'loadout')) {
                updateBots(bots, playerPos, state.mode === 'arena' && !podium.active && !playerDead, arena.obstacles, arena.spawnPoints, arena.bounds, dt, (bot, origin, dir) => {
                    bullets.spawnBullet(origin, dir, 48, 0xff3b30, bot.state.id, false, 10, 'NPC');
                }, state.activeGameMode, state.localTeam, !duelActive);
            }
        }

        bullets.update(
            dt,
            arena.obstacles,
            bots,
            multiplayer.getRemoteList(),
            (bot, bullet, isHeadshot) => {
                if (bullet.ownerId === bot.state.id) return;
                if (!bullet.isLocal) {
                    const shooter = bots.find((b) => b.state.id === bullet.ownerId);
                    if (state.activeGameMode === 'team' && shooter?.state.team === bot.state.team) return;
                    bot.state.hp -= bullet.damage;
                    effects.spawnHitSparks(bullet.position, 0xfacc15, 6);
                    if (bot.state.hp <= 0) {
                        killBot(bot);
                        if (shooter) shooter.state.kills += 1;
                        if (playerDead && spectateTargetId === bot.state.id && shooter) {
                            spectateTargetId = shooter.state.id;
                            deathOverlay.show(shooter.state.name);
                        }
                        addKillFeed(`${shooter?.state.name ?? 'NPC'} -> ${bot.state.name}`);
                    }
                    return;
                }
                if (state.activeGameMode === 'team' && bot.state.team === state.localTeam) return;
                hud.triggerHitmarker();
                effects.playHitSound();
                effects.spawnHitSparks(bullet.position, isHeadshot ? 0xef4444 : 0xfacc15, isHeadshot ? 12 : 8);
                const dmg = isHeadshot ? bullet.damage * 2 : bullet.damage;
                bot.state.hp -= dmg;
                if (bot.state.hp <= 0) {
                    killBot(bot);
                    recordPlayerKill(bullet.weaponName, bot.state.name, isHeadshot);
                }
            },
            (rp, bullet, isHeadshot) => {
                if (state.activeGameMode === 'team' && rp.state.team === state.localTeam) return;
                hud.triggerHitmarker();
                effects.playHitSound();
                effects.spawnHitSparks(bullet.position, isHeadshot ? 0xef4444 : 0x38bdf8, isHeadshot ? 12 : 8);
                const dmg = isHeadshot ? bullet.damage * 2 : bullet.damage;
                multiplayer.broadcastHit(rp.state.id, dmg, bullet.weaponName, playerPos.x, playerPos.z, isHeadshot);
            },
            (state.mode === 'arena' && !playerDead) ? playerPos : undefined,
            (bullet) => {
                if (state.mode !== 'arena' || state.gameOver) return;
                const shooter = bots.find((b) => b.state.id === bullet.ownerId);
                if (state.activeGameMode === 'team' && shooter?.state.team === state.localTeam) return;
                state.playerHp -= bullet.damage;
                hud.triggerDamageFlash();
                if (shooter) {
                    hud.triggerDamageDirection(shooter.state.position.x, shooter.state.position.z, playerPos.x, playerPos.z, yaw);
                }
                if (state.playerHp <= 0 && !playerDead) {
                    state.playerHp = 0;
                    playerDead = true;
                    deathFallTimer = 1.0;
                    spectateTargetId = shooter?.state.id || null;
                    state.playerDeaths += 1;
                    killStreak = 0;
                    if (shooter) shooter.state.kills += 1;
                    document.exitPointerLock?.();
                    if (!duelActive) deathOverlay.show(shooter?.state.name ?? 'NPC');
                    addKillFeed(`${shooter?.state.name ?? 'NPC'} -> You`);
                }
            },
        );

        syncBotTeamVisuals(bots, state.activeGameMode, state.localTeam);
        multiplayer.syncRemoteTeamVisuals(state.activeGameMode === 'team', state.localTeam);
        multiplayer.updateRemoteAnimations(dt);

        state.leaderboard = [
            { name: localName, kills: state.playerKills, isLocal: true },
            ...multiplayer.getRemoteList().map((r) => ({ name: r.state.name || 'Player', kills: r.state.kills ?? 0, isLocal: false })),
            ...bots.filter((b) => b.enabled).map((b) => ({ name: b.state.name, kills: b.state.kills, isLocal: false })),
        ].sort((a, b) => b.kills - a.kills || a.name.localeCompare(b.name));

        localRig.rootGroup.position.copy(playerPos);
        localRig.rootGroup.rotation.y = state.mode === 'gunhub' ? hubAvatarYaw : yaw + Math.PI;

        if (podium.active) {
            arena.group.visible = false;
            (hub as any).visible = false;
            viewWeapon.visible = false;
            viewUtility.visible = false;
            const stillShowing = podium.update(dt, camera);
            if (!stillShowing) {
                arena.group.visible = true;
                (hub as any).visible = true;
                if (state.mode === 'arena') returnToHub();
            }
        } else if (playerDead) {
            viewWeapon.visible = false;
            viewUtility.visible = false;
            if (deathFallTimer > 0) {
                deathFallTimer = Math.max(0, deathFallTimer - dt);
            }
            if (deathFallTimer <= 0) {
                camera.rotation.z = 0;
                const botTarget = bots.find((b) => b.state.id === spectateTargetId);
                const remoteTarget = multiplayer.getRemoteList().find((r) => r.state.id === spectateTargetId);
                const tPos = botTarget?.state.position || remoteTarget?.rig.rootGroup.position;
                const tYaw = botTarget?.state.yaw ?? remoteTarget?.rig.rootGroup.rotation.y ?? 0;
                if (tPos) {
                    camera.position.set(
                        tPos.x - Math.sin(tYaw) * 4.2,
                        tPos.y + 2.6,
                        tPos.z - Math.cos(tYaw) * 4.2,
                    );
                    camera.lookAt(tPos.x, tPos.y + 1.3, tPos.z);
                }
            } else {
                const fallT = 1 - deathFallTimer;
                camera.position.set(playerPos.x, 1.7 - fallT * 1.35, playerPos.z);
                camera.rotation.order = 'YXZ';
                camera.rotation.y = yaw;
                camera.rotation.x = pitch * (1 - fallT);
                camera.rotation.z = fallT * 0.9;
            }
        } else if (state.mode === 'gunhub') {
            camera.position.set(playerPos.x, playerPos.y + 3.8, playerPos.z + 6.2);
            camera.lookAt(playerPos.x, playerPos.y + 1.3, playerPos.z);
        } else {
            camera.position.set(playerPos.x, playerPos.y + 1.7, playerPos.z);
            camera.rotation.order = 'YXZ';
            camera.rotation.y = yaw;
            camera.rotation.x = pitch;
        }

        const localMoving = Math.hypot(inp.moveX, inp.moveZ) > 0.05;
        void multiplayer.trackLocal(
            state.mode,
            playerPos,
            localRig.rootGroup.rotation.y,
            state.playerWeaponIndex,
            state.playerHp,
            true,
            state.localTeam,
            pitch,
            state.isReloading,
            localMoving,
            state.playerKills,
        );

        if (duelActive) {
            duelTimer -= dt;
            if (duelPhase === 'loadout') {
                duelHud.showTopBar(duelYourScore, duelEnemyScore, Math.max(0, duelTimer), 'Pick:');
                if (duelTimer <= 0) {
                    duelPhase = 'fight';
                    duelTimer = 90;
                    duelHud.hideLoadout();
                    input.setMode('arena');
                    renderer.domElement.tabIndex = 0;
                    renderer.domElement.focus();
                }
            } else if (duelPhase === 'fight') {
                duelHud.showTopBar(duelYourScore, duelEnemyScore, Math.max(0, duelTimer));
                const enemiesAlive = bots.some((b) => b.enabled && b.state.alive && b.state.team !== state.localTeam);
                const alliesAlive = !playerDead || bots.some((b) => b.enabled && b.state.alive && b.state.team === state.localTeam);
                if (!enemiesAlive || !alliesAlive || duelTimer <= 0) {
                    const won = !enemiesAlive || (alliesAlive && duelTimer <= 0);
                    if (won) duelYourScore += 1;
                    else duelEnemyScore += 1;
                    duelPhase = 'round_end';
                    duelHud.showRoundResult(won);
                    setTimeout(() => {
                        if (duelYourScore >= 5 || duelEnemyScore >= 5) {
                            duelActive = false;
                            duelHud.hideAll();
                            podium.show(state.leaderboard.slice(0, 3).map((e) => ({
                                ...e,
                                avatarConfig: e.isLocal ? localAvatarCfg : undefined,
                            })));
                        } else {
                            startDuelRound();
                        }
                    }, 2500);
                }
            }
        }

        effects.update(dt);
        hud.update(state, dt, podium.active || playerDead);
        renderer.render(scene, camera);
    };

    animate();

    return () => {
        cancelAnimationFrame(rafId);
        window.removeEventListener('resize', onResize);
        crateModal.destroy();
        multiplayer.destroy();
        input.destroy();
        hud.destroy();
        renderer.dispose();
        renderer.domElement.remove();
    };
}
