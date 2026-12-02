import * as THREE from 'three';
import { CITY_BUILDINGS } from '../catalog';
import { BuildingDef } from '../types';

export interface TrafficCar {
    mesh: THREE.Group;
    axis: 'x' | 'z';
    dir: 1 | -1;
    speed: number;
    limit: number;
}

export interface CityWorldResult {
    cars: TrafficCar[];
    buildings: BuildingDef[];
}

function createCarMesh(color: number): THREE.Group {
    const car = new THREE.Group();
    const body = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, 0.85, 4.4),
        new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.4 })
    );
    body.position.y = 0.65;
    body.castShadow = true;
    car.add(body);

    const cabin = new THREE.Mesh(
        new THREE.BoxGeometry(1.9, 0.7, 2.3),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.2 })
    );
    cabin.position.set(0, 1.35, -0.2);
    cabin.castShadow = true;
    car.add(cabin);

    const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.25, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 });
    for (const [wx, wz] of [[-1.1, 1.35], [1.1, 1.35], [-1.1, -1.35], [1.1, -1.35]]) {
        const w = new THREE.Mesh(wheelGeo, wheelMat);
        w.position.set(wx, 0.38, wz);
        car.add(w);
    }

    // Glowing headlights & red taillights
    const headMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfef08a, emissiveIntensity: 1.5 });
    const tailMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.5 });
    for (const lx of [-0.7, 0.7]) {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.2, 0.1), headMat);
        hl.position.set(lx, 0.65, 2.22);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.2, 0.1), tailMat);
        tl.position.set(lx, 0.65, -2.22);
        car.add(hl, tl);
    }
    return car;
}

