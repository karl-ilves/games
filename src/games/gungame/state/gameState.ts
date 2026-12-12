import { MAX_SERVER_PLAYERS, WEAPON_CATALOG } from '../catalog';
import { GameState } from '../types';

export function computeNpcCount(realPlayers: number): number {
    if (realPlayers >= 5) return 0;
    return Math.max(0, 5 - realPlayers);
}

export function createInitialGameState(): GameState {
    return {
        mode: 'gunhub',
        started: true,
        gameOver: false,
        winnerName: null,
        playerHp: 100,
        playerMaxHp: 100,
        selectedStartWeaponIndex: 0,
        playerWeaponIndex: 0,
        unlockedWeaponIds: ['glock'], // Ainult Glock-18 on alguses avatud
        ammoInMag: WEAPON_CATALOG[0].magSize,
        isReloading: false,
        reloadProgress: 0,
        playerKills: 0,
        playerDeaths: 0,
        maxPlayers: MAX_SERVER_PLAYERS,
        realPlayerCount: 1,
        npcCount: computeNpcCount(1),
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
    state.ammoInMag = WEAPON_CATALOG[state.playerWeaponIndex].magSize;
    state.isReloading = false;
    state.reloadProgress = 0;
    return false;
}
