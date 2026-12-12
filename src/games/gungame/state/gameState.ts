import { MAX_SERVER_PLAYERS, WEAPON_CATALOG } from '../catalog';
import { GameState } from '../types';

export function createInitialGameState(): GameState {
    return {
        started: false,
        gameOver: false,
        winnerName: null,
        playerHp: 100,
        playerMaxHp: 100,
        playerWeaponIndex: 0,
        playerKills: 0,
        playerDeaths: 0,
        maxPlayers: MAX_SERVER_PLAYERS,
        activePlayers: MAX_SERVER_PLAYERS,
        matchTimeSec: 0,
        lastKillFeed: [],
    };
}

export function pushKillFeed(state: GameState, entry: string): void {
    state.lastKillFeed.unshift(entry);
    if (state.lastKillFeed.length > 5) {
        state.lastKillFeed.pop();
    }
}

export function advancePlayerWeapon(state: GameState): boolean {
    if (state.playerWeaponIndex + 1 >= WEAPON_CATALOG.length) {
        state.gameOver = true;
        state.winnerName = 'Sina';
        return true;
    }
    state.playerWeaponIndex += 1;
    return false;
}
