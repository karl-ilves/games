import { getLocalProfiles, getCurrentUserProfile, isOwnerUser, formatOwnerNametag } from '../../auth';
import { supabase, supabaseUrl, supabaseAnonKey } from '../../lib/supabase';

export interface Friend {
    username: string;
    displayName: string;
    avatarColor?: string;
    isOnline?: boolean;
    status?: string;
}

export interface FriendRequest {
    id: string;
    fromUsername: string;
    fromDisplayName: string;
    fromColor?: string;
    toUsername: string;
    timestamp: number;
}

export interface PlayerSearchResult {
    username: string;
    displayName: string;
    color?: string;
    isFriend: boolean;
    hasPendingOutgoing: boolean;
    hasPendingIncoming: boolean;
}

function generateUUID(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
        const r = Math.random() * 16 | 0, v = c === 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
    });
}

function getPlayerColor(username: string): string {
    const colors = ['#3498db', '#e67e22', '#9b59b6', '#1abc9c', '#e74c3c', '#0be881', '#00f2fe', '#f39c12', '#fd79a8'];
    let hash = 0;
    for (let i = 0; i < username.length; i++) {
        hash = username.charCodeAt(i) + ((hash << 5) - hash);
    }
    return colors[Math.abs(hash) % colors.length];
}

export class FriendService {
    private cachedSupabasePlayers: { username: string; displayName: string; color: string }[] = [];
    private broadcastChannel: BroadcastChannel | null = null;
    private supabaseChannel: any = null;
    private heartbeatInterval: any = null;
    private isTrackingCurrentGame: boolean = false;

    constructor() {
        this.fetchSupabaseProfiles();
        this.initSyncChannels();
        if (typeof window !== 'undefined') {
            window.addEventListener('playard_game_played', (evt: any) => {
                try {
                    const game = evt.detail;
                    const profile = getCurrentUserProfile();
                    if (profile && profile.username && game) {
                        this.setPlayerActiveGame(profile.username, {
                            id: game.id,
                            title: game.title,
                            url: game.url
                        });
                    }
                } catch (e) {}
            });
            window.addEventListener('playard_auth_changed', () => {
                this.autoTrackCurrentGame();
            });
            // Auto track current game if opened directly
            setTimeout(() => this.autoTrackCurrentGame(), 100);
        }
    }

    private getFriendsKey(username: string): string {
        return `playard_friends_${username.toLowerCase()}`;
    }

    private getIncomingRequestsKey(username: string): string {
        return `playard_friend_requests_in_${username.toLowerCase()}`;
    }

    private getOutgoingRequestsKey(username: string): string {
        return `playard_friend_requests_out_${username.toLowerCase()}`;
    }

    public async fetchSupabaseProfiles() {
        if (!supabase) return;
        try {
            const { data, error } = await supabase.from('profiles').select('id, username, display_name, is_admin');
            if (data && Array.isArray(data) && !error) {
                this.cachedSupabasePlayers = data
                    .filter(p => p.username && p.username.trim())
                    .map(p => {
                        const rawUser = p.username.trim();
                        const rawDisplay = p.display_name || rawUser;
                        const isOwner = isOwnerUser(rawUser) || isOwnerUser(rawDisplay);
                        return {
                            username: rawUser,
                            displayName: formatOwnerNametag(rawDisplay, isOwner ? true : undefined),
                            color: getPlayerColor(rawUser)
                        };
                    });
                window.dispatchEvent(new CustomEvent('playard_friends_updated'));
            }
        } catch (e) {
            console.warn('Could not fetch Supabase profiles:', e);
        }
    }

    private initSyncChannels() {
        if (typeof BroadcastChannel !== 'undefined') {
            try {
                this.broadcastChannel = new BroadcastChannel('playard_friends_sync');
                this.broadcastChannel.onmessage = (event) => {
                    const data = event.data;
                    if (!data || !data.type) return;
                    this.handleIncomingSyncEvent(data);
                };
            } catch (e) {}
        }

        if (supabase) {
            try {
                this.supabaseChannel = supabase.channel('playard_global_friends_sync', {
                    config: { broadcast: { self: false } }
                });
                this.supabaseChannel.on('broadcast', { event: 'friend_action' }, (payload: any) => {
                    if (payload && payload.payload) {
                        this.handleIncomingSyncEvent(payload.payload);
                    }
                }).subscribe();
            } catch (e) {}

            try {
                supabase.channel('playard_friends_db_sync')
                    .on('postgres_changes', {
                        event: '*',
                        schema: 'public',
                        table: 'user_created_games'
                    }, () => {
                        const profile = getCurrentUserProfile();
                        if (profile?.username) {
                            this.syncCloudFriends(profile.username);
                        }
                    })
                    .subscribe();
            } catch (e) {}
        }
    }

    private broadcastAction(eventData: any) {
        try {
            this.broadcastChannel?.postMessage(eventData);
        } catch (e) {}

        try {
            this.supabaseChannel?.send({
                type: 'broadcast',
                event: 'friend_action',
                payload: eventData
            });
        } catch (e) {}
    }

