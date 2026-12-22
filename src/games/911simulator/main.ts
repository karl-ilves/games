import * as THREE from 'three';
import { ROAD_COORDS } from './catalog';
import { friendService } from '../../shared/friends/friendService';
import { yardService } from '../../shared/yardService';
import { EmergencyAudio } from './audio';
import {
    createCivilianCarMesh,
    createEmergencyVehicleVisual,
    createIncidentBeaconVisual,
    IncidentVisual,
    VehicleVisual,
} from './models/vehicleBuilder';
import { createInitialDispatchState, startNewShift } from './state/dispatchState';
import { CityCameraController } from './systems/cameraControl';
import { DispatchSimulation } from './systems/simulation';
import { DispatchGameState, UnitType } from './types';
import { DispatchHUD } from './ui/hud';
import { DispatchModals } from './ui/modals';
import { buildCityWorld } from './world/cityWorld';

friendService.autoTrackCurrentGame();

interface TrafficCar {
    mesh: THREE.Group;
    axis: 'x' | 'z';
    laneCoord: number;
    pos: number;
    dir: 1 | -1;
    speed: number;
}

function awardMilestonePlayBux(pbxAmount: number): void {
    if (pbxAmount <= 0) return;
    try {
        const total = yardService.addYards(pbxAmount, `911 Simulator Shift Bonus: +${pbxAmount} PBX`);
        window.dispatchEvent(new CustomEvent('playard_yards_updated', { detail: { yards: total } }));
    } catch {
        // Ignore if user profile has not initialized cloud wallet yet.
    }
}

