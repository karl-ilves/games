import { MATCH_DURATION_SEC, MAX_SERVER_PLAYERS, WEAPON_CATALOG } from '../catalog';
import { GameState, UtilityId } from '../types';

const STORAGE_UNLOCKED_KEY = 'playard_gungame_unlocked_weapons';
const STORAGE_SELECTED_KEY = 'playard_gungame_selected_weapon';
const STORAGE_MONEY_KEY = 'playard_gungame_money';
const STORAGE_UTILITIES_KEY = 'playard_gungame_unlocked_utilities';
const STORAGE_EQUIPPED_UTIL_KEY = 'playard_gungame_equipped_utility';

export function computeNpcCount(realPlayers: number): number {
    if (realPlayers >= 5) return 0;
    return Math.max(0, 5 - realPlayers);
}

export function saveWeaponProgress(state: GameState): void {
    try {
        localStorage.setItem(STORAGE_UNLOCKED_KEY, JSON.stringify(state.unlockedWeaponIds));
        localStorage.setItem(STORAGE_SELECTED_KEY, String(state.selectedStartWeaponIndex));
        localStorage.setItem(STORAGE_MONEY_KEY, String(state.money));
        localStorage.setItem(STORAGE_UTILITIES_KEY, JSON.stringify(state.unlockedUtilityIds));
        localStorage.setItem(STORAGE_EQUIPPED_UTIL_KEY, state.equippedUtilityId);
    } catch {
        // Ignore storage errors
    }
}

function loadWeaponProgress(): { unlocked: string[]; selectedIdx: number; money: number; unlockedUtils: UtilityId[]; equippedUtil: UtilityId } {
    try {
        const raw = localStorage.getItem(STORAGE_UNLOCKED_KEY);
        const parsed = raw ? JSON.parse(raw) : null;
        const unlocked = Array.isArray(parsed) && parsed.length > 0 ? parsed.map(String) : ['glock'];
        if (!unlocked.includes('glock')) unlocked.unshift('glock');

        const rawIdx = Number(localStorage.getItem(STORAGE_SELECTED_KEY) ?? '0');
        const selectedIdx = Number.isFinite(rawIdx) && rawIdx >= 0 && rawIdx < WEAPON_CATALOG.length ? rawIdx : 0;

        const rawMoney = Number(localStorage.getItem(STORAGE_MONEY_KEY) ?? '0');
        const money = Number.isFinite(rawMoney) && rawMoney >= 0 ? rawMoney : 0;

        const rawUtils = localStorage.getItem(STORAGE_UTILITIES_KEY);
        const parsedUtils = rawUtils ? JSON.parse(rawUtils) : null;
        const unlockedUtils: UtilityId[] = Array.isArray(parsedUtils) && parsedUtils.length > 0 ? parsedUtils : ['grenade'];
        if (!unlockedUtils.includes('grenade')) unlockedUtils.unshift('grenade');
        const equippedUtil = (localStorage.getItem(STORAGE_EQUIPPED_UTIL_KEY) as UtilityId) || 'grenade';

        return { unlocked, selectedIdx, money, unlockedUtils, equippedUtil };
    } catch {
        return { unlocked: ['glock'], selectedIdx: 0, money: 0, unlockedUtils: ['grenade'], equippedUtil: 'grenade' };
    }
}

export function createInitialGameState(): GameState {
    const { unlocked, selectedIdx, money, unlockedUtils, equippedUtil } = loadWeaponProgress();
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
        unlockedUtilityIds: unlockedUtils,
        equippedUtilityId: unlockedUtils.includes(equippedUtil) ? equippedUtil : 'grenade',
        utilityCooldownSec: 0,
        activeSlot: 1,
        ammoInMag: WEAPON_CATALOG[selectedIdx].magSize,
        isReloading: false,
        reloadProgress: 0,
        playerKills: 0,
        playerDeaths: 0,
        money,
        maxPlayers: MAX_SERVER_PLAYERS,
        realPlayerCount: 1,
        npcCount: computeNpcCount(1),
        matchTimeRemainingSec: MATCH_DURATION_SEC,
        lobbyPhase: 'intermission',
        phaseTimeRemainingSec: 30,
        selectedMapId: 'neon_arena',
        mapVotes: { neon_arena: 0, desert_base: 0, night_lab: 0 },
        myVotedMap: null,
        activeGameMode: 'ffa',
        localTeam: 'blue',
        modeVotes: { ffa: 0, team: 0, random: 0 },
        myVotedMode: null,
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

export function computeKillReward(isHeadshot: boolean, streak: number): number {
    const base = isHeadshot ? 100 : 50;
    const effectiveStreak = Math.max(1, streak);
    const multiplier = Math.min(2.0, Math.pow(1.15, effectiveStreak - 1));
    return Math.round(base * multiplier);
}
