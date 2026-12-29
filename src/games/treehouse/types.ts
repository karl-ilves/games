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

export type HotbarItemId = 'dig' | PropType;

export interface PlacedProp {
  id: string;
  type: PropType;
  x: number;
  y: number;
  z: number;
  rotY: number;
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

export interface TreehouseStats {
  coins: number;
  digCount: number;
  oresFound: number;
  propsPlaced: number;
}
