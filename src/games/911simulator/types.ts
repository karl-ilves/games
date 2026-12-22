export type UnitType = 'police' | 'fire' | 'ambulance';

export type UnitStatus = 'idle' | 'en_route' | 'on_scene' | 'returning';

export type IncidentSeverity = 'low' | 'medium' | 'critical';

export type UnitRequirements = Record<UnitType, number>;

export interface Vec2 {
    x: number;
    z: number;
}

export interface DistrictNode {
    id: string;
    name: string;
    roadPos: Vec2;
    accentColor: number;
}

export interface CallChoice {
    id: string;
    label: string;
    callerReply: string;
    revealsDistrict?: boolean;
    revealsNeeds?: boolean;
    scoreBonus: number;
    calmDelta: number;
    resolveOnPhone?: boolean;
}

export interface CallScenario {
    id: string;
    title: string;
    category: 'Police' | 'Fire' | 'Medical' | 'Multi-Agency' | 'Non-Emergency';
    callerName: string;
    openingLine: string;
    districtId: string;
    severity: IncidentSeverity;
    requiredUnits: UnitRequirements;
    options: CallChoice[];
    rewardCash: number;
    rewardScore: number;
    durationSec: number;
}

export interface TranscriptEntry {
    speaker: 'caller' | 'dispatch';
    text: string;
}

export interface ActiveCall {
    callId: string;
    scenario: CallScenario;
    transcript: TranscriptEntry[];
    usedOptionIds: string[];
    revealedDistrict: boolean;
    revealedNeeds: boolean;
    calmLevel: number;
    ringSecRemaining: number;
    answered: boolean;
}

export interface EmergencyUnit {
    id: string;
    callSign: string;
    type: UnitType;
    status: UnitStatus;
    stationPos: Vec2;
    pos: Vec2;
    heading: number;
    targetIncidentId: string | null;
    path: Vec2[];
    pathIndex: number;
    baseSpeed: number;
}

export interface ActiveIncident {
    id: string;
    title: string;
    category: CallScenario['category'];
    districtId: string;
    districtName: string;
    worldPos: Vec2;
    severity: IncidentSeverity;
    requiredUnits: UnitRequirements;
    assignedUnitIds: string[];
    progress: number;
    timeRemainingSec: number;
    maxTimeSec: number;
    rewardCash: number;
    rewardScore: number;
    status: 'waiting' | 'in_progress' | 'resolved' | 'failed';
}

export interface ShopUpgrade {
    id: string;
    title: string;
    description: string;
    cost: number;
    repeatable: boolean;
    kind: 'add_police' | 'add_fire' | 'add_ambulance' | 'speed_turbo' | 'caller_locator';
}

export interface DispatcherProfile {
    name: string;
    isOwner: boolean;
    isVerified: boolean;
}

export interface DispatchGameState {
    phase: 'briefing' | 'shift' | 'ended';
    shiftNumber: number;
    shiftTimeRemainingSec: number;
    score: number;
    highScore: number;
    cash: number;
    reputation: number;
    resolvedCount: number;
    failedCount: number;
    callsHandled: number;
    streak: number;
    pbxEarnedThisShift: number;
    ownedUpgrades: string[];
    speedMultiplier: number;
    callerLocatorUnlocked: boolean;
    units: EmergencyUnit[];
    incidents: ActiveIncident[];
    activeCall: ActiveCall | null;
    selectedIncidentId: string | null;
    muted: boolean;
    dispatcher: DispatcherProfile;
}
