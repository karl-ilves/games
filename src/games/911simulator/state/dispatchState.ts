import { CALL_SCENARIOS, DISTRICTS, SHIFT_DURATION_SEC, SHOP_UPGRADES, STATION_LOCATIONS, UNIT_META } from '../catalog';
import {
    ActiveIncident,
    CallChoice,
    DispatchGameState,
    DispatcherProfile,
    EmergencyUnit,
    UnitRequirements,
    UnitType,
} from '../types';

const STORAGE_KEY = 'playard_911sim_save_v1';
const OWNER_EMAIL = '1karl.ilves@gmail.com';

interface SavedCareer {
    highScore: number;
    cash: number;
    shiftsCompleted: number;
    ownedUpgrades: string[];
}

/**
 * Synchronizes logged-in Playard user profile & Playard Owner role across games.
 */
export function readDispatcherProfile(): DispatcherProfile {
    let name = 'Dispatcher';
    let isOwner = false;
    let isVerified = false;

    try {
        const rawProfile = localStorage.getItem('playard_current_user_profile');
        if (rawProfile) {
            const parsed = JSON.parse(rawProfile);
            const email = String(parsed?.email || '').trim().toLowerCase();
            const username = String(parsed?.displayName || parsed?.username || '').trim();
            if (username) name = username;
            if (email === OWNER_EMAIL || username.toLowerCase() === 'playard owner' || parsed?.role === 'owner' || parsed?.isOwner) {
                isOwner = true;
                isVerified = true;
            } else if (parsed?.isVerified) {
                isVerified = true;
            }
        } else {
            const fallbackUser = localStorage.getItem('playard_current_user') || localStorage.getItem('playard_username');
            if (fallbackUser && fallbackUser.trim()) {
                name = fallbackUser.trim();
                if (name.toLowerCase() === 'playard owner') {
                    isOwner = true;
                    isVerified = true;
                }
            }
        }
    } catch {
        // Fallback safely to guest dispatcher profile.
    }

    return { name, isOwner, isVerified };
}

function loadCareer(isOwner: boolean): SavedCareer {
    const baseCash = isOwner ? 1500 : 400;
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            return {
                highScore: Math.max(0, Number(parsed?.highScore) || 0),
                cash: Math.max(baseCash, Number(parsed?.cash) || baseCash),
                shiftsCompleted: Math.max(0, Number(parsed?.shiftsCompleted) || 0),
                ownedUpgrades: Array.isArray(parsed?.ownedUpgrades) ? parsed.ownedUpgrades.map(String) : [],
            };
        }
    } catch {
        // Ignore corrupted local save.
    }
    return { highScore: 0, cash: baseCash, shiftsCompleted: 0, ownedUpgrades: [] };
}

