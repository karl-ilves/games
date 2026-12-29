export type PropType =
  | 'deck'
  | 'wall'
  | 'window'
  | 'roof'
  | 'ladder'
  | 'torch'
  | 'bunker_slab'
  | 'chest'
  | 'campfire';

export type HotbarItemId = 'dig' | 'axe' | 'sapling' | PropType;

export interface PlacedProp {
  id: string;
  type: PropType;
  x: number;
  y: number;
  z: number;
  rotY: number;
}

export interface WorldTree {
  id: string;
  x: number;
  y: number;
  z: number;
  kind: 'oak' | 'pine' | 'birch';
  growth: number; // 0.25 (sapling) .. 1.0 (full grown)
  planted: boolean;
}

export interface PropCost {
  wood?: number;
  stone?: number;
}

export interface PropDef {
  id: PropType;
  name: string;
  walkableHeight?: number;
  halfW: number;
  halfD: number;
  height: number;
  climbable?: boolean;
  isLight?: boolean;
  cost: PropCost;
}

export interface HotbarSlot {
  id: HotbarItemId;
  label: string;
  icon: string;
  propType?: PropType;
}

export interface PlayerProfile {
  username: string;
  role: string;
  isOwner: boolean;
}

export interface Inventory {
  wood: number;
  stone: number;
  iron: number;
  gold: number;
  crystals: number;
  saplings: number;
}

export interface TreehouseStats {
  coins: number;
  digCount: number;
  treesPlanted: number;
  propsPlaced: number;
}
