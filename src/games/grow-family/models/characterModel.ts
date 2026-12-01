import * as THREE from 'three';

export interface CharacterBuildOptions {
    shirtColor: number;
    pantsColor: number;
    hairColor: number;
    skinColor?: number;
    scale?: number;
    isFemale?: boolean;
}

export function createCharacterMesh(opts: CharacterBuildOptions): THREE.Group {
    const group = new THREE.Group();
    const skin = opts.skinColor ?? 0xf1c27d;
    const scale = opts.scale ?? 1.0;

    const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.6 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: opts.shirtColor, roughness: 0.7 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: opts.pantsColor, roughness: 0.8 });
    const hairMat = new THREE.MeshStandardMaterial({ color: opts.hairColor, roughness: 0.9 });

    // Legs
    const legGeo = new THREE.BoxGeometry(0.32, 0.95, 0.32);
    const leftLeg = new THREE.Mesh(legGeo, pantsMat);
    leftLeg.position.set(-0.2, 0.475, 0);
    leftLeg.castShadow = true;
    const rightLeg = new THREE.Mesh(legGeo, pantsMat);
    rightLeg.position.set(0.2, 0.475, 0);
    rightLeg.castShadow = true;
    group.add(leftLeg, rightLeg);

    // Torso
    const torsoGeo = new THREE.BoxGeometry(opts.isFemale ? 0.72 : 0.82, 0.95, 0.44);
    const torso = new THREE.Mesh(torsoGeo, shirtMat);
    torso.position.set(0, 1.42, 0);
    torso.castShadow = true;
    group.add(torso);

    // Arms
    const armGeo = new THREE.BoxGeometry(0.24, 0.85, 0.24);
    const leftArm = new THREE.Mesh(armGeo, shirtMat);
    leftArm.position.set(opts.isFemale ? -0.5 : -0.56, 1.42, 0);
    leftArm.castShadow = true;
    const rightArm = new THREE.Mesh(armGeo, shirtMat);
    rightArm.position.set(opts.isFemale ? 0.5 : 0.56, 1.42, 0);
    rightArm.castShadow = true;
    group.add(leftArm, rightArm);

    // Head
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.54, 0.54), skinMat);
    head.position.set(0, 2.2, 0);
    head.castShadow = true;
    group.add(head);

    // Hair
    const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.18, 0.58), hairMat);
    hairTop.position.set(0, 2.52, 0);
    group.add(hairTop);

    if (opts.isFemale) {
        const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.55, 0.16), hairMat);
        hairBack.position.set(0, 2.22, -0.25);
        group.add(hairBack);
    }

    group.scale.setScalar(scale);
    return group;
}
