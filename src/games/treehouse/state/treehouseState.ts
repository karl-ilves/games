import { GRID_RES, MIN_DEPTH, WORLD_SIZE } from '../catalog';
import { PlacedProp, PlayerProfile, PropType, TreehouseStats } from '../types';

const SAVE_KEY = 'playard_treehouse_real_v2';

export function readPlayardProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem('playard_current_user_profile');
    if (raw) {
      const p = JSON.parse(raw) as { username?: string; name?: string; role?: string };
      const username = String(p.username || p.name || 'Builder');
      const role = String(p.role || 'player');
      const isOwner = role.toLowerCase() === 'owner' || username.toLowerCase() === 'playard owner';
      return { username, role, isOwner };
    }
    const fallback = localStorage.getItem('playard_current_user') || localStorage.getItem('playard_username') || 'Builder';
    const isOwner = fallback.toLowerCase() === 'playard owner';
    return { username: fallback, role: isOwner ? 'owner' : 'player', isOwner };
  } catch {
    return { username: 'Builder', role: 'player', isOwner: false };
  }
}

export function createStarterHeights(): Float32Array {
  const count = (GRID_RES + 1) * (GRID_RES + 1);
  const heights = new Float32Array(count);
  for (let iz = 0; iz <= GRID_RES; iz++) {
    for (let ix = 0; ix <= GRID_RES; ix++) {
      const wx = (ix / GRID_RES - 0.5) * WORLD_SIZE;
      const wz = (iz / GRID_RES - 0.5) * WORLD_SIZE;
      const distCenter = Math.hypot(wx, wz);
      // Gentle natural hills outside the oak clearing, flat near center
      const hill = distCenter > 7
        ? (Math.sin(wx * 0.18) * Math.cos(wz * 0.18) * 0.75 + Math.sin(wx * 0.08 + wz * 0.1) * 0.5) * Math.min(1, (distCenter - 7) / 8)
        : 0;
      let h = hill;

      // Starter dug-out underground entrance pit at (6.5, 6.5) with smooth ramp
      const pitDist = Math.hypot(wx - 6.5, wz - 6.5);
      if (pitDist < 3.4) {
        const t = Math.cos((pitDist / 3.4) * Math.PI * 0.5);
        h -= 3.2 * t * t;
      }

      heights[iz * (GRID_RES + 1) + ix] = h;
    }
  }
  return heights;
}

export function createStarterProps(): PlacedProp[] {
  return [
    // Starter treehouse deck wrapping the giant oak at y = 6.2
    { id: 'starter_deck_1', type: 'deck', x: -2.2, y: 6.2, z: 0, rotY: 0 },
    { id: 'starter_deck_2', type: 'deck', x: -2.2, y: 6.2, z: 3.1, rotY: 0 },
    { id: 'starter_deck_3', type: 'deck', x: 0.9, y: 6.2, z: 3.1, rotY: 0 },
    // Ladders going up to the treehouse (2 stacked smoothly)
    { id: 'starter_lad_1', type: 'ladder', x: -3.7, y: 0.0, z: 0, rotY: Math.PI / 2 },
    { id: 'starter_lad_2', type: 'ladder', x: -3.7, y: 3.2, z: 0, rotY: Math.PI / 2 },
    // Treehouse cozy torch + chest
    { id: 'starter_torch_1', type: 'torch', x: -3.4, y: 6.45, z: 3.8, rotY: 0 },
    { id: 'starter_chest_1', type: 'chest', x: 1.4, y: 6.45, z: 3.5, rotY: 0 },
    // Starter underground pit torch
    { id: 'starter_torch_2', type: 'torch', x: 6.5, y: -2.9, z: 5.2, rotY: 0 },
  ];
}

export class TreehouseState {
  public heights: Float32Array;
  public props: PlacedProp[];
  public stats: TreehouseStats;
  public selectedSlot = 0;

  constructor() {
    const loaded = this.load();
    if (loaded) {
      this.heights = loaded.heights;
      this.props = loaded.props;
      this.stats = loaded.stats;
    } else {
      this.heights = createStarterHeights();
      this.props = createStarterProps();
      this.stats = { coins: 30, digCount: 0, oresFound: 0, propsPlaced: 0 };
    }
  }

