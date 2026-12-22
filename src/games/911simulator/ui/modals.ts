import { DISTRICTS, SHOP_UPGRADES } from '../catalog';
import {
    applyCallDialogueChoice,
    createIncidentFromActiveCall,
    purchaseShopUpgrade,
} from '../state/dispatchState';
import { ActiveIncident, CallChoice, DispatchGameState } from '../types';

export interface ModalsCallbacks {
    onStartShift: () => void;
    onCallLoggedAsIncident: (incident: ActiveIncident) => void;
    onCallResolvedOnPhone: () => void;
    onPurchaseMade: (label: string) => void;
    onStateChanged: () => void;
}

export class DispatchModals {
    private briefingDialog: HTMLDialogElement | null;
    private callDialog: HTMLDialogElement | null;
    private shopDialog: HTMLDialogElement | null;
    private shiftDialog: HTMLDialogElement | null;

    constructor(
        private getState: () => DispatchGameState,
        private cb: ModalsCallbacks
    ) {
        this.briefingDialog = document.getElementById('briefing-dialog') as HTMLDialogElement | null;
        this.callDialog = document.getElementById('call-dialog') as HTMLDialogElement | null;
        this.shopDialog = document.getElementById('shop-dialog') as HTMLDialogElement | null;
        this.shiftDialog = document.getElementById('shift-dialog') as HTMLDialogElement | null;

        this.setupLightDismissFallbacks();
        this.bindControls();
    }

    public hasAnyModalOpen(): boolean {
        return Boolean(document.querySelector('dialog[open]'));
    }

    public showBriefing(): void {
        const state = this.getState();
        const ownerPerk = document.getElementById('owner-briefing-perk');
        if (ownerPerk) {
            if (state.dispatcher.isOwner) {
                ownerPerk.removeAttribute('hidden');
            } else {
                ownerPerk.setAttribute('hidden', '');
            }
        }
        if (this.briefingDialog && !this.briefingDialog.open) {
            this.briefingDialog.showModal();
        }
    }

    public openCallDialog(): void {
        const state = this.getState();
        if (!state.activeCall || !this.callDialog) return;
        state.activeCall.answered = true;
        this.renderCallDialog();
        if (!this.callDialog.open) {
            this.callDialog.showModal();
        }
    }

    public openShopDialog(): void {
        if (!this.shopDialog) return;
        this.renderShopDialog();
        if (!this.shopDialog.open) {
            this.shopDialog.showModal();
        }
    }

    public showShiftSummary(): void {
        if (!this.shiftDialog) return;
        const s = this.getState();
        const body = document.getElementById('shift-summary-body');
        if (body) {
            body.innerHTML = `
                <p><strong>Shift Score:</strong> ${s.score.toLocaleString()} (Best: ${s.highScore.toLocaleString()})</p>
                <p><strong>Emergencies Resolved:</strong> ${s.resolvedCount} &middot; <strong>Missed:</strong> ${s.failedCount}</p>
                <p><strong>City Reputation:</strong> ${s.reputation}% &middot; <strong>Budget Remaining:</strong> $${s.cash.toLocaleString()}</p>
                ${s.pbxEarnedThisShift > 0 ? `<p style="color:#00f2fe;font-weight:800;">💎 PlayBux Milestone Bonus Earned: +${s.pbxEarnedThisShift} PBX</p>` : ''}
            `;
        }
        if (!this.shiftDialog.open) {
            this.shiftDialog.showModal();
        }
    }

