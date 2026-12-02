import * as THREE from 'three';
import { initAuth, isPlayardOwner, isOwnerUser, getCurrentUserProfile } from '../../auth';
import { FamilyStateManager } from './state/familyState';
import { createCharacterMesh } from './models/characterModel';
import { buildBigCityWorld, updateTrafficCars } from './world/cityWorld';
import { buildInteriorRoom, InteriorBuildResult } from './world/interiorWorld';
import { FamilyHud } from './ui/hud';
import { FamilyModals } from './ui/modals';
import { BuildingDef } from './types';

function showOwnerOnlyGate(): void {
    document.body.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:center;height:100vh;background:#020617;color:#f8fafc;font-family:Inter,sans-serif;text-align:center;padding:24px;">
            <div>
                <h1 style="color:#f43f5e;">🔒 Ainult Playard Ownerile</h1>
                <p style="color:#94a3b8;">See mäng on nähtav ja mängitav ainult Playard Ownerile.</p>
                <a href="/" style="color:#38bdf8;font-weight:700;">← Tagasi avalehele</a>
            </div>
        </div>
    `;
}

function createPlayerCarMesh(): THREE.Group {
    const car = new THREE.Group();
    const body = new THREE.Mesh(
        new THREE.BoxGeometry(2.3, 0.9, 4.6),
        new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.3, metalness: 0.5 })
    );
    body.position.y = 0.65;
    const cabin = new THREE.Mesh(
        new THREE.BoxGeometry(1.9, 0.75, 2.3),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 })
    );
    cabin.position.set(0, 1.4, -0.2);
    car.add(body, cabin);
    const wheelGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.25, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827 });
    for (const [wx, wz] of [[-1.15, 1.4], [1.15, 1.4], [-1.15, -1.4], [1.15, -1.4]]) {
        const w = new THREE.Mesh(wheelGeo, wheelMat);
        w.position.set(wx, 0.4, wz);
        car.add(w);
    }
    return car;
}

function initGame(): void {
    initAuth();
    const prof = getCurrentUserProfile();
    const isOwner = isPlayardOwner(prof?.email) || isOwnerUser(prof?.username) || isOwnerUser(prof);
    if (!isOwner) {
        showOwnerOnlyGate();
        return;
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xfb7185);
    scene.fog = new THREE.FogExp2(0xfda4af, 0.0038);

    const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 450);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    document.body.style.margin = '0';
    document.body.style.overflow = 'hidden';
    document.body.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xffedd5, 0x1e1b4b, 0.9));
    const sun = new THREE.DirectionalLight(0xfdba74, 1.35);
    sun.position.set(60, 110, 50);
    sun.castShadow = true;
    scene.add(sun);

    const { cars, buildings } = buildBigCityWorld(scene);
    const stateMgr = new FamilyStateManager();
    const modals = new FamilyModals();

    const playerMesh = createCharacterMesh({ shirtColor: 0x2563eb, pantsColor: 0x1e293b, hairColor: 0x271c19 });
    playerMesh.position.set(-35, 0, -22);
    scene.add(playerMesh);

    const playerCarMesh = createPlayerCarMesh();
    playerCarMesh.visible = false;
    scene.add(playerCarMesh);

    let partnerMesh: THREE.Group | null = null;
    const childMeshes: THREE.Group[] = [];
    let interior: InteriorBuildResult | null = null;
    let savedOutdoorPos = new THREE.Vector3(-35, 0, -22);
    let cameraMode: 'third' | 'first' | 'top' = 'third';
    let animTimer = 0;
    let bedAnimTimer = 0;
    let doorCooldown = 0;
    let waiterTarget: THREE.Vector3 | null = null;

    const keys: Record<string, boolean> = {};
    window.addEventListener('keydown', (e) => { keys[e.key.toLowerCase()] = true; });
    window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });

    const getNearBuilding = (): BuildingDef | null => {
        if (interior) return null;
        for (const b of buildings) {
            const dx = Math.abs(playerMesh.position.x - b.x);
            const dz = Math.abs(playerMesh.position.z - b.z);
            if (dx < b.width / 2 + 6 && dz < b.depth / 2 + 6) return b;
        }
        return null;
    };

    const syncChildrenMeshes = () => {
        while (childMeshes.length < stateMgr.state.children.length) {
            const c = stateMgr.state.children[childMeshes.length];
            const mesh = createCharacterMesh({
                shirtColor: c.gender === 'boy' ? 0x38bdf8 : 0xf472b6,
                pantsColor: 0x334155,
                hairColor: 0x3b2314,
                scale: 0.45,
                isFemale: c.gender === 'girl',
            });
            mesh.position.set(playerMesh.position.x + 2, 0, playerMesh.position.z + 2);
            scene.add(mesh);
            childMeshes.push(mesh);
        }
    };

    const enterInterior = (type: 'home' | 'restaurant') => {
        if (interior) scene.remove(interior.group);
        savedOutdoorPos.copy(playerMesh.position);
        interior = buildInteriorRoom(type);
        scene.add(interior.group);
        stateMgr.state.inCar = false;
        playerMesh.position.set(0, 0, 506);
        if (partnerMesh) partnerMesh.position.set(2, 0, 505);
        hud.showToast(type === 'home' ? '🏠 Astusid koju sisse! (Vajuta voodile)' : '🍽️ Astusid restorani! (Vajuta lauale)');
    };

    const exitInterior = () => {
        if (interior) {
            scene.remove(interior.group);
            interior = null;
        }
        waiterTarget = null;
        doorCooldown = 2.5;
        playerMesh.position.copy(savedOutdoorPos);
        if (partnerMesh) partnerMesh.position.set(savedOutdoorPos.x + 2.5, 0, savedOutdoorPos.z);
    };

    const handlePartnerMenu = () => {
        modals.openPartnerMenu(stateMgr.state, (act) => {
            const res = stateMgr.interactWithPartner(act);
            hud.showToast(res.msg);
            if (res.ok && (act === 'hug' || act === 'kiss' || act === 'hold_hands') && partnerMesh) {
                animTimer = 1.6;
                partnerMesh.position.lerp(playerMesh.position, 0.75);
            }
            syncChildrenMeshes();
        });
    };

    const handleBuildingInteract = () => {
        if (interior) {
            exitInterior();
            return;
        }
        const b = getNearBuilding();
        if (!b) return;
        modals.openBuildingModal(b, stateMgr.state, {
            onBuy: (id) => hud.showToast(stateMgr.buyItem(id).msg),
            onWork: () => hud.showToast(stateMgr.workShift()),
            onSleep: () => hud.showToast(stateMgr.sleepAtHome()),
            onDinnerDate: () => hud.showToast(stateMgr.interactWithPartner('date_dinner').msg),
            onEnterInterior: enterInterior,
            onGiveBirth: () => {
                const res = stateMgr.giveBirth();
                hud.showToast(res.msg);
                syncChildrenMeshes();
            },
        });
    };

    const hudCallbacks = {
        onOpenPhone: () => {
            modals.openPhoneHome(stateMgr.state, {
                onSelectMatch: (profile) => {
                    hud.showToast(stateMgr.startDating(profile));
                    if (partnerMesh) scene.remove(partnerMesh);
                    partnerMesh = createCharacterMesh({
                        shirtColor: profile.dressColor,
                        pantsColor: 0x1e293b,
                        hairColor: profile.hairColor,
                        isFemale: true,
                        scale: 0.96,
                    });
                    partnerMesh.position.set(playerMesh.position.x + 3, 0, playerMesh.position.z);
                    scene.add(partnerMesh);
                },
                onBuyCar: (name, price) => hud.showToast(stateMgr.buyCar(name, price).msg),
            });
        },
        onInteractBuilding: handleBuildingInteract,
        onInteractPartner: handlePartnerMenu,
        onToggleCamera: () => {
            cameraMode = cameraMode === 'third' ? 'first' : cameraMode === 'first' ? 'top' : 'third';
            hud.showToast(`📷 Kaamera: ${cameraMode === 'third' ? '3. isik' : cameraMode === 'first' ? '1. isik (POV)' : 'Ülaltvaade'}`);
        },
        onToggleCar: () => hud.showToast(stateMgr.toggleCar().msg),
        onExitInterior: exitInterior,
    };

    const hud = new FamilyHud(hudCallbacks);

    window.addEventListener('keydown', (e) => {
        const k = e.key.toLowerCase();
        if (k === 'e') handleBuildingInteract();
        if (k === 'v') hudCallbacks.onToggleCamera();
        if (k === 'c') hudCallbacks.onToggleCar();
    });

    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    renderer.domElement.addEventListener('click', (e) => {
        mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
        mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
        raycaster.setFromCamera(mouse, camera);

        if (partnerMesh && raycaster.intersectObject(partnerMesh, true).length > 0) {
            handlePartnerMenu();
            return;
        }
        if (interior?.bedMesh && raycaster.intersectObject(interior.bedMesh, true).length > 0) {
            modals.openBedMenu({
                onMakeBaby: () => {
                    const res = stateMgr.interactWithPartner('intimate');
                    hud.showToast(res.msg);
                    if (res.ok && partnerMesh) {
                        bedAnimTimer = 2.5;
                        playerMesh.position.set(-7.6, 1.0, 494);
                        partnerMesh.position.set(-6.4, 1.0, 494);
                    }
                },
                onSleep: () => hud.showToast(stateMgr.sleepAtHome()),
                onRest: () => hud.showToast(stateMgr.restAtHome()),
            });
            return;
        }
        if (interior && interior.tableMeshes.length > 0) {
            const hits = raycaster.intersectObjects(interior.tableMeshes, true);
            if (hits.length > 0) {
                const tbl = hits[0].object;
                playerMesh.position.set(tbl.position.x - 1.8, 0, 500 + tbl.position.z);
                if (partnerMesh) partnerMesh.position.set(tbl.position.x + 1.8, 0, 500 + tbl.position.z);
                waiterTarget = new THREE.Vector3(tbl.position.x, 0, tbl.position.z + 2.2);
                hud.showToast('🧑‍🍳 Teener tuleb teie laua juurde...');
                setTimeout(() => {
                    modals.openWaiterMenu((name, price, hunger, aff) => {
                        hud.showToast(stateMgr.orderRestaurantFood(name, price, hunger, aff).msg);
                    });
                }, 900);
            }
        }
    });

    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });

    let last = performance.now();
    const animate = (now: number) => {
        requestAnimationFrame(animate);
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;

        stateMgr.tick(dt);
        updateTrafficCars(cars, dt);
        if (doorCooldown > 0) doorCooldown -= dt;

        // Auto-enter Home or Restaurant when walking up to the door
        if (!interior && doorCooldown <= 0) {
            for (const b of buildings) {
                if (b.type === 'home' || b.type === 'restaurant') {
                    const dx = playerMesh.position.x - b.x;
                    const dz = playerMesh.position.z - (b.z + b.depth / 2 + 1.5);
                    if (Math.hypot(dx, dz) < 3.2) {
                        enterInterior(b.type);
                        break;
                    }
                }
            }
        }

        const speed = (stateMgr.state.inCar && !interior ? 42 : 18) * dt;
        let mx = 0, mz = 0;
        if (keys['w'] || keys['arrowup']) mz -= 1;
        if (keys['s'] || keys['arrowdown']) mz += 1;
        if (keys['a'] || keys['arrowleft']) mx -= 1;
        if (keys['d'] || keys['arrowright']) mx += 1;
        if (mx !== 0 || mz !== 0) {
            const len = Math.hypot(mx, mz);
            playerMesh.position.x += (mx / len) * speed;
            playerMesh.position.z += (mz / len) * speed;
            playerMesh.rotation.y = Math.atan2(mx, mz);
        }

        // Visible 3D car around player
        playerCarMesh.visible = stateMgr.state.inCar && !interior;
        if (playerCarMesh.visible) {
            playerCarMesh.position.copy(playerMesh.position);
            playerCarMesh.rotation.y = playerMesh.rotation.y;
        }

        // Waiter walking animation
        if (interior?.waiterMesh && waiterTarget) {
            interior.waiterMesh.position.lerp(waiterTarget, dt * 2.5);
        }

        // Bed & Kiss/Hug animations
        if (bedAnimTimer > 0 && partnerMesh) {
            bedAnimTimer -= dt;
            playerMesh.rotation.x = -Math.PI / 2;
            partnerMesh.rotation.x = -Math.PI / 2;
            playerMesh.position.y = 1.15 + Math.sin(bedAnimTimer * 10) * 0.08;
            partnerMesh.position.y = 1.15 + Math.sin(bedAnimTimer * 10) * 0.08;
            if (bedAnimTimer <= 0) {
                playerMesh.rotation.x = 0;
                partnerMesh.rotation.x = 0;
                playerMesh.position.set(-4, 0, 495);
                partnerMesh.position.set(-2, 0, 495);
            }
        } else if (animTimer > 0 && partnerMesh) {
            animTimer -= dt;
            playerMesh.rotation.x = Math.sin(animTimer * 8) * 0.18;
            partnerMesh.rotation.x = -Math.sin(animTimer * 8) * 0.18;
        } else {
            playerMesh.rotation.x = 0;
            if (partnerMesh) partnerMesh.rotation.x = 0;
        }

        if (partnerMesh && animTimer <= 0 && bedAnimTimer <= 0 && partnerMesh.position.distanceTo(playerMesh.position) > 3.2) {
            partnerMesh.position.lerp(playerMesh.position, dt * 1.8);
        }

        childMeshes.forEach((cm, i) => {
            const c = stateMgr.state.children[i];
            if (c) {
                const s = c.stage === 'baby' ? 0.38 : c.stage === 'toddler' ? 0.52 : c.stage === 'kid' ? 0.68 : c.stage === 'teen' ? 0.85 : 1.0;
                cm.scale.setScalar(s);
            }
            const target = new THREE.Vector3(playerMesh.position.x - 2 - i * 1.5, 0, playerMesh.position.z - 2);
            if (cm.position.distanceTo(target) > 1.5) cm.position.lerp(target, dt * 1.6);
        });

        if (cameraMode === 'third') {
            camera.position.set(playerMesh.position.x, playerMesh.position.y + 14, playerMesh.position.z + 18);
            camera.lookAt(playerMesh.position.x, playerMesh.position.y + 1.5, playerMesh.position.z);
        } else if (cameraMode === 'first') {
            camera.position.set(playerMesh.position.x, playerMesh.position.y + 2.3, playerMesh.position.z);
            camera.lookAt(
                playerMesh.position.x + Math.sin(playerMesh.rotation.y) * 10,
                playerMesh.position.y + 2.0,
                playerMesh.position.z + Math.cos(playerMesh.rotation.y) * 10
            );
        } else {
            camera.position.set(playerMesh.position.x, 75, playerMesh.position.z + 10);
            camera.lookAt(playerMesh.position.x, 0, playerMesh.position.z);
        }

        hud.update(stateMgr.state, getNearBuilding()?.name ?? null, false, !!interior, playerMesh.position.x, playerMesh.position.z, hudCallbacks);
        renderer.render(scene, camera);
    };
    requestAnimationFrame(animate);
}

initGame();
