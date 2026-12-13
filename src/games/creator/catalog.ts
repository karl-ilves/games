import { MaterialKind, PartKind, SkyPreset, StudioObject, TemplateId } from '../types';

export const TOOLBOX_ITEMS: { kind: PartKind; label: string; icon: string; defaultColor: string; w: number; h: number; d: number }[] = [
    { kind: 'box', label: 'Part (Box)', icon: '🧱', defaultColor: '#64748b', w: 4, h: 1, d: 4 },
    { kind: 'sphere', label: 'Sphere', icon: '⚪', defaultColor: '#38bdf8', w: 2.5, h: 2.5, d: 2.5 },
    { kind: 'cylinder', label: 'Cylinder', icon: '🛢️', defaultColor: '#94a3b8', w: 2.5, h: 3, d: 2.5 },
    { kind: 'ramp', label: 'Wedge / Ramp', icon: '📐', defaultColor: '#f59e0b', w: 4, h: 2, d: 6 },
    { kind: 'spawn', label: 'SpawnLocation', icon: '🚩', defaultColor: '#22c55e', w: 4, h: 0.4, d: 4 },
    { kind: 'checkpoint', label: 'Checkpoint', icon: '🏁', defaultColor: '#3b82f6', w: 3.5, h: 0.4, d: 3.5 },
    { kind: 'lava', label: 'Lava Brick', icon: '🔥', defaultColor: '#ef4444', w: 6, h: 0.5, d: 6 },
    { kind: 'coin', label: 'Coin Pickup', icon: '🪙', defaultColor: '#facc15', w: 1.4, h: 1.4, d: 1.4 },
    { kind: 'jumppad', label: 'Jump Pad', icon: '⬆️', defaultColor: '#a855f7', w: 3, h: 0.4, d: 3 },
    { kind: 'speedpad', label: 'Speed Pad', icon: '⚡', defaultColor: '#06b6d4', w: 3, h: 0.4, d: 5 },
    { kind: 'teleporter', label: 'Teleporter', icon: '🌀', defaultColor: '#ec4899', w: 3, h: 0.4, d: 3 },
    { kind: 'npc', label: 'NPC Enemy', icon: '🤖', defaultColor: '#ef4444', w: 1.6, h: 2.6, d: 1.6 },
    { kind: 'tree', label: 'Tree Prop', icon: '🌲', defaultColor: '#16a34a', w: 2.4, h: 5.0, d: 2.4 },
    { kind: 'water', label: 'Water Pool', icon: '💧', defaultColor: '#0ea5e9', w: 8, h: 0.5, d: 8 },
    { kind: 'goal', label: 'Win Trophy', icon: '🏆', defaultColor: '#facc15', w: 2.2, h: 2.6, d: 2.2 },
];

export const BEHAVIOR_OPTIONS: { id: 'none' | 'spin' | 'bob' | 'patrol_x' | 'patrol_z'; label: string }[] = [
    { id: 'none', label: 'Static (None)' },
    { id: 'spin', label: '🔄 Spin' },
    { id: 'bob', label: '↕️ Float Up/Down' },
    { id: 'patrol_x', label: '↔️ Move Left/Right' },
    { id: 'patrol_z', label: '↕️ Move Forward/Back' },
];

export const MATERIAL_OPTIONS: { id: MaterialKind; label: string }[] = [
    { id: 'plastic', label: 'Plastic' },
    { id: 'neon', label: 'Neon' },
    { id: 'metal', label: 'Metal' },
    { id: 'wood', label: 'Wood' },
    { id: 'glass', label: 'Glass' },
];

export const SKY_PRESETS: Record<SkyPreset, { label: string; bg: number; fog: number; sun: number }> = {
    day: { label: '☀️ Day', bg: 0x7dd3fc, fog: 0xbae6fd, sun: 1.2 },
    sunset: { label: '🌅 Sunset', bg: 0xfb923c, fog: 0xfdba74, sun: 1.0 },
    night: { label: '🌙 Night', bg: 0x0f172a, fog: 0x1e293b, sun: 0.55 },
    cyber: { label: '⚡ Cyber', bg: 0x090514, fog: 0x1e1b4b, sun: 0.85 },
};