  public getTerrainHeight(wx: number, wz: number): number {
    const fx = ((wx / WORLD_SIZE) + 0.5) * GRID_RES;
    const fz = ((wz / WORLD_SIZE) + 0.5) * GRID_RES;
    const ix = Math.max(0, Math.min(GRID_RES - 1, Math.floor(fx)));
    const iz = Math.max(0, Math.min(GRID_RES - 1, Math.floor(fz)));
    const tx = Math.max(0, Math.min(1, fx - ix));
    const tz = Math.max(0, Math.min(1, fz - iz));

    const stride = GRID_RES + 1;
    const h00 = this.heights[iz * stride + ix];
    const h10 = this.heights[iz * stride + ix + 1];
    const h01 = this.heights[(iz + 1) * stride + ix];
    const h11 = this.heights[(iz + 1) * stride + ix + 1];

    const hx0 = h00 * (1 - tx) + h10 * tx;
    const hx1 = h01 * (1 - tx) + h11 * tx;
    return hx0 * (1 - tz) + hx1 * tz;
  }

  public carveSmooth(wx: number, wz: number, radius = 2.0, depth = 0.65): { modified: boolean; coinsEarned: number; oreType: 'none' | 'iron' | 'gold' | 'crystal'; newDepth: number } {
    // Don't dig directly through the giant oak roots (r < 1.7)
    if (Math.hypot(wx, wz) < 1.75) {
      return { modified: false, coinsEarned: 0, oreType: 'none', newDepth: 0 };
    }

    const stride = GRID_RES + 1;
    let lowest = 0;
    let changed = false;

    for (let iz = 1; iz < GRID_RES; iz++) {
      for (let ix = 1; ix < GRID_RES; ix++) {
        const vx = (ix / GRID_RES - 0.5) * WORLD_SIZE;
        const vz = (iz / GRID_RES - 0.5) * WORLD_SIZE;
        const d = Math.hypot(vx - wx, vz - wz);
        if (d < radius) {
          const falloff = Math.cos((d / radius) * Math.PI * 0.5);
          const idx = iz * stride + ix;
          const prev = this.heights[idx];
          const next = Math.max(MIN_DEPTH, prev - depth * falloff * falloff);
          if (next < prev - 0.001) {
            this.heights[idx] = next;
            changed = true;
            if (next < lowest) lowest = next;
          }
        }
      }
    }

    if (!changed) return { modified: false, coinsEarned: 0, oreType: 'none', newDepth: lowest };

    this.stats.digCount += 1;
    let coinsEarned = 1;
    let oreType: 'none' | 'iron' | 'gold' | 'crystal' = 'none';
    const roll = Math.random();
    if (lowest < -5.5 && roll > 0.72) {
      oreType = 'crystal';
      coinsEarned = 25;
      this.stats.oresFound += 1;
    } else if (lowest < -3.5 && roll > 0.68) {
      oreType = 'gold';
      coinsEarned = 12;
      this.stats.oresFound += 1;
    } else if (lowest < -1.2 && roll > 0.65) {
      oreType = 'iron';
      coinsEarned = 5;
      this.stats.oresFound += 1;
    }
    this.stats.coins += coinsEarned;
    return { modified: true, coinsEarned, oreType, newDepth: lowest };
  }

  public addProp(type: PropType, x: number, y: number, z: number, rotY: number): PlacedProp {
    const prop: PlacedProp = {
      id: `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type,
      x,
      y,
      z,
      rotY,
    };
    this.props.push(prop);
    this.stats.propsPlaced += 1;
    return prop;
  }

  public removeProp(id: string): boolean {
    const idx = this.props.findIndex((p) => p.id === id);
    if (idx === -1) return false;
    this.props.splice(idx, 1);
    return true;
  }

  public save(): void {
    try {
      localStorage.setItem(
        SAVE_KEY,
        JSON.stringify({
          heights: Array.from(this.heights),
          props: this.props,
          stats: this.stats,
        })
      );
    } catch {
      // Ignore storage limits
    }
  }

  public reset(): void {
    this.heights = createStarterHeights();
    this.props = createStarterProps();
    this.stats = { coins: 30, digCount: 0, oresFound: 0, propsPlaced: 0 };
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      // Ignore
    }
  }

  private load(): { heights: Float32Array; props: PlacedProp[]; stats: TreehouseStats } | null {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { heights?: number[]; props?: PlacedProp[]; stats?: TreehouseStats };
      if (!Array.isArray(parsed.heights) || parsed.heights.length !== (GRID_RES + 1) * (GRID_RES + 1)) {
        return null;
      }
      return {
        heights: new Float32Array(parsed.heights),
        props: Array.isArray(parsed.props) ? parsed.props : createStarterProps(),
        stats: parsed.stats || { coins: 30, digCount: 0, oresFound: 0, propsPlaced: 0 },
      };
    } catch {
      return null;
    }
  }
}