    private cleanRequestsAfterAccept(userA: string, userB: string) {
        const uA = userA.toLowerCase().trim();
        const uB = userB.toLowerCase().trim();

        const inA = this.getIncomingRequests(uA).filter(r => r.fromUsername.toLowerCase().trim() !== uB);
        localStorage.setItem(this.getIncomingRequestsKey(uA), JSON.stringify(inA));

        const inB = this.getIncomingRequests(uB).filter(r => r.fromUsername.toLowerCase().trim() !== uA);
        localStorage.setItem(this.getIncomingRequestsKey(uB), JSON.stringify(inB));

        const outA = this.getOutgoingRequests(uA).filter(u => u.toLowerCase().trim() !== uB);
        localStorage.setItem(this.getOutgoingRequestsKey(uA), JSON.stringify(outA));

        const outB = this.getOutgoingRequests(uB).filter(u => u.toLowerCase().trim() !== uA);
        localStorage.setItem(this.getOutgoingRequestsKey(uB), JSON.stringify(outB));
    }

    private addFriendDirect(ownerUsername: string, friendUsername: string, friendDisplayName?: string) {
        const owner = ownerUsername.toLowerCase().trim();
        const list = this.getFriends(owner);
        if (!list.some(f => f.username.toLowerCase().trim() === friendUsername.toLowerCase().trim())) {
            list.push({
                username: friendUsername,
                displayName: friendDisplayName || friendUsername,
                avatarColor: getPlayerColor(friendUsername),
                isOnline: true
            });
            localStorage.setItem(this.getFriendsKey(owner), JSON.stringify(list));
        }
    }

    private removeFriendDirect(ownerUsername: string, friendUsername: string) {
        const owner = ownerUsername.toLowerCase().trim();
        const list = this.getFriends(owner).filter(f => f.username.toLowerCase().trim() !== friendUsername.toLowerCase().trim());
        localStorage.setItem(this.getFriendsKey(owner), JSON.stringify(list));
    }

    private handleIncomingSyncEvent(data: any) {
        if (!data || !data.type) return;

        if (data.type === 'friend_request' && data.toUsername) {
            const toUser = data.toUsername.toLowerCase().trim();
            const fromUser = data.fromUsername;
            const inKey = this.getIncomingRequestsKey(toUser);
            const inList = this.getIncomingRequests(toUser);
            if (!inList.some(r => r.fromUsername.toLowerCase().trim() === fromUser.toLowerCase().trim())) {
                inList.push({
                    id: data.id || `req_${fromUser}_${Date.now()}`,
                    fromUsername: fromUser,
                    fromDisplayName: data.fromDisplayName || fromUser,
                    fromColor: data.fromColor || getPlayerColor(fromUser),
                    toUsername: data.toUsername,
                    timestamp: data.timestamp || Date.now()
                });
                localStorage.setItem(inKey, JSON.stringify(inList));
            }
        } else if (data.type === 'friend_accept' && data.fromUsername && data.toUsername) {
            const userA = data.fromUsername;
            const userB = data.toUsername;

            this.cleanRequestsAfterAccept(userA, userB);
            this.addFriendDirect(userA, userB, data.displayNameB || userB);
            this.addFriendDirect(userB, userA, data.displayNameA || userA);
        } else if (data.type === 'friend_decline' && data.fromUsername && data.toUsername) {
            this.cleanRequestsAfterAccept(data.fromUsername, data.toUsername);
        } else if (data.type === 'friend_remove' && data.fromUsername && data.toUsername) {
            this.removeFriendDirect(data.fromUsername, data.toUsername);
            this.removeFriendDirect(data.toUsername, data.fromUsername);
        } else if (data.type === 'player_active_game' && data.username) {
            const u = data.username.toLowerCase().trim();
            try {
                if (data.game && data.game.url) {
                    localStorage.setItem(`playard_active_game_${u}`, JSON.stringify(data.game));
                } else {
                    localStorage.removeItem(`playard_active_game_${u}`);
                }
            } catch (e) {}
            window.dispatchEvent(new CustomEvent('playard_friends_updated', { detail: data }));
            return;
        }

        window.dispatchEvent(new CustomEvent('playard_friends_updated', { detail: data }));
    }

