import { PropType } from './types';

export const HIDE_SEC = 15;
export const SEEK_SEC = 120;
export const INTERMISSION_SEC = 10;
export const CYCLE_SEC = HIDE_SEC + SEEK_SEC + INTERMISSION_SEC; // 145s
export const MAX_PLAYERS = 12;

export interface PropDefinition {
    id: PropType;
    name: string;
    icon: string;
    color: number;
}

export const PROP_CATALOG: PropDefinition[] = [
    { id: 'crate', name: 'Wooden Crate', icon: '📦', color: 0xb45309 },
    { id: 'barrel', name: 'Fuel Barrel', icon: '🛢️', color: 0xdc2626 },
    { id: 'chair', name: 'Office Chair', icon: '🪑', color: 0x3b82f6 },
    { id: 'lamp', name: 'Floor Lamp', icon: '💡', color: 0xfacc15 },
    { id: 'bin', name: 'Trash Bin', icon: '🗑️', color: 0x475569 },
];
