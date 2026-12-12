import { supabase } from '../lib/supabase';
import { friendService } from './friends/friendService';
import { getCurrentUserProfile, isPlayardOwner } from '../auth';
import { setUserPlusTier } from './plusMembership';

function isTestMode(): boolean {
    if (typeof window !== 'undefined') {
        if ((window as any).__PLAYARD_TEST_MODE__) return true;
        if (navigator.webdriver) return true;
    }
    return false;
}

export function generateUUID(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = Math.random() * 16 | 0;
        const v = c === 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
    });
}

export function isValidUUID(id: string): boolean {
    if (!id || typeof id !== 'string') return false;
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
}

export interface YardData {
    yards: number;
    playCoins?: number;
    streak: number; // 0 to 7
    lastClaimTimestamp: number; // ms
    inventory: string[];
    redeemedCodes: string[];
    transactions: {
        id: string;
        amount: number;
        type: 'earn' | 'spend' | 'bonus' | 'claim' | 'promo' | 'admin_grant';
        reason: string;
        timestamp: number;
    }[];
}

export interface AdminYardLog {
    id: string;
    adminEmail: string;
    targetUsername: string;
    amount: number;
    reason: string;
    timestamp: number;
}

export interface CodeRedemptionEntry {
    id: string;
    code: string;
    amount: number;
    username: string;
    email?: string;
    timestamp: number;
}

export interface CreatedGame {
    id: string;
    userId?: string;
    creatorUsername: string;
    title: string;
    description: string;
    category: string;
    thumbnail?: string;
    sceneData: any;
    status: 'pending_review' | 'approved' | 'rejected' | 'changes_requested';
    feedback?: string;
    plays: number;
    maxPlayers?: number;
    minAge?: number;
    ageRating?: string;
    platforms?: {
        phone: boolean;
        controller: boolean;
        pc: boolean;
        vr: boolean;
    };
    playDevices?: string[]; // e.g. ['phone', 'controller', 'pc']
    cheatersPolicy?: any;
    genre?: string; // Obby / Parkuur, Võidusõit, Võitlus, Rollimäng, Horror, Mõistatus / Seiklus, Liivakast / Sandbox
    access?: 'public' | 'friends' | 'private'; // Avalik, Ainult sõbrad, Privaatne
    priceType?: 'free' | 'paid'; // Tasuta või Tasuline
    entryPricePbx?: number; // Sissepääsu hind PlayBuxides (nt 50 PBX)
    chatEnabled?: boolean; // Serveri chat: true (on) / false (off)
    chatBannedWords?: string; // Keelatud sõnad komadega eraldatuna
    mobileControlType?: 'joystick' | 'dpad'; // Telefoni juhtimine: joystick (liigutatav juhtkang) või nooled (dpad)
    createdAt: number;
    updatedAt: number;
}

export type CustomShapeType =
    | 'box'
    | 'wedge'
    | 'cylinder'
    | 'pyramid'
    | 'dome'
    | 'sphere'
    | 'cone'
    | 'torus'
    | 'capsule'
    | 'diamond'
    | 'hexagon'
    | 'star'
    | 'heart'
    | 'stairs'
    | 'pipe';

export interface CustomShapePart {
    id: string;
    shapeType: CustomShapeType;
    width: number;
    height: number;
    depth: number;
    topElevation?: number;
    color: string;
    position: { x: number; y: number; z: number };
    rotationY?: number;
}

export interface PlayerCreatedItem {
    id: string;
    name: string;
    creatorUsername: string;
    icon: string;
    category: 'custom';
    shapeType: CustomShapeType;
    color: string;
    modelData: {
        width: number;
        height: number;
        depth: number;
        topElevation?: number;
        faceOffsets?: { [key: string]: number };
        isHazard?: boolean;
        isHeal?: boolean;
        isBoost?: boolean;
        parts?: CustomShapePart[];
        isHoldable?: boolean;
        inHandAtStart?: boolean;
        costsPbx?: boolean;
        pbxPrice?: number;
    };
    isHoldable?: boolean;
    inHandAtStart?: boolean;
    costsPbx?: boolean;
    pbxPrice?: number;
    isPublished?: boolean;
    createdAt: number;
}

export interface PlatformUpdate {
    id: string;
    title: string;
    version: string;
    content: string;
    authorEmail: string;
    authorName: string;
    recipientEmail: string;
    createdAt: number;
}

export interface RecentlyPlayedGame {
    id: string;
    title: string;
    description: string;
    url: string;
    icon: string;
    badgeText?: string;
    badgeColor?: string;
    lastPlayed: number;
}

const PRIMARY_STORAGE_KEY = 'playard_yards_data';
const STORAGE_PREFIX = 'playard_yards_';
const ADMIN_LOGS_KEY = 'playard_admin_yard_logs';
const GAMES_STORAGE_KEY = 'playard_user_created_games';
const CODE_REDEMPTIONS_STORAGE_KEY = 'playard_code_redemptions_global';
const PLATFORM_UPDATES_KEY = 'playard_platform_updates';
const RECENTLY_PLAYED_STORAGE_KEY = 'playard_recently_played_games';
const DELETED_GAMES_KEY = 'playard_deleted_game_ids';
const MY_CREATED_GAMES_KEY = 'playard_my_created_game_ids';

const MS_IN_24_HOURS = 24 * 60 * 60 * 1000;
const MS_IN_48_HOURS = 48 * 60 * 60 * 1000;

const DAILY_STREAK_REWARD = 100;
const DAY_7_JACKPOT_REWARD = 500;

export const PROMO_CODES: Record<string, number> = {
    'A380': 3800,
    'SKYAVIATION2': 250,
    'PLAYARD2026': 500,
    'YARDS1000': 1000,
    'YOUTUBE': 100,
    'ADMINSPECIAL': 2000,
    'CREATOR': 300
};

class YardService {
    private data: YardData;
    private currentUserId: string | null = null;
    private currentUserUsername: string | null = null;
    private currentUserEmail: string | null = null;
    private listeners: Array<(data: YardData) => void> = [];

    constructor() {
        // Load cached profile so admin check works on game subpages too
        try {
            const profRaw = localStorage.getItem('playard_current_user_profile');
            if (profRaw) {
                const prof = JSON.parse(profRaw);
                this.currentUserId = prof.id || null;
                this.currentUserUsername = prof.username || null;
                this.currentUserEmail = prof.email || null;
            }
        } catch (e) {}
        this.data = this.loadLocalData();
        this.initStorageListener();
        this.initAuthAndSync();
    }

    private getUserStorageKeys(): string[] {
        const keys: string[] = [];
        if (this.currentUserId) keys.push(`${STORAGE_PREFIX}user_${this.currentUserId}`);
        if (this.currentUserUsername) keys.push(`${STORAGE_PREFIX}user_${this.currentUserUsername.toLowerCase()}`);
        if (this.currentUserEmail) keys.push(`${STORAGE_PREFIX}user_${this.currentUserEmail.toLowerCase()}`);
        return keys;
    }

    private loadLocalData(): YardData {
        try {
            const userKeys = this.getUserStorageKeys();
            for (const key of userKeys) {
                const raw = localStorage.getItem(key);
                if (raw) {
                    const parsed = JSON.parse(raw);
                    if (typeof parsed.yards === 'number') {
                        return {
                            yards: parsed.yards,
                            playCoins: typeof parsed.playCoins === 'number' ? parsed.playCoins : 0,
                            streak: typeof parsed.streak === 'number' ? parsed.streak : 0,
                            lastClaimTimestamp: typeof parsed.lastClaimTimestamp === 'number' ? parsed.lastClaimTimestamp : 0,
                            inventory: Array.isArray(parsed.inventory) ? parsed.inventory : [],
                            redeemedCodes: Array.isArray(parsed.redeemedCodes) ? parsed.redeemedCodes : [],
                            transactions: Array.isArray(parsed.transactions) ? parsed.transactions : []
                        };
                    }
                }
            }

            const raw = localStorage.getItem(PRIMARY_STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                return {
                    yards: typeof parsed.yards === 'number' ? parsed.yards : 0,
                    playCoins: typeof parsed.playCoins === 'number' ? parsed.playCoins : 0,
                    streak: typeof parsed.streak === 'number' ? parsed.streak : 0,
                    lastClaimTimestamp: typeof parsed.lastClaimTimestamp === 'number' ? parsed.lastClaimTimestamp : 0,
                    inventory: Array.isArray(parsed.inventory) ? parsed.inventory : [],
                    redeemedCodes: Array.isArray(parsed.redeemedCodes) ? parsed.redeemedCodes : [],
                    transactions: Array.isArray(parsed.transactions) ? parsed.transactions : []
                };
            }
        } catch (e) {
            console.warn('Failed to parse YardData from storage:', e);
        }

        const isInfinite = this.hasInfiniteYards();
        return {
            yards: isInfinite ? 999999999 : 0,
            playCoins: 0,
            streak: 0,
            lastClaimTimestamp: 0,
            inventory: [],
            redeemedCodes: [],
            transactions: []
        };
    }

    private saveLocally(data: YardData) {
        this.data = data;
        try {
            const raw = JSON.stringify(data);
            localStorage.setItem(PRIMARY_STORAGE_KEY, raw);
            const userKeys = this.getUserStorageKeys();
            userKeys.forEach(k => localStorage.setItem(k, raw));
        } catch (e) {
            console.warn('Could not save YardData locally:', e);
        }
        this.notifyListeners();
    }

    private initStorageListener() {
        window.addEventListener('storage', (e) => {
            const userKeys = this.getUserStorageKeys();
            if (e.key === PRIMARY_STORAGE_KEY || (e.key && userKeys.includes(e.key))) {
                if (e.newValue) {
                    try {
                        const parsed = JSON.parse(e.newValue);
                        this.data = {
                            yards: typeof parsed.yards === 'number' ? parsed.yards : 0,
                            streak: typeof parsed.streak === 'number' ? parsed.streak : 0,
                            lastClaimTimestamp: typeof parsed.lastClaimTimestamp === 'number' ? parsed.lastClaimTimestamp : 0,
                            inventory: Array.isArray(parsed.inventory) ? parsed.inventory : [],
                            redeemedCodes: Array.isArray(parsed.redeemedCodes) ? parsed.redeemedCodes : [],
                            transactions: Array.isArray(parsed.transactions) ? parsed.transactions : []
                        };
                        this.notifyListeners();
                    } catch (err) {
                        console.error(err);
                    }
                }
            }
        });
    }

    public onUserLogout() {
        if (this.currentUserId || this.currentUserUsername || this.currentUserEmail) {
            // Save state under all user identifiers before resetting to guest 0
            const raw = JSON.stringify(this.data);
            const userKeys = this.getUserStorageKeys();
            userKeys.forEach(k => localStorage.setItem(k, raw));
            this.saveToCloud();
        }

        this.currentUserId = null;
        this.currentUserUsername = null;
        this.currentUserEmail = null;

        // Guest mode resets strictly to 0
        this.data = {
            yards: 0,
            streak: 0,
            lastClaimTimestamp: 0,
            inventory: [],
            redeemedCodes: [],
            transactions: []
        };
        localStorage.setItem(PRIMARY_STORAGE_KEY, JSON.stringify(this.data));
        this.notifyListeners();
    }

