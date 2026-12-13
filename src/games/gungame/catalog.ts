import { CrateDef, MapDef, WeaponDef, WeaponRarity } from './types';

export const MAX_SERVER_PLAYERS = 20;
export const MATCH_DURATION_SEC = 300; // 5 minutit

export const MAP_CATALOG: MapDef[] = [
    { id: 'neon_arena', name: '1. Neon Cyber Arena', description: 'Symmetrical cyber monolith & flank shields', color: '#38bdf8' },
    { id: 'desert_base', name: '2. Desert Military Base', description: 'Shipping containers, watchtowers & crates', color: '#f59e0b' },
    { id: 'night_lab', name: '3. Night Cyber Lab', description: 'Reactor pods, lab rooms & server racks', color: '#a855f7' },
];

export const GAME_MODE_CATALOG: { id: 'ffa' | 'team' | 'random'; name: string; color: string }[] = [
    { id: 'ffa', name: '1. Free For All', color: '#facc15' },
    { id: 'team', name: '2. Team', color: '#38bdf8' },
    { id: 'random', name: '3. Random', color: '#a855f7' },
];

export const RARITY_META: Record<WeaponRarity, { label: string; color: string }> = {
    common: { label: 'Tavaline', color: '#94a3b8' },
    uncommon: { label: 'Haruldane', color: '#22c55e' },
    rare: { label: 'Väga haruldane', color: '#38bdf8' },
    epic: { label: 'Eepiline', color: '#a855f7' },
    legendary: { label: 'Legendaarne', color: '#facc15' },
    mythic: { label: 'Müütiline', color: '#ef4444' },
};

