import * as THREE from 'three';
import { MaterialKind, StudioObject } from '../types';

function makeMaterial(colorHex: string, kind: MaterialKind): THREE.Material {
    const color = new THREE.Color(colorHex);
    if (kind === 'neon') {
        return new THREE.MeshStandardMaterial({
            color,
            emissive: color,
            emissiveIntensity: 0.75,
            roughness: 0.25,
        });
    }
    if (kind === 'metal') {
        return new THREE.MeshStandardMaterial({ color, metalness: 0.8, roughness: 0.25 });
    }
    if (kind === 'glass') {
        return new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0.55, roughness: 0.1, metalness: 0.1 });
    }
    if (kind === 'wood') {
        return new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0.05 });
    }
    return new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.15 });
}

export function buildStudioObjectMesh(obj: StudioObject, isSelected: boolean): THREE.Mesh {
    let geo: THREE.BufferGeometry;
    if (obj.kind === 'sphere') {
        geo = new THREE.SphereGeometry(Math.max(obj.w, obj.h, obj.d) * 0.5, 18, 16);
    } else if (obj.kind === 'cylinder' || obj.kind === 'coin' || obj.kind === 'teleporter') {
        geo = new THREE.CylinderGeometry(obj.w * 0.5, obj.w * 0.5, obj.h, 18);
    } else if (obj.kind === 'tree') {
        geo = new THREE.ConeGeometry(obj.w * 0.65, obj.h * 0.72, 10);
    } else if (obj.kind === 'goal') {
        geo = new THREE.OctahedronGeometry(obj.w * 0.52, 0);
    } else {
        geo = new THREE.BoxGeometry(obj.w, obj.h, obj.d);
    }

    const mat = obj.kind === 'water'
        ? new THREE.MeshStandardMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.65, roughness: 0.1 })
        : makeMaterial(obj.color, obj.material);

    if (obj.transparency && obj.transparency > 0 && mat instanceof THREE.MeshStandardMaterial) {
        mat.transparent = true;
        mat.opacity = Math.max(0.1, 1 - obj.transparency);
    }

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(obj.x, obj.y, obj.z);
    mesh.rotation.y = (obj.rotY * Math.PI) / 180;
    if (obj.kind === 'ramp') {
        mesh.rotation.x = -0.32;
    } else if (obj.kind === 'coin') {
        mesh.rotation.x = Math.PI / 2;
    }

    if (obj.kind === 'tree') {
        const trunk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.28, 0.36, obj.h * 0.45, 8),
            new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 }),
        );
        trunk.position.y = -obj.h * 0.45;
        mesh.add(trunk);
    } else if (obj.kind === 'npc') {
        const head = new THREE.Mesh(
            new THREE.BoxGeometry(0.85, 0.85, 0.85),
            new THREE.MeshStandardMaterial({ color: 0xfef08a }),
        );
        head.position.y = obj.h * 0.5 + 0.45;
        mesh.add(head);
    }

    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.studioId = obj.id;

    if (isSelected) {
        const edges = new THREE.EdgesGeometry(geo);
        const wire = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0x38bdf8 }));
        mesh.add(wire);
    }
    return mesh;
}