function init911Simulator(): void {
    const canvas = document.getElementById('city-canvas') as HTMLCanvasElement | null;
    if (!canvas) return;

    const state: DispatchGameState = createInitialDispatchState();
    const audio = new EmergencyAudio();
    const sim = new DispatchSimulation();

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(54, window.innerWidth / window.innerHeight, 0.5, 240);
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;

    buildCityWorld(scene);

    const vehicleVisuals = new Map<string, VehicleVisual>();
    const incidentVisuals = new Map<string, IncidentVisual>();
    const pickableHitboxes: THREE.Object3D[] = [];

    // Spawn lightweight ambient civilian cars along city streets
    const trafficCars: TrafficCar[] = [];
    const trafficColors = [0x64748b, 0x475569, 0x94a3b8, 0x0ea5e9, 0xf97316, 0xeab308];
    for (let i = 0; i < 12; i++) {
        const axis: 'x' | 'z' = i % 2 === 0 ? 'x' : 'z';
        const laneCoord = ROAD_COORDS[i % ROAD_COORDS.length];
        const dir: 1 | -1 = i % 4 < 2 ? 1 : -1;
        const pos = -40 + i * 7;
        const mesh = createCivilianCarMesh(trafficColors[i % trafficColors.length]);
        mesh.position.set(axis === 'x' ? pos : laneCoord + dir * 0.9, 0.08, axis === 'z' ? pos : laneCoord - dir * 0.9);
        mesh.rotation.y = axis === 'x' ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (dir > 0 ? 0 : Math.PI);
        scene.add(mesh);
        trafficCars.push({ mesh, axis, laneCoord, pos, dir, speed: 6 + (i % 4) * 1.4 });
    }

    let hud: DispatchHUD;
    let modals: DispatchModals;
    let cameraCtrl: CityCameraController;

    const selectIncidentAndFocus = (incId: string) => {
        state.selectedIncidentId = incId;
        const inc = state.incidents.find((i) => i.id === incId);
        if (inc) cameraCtrl.focusOn(inc.worldPos.x, inc.worldPos.z);
        hud.render(true);
    };

    const handleDispatchType = (unitType: UnitType) => {
        const inc = state.incidents.find((i) => i.id === state.selectedIncidentId);
        if (!inc) return;
        const unit = sim.dispatchUnit(state, inc, unitType);
        if (unit) {
            audio.unlock();
            audio.playDispatchConfirm();
            hud.notify(`${unit.callSign} dispatched to ${inc.districtName}`);
        } else {
            hud.notify(`No ${unitType} units currently available`);
        }
        hud.render(true);
    };

    cameraCtrl = new CityCameraController(camera, canvas, () => pickableHitboxes, selectIncidentAndFocus);

    modals = new DispatchModals(
        () => state,
        {
            onStartShift: () => {
                audio.unlock();
                startNewShift(state);
                sim.resetTimers();
                hud.notify(`Shift #${state.shiftNumber} active — ready for 911 calls`);
                hud.render(true);
            },
            onCallLoggedAsIncident: (inc) => {
                cameraCtrl.focusOn(inc.worldPos.x, inc.worldPos.z);
                hud.notify(`New emergency logged: ${inc.title} (${inc.districtName})`);
            },
            onCallResolvedOnPhone: () => {
                audio.playResolved();
                hud.notify('Non-emergency call resolved safely (+Cash)');
            },
            onPurchaseMade: (label) => {
                audio.playDispatchConfirm();
                hud.notify(`Purchased: ${label}`);
            },
            onStateChanged: () => hud.render(true),
        }
    );

    hud = new DispatchHUD(
        () => state,
        () => modals.hasAnyModalOpen(),
        {
            onAnswerCall: () => {
                audio.unlock();
                modals.openCallDialog();
            },
            onOpenShop: () => modals.openShopDialog(),
            onToggleAudio: () => {
                audio.unlock();
                state.muted = audio.toggleMute();
                hud.render(true);
            },
            onSelectIncident: selectIncidentAndFocus,
            onDispatchUnit: handleDispatchType,
            onAutoDispatchAll: () => {
                const inc = state.incidents.find((i) => i.id === state.selectedIncidentId);
                if (!inc) return;
                const units = sim.quickDispatchAllNeeded(state, inc);
                if (units.length > 0) {
                    audio.unlock();
                    audio.playDispatchConfirm();
                    hud.notify(`Dispatched ${units.length} unit(s) to ${inc.districtName}`);
                } else {
                    hud.notify('No matching idle units available right now');
                }
                hud.render(true);
            },
        }
    );

    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });

    const syncThreeMeshes = (elapsedSec: number) => {
        const activeUnitIds = new Set(state.units.map((u) => u.id));
        for (const [id, vis] of vehicleVisuals.entries()) {
            if (!activeUnitIds.has(id)) {
                scene.remove(vis.group);
                vehicleVisuals.delete(id);
            }
        }

        const strobePhase = Math.floor(elapsedSec * 7) % 2 === 0;
        for (const unit of state.units) {
            let vis = vehicleVisuals.get(unit.id);
            if (!vis) {
                vis = createEmergencyVehicleVisual(unit.type);
                scene.add(vis.group);
                vehicleVisuals.set(unit.id, vis);
            }
            vis.group.position.set(unit.pos.x, 0.08, unit.pos.z);
            vis.group.rotation.y = unit.heading;

            const lightsOn = unit.status === 'en_route' || unit.status === 'on_scene';
            (vis.leftStrobe.material as THREE.MeshStandardMaterial).emissiveIntensity = lightsOn && strobePhase ? 2.6 : 0.2;
            (vis.rightStrobe.material as THREE.MeshStandardMaterial).emissiveIntensity = lightsOn && !strobePhase ? 2.6 : 0.2;
        }

        const activeIncIds = new Set(state.incidents.map((i) => i.id));
        for (const [id, vis] of incidentVisuals.entries()) {
            if (!activeIncIds.has(id)) {
                scene.remove(vis.group);
                const hitIdx = pickableHitboxes.indexOf(vis.hitbox);
                if (hitIdx >= 0) pickableHitboxes.splice(hitIdx, 1);
                incidentVisuals.delete(id);
            }
        }

        for (const inc of state.incidents) {
            let vis = incidentVisuals.get(inc.id);
            if (!vis) {
                vis = createIncidentBeaconVisual(inc.id, inc.severity);
                vis.group.position.set(inc.worldPos.x, 0, inc.worldPos.z);
                scene.add(vis.group);
                incidentVisuals.set(inc.id, vis);
                pickableHitboxes.push(vis.hitbox);
            }
            const isSelected = inc.id === state.selectedIncidentId;
            const pulse = 1 + Math.sin(elapsedSec * 5) * 0.14;
            vis.ring.scale.setScalar(isSelected ? pulse * 1.25 : pulse);
            vis.core.rotation.y = elapsedSec * 2.2;
            vis.core.position.y = 2.6 + Math.sin(elapsedSec * 3.5) * 0.35;
        }
    };

    const stepAmbientTraffic = (dt: number) => {
        for (const car of trafficCars) {
            car.pos += car.dir * car.speed * dt;
            if (car.pos > 46) car.pos = -46;
            if (car.pos < -46) car.pos = 46;
            car.mesh.position.set(
                car.axis === 'x' ? car.pos : car.laneCoord + car.dir * 0.9,
                0.08,
                car.axis === 'z' ? car.pos : car.laneCoord - car.dir * 0.9
            );
        }
    };

    modals.showBriefing();
    hud.render(true);

    let lastFrameMs = performance.now();
    const animate = () => {
        requestAnimationFrame(animate);
        const nowMs = performance.now();
        const dt = Math.min(0.05, (nowMs - lastFrameMs) / 1000);
        lastFrameMs = nowMs;

        sim.step(state, dt, {
            onIncomingCall: () => {
                audio.playRingtone();
                hud.notify('📞 Incoming 911 emergency call!');
            },
            onIncidentSpawned: (inc) => {
                hud.notify(`⚠️ Unanswered 911 traced to ${inc.districtName}`);
            },
            onIncidentResolved: (inc, earnedCash, pbxAwarded) => {
                audio.playResolved();
                if (pbxAwarded > 0) awardMilestonePlayBux(pbxAwarded);
                const pbxNote = pbxAwarded > 0 ? ` (+${pbxAwarded} PBX!)` : '';
                hud.notify(`✅ ${inc.title} resolved (+$${earnedCash})${pbxNote}`);
            },
            onIncidentFailed: (inc) => {
                audio.playAlertFail();
                hud.notify(`❌ Missed response: ${inc.title}`);
            },
            onShiftEnded: () => {
                modals.showShiftSummary();
            },
        });

        if (state.activeCall && !state.activeCall.answered && sim.consumeRingPulse()) {
            audio.playRingtone();
        }

        stepAmbientTraffic(dt);
        syncThreeMeshes(nowMs / 1000);
        cameraCtrl.update(dt);
        hud.render(false);
        renderer.render(scene, camera);
    };

    animate();
}

init911Simulator();