export function saveCareer(state: DispatchGameState): void {
    try {
        const payload: SavedCareer = {
            highScore: Math.max(state.highScore, state.score),
            cash: state.cash,
            shiftsCompleted: state.shiftNumber,
            ownedUpgrades: state.ownedUpgrades,
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
        // Ignore storage errors in restricted environments.
    }
}

export function createUnit(type: UnitType, indexForType: number): EmergencyUnit {
    const station = STATION_LOCATIONS[type];
    const meta = UNIT_META[type];
    const offset = (indexForType - 1) * 1.6;
    return {
        id: `${type}_${indexForType}_${Math.random().toString(36).slice(2, 6)}`,
        callSign: `${meta.prefix}-${100 + indexForType}`,
        type,
        status: 'idle',
        stationPos: { x: station.pos.x, z: station.pos.z },
        pos: { x: station.pos.x + offset, z: station.pos.z },
        heading: 0,
        targetIncidentId: null,
        path: [],
        pathIndex: 0,
        baseSpeed: meta.speed,
    };
}

function buildFleetFromUpgrades(ownedUpgrades: string[], isOwner: boolean): EmergencyUnit[] {
    const counts: Record<UnitType, number> = {
        police: isOwner ? 3 : 2,
        fire: isOwner ? 2 : 1,
        ambulance: isOwner ? 2 : 1,
    };

    for (const upgradeId of ownedUpgrades) {
        if (upgradeId === 'add_police') counts.police += 1;
        if (upgradeId === 'add_fire') counts.fire += 1;
        if (upgradeId === 'add_ambulance') counts.ambulance += 1;
    }

    const fleet: EmergencyUnit[] = [];
    (['police', 'fire', 'ambulance'] as UnitType[]).forEach((t) => {
        for (let i = 1; i <= counts[t]; i++) {
            fleet.push(createUnit(t, i));
        }
    });
    return fleet;
}

export function createInitialDispatchState(): DispatchGameState {
    const dispatcher = readDispatcherProfile();
    const career = loadCareer(dispatcher.isOwner);
    const speedTurbo = career.ownedUpgrades.includes('speed_turbo');
    const callerLocator = career.ownedUpgrades.includes('caller_locator');

    return {
        phase: 'briefing',
        shiftNumber: Math.max(1, career.shiftsCompleted),
        shiftTimeRemainingSec: SHIFT_DURATION_SEC,
        score: 0,
        highScore: career.highScore,
        cash: career.cash,
        reputation: 100,
        resolvedCount: 0,
        failedCount: 0,
        callsHandled: 0,
        streak: 0,
        pbxEarnedThisShift: 0,
        ownedUpgrades: career.ownedUpgrades,
        speedMultiplier: speedTurbo ? 1.25 : 1.0,
        callerLocatorUnlocked: callerLocator,
        units: buildFleetFromUpgrades(career.ownedUpgrades, dispatcher.isOwner),
        incidents: [],
        activeCall: null,
        selectedIncidentId: null,
        muted: false,
        dispatcher,
    };
}

export function startNewShift(state: DispatchGameState): void {
    state.phase = 'shift';
    state.shiftTimeRemainingSec = SHIFT_DURATION_SEC;
    state.score = 0;
    state.reputation = 100;
    state.resolvedCount = 0;
    state.failedCount = 0;
    state.callsHandled = 0;
    state.streak = 0;
    state.pbxEarnedThisShift = 0;
    state.incidents = [];
    state.activeCall = null;
    state.selectedIncidentId = null;
    state.units = buildFleetFromUpgrades(state.ownedUpgrades, state.dispatcher.isOwner);
}

export function purchaseShopUpgrade(state: DispatchGameState, upgradeId: string): { ok: boolean; reason?: string } {
    const item = SHOP_UPGRADES.find((u) => u.id === upgradeId);
    if (!item) return { ok: false, reason: 'Upgrade not found.' };
    if (!item.repeatable && state.ownedUpgrades.includes(upgradeId)) {
        return { ok: false, reason: 'Already unlocked.' };
    }
    if (state.cash < item.cost) {
        return { ok: false, reason: `Need $${item.cost - state.cash} more.` };
    }

    state.cash -= item.cost;
    state.ownedUpgrades.push(upgradeId);

    if (item.kind === 'add_police' || item.kind === 'add_fire' || item.kind === 'add_ambulance') {
        const type: UnitType = item.kind === 'add_police' ? 'police' : item.kind === 'add_fire' ? 'fire' : 'ambulance';
        const nextIdx = state.units.filter((u) => u.type === type).length + 1;
        state.units.push(createUnit(type, nextIdx));
    } else if (item.kind === 'speed_turbo') {
        state.speedMultiplier = 1.25;
    } else if (item.kind === 'caller_locator') {
        state.callerLocatorUnlocked = true;
    }

    saveCareer(state);
    return { ok: true };
}

export function pickRandomScenario(): typeof CALL_SCENARIOS[number] {
    return CALL_SCENARIOS[Math.floor(Math.random() * CALL_SCENARIOS.length)];
}

export function applyCallDialogueChoice(state: DispatchGameState, choice: CallChoice): boolean {
    const call = state.activeCall;
    if (!call || call.usedOptionIds.includes(choice.id)) return false;

    call.usedOptionIds.push(choice.id);
    call.transcript.push({ speaker: 'dispatch', text: choice.label });
    call.transcript.push({ speaker: 'caller', text: choice.callerReply });

    if (choice.revealsDistrict) call.revealedDistrict = true;
    if (choice.revealsNeeds) call.revealedNeeds = true;
    call.calmLevel = Math.min(100, Math.max(0, call.calmLevel + choice.calmDelta));

    state.score += choice.scoreBonus;
    if (state.score > state.highScore) state.highScore = state.score;

    if (choice.resolveOnPhone) {
        state.cash += call.scenario.rewardCash;
        state.score += call.scenario.rewardScore;
        state.callsHandled += 1;
        state.resolvedCount += 1;
        state.streak += 1;
        state.reputation = Math.min(100, state.reputation + 3);
        state.activeCall = null;
        saveCareer(state);
        return true;
    }
    return false;
}

export function createIncidentFromActiveCall(state: DispatchGameState): ActiveIncident | null {
    const call = state.activeCall;
    if (!call) return null;
    const scenario = call.scenario;
    const district = DISTRICTS.find((d) => d.id === scenario.districtId) || DISTRICTS[0];

    const incident: ActiveIncident = {
        id: `inc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: scenario.title,
        category: scenario.category,
        districtId: district.id,
        districtName: district.name,
        worldPos: {
            x: district.roadPos.x + (Math.random() - 0.5) * 3.2,
            z: district.roadPos.z + (Math.random() - 0.5) * 3.2,
        },
        severity: scenario.severity,
        requiredUnits: { ...scenario.requiredUnits },
        assignedUnitIds: [],
        progress: 0,
        timeRemainingSec: scenario.durationSec + Math.round((call.calmLevel - 50) * 0.12),
        maxTimeSec: scenario.durationSec,
        rewardCash: scenario.rewardCash,
        rewardScore: scenario.rewardScore,
        status: 'waiting',
    };

    state.incidents.push(incident);
    state.selectedIncidentId = incident.id;
    state.callsHandled += 1;
    state.activeCall = null;
    return incident;
}

export function getIdleUnitsByType(state: DispatchGameState, type: UnitType): EmergencyUnit[] {
    return state.units.filter((u) => u.type === type && (u.status === 'idle' || u.status === 'returning'));
}

export function getRemainingNeedsForIncident(state: DispatchGameState, incident: ActiveIncident): UnitRequirements {
    const assignedTypes: Record<UnitType, number> = { police: 0, fire: 0, ambulance: 0 };
    for (const uid of incident.assignedUnitIds) {
        const unit = state.units.find((u) => u.id === uid);
        if (unit) assignedTypes[unit.type] += 1;
    }
    return {
        police: Math.max(0, incident.requiredUnits.police - assignedTypes.police),
        fire: Math.max(0, incident.requiredUnits.fire - assignedTypes.fire),
        ambulance: Math.max(0, incident.requiredUnits.ambulance - assignedTypes.ambulance),
    };
}