// 20 relva järjestatud harulduse järgi (Common -> Mythic)
export const WEAPON_CATALOG: WeaponDef[] = [
    // COMMON
    { id: 'glock', name: 'Glock-18', category: 'pistol', rarity: 'common', damage: 34, fireRateMs: 300, spread: 0.014, pellets: 1, range: 75, bulletSpeed: 95, magSize: 15, reloadTimeMs: 1200, color: 0x1e293b, accentColor: 0x94a3b8 },
    { id: 'usp', name: 'USP-S', category: 'pistol', rarity: 'common', damage: 36, fireRateMs: 280, spread: 0.011, pellets: 1, range: 80, bulletSpeed: 100, magSize: 12, reloadTimeMs: 1250, color: 0x334155, accentColor: 0xcbd5e1 },
    { id: 'mac10', name: 'MAC-10', category: 'smg', rarity: 'common', damage: 20, fireRateMs: 95, spread: 0.038, pellets: 1, range: 55, bulletSpeed: 90, magSize: 32, reloadTimeMs: 1500, color: 0x475569, accentColor: 0x94a3b8 },
    // UNCOMMON
    { id: 'deagle', name: 'Desert Eagle', category: 'pistol', rarity: 'uncommon', damage: 55, fireRateMs: 440, spread: 0.01, pellets: 1, range: 90, bulletSpeed: 115, magSize: 7, reloadTimeMs: 1450, color: 0xe2e8f0, accentColor: 0x22c55e },
    { id: 'mp5', name: 'MP5-SD', category: 'smg', rarity: 'uncommon', damage: 24, fireRateMs: 105, spread: 0.026, pellets: 1, range: 65, bulletSpeed: 98, magSize: 30, reloadTimeMs: 1600, color: 0x0f172a, accentColor: 0x22c55e },
    { id: 'ump45', name: 'UMP-45', category: 'smg', rarity: 'uncommon', damage: 28, fireRateMs: 130, spread: 0.022, pellets: 1, range: 70, bulletSpeed: 102, magSize: 25, reloadTimeMs: 1550, color: 0x1e293b, accentColor: 0x4ade80 },
    { id: 'shotgun', name: 'Nova Pumppüss', category: 'shotgun', rarity: 'uncommon', damage: 20, fireRateMs: 700, spread: 0.075, pellets: 6, range: 40, bulletSpeed: 88, magSize: 8, reloadTimeMs: 1850, color: 0x78350f, accentColor: 0x22c55e },
    // RARE
    { id: 'p90', name: 'P90 Neon', category: 'smg', rarity: 'rare', damage: 25, fireRateMs: 85, spread: 0.024, pellets: 1, range: 72, bulletSpeed: 110, magSize: 50, reloadTimeMs: 1800, color: 0x0c4a6e, accentColor: 0x38bdf8 },
    { id: 'spas12', name: 'SPAS-12 Taktikaline', category: 'shotgun', rarity: 'rare', damage: 24, fireRateMs: 560, spread: 0.068, pellets: 7, range: 44, bulletSpeed: 95, magSize: 8, reloadTimeMs: 1750, color: 0x1e293b, accentColor: 0x38bdf8 },
    { id: 'famas', name: 'FAMAS Burst', category: 'rifle', rarity: 'rare', damage: 32, fireRateMs: 125, spread: 0.017, pellets: 1, range: 95, bulletSpeed: 125, magSize: 25, reloadTimeMs: 1650, color: 0x172554, accentColor: 0x38bdf8 },
    { id: 'ak47', name: 'AK-47', category: 'rifle', rarity: 'rare', damage: 38, fireRateMs: 135, spread: 0.019, pellets: 1, range: 105, bulletSpeed: 132, magSize: 30, reloadTimeMs: 1800, color: 0x92400e, accentColor: 0x38bdf8 },
    // EPIC
    { id: 'm4a1', name: 'M4A1-S Cyber', category: 'rifle', rarity: 'epic', damage: 36, fireRateMs: 112, spread: 0.012, pellets: 1, range: 110, bulletSpeed: 138, magSize: 30, reloadTimeMs: 1650, color: 0x0f172a, accentColor: 0xa855f7 },
    { id: 'scar', name: 'SCAR-L Eliit', category: 'rifle', rarity: 'epic', damage: 42, fireRateMs: 130, spread: 0.011, pellets: 1, range: 115, bulletSpeed: 142, magSize: 30, reloadTimeMs: 1700, color: 0x581c87, accentColor: 0xc084fc },
    { id: 'aug', name: 'AUG A3 Optika', category: 'rifle', rarity: 'epic', damage: 39, fireRateMs: 118, spread: 0.01, pellets: 1, range: 120, bulletSpeed: 145, magSize: 30, reloadTimeMs: 1750, color: 0x3b0764, accentColor: 0xa855f7 },
    { id: 'ssg08', name: 'SSG-08 Scout', category: 'sniper', rarity: 'epic', damage: 85, fireRateMs: 820, spread: 0.003, pellets: 1, range: 155, bulletSpeed: 185, magSize: 10, reloadTimeMs: 1900, color: 0x312e81, accentColor: 0xa855f7 },
    // LEGENDARY
    { id: 'awp', name: 'AWP Draakon', category: 'sniper', rarity: 'legendary', damage: 100, fireRateMs: 980, spread: 0.002, pellets: 1, range: 170, bulletSpeed: 205, magSize: 5, reloadTimeMs: 2100, color: 0x14532d, accentColor: 0xfacc15 },
    { id: 'vector', name: 'Kriss Vector Kuld', category: 'smg', rarity: 'legendary', damage: 30, fireRateMs: 70, spread: 0.016, pellets: 1, range: 85, bulletSpeed: 140, magSize: 40, reloadTimeMs: 1400, color: 0x713f12, accentColor: 0xfacc15 },
    { id: 'barrett', name: 'Barrett .50 Cal', category: 'sniper', rarity: 'legendary', damage: 120, fireRateMs: 1100, spread: 0.001, pellets: 1, range: 190, bulletSpeed: 225, magSize: 5, reloadTimeMs: 2200, color: 0x422006, accentColor: 0xfacc15 },
    // MYTHIC
    { id: 'plasma_rifle', name: 'Plasma Ründepüss', category: 'rifle', rarity: 'mythic', damage: 48, fireRateMs: 95, spread: 0.007, pellets: 1, range: 140, bulletSpeed: 175, magSize: 40, reloadTimeMs: 1350, color: 0x7f1d1d, accentColor: 0xef4444 },
    { id: 'golden_gun', name: 'Kuldne Kuningas', category: 'golden', rarity: 'mythic', damage: 125, fireRateMs: 320, spread: 0.003, pellets: 1, range: 150, bulletSpeed: 185, magSize: 8, reloadTimeMs: 1200, color: 0xfacc15, accentColor: 0xef4444 },
];