    public async onUserLogin(userId: string, username?: string, email?: string) {
        this.currentUserId = userId;
        this.currentUserUsername = username || null;
        this.currentUserEmail = email || null;

        let maxFoundYards = 0;
        let bestData: YardData | null = null;

        const candidateKeys = [
            `${STORAGE_PREFIX}user_${userId}`,
            username ? `${STORAGE_PREFIX}user_${username.toLowerCase()}` : '',
            email ? `${STORAGE_PREFIX}user_${email.toLowerCase()}` : '',
            userId.includes('@') ? `${STORAGE_PREFIX}user_${userId.toLowerCase()}` : ''
        ].filter(Boolean);

        for (const k of candidateKeys) {
            const raw = localStorage.getItem(k);
            if (raw) {
                try {
                    const parsed = JSON.parse(raw);
                    if (typeof parsed.yards === 'number' && (bestData === null || parsed.yards >= maxFoundYards)) {
                        maxFoundYards = parsed.yards;
                        bestData = {
                            yards: parsed.yards,
                            streak: typeof parsed.streak === 'number' ? parsed.streak : 0,
                            lastClaimTimestamp: typeof parsed.lastClaimTimestamp === 'number' ? parsed.lastClaimTimestamp : 0,
                            inventory: Array.isArray(parsed.inventory) ? parsed.inventory : [],
                            redeemedCodes: Array.isArray(parsed.redeemedCodes) ? parsed.redeemedCodes : [],
                            transactions: Array.isArray(parsed.transactions) ? parsed.transactions : []
                        };
                    }
                } catch (e) {}
            }
        }

        if (bestData) {
            this.data = bestData;
        } else {
            this.data = {
                yards: 0,
                streak: 0,
                lastClaimTimestamp: 0,
                inventory: [],
                redeemedCodes: [],
                transactions: []
            };
        }

        if (this.hasInfiniteYards(username)) {
            this.data.yards = 999999999;
        }

        this.saveLocally(this.data);
        await this.syncWithCloud(userId);
    }

    private async initAuthAndSync() {
        if (!supabase || isTestMode()) return;
        try {
            // 1. Initial Session Check
            const { data: { session } } = await supabase.auth.getSession();
            if (session?.user?.id) {
                await this.onUserLogin(session.user.id, session.user.user_metadata?.username, session.user.email);
            }

            // 2. Listen to login / logout events
            supabase.auth.onAuthStateChange(async (_event, newSession) => {
                if (newSession?.user?.id) {
                    await this.onUserLogin(newSession.user.id, newSession.user.user_metadata?.username, newSession.user.email);
                } else {
                    const currentProfRaw = localStorage.getItem('playard_current_user_profile');
                    if (!currentProfRaw) {
                        this.onUserLogout();
                    }
                }
            });
        } catch (e) {
            console.warn('Auth sync initialization error:', e);
        }
    }

    private async syncWithCloud(userId: string) {
        if (!supabase || !userId || isTestMode()) return;
        try {
            // Check if userId is a valid UUID, otherwise try looking it up by username or email
            let queryId = userId;
            const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
            if (!uuidRegex.test(queryId)) {
                if (this.isOwnerUser()) {
                    queryId = '5cc22da5-ea52-4623-8978-09a2c33bc5b2';
                } else if (this.currentUserEmail?.toLowerCase() === 'grx@trenet.ee') {
                    queryId = '6e8aeb96-7959-4000-8beb-c2077ca31952';
                } else if (this.currentUserUsername) {
                    const { data: profRow } = await supabase
                        .from('profiles')
                        .select('id')
                        .ilike('username', this.currentUserUsername)
                        .single();
                    if (profRow?.id && uuidRegex.test(profRow.id)) {
                        queryId = profRow.id;
                    }
                }
            }

            if (!uuidRegex.test(queryId)) {
                // If not a UUID, cannot query user_yards directly
                return;
            }

            // Update currentUserId if we resolved a better UUID
            this.currentUserId = queryId;

            const { data: yardRecord, error: yardErr } = await supabase
                .from('user_yards')
                .select('*')
                .eq('user_id', queryId)
                .single();

            if (yardRecord && !yardErr && typeof yardRecord.yards === 'number') {
                const cloudInventory = Array.isArray(yardRecord.inventory) ? yardRecord.inventory : [];
                // Merge cloud inventory with local inventory so no purchases are lost
                const mergedInventory = Array.from(new Set([...this.data.inventory, ...cloudInventory]));
                this.data.inventory = mergedInventory;

                if (this.hasInfiniteYards()) {
                    this.data.yards = 999999999;
                } else if (yardRecord.yards >= this.data.yards) {
                    this.data.yards = yardRecord.yards;
                    this.data.streak = yardRecord.streak ?? this.data.streak;
                    this.data.lastClaimTimestamp = yardRecord.last_claim_timestamp ?? this.data.lastClaimTimestamp;
                }

                // Restore game progress encoded in inventory metadata
                this.restoreCrossGameMetadata(mergedInventory);

                // Fetch user saved games from cloud
                if (this.currentUserUsername) {
                    await this.fetchUserSavedGamesFromCloud(this.currentUserUsername);
                }

                this.saveLocally(this.data);
                this.notifyListeners();

                // If local had more yards than cloud, push the higher local yards back to cloud
                if (this.data.yards > yardRecord.yards || this.isOwnerUser()) {
                    await this.saveToCloud();
                }
            } else {
                if (this.currentUserUsername) {
                    await this.fetchUserSavedGamesFromCloud(this.currentUserUsername);
                }
                const { data: progRecord } = await supabase
                    .from('user_progress')
                    .select('yards')
                    .eq('user_id', queryId)
                    .single();

                if (progRecord && typeof progRecord.yards === 'number') {
                    if (progRecord.yards >= this.data.yards) {
                        this.data.yards = progRecord.yards;
                        this.saveLocally(this.data);
                        this.notifyListeners();
                    } else {
                        await this.saveToCloud();
                    }
                } else {
                    await this.saveToCloud();
                }
            }
        } catch (err) {
            console.warn('Could not sync yards from cloud:', err);
        }
    }

    private restoreCrossGameMetadata(inventory: string[]) {
        try {
            const isOwner = this.isOwnerUser();
            for (const item of inventory) {
                if (item.startsWith('meta_train_money:')) {
                    const val = parseInt(item.replace('meta_train_money:', ''), 10);
                    if (!isNaN(val)) {
                        const finalVal = isOwner ? Math.max(val, 100000) : val;
                        const cur = parseInt(localStorage.getItem('playard_train_money') || '0', 10);
                        if (finalVal > cur || isOwner) {
                            localStorage.setItem('playard_train_money', finalVal.toString());
                            localStorage.setItem('rongimäng', finalVal.toString());
                            localStorage.setItem('ronginäng', finalVal.toString());
                        }
                    }
                } else if (item.startsWith('meta_war_money:')) {
                    const val = parseInt(item.replace('meta_war_money:', ''), 10);
                    if (!isNaN(val)) {
                        const cur = parseInt(localStorage.getItem('playard_war_game_money') || '0', 10);
                        if (val > cur) {
                            localStorage.setItem('playard_war_game_money', val.toString());
                        }
                    }
                } else if (item.startsWith('meta_racing_save:')) {
                    try {
                        const racingJson = item.replace('meta_racing_save:', '');
                        const parsed = JSON.parse(racingJson);
                        if (parsed && typeof parsed === 'object') {
                            localStorage.setItem('racingSave', racingJson);
                            if (this.currentUserUsername) {
                                localStorage.setItem(`playard_racingSave_user_${this.currentUserUsername.toLowerCase()}`, racingJson);
                            }
                            if (this.currentUserId) {
                                localStorage.setItem(`playard_racingSave_user_${this.currentUserId}`, racingJson);
                            }
                        }
                    } catch (e) {}
                } else if (item.startsWith('meta_plus_tier:')) {
                    try {
                        const tier = item.replace('meta_plus_tier:', '') as any;
                        if (tier && this.currentUserUsername) {
                            setUserPlusTier(this.currentUserUsername, tier);
                        }
                    } catch (e) {}
                } else if (item.startsWith('meta_ai_tier:')) {
                    try {
                        const tier = item.replace('meta_ai_tier:', '');
                        if (tier === 'VIP' || tier === 'PLUS' || tier === 'PRO') {
                            const subData = {
                                tier,
                                subscribedAt: Date.now(),
                                expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000
                            };
                            localStorage.setItem('playard_ai_tier_subscription', JSON.stringify(subData));
                            if (tier === 'VIP' || isOwner) {
                                localStorage.setItem('playard_ai_selected_model', 'playard_game_ai_1_1');
                            }
                            window.dispatchEvent(new CustomEvent('playard_ai_tier_changed', { detail: { tier } }));
                        }
                    } catch (e) {}
                } else if (item.startsWith('meta_avatar_config:')) {
                    try {
                        const avatarJson = item.replace('meta_avatar_config:', '');
                        const parsed = JSON.parse(avatarJson);
                        if (parsed && typeof parsed === 'object') {
                            const uKey = this.currentUserId || 'guest';
                            localStorage.setItem(`playard_avatar_config_${uKey}`, avatarJson);
                            if (this.currentUserUsername) {
                                localStorage.setItem(`playard_avatar_config_${this.currentUserUsername.toLowerCase()}`, avatarJson);
                            }
                            localStorage.setItem('playard_avatar_config_guest', avatarJson);
                            const avService = (window as any).playardAvatar;
                            if (avService && typeof avService.applyConfigFromCloud === 'function') {
                                avService.applyConfigFromCloud(parsed);
                            }
                        }
                    } catch (e) {}
                }
            }

            // Restore AI Tier if inventory contains tier flags
            if (inventory.includes('ai_tier_vip') || isOwner) {
                const subData = { tier: 'VIP', subscribedAt: Date.now(), expiresAt: Date.now() + 365 * 24 * 60 * 60 * 1000 };
                localStorage.setItem('playard_ai_tier_subscription', JSON.stringify(subData));
                localStorage.setItem('playard_ai_selected_model', 'playard_game_ai_1_1');
                window.dispatchEvent(new CustomEvent('playard_ai_tier_changed', { detail: { tier: 'VIP' } }));
            } else if (inventory.includes('ai_tier_plus')) {
                const subData = { tier: 'PLUS', subscribedAt: Date.now(), expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000 };
                localStorage.setItem('playard_ai_tier_subscription', JSON.stringify(subData));
                window.dispatchEvent(new CustomEvent('playard_ai_tier_changed', { detail: { tier: 'PLUS' } }));
            } else if (inventory.includes('ai_tier_pro')) {
                const subData = { tier: 'PRO', subscribedAt: Date.now(), expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000 };
                localStorage.setItem('playard_ai_tier_subscription', JSON.stringify(subData));
                window.dispatchEvent(new CustomEvent('playard_ai_tier_changed', { detail: { tier: 'PRO' } }));
            }
        } catch (e) {}
    }

    public mergeCloudInventory(items: string[]) {
        if (!Array.isArray(items)) return;
        let changed = false;
        items.forEach(it => {
            if (!this.data.inventory.includes(it)) {
                this.data.inventory.push(it);
                changed = true;
            }
        });
        if (changed) {
            this.saveLocally(this.data);
        }
    }

