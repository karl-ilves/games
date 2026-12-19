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
    // Mustamae panel concrete blocks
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

export function addRealTallinnBuildings(
  group: THREE.Group,
  buildings: BuildingTuple[],
  timeOfDay: TimeOfDay
): void {
  const buckets: Record<'panel' | 'classic' | 'glass', BuildingTuple[]> = {
    panel: [],
    classic: [],
    glass: [],
  };

  for (const b of buildings) {
    const h = b[5];
    const tyyp = b[6];
    if (h > 22 || tyyp === 30) buckets.glass.push(b);
    else if (h < 13 && tyyp === 10) buckets.classic.push(b);
    else buckets.panel.push(b);
  }

  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const dummy = new THREE.Object3D();

  (['panel', 'classic', 'glass'] as const).forEach((kind) => {
    const list = buckets[kind];
    if (!list.length) return;
    const mat = new THREE.MeshStandardMaterial({
      map: makeFacadeTexture(kind, timeOfDay),
      roughness: kind === 'glass' ? 0.25 : 0.85,
      metalness: kind === 'glass' ? 0.45 : 0.05,
    });
    const inst = new THREE.InstancedMesh(unitBox, mat, list.length);
    list.forEach(([cx, cz, w, d, rot, h], i) => {
      dummy.position.set(cx, h / 2, cz);
      dummy.rotation.set(0, -rot, 0);
      dummy.scale.set(w, h, d);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    group.add(inst);
  });
}

export function addTallinnLandmarks(group: THREE.Group, weather: WeatherType): void {
  const limestoneMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.8 });
  const spireMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.4 });
  const glassCrossMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 0.85,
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
      const spire = new THREE.Mesh(new THREE.ConeGeometry(4.2, 18, 8), spireMat);
      spire.position.set(0, 35, -15);
      g.add(nave, tower, spire);
    } else if (lm.id === 'kaarli_kirik') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(24, 16, 42), limestoneMat);
      body.position.y = 8;
      g.add(body);
      for (const tx of [-7, 7]) {
        const t = new THREE.Mesh(new THREE.BoxGeometry(5.5, 24, 5.5), limestoneMat);
        t.position.set(tx, 12, -19);
        const s = new THREE.Mesh(new THREE.ConeGeometry(3.5, 14, 8), spireMat);
        s.position.set(tx, 31, -19);
        g.add(t, s);
      }
    } else if (lm.id === 'pikk_hermann') {
      const cliff = new THREE.Mesh(new THREE.CylinderGeometry(16, 20, 14, 8), limestoneMat);
      cliff.position.y = 7;
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 5.4, 36, 12), limestoneMat);
      tower.position.y = 30;
      const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 6), limestoneMat);
      flagPole.position.y = 51;
      const flag = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.8, 0.08), new THREE.MeshBasicMaterial({ color: 0x0284c7 }));
      flag.position.set(1.6, 53, 0);
      g.add(cliff, tower, flagPole, flag);
    }
    group.add(g);
  }

  // Ground snow cover patches if winter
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

export interface MovingActors {
  update: (t: number, dt: number, playerS: number, doorsOpen: boolean) => void;
}

