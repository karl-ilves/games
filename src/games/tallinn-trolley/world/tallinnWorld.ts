import * as THREE from 'three';
import { ROAD_WIDTH, TRAFFIC_LIGHTS } from '../catalog';
import { StopDef, TimeOfDay, WeatherType } from '../types';

export interface WorldHandles {
  group: THREE.Group;
  trafficMeshes: { z: number; phaseOffset: number; red: THREE.Mesh; green: THREE.Mesh }[];
  weatherPoints: THREE.Points | null;
  update: (t: number, dt: number, playerZ: number) => void;
}

export function buildTallinnWorld(
  scene: THREE.Scene,
  stops: StopDef[],
  timeOfDay: TimeOfDay,
  weather: WeatherType
): WorldHandles {
  const group = new THREE.Group();
  const maxZ = stops[stops.length - 1].z + 120;

  // Sky & Fog
  const skyColors: Record<TimeOfDay, number> = {
    day: 0x7dd3fc,
    dusk: 0xfb923c,
    night: 0x0f172a,
  };
  const skyCol = skyColors[timeOfDay];
  scene.background = new THREE.Color(skyCol);
  scene.fog = new THREE.FogExp2(skyCol, weather === 'snow' || weather === 'slush' ? 0.008 : 0.0045);

  // Lights
  const ambIntensity = timeOfDay === 'day' ? 0.85 : timeOfDay === 'dusk' ? 0.55 : 0.25;
  const sunIntensity = timeOfDay === 'day' ? 1.1 : timeOfDay === 'dusk' ? 0.7 : 0.15;
  group.add(new THREE.AmbientLight(0xffffff, ambIntensity));
  const sun = new THREE.DirectionalLight(timeOfDay === 'dusk' ? 0xfdba74 : 0xffffff, sunIntensity);
  sun.position.set(30, 50, 20);
  group.add(sun);

  // Ground & Road
  const groundColor = weather === 'snow' ? 0xe2e8f0 : 0x334155;
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(160, maxZ + 200),
    new THREE.MeshStandardMaterial({ color: groundColor, roughness: 0.95 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.05, maxZ / 2 - 40);
  group.add(ground);

  const roadColor = weather === 'rain' || weather === 'slush' ? 0x1e293b : 0x334155;
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(ROAD_WIDTH, maxZ + 120),
    new THREE.MeshStandardMaterial({ color: roadColor, roughness: weather === 'rain' ? 0.25 : 0.8 })
  );
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0, maxZ / 2 - 20);
  group.add(road);

  // Center dashed line & curbs
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  for (let z = -20; z < maxZ; z += 12) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 5), lineMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(0, 0.02, z);
    group.add(dash);
  }
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.8 });
  for (const cx of [-ROAD_WIDTH / 2 - 0.3, ROAD_WIDTH / 2 + 0.3]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.18, maxZ + 120), curbMat);
    curb.position.set(cx, 0.09, maxZ / 2 - 20);
    group.add(curb);
  }

  // Overhead catenary wires (right lane)
  const wireMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  for (const wx of [1.65, 2.35]) {
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, maxZ + 120, 6), wireMat);
    wire.rotation.x = Math.PI / 2;
    wire.position.set(wx, 5.4, maxZ / 2 - 20);
    group.add(wire);
  }

  // Street poles + buildings
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.5 });
  const bldgColors = [0x64748b, 0x94a3b8, 0x78716c, 0x475569, 0x57534e];
  for (let z = 0; z < maxZ; z += 35) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 6.2, 8), poleMat);
    pole.position.set(ROAD_WIDTH / 2 + 1.0, 3.1, z);
    group.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.08, 0.08), poleMat);
    arm.position.set(ROAD_WIDTH / 2 - 0.7, 5.5, z);
    group.add(arm);

    // Buildings on both sides
    for (const side of [-1, 1]) {
      const h = 10 + ((z * 7 + (side > 0 ? 3 : 1)) % 14);
      const b = new THREE.Mesh(
        new THREE.BoxGeometry(10, h, 22),
        new THREE.MeshStandardMaterial({ color: bldgColors[(z + (side > 0 ? 1 : 2)) % bldgColors.length], roughness: 0.85 })
      );
      b.position.set(side * (ROAD_WIDTH / 2 + 10), h / 2, z + 10);
      group.add(b);
    }
  }

  // Bus Stop Shelters
  const shelterMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.3 });
  const signMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  for (const stop of stops) {
    const shelter = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.5, 5.0), shelterMat);
    shelter.position.set(ROAD_WIDTH / 2 + 1.8, 1.25, stop.z);
    group.add(shelter);

    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.1), signMat);
    sign.position.set(ROAD_WIDTH / 2 + 0.8, 2.8, stop.z + 3.0);
    group.add(sign);
  }

  // Traffic Lights
  const trafficMeshes: WorldHandles['trafficMeshes'] = [];
  for (const tl of TRAFFIC_LIGHTS) {
    if (tl.z > maxZ - 30) continue;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 4.5, 8), poleMat);
    post.position.set(ROAD_WIDTH / 2 + 0.6, 2.25, tl.z);
    group.add(post);

    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 1.1, 0.45),
      new THREE.MeshStandardMaterial({ color: 0x0f172a })
    );
    box.position.set(ROAD_WIDTH / 2 + 0.6, 4.1, tl.z);
    group.add(box);

    const red = new THREE.Mesh(new THREE.SphereGeometry(0.15), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
    red.position.set(ROAD_WIDTH / 2 + 0.6, 4.35, tl.z - 0.22);
    group.add(red);

    const green = new THREE.Mesh(new THREE.SphereGeometry(0.15), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
    green.position.set(ROAD_WIDTH / 2 + 0.6, 3.85, tl.z - 0.22);
    group.add(green);

    trafficMeshes.push({ z: tl.z, phaseOffset: tl.phaseOffset, red, green });
  }

  // Weather Particles (Rain / Snow / Slush)
  let weatherPoints: THREE.Points | null = null;
  if (weather !== 'dry') {
    const count = 900;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 40;
      pos[i * 3 + 1] = Math.random() * 18;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 60;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: weather === 'rain' ? 0x93c5fd : 0xf8fafc,
      size: weather === 'rain' ? 0.14 : 0.22,
      transparent: true,
      opacity: 0.75,
    });
    weatherPoints = new THREE.Points(geo, mat);
    group.add(weatherPoints);
  }

  scene.add(group);

  const update = (t: number, dt: number, playerZ: number) => {
    for (const tm of trafficMeshes) {
      const cycle = (t + tm.phaseOffset) % 16;
      const isGreen = cycle < 9;
      (tm.green.material as THREE.MeshBasicMaterial).color.setHex(isGreen ? 0x22c55e : 0x14532d);
      (tm.red.material as THREE.MeshBasicMaterial).color.setHex(isGreen ? 0x450a0a : 0xef4444);
    }
    if (weatherPoints) {
      weatherPoints.position.z = playerZ;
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