    public async saveToCloud() {
        if (!supabase || isTestMode()) return;
        try {
            const { data: { session } } = await supabase.auth.getSession();
            let targetUserId = session?.user?.id;
            const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

            if (!targetUserId && this.currentUserId && uuidRegex.test(this.currentUserId)) {
                targetUserId = this.currentUserId;
            }

            if (!targetUserId && this.isOwnerUser()) {
                targetUserId = '5cc22da5-ea52-4623-8978-09a2c33bc5b2';
            }

            if (targetUserId && uuidRegex.test(targetUserId)) {
                const isOwner = this.isOwnerUser();

                // If owner, guarantee VIP AI and infinite items
                if (isOwner) {
                    if (!this.data.inventory.includes('ai_tier_vip')) {
                        this.data.inventory.push('ai_tier_vip');
                    }
                    if (!this.data.inventory.includes('owner_vip_pass')) {
                        this.data.inventory.push('owner_vip_pass');
                    }
                }

                // Ensure current game progress is represented in inventory metadata
                const trainMoney = localStorage.getItem('playard_train_money') || localStorage.getItem('rongimäng') || (isOwner ? '100000' : null);
                if (trainMoney) {
                    const trainMeta = `meta_train_money:${trainMoney}`;
                    this.data.inventory = this.data.inventory.filter(i => !i.startsWith('meta_train_money:'));
                    this.data.inventory.push(trainMeta);
                }

                const warMoney = localStorage.getItem('playard_war_game_money');
                if (warMoney) {
                    const warMeta = `meta_war_money:${warMoney}`;
                    this.data.inventory = this.data.inventory.filter(i => !i.startsWith('meta_war_money:'));
                    this.data.inventory.push(warMeta);
                }

                // Ensure current avatar configuration is represented in inventory metadata
                const uKey = targetUserId || this.currentUserId || 'guest';
                const rawAvatar = localStorage.getItem(`playard_avatar_config_${uKey}`) ||
                                  (this.currentUserUsername ? localStorage.getItem(`playard_avatar_config_${this.currentUserUsername.toLowerCase()}`) : null) ||
                                  localStorage.getItem('playard_avatar_config_guest');
                if (rawAvatar) {
                    const avatarMeta = `meta_avatar_config:${rawAvatar}`;
                    this.data.inventory = this.data.inventory.filter(i => !i.startsWith('meta_avatar_config:'));
                    this.data.inventory.push(avatarMeta);
                }

                // Ensure Racing Simulator save is represented in metadata
                const racingSave = localStorage.getItem('racingSave') ||
                                   (this.currentUserUsername ? localStorage.getItem(`playard_racingSave_user_${this.currentUserUsername.toLowerCase()}`) : null) ||
                                   localStorage.getItem(`playard_racingSave_user_${uKey}`);
                if (racingSave) {
                    const racingMeta = `meta_racing_save:${racingSave}`;
                    this.data.inventory = this.data.inventory.filter(i => !i.startsWith('meta_racing_save:'));
                    this.data.inventory.push(racingMeta);
                }

                // Ensure Plus membership tier is represented
                if (this.currentUserUsername) {
                    try {
                        const plusRaw = localStorage.getItem('playard_plus_memberships');
                        if (plusRaw) {
                            const plusMap = JSON.parse(plusRaw);
                            const tier = plusMap[this.currentUserUsername.toLowerCase()];
                            if (tier) {
                                const plusMeta = `meta_plus_tier:${tier}`;
                                this.data.inventory = this.data.inventory.filter(i => !i.startsWith('meta_plus_tier:'));
                                this.data.inventory.push(plusMeta);
                            }
                        }
                    } catch (e) {}
                }

                // Ensure AI tier subscription is represented
                try {
                    const aiTierRaw = localStorage.getItem('playard_ai_tier_subscription');
                    if (aiTierRaw) {
                        const parsedAi = JSON.parse(aiTierRaw);
                        if (parsedAi?.tier) {
                            const aiMeta = `meta_ai_tier:${parsedAi.tier}`;
                            this.data.inventory = this.data.inventory.filter(i => !i.startsWith('meta_ai_tier:'));
                            this.data.inventory.push(aiMeta);
                        }
                    } else if (isOwner) {
                        this.data.inventory = this.data.inventory.filter(i => !i.startsWith('meta_ai_tier:'));
                        this.data.inventory.push('meta_ai_tier:VIP');
                    }
                } catch (e) {}

                const payload = {
                    user_id: targetUserId,
                    yards: this.hasInfiniteYards() ? 999999999 : this.data.yards,
                    streak: this.data.streak,
                    last_claim_timestamp: this.data.lastClaimTimestamp,
                    inventory: this.data.inventory,
                    updated_at: new Date().toISOString()
                };

                await supabase.from('user_yards').upsert(payload);
                try {
                    await supabase.from('user_progress').upsert({
                        user_id: targetUserId,
                        yards: this.hasInfiniteYards() ? 999999999 : this.data.yards
                    });
                } catch (e) {}
            }
        } catch (err) {
            console.warn('Could not save yards to account cloud:', err);
        }
    }

    private isOwnerUser(): boolean {
        let email = this.currentUserEmail;
        let username = this.currentUserUsername;
        if (!email || !username) {
            try {
                const profRaw = localStorage.getItem('playard_current_user_profile');
                if (profRaw) {
                    const prof = JSON.parse(profRaw);
                    email = email || prof.email || null;
                    username = username || prof.username || null;
                }
            } catch (e) {}
        }
        if (isPlayardOwner(email) || isPlayardOwner(username)) return true;
        const cleanEmail = (email || '').trim().toLowerCase();
        const cleanUser = (username || '').trim().toLowerCase();
        return cleanEmail === '1karl.ilves@gmail.com' || cleanEmail === '1karl.ilves@gmailo.com' || cleanEmail === '1karl.iles@gmail.com' || cleanUser === 'playard owner' || cleanUser === 'playard owner ✔';
    }

    private isMinionBananaUser(targetUsername?: string | null): boolean {
        if (targetUsername) {
            const clean = targetUsername.trim().toLowerCase();
            if (clean === 'minionbanana0_0' || clean === 'minionbanana0_0@gmail.com' || clean.includes('minionbanana0_0')) {
                return true;
            }
        }
        let username = this.currentUserUsername;
        let email = this.currentUserEmail;
        if (!username || !email) {
            try {
                const profRaw = localStorage.getItem('playard_current_user_profile');
                if (profRaw) {
                    const prof = JSON.parse(profRaw);
                    username = username || prof.username || null;
                    email = email || prof.email || null;
                }
            } catch (e) {}
        }
        const cleanUser = (username || '').trim().toLowerCase();
        if (cleanUser === 'minionbanana0_0') return true;
        const cleanEmail = (email || '').trim().toLowerCase();
        if (cleanEmail === 'minionbanana0_0@gmail.com' || cleanEmail.includes('minionbanana0_0')) return true;
        return false;
    }

    public hasInfiniteYards(targetUsername?: string | null): boolean {
        return this.isOwnerUser() || this.isMinionBananaUser(targetUsername);
    }

    public getYards(targetUsername?: string | null): number {
        if (this.hasInfiniteYards(targetUsername)) {
            return 999999999;
        }
        if (targetUsername && (!this.currentUserUsername || targetUsername.toLowerCase() !== this.currentUserUsername.toLowerCase())) {
            try {
                const keys = [
                    `${STORAGE_PREFIX}user_${targetUsername.toLowerCase()}`,
                    `playard_storage_user_${targetUsername.toLowerCase()}`
                ];
                for (const key of keys) {
                    const raw = localStorage.getItem(key);
                    if (raw) {
                        const parsed = JSON.parse(raw);
                        if (typeof parsed.yards === 'number') {
                            return parsed.yards;
                        }
                    }
                }
                return 0;
            } catch (e) {
                return 0;
            }
        }
        return this.data.yards;
    }

    public getPlaybux(targetUsername?: string | null): number {
        return this.getYards(targetUsername);
    }

    public spendPlaybux(amount: number, itemId?: string, reason = 'Purchase'): boolean {
        return this.spendYards(amount, itemId, reason);
    }

    public hasInfinitePlaybux(targetUsername?: string | null): boolean {
        return this.hasInfiniteYards(targetUsername);
    }

    public getPlayCoins(): number {
        return this.data.playCoins || 0;
    }

    public addPlayCoins(amount: number, reason = 'Game Reward'): number {
        if (amount <= 0) return this.getPlayCoins();
        const current = this.getPlayCoins();
        this.data.playCoins = current + amount;
        this.saveLocally(this.data);
        this.saveToCloud();
        this.notifyListeners();
        return this.data.playCoins;
    }

    public spendPlayCoins(amount: number, reason = 'Purchase'): boolean {
        if (amount <= 0) return true;
        const current = this.getPlayCoins();
        if (current < amount) return false;
        this.data.playCoins = current - amount;
        this.saveLocally(this.data);
        this.saveToCloud();
        this.notifyListeners();
        return true;
    }

    public getInventory(): string[] {
        return [...this.data.inventory];
    }

    public hasItem(itemId: string): boolean {
        return this.data.inventory.includes(itemId);
    }

    public addYards(amount: number, reason = 'Game Reward'): number {
        if (amount <= 0) return this.data.yards;
        
        const finalAmount = amount;
        this.data.yards += finalAmount;
        this.data.transactions.unshift({
            id: 'tx_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
            amount: finalAmount,
            type: 'earn',
            reason: reason,
            timestamp: Date.now()
        });

        if (this.data.transactions.length > 50) {
            this.data.transactions = this.data.transactions.slice(0, 50);
        }

        this.saveLocally(this.data);
        this.saveToCloud();
        return this.data.yards;
    }

    public creditCreatorRevenue(creatorUsername: string, amount: number, itemTitle: string, gameTitle: string): boolean {
        if (!creatorUsername || amount <= 0) return false;
        
        // 1. If current user is the creator, credit directly
        if (this.currentUserUsername && this.currentUserUsername.toLowerCase() === creatorUsername.toLowerCase()) {
            this.addYards(amount, `Game "${gameTitle}" item sale: ${itemTitle} (+${amount} PBX)`);
            return true;
        }

        // 2. Credit creator in local storage
        const creatorKey = `${STORAGE_PREFIX}user_${creatorUsername.toLowerCase()}`;
        const altCreatorKey = `playard_storage_user_${creatorUsername.toLowerCase()}`;
        try {
            let creatorData: YardData;
            const raw = localStorage.getItem(creatorKey) || localStorage.getItem(altCreatorKey);
            if (raw) {
                creatorData = JSON.parse(raw);
            } else {
                creatorData = {
                    yards: 0,
                    playCoins: 0,
                    streak: 0,
                    lastClaimTimestamp: 0,
                    inventory: [],
                    redeemedCodes: [],
                    transactions: []
                };
            }
            creatorData.yards = (creatorData.yards || 0) + amount;
            creatorData.transactions = creatorData.transactions || [];
            creatorData.transactions.unshift({
                id: 'tx_rev_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
                amount: amount,
                type: 'earn',
                reason: `Item "${itemTitle}" purchased by another player in "${gameTitle}" (+${amount} PBX)`,
                timestamp: Date.now()
            });
            if (creatorData.transactions.length > 50) {
                creatorData.transactions = creatorData.transactions.slice(0, 50);
            }
            localStorage.setItem(creatorKey, JSON.stringify(creatorData));
            localStorage.setItem(altCreatorKey, JSON.stringify(creatorData));
        } catch (e) {
            console.warn('Could not credit creator revenue locally:', e);
        }

        // 3. Credit in Supabase cloud if active
        if (supabase && !isTestMode()) {
            try {
                supabase
                    .from('user_progress')
                    .select('yards')
                    .ilike('username', creatorUsername)
                    .single()
                    .then(({ data }) => {
                        if (data && typeof data.yards === 'number') {
                            supabase
                                .from('user_progress')
                                .update({ yards: data.yards + amount })
                                .ilike('username', creatorUsername);
                        }
                    })
                    .catch(() => {});
            } catch (err) {
                console.warn('Could not sync creator revenue to cloud:', err);
            }
        }
        return true;
    }

    public spendYards(amount: number, itemId?: string, reason = 'Purchase'): boolean {
        if (amount <= 0) return true;
        
        const isInfinite = this.hasInfiniteYards();
        
        if (!isInfinite && this.data.yards < amount) {
            return false;
        }

        if (!isInfinite) {
            this.data.yards -= amount;
        }
        if (itemId && !this.data.inventory.includes(itemId)) {
            this.data.inventory.push(itemId);
        }

        this.data.transactions.unshift({
            id: 'tx_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
            amount: -amount,
            type: 'spend',
            reason: itemId ? `Unlocked ${reason}` : reason,
            timestamp: Date.now()
        });

        this.saveLocally(this.data);
        this.saveToCloud();
        return true;
    }

    public deductYards(amount: number, targetUsername?: string | null): boolean {
        if (this.hasInfiniteYards(targetUsername)) {
            return true;
        }
        return this.spendYards(amount, undefined, 'Shop item');
    }

