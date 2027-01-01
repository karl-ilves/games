import * as THREE from 'three';
import { TALLINN_LANDMARKS } from '../catalog';
import { BuildingTuple, RoutePath, TimeOfDay, WeatherType } from '../types';
import { sampleRouteAtS } from './routeGeometry';

function makeFacadeTexture(kind: 'panel' | 'classic' | 'glass', timeOfDay: TimeOfDay): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const dark = timeOfDay !== 'day';

  if (kind === 'glass') {
    ctx.fillStyle = dark ? '#0f1e36' : '#4a6b82';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 8; y < 250; y += 32) {
      for (let x = 8; x < 250; x += 28) {
        const lit = dark && ((x * 7 + y * 13) % 5 < 2);
        ctx.fillStyle = lit ? '#fde68a' : dark ? '#1e3a5f' : '#8fd3f4';
        ctx.fillRect(x, y, 20, 22);
      }
    }
  } else if (kind === 'classic') {
    ctx.fillStyle = '#a89f91';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 12; y < 250; y += 42) {
      for (let x = 10; x < 250; x += 36) {
        const lit = dark && ((x * 11 + y * 3) % 4 === 0);
        ctx.fillStyle = lit ? '#fbbf24' : '#263238';
        ctx.fillRect(x, y, 20, 28);
      }
    }
  } else {
    ctx.fillStyle = '#7c858e';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#646d75';
    ctx.lineWidth = 2;
    for (let y = 0; y < 256; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }
    for (let y = 6; y < 250; y += 32) {
      for (let x = 10; x < 250; x += 32) {
        const lit = dark && ((x * 3 + y * 7) % 3 === 0);
        ctx.fillStyle = lit ? '#fde047' : '#1e293b';
        ctx.fillRect(x, y, 18, 18);
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function buildingOverlapsRoute(b: BuildingTuple, route: RoutePath): boolean {
  const [cx, cz, w, d, ang] = b;
  const ca = Math.cos(ang);
  const sa = Math.sin(ang);
  const samples = route.samples;
  const minClearSq = 11.6 * 11.6;
  const maxReach = Math.hypot(w, d) * 0.5 + 15.0;

  // Coarse reject if center is further than building radius + clearance
  let nearAny = false;
  for (let i = 0; i < samples.length; i++) {
    const dx = cx - samples[i].x;
    const dz = cz - samples[i].z;
    if (dx * dx + dz * dz < maxReach * maxReach) {
      nearAny = true;
      break;
    }
  }
  if (!nearAny) return false;

  const stepsU = Math.max(2, Math.ceil(w / 3.5));
  const stepsV = Math.max(2, Math.ceil(d / 3.5));
  for (let iu = 0; iu <= stepsU; iu++) {
    const u = (iu / stepsU - 0.5) * w;
    for (let iv = 0; iv <= stepsV; iv++) {
      const v = (iv / stepsV - 0.5) * d;
      const px = cx + u * ca - v * sa;
      const pz = cz + u * sa + v * ca;
      for (let i = 0; i < samples.length; i++) {
        const dx = px - samples[i].x;
        const dz = pz - samples[i].z;
        if (dx * dx + dz * dz < minClearSq) return true;
      }
    }
  }
  return false;
}

export function addRealTallinnBuildings(
  group: THREE.Group,
  buildings: BuildingTuple[],
  route: RoutePath,
  timeOfDay: TimeOfDay
): void {
  const buckets: Record<'classic' | 'panelLow' | 'panelHigh' | 'glass', BuildingTuple[]> = {
    classic: [],
    panelLow: [],
    panelHigh: [],
    glass: [],
  };

  for (const b of buildings) {
    if (buildingOverlapsRoute(b, route)) continue;
    const h = b[5];
    const tyyp = b[6];
    if (tyyp === 30 || h > 26) buckets.glass.push(b);
    else if (h < 11) buckets.classic.push(b);
    else if (h < 19) buckets.panelLow.push(b);
    else buckets.panelHigh.push(b);
  }

  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const dummy = new THREE.Object3D();

  const configs: { key: keyof typeof buckets; kind: 'panel' | 'classic' | 'glass'; repY: number }[] = [
    { key: 'classic', kind: 'classic', repY: 1 },
    { key: 'panelLow', kind: 'panel', repY: 1.5 },
    { key: 'panelHigh', kind: 'panel', repY: 3 },
    { key: 'glass', kind: 'glass', repY: 3.5 },
  ];

  for (const cfg of configs) {
    const list = buckets[cfg.key];
    if (!list.length) continue;
    const tex = makeFacadeTexture(cfg.kind, timeOfDay);
    tex.repeat.set(2, cfg.repY);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: cfg.kind === 'glass' ? 0.25 : 0.85,
      metalness: cfg.kind === 'glass' ? 0.45 : 0.05,
    });
    const inst = new THREE.InstancedMesh(unitBox, mat, list.length);
    inst.receiveShadow = true;
    list.forEach(([cx, cz, w, d, rot, h], i) => {
      dummy.position.set(cx, h / 2, cz);
      dummy.rotation.set(0, -rot, 0);
      dummy.scale.set(w, h, d);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    group.add(inst);
  }
}

export function addTallinnLandmarks(group: THREE.Group, weather: WeatherType): void {
  const limestoneMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.8 });
  const spireMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.4 });
  const glassCrossMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 0.86,
    roughness: 0.1,
  });

  for (const lm of TALLINN_LANDMARKS) {
    const g = new THREE.Group();
    g.position.set(lm.x, 0, lm.z);

    if (lm.id === 'freedom_cross') {
      const base = new THREE.Mesh(new THREE.BoxGeometry(6, 3, 6), limestoneMat);
      base.position.y = 1.5;
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(2.2, 22, 1.8), glassCrossMat);
      shaft.position.y = 13;
      const crossArm = new THREE.Mesh(new THREE.BoxGeometry(7.5, 2.2, 1.8), glassCrossMat);
      crossArm.position.y = 20;
      g.add(base, shaft, crossArm);
    } else if (lm.id === 'jaani_kirik') {
      const nave = new THREE.Mesh(new THREE.BoxGeometry(18, 14, 34), new THREE.MeshStandardMaterial({ color: 0xfef08a }));
      nave.position.y = 7;
      const tower = new THREE.Mesh(new THREE.BoxGeometry(7, 26, 7), new THREE.MeshStandardMaterial({ color: 0xfef08a }));
      tower.position.set(0, 13, -15);
      const spire = new THREE.Mesh(new THREE.ConeGeometry(4.2, 18, 12), spireMat);
      spire.position.set(0, 35, -15);
      g.add(nave, tower, spire);
    } else if (lm.id === 'kaarli_kirik') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(24, 16, 42), limestoneMat);
      body.position.y = 8;
      g.add(body);
      for (const tx of [-7, 7]) {
        const t = new THREE.Mesh(new THREE.BoxGeometry(5.5, 24, 5.5), limestoneMat);
        t.position.set(tx, 12, -19);
        const s = new THREE.Mesh(new THREE.ConeGeometry(3.5, 14, 12), spireMat);
        s.position.set(tx, 31, -19);
        g.add(t, s);
      }
    } else if (lm.id === 'pikk_hermann') {
      const cliff = new THREE.Mesh(new THREE.CylinderGeometry(16, 20, 14, 12), limestoneMat);
      cliff.position.y = 7;
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 5.4, 36, 18), limestoneMat);
      tower.position.y = 30;
      const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 6), limestoneMat);
      flagPole.position.y = 51;
      const flag = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.8, 0.08), new THREE.MeshBasicMaterial({ color: 0x0284c7 }));
      flag.position.set(1.6, 53, 0);
      g.add(cliff, tower, flagPole, flag);
    }
    group.add(g);
  }

  if (weather === 'snow') {
    const patch = new THREE.Mesh(
      new THREE.PlaneGeometry(50, 50),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.95 })
    );
    patch.rotation.x = -Math.PI / 2;
    patch.position.set(-35, 0.03, -59);
    group.add(patch);
  }
}

