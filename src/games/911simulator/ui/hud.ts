import { UNIT_META } from '../catalog';
import { getIdleUnitsByType, getRemainingNeedsForIncident } from '../state/dispatchState';
import { ActiveIncident, DispatchGameState, UnitType } from '../types';

export interface HudCallbacks {
    onAnswerCall: () => void;
    onOpenShop: () => void;
    onToggleAudio: () => void;
    onSelectIncident: (incidentId: string) => void;
    onDispatchUnit: (unitType: UnitType) => void;
    onAutoDispatchAll: () => void;
}

export class DispatchHUD {
    private timerEl = document.getElementById('hud-timer');
    private cashEl = document.getElementById('hud-cash');
    private scoreEl = document.getElementById('hud-score');
    private repEl = document.getElementById('hud-rep');
    private badgeEl = document.getElementById('dispatcher-badge');
    private audioBtn = document.getElementById('btn-toggle-audio');

    private incomingBanner = document.getElementById('incoming-call-banner');
    private incomingLabel = document.getElementById('incoming-call-label');
    private incidentCountEl = document.getElementById('incident-count');
    private incidentsListEl = document.getElementById('incidents-list');

    private fleetPoliceEl = document.getElementById('fleet-police');
    private fleetFireEl = document.getElementById('fleet-fire');
    private fleetEmsEl = document.getElementById('fleet-ems');
    private selectedSummaryEl = document.getElementById('selected-incident-summary');

    private btnSendPolice = document.getElementById('btn-send-police') as HTMLButtonElement | null;
    private btnSendFire = document.getElementById('btn-send-fire') as HTMLButtonElement | null;
    private btnSendEms = document.getElementById('btn-send-ems') as HTMLButtonElement | null;
    private btnSendAll = document.getElementById('btn-send-all') as HTMLButtonElement | null;

    private toastRegion = document.getElementById('toast-region');
    private liveAnnouncer = document.getElementById('dispatch-live-announcer');

    private lastRenderedHash = '';

    constructor(
        private getState: () => DispatchGameState,
        private hasOpenModal: () => boolean,
        private cb: HudCallbacks
    ) {
        this.bindListeners();
    }

