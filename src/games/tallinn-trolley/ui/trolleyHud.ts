import { CURB_D, TROLLEY_LINES, TROLLEY_SPECS, WIRE_D } from '../catalog';
import {
  addDiaryEntry,
  getBestScore,
  getDiaryEntries,
  getPlayerName,
  saveBestScore,
} from '../state/trolleyState';
import { InputState } from '../systems/trolleyPhysics';
import {
  CameraMode,
  LineId,
  RoutePath,
  RouteSection,
  TimeOfDay,
  TrolleySize,
  TrolleyState,
  WeatherType,
} from '../types';
import { getCachedCityData, sampleRouteAtS } from '../world/routeGeometry';
import { drawRoutePlan } from './routeCanvas';

export interface HudCallbacks {
  getRoute: () => RoutePath | null;
  onStart: (demo: boolean) => void;
  onLeave: () => void;
  onPreviewChange: () => void;
  onHorn: () => void;
}

export function bindTrolleyHud(state: TrolleyState, input: InputState, callbacks: HudCallbacks) {
  const body = document.body;
  const endPanel = document.getElementById('end')!;
  const diaryPanel = document.getElementById('diary')!;
  const bestEl = document.getElementById('best')!;
  const planCanvas = document.getElementById('plan') as HTMLCanvasElement | null;
  let endShown = false;

  const refreshBest = () => {
    const b = getBestScore(state.lineId);
    bestEl.innerHTML =
      b > 0
        ? `Best on line <b>${state.lineId}</b>: <b>${b} pts</b> · Driver: <b>${getPlayerName()}</b>`
        : `Driver: <b>${getPlayerName()}</b>`;
  };

  const refreshRoute = () => {
    const line = TROLLEY_LINES[state.lineId];
    document.getElementById('route')!.textContent = state.reversed
      ? line.route.split(' - ').reverse().join(' - ')
      : line.route;
    drawRoutePlan(planCanvas, getCachedCityData(), callbacks.getRoute());
    refreshBest();
  };

  refreshRoute();
  window.addEventListener('resize', () => {
    if (body.classList.contains('menu')) {
      drawRoutePlan(planCanvas, getCachedCityData(), callbacks.getRoute());
    }
  });

  // Lines
  document.querySelectorAll('#lines button').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#lines button').forEach((b) => b.setAttribute('aria-pressed', 'false'));
      btn.setAttribute('aria-pressed', 'true');
      state.lineId = (btn.getAttribute('data-line') || '81') as LineId;
      callbacks.onPreviewChange();
      refreshRoute();
    });
  });

  document.getElementById('turn')?.addEventListener('click', () => {
    state.reversed = !state.reversed;
    callbacks.onPreviewChange();
    refreshRoute();
  });

  const bindGroup = (attr: string, onPick: (val: string) => void) => {
    document.querySelectorAll(`[${attr}]`).forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll(`[${attr}]`).forEach((b) => b.setAttribute('aria-pressed', 'false'));
        btn.setAttribute('aria-pressed', 'true');
        onPick(btn.getAttribute(attr)!);
        callbacks.onPreviewChange();
        refreshRoute();
      });
    });
  };
  bindGroup('data-part', (v) => { state.section = v as RouteSection; });
  bindGroup('data-sky', (v) => { state.weather = v as WeatherType; });
  bindGroup('data-size', (v) => { state.trolleySize = v as TrolleySize; });
  bindGroup('data-hour', (v) => { state.timeOfDay = v as TimeOfDay; });

  const assistCb = document.getElementById('assist') as HTMLInputElement;
  assistCb?.addEventListener('change', () => { state.steeringAssist = assistCb.checked; });

  const startGame = (demo: boolean) => {
    endShown = false;
    body.classList.remove('menu');
    endPanel.hidden = true;
    diaryPanel.hidden = true;
    callbacks.onStart(demo);
  };

  document.getElementById('start')?.addEventListener('click', () => startGame(false));
  document.getElementById('demo')?.addEventListener('click', () => startGame(true));
  document.getElementById('again')?.addEventListener('click', () => startGame(false));
  document.getElementById('quit')?.addEventListener('click', () => {
    endPanel.hidden = true;
    body.classList.add('menu');
    callbacks.onLeave();
    refreshRoute();
  });

  // Diary modal
  document.getElementById('openDiary')?.addEventListener('click', () => {
    const ol = diaryPanel.querySelector('ol')!;
    const entries = getDiaryEntries();
    ol.innerHTML = entries.length
      ? entries
          .map(
            (e) =>
              `<li><b>${e.lineId}</b><div>${e.route}<small>${e.trolley} · ${e.weather} · ${e.date}</small></div><strong>${e.points} pts</strong></li>`
          )
          .join('')
      : '<li style="grid-template-columns:1fr;">No completed trips yet.</li>';
    diaryPanel.hidden = false;
  });
  diaryPanel.querySelector('.go')?.addEventListener('click', () => { diaryPanel.hidden = true; });

  // Actions
  const toggleDoors = () => {
    if (Math.abs(state.speed) < 0.6) state.doorsOpen = !state.doorsOpen;
  };
  const togglePoles = () => {
    if (!state.polesUp && Math.abs(state.wireLateralDiff) > 1.8) {
      state.message = 'Steer closer under the overhead wires first!';
      state.messageType = 'bad';
      state.messageTimer = 2.0;
      return;
    }
    state.polesUp = !state.polesUp;
  };
  const callTow = () => {
    const route = callbacks.getRoute();
    if (!route) return;
    const smp = sampleRouteAtS(route.samples, state.s);
    state.x = smp.x + smp.rx * WIRE_D;
    state.z = smp.z + smp.rz * WIRE_D;
    state.heading = smp.heading;
    state.d = WIRE_D;
    state.polesUp = true;
    state.speed = 0;
    state.message = 'Service tow aligned trolley back under overhead wire';
    state.messageType = 'good';
    state.messageTimer = 2.5;
  };
  const toggleGear = () => { state.reverseGear = !state.reverseGear; };
  const toggleWipers = () => { state.wipersOn = !state.wipersOn; };
  const cycleCamera = () => {
    const order: CameraMode[] = ['chase', 'cab', 'overhead'];
    state.cameraMode = order[(order.indexOf(state.cameraMode) + 1) % order.length];
  };
  const toggleList = () => {
    state.listOpen = !state.listOpen;
    document.getElementById('list')!.hidden = !state.listOpen;
  };
  const toggleMic = () => {
    state.micOpen = !state.micOpen;
    document.getElementById('mic')!.hidden = !state.micOpen;
  };

  document.querySelector('[data-do="doors"]')?.addEventListener('click', toggleDoors);
  document.querySelector('[data-do="poles"]')?.addEventListener('click', togglePoles);
  document.querySelector('[data-do="tow"]')?.addEventListener('click', callTow);
  document.querySelector('[data-do="gear"]')?.addEventListener('click', toggleGear);
  document.querySelector('[data-do="camera"]')?.addEventListener('click', cycleCamera);
  document.querySelector('[data-do="wiper"]')?.addEventListener('click', toggleWipers);
  document.querySelector('[data-do="mic"]')?.addEventListener('click', toggleMic);
  document.querySelector('[data-do="horn"]')?.addEventListener('click', callbacks.onHorn);

  document.querySelectorAll('#mic button').forEach((btn) => {
    btn.addEventListener('click', () => {
      const route = callbacks.getRoute();
      const nextName = route?.stops[state.nextStopIdx]?.name || 'Terminus';
      const kind = btn.getAttribute('data-say');
      state.caption =
        kind === 'next'
          ? `Next stop: ${nextName}!`
          : kind === 'doors'
            ? 'Doors closing, please step back!'
            : kind === 'greet'
              ? `Welcome aboard line ${state.lineId}!`
              : 'Please hold onto the handrails!';
      state.captionTimer = 3.0;
      state.mood = Math.min(100, state.mood + 3);
      state.points += 3;
      state.micOpen = false;
      document.getElementById('mic')!.hidden = true;
    });
  });

  document.querySelector('[data-tool="pause"]')?.addEventListener('click', () => { state.paused = !state.paused; });
  document.querySelector('[data-tool="view"]')?.addEventListener('click', cycleCamera);
  document.querySelector('[data-tool="list"]')?.addEventListener('click', toggleList);
  document.querySelector('[data-tool="mute"]')?.addEventListener('click', (e) => {
    state.muted = !state.muted;
    (e.currentTarget as HTMLElement).classList.toggle('off', state.muted);
  });
  document.querySelector('[data-tool="leave"]')?.addEventListener('click', () => {
    body.classList.add('menu');
    callbacks.onLeave();
    refreshRoute();
  });

  const bindHold = (sel: string, key: 'gas' | 'brake') => {
    const el = document.querySelector(sel);
    if (!el) return;
    el.addEventListener('pointerdown', () => { input[key] = true; el.classList.add('on'); });
    el.addEventListener('pointerup', () => { input[key] = false; el.classList.remove('on'); });
    el.addEventListener('pointerleave', () => { input[key] = false; el.classList.remove('on'); });
  };
  bindHold('[data-hold="gas"]', 'gas');
  bindHold('[data-hold="brake"]', 'brake');

  const steerEl = document.getElementById('steer');
  if (steerEl) {
    let dragging = false;
    steerEl.addEventListener('pointerdown', (e) => {
      dragging = true;
      steerEl.setPointerCapture(e.pointerId);
      steerEl.classList.add('on');
    });
    steerEl.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const r = steerEl.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
      input.touchSteer = Math.max(-1, Math.min(1, -dx));
    });
    const endDrag = () => {
      dragging = false;
      input.touchSteer = null;
      steerEl.classList.remove('on');
    };
    steerEl.addEventListener('pointerup', endDrag);
    steerEl.addEventListener('pointercancel', endDrag);
  }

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
    if (k === 'b') callTow();
    if (k === 't') toggleGear();
    if (k === 'v') toggleWipers();
    if (k === 'c') cycleCamera();
    if (k === 'k') toggleMic();
    if (k === 'l') toggleList();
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
    const route = callbacks.getRoute();
    if (!route) return;

    if (state.finished && !endShown) {
      endShown = true;
      const endTitleEl = document.getElementById('endTitle')!;
      if (state.crashed) {
        endTitleEl.textContent = 'Crash! Game Over';
        endTitleEl.style.color = '#ff5b45';
        document.getElementById('endText')!.textContent =
          state.crashReason || 'You collided with traffic in Tallinn!';
        document.getElementById('record')!.textContent = '';
      } else {
        const isNew = saveBestScore(state.lineId, state.points);
        addDiaryEntry(state);
        endTitleEl.textContent = 'Route Complete!';
        endTitleEl.style.color = '';
        document.getElementById('endText')!.textContent = `Line ${state.lineId} (${TROLLEY_SPECS[state.trolleySize].label}) finished with ${Math.round(state.points)} pts.`;
        document.getElementById('record')!.textContent = isNew ? 'New Personal Best!' : '';
      }
      document.getElementById('marks')!.innerHTML = `
        <li><span>Passengers aboard</span><b>${state.passengers}</b></li>
        <li><span>Passenger mood</span><b>${Math.round(state.mood)}%</b></li>
        <li><span>Final score</span><b>${Math.round(state.points)} pts</b></li>
      `;
      endPanel.hidden = false;
      refreshBest();
      return;
    }
    if (!state.running) return;

    const stops = route.stops;
    const next = stops[state.nextStopIdx];
    const kmh = Math.abs(Math.round(state.speed * 3.6));

    document.querySelector('#next .line')!.textContent = state.lineId;
    document.getElementById('stop')!.textContent = next ? next.name : 'Terminus';
    document.getElementById('far')!.textContent = next ? `${Math.max(0, Math.round(next.s - state.s))} m` : '0 m';
    const eta = next ? Math.round(next.scheduleSec - state.elapsedSec) : 0;
    const dueEl = document.getElementById('due')!;
    dueEl.textContent = eta >= 0 ? `in ${eta}s` : `${Math.abs(eta)}s late`;
    dueEl.className = eta < -10 ? 'late' : '';

    const kmhEl = document.getElementById('kmh')!;
    kmhEl.textContent = String(kmh);
    kmhEl.className = kmh > state.speedLimitKmh ? 'fast' : '';

    const powerEl = document.getElementById('power')!;
    if (state.wireConnected) {
      powerEl.textContent = 'OVERHEAD WIRE LIVE';
      powerEl.className = 'live';
    } else if (TROLLEY_SPECS[state.trolleySize].hasBattery && state.battery > 0) {
      powerEl.textContent = `BATTERY ${Math.round(state.battery)}%`;
      powerEl.className = '';
    } else {
      powerEl.textContent = 'NO POWER';
      powerEl.className = 'off';
    }
    (document.getElementById('push') as HTMLElement).style.width = `${Math.min(100, (kmh / 60) * 100)}%`;

    document.getElementById('points')!.textContent = String(Math.round(state.points));
    document.getElementById('aboard')!.textContent = String(state.passengers);
    const moodBar = document.getElementById('mood') as HTMLElement;
    moodBar.style.width = `${state.mood}%`;
    moodBar.className = state.mood < 40 ? 'bad' : state.mood < 70 ? 'warn' : '';

    const dockEl = document.getElementById('dock')!;
    const distToStop = next ? next.s - state.s : 999;
    if (distToStop < 44 && distToStop > -10) {
      dockEl.classList.add('on');
      const gap = Math.max(0, CURB_D - state.d);
      document.getElementById('gap')!.textContent = `${gap.toFixed(2)} m`;
      const pct = Math.max(5, Math.min(98, 95 - gap * 28));
      (dockEl.querySelector('.bar i') as HTMLElement).style.left = `${pct}%`;
    } else {
      dockEl.classList.remove('on');
    }

    const wireEl = document.getElementById('wire')!;
    if (!state.polesUp || Math.abs(state.wireLateralDiff) > 1.4) {
      wireEl.classList.add('on');
      const pct = Math.max(5, Math.min(95, 50 + state.wireLateralDiff * 18));
      const dot = wireEl.querySelector('.bar i') as HTMLElement;
      dot.style.left = `${pct}%`;
      dot.className = Math.abs(state.wireLateralDiff) < 1.2 ? '' : 'warn';
    } else {
      wireEl.classList.remove('on');
    }

    const hintEl = document.getElementById('hint')!;
    hintEl.textContent = state.hint;
    hintEl.classList.toggle('on', Boolean(state.hint));

    const msgEl = document.getElementById('message')!;
    msgEl.textContent = state.paused ? 'PAUSED' : state.message;
    msgEl.className = state.paused
      ? 'on'
      : state.message
        ? `on ${state.messageType === 'good' ? 'good' : state.messageType === 'bad' ? 'bad' : ''}`
        : '';

    const capEl = document.getElementById('caption')!;
    capEl.textContent = state.caption;
    capEl.classList.toggle('on', Boolean(state.caption));

    document.querySelector('[data-do="doors"]')?.classList.toggle('call', state.doorsOpen);
    document.querySelector('[data-do="poles"]')?.classList.toggle('call', !state.polesUp);
    document.querySelector('[data-do="gear"]')?.classList.toggle('call', state.reverseGear);
    const towBtn = document.querySelector('[data-do="tow"]') as HTMLElement | null;
    if (towBtn) towBtn.hidden = state.polesUp && state.wireConnected;
    const wiperBtn = document.querySelector('[data-do="wiper"]') as HTMLElement | null;
    if (wiperBtn) {
      wiperBtn.hidden = state.weather === 'dry';
      wiperBtn.classList.toggle('call', state.wipersOn);
    }

    const svg = steerEl?.querySelector('svg') as SVGElement | null;
    if (svg) svg.style.transform = `rotate(${(-state.steer * 140).toFixed(1)}deg)`;

    if (state.listOpen) {
      const listOl = document.querySelector('#list ol')!;
      listOl.innerHTML = stops
        .map((s, idx) => {
          const cls = state.servedStops.has(idx) ? 'past' : idx === state.nextStopIdx ? 'now' : '';
          return `<li class="${cls}">${s.name}<span>${Math.round(s.s)}m</span></li>`;
        })
        .join('');
    }
  };

  return { updateHud, refreshRoute };
}