    public async syncCloudFriends(currentUsername: string) {
        const isTestEnv = typeof window !== 'undefined' && ((window as any).__PLAYARD_TEST_MODE__ || navigator.webdriver);
        if (!supabase || !currentUsername || isTestEnv) return;
        const cleanUser = currentUsername.toLowerCase().trim();
        try {
            let inChanged = false;
            let frChanged = false;
            // 1. Fetch pending friend requests for current user from cloud
            const { data: reqs } = await supabase
                .from('user_created_games')
                .select('*')
                .eq('category', 'friend_request')
                .eq('status', 'pending');

            if (Array.isArray(reqs)) {
                const inList = this.getIncomingRequests(cleanUser);

                reqs.forEach(r => {
                    try {
                        const parsed = typeof r.description === 'string' ? JSON.parse(r.description) : r.description;
                        if (parsed && parsed.toUsername && parsed.toUsername.toLowerCase().trim() === cleanUser) {
                            if (!inList.some(item => item.fromUsername.toLowerCase().trim() === parsed.fromUsername.toLowerCase().trim())) {
                                inList.push({
                                    id: r.id,
                                    fromUsername: parsed.fromUsername,
                                    fromDisplayName: parsed.fromDisplayName || parsed.fromUsername,
                                    fromColor: parsed.fromColor || getPlayerColor(parsed.fromUsername),
                                    toUsername: parsed.toUsername,
                                    timestamp: parsed.timestamp || (r.created_at ? new Date(r.created_at).getTime() : Date.now())
                                });
                                inChanged = true;
                            }
                        }
                    } catch (e) {}
                });

                if (inChanged) {
                    localStorage.setItem(this.getIncomingRequestsKey(cleanUser), JSON.stringify(inList));
                }
            }

            // 2. Fetch active friendships from cloud
            const { data: rels } = await supabase
                .from('user_created_games')
                .select('*')
                .eq('category', 'friend_relation')
                .eq('status', 'active');

            if (Array.isArray(rels)) {
                const myFriends = this.getFriends(cleanUser);
                frChanged = false;

                rels.forEach(rel => {
                    try {
                        const parsed = typeof rel.description === 'string' ? JSON.parse(rel.description) : rel.description;
                        if (parsed && (parsed.user1?.toLowerCase().trim() === cleanUser || parsed.user2?.toLowerCase().trim() === cleanUser)) {
                            const otherUser = parsed.user1?.toLowerCase().trim() === cleanUser ? parsed.user2 : parsed.user1;
                            const otherDisplayName = parsed.user1?.toLowerCase().trim() === cleanUser 
                                ? (parsed.displayName2 || otherUser) 
                                : (parsed.displayName1 || otherUser);
                            if (otherUser && !myFriends.some(f => f.username.toLowerCase().trim() === otherUser.toLowerCase().trim())) {
                                myFriends.push({
                                    username: otherUser,
                                    displayName: otherDisplayName,
                                    avatarColor: getPlayerColor(otherUser),
                                    isOnline: true
                                });
                                frChanged = true;
                            }
                        }
                    } catch (e) {}
                });

                if (frChanged) {
                    localStorage.setItem(this.getFriendsKey(cleanUser), JSON.stringify(myFriends));
                }
            }

            // 3. Fetch active player games from cloud (so friends see what game you're playing across devices!)
            const { data: activeGames } = await supabase
                .from('user_created_games')
                .select('*')
                .eq('category', 'player_active_game')
                .eq('status', 'playing');

            let agChanged = false;
            if (Array.isArray(activeGames)) {
                const now = Date.now();
                activeGames.forEach(ag => {
                    try {
                        const parsed = typeof ag.description === 'string' ? JSON.parse(ag.description) : ag.description;
                        const pUser = (ag.creator_username || '').toLowerCase().trim();
                        if (pUser && parsed && parsed.url) {
                            // Active within last 30 minutes
                            if (now - (parsed.timestamp || 0) < 1800000) {
                                localStorage.setItem(`playard_active_game_${pUser}`, JSON.stringify(parsed));
                                agChanged = true;
                            } else {
                                localStorage.removeItem(`playard_active_game_${pUser}`);
                            }
                        }
                    } catch (e) {}
                });
            }

            if (inChanged || frChanged || agChanged) {
                window.dispatchEvent(new CustomEvent('playard_friends_updated', { detail: { username: cleanUser } }));
            }
        } catch (e) {
            console.warn('Could not sync cloud friends:', e);
        }
    }

    private getTabSessionId(): string {
        try {
            let sid = sessionStorage.getItem('playard_tab_sid');
            if (!sid) {
                sid = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
                sessionStorage.setItem('playard_tab_sid', sid);
            }
            return sid;
        } catch {
            return 'tab_' + Math.random().toString(36).slice(2, 10);
        }
    }

