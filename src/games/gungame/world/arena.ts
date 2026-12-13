import * as THREE from 'three';
import { ArenaObstacle, MapId } from '../types';

export interface ArenaData {
    group: THREE.Group;
    obstacles: ArenaObstacle[];
    spawnPoints: THREE.Vector3[];
    bounds: number;
}

export function buildArena(scene: THREE.Scene, mapId: MapId = 'neon_arena'): ArenaData {
    const obstacles: ArenaObstacle[] = [];
    const group = new THREE.Group();

    const bounds = mapId === 'desert_base' ? 46 : mapId === 'night_lab' ? 40 : 42;
    const skyColor = mapId === 'desert_base' ? 0x3b2210 : mapId === 'night_lab' ? 0x090414 : 0x050b16;
    scene.background = new THREE.Color(skyColor);
    scene.fog = new THREE.FogExp2(skyColor, mapId === 'desert_base' ? 0.0085 : 0.011);

    const theme = mapId === 'desert_base'
        ? { floor: 0x9a5b25, grid1: 0xd97706, grid2: 0x5c3412, wall: 0x7c4a1d, cover: 0xb45309, center: 0xc2410c, trim: 0xfbbf24, light: 0xfde68a }
        : mapId === 'night_lab'
            ? { floor: 0x110e24, grid1: 0x22d3ee, grid2: 0x1e1b4b, wall: 0x241d4a, cover: 0x312e81, center: 0x6d28d9, trim: 0x22d3ee, light: 0xa855f7 }
            : { floor: 0x0b1220, grid1: 0x0ea5e9, grid2: 0x1e293b, wall: 0x1e293b, cover: 0x334155, center: 0x0284c7, trim: 0x38bdf8, light: 0x38bdf8 };

    const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(bounds * 2, bounds * 2),
        new THREE.MeshStandardMaterial({ color: theme.floor, roughness: mapId === 'desert_base' ? 0.92 : 0.72, metalness: mapId === 'desert_base' ? 0.05 : 0.25 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    group.add(floor);

    const grid = new THREE.GridHelper(bounds * 2, mapId === 'desert_base' ? 18 : 28, theme.grid1, theme.grid2);
    grid.position.y = 0.02;
    group.add(grid);

    group.add(new THREE.HemisphereLight(
        mapId === 'desert_base' ? 0xfef3c7 : 0xe2e8f0,
        mapId === 'desert_base' ? 0x451a03 : 0x020617,
        mapId === 'desert_base' ? 1.1 : 0.85,
    ));

    const dir = new THREE.DirectionalLight(mapId === 'desert_base' ? 0xfffbeb : 0xffffff, mapId === 'desert_base' ? 1.35 : 1.1);
    dir.position.set(25, 42, 20);
    dir.castShadow = true;
    dir.shadow.mapSize.set(1024, 1024);
    group.add(dir);

    const centerGlow = new THREE.PointLight(theme.light, 2.5, 46);
    centerGlow.position.set(0, 7, 0);
    group.add(centerGlow);

    // Outer boundary walls
    const wallMat = new THREE.MeshStandardMaterial({ color: theme.wall, roughness: 0.7 });
    const wallH = mapId === 'night_lab' ? 7 : 6;
    const wallConfigs = [
        { x: 0, y: wallH / 2, z: -bounds, w: bounds * 2, h: wallH, d: 2 },
        { x: 0, y: wallH / 2, z: bounds, w: bounds * 2, h: wallH, d: 2 },
        { x: -bounds, y: wallH / 2, z: 0, w: 2, h: wallH, d: bounds * 2 },
        { x: bounds, y: wallH / 2, z: 0, w: 2, h: wallH, d: bounds * 2 },
    ];
    for (const wc of wallConfigs) {
        addBoxObstacle(group, obstacles, wc.x, wc.y, wc.z, wc.w, wc.h, wc.d, wallMat, theme.trim);
    }

    if (mapId === 'desert_base') {
        buildDesertBaseLayout(group, obstacles, theme);
    } else if (mapId === 'night_lab') {
        buildNightLabLayout(group, obstacles, theme);
    } else {
        buildNeonArenaLayout(group, obstacles, theme);
    }

    // Build safe spawn points avoiding all obstacles
    const spawnPoints: THREE.Vector3[] = [];
    const safeLimit = bounds - 4;
    for (let i = 0; i < 48 && spawnPoints.length < 20; i++) {
        const angle = (i / 48) * Math.PI * 2;
        const r = i % 3 === 0 ? safeLimit * 0.85 : i % 3 === 1 ? safeLimit * 0.58 : safeLimit * 0.32;
        const candidate = new THREE.Vector3(Math.cos(angle) * r, 0, Math.sin(angle) * r);
        if (!overlapsObstacle(candidate, 1.8, obstacles)) {
            spawnPoints.push(candidate);
        }
    }
    if (spawnPoints.length === 0) {
        spawnPoints.push(new THREE.Vector3(0, 0, safeLimit * 0.75));
    }

    scene.add(group);
    return { group, obstacles, spawnPoints, bounds: bounds - 2 };
}

function buildNeonArenaLayout(
    group: THREE.Group,
    obstacles: ArenaObstacle[],
    theme: { cover: number; center: number; trim: number },
): void {
    const coverMat = new THREE.MeshStandardMaterial({ color: theme.cover, roughness: 0.45, metalness: 0.35 });
    const centerMat = new THREE.MeshStandardMaterial({ color: theme.center, roughness: 0.35, metalness: 0.45 });

    // Central cyber monolith
    addBoxObstacle(group, obstacles, 0, 2.2, 0, 5.2, 4.4, 5.2, centerMat, 0xfacc15);

    // 4 glowing cyber pillars around mid ring
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.6, roughness: 0.3 });
    for (const [px, pz] of [[-11, -11], [11, -11], [-11, 11], [11, 11]]) {
        addBoxObstacle(group, obstacles, px, 3.0, pz, 2.4, 6.0, 2.4, pillarMat, 0x38bdf8);
    }

    // 4 angled flank shields + side cyber gates
    const shields = [
        { x: -19, z: -19, w: 8, h: 2.8, d: 2.2 },
        { x: 19, z: -19, w: 8, h: 2.8, d: 2.2 },
        { x: -19, z: 19, w: 8, h: 2.8, d: 2.2 },
        { x: 19, z: 19, w: 8, h: 2.8, d: 2.2 },
        { x: -27, z: 0, w: 2.8, h: 3.4, d: 11 },
        { x: 27, z: 0, w: 2.8, h: 3.4, d: 11 },
        { x: 0, z: -26, w: 11, h: 2.4, d: 2.6 },
        { x: 0, z: 26, w: 11, h: 2.4, d: 2.6 },
    ];
    for (const s of shields) {
        addBoxObstacle(group, obstacles, s.x, s.h / 2, s.z, s.w, s.h, s.d, coverMat, theme.trim);
    }
}

