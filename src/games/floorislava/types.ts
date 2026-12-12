import * as THREE from 'three';
import { AvatarConfig } from '../../shared/avatar/types';

export type MapId = 'city_tower' | 'jungle_temple' | 'neon_obby';
export type LobbyPhase = 'intermission' | 'round_active';

export interface PlatformBox {
    x: number;
    y: number;
    z: number;
    w: number;
    h: number;
    d: number;
    color: number;
}

export interface RemotePlayerState {
    id: string;
    name: string;
    x: number;
    y: number;
    z: number;
    yaw: number;
    alive: boolean;
    avatarConfig?: AvatarConfig;
}

export interface GameState {
    phase: LobbyPhase;
    phaseTimeRemainingSec: number;
    selectedMapId: MapId;
    alive: boolean;
    heightMeters: number;
    bestHeightMeters: number;
    lavaHeight: number;
    coins: number;
    wins: number;
    realPlayerCount: number;
    alivePlayerCount: number;
    maxPlayers: number;
    winnerName: string | null;
    playerPos: THREE.Vector3;
}