    public render(force = false): void {
        const state = this.getState();

        // Update lightweight top stats
        if (this.timerEl) {
            const totalSec = Math.ceil(state.shiftTimeRemainingSec);
            const mins = Math.floor(totalSec / 60);
            const secs = totalSec % 60;
            this.timerEl.textContent = `⏱️ ${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
        }
        if (this.cashEl) this.cashEl.textContent = `💵 $${state.cash.toLocaleString()}`;
        if (this.scoreEl) this.scoreEl.textContent = `🏆 ${state.score.toLocaleString()}`;
        if (this.repEl) this.repEl.textContent = `⭐ ${state.reputation}%`;

        if (this.badgeEl) {
            const crown = state.dispatcher.isOwner ? '👑 ' : '';
            this.badgeEl.textContent = `${crown}${state.dispatcher.name}`;
        }

        if (this.audioBtn) {
            this.audioBtn.setAttribute('aria-pressed', state.muted ? 'true' : 'false');
            this.audioBtn.textContent = state.muted ? '🔇 Sound: OFF' : '🔊 Sound: ON';
        }

        // Incoming 911 banner
        if (this.incomingBanner) {
            if (state.activeCall) {
                this.incomingBanner.classList.add('is-ringing');
                if (this.incomingLabel) {
                    const sec = Math.ceil(state.activeCall.ringSecRemaining);
                    this.incomingLabel.textContent = state.activeCall.answered
                        ? `📞 Active Call: ${state.activeCall.scenario.callerName}`
                        : `📞 INCOMING 911 CALL (${sec}s)`;
                }
            } else {
                this.incomingBanner.classList.remove('is-ringing');
            }
        }

        // Fleet counters
        this.updateFleetCounter(this.fleetPoliceEl, state, 'police');
        this.updateFleetCounter(this.fleetFireEl, state, 'fire');
        this.updateFleetCounter(this.fleetEmsEl, state, 'ambulance');

        // Dispatch buttons availability
        const selected = state.incidents.find((i) => i.id === state.selectedIncidentId) || null;
        if (this.selectedSummaryEl) {
            if (selected) {
                const rem = getRemainingNeedsForIncident(state, selected);
                const neededTags: string[] = [];
                if (rem.police > 0) neededTags.push(`🚓×${rem.police}`);
                if (rem.fire > 0) neededTags.push(`🚒×${rem.fire}`);
                if (rem.ambulance > 0) neededTags.push(`🚑×${rem.ambulance}`);
                this.selectedSummaryEl.textContent =
                    neededTags.length > 0
                        ? `${selected.districtName} · Still needs: ${neededTags.join(' ')}`
                        : `${selected.districtName} · All requested units assigned`;
            } else {
                this.selectedSummaryEl.textContent = 'Select an emergency to dispatch units';
            }
        }

        const idlePolice = getIdleUnitsByType(state, 'police').length;
        const idleFire = getIdleUnitsByType(state, 'fire').length;
        const idleEms = getIdleUnitsByType(state, 'ambulance').length;
        if (this.btnSendPolice) this.btnSendPolice.disabled = !selected || idlePolice === 0;
        if (this.btnSendFire) this.btnSendFire.disabled = !selected || idleFire === 0;
        if (this.btnSendEms) this.btnSendEms.disabled = !selected || idleEms === 0;
        if (this.btnSendAll) {
            const rem = selected ? getRemainingNeedsForIncident(state, selected) : null;
            const hasRemaining = rem ? rem.police + rem.fire + rem.ambulance > 0 : false;
            this.btnSendAll.disabled = !selected || !hasRemaining || (idlePolice + idleFire + idleEms === 0);
        }

        // Render incidents list only when meaningful values changed to keep DOM fast & keyboard focus stable
        const signature = state.incidents
            .map(
                (i) =>
                    `${i.id}:${i.status}:${Math.round(i.progress)}:${Math.ceil(i.timeRemainingSec)}:${i.assignedUnitIds.length}:${i.id === state.selectedIncidentId}`
            )
            .join('|');
        if (force || signature !== this.lastRenderedHash) {
            this.lastRenderedHash = signature;
            this.renderIncidentsList(state);
        }
    }

    /**
     * Announces dispatch updates politely and shows a dismissible toast only when no modal dialog is open.
     */
    public notify(message: string): void {
        if (this.liveAnnouncer) {
            this.liveAnnouncer.textContent = message;
        }
        if (!this.toastRegion || this.hasOpenModal()) return;

        // Keep toast stack lean (max 2 visible banners)
        while (this.toastRegion.children.length >= 2) {
            this.toastRegion.firstElementChild?.remove();
        }

        const toast = document.createElement('div');
        toast.id = `dispatch-toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        toast.className = 'dispatch-toast';
        const supportsPopover = Object.prototype.hasOwnProperty.call(HTMLElement.prototype, 'popover');
        if (supportsPopover) {
            toast.setAttribute('popover', 'manual');
        }

        const textSpan = document.createElement('span');
        textSpan.textContent = message;

        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'hud-btn';
        closeBtn.style.padding = '4px 8px';
        closeBtn.style.fontSize = '0.75rem';
        closeBtn.textContent = 'Close';
        if (supportsPopover) {
            closeBtn.setAttribute('popovertarget', toast.id);
            closeBtn.setAttribute('popovertargetaction', 'hide');
        }

        const dismiss = () => {
            try {
                if (supportsPopover && toast.matches(':popover-open')) {
                    (toast as any).hidePopover?.();
                }
            } catch {
                // Ignore if already hidden.
            }
            toast.classList.remove('is-open');
            toast.remove();
        };

        closeBtn.addEventListener('click', dismiss);
        toast.append(textSpan, closeBtn);
        this.toastRegion.appendChild(toast);

        if (supportsPopover) {
            try {
                (toast as any).showPopover?.();
            } catch {
                toast.classList.add('is-open');
            }
        } else {
            toast.classList.add('is-open');
        }

        window.setTimeout(() => {
            if (!toast.contains(document.activeElement)) {
                dismiss();
            }
        }, 4200);
    }

    private updateFleetCounter(el: HTMLElement | null, state: DispatchGameState, type: UnitType): void {
        if (!el) return;
        const meta = UNIT_META[type];
        const total = state.units.filter((u) => u.type === type).length;
        const avail = getIdleUnitsByType(state, type).length;
        el.textContent = `${meta.icon} ${meta.label}: ${avail}/${total}`;
    }

    private renderIncidentsList(state: DispatchGameState): void {
        if (this.incidentCountEl) {
            this.incidentCountEl.textContent = String(state.incidents.length);
        }
        if (!this.incidentsListEl) return;

        if (state.incidents.length === 0) {
            this.incidentsListEl.innerHTML =
                '<p style="margin:0;color:#94a3b8;font-size:0.84rem;">City calm — answer incoming 911 calls as they arrive.</p>';
            return;
        }

        this.incidentsListEl.innerHTML = '';
        for (const inc of state.incidents) {
            this.incidentsListEl.appendChild(this.buildIncidentCard(state, inc));
        }
    }

    private buildIncidentCard(state: DispatchGameState, inc: ActiveIncident): HTMLButtonElement {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'incident-item';
        btn.setAttribute('aria-pressed', inc.id === state.selectedIncidentId ? 'true' : 'false');

        const sevClass = inc.severity === 'critical' ? 'sev-critical' : inc.severity === 'medium' ? 'sev-medium' : 'sev-low';
        const secLeft = Math.ceil(inc.timeRemainingSec);
        const rem = getRemainingNeedsForIncident(state, inc);
        const needChips: string[] = [];
        if (inc.requiredUnits.police > 0) needChips.push(`🚓${inc.requiredUnits.police - rem.police}/${inc.requiredUnits.police}`);
        if (inc.requiredUnits.fire > 0) needChips.push(`🚒${inc.requiredUnits.fire - rem.fire}/${inc.requiredUnits.fire}`);
        if (inc.requiredUnits.ambulance > 0) needChips.push(`🚑${inc.requiredUnits.ambulance - rem.ambulance}/${inc.requiredUnits.ambulance}`);

        btn.innerHTML = `
            <div class="incident-item-top">
                <span>${inc.title}</span>
                <span class="severity-tag ${sevClass}">${inc.severity}</span>
            </div>
            <div style="display:flex;justify-content:space-between;font-size:0.78rem;color:#94a3b8;">
                <span>📍 ${inc.districtName}</span>
                <span style="color:${secLeft <= 12 ? '#f87171' : '#fde047'};font-weight:800;">⏳ ${secLeft}s</span>
            </div>
            <div style="display:flex;justify-content:space-between;font-size:0.78rem;color:#cbd5e1;">
                <span>${needChips.join(' · ')}</span>
                <span>${inc.status === 'in_progress' ? `${Math.round(inc.progress)}%` : 'Awaiting Unit'}</span>
            </div>
            <div class="progress-track">
                <div class="progress-fill" style="width:${Math.round(inc.progress)}%;"></div>
            </div>
        `;

        btn.addEventListener('click', () => this.cb.onSelectIncident(inc.id));
        return btn;
    }

    private bindListeners(): void {
        document.getElementById('btn-answer-call')?.addEventListener('click', () => this.cb.onAnswerCall());
        document.getElementById('btn-open-shop')?.addEventListener('click', () => this.cb.onOpenShop());
        this.audioBtn?.addEventListener('click', () => this.cb.onToggleAudio());

        this.btnSendPolice?.addEventListener('click', () => this.cb.onDispatchUnit('police'));
        this.btnSendFire?.addEventListener('click', () => this.cb.onDispatchUnit('fire'));
        this.btnSendEms?.addEventListener('click', () => this.cb.onDispatchUnit('ambulance'));
        this.btnSendAll?.addEventListener('click', () => this.cb.onAutoDispatchAll());

        window.addEventListener('keydown', (e) => {
            if (this.hasOpenModal()) return;
            if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
            if (e.key === '1') this.cb.onDispatchUnit('police');
            if (e.key === '2') this.cb.onDispatchUnit('fire');
            if (e.key === '3') this.cb.onDispatchUnit('ambulance');
        });
    }
}
