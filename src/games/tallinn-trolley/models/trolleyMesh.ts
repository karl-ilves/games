import * as THREE from 'three';
import { TROLLEY_LINES, TROLLEY_SPECS } from '../catalog';
import { LineId, TrolleySize } from '../types';

export interface PoleArm {
  pivot: THREE.Group;
  shaft: THREE.Group;
  shoe: THREE.Mesh;
  spark: THREE.Mesh;
}

export interface TrolleyRig {
  group: THREE.Group;
  chassisGroup: THREE.Group;
  rearGroup: THREE.Group | null;
  polesBase: THREE.Group;
  poleLeft: PoleArm;
  poleRight: PoleArm;
  doorsGroup: THREE.Group;
  wiperLeft: THREE.Mesh;
  wiperRight: THREE.Mesh;
  frontWheels: THREE.Group[];
  allWheelMeshes: THREE.Mesh[];
  steeringPivot: THREE.Group;
  driverTorso: THREE.Mesh;
  driverHead: THREE.Mesh;
  brakeLights: THREE.Mesh[];
  reverseLights: THREE.Mesh[];
  cabinLights: THREE.PointLight[];
}

function makeLedSign(lineId: LineId, dest: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#060d14';
  ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = '#fb923c';
  ctx.font = 'bold 64px sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(lineId, 20, 48);
  ctx.font = 'bold 38px sans-serif';
  ctx.fillText(dest.toUpperCase(), 120, 48);
  return new THREE.CanvasTexture(c);
}

/** Creates a smooth rounded-corner cross section extruded along length L */
function makeRoundedBox(w: number, h: number, l: number, r: number): THREE.ExtrudeGeometry {
  const hw = w / 2 - r;
  const hh = h / 2 - r;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -h / 2);
  shape.lineTo(hw, -h / 2);
  shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -hh);
  shape.lineTo(w / 2, hh);
  shape.quadraticCurveTo(w / 2, h / 2, hw, h / 2);
  shape.lineTo(-hw, h / 2);
  shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, hh);
  shape.lineTo(-w / 2, -hh);
  shape.quadraticCurveTo(-w / 2, -h / 2, -hw, -h / 2);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: l,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: Math.min(r * 0.45, 0.14),
    bevelThickness: Math.min(r * 0.45, 0.16),
  });
  geo.translate(0, 0, -l / 2);
  return geo;
}

function makeBodyShell(
  w: number,
  h: number,
  l: number,
  bodyMat: THREE.Material,
  accentMat: THREE.Material,
  glassMat: THREE.Material,
  darkMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();

  // Smooth rounded lower body
  const lower = new THREE.Mesh(makeRoundedBox(w, 1.02, l - 0.12, 0.18), bodyMat);
  lower.position.y = 0.94;
  lower.castShadow = true;
  lower.receiveShadow = true;
  g.add(lower);

  // Tallinn livery wrap belt
  const stripe = new THREE.Mesh(makeRoundedBox(w + 0.03, 0.34, l - 0.1, 0.14), accentMat);
  stripe.position.y = 1.04;
  g.add(stripe);

  // Smooth rounded roof crown
  const roof = new THREE.Mesh(makeRoundedBox(w - 0.04, 0.36, l - 0.16, 0.22), bodyMat);
  roof.position.y = h + 0.24;
  roof.castShadow = true;
  g.add(roof);

  // Panoramic tinted glass band + corner pillars
  const belt = new THREE.Mesh(makeRoundedBox(w - 0.03, 1.38, l - 0.36, 0.12), glassMat);
  belt.position.y = 2.14;
  g.add(belt);

  for (let z = -l / 2 + 1.3; z < l / 2 - 1.1; z += 1.9) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 1.4, 0.12), darkMat);
    col.position.set(0, 2.14, z);
    g.add(col);
  }

  // Interior floor, poles & seats visible inside
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.65 });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.6, roughness: 0.3 });
  for (let z = -l / 2 + 1.1; z < l / 2 - 1.6; z += 1.25) {
    for (const sx of [-0.74, 0.74]) {
      const seat = new THREE.Mesh(makeRoundedBox(0.52, 0.48, 0.44, 0.08), seatMat);
      seat.position.set(sx, 1.48, z);
      g.add(seat);
    }
    if (Math.abs(z) < l / 2 - 2.0) {
      const handrail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.85, 8), poleMat);
      handrail.position.set(0.45, 2.1, z);
      g.add(handrail);
    }
  }
  return g;
}

