export type PartKind =
    | 'box'
    | 'sphere'
    | 'cylinder'
    | 'ramp'
    | 'spawn'
    | 'checkpoint'
    | 'lava'
    | 'coin'
    | 'jumppad'
    | 'speedpad'
    | 'teleporter'
    | 'npc'
    | 'tree'
    | 'water'
    | 'goal';

export type MaterialKind = 'plastic' | 'neon' | 'metal' | 'wood' | 'glass';

export type BehaviorKind = 'none' | 'spin' | 'bob' | 'patrol_x' | 'patrol_z';

export type SkyPreset = 'day' | 'sunset' | 'night' | 'cyber';

export type TemplateId = 'baseplate' | 'obby' | 'arena' | 'void';

export interface StudioObject {
    id: string;
    name: string;
    kind: PartKind;
    x: number;
    y: number;
    z: number;
    w: number;
    h: number;
    d: number;
    rotY: number;
    color: string;
    material: MaterialKind;
    canCollide: boolean;
    transparency?: number;
    behavior?: BehaviorKind;
    script?: string;
}

export interface StudioProject {
    title: string;
    sky: SkyPreset;
    objects: StudioObject[];
}
