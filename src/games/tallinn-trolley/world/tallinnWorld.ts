import * as THREE from 'three';
import { getRoadCenterX, getRoadHeading, getWireCenterX, ROAD_WIDTH, TRAFFIC_LIGHTS } from '../catalog';
import { StopDef, TimeOfDay, WeatherType } from '../types';

export interface WorldHandles {
  group: THREE.Group;
  trafficMeshes: { z: number; phaseOffset: number; red: THREE.Mesh; amber: THREE.Mesh; green: THREE.Mesh }[];
  weatherPoints: THREE.Points | null;
  update: (t: number, dt: number, playerZ: number) => void;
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
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, 128, 32);
  return new THREE.CanvasTexture(c);
}

export function buildTallinnWorld(
  scene: THREE.Scene,
  stops: StopDef[],
  timeOfDay: TimeOfDay,
  weather: WeatherType
): WorldHandles {
  const group = new THREE.Group();
  const maxZ = stops[stops.length - 1].z + 140;

  const skyColors: Record<TimeOfDay, number> = {
    day: 0x87c5e8,
    dusk: 0xe0824f,
    night: 0x0b1524,
  };
  const skyCol = skyColors[timeOfDay];
  scene.background = new THREE.Color(skyCol);
  scene.fog = new THREE.FogExp2(skyCol, weather === 'snow' || weather === 'slush' ? 0.0085 : 0.0042);

  const ambIntensity = timeOfDay === 'day' ? 0.9 : timeOfDay === 'dusk' ? 0.58 : 0.28;
  const sunIntensity = timeOfDay === 'day' ? 1.15 : timeOfDay === 'dusk' ? 0.72 : 0.18;
  group.add(new THREE.AmbientLight(0xffffff, ambIntensity));
  const sun = new THREE.DirectionalLight(timeOfDay === 'dusk' ? 0xfdba74 : 0xffffff, sunIntensity);
  sun.position.set(35, 55, 25);
  group.add(sun);

  // Terrain
  const groundColor = weather === 'snow' ? 0xe2e8f0 : weather === 'slush' ? 0x94a3b8 : 0x3b4938;
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(240, maxZ + 240),
    new THREE.MeshStandardMaterial({ color: groundColor, roughness: 0.95 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.06, maxZ / 2 - 40);
  group.add(ground);

  // Curved segmented asphalt road + curbs + center line + overhead wires
  const roadMat = new THREE.MeshStandardMaterial({
    color: weather === 'rain' || weather === 'slush' ? 0x1e293b : 0x334155,
    roughness: weather === 'rain' || weather === 'slush' ? 0.22 : 0.82,
    metalness: weather === 'rain' ? 0.2 : 0.02,
  });
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.8 });
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const wireMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });

  const segLen = 10;
  for (let z = -30; z < maxZ; z += segLen) {
    const midZ = z + segLen / 2;
    const cx = getRoadCenterX(midZ);
    const hdg = getRoadHeading(midZ);

    const seg = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH, segLen + 0.6), roadMat);
    seg.rotation.x = -Math.PI / 2;
    seg.rotation.z = -hdg;
    seg.position.set(cx, 0, midZ);
    group.add(seg);

    // Curbs & Sidewalks
    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.16, segLen + 0.5), curbMat);
      curb.rotation.y = hdg;
      curb.position.set(cx + side * (ROAD_WIDTH / 2 + 1.4), 0.08, midZ);
      group.add(curb);
    }

    // Dashed centerline
    if (Math.floor(z / segLen) % 2 === 0) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 5.0), dashMat);
      dash.rotation.x = -Math.PI / 2;
      dash.rotation.z = -hdg;
      dash.position.set(cx, 0.02, midZ);
      group.add(dash);
    }

    // Twin overhead contact wires (right lane)
    const wx = getWireCenterX(midZ);
    for (const offset of [-0.35, 0.35]) {
      const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, segLen + 0.6, 5), wireMat);
      wire.rotation.x = Math.PI / 2;
      wire.rotation.z = -hdg;
      wire.position.set(wx + offset, 5.45, midZ);
      group.add(wire);
    }
  }

  // Street poles, Mustamae apartment buildings & trees
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.45 });
  const bldgColors = [0x64748b, 0x7c8694, 0x8a817c, 0x4a5568, 0x9ca3af];
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: weather === 'snow' ? 0xdbeafe : 0x2d6a4f, roughness: 0.85 });

  for (let z = 0; z < maxZ; z += 36) {
    const cx = getRoadCenterX(z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 6.2, 8), poleMat);
    pole.position.set(cx + ROAD_WIDTH / 2 + 1.0, 3.1, z);
    group.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.08, 0.08), poleMat);
    arm.position.set(cx + ROAD_WIDTH / 2 - 0.9, 5.5, z);
    group.add(arm);

    for (const side of [-1, 1]) {
      // Buildings
      const h = 11 + ((z * 7 + (side > 0 ? 5 : 2)) % 15);
      const b = new THREE.Mesh(
        new THREE.BoxGeometry(11, h, 24),
        new THREE.MeshStandardMaterial({ color: bldgColors[(z + (side > 0 ? 1 : 2)) % bldgColors.length], roughness: 0.85 })
      );
      b.position.set(cx + side * (ROAD_WIDTH / 2 + 13), h / 2, z + 10);
      group.add(b);

      // Roadside trees
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 2.2, 6), trunkMat);
      trunk.position.y = 1.1;
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(1.5), leafMat);
      crown.position.y = 3.2;
      tree.add(trunk, crown);
      tree.position.set(cx + side * (ROAD_WIDTH / 2 + 3.4), 0, z + 18);
      group.add(tree);
    }
  }

  // Bus Stop Shelters & Name Boards
  const shelterFrameMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.5 });
  const shelterGlassMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 });
  for (const stop of stops) {
    const cx = getRoadCenterX(stop.z);
    const hdg = getRoadHeading(stop.z);
    const shGroup = new THREE.Group();

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.14, 5.2), shelterFrameMat);
    roof.position.set(0, 2.55, 0);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.4, 5.0), shelterGlassMat);
    back.position.set(0.8, 1.25, 0);
    const signBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 0.55),
      new THREE.MeshBasicMaterial({ map: makeStopSignTexture(stop.name), side: THREE.DoubleSide })
    );
    signBoard.rotation.y = Math.PI;
    signBoard.position.set(-0.6, 2.95, 2.4);

    shGroup.add(roof, back, signBoard);
    shGroup.position.set(cx + ROAD_WIDTH / 2 + 1.5, 0, stop.z);
    shGroup.rotation.y = hdg;
    group.add(shGroup);
  }

  // 3-Aspect Traffic Lights + Crosswalks
  const trafficMeshes: WorldHandles['trafficMeshes'] = [];
  for (const tl of TRAFFIC_LIGHTS) {
    if (tl.z > maxZ - 40) continue;
    const cx = getRoadCenterX(tl.z);
    const hdg = getRoadHeading(tl.z);

    // Crosswalk stripes
    for (let sx = -3.8; sx <= 3.8; sx += 0.9) {
      const cw = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 2.6), dashMat);
      cw.rotation.x = -Math.PI / 2;
      cw.rotation.z = -hdg;
      cw.position.set(cx + sx, 0.025, tl.z - 2.5);
      group.add(cw);
    }

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 4.6, 8), poleMat);
    post.position.set(cx + ROAD_WIDTH / 2 + 0.6, 2.3, tl.z);
    group.add(post);

    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 1.45, 0.45),
      new THREE.MeshStandardMaterial({ color: 0x0f172a })
    );
    box.position.set(cx + ROAD_WIDTH / 2 + 0.6, 4.15, tl.z);
    group.add(box);

    const red = new THREE.Mesh(new THREE.SphereGeometry(0.14), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
    red.position.set(cx + ROAD_WIDTH / 2 + 0.6, 4.55, tl.z - 0.23);
    const amber = new THREE.Mesh(new THREE.SphereGeometry(0.14), new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
    amber.position.set(cx + ROAD_WIDTH / 2 + 0.6, 4.15, tl.z - 0.23);
    const green = new THREE.Mesh(new THREE.SphereGeometry(0.14), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
    green.position.set(cx + ROAD_WIDTH / 2 + 0.6, 3.75, tl.z - 0.23);
    group.add(red, amber, green);

    trafficMeshes.push({ z: tl.z, phaseOffset: tl.phaseOffset, red, amber, green });
  }

  // Oncoming AI Cars in opposite lane
  const aiCars: { mesh: THREE.Mesh; z: number; speed: number }[] = [];
  const carColors = [0xdc2626, 0x2563eb, 0xeab308, 0x94a3b8, 0x16a34a];
  for (let i = 0; i < 8; i++) {
    const car = new THREE.Mesh(
      new THREE.BoxGeometry(1.85, 1.35, 4.1),
      new THREE.MeshStandardMaterial({ color: carColors[i % carColors.length], roughness: 0.4 })
    );
    const startZ = (i + 1) * (maxZ / 9);
    car.position.set(getRoadCenterX(startZ) - 2.2, 0.72, startZ);
    group.add(car);
    aiCars.push({ mesh: car, z: startZ, speed: 9 + (i % 4) * 1.5 });
  }

  // Weather Particles
  let weatherPoints: THREE.Points | null = null;
  if (weather !== 'dry') {
    const count = 950;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 44;
      pos[i * 3 + 1] = Math.random() * 18;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 60;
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

  const update = (t: number, dt: number, playerZ: number) => {
    for (const tm of trafficMeshes) {
      const cycle = (t + tm.phaseOffset) % 16;
      const isGreen = cycle < 8.5;
      const isAmber = cycle >= 8.5 && cycle < 10.5;
      const isRed = cycle >= 10.5;
      (tm.green.material as THREE.MeshBasicMaterial).color.setHex(isGreen ? 0x22c55e : 0x14532d);
      (tm.amber.material as THREE.MeshBasicMaterial).color.setHex(isAmber ? 0xf59e0b : 0x451a03);
      (tm.red.material as THREE.MeshBasicMaterial).color.setHex(isRed ? 0xef4444 : 0x450a0a);
    }

    for (const c of aiCars) {
      c.z -= c.speed * dt;
      if (c.z < -30) c.z = maxZ - 20;
      c.mesh.position.set(getRoadCenterX(c.z) - 2.2, 0.72, c.z);
      c.mesh.rotation.y = getRoadHeading(c.z);
    }

    if (weatherPoints) {
      weatherPoints.position.set(getRoadCenterX(playerZ), 0, playerZ);
      const attr = weatherPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const fallSpeed = weather === 'rain' ? 18 : 4.5;
      for (let i = 0; i < attr.count; i++) {
        let y = attr.getY(i) - fallSpeed * dt;
        if (y < 0) y = 18;
        attr.setY(i, y);
      }
      attr.needsUpdate = true;
    }
  };

  return { group, trafficMeshes, weatherPoints, update };
}