function buildDriverWithHands(darkMat: THREE.Material): THREE.Group {
  const pivot = new THREE.Group();

  // Tilted steering wheel rim & spokes
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.032, 10, 24), darkMat);
  const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.46, 8), darkMat);
  spoke.rotation.z = Math.PI / 2;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.05, 12), darkMat);
  hub.rotation.x = Math.PI / 2;
  pivot.add(rim, spoke, hub);

  // Realistic human hands & forearms gripping the wheel at 9 and 3 o'clock!
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf3c6a5, roughness: 0.65 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x0f3b68, roughness: 0.75 }); // TLT blue uniform sleeve
  for (const side of [-1, 1]) {
    // Hand gripping rim
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 12), skinMat);
    palm.scale.set(0.95, 1.25, 0.85);
    palm.position.set(side * 0.23, 0.03, 0.03);

    // Thumb curled over rim
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.015, 0.035, 6, 8), skinMat);
    thumb.position.set(side * 0.19, 0.05, 0.04);
    thumb.rotation.z = side * 0.6;

    // Forearm & uniform sleeve extending back toward driver torso
    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.28, 6, 10), sleeveMat);
    forearm.position.set(side * 0.25, -0.08, -0.15);
    forearm.rotation.x = Math.PI / 2.6;
    forearm.rotation.z = side * 0.2;

    pivot.add(palm, thumb, forearm);
  }
  return pivot;
}

function buildPoleArm(px: number): PoleArm {
  const pivot = new THREE.Group();
  pivot.position.set(px, 0, 0);

  const turretMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.35 });
  const springMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.3 });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.45, roughness: 0.3 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.6, roughness: 0.25 });

  // Turret drum & twin compression springs
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.18, 12), turretMat);
  pivot.add(drum);
  for (const sx of [-0.07, 0.07]) {
    const spring = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.38, 10), springMat);
    spring.rotation.x = Math.PI / 2.6;
    spring.position.set(sx, 0.09, -0.12);
    pivot.add(spring);
  }

  // Shaft group rotates upward in pitch around X! (+Z is forward -> negative Z is backward along roof!)
  const shaft = new THREE.Group();
  const poleLen = 4.65;
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.042, poleLen, 10), poleMat);
  tube.rotation.x = -Math.PI / 2;
  tube.position.set(0, 0, -poleLen / 2);

  const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.08, 0.24), shoeMat);
  shoe.position.set(0, 0.04, -poleLen);

  // Subtle electric spark flash at collector head
  const spark = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0 })
  );
  spark.position.set(0, 0.08, -poleLen);

  shaft.add(tube, shoe, spark);
  pivot.add(shaft);

  return { pivot, shaft, shoe, spark };
}

