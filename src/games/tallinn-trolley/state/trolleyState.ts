import { TROLLEY_LINES, TROLLEY_SPECS, WIRE_D } from '../catalog';
import { DiaryEntry, LineId, RoutePath, TrolleyState } from '../types';
import { sampleRouteAtS } from '../world/routeGeometry';

const BEST_SCORE_KEY = 'playard_tallinn_trolley_best_v1';
const DIARY_KEY = 'playard_tallinn_trolley_diary_v1';

export function getPlayerName(): string {
  try {
    const raw = localStorage.getItem('playard_current_user_profile');
    if (raw) {
      const p = JSON.parse(raw);
      if (p?.username) return String(p.username);
    }
    return localStorage.getItem('playard_current_user') || localStorage.getItem('playard_username') || 'Driver';
  } catch {
    return 'Driver';
  }
}

export function getBestScore(lineId: LineId): number {
  try {
    const raw = localStorage.getItem(BEST_SCORE_KEY);
    if (!raw) return 0;
    const data = JSON.parse(raw);
    return Number(data[lineId] || 0);
  } catch {
    return 0;
  }
}

export function saveBestScore(lineId: LineId, points: number): boolean {
  try {
    const raw = localStorage.getItem(BEST_SCORE_KEY);
    const data = raw ? JSON.parse(raw) : {};
    const prev = Number(data[lineId] || 0);
    if (points > prev) {
      data[lineId] = Math.round(points);
      localStorage.setItem(BEST_SCORE_KEY, JSON.stringify(data));
      return true;
    }
  } catch {
    // ignore storage errors
  }
  return false;
}

export function getDiaryEntries(): DiaryEntry[] {
  try {
    const raw = localStorage.getItem(DIARY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function addDiaryEntry(state: TrolleyState): void {
  try {
    const entries = getDiaryEntries();
    const line = TROLLEY_LINES[state.lineId];
    const route = state.reversed ? line.route.split(' - ').reverse().join(' - ') : line.route;
    entries.unshift({
      lineId: state.lineId,
      route,
      trolley: TROLLEY_SPECS[state.trolleySize].label,
      weather: state.weather,
      points: Math.round(state.points),
      date: new Date().toLocaleDateString(),
    });
    localStorage.setItem(DIARY_KEY, JSON.stringify(entries.slice(0, 12)));
  } catch {
    // ignore storage errors
  }
}

export function createInitialState(): TrolleyState {
  return {
    running: false,
    paused: false,
    demoMode: false,
    finished: false,
    crashed: false,
    crashReason: '',
    muted: false,
    listOpen: false,
    micOpen: false,

    lineId: '81',
    reversed: false,
    section: 'full',
    weather: 'dry',
    trolleySize: '12',
    timeOfDay: 'day',
    steeringAssist: true,
    cameraMode: 'chase',

    x: 0,
    z: 0,
    s: 0,
    d: WIRE_D,
    heading: 0,
    speed: 0,
    steer: 0,
    articulation: 0,
    reverseGear: false,
    doorsOpen: false,
    polesUp: true,
    wipersOn: false,
    wiperPhase: 0,
    battery: 100,
    wireConnected: true,
    wireLateralDiff: 0,

    nextStopIdx: 1,
    servedStops: new Set([0]),
    elapsedSec: 0,
    speedLimitKmh: 50,
    points: 100,
    passengers: 14,
    mood: 88,

    message: '',
    messageType: 'info',
    messageTimer: 0,
    caption: '',
    captionTimer: 0,
    hint: '',
  };
}

export function alignStateToRouteStart(state: TrolleyState, route: RoutePath): void {
  const startS = Math.min(10, route.totalLength * 0.02);
  const smp = sampleRouteAtS(route.samples, startS);
  state.s = smp.s;
  state.d = WIRE_D;
  state.x = smp.x + smp.rx * WIRE_D;
  state.z = smp.z + smp.rz * WIRE_D;
  state.heading = smp.heading;
}

export function resetForRun(state: TrolleyState, route: RoutePath, demo: boolean): void {
  state.running = true;
  state.paused = false;
  state.demoMode = demo;
  state.finished = false;
  state.crashed = false;
  state.crashReason = '';
  state.listOpen = false;
  state.micOpen = false;
  alignStateToRouteStart(state, route);
  state.speed = 0;
  state.steer = 0;
  state.articulation = 0;
  state.reverseGear = false;
  state.doorsOpen = false;
  state.polesUp = true;
  state.wipersOn = state.weather !== 'dry';
  state.wiperPhase = 0;
  state.battery = 100;
  state.wireConnected = true;
  state.wireLateralDiff = 0;
  state.nextStopIdx = route.stops.length > 1 ? 1 : 0;
  state.servedStops = new Set([0]);
  state.elapsedSec = 0;
  state.speedLimitKmh = 50;
  state.points = 100;
  state.passengers = 14;
  state.mood = 88;
  state.message = demo ? 'Autopilot demo active' : 'Depart along Tallinn streets!';
  state.messageType = 'info';
  state.messageTimer = 3.0;
  state.caption = '';
  state.captionTimer = 0;
  state.hint = '';
}
