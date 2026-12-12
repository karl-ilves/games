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
    scene.fog = new THREE.FogExp2(def.skyColor, 0.012);

    const group = new THREE.Group();
    const platforms: PlatformBox[] = [];
    const bounds = 28;

    // Safe ground floor
    const groundGeo = new THREE.BoxGeometry(bounds * 2, 1, bounds * 2);
    const groundMat = new THREE.MeshStandardMaterial({ color: def.groundColor, roughness: 0.85 });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.set(0, -0.5, 0);
    ground.receiveShadow = true;
    group.add(ground);

    // Procedural spiral climbing tower platforms up to y = 46m
    const totalPlatforms = 46;
    for (let i = 0; i < totalPlatforms; i++) {
        const angle = i * 0.58;
        const radius = 6 + (i % 4) * 3.2;
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;
        const y = 1.4 + i * 0.98;
        const w = i > 35 ? 3.2 : 4.2;
        const d = i > 35 ? 3.2 : 4.2;
        const h = 0.65;
        const color = def.platformColors[i % def.platformColors.length];

        const mesh = new THREE.Mesh(
            new THREE.BoxGeometry(w, h, d),
            new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.15 }),
        );
        mesh.position.set(x, y, z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);

        platforms.push({ x, y, z, w, h, d, color });
    }

    // Top victory platform
    const topPlat = { x: 0, y: 47.5, z: 0, w: 8, h: 1, d: 8, color: 0xfacc15 };
    const topMesh = new THREE.Mesh(
        new THREE.BoxGeometry(topPlat.w, topPlat.h, topPlat.d),
        new THREE.MeshStandardMaterial({ color: topPlat.color, emissive: 0xca8a04, emissiveIntensity: 0.35 }),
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
        spawnPoint: new THREE.Vector3(0, 0, 12),
    };
}
