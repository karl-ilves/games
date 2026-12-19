export type LineId = '81' | '85' | '84' | '83' | '72';
export type WeatherType = 'dry' | 'rain' | 'snow' | 'slush';
export type TrolleySize = '12' | '18' | '14';
export type TimeOfDay = 'day' | 'dusk' | 'night';
export type CameraMode = 'chase' | 'cab' | 'overhead';

export interface StopDef {
  name: string;
  z: number;
  xOffset: number; // bay / street alignment
  scheduleSec: number;
}

export interface TrolleyLine {
  id: LineId;
  route: string;
  stops: StopDef[];
}

export interface TrolleySpec {
  id: TrolleySize;
  label: string;
  length: number;
  maxSpeed: number;
  accel: number;
  color: number;
  accentColor: number;
  hasBattery: boolean;
}

export interface TrafficLightDef {
  z: number;
  phaseOffset: number;
}

export interface DiaryEntry {
  lineId: LineId;
  route: string;
  trolley: string;
  weather: WeatherType;
  points: number;
  date: string;
}

export interface TrolleyState {
  running: boolean;
  paused: boolean;
  demoMode: boolean;
  finished: boolean;
  muted: boolean;
  listOpen: boolean;
  micOpen: boolean;

  lineId: LineId;
  reversed: boolean;
  weather: WeatherType;
  trolleySize: TrolleySize;
  timeOfDay: TimeOfDay;
  steeringAssist: boolean;
  cameraMode: CameraMode;

  x: number;
  z: number;
  heading: number;
  speed: number; // m/s
  steer: number; // -1 to 1
  reverseGear: boolean;
  doorsOpen: boolean;
  polesUp: boolean;
  wipersOn: boolean;
  wiperPhase: number;
  battery: number; // 0 to 100
  wireConnected: boolean;
  wireLateralDiff: number; // meters from wire centerline

  nextStopIdx: number;
  servedStops: Set<number>;
  elapsedSec: number;
  speedLimitKmh: number;
  points: number;
  passengers: number;
  mood: number; // 0 to 100

  message: string;
  messageType: 'info' | 'good' | 'bad';
  messageTimer: number;
  caption: string;
  captionTimer: number;
  hint: string;
}
