import { CURB_X, ROAD_WIDTH, TRAFFIC_LIGHTS, TROLLEY_SPECS } from '../catalog';
import { getActiveStops } from '../state/trolleyState';
import { TrolleyState } from '../types';

export interface InputState {
  gas: boolean;
  brake: boolean;
  handbrake: boolean;
  left: boolean;
  right: boolean;
}

const passedRedLights = new Set<number>();

export function resetPhysicsTrackers(): void {
  passedRedLights.clear();
}

export function stepTrolleyPhysics(
  state: TrolleyState,
  input: InputState,
  t: number,
  dt: number
): void {
  if (!state.running || state.paused || state.finished) return;

  const spec = TROLLEY_SPECS[state.trolleySize];
  const stops = getActiveStops(state);
  const nextStop = stops[state.nextStopIdx];

  // Demo autopilot
  let gas = input.gas;
  let brake = input.brake;
  let steerInput = (input.left ? 1 : 0) - (input.right ? 1 : 0);

  if (state.demoMode && nextStop) {
    const dist = nextStop.z - state.z;
    const targetX = dist < 35 ? CURB_X - 0.15 : 2.0;
    steerInput = Math.max(-1, Math.min(1, (targetX - state.x) * 0.7 - state.heading * 2.0));
    if (dist < 4 && Math.abs(state.speed) < 0.4) {
      gas = false;
      brake = true;
      if (!state.doorsOpen) {
        state.doorsOpen = true;
      }
    } else if (dist < 18) {
      gas = state.speed < 4.5;
      brake = state.speed > 5.5;
      state.doorsOpen = false;
    } else {
      state.doorsOpen = false;
      gas = state.speed < 11.5;
      brake = false;
    }
  }

  // Overhead wire & battery
  state.wireConnected = state.polesUp && Math.abs(state.x - 2.0) < 1.8;
  if (state.wireConnected) {
    state.battery = Math.min(100, state.battery + 6 * dt);
  } else if (Math.abs(state.speed) > 0.2) {
    state.battery = Math.max(0, state.battery - 4.5 * dt);
  }

  const hasPower = state.wireConnected || state.battery > 0;
  const slip = state.weather === 'snow' || state.weather === 'slush' ? 0.65 : state.weather === 'rain' ? 0.85 : 1.0;

  // Acceleration & Braking (cannot drive with doors open)
  if (state.doorsOpen) {
    gas = false;
    brake = true;
  }

  if (input.handbrake) {
    state.speed *= Math.max(0, 1 - 6 * dt);
  } else if (gas && hasPower) {
    const dir = state.reverseGear ? -1 : 1;
    state.speed += dir * spec.accel * slip * dt;
  } else if (brake) {
    if (Math.abs(state.speed) < 0.3) {
      state.speed = 0;
    } else {
      state.speed -= Math.sign(state.speed) * 7.5 * slip * dt;
    }
  } else {
    // Rolling resistance
    state.speed *= Math.max(0, 1 - 0.5 * dt);
  }

  state.speed = Math.max(-5, Math.min(spec.maxSpeed, state.speed));

  // Steering & Steering Assist
  if (steerInput !== 0) {
    state.steer += (steerInput - state.steer) * Math.min(1, 8 * dt);
  } else if (state.steeringAssist && !state.demoMode) {
    // Gently center back to lane
    const laneCenter = 2.0;
    const autoSteer = Math.max(-0.4, Math.min(0.4, (laneCenter - state.x) * 0.25 - state.heading * 1.5));
    state.steer += (autoSteer - state.steer) * Math.min(1, 4 * dt);
  } else {
    state.steer *= Math.max(0, 1 - 6 * dt);
  }

  if (Math.abs(state.speed) > 0.05) {
    state.heading += state.steer * (state.speed / 12) * 1.4 * dt;
  }

  state.x += Math.sin(state.heading) * state.speed * dt;
  state.z += Math.cos(state.heading) * state.speed * dt;

  // Keep within road curbs
  const halfRoad = ROAD_WIDTH / 2 - 1.3;
  if (state.x > halfRoad) {
    state.x = halfRoad;
    state.heading *= 0.8;
  } else if (state.x < -halfRoad) {
    state.x = -halfRoad;
    state.heading *= 0.8;
  }

  // Traffic lights red-light check
  for (const tl of TRAFFIC_LIGHTS) {
    if (!passedRedLights.has(tl.z) && state.z > tl.z && state.z < tl.z + 3) {
      passedRedLights.add(tl.z);
      const cycle = (t + tl.phaseOffset) % 16;
      if (cycle >= 9 && state.speed > 1.0) {
        state.points = Math.max(0, state.points - 15);
        state.mood = Math.max(0, state.mood - 10);
        state.message = 'Red light! -15 pts';
        state.messageTimer = 2.5;
      }
    }
  }

  // Stop boarding / alighting
  if (nextStop) {
    const dist = Math.abs(nextStop.z - state.z);
    if (dist < 7 && Math.abs(state.speed) < 0.4 && state.doorsOpen && !state.servedStops.has(state.nextStopIdx)) {
      state.servedStops.add(state.nextStopIdx);
      const curbGap = Math.abs(CURB_X - state.x);
      const bonus = curbGap < 0.8 ? 20 : 10;
      state.points += bonus;
      state.mood = Math.min(100, state.mood + 5);
      const deltaPax = Math.floor(Math.random() * 7) - 2;
      state.passengers = Math.max(2, Math.min(60, state.passengers + deltaPax));
      state.message = `Stop: ${nextStop.name} (+${bonus} pts)`;
      state.messageTimer = 2.5;

      if (state.nextStopIdx >= stops.length - 1) {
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
}
