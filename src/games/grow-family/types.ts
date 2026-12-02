export type RelationshipStage = 'single' | 'dating' | 'bf_gf' | 'married';

export type ChildStage = 'baby' | 'toddler' | 'kid' | 'teen' | 'adult';

export interface NeedsState {
    hunger: number;   // 0 - 100
    energy: number;   // 0 - 100
    hygiene: number;  // 0 - 100
    happiness: number;// 0 - 100
}

export interface ChildMember {
    id: string;
    name: string;
    gender: 'boy' | 'girl';
    ageDays: number;
    stage: ChildStage;
    needs: NeedsState;
}

export interface PartnerProfile {
    id: string;
    name: string;
    age: number;
    bio: string;
    hairColor: number;
    dressColor: number;
    affection: number; // 0 - 100
}

export interface ShopItem {
    id: string;
    name: string;
    price: number;
    category: 'food' | 'furniture' | 'baby';
    hungerRestore?: number;
    happinessRestore?: number;
    description: string;
}

export interface BuildingDef {
    id: string;
    name: string;
    type: 'home' | 'restaurant' | 'grocery' | 'furniture' | 'hospital' | 'office' | 'school' | 'park';
    x: number;
    z: number;
    width: number;
    depth: number;
    height: number;
    color: number;
    accentColor: number;
}

export interface FamilyGameState {
    money: number;
    day: number;
    timeOfDay: number; // 0.0 to 24.0
    playerNeeds: NeedsState;
    relationshipStage: RelationshipStage;
    partner: PartnerProfile | null;
    children: ChildMember[];
    inventory: string[];
    hasCrib: boolean;
    hasDoubleBed: boolean;
    inRestaurantDate: boolean;
    isPregnant: boolean;
    pregnancyDays: number;
    ownedCar: string | null;
    inCar: boolean;
}
