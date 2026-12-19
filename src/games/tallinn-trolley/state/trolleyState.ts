import { TROLLEY_LINES } from '../catalog';
import { LineId, TrolleyState } from '../types';

const BEST_SCORE_KEY = 'playard_tallinn_trolley_best_v1';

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

export function createInitialState(): TrolleyState {
  return {
    running: false,
    paused: false,
    demoMode: false,
    finished: false,
    lineId: '81',
    reversed: false,
    weather: 'dry',
    trolleySize: '12',
    timeOfDay: 'day',
    steeringAssist: true,
    cameraMode: 'chase',

    x: 2.0,
    z: 0,
    heading: 0,
    speed: 0,
    steer: 0,
    reverseGear: false,
    doorsOpen: false,
    polesUp: true,
    wipersOn: false,
    battery: 100,
    wireConnected: true,

    nextStopIdx: 1,
    servedStops: new Set([0]),
    points: 100,
    passengers: 12,
    mood: 85,
    message: '',
    messageTimer: 0,
  };
}

export function resetForRun(state: TrolleyState, demo: boolean): void {
  state.running = true;
  state.paused = false;
  state.demoMode = demo;
  state.finished = false;
  state.x = 2.0;
  state.z = 0;
  state.heading = 0;
  state.speed = 0;
  state.steer = 0;
  state.reverseGear = false;
  state.doorsOpen = false;
  state.polesUp = true;
  state.wipersOn = state.weather !== 'dry';
  state.battery = 100;
  state.wireConnected = true;
  state.nextStopIdx = 1;
  state.servedStops = new Set([0]);
  state.points = 100;
  state.passengers = 12;
  state.mood = 85;
  state.message = demo ? 'Autopilot demo active' : 'Drive to the next stop!';
  state.messageTimer = 3.0;
}

export function getActiveStops(state: TrolleyState) {
  const stops = TROLLEY_LINES[state.lineId].stops;
  if (!state.reversed) return stops;
  const maxZ = stops[stops.length - 1].z;
  return [...stops].reverse().map((s) => ({ name: s.name, z: maxZ - s.z }));
}
