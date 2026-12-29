import * as THREE from 'three';

function makeCanvasTex(draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, repeat = 1): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  draw(ctx, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface RealisticTextures {
  grass: THREE.CanvasTexture;
  dirt: THREE.CanvasTexture;
  stone: THREE.CanvasTexture;
  bark: THREE.CanvasTexture;
  plank: THREE.CanvasTexture;
  shingle: THREE.CanvasTexture;
  concrete: THREE.CanvasTexture;
  leaves: THREE.CanvasTexture;
}

export function createRealisticTextures(): RealisticTextures {
  const noiseDots = (ctx: CanvasRenderingContext2D, count: number, colors: string[], maxR = 3) => {
    for (let i = 0; i < count; i++) {
      ctx.fillStyle = colors[i % colors.length];
      ctx.beginPath();
      ctx.arc(Math.random() * 128, Math.random() * 128, 0.8 + Math.random() * maxR, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  const grass = makeCanvasTex((ctx) => {
    ctx.fillStyle = '#3b7a3e';
    ctx.fillRect(0, 0, 128, 128);
    noiseDots(ctx, 320, ['#4d9149', '#2e6331', '#5ca355', '#346e38'], 2.4);
  });

  const dirt = makeCanvasTex((ctx) => {
    ctx.fillStyle = '#5c3c24';
    ctx.fillRect(0, 0, 128, 128);
    noiseDots(ctx, 280, ['#4a2e1a', '#6e492d', '#7a5436', '#3d2514'], 2.6);
  });

  const stone = makeCanvasTex((ctx) => {
    ctx.fillStyle = '#57606f';
    ctx.fillRect(0, 0, 128, 128);
    noiseDots(ctx, 340, ['#48505e', '#6c7687', '#7b8596', '#3c434f'], 3.2);
  });

  const bark = makeCanvasTex((ctx) => {
    ctx.fillStyle = '#4a301d';
    ctx.fillRect(0, 0, 128, 128);
    for (let x = 0; x < 128; x += 6) {
      ctx.fillStyle = x % 12 === 0 ? '#3a2415' : '#5b3c25';
      ctx.fillRect(x, 0, 3, 128);
    }
    noiseDots(ctx, 140, ['#2e1c0f', '#6b4930'], 2);
  });

  const plank = makeCanvasTex((ctx) => {
    ctx.fillStyle = '#a8703f';
    ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 32) {
      ctx.fillStyle = '#6e4422';
      ctx.fillRect(0, y, 128, 2);
      ctx.fillStyle = y % 64 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(0, y + 2, 128, 30);
    }
    noiseDots(ctx, 120, ['#8d592e', '#ba8250'], 1.8);
  });

  const shingle = makeCanvasTex((ctx) => {
    ctx.fillStyle = '#7c2d12';
    ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 24) {
      ctx.fillStyle = '#5c1d09';
      ctx.fillRect(0, y, 128, 2);
      for (let x = (y % 48 === 0 ? 0 : 16); x < 128; x += 32) {
        ctx.fillRect(x, y, 2, 24);
      }
    }
  });

  const concrete = makeCanvasTex((ctx) => {
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, 0, 128, 128);
    noiseDots(ctx, 260, ['#334155', '#64748b', '#526075'], 2.5);
  });

  const leaves = makeCanvasTex((ctx) => {
    ctx.fillStyle = '#246b35';
    ctx.fillRect(0, 0, 128, 128);
    noiseDots(ctx, 260, ['#1b5428', '#338544', '#419c53'], 4);
  });

  return { grass, dirt, stone, bark, plank, shingle, concrete, leaves };
}
