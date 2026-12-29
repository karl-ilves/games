import { GRID_RES, MIN_DEPTH, PROP_DEFS, WATER_LEVEL, WORLD_SIZE } from '../catalog';
import { Inventory, PlacedProp, PlayerProfile, PropType, TreehouseStats, WorldTree } from '../types';

const SAVE_KEY = 'playard_treehouse_real_v3';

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

export function riverCenterZ(wx: number): number {
  return -20 + Math.sin(wx * 0.06) * 5.5 + Math.cos(wx * 0.03) * 2.5;
}

export function createStarterHeights(): Float32Array {
  const count = (GRID_RES + 1) * (GRID_RES + 1);
  const heights = new Float32Array(count);
  for (let iz = 0; iz <= GRID_RES; iz++) {
    for (let ix = 0; ix <= GRID_RES; ix++) {
      const wx = (ix / GRID_RES - 0.5) * WORLD_SIZE;
      const wz = (iz / GRID_RES - 0.5) * WORLD_SIZE;
      const distCenter = Math.hypot(wx, wz);

      // Base gentle valley meadow
      let h = Math.sin(wx * 0.07) * Math.cos(wz * 0.07) * 0.65;
      if (distCenter < 8) {
        h *= Math.max(0, (distCenter - 3) / 5);
      }

      // Northern rocky mountain ridge (z < -28)
      if (wz < -28) {
        const m = (-28 - wz) / 38;
        const ridge = Math.pow(m, 1.35) * 15.5 + Math.sin(wx * 0.14) * 2.2 * m;
        h += ridge;
      }

      // Rolling east/west forest hills
      if (Math.abs(wx) > 22) {
        const side = (Math.abs(wx) - 22) / 42;
        h += Math.pow(side, 1.2) * 6.5 + Math.cos(wz * 0.12) * 1.4 * side;
      }

      // Winding river channel
      const rZ = riverCenterZ(wx);
      const rDist = Math.abs(wz - rZ);
      if (rDist < 5.5) {
        const t = Math.cos((rDist / 5.5) * Math.PI * 0.5);
        h = Math.min(h, 0.3) - 2.35 * t * t;
      }

      // Starter dug-out underground entrance pit at (6.5, 6.5)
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
    { id: 'starter_deck_1', type: 'deck', x: -2.2, y: 6.2, z: 0, rotY: 0 },
    { id: 'starter_deck_2', type: 'deck', x: -2.2, y: 6.2, z: 3.1, rotY: 0 },
    { id: 'starter_deck_3', type: 'deck', x: 0.9, y: 6.2, z: 3.1, rotY: 0 },
    { id: 'starter_lad_1', type: 'ladder', x: -3.7, y: 0.0, z: 0, rotY: Math.PI / 2 },
    { id: 'starter_lad_2', type: 'ladder', x: -3.7, y: 3.2, z: 0, rotY: Math.PI / 2 },
    { id: 'starter_torch_1', type: 'torch', x: -3.4, y: 6.45, z: 3.8, rotY: 0 },
    { id: 'starter_chest_1', type: 'chest', x: 1.4, y: 6.45, z: 3.5, rotY: 0 },
    { id: 'starter_torch_2', type: 'torch', x: 6.5, y: -2.9, z: 5.2, rotY: 0 },
  ];
}

export function createStarterTrees(heights: Float32Array): WorldTree[] {
  const getH = (wx: number, wz: number) => sampleHeightFrom(heights, wx, wz);
  const trees: WorldTree[] = [];
  const kinds: ('oak' | 'pine' | 'birch')[] = ['oak', 'pine', 'birch'];
  for (let i = 0; i < 64; i++) {
    const ang = (i / 64) * Math.PI * 2 + (i % 3) * 0.17;
    const dist = 13 + (i % 7) * 7.2;
    const wx = Math.cos(ang) * dist;
    const wz = Math.sin(ang) * dist;
    if (Math.abs(wx) > WORLD_SIZE * 0.45 || Math.abs(wz) > WORLD_SIZE * 0.45) continue;
    const wy = getH(wx, wz);
    if (wy < WATER_LEVEL + 0.45 || wy > 8.5) continue;
    trees.push({
      id: `wt_${i}`,
      x: wx,
      y: wy,
      z: wz,
      kind: wz < -18 ? 'pine' : kinds[i % kinds.length],
      growth: 1.0,
      planted: false,
    });
  }
  return trees;
}

function sampleHeightFrom(heights: Float32Array, wx: number, wz: number): number {
  const fx = ((wx / WORLD_SIZE) + 0.5) * GRID_RES;
  const fz = ((wz / WORLD_SIZE) + 0.5) * GRID_RES;
  const ix = Math.max(0, Math.min(GRID_RES - 1, Math.floor(fx)));
  const iz = Math.max(0, Math.min(GRID_RES - 1, Math.floor(fz)));
  const tx = Math.max(0, Math.min(1, fx - ix));
  const tz = Math.max(0, Math.min(1, fz - iz));

  const stride = GRID_RES + 1;
  const h00 = heights[iz * stride + ix];
  const h10 = heights[iz * stride + ix + 1];
  const h01 = heights[(iz + 1) * stride + ix];
  const h11 = heights[(iz + 1) * stride + ix + 1];

  return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
}

export class TreehouseState {
  public heights: Float32Array;
  public props: PlacedProp[];
  public trees: WorldTree[];
  public inventory: Inventory;
  public stats: TreehouseStats;
  public selectedSlot = 0;

  constructor(private readonly isOwner = false) {
    const loaded = this.load();
    if (loaded) {
      this.heights = loaded.heights;
      this.props = loaded.props;
      this.trees = loaded.trees;
      this.inventory = loaded.inventory;
      this.stats = loaded.stats;
    } else {
      this.heights = createStarterHeights();
      this.props = createStarterProps();
      this.trees = createStarterTrees(this.heights);
      this.inventory = isOwner
        ? { wood: 99, stone: 99, iron: 20, gold: 10, crystals: 10, saplings: 25 }
        : { wood: 18, stone: 12, iron: 0, gold: 0, crystals: 0, saplings: 5 };
      this.stats = { coins: 30, digCount: 0, treesPlanted: 0, propsPlaced: 0 };
    }
  }

  public getTerrainHeight(wx: number, wz: number): number {
    return sampleHeightFrom(this.heights, wx, wz);
  }

  public carveSmooth(wx: number, wz: number, radius = 2.3, depth = 0.72): { modified: boolean; coinsEarned: number; oreType: 'none' | 'iron' | 'gold' | 'crystal'; newDepth: number } {
    if (Math.hypot(wx, wz) < 1.85) {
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
    if (lowest < -1.0) this.inventory.stone += 1;
    let coinsEarned = 1;
    let oreType: 'none' | 'iron' | 'gold' | 'crystal' = 'none';
    const roll = Math.random();
    if (lowest < -6.0 && roll > 0.70) {
      oreType = 'crystal';
      coinsEarned = 25;
      this.inventory.crystals += 1;
    } else if (lowest < -3.8 && roll > 0.68) {
      oreType = 'gold';
      coinsEarned = 12;
      this.inventory.gold += 1;
    } else if (lowest < -1.4 && roll > 0.64) {
      oreType = 'iron';
      coinsEarned = 5;
      this.inventory.iron += 1;
    }
    this.stats.coins += coinsEarned;
    return { modified: true, coinsEarned, oreType, newDepth: lowest };
  }

  public plantTree(wx: number, wy: number, wz: number): WorldTree | null {
    if (!this.isOwner && this.inventory.saplings <= 0) return null;
    if (wy < WATER_LEVEL + 0.25) return null;
    if (!this.isOwner) this.inventory.saplings -= 1;
    const kinds: ('oak' | 'pine' | 'birch')[] = ['oak', 'pine', 'birch'];
    const tree: WorldTree = {
      id: `pt_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      x: wx,
      y: wy,
      z: wz,
      kind: kinds[this.stats.treesPlanted % kinds.length],
      growth: 0.28,
      planted: true,
    };
    this.trees.push(tree);
    this.stats.treesPlanted += 1;
    return tree;
  }

  public chopTree(id: string): boolean {
    const idx = this.trees.findIndex((t) => t.id === id);
    if (idx === -1) return false;
    this.trees.splice(idx, 1);
    this.inventory.wood += 4;
    this.inventory.saplings += 2;
    this.stats.coins += 3;
    return true;
  }

  public canAffordProp(type: PropType): boolean {
    if (this.isOwner) return true;
    const cost = PROP_DEFS[type].cost;
    return (this.inventory.wood >= (cost.wood || 0)) && (this.inventory.stone >= (cost.stone || 0));
  }

  public addProp(type: PropType, x: number, y: number, z: number, rotY: number): PlacedProp | null {
    if (!this.canAffordProp(type)) return null;
    if (!this.isOwner) {
      const cost = PROP_DEFS[type].cost;
      this.inventory.wood -= cost.wood || 0;
      this.inventory.stone -= cost.stone || 0;
    }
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
    const removed = this.props.splice(idx, 1)[0];
    if (!this.isOwner) {
      const cost = PROP_DEFS[removed.type].cost;
      this.inventory.wood += cost.wood || 0;
      this.inventory.stone += cost.stone || 0;
    }
    return true;
  }

  public save(): void {
    try {
      localStorage.setItem(
        SAVE_KEY,
        JSON.stringify({
          heights: Array.from(this.heights),
          props: this.props,
          trees: this.trees,
          inventory: this.inventory,
          stats: this.stats,
        })
      );
    } catch {
      // Ignore
    }
  }

  public reset(): void {
    this.heights = createStarterHeights();
    this.props = createStarterProps();
    this.trees = createStarterTrees(this.heights);
    this.inventory = this.isOwner
      ? { wood: 99, stone: 99, iron: 20, gold: 10, crystals: 10, saplings: 25 }
      : { wood: 18, stone: 12, iron: 0, gold: 0, crystals: 0, saplings: 5 };
    this.stats = { coins: 30, digCount: 0, treesPlanted: 0, propsPlaced: 0 };
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      // Ignore
    }
  }

  private load(): { heights: Float32Array; props: PlacedProp[]; trees: WorldTree[]; inventory: Inventory; stats: TreehouseStats } | null {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as {
        heights?: number[];
        props?: PlacedProp[];
        trees?: WorldTree[];
        inventory?: Inventory;
        stats?: TreehouseStats;
      };
      if (!Array.isArray(parsed.heights) || parsed.heights.length !== (GRID_RES + 1) * (GRID_RES + 1)) {
        return null;
      }
      return {
        heights: new Float32Array(parsed.heights),
        props: Array.isArray(parsed.props) ? parsed.props : createStarterProps(),
        trees: Array.isArray(parsed.trees) ? parsed.trees : createStarterTrees(new Float32Array(parsed.heights)),
        inventory: parsed.inventory || { wood: 18, stone: 12, iron: 0, gold: 0, crystals: 0, saplings: 5 },
        stats: parsed.stats || { coins: 30, digCount: 0, treesPlanted: 0, propsPlaced: 0 },
      };
    } catch {
      return null;
    }
  }
}
