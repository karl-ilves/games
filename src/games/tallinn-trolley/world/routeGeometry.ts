import {
  CityData,
  LineId,
  RoutePath,
  RouteSample,
  RouteSection,
  StopOnRoute,
  TrafficLightOnRoute,
} from '../types';

let cachedCityData: CityData | null = null;

export async function loadTallinnCityData(): Promise<CityData> {
  if (cachedCityData) return cachedCityData;
  const res = await fetch('/tallinn_city.json');
  if (!res.ok) throw new Error('Failed to load Tallinn map data');
  cachedCityData = (await res.json()) as CityData;
  return cachedCityData;
}

export function getCachedCityData(): CityData | null {
  return cachedCityData;
}

function resamplePolyline(rawPts: [number, number][], stepM = 12): RouteSample[] {
  if (rawPts.length < 2) return [];
  // Compute dense interpolated points every stepM
  const dense: [number, number][] = [rawPts[0]];
  for (let i = 0; i < rawPts.length - 1; i++) {
    const [x1, z1] = rawPts[i];
    const [x2, z2] = rawPts[i + 1];
    const segLen = Math.hypot(x2 - x1, z2 - z1);
    if (segLen < 0.5) continue;
    const count = Math.max(1, Math.round(segLen / stepM));
    for (let k = 1; k <= count; k++) {
      const t = k / count;
      dense.push([x1 + (x2 - x1) * t, z1 + (z2 - z1) * t]);
    }
  }

  // Apply gentle Laplacian smoothing for natural corners while preserving street alignment
  const smoothed: [number, number][] = dense.map((p) => [p[0], p[1]]);
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 1; i < smoothed.length - 1; i++) {
      smoothed[i][0] = smoothed[i][0] * 0.6 + (smoothed[i - 1][0] + smoothed[i + 1][0]) * 0.2;
      smoothed[i][1] = smoothed[i][1] * 0.6 + (smoothed[i - 1][1] + smoothed[i + 1][1]) * 0.2;
    }
  }

  const samples: RouteSample[] = [];
  let cumS = 0;
  for (let i = 0; i < smoothed.length; i++) {
    const [x, z] = smoothed[i];
    if (i > 0) {
      cumS += Math.hypot(x - smoothed[i - 1][0], z - smoothed[i - 1][1]);
    }
    const prev = smoothed[Math.max(0, i - 1)];
    const next = smoothed[Math.min(smoothed.length - 1, i + 1)];
    const dx = next[0] - prev[0];
    const dz = next[1] - prev[1];
    const len = Math.hypot(dx, dz) || 1;
    const tx = dx / len;
    const tz = dz / len;
    // Right-hand normal in Three.js XZ (+X east, +Z south): forward (tx, tz) -> right (-tz, tx)
    const rx = -tz;
    const rz = tx;
    const heading = Math.atan2(tx, tz);
    samples.push({ x, z, tx, tz, rx, rz, heading, s: cumS });
  }
  return samples;
}

