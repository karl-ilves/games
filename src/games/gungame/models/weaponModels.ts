import * as THREE from 'three';
import { WeaponDef } from '../types';

export function buildViewWeapon(weapon: WeaponDef): THREE.Group {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: weapon.color, metalness: 0.5, roughness: 0.4 });
    const accentMat = new THREE.MeshStandardMaterial({ color: weapon.accentColor, metalness: 0.7, roughness: 0.3 });

    const length = weapon.category === 'pistol' ? 0.35
        : weapon.category === 'smg' ? 0.52
        : weapon.category === 'shotgun' ? 0.72
        : weapon.category === 'sniper' ? 0.95
        : 0.68;

    const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, length), bodyMat);
    barrel.position.set(0, 0, -length * 0.35);
    group.add(barrel);

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.16, 0.09), accentMat);
    grip.position.set(0, -0.1, 0.02);
    grip.rotation.x = 0.25;
    group.add(grip);

    if (weapon.category === 'sniper' || weapon.category === 'golden') {
        const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.24, 10), accentMat);
        scope.rotation.x = Math.PI / 2;
        scope.position.set(0, 0.075, -0.2);
        group.add(scope);
    }

    group.position.set(0.28, -0.24, -0.45);
    return group;
}
