import * as THREE from 'three';
import { TROLLEY_SPECS } from '../catalog';
import { TrolleySize } from '../types';

export interface TrolleyRig {
  group: THREE.Group;
  polesGroup: THREE.Group;
  doorsGroup: THREE.Group;
  brakeLights: THREE.Mesh[];
  headlights: THREE.SpotLight[];
}

export function buildTrolleyMesh(size: TrolleySize): TrolleyRig {
  const spec = TROLLEY_SPECS[size];
  const group = new THREE.Group();
  const len = spec.length;
  const width = 2.55;
  const height = 2.9;

  // Main body
  const bodyMat = new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.4, metalness: 0.1 });
  const accentMat = new THREE.MeshStandardMaterial({ color: spec.accentColor, roughness: 0.35 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.6 });

  if (size === '18') {
    // Front section + bellows + rear section
    const front = new THREE.Mesh(new THREE.BoxGeometry(width, height, 9.2), bodyMat);
    front.position.set(0, height / 2 + 0.45, 3.6);
    front.castShadow = true;
    group.add(front);

    const bellows = new THREE.Mesh(
      new THREE.BoxGeometry(width - 0.15, height - 0.15, 1.2),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 })
    );
    bellows.position.set(0, height / 2 + 0.45, -1.6);
    group.add(bellows);

    const rear = new THREE.Mesh(new THREE.BoxGeometry(width, height, 6.4), bodyMat);
    rear.position.set(0, height / 2 + 0.45, -5.4);
    rear.castShadow = true;
    group.add(rear);
  } else {
    const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, len), bodyMat);
    body.position.set(0, height / 2 + 0.45, 0);
    body.castShadow = true;
    group.add(body);
  }

  // Accent stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, 0.38, len - 0.1), accentMat);
  stripe.position.set(0, 1.15, 0);
  group.add(stripe);

  // Windshield & side windows
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(width - 0.2, 1.2, 0.08), glassMat);
  windshield.position.set(0, 2.2, len / 2 + 0.01);
  group.add(windshield);

  const sideWin = new THREE.Mesh(new THREE.BoxGeometry(width + 0.03, 1.05, len - 1.4), glassMat);
  sideWin.position.set(0, 2.25, 0);
  group.add(sideWin);

  // Animated right-side doors
  const doorsGroup = new THREE.Group();
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.3, transparent: true, opacity: 0.85 });
  const doorOffsets = size === '18' ? [4.8, 0.8, -4.5] : [3.2, -0.5, -3.6];
  for (const dz of doorOffsets) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.0, 1.15), doorMat);
    door.position.set(width / 2 + 0.02, 1.45, dz);
    doorsGroup.add(door);
  }
  group.add(doorsGroup);

  // Wheels
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
  const wheelGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.32, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const axleZs = size === '18' ? [5.4, -0.4, -5.8] : [len / 2 - 1.8, -len / 2 + 1.8];
  for (const wz of axleZs) {
    for (const wx of [-width / 2 + 0.1, width / 2 - 0.1]) {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(wx, 0.48, wz);
      group.add(w);
    }
  }

  // Roof trolley poles
  const polesGroup = new THREE.Group();
  polesGroup.position.set(0, height + 0.45, 0);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.6, roughness: 0.3 });
  for (const px of [-0.35, 0.35]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 4.2, 8), poleMat);
    pole.rotation.x = -Math.PI / 3;
    pole.position.set(px, 0.9, -1.7);
    polesGroup.add(pole);
  }
  group.add(polesGroup);

  // Brake lights & Headlights
  const brakeMat = new THREE.MeshBasicMaterial({ color: 0x991b1b });
  const brakeLights: THREE.Mesh[] = [];
  for (const bx of [-0.9, 0.9]) {
    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.08), brakeMat.clone());
    bl.position.set(bx, 1.0, -len / 2 - 0.02);
    group.add(bl);
    brakeLights.push(bl);
  }

  const headlights: THREE.SpotLight[] = [];
  for (const hx of [-0.85, 0.85]) {
    const bulb = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.18, 0.08),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    bulb.position.set(hx, 0.9, len / 2 + 0.02);
    group.add(bulb);

    const spot = new THREE.SpotLight(0xfef9c3, 1.5, 45, Math.PI / 5, 0.5);
    spot.position.set(hx, 1.0, len / 2 + 0.1);
    spot.target.position.set(hx, 0, len / 2 + 18);
    group.add(spot);
    group.add(spot.target);
    headlights.push(spot);
  }

  return { group, polesGroup, doorsGroup, brakeLights, headlights };
}