type VehicleKind = 'sedan' | 'suv' | 'bus';

function makeRealisticVehicle(kind: VehicleKind, col: number): {
  group: THREE.Group;
  wheels: THREE.Mesh[];
} {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  const isBus = kind === 'bus';
  const w = isBus ? 2.46 : kind === 'suv' ? 1.92 : 1.8;

  if (isBus) {
    shape.moveTo(-5.2, 0.42);
    shape.lineTo(5.2, 0.42);
    shape.quadraticCurveTo(5.45, 0.45, 5.4, 1.15);
    shape.lineTo(5.2, 2.88);
    shape.quadraticCurveTo(5.1, 3.16, 4.6, 3.16);
    shape.lineTo(-4.9, 3.16);
    shape.quadraticCurveTo(-5.3, 3.16, -5.3, 2.75);
    shape.lineTo(-5.3, 0.65);
    shape.quadraticCurveTo(-5.3, 0.42, -5.2, 0.42);
  } else if (kind === 'suv') {
    shape.moveTo(-2.15, 0.34);
    shape.lineTo(2.15, 0.34);
    shape.quadraticCurveTo(2.3, 0.55, 2.22, 0.96);
    shape.lineTo(1.25, 1.08);
    shape.lineTo(0.7, 1.72);
    shape.lineTo(-1.65, 1.7);
    shape.lineTo(-2.22, 1.05);
    shape.quadraticCurveTo(-2.28, 0.55, -2.15, 0.34);
  } else {
    shape.moveTo(-2.1, 0.3);
    shape.lineTo(2.1, 0.3);
    shape.quadraticCurveTo(2.26, 0.52, 2.16, 0.88);
    shape.lineTo(1.2, 1.02);
    shape.lineTo(0.45, 1.52);
    shape.lineTo(-0.85, 1.52);
    shape.lineTo(-1.82, 1.02);
    shape.lineTo(-2.2, 0.88);
    shape.quadraticCurveTo(-2.25, 0.5, -2.1, 0.3);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: w,
    bevelEnabled: true,
    bevelSegments: 3,
    bevelSize: 0.09,
    bevelThickness: 0.09,
  });
  geo.translate(0, 0, -w / 2);
  geo.rotateY(-Math.PI / 2);

  const body = new THREE.Mesh(
    geo,
    new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.22, metalness: 0.12, clearcoat: 0.8 })
  );
  body.castShadow = true;
  g.add(body);

  // Tinted panoramic glass band
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0a1322, roughness: 0.06, metalness: 0.45, clearcoat: 1 });
  const win = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.06, isBus ? 1.25 : 0.46, isBus ? 10.1 : kind === 'suv' ? 2.45 : 1.95),
    glassMat
  );
  win.position.set(0, isBus ? 2.16 : 1.24, isBus ? 0 : -0.15);
  g.add(win);

  // Front grille & TLT white-green stripe on city buses
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.7 });
  if (isBus) {
    const whiteBand = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.19, 0.48, 10.7),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 })
    );
    whiteBand.position.set(0, 1.0, 0);
    g.add(whiteBand);
  } else {
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.26, 0.08), darkMat);
    grille.position.set(0, 0.56, 2.25);
    g.add(grille);
  }

  // Side mirrors
  for (const mx of [-w / 2 - 0.14, w / 2 + 0.14]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.16), darkMat);
    m.position.set(mx, isBus ? 1.95 : 1.05, isBus ? 5.15 : 0.65);
    g.add(m);
  }

  // Spinning Tires + Silver Alloy Rims
  const wheels: THREE.Mesh[] = [];
  const wheelR = isBus ? 0.47 : kind === 'suv' ? 0.38 : 0.34;
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.8, roughness: 0.25 });
  const tireGeo = new THREE.CylinderGeometry(wheelR, wheelR, 0.25, 18);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(wheelR * 0.58, wheelR * 0.58, 0.27, 12);
  rimGeo.rotateZ(Math.PI / 2);

  const zOffsets = isBus ? [3.3, -3.3] : [1.4, -1.4];
  for (const wz of zOffsets) {
    for (const wx of [-w / 2 + 0.04, w / 2 - 0.04]) {
      const wheel = new THREE.Mesh(tireGeo, tireMat);
      wheel.add(new THREE.Mesh(rimGeo, rimMat));
      wheel.position.set(wx, wheelR, wz);
      g.add(wheel);
      wheels.push(wheel);
    }
  }

  // Glowing Headlights, License Plates & Taillights
  const hlMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  const tlMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const zF = isBus ? 5.45 : 2.24;
  const zB = isBus ? -5.36 : -2.22;
  for (const lx of [-w * 0.36, w * 0.36]) {
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), hlMat);
    hl.position.set(lx, isBus ? 0.82 : 0.68, zF);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.05), tlMat);
    tl.position.set(lx, isBus ? 0.95 : 0.78, zB);
    g.add(hl, tl);
  }

  return { group: g, wheels };
}