    // --- Promo Code Redemption ---
    public redeemPromoCode(codeRaw: string): { success: boolean; amount: number; message: string } {
        const code = codeRaw.trim().toUpperCase();
        if (!code) {
            return { success: false, amount: 0, message: 'Please enter a promo code.' };
        }

        if (this.data.redeemedCodes.includes(code)) {
            return { success: false, amount: 0, message: `Code '${code}' has already been redeemed on this account!` };
        }

        const reward = PROMO_CODES[code];
        if (!reward) {
            return {
                success: false,
                amount: 0,
                message: 'Invalid code! Check the SkyAviation2 YouTube channel for active codes.'
            };
        }

        this.data.redeemedCodes.push(code);
        this.data.yards += reward;
        this.data.transactions.unshift({
            id: 'tx_promo_' + Date.now(),
            amount: reward,
            type: 'promo',
            reason: `Promo Code Redeemed: ${code}`,
            timestamp: Date.now()
        });

        // Record global code redemption for Admin stats
        this.recordCodeRedemption(
            code,
            reward,
            this.currentUserUsername || 'GuestPlayer',
            this.currentUserEmail || undefined
        );

        this.saveLocally(this.data);
        this.saveToCloud();

        return {
            success: true,
            amount: reward,
            message: `🎉 Success! Redeemed code '${code}' for +${reward} Yards!`
        };
    }

    public recordCodeRedemption(code: string, amount: number, username: string, email?: string) {
        const entry: CodeRedemptionEntry = {
            id: 'redemption_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
            code,
            amount,
            username: username || 'GuestPlayer',
            email,
            timestamp: Date.now()
        };

        const logs = this.getCodeRedemptions();
        logs.unshift(entry);
        try {
            localStorage.setItem(CODE_REDEMPTIONS_STORAGE_KEY, JSON.stringify(logs));
        } catch (e) {}

        if (supabase) {
            try {
                supabase.from('admin_yard_logs').insert({
                    id: entry.id,
                    admin_email: 'PROMO_CODE',
                    target_username: entry.username,
                    amount: entry.amount,
                    reason: `Code Redeemed: ${entry.code}`
                }).then(() => {});
            } catch (e) {}
        }
    }

    public getCodeRedemptions(): CodeRedemptionEntry[] {
        try {
            const raw = localStorage.getItem(CODE_REDEMPTIONS_STORAGE_KEY);
            if (raw) return JSON.parse(raw);
        } catch (e) {}
        return [];
    }

    public getCodeRedemptionStats() {
        const logs = this.getCodeRedemptions();
        const codeMap: Record<string, {
            code: string;
            reward: number;
            count: number;
            totalYards: number;
            users: Array<{ username: string; email?: string; timestamp: number }>;
            lastRedeemed: number | null;
        }> = {};

        // Pre-fill known promo codes
        Object.entries(PROMO_CODES).forEach(([c, r]) => {
            codeMap[c] = {
                code: c,
                reward: r,
                count: 0,
                totalYards: 0,
                users: [],
                lastRedeemed: null
            };
        });

        logs.forEach(l => {
            if (!codeMap[l.code]) {
                codeMap[l.code] = {
                    code: l.code,
                    reward: l.amount,
                    count: 0,
                    totalYards: 0,
                    users: [],
                    lastRedeemed: null
                };
            }
            codeMap[l.code].count++;
            codeMap[l.code].totalYards += l.amount;
            codeMap[l.code].users.push({
                username: l.username,
                email: l.email,
                timestamp: l.timestamp
            });
            if (!codeMap[l.code].lastRedeemed || l.timestamp > codeMap[l.code].lastRedeemed!) {
                codeMap[l.code].lastRedeemed = l.timestamp;
            }
        });

        return {
            totalRedemptions: logs.length,
            totalYardsGiven: logs.reduce((sum, l) => sum + l.amount, 0),
            codes: Object.values(codeMap),
            recentLogs: logs.slice(0, 50)
        };
    }

    public async grantYardsByUsername(
        username: string,
        amount: number,
        reason = 'Admin Grant',
        adminEmail = '1karl.ilves@gmail.com'
    ) {
        return this.adminGiveYardsByUsername(username, amount, reason, adminEmail);
    }

    // --- Admin Give Yards by Username ---
    public async adminGiveYardsByUsername(
        username: string,
        amount: number,
        reason = 'Admin Grant',
        adminEmail = '1karl.ilves@gmail.com'
    ): Promise<{ success: boolean; message: string; targetYards?: number }> {
        const cleanUsername = username.trim();
        const grantAmount = Math.round(amount);

        if (!cleanUsername) {
            return { success: false, message: 'Please enter a valid username.' };
        }
        if (isNaN(grantAmount) || grantAmount <= 0) {
            return { success: false, message: 'Please enter a positive Yards amount.' };
        }

        // 1. Log transfer
        const logEntry: AdminYardLog = {
            id: 'admin_log_' + Date.now(),
            adminEmail,
            targetUsername: cleanUsername,
            amount: grantAmount,
            reason,
            timestamp: Date.now()
        };

        const existingLogs = this.getAdminYardLogs();
        existingLogs.unshift(logEntry);
        localStorage.setItem(ADMIN_LOGS_KEY, JSON.stringify(existingLogs.slice(0, 100)));

        if (supabase && !isTestMode()) {
            try {
                await supabase.from('admin_yard_logs').insert({
                    id: logEntry.id,
                    admin_email: adminEmail,
                    target_username: cleanUsername,
                    amount: grantAmount,
                    reason: reason
                });
            } catch (err) {
                console.warn('Could not sync admin log to cloud:', err);
            }
        }

        // 2. Check if granting to self / current user
        const currentProfileRaw = localStorage.getItem('playard_current_user_profile');
        let isSelf = false;
        if (currentProfileRaw) {
            try {
                const profile = JSON.parse(currentProfileRaw);
                if (profile.username && profile.username.toLowerCase() === cleanUsername.toLowerCase()) {
                    isSelf = true;
                }
            } catch (e) {}
        }

        if (isSelf || cleanUsername.toLowerCase() === 'admin') {
            this.addYards(grantAmount, `Admin Grant: ${reason}`);
            return {
                success: true,
                message: `Successfully granted +${grantAmount} Yards to @${cleanUsername}!`,
                targetYards: this.data.yards
            };
        }

        // 3. Search target user in Supabase by username
        if (supabase && !isTestMode()) {
            try {
                const { data: profile } = await supabase
                    .from('profiles')
                    .select('id, username')
                    .ilike('username', cleanUsername)
                    .single();

                if (profile && profile.id) {
                    // Update user_yards
                    const { data: targetYardRec } = await supabase
                        .from('user_yards')
                        .select('yards')
                        .eq('user_id', profile.id)
                        .single();

                    const currentTargetYards = targetYardRec?.yards ?? 0;
                    const newTargetYards = currentTargetYards + grantAmount;

                    await supabase.from('user_yards').upsert({
                        user_id: profile.id,
                        yards: newTargetYards,
                        updated_at: new Date().toISOString()
                    });

                    return {
                        success: true,
                        message: `Successfully granted +${grantAmount} Yards to @${profile.username} (New balance: ${newTargetYards} Y)!`,
                        targetYards: newTargetYards
                    };
                }
            } catch (err) {
                console.warn('Cloud username search error:', err);
            }
        }

        // 4. Local storage fallback search
        const userSpecificKey = `${STORAGE_PREFIX}username_${cleanUsername.toLowerCase()}`;
        const userDirectKey = `${STORAGE_PREFIX}user_${cleanUsername.toLowerCase()}`;
        let rawTarget = localStorage.getItem(userDirectKey) || localStorage.getItem(userSpecificKey);
        let targetData = rawTarget ? JSON.parse(rawTarget) : { yards: 0 };
        targetData.yards = (targetData.yards || 0) + grantAmount;
        localStorage.setItem(userSpecificKey, JSON.stringify(targetData));
        localStorage.setItem(userDirectKey, JSON.stringify(targetData));

        return {
            success: true,
            message: `Successfully granted +${grantAmount} Yards to @${cleanUsername}!`,
            targetYards: targetData.yards
        };
    }

    public getAdminYardLogs(): AdminYardLog[] {
        try {
            const raw = localStorage.getItem(ADMIN_LOGS_KEY);
            if (raw) return JSON.parse(raw);
        } catch (e) {}
        return [];
    }

    public getDeletedGameIds(): string[] {
        try {
            const raw = localStorage.getItem(DELETED_GAMES_KEY);
            return raw ? JSON.parse(raw) : [];
        } catch {
            return [];
        }
    }

    public addDeletedGameId(gameId: string) {
        if (!gameId) return;
        const ids = this.getDeletedGameIds();
        if (!ids.includes(gameId)) {
            ids.push(gameId);
            try {
                localStorage.setItem(DELETED_GAMES_KEY, JSON.stringify(ids));
            } catch (e) {}
        }
    }

    public getMyCreatedGameIds(): string[] {
        try {
            const raw = localStorage.getItem(MY_CREATED_GAMES_KEY);
            return raw ? JSON.parse(raw) : [];
        } catch {
            return [];
        }
    }

    public addMyCreatedGameId(gameId: string) {
        if (!gameId) return;
        const ids = this.getMyCreatedGameIds();
        if (!ids.includes(gameId)) {
            ids.push(gameId);
            try {
                localStorage.setItem(MY_CREATED_GAMES_KEY, JSON.stringify(ids));
            } catch (e) {}
        }
    }

    public isMyCreatedGame(gameId: string): boolean {
        if (!gameId) return false;
        return this.getMyCreatedGameIds().includes(gameId);
    }

    // --- User Created Games Management ---
    public async submitGameForReview(game: Omit<CreatedGame, 'id' | 'status' | 'plays' | 'createdAt' | 'updatedAt'> & { status?: 'pending_review' | 'approved' }): Promise<{ success: boolean; message: string; gameId: string }> {
        const gameId = generateUUID();
        const gameStatus = game.status || 'approved';
        const fullGame: CreatedGame = {
            ...game,
            id: gameId,
            status: gameStatus,
            plays: 0,
            createdAt: Date.now(),
            updatedAt: Date.now()
        };

        // Record local creation ownership & ensure not marked deleted
        this.addMyCreatedGameId(gameId);
        try {
            let deleted = this.getDeletedGameIds();
            deleted = deleted.filter(id => id !== gameId);
            localStorage.setItem(DELETED_GAMES_KEY, JSON.stringify(deleted));
        } catch (e) {}

        // Save locally: clear any previous changes_requested records for this title/creator
        let games = this.getLocalCreatedGames();
        games = games.filter(g => !(g.creatorUsername.toLowerCase() === game.creatorUsername.toLowerCase() && (g.title.toLowerCase() === game.title.toLowerCase() || g.status === 'changes_requested')));
        games.unshift(fullGame);
        localStorage.setItem(GAMES_STORAGE_KEY, JSON.stringify(games));

        // Save to Supabase
        if (supabase && !isTestMode()) {
            try {
                const { data: { session } } = await supabase.auth.getSession();
                let cloudUserId: string | null = session?.user?.id ?? null;
                if (!cloudUserId && this.currentUserId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(this.currentUserId)) {
                    cloudUserId = this.currentUserId;
                }

                // Archive or update older changes_requested for this creator
                try {
                    await supabase
                        .from('user_created_games')
                        .update({ status: 'archived' })
                        .ilike('creator_username', game.creatorUsername)
                        .eq('status', 'changes_requested');
                } catch (updateErr) {
                    console.warn('Could not archive older games:', updateErr);
                }

                const { error: insertErr } = await supabase.from('user_created_games').insert({
                    id: gameId,
                    user_id: cloudUserId,
                    creator_username: game.creatorUsername,
                    title: game.title,
                    description: game.description,
                    category: game.category,
                    thumbnail: game.thumbnail || game.sceneData?.thumbnail || null,
                    scene_data: game.sceneData,
                    status: gameStatus
                });
                if (insertErr) {
                    console.warn('Supabase user_created_games insert error:', insertErr);
                }
            } catch (err) {
                console.warn('Could not sync created game to cloud:', err);
            }
        }

        window.dispatchEvent(new CustomEvent('playard_games_updated'));

        return {
            success: true,
            message: gameStatus === 'approved' 
                ? `Game "${game.title}" is now published and public for everyone to play!`
                : `Game "${game.title}" submitted for review! Admin✅ will review it soon.`,
            gameId
        };
    }

