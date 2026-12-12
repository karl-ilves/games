import * as THREE from 'three';
import { UtilityId, WeaponDef } from '../types';

export function buildViewWeapon(weapon: WeaponDef): THREE.Group {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: weapon.color, metalness: 0.55, roughness: 0.35 });
    const metalMat = new THREE.MeshStandardMaterial({ color: weapon.accentColor, metalness: 0.8, roughness: 0.25 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.6, roughness: 0.4 });

    const isPistol = weapon.category === 'pistol' || weapon.category === 'golden';
    const isSniper = weapon.category === 'sniper';
    const isShotgun = weapon.category === 'shotgun';
    const isSmg = weapon.category === 'smg';

    // Raam / vastuvõtja (receiver)
    const recLen = isPistol ? 0.22 : isSmg ? 0.34 : isShotgun ? 0.38 : 0.44;
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.085, recLen), bodyMat);
    receiver.position.set(0, 0, -recLen * 0.3);
    group.add(receiver);

    // Kelk / ülaosa (slide / upper)
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.045, recLen * 0.96), metalMat);
    slide.position.set(0, 0.045, -recLen * 0.32);
    group.add(slide);

    // Toru (silindriline päris relva toru)
    const barrelLen = isPistol ? 0.16 : isSmg ? 0.22 : isShotgun ? 0.42 : isSniper ? 0.58 : 0.36;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, barrelLen, 12), darkMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.028, -recLen * 0.78 - barrelLen * 0.45);
    group.add(barrel);

    // Suudmepidur / summuti
    const muzzle = new THREE.Mesh(
        new THREE.CylinderGeometry(isSmg ? 0.026 : 0.022, isSmg ? 0.026 : 0.02, isSmg ? 0.16 : 0.05, 12),
        metalMat,
    );
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(0, 0.028, -recLen * 0.78 - barrelLen * 0.92);
    group.add(muzzle);

    // Käepide (pistol grip)
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.145, 0.072), darkMat);
    grip.position.set(0, -0.095, 0.03);
    grip.rotation.x = 0.28;
    group.add(grip);

    // Päästikukaitse
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.04, 0.06), darkMat);
    guard.position.set(0, -0.045, -0.035);
    group.add(guard);

    // Salv (magazine) — salvestatakse userData-sse laadimisanimatsiooni jaoks
    const magGroup = new THREE.Group();
    const magLen = isPistol ? 0.11 : 0.16;
    const magMesh = new THREE.Mesh(new THREE.BoxGeometry(0.042, magLen, 0.062), metalMat);
    magMesh.position.set(0, -magLen * 0.5, 0);
    magGroup.add(magMesh);
    magGroup.position.set(0, -0.055, isPistol ? 0.03 : -0.14);
    magGroup.rotation.x = isPistol ? 0.28 : -0.15;
    group.add(magGroup);
    group.userData.magazine = magGroup;
    group.userData.magBaseY = magGroup.position.y;

    // Kaba (stock) pikematele relvadele
    if (!isPistol) {
        const stock = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.09, 0.24), bodyMat);
        stock.position.set(0, -0.015, 0.18);
        group.add(stock);

        const forend = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.055, 0.22), bodyMat);
        forend.position.set(0, -0.01, -recLen * 0.92);
        group.add(forend);
    }

    // Sihik / optika
    if (isSniper || weapon.id === 'm4a1') {
        const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.24, 12), darkMat);
        scopeTube.rotation.x = Math.PI / 2;
        scopeTube.position.set(0, 0.095, -0.14);
        group.add(scopeTube);

        const lens = new THREE.Mesh(
            new THREE.CylinderGeometry(0.027, 0.027, 0.03, 12),
            new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.6 }),
        );
        lens.rotation.x = Math.PI / 2;
        lens.position.set(0, 0.095, -0.26);
        group.add(lens);
    } else {
        const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.018, 0.014), metalMat);
        frontSight.position.set(0, 0.075, -recLen * 0.72);
        group.add(frontSight);
    }

    group.position.set(0.28, -0.24, -0.45);
    return group;
}

