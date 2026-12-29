import * as THREE from 'three';
import { WorldTree } from '../types';
import { RealisticTextures } from '../world/textures';

export function buildGiantOakTree(tex: RealisticTextures): THREE.Group {
  const tree = new THREE.Group();
  const barkMat = new THREE.MeshStandardMaterial({ map: tex.bark, roughness: 0.92, metalness: 0.0 });
  const leafMat = new THREE.MeshStandardMaterial({ map: tex.leaves, roughness: 0.84, metalness: 0.0 });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.45, 12.5, 20), barkMat);
  trunk.position.y = 6.1;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + 0.2;
    const root = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.52, 2.4, 12), barkMat);
    root.position.set(Math.cos(ang) * 1.35, 0.45, Math.sin(ang) * 1.35);
    root.rotation.z = -Math.cos(ang) * 0.85;
    root.rotation.x = Math.sin(ang) * 0.85;
    root.castShadow = true;
    tree.add(root);
  }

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

    const tipX = Math.cos(b.ang) * Math.sin(b.tilt) * (b.len * 0.9);
    const tipY = b.y + Math.cos(b.tilt) * (b.len * 0.9);
    const tipZ = Math.sin(b.ang) * Math.sin(b.tilt) * (b.len * 0.9);

    for (let k = 0; k < 3; k++) {
      const foliage = new THREE.Mesh(new THREE.SphereGeometry(2.1 + (k === 0 ? 0.5 : 0), 14, 12), leafMat);
      foliage.position.set(tipX + (k - 1) * 1.15, tipY + (k === 1 ? 0.9 : 0.2), tipZ + ((k % 2) - 0.5) * 1.1);
      foliage.scale.set(1.15, 0.78, 1.1);
      foliage.castShadow = true;
      tree.add(foliage);
    }
  }

  for (const [cx, cy, cz, r] of [[0, 13.8, 0, 3.6], [1.8, 13.0, 1.2, 2.7], [-1.9, 13.1, -1.1, 2.8], [0, 15.1, 0, 2.7]]) {
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), leafMat);
    sphere.position.set(cx, cy, cz);
    sphere.scale.set(1.15, 0.75, 1.15);
    sphere.castShadow = true;
    tree.add(sphere);
  }

  return tree;
}

export function buildWorldTreeMesh(treeData: WorldTree, tex: RealisticTextures): THREE.Group {
  const g = new THREE.Group();
  const isBirch = treeData.kind === 'birch';
  const barkMat = new THREE.MeshStandardMaterial({
    color: isBirch ? 0xe2e8f0 : 0xffffff,
    map: isBirch ? undefined : tex.bark,
    roughness: 0.9,
  });
  const leafMat = new THREE.MeshStandardMaterial({
    map: tex.leaves,
    color: treeData.kind === 'pine' ? 0x166534 : isBirch ? 0x65a30d : 0xffffff,
    roughness: 0.85,
  });

  const h = treeData.kind === 'pine' ? 5.6 : 4.6;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.36, h, 10), barkMat);
  trunk.position.y = h / 2;
  trunk.castShadow = true;
  g.add(trunk);

  if (treeData.kind === 'pine') {
    for (let l = 0; l < 3; l++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.9 - l * 0.4, 2.5, 12), leafMat);
      cone.position.y = h - 0.5 + l * 1.4;
      cone.castShadow = true;
      g.add(cone);
    }
  } else {
    for (let c = 0; c < 3; c++) {
      const crown = new THREE.Mesh(new THREE.SphereGeometry(1.75 - c * 0.2, 12, 10), leafMat);
      crown.position.set((c - 1) * 0.65, h + 0.55 + (c === 1 ? 0.75 : 0), ((c % 2) - 0.5) * 0.65);
      crown.scale.set(1.1, 0.82, 1.1);
      crown.castShadow = true;
      g.add(crown);
    }
  }

  g.position.set(treeData.x, treeData.y, treeData.z);
  g.scale.setScalar(treeData.growth);
  g.userData.treeId = treeData.id;
  return g;
}

export function buildDistantHorizon(tex: RealisticTextures): THREE.Group {
  const horizon = new THREE.Group();
  const groundMat = new THREE.MeshStandardMaterial({ map: tex.grass, roughness: 0.96 });
  const skirt = new THREE.Mesh(new THREE.RingGeometry(67, 175, 64), groundMat);
  skirt.rotation.x = -Math.PI / 2;
  skirt.position.y = -0.15;
  horizon.add(skirt);
  return horizon;
}
