import { MapId } from './types';

export const INTERMISSION_SEC = 15;
export const ROUND_DURATION_SEC = 120;
export const CYCLE_SEC = INTERMISSION_SEC + ROUND_DURATION_SEC; // 135s
export const MAX_LAVA_HEIGHT = 42;

export interface MapDefinition {
    id: MapId;
    name: string;
    skyColor: number;
    groundColor: number;
    platformColors: number[];
    lavaColor: number;
}

export const MAP_CATALOG: MapDefinition[] = [
    {
        id: 'city_tower',
        name: '🏙️ City Tower',
        skyColor: 0x0f172a,
        groundColor: 0x1e293b,
        platformColors: [0x475569, 0x64748b, 0x38bdf8, 0xfacc15],
        lavaColor: 0xff4500,
    },
    {
        id: 'jungle_temple',
        name: '🌴 Jungle Temple',
        skyColor: 0x052e16,
        groundColor: 0x14532d,
        platformColors: [0x78350f, 0x92400e, 0x22c55e, 0xeab308],
        lavaColor: 0xf97316,
    },
    {
        id: 'neon_obby',
        name: '⚡ Neon Obby',
        skyColor: 0x090d16,
        groundColor: 0x111827,
        platformColors: [0xa855f7, 0xec4899, 0x06b6d4, 0x22c55e],
        lavaColor: 0xef4444,
    },
];
