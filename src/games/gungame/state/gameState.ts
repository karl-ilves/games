import { MATCH_DURATION_SEC, MAX_SERVER_PLAYERS, WEAPON_CATALOG } from '../catalog';
import { GameState } from '../types';

const STORAGE_UNLOCKED_KEY = 'playard_gungame_unlocked_weapons';
const STORAGE_SELECTED_KEY = 'playard_gungame_selected_weapon';

export function computeNpcCount(realPlayers: number): number {
    if (realPlayers >= 5) return 0;
    return Math.max(0, 5 - realPlayers);
}

export function saveWeaponProgress(state: GameState): void {
    try {
        localStorage.setItem(STORAGE_UNLOCKED_KEY, JSON.stringify(state.unlockedWeaponIds));
        localStorage.setItem(STORAGE_SELECTED_KEY, String(state.selectedStartWeaponIndex));
    } catch {
        // Ignore storage errors
    }
}

function loadWeaponProgress(): { unlocked: string[]; selectedIdx: number } {
    try {
        const raw = localStorage.getItem(STORAGE_UNLOCKED_KEY);
        const parsed = raw ? JSON.parse(raw) : null;
        const unlocked = Array.isArray(parsed) && parsed.length > 0 ? parsed.map(String) : ['glock'];
        if (!unlocked.includes('glock')) unlocked.unshift('glock');

        const rawIdx = Number(localStorage.getItem(STORAGE_SELECTED_KEY) ?? '0');
        const selectedIdx = Number.isFinite(rawIdx) && rawIdx >= 0 && rawIdx < WEAPON_CATALOG.length ? rawIdx : 0;
        return { unlocked, selectedIdx };
    } catch {
        return { unlocked: ['glock'], selectedIdx: 0 };
    }
}

export function createInitialGameState(): GameState {
    const { unlocked, selectedIdx } = loadWeaponProgress();
    return {
        mode: 'gunhub',
        started: true,
        gameOver: false,
        winnerName: null,
        playerHp: 100,
        playerMaxHp: 100,
        selectedStartWeaponIndex: selectedIdx,
        playerWeaponIndex: selectedIdx,
        unlockedWeaponIds: unlocked,
        ammoInMag: WEAPON_CATALOG[selectedIdx].magSize,
        isReloading: false,
        reloadProgress: 0,
        playerKills: 0,
        playerDeaths: 0,
        maxPlayers: MAX_SERVER_PLAYERS,
        realPlayerCount: 1,
        npcCount: computeNpcCount(1),
        matchTimeRemainingSec: MATCH_DURATION_SEC,
        lastKillFeed: [],
        leaderboard: [],
    };
}

export function pushKillFeed(state: GameState, entry: string): void {
    state.lastKillFeed.unshift(entry);
    if (state.lastKillFeed.length > 5) {
        state.lastKillFeed.pop();
    }
}

export function advancePlayerWeapon(state: GameState): void {
    if (state.playerWeaponIndex + 1 < WEAPON_CATALOG.length) {
        state.playerWeaponIndex += 1;
        state.ammoInMag = WEAPON_CATALOG[state.playerWeaponIndex].magSize;
        state.isReloading = false;
        state.reloadProgress = 0;
    }
}
