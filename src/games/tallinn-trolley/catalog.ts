import { LineId, TrafficLightDef, TrolleyLine, TrolleySize, TrolleySpec } from './types';

export const TROLLEY_LINES: Record<LineId, TrolleyLine> = {
  '81': {
    id: '81',
    route: 'Kaubamaja - Mustamae',
    stops: [
      { name: 'Kaubamaja', z: 0 },
      { name: 'Vabaduse valjak', z: 160 },
      { name: 'Tonismagi', z: 320 },
      { name: 'Kristiine keskus', z: 500 },
      { name: 'Linnu tee', z: 700 },
      { name: 'Lehola', z: 900 },
      { name: 'Mustamae', z: 1120 },
    ],
  },
  '85': {
    id: '85',
    route: 'Balti jaam - Mustamae',
    stops: [
      { name: 'Balti jaam', z: 0 },
      { name: 'Toompark', z: 170 },
      { name: 'Lille', z: 350 },
      { name: 'Marja', z: 540 },
      { name: 'Siili', z: 740 },
      { name: 'Mustamae', z: 1000 },
    ],
  },
  '84': {
    id: '84',
    route: 'Balti jaam - Keskuse',
    stops: [
      { name: 'Balti jaam', z: 0 },
      { name: 'Keldrimae', z: 180 },
      { name: 'Kosmos', z: 360 },
      { name: 'Tondi', z: 560 },
      { name: 'Szolnok', z: 780 },
      { name: 'Keskuse', z: 1020 },
    ],
  },
  '83': {
    id: '83',
    route: 'Kaubamaja - Mustamae',
    stops: [
      { name: 'Kaubamaja', z: 0 },
      { name: 'Vabaduse valjak', z: 160 },
      { name: 'Endla', z: 340 },
      { name: 'Tedre', z: 540 },
      { name: 'Lepistiku', z: 760 },
      { name: 'Mustamae', z: 1040 },
    ],
  },
  '72': {
    id: '72',
    route: 'Kopli - Mustamae',
    stops: [
      { name: 'Kopli', z: 0 },
      { name: 'Angerja', z: 190 },
      { name: 'Sitsi', z: 380 },
      { name: 'Hipodroom', z: 580 },
      { name: 'Siili', z: 800 },
      { name: 'Mustamae', z: 1080 },
    ],
  },
};

export const TROLLEY_SPECS: Record<TrolleySize, TrolleySpec> = {
  '12': {
    id: '12',
    label: '12 m (Skoda 32Tr)',
    length: 11.5,
    maxSpeed: 16.5, // ~60 km/h
    accel: 4.5,
    color: 0xe2e8f0,
    accentColor: 0x0284c7,
  },
  '18': {
    id: '18',
    label: '18 m Articulated',
    length: 16.8,
    maxSpeed: 15.5,
    accel: 3.8,
    color: 0xf1f5f9,
    accentColor: 0x16a34a,
  },
  '14': {
    id: '14',
    label: 'Skoda 14Tr (Retro)',
    length: 11.2,
    maxSpeed: 14.5,
    accel: 3.5,
    color: 0x1d4ed8,
    accentColor: 0xf8fafc,
  },
};

export const TRAFFIC_LIGHTS: TrafficLightDef[] = [
  { z: 120, phaseOffset: 0 },
  { z: 280, phaseOffset: 5 },
  { z: 460, phaseOffset: 10 },
  { z: 660, phaseOffset: 3 },
  { z: 860, phaseOffset: 8 },
];

export const ROAD_WIDTH = 9.0;
export const CURB_X = 3.2; // Right-hand lane center-to-curb target