interface HumanRig {
  group: THREE.Group;
  upperBody: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
}

function buildDetailedHuman(idx: number): HumanRig {
  const coatColors = [0x0284c7, 0xbe123c, 0xb45309, 0x1e293b, 0x047857, 0x6d28d9, 0x334155];
  const skinTones = [0xf3c6a5, 0xe8b490, 0xf7d6bf];
  const hairColors = [0x291709, 0x713f12, 0xd4a359, 0x1e293b];

  const jacketMat = new THREE.MeshStandardMaterial({ color: coatColors[idx % coatColors.length], roughness: 0.7 });
  const pantMat = new THREE.MeshStandardMaterial({ color: idx % 2 === 0 ? 0x1e293b : 0x334155, roughness: 0.85 });
  const skinMat = new THREE.MeshStandardMaterial({ color: skinTones[idx % skinTones.length], roughness: 0.62 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColors[idx % hairColors.length], roughness: 0.85 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.75 });

  const g = new THREE.Group();
  const hScale = 0.94 + (idx % 5) * 0.03;
  g.scale.setScalar(hScale);

  const upperBody = new THREE.Group();
  upperBody.position.y = 0.9;
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.38, 6, 12), jacketMat);
  torso.position.y = 0.28;
  torso.castShadow = true;
  upperBody.add(torso);

  // Scarf + Head + Hair + Eyes
  const scarf = new THREE.Mesh(
    new THREE.TorusGeometry(0.11, 0.045, 8, 14),
    new THREE.MeshStandardMaterial({ color: coatColors[(idx + 2) % coatColors.length], roughness: 0.8 })
  );
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 0.56;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 14, 14), skinMat);
  head.position.y = 0.73;
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.143, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
  hair.position.y = 0.75;
  upperBody.add(scarf, head, hair);

  // Optional Backpack
  if (idx % 3 === 0) {
    const pack = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.34, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 })
    );
    pack.position.set(0, 0.3, -0.18);
    upperBody.add(pack);
  }

  // Two-segment articulated Arms + Palms + Thumb
  const makeArm = (ax: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(ax, 0.48, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.22, 5, 10), jacketMat);
    upper.position.y = -0.12;
    const elbow = new THREE.Group();
    elbow.position.y = -0.25;
    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.2, 5, 10), jacketMat);
    fore.position.y = -0.11;
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), skinMat);
    palm.scale.set(0.85, 1.25, 0.7);
    palm.position.y = -0.24;
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.03, 4, 6), skinMat);
    thumb.position.set(ax > 0 ? -0.035 : 0.035, -0.22, 0.025);
    elbow.add(fore, palm, thumb);
    shoulder.add(upper, elbow);
    return { shoulder, elbow };
  };
  const la = makeArm(-0.23);
  const ra = makeArm(0.23);
  upperBody.add(la.shoulder, ra.shoulder);
  g.add(upperBody);

  // Two-segment articulated Legs (hip + knee + shoe)
  const makeLeg = (lx: number) => {
    const hip = new THREE.Group();
    hip.position.set(lx, 0.86, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.34, 6, 10), pantMat);
    thigh.position.y = -0.19;
    const knee = new THREE.Group();
    knee.position.y = -0.4;
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.34, 6, 10), pantMat);
    shin.position.y = -0.19;
    const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), shoeMat);
    shoe.scale.set(0.9, 0.65, 1.55);
    shoe.position.set(0, -0.41, 0.04);
    knee.add(shin, shoe);
    hip.add(thigh, knee);
    return { hip, knee };
  };
  const ll = makeLeg(-0.095);
  const rl = makeLeg(0.095);
  g.add(ll.hip, rl.hip);

  return {
    group: g,
    upperBody,
    leftHip: ll.hip,
    leftKnee: ll.knee,
    rightHip: rl.hip,
    rightKnee: rl.knee,
    leftShoulder: la.shoulder,
    leftElbow: la.elbow,
    rightShoulder: ra.shoulder,
    rightElbow: ra.elbow,
  };
}

