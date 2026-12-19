import { LineId, TrafficLightDef, TrolleyLine, TrolleySize, TrolleySpec } from './types';

export const TROLLEY_LINES: Record<LineId, TrolleyLine> = {
  '81': {
    id: '81',
    route: 'Kaubamaja - Mustamae',
    stops: [
      { name: 'Kaubamaja', z: 0, xOffset: 0, scheduleSec: 0 },
      { name: 'Vabaduse valjak', z: 180, xOffset: 0, scheduleSec: 25 },
      { name: 'Tonismagi', z: 360, xOffset: 0, scheduleSec: 50 },
      { name: 'Koidu', z: 540, xOffset: 0, scheduleSec: 75 },
      { name: 'Kristiine keskus', z: 740, xOffset: 0, scheduleSec: 100 },
      { name: 'Linnu tee', z: 960, xOffset: 0, scheduleSec: 128 },
      { name: 'Lehola', z: 1180, xOffset: 0, scheduleSec: 155 },
      { name: 'Mustamae', z: 1400, xOffset: 0, scheduleSec: 185 },
    ],
  },
  '85': {
    id: '85',
    route: 'Balti jaam - Mustamae',
    stops: [
      { name: 'Balti jaam', z: 0, xOffset: 0, scheduleSec: 0 },
      { name: 'Toompark', z: 190, xOffset: 0, scheduleSec: 26 },
      { name: 'Lille', z: 390, xOffset: 0, scheduleSec: 52 },
      { name: 'Marja', z: 610, xOffset: 0, scheduleSec: 80 },
      { name: 'Siili', z: 850, xOffset: 0, scheduleSec: 110 },
      { name: 'Mustamae', z: 1120, xOffset: 0, scheduleSec: 145 },
    ],
  },
  '84': {
    id: '84',
    route: 'Balti jaam - Keskuse',
    stops: [
      { name: 'Balti jaam', z: 0, xOffset: 0, scheduleSec: 0 },
      { name: 'Keldrimae', z: 200, xOffset: 0, scheduleSec: 28 },
      { name: 'Kosmos', z: 410, xOffset: 0, scheduleSec: 56 },
      { name: 'Tondi', z: 640, xOffset: 0, scheduleSec: 86 },
      { name: 'Szolnok', z: 880, xOffset: 0, scheduleSec: 116 },
      { name: 'Keskuse', z: 1150, xOffset: 0, scheduleSec: 150 },
    ],
  },
  '83': {
    id: '83',
    route: 'Kaubamaja - Mustamae',
    stops: [
      { name: 'Kaubamaja', z: 0, xOffset: 0, scheduleSec: 0 },
      { name: 'Vabaduse valjak', z: 180, xOffset: 0, scheduleSec: 25 },
      { name: 'Endla', z: 380, xOffset: 0, scheduleSec: 52 },
      { name: 'Tedre', z: 600, xOffset: 0, scheduleSec: 80 },
      { name: 'Lepistiku', z: 840, xOffset: 0, scheduleSec: 112 },
      { name: 'Mustamae', z: 1140, xOffset: 0, scheduleSec: 148 },
    ],
  },
  '72': {
    id: '72',
    route: 'Kopli - Mustamae',
    stops: [
      { name: 'Kopli', z: 0, xOffset: 0, scheduleSec: 0 },
      { name: 'Angerja', z: 210, xOffset: 0, scheduleSec: 28 },
      { name: 'Sitsi', z: 430, xOffset: 0, scheduleSec: 56 },
      { name: 'Hipodroom', z: 670, xOffset: 0, scheduleSec: 86 },
      { name: 'Siili', z: 930, xOffset: 0, scheduleSec: 120 },
      { name: 'Mustamae', z: 1220, xOffset: 0, scheduleSec: 158 },
    ],
  },
};

export const TROLLEY_SPECS: Record<TrolleySize, TrolleySpec> = {
  '12': {
    id: '12',
    label: '12 m (Skoda 32Tr)',
    length: 11.6,
    maxSpeed: 16.5, // ~59 km/h
    accel: 4.8,
    color: 0xeef2f6,
    accentColor: 0x0b7ec8,
    hasBattery: true,
  },
  '18': {
    id: '18',
    label: '18 m Articulated',
    length: 17.0,
    maxSpeed: 15.6,
    accel: 4.0,
    color: 0xf1f5f9,
    accentColor: 0x16a34a,
    hasBattery: true,
  },
  '14': {
    id: '14',
    label: 'Skoda 14Tr (Retro)',
    length: 11.3,
    maxSpeed: 14.8,
    accel: 3.6,
    color: 0x1d4ed8,
    accentColor: 0xf8fafc,
    hasBattery: false,
  },
};

export const TRAFFIC_LIGHTS: TrafficLightDef[] = [
  { z: 130, phaseOffset: 0 },
  { z: 310, phaseOffset: 5 },
  { z: 490, phaseOffset: 10 },
  { z: 690, phaseOffset: 3 },
  { z: 910, phaseOffset: 8 },
  { z: 1130, phaseOffset: 12 },
];

export const ROAD_WIDTH = 9.4;

/** Smooth Tallinn avenue curvature along Z */
export function getRoadCenterX(z: number): number {
  return Math.sin(z * 0.0085) * 4.5 + Math.sin(z * 0.0032) * 3.0;
}

export function getRoadHeading(z: number): number {
  const dx = Math.cos(z * 0.0085) * 4.5 * 0.0085 + Math.cos(z * 0.0032) * 3.0 * 0.0032;
  return Math.atan2(dx, 1);
}

export function getWireCenterX(z: number): number {
  return getRoadCenterX(z) + 2.1;
}

export function getCurbTargetX(z: number): number {
  return getRoadCenterX(z) + 3.2;
}
