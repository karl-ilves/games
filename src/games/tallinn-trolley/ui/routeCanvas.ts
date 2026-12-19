import { getRoadCenterX } from '../catalog';
import { getActiveStops } from '../state/trolleyState';
import { TrolleyState } from '../types';

export function drawRoutePlan(canvas: HTMLCanvasElement | null, state: TrolleyState): void {
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  if (rect.width < 10 || rect.height < 10) return;

  canvas.width = rect.width * Math.min(window.devicePixelRatio, 2);
  canvas.height = rect.height * Math.min(window.devicePixelRatio, 2);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const stops = getActiveStops(state);
  const maxZ = stops[stops.length - 1]?.z || 1000;
  const padY = h * 0.1;
  const drawH = h - padY * 2;
  const midX = w * 0.36;

  // Draw curved Tallinn avenue route line
  ctx.strokeStyle = '#1b7fce';
  ctx.lineWidth = 6 * (w / 500);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i <= 40; i++) {
    const z = (i / 40) * maxZ;
    const x = midX + getRoadCenterX(z) * (w * 0.018);
    const y = h - padY - (z / maxZ) * drawH;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Draw stops and names
  ctx.font = `bold ${Math.max(12, Math.round(w * 0.028))}px Inter, sans-serif`;
  ctx.textBaseline = 'middle';
  stops.forEach((s, idx) => {
    const x = midX + getRoadCenterX(s.z) * (w * 0.018);
    const y = h - padY - (s.z / maxZ) * drawH;

    ctx.fillStyle = idx === 0 || idx === stops.length - 1 ? '#ffb13d' : '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, idx === 0 || idx === stops.length - 1 ? 8 : 5.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(s.name, x + 16, y);
  });
}
