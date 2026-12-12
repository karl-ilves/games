import * as THREE from 'three';

export type WeaponCategory = 'pistol' | 'smg' | 'shotgun' | 'rifle' | 'sniper' | 'golden';

export interface WeaponDef {
    id: string;
    name: string;
    category: WeaponCategory;
    damage: number;
    fireRateMs: number;
    spread: number;
    pellets: number;
    range: number;
    color: number;
    accentColor: number;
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
    respawnTimer: number;
    position: THREE.Vector3;
    velocity: THREE.Vector3;
    yaw: number;
    fireCooldown: number;
    strafeDir: number;
    strafeTimer: number;
    color: number;
}

export interface GameState {
    started: boolean;
    gameOver: boolean;
    winnerName: string | null;
    playerHp: number;
    playerMaxHp: number;
    playerWeaponIndex: number;
    playerKills: number;
    playerDeaths: number;
    maxPlayers: number;
    activePlayers: number;
    matchTimeSec: number;
    lastKillFeed: string[];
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
