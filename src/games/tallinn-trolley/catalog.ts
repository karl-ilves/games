import { LineId, TrolleyLineMeta, TrolleySize, TrolleySpec } from './types';

export const TROLLEY_LINES: Record<LineId, TrolleyLineMeta> = {
  '81': { id: '81', route: 'Kaubamaja - Mustamae' },
  '85': { id: '85', route: 'Balti jaam - Mustamae' },
  '84': { id: '84', route: 'Balti jaam - Keskuse' },
  '83': { id: '83', route: 'Kaubamaja - Mustamae' },
  '72': { id: '72', route: 'Kopli - Mustamae' },
};

export const TROLLEY_SPECS: Record<TrolleySize, TrolleySpec> = {
  '12': {
    id: '12',
    label: '12 m (Skoda 32Tr)',
    length: 12.0,
    maxSpeed: 16.5, // ~59 km/h
    accel: 5.0,
    color: 0xf1f5f9,
    accentColor: 0x0b7ec8,
    hasBattery: true,
  },
  '18': {
    id: '18',
    label: '18 m Articulated',
    length: 18.0,
    maxSpeed: 15.6,
    accel: 4.2,
    color: 0xf8fafc,
    accentColor: 0x16a34a,
    hasBattery: true,
  },
  '14': {
    id: '14',
    label: 'Skoda 14Tr (Retro)',
    length: 11.3,
    maxSpeed: 14.8,
    accel: 3.8,
    color: 0x1d4ed8,
    accentColor: 0xf8fafc,
    hasBattery: false,
  },
};

export const ROAD_WIDTH = 9.6;
export const WIRE_D = 2.05; // Right-lane overhead contact wire offset from center
export const CURB_D = 3.25; // Curb edge / bus stop alignment offset from center

export interface LandmarkDef {
  id: string;
  name: string;
  x: number;
  z: number;
}

export const TALLINN_LANDMARKS: LandmarkDef[] = [
  { id: 'freedom_cross', name: 'Freedom Cross (Vabaduse valjak)', x: -35.1, z: -59.0 },
  { id: 'jaani_kirik', name: "St. John's Church", x: 70.2, z: 4.5 },
  { id: 'kaarli_kirik', name: 'Kaarli Church', x: -271.7, z: 194.8 },
  { id: 'pikk_hermann', name: 'Pikk Hermann Tower', x: -390.6, z: -172.5 },
  { id: 'solaris', name: 'Solaris Center', x: 407.6, z: 44.5 },
  { id: 'kaubamaja', name: 'Tallinna Kaubamaja', x: 702.0, z: -178.1 },
  { id: 'balti_jaam', name: 'Balti jaam Station', x: -379.3, z: -712.4 },
  { id: 'kristiine', name: 'Kristiine Keskus', x: -1166.2, z: 768.1 },
];
