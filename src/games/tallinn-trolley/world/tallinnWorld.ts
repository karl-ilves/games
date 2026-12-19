import * as THREE from 'three';
import { ROAD_WIDTH, WIRE_D } from '../catalog';
import { BuildingTuple, RoutePath, TimeOfDay, WeatherType } from '../types';
import { addRealTallinnBuildings, addTallinnLandmarks, addTrafficAndPedestrians } from './cityProps';

export interface WorldHandles {
  group: THREE.Group;
  update: (t: number, dt: number, playerX: number, playerZ: number, playerS: number, doorsOpen: boolean) => void;
  checkVehicleCrash: (px: number, pz: number, pHeading: number, trolleyLen: number) => boolean;
}

function makeAsphaltTexture(weather: WeatherType): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const wet = weather === 'rain' || weather === 'slush';
  ctx.fillStyle = wet ? '#1e293b' : '#374151';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle tire wear tracks on left & right lanes
  ctx.fillStyle = wet ? 'rgba(15, 23, 42, 0.45)' : 'rgba(17, 24, 39, 0.28)';
  ctx.fillRect(46, 0, 22, 256);
  ctx.fillRect(88, 0, 22, 256);
  ctx.fillRect(148, 0, 22, 256);
  ctx.fillRect(190, 0, 22, 256);

  // Granular asphalt noise
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect((i * 73) % 256, (i * 137) % 256, 2, 2);
  }

  // Painted crisp white outer edge markings
  ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
  ctx.fillRect(4, 0, 5, 256);
  ctx.fillRect(247, 0, 5, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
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

function buildRibbonGeometry(route: RoutePath, dMin: number, dMax: number, y: number): THREE.BufferGeometry {
  const samples = route.samples;
  const pos: number[] = [];
  const uvs: number[] = [];
  const idx: number[] = [];

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    pos.push(s.x + s.rx * dMin, y, s.z + s.rz * dMin);
    pos.push(s.x + s.rx * dMax, y, s.z + s.rz * dMax);
    uvs.push(0, s.s * 0.12, 1, s.s * 0.12);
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

  const skyColors: Record<TimeOfDay, { top: number; bot: number }> = {
    day: { top: 0x3b82f6, bot: 0xcbe7fb },
    dusk: { top: 0x312e81, bot: 0xfb923c },
    night: { top: 0x020617, bot: 0x1e293b },
  };
  const sc = skyColors[timeOfDay];
  scene.background = new THREE.Color(sc.bot);
  scene.fog = new THREE.FogExp2(sc.bot, weather === 'snow' || weather === 'slush' ? 0.0052 : 0.0022);

  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(520, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(sc.top) },
        bottomColor: { value: new THREE.Color(sc.bot) },
      },
      vertexShader: 'varying vec3 vPos; void main(){ vPos=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 topColor; uniform vec3 bottomColor; varying vec3 vPos; void main(){ float h=clamp(normalize(vPos).y,0.0,1.0); gl_FragColor=vec4(mix(bottomColor,topColor,pow(h,0.55)),1.0); }',
    })
  );
  group.add(skyDome);

  const hemiSky = timeOfDay === 'day' ? 0xdbeafe : timeOfDay === 'dusk' ? 0xfdba74 : 0x1e293b;
  const hemiGround = weather === 'snow' ? 0xe2e8f0 : 0x334155;
  group.add(new THREE.HemisphereLight(hemiSky, hemiGround, timeOfDay === 'night' ? 0.42 : 0.95));

  const sunIntensity = timeOfDay === 'day' ? 1.25 : timeOfDay === 'dusk' ? 0.85 : 0.22;
  const sun = new THREE.DirectionalLight(timeOfDay === 'dusk' ? 0xfdba74 : 0xfffbeb, sunIntensity);
  sun.position.set(140, 200, 100);
  sun.castShadow = true;
  group.add(sun);

  const groundColor = weather === 'snow' ? 0xe2e8f0 : weather === 'slush' ? 0x94a3b8 : 0x3f4f3c;
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(18000, 18000),
    new THREE.MeshStandardMaterial({ color: groundColor, roughness: 0.95 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(-1400, -0.08, 1200);
  ground.receiveShadow = true;
  group.add(ground);

  const halfR = ROAD_WIDTH / 2;
  const wet = weather === 'rain' || weather === 'slush';
  const roadMat = new THREE.MeshPhysicalMaterial({
    map: makeAsphaltTexture(weather),
    roughness: wet ? 0.14 : 0.78,
    metalness: wet ? 0.15 : 0.02,
    clearcoat: wet ? 0.75 : 0,
    side: THREE.DoubleSide,
  });
  const roadMesh = new THREE.Mesh(buildRibbonGeometry(route, -halfR, halfR, 0.01), roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85, side: THREE.DoubleSide });
  group.add(new THREE.Mesh(buildRibbonGeometry(route, halfR, halfR + 3.2, 0.14), sidewalkMat));
  group.add(new THREE.Mesh(buildRibbonGeometry(route, -halfR - 3.2, -halfR, 0.14), sidewalkMat));

  const dashMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const wireMat = new THREE.LineBasicMaterial({ color: 0x0f172a });
  const samples = route.samples;

  for (const offset of [WIRE_D - 0.35, WIRE_D + 0.35]) {
    const pts = samples.map((s) => new THREE.Vector3(s.x + s.rx * offset, 5.45, s.z + s.rz * offset));
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat));
  }

  for (let i = 0; i < samples.length; i += 2) {
    const s = samples[i];
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 4.8), dashMat);
    dash.rotation.x = -Math.PI / 2;
    dash.rotation.z = -s.heading + Math.PI;
    dash.position.set(s.x, 0.025, s.z);
    group.add(dash);
  }

  // Round streetlamp poles + layered organic round foliage trees
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.55, roughness: 0.35 });
  const lampMat = new THREE.MeshBasicMaterial({ color: timeOfDay === 'day' ? 0xf1f5f9 : 0xfef08a });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: weather === 'snow' ? 0xe2e8f0 : 0x2d6a4f, roughness: 0.85 });

  for (let i = 0; i < samples.length; i += 4) {
    const s = samples[i];
    const poleX = s.x + s.rx * (halfR + 0.85);
    const poleZ = s.z + s.rz * (halfR + 0.85);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 6.4, 10), poleMat);
    pole.position.set(poleX, 3.2, poleZ);
    group.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.08, 0.08), poleMat);
    arm.rotation.y = s.heading - Math.PI / 2;
    arm.position.set(s.x + s.rx * (WIRE_D + 1.6), 5.5, s.z + s.rz * (WIRE_D + 1.6));
    group.add(arm);

    const lampHead = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), lampMat);
    lampHead.scale.set(1.4, 0.6, 1.0);
    lampHead.position.set(s.x + s.rx * (halfR - 0.5), 6.2, s.z + s.rz * (halfR - 0.5));
    group.add(lampHead);

    if (i % 8 === 0) {
      for (const side of [-1, 1]) {
        const tree = new THREE.Group();
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 2.3, 8), trunkMat);
        trunk.position.y = 1.15;
        const c1 = new THREE.Mesh(new THREE.SphereGeometry(1.45, 12, 10), leafMat);
        c1.position.set(0, 3.1, 0);
        const c2 = new THREE.Mesh(new THREE.SphereGeometry(1.1, 10, 8), leafMat);
        c2.position.set(0.65, 3.6, 0.35);
        const c3 = new THREE.Mesh(new THREE.SphereGeometry(1.05, 10, 8), leafMat);
        c3.position.set(-0.55, 3.5, -0.4);
        tree.add(trunk, c1, c2, c3);
        tree.position.set(s.x + s.rx * side * (halfR + 4.4), 0, s.z + s.rz * side * (halfR + 4.4));
        group.add(tree);
      }
    }
  }

  // Real Bus Stops & Shelters with platforms, yellow tactile edges, benches, and sign poles
  const shelterFrameMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.55 });
  const shelterGlassMat = new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.38, roughness: 0.1 });
  const benchMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.7 });
  const tactileMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.65 });
  const platMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 });

  for (let i = 0; i < route.stops.length; i++) {
    const st = route.stops[i];
    const smpIdx = Math.min(samples.length - 1, Math.max(0, Math.round(st.s / 11)));
    const smp = samples[smpIdx];
    const shGroup = new THREE.Group();

    const platform = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.16, 14.0), platMat);
    platform.position.set(0.1, 0.08, 0);
    const tactile = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.17, 14.0), tactileMat);
    tactile.position.set(1.48, 0.085, 0);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 5.4), shelterFrameMat);
    roof.position.set(-0.2, 2.58, 0);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.4, 5.2), shelterGlassMat);
    back.position.set(-1.05, 1.3, 0);
    for (const pz of [-2.4, 2.4]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.5, 8), shelterFrameMat);
      post.position.set(-1.05, 1.3, pz);
      shGroup.add(post);
    }
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.1, 3.2), benchMat);
    bench.position.set(-0.7, 0.56, 0);

    const totemPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.4, 8), poleMat);
    totemPole.position.set(0.9, 1.7, 4.5);
    const signBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 0.6),
      new THREE.MeshBasicMaterial({ map: makeStopSignTexture(st.name), side: THREE.DoubleSide })
    );
    signBoard.rotation.y = Math.PI;
    signBoard.position.set(0.9, 3.2, 4.5);

    shGroup.add(platform, tactile, roof, back, bench, totemPole, signBoard);
    shGroup.position.set(smp.x + smp.rx * (halfR + 1.5), 0.06, smp.z + smp.rz * (halfR + 1.5));
    shGroup.rotation.y = smp.heading;
    group.add(shGroup);
  }

  // 3-Aspect Traffic Lights + Crosswalks
  const trafficMeshes: { phaseOffset: number; red: THREE.Mesh; amber: THREE.Mesh; green: THREE.Mesh }[] = [];
  for (const tl of route.trafficLights) {
    const cross = new THREE.Mesh(new THREE.PlaneGeometry(76, 8.6), roadMat);
    cross.rotation.x = -Math.PI / 2;
    cross.rotation.z = -tl.heading + Math.PI;
    cross.position.set(tl.x + Math.sin(tl.heading) * 6.5, 0.005, tl.z + Math.cos(tl.heading) * 6.5);
    group.add(cross);

    for (let sx = -3.6; sx <= 3.6; sx += 0.9) {
      const cw = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 2.6), dashMat);
      cw.rotation.x = -Math.PI / 2;
      cw.rotation.z = -tl.heading + Math.PI;
      cw.position.set(tl.x + tl.rx * sx, 0.03, tl.z + tl.rz * sx);
      group.add(cw);
    }

    const tlGroup = new THREE.Group();
    tlGroup.position.set(tl.x + tl.rx * (halfR + 0.6), 0, tl.z + tl.rz * (halfR + 0.6));
    tlGroup.rotation.y = tl.heading;

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 4.6, 10), poleMat);
    post.position.y = 2.3;
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.45, 0.45), shelterFrameMat);
    box.position.y = 4.15;

    const red = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
    red.position.set(0, 4.55, -0.23);
    const amber = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
    amber.position.set(0, 4.15, -0.23);
    const green = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
    green.position.set(0, 3.75, -0.23);

    tlGroup.add(post, box, red, amber, green);
    group.add(tlGroup);
    trafficMeshes.push({ phaseOffset: tl.phaseOffset, red, amber, green });
  }

  addRealTallinnBuildings(group, buildings, route, timeOfDay);
  addTallinnLandmarks(group, weather);
  const actors = addTrafficAndPedestrians(group, route, weather);

  let weatherPoints: THREE.Points | null = null;
  if (weather !== 'dry') {
    const count = 1000;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 52;
      pos[i * 3 + 1] = Math.random() * 20;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 52;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    weatherPoints = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: weather === 'rain' ? 0x93c5fd : 0xf8fafc,
        size: weather === 'rain' ? 0.14 : 0.22,
        transparent: true,
        opacity: 0.78,
      })
    );
    group.add(weatherPoints);
  }

  scene.add(group);

  const update = (t: number, dt: number, playerX: number, playerZ: number, playerS: number, doorsOpen: boolean) => {
    skyDome.position.set(playerX, 0, playerZ);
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

  return { group, update, checkVehicleCrash: actors.checkVehicleCrash };
}