export function createTemplateObjects(template: TemplateId): StudioObject[] {
    if (template === 'void') {
        return [
            { id: 'spawn_1', name: 'SpawnLocation', kind: 'spawn', x: 0, y: 0.2, z: 0, w: 4, h: 0.4, d: 4, rotY: 0, color: '#22c55e', material: 'neon', canCollide: true },
        ];
    }
    if (template === 'obby') {
        return [
            { id: 'base_1', name: 'StartPad', kind: 'box', x: 0, y: 0, z: 0, w: 10, h: 1, d: 10, rotY: 0, color: '#334155', material: 'plastic', canCollide: true },
            { id: 'spawn_1', name: 'SpawnLocation', kind: 'spawn', x: 0, y: 0.7, z: 0, w: 4, h: 0.4, d: 4, rotY: 0, color: '#22c55e', material: 'neon', canCollide: true },
            { id: 'lava_1', name: 'LavaFloor', kind: 'lava', x: 0, y: -1.5, z: -18, w: 24, h: 0.5, d: 34, rotY: 0, color: '#ef4444', material: 'neon', canCollide: true },
            { id: 'pad_1', name: 'Step1', kind: 'box', x: 0, y: 1.2, z: -8, w: 4, h: 0.8, d: 4, rotY: 0, color: '#38bdf8', material: 'neon', canCollide: true },
            { id: 'pad_2', name: 'Step2', kind: 'box', x: 3, y: 2.2, z: -14, w: 4, h: 0.8, d: 4, rotY: 0, color: '#a855f7', material: 'neon', canCollide: true },
            { id: 'cp_1', name: 'Checkpoint1', kind: 'checkpoint', x: 0, y: 3.0, z: -20, w: 4, h: 0.4, d: 4, rotY: 0, color: '#3b82f6', material: 'neon', canCollide: true },
            { id: 'jp_1', name: 'JumpPad', kind: 'jumppad', x: 0, y: 3.2, z: -26, w: 3, h: 0.4, d: 3, rotY: 0, color: '#a855f7', material: 'neon', canCollide: true },
            { id: 'coin_1', name: 'VictoryCoin', kind: 'coin', x: 0, y: 7.5, z: -32, w: 1.6, h: 1.6, d: 1.6, rotY: 0, color: '#facc15', material: 'neon', canCollide: false },
            { id: 'fin_1', name: 'FinishPlatform', kind: 'box', x: 0, y: 6.0, z: -32, w: 8, h: 1, d: 8, rotY: 0, color: '#facc15', material: 'metal', canCollide: true },
        ];
    }
    if (template === 'arena') {
        return [
            { id: 'base_1', name: 'ArenaFloor', kind: 'box', x: 0, y: -0.5, z: 0, w: 40, h: 1, d: 40, rotY: 0, color: '#1e293b', material: 'metal', canCollide: true },
            { id: 'spawn_1', name: 'SpawnLocation', kind: 'spawn', x: 0, y: 0.2, z: 14, w: 4, h: 0.4, d: 4, rotY: 0, color: '#22c55e', material: 'neon', canCollide: true },
            { id: 'wall_n', name: 'NorthWall', kind: 'box', x: 0, y: 2.5, z: -20, w: 40, h: 5, d: 1.5, rotY: 0, color: '#334155', material: 'metal', canCollide: true },
            { id: 'wall_s', name: 'SouthWall', kind: 'box', x: 0, y: 2.5, z: 20, w: 40, h: 5, d: 1.5, rotY: 0, color: '#334155', material: 'metal', canCollide: true },
            { id: 'ramp_1', name: 'CenterRamp', kind: 'ramp', x: 0, y: 1, z: 0, w: 6, h: 2, d: 8, rotY: 0, color: '#f59e0b', material: 'plastic', canCollide: true },
            { id: 'sp_1', name: 'SpeedBoost', kind: 'speedpad', x: -10, y: 0.2, z: 0, w: 3, h: 0.4, d: 6, rotY: 0, color: '#06b6d4', material: 'neon', canCollide: true },
            { id: 'coin_1', name: 'CenterCoin', kind: 'coin', x: 0, y: 3.2, z: 0, w: 1.5, h: 1.5, d: 1.5, rotY: 0, color: '#facc15', material: 'neon', canCollide: false },
        ];
    }
    // baseplate
    return [
        { id: 'base_1', name: 'Baseplate', kind: 'box', x: 0, y: -0.5, z: 0, w: 48, h: 1, d: 48, rotY: 0, color: '#475569', material: 'plastic', canCollide: true },
        { id: 'spawn_1', name: 'SpawnLocation', kind: 'spawn', x: 0, y: 0.2, z: 0, w: 4, h: 0.4, d: 4, rotY: 0, color: '#22c55e', material: 'neon', canCollide: true },
    ];
}
