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

    public openPhoneHome(
        state: FamilyGameState,
        handlers: {
            onSelectMatch: (p: PartnerProfile) => void;
            onBuyCar: (name: string, price: number) => void;
        }
    ): void {
        this.overlay.style.display = 'flex';
        const appBtn = 'padding:14px 10px; border-radius:14px; border:1px solid rgba(255,255,255,0.12); background:#1e293b; color:#fff; font-weight:800; font-size:13px; cursor:pointer; display:flex; flex-direction:column; align-items:center; gap:6px;';
        this.overlay.innerHTML = `
            <div style="background:#0f172a; border:2px solid #38bdf8; border-radius:26px; width:340px; max-width:92vw; padding:20px; color:#fff; box-shadow:0 20px 50px rgba(0,0,0,0.7);">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
                    <span style="font-weight:900; font-size:17px;">📱 Nutitelefon</span>
                    <button id="gf-close-modal" style="background:rgba(255,255,255,0.1); color:#fff; border:none; border-radius:8px; padding:4px 10px; cursor:pointer;">✕</button>
                </div>
                <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
                    <button id="app-dating" style="${appBtn}"><span style="font-size:24px;">💖</span>Dating App</button>
                    <button id="app-cars" style="${appBtn}"><span style="font-size:24px;">🚗</span>Autod</button>
                    <button id="app-map" style="${appBtn}"><span style="font-size:24px;">🗺️</span>Kaart</button>
                    <button id="app-bank" style="${appBtn}"><span style="font-size:24px;">🏦</span>Pank</button>
                </div>
            </div>
        `;
        this.overlay.querySelector('#gf-close-modal')?.addEventListener('click', () => this.close());
        this.overlay.querySelector('#app-dating')?.addEventListener('click', () => this.openPhoneDatingApp(state, handlers.onSelectMatch));
        this.overlay.querySelector('#app-cars')?.addEventListener('click', () => this.openPhoneCarsApp(state, handlers.onBuyCar));
        this.overlay.querySelector('#app-map')?.addEventListener('click', () => this.openPhoneMapApp());
        this.overlay.querySelector('#app-bank')?.addEventListener('click', () => this.openPhoneBankApp(state));
    }

    public openPhoneCarsApp(state: FamilyGameState, onBuyCar: (name: string, price: number) => void): void {
        const cars = [
            { name: 'Linna Sedaan', price: 400 },
            { name: 'Pere Maastur (SUV)', price: 700 },
            { name: 'Sportauto', price: 950 },
        ];
        this.overlay.innerHTML = `
            <div style="background:#0f172a; border:2px solid #38bdf8; border-radius:26px; width:340px; max-width:92vw; padding:20px; color:#fff;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
                    <span style="font-weight:900; font-size:17px;">🚗 Autopood</span>
                    <button id="gf-close-modal" style="background:rgba(255,255,255,0.1); color:#fff; border:none; border-radius:8px; padding:4px 10px; cursor:pointer;">✕</button>
                </div>
                ${state.ownedCar ? `<div style="background:rgba(16,185,129,0.15); padding:8px; border-radius:8px; font-size:12px; margin-bottom:10px;">Sinu auto: <b>${state.ownedCar}</b> (vajuta C, et sõita)</div>` : ''}
                ${cars.map(c => `
                    <div style="background:#1e293b; padding:10px; border-radius:10px; margin-bottom:8px; display:flex; justify-content:space-between; align-items:center;">
                        <span style="font-weight:800; font-size:13px;">${c.name}</span>
                        <button data-car="${c.name}" data-price="${c.price}" style="background:#10b981; color:#fff; border:none; padding:6px 12px; border-radius:8px; font-weight:800; cursor:pointer;">${c.price}€</button>
                    </div>
                `).join('')}
            </div>
        `;
        this.overlay.querySelector('#gf-close-modal')?.addEventListener('click', () => this.close());
        this.overlay.querySelectorAll('[data-car]').forEach(btn => {
            btn.addEventListener('click', () => {
                onBuyCar(btn.getAttribute('data-car')!, Number(btn.getAttribute('data-price')));
                this.close();
            });
        });
    }

    public openPhoneMapApp(): void {
        this.overlay.innerHTML = `
            <div style="background:#0f172a; border:2px solid #38bdf8; border-radius:26px; width:340px; max-width:92vw; padding:20px; color:#fff;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
                    <span style="font-weight:900; font-size:17px;">🗺️ Linnakaart</span>
                    <button id="gf-close-modal" style="background:rgba(255,255,255,0.1); color:#fff; border:none; border-radius:8px; padding:4px 10px; cursor:pointer;">✕</button>
                </div>
                <div style="font-size:12px; color:#cbd5e1; line-height:1.7;">
                    🏠 Kodu: (-35, -35)<br/>
                    🍽️ Restoran "Bella": (35, -35)<br/>
                    🛒 Toidupood: (-35, 35)<br/>
                    🛋️ Mööblipood: (35, 35)<br/>
                    💼 Kontor: (95, -35)<br/>
                    🏥 Haigla: (95, 35)<br/>
                    🏫 Kool: (-95, 35) | 🌳 Park: (-95, -35)
                </div>
            </div>
        `;
        this.overlay.querySelector('#gf-close-modal')?.addEventListener('click', () => this.close());
    }

    public openPhoneBankApp(state: FamilyGameState): void {
        this.overlay.innerHTML = `
            <div style="background:#0f172a; border:2px solid #38bdf8; border-radius:26px; width:340px; max-width:92vw; padding:20px; color:#fff;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
                    <span style="font-weight:900; font-size:17px;">🏦 Pank</span>
                    <button id="gf-close-modal" style="background:rgba(255,255,255,0.1); color:#fff; border:none; border-radius:8px; padding:4px 10px; cursor:pointer;">✕</button>
                </div>
                <div style="font-size:22px; font-weight:900; color:#fbbf24; margin-bottom:8px;">💰 ${state.money}€</div>
                <div style="font-size:12px; color:#94a3b8;">Palk kontoris: +120€ / vahetus.</div>
            </div>
        `;
        this.overlay.querySelector('#gf-close-modal')?.addEventListener('click', () => this.close());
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
        onAction: (action: 'hug' | 'kiss' | 'talk' | 'hold_hands' | 'date_dinner' | 'become_bf_gf' | 'marry' | 'intimate') => void
    ): void {
        if (!state.partner) return;
        this.overlay.style.display = 'flex';
        const p = state.partner;
        const btnStyle = 'width:100%; padding:10px 14px; border-radius:10px; border:none; font-weight:800; font-size:13px; cursor:pointer; margin-bottom:8px; color:#fff;';

        let stageButtons = '';
        if (state.relationshipStage === 'dating') {
            stageButtons = `
                <button data-act="become_bf_gf" style="${btnStyle} background:#9333ea;">💕 Küsi GF-iks (vaja 50% lähedus)</button>
                <button data-act="hug" style="${btnStyle} background:#2563eb;">🤗 Kallista (+10% lähedus)</button>
                <button data-act="talk" style="${btnStyle} background:#0284c7;">💬 Räägi (+8% lähedus)</button>
            `;
        } else if (state.relationshipStage === 'bf_gf') {
            stageButtons = `
                <button data-act="hug" style="${btnStyle} background:#2563eb;">🤗 Kallista (+10% lähedus)</button>
                <button data-act="kiss" style="${btnStyle} background:#db2777;">💋 Tee musi (+15% lähedus)</button>
                <button data-act="marry" style="${btnStyle} background:#eab308; color:#0f172a;">💍 Abiellu (150€, vaja 80% lähedus)</button>
            `;
        } else {
            stageButtons = `
                <button data-act="kiss" style="${btnStyle} background:#db2777;">💋 Suudle (+15% lähedus)</button>
                <button data-act="hug" style="${btnStyle} background:#2563eb;">🤗 Kallista (+10% lähedus)</button>
                <button data-act="hold_hands" style="${btnStyle} background:#10b981;">🤝 Hoia käest kinni (+12% lähedus)</button>
            `;
        }

        this.overlay.innerHTML = `
            <div style="background:#0f172a; border:2px solid #db2777; border-radius:20px; width:360px; max-width:92vw; padding:20px; color:#fff;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                    <span style="font-weight:900; font-size:17px;">❤️ ${p.name} (${p.affection}% lähedus)</span>
                    <button id="gf-close-modal" style="background:rgba(255,255,255,0.1); color:#fff; border:none; border-radius:8px; padding:4px 10px; cursor:pointer;">✕</button>
                </div>
                <div style="font-size:12px; color:#94a3b8; margin-bottom:14px;">Suhte staatus: <b>${state.relationshipStage.toUpperCase()}</b></div>
                ${stageButtons}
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

    public openBedMenu(handlers: { onMakeBaby: () => void; onSleep: () => void; onRest: () => void }): void {
        this.overlay.style.display = 'flex';
        const btnStyle = 'width:100%; padding:11px 14px; border-radius:10px; border:none; font-weight:800; font-size:13px; cursor:pointer; margin-bottom:8px; color:#fff;';
        this.overlay.innerHTML = `
            <div style="background:#0f172a; border:2px solid #8b5cf6; border-radius:20px; width:340px; max-width:92vw; padding:20px; color:#fff;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
                    <span style="font-weight:900; font-size:17px;">🛏️ Voodi</span>
                    <button id="gf-close-modal" style="background:rgba(255,255,255,0.1); color:#fff; border:none; border-radius:8px; padding:4px 10px; cursor:pointer;">✕</button>
                </div>
                <button id="bed-baby" style="${btnStyle} background:#e11d48;">❤️ Loo lapsi (mõlemad voodisse)</button>
                <button id="bed-sleep" style="${btnStyle} background:#7c3aed;">😴 Maga hommikuni (+1 päev)</button>
                <button id="bed-rest" style="${btnStyle} background:#2563eb;">🛋️ Puhka (+35% energia)</button>
            </div>
        `;
        this.overlay.querySelector('#gf-close-modal')?.addEventListener('click', () => this.close());
        this.overlay.querySelector('#bed-baby')?.addEventListener('click', () => { handlers.onMakeBaby(); this.close(); });
        this.overlay.querySelector('#bed-sleep')?.addEventListener('click', () => { handlers.onSleep(); this.close(); });
        this.overlay.querySelector('#bed-rest')?.addEventListener('click', () => { handlers.onRest(); this.close(); });
    }

    public openWaiterMenu(onOrder: (name: string, price: number, hunger: number, affection: number) => void): void {
        this.overlay.style.display = 'flex';
        const dishes = [
            { name: '🍝 Itaalia Pasta', price: 25, hunger: 45, affection: 15 },
            { name: '🥩 Mahlane Steik', price: 45, hunger: 75, affection: 25 },
            { name: '🍕 Käsitöö Pitsa', price: 20, hunger: 40, affection: 12 },
            { name: '🍰 Magustoit & Jook', price: 18, hunger: 25, affection: 18 },
        ];
        this.overlay.innerHTML = `
            <div style="background:#0f172a; border:2px solid #e11d48; border-radius:20px; width:360px; max-width:92vw; padding:20px; color:#fff;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
                    <span style="font-weight:900; font-size:17px;">🧑‍🍳 Teener: Mida soovite tellida?</span>
                    <button id="gf-close-modal" style="background:rgba(255,255,255,0.1); color:#fff; border:none; border-radius:8px; padding:4px 10px; cursor:pointer;">✕</button>
                </div>
                ${dishes.map(d => `
                    <div style="background:#1e293b; padding:10px; border-radius:10px; margin-bottom:8px; display:flex; justify-content:space-between; align-items:center;">
                        <div>
                            <div style="font-weight:800; font-size:13px;">${d.name}</div>
                            <div style="font-size:11px; color:#94a3b8;">+${d.hunger}% nälg · +${d.affection}% lähedus</div>
                        </div>
                        <button data-dish="${d.name}" data-price="${d.price}" data-hunger="${d.hunger}" data-aff="${d.affection}" style="background:#e11d48; color:#fff; border:none; padding:6px 12px; border-radius:8px; font-weight:800; cursor:pointer;">${d.price}€</button>
                    </div>
                `).join('')}
            </div>
        `;
        this.overlay.querySelector('#gf-close-modal')?.addEventListener('click', () => this.close());
        this.overlay.querySelectorAll('[data-dish]').forEach(btn => {
            btn.addEventListener('click', () => {
                onOrder(
                    btn.getAttribute('data-dish')!,
                    Number(btn.getAttribute('data-price')),
                    Number(btn.getAttribute('data-hunger')),
                    Number(btn.getAttribute('data-aff'))
                );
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
            onEnterInterior: (type: 'home' | 'restaurant') => void;
            onGiveBirth: () => void;
        }
    ): void {
        this.overlay.style.display = 'flex';
        let bodyHtml = '';

        if (building.type === 'restaurant') {
            bodyHtml = `
                <p style="font-size:13px; color:#cbd5e1;">Tere tulemast restorani <b>"Bella"</b>! Siin saad käia kaaslasega romantilisel kohtingul.</p>
                <button id="gf-enter-btn" style="width:100%; padding:10px; border-radius:10px; border:none; background:#3b82f6; color:#fff; font-weight:800; cursor:pointer; margin-bottom:8px;">
                    🚪 Astu restorani sisse (3D)
                </button>
                <button id="gf-dinner-btn" style="width:100%; padding:12px; border-radius:10px; border:none; background:#e11d48; color:#fff; font-weight:800; cursor:pointer;">
                    🍽️ Romantiline õhtusöök kahele (40€ · +25% lähedus)
                </button>
            `;
        } else if (building.type === 'hospital') {
            bodyHtml = `
                <p style="font-size:13px; color:#cbd5e1;">Tere tulemast Haiglasse!</p>
                ${state.isPregnant
                    ? `<button id="gf-birth-btn" style="width:100%; padding:12px; border-radius:10px; border:none; background:#10b981; color:#fff; font-weight:800; cursor:pointer;">👶 Sünnita laps kohe!</button>`
                    : `<p style="font-size:12px; color:#94a3b8;">Hetkel pole keegi rase.</p>`}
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
                <button id="gf-enter-btn" style="width:100%; padding:10px; border-radius:10px; border:none; background:#3b82f6; color:#fff; font-weight:800; cursor:pointer; margin-bottom:8px;">
                    🚪 Astu koju sisse (3D)
                </button>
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
        this.overlay.querySelector('#gf-enter-btn')?.addEventListener('click', () => { handlers.onEnterInterior(building.type as 'home' | 'restaurant'); this.close(); });
        this.overlay.querySelector('#gf-birth-btn')?.addEventListener('click', () => { handlers.onGiveBirth(); this.close(); });
        this.overlay.querySelectorAll('[data-buy]').forEach((btn) => {
            btn.addEventListener('click', () => {
                handlers.onBuy(btn.getAttribute('data-buy')!);
            });
        });
    }
}
