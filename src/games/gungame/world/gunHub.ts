import * as THREE from 'three';

export interface GunHubData {
    center: THREE.Vector3;
    halfSize: number;
    spawnPoint: THREE.Vector3;
}

export function buildGunHub(scene: THREE.Scene): GunHubData {
    const center = new THREE.Vector3(0, 0, -120);
    const size = 22; // Paras suurus: mitte liiga suur ega liiga väike (22x22m)
    const halfSize = size / 2 - 1.2;

    const group = new THREE.Group();
    group.position.copy(center);

    // Põrand
    const floor = new THREE.Mesh(
        new THREE.BoxGeometry(size, 0.5, size),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75, metalness: 0.15 }),
    );
    floor.position.y = -0.25;
    floor.receiveShadow = true;
    group.add(floor);

    const grid = new THREE.GridHelper(size, 11, 0x38bdf8, 0x334155);
    grid.position.y = 0.02;
    group.add(grid);

    // Madalad hub-seinad klaasi/neoon äärisega
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.6 });
    const wallH = 3.2;

    const walls = [
        { x: 0, z: -size / 2, w: size, d: 0.6 },
        { x: 0, z: size / 2, w: size, d: 0.6 },
        { x: -size / 2, z: 0, w: 0.6, d: size },
        { x: size / 2, z: 0, w: 0.6, d: size },
    ];
    for (const w of walls) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(w.w, wallH, w.d), wallMat);
        wall.position.set(w.x, wallH / 2, w.z);
        wall.castShadow = true;
        wall.receiveShadow = true;
        group.add(wall);

        const trim = new THREE.Mesh(new THREE.BoxGeometry(w.w, 0.15, w.d), trimMat);
        trim.position.set(w.x, wallH + 0.08, w.z);
        group.add(trim);
    }

    // Keskmine teleportimise platvorm
    const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(2.4, 2.7, 0.16, 24),
        new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0369a1, emissiveIntensity: 0.8 }),
    );
    pad.position.set(0, 0.08, -2);
    group.add(pad);

    // Relvade vitriinid tagaseina ääres
    const rackMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.4, roughness: 0.5 });
    for (let i = -2; i <= 2; i++) {
        const stand = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.1, 0.9), rackMat);
        stand.position.set(i * 3.2, 0.55, -size / 2 + 1.6);
        group.add(stand);

        const glow = new THREE.Mesh(
            new THREE.BoxGeometry(1.1, 0.08, 0.6),
            new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.7 }),
        );
        glow.position.set(i * 3.2, 1.14, -size / 2 + 1.6);
        group.add(glow);
    }

    // Hubi valgus
    const hubLight = new THREE.PointLight(0x38bdf8, 1.8, 35);
    hubLight.position.set(0, 6, 0);
    group.add(hubLight);

    scene.add(group);

    return {
        center,
        halfSize,
        spawnPoint: new THREE.Vector3(center.x, 0, center.z + 4),
    };
}
