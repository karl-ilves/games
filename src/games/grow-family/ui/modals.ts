import { DATING_PROFILES, SHOP_ITEMS } from '../catalog';
import { BuildingDef, FamilyGameState, PartnerProfile } from '../types';

export class FamilyModals {
    private overlay: HTMLDivElement;

    constructor() {
        this.overlay = document.createElement('div');
        this.overlay.style.cssText = 'position:fixed; inset:0; background:rgba(2,6,23,0.78); backdrop-filter:blur(6px); display:none; align-items:center; justify-content:center; z-index:50; font-family:Inter,system-ui,sans-serif;';
        document.body.appendChild(this.overlay);
    }

    public close(): void {
        this.overlay.style.display = 'none';
        this.overlay.innerHTML = '';
    }

    public openPhoneDatingApp(state: FamilyGameState, onSelectMatch: (p: PartnerProfile) => void): void {
        this.overlay.style.display = 'flex';
        const cards = DATING_PROFILES.map((p) => `
            <div style="background:#1e293b; border:1px solid rgba(255,255,255,0.1); border-radius:14px; padding:12px; margin-bottom:10px;">
                <div style="font-weight:800; font-size:15px; color:#f472b6;">💖 ${p.name}, ${p.age}</div>
                <div style="font-size:12px; color:#cbd5e1; margin:6px 0;">${p.bio}</div>
                <button data-match="${p.id}" style="background:#ec4899; color:#fff; border:none; padding:8px 14px; border-radius:8px; font-weight:800; cursor:pointer; width:100%;">
                    Kutsu kohtingule! 🌹
                </button>
            </div>
        `).join('');

        this.overlay.innerHTML = `
            <div style="background:#0f172a; border:2px solid #ec4899; border-radius:24px; width:340px; max-width:92vw; padding:20px; color:#fff; box-shadow:0 20px 50px rgba(0,0,0,0.7);">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
                    <span style="font-weight:900; font-size:17px;">📱 Dating App</span>
                    <button id="gf-close-modal" style="background:rgba(255,255,255,0.1); color:#fff; border:none; border-radius:8px; padding:4px 10px; cursor:pointer;">✕</button>
                </div>
                ${state.partner ? `<div style="background:rgba(16,185,129,0.15); border:1px solid #10b981; padding:10px; border-radius:10px; font-size:12px; margin-bottom:12px;">Sul on juba kaaslane: <b>${state.partner.name}</b> (${state.relationshipStage})</div>` : ''}
                ${cards}
            </div>
        `;
        this.overlay.querySelector('#gf-close-modal')?.addEventListener('click', () => this.close());
        this.overlay.querySelectorAll('[data-match]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-match');
                const prof = DATING_PROFILES.find((x) => x.id === id);
                if (prof) {
                    onSelectMatch(prof);
                    this.close();
                }
            });
        });
    }

    public openPartnerMenu(
        state: FamilyGameState,
        onAction: (action: 'hug' | 'kiss' | 'date_dinner' | 'become_bf_gf' | 'marry' | 'intimate') => void
    ): void {
        if (!state.partner) return;
        this.overlay.style.display = 'flex';
        const p = state.partner;
        const btnStyle = 'width:100%; padding:10px 14px; border-radius:10px; border:none; font-weight:800; font-size:13px; cursor:pointer; margin-bottom:8px; color:#fff;';

        this.overlay.innerHTML = `
            <div style="background:#0f172a; border:2px solid #db2777; border-radius:20px; width:360px; max-width:92vw; padding:20px; color:#fff;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                    <span style="font-weight:900; font-size:17px;">❤️ ${p.name} (${p.affection}% lähedus)</span>
                    <button id="gf-close-modal" style="background:rgba(255,255,255,0.1); color:#fff; border:none; border-radius:8px; padding:4px 10px; cursor:pointer;">✕</button>
                </div>
                <div style="font-size:12px; color:#94a3b8; margin-bottom:14px;">Suhte staatus: <b>${state.relationshipStage.toUpperCase()}</b></div>
                <button data-act="hug" style="${btnStyle} background:#2563eb;">🤗 Kallista (+10% lähedus)</button>
                <button data-act="kiss" style="${btnStyle} background:#db2777;">💋 Suudle / Tee musi (+15% lähedus)</button>
                ${state.relationshipStage === 'dating' ? `<button data-act="become_bf_gf" style="${btnStyle} background:#9333ea;">💕 Hakka BF & GF (vaja 50%)</button>` : ''}
                ${state.relationshipStage === 'bf_gf' ? `<button data-act="marry" style="${btnStyle} background:#eab308; color:#0f172a;">💍 Abiellu — Mees & Naine (150€, vaja 80%)</button>` : ''}
                ${state.relationshipStage === 'married' ? `<button data-act="intimate" style="${btnStyle} background:#e11d48;">🛏️ Intiimsus / Tee lapsi (mõlema nõusolekul, vaja 85%)</button>` : ''}
            </div>
        `;
        this.overlay.querySelector('#gf-close-modal')?.addEventListener('click', () => this.close());
        this.overlay.querySelectorAll('[data-act]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const act = btn.getAttribute('data-act') as any;
                onAction(act);
                this.close();
            });
        });
    }

    public openBuildingModal(
        building: BuildingDef,
        state: FamilyGameState,
        handlers: {
            onBuy: (itemId: string) => void;
            onWork: () => void;
            onSleep: () => void;
            onDinnerDate: () => void;
        }
    ): void {
        this.overlay.style.display = 'flex';
        let bodyHtml = '';

        if (building.type === 'restaurant') {
            bodyHtml = `
                <p style="font-size:13px; color:#cbd5e1;">Tere tulemast restorani <b>"Bella"</b>! Siin saad käia kaaslasega romantilisel kohtingul.</p>
                <button id="gf-dinner-btn" style="width:100%; padding:12px; border-radius:10px; border:none; background:#e11d48; color:#fff; font-weight:800; cursor:pointer;">
                    🍽️ Romantiline õhtusöök kahele (40€ · +25% lähedus)
                </button>
            `;
        } else if (building.type === 'grocery' || building.type === 'furniture') {
            const items = SHOP_ITEMS.filter((i) =>
                building.type === 'grocery' ? i.category === 'food' : i.category !== 'food'
            );
            bodyHtml = items.map((i) => `
                <div style="background:#1e293b; padding:10px; border-radius:10px; margin-bottom:8px; display:flex; justify-content:space-between; align-items:center;">
                    <div>
                        <div style="font-weight:800; font-size:13px;">${i.name}</div>
                        <div style="font-size:11px; color:#94a3b8;">${i.description}</div>
                    </div>
                    <button data-buy="${i.id}" style="background:#10b981; color:#fff; border:none; padding:6px 12px; border-radius:8px; font-weight:800; cursor:pointer;">${i.price}€</button>
                </div>
            `).join('');
        } else if (building.type === 'office') {
            bodyHtml = `
                <p style="font-size:13px; color:#cbd5e1;">Tööta 4 tundi kontoris ja teeni perele raha.</p>
                <button id="gf-work-btn" style="width:100%; padding:12px; border-radius:10px; border:none; background:#2563eb; color:#fff; font-weight:800; cursor:pointer;">
                    💼 Tee töövahetus (+120€)
                </button>
            `;
        } else if (building.type === 'home') {
            bodyHtml = `
                <p style="font-size:13px; color:#cbd5e1;">Sinu kodu. Puhka, et taastada energia ja alustada uut päeva (lapsed kasvavad!).</p>
                <button id="gf-sleep-btn" style="width:100%; padding:12px; border-radius:10px; border:none; background:#7c3aed; color:#fff; font-weight:800; cursor:pointer;">
                    😴 Maga hommikuni (energia 100%, +1 päev)
                </button>
            `;
        } else {
            bodyHtml = `<p style="font-size:13px; color:#cbd5e1;">Oled kohas: <b>${building.name}</b>. Perele turvaline ja tore koht!</p>`;
        }

        this.overlay.innerHTML = `
            <div style="background:#0f172a; border:2px solid #38bdf8; border-radius:20px; width:380px; max-width:92vw; padding:20px; color:#fff;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
                    <span style="font-weight:900; font-size:17px;">${building.name}</span>
                    <button id="gf-close-modal" style="background:rgba(255,255,255,0.1); color:#fff; border:none; border-radius:8px; padding:4px 10px; cursor:pointer;">✕</button>
                </div>
                ${bodyHtml}
            </div>
        `;

        this.overlay.querySelector('#gf-close-modal')?.addEventListener('click', () => this.close());
        this.overlay.querySelector('#gf-dinner-btn')?.addEventListener('click', () => { handlers.onDinnerDate(); this.close(); });
        this.overlay.querySelector('#gf-work-btn')?.addEventListener('click', () => { handlers.onWork(); this.close(); });
        this.overlay.querySelector('#gf-sleep-btn')?.addEventListener('click', () => { handlers.onSleep(); this.close(); });
        this.overlay.querySelectorAll('[data-buy]').forEach((btn) => {
            btn.addEventListener('click', () => {
                handlers.onBuy(btn.getAttribute('data-buy')!);
            });
        });
    }
}