export const CRATE_CATALOG: CrateDef[] = [
    {
        id: 'common_crate',
        name: '📦 Tavaline Crate',
        price: 150,
        color: '#94a3b8',
        lockLabel: 'Lihtne lukk (Tavaline / Haruldane)',
        rarityWeights: { common: 45, uncommon: 38, rare: 14, epic: 3, legendary: 0, mythic: 0 },
    },
    {
        id: 'tactical_crate',
        name: '🔷 Taktikaline Crate',
        price: 350,
        color: '#38bdf8',
        lockLabel: 'Keskmine lukk (Haruldane / Eepiline)',
        rarityWeights: { common: 10, uncommon: 30, rare: 38, epic: 18, legendary: 4, mythic: 0 },
    },
    {
        id: 'epic_crate',
        name: '🔮 Eepiline Crate',
        price: 700,
        color: '#a855f7',
        lockLabel: 'Tugev lukk (Eepiline / Legendaarne)',
        rarityWeights: { common: 0, uncommon: 10, rare: 30, epic: 40, legendary: 17, mythic: 3 },
    },
    {
        id: 'mythic_crate',
        name: '👑 Müütiline Crate',
        price: 1500,
        color: '#ef4444',
        lockLabel: 'Kõrgeim lukk (Legendaarne / Müütiline)',
        rarityWeights: { common: 0, uncommon: 0, rare: 12, epic: 33, legendary: 38, mythic: 17 },
    },
];

export const BOT_NAMES: string[] = [
    'Kobra', 'Välk', 'Torm', 'Hundikütt', 'Külm', 'SnaipriMees', 'Raketike', 'Varju', 'Terav',
    'Kull', 'Tiiger', 'Piraat', 'Ninja', 'Sparta', 'Komeet', 'Draakon', 'Fantoom', 'Leek', 'Karu',
];

export const BOT_COLORS: number[] = [
    0xef4444, 0x3b82f6, 0x10b981, 0xf59e0b, 0x8b5cf6,
    0xec4899, 0x06b6d4, 0x84cc16, 0xf97316, 0x6366f1,
];

export const UTILITY_CATALOG: { id: 'grenade' | 'medkit' | 'smoke' | 'molotov' | 'flashbang'; name: string; icon: string; cooldownSec: number; color: string; description: string }[] = [
    { id: 'grenade', name: 'Grenade', icon: '💣', cooldownSec: 30, color: '#ef4444', description: 'Explodes for heavy area damage (30s CD)' },
    { id: 'medkit', name: 'Medkit', icon: '🩹', cooldownSec: 60, color: '#22c55e', description: 'Restores +60 HP instantly (60s CD)' },
    { id: 'smoke', name: 'Smoke Grenade', icon: '💨', cooldownSec: 30, color: '#94a3b8', description: 'Creates a thick smoke screen for 8s (30s CD)' },
    { id: 'molotov', name: 'Molotov', icon: '🔥', cooldownSec: 30, color: '#f97316', description: 'Burns enemies in fire zone for 6s (30s CD)' },
    { id: 'flashbang', name: 'Flashbang', icon: '⚡', cooldownSec: 30, color: '#facc15', description: 'Blinds & stuns nearby enemies (30s CD)' },
];
