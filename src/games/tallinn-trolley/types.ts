export type LineId = '81' | '85' | '84' | '83' | '72';
export type WeatherType = 'dry' | 'rain' | 'snow' | 'slush';
export type TrolleySize = '12' | '18' | '14';
export type TimeOfDay = 'day' | 'dusk' | 'night';
export type CameraMode = 'chase' | 'cab' | 'overhead';
export type RouteSection = 'full' | 'part1' | 'part2';

export interface CityStop {
  name: string;
  x: number;
  z: number;
  s?: number;
  scheduleSec?: number;
}

export interface CityRoute {
  title: string;
  stops: CityStop[];
  path: [number, number][];
}

// [cx, cz, width, depth, rotationRad, heightMeters, typeCode]
export type BuildingTuple = [number, number, number, number, number, number, number];

export interface CityData {
  routes: Record<LineId, CityRoute>;
  buildings: BuildingTuple[];
}

export interface RouteSample {
  x: number;
  z: number;
  tx: number;
  tz: number;
  rx: number;
  rz: number;
  heading: number;
  s: number;
}

export interface StopOnRoute {
  name: string;
  x: number;
  z: number;
  s: number;
  scheduleSec: number;
}

export interface TrafficLightOnRoute {
  s: number;
  x: number;
  z: number;
  heading: number;
  rx: number;
  rz: number;
  phaseOffset: number;
}

export interface RoutePath {
  samples: RouteSample[];
  totalLength: number;
  stops: StopOnRoute[];
  trafficLights: TrafficLightOnRoute[];
}

export interface TrolleyLineMeta {
  id: LineId;
  route: string;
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
  crashed: boolean;
  crashReason: string;
  muted: boolean;
  listOpen: boolean;
  micOpen: boolean;

  lineId: LineId;
  reversed: boolean;
  section: RouteSection;
  weather: WeatherType;
  trolleySize: TrolleySize;
  timeOfDay: TimeOfDay;
  steeringAssist: boolean;
  cameraMode: CameraMode;

  x: number;
  z: number;
  s: number; // arc-length progress along current route (m)
  d: number; // lateral offset right (+) / left (-) of centerline (m)
  heading: number;
  speed: number; // m/s
  steer: number; // -1 to 1
  articulation: number; // rear trailer angle for 18m
  reverseGear: boolean;
  doorsOpen: boolean;
  polesUp: boolean;
  wipersOn: boolean;
  wiperPhase: number;
  battery: number; // 0 to 100
  wireConnected: boolean;
  wireLateralDiff: number; // meters from wire centerline (+ = right, - = left)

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
