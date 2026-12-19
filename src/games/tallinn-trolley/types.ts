export type LineId = '81' | '85' | '84' | '83' | '72';
export type WeatherType = 'dry' | 'rain' | 'snow' | 'slush';
export type TrolleySize = '12' | '18' | '14';
export type TimeOfDay = 'day' | 'dusk' | 'night';
export type CameraMode = 'chase' | 'cab' | 'overhead';

export interface StopDef {
  name: string;
  z: number;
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
}

export interface TrafficLightDef {
  z: number;
  phaseOffset: number;
}

export interface TrolleyState {
  running: boolean;
  paused: boolean;
  demoMode: boolean;
  finished: boolean;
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
  battery: number; // 0 to 100
  wireConnected: boolean;

  nextStopIdx: number;
  servedStops: Set<number>;
  points: number;
  passengers: number;
  mood: number; // 0 to 100
  message: string;
  messageTimer: number;
}