function animateHuman(h: HumanRig, walkPhase: number, walking: boolean, t: number, seed: number) {
  if (walking) {
    const s = Math.sin(walkPhase);
    h.leftHip.rotation.x = s * 0.55;
    h.rightHip.rotation.x = -s * 0.55;
    h.leftKnee.rotation.x = Math.max(0, -s * 0.65);
    h.rightKnee.rotation.x = Math.max(0, s * 0.65);
    h.leftShoulder.rotation.x = -s * 0.48;
    h.rightShoulder.rotation.x = s * 0.48;
    h.leftElbow.rotation.x = -0.35;
    h.rightElbow.rotation.x = -0.35;
    h.upperBody.rotation.y = s * 0.08;
  } else {
    h.leftHip.rotation.x = 0;
    h.rightHip.rotation.x = 0;
    h.leftKnee.rotation.x = 0;
    h.rightKnee.rotation.x = 0;
    h.upperBody.rotation.y = Math.sin(t * 0.8 + seed) * 0.06;
    h.leftShoulder.rotation.x = -0.1 + Math.sin(t * 1.3 + seed) * 0.05;
    h.leftElbow.rotation.x = -0.25;
    h.rightShoulder.rotation.x = -0.35 + Math.cos(t * 1.1 + seed) * 0.06;
    h.rightElbow.rotation.x = -0.65;
  }
}