export function buildViewUtility(utilityId: UtilityId): THREE.Group {
    const group = new THREE.Group();

    // Stylized forearm + hand gripping the utility
    const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.6 });
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.085, 0.28), sleeveMat);
    arm.position.set(0.03, -0.09, 0.14);
    arm.rotation.set(-0.22, -0.15, 0);
    group.add(arm);

    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.072, 0.09), skinMat);
    hand.position.set(0, -0.035, 0.015);
    group.add(hand);

    if (utilityId === 'grenade') {
        const body = new THREE.Mesh(
            new THREE.SphereGeometry(0.068, 14, 14),
            new THREE.MeshStandardMaterial({ color: 0x365314, roughness: 0.45, metalness: 0.35 }),
        );
        body.scale.set(0.92, 1.22, 0.92);
        body.position.set(0, 0.03, -0.01);
        group.add(body);

        const stripe = new THREE.Mesh(
            new THREE.CylinderGeometry(0.066, 0.066, 0.022, 14),
            new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.35 }),
        );
        stripe.position.set(0, 0.04, -0.01);
        group.add(stripe);

        const cap = new THREE.Mesh(
            new THREE.CylinderGeometry(0.024, 0.028, 0.035, 10),
            new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.25 }),
        );
        cap.position.set(0, 0.115, -0.01);
        group.add(cap);
    } else if (utilityId === 'smoke') {
        const canister = new THREE.Mesh(
            new THREE.CylinderGeometry(0.048, 0.048, 0.16, 14),
            new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.5, roughness: 0.4 }),
        );
        canister.position.set(0, 0.045, -0.01);
        group.add(canister);

        const band = new THREE.Mesh(
            new THREE.CylinderGeometry(0.05, 0.05, 0.03, 14),
            new THREE.MeshStandardMaterial({ color: 0xe2e8f0 }),
        );
        band.position.set(0, 0.055, -0.01);
        group.add(band);

        const cap = new THREE.Mesh(
            new THREE.CylinderGeometry(0.025, 0.03, 0.025, 10),
            new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7 }),
        );
        cap.position.set(0, 0.135, -0.01);
        group.add(cap);
    } else if (utilityId === 'molotov') {
        const bottle = new THREE.Mesh(
            new THREE.CylinderGeometry(0.045, 0.05, 0.13, 12),
            new THREE.MeshStandardMaterial({ color: 0xd97706, transparent: true, opacity: 0.88, roughness: 0.2 }),
        );
        bottle.position.set(0, 0.035, -0.01);
        group.add(bottle);

        const neck = new THREE.Mesh(
            new THREE.CylinderGeometry(0.018, 0.032, 0.065, 10),
            new THREE.MeshStandardMaterial({ color: 0xb45309, transparent: true, opacity: 0.9 }),
        );
        neck.position.set(0, 0.125, -0.01);
        group.add(neck);

        const wick = new THREE.Mesh(
            new THREE.ConeGeometry(0.024, 0.06, 8),
            new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xf97316, emissiveIntensity: 0.9 }),
        );
        wick.position.set(0, 0.175, -0.01);
        group.add(wick);
    } else if (utilityId === 'flashbang') {
        const body = new THREE.Mesh(
            new THREE.CylinderGeometry(0.044, 0.044, 0.15, 14),
            new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.35 }),
        );
        body.position.set(0, 0.045, -0.01);
        group.add(body);

        const band = new THREE.Mesh(
            new THREE.CylinderGeometry(0.046, 0.046, 0.035, 14),
            new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.45 }),
        );
        band.position.set(0, 0.05, -0.01);
        group.add(band);

        const cap = new THREE.Mesh(
            new THREE.CylinderGeometry(0.022, 0.026, 0.028, 10),
            new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.8 }),
        );
        cap.position.set(0, 0.13, -0.01);
        group.add(cap);
    } else {
        // medkit
        const box = new THREE.Mesh(
            new THREE.BoxGeometry(0.14, 0.11, 0.075),
            new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }),
        );
        box.position.set(0, 0.03, -0.02);
        group.add(box);

        const crossMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.4 });
        const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.02, 0.08), crossMat);
        crossH.position.set(0, 0.03, -0.02);
        const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.065, 0.08), crossMat);
        crossV.position.set(0, 0.03, -0.02);
        group.add(crossH, crossV);
    }

    group.position.set(0.28, -0.24, -0.45);
    return group;
}
