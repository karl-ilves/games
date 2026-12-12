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
    const floorGeo = new THREE.PlaneGeometry(bounds * 2, bounds * 2);
    const floorMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.85,
        metalness: 0.1,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // Ruudustik põrandal
    const grid = new THREE.GridHelper(bounds * 2, 28, 0x334155, 0x0f172a);
    grid.position.y = 0.02;
    scene.add(grid);

    // Valgustus
    const hemi = new THREE.HemisphereLight(0xe2e8f0, 0x0f172a, 0.85);
    scene.add(hemi);

    const dir = new THREE.DirectionalLight(0xffffff, 1.1);
    dir.position.set(25, 40, 20);
    dir.castShadow = true;
    dir.shadow.mapSize.set(1024, 1024);
    scene.add(dir);

    // Areeni välisseinad
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
    const wallH = 6;
    const wallConfigs = [
        { x: 0, y: wallH / 2, z: -bounds, w: bounds * 2, h: wallH, d: 2 },
        { x: 0, y: wallH / 2, z: bounds, w: bounds * 2, h: wallH, d: 2 },
        { x: -bounds, y: wallH / 2, z: 0, w: 2, h: wallH, d: bounds * 2 },
        { x: bounds, y: wallH / 2, z: 0, w: 2, h: wallH, d: bounds * 2 },
    ];

    for (const wc of wallConfigs) {
        addBoxObstacle(scene, obstacles, wc.x, wc.y, wc.z, wc.w, wc.h, wc.d, wallMat);
    }

    // Taktikalised katted / kastid
    const coverMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6 });
    const accentMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.5 });

    const coverLayout = [
        { x: 0, y: 1.5, z: 0, w: 5, h: 3, d: 5, mat: accentMat },
        { x: -14, y: 1.5, z: -14, w: 6, h: 3, d: 2.5, mat: coverMat },
        { x: 14, y: 1.5, z: -14, w: 6, h: 3, d: 2.5, mat: coverMat },
        { x: -14, y: 1.5, z: 14, w: 6, h: 3, d: 2.5, mat: coverMat },
        { x: 14, y: 1.5, z: 14, w: 6, h: 3, d: 2.5, mat: coverMat },
        { x: -24, y: 1.25, z: 0, w: 3, h: 2.5, d: 8, mat: coverMat },
        { x: 24, y: 1.25, z: 0, w: 3, h: 2.5, d: 8, mat: coverMat },
        { x: 0, y: 1.25, z: -24, w: 8, h: 2.5, d: 3, mat: coverMat },
        { x: 0, y: 1.25, z: 24, w: 8, h: 2.5, d: 3, mat: coverMat },
    ];

    for (const c of coverLayout) {
        addBoxObstacle(scene, obstacles, c.x, c.y, c.z, c.w, c.h, c.d, c.mat);
    }

    // 20 spawn-punkti ringis üle areeni
    const spawnPoints: THREE.Vector3[] = [];
    for (let i = 0; i < 20; i++) {
        const angle = (i / 20) * Math.PI * 2;
        const radius = i % 2 === 0 ? 32 : 20;
        spawnPoints.push(new THREE.Vector3(Math.cos(angle) * radius, 1.7, Math.sin(angle) * radius));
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
): void {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    const box = new THREE.Box3().setFromCenterAndSize(
        new THREE.Vector3(x, y, z),
        new THREE.Vector3(w, h, d),
    );
    obstacles.push({ x, y, z, w, h, d, box });
}