export function buildRoutePath(
  city: CityData,
  lineId: LineId,
  reversed: boolean,
  section: RouteSection
): RoutePath {
  const rawRoute = city.routes[lineId];
  let pts = rawRoute.path.slice();
  let rawStops = rawRoute.stops.slice();

  if (reversed) {
    pts = pts.reverse();
    rawStops = rawStops.reverse();
  }

  let samples = resamplePolyline(pts, 11);
  if (samples.length < 2) {
    return { samples: [], totalLength: 0, stops: [], trafficLights: [] };
  }

  // Optional route section slicing
  const midIdx = Math.floor(samples.length * 0.48);
  if (section === 'part1') {
    samples = samples.slice(0, Math.min(samples.length, midIdx + 12));
  } else if (section === 'part2') {
    samples = samples.slice(Math.max(0, midIdx - 6));
  }

  // Re-zero s after section slice
  const s0 = samples[0].s;
  samples = samples.map((sp) => ({ ...sp, s: sp.s - s0 }));
  const totalLength = samples[samples.length - 1].s;

  // Map stops onto RoutePath
  const stops: StopOnRoute[] = [];
  for (const st of rawStops) {
    let bestIdx = 0;
    let bestD2 = Infinity;
    for (let i = 0; i < samples.length; i++) {
      const dx = samples[i].x - st.x;
      const dz = samples[i].z - st.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestIdx = i;
      }
    }
    if (bestD2 < 120 * 120) {
      const smp = samples[bestIdx];
      // Avoid duplicates very close to each other
      if (stops.length === 0 || Math.abs(smp.s - stops[stops.length - 1].s) > 45) {
        stops.push({
          name: st.name,
          x: smp.x,
          z: smp.z,
          s: smp.s,
          scheduleSec: Math.round(smp.s / 7.5), // ~27 km/h average schedule speed
        });
      }
    }
  }
  stops.sort((a, b) => a.s - b.s);

  // Place traffic lights at intersections / ~every 340m along route (clear of stops)
  const trafficLights: TrafficLightOnRoute[] = [];
  for (let sPos = 220; sPos < totalLength - 120; sPos += 340) {
    const nearStop = stops.some((st) => Math.abs(st.s - sPos) < 40);
    const targetS = nearStop ? sPos - 55 : sPos;
    const smp = sampleRouteAtS(samples, targetS);
    trafficLights.push({
      s: smp.s,
      x: smp.x,
      z: smp.z,
      heading: smp.heading,
      rx: smp.rx,
      rz: smp.rz,
      phaseOffset: (trafficLights.length * 4.5) % 16,
    });
  }

  return { samples, totalLength, stops, trafficLights };
}

export function sampleRouteAtS(samples: RouteSample[], s: number): RouteSample {
  if (samples.length === 0) {
    return { x: 0, z: 0, tx: 0, tz: 1, rx: -1, rz: 0, heading: 0, s: 0 };
  }
  const clamped = Math.max(0, Math.min(samples[samples.length - 1].s, s));
  let lo = 0;
  let hi = samples.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].s <= clamped) lo = mid;
    else hi = mid;
  }
  const a = samples[lo];
  const b = samples[hi];
  const span = b.s - a.s || 1;
  const t = Math.max(0, Math.min(1, (clamped - a.s) / span));
  const tx = a.tx + (b.tx - a.tx) * t;
  const tz = a.tz + (b.tz - a.tz) * t;
  const len = Math.hypot(tx, tz) || 1;
  const ntx = tx / len;
  const ntz = tz / len;
  return {
    x: a.x + (b.x - a.x) * t,
    z: a.z + (b.z - a.z) * t,
    tx: ntx,
    tz: ntz,
    rx: -ntz,
    rz: ntx,
    heading: Math.atan2(ntx, ntz),
    s: clamped,
  };
}

export function projectOntoRoute(
  route: RoutePath,
  x: number,
  z: number,
  hintS: number
): { s: number; d: number; sample: RouteSample } {
  const samples = route.samples;
  if (samples.length === 0) {
    return { s: 0, d: 0, sample: sampleRouteAtS(samples, 0) };
  }
  // Search window around hintS first (+/- 250m) for speed and to avoid self-intersection jumps
  let bestIdx = 0;
  let bestD2 = Infinity;
  for (let i = 0; i < samples.length; i++) {
    if (Math.abs(samples[i].s - hintS) > 260) continue;
    const dx = x - samples[i].x;
    const dz = z - samples[i].z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestIdx = i;
    }
  }
  if (!isFinite(bestD2)) {
    for (let i = 0; i < samples.length; i++) {
      const dx = x - samples[i].x;
      const dz = z - samples[i].z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestIdx = i;
      }
    }
  }

  const base = samples[bestIdx];
  const dx = x - base.x;
  const dz = z - base.z;
  const along = dx * base.tx + dz * base.tz;
  const s = Math.max(0, Math.min(route.totalLength, base.s + along));
  const smp = sampleRouteAtS(samples, s);
  const rx = x - smp.x;
  const rz = z - smp.z;
  const d = rx * smp.rx + rz * smp.rz;
  return { s, d, sample: smp };
}