function buildDesertBaseLayout(
    group: THREE.Group,
    obstacles: ArenaObstacle[],
    theme: { cover: number; center: number; trim: number },
): void {
    const sandWallMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 });
    const containerRedMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.55, metalness: 0.35 });
    const containerTealMat = new THREE.MeshStandardMaterial({ color: 0x115e59, roughness: 0.55, metalness: 0.35 });
    const containerGoldMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.55, metalness: 0.3 });
    const crateMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.75 });

    // Cargo containers forming distinct military lanes (asymmetric yard)
    addBoxObstacle(group, obstacles, -14, 1.6, -6, 3.2, 3.2, 11.5, containerRedMat, 0xfca5a5);
    addBoxObstacle(group, obstacles, -14, 4.4, -8.5, 3.2, 2.4, 6.2, containerGoldMat, 0xfde047);
    addBoxObstacle(group, obstacles, 15, 1.6, 5, 3.2, 3.2, 12.0, containerTealMat, 0x5eead4);
    addBoxObstacle(group, obstacles, 2, 1.6, -18, 12.0, 3.2, 3.2, containerGoldMat, 0xfbbf24);
    addBoxObstacle(group, obstacles, -4, 1.6, 19, 11.0, 3.2, 3.2, containerRedMat, 0xfca5a5);

    // Watchtower / command bunker in northeast & southwest corners
    addBoxObstacle(group, obstacles, 24, 3.0, -22, 7.0, 6.0, 7.0, sandWallMat, theme.trim);
    addBoxObstacle(group, obstacles, -25, 2.6, 22, 6.5, 5.2, 6.5, sandWallMat, theme.trim);

    // Low sandbag walls & staggered compound corridor walls
    const barriers = [
        { x: -3, z: -2, w: 6.5, h: 1.9, d: 2.2 },
        { x: 5, z: 3, w: 2.2, h: 1.9, d: 6.5 },
        { x: -29, z: -8, w: 8.5, h: 2.8, d: 2.4 },
        { x: 29, z: 10, w: 8.5, h: 2.8, d: 2.4 },
        { x: -8, z: -31, w: 2.4, h: 2.8, d: 9.0 },
        { x: 10, z: 31, w: 2.4, h: 2.8, d: 9.0 },
    ];
    for (const b of barriers) {
        addBoxObstacle(group, obstacles, b.x, b.h / 2, b.z, b.w, b.h, b.d, sandWallMat, 0xfde68a);
    }

    // Wooden supply crate clusters scattered for cover
    const crates = [
        [-22, -19, 2.2], [-20, -17.5, 1.6], [22, 18, 2.4], [24.2, 19.5, 1.7],
        [4, -8, 2.0], [-6, 10, 2.0], [18, -8, 2.1], [-22, 7, 2.2],
    ];
    for (const [cx, cz, size] of crates) {
        addBoxObstacle(group, obstacles, cx, size / 2, cz, size, size, size, crateMat, 0xf59e0b);
    }
}

