import * as THREE from 'three';
import { AvatarConfig } from '../../shared/avatar/types';

export type WeaponCategory = 'pistol' | 'smg' | 'shotgun' | 'rifle' | 'sniper' | 'golden';
export type WeaponRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic';
export type GameMode = 'gunhub' | 'arena';
export type LobbyPhase = 'intermission' | 'map_vote' | 'pre_match' | 'match_active';
export type MapId = 'neon_arena' | 'desert_base' | 'night_lab';
export type GameModeType = 'ffa' | 'team' | 'random';
export type TeamId = 'blue' | 'red';

export interface MapDef {
    id: MapId;
    name: string;
    description: string;
    color: string;
}

export interface WeaponDef {
    id: string;
    name: string;
    category: WeaponCategory;
    rarity: WeaponRarity;
    damage: number;
    fireRateMs: number;
    spread: number;
    pellets: number;
    range: number;
    bulletSpeed: number;
    magSize: number;
    reloadTimeMs: number;
    color: number;
    accentColor: number;
}

export interface CrateDef {
    id: string;
    name: string;
    price: number;
    color: string;
    lockLabel: string;
    rarityWeights: Record<WeaponRarity, number>;
}

export interface EnemyState {
    id: string;
    name: string;
    isBot: boolean;
    weaponIndex: number;
    hp: number;
    maxHp: number;
    kills: number;
    deaths: number;
    alive: boolean;
    dying: boolean;
    fallProgress: number;
    respawnTimer: number;
    position: THREE.Vector3;
    velocity: THREE.Vector3;
    yaw: number;
    fireCooldown: number;
    strafeDir: number;
    strafeTimer: number;
    color: number;
    team?: TeamId;
}

export interface RemotePlayerState {
    id: string;
    name: string;
    mode: GameMode;
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch?: number;
    weaponIndex: number;
    hp: number;
    alive: boolean;
    isReloading?: boolean;
    isMoving?: boolean;
    kills?: number;
    team?: TeamId;
    avatarConfig?: AvatarConfig;
}

export interface LeaderboardEntry {
    name: string;
    kills: number;
    isLocal: boolean;
}

export type UtilityId = 'grenade' | 'medkit' | 'smoke' | 'molotov' | 'flashbang';

export interface UtilityDefinition {
    id: UtilityId;
    name: string;
    icon: string;
    cooldownSec: number;
    color: string;
    description: string;
}

export interface GameState {
    mode: GameMode;
    started: boolean;
    gameOver: boolean;
    winnerName: string | null;
    playerHp: number;
    playerMaxHp: number;
    selectedStartWeaponIndex: number;
    playerWeaponIndex: number;
    unlockedWeaponIds: string[];
    unlockedUtilityIds: UtilityId[];
    equippedUtilityId: UtilityId;
    utilityCooldownSec: number;
    activeSlot: 1 | 2;
    ammoInMag: number;
    isReloading: boolean;
    reloadProgress: number;
    playerKills: number;
    playerDeaths: number;
    money: number;
    maxPlayers: number;
    realPlayerCount: number;
    npcCount: number;
    matchTimeRemainingSec: number;
    lobbyPhase: LobbyPhase;
    phaseTimeRemainingSec: number;
    selectedMapId: MapId;
    mapVotes: Record<MapId, number>;
    myVotedMap: MapId | null;
    activeGameMode: 'ffa' | 'team';
    localTeam: TeamId;
    modeVotes: Record<GameModeType, number>;
    myVotedMode: GameModeType | null;
    lastKillFeed: string[];
    leaderboard: LeaderboardEntry[];
}

export interface ArenaObstacle {
    x: number;
    y: number;
    z: number;
    w: number;
    h: number;
    d: number;
    box: THREE.Box3;
}
