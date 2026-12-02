import { FamilyGameState } from '../types';
import { CITY_BUILDINGS } from '../catalog';

export interface HudCallbacks {
    onOpenPhone: () => void;
    onInteractBuilding: () => void;
    onInteractPartner: () => void;
    onToggleCamera: () => void;
    onToggleCar: () => void;
    onExitInterior: () => void;
}

export class FamilyHud {
    private root: HTMLDivElement;
    private toastEl: HTMLDivElement;
    private statsEl: HTMLDivElement;
    private promptEl: HTMLDivElement;
    private camBtn: HTMLButtonElement;
    private carBtn: HTMLButtonElement;
    private mapCanvas: HTMLCanvasElement;

    constructor(callbacks: HudCallbacks) {
        this.root = document.createElement('div');
        this.root.style.cssText = 'position:fixed; inset:0; pointer-events:none; font-family:Inter,system-ui,sans-serif; z-index:20;';

        this.statsEl = document.createElement('div');
        this.statsEl.style.cssText = 'position:absolute; top:14px; left:14px; background:rgba(15,23,42,0.88); color:#f8fafc; padding:12px 16px; border-radius:14px; border:1px solid rgba(255,255,255,0.12); min-width:240px; pointer-events:auto; backdrop-filter:blur(8px);';
        this.root.appendChild(this.statsEl);

        const topRight = document.createElement('div');
        topRight.style.cssText = 'position:absolute; top:14px; right:14px; display:flex; gap:8px; pointer-events:auto;';

        this.camBtn = document.createElement('button');
        this.camBtn.textContent = '📷 Vaade (V)';
        this.camBtn.style.cssText = 'background:#1e293b; color:#fff; border:1px solid rgba(255,255,255,0.2); padding:10px 14px; border-radius:12px; font-weight:800; font-size:13px; cursor:pointer;';
        this.camBtn.onclick = callbacks.onToggleCamera;

        this.carBtn = document.createElement('button');
        this.carBtn.textContent = '🚗 Auto (C)';
        this.carBtn.style.cssText = 'background:#1e293b; color:#fff; border:1px solid rgba(255,255,255,0.2); padding:10px 14px; border-radius:12px; font-weight:800; font-size:13px; cursor:pointer;';
        this.carBtn.onclick = callbacks.onToggleCar;

        const phoneBtn = document.createElement('button');
        phoneBtn.textContent = '📱 Telefon';
        phoneBtn.style.cssText = 'background:linear-gradient(135deg,#ec4899,#8b5cf6); color:#fff; border:none; padding:10px 16px; border-radius:12px; font-weight:800; font-size:13px; cursor:pointer; box-shadow:0 8px 20px rgba(236,72,153,0.4);';
        phoneBtn.onclick = callbacks.onOpenPhone;

        topRight.append(this.camBtn, this.carBtn, phoneBtn);
        this.root.appendChild(topRight);

        this.mapCanvas = document.createElement('canvas');
        this.mapCanvas.width = 150;
        this.mapCanvas.height = 150;
        this.mapCanvas.style.cssText = 'position:absolute; bottom:14px; right:14px; border-radius:14px; border:2px solid rgba(255,255,255,0.2); background:rgba(15,23,42,0.88); pointer-events:auto;';
        this.root.appendChild(this.mapCanvas);

        this.promptEl = document.createElement('div');
        this.promptEl.style.cssText = 'position:absolute; bottom:24px; left:50%; transform:translateX(-50%); display:none; gap:10px; pointer-events:auto;';
        this.root.appendChild(this.promptEl);

        this.toastEl = document.createElement('div');
        this.toastEl.style.cssText = 'position:absolute; top:70px; left:50%; transform:translateX(-50%); background:rgba(15,23,42,0.94); color:#fde047; padding:10px 18px; border-radius:12px; border:1px solid #eab308; font-weight:700; font-size:14px; display:none; text-align:center; max-width:90vw;';
        this.root.appendChild(this.toastEl);

        document.body.appendChild(this.root);
    }

    public showToast(msg: string): void {
        this.toastEl.textContent = msg;
        this.toastEl.style.display = 'block';
        clearTimeout((this.toastEl as any)._t);
        (this.toastEl as any)._t = setTimeout(() => {
            this.toastEl.style.display = 'none';
        }, 4200);
    }

