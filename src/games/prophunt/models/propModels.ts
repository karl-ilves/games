import * as THREE from 'three';
import { PropType } from '../types';

export function buildPropMesh(type: PropType): THREE.Group {
    const group = new THREE.Group();

    if (type === 'crate') {
        const box = new THREE.Mesh(
            new THREE.BoxGeometry(1.15, 1.15, 1.15),
            new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.75 }),
        );
        box.position.y = 0.575;
        box.castShadow = true;
        box.receiveShadow = true;
        const trim = new THREE.Mesh(
            new THREE.BoxGeometry(1.2, 0.14, 1.2),
            new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 }),
        );
        trim.position.y = 0.575;
        group.add(box, trim);
    } else if (type === 'barrel') {
        const cyl = new THREE.Mesh(
            new THREE.CylinderGeometry(0.48, 0.48, 1.3, 14),
            new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45, metalness: 0.35 }),
        );
        cyl.position.y = 0.65;
        cyl.castShadow = true;
        const stripe = new THREE.Mesh(
            new THREE.CylinderGeometry(0.5, 0.5, 0.22, 14),
            new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 }),
        );
        stripe.position.y = 0.65;
        group.add(cyl, stripe);
    } else if (type === 'chair') {
        const mat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.6 });
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.12, 0.75), mat);
        seat.position.y = 0.55;
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.75, 0.12), mat);
        back.position.set(0, 0.92, -0.315);
        const legMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.5 });
        for (const [lx, lz] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.55, 8), legMat);
            leg.position.set(lx, 0.275, lz);
            group.add(leg);
        }
        group.add(seat, back);
    } else if (type === 'lamp') {
        const pole = new THREE.Mesh(
            new THREE.CylinderGeometry(0.06, 0.18, 1.65, 10),
            new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6 }),
        );
        pole.position.y = 0.825;
        const shade = new THREE.Mesh(
            new THREE.ConeGeometry(0.42, 0.48, 12),
            new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.45 }),
        );
        shade.position.y = 1.75;
        group.add(pole, shade);
    } else {
        const bin = new THREE.Mesh(
            new THREE.CylinderGeometry(0.42, 0.34, 1.0, 12),
            new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.4 }),
        );
        bin.position.y = 0.5;
        const lid = new THREE.Mesh(
            new THREE.CylinderGeometry(0.45, 0.45, 0.12, 12),
            new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 }),
        );
        lid.position.y = 1.04;
        group.add(bin, lid);
    }

    return group;
}
