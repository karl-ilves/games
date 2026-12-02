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

    const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.55 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: opts.shirtColor, roughness: 0.65 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: opts.pantsColor, roughness: 0.75 });
    const hairMat = new THREE.MeshStandardMaterial({ color: opts.hairColor, roughness: 0.85 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.7 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 });

    // Shoes
    const shoeGeo = new THREE.BoxGeometry(0.24, 0.14, 0.36);
    const leftShoe = new THREE.Mesh(shoeGeo, shoeMat);
    leftShoe.position.set(-0.18, 0.07, 0.04);
    const rightShoe = new THREE.Mesh(shoeGeo, shoeMat);
    rightShoe.position.set(0.18, 0.07, 0.04);
    group.add(leftShoe, rightShoe);

    // Legs (rounded cylinders)
    const legGeo = new THREE.CylinderGeometry(0.13, 0.11, 0.85, 12);
    const leftLeg = new THREE.Mesh(legGeo, pantsMat);
    leftLeg.position.set(-0.18, 0.56, 0);
    leftLeg.castShadow = true;
    const rightLeg = new THREE.Mesh(legGeo, pantsMat);
    rightLeg.position.set(0.18, 0.56, 0);
    rightLeg.castShadow = true;
    group.add(leftLeg, rightLeg);

    // Torso (rounded capsule-like)
    const torsoGeo = new THREE.CylinderGeometry(opts.isFemale ? 0.28 : 0.34, opts.isFemale ? 0.25 : 0.3, 0.88, 14);
    const torso = new THREE.Mesh(torsoGeo, shirtMat);
    torso.position.set(0, 1.42, 0);
    torso.castShadow = true;
    group.add(torso);

    // Neck
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.16, 10), skinMat);
    neck.position.set(0, 1.92, 0);
    group.add(neck);

    // Arms + Hands
    const armGeo = new THREE.CylinderGeometry(0.09, 0.08, 0.75, 10);
    const leftArm = new THREE.Mesh(armGeo, shirtMat);
    leftArm.position.set(opts.isFemale ? -0.38 : -0.44, 1.42, 0);
    leftArm.castShadow = true;
    const rightArm = new THREE.Mesh(armGeo, shirtMat);
    rightArm.position.set(opts.isFemale ? 0.38 : 0.44, 1.42, 0);
    rightArm.castShadow = true;

    const handGeo = new THREE.SphereGeometry(0.085, 10, 10);
    const leftHand = new THREE.Mesh(handGeo, skinMat);
    leftHand.position.set(opts.isFemale ? -0.38 : -0.44, 1.0, 0);
    const rightHand = new THREE.Mesh(handGeo, skinMat);
    rightHand.position.set(opts.isFemale ? 0.38 : 0.44, 1.0, 0);
    group.add(leftArm, rightArm, leftHand, rightHand);

    // Head (smooth sphere)
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 16, 16), skinMat);
    head.position.set(0, 2.2, 0);
    head.castShadow = true;
    group.add(head);

    // Eyes
    const eyeGeo = new THREE.SphereGeometry(0.032, 8, 8);
    const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
    leftEye.position.set(-0.09, 2.23, 0.24);
    const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
    rightEye.position.set(0.09, 2.23, 0.24);
    group.add(leftEye, rightEye);

    // Hair
    const hairTop = new THREE.Mesh(new THREE.SphereGeometry(0.285, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
    hairTop.position.set(0, 2.23, -0.02);
    group.add(hairTop);

    if (opts.isFemale) {
        const hairBack = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.52, 12), hairMat);
        hairBack.position.set(0, 2.02, -0.12);
        group.add(hairBack);
    }

    group.scale.setScalar(scale);
    return group;
}
