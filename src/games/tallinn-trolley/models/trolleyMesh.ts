import * as THREE from 'three';
import { TROLLEY_SPECS } from '../catalog';
import { LineId, TrolleySize } from '../types';

export interface TrolleyRig {
  group: THREE.Group;
  polesGroup: THREE.Group;
  doorsGroup: THREE.Group;
  wiperLeft: THREE.Mesh;
  wiperRight: THREE.Mesh;
  brakeLights: THREE.Mesh[];
  headlights: THREE.SpotLight[];
}

function makeLedSign(lineId: LineId): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 48;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#07111a';
  ctx.fillRect(0, 0, 128, 48);
  ctx.fillStyle = '#fb923c';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(lineId, 64, 24);
  return new THREE.CanvasTexture(c);
}

export function buildTrolleyMesh(size: TrolleySize, lineId: LineId = '81'): TrolleyRig {
  const spec = TROLLEY_SPECS[size];
  const group = new THREE.Group();
  const len = spec.length;
  const width = 2.55;
  const height = 2.95;

  const bodyMat = new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.35, metalness: 0.12 });
  const accentMat = new THREE.MeshStandardMaterial({ color: spec.accentColor, roughness: 0.3 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.08, metalness: 0.7 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.6 });

  if (size === '18') {
    const front = new THREE.Mesh(new THREE.BoxGeometry(width, height, 9.2), bodyMat);
    front.position.set(0, height / 2 + 0.45, 3.8);
    group.add(front);

    const bellows = new THREE.Mesh(
      new THREE.BoxGeometry(width - 0.18, height - 0.18, 1.3),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 })
    );
    bellows.position.set(0, height / 2 + 0.45, -1.45);
    group.add(bellows);

    const rear = new THREE.Mesh(new THREE.BoxGeometry(width, height, 6.4), bodyMat);
    rear.position.set(0, height / 2 + 0.45, -5.3);
    group.add(rear);
  } else {
    const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, len), bodyMat);
    body.position.set(0, height / 2 + 0.45, 0);
    group.add(body);
  }

  // Roof traction equipment pod
  const pod = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.36, 4.4), roofMat);
  pod.position.set(0, height + 0.62, 0.4);
  group.add(pod);

  // Lower skirt & Tallinn livery stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, 0.42, len - 0.05), accentMat);
  stripe.position.set(0, 1.05, 0);
  group.add(stripe);

  const bumperMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(width + 0.06, 0.38, 0.3), bumperMat);
  frontBumper.position.set(0, 0.6, len / 2);
  group.add(frontBumper);

  // Windshield, LED route display, and side windows
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(width - 0.18, 1.28, 0.08), glassMat);
  windshield.position.set(0, 2.25, len / 2 + 0.01);
  group.add(windshield);

  const ledSign = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 0.32),
    new THREE.MeshBasicMaterial({ map: makeLedSign(lineId) })
  );
  ledSign.position.set(0, 2.98, len / 2 + 0.04);
  group.add(ledSign);

  const sideWin = new THREE.Mesh(new THREE.BoxGeometry(width + 0.03, 1.08, len - 1.3), glassMat);
  sideWin.position.set(0, 2.28, 0);
  group.add(sideWin);

  // Windshield wipers
  const wiperMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  const wiperGeo = new THREE.BoxGeometry(0.05, 0.85, 0.04);
  wiperGeo.translate(0, 0.42, 0);
  const wiperLeft = new THREE.Mesh(wiperGeo, wiperMat);
  wiperLeft.position.set(-0.6, 1.62, len / 2 + 0.07);
  group.add(wiperLeft);
  const wiperRight = new THREE.Mesh(wiperGeo, wiperMat);
  wiperRight.position.set(0.35, 1.62, len / 2 + 0.07);
  group.add(wiperRight);

  // Animated right-side doors
  const doorsGroup = new THREE.Group();
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.25, transparent: true, opacity: 0.8 });
  const doorOffsets = size === '18' ? [5.0, 0.9, -4.6] : [3.3, -0.4, -3.7];
  for (const dz of doorOffsets) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.05, 1.2), doorMat);
    door.position.set(width / 2 + 0.02, 1.48, dz);
    doorsGroup.add(door);
  }
  group.add(doorsGroup);

  // Wheels
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
  const wheelGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.34, 18);
  wheelGeo.rotateZ(Math.PI / 2);
  const axleZs = size === '18' ? [5.6, -0.2, -5.8] : [len / 2 - 1.9, -len / 2 + 1.9];
  for (const wz of axleZs) {
    for (const wx of [-width / 2 + 0.1, width / 2 - 0.1]) {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(wx, 0.48, wz);
      group.add(w);
    }
  }

  // Roof trolley poles
  const polesGroup = new THREE.Group();
  polesGroup.position.set(0, height + 0.55, 0);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.65, roughness: 0.25 });
  for (const px of [-0.35, 0.35]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 4.4, 8), poleMat);
    pole.rotation.x = -Math.PI / 3;
    pole.position.set(px, 0.92, -1.8);
    polesGroup.add(pole);
  }
  group.add(polesGroup);

  // Brake lights & Headlights
  const brakeLights: THREE.Mesh[] = [];
  for (const bx of [-0.92, 0.92]) {
    const bl = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.2, 0.08),
      new THREE.MeshBasicMaterial({ color: 0x7f1d1d })
    );
    bl.position.set(bx, 1.0, -len / 2 - 0.02);
    group.add(bl);
    brakeLights.push(bl);
  }

  const headlights: THREE.SpotLight[] = [];
  for (const hx of [-0.88, 0.88]) {
    const bulb = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.18, 0.08),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    bulb.position.set(hx, 0.85, len / 2 + 0.02);
    group.add(bulb);

    const spot = new THREE.SpotLight(0xfef9c3, 1.6, 55, Math.PI / 4.5, 0.5);
    spot.position.set(hx, 0.95, len / 2 + 0.1);
    spot.target.position.set(hx, 0, len / 2 + 20);
    group.add(spot);
    group.add(spot.target);
    headlights.push(spot);
  }

  return { group, polesGroup, doorsGroup, wiperLeft, wiperRight, brakeLights, headlights };
}