function buildNightLabLayout(
    group: THREE.Group,
    obstacles: ArenaObstacle[],
    theme: { cover: number; center: number; trim: number },
): void {
    const labWallMat = new THREE.MeshStandardMaterial({ color: 0x2e1065, roughness: 0.4, metalness: 0.5 });
    const rackMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.7 });
    const podMat = new THREE.MeshStandardMaterial({
        color: 0x06b6d4,
        emissive: 0x0891b2,
        emissiveIntensity: 0.65,
        roughness: 0.2,
    });

    // Central glowing bio-reactor core + 4 cryo containment tubes
    addCylinderObstacle(group, obstacles, 0, 2.8, 0, 2.4, 5.6, podMat, 0x22d3ee);
    for (const [px, pz] of [[-9, 0], [9, 0], [0, -9], [0, 9]]) {
        addCylinderObstacle(group, obstacles, px, 2.2, pz, 1.5, 4.4, podMat, 0xa855f7);
    }

    // 4 Corner Laboratory Rooms with doorway openings (walled maze chambers)
    const roomWalls = [
        // NW Lab Chamber (room centered at -24, -24 with South & East doorways)
        { x: -16, z: -29, w: 2.0, h: 4.5, d: 10 },
        { x: -29, z: -16, w: 10, h: 4.5, d: 2.0 },
        // NE Lab Chamber
        { x: 16, z: -29, w: 2.0, h: 4.5, d: 10 },
        { x: 29, z: -16, w: 10, h: 4.5, d: 2.0 },
        // SW Lab Chamber
        { x: -16, z: 29, w: 2.0, h: 4.5, d: 10 },
        { x: -29, z: 16, w: 10, h: 4.5, d: 2.0 },
        // SE Lab Chamber
        { x: 16, z: 29, w: 2.0, h: 4.5, d: 10 },
        { x: 29, z: 16, w: 10, h: 4.5, d: 2.0 },
    ];
    for (const rw of roomWalls) {
        addBoxObstacle(group, obstacles, rw.x, rw.h / 2, rw.z, rw.w, rw.h, rw.d, labWallMat, theme.trim);
    }

    // Server racks & low glass-lab consoles
    const racks = [
        { x: -15, z: -10, w: 2.2, h: 3.2, d: 5.0 },
        { x: 15, z: 10, w: 2.2, h: 3.2, d: 5.0 },
        { x: 15, z: -10, w: 2.2, h: 3.2, d: 5.0 },
        { x: -15, z: 10, w: 2.2, h: 3.2, d: 5.0 },
        { x: -26, z: 0, w: 4.5, h: 2.2, d: 3.0 },
        { x: 26, z: 0, w: 4.5, h: 2.2, d: 3.0 },
    ];
    for (const r of racks) {
        addBoxObstacle(group, obstacles, r.x, r.h / 2, r.z, r.w, r.h, r.d, rackMat, 0x22d3ee);
    }
}

function overlapsObstacle(pos: THREE.Vector3, radius: number, obstacles: ArenaObstacle[]): boolean {
    const pBox = new THREE.Box3(
        new THREE.Vector3(pos.x - radius, 0.1, pos.z - radius),
        new THREE.Vector3(pos.x + radius, 2.0, pos.z + radius),
    );
    return obstacles.some((o) => pBox.intersectsBox(o.box));
}

function addBoxObstacle(
    group: THREE.Group,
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
    group.add(mesh);

    const trim = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.08, 0.14, d + 0.08),
        new THREE.MeshBasicMaterial({ color: trimColor }),
    );
    trim.position.set(x, y + h / 2 - 0.1, z);
    group.add(trim);

    const box = new THREE.Box3().setFromCenterAndSize(
        new THREE.Vector3(x, y, z),
        new THREE.Vector3(w, h, d),
    );
    obstacles.push({ x, y, z, w, h, d, box });
}

function addCylinderObstacle(
    group: THREE.Group,
    obstacles: ArenaObstacle[],
    x: number,
    y: number,
    z: number,
    radius: number,
    height: number,
    mat: THREE.Material,
    trimColor: number,
): void {
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 18), mat);
    cyl.position.set(x, y, z);
    cyl.castShadow = true;
    cyl.receiveShadow = true;
    group.add(cyl);

    const ring = new THREE.Mesh(
        new THREE.CylinderGeometry(radius + 0.12, radius + 0.12, 0.22, 18),
        new THREE.MeshBasicMaterial({ color: trimColor }),
    );
    ring.position.set(x, y + height / 2 - 0.15, z);
    group.add(ring);

    const box = new THREE.Box3().setFromCenterAndSize(
        new THREE.Vector3(x, y, z),
        new THREE.Vector3(radius * 2, height, radius * 2),
    );
    obstacles.push({ x, y, z, w: radius * 2, h: height, d: radius * 2, box });
}
