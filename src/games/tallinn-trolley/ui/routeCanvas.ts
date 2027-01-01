import { CityData, RoutePath } from '../types';

export function drawRoutePlan(
  canvas: HTMLCanvasElement | null,
  city: CityData | null,
  route: RoutePath | null
): void {
  if (!canvas || !city || !route || route.samples.length < 2) return;
  const rect = canvas.getBoundingClientRect();
  if (rect.width < 10 || rect.height < 10) return;

  const dpr = Math.min(window.devicePixelRatio, 2);
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Compute bounding box of the selected route
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const s of route.samples) {
    if (s.x < minX) minX = s.x;
    if (s.x > maxX) maxX = s.x;
    if (s.z < minZ) minZ = s.z;
    if (s.z > maxZ) maxZ = s.z;
  }
  const pad = 280;
  minX -= pad; maxX += pad; minZ -= pad; maxZ += pad;
  const scale = Math.min((w * 0.86) / (maxX - minX), (h * 0.86) / (maxZ - minZ));
  const ox = w * 0.5 - ((minX + maxX) * 0.5) * scale;
  const oz = h * 0.5 - ((minZ + maxZ) * 0.5) * scale;
  const toPx = (x: number, z: number): [number, number] => [ox + x * scale, oz + z * scale];

  // Draw real Tallinn buildings lightly as urban context
  ctx.fillStyle = 'rgba(148, 163, 184, 0.16)';
  for (let i = 0; i < city.buildings.length; i += 2) {
    const [bx, bz, bw, bd] = city.buildings[i];
    if (bx < minX || bx > maxX || bz < minZ || bz > maxZ) continue;
    const [px, py] = toPx(bx, bz);
    const pw = Math.max(1.5, bw * scale);
    const ph = Math.max(1.5, bd * scale);
    ctx.fillRect(px - pw / 2, py - ph / 2, pw, ph);
  }

  // Faint outline of other trolley lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 2 * dpr;
  for (const r of Object.values(city.routes)) {
    ctx.beginPath();
    r.path.forEach(([x, z], idx) => {
      const [px, py] = toPx(x, z);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
  }

  // Selected route in crisp Tallinn Blue
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 4.5 * dpr;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  route.samples.forEach((s, idx) => {
    const [px, py] = toPx(s.x, s.z);
    if (idx === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();

  // Draw Stops & Names (spaced to prevent label overlap)
  ctx.font = `600 ${Math.max(11, Math.round(11.5 * dpr))}px Inter, sans-serif`;
  ctx.textBaseline = 'middle';
  let lastLabelY = -999;
  route.stops.forEach((s, idx) => {
    const [px, py] = toPx(s.x, s.z);
    const isEnd = idx === 0 || idx === route.stops.length - 1;
    ctx.fillStyle = idx === 0 ? '#3fd68c' : isEnd ? '#ffb13d' : '#ffffff';
    ctx.beginPath();
    ctx.arc(px, py, (isEnd ? 6.5 : 3.8) * dpr, 0, Math.PI * 2);
    ctx.fill();

    if (isEnd || Math.abs(py - lastLabelY) > 20 * dpr) {
      lastLabelY = py;
      ctx.fillStyle = isEnd ? '#fde68a' : '#e2e8f0';
      ctx.fillText(s.name, px + 9 * dpr, py);
    }
  });
}
