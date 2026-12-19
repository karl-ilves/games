import * as THREE from 'three';
import { TROLLEY_LINES, TROLLEY_SPECS } from '../catalog';
import { LineId, TrolleySize } from '../types';

export interface TrolleyRig {
  group: THREE.Group;
  rearGroup: THREE.Group | null;
  polesGroup: THREE.Group;
  doorsGroup: THREE.Group;
  wiperLeft: THREE.Mesh;
  wiperRight: THREE.Mesh;
  frontWheels: THREE.Group[];
  allWheelMeshes: THREE.Mesh[];
  steeringWheel: THREE.Mesh;
  brakeLights: THREE.Mesh[];
  reverseLights: THREE.Mesh[];
  cabinLights: THREE.PointLight[];
}

function makeLedSign(lineId: LineId, dest: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#07111a';
  ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = '#fb923c';
  ctx.font = 'bold 64px sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(lineId, 18, 48);
  ctx.font = 'bold 40px sans-serif';
  ctx.fillText(dest.toUpperCase(), 118, 48);
  return new THREE.CanvasTexture(c);
}

function makeBodyParts(
  w: number,
  h: number,
  l: number,
  bodyMat: THREE.Material,
  accentMat: THREE.Material,
  glassMat: THREE.Material,
  darkMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  // Lower chassis & upper body shell
  const lower = new THREE.Mesh(new THREE.BoxGeometry(w, 1.0, l), bodyMat);
  lower.position.y = 0.92;
  g.add(lower);

  // Tallinn livery band
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, 0.36, l + 0.02), accentMat);
  stripe.position.y = 1.05;
  g.add(stripe);

  // Pillars & roof frame
  const roof = new THREE.Mesh(new THREE.BoxGeometry(w, 0.38, l), bodyMat);
  roof.position.y = h + 0.25;
  g.add(roof);

  // Continuous black-tinted window belt + interior seats
  const belt = new THREE.Mesh(new THREE.BoxGeometry(w - 0.02, 1.38, l - 0.35), glassMat);
  belt.position.y = 2.15;
  g.add(belt);

  // Black window columns for realistic bay divisions
  for (let z = -l / 2 + 1.2; z < l / 2 - 1.0; z += 1.9) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 1.4, 0.14), darkMat);
    col.position.set(0, 2.15, z);
    g.add(col);
  }

  // Interior seats visible through windows
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.7 });
  for (let z = -l / 2 + 1.0; z < l / 2 - 1.5; z += 1.2) {
    for (const sx of [-0.75, 0.75]) {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.5, 0.45), seatMat);
      seat.position.set(sx, 1.5, z);
      g.add(seat);
    }
  }
  return g;
}