    public async deleteCreatedGame(gameId: string): Promise<boolean> {
        if (!gameId) return false;

        // 1. Add to permanent deleted blacklist so it never reappears
        this.addDeletedGameId(gameId);

        // 2. Remove from my created games
        try {
            let myIds = this.getMyCreatedGameIds();
            myIds = myIds.filter(id => id !== gameId);
            localStorage.setItem(MY_CREATED_GAMES_KEY, JSON.stringify(myIds));
        } catch (e) {}

        // 3. Delete from local storage
        try {
            let games = this.getLocalCreatedGames();
            games = games.filter(g => g.id !== gameId);
            localStorage.setItem(GAMES_STORAGE_KEY, JSON.stringify(games));
        } catch (e) {
            console.warn('Failed to delete game locally', e);
        }

        // 4. Delete from all local saved drafts
        try {
            const keysToRemove = ['playard_user_games_global'];
            for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i);
                if (k && k.startsWith('playard_user_games_')) {
                    keysToRemove.push(k);
                }
            }
            for (const k of keysToRemove) {
                const raw = localStorage.getItem(k);
                if (raw) {
                    try {
                        let parsed = JSON.parse(raw);
                        if (Array.isArray(parsed)) {
                            parsed = parsed.filter((g: any) => g.id !== gameId);
                            localStorage.setItem(k, JSON.stringify(parsed));
                        }
                    } catch (e) {}
                }
            }
        } catch (e) {}

        // 5. Delete from Supabase cloud
        if (supabase && !isTestMode() && isValidUUID(gameId)) {
            try {
                await supabase.from('user_created_games').delete().eq('id', gameId);
                // Also update status to archived as fallback
                await supabase.from('user_created_games').update({ status: 'archived' }).eq('id', gameId);
            } catch (err) {
                console.warn('Could not delete game from cloud:', err);
            }
        }

        window.dispatchEvent(new CustomEvent('playard_games_updated'));
        return true;
    }

    public getLocalCreatedGames(): CreatedGame[] {
        try {
            const raw = localStorage.getItem(GAMES_STORAGE_KEY);
            const list: CreatedGame[] = raw ? JSON.parse(raw) : [];
            const deletedIds = new Set(this.getDeletedGameIds());
            return list.filter(g => !deletedIds.has(g.id));
        } catch {
            return [];
        }
    }

    public async getAllCreatedGames(): Promise<CreatedGame[]> {
        const localGames = this.getLocalCreatedGames();
        const gamesMap = new Map<string, CreatedGame>();
        for (const g of localGames) {
            gamesMap.set(g.id, g);
        }

        if (supabase && !isTestMode()) {
            try {
                const { data, error } = await supabase
                    .from('user_created_games')
                    .select('*')
                    .order('created_at', { ascending: false });

                if (!error && Array.isArray(data)) {
                    data.forEach(d => {
                        if (d.category === 'friend_request' || d.category === 'friend_relation') return;
                        gamesMap.set(d.id, {
                            id: d.id,
                            userId: d.user_id,
                            creatorUsername: d.creator_username,
                            title: d.title,
                            description: d.description || '',
                            category: d.category || 'Adventure',
                            thumbnail: d.thumbnail || d.scene_data?.thumbnail || '',
                            sceneData: d.scene_data,
                            status: d.status,
                            feedback: d.feedback,
                            plays: d.plays || 0,
                            createdAt: new Date(d.created_at).getTime(),
                            updatedAt: new Date(d.updated_at).getTime()
                        });
                    });
                }
            } catch (err) {
                console.warn('Could not fetch all games from cloud:', err);
            }
        }
        const deletedIds = new Set(this.getDeletedGameIds());
        return Array.from(gamesMap.values())
            .filter(g => !deletedIds.has(g.id))
            .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    }

    public async getPendingGames(): Promise<CreatedGame[]> {
        const deletedIds = new Set(this.getDeletedGameIds());
        if (supabase && !isTestMode()) {
            try {
                const { data, error } = await supabase
                    .from('user_created_games')
                    .select('*')
                    .eq('status', 'pending_review')
                    .order('created_at', { ascending: false });

                if (!error && Array.isArray(data) && data.length > 0) {
                    return data
                        .filter(d => d.category !== 'friend_request' && d.category !== 'friend_relation' && !deletedIds.has(d.id))
                        .map(d => ({
                            id: d.id,
                            userId: d.user_id,
                            creatorUsername: d.creator_username,
                            title: d.title,
                            description: d.description || '',
                            category: d.category || 'Adventure',
                            thumbnail: d.thumbnail || d.scene_data?.thumbnail || '',
                            sceneData: d.scene_data,
                            status: d.status,
                            feedback: d.feedback,
                            plays: d.plays || 0,
                            createdAt: new Date(d.created_at).getTime(),
                            updatedAt: new Date(d.updated_at).getTime()
                        }));
                }
            } catch (err) {
                console.warn('Could not fetch pending games from cloud:', err);
            }
        }

        return [];
    }

    public async getApprovedGames(): Promise<CreatedGame[]> {
        const localApproved = this.getLocalCreatedGames().filter(g => g.status === 'approved');
        const approvedMap = new Map<string, CreatedGame>();

        // Populate local approved first
        for (const g of localApproved) {
            approvedMap.set(g.id, g);
        }

        if (supabase && !isTestMode()) {
            try {
                const { data, error } = await supabase
                    .from('user_created_games')
                    .select('*')
                    .eq('status', 'approved')
                    .order('created_at', { ascending: false });

                if (!error && Array.isArray(data) && data.length > 0) {
                    data.forEach(d => {
                        if (d.category === 'friend_request' || d.category === 'friend_relation') return;
                        approvedMap.set(d.id, {
                            id: d.id,
                            userId: d.user_id,
                            creatorUsername: d.creator_username,
                            title: d.title,
                            description: d.description || '',
                            category: d.category || 'Adventure',
                            thumbnail: d.thumbnail || d.scene_data?.thumbnail || '',
                            sceneData: d.scene_data,
                            status: d.status,
                            feedback: d.feedback,
                            plays: d.plays || 0,
                            createdAt: new Date(d.created_at).getTime(),
                            updatedAt: new Date(d.updated_at).getTime()
                        });
                    });
                }
            } catch (err) {
                console.warn('Could not fetch approved games from cloud:', err);
            }
        }

        const deletedIds = new Set(this.getDeletedGameIds());
        return Array.from(approvedMap.values())
            .filter(g => !deletedIds.has(g.id))
            .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    }

    public async getGameById(gameId: string): Promise<CreatedGame | null> {
        if (!gameId) return null;

        // 1. Check local storage
        const local = this.getLocalCreatedGames().find(g => g.id === gameId);
        if (local) return local;

        // 2. Fetch directly from cloud if Supabase is active
        if (supabase && !isTestMode() && isValidUUID(gameId)) {
            try {
                const { data, error } = await supabase
                    .from('user_created_games')
                    .select('*')
                    .eq('id', gameId)
                    .single();

                if (!error && data) {
                    return {
                        id: data.id,
                        userId: data.user_id,
                        creatorUsername: data.creator_username,
                        title: data.title,
                        description: data.description || '',
                        category: data.category || 'Adventure',
                        thumbnail: data.thumbnail || data.scene_data?.thumbnail || '',
                        sceneData: data.scene_data,
                        status: data.status,
                        feedback: data.feedback,
                        plays: data.plays || 0,
                        createdAt: new Date(data.created_at).getTime(),
                        updatedAt: new Date(data.updated_at).getTime()
                    };
                }
            } catch (err) {
                console.warn('Could not fetch game by ID from cloud:', err);
            }
        }

        // 3. Check approved or pending lists
        const approved = await this.getApprovedGames();
        const foundApproved = approved.find(g => g.id === gameId);
        if (foundApproved) return foundApproved;

        const pending = await this.getPendingGames();
        return pending.find(g => g.id === gameId) || null;
    }

    public async updateGameStatus(
        gameId: string,
        status: 'approved' | 'rejected' | 'changes_requested',
        feedback = ''
    ): Promise<{ success: boolean; message: string }> {
        // 1. Update locally
        const games = this.getLocalCreatedGames();
        const target = games.find(g => g.id === gameId);
        if (target) {
            target.status = status;
            target.feedback = feedback;
            target.updatedAt = Date.now();
            localStorage.setItem(GAMES_STORAGE_KEY, JSON.stringify(games));

            // If changes are requested, ensure feedback banner is shown for this game
            if (status === 'changes_requested') {
                try {
                    localStorage.removeItem('playard_hide_admin_feedback');
                    localStorage.removeItem('playard_dismissed_feedback_' + gameId);
                } catch (e) {}
            }

            // If game is rejected or approved, clear any active changes_requested draft
            if (status === 'rejected' || status === 'approved') {
                if (target.creatorUsername) {
                    this.clearDraftGame(target.creatorUsername);
                }
            }
        }

        // 2. Update in Supabase
        if (supabase && isValidUUID(gameId)) {
            try {
                await supabase
                    .from('user_created_games')
                    .update({
                        status,
                        feedback,
                        updated_at: new Date().toISOString()
                    })
                    .eq('id', gameId);
            } catch (err) {
                console.warn('Could not update game status in cloud:', err);
            }
        }

        window.dispatchEvent(new CustomEvent('playard_games_updated'));

        return {
            success: true,
            message: `Game status successfully updated to "${status.toUpperCase()}"!`
        };
    }

    // --- Draft Game Auto-Save & Restore ---
    // --- Playard AI Audit Logs ---
    public saveAiAuditLog(entry: {
        id?: string;
        timestamp?: number;
        username: string;
        prompt: string;
        intent: string;
        isSafe: boolean;
        riskLevel?: 'safe' | 'warning' | 'blocked';
        violations?: string[];
        stepsCount?: number;
        gameId?: string;
        gameTitle?: string;
        status?: 'success' | 'blocked' | 'error';
        error?: string;
    }) {
        const fullEntry = {
            id: entry.id || `ai_log_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
            timestamp: entry.timestamp || Date.now(),
            username: entry.username || 'Guest',
            prompt: entry.prompt || '',
            intent: entry.intent || 'GENERAL',
            isSafe: entry.isSafe !== undefined ? entry.isSafe : true,
            riskLevel: entry.riskLevel || (entry.isSafe ? 'safe' : 'blocked'),
            violations: entry.violations || [],
            stepsCount: entry.stepsCount || 0,
            gameId: entry.gameId,
            gameTitle: entry.gameTitle,
            status: entry.status || (entry.isSafe ? 'success' : 'blocked'),
            error: entry.error
        };

        const logs = this.getAiAuditLogs();
        logs.unshift(fullEntry);
        if (logs.length > 200) logs.length = 200;
        try {
            localStorage.setItem('playard_ai_audit_logs', JSON.stringify(logs));
            window.dispatchEvent(new CustomEvent('playard_ai_logs_updated', { detail: fullEntry }));
        } catch (e) {
            console.warn('Could not save Playard AI audit log:', e);
        }
        return fullEntry;
    }

    public getAiAuditLogs(): any[] {
        try {
            const raw = localStorage.getItem('playard_ai_audit_logs');
            if (raw) return JSON.parse(raw);
        } catch (e) {}
        return [];
    }

    public saveDraftGame(username: string | null, draftData: any) {
        if (!draftData) return;
        try {
            const raw = JSON.stringify(draftData);
            localStorage.setItem('playard_draft_game_global', raw);
            if (username) {
                localStorage.setItem(`playard_draft_game_${username.toLowerCase()}`, raw);
            }
        } catch (e) {
            console.warn('Could not save game draft:', e);
        }
    }

    public getDraftGame(username?: string | null): any | null {
        try {
            if (username) {
                const userDraft = localStorage.getItem(`playard_draft_game_${username.toLowerCase()}`);
                if (userDraft) return JSON.parse(userDraft);
            }
            const globalDraft = localStorage.getItem('playard_draft_game_global');
            if (globalDraft) return JSON.parse(globalDraft);
        } catch (e) {
            console.warn('Could not load game draft:', e);
        }
        return null;
    }

    // --- Saved Games List per User ---
    public getUserSavedGames(username?: string | null): any[] {
        if (!username) {
            try {
                const raw = localStorage.getItem('playard_user_games_global');
                if (raw) return JSON.parse(raw);
            } catch (e) {}
            return [];
        }
        try {
            const raw = localStorage.getItem(`playard_user_games_${username.toLowerCase()}`);
            if (raw) return JSON.parse(raw);
        } catch (e) {}
        return [];
    }

    public async fetchUserSavedGamesFromCloud(username?: string | null): Promise<any[]> {
        const u = username || this.currentUserUsername;
        if (!u || !supabase || isTestMode()) {
            return this.getUserSavedGames(u);
        }
        try {
            const { data, error } = await supabase
                .from('user_created_games')
                .select('*')
                .ilike('creator_username', u.trim());

            if (!error && Array.isArray(data) && data.length > 0) {
                const currentLocal = this.getUserSavedGames(u);
                const localMap = new Map<string, any>();
                currentLocal.forEach(g => {
                    const k = (g.id || g.title || '').toString();
                    if (k) localMap.set(k, g);
                });

                data.forEach(d => {
                    if (d.category === 'friend_request' || d.category === 'friend_relation') return;
                    const sceneData = d.scene_data || {};
                    const gameObj = {
                        ...sceneData,
                        id: d.id,
                        title: d.title,
                        category: d.category || 'Adventure',
                        description: d.description || '',
                        thumbnail: d.thumbnail || sceneData.thumbnail || '',
                        status: d.status,
                        updatedAt: new Date(d.updated_at || d.created_at).getTime()
                    };
                    const k = (gameObj.id || gameObj.title || '').toString();
                    if (!localMap.has(k) || (gameObj.updatedAt > (localMap.get(k)?.updatedAt || 0))) {
                        localMap.set(k, gameObj);
                    }
                });

                const mergedList = Array.from(localMap.values());
                const raw = JSON.stringify(mergedList);
                localStorage.setItem('playard_user_games_global', raw);
                localStorage.setItem(`playard_user_games_${u.toLowerCase()}`, raw);
                return mergedList;
            }
        } catch (e) {
            console.warn('Could not fetch user saved games from cloud:', e);
        }
        return this.getUserSavedGames(u);
    }

    public saveUserGame(username: string | null, gameData: any) {
        if (!gameData) return;
        this.saveDraftGame(username, gameData);

        const list = this.getUserSavedGames(username);
        const gameTitle = gameData.title?.trim() || 'My 3D Game';
        const idx = list.findIndex(g => g.title?.toLowerCase() === gameTitle.toLowerCase() || (gameData.id && g.id === gameData.id));
        const savedEntry = {
            ...gameData,
            id: gameData.id || (idx >= 0 ? list[idx].id : 'game_saved_' + Date.now()),
            title: gameTitle,
            category: gameData.category || 'Adventure',
            description: gameData.description || '',
            mapType: gameData.mapType || (gameData.seaConfig ? 'sea' : 'land'),
            seaConfig: gameData.seaConfig ? JSON.parse(JSON.stringify(gameData.seaConfig)) : null,
            playerMaxHealth: gameData.playerMaxHealth ?? 100,
            isHealthVisible: gameData.isHealthVisible !== undefined ? gameData.isHealthVisible : true,
            playerCoins: gameData.playerCoins ?? 0,
            isCoinsVisible: gameData.isCoinsVisible !== undefined ? gameData.isCoinsVisible : true,
            playerMaxAsma: gameData.playerMaxAsma ?? 100,
            isAsmaVisible: gameData.isAsmaVisible !== undefined ? gameData.isAsmaVisible : true,
            objects: Array.isArray(gameData.objects) ? JSON.parse(JSON.stringify(gameData.objects)) : [],
            objectCount: gameData.objects?.length || 0,
            updatedAt: Date.now()
        };

        if (idx >= 0) {
            list[idx] = savedEntry;
        } else {
            list.unshift(savedEntry);
        }

        try {
            const raw = JSON.stringify(list);
            localStorage.setItem('playard_user_games_global', raw);
            if (username) {
                localStorage.setItem(`playard_user_games_${username.toLowerCase()}`, raw);
            }
        } catch (e) {
            console.warn(e);
        }

        // Also push to Supabase cloud if connected
        if (supabase && !isTestMode()) {
            (async () => {
                try {
                    const u = username || this.currentUserUsername || 'creator';
                    let targetUserId = this.currentUserId;
                    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
                    if (!targetUserId || !uuidRegex.test(targetUserId)) {
                        if (this.isOwnerUser()) targetUserId = '5cc22da5-ea52-4623-8978-09a2c33bc5b2';
                    }
                    if (targetUserId && uuidRegex.test(targetUserId)) {
                        // Check if game already exists in user_created_games
                        let cloudId = savedEntry.id;
                        if (!uuidRegex.test(cloudId)) {
                            // Find existing or generate deterministic UUID or let Supabase insert
                            const { data: existingRows } = await supabase
                                .from('user_created_games')
                                .select('id')
                                .eq('user_id', targetUserId)
                                .eq('title', gameTitle)
                                .limit(1);
                            if (existingRows && existingRows.length > 0) {
                                cloudId = existingRows[0].id;
                            }
                        }

                        const cloudPayload: any = {
                            user_id: targetUserId,
                            creator_username: u,
                            title: gameTitle,
                            description: savedEntry.description || '',
                            category: savedEntry.category || 'Adventure',
                            thumbnail: savedEntry.thumbnail || '',
                            scene_data: savedEntry,
                            status: savedEntry.status || 'saved',
                            updated_at: new Date().toISOString()
                        };

                        if (uuidRegex.test(cloudId)) {
                            cloudPayload.id = cloudId;
                        }

                        await supabase.from('user_created_games').upsert(cloudPayload);
                    }
                    await this.saveToCloud();
                } catch (err) {
                    console.warn('Could not save game to cloud:', err);
                }
            })();
        }
    }

    public deleteUserSavedGame(username: string | null, gameId: string) {
        let list = this.getUserSavedGames(username);
        list = list.filter(g => g.id !== gameId);
        try {
            const raw = JSON.stringify(list);
            localStorage.setItem('playard_user_games_global', raw);
            if (username) {
                localStorage.setItem(`playard_user_games_${username.toLowerCase()}`, raw);
            }
        } catch (e) {}

        // Also delete from published games and cloud
        this.deleteCreatedGame(gameId);
    }

    public clearDraftGame(username?: string | null) {
        try {
            localStorage.removeItem('playard_draft_game_global');
            if (username) {
                localStorage.removeItem(`playard_draft_game_${username.toLowerCase()}`);
            }
        } catch (e) {}
    }

    public async getFeedbackGamesForCreator(username: string): Promise<CreatedGame[]> {
        if (!username) return [];
        const cleanUser = username.trim().toLowerCase();

        // 1. Cloud query
        if (supabase) {
            try {
                const { data, error } = await supabase
                    .from('user_created_games')
                    .select('*')
                    .ilike('creator_username', cleanUser)
                    .eq('status', 'changes_requested')
                    .order('updated_at', { ascending: false });

                if (!error && Array.isArray(data) && data.length > 0) {
                    return data.map(d => ({
                        id: d.id,
                        userId: d.user_id,
                        creatorUsername: d.creator_username,
                        title: d.title,
                        description: d.description || '',
                        category: d.category || 'Adventure',
                        thumbnail: d.thumbnail,
                        sceneData: d.scene_data,
                        status: d.status,
                        feedback: d.feedback,
                        plays: d.plays || 0,
                        createdAt: new Date(d.created_at).getTime(),
                        updatedAt: new Date(d.updated_at).getTime()
                    }));
                }
            } catch (err) {
                console.warn('Could not fetch creator feedback games from cloud:', err);
            }
        }

        return [];
    }

    public getDailyStreakInfo() {
        const now = Date.now();
        const last = this.data.lastClaimTimestamp;
        
        let canClaim = false;
        let timeRemainingMs = 0;
        let effectiveStreak = this.data.streak;

        if (last === 0) {
            canClaim = true;
            effectiveStreak = 0;
        } else {
            const timeSinceLast = now - last;
            if (timeSinceLast >= MS_IN_24_HOURS) {
                canClaim = true;
                if (timeSinceLast > MS_IN_48_HOURS) {
                    effectiveStreak = 0;
                }
            } else {
                canClaim = false;
                timeRemainingMs = MS_IN_24_HOURS - timeSinceLast;
            }
        }

        const hasPlus = (typeof localStorage !== 'undefined') && (() => {
            try {
                const cur = localStorage.getItem('playard_current_user_plus');
                return cur === 'plus500' || cur === 'plus2000';
            } catch(e) { return false; }
        })();
        const multiplier = hasPlus ? 3 : 1;

        const nextDayIndex = effectiveStreak >= 7 ? 1 : effectiveStreak + 1;
        const baseReward = nextDayIndex === 7 ? DAY_7_JACKPOT_REWARD : DAILY_STREAK_REWARD;
        const nextRewardAmount = baseReward * multiplier;

        const days = [];
        for (let i = 1; i <= 7; i++) {
            const isJackpot = (i === 7);
            const base = isJackpot ? DAY_7_JACKPOT_REWARD : DAILY_STREAK_REWARD;
            const reward = base * multiplier;
            let status: 'claimed' | 'available' | 'locked';

            if (i <= effectiveStreak) {
                status = 'claimed';
            } else if (i === nextDayIndex && canClaim) {
                status = 'available';
            } else {
                status = 'locked';
            }

            days.push({
                day: i,
                reward,
                isJackpot,
                status
            });
        }

        return {
            canClaim,
            currentStreak: effectiveStreak,
            nextDayIndex,
            nextRewardAmount,
            timeRemainingMs,
            days
        };
    }

    public claimDailyReward(): { success: boolean; amount: number; day: number; message: string } {
        const info = this.getDailyStreakInfo();
        if (!info.canClaim) {
            const hoursLeft = Math.ceil(info.timeRemainingMs / (1000 * 60 * 60));
            return {
                success: false,
                amount: 0,
                day: info.currentStreak,
                message: `Daily reward already claimed! Return in ${hoursLeft} hours.`
            };
        }

        const nextStreak = (info.currentStreak >= 7 || info.currentStreak === 0) ? 1 : info.currentStreak + 1;
        const rewardAmount = info.nextRewardAmount || (nextStreak === 7 ? DAY_7_JACKPOT_REWARD : DAILY_STREAK_REWARD);

        this.data.streak = nextStreak;
        this.data.lastClaimTimestamp = Date.now();
        this.data.yards += rewardAmount;

        this.data.transactions.unshift({
            id: 'tx_' + Date.now(),
            amount: rewardAmount,
            type: 'claim',
            reason: `Daily Streak Day ${nextStreak} Reward${nextStreak === 7 ? ' (Day 7 Jackpot)' : ''}${rewardAmount > (nextStreak === 7 ? DAY_7_JACKPOT_REWARD : DAILY_STREAK_REWARD) ? ' (3X Plus Bonus)' : ''}`,
            timestamp: Date.now()
        });

        this.saveLocally(this.data);
        this.saveToCloud();

        return {
            success: true,
            amount: rewardAmount,
            day: nextStreak,
            message: nextStreak === 7
                ? `🎉 DAY 7 JACKPOT CLAIMED: +${rewardAmount} PLAYBUX! 🎉`
                : `🎁 Day ${nextStreak} claimed: +${rewardAmount} Playbux!`
        };
    }

    public debugFastForward24Hours() {
        this.data.lastClaimTimestamp = Date.now() - (MS_IN_24_HOURS + 1000);
        this.saveLocally(this.data);
    }

    public subscribe(listener: (data: YardData) => void): () => void {
        this.listeners.push(listener);
        listener(this.data);
        return () => {
            this.listeners = this.listeners.filter(l => l !== listener);
        };
    }

    private notifyListeners() {
        for (const listener of this.listeners) {
            try {
                listener(this.data);
            } catch (e) {
                console.error(e);
            }
        }
        window.dispatchEvent(new CustomEvent('playard_yards_updated', { detail: this.data }));
    }

    public getFormattedCountdown() {
        const info = this.getDailyStreakInfo();
        if (info.canClaim) {
            return {
                canClaim: true,
                hours: 0,
                minutes: 0,
                seconds: 0,
                hmsString: 'READY TO CLAIM!',
                badgeText: 'READY!',
                timeRemainingMs: 0
            };
        }

        const totalSec = Math.max(0, Math.floor(info.timeRemainingMs / 1000));
        const hours = Math.floor(totalSec / 3600);
        const minutes = Math.floor((totalSec % 3600) / 60);
        const seconds = totalSec % 60;

        const pad = (n: number) => n.toString().padStart(2, '0');
        const hmsString = `${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;
        const badgeText = `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;

        return {
            canClaim: false,
            hours,
            minutes,
            seconds,
            hmsString,
            badgeText,
            timeRemainingMs: info.timeRemainingMs
        };
    }

    public async resetAll() {
        this.data = {
            yards: 0,
            streak: 0,
            lastClaimTimestamp: 0,
            inventory: [],
            redeemedCodes: [],
            transactions: []
        };
        try {
            Object.keys(localStorage).forEach(key => {
                if (key.startsWith('playard_') || key.startsWith('racingSave')) {
                    localStorage.removeItem(key);
                }
            });
        } catch (e) {
            console.warn(e);
        }

        this.saveLocally(this.data);
        await this.saveToCloud();

        if (supabase) {
            try {
                const { data: { session } } = await supabase.auth.getSession();
                if (session?.user?.id) {
                    await supabase.from('user_progress').upsert({
                        user_id: session.user.id,
                        money: 0,
                        selected_level: 1,
                        unlocked_vehicles: ['car_1'],
                        vehicle_upgrades: {},
                        level2_unlocked: false,
                        level3_unlocked: false,
                        yards: 0
                    });
                }
            } catch (err) {
                console.warn(err);
            }
        }
        this.notifyListeners();
    }

    public resetStreakAndTimer() {
        this.data.streak = 0;
        this.data.lastClaimTimestamp = 0;
        this.saveLocally(this.data);
        this.saveToCloud();
    }

    public async sendUpdateToOwner(title: string, content: string, version: string = 'v1.0.0', authorEmail: string = 'grx@trenet.ee'): Promise<PlatformUpdate> {
        const update: PlatformUpdate = {
            id: 'upd_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
            title: title.trim(),
            version: (version || 'v1.0.0').trim(),
            content: content.trim(),
            authorEmail: authorEmail.trim(),
            authorName: 'Admin✅',
            recipientEmail: '1karl.ilves@gmail.com',
            createdAt: Date.now()
        };

        const existing = this.getPlatformUpdates();
        existing.unshift(update);
        try {
            localStorage.setItem(PLATFORM_UPDATES_KEY, JSON.stringify(existing));
        } catch (e) {}

        if (supabase) {
            Promise.resolve(
                supabase.from('platform_updates').insert({
                    id: update.id,
                    title: update.title,
                    version: update.version,
                    content: update.content,
                    author_email: update.authorEmail,
                    author_name: update.authorName,
                    recipient_email: update.recipientEmail,
                    created_at: new Date(update.createdAt).toISOString()
                })
            ).catch(err => console.warn('Supabase platform_updates insert fallback to local:', err));
        }

        return update;
    }

    public getPlatformUpdates(): PlatformUpdate[] {
        try {
            const raw = localStorage.getItem(PLATFORM_UPDATES_KEY);
            return raw ? JSON.parse(raw) : [];
        } catch {
            return [];
        }
    }

    public async fetchPlatformUpdatesFromCloud(): Promise<PlatformUpdate[]> {
        if (supabase) {
            try {
                const cloudPromise = supabase
                    .from('platform_updates')
                    .select('*')
                    .order('created_at', { ascending: false });
                const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject('timeout'), 1000));
                const res: any = await Promise.race([cloudPromise, timeoutPromise]);
                if (res && !res.error && res.data && res.data.length > 0) {
                    const mapped: PlatformUpdate[] = res.data.map((d: any) => ({
                        id: d.id,
                        title: d.title,
                        version: d.version || 'v1.0.0',
                        content: d.content,
                        authorEmail: d.author_email || 'grx@trenet.ee',
                        authorName: d.author_name || 'Admin✅',
                        recipientEmail: d.recipient_email || '1karl.ilves@gmail.com',
                        createdAt: new Date(d.created_at).getTime()
                    }));
                    return mapped;
                }
            } catch (e) {}
        }
        return this.getPlatformUpdates();
    }

    public getRecentlyPlayedGames(): RecentlyPlayedGame[] {
        try {
            const userKey = this.currentUserId ? `${STORAGE_PREFIX}recently_played_${this.currentUserId}` : (this.currentUserUsername ? `${STORAGE_PREFIX}recently_played_${this.currentUserUsername.toLowerCase()}` : null);
            let raw = userKey ? localStorage.getItem(userKey) : null;
            if (!raw) raw = localStorage.getItem(RECENTLY_PLAYED_STORAGE_KEY);
            
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    return parsed.sort((a, b) => b.lastPlayed - a.lastPlayed).slice(0, 3);
                }
            }
        } catch (e) {}
        return [];
    }

    public recordPlayedGame(game: Omit<RecentlyPlayedGame, 'lastPlayed'> & { lastPlayed?: number }, overrideTime?: number): RecentlyPlayedGame[] {
        try {
            const currentList = this.getRecentlyPlayedGames();
            // Always stamp with Date.now() when a game is played/clicked, unless explicitly overriding timestamp
            const now = overrideTime !== undefined ? overrideTime : Date.now();
            const updatedItem: RecentlyPlayedGame = {
                ...game,
                lastPlayed: now
            };

            // Remove existing entry with same id
            const filtered = currentList.filter(g => g.id !== game.id);
            // Insert at beginning (most recent, leftmost #1)
            const updated = [updatedItem, ...filtered].sort((a, b) => b.lastPlayed - a.lastPlayed);
            
            const json = JSON.stringify(updated.slice(0, 10));
            localStorage.setItem(RECENTLY_PLAYED_STORAGE_KEY, json);
            if (this.currentUserId) localStorage.setItem(`${STORAGE_PREFIX}recently_played_${this.currentUserId}`, json);
            if (this.currentUserUsername) localStorage.setItem(`${STORAGE_PREFIX}recently_played_${this.currentUserUsername.toLowerCase()}`, json);

            // Dispatch global event for live UI reactivity
            if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('playard_game_played', { detail: updatedItem }));
            }

            try {
                const profile = getCurrentUserProfile();
                if (profile && profile.username && game) {
                    friendService.setPlayerActiveGame(profile.username, {
                        id: game.id,
                        title: game.title,
                        url: game.url
                    });
                }
            } catch (e) {}

            return updated.slice(0, 3);
        } catch (e) {
            return this.getRecentlyPlayedGames();
        }
    }

    // --- Player Created 3D Custom Items & Community Items ---
    public savePlayerCreatedItem(username: string | null, item: Omit<PlayerCreatedItem, 'id' | 'createdAt'>): PlayerCreatedItem {
        const fullItem: PlayerCreatedItem = {
            ...item,
            id: 'custom_item_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
            creatorUsername: username || 'Playard Creator',
            category: 'custom',
            createdAt: Date.now()
        };

        try {
            const list = this.getPlayerCreatedItems(username);
            list.unshift(fullItem);
            localStorage.setItem('playard_custom_items_global', JSON.stringify(list));
            if (username) {
                localStorage.setItem(`playard_custom_items_${username.toLowerCase()}`, JSON.stringify(list));
            }
        } catch (e) {
            console.warn('Failed to save custom item locally:', e);
        }

        if (fullItem.isPublished) {
            this.publishPlayerCreatedItem(fullItem);
        }

        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('playard_custom_items_updated', { detail: fullItem }));
        }

        return fullItem;
    }

    public getPlayerCreatedItems(username?: string | null): PlayerCreatedItem[] {
        try {
            if (username) {
                const userItems = localStorage.getItem(`playard_custom_items_${username.toLowerCase()}`);
                if (userItems) return JSON.parse(userItems);
            }
            const globalItems = localStorage.getItem('playard_custom_items_global');
            if (globalItems) return JSON.parse(globalItems);
        } catch (e) {
            console.warn('Failed to load custom items:', e);
        }
        return [];
    }

    public publishPlayerCreatedItem(item: PlayerCreatedItem): boolean {
        item.isPublished = true;
        try {
            const communityList = this.getPublishedCommunityItems();
            const existingIdx = communityList.findIndex(i => i.id === item.id);
            if (existingIdx >= 0) {
                communityList[existingIdx] = item;
            } else {
                communityList.unshift(item);
            }
            localStorage.setItem('playard_community_published_items', JSON.stringify(communityList));

            // Also update in user's own list
            const userList = this.getPlayerCreatedItems(item.creatorUsername);
            const userIdx = userList.findIndex(i => i.id === item.id);
            if (userIdx >= 0) {
                userList[userIdx].isPublished = true;
                localStorage.setItem('playard_custom_items_global', JSON.stringify(userList));
                if (item.creatorUsername) {
                    localStorage.setItem(`playard_custom_items_${item.creatorUsername.toLowerCase()}`, JSON.stringify(userList));
                }
            }

            if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('playard_community_items_updated', { detail: item }));
            }
            return true;
        } catch (e) {
            console.warn('Failed to publish custom item:', e);
            return false;
        }
    }

    public getPublishedCommunityItems(): PlayerCreatedItem[] {
        try {
            const raw = localStorage.getItem('playard_community_published_items');
            if (raw) return JSON.parse(raw);
        } catch (e) {}

        // Default initial community showcase items so player can see other players' creations right away
        const defaultShowcase: PlayerCreatedItem[] = [
            {
                id: 'showcase_neon_ramp',
                name: 'Mega Neon Jump Ramp',
                creatorUsername: 'ProGamer99',
                icon: '🔺',
                category: 'custom',
                shapeType: 'wedge',
                color: '#00f2fe',
                modelData: { width: 4, height: 2.5, depth: 5, topElevation: 2.5, isBoost: true },
                isPublished: true,
                createdAt: Date.now() - 3600000 * 24
            },
            {
                id: 'showcase_castle_pillar',
                name: 'Ancient Stone Pillar',
                creatorUsername: 'BuildMaster',
                icon: '🏛️',
                category: 'custom',
                shapeType: 'cylinder',
                color: '#95a5a6',
                modelData: { width: 2, height: 6, depth: 2 },
                isPublished: true,
                createdAt: Date.now() - 3600000 * 48
            },
            {
                id: 'showcase_lava_spikes',
                name: 'Molten Pyramid Trap',
                creatorUsername: 'DragonSlayer',
                icon: '🔥',
                category: 'custom',
                shapeType: 'pyramid',
                color: '#ff4757',
                modelData: { width: 3.5, height: 3, depth: 3.5, isHazard: true },
                isPublished: true,
                createdAt: Date.now() - 3600000 * 12
            }
        ];
        try {
            localStorage.setItem('playard_community_published_items', JSON.stringify(defaultShowcase));
        } catch (e) {}
        return defaultShowcase;
    }

    public renderYardSvg(size = 30, className = ''): string {
        return this.renderPlaybuxSvg(size, className);
    }

    public renderPlaybuxSvg(size = 30, className = ''): string {
        return `
        <svg data-currency="playbux" aria-label="Playbux (pbx)" class="${className} pbx-animated-logo" width="${size}" height="${size}" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" style="vertical-align: middle; display: inline-block; transform-style: preserve-3d; animation: pbxSpin360 4.5s linear infinite; filter: drop-shadow(0 0 6px rgba(0, 242, 254, 0.75));">
            <defs>
                <linearGradient id="pbxDiamondGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#00f2fe"/>
                    <stop offset="45%" stop-color="#4facfe"/>
                    <stop offset="100%" stop-color="#7000ff"/>
                </linearGradient>
                <linearGradient id="pbxRimGrad" x1="0%" y1="100%" x2="100%" y2="0%">
                    <stop offset="0%" stop-color="#00f2fe"/>
                    <stop offset="35%" stop-color="#38ef7d"/>
                    <stop offset="70%" stop-color="#00f2fe"/>
                    <stop offset="100%" stop-color="#e056fd"/>
                </linearGradient>
                <linearGradient id="pbxBackRimGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#ffd32a"/>
                    <stop offset="40%" stop-color="#ff793f"/>
                    <stop offset="100%" stop-color="#7000ff"/>
                </linearGradient>
                <radialGradient id="pbxCorePlate" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stop-color="#0f172a"/>
                    <stop offset="65%" stop-color="#090d16"/>
                    <stop offset="100%" stop-color="#030712"/>
                </radialGradient>
                <radialGradient id="pbxBackPlate" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stop-color="#18132b"/>
                    <stop offset="65%" stop-color="#0e0a1e"/>
                    <stop offset="100%" stop-color="#030209"/>
                </radialGradient>
                <linearGradient id="pbxTextGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#ffffff"/>
                    <stop offset="40%" stop-color="#e0f7fa"/>
                    <stop offset="100%" stop-color="#00f2fe"/>
                </linearGradient>
                <linearGradient id="pbxGoldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#fff275"/>
                    <stop offset="50%" stop-color="#ffd32a"/>
                    <stop offset="100%" stop-color="#ff9f1a"/>
                </linearGradient>
                <linearGradient id="pbxEdgeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stop-color="rgba(0,242,254,0.1)"/>
                    <stop offset="50%" stop-color="#ffffff"/>
                    <stop offset="100%" stop-color="rgba(0,242,254,0.1)"/>
                </linearGradient>
                <filter id="pbxGlowEffect" x="-20%" y="-20%" width="140%" height="140%">
                    <feGaussianBlur stdDeviation="2.5" result="blur"/>
                    <feComposite in="SourceGraphic" in2="blur" operator="over"/>
                </filter>
                <style>
                    @keyframes pbxSpin360 {
                        0% { transform: perspective(320px) rotateY(0deg); }
                        25% { transform: perspective(320px) rotateY(90deg); }
                        50% { transform: perspective(320px) rotateY(180deg); }
                        75% { transform: perspective(320px) rotateY(270deg); }
                        100% { transform: perspective(320px) rotateY(360deg); }
                    }
                    @keyframes pbxShowFront {
                        0%, 24.9% { opacity: 1; visibility: visible; }
                        25%, 74.9% { opacity: 0; visibility: hidden; }
                        75%, 100% { opacity: 1; visibility: visible; }
                    }
                    @keyframes pbxShowBack {
                        0%, 24.9% { opacity: 0; visibility: hidden; }
                        25%, 74.9% { opacity: 1; visibility: visible; }
                        75%, 100% { opacity: 0; visibility: hidden; }
                    }
                    @keyframes pbxEdgeShine {
                        0%, 20% { opacity: 0; }
                        24%, 26% { opacity: 0.95; }
                        30%, 70% { opacity: 0; }
                        74%, 76% { opacity: 0.95; }
                        80%, 100% { opacity: 0; }
                    }
                    .pbx-face-front {
                        animation: pbxShowFront 4.5s linear infinite;
                    }
                    .pbx-face-back {
                        animation: pbxShowBack 4.5s linear infinite;
                    }
                    .pbx-edge-glint {
                        animation: pbxEdgeShine 4.5s linear infinite;
                    }
                </style>
            </defs>
            <!-- FRONT FACE (EEST): 0deg to 90deg and 270deg to 360deg -->
            <g class="pbx-face-front">
                <!-- Outer Tilted Cyber-Diamond Base (Rotated 45deg) -->
                <rect x="18" y="18" width="64" height="64" rx="16" transform="rotate(45 50 50)" fill="url(#pbxCorePlate)" stroke="url(#pbxRimGrad)" stroke-width="4.5"/>
                <!-- Inner Metallic Diamond Rim -->
                <rect x="25" y="25" width="50" height="50" rx="11" transform="rotate(45 50 50)" fill="#060913" stroke="url(#pbxDiamondGrad)" stroke-width="2" stroke-opacity="0.85"/>
                <!-- 3D Glass Light Reflection Facet -->
                <path d="M 50 8 L 88 46 L 50 50 L 12 46 Z" fill="#ffffff" fill-opacity="0.12"/>
                <path d="M 50 14 L 78 44 L 50 47 Z" fill="#00f2fe" fill-opacity="0.15"/>
                <!-- Mini Neon Corner Pips -->
                <circle cx="50" cy="8" r="2.5" fill="#00f2fe" filter="url(#pbxGlowEffect)"/>
                <circle cx="92" cy="50" r="2" fill="#e056fd"/>
                <circle cx="50" cy="92" r="2" fill="#00f2fe"/>
                <circle cx="8" cy="50" r="2" fill="#00f2fe"/>
                <!-- Neon Play Arrow Accent -->
                <path d="M 44 26 L 56 32 L 44 38 Z" fill="#00f2fe" opacity="0.95" filter="url(#pbxGlowEffect)"/>
                <!-- Stylized Bold 'pbx' Brandmark -->
                <text x="50" y="63" text-anchor="middle" font-family="'Montserrat', 'Arial Black', 'Trebuchet MS', system-ui, sans-serif" font-weight="900" font-size="25" letter-spacing="-0.5px" fill="url(#pbxTextGrad)" filter="url(#pbxGlowEffect)">pbx</text>
            </g>
            <!-- BACK FACE (TAGA): 90deg to 270deg (Un-mirrored horizontally via scale(-1, 1)) -->
            <g class="pbx-face-back" transform="translate(100, 0) scale(-1, 1)">
                <!-- Outer Reverse Cyber-Medallion Base -->
                <rect x="18" y="18" width="64" height="64" rx="16" transform="rotate(45 50 50)" fill="url(#pbxBackPlate)" stroke="url(#pbxBackRimGrad)" stroke-width="4.5"/>
                <!-- Inner Reverse Diamond Border -->
                <rect x="25" y="25" width="50" height="50" rx="11" transform="rotate(45 50 50)" fill="#070414" stroke="url(#pbxGoldGrad)" stroke-width="2" stroke-opacity="0.9"/>
                <!-- High-tech Radial Circuit Lines -->
                <line x1="50" y1="12" x2="50" y2="28" stroke="#ffd32a" stroke-width="1.5" stroke-dasharray="2 2" opacity="0.8"/>
                <line x1="50" y1="72" x2="50" y2="88" stroke="#ffd32a" stroke-width="1.5" stroke-dasharray="2 2" opacity="0.8"/>
                <line x1="12" y1="50" x2="28" y2="50" stroke="#ffd32a" stroke-width="1.5" stroke-dasharray="2 2" opacity="0.8"/>
                <line x1="72" y1="50" x2="88" y2="50" stroke="#ffd32a" stroke-width="1.5" stroke-dasharray="2 2" opacity="0.8"/>
                <!-- Reverse Center Cyber Playard Emblem ▶ -->
                <polygon points="42,34 66,50 42,66" fill="url(#pbxGoldGrad)" filter="url(#pbxGlowEffect)"/>
                <!-- Center Cyber Star Pip -->
                <circle cx="49" cy="50" r="3" fill="#ffffff"/>
                <!-- Stylized Bottom Subtext 'pbx' -->
                <text x="50" y="80" text-anchor="middle" font-family="'Montserrat', 'Arial Black', system-ui, sans-serif" font-weight="900" font-size="13" letter-spacing="1.5px" fill="url(#pbxGoldGrad)" opacity="0.95">PBX</text>
            </g>
            <!-- SIDE EDGE GLINT (KÜLG): Lights up sharply at 90deg and 270deg (25% and 75%) -->
            <g class="pbx-edge-glint" opacity="0">
                <rect x="46" y="8" width="8" height="84" rx="4" fill="url(#pbxEdgeGrad)" filter="url(#pbxGlowEffect)"/>
                <line x1="50" y1="6" x2="50" y2="94" stroke="#ffffff" stroke-width="2.5"/>
            </g>
        </svg>
        `;
    }

    public renderPlayCoinSvg(size = 22, className = ''): string {
        return `
        <svg data-currency="playcoin" aria-label="PlayCoin" class="${className}" width="${size}" height="${size}" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" style="vertical-align: middle; display: inline-block; filter: drop-shadow(0 0 5px rgba(255, 211, 42, 0.6));">
            <defs>
                <linearGradient id="coinGoldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#fff275"/>
                    <stop offset="40%" stop-color="#ffd32a"/>
                    <stop offset="100%" stop-color="#f39c12"/>
                </linearGradient>
                <linearGradient id="coinBorderGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#ffffff"/>
                    <stop offset="60%" stop-color="#ffd32a"/>
                    <stop offset="100%" stop-color="#d35400"/>
                </linearGradient>
            </defs>
            <circle cx="50" cy="50" r="46" fill="url(#coinGoldGrad)" stroke="url(#coinBorderGrad)" stroke-width="5"/>
            <circle cx="50" cy="50" r="37" fill="#d35400" fill-opacity="0.25" stroke="#ffffff" stroke-width="2" stroke-opacity="0.7" stroke-dasharray="3 3"/>
            <polygon points="50,22 58,38 76,40 62,53 66,71 50,62 34,71 38,53 24,40 42,38" fill="#ffffff" stroke="#e67e22" stroke-width="1.5" style="filter: drop-shadow(0 2px 4px rgba(0,0,0,0.3));"/>
        </svg>
        `;
    }
    // --- Playard AI Audit Log ---

    getCurrentUsername(): string {
        return this.currentUserUsername || 'Guest';
    }

    saveAiAuditLog(params: {
        username: string;
        prompt: string;
        intent: string;
        isSafe: boolean;
        riskLevel?: string;
        violations?: string[];
        stepsCount: number;
        gameId?: string;
        gameTitle?: string;
        status?: string;
        error?: string;
    }): any {
        const logs = this.getAiAuditLogs();
        const entry = {
            id: 'ailog_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
            timestamp: Date.now(),
            username: params.username,
            prompt: params.prompt,
            intent: params.intent,
            isSafe: params.isSafe,
            riskLevel: params.riskLevel || 'safe',
            violations: params.violations,
            stepsCount: params.stepsCount,
            gameId: params.gameId,
            gameTitle: params.gameTitle,
            status: params.status || 'success',
            error: params.error
        };
        logs.push(entry);
        try {
            localStorage.setItem('playard_ai_audit_logs', JSON.stringify(logs));
        } catch (e) {}
        try {
            window.dispatchEvent(new CustomEvent('playard_ai_logs_updated'));
        } catch (e) {}
        return entry;
    }

    getAiAuditLogs(): any[] {
        try {
            const raw = localStorage.getItem('playard_ai_audit_logs');
            return raw ? JSON.parse(raw) : [];
        } catch (e) {
            return [];
        }
    }
}

export const yardService = new YardService();
export const playbuxService = yardService;

// Expose globally on window for all platform pages & tests
if (typeof window !== 'undefined') {
    (window as any).yardService = yardService;
    (window as any).playbuxService = yardService;
    try {
        friendService.autoTrackCurrentGame();
    } catch (e) {}
}