export function buildBigCityWorld(scene: THREE.Scene): CityWorldResult {
    // Huge ground
    const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(420, 420),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.95 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // Main avenues (asphalt roads)
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
    const laneMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 });

    for (const zPos of [-70, 0, 70]) {
        const road = new THREE.Mesh(new THREE.BoxGeometry(400, 0.06, 14), roadMat);
        road.position.set(0, 0.03, zPos);
        road.receiveShadow = true;
        scene.add(road);

        for (let x = -180; x <= 180; x += 14) {
            const dash = new THREE.Mesh(new THREE.BoxGeometry(6, 0.07, 0.3), laneMat);
            dash.position.set(x, 0.04, zPos);
            scene.add(dash);
        }
    }

    for (const xPos of [-70, 0, 70]) {
        const road = new THREE.Mesh(new THREE.BoxGeometry(14, 0.06, 400), roadMat);
        road.position.set(xPos, 0.03, 0);
        road.receiveShadow = true;
        scene.add(road);

        for (let z = -180; z <= 180; z += 14) {
            const dash = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.07, 6), laneMat);
            dash.position.set(xPos, 0.04, z);
            scene.add(dash);
        }
    }

    // Functional city buildings
    for (const b of CITY_BUILDINGS) {
        if (b.type === 'park') {
            const grass = new THREE.Mesh(
                new THREE.BoxGeometry(b.width, 0.2, b.depth),
                new THREE.MeshStandardMaterial({ color: b.color, roughness: 0.9 })
            );
            grass.position.set(b.x, 0.1, b.z);
            grass.receiveShadow = true;
            scene.add(grass);

            for (let tx = -10; tx <= 10; tx += 10) {
                for (let tz = -10; tz <= 10; tz += 10) {
                    const trunk = new THREE.Mesh(
                        new THREE.CylinderGeometry(0.35, 0.45, 3, 8),
                        new THREE.MeshStandardMaterial({ color: 0x78350f })
                    );
                    trunk.position.set(b.x + tx, 1.5, b.z + tz);
                    const leaves = new THREE.Mesh(
                        new THREE.SphereGeometry(2.2, 10, 10),
                        new THREE.MeshStandardMaterial({ color: 0x16a34a })
                    );
                    leaves.position.set(b.x + tx, 3.8, b.z + tz);
                    scene.add(trunk, leaves);
                }
            }
            continue;
        }

        const mesh = new THREE.Mesh(
            new THREE.BoxGeometry(b.width, b.height, b.depth),
            new THREE.MeshStandardMaterial({ color: b.color, roughness: 0.7 })
        );
        mesh.position.set(b.x, b.height / 2, b.z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        scene.add(mesh);

        const roof = new THREE.Mesh(
            new THREE.BoxGeometry(b.width + 0.6, 0.8, b.depth + 0.6),
            new THREE.MeshStandardMaterial({ color: b.accentColor, roughness: 0.6 })
        );
        roof.position.set(b.x, b.height + 0.4, b.z);
        scene.add(roof);

        // Door
        const door = new THREE.Mesh(
            new THREE.BoxGeometry(2.6, 3.6, 0.3),
            new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.5, roughness: 0.2 })
        );
        door.position.set(b.x, 1.8, b.z + b.depth / 2 + 0.1);
        scene.add(door);

        // Glowing 3D windows
        const winMat = new THREE.MeshStandardMaterial({
            color: 0xfef08a,
            emissive: 0xfde047,
            emissiveIntensity: 0.45,
            roughness: 0.2,
            metalness: 0.6,
        });
        for (let wy = 3.5; wy < b.height - 1.5; wy += 3.2) {
            for (let wx = -b.width / 2 + 3.2; wx <= b.width / 2 - 3.2; wx += 4.2) {
                if (wy < 4.5 && Math.abs(wx) < 2.2) continue; // skip door area
                const win = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.6, 0.15), winMat);
                win.position.set(b.x + wx, wy, b.z + b.depth / 2 + 0.08);
                scene.add(win);
            }
        }
    }

    // Background skyline skyscrapers for a huge city feel
    const skyColors = [0x475569, 0x64748b, 0x334155, 0x94a3b8];
    const skylineCoords = [
        [-140, -110], [-140, -40], [-140, 40], [-140, 110],
        [145, -110], [145, -40], [145, 40], [145, 110],
        [-35, -115], [35, -115], [-35, 115], [35, 115],
    ];
    skylineCoords.forEach(([sx, sz], idx) => {
        const h = 20 + (idx % 4) * 12;
        const tower = new THREE.Mesh(
            new THREE.BoxGeometry(22, h, 22),
            new THREE.MeshStandardMaterial({ color: skyColors[idx % skyColors.length], roughness: 0.8 })
        );
        tower.position.set(sx, h / 2, sz);
        tower.castShadow = true;
        scene.add(tower);
    });

    // GTA 6 Vice City style palm trees & glowing streetlamps along main avenues
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
    const palmMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.7 });
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7 });
    const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 2.0 });
    for (let px = -150; px <= 150; px += 30) {
        for (const pz of [-10, 10]) {
            const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.35, 5.5, 7), trunkMat);
            trunk.position.set(px, 2.75, pz);
            trunk.castShadow = true;
            const crown = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.4, 7), palmMat);
            crown.position.set(px, 5.8, pz);
            scene.add(trunk, crown);

            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 6.5, 8), poleMat);
            pole.position.set(px + 12, 3.25, pz);
            const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), bulbMat);
            bulb.position.set(px + 12, 6.6, pz);
            scene.add(pole, bulb);
        }
    }

    // Animated traffic cars
    const carColors = [0xef4444, 0x3b82f6, 0x10b981, 0xf59e0b, 0xe2e8f0, 0x8b5cf6];
    const cars: TrafficCar[] = [];
    for (let i = 0; i < 14; i++) {
        const axis: 'x' | 'z' = i % 2 === 0 ? 'x' : 'z';
        const dir: 1 | -1 = i % 4 < 2 ? 1 : -1;
        const laneOffset = dir === 1 ? 3.2 : -3.2;
        const roadCoord = [-70, 0, 70][i % 3];
        const carMesh = createCarMesh(carColors[i % carColors.length]);

        if (axis === 'x') {
            carMesh.position.set(-160 + i * 24, 0, roadCoord + laneOffset);
            carMesh.rotation.y = dir === 1 ? Math.PI / 2 : -Math.PI / 2;
        } else {
            carMesh.position.set(roadCoord + laneOffset, 0, -160 + i * 24);
            carMesh.rotation.y = dir === 1 ? 0 : Math.PI;
        }
        scene.add(carMesh);
        cars.push({
            mesh: carMesh,
            axis,
            dir,
            speed: 10 + (i % 5) * 3,
            limit: 185,
        });
    }

    return { cars, buildings: CITY_BUILDINGS };
}

export function updateTrafficCars(cars: TrafficCar[], dt: number): void {
    for (const c of cars) {
        if (c.axis === 'x') {
            c.mesh.position.x += c.dir * c.speed * dt;
            if (c.mesh.position.x > c.limit) c.mesh.position.x = -c.limit;
            if (c.mesh.position.x < -c.limit) c.mesh.position.x = c.limit;
        } else {
            c.mesh.position.z += c.dir * c.speed * dt;
            if (c.mesh.position.z > c.limit) c.mesh.position.z = -c.limit;
            if (c.mesh.position.z < -c.limit) c.mesh.position.z = c.limit;
        }
    }
}
