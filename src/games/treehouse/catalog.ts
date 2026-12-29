import { BlockDef, BlockType, HotbarSlot } from './types';

export const WORLD_RADIUS = 18;
export const MIN_Y = -10;
export const MAX_Y = 24;

export const BLOCK_DEFS: Record<BlockType, BlockDef> = {
  bedrock: { id: 'bedrock', name: 'Bedrock', color: 0x1e293b, breakable: false, rewardCoins: 0 },
  grass: { id: 'grass', name: 'Grass Turf', color: 0x4ade80, breakable: true, rewardCoins: 1 },
  dirt: { id: 'dirt', name: 'Soil', color: 0x7c4a2d, breakable: true, rewardCoins: 1 },
  stone: { id: 'stone', name: 'Underground Stone', color: 0x64748b, breakable: true, rewardCoins: 2 },
  iron_ore: { id: 'iron_ore', name: 'Iron Ore', color: 0x94a3b8, emissive: 0x38bdf8, emissiveIntensity: 0.15, breakable: true, rewardCoins: 5 },
  gold_ore: { id: 'gold_ore', name: 'Gold Ore', color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.35, breakable: true, rewardCoins: 12 },
  crystal: { id: 'crystal', name: 'Deep Crystal', color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.65, transparent: true, opacity: 0.88, breakable: true, rewardCoins: 25 },
  log: { id: 'log', name: 'Oak Trunk', color: 0x5c3a21, breakable: true, rewardCoins: 2 },
  leaves: { id: 'leaves', name: 'Oak Leaves', color: 0x22c55e, transparent: true, opacity: 0.94, breakable: true, rewardCoins: 1 },
  wood_plank: { id: 'wood_plank', name: 'Wood Plank', color: 0xc2854c, breakable: true, rewardCoins: 0 },
  wall: { id: 'wall', name: 'Cabin Wall', color: 0x9a6337, breakable: true, rewardCoins: 0 },
  window: { id: 'window', name: 'Window Glass', color: 0xbae6fd, transparent: true, opacity: 0.45, breakable: true, rewardCoins: 0 },
  roof: { id: 'roof', name: 'Roof Shingle', color: 0xb91c1c, breakable: true, rewardCoins: 0 },
  ladder: { id: 'ladder', name: 'Wooden Ladder', color: 0xd97706, breakable: true, rewardCoins: 0, climbable: true },
  torch: { id: 'torch', name: 'Cave Torch', color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 1.0, breakable: true, rewardCoins: 0, isLight: true },
  stone_brick: { id: 'stone_brick', name: 'Bunker Brick', color: 0x475569, breakable: true, rewardCoins: 0 },
  chest: { id: 'chest', name: 'Supply Chest', color: 0xd97706, emissive: 0x78350f, emissiveIntensity: 0.2, breakable: true, rewardCoins: 0 },
};

export const HOTBAR_SLOTS: HotbarSlot[] = [
  { id: 'dig', label: 'Dig / Break', icon: '⛏️' },
  { id: 'wood_plank', label: 'Plank', icon: '🪵', blockType: 'wood_plank' },
  { id: 'wall', label: 'Wall', icon: '🧱', blockType: 'wall' },
  { id: 'window', label: 'Window', icon: '🪟', blockType: 'window' },
  { id: 'roof', label: 'Roof', icon: '🏠', blockType: 'roof' },
  { id: 'ladder', label: 'Ladder', icon: '🪜', blockType: 'ladder' },
  { id: 'torch', label: 'Torch', icon: '🔥', blockType: 'torch' },
  { id: 'stone_brick', label: 'Bunker', icon: '🪨', blockType: 'stone_brick' },
  { id: 'chest', label: 'Chest', icon: '📦', blockType: 'chest' },
  { id: 'leaves', label: 'Leaves', icon: '🌿', blockType: 'leaves' },
];
