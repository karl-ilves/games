import * as THREE from 'three';
import { DISTRICTS, ROAD_COORDS, STATION_LOCATIONS } from '../catalog';
import { Vec2 } from '../types';

function createWindowTexture(baseHex: string, windowHex: string): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        ctx.fillStyle = baseHex;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        for (let y = 10; y < 244; y += 16) {
            for (let x = 10; x < 118; x += 18) {
                const lit = Math.random() > 0.34;
                ctx.fillStyle = lit ? windowHex : 'rgba(15, 23, 42, 0.85)';
                ctx.fillRect(x, y, 10, 9);
            }
        }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
}

function snapNearestRoad(value: number): number {
    let best: number = ROAD_COORDS[0];
    let bestDist = Math.abs(value - best);
    for (const coord of ROAD_COORDS) {
        const d = Math.abs(value - coord);
        if (d < bestDist) {
            best = coord;
            bestDist = d;
        }
    }
    return best;
}

/**
 * Computes an orthogonal street-grid waypoint list between two world points.
 */
export function computeStreetPath(from: Vec2, to: Vec2): Vec2[] {
    const startRoadX = snapNearestRoad(from.x);
    const startRoadZ = snapNearestRoad(from.z);
    const endRoadX = snapNearestRoad(to.x);
    const endRoadZ = snapNearestRoad(to.z);

    const pts: Vec2[] = [];
    const pushIfMoved = (p: Vec2) => {
        const prev = pts[pts.length - 1] || from;
        if (Math.hypot(p.x - prev.x, p.z - prev.z) > 0.35) {
            pts.push(p);
        }
    };

    pushIfMoved({ x: startRoadX, z: startRoadZ });
    pushIfMoved({ x: endRoadX, z: startRoadZ });
    pushIfMoved({ x: endRoadX, z: endRoadZ });
    pushIfMoved({ x: to.x, z: to.z });

    return pts.length > 0 ? pts : [{ x: to.x, z: to.z }];
}

export interface CityWorld {
    group: THREE.Group;
    districtMarkers: Map<string, THREE.Mesh>;
}

/**
 * Builds the 3D miniature city environment: road network, emergency stations, skyscrapers, park, harbor & overpass.
 */