    public update(
        state: FamilyGameState,
        nearBuildingName: string | null,
        nearPartner: boolean,
        insideInterior: boolean,
        playerX: number,
        playerZ: number,
        callbacks: HudCallbacks
    ): void {
        const hh = Math.floor(state.timeOfDay);
        const mm = Math.floor((state.timeOfDay - hh) * 60);
        const timeStr = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
        const stageMap: Record<string, string> = {
            single: 'Vallaline',
            dating: 'Kohtingutel',
            bf_gf: 'BF & GF',
            married: 'Abielus (Mees & Naine)',
        };

        this.statsEl.innerHTML = `
            <div style="font-weight:900; font-size:15px; color:#fbbf24; margin-bottom:6px;">
                💰 ${state.money}€ &nbsp;|&nbsp; 📅 Päev ${state.day} &nbsp;🕒 ${timeStr}
            </div>
            <div style="font-size:12px; color:#cbd5e1; margin-bottom:4px;">
                🍔 Nälg: ${Math.round(state.playerNeeds.hunger)}% &nbsp; ⚡ Energia: ${Math.round(state.playerNeeds.energy)}% &nbsp; 😊 Õnn: ${Math.round(state.playerNeeds.happiness)}%
            </div>
            <div style="font-size:12px; color:#f472b6; font-weight:700;">
                ❤️ Suhe: ${stageMap[state.relationshipStage]}${state.partner ? ` (${state.partner.name} · ${state.partner.affection}%)` : ''}
                ${state.isPregnant ? ' 🤰 RASE!' : ''}
            </div>
            <div style="font-size:12px; color:#38bdf8; margin-top:2px;">
                👶 Lapsed (${state.children.length}): ${state.children.map(c => `${c.name} [${c.stage}]`).join(', ') || 'veel pole'}
            </div>
        `;

        // Draw minimap
        const ctx = this.mapCanvas.getContext('2d');
        if (ctx) {
            ctx.clearRect(0, 0, 150, 150);
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(0, 0, 150, 150);
            const toMap = (v: number) => 75 + (v / 220) * 70;
            for (const b of CITY_BUILDINGS) {
                ctx.fillStyle = '#' + b.accentColor.toString(16).padStart(6, '0');
                ctx.fillRect(toMap(b.x) - 4, toMap(b.z) - 4, 8, 8);
            }
            if (!insideInterior) {
                ctx.fillStyle = '#facc15';
                ctx.beginPath();
                ctx.arc(toMap(playerX), toMap(playerZ), 4, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        if (insideInterior || nearBuildingName || nearPartner) {
            this.promptEl.style.display = 'flex';
            this.promptEl.innerHTML = '';
            if (insideInterior) {
                const exBtn = document.createElement('button');
                exBtn.textContent = '🚪 Välju tänavale (E)';
                exBtn.style.cssText = 'background:#ef4444; color:#fff; border:none; padding:12px 20px; border-radius:12px; font-weight:800; cursor:pointer;';
                exBtn.onclick = callbacks.onExitInterior;
                this.promptEl.appendChild(exBtn);
            } else if (nearBuildingName) {
                const bBtn = document.createElement('button');
                bBtn.textContent = `🚪 Sisene: ${nearBuildingName} (E)`;
                bBtn.style.cssText = 'background:#2563eb; color:#fff; border:none; padding:12px 20px; border-radius:12px; font-weight:800; cursor:pointer;';
                bBtn.onclick = callbacks.onInteractBuilding;
                this.promptEl.appendChild(bBtn);
            }
            if (nearPartner && state.partner) {
                const pBtn = document.createElement('button');
                pBtn.textContent = `❤️ Suhtle: ${state.partner.name} (F)`;
                pBtn.style.cssText = 'background:#db2777; color:#fff; border:none; padding:12px 20px; border-radius:12px; font-weight:800; cursor:pointer;';
                pBtn.onclick = callbacks.onInteractPartner;
                this.promptEl.appendChild(pBtn);
            }
        } else {
            this.promptEl.style.display = 'none';
        }
    }
}