export function buildTrolleyMesh(size: TrolleySize, lineId: LineId = '81', reversed = false): TrolleyRig {
  const spec = TROLLEY_SPECS[size];
  const group = new THREE.Group();
  const chassisGroup = new THREE.Group();
  group.add(chassisGroup);

  const width = 2.55;
  const height = 2.95;

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: spec.color,
    roughness: 0.25,
    metalness: 0.12,
    clearcoat: 0.65,
    clearcoatRoughness: 0.2,
  });
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: spec.accentColor,
    roughness: 0.24,
    clearcoat: 0.5,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x091322,
    roughness: 0.06,
    metalness: 0.35,
    transparent: true,
    opacity: 0.74,
    clearcoat: 1.0,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.7 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.5 });

  let rearGroup: THREE.Group | null = null;
  let frontLen = spec.length;

  if (size === '18') {
    frontLen = 10.6;
    const frontShell = makeBodyShell(width, height, frontLen, bodyMat, accentMat, glassMat, darkMat);
    frontShell.position.z = 0.2;
    chassisGroup.add(frontShell);

    rearGroup = new THREE.Group();
    rearGroup.position.set(0, 0, -5.2);
    const bellows = new THREE.Mesh(
      makeRoundedBox(width - 0.18, height - 0.18, 1.4, 0.2),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 })
    );
    bellows.position.set(0, height / 2 + 0.42, -0.45);
    rearGroup.add(bellows);

    const rearShell = makeBodyShell(width, height, 6.8, bodyMat, accentMat, glassMat, darkMat);
    rearShell.position.set(0, 0, -4.3);
    rearGroup.add(rearShell);

    const rearPod = new THREE.Mesh(makeRoundedBox(1.75, 0.36, 3.2, 0.15), roofMat);
    rearPod.position.set(0, height + 0.58, -4.0);
    rearGroup.add(rearPod);

    chassisGroup.add(rearGroup);
  } else {
    chassisGroup.add(makeBodyShell(width, height, frontLen, bodyMat, accentMat, glassMat, darkMat));
  }

  const frontZ = frontLen / 2 + (size === '18' ? 0.2 : 0);
  const backZ = size === '18' ? -12.9 : -frontLen / 2;

  // Rounded front bumper & sloped panoramic windshield
  const frontBumper = new THREE.Mesh(makeRoundedBox(width + 0.04, 0.44, 0.4, 0.16), darkMat);
  frontBumper.position.set(0, 0.58, frontZ + 0.02);
  chassisGroup.add(frontBumper);

  const windshield = new THREE.Mesh(makeRoundedBox(width - 0.14, 1.5, 0.14, 0.1), glassMat);
  windshield.position.set(0, 2.08, frontZ + 0.02);
  windshield.rotation.x = -0.09;
  chassisGroup.add(windshield);

  // LED route + destination displays
  const routeParts = TROLLEY_LINES[lineId].route.split(' - ');
  const dest = reversed ? routeParts[0] : routeParts[1];
  const ledMat = new THREE.MeshBasicMaterial({ map: makeLedSign(lineId, dest) });

  const frontLed = new THREE.Mesh(new THREE.PlaneGeometry(1.78, 0.34), ledMat);
  frontLed.position.set(0, 2.96, frontZ + 0.09);
  chassisGroup.add(frontLed);

  const sideLed = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 0.26), ledMat);
  sideLed.rotation.y = -Math.PI / 2;
  sideLed.position.set(-width / 2 - 0.08, 2.9, 1.8);
  chassisGroup.add(sideLed);

  // Rounded roof HVAC & traction pods
  const pod = new THREE.Mesh(makeRoundedBox(1.78, 0.38, 4.9, 0.16), roofMat);
  pod.position.set(0, height + 0.58, 0.6);
  chassisGroup.add(pod);

  // Dashboard + driver seat + steering wheel WITH HUMAN HANDS!
  const dash = new THREE.Mesh(makeRoundedBox(1.1, 0.42, 0.55, 0.08), darkMat);
  dash.position.set(0.55, 1.38, frontZ - 0.55);
  chassisGroup.add(dash);

  const steeringPivot = buildDriverWithHands(darkMat);
  steeringPivot.position.set(0.62, 1.66, frontZ - 0.85);
  steeringPivot.rotation.x = -0.92;
  chassisGroup.add(steeringPivot);

  // Driver torso behind the hands
  const driverTorso = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.2, 0.45, 6, 12),
    new THREE.MeshStandardMaterial({ color: 0x0f3b68, roughness: 0.8 })
  );
  driverTorso.position.set(0.62, 1.58, frontZ - 1.25);
  const driverHead = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 12, 12),
    new THREE.MeshStandardMaterial({ color: 0xf3c6a5, roughness: 0.7 })
  );
  driverHead.position.set(0.62, 2.02, frontZ - 1.25);
  chassisGroup.add(driverTorso, driverHead);

  // Wipers & rounded mirrors
  const wiperGeo = new THREE.BoxGeometry(0.045, 0.92, 0.035);
  wiperGeo.translate(0, 0.46, 0);
  const wiperLeft = new THREE.Mesh(wiperGeo, darkMat);
  wiperLeft.position.set(0.62, 1.48, frontZ + 0.12);
  const wiperRight = new THREE.Mesh(wiperGeo, darkMat);
  wiperRight.position.set(-0.38, 1.48, frontZ + 0.12);
  chassisGroup.add(wiperLeft, wiperRight);

  for (const mx of [-width / 2 - 0.18, width / 2 + 0.18]) {
    const mirror = new THREE.Mesh(makeRoundedBox(0.14, 0.42, 0.22, 0.05), darkMat);
    mirror.position.set(mx, 2.1, frontZ + 0.22);
    chassisGroup.add(mirror);
  }

  // Sliding glass doors (-X curb side)
  const doorsGroup = new THREE.Group();
  const doorMat = new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, roughness: 0.15, transparent: true, opacity: 0.8 });
  const doorOffsets = size === '18' ? [frontZ - 1.6, 0.4] : [frontZ - 1.6, -0.3, -frontLen / 2 + 1.8];
  for (const dz of doorOffsets) {
    const door = new THREE.Mesh(makeRoundedBox(0.08, 2.08, 1.22, 0.04), doorMat);
    door.position.set(-width / 2 - 0.04, 1.45, dz);
    doorsGroup.add(door);
  }
  chassisGroup.add(doorsGroup);

  // Round wheels + aluminum rims
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.75, roughness: 0.25 });
  const tireGeo = new THREE.CylinderGeometry(0.49, 0.49, 0.34, 24);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.36, 16);
  rimGeo.rotateZ(Math.PI / 2);

  const frontWheels: THREE.Group[] = [];
  const allWheelMeshes: THREE.Mesh[] = [];
  const addWheel = (parent: THREE.Group, x: number, z: number, isFront: boolean) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.49, z);
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.add(new THREE.Mesh(rimGeo, rimMat));
    pivot.add(tire);
    parent.add(pivot);
    allWheelMeshes.push(tire);
    if (isFront) frontWheels.push(pivot);
  };

  for (const wx of [-width / 2 + 0.16, width / 2 - 0.16]) {
    addWheel(chassisGroup, wx, frontZ - 2.3, true);
    if (size === '18' && rearGroup) {
      addWheel(chassisGroup, wx, -3.2, false);
      addWheel(rearGroup, wx, -5.6, false);
    } else {
      addWheel(chassisGroup, wx, -frontLen / 2 + 2.4, false);
    }
  }

  // Twin Articulated Overhead Trolley Poles
  const polesBase = new THREE.Group();
  polesBase.position.set(0, height + 0.65, size === '18' ? -0.9 : -0.5);
  const poleLeft = buildPoleArm(-0.35);
  const poleRight = buildPoleArm(0.35);
  polesBase.add(poleLeft.pivot, poleRight.pivot);
  chassisGroup.add(polesBase);

  // Taillights & Headlights
  const brakeLights: THREE.Mesh[] = [];
  const reverseLights: THREE.Mesh[] = [];
  const tailParent = size === '18' && rearGroup ? rearGroup : chassisGroup;
  const tailZ = size === '18' ? -7.75 : backZ - 0.04;

  for (const bx of [-0.95, 0.95]) {
    const bl = new THREE.Mesh(makeRoundedBox(0.36, 0.18, 0.06, 0.04), new THREE.MeshBasicMaterial({ color: 0x6b1111 }));
    bl.position.set(bx, 1.05, tailZ);
    tailParent.add(bl);
    brakeLights.push(bl);

    const rl = new THREE.Mesh(makeRoundedBox(0.2, 0.14, 0.06, 0.03), new THREE.MeshBasicMaterial({ color: 0x475569 }));
    rl.position.set(bx > 0 ? bx - 0.34 : bx + 0.34, 0.85, tailZ);
    tailParent.add(rl);
    reverseLights.push(rl);
  }

  for (const hx of [-0.92, 0.92]) {
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), new THREE.MeshBasicMaterial({ color: 0xfef9c3 }));
    bulb.scale.set(1.2, 0.85, 0.5);
    bulb.position.set(hx, 0.86, frontZ + 0.08);
    chassisGroup.add(bulb);

    const spot = new THREE.SpotLight(0xfef9c3, 2.0, 68, Math.PI / 4.2, 0.55);
    spot.position.set(hx, 0.95, frontZ + 0.18);
    spot.target.position.set(hx, 0, frontZ + 22);
    chassisGroup.add(spot, spot.target);
  }

  const cabinLights: THREE.PointLight[] = [];
  const cLight = new THREE.PointLight(0xfef3c7, 0.9, 12);
  cLight.position.set(0, 2.5, 0.5);
  chassisGroup.add(cLight);
  cabinLights.push(cLight);

  return {
    group,
    chassisGroup,
    rearGroup,
    polesBase,
    poleLeft,
    poleRight,
    doorsGroup,
    wiperLeft,
    wiperRight,
    frontWheels,
    allWheelMeshes,
    steeringPivot,
    driverTorso,
    driverHead,
    brakeLights,
    reverseLights,
    cabinLights,
  };
}
