import { HotbarSlot, PropDef, PropType } from './types';

export const WORLD_SIZE = 136;
export const GRID_RES = 96;
export const WATER_LEVEL = -0.85;
export const GROUNDWATER_LEVEL = -11.2;
export const MIN_DEPTH = -12.0;

export const PROP_DEFS: Record<PropType, PropDef> = {
  deck: { id: 'deck', name: 'Wood Deck', walkableHeight: 0.24, halfW: 1.7, halfD: 1.7, height: 0.35, cost: { wood: 2 } },
  wall: { id: 'wall', name: 'Cabin Wall', halfW: 1.5, halfD: 0.18, height: 2.3, cost: { wood: 2 } },
  window: { id: 'window', name: 'Glass Window', halfW: 1.5, halfD: 0.18, height: 2.3, cost: { wood: 1 } },
  roof: { id: 'roof', name: 'Sloped Roof', walkableHeight: 0.4, halfW: 1.85, halfD: 1.85, height: 1.1, cost: { wood: 2 } },
  ladder: { id: 'ladder', name: 'Wood Ladder', halfW: 0.48, halfD: 0.48, height: 3.4, climbable: true, cost: { wood: 1 } },
  torch: { id: 'torch', name: 'Wall/Ground Torch', halfW: 0.25, halfD: 0.25, height: 1.1, isLight: true, cost: { wood: 1 } },
  bunker_slab: { id: 'bunker_slab', name: 'Bunker Slab', walkableHeight: 0.28, halfW: 1.8, halfD: 1.8, height: 0.28, cost: { stone: 2 } },
  chest: { id: 'chest', name: 'Supply Chest', walkableHeight: 0.65, halfW: 0.55, halfD: 0.4, height: 0.65, cost: { wood: 2 } },
  campfire: { id: 'campfire', name: 'Campfire', halfW: 0.55, halfD: 0.55, height: 0.45, isLight: true, cost: { wood: 2, stone: 2 } },
};

export const HOTBAR_SLOTS: HotbarSlot[] = [
  { id: 'dig', label: 'Dig Earth', icon: '⛏️' },
  { id: 'axe', label: 'Chop Tree', icon: '🪓' },
  { id: 'sapling', label: 'Plant Tree', icon: '🌱' },
  { id: 'deck', label: 'Deck', icon: '🪵', propType: 'deck' },
  { id: 'wall', label: 'Wall', icon: '🧱', propType: 'wall' },
  { id: 'window', label: 'Window', icon: '🪟', propType: 'window' },
  { id: 'roof', label: 'Roof', icon: '🏠', propType: 'roof' },
  { id: 'ladder', label: 'Ladder', icon: '🪜', propType: 'ladder' },
  { id: 'torch', label: 'Torch', icon: '🔥', propType: 'torch' },
  { id: 'bunker_slab', label: 'Bunker', icon: '🪨', propType: 'bunker_slab' },
  { id: 'chest', label: 'Chest', icon: '📦', propType: 'chest' },
  { id: 'campfire', label: 'Fire', icon: '🏕️', propType: 'campfire' },
];
