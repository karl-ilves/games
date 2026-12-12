import * as THREE from 'three';
import { HIDE_SEC, MAX_PLAYERS } from '../catalog';
import { GameState } from '../types';

const STORAGE_KEY = 'playard_prophunt_save_v1';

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
        // ignore
    }

    return {
        phase: 'hide',
        phaseTimeRemainingSec: HIDE_SEC,
        role: 'hider',
        propType: 'crate',
        locked: false,
        caught: false,
        coins,
        wins,
        realPlayerCount: 1,
        aliveHidersCount: 1,
        maxPlayers: MAX_PLAYERS,
        winnerText: null,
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
