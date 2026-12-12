import { PROP_CATALOG } from '../catalog';
import { GameState, PropType } from '../types';

export class PropHuntHUD {
    private root: HTMLDivElement;
    private timerEl: HTMLDivElement;
    private roleEl: HTMLDivElement;
    private statsEl: HTMLDivElement;
    private propBar: HTMLDivElement;
    private propButtons: { id: PropType; btn: HTMLButtonElement }[] = [];
    private bannerEl: HTMLDivElement;

    constructor(onSelectProp: (propId: PropType) => void) {
        this.root = document.createElement('div');
        this.root.style.cssText = 'position:fixed;inset:0;pointer-events:none;font-family:system-ui,sans-serif;color:#f8fafc;z-index:20;';

        this.timerEl = document.createElement('div');
        this.timerEl.style.cssText = 'position:absolute;top:12px;left:50%;transform:translateX(-50%);background:rgba(15,23,42,0.88);border:2px solid #38bdf8;border-radius:12px;padding:6px 16px;font-weight:900;font-size:15px;color:#7dd3fc;white-space:nowrap;';

        this.roleEl = document.createElement('div');
        this.roleEl.style.cssText = 'position:absolute;top:12px;left:12px;background:rgba(15,23,42,0.85);border:1.5px solid #22c55e;border-radius:10px;padding:6px 12px;font-weight:900;font-size:12px;color:#4ade80;';

        this.statsEl = document.createElement('div');
        this.statsEl.style.cssText = 'position:absolute;top:12px;right:12px;background:rgba(15,23,42,0.85);border:1px solid #334155;border-radius:10px;padding:6px 12px;font-weight:800;font-size:12px;color:#cbd5e1;';

        this.bannerEl = document.createElement('div');
        this.bannerEl.style.cssText = 'display:none;position:absolute;top:62px;left:50%;transform:translateX(-50%);background:rgba(239,68,68,0.9);border:2px solid #fca5a5;border-radius:12px;padding:8px 18px;font-weight:900;font-size:14px;color:#fff;text-align:center;';

        this.propBar = document.createElement('div');
        this.propBar.style.cssText = 'position:absolute;bottom:14px;left:50%;transform:translateX(-50%);display:flex;gap:8px;background:rgba(15,23,42,0.86);padding:8px 12px;border-radius:14px;border:1px solid #334155;pointer-events:auto;';
        for (const p of PROP_CATALOG) {
            const btn = document.createElement('button');
            btn.textContent = `${p.icon} ${p.name}`;
            btn.style.cssText = 'padding:7px 11px;border-radius:9px;border:1.5px solid #475569;background:#1e293b;color:#f8fafc;font-weight:800;font-size:12px;cursor:pointer;touch-action:manipulation;';
            btn.addEventListener('click', () => onSelectProp(p.id));
            this.propBar.appendChild(btn);
            this.propButtons.push({ id: p.id, btn });
        }

        this.root.append(this.timerEl, this.roleEl, this.statsEl, this.bannerEl, this.propBar);
        document.body.appendChild(this.root);
    }

    public update(state: GameState): void {
        const sec = Math.max(0, Math.ceil(state.phaseTimeRemainingSec));
        const mins = Math.floor(sec / 60);
        const rem = sec % 60;
        const tStr = `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;

        if (state.phase === 'hide') {
            this.timerEl.textContent = `🙈 HIDE TIME: ${tStr}`;
            this.timerEl.style.borderColor = '#22c55e';
            this.timerEl.style.color = '#86efac';
        } else if (state.phase === 'seek') {
            this.timerEl.textContent = `🔍 SEEKING: ${tStr}`;
            this.timerEl.style.borderColor = '#ef4444';
            this.timerEl.style.color = '#fca5a5';
        } else {
            this.timerEl.textContent = `⏳ INTERMISSION: ${tStr}`;
            this.timerEl.style.borderColor = '#38bdf8';
            this.timerEl.style.color = '#7dd3fc';
        }

        if (state.role === 'seeker') {
            this.roleEl.textContent = '🔍 SEEKER (Click/E to Tag)';
            this.roleEl.style.borderColor = '#ef4444';
            this.roleEl.style.color = '#fca5a5';
            this.propBar.style.display = 'none';
        } else {
            this.roleEl.textContent = state.locked ? '📦 HIDER (LOCKED)' : '📦 HIDER (F to Lock)';
            this.roleEl.style.borderColor = '#22c55e';
            this.roleEl.style.color = '#4ade80';
            this.propBar.style.display = state.caught ? 'none' : 'flex';
            for (const item of this.propButtons) {
                const active = item.id === state.propType;
                item.btn.style.borderColor = active ? '#facc15' : '#475569';
                item.btn.style.background = active ? '#422006' : '#1e293b';
            }
        }

        this.statsEl.textContent = `👥 ${state.realPlayerCount}/${state.maxPlayers} · 🙈 ${state.aliveHidersCount} Left · 💰 ${state.coins} · 🏆 ${state.wins}`;

        if (state.caught) {
            this.bannerEl.style.display = 'block';
            this.bannerEl.textContent = '🚨 You were caught! Spectating until next round...';
        } else if (state.role === 'seeker' && state.phase === 'hide') {
            this.bannerEl.style.display = 'block';
            this.bannerEl.textContent = '⏳ Hiders are hiding! Wait for Seek Phase...';
        } else {
            this.bannerEl.style.display = 'none';
        }
    }

    public destroy(): void {
        this.root.remove();
    }
}
