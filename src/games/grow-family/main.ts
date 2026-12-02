import * as THREE from 'three';
import { initAuth, isPlayardOwner, isOwnerUser, getCurrentUserProfile } from '../../auth';
import { FamilyStateManager } from './state/familyState';
import { createCharacterMesh } from './models/characterModel';
import { buildBigCityWorld, updateTrafficCars } from './world/cityWorld';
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

function initGame(): void {
    initAuth();
    const prof = getCurrentUserProfile();
    const isOwner = isPlayardOwner(prof?.email) || isOwnerUser(prof?.username) || isOwnerUser(prof);
    if (!isOwner) {
        showOwnerOnlyGate();
        return;
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87ceeb);
    scene.fog = new THREE.FogExp2(0x87ceeb, 0.0045);

    const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 450);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    document.body.style.margin = '0';
    document.body.style.overflow = 'hidden';
    document.body.appendChild(renderer.domElement);

    const hemi = new THREE.HemisphereLight(0xffffff, 0x334155, 0.85);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfffbeb, 1.1);
    sun.position.set(60, 110, 50);
    sun.castShadow = true;
    scene.add(sun);

    const { cars, buildings } = buildBigCityWorld(scene);
    const stateMgr = new FamilyStateManager();
    const modals = new FamilyModals();

    const playerMesh = createCharacterMesh({ shirtColor: 0x2563eb, pantsColor: 0x1e293b, hairColor: 0x271c19 });
    playerMesh.position.set(-35, 0, -22);
    scene.add(playerMesh);

    let partnerMesh: THREE.Group | null = null;
    const childMeshes: THREE.Group[] = [];

    const keys: Record<string, boolean> = {};
    window.addEventListener('keydown', (e) => { keys[e.key.toLowerCase()] = true; });
    window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });

    const getNearBuilding = (): BuildingDef | null => {
        for (const b of buildings) {
            const dx = playerMesh.position.x - b.x;
            const dz = playerMesh.position.z - (b.z + b.depth / 2 + 2);
            if (Math.hypot(dx, dz) < 7) return b;
        }
        return null;
    };

    const isNearPartner = (): boolean => {
        if (!partnerMesh) return false;
        return playerMesh.position.distanceTo(partnerMesh.position) < 5;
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

    const handlePartnerMenu = () => {
        modals.openPartnerMenu(stateMgr.state, (act) => {
            const res = stateMgr.interactWithPartner(act);
            hud.showToast(res.msg);
            syncChildrenMeshes();
        });
    };

    const handleBuildingInteract = () => {
        const b = getNearBuilding();
        if (!b) return;
        modals.openBuildingModal(b, stateMgr.state, {
            onBuy: (id) => hud.showToast(stateMgr.buyItem(id).msg),
            onWork: () => hud.showToast(stateMgr.workShift()),
            onSleep: () => hud.showToast(stateMgr.sleepAtHome()),
            onDinnerDate: () => hud.showToast(stateMgr.interactWithPartner('date_dinner').msg),
        });
    };

    const hudCallbacks = {
        onOpenPhone: () => {
            modals.openPhoneDatingApp(stateMgr.state, (profile) => {
                const msg = stateMgr.startDating(profile);
                hud.showToast(msg);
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
            });
        },
        onInteractBuilding: handleBuildingInteract,
        onInteractPartner: handlePartnerMenu,
    };

    const hud = new FamilyHud(hudCallbacks);

    window.addEventListener('keydown', (e) => {
        if (e.key.toLowerCase() === 'e') handleBuildingInteract();
        if (e.key.toLowerCase() === 'f') handlePartnerMenu();
    });

    // Click on partner 3D mesh opens partner menu
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    renderer.domElement.addEventListener('click', (e) => {
        if (!partnerMesh) return;
        mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
        mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
        raycaster.setFromCamera(mouse, camera);
        if (raycaster.intersectObject(partnerMesh, true).length > 0) {
            handlePartnerMenu();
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

        const speed = 18 * dt;
        let mx = 0;
        let mz = 0;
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

        // Partner follows player gently
        if (partnerMesh) {
            const dist = partnerMesh.position.distanceTo(playerMesh.position);
            if (dist > 3.2) {
                partnerMesh.position.lerp(playerMesh.position, dt * 1.8);
            }
        }

        // Children follow player
        childMeshes.forEach((cm, i) => {
            const target = new THREE.Vector3(playerMesh.position.x - 2 - i * 1.5, 0, playerMesh.position.z - 2);
            if (cm.position.distanceTo(target) > 1.5) cm.position.lerp(target, dt * 1.6);
        });

        camera.position.set(playerMesh.position.x, playerMesh.position.y + 14, playerMesh.position.z + 18);
        camera.lookAt(playerMesh.position.x, playerMesh.position.y + 1.5, playerMesh.position.z);

        hud.update(stateMgr.state, getNearBuilding()?.name ?? null, isNearPartner(), hudCallbacks);
        renderer.render(scene, camera);
    };
    requestAnimationFrame(animate);
}

initGame();
