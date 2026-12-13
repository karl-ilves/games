import * as THREE from 'three';
import { friendService } from '../../shared/friends/friendService';
import { SKY_PRESETS, TOOLBOX_ITEMS } from './catalog';
import { loadStudioProject, publishStudioProject, resetStudioTemplate, saveStudioProject } from './state/studioState';
import { StudioPlaytest } from './systems/playtest';
import { StudioObject } from './types';
import { StudioUI } from './ui/studioUI';
import { buildStudioObjectMesh } from './world/sceneBuilder';

friendService.autoTrackCurrentGame();

function getCreatorName(): string {
    try {
        const raw = localStorage.getItem('playard_current_user_profile') || localStorage.getItem('playard_current_user');
        if (raw && raw.startsWith('{')) return String(JSON.parse(raw)?.username || 'Player');
        if (raw) return raw;
    } catch { /* ignore */ }
    return 'Player';
}

function initCreatorStudio(): void {
    const canvas = document.getElementById('studio-canvas') as HTMLCanvasElement;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.1, 300);
    camera.position.set(16, 14, 22);
    camera.lookAt(0, 0, 0);

    const hemi = new THREE.HemisphereLight(0xffffff, 0x0f172a, 0.85);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffffff, 1.1);
    sun.position.set(25, 40, 20);
    scene.add(sun);

    const grid = new THREE.GridHelper(100, 50, 0x38bdf8, 0x1e293b);
    scene.add(grid);

    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    let project = loadStudioProject();
    let selectedId: string | null = project.objects[0]?.id ?? null;
    const history: StudioObject[][] = [];
    let snapEnabled = true;
    const pushHistory = () => {
        history.push(project.objects.map((o) => ({ ...o })));
        if (history.length > 30) history.shift();
    };
    const playtest = new StudioPlaytest(scene);

    const applySky = () => {
        const preset = SKY_PRESETS[project.sky] ?? SKY_PRESETS.cyber;
        scene.background = new THREE.Color(preset.bg);
        scene.fog = new THREE.FogExp2(preset.fog, 0.008);
        sun.intensity = preset.sun;
    };

    const rebuildWorld = () => {
        while (worldGroup.children.length > 0) {
            worldGroup.remove(worldGroup.children[0]);
        }
        for (const obj of project.objects) {
            worldGroup.add(buildStudioObjectMesh(obj, !playtest.active && obj.id === selectedId));
        }
    };

    const ui = new StudioUI(project, {
        onAddPart: (kind) => {
            const def = TOOLBOX_ITEMS.find((t) => t.kind === kind) ?? TOOLBOX_ITEMS[0];
            const id = `part_${Date.now().toString(36)}`;
            const obj: StudioObject = {
                id,
                name: `${def.label.split(' ')[0]}_${project.objects.length + 1}`,
                kind,
                x: Math.round((Math.random() - 0.5) * 8),
                y: 2,
                z: Math.round((Math.random() - 0.5) * 8),
                w: def.w,
                h: def.h,
                d: def.d,
                rotY: 0,
                color: def.defaultColor,
                material: kind === 'lava' || kind === 'coin' || kind === 'jumppad' || kind === 'speedpad' ? 'neon' : 'plastic',
                canCollide: kind !== 'coin',
            };
            project.objects.push(obj);
            selectedId = id;
            saveStudioProject(project);
            rebuildWorld();
            ui.refresh(project, selectedId);
        },
        onSelectObject: (id) => {
            selectedId = id;
            rebuildWorld();
            ui.refresh(project, selectedId);
        },
        onUpdateObject: (updated) => {
            const idx = project.objects.findIndex((o) => o.id === updated.id);
            if (idx >= 0) {
                project.objects[idx] = updated;
                saveStudioProject(project);
                rebuildWorld();
                ui.refresh(project, selectedId);
            }
        },
        onDeleteSelected: () => {
            if (!selectedId) return;
            project.objects = project.objects.filter((o) => o.id !== selectedId);
            selectedId = project.objects[0]?.id ?? null;
            saveStudioProject(project);
            rebuildWorld();
            ui.refresh(project, selectedId);
        },
        onDuplicateSelected: () => {
            const src = project.objects.find((o) => o.id === selectedId);
            if (!src) return;
            const copy: StudioObject = { ...src, id: `part_${Date.now().toString(36)}`, name: `${src.name}_copy`, x: src.x + 2, z: src.z + 2 };
            project.objects.push(copy);
            selectedId = copy.id;
            saveStudioProject(project);
            rebuildWorld();
            ui.refresh(project, selectedId);
        },
        onChangeTemplate: (tpl) => {
            project = resetStudioTemplate(project, tpl);
            selectedId = project.objects[0]?.id ?? null;
            rebuildWorld();
            ui.refresh(project, selectedId);
            ui.setStatus(`Loaded ${tpl} template`);
        },
        onChangeSky: (sky) => {
            project.sky = sky;
            saveStudioProject(project);
            applySky();
        },
        onChangeTitle: (title) => {
            project.title = title;
            saveStudioProject(project);
        },
        onTogglePlay: () => {
            if (playtest.active) {
                playtest.stop();
                ui.setPlayMode(false);
                ui.setStatus('Edit Mode');
                camera.position.set(16, 14, 22);
                camera.lookAt(0, 0, 0);
            } else {
                playtest.start(project.objects);
                ui.setPlayMode(true);
                ui.setStatus('Playtesting (WASD + Space)');
            }
            rebuildWorld();
        },
        onPublish: async () => {
            ui.setStatus('Publishing...');
            const res = await publishStudioProject(project, getCreatorName());
            ui.setStatus(res.ok ? 'Published to Playard!' : `Error: ${res.error}`, !res.ok);
        },
        onUndo: () => {
            if (history.length === 0) return;
            const prev = history.pop()!;
            project.objects = prev;
            selectedId = project.objects[0]?.id ?? null;
            saveStudioProject(project);
            rebuildWorld();
            ui.refresh(project, selectedId);
            ui.setStatus('Undid last change');
        },
        onToggleSnap: () => {
            snapEnabled = !snapEnabled;
            return snapEnabled;
        },
    });

    applySky();
    rebuildWorld();
    ui.refresh(project, selectedId);

    // Free Camera controls in Edit mode (Right-drag look + WASD + Q/E + Wheel)
    let camYaw = -0.6;
    let camPitch = -0.4;
    let isRightDragging = false;
    const keys = new Set<string>();
    window.addEventListener('keydown', (e) => keys.add(e.code));
    window.addEventListener('keyup', (e) => keys.delete(e.code));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('mousedown', (e) => {
        if (e.button === 2) isRightDragging = true;
    });
    window.addEventListener('mouseup', (e) => {
        if (e.button === 2) isRightDragging = false;
    });
    window.addEventListener('mousemove', (e) => {
        if (isRightDragging && !playtest.active) {
            camYaw -= e.movementX * 0.004;
            camPitch = Math.max(-1.4, Math.min(1.4, camPitch - e.movementY * 0.004));
        }
    });
    canvas.addEventListener('wheel', (e) => {
        if (playtest.active) return;
        const dir = new THREE.Vector3();
        camera.getWorldDirection(dir);
        camera.position.addScaledVector(dir, -e.deltaY * 0.02);
    }, { passive: true });

    // Click & drag in 3D Edit mode to select and move parts directly
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const dragHit = new THREE.Vector3();
    let isDraggingPart = false;

    canvas.addEventListener('mousedown', (e) => {
        if (playtest.active || e.button !== 0) return;
        mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
        mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
        raycaster.setFromCamera(mouse, camera);
        const hits = raycaster.intersectObjects(worldGroup.children, false);
        if (hits.length > 0) {
            const sid = hits[0].object.userData?.studioId;
            if (sid) {
                selectedId = sid;
                const obj = project.objects.find((o) => o.id === sid);
                if (obj) {
                    dragPlane.set(new THREE.Vector3(0, 1, 0), -obj.y);
                    isDraggingPart = true;
                }
                rebuildWorld();
                ui.refresh(project, selectedId);
            }
        }
    });

    window.addEventListener('mousemove', (e) => {
        if (!isDraggingPart || playtest.active || !selectedId) return;
        mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
        mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
        raycaster.setFromCamera(mouse, camera);
        if (raycaster.ray.intersectPlane(dragPlane, dragHit)) {
            const obj = project.objects.find((o) => o.id === selectedId);
            if (obj) {
                obj.x = snapEnabled ? Math.round(dragHit.x) : Number(dragHit.x.toFixed(2));
                obj.z = snapEnabled ? Math.round(dragHit.z) : Number(dragHit.z.toFixed(2));
                rebuildWorld();
            }
        }
    });

    window.addEventListener('mouseup', (e) => {
        if (e.button === 0 && isDraggingPart) {
            isDraggingPart = false;
            saveStudioProject(project);
            ui.refresh(project, selectedId);
        }
    });

    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });

    let last = performance.now();
    const animate = () => {
        requestAnimationFrame(animate);
        const now = performance.now();
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        if (playtest.active) {
            playtest.update(dt, project.objects, camera, worldGroup, (msg) => ui.setStatus(msg));
        } else {
            camera.rotation.order = 'YXZ';
            camera.rotation.y = camYaw;
            camera.rotation.x = camPitch;
            const activeTag = document.activeElement?.tagName;
            if (activeTag !== 'INPUT' && activeTag !== 'SELECT') {
                const fwd = new THREE.Vector3();
                camera.getWorldDirection(fwd);
                const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
                const speed = 18 * dt;
                if (keys.has('KeyW') || keys.has('ArrowUp')) camera.position.addScaledVector(fwd, speed);
                if (keys.has('KeyS') || keys.has('ArrowDown')) camera.position.addScaledVector(fwd, -speed);
                if (keys.has('KeyD') || keys.has('ArrowRight')) camera.position.addScaledVector(right, speed);
                if (keys.has('KeyA') || keys.has('ArrowLeft')) camera.position.addScaledVector(right, -speed);
                if (keys.has('KeyE') || keys.has('Space')) camera.position.y += speed;
                if (keys.has('KeyQ') || keys.has('ShiftLeft')) camera.position.y -= speed;
            }
        }
        renderer.render(scene, camera);
    };
    animate();
}

initCreatorStudio();
