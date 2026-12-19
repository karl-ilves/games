import {
  getCurbTargetX,
  getRoadCenterX,
  getRoadHeading,
  getWireCenterX,
  ROAD_WIDTH,
  TRAFFIC_LIGHTS,
  TROLLEY_SPECS,
} from '../catalog';
import { getActiveStops } from '../state/trolleyState';
import { TrolleyState } from '../types';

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

function setMsg(state: TrolleyState, text: string, type: 'info' | 'good' | 'bad', sec = 2.6) {
  state.message = text;
  state.messageType = type;
  state.messageTimer = sec;
}

export function stepTrolleyPhysics(
  state: TrolleyState,
  input: InputState,
  t: number,
  dt: number
): void {
  if (!state.running || state.paused || state.finished) return;

  state.elapsedSec += dt;
  if (speedWarnCooldown > 0) speedWarnCooldown -= dt;
  if (state.wipersOn) state.wiperPhase += dt * 4.5;

  const spec = TROLLEY_SPECS[state.trolleySize];
  const stops = getActiveStops(state);
  const nextStop = stops[state.nextStopIdx];
  const roadX = getRoadCenterX(state.z);
  const roadHdg = getRoadHeading(state.z);
  const wireX = getWireCenterX(state.z);
  const curbX = getCurbTargetX(state.z);

  let gas = input.gas;
  let brake = input.brake;
  let steerInput =
    input.touchSteer !== null ? input.touchSteer : (input.left ? 1 : 0) - (input.right ? 1 : 0);

  // Autopilot Demo mode
  if (state.demoMode && nextStop) {
    const dist = nextStop.z - state.z;
    const desiredX = dist < 40 ? curbX - 0.35 : wireX;
    steerInput = Math.max(-1, Math.min(1, (desiredX - state.x) * 0.65 + (roadHdg - state.heading) * 2.2));
    if (!state.polesUp && Math.abs(state.wireLateralDiff) < 1.2) state.polesUp = true;

    // Check upcoming traffic light
    let redAhead = false;
    for (const tl of TRAFFIC_LIGHTS) {
      const d = tl.z - state.z;
      if (d > 4 && d < 28) {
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
    } else if (dist < 22) {
      state.doorsOpen = false;
      gas = state.speed < 4.5;
      brake = state.speed > 5.5;
    } else {
      state.doorsOpen = false;
      gas = state.speed < 11.8;
      brake = false;
    }
  }

  // Overhead wire lateral offset & dewire physics
  state.wireLateralDiff = state.x - wireX;
  if (state.polesUp && Math.abs(state.wireLateralDiff) > 2.35) {
    state.polesUp = false;
    state.points = Math.max(0, state.points - 5);
    setMsg(state, 'Poles came off the overhead wire! Align & press [P]', 'bad', 3.0);
  }

  state.wireConnected = state.polesUp && Math.abs(state.wireLateralDiff) <= 2.35;
  if (state.wireConnected) {
    state.battery = Math.min(100, state.battery + 6.5 * dt);
  } else if (Math.abs(state.speed) > 0.2 && spec.hasBattery) {
    state.battery = Math.max(0, state.battery - 4.0 * dt);
  }

  const hasPower = state.wireConnected || (spec.hasBattery && state.battery > 0);
  const slip = state.weather === 'snow' || state.weather === 'slush' ? 0.65 : state.weather === 'rain' ? 0.85 : 1.0;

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
      state.speed -= Math.sign(state.speed) * 8.0 * slip * dt;
    }
  } else {
    state.speed *= Math.max(0, 1 - 0.45 * dt);
  }

  state.speed = Math.max(-5, Math.min(spec.maxSpeed, state.speed));
  const kmh = Math.abs(state.speed * 3.6);

  // Speed limit check (50 km/h)
  if (kmh > state.speedLimitKmh + 5 && speedWarnCooldown <= 0) {
    speedWarnCooldown = 3.5;
    state.points = Math.max(0, state.points - 5);
    state.mood = Math.max(0, state.mood - 4);
    setMsg(state, 'Slow down! Speed limit is 50 km/h (-5 pts)', 'bad', 2.2);
  }

  // Steering & Steering Assist
  if (steerInput !== 0) {
    state.steer += (steerInput - state.steer) * Math.min(1, 8 * dt);
  } else if (state.steeringAssist && !state.demoMode) {
    const laneCenter = wireX;
    const autoSteer = Math.max(
      -0.45,
      Math.min(0.45, (laneCenter - state.x) * 0.28 + (roadHdg - state.heading) * 1.8)
    );
    state.steer += (autoSteer - state.steer) * Math.min(1, 4.5 * dt);
  } else {
    state.steer *= Math.max(0, 1 - 6 * dt);
  }

  if (Math.abs(state.speed) > 0.05) {
    state.heading += state.steer * (state.speed / 11) * 1.35 * dt;
  }

  state.x += Math.sin(state.heading) * state.speed * dt;
  state.z += Math.cos(state.heading) * state.speed * dt;

  // Keep within road curbs
  const halfRoad = ROAD_WIDTH / 2 - 1.35;
  const relX = state.x - roadX;
  if (relX > halfRoad) {
    state.x = roadX + halfRoad;
    state.heading = state.heading * 0.6 + roadHdg * 0.4;
  } else if (relX < -halfRoad) {
    state.x = roadX - halfRoad;
    state.heading = state.heading * 0.6 + roadHdg * 0.4;
  }

  // Traffic light check
  for (const tl of TRAFFIC_LIGHTS) {
    if (!passedRedLights.has(tl.z) && state.z > tl.z && state.z < tl.z + 3) {
      passedRedLights.add(tl.z);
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
    state.hint = 'Off overhead wire! Align under wire and press [P]';
  } else if (state.doorsOpen && (!nextStop || Math.abs(nextStop.z - state.z) >= 8 || state.servedStops.has(state.nextStopIdx))) {
    state.hint = 'Close doors [E] to continue driving';
  }

  if (nextStop) {
    const dist = nextStop.z - state.z;
    if (Math.abs(dist) < 8) {
      if (!state.servedStops.has(state.nextStopIdx)) {
        if (Math.abs(state.speed) >= 0.4) {
          state.hint = `Stop at ${nextStop.name} (${Math.round(dist)} m)`;
        } else if (!state.doorsOpen) {
          state.hint = 'Press [E] to open doors';
        } else {
          state.servedStops.add(state.nextStopIdx);
          const curbGap = Math.abs(curbX - state.x);
          const bonus = curbGap < 0.9 ? 20 : 10;
          state.points += bonus;
          state.mood = Math.min(100, state.mood + (curbGap < 0.9 ? 6 : 2));
          const deltaPax = Math.floor(Math.random() * 7) - 2;
          state.passengers = Math.max(2, Math.min(68, state.passengers + deltaPax));
          setMsg(state, `Stop served: ${nextStop.name} (+${bonus} pts)`, 'good', 2.6);
          state.caption = curbGap < 0.9 ? 'Thank you, smooth stop!' : 'A bit far from the curb!';
          state.captionTimer = 2.4;

          if (state.nextStopIdx >= stops.length - 1) {
            state.finished = true;
            state.running = false;
          } else {
            state.nextStopIdx++;
          }
        }
      }
    } else if (dist < -12 && !state.servedStops.has(state.nextStopIdx)) {
      // Missed stop!
      state.servedStops.add(state.nextStopIdx);
      state.points = Math.max(0, state.points - 15);
      state.mood = Math.max(0, state.mood - 12);
      setMsg(state, `Missed stop: ${nextStop.name} (-15 pts)`, 'bad', 2.8);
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
  if (state.captionTimer > 0) {
    state.captionTimer -= dt;
    if (state.captionTimer <= 0) state.caption = '';
  }
}
