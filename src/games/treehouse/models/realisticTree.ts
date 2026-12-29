import * as THREE from 'three';
import { RealisticTextures } from '../world/textures';

export function buildGiantOakTree(tex: RealisticTextures): THREE.Group {
  const tree = new THREE.Group();
  const barkMat = new THREE.MeshStandardMaterial({ map: tex.bark, roughness: 0.92, metalness: 0.0 });
  const leafMat = new THREE.MeshStandardMaterial({ map: tex.leaves, roughness: 0.84, metalness: 0.0 });

  // Main smooth tapered trunk (round cylinder)
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.45, 12.5, 20), barkMat);
  trunk.position.y = 6.1;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  // Flared organic roots gripping the earth
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + 0.2;
    const root = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.52, 2.4, 12), barkMat);
    root.position.set(Math.cos(ang) * 1.35, 0.45, Math.sin(ang) * 1.35);
    root.rotation.z = -Math.cos(ang) * 0.85;
    root.rotation.x = Math.sin(ang) * 0.85;
    root.castShadow = true;
    root.receiveShadow = true;
    tree.add(root);
  }

  // Thick round branches reaching outward above the treehouse deck (y = 8.5..12.5)
  const branchSpecs = [
    { ang: 0.2, y: 9.2, len: 5.5, tilt: 0.92 },
    { ang: 1.3, y: 9.8, len: 5.2, tilt: 0.88 },
    { ang: 2.4, y: 9.0, len: 5.8, tilt: 0.95 },
    { ang: 3.5, y: 10.2, len: 5.0, tilt: 0.85 },
    { ang: 4.7, y: 9.5, len: 5.6, tilt: 0.9 },
    { ang: 5.6, y: 10.6, len: 4.6, tilt: 0.82 },
  ];

  for (const b of branchSpecs) {
    const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.48, b.len, 12), barkMat);
    const mid = b.len * 0.46;
    limb.position.set(
      Math.cos(b.ang) * Math.sin(b.tilt) * mid,
      b.y + Math.cos(b.tilt) * mid,
      Math.sin(b.ang) * Math.sin(b.tilt) * mid
    );
    limb.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(Math.cos(b.ang) * Math.sin(b.tilt), Math.cos(b.tilt), Math.sin(b.ang) * Math.sin(b.tilt)).normalize()
    );
    limb.castShadow = true;
    tree.add(limb);

    // Lush rounded foliage cluster at the end of each branch
    const tipX = Math.cos(b.ang) * Math.sin(b.tilt) * (b.len * 0.9);
    const tipY = b.y + Math.cos(b.tilt) * (b.len * 0.9);
    const tipZ = Math.sin(b.ang) * Math.sin(b.tilt) * (b.len * 0.9);

    for (let k = 0; k < 3; k++) {
      const foliage = new THREE.Mesh(new THREE.SphereGeometry(2.1 + (k === 0 ? 0.5 : 0), 14, 12), leafMat);
      foliage.position.set(
        tipX + (k - 1) * 1.15,
        tipY + (k === 1 ? 0.9 : 0.2),
        tipZ + ((k % 2) - 0.5) * 1.1
      );
      foliage.scale.set(1.15, 0.78, 1.1);
      foliage.castShadow = true;
      foliage.receiveShadow = true;
      tree.add(foliage);
    }
  }

  // Crown canopy at the very top
  const crownPositions: [number, number, number, number][] = [
    [0, 13.8, 0, 3.6],
    [1.8, 13.0, 1.2, 2.7],
    [-1.9, 13.1, -1.1, 2.8],
    [1.4, 12.8, -1.7, 2.5],
    [-1.5, 12.7, 1.8, 2.6],
    [0, 15.1, 0, 2.7],
  ];
  for (const [cx, cy, cz, r] of crownPositions) {
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), leafMat);
    sphere.position.set(cx, cy, cz);
    sphere.scale.set(1.15, 0.75, 1.15);
    sphere.castShadow = true;
    sphere.receiveShadow = true;
    tree.add(sphere);
  }

  return tree;
}

export function buildSurroundingForest(tex: RealisticTextures): THREE.Group {
  const forest = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ map: tex.bark, roughness: 0.92 });
  const leafMat = new THREE.MeshStandardMaterial({ map: tex.leaves, roughness: 0.86 });
  const rockMat = new THREE.MeshStandardMaterial({ map: tex.stone, roughness: 0.9 });
  const groundMat = new THREE.MeshStandardMaterial({ map: tex.grass, roughness: 0.95 });

  // Distant rolling grass skirt beyond the diggable 44x44 terrain
  const skirt = new THREE.Mesh(new THREE.RingGeometry(21.5, 110, 64), groundMat);
  skirt.rotation.x = -Math.PI / 2;
  skirt.position.y = -0.05;
  skirt.receiveShadow = true;
  forest.add(skirt);

  for (let i = 0; i < 42; i++) {
    const ang = (i / 42) * Math.PI * 2;
    const dist = 23 + (i % 5) * 4.5;
    const tx = Math.cos(ang) * dist;
    const tz = Math.sin(ang) * dist;
    const h = 5.5 + (i % 4) * 1.6;

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.48, h, 10), trunkMat);
    trunk.position.set(tx, h / 2, tz);
    trunk.castShadow = true;
    forest.add(trunk);

    if (i % 2 === 0) {
      // Round deciduous tree
      for (let c = 0; c < 3; c++) {
        const crown = new THREE.Mesh(new THREE.SphereGeometry(2.1 - c * 0.25, 12, 10), leafMat);
        crown.position.set(tx + (c - 1) * 0.8, h + 0.8 + (c === 1 ? 0.9 : 0), tz + ((c % 2) - 0.5) * 0.8);
        crown.scale.set(1.1, 0.82, 1.1);
        crown.castShadow = true;
        forest.add(crown);
      }
    } else {
      // Conical pine tree
      for (let layer = 0; layer < 3; layer++) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(2.2 - layer * 0.45, 2.8, 12), leafMat);
        cone.position.set(tx, h - 0.2 + layer * 1.5, tz);
        cone.castShadow = true;
        forest.add(cone);
      }
    }

    if (i % 4 === 0) {
      const boulder = new THREE.Mesh(new THREE.SphereGeometry(1.0 + (i % 2) * 0.4, 10, 8), rockMat);
      boulder.position.set(tx * 0.84, 0.35, tz * 0.84);
      boulder.scale.set(1.3, 0.72, 1.1);
      boulder.castShadow = true;
      boulder.receiveShadow = true;
      forest.add(boulder);
    }
  }

  return forest;
}
