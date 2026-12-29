export type BlockType =
  | 'bedrock'
  | 'grass'
  | 'dirt'
  | 'stone'
  | 'iron_ore'
  | 'gold_ore'
  | 'crystal'
  | 'log'
  | 'leaves'
  | 'wood_plank'
  | 'wall'
  | 'window'
  | 'roof'
  | 'ladder'
  | 'torch'
  | 'stone_brick'
  | 'chest';

export type HotbarItemId = 'dig' | Exclude<BlockType, 'bedrock' | 'grass' | 'dirt' | 'stone' | 'iron_ore' | 'gold_ore' | 'crystal' | 'log'>;

export interface BlockDef {
  id: BlockType;
  name: string;
  color: number;
  emissive?: number;
  emissiveIntensity?: number;
  transparent?: boolean;
  opacity?: number;
  breakable: boolean;
  rewardCoins: number;
  climbable?: boolean;
  isLight?: boolean;
}

export interface HotbarSlot {
  id: HotbarItemId;
  label: string;
  icon: string;
  blockType?: BlockType;
}

export interface PlayerProfile {
  username: string;
  role: string;
  isOwner: boolean;
}

export interface TreehouseStats {
  coins: number;
  blocksDug: number;
  blocksPlaced: number;
  maxDepth: number;
  maxHeight: number;
}
