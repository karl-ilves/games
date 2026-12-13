import * as THREE from 'three';
import { MAP_CATALOG } from '../catalog';
import { MapId, PlatformBox } from '../types';

export interface LavaArena {
    group: THREE.Group;
    platforms: PlatformBox[];
    lavaMesh: THREE.Mesh;
    bounds: number;
    spawnPoint: THREE.Vector3;
}

export function buildLavaArena(scene: THREE.Scene, mapId: MapId): LavaArena {
    const def = MAP_CATALOG.find((m) => m.id === mapId) ?? MAP_CATALOG[0];
    scene.background = new THREE.Color(def.skyColor);
    scene.fog = new THREE.FogExp2(def.skyColor, 0.011);

    const group = new THREE.Group();
    const platforms: PlatformBox[] = [];
    const bounds = 28;

    // Safe ground floor
    const ground = new THREE.Mesh(
        new THREE.BoxGeometry(bounds * 2, 1, bounds * 2),
        new THREE.MeshStandardMaterial({ color: def.groundColor, roughness: 0.85 }),
    );
    ground.position.set(0, -0.5, 0);
    ground.receiveShadow = true;
    group.add(ground);

    if (mapId === 'jungle_temple') {
        buildJungleTempleCourse(group, platforms, def.platformColors);
    } else if (mapId === 'neon_obby') {
        buildNeonObbyCourse(group, platforms, def.platformColors);
    } else {
        buildCityTowerCourse(group, platforms, def.platformColors);
    }

    // Top victory platform
    const topPlat: PlatformBox = { x: 0, y: 47.5, z: 0, w: 8, h: 1, d: 8, color: 0xfacc15 };
    const topMesh = new THREE.Mesh(
        new THREE.BoxGeometry(topPlat.w, topPlat.h, topPlat.d),
        new THREE.MeshStandardMaterial({ color: topPlat.color, emissive: 0xca8a04, emissiveIntensity: 0.4 }),
    );
    topMesh.position.set(topPlat.x, topPlat.y, topPlat.z);
    group.add(topMesh);
    platforms.push(topPlat);

    // Rising Lava Plane
    const lavaGeo = new THREE.PlaneGeometry(bounds * 2.4, bounds * 2.4, 16, 16);
    lavaGeo.rotateX(-Math.PI / 2);
    const lavaMat = new THREE.MeshStandardMaterial({
        color: def.lavaColor,
        emissive: def.lavaColor,
        emissiveIntensity: 0.85,
        roughness: 0.25,
    });
    const lavaMesh = new THREE.Mesh(lavaGeo, lavaMat);
    lavaMesh.position.set(0, -0.6, 0);
    group.add(lavaMesh);

    scene.add(group);
    return {
        group,
        platforms,
        lavaMesh,
        bounds: bounds - 1,
        spawnPoint: new THREE.Vector3(0, 0, 14),
    };
}

function addPlatform(
    group: THREE.Group,
    platforms: PlatformBox[],
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    emissive = 0,
): void {
    const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({
            color,
            roughness: 0.5,
            metalness: emissive ? 0.35 : 0.15,
            emissive: emissive ? color : 0x000000,
            emissiveIntensity: emissive,
        }),
    );
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    platforms.push({ x, y, z, w, h, d, color });
}

function buildCityTowerCourse(group: THREE.Group, platforms: PlatformBox[], colors: number[]): void {
    // Visual central skyscraper core
    const towerCore = new THREE.Mesh(
        new THREE.BoxGeometry(7, 46, 7),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.35 }),
    );
    towerCore.position.set(0, 23, 0);
    group.add(towerCore);

    // Square fire-escape balconies & crane bridges climbing around the central skyscraper
    const corners = [
        [0, 8], [7, 8], [8, 0], [8, -7],
        [0, -8], [-7, -8], [-8, 0], [-8, 7],
    ];
    for (let i = 0; i < 44; i++) {
        const [bx, bz] = corners[i % corners.length];
        const y = 1.2 + i * 1.05;
        const isBridge = i % 4 === 2;
        const w = isBridge ? 5.6 : 4.2;
        const d = isBridge ? 3.2 : 4.2;
        addPlatform(group, platforms, bx, y, bz, w, 0.7, d, colors[i % colors.length]);
    }
}

function buildJungleTempleCourse(group: THREE.Group, platforms: PlatformBox[], colors: number[]): void {
    // Large stepped pyramid base levels at bottom
    addPlatform(group, platforms, 0, 0.8, 0, 22, 1.6, 22, 0x78350f);
    addPlatform(group, platforms, 0, 2.2, 0, 15, 1.4, 15, 0x92400e);

    // Giant jungle tree pillars around outer ring (visual landmarks)
    for (const [tx, tz] of [[-17, -17], [17, -17], [-17, 17], [17, 17]]) {
        const trunk = new THREE.Mesh(
            new THREE.CylinderGeometry(1.5, 2.1, 44, 10),
            new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.95 }),
        );
        trunk.position.set(tx, 22, tz);
        group.add(trunk);
    }

    // Wide stone temple ledges winding inward between the jungle pillars
    for (let i = 0; i < 40; i++) {
        const y = 3.5 + i * 1.1;
        const angle = i * 0.62;
        const r = 10.5 - (i / 40) * 3.5 + (i % 2 === 0 ? 1.0 : -1.0);
        const x = Math.cos(angle) * r;
        const z = Math.sin(angle) * r;
        const w = i % 4 === 0 ? 4.8 : 3.8;
        const d = i % 4 === 0 ? 4.8 : 3.8;
        addPlatform(group, platforms, x, y, z, w, 0.85, d, colors[i % colors.length]);
    }
}

function buildNeonObbyCourse(group: THREE.Group, platforms: PlatformBox[], colors: number[]): void {
    // Alternating narrow laser beams + dual-path neon floating pads
    for (let i = 0; i < 45; i++) {
        const y = 1.2 + i * 1.03;
        const t = i * 0.48;
        const r = 10.5 - (i / 45) * 4.5;
        const x = Math.cos(t) * r;
        const z = Math.sin(t) * r;
        const color = colors[i % colors.length];
        const isBeam = i % 3 === 1;
        const w = isBeam ? 5.0 : 3.1;
        const d = isBeam ? 1.8 : 3.1;
        addPlatform(group, platforms, x, y, z, w, 0.55, d, color, 0.45);
    }
}
