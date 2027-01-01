import { CURB_D, ROAD_WIDTH, TROLLEY_SPECS, WIRE_D } from '../catalog';
import { RoutePath, TrolleyState } from '../types';
import { projectOntoRoute } from '../world/routeGeometry';

export interface InputState {
  gas: boolean;
  brake: boolean;
  handbrake: boolean;
  left: boolean;
  right: boolean;
  touchSteer: number | null;
}

const passedRedLights = new Set<number>();
let speedWarnCooldown = 0;

export function resetPhysicsTrackers(): void {
  passedRedLights.clear();
  speedWarnCooldown = 0;
}

function normalizeAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function setMsg(state: TrolleyState, text: string, type: 'info' | 'good' | 'bad', sec = 2.6) {
  state.message = text;
  state.messageType = type;
  state.messageTimer = sec;
}

export function stepTrolleyPhysics(
  state: TrolleyState,
  route: RoutePath,
  input: InputState,
  t: number,
  dt: number
): void {
  if (!state.running || state.paused || state.finished || route.samples.length < 2) return;

  state.elapsedSec += dt;
  if (speedWarnCooldown > 0) speedWarnCooldown -= dt;
  if (state.wipersOn) state.wiperPhase += dt * 4.5;

  const spec = TROLLEY_SPECS[state.trolleySize];
  const proj = projectOntoRoute(route, state.x, state.z, state.s);
  state.s = proj.s;
  state.d = proj.d;
  const roadHdg = proj.sample.heading;
  const nextStop = route.stops[state.nextStopIdx];

  let gas = input.gas;
  let brake = input.brake;
  let steerInput =
    input.touchSteer !== null ? input.touchSteer : (input.left ? 1 : 0) - (input.right ? 1 : 0);

  // Autopilot Demo mode following real Tallinn street curvature
  if (state.demoMode && nextStop) {
    const dist = nextStop.s - state.s;
    const desiredD = dist < 42 ? CURB_D - 0.35 : WIRE_D;
    const angErr = normalizeAngle(roadHdg - state.heading);
    const latErr = desiredD - state.d;
    // Left is +steer, right is -steer: moving right (+d) requires turning clockwise (-steer)
    steerInput = Math.max(-1, Math.min(1, angErr * 2.2 - latErr * 0.35));

    if (!state.polesUp && Math.abs(state.wireLateralDiff) < 1.2) state.polesUp = true;

    let redAhead = false;
    for (const tl of route.trafficLights) {
      const diff = tl.s - state.s;
      if (diff > 3 && diff < 26) {
        const cycle = (t + tl.phaseOffset) % 16;
        if (cycle >= 8.5) redAhead = true;
      }
    }

    if (redAhead) {
      gas = false;
      brake = Math.abs(state.speed) > 0.2;
    } else if (dist < 4.5 && Math.abs(state.speed) < 0.4) {
      gas = false;
      brake = true;
      state.doorsOpen = true;
    } else if (dist < 24) {
      state.doorsOpen = false;
      gas = state.speed < 4.8;
      brake = state.speed > 5.8;
    } else {
      state.doorsOpen = false;
      gas = state.speed < 12.2;
      brake = false;
    }
  }

  // Overhead wire alignment & dewire check
  state.wireLateralDiff = state.d - WIRE_D;
  if (state.polesUp && Math.abs(state.wireLateralDiff) > 2.4) {
    state.polesUp = false;
    state.points = Math.max(0, state.points - 5);
    setMsg(state, 'Poles came off the overhead wire! Align & press [P]', 'bad', 3.0);
  }

  state.wireConnected = state.polesUp && Math.abs(state.wireLateralDiff) <= 2.4;
  if (state.wireConnected) {
    state.battery = Math.min(100, state.battery + 6.5 * dt);
  } else if (Math.abs(state.speed) > 0.2 && spec.hasBattery) {
    state.battery = Math.max(0, state.battery - 3.8 * dt);
  }

  const hasPower = state.wireConnected || (spec.hasBattery && state.battery > 0);
  const slip = state.weather === 'snow' || state.weather === 'slush' ? 0.68 : state.weather === 'rain' ? 0.86 : 1.0;

  if (state.doorsOpen) {
    gas = false;
    brake = true;
  }

  if (input.handbrake) {
    state.speed *= Math.max(0, 1 - 6.5 * dt);
  } else if (gas && hasPower) {
    const dir = state.reverseGear ? -1 : 1;
    state.speed += dir * spec.accel * slip * dt;
  } else if (brake) {
    if (Math.abs(state.speed) < 0.3) {
      state.speed = 0;
    } else {
      state.speed -= Math.sign(state.speed) * 8.2 * slip * dt;
    }
  } else {
    state.speed *= Math.max(0, 1 - 0.45 * dt);
  }

  state.speed = Math.max(-5, Math.min(spec.maxSpeed, state.speed));
  const kmh = Math.abs(state.speed * 3.6);

  if (kmh > state.speedLimitKmh + 5 && speedWarnCooldown <= 0) {
    speedWarnCooldown = 3.5;
    state.points = Math.max(0, state.points - 5);
    state.mood = Math.max(0, state.mood - 4);
    setMsg(state, 'Slow down! Speed limit is 50 km/h (-5 pts)', 'bad', 2.2);
  }

  // Steering & curve-aware Steering Assist
  if (steerInput !== 0) {
    state.steer += (steerInput - state.steer) * Math.min(1, 8.5 * dt);
  } else if (state.steeringAssist && !state.demoMode) {
    const angErr = normalizeAngle(roadHdg - state.heading);
    const latErr = WIRE_D - state.d;
    const autoSteer = Math.max(-0.7, Math.min(0.7, angErr * 2.0 - latErr * 0.22));
    state.steer += (autoSteer - state.steer) * Math.min(1, 5.5 * dt);
  } else {
    state.steer *= Math.max(0, 1 - 6 * dt);
  }

  if (Math.abs(state.speed) > 0.05) {
    const yawRate = state.steer * (state.speed / 10.5) * 1.45;
    state.heading = normalizeAngle(state.heading + yawRate * dt);
    state.articulation += (-state.steer * 0.32 - state.articulation) * Math.min(1, 4 * dt);
  } else {
    state.articulation *= Math.max(0, 1 - 2 * dt);
  }

  state.x += Math.sin(state.heading) * state.speed * dt;
  state.z += Math.cos(state.heading) * state.speed * dt;

  // Keep trolley safely within road curbs along real Tallinn curve
  const postProj = projectOntoRoute(route, state.x, state.z, state.s);
  const halfRoad = ROAD_WIDTH / 2 - 1.35;
  if (Math.abs(postProj.d) > halfRoad) {
    const clampedD = Math.sign(postProj.d) * halfRoad;
    state.x = postProj.sample.x + postProj.sample.rx * clampedD;
    state.z = postProj.sample.z + postProj.sample.rz * clampedD;
    state.heading = state.heading + normalizeAngle(postProj.sample.heading - state.heading) * 0.35;
    state.d = clampedD;
  } else {
    state.s = postProj.s;
    state.d = postProj.d;
  }

  // Red traffic light violation
  for (const tl of route.trafficLights) {
    if (!passedRedLights.has(tl.s) && state.s > tl.s && state.s < tl.s + 4) {
      passedRedLights.add(tl.s);
      const cycle = (t + tl.phaseOffset) % 16;
      if (cycle >= 10.5 && state.speed > 1.2) {
        state.points = Math.max(0, state.points - 15);
        state.mood = Math.max(0, state.mood - 10);
        setMsg(state, 'Ran a red traffic light! -15 pts', 'bad', 2.8);
      }
    }
  }

  // Contextual hints & stop boarding
  state.hint = '';
  if (!hasPower && !state.polesUp) {
    state.hint = 'Off overhead wire! Align under wire and press [P] (or [B] Tow)';
  } else if (state.doorsOpen && (!nextStop || Math.abs(nextStop.s - state.s) >= 9 || state.servedStops.has(state.nextStopIdx))) {
    state.hint = 'Close doors [E] to continue driving';
  }

  if (nextStop) {
    const dist = nextStop.s - state.s;
    if (Math.abs(dist) < 9) {
      if (!state.servedStops.has(state.nextStopIdx)) {
        if (Math.abs(state.speed) >= 0.45) {
          state.hint = `Stop at ${nextStop.name} (${Math.round(dist)} m)`;
        } else if (!state.doorsOpen) {
          state.hint = 'Press [E] to open doors';
        } else {
          state.servedStops.add(state.nextStopIdx);
          const curbGap = Math.abs(CURB_D - state.d);
          const bonus = curbGap < 0.95 ? 20 : 10;
          state.points += bonus;
          state.mood = Math.min(100, state.mood + (curbGap < 0.95 ? 6 : 2));
          const deltaPax = Math.floor(Math.random() * 7) - 2;
          state.passengers = Math.max(2, Math.min(68, state.passengers + deltaPax));
          setMsg(state, `Stop served: ${nextStop.name} (+${bonus} pts)`, 'good', 2.6);
          state.caption = curbGap < 0.95 ? 'Thank you, smooth stop!' : 'A bit far from the curb!';
          state.captionTimer = 2.4;

          if (state.nextStopIdx >= route.stops.length - 1) {
            state.finished = true;
            state.running = false;
          } else {
            state.nextStopIdx++;
          }
        }
      }
    } else if (dist < -14 && !state.servedStops.has(state.nextStopIdx)) {
      state.servedStops.add(state.nextStopIdx);
      state.points = Math.max(0, state.points - 15);
      state.mood = Math.max(0, state.mood - 12);
      setMsg(state, `Missed stop: ${nextStop.name} (-15 pts)`, 'bad', 2.8);
      if (state.nextStopIdx >= route.stops.length - 1) {
        state.finished = true;
        state.running = false;
      } else {
        state.nextStopIdx++;
      }
    }
  }

  if (state.messageTimer > 0) {
    state.messageTimer -= dt;
    if (state.messageTimer <= 0) state.message = '';
  }
  if (state.captionTimer > 0) {
    state.captionTimer -= dt;
    if (state.captionTimer <= 0) state.caption = '';
  }
}
