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

  const skinMat = new THREE.MeshLambertMaterial({ color: 0xfcd5b5 });
  const shirtMat = new THREE.MeshLambertMaterial({ color: isOwner ? 0xf59e0b : 0x38bdf8 });
  const pantsMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), skinMat);
  head.position.y = 1.48;
  group.add(head);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.56, 0.26), shirtMat);
  torso.position.y = 0.98;
  group.add(torso);

  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.5, 0.16), shirtMat);
  leftArm.position.set(-0.34, 0.98, 0);
  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.5, 0.16), shirtMat);
  rightArm.position.set(0.34, 0.98, 0);

  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.52, 0.22), pantsMat);
  leftLeg.position.set(-0.12, 0.44, 0);
  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.52, 0.22), pantsMat);
  rightLeg.position.set(0.12, 0.44, 0);

  group.add(leftArm, rightArm, leftLeg, rightLeg);
  group.visible = false;
  return { group, leftLeg, rightLeg, leftArm, rightArm };
}
