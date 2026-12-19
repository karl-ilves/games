import * as THREE from 'three';
import { ROAD_WIDTH, WIRE_D } from '../catalog';
import { BuildingTuple, RoutePath, TimeOfDay, WeatherType } from '../types';
import { addRealTallinnBuildings, addTallinnLandmarks, addTrafficAndPedestrians } from './cityProps';

export interface WorldHandles {
  group: THREE.Group;
  update: (t: number, dt: number, playerX: number, playerZ: number, playerS: number, doorsOpen: boolean) => void;
}

function makeStopSignTexture(name: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0d1a22';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 60);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, 128, 32);
  return new THREE.CanvasTexture(c);
}

function buildRibbonGeometry(
  route: RoutePath,
  dMin: number,
  dMax: number,
  y: number
): THREE.BufferGeometry {
  const samples = route.samples;
  const pos: number[] = [];
  const uvs: number[] = [];
  const idx: number[] = [];

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    pos.push(s.x + s.rx * dMin, y, s.z + s.rz * dMin);
    pos.push(s.x + s.rx * dMax, y, s.z + s.rz * dMax);
    uvs.push(0, s.s * 0.1, 1, s.s * 0.1);
    if (i < samples.length - 1) {
      const base = i * 2;
      idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

export function buildTallinnWorld(
  scene: THREE.Scene,
  route: RoutePath,
  buildings: BuildingTuple[],
  timeOfDay: TimeOfDay,
  weather: WeatherType
): WorldHandles {
  const group = new THREE.Group();

  const skyColors: Record<TimeOfDay, number> = {
    day: 0x87c5e8,
    dusk: 0xe0824f,
    night: 0x0b1524,
  };
  const skyCol = skyColors[timeOfDay];
  scene.background = new THREE.Color(skyCol);
  scene.fog = new THREE.FogExp2(skyCol, weather === 'snow' || weather === 'slush' ? 0.0055 : 0.0028);

  const ambIntensity = timeOfDay === 'day' ? 0.92 : timeOfDay === 'dusk' ? 0.58 : 0.3;
  const sunIntensity = timeOfDay === 'day' ? 1.15 : timeOfDay === 'dusk' ? 0.72 : 0.2;
  group.add(new THREE.AmbientLight(0xffffff, ambIntensity));
  const sun = new THREE.DirectionalLight(timeOfDay === 'dusk' ? 0xfdba74 : 0xffffff, sunIntensity);
  sun.position.set(120, 180, 90);
  group.add(sun);

  // Massive Tallinn ground plane covering entire metro area
  const groundColor = weather === 'snow' ? 0xe2e8f0 : weather === 'slush' ? 0x94a3b8 : 0x3b4938;
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(18000, 18000),
    new THREE.MeshStandardMaterial({ color: groundColor, roughness: 0.95 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(-1400, -0.08, 1200);
  group.add(ground);

  // Continuous curved asphalt road ribbon + sidewalks
  const halfR = ROAD_WIDTH / 2;
  const roadMat = new THREE.MeshStandardMaterial({
    color: weather === 'rain' || weather === 'slush' ? 0x1e293b : 0x334155,
    roughness: weather === 'rain' || weather === 'slush' ? 0.22 : 0.85,
    metalness: weather === 'rain' ? 0.2 : 0.03,
    side: THREE.DoubleSide,
  });
  group.add(new THREE.Mesh(buildRibbonGeometry(route, -halfR, halfR, 0.01), roadMat));

  const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85, side: THREE.DoubleSide });
  group.add(new THREE.Mesh(buildRibbonGeometry(route, halfR, halfR + 3.0, 0.14), sidewalkMat));
  group.add(new THREE.Mesh(buildRibbonGeometry(route, -halfR - 3.0, -halfR, 0.14), sidewalkMat));

  // Centerline dashes & twin overhead contact wires along curved route
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const wireMat = new THREE.LineBasicMaterial({ color: 0x0f172a });
  const samples = route.samples;

  for (const offset of [WIRE_D - 0.35, WIRE_D + 0.35]) {
    const pts = samples.map((s) => new THREE.Vector3(s.x + s.rx * offset, 5.45, s.z + s.rz * offset));
    const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
    group.add(new THREE.Line(lineGeo, wireMat));
  }

  for (let i = 0; i < samples.length; i += 2) {
    const s = samples[i];
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 4.8), dashMat);
    dash.rotation.x = -Math.PI / 2;
    dash.rotation.z = -s.heading + Math.PI;
    dash.position.set(s.x, 0.025, s.z);
    group.add(dash);
  }

  // Street poles, overhead wire crossbars, and avenue trees every ~38m
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.45 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: weather === 'snow' ? 0xdbeafe : 0x2d6a4f, roughness: 0.85 });

  for (let i = 0; i < samples.length; i += 4) {
    const s = samples[i];
    const poleX = s.x + s.rx * (halfR + 0.85);
    const poleZ = s.z + s.rz * (halfR + 0.85);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 6.2, 7), poleMat);
    pole.position.set(poleX, 3.1, poleZ);
    group.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.08, 0.08), poleMat);
    arm.rotation.y = s.heading - Math.PI / 2;
    arm.position.set(s.x + s.rx * (WIRE_D + 1.6), 5.5, s.z + s.rz * (WIRE_D + 1.6));
    group.add(arm);

    if (i % 8 === 0) {
      for (const side of [-1, 1]) {
        const tree = new THREE.Group();
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.22, 2.2, 6), trunkMat);
        trunk.position.y = 1.1;
        const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(1.55), leafMat);
        crown.position.y = 3.2;
        tree.add(trunk, crown);
        tree.position.set(s.x + s.rx * side * (halfR + 4.2), 0, s.z + s.rz * side * (halfR + 4.2));
        group.add(tree);
      }
    }
  }

  // Real Bus Stops & Shelters
  const shelterFrameMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.5 });
  const shelterGlassMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 });
  for (let i = 0; i < route.stops.length; i++) {
    const st = route.stops[i];
    const smpIdx = Math.min(samples.length - 1, Math.max(0, Math.round(st.s / 11)));
    const smp = samples[smpIdx];
    const shGroup = new THREE.Group();

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.14, 5.4), shelterFrameMat);
    roof.position.set(0, 2.55, 0);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.4, 5.2), shelterGlassMat);
    back.position.set(-0.7, 1.25, 0); // glass panel on sidewalk back
    const signBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 0.6),
      new THREE.MeshBasicMaterial({ map: makeStopSignTexture(st.name), side: THREE.DoubleSide })
    );
    signBoard.rotation.y = Math.PI;
    signBoard.position.set(0.5, 3.0, 2.4);

    shGroup.add(roof, back, signBoard);
    shGroup.position.set(smp.x + smp.rx * (halfR + 1.5), 0.12, smp.z + smp.rz * (halfR + 1.5));
    shGroup.rotation.y = smp.heading;
    group.add(shGroup);
  }

  // Traffic Lights + Zebra Crosswalks
  const trafficMeshes: {
    phaseOffset: number;
    red: THREE.Mesh;
    amber: THREE.Mesh;
    green: THREE.Mesh;
  }[] = [];

  for (const tl of route.trafficLights) {
    for (let sx = -3.6; sx <= 3.6; sx += 0.9) {
      const cw = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 2.6), dashMat);
      cw.rotation.x = -Math.PI / 2;
      cw.rotation.z = -tl.heading + Math.PI;
      cw.position.set(tl.x + tl.rx * sx, 0.03, tl.z + tl.rz * sx);
      group.add(cw);
    }

    const postX = tl.x + tl.rx * (halfR + 0.6);
    const postZ = tl.z + tl.rz * (halfR + 0.6);
    const tlGroup = new THREE.Group();
    tlGroup.position.set(postX, 0, postZ);
    tlGroup.rotation.y = tl.heading;

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 4.6, 8), poleMat);
    post.position.y = 2.3;
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.45, 0.45), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
    box.position.y = 4.15;

    const red = new THREE.Mesh(new THREE.SphereGeometry(0.14), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
    red.position.set(0, 4.55, -0.23);
    const amber = new THREE.Mesh(new THREE.SphereGeometry(0.14), new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
    amber.position.set(0, 4.15, -0.23);
    const green = new THREE.Mesh(new THREE.SphereGeometry(0.14), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
    green.position.set(0, 3.75, -0.23);

    tlGroup.add(post, box, red, amber, green);
    group.add(tlGroup);
    trafficMeshes.push({ phaseOffset: tl.phaseOffset, red, amber, green });
  }

  // Real ETAK Buildings, Landmarks, Moving Cars & Animated Pedestrians
  addRealTallinnBuildings(group, buildings, timeOfDay);
  addTallinnLandmarks(group, weather);
  const actors = addTrafficAndPedestrians(group, route, weather);

  // Weather Particles
  let weatherPoints: THREE.Points | null = null;
  if (weather !== 'dry') {
    const count = 950;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 50;
      pos[i * 3 + 1] = Math.random() * 20;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 50;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    weatherPoints = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: weather === 'rain' ? 0x93c5fd : 0xf8fafc,
        size: weather === 'rain' ? 0.14 : 0.22,
        transparent: true,
        opacity: 0.75,
      })
    );
    group.add(weatherPoints);
  }

  scene.add(group);

  const update = (t: number, dt: number, playerX: number, playerZ: number, playerS: number, doorsOpen: boolean) => {
    for (const tm of trafficMeshes) {
      const cycle = (t + tm.phaseOffset) % 16;
      const isGreen = cycle < 8.5;
      const isAmber = cycle >= 8.5 && cycle < 10.5;
      const isRed = cycle >= 10.5;
      (tm.green.material as THREE.MeshBasicMaterial).color.setHex(isGreen ? 0x22c55e : 0x14532d);
      (tm.amber.material as THREE.MeshBasicMaterial).color.setHex(isAmber ? 0xf59e0b : 0x451a03);
      (tm.red.material as THREE.MeshBasicMaterial).color.setHex(isRed ? 0xef4444 : 0x450a0a);
    }

    actors.update(t, dt, playerS, doorsOpen);

    if (weatherPoints) {
      weatherPoints.position.set(playerX, 0, playerZ);
      const attr = weatherPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const fallSpeed = weather === 'rain' ? 18 : 4.5;
      for (let i = 0; i < attr.count; i++) {
        let y = attr.getY(i) - fallSpeed * dt;
        if (y < 0) y = 20;
        attr.setY(i, y);
      }
      attr.needsUpdate = true;
    }
  };

  return { group, update };
}