    public async setPlayerActiveGame(username: string, game: { id: string; title: string; url: string }) {
        if (!username || !game) return;
        const cleanUser = username.toLowerCase().trim();
        const cleanGameId = (game.id || '').toLowerCase().trim();
        const isGuest = cleanUser.startsWith('guest_');
        const nowMs = Date.now();
        const nowIso = new Date(nowMs).toISOString();
        const data = {
            ...game,
            id: cleanGameId || game.id,
            timestamp: nowMs
        };
        try {
            localStorage.setItem(`playard_active_game_${cleanUser}`, JSON.stringify(data));
        } catch (e) {}

        if (!isGuest) {
            this.broadcastAction({
                type: 'player_active_game',
                username: cleanUser,
                game: data
            });
            window.dispatchEvent(new CustomEvent('playard_friends_updated', { detail: { username: cleanUser, game: data } }));
        }

        // Persist to Supabase Cloud so players & friends on any device/browser see live count!
        const isTestEnv = typeof window !== 'undefined' && ((window as any).__PLAYARD_TEST_MODE__ || navigator.webdriver);
        const dummySet = new Set(['driver_bob', 'playeralpha', 'playerbeta', 'historicalplayer1', 'bantestplayer99', 'kawe1234', 'player9yo', 'minionbanana0_0']);
        if (supabase && !isTestEnv && !dummySet.has(cleanUser) && !cleanUser.startsWith('test_')) {
            try {
                const gameTitleKey = `ACTIVE_GAME:${cleanUser}`;
                const { data: existing } = await supabase
                    .from('user_created_games')
                    .select('id')
                    .eq('category', 'player_active_game')
                    .eq('creator_username', cleanUser);

                if (existing && existing.length > 0) {
                    await supabase
                        .from('user_created_games')
                        .update({
                            title: gameTitleKey,
                            description: JSON.stringify(data),
                            status: 'playing',
                            updated_at: nowIso
                        })
                        .eq('id', existing[0].id);

                    // Clean up any historical duplicate rows for this user
                    if (existing.length > 1) {
                        const extraIds = existing.slice(1).map(r => r.id);
                        await supabase.from('user_created_games').delete().in('id', extraIds);
                    }
                } else {
                    await supabase
                        .from('user_created_games')
                        .insert({
                            id: generateUUID(),
                            creator_username: cleanUser,
                            title: gameTitleKey,
                            description: JSON.stringify(data),
                            category: 'player_active_game',
                            status: 'playing',
                            updated_at: nowIso
                        });
                }

                // Also ensure real logged-in players are recorded in GAME_STATS:<game.id> uniquePlayers
                if (cleanGameId && !isGuest) {
                    const statsKey = `GAME_STATS:${cleanGameId}`;
                    const { data: statsRows } = await supabase
                        .from('user_created_games')
                        .select('id, description')
                        .eq('category', 'game_stats_meta')
                        .eq('title', statsKey)
                        .limit(1);

                    if (statsRows && statsRows.length > 0) {
                        const parsed = typeof statsRows[0].description === 'string'
                            ? JSON.parse(statsRows[0].description)
                            : statsRows[0].description;
                        const uList: string[] = Array.isArray(parsed?.uniquePlayers) ? parsed.uniquePlayers : [];
                        if (!uList.map(x => String(x).toLowerCase()).includes(cleanUser)) {
                            uList.push(cleanUser);
                            await supabase
                                .from('user_created_games')
                                .update({
                                    description: JSON.stringify({
                                        gameId: cleanGameId,
                                        likedBy: Array.isArray(parsed?.likedBy) ? parsed.likedBy : [],
                                        uniquePlayers: uList,
                                        updatedAt: nowMs
                                    }),
                                    status: 'active'
                                })
                                .eq('id', statsRows[0].id);
                        }
                    } else {
                        await supabase
                            .from('user_created_games')
                            .insert({
                                id: generateUUID(),
                                creator_username: 'PlayardStats',
                                title: statsKey,
                                description: JSON.stringify({
                                    gameId: cleanGameId,
                                    likedBy: [],
                                    uniquePlayers: [cleanUser],
                                    updatedAt: nowMs
                                }),
                                category: 'game_stats_meta',
                                status: 'active'
                            });
                    }
                }
            } catch (e) {
                console.warn('Could not sync active game to Supabase:', e);
            }
        }
    }

