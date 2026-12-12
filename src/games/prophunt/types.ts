import * as THREE from 'three';
import { AvatarConfig } from '../../shared/avatar/types';

export type PlayerRole = 'hider' | 'seeker';
export type RoundPhase = 'hide' | 'seek' | 'intermission';
export type PropType = 'crate' | 'barrel' | 'chair' | 'lamp' | 'bin';

export interface ArenaObstacle {
    box: THREE.Box3;
}

export interface RemotePlayerState {
    id: string;
    name: string;
    role: PlayerRole;
    propType: PropType;
    x: number;
    y: number;
    z: number;
    yaw: number;
    caught: boolean;
    avatarConfig?: AvatarConfig;
}

export interface GameState {
    phase: RoundPhase;
    phaseTimeRemainingSec: number;
    role: PlayerRole;
    propType: PropType;
    locked: boolean;
    caught: boolean;
    coins: number;
    wins: number;
    realPlayerCount: number;
    aliveHidersCount: number;
    maxPlayers: number;
    winnerText: string | null;
    playerPos: THREE.Vector3;
}