    private renderCallDialog(): void {
        const state = this.getState();
        const call = state.activeCall;
        if (!call) return;

        const titleEl = document.getElementById('call-dialog-title');
        const metaEl = document.getElementById('call-caller-meta');
        const transcriptEl = document.getElementById('call-transcript');
        const intelEl = document.getElementById('call-intel-bar');
        const choicesEl = document.getElementById('call-choices');

        if (titleEl) titleEl.textContent = `📞 911 Line — ${call.scenario.callerName}`;
        if (metaEl) {
            metaEl.textContent = `Category: ${call.scenario.category} · Caller Calmness: ${call.calmLevel}%`;
        }

        if (transcriptEl) {
            transcriptEl.innerHTML = '';
            for (const entry of call.transcript) {
                const bubble = document.createElement('div');
                bubble.className = `msg-bubble ${entry.speaker === 'caller' ? 'msg-caller' : 'msg-dispatch'}`;
                bubble.textContent = `${entry.speaker === 'caller' ? 'Caller' : 'You'}: ${entry.text}`;
                transcriptEl.appendChild(bubble);
            }
            transcriptEl.scrollTop = transcriptEl.scrollHeight;
        }

        if (intelEl) {
            const district = DISTRICTS.find((d) => d.id === call.scenario.districtId);
            const locText = call.revealedDistrict ? `📍 ${district?.name || 'Verified'}` : '📍 Location: Unconfirmed';
            const req = call.scenario.requiredUnits;
            const reqParts: string[] = [];
            if (req.police > 0) reqParts.push(`🚓 ${req.police}`);
            if (req.fire > 0) reqParts.push(`🚒 ${req.fire}`);
            if (req.ambulance > 0) reqParts.push(`🚑 ${req.ambulance}`);
            const needText = call.revealedNeeds
                ? `🚨 Needs: ${reqParts.length > 0 ? reqParts.join(' · ') : 'No units required'}`
                : '🚨 Units Needed: Ask caller or inspect situation';

            intelEl.innerHTML = `<span style="color:#38bdf8;">${locText}</span><span style="color:#fbbf24;">${needText}</span>`;
        }

        if (choicesEl) {
            choicesEl.innerHTML = '';
            call.scenario.options.forEach((opt: CallChoice) => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'choice-btn';
                const used = call.usedOptionIds.includes(opt.id);
                btn.disabled = used;
                btn.textContent = used ? `✓ ${opt.label}` : opt.label;
                btn.addEventListener('click', () => {
                    const resolvedOnPhone = applyCallDialogueChoice(state, opt);
                    if (resolvedOnPhone) {
                        this.callDialog?.close('resolved');
                        this.cb.onCallResolvedOnPhone();
                    } else {
                        this.renderCallDialog();
                    }
                    this.cb.onStateChanged();
                });
                choicesEl.appendChild(btn);
            });
        }
    }

    private renderShopDialog(): void {
        const state = this.getState();
        const cashLabel = document.getElementById('shop-cash-label');
        const container = document.getElementById('shop-items-container');
        if (cashLabel) {
            cashLabel.textContent = `Available Budget: $${state.cash.toLocaleString()}`;
        }
        if (!container) return;

        container.innerHTML = '';
        for (const item of SHOP_UPGRADES) {
            const alreadyOwned = !item.repeatable && state.ownedUpgrades.includes(item.id);
            const card = document.createElement('div');
            card.className = 'shop-card';

            const info = document.createElement('div');
            info.style.flex = '1 1 260px';
            const title = document.createElement('div');
            title.style.fontWeight = '800';
            title.textContent = item.title;
            const desc = document.createElement('div');
            desc.style.fontSize = '0.82rem';
            desc.style.color = '#94a3b8';
            desc.textContent = item.description;
            info.append(title, desc);

            const buyBtn = document.createElement('button');
            buyBtn.type = 'button';
            buyBtn.className = alreadyOwned ? 'hud-btn' : 'hud-btn primary';
            buyBtn.disabled = alreadyOwned || state.cash < item.cost;
            buyBtn.textContent = alreadyOwned ? '✓ Owned' : `Buy $${item.cost}`;
            buyBtn.addEventListener('click', () => {
                const res = purchaseShopUpgrade(state, item.id);
                if (res.ok) {
                    this.cb.onPurchaseMade(item.title);
                    this.renderShopDialog();
                    this.cb.onStateChanged();
                }
            });

            card.append(info, buyBtn);
            container.appendChild(card);
        }
    }

    private bindControls(): void {
        for (const dlg of [this.briefingDialog, this.callDialog, this.shopDialog, this.shiftDialog]) {
            dlg?.addEventListener('close', () => {
                // Reset stale returnValue after inspecting or closing per native dialog best practice.
                dlg.returnValue = '';
                this.cb.onStateChanged();
            });
        }

        document.getElementById('btn-start-shift')?.addEventListener('click', () => {
            this.briefingDialog?.close('start');
            this.cb.onStartShift();
        });

        document.getElementById('btn-next-shift')?.addEventListener('click', () => {
            this.shiftDialog?.close('next');
            this.cb.onStartShift();
        });

        document.getElementById('btn-call-minimize')?.addEventListener('click', () => {
            this.callDialog?.close('minimize');
        });

        document.getElementById('btn-log-incident')?.addEventListener('click', () => {
            const state = this.getState();
            const incident = createIncidentFromActiveCall(state);
            this.callDialog?.close('logged');
            if (incident) {
                this.cb.onCallLoggedAsIncident(incident);
            }
            this.cb.onStateChanged();
        });
    }

    private setupLightDismissFallbacks(): void {
        if ('closedBy' in HTMLDialogElement.prototype) return;

        const isOutside = (e: PointerEvent, dialog: HTMLDialogElement): boolean => {
            const r = dialog.getBoundingClientRect();
            return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
        };

        for (const dialog of document.querySelectorAll<HTMLDialogElement>('dialog[closedby="any"]')) {
            let pressedOutside = false;
            dialog.addEventListener('pointerdown', (e) => {
                pressedOutside = isOutside(e, dialog);
            });
            dialog.addEventListener('pointerup', (e) => {
                if (pressedOutside && isOutside(e, dialog)) {
                    dialog.close();
                }
            });
        }
    }
}
