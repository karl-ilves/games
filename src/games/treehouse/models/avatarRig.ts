import * as THREE from 'three';

export interface AvatarRig {
  group: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
}

export function createPlayerAvatar(isOwner: boolean): AvatarRig {
  const group = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.65 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.8 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: isOwner ? 0xd97706 : 0x2563eb, roughness: 0.75 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 16), skinMat);
  head.position.y = 1.5;
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
  hair.position.y = 1.52;
  group.add(head, hair);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.58, 12), shirtMat);
  torso.position.y = 1.02;
  group.add(torso);

  const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.5, 10), shirtMat);
  leftArm.position.set(-0.29, 1.0, 0);
  const rightArm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.5, 10), shirtMat);
  rightArm.position.set(0.29, 1.0, 0);

  const leftLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.56, 10), pantsMat);
  leftLeg.position.set(-0.11, 0.42, 0);
  const rightLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.56, 10), pantsMat);
  rightLeg.position.set(0.11, 0.42, 0);

  group.add(leftArm, rightArm, leftLeg, rightLeg);
  group.visible = false;
  return { group, leftLeg, rightLeg, leftArm, rightArm };
}