export function addTrafficAndPedestrians(
  group: THREE.Group,
  route: RoutePath,
  weather: WeatherType
): MovingActors {
  // Moving AI Cars & Tallinn Buses (oncoming lane d = -2.3 + same-direction lane d = +2.1)
  const cars: {
    mesh: THREE.Group;
    s: number;
    d: number;
    dir: 1 | -1;
    speed: number;
  }[] = [];

  const carColors = [0xdc2626, 0x2563eb, 0xf59e0b, 0x94a3b8, 0x16a34a, 0x0f172a, 0xe11d48];
  const carCount = 26;
  for (let i = 0; i < carCount; i++) {
    const dir: 1 | -1 = i % 3 === 0 ? 1 : -1;
    const isCityBus = i % 7 === 0;
    const g = new THREE.Group();
    const col = isCityBus ? 0x16a34a : carColors[i % carColors.length];
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(isCityBus ? 2.45 : 1.85, isCityBus ? 2.75 : 1.25, isCityBus ? 10.5 : 4.2),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.35 })
    );
    body.position.y = isCityBus ? 1.65 : 0.78;
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(isCityBus ? 2.48 : 1.65, isCityBus ? 1.0 : 0.55, isCityBus ? 9.6 : 2.1),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15 })
    );
    cabin.position.set(0, isCityBus ? 2.15 : 1.38, isCityBus ? 0 : -0.1);
    const hlMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const zFront = isCityBus ? 5.26 : 2.11;
    for (const hx of [-0.65, 0.65]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.05), hlMat);
      hl.position.set(hx, 0.75, zFront);
      g.add(hl);
    }
    g.add(body, cabin);
    group.add(g);

    cars.push({
      mesh: g,
      s: ((i + 0.5) / carCount) * route.totalLength,
      d: dir === 1 ? 2.1 : -2.25,
      dir,
      speed: dir === 1 ? 9.5 + (i % 3) * 1.4 : 11.0 + (i % 4) * 1.5,
    });
  }

  // Animated 3D Pedestrians at every bus stop + sidewalk walkers
  const walkers: {
    group: THREE.Group;
    leftLeg: THREE.Mesh;
    rightLeg: THREE.Mesh;
    s: number;
    baseD: number;
    walkDir: number;
    atStop: boolean;
    phase: number;
  }[] = [];

  const jacketColors = [0x0284c7, 0xdc2626, 0xca8a04, 0x1e293b, 0x059669, 0x9333ea];
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xfdba74, roughness: 0.7 });
  const pantMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });

  const spawnPerson = (s: number, baseD: number, walkDir: number, atStop: boolean, idx: number) => {
    const g = new THREE.Group();
    const torso = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.65, 0.24),
      new THREE.MeshStandardMaterial({ color: jacketColors[idx % jacketColors.length], roughness: 0.75 })
    );
    torso.position.y = 1.1;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), skinMat);
    head.position.y = 1.6;
    const legGeo = new THREE.BoxGeometry(0.16, 0.72, 0.18);
    legGeo.translate(0, -0.36, 0);
    const leftLeg = new THREE.Mesh(legGeo, pantMat);
    leftLeg.position.set(-0.11, 0.75, 0);
    const rightLeg = new THREE.Mesh(legGeo, pantMat);
    rightLeg.position.set(0.11, 0.75, 0);
    g.add(torso, head, leftLeg, rightLeg);
    group.add(g);
    walkers.push({ group: g, leftLeg, rightLeg, s, baseD, walkDir, atStop, phase: idx * 1.1 });
  };

  route.stops.forEach((st, idx) => {
    spawnPerson(st.s + 1.5, 5.2, 0, true, idx);
    spawnPerson(st.s - 1.2, 5.4, 0, true, idx + 3);
  });
  for (let i = 0; i < 24; i++) {
    const side = i % 2 === 0 ? 5.6 : -5.6;
    spawnPerson(((i + 0.3) / 24) * route.totalLength, side, i % 2 === 0 ? 1 : -1, false, i + 7);
  }

  // Winter coats / slow rain walking
  const walkSpeed = weather === 'rain' ? 1.8 : 1.3;

  const update = (t: number, dt: number, playerS: number, doorsOpen: boolean) => {
    for (const c of cars) {
      // Stop if right in front of red traffic light
      let redStop = false;
      for (const tl of route.trafficLights) {
        const diff = c.dir === 1 ? tl.s - c.s : c.s - tl.s;
        if (diff > 2 && diff < 16) {
          const cycle = (t + tl.phaseOffset) % 16;
          if (cycle >= 8.5) redStop = true;
        }
      }
      // Also avoid overlapping player in same lane
      if (c.dir === 1 && Math.abs(c.s - playerS) < 18 && c.s > playerS) {
        // drive ahead safely
      }
      if (!redStop) {
        c.s += c.dir * c.speed * dt;
        if (c.s > route.totalLength - 10) c.s = 15;
        if (c.s < 10) c.s = route.totalLength - 15;
      }
      const smp = sampleRouteAtS(route.samples, c.s);
      c.mesh.position.set(smp.x + smp.rx * c.d, 0, smp.z + smp.rz * c.d);
      c.mesh.rotation.y = c.dir === 1 ? smp.heading : smp.heading + Math.PI;
    }

    for (const w of walkers) {
      if (w.atStop) {
        const nearPlayer = Math.abs(w.s - playerS) < 8 && doorsOpen;
        const targetD = nearPlayer ? 4.1 : w.baseD;
        const smp = sampleRouteAtS(route.samples, w.s);
        w.group.position.set(smp.x + smp.rx * targetD, 0, smp.z + smp.rz * targetD);
        w.group.rotation.y = smp.heading + Math.PI / 2;
        const swing = nearPlayer ? Math.sin(t * 7 + w.phase) * 0.45 : 0;
        w.leftLeg.rotation.x = swing;
        w.rightLeg.rotation.x = -swing;
      } else {
        w.s += w.walkDir * walkSpeed * dt;
        if (w.s > route.totalLength - 10) w.s = 15;
        if (w.s < 15) w.s = route.totalLength - 15;
        const smp = sampleRouteAtS(route.samples, w.s);
        w.group.position.set(smp.x + smp.rx * w.baseD, 0, smp.z + smp.rz * w.baseD);
        w.group.rotation.y = w.walkDir > 0 ? smp.heading : smp.heading + Math.PI;
        const swing = Math.sin(t * 5.5 + w.phase) * 0.5;
        w.leftLeg.rotation.x = swing;
        w.rightLeg.rotation.x = -swing;
      }
    }
  };

  return { update };
}