    public async clearPlayerActiveGame(username: string, useKeepalive = false) {
        if (!username) return;
        const cleanUser = username.toLowerCase().trim();
        try {
            localStorage.removeItem(`playard_active_game_${cleanUser}`);
            localStorage.removeItem(`playard_recently_played_${cleanUser}`);
        } catch (e) {}

        if (!cleanUser.startsWith('guest_')) {
            this.broadcastAction({
                type: 'player_active_game',
                username: cleanUser,
                game: null
            });
            window.dispatchEvent(new CustomEvent('playard_friends_updated', { detail: { username: cleanUser, game: null } }));
        }

        const isTestEnv = typeof window !== 'undefined' && ((window as any).__PLAYARD_TEST_MODE__ || navigator.webdriver);
        if (supabase && !isTestEnv && !cleanUser.startsWith('test_')) {
            const payload = {
                status: 'idle',
                description: JSON.stringify({ timestamp: Date.now(), exitedAt: Date.now() }),
                updated_at: new Date().toISOString()
            };
            if (useKeepalive && typeof fetch !== 'undefined' && supabaseUrl && supabaseAnonKey) {
                try {
                    const url = `${supabaseUrl}/rest/v1/user_created_games?category=eq.player_active_game&creator_username=eq.${encodeURIComponent(cleanUser)}`;
                    fetch(url, {
                        method: 'PATCH',
                        keepalive: true,
                        headers: {
                            apikey: supabaseAnonKey,
                            Authorization: `Bearer ${supabaseAnonKey}`,
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify(payload)
                    }).catch(() => {});
                    return;
                } catch {}
            }
            try {
                await supabase
                    .from('user_created_games')
                    .update(payload)
                    .eq('category', 'player_active_game')
                    .eq('creator_username', cleanUser);
            } catch (e) {
                console.warn('Could not clear active game in Supabase:', e);
            }
        }
    }

    public getPlayerActivity(username: string): { isPlaying: boolean; gameId?: string; gameTitle?: string; gameUrl?: string } {
        if (!username) return { isPlaying: false };
        try {
            const raw = localStorage.getItem(`playard_active_game_${username.toLowerCase().trim()}`);
            if (raw) {
                const data = JSON.parse(raw);
                // Active within last 30 minutes
                if (data && data.url && (Date.now() - (data.timestamp || 0) < 1800000)) {
                    return {
                        isPlaying: true,
                        gameId: data.id,
                        gameTitle: data.title,
                        gameUrl: data.url
                    };
                }
            }

            // Check recently played by this user within last 15 minutes
            const rawRecent = localStorage.getItem(`playard_recently_played_${username.toLowerCase().trim()}`);
            if (rawRecent) {
                const list = JSON.parse(rawRecent);
                if (Array.isArray(list) && list.length > 0) {
                    const top = list[0];
                    if (top && top.url && (Date.now() - (top.lastPlayed || 0) < 900000)) {
                        return {
                            isPlaying: true,
                            gameId: top.id,
                            gameTitle: top.title,
                            gameUrl: top.url
                        };
                    }
                }
            }
        } catch (e) {}
        return { isPlaying: false };
    }

    public async fetchPlayerActivityFromCloud(username: string): Promise<{ isPlaying: boolean; gameId?: string; gameTitle?: string; gameUrl?: string }> {
        if (!username) return { isPlaying: false };
        const cleanUser = username.toLowerCase().trim();
        const local = this.getPlayerActivity(cleanUser);
        if (local.isPlaying) return local;

        const isTestEnv = typeof window !== 'undefined' && ((window as any).__PLAYARD_TEST_MODE__ || navigator.webdriver);
        if (!supabase || isTestEnv) return local;
        try {
            const { data } = await supabase
                .from('user_created_games')
                .select('*')
                .eq('category', 'player_active_game')
                .eq('creator_username', cleanUser)
                .eq('status', 'playing')
                .order('created_at', { ascending: false })
                .limit(1);

            if (data && data.length > 0) {
                const row = data[0];
                const parsed = typeof row.description === 'string' ? JSON.parse(row.description) : row.description;
                if (parsed && parsed.url && (Date.now() - (parsed.timestamp || 0) < 1800000)) {
                    localStorage.setItem(`playard_active_game_${cleanUser}`, JSON.stringify(parsed));
                    return {
                        isPlaying: true,
                        gameId: parsed.id,
                        gameTitle: parsed.title,
                        gameUrl: parsed.url
                    };
                }
            }
        } catch (e) {}
        return { isPlaying: false };
    }

    public autoTrackCurrentGame() {
        if (typeof window === 'undefined') return;
        const profile = getCurrentUserProfile();
        const activeIdent = (profile && profile.username && profile.username.trim())
            ? profile.username.trim()
            : `guest_${this.getTabSessionId()}`;

        const path = window.location.pathname.toLowerCase();
        let gameInfo: { id: string; title: string; url: string } | null = null;

        if (path.includes('/games/flight/')) {
            gameInfo = { id: 'flight', title: '✈️ 3D Flight Simulator', url: '/games/flight/index.html' };
        } else if (path.includes('/games/mmp1/')) {
            gameInfo = { id: 'mmp1', title: '⚔️ MMP1: Multi-Map Battle Arena', url: '/games/mmp1/index.html' };
        } else if (path.includes('/games/metro/')) {
            gameInfo = { id: 'metro', title: '🚇 Last Metro', url: '/games/metro/index.html' };
        } else if (path.includes('/games/train/')) {
            gameInfo = { id: 'train', title: '🚆 3D Train Simulator', url: '/games/train/index.html' };
        } else if (path.includes('/games/crown/')) {
            gameInfo = { id: 'crown', title: '👑 24K Crown Obby', url: '/games/crown/index.html' };
        } else if (path.includes('/games/obby/')) {
            gameInfo = { id: 'obby', title: '🏃 3D Parkour Obby', url: '/games/obby/index.html' };
        } else if (path.includes('/games/cooking/')) {
            gameInfo = { id: 'cooking', title: '🍳 3D Master Chef', url: '/games/cooking/index.html' };
        } else if (path.includes('/games/rocket/')) {
            gameInfo = { id: 'rocket', title: '🚀 3D Rocket Builder', url: '/games/rocket/index.html' };
        } else if (path.includes('/games/creator/')) {
            gameInfo = { id: 'creator', title: '🛠️ 3D Game Creator Studio', url: '/games/creator/index.html' };
        } else if (path.includes('/games/citycar/')) {
            gameInfo = { id: 'citycar', title: '🚓 3D City Car Driving', url: '/games/citycar/index.html' };
        } else if (path.includes('/games/defender/')) {
            gameInfo = { id: 'defender', title: '🛡️ 3D Base Defender', url: '/games/defender/index.html' };
        } else if (path.includes('/games/breakout/')) {
            gameInfo = { id: 'breakout', title: '🟢 2D Breakout', url: '/games/breakout/index.html' };
        } else if (path.includes('/games/snake/')) {
            gameInfo = { id: 'snake', title: '🐍 2D Snake', url: '/games/snake/index.html' };
        } else if (path.includes('/games/tetris/')) {
            gameInfo = { id: 'tetris', title: '🧱 2D Tetris', url: '/games/tetris/index.html' };
        } else if (path.includes('/games/gungame/')) {
            gameInfo = { id: 'gungame', title: '🔫 3D Gun Game Arena', url: '/games/gungame/index.html' };
        } else if (path.includes('/games/floorislava/')) {
            gameInfo = { id: 'floorislava', title: '🌋 3D The Floor Is Lava', url: '/games/floorislava/index.html' };
        } else if (path.includes('/games/911simulator/')) {
            gameInfo = { id: '911simulator', title: '🚨 911 Emergency Simulator', url: '/games/911simulator/index.html' };
        } else if (path.includes('/games/play/')) {
            const titleEl = document.querySelector('title')?.textContent || 'Community Game';
            gameInfo = { id: 'play', title: `🎮 ${titleEl}`, url: window.location.pathname + window.location.search };
        }

        if (gameInfo) {
            let lastTrackedIdent = activeIdent;
            const resolveIdent = () => {
                const prof = getCurrentUserProfile();
                return (prof && prof.username && prof.username.trim())
                    ? prof.username.trim()
                    : activeIdent;
            };

            try {
                sessionStorage.setItem('playard_tab_in_game', lastTrackedIdent);
            } catch (e) {}

            this.setPlayerActiveGame(lastTrackedIdent, gameInfo);

            if (!this.heartbeatInterval) {
                this.heartbeatInterval = setInterval(() => {
                    const ident = resolveIdent();
                    if (ident !== lastTrackedIdent) {
                        this.clearPlayerActiveGame(lastTrackedIdent, false);
                        lastTrackedIdent = ident;
                        try {
                            sessionStorage.setItem('playard_tab_in_game', lastTrackedIdent);
                        } catch (e) {}
                    }
                    if (gameInfo) {
                        this.setPlayerActiveGame(ident, gameInfo);
                    }
                }, 15000);
            }

            if (!this.isTrackingCurrentGame) {
                this.isTrackingCurrentGame = true;
                const clearOnExit = () => {
                    const ident = resolveIdent();
                    try {
                        sessionStorage.removeItem('playard_tab_in_game');
                    } catch (e) {}
                    this.clearPlayerActiveGame(ident, true);
                    if (lastTrackedIdent !== ident) {
                        this.clearPlayerActiveGame(lastTrackedIdent, true);
                    }
                };
                window.addEventListener('beforeunload', clearOnExit);
                window.addEventListener('pagehide', clearOnExit);
                document.addEventListener('visibilitychange', () => {
                    if (document.visibilityState === 'visible' && gameInfo) {
                        const ident = resolveIdent();
                        this.setPlayerActiveGame(ident, gameInfo);
                    }
                });
            }
        } else {
            // Player is on the Hub menu (not inside a game)
            if (this.heartbeatInterval) {
                clearInterval(this.heartbeatInterval);
                this.heartbeatInterval = null;
            }
            let prevIdent: string | null = null;
            try {
                prevIdent = sessionStorage.getItem('playard_tab_in_game');
                if (prevIdent) {
                    sessionStorage.removeItem('playard_tab_in_game');
                }
            } catch (e) {}
            if (prevIdent) {
                this.clearPlayerActiveGame(prevIdent, false);
            }
        }
    }

    public initUser(username: string, _displayName?: string) {
        if (!username) return;
        const clean = username.toLowerCase().trim();
        const inKey = this.getIncomingRequestsKey(clean);
        const frKey = this.getFriendsKey(clean);

        // Initialize empty lists if not already present
        if (localStorage.getItem(inKey) === null) {
            localStorage.setItem(inKey, JSON.stringify([]));
        }
        if (localStorage.getItem(frKey) === null) {
            localStorage.setItem(frKey, JSON.stringify([]));
        }
    }

    public getFriends(username: string): Friend[] {
        if (!username) return [];
        try {
            const raw = localStorage.getItem(this.getFriendsKey(username));
            if (raw) return JSON.parse(raw);
        } catch (e) {}
        return [];
    }

    public getIncomingRequests(username: string): FriendRequest[] {
        if (!username) return [];
        try {
            const raw = localStorage.getItem(this.getIncomingRequestsKey(username));
            if (raw) return JSON.parse(raw);
        } catch (e) {}
        return [];
    }

    public getOutgoingRequests(username: string): string[] {
        if (!username) return [];
        try {
            const raw = localStorage.getItem(this.getOutgoingRequestsKey(username));
            if (raw) return JSON.parse(raw);
        } catch (e) {}
        return [];
    }

    public async sendFriendRequest(fromUsername: string, fromDisplayName: string, toUsername: string): Promise<boolean> {
        if (!fromUsername || !toUsername || fromUsername.toLowerCase().trim() === toUsername.toLowerCase().trim()) {
            return false;
        }

        const cleanFrom = fromUsername.trim();
        const cleanTo = toUsername.trim();

        // 1. Add to sender's outgoing requests locally
        const outList = this.getOutgoingRequests(cleanFrom);
        if (!outList.some(u => u.toLowerCase().trim() === cleanTo.toLowerCase().trim())) {
            outList.push(cleanTo);
            localStorage.setItem(this.getOutgoingRequestsKey(cleanFrom), JSON.stringify(outList));
        }

        // 2. Add to recipient's incoming requests locally (for local tab/browser testing)
        const inList = this.getIncomingRequests(cleanTo);
        const exists = inList.some(r => r.fromUsername.toLowerCase().trim() === cleanFrom.toLowerCase().trim());
        const newReq: FriendRequest = {
            id: generateUUID(),
            fromUsername: cleanFrom,
            fromDisplayName: fromDisplayName || cleanFrom,
            fromColor: getPlayerColor(cleanFrom),
            toUsername: cleanTo,
            timestamp: Date.now()
        };

        if (!exists) {
            inList.push(newReq);
            localStorage.setItem(this.getIncomingRequestsKey(cleanTo), JSON.stringify(inList));
        }

        // 3. Save to Supabase Cloud so offline users receive it!
        const isTestEnv = typeof window !== 'undefined' && ((window as any).__PLAYARD_TEST_MODE__ || navigator.webdriver);
        if (supabase && !isTestEnv) {
            try {
                const reqTitle = `FRIEND_REQ:${cleanFrom.toLowerCase()}->${cleanTo.toLowerCase()}`;
                const { data: existing } = await supabase
                    .from('user_created_games')
                    .select('id')
                    .eq('category', 'friend_request')
                    .eq('title', reqTitle)
                    .eq('status', 'pending');

                if (!existing || existing.length === 0) {
                    await supabase.from('user_created_games').insert({
                        id: newReq.id,
                        creator_username: cleanFrom.toLowerCase(),
                        title: reqTitle,
                        description: JSON.stringify(newReq),
                        category: 'friend_request',
                        status: 'pending'
                    });
                }
            } catch (e) {
                console.warn('Could not persist friend request to Supabase:', e);
            }
        }

        // 4. Broadcast to other tabs/players in real time
        this.broadcastAction({
            type: 'friend_request',
            ...newReq
        });

        window.dispatchEvent(new CustomEvent('playard_friends_updated', { detail: { username: cleanFrom } }));
        return true;
    }

    public async acceptFriendRequest(currentUsername: string, fromUsername: string): Promise<boolean> {
        if (!currentUsername || !fromUsername) return false;
        const cleanCurrent = currentUsername.trim();
        const cleanFrom = fromUsername.trim();

        // 1. Remove from requests locally
        this.cleanRequestsAfterAccept(cleanFrom, cleanCurrent);

        // 2. Add to friends locally
        this.addFriendDirect(cleanCurrent, cleanFrom);
        this.addFriendDirect(cleanFrom, cleanCurrent);

        // 3. Update in Supabase Cloud
        const isTestEnv = typeof window !== 'undefined' && ((window as any).__PLAYARD_TEST_MODE__ || navigator.webdriver);
        if (supabase && !isTestEnv) {
            try {
                await supabase
                    .from('user_created_games')
                    .update({ status: 'accepted' })
                    .eq('category', 'friend_request')
                    .in('title', [
                        `FRIEND_REQ:${cleanFrom.toLowerCase()}->${cleanCurrent.toLowerCase()}`,
                        `FRIEND_REQ:${cleanCurrent.toLowerCase()}->${cleanFrom.toLowerCase()}`
                    ]);

                const relId = generateUUID();
                await supabase.from('user_created_games').insert({
                    id: relId,
                    creator_username: cleanCurrent.toLowerCase(),
                    title: `FRIEND:${cleanCurrent.toLowerCase()}<->${cleanFrom.toLowerCase()}`,
                    description: JSON.stringify({
                        user1: cleanCurrent.toLowerCase(),
                        user2: cleanFrom.toLowerCase(),
                        displayName1: cleanCurrent,
                        displayName2: cleanFrom,
                        timestamp: Date.now()
                    }),
                    category: 'friend_relation',
                    status: 'active'
                });
            } catch (e) {
                console.warn('Could not update friend acceptance in cloud:', e);
            }
        }

        // 4. Broadcast acceptance
        this.broadcastAction({
            type: 'friend_accept',
            fromUsername: cleanFrom,
            toUsername: cleanCurrent,
            displayNameA: cleanFrom,
            displayNameB: cleanCurrent,
            timestamp: Date.now()
        });

        window.dispatchEvent(new CustomEvent('playard_friends_updated', { detail: { username: cleanCurrent } }));
        return true;
    }

    public async declineFriendRequest(currentUsername: string, fromUsername: string): Promise<boolean> {
        if (!currentUsername || !fromUsername) return false;
        const cleanCurrent = currentUsername.trim();
        const cleanFrom = fromUsername.trim();

        this.cleanRequestsAfterAccept(cleanFrom, cleanCurrent);

        const isTestEnv = typeof window !== 'undefined' && ((window as any).__PLAYARD_TEST_MODE__ || navigator.webdriver);
        if (supabase && !isTestEnv) {
            try {
                await supabase
                    .from('user_created_games')
                    .update({ status: 'declined' })
                    .eq('category', 'friend_request')
                    .in('title', [
                        `FRIEND_REQ:${cleanFrom.toLowerCase()}->${cleanCurrent.toLowerCase()}`,
                        `FRIEND_REQ:${cleanCurrent.toLowerCase()}->${cleanFrom.toLowerCase()}`
                    ]);
            } catch (e) {}
        }

        this.broadcastAction({
            type: 'friend_decline',
            fromUsername: cleanFrom,
            toUsername: cleanCurrent,
            timestamp: Date.now()
        });

        window.dispatchEvent(new CustomEvent('playard_friends_updated', { detail: { username: cleanCurrent } }));
        return true;
    }

    public async removeFriend(currentUsername: string, friendUsername: string): Promise<boolean> {
        if (!currentUsername || !friendUsername) return false;
        const cleanCurrent = currentUsername.trim();
        const cleanFriend = friendUsername.trim();

        this.removeFriendDirect(cleanCurrent, cleanFriend);
        this.removeFriendDirect(cleanFriend, cleanCurrent);

        const isTestEnv = typeof window !== 'undefined' && ((window as any).__PLAYARD_TEST_MODE__ || navigator.webdriver);
        if (supabase && !isTestEnv) {
            try {
                await supabase
                    .from('user_created_games')
                    .update({ status: 'removed' })
                    .eq('category', 'friend_relation')
                    .in('title', [
                        `FRIEND:${cleanCurrent.toLowerCase()}<->${cleanFriend.toLowerCase()}`,
                        `FRIEND:${cleanFriend.toLowerCase()}<->${cleanCurrent.toLowerCase()}`
                    ]);
            } catch (e) {}
        }

        this.broadcastAction({
            type: 'friend_remove',
            fromUsername: cleanCurrent,
            toUsername: cleanFriend,
            timestamp: Date.now()
        });

        window.dispatchEvent(new CustomEvent('playard_friends_updated', { detail: { username: cleanCurrent } }));
        return true;
    }

    public searchPlayers(query: string, currentUsername: string): PlayerSearchResult[] {
        const cleanQuery = query.trim().toLowerCase();
        const friends = this.getFriends(currentUsername);
        const outgoing = this.getOutgoingRequests(currentUsername);
        const incoming = this.getIncomingRequests(currentUsername);

        const friendUsernames = new Set(friends.map(f => f.username.toLowerCase()));
        const outgoingSet = new Set(outgoing.map(u => u.toLowerCase()));
        const incomingSet = new Set(incoming.map(r => r.fromUsername.toLowerCase()));

        // Pool together only REAL players: Supabase profiles + locally registered profiles
        const allCandidatesMap = new Map<string, { username: string; displayName: string; color: string }>();

        // 1. Supabase real users
        this.cachedSupabasePlayers.forEach(p => {
            allCandidatesMap.set(p.username.toLowerCase(), p);
        });

        // 2. Local registered profiles
        try {
            const localProfiles = getLocalProfiles();
            localProfiles.forEach(p => {
                if (p.username && p.username.trim() && !allCandidatesMap.has(p.username.toLowerCase())) {
                    allCandidatesMap.set(p.username.toLowerCase(), {
                        username: p.username.trim(),
                        displayName: p.displayName || p.username.trim(),
                        color: getPlayerColor(p.username.trim())
                    });
                }
            });
        } catch (e) {}

        const results: PlayerSearchResult[] = [];

        allCandidatesMap.forEach((p, lowerKey) => {
            // Do not show current logged-in user in search results
            if (lowerKey === currentUsername.toLowerCase()) return;

            // Filter if query is provided
            if (cleanQuery && !lowerKey.includes(cleanQuery) && !p.displayName.toLowerCase().includes(cleanQuery)) {
                return;
            }

            const isOwner = isOwnerUser(p.username) || isOwnerUser(p.displayName);
            results.push({
                username: p.username,
                displayName: formatOwnerNametag(p.displayName || p.username, isOwner ? true : undefined),
                color: p.color,
                isFriend: friendUsernames.has(lowerKey),
                hasPendingOutgoing: outgoingSet.has(lowerKey),
                hasPendingIncoming: incomingSet.has(lowerKey)
            });
        });

        return results;
    }
}

export const friendService = new FriendService();
if (typeof window !== 'undefined') {
    (window as any).friendService = friendService;
}
