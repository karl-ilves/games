import { CRATE_CATALOG, WEAPON_CATALOG } from '../catalog';
import { CrateDef, GameState } from '../types';

export class WeaponsCrateModal {
    private overlay: HTMLDivElement;
    private cratesRow: HTMLDivElement;
    private weaponsGrid: HTMLDivElement;
    private spinnerBox: HTMLDivElement;
    private spinnerStrip: HTMLDivElement;
    private resultLabel: HTMLDivElement;
    private isSpinning = false;

    constructor(
        private state: GameState,
        private onWeaponUnlockedOrSelected: () => void,
    ) {
        this.overlay = document.createElement('div');
        this.overlay.style.cssText = 'display:none;position:fixed;inset:0;background:rgba(2,6,23,0.86);backdrop-filter:blur(6px);z-index:40;align-items:center;justify-content:center;padding:16px;font-family:system-ui,sans-serif;color:#f8fafc;';

        const card = document.createElement('div');
        card.style.cssText = 'width:100%;max-width:680px;max-height:90vh;overflow-y:auto;background:#0f172a;border:1px solid rgba(56,189,248,0.4);border-radius:16px;padding:18px;box-shadow:0 20px 50px rgba(0,0,0,0.6);';

        const header = document.createElement('div');
        header.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;';
        header.innerHTML = '<h2 style="margin:0;font-size:20px;color:#facc15;">🔫 RELVAD & CRATED</h2>';
        const closeBtn = document.createElement('button');
        closeBtn.textContent = '✕';
        closeBtn.style.cssText = 'background:#1e293b;border:1px solid #334155;color:#f8fafc;width:34px;height:34px;border-radius:8px;cursor:pointer;font-weight:800;';
        closeBtn.addEventListener('click', () => this.close());
        header.appendChild(closeBtn);

        // Üleval: Crated
        const crateTitle = document.createElement('div');
        crateTitle.textContent = 'CRATED (Ava uusi relvi)';
        crateTitle.style.cssText = 'font-size:12px;font-weight:800;color:#38bdf8;margin-bottom:8px;letter-spacing:0.6px;';

        this.cratesRow = document.createElement('div');
        this.cratesRow.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-bottom:14px;';

        // Ees jooksva relva ruleti ala
        this.spinnerBox = document.createElement('div');
        this.spinnerBox.style.cssText = 'display:none;position:relative;overflow:hidden;height:86px;background:#020617;border:2px solid #facc15;border-radius:12px;margin-bottom:14px;';
        const centerLine = document.createElement('div');
        centerLine.style.cssText = 'position:absolute;left:50%;top:0;bottom:0;width:3px;background:#ef4444;z-index:5;transform:translateX(-50%);';
        this.spinnerStrip = document.createElement('div');
        this.spinnerStrip.style.cssText = 'display:flex;align-items:center;height:100%;gap:8px;will-change:transform;';
        this.spinnerBox.append(centerLine, this.spinnerStrip);

        this.resultLabel = document.createElement('div');
        this.resultLabel.style.cssText = 'display:none;text-align:center;font-size:14px;font-weight:800;color:#4ade80;margin-bottom:12px;';

        // Relvade ruudustik
        const weaponsTitle = document.createElement('div');
        weaponsTitle.textContent = 'KÕIK RELVAD';
        weaponsTitle.style.cssText = 'font-size:12px;font-weight:800;color:#94a3b8;margin-bottom:8px;letter-spacing:0.6px;';

        this.weaponsGrid = document.createElement('div');
        this.weaponsGrid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(145px,1fr));gap:10px;';

        card.append(header, crateTitle, this.cratesRow, this.spinnerBox, this.resultLabel, weaponsTitle, this.weaponsGrid);
        this.overlay.appendChild(card);
        document.body.appendChild(this.overlay);

