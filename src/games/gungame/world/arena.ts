import * as THREE from 'three';
import { ArenaObstacle } from '../types';

export interface ArenaData {
    obstacles: ArenaObstacle[];
    spawnPoints: THREE.Vector3[];
    bounds: number;
}

export function buildArena(scene: THREE.Scene): ArenaData {
    const bounds = 42;
    const obstacles: ArenaObstacle[] = [];

    // Põrand
    const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(bounds * 2, bounds * 2),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8, metalness: 0.2 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(bounds * 2, 28, 0x0ea5e9, 0x1e293b);
    grid.position.y = 0.02;
    scene.add(grid);

    // Valgustus
    scene.add(new THREE.HemisphereLight(0xe2e8f0, 0x020617, 0.9));

    const dir = new THREE.DirectionalLight(0xffffff, 1.15);
    dir.position.set(25, 42, 20);
    dir.castShadow = true;
    dir.shadow.mapSize.set(1024, 1024);
    scene.add(dir);

    const centerGlow = new THREE.PointLight(0x38bdf8, 2.2, 40);
    centerGlow.position.set(0, 6, 0);
    scene.add(centerGlow);

    // Välisseinad neoonribaga
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 });
    const wallH = 6;
    const wallConfigs = [
        { x: 0, y: wallH / 2, z: -bounds, w: bounds * 2, h: wallH, d: 2 },
        { x: 0, y: wallH / 2, z: bounds, w: bounds * 2, h: wallH, d: 2 },
        { x: -bounds, y: wallH / 2, z: 0, w: 2, h: wallH, d: bounds * 2 },
        { x: bounds, y: wallH / 2, z: 0, w: 2, h: wallH, d: bounds * 2 },
    ];
    for (const wc of wallConfigs) {
        addBoxObstacle(scene, obstacles, wc.x, wc.y, wc.z, wc.w, wc.h, wc.d, wallMat, 0x38bdf8);
    }

    // Taktikalised katted neoonäärisega
    const coverMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.25 });
    const centerMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4, metalness: 0.4 });

    const coverLayout = [
        { x: 0, y: 1.8, z: 0, w: 5.5, h: 3.6, d: 5.5, mat: centerMat, trim: 0xfacc15 },
        { x: -14, y: 1.5, z: -14, w: 6, h: 3, d: 2.5, mat: coverMat, trim: 0x38bdf8 },
        { x: 14, y: 1.5, z: -14, w: 6, h: 3, d: 2.5, mat: coverMat, trim: 0x38bdf8 },
        { x: -14, y: 1.5, z: 14, w: 6, h: 3, d: 2.5, mat: coverMat, trim: 0x38bdf8 },
        { x: 14, y: 1.5, z: 14, w: 6, h: 3, d: 2.5, mat: coverMat, trim: 0x38bdf8 },
        { x: -24, y: 1.25, z: 0, w: 3, h: 2.5, d: 8, mat: coverMat, trim: 0xa855f7 },
        { x: 24, y: 1.25, z: 0, w: 3, h: 2.5, d: 8, mat: coverMat, trim: 0xa855f7 },
        { x: 0, y: 1.25, z: -24, w: 8, h: 2.5, d: 3, mat: coverMat, trim: 0x22c55e },
        { x: 0, y: 1.25, z: 24, w: 8, h: 2.5, d: 3, mat: coverMat, trim: 0x22c55e },
    ];

    for (const c of coverLayout) {
        addBoxObstacle(scene, obstacles, c.x, c.y, c.z, c.w, c.h, c.d, c.mat, c.trim);
    }

    const spawnPoints: THREE.Vector3[] = [];
    for (let i = 0; i < 20; i++) {
        const angle = (i / 20) * Math.PI * 2;
        const radius = i % 2 === 0 ? 32 : 20;
        spawnPoints.push(new THREE.Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius));
    }

    return { obstacles, spawnPoints, bounds: bounds - 2 };
}

function addBoxObstacle(
    scene: THREE.Scene,
    obstacles: ArenaObstacle[],
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    trimColor: number,
): void {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    const trim = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.08, 0.14, d + 0.08),
        new THREE.MeshBasicMaterial({ color: trimColor }),
    );
    trim.position.set(x, y + h / 2 - 0.1, z);
    scene.add(trim);

    const box = new THREE.Box3().setFromCenterAndSize(
        new THREE.Vector3(x, y, z),
        new THREE.Vector3(w, h, d),
    );
    obstacles.push({ x, y, z, w, h, d, box });
}
