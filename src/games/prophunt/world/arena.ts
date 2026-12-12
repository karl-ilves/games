import * as THREE from 'three';
import { buildPropMesh } from '../models/propModels';
import { ArenaObstacle, PropType } from '../types';

export interface PropHuntArena {
    group: THREE.Group;
    obstacles: ArenaObstacle[];
    bounds: number;
    hiderSpawn: THREE.Vector3;
    seekerSpawn: THREE.Vector3;
}

export function buildPropHuntArena(scene: THREE.Scene): PropHuntArena {
    scene.background = new THREE.Color(0x0f172a);
    scene.fog = new THREE.FogExp2(0x0f172a, 0.014);

    const group = new THREE.Group();
    const obstacles: ArenaObstacle[] = [];
    const bounds = 28;

    const floor = new THREE.Mesh(
        new THREE.BoxGeometry(bounds * 2, 1, bounds * 2),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 }),
    );
    floor.position.y = -0.5;
    floor.receiveShadow = true;
    group.add(floor);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75 });
    const addWall = (x: number, y: number, z: number, w: number, h: number, d: number) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
        m.position.set(x, y, z);
        m.castShadow = true;
        m.receiveShadow = true;
        group.add(m);
        obstacles.push({
            box: new THREE.Box3(
                new THREE.Vector3(x - w / 2, y - h / 2, z - d / 2),
                new THREE.Vector3(x + w / 2, y + h / 2, z + d / 2),
            ),
        });
    };

    addWall(0, 3, -bounds, bounds * 2, 6, 1);
    addWall(0, 3, bounds, bounds * 2, 6, 1);
    addWall(-bounds, 3, 0, 1, 6, bounds * 2);
    addWall(bounds, 3, 0, 1, 6, bounds * 2);

    addWall(-10, 2.5, -8, 12, 5, 1.2);
    addWall(10, 2.5, -8, 12, 5, 1.2);
    addWall(-10, 2.5, 8, 12, 5, 1.2);
    addWall(10, 2.5, 8, 12, 5, 1.2);
    addWall(0, 2.5, 0, 1.2, 5, 10);

    const spots: [number, number, PropType][] = [
        [-18, -18, 'crate'], [-16, -18, 'crate'], [-18, -16, 'barrel'],
        [18, -18, 'barrel'], [16, -17, 'crate'], [19, -15, 'bin'],
        [-20, 0, 'chair'], [-18, 2, 'lamp'], [-22, 4, 'bin'],
        [20, 0, 'chair'], [18, -2, 'lamp'], [21, 3, 'crate'],
        [-14, 15, 'crate'], [-12, 17, 'barrel'], [-16, 18, 'chair'],
        [14, 15, 'bin'], [16, 17, 'crate'], [12, 18, 'lamp'],
        [-5, -18, 'lamp'], [5, -18, 'chair'], [-6, 18, 'crate'], [6, 18, 'barrel'],
    ];
    for (const [px, pz, pt] of spots) {
        const mesh = buildPropMesh(pt);
        mesh.position.set(px, 0, pz);
        group.add(mesh);
    }

    scene.add(group);
    return {
        group,
        obstacles,
        bounds: bounds - 1.5,
        hiderSpawn: new THREE.Vector3(0, 0, -16),
        seekerSpawn: new THREE.Vector3(0, 0, 18),
    };
}
