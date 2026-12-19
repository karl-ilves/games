import { CURB_X, TROLLEY_LINES } from '../catalog';
import { getActiveStops, getBestScore, getPlayerName, saveBestScore } from '../state/trolleyState';
import { InputState } from '../systems/trolleyPhysics';
import { CameraMode, LineId, TimeOfDay, TrolleySize, TrolleyState, WeatherType } from '../types';

export interface HudCallbacks {
  onStart: (demo: boolean) => void;
  onLeave: () => void;
  onHorn: () => void;
}

export function bindTrolleyHud(
  state: TrolleyState,
  input: InputState,
  callbacks: HudCallbacks
) {
  const titlePanel = document.getElementById('title')!;
  const hudEl = document.getElementById('hud')!;
  const endPanel = document.getElementById('end')!;
  const bestEl = document.getElementById('best')!;

  const refreshBest = () => {
    const b = getBestScore(state.lineId);
    bestEl.textContent = b > 0 ? `Best score on line ${state.lineId}: ${b} pts (${getPlayerName()})` : `Driver: ${getPlayerName()}`;
  };
  refreshBest();

  // Line selection
  document.querySelectorAll('#lines button').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#lines button').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.lineId = (btn.getAttribute('data-line') || '81') as LineId;
      const line = TROLLEY_LINES[state.lineId];
      document.getElementById('route')!.textContent = state.reversed
        ? line.route.split(' - ').reverse().join(' - ')
        : line.route;
      refreshBest();
    });
  });

  document.getElementById('turn')?.addEventListener('click', () => {
    state.reversed = !state.reversed;
    const line = TROLLEY_LINES[state.lineId];
    document.getElementById('route')!.textContent = state.reversed
      ? line.route.split(' - ').reverse().join(' - ')
      : line.route;
  });

  // Weather, Size, Time of Day
  document.querySelectorAll('[data-sky]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-sky]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.weather = btn.getAttribute('data-sky') as WeatherType;
    });
  });

  document.querySelectorAll('[data-size]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-size]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.trolleySize = btn.getAttribute('data-size') as TrolleySize;
    });
  });

  document.querySelectorAll('[data-hour]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-hour]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.timeOfDay = btn.getAttribute('data-hour') as TimeOfDay;
    });
  });

  const assistCb = document.getElementById('assist') as HTMLInputElement;
  assistCb?.addEventListener('change', () => {
    state.steeringAssist = assistCb.checked;
  });

  document.getElementById('start')?.addEventListener('click', () => {
    titlePanel.hidden = true;
    endPanel.hidden = true;
    hudEl.style.display = 'block';
    callbacks.onStart(false);
  });

  document.getElementById('demo')?.addEventListener('click', () => {
    titlePanel.hidden = true;
    endPanel.hidden = true;
    hudEl.style.display = 'block';
    callbacks.onStart(true);
  });

  document.getElementById('again')?.addEventListener('click', () => {
    endPanel.hidden = true;
    hudEl.style.display = 'block';
    callbacks.onStart(false);
  });

  document.getElementById('quit')?.addEventListener('click', () => {
    endPanel.hidden = true;
    hudEl.style.display = 'none';
    titlePanel.hidden = false;
    callbacks.onLeave();
  });

  // Action buttons
  const toggleDoors = () => {
    if (Math.abs(state.speed) < 0.5) state.doorsOpen = !state.doorsOpen;
  };
  const togglePoles = () => { state.polesUp = !state.polesUp; };
  const toggleGear = () => { state.reverseGear = !state.reverseGear; };
  const toggleWipers = () => { state.wipersOn = !state.wipersOn; };
  const cycleCamera = () => {
    const order: CameraMode[] = ['chase', 'cab', 'overhead'];
    state.cameraMode = order[(order.indexOf(state.cameraMode) + 1) % order.length];
  };

  document.querySelector('[data-do="doors"]')?.addEventListener('click', toggleDoors);
  document.querySelector('[data-do="poles"]')?.addEventListener('click', togglePoles);
  document.querySelector('[data-do="gear"]')?.addEventListener('click', toggleGear);
  document.querySelector('[data-do="wiper"]')?.addEventListener('click', toggleWipers);
  document.querySelector('[data-do="camera"]')?.addEventListener('click', cycleCamera);
  document.querySelector('[data-do="horn"]')?.addEventListener('click', callbacks.onHorn);

  document.querySelector('[data-tool="pause"]')?.addEventListener('click', () => {
    state.paused = !state.paused;
  });
  document.querySelector('[data-tool="leave"]')?.addEventListener('click', () => {
    hudEl.style.display = 'none';
    titlePanel.hidden = false;
    callbacks.onLeave();
  });

  // Touch pedals
  const bindHold = (sel: string, key: 'gas' | 'brake') => {
    const el = document.querySelector(sel);
    if (!el) return;
    el.addEventListener('pointerdown', () => { input[key] = true; });
    el.addEventListener('pointerup', () => { input[key] = false; });
    el.addEventListener('pointerleave', () => { input[key] = false; });
  };
  bindHold('[data-hold="gas"]', 'gas');
  bindHold('[data-hold="brake"]', 'brake');

  // Keyboard
  window.addEventListener('keydown', (e) => {
    if (!state.running) return;
    const k = e.key.toLowerCase();
    if (k === 'w' || k === 'arrowup') input.gas = true;
    if (k === 's' || k === 'arrowdown') input.brake = true;
    if (k === 'a' || k === 'arrowleft') input.left = true;
    if (k === 'd' || k === 'arrowright') input.right = true;
    if (k === ' ') input.handbrake = true;
    if (k === 'e') toggleDoors();
    if (k === 'p') togglePoles();
    if (k === 't') toggleGear();
    if (k === 'v') toggleWipers();
    if (k === 'c') cycleCamera();
    if (k === 'h') callbacks.onHorn();
    if (k === 'r') {
      state.steeringAssist = !state.steeringAssist;
      if (assistCb) assistCb.checked = state.steeringAssist;
    }
    if (k === 'escape') state.paused = !state.paused;
  });

  window.addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'w' || k === 'arrowup') input.gas = false;
    if (k === 's' || k === 'arrowdown') input.brake = false;
    if (k === 'a' || k === 'arrowleft') input.left = false;
    if (k === 'd' || k === 'arrowright') input.right = false;
    if (k === ' ') input.handbrake = false;
  });

  const updateHud = () => {
    if (state.finished && !endPanel.hidden === false) {
      const isNew = saveBestScore(state.lineId, state.points);
      document.getElementById('endTitle')!.textContent = 'Route Complete!';
      document.getElementById('endText')!.textContent = `Line ${state.lineId} finished with ${Math.round(state.points)} points.`;
      document.getElementById('record')!.textContent = isNew ? 'New Personal Best!' : '';
      endPanel.hidden = false;
      hudEl.style.display = 'none';
      refreshBest();
      return;
    }
    if (!state.running) return;

    const stops = getActiveStops(state);
    const next = stops[state.nextStopIdx];
    document.getElementById('lineBadge')!.textContent = state.lineId;
    document.getElementById('stop')!.textContent = next ? next.name : 'Terminus';
    document.getElementById('far')!.textContent = next ? `${Math.max(0, Math.round(next.z - state.z))} m` : '0 m';
    document.getElementById('kmh')!.textContent = String(Math.abs(Math.round(state.speed * 3.6)));
    document.getElementById('power')!.textContent = state.wireConnected ? 'WIRE' : `BAT ${Math.round(state.battery)}%`;
    document.getElementById('points')!.textContent = String(Math.round(state.points));
    document.getElementById('aboard')!.textContent = String(state.passengers);
    (document.getElementById('mood') as HTMLElement).style.width = `${state.mood}%`;
    const gap = Math.max(0, Math.abs(CURB_X - state.x)).toFixed(1);
    document.getElementById('gap')!.textContent = `${gap} m`;
    document.getElementById('message')!.textContent = state.paused ? 'PAUSED' : state.message;
  };

  return { updateHud };
}