export function buildCityWorld(scene: THREE.Scene): CityWorld {
    scene.background = new THREE.Color(0x0b1320);
    scene.fog = new THREE.FogExp2(0x0b1320, 0.0062);

    const group = new THREE.Group();
    const districtMarkers = new Map<string, THREE.Mesh>();

    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.85);
    group.add(hemi);

    const sun = new THREE.DirectionalLight(0xe0f2fe, 1.15);
    sun.position.set(38, 65, 32);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -56;
    sun.shadow.camera.right = 56;
    sun.shadow.camera.top = 56;
    sun.shadow.camera.bottom = -56;
    group.add(sun);

    // City ground base
    const baseGeo = new THREE.BoxGeometry(116, 2, 116);
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x16202e, roughness: 0.92 });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = -1.0;
    base.receiveShadow = true;
    group.add(base);

    // Harbor water edge along East (+X > 47)
    const waterGeo = new THREE.BoxGeometry(20, 0.8, 116);
    const waterMat = new THREE.MeshStandardMaterial({ color: 0x0c4a6e, roughness: 0.25, metalness: 0.45 });
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.position.set(57, -0.35, 0);
    group.add(water);

    // Asphalt Roads along grid lines
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.45 });

    for (const c of ROAD_COORDS) {
        const roadH = new THREE.Mesh(new THREE.BoxGeometry(96, 0.08, 4.2), roadMat);
        roadH.position.set(0, 0.04, c);
        roadH.receiveShadow = true;
        group.add(roadH);

        const roadV = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.08, 96), roadMat);
        roadV.position.set(c, 0.05, 0);
        roadV.receiveShadow = true;
        group.add(roadV);

        // Subtle center lane stripe
        const stripeH = new THREE.Mesh(new THREE.BoxGeometry(92, 0.02, 0.14), stripeMat);
        stripeH.position.set(0, 0.095, c);
        group.add(stripeH);

        const stripeV = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 92), stripeMat);
        stripeV.position.set(c, 0.098, 0);
        group.add(stripeV);
    }

    // Highway Overpass spanning North edge near z = -40
    const overpassMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
    const overpassDeck = new THREE.Mesh(new THREE.BoxGeometry(96, 0.6, 5.2), overpassMat);
    overpassDeck.position.set(0, 3.2, -40);
    overpassDeck.castShadow = true;
    overpassDeck.receiveShadow = true;
    group.add(overpassDeck);
    for (let px = -40; px <= 40; px += 16) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.2, 1.1), overpassMat);
        pillar.position.set(px, 1.6, -42.4);
        group.add(pillar);
    }

    // Procedural City Blocks between ROAD_COORDS (blocks centered at -32, -16, 0, 16, 32)
    const blockCenters = [-32, -16, 0, 16, 32];
    const texCyan = createWindowTexture('#1e293b', '#38bdf8');
    const texWarm = createWindowTexture('#242938', '#fde68a');
    const texViolet = createWindowTexture('#1c1e33', '#c084fc');

    for (const bx of blockCenters) {
        for (const bz of blockCenters) {
            // Pine Park block around (-32, 16)
            if (bx === -32 && bz === 16) {
                const lawn = new THREE.Mesh(
                    new THREE.BoxGeometry(10.8, 0.14, 10.8),
                    new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.9 })
                );
                lawn.position.set(bx, 0.07, bz);
                lawn.receiveShadow = true;
                group.add(lawn);

                for (let t = 0; t < 6; t++) {
                    const tx = bx + ((t % 3) - 1) * 3.1;
                    const tz = bz + (Math.floor(t / 3) - 0.5) * 4.2;
                    const trunk = new THREE.Mesh(
                        new THREE.CylinderGeometry(0.18, 0.22, 1.1, 6),
                        new THREE.MeshStandardMaterial({ color: 0x78350f })
                    );
                    trunk.position.set(tx, 0.55, tz);
                    const foliage = new THREE.Mesh(
                        new THREE.ConeGeometry(1.05, 2.5, 7),
                        new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.8 })
                    );
                    foliage.position.set(tx, 2.0, tz);
                    foliage.castShadow = true;
                    group.add(trunk, foliage);
                }
                continue;
            }

            // Skip blocks occupied directly by Emergency HQ stations? Keep nice low plaza beside stations
            const isStationBlock =
                (bx === -16 && bz === -16) ||
                (bx === 16 && bz === -16) ||
                (bx === 16 && bz === 16);

            if (isStationBlock) continue;

            // Spawn 2-3 varied towers per block
            const seed = Math.abs(bx * 7 + bz * 13);
            const towerCount = 2 + (seed % 2);
            const mats = [
                new THREE.MeshStandardMaterial({ map: texCyan, roughness: 0.55 }),
                new THREE.MeshStandardMaterial({ map: texWarm, roughness: 0.6 }),
                new THREE.MeshStandardMaterial({ map: texViolet, roughness: 0.55 }),
            ];

            for (let i = 0; i < towerCount; i++) {
                const h = 4.5 + ((seed + i * 5) % 11);
                const w = 3.6 + ((i + seed) % 2) * 1.1;
                const d = 3.6 + ((seed + i) % 2) * 1.1;
                const ox = bx + (i === 0 ? -2.4 : i === 1 ? 2.4 : 0);
                const oz = bz + (i === 0 ? -2.1 : i === 1 ? 2.2 : -2.2);
                const bldg = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats[(seed + i) % mats.length]);
                bldg.position.set(ox, h / 2, oz);
                bldg.castShadow = true;
                bldg.receiveShadow = true;
                group.add(bldg);
            }
        }
    }

    // Emergency Stations (distinctive colored roofs & glowing pads)
    buildStationBuilding(group, STATION_LOCATIONS.police.pos.x + 5.5, STATION_LOCATIONS.police.pos.z - 5.5, 0x2563eb, 'PD');
    buildStationBuilding(group, STATION_LOCATIONS.fire.pos.x - 5.5, STATION_LOCATIONS.fire.pos.z - 5.5, 0xdc2626, 'FD');
    buildStationBuilding(group, STATION_LOCATIONS.ambulance.pos.x + 5.5, STATION_LOCATIONS.ambulance.pos.z - 5.5, 0x06b6d4, 'ER');

    // Subtle district rings at known addresses
    for (const d of DISTRICTS) {
        const ring = new THREE.Mesh(
            new THREE.RingGeometry(1.4, 1.8, 24),
            new THREE.MeshBasicMaterial({ color: d.accentColor, side: THREE.DoubleSide, transparent: true, opacity: 0.25 })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(d.roadPos.x, 0.12, d.roadPos.z);
        group.add(ring);
        districtMarkers.set(d.id, ring);
    }

    scene.add(group);
    return { group, districtMarkers };
}

function buildStationBuilding(parent: THREE.Group, x: number, z: number, colorHex: number, tag: 'PD' | 'FD' | 'ER'): void {
    const pad = new THREE.Mesh(
        new THREE.BoxGeometry(8.6, 0.2, 8.6),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 })
    );
    pad.position.set(x, 0.1, z);
    parent.add(pad);

    const hall = new THREE.Mesh(
        new THREE.BoxGeometry(6.8, 3.2, 6.2),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 })
    );
    hall.position.set(x, 1.7, z);
    hall.castShadow = true;
    parent.add(hall);

    const roofBeacon = new THREE.Mesh(
        new THREE.BoxGeometry(6.9, 0.45, 6.3),
        new THREE.MeshStandardMaterial({ color: colorHex, emissive: colorHex, emissiveIntensity: 0.45 })
    );
    roofBeacon.position.set(x, 3.45, z);
    parent.add(roofBeacon);

    if (tag === 'ER') {
        const crossMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        const c1 = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.1, 0.8), crossMat);
        const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.1, 2.8), crossMat);
        c1.position.set(x, 3.72, z);
        c2.position.set(x, 3.72, z);
        parent.add(c1, c2);
    }
}