export function buildTrolleyMesh(size: TrolleySize, lineId: LineId = '81', reversed = false): TrolleyRig {
  const spec = TROLLEY_SPECS[size];
  const group = new THREE.Group();
  const width = 2.55;
  const height = 2.95;

  const bodyMat = new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.32, metalness: 0.15 });
  const accentMat = new THREE.MeshStandardMaterial({ color: spec.accentColor, roughness: 0.28 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0a1628,
    roughness: 0.08,
    metalness: 0.5,
    transparent: true,
    opacity: 0.78,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.7 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.5 });

  let rearGroup: THREE.Group | null = null;
  let frontLen = spec.length;

  if (size === '18') {
    frontLen = 10.6;
    const frontShell = makeBodyParts(width, height, frontLen, bodyMat, accentMat, glassMat, darkMat);
    frontShell.position.z = 0.2;
    group.add(frontShell);

    // Hinged rear section + accordion bellows centered around articulation joint (z = -5.2)
    rearGroup = new THREE.Group();
    rearGroup.position.set(0, 0, -5.2);
    const bellows = new THREE.Mesh(
      new THREE.BoxGeometry(width - 0.18, height - 0.16, 1.35),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 })
    );
    bellows.position.set(0, height / 2 + 0.42, -0.4);
    rearGroup.add(bellows);

    const rearShell = makeBodyParts(width, height, 6.8, bodyMat, accentMat, glassMat, darkMat);
    rearShell.position.set(0, 0, -4.3);
    rearGroup.add(rearShell);

    // Rear overhang roof pod
    const rearPod = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.35, 3.2), roofMat);
    rearPod.position.set(0, height + 0.6, -4.0);
    rearGroup.add(rearPod);

    group.add(rearGroup);
  } else {
    group.add(makeBodyParts(width, height, frontLen, bodyMat, accentMat, glassMat, darkMat));
  }

  // Front nose & panoramic sloped windshield
  const frontZ = frontLen / 2 + (size === '18' ? 0.2 : 0);
  const backZ = size === '18' ? -12.9 : -frontLen / 2;

  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(width + 0.05, 0.42, 0.32), darkMat);
  frontBumper.position.set(0, 0.58, frontZ + 0.05);
  group.add(frontBumper);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(width - 0.14, 1.48, 0.1), glassMat);
  windshield.position.set(0, 2.08, frontZ + 0.04);
  windshield.rotation.x = -0.08;
  group.add(windshield);

  // LED route + destination displays (front + right side)
  const routeParts = TROLLEY_LINES[lineId].route.split(' - ');
  const dest = reversed ? routeParts[0] : routeParts[1];
  const ledTex = makeLedSign(lineId, dest);
  const ledMat = new THREE.MeshBasicMaterial({ map: ledTex });

  const frontLed = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 0.34), ledMat);
  frontLed.position.set(0, 2.96, frontZ + 0.08);
  group.add(frontLed);

  const sideLed = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.26), ledMat);
  sideLed.rotation.y = -Math.PI / 2;
  sideLed.position.set(-width / 2 - 0.02, 2.9, 1.8);
  group.add(sideLed);

  // Roof traction equipment pod
  const pod = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.38, 4.8), roofMat);
  pod.position.set(0, height + 0.62, 0.6);
  group.add(pod);

  // Driver & dashboard steering wheel (left side = +X when facing +Z)
  const swGeo = new THREE.TorusGeometry(0.24, 0.035, 8, 18);
  const steeringWheel = new THREE.Mesh(swGeo, darkMat);
  steeringWheel.position.set(0.62, 1.68, frontZ - 0.85);
  steeringWheel.rotation.x = -0.9;
  group.add(steeringWheel);

  // Windshield wipers
  const wiperGeo = new THREE.BoxGeometry(0.05, 0.9, 0.04);
  wiperGeo.translate(0, 0.45, 0);
  const wiperLeft = new THREE.Mesh(wiperGeo, darkMat);
  wiperLeft.position.set(0.62, 1.48, frontZ + 0.12);
  const wiperRight = new THREE.Mesh(wiperGeo, darkMat);
  wiperRight.position.set(-0.38, 1.48, frontZ + 0.12);
  group.add(wiperLeft, wiperRight);

  // Side mirrors
  for (const mx of [-width / 2 - 0.16, width / 2 + 0.16]) {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.38, 0.22), darkMat);
    mirror.position.set(mx, 2.1, frontZ + 0.18);
    group.add(mirror);
  }

  // Animated sliding doors (right curb side = -X when facing +Z)
  const doorsGroup = new THREE.Group();
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2, transparent: true, opacity: 0.82 });
  const doorOffsets = size === '18' ? [frontZ - 1.6, 0.4] : [frontZ - 1.6, -0.3, -frontLen / 2 + 1.8];
  for (const dz of doorOffsets) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.1, 1.25), doorMat);
    door.position.set(-width / 2 - 0.03, 1.45, dz);
    doorsGroup.add(door);
  }
  group.add(doorsGroup);

  // Wheels + Turning front knuckles
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.65, roughness: 0.3 });
  const tireGeo = new THREE.CylinderGeometry(0.49, 0.49, 0.34, 20);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.36, 12);
  rimGeo.rotateZ(Math.PI / 2);

  const frontWheels: THREE.Group[] = [];
  const allWheelMeshes: THREE.Mesh[] = [];

  const addWheel = (parent: THREE.Group, x: number, z: number, isFront: boolean) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.49, z);
    const tire = new THREE.Mesh(tireGeo, tireMat);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    tire.add(rim);
    pivot.add(tire);
    parent.add(pivot);
    allWheelMeshes.push(tire);
    if (isFront) frontWheels.push(pivot);
  };

  for (const wx of [-width / 2 + 0.14, width / 2 - 0.14]) {
    addWheel(group, wx, frontZ - 2.3, true);
    if (size === '18' && rearGroup) {
      addWheel(group, wx, -3.2, false);
      addWheel(rearGroup, wx, -5.6, false);
    } else {
      addWheel(group, wx, -frontLen / 2 + 2.4, false);
    }
  }

  // Twin spring trolley poles
  const polesGroup = new THREE.Group();
  polesGroup.position.set(0, height + 0.62, size === '18' ? -1.0 : -0.6);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.6, roughness: 0.25 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.5 });
  for (const px of [-0.35, 0.35]) {
    const polePivot = new THREE.Group();
    polePivot.position.set(px, 0, 0);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.038, 4.6, 8), poleMat);
    pole.rotation.x = -Math.PI / 2.9;
    pole.position.set(0, 1.0, -2.0);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.2), shoeMat);
    shoe.position.set(0, 2.02, -4.0);
    polePivot.add(pole, shoe);
    polesGroup.add(polePivot);
  }
  group.add(polesGroup);

  // Rear Brake + Reverse lights (attached to rearGroup if articulated!)
  const brakeLights: THREE.Mesh[] = [];
  const reverseLights: THREE.Mesh[] = [];
  const tailParent = size === '18' && rearGroup ? rearGroup : group;
  const tailZ = size === '18' ? -7.72 : backZ - 0.02;

  for (const bx of [-0.95, 0.95]) {
    const bl = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.18, 0.06),
      new THREE.MeshBasicMaterial({ color: 0x6b1111 })
    );
    bl.position.set(bx, 1.05, tailZ);
    tailParent.add(bl);
    brakeLights.push(bl);

    const rl = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.14, 0.06),
      new THREE.MeshBasicMaterial({ color: 0x475569 })
    );
    rl.position.set(bx > 0 ? bx - 0.32 : bx + 0.32, 0.85, tailZ);
    tailParent.add(rl);
    reverseLights.push(rl);
  }

  // Headlights & interior warm lights
  for (const hx of [-0.9, 0.9]) {
    const bulb = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.18, 0.08),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    bulb.position.set(hx, 0.86, frontZ + 0.06);
    group.add(bulb);

    const spot = new THREE.SpotLight(0xfef9c3, 1.8, 65, Math.PI / 4.2, 0.55);
    spot.position.set(hx, 0.95, frontZ + 0.15);
    spot.target.position.set(hx, 0, frontZ + 22);
    group.add(spot, spot.target);
  }

  const cabinLights: THREE.PointLight[] = [];
  const cLight = new THREE.PointLight(0xfef3c7, 0.8, 10);
  cLight.position.set(0, 2.5, 0.5);
  group.add(cLight);
  cabinLights.push(cLight);

  return {
    group,
    rearGroup,
    polesGroup,
    doorsGroup,
    wiperLeft,
    wiperRight,
    frontWheels,
    allWheelMeshes,
    steeringWheel,
    brakeLights,
    reverseLights,
    cabinLights,
  };
}
