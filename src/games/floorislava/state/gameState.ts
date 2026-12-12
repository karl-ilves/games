import * as THREE from 'three';
import { INTERMISSION_SEC } from '../catalog';
import { GameState } from '../types';

const STORAGE_KEY = 'playard_floorislava_save_v1';

export function createInitialGameState(): GameState {
    let coins = 0;
    let wins = 0;
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (typeof parsed.coins === 'number') coins = parsed.coins;
            if (typeof parsed.wins === 'number') wins = parsed.wins;
        }
    } catch {
        // ignore storage errors
    }

    return {
        phase: 'intermission',
        phaseTimeRemainingSec: INTERMISSION_SEC,
        selectedMapId: 'city_tower',
        alive: true,
        heightMeters: 0,
        bestHeightMeters: 0,
        lavaHeight: -0.6,
        coins,
        wins,
        realPlayerCount: 1,
        alivePlayerCount: 1,
        maxPlayers: 20,
        winnerName: null,
        playerPos: new THREE.Vector3(0, 0, 0),
    };
}

export function saveProgress(state: GameState): void {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ coins: state.coins, wins: state.wins }));
    } catch {
        // ignore
    }
}