export interface MovingActors {
  update: (t: number, dt: number, playerS: number, doorsOpen: boolean) => void;
  checkVehicleCrash: (px: number, pz: number, pHeading: number, trolleyLen: number) => boolean;
}

export function addTrafficAndPedestrians(
  group: THREE.Group,
  route: RoutePath,
  weather: WeatherType
): MovingActors {
  const cars: {
    mesh: THREE.Group;
    wheels: THREE.Mesh[];
    s: number;
    d: number;
    dir: 1 | -1;
    speed: number;
    spin: number;
    x: number;
    z: number;
    heading: number;
    hw: number;
    hl: number;
  }[] = [];
  const carColors = [0xdc2626, 0x2563eb, 0xf59e0b, 0x94a3b8, 0x0f172a, 0xe11d48, 0xe2e8f0];
  const carCount = 28;

  for (let i = 0; i < carCount; i++) {
    const dir: 1 | -1 = i % 3 === 0 ? 1 : -1;
    const kind: VehicleKind = i % 7 === 0 ? 'bus' : i % 3 === 1 ? 'suv' : 'sedan';
    const col = kind === 'bus' ? 0x16a34a : carColors[i % carColors.length];
    const v = makeRealisticVehicle(kind, col);
    group.add(v.group);

    let initS = 26 + i * 11.5;
    if (dir === 1 && initS < 42) initS += 38;
    const smp = sampleRouteAtS(route.samples, Math.min(route.totalLength - 15, initS));
    const dLane = dir === 1 ? 2.1 : -2.35;
    const cx = smp.x + smp.rx * dLane;
    const cz = smp.z + smp.rz * dLane;

    cars.push({
      mesh: v.group,
      wheels: v.wheels,
      s: Math.min(route.totalLength - 15, initS),
      d: dLane,
      dir,
      speed: dir === 1 ? 9.5 + (i % 3) * 1.4 : 11.0 + (i % 4) * 1.5,
      spin: 0,
      x: cx,
      z: cz,
      heading: dir === 1 ? smp.heading : smp.heading + Math.PI,
      hw: kind === 'bus' ? 1.15 : 0.85,
      hl: kind === 'bus' ? 5.1 : 2.05,
    });
  }

  // Stop boarding/alighting passengers + sidewalk walkers
  interface StopPassenger {
    rig: HumanRig;
    stopS: number;
    mode: 'board' | 'alight';
    progress: number;
    lateralStart: number;
    sOffset: number;
    seed: number;
  }
  const stopPax: StopPassenger[] = [];
  const sideWalkers: { rig: HumanRig; s: number; d: number; dir: number; seed: number }[] = [];

  route.stops.forEach((st, idx) => {
    for (let b = 0; b < 3; b++) {
      const rig = buildDetailedHuman(idx * 5 + b);
      group.add(rig.group);
      stopPax.push({
        rig,
        stopS: st.s,
        mode: 'board',
        progress: 0,
        lateralStart: 5.5 + (b % 2) * 0.45,
        sOffset: (b - 1) * 1.6,
        seed: idx + b * 1.7,
      });
    }
    for (let a = 0; a < 2; a++) {
      const rig = buildDetailedHuman(idx * 5 + a + 3);
      rig.group.visible = false;
      group.add(rig.group);
      stopPax.push({
        rig,
        stopS: st.s,
        mode: 'alight',
        progress: 0,
        lateralStart: 3.35,
        sOffset: a === 0 ? 1.0 : -1.5,
        seed: idx + a * 2.3 + 4,
      });
    }
  });

  for (let i = 0; i < 28; i++) {
    const rig = buildDetailedHuman(i + 11);
    group.add(rig.group);
    sideWalkers.push({
      rig,
      s: Math.min(route.totalLength - 15, 10 + i * 11.0),
      d: i % 2 === 0 ? 5.9 : -5.9,
      dir: i % 2 === 0 ? 1 : -1,
      seed: i * 1.3,
    });
  }

  const walkSpeed = weather === 'rain' ? 1.85 : 1.35;

  const update = (t: number, dt: number, playerS: number, doorsOpen: boolean) => {
    for (const c of cars) {
      let shouldStop = false;
      for (const tl of route.trafficLights) {
        const diff = c.dir === 1 ? tl.s - c.s : c.s - tl.s;
        if (diff > 2 && diff < 16) {
          const cycle = (t + tl.phaseOffset) % 16;
          if (cycle >= 8.5) shouldStop = true;
        }
      }
      if (c.dir === 1 && c.s < playerS && playerS - c.s < 20) {
        shouldStop = true;
      }

      if (!shouldStop) {
        c.s += c.dir * c.speed * dt;
        c.spin += c.speed * 2.5 * dt;
        for (const wh of c.wheels) wh.rotation.x = c.spin;
      }

      if (c.s < Math.max(5, playerS - 110)) {
        c.s = Math.min(route.totalLength - 15, playerS + 230 + (c.spin % 30));
      } else if (c.s > Math.min(route.totalLength - 10, playerS + 260)) {
        c.s = Math.max(15, playerS - 95);
      }

      const smp = sampleRouteAtS(route.samples, c.s);
      c.x = smp.x + smp.rx * c.d;
      c.z = smp.z + smp.rz * c.d;
      c.heading = c.dir === 1 ? smp.heading : smp.heading + Math.PI;
      c.mesh.position.set(c.x, 0, c.z);
      c.mesh.rotation.y = c.heading;
    }

    for (const p of stopPax) {
      const atThisStop = Math.abs(p.stopS - playerS) < 9.5;
      const activeDoors = atThisStop && doorsOpen;
      const smp = sampleRouteAtS(route.samples, Math.max(0, Math.min(route.totalLength, p.stopS + p.sOffset)));

      if (p.mode === 'board') {
        if (activeDoors && p.progress < 1) {
          p.progress = Math.min(1, p.progress + dt * 0.45);
        }
        if (p.progress >= 0.98) {
          p.rig.group.visible = false;
        } else {
          p.rig.group.visible = true;
          const dPos = p.lateralStart + (3.35 - p.lateralStart) * p.progress;
          const walking = activeDoors && p.progress > 0 && p.progress < 0.98;
          p.rig.group.position.set(smp.x + smp.rx * dPos, 0.14 * (1 - p.progress), smp.z + smp.rz * dPos);
          p.rig.group.rotation.y = smp.heading + Math.PI / 2;
          animateHuman(p.rig, t * 7 + p.seed, walking, t, p.seed);
        }
      } else {
        if (activeDoors && p.progress < 1) {
          p.progress = Math.min(1, p.progress + dt * 0.42);
        }
        if (p.progress <= 0.02) {
          p.rig.group.visible = false;
        } else {
          p.rig.group.visible = true;
          const dPos = 3.35 + (6.1 - 3.35) * p.progress;
          const walking = p.progress < 0.98;
          p.rig.group.position.set(smp.x + smp.rx * dPos, 0.14 * p.progress, smp.z + smp.rz * dPos);
          p.rig.group.rotation.y = p.progress < 0.85 ? smp.heading - Math.PI / 2 : smp.heading;
          animateHuman(p.rig, t * 7 + p.seed, walking, t, p.seed);
        }
      }
    }

    for (const w of sideWalkers) {
      w.s += w.dir * walkSpeed * dt;
      if (w.s < Math.max(5, playerS - 100)) {
        w.s = Math.min(route.totalLength - 15, playerS + 220);
      } else if (w.s > Math.min(route.totalLength - 10, playerS + 240)) {
        w.s = Math.max(15, playerS - 90);
      }
      const smp = sampleRouteAtS(route.samples, w.s);
      w.rig.group.position.set(smp.x + smp.rx * w.d, 0.14, smp.z + smp.rz * w.d);
      w.rig.group.rotation.y = w.dir > 0 ? smp.heading : smp.heading + Math.PI;
      animateHuman(w.rig, t * 5.8 + w.seed, true, t, w.seed);
    }
  };

  const checkVehicleCrash = (px: number, pz: number, pHeading: number, trolleyLen: number): boolean => {
    const sinH = Math.sin(pHeading);
    const cosH = Math.cos(pHeading);
    const offsets = [trolleyLen * 0.38, 0, -trolleyLen * 0.38];

    for (const c of cars) {
      if (Math.abs(px - c.x) > 22 || Math.abs(pz - c.z) > 22) continue;
      const sinC = Math.sin(c.heading);
      const cosC = Math.cos(c.heading);
      for (const off of offsets) {
        const tx = px + sinH * off;
        const tz = pz + cosH * off;
        const dx = tx - c.x;
        const dz = tz - c.z;
        // Project into car c's forward (+Z) and side vectors
        const forwardDist = dx * sinC + dz * cosC;
        const sideDist = -dx * cosC + dz * sinC;
        if (Math.abs(sideDist) < c.hw + 1.05 && Math.abs(forwardDist) < c.hl + 1.1) {
          return true;
        }
      }
    }
    return false;
  };

  return { update, checkVehicleCrash };
}
