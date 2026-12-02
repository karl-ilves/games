import * as THREE from 'three';
import { createCharacterMesh } from '../models/characterModel';

export interface InteriorBuildResult {
    group: THREE.Group;
    bedMesh: THREE.Mesh | null;
    tableMeshes: THREE.Mesh[];
    waiterMesh: THREE.Group | null;
}

export function buildInteriorRoom(type: 'home' | 'restaurant'): InteriorBuildResult {
    const group = new THREE.Group();
    group.position.set(0, 0, 500);

    const floorColor = type === 'home' ? 0xd6b88d : 0x4a2525;
    const wallColor = type === 'home' ? 0xfef3c7 : 0x7f1d1d;

    const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(24, 20),
        new THREE.MeshStandardMaterial({ color: floorColor, roughness: 0.8 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    group.add(floor);

    const wallMat = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.85 });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(24, 7, 0.5), wallMat);
    backWall.position.set(0, 3.5, -10);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.5, 7, 20), wallMat);
    leftWall.position.set(-12, 3.5, 0);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.5, 7, 20), wallMat);
    rightWall.position.set(12, 3.5, 0);
    group.add(backWall, leftWall, rightWall);

    let bedMesh: THREE.Mesh | null = null;
    const tableMeshes: THREE.Mesh[] = [];
    let waiterMesh: THREE.Group | null = null;

    if (type === 'home') {
        bedMesh = new THREE.Mesh(
            new THREE.BoxGeometry(4.2, 1.0, 5.2),
            new THREE.MeshStandardMaterial({ color: 0x3b82f6 })
        );
        bedMesh.position.set(-7, 0.5, -6);
        const pillow = new THREE.Mesh(
            new THREE.BoxGeometry(3.4, 0.35, 1.1),
            new THREE.MeshStandardMaterial({ color: 0xffffff })
        );
        pillow.position.set(-7, 1.1, -7.8);
        const table = new THREE.Mesh(
            new THREE.BoxGeometry(3.5, 1.2, 2.2),
            new THREE.MeshStandardMaterial({ color: 0x78350f })
        );
        table.position.set(4, 0.6, -4);
        const sofa = new THREE.Mesh(
            new THREE.BoxGeometry(4.5, 1.3, 2),
            new THREE.MeshStandardMaterial({ color: 0x10b981 })
        );
        sofa.position.set(4, 0.65, 2);
        group.add(bedMesh, pillow, table, sofa);
    } else {
        for (const [tx, tz] of [[-5, -4], [5, -4], [-5, 3], [5, 3]]) {
            const tbl = new THREE.Mesh(
                new THREE.CylinderGeometry(1.4, 1.4, 1.1, 16),
                new THREE.MeshStandardMaterial({ color: 0xfef2f2 })
            );
            tbl.position.set(tx, 0.55, tz);
            const candle = new THREE.Mesh(
                new THREE.CylinderGeometry(0.12, 0.12, 0.4, 8),
                new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.8 })
            );
            candle.position.set(tx, 1.3, tz);
            group.add(tbl, candle);
            tableMeshes.push(tbl);
        }
        waiterMesh = createCharacterMesh({ shirtColor: 0xffffff, pantsColor: 0x111827, hairColor: 0x1c1917 });
        waiterMesh.position.set(0, 0, -8);
        group.add(waiterMesh);
    }

    return { group, bedMesh, tableMeshes, waiterMesh };
}
