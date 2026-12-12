import * as THREE from 'three';

export function buildBotMesh(color: number): THREE.Group {
    const group = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.5 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.6 });
    const visorMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8, roughness: 0.2 });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.0, 0.45), bodyMat);
    torso.position.y = 1.0;
    torso.castShadow = true;
    group.add(torso);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 0.45), headMat);
    head.position.y = 1.75;
    head.castShadow = true;
    group.add(head);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.08), visorMat);
    visor.position.set(0, 1.78, 0.22);
    group.add(visor);

    const legs = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.55, 0.38), visorMat);
    legs.position.y = 0.28;
    legs.castShadow = true;
    group.add(legs);

    return group;
}