        this.renderCrates();
        this.renderWeapons();
    }

    public open(): void {
        this.renderWeapons();
        this.overlay.style.display = 'flex';
    }

    public close(): void {
        if (this.isSpinning) return;
        this.overlay.style.display = 'none';
    }

    private renderCrates(): void {
        this.cratesRow.innerHTML = '';
        for (const crate of CRATE_CATALOG) {
            const btn = document.createElement('button');
            btn.style.cssText = `background:linear-gradient(135deg,#1e293b,#0f172a);border:1.5px solid ${crate.color};border-radius:12px;padding:12px;color:#f8fafc;cursor:pointer;text-align:left;`;
            btn.innerHTML = `
                <div style="font-weight:800;font-size:14px;color:${crate.color};">${crate.name}</div>
                <div style="font-size:11px;color:#94a3b8;margin-top:4px;">Ava ja keeruta relvi!</div>
            `;
            btn.addEventListener('click', () => this.openCrate(crate));
            this.cratesRow.appendChild(btn);
        }
    }

    private openCrate(crate: CrateDef): void {
        if (this.isSpinning) return;
        this.isSpinning = true;
        this.resultLabel.style.display = 'none';
        this.spinnerBox.style.display = 'block';
        this.spinnerStrip.style.transition = 'none';
        this.spinnerStrip.style.transform = 'translateX(0px)';

        const wonId = crate.weaponIds[Math.floor(Math.random() * crate.weaponIds.length)];
        const wonWeapon = WEAPON_CATALOG.find((w) => w.id === wonId) ?? WEAPON_CATALOG[0];

        const totalSlots = 36;
        const winSlot = 29;
        this.spinnerStrip.innerHTML = '';

        for (let i = 0; i < totalSlots; i++) {
            const w = i === winSlot
                ? wonWeapon
                : WEAPON_CATALOG[Math.floor(Math.random() * WEAPON_CATALOG.length)];
            const item = document.createElement('div');
            item.style.cssText = 'min-width:110px;height:66px;background:#1e293b;border:1px solid #475569;border-radius:8px;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:12px;font-weight:700;padding:4px;text-align:center;';
            item.innerHTML = `<span style="font-size:18px;">🔫</span><span>${w.name}</span>`;
            this.spinnerStrip.appendChild(item);
        }

        const slotWidth = 118; // 110px + 8px gap
        const boxWidth = this.spinnerBox.clientWidth || 560;
        const targetOffset = winSlot * slotWidth - boxWidth / 2 + 55;

        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                this.spinnerStrip.style.transition = 'transform 3.4s cubic-bezier(0.12, 0.85, 0.18, 1)';
                this.spinnerStrip.style.transform = `translateX(-${targetOffset}px)`;
            });
        });

        setTimeout(() => {
            this.isSpinning = false;
            if (!this.state.unlockedWeaponIds.includes(wonWeapon.id)) {
                this.state.unlockedWeaponIds.push(wonWeapon.id);
            }
            const idx = WEAPON_CATALOG.findIndex((w) => w.id === wonWeapon.id);
            if (idx >= 0) this.state.selectedStartWeaponIndex = idx;

            this.resultLabel.textContent = `🎉 AVASID RELVA: ${wonWeapon.name}!`;
            this.resultLabel.style.display = 'block';
            this.renderWeapons();
            this.onWeaponUnlockedOrSelected();
        }, 3550);
    }

    private renderWeapons(): void {
        this.weaponsGrid.innerHTML = '';
        WEAPON_CATALOG.forEach((w, idx) => {
            const unlocked = this.state.unlockedWeaponIds.includes(w.id);
            const selected = idx === this.state.selectedStartWeaponIndex;

            const card = document.createElement('button');
            card.style.cssText = `position:relative;padding:12px 10px;border-radius:10px;border:1.5px solid ${selected ? '#facc15' : unlocked ? '#38bdf8' : '#334155'};background:${unlocked ? '#1e293b' : '#0b1120'};color:${unlocked ? '#f8fafc' : '#64748b'};cursor:${unlocked ? 'pointer' : 'not-allowed'};text-align:center;opacity:${unlocked ? '1' : '0.65'};`;
            card.innerHTML = `
                <div style="font-size:22px;margin-bottom:4px;">${unlocked ? '🔫' : '🔒'}</div>
                <div style="font-weight:800;font-size:13px;">${w.name}</div>
                <div style="font-size:11px;color:#94a3b8;margin-top:2px;">${unlocked ? (selected ? 'VALITUD' : `Salv: ${w.magSize}`) : 'Lukus (Ava Crate)'}</div>
            `;
            if (unlocked) {
                card.addEventListener('click', () => {
                    this.state.selectedStartWeaponIndex = idx;
                    this.renderWeapons();
                    this.onWeaponUnlockedOrSelected();
                });
            }
            this.weaponsGrid.appendChild(card);
        });
    }

    public destroy(): void {
        this.overlay.remove();
    }
}
