import { BLOCK_DEFS, MAX_Y, MIN_Y, WORLD_RADIUS } from '../catalog';
import { BlockType, PlayerProfile, TreehouseStats } from '../types';

const SAVE_KEY = 'playard_treehouse_world_v1';

export function blockKey(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

export function parseBlockKey(k: string): [number, number, number] {
  const [x, y, z] = k.split(',').map(Number);
  return [x, y, z];
}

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

function pseudoHash(x: number, y: number, z: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function generateInitialWorld(): Map<string, BlockType> {
  const blocks = new Map<string, BlockType>();

  for (let x = -WORLD_RADIUS; x <= WORLD_RADIUS; x++) {
    for (let z = -WORLD_RADIUS; z <= WORLD_RADIUS; z++) {
      blocks.set(blockKey(x, MIN_Y, z), 'bedrock');
      for (let y = MIN_Y + 1; y <= 0; y++) {
        if (y === 0) {
          blocks.set(blockKey(x, y, z), 'grass');
        } else if (y >= -2) {
          blocks.set(blockKey(x, y, z), 'dirt');
        } else {
          const r = pseudoHash(x, y, z);
          if (y <= -7 && r > 0.91) {
            blocks.set(blockKey(x, y, z), 'crystal');
          } else if (y <= -6 && r > 0.82) {
            blocks.set(blockKey(x, y, z), 'gold_ore');
          } else if (y <= -3 && r > 0.80) {
            blocks.set(blockKey(x, y, z), 'iron_ore');
          } else {
            blocks.set(blockKey(x, y, z), 'stone');
          }
        }
      }
    }
  }

  // Giant oak tree trunk (2x2 at x=0..1, z=0..1)
  for (let y = 1; y <= 12; y++) {
    for (let dx = 0; dx <= 1; dx++) {
      for (let dz = 0; dz <= 1; dz++) {
        blocks.set(blockKey(dx, y, dz), 'log');
      }
    }
  }

  // Lush canopy leaves (above y=9, leaving space around y=7..8 for starter treehouse)
  for (let y = 10; y <= 15; y++) {
    const rad = y <= 12 ? 5 : y === 13 ? 4 : y === 14 ? 3 : 2;
    for (let x = -rad + 1; x <= rad; x++) {
      for (let z = -rad + 1; z <= rad; z++) {
        const dist = Math.hypot(x - 0.5, z - 0.5);
        if (dist <= rad + 0.25 && !blocks.has(blockKey(x, y, z))) {
          blocks.set(blockKey(x, y, z), 'leaves');
        }
      }
    }
  }

  // Starter treehouse deck at y=7 around the trunk
  for (let x = -2; x <= 3; x++) {
    for (let z = -2; z <= 3; z++) {
      if (x >= 0 && x <= 1 && z >= 0 && z <= 1) continue;
      blocks.set(blockKey(x, 7, z), 'wood_plank');
    }
  }
  blocks.set(blockKey(-2, 8, -2), 'torch');
  blocks.set(blockKey(3, 8, 3), 'torch');
  blocks.set(blockKey(3, 8, -2), 'chest');

  // Starter ladder up to the treehouse (x = -1, z = -3? Attach on z=-3 or x=-1, z=0?)
  // Put trunk support + ladder at x=-1, z=0? Wait: x=-1, z=0 at y=7 has wood_plank, so leave a ladder shaft at x=-1, z=0!
  for (let y = 1; y <= 7; y++) {
    blocks.set(blockKey(-1, y, 0), 'ladder');
  }
  blocks.set(blockKey(-1, 8, 0), 'ladder');

  // Starter underground mine shaft at (5, y, 5) down to y = -4 with a small starter room
  for (let y = 0; y >= -4; y--) {
    blocks.delete(blockKey(5, y, 5));
    blocks.set(blockKey(5, y, 5), 'ladder');
  }
  for (let x = 4; x <= 7; x++) {
    for (let z = 4; z <= 7; z++) {
      for (let y = -4; y <= -3; y++) {
        if (x === 5 && z === 5) continue;
        blocks.delete(blockKey(x, y, z));
      }
    }
  }
  blocks.set(blockKey(4, -3, 4), 'torch');
  blocks.set(blockKey(7, -4, 7), 'chest');

  return blocks;
}

export class TreehouseState {
  public blocks: Map<string, BlockType>;
  public stats: TreehouseStats;
  public selectedSlot = 0;

  constructor() {
    const loaded = this.loadFromStorage();
    if (loaded) {
      this.blocks = loaded.blocks;
      this.stats = loaded.stats;
    } else {
      this.blocks = generateInitialWorld();
      this.stats = { coins: 25, blocksDug: 0, blocksPlaced: 0, maxDepth: 0, maxHeight: 0 };
    }
  }

  public getBlock(x: number, y: number, z: number): BlockType | undefined {
    return this.blocks.get(blockKey(x, y, z));
  }

  public isInsideBounds(x: number, y: number, z: number): boolean {
    return (
      x >= -WORLD_RADIUS &&
      x <= WORLD_RADIUS &&
      z >= -WORLD_RADIUS &&
      z <= WORLD_RADIUS &&
      y >= MIN_Y &&
      y <= MAX_Y
    );
  }

  public isSolid(x: number, y: number, z: number): boolean {
    const b = this.getBlock(x, y, z);
    if (!b) return false;
    return !BLOCK_DEFS[b].climbable && b !== 'torch';
  }

  public isClimbable(x: number, y: number, z: number): boolean {
    const b = this.getBlock(x, y, z);
    return !!b && !!BLOCK_DEFS[b].climbable;
  }

  public isBlockExposed(x: number, y: number, z: number): boolean {
    if (y >= 0) return true;
    const dirs: [number, number, number][] = [
      [1, 0, 0], [-1, 0, 0],
      [0, 1, 0], [0, -1, 0],
      [0, 0, 1], [0, 0, -1],
    ];
    for (const [dx, dy, dz] of dirs) {
      const nb = this.getBlock(x + dx, y + dy, z + dz);
      if (!nb || BLOCK_DEFS[nb].transparent || BLOCK_DEFS[nb].climbable || nb === 'torch') {
        return true;
      }
    }
    return false;
  }

  public digBlock(x: number, y: number, z: number): BlockType | null {
    const b = this.getBlock(x, y, z);
    if (!b || !BLOCK_DEFS[b].breakable) return null;
    this.blocks.delete(blockKey(x, y, z));
    this.stats.blocksDug += 1;
    this.stats.coins += BLOCK_DEFS[b].rewardCoins;
    if (y < this.stats.maxDepth) this.stats.maxDepth = y;
    return b;
  }

  public placeBlock(x: number, y: number, z: number, type: BlockType): boolean {
    if (!this.isInsideBounds(x, y, z) || y === MIN_Y) return false;
    if (this.blocks.has(blockKey(x, y, z))) return false;
    this.blocks.set(blockKey(x, y, z), type);
    this.stats.blocksPlaced += 1;
    if (y > this.stats.maxHeight) this.stats.maxHeight = y;
    return true;
  }

  public save(): void {
    try {
      const entries = Array.from(this.blocks.entries());
      localStorage.setItem(SAVE_KEY, JSON.stringify({ stats: this.stats, blocks: entries }));
    } catch {
      // Ignore quota errors
    }
  }

  public reset(): void {
    this.blocks = generateInitialWorld();
    this.stats = { coins: 25, blocksDug: 0, blocksPlaced: 0, maxDepth: 0, maxHeight: 0 };
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      // Ignore
    }
  }

  private loadFromStorage(): { blocks: Map<string, BlockType>; stats: TreehouseStats } | null {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { stats: TreehouseStats; blocks: [string, BlockType][] };
      if (!Array.isArray(parsed.blocks) || parsed.blocks.length === 0) return null;
      return {
        blocks: new Map(parsed.blocks),
        stats: parsed.stats || { coins: 25, blocksDug: 0, blocksPlaced: 0, maxDepth: 0, maxHeight: 0 },
      };
    } catch {
      return null;
    }
  }
}
