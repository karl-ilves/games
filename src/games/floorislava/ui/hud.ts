import { GameState } from '../types';

export class LavaHUD {
    private root: HTMLDivElement;
    private timerEl: HTMLDivElement;
    private statsEl: HTMLDivElement;
    private heightEl: HTMLDivElement;
    private statusBanner: HTMLDivElement;

    constructor() {
        this.root = document.createElement('div');
        this.root.style.cssText = 'position:fixed;inset:0;pointer-events:none;font-family:system-ui,sans-serif;color:#f8fafc;z-index:20;';

        this.timerEl = document.createElement('div');
        this.timerEl.style.cssText = 'position:absolute;top:12px;left:50%;transform:translateX(-50%);background:rgba(15,23,42,0.85);border:2px solid #fb923c;border-radius:12px;padding:6px 16px;font-weight:900;font-size:15px;color:#fed7aa;white-space:nowrap;';

        this.statsEl = document.createElement('div');
        this.statsEl.style.cssText = 'position:absolute;top:12px;right:12px;background:rgba(15,23,42,0.82);border:1px solid #334155;border-radius:10px;padding:6px 12px;font-weight:800;font-size:12px;color:#cbd5e1;';

        this.heightEl = document.createElement('div');
        this.heightEl.style.cssText = 'position:absolute;top:12px;left:12px;background:rgba(15,23,42,0.82);border:1px solid #38bdf8;border-radius:10px;padding:6px 12px;font-weight:800;font-size:12px;color:#7dd3fc;';

        this.statusBanner = document.createElement('div');
        this.statusBanner.style.cssText = 'display:none;position:absolute;top:64px;left:50%;transform:translateX(-50%);background:rgba(239,68,68,0.9);border:2px solid #fca5a5;border-radius:12px;padding:8px 18px;font-weight:900;font-size:14px;color:#fff;text-align:center;';

        this.root.append(this.timerEl, this.statsEl, this.heightEl, this.statusBanner);
        document.body.appendChild(this.root);
    }

    public update(state: GameState): void {
        const sec = Math.max(0, Math.ceil(state.phaseTimeRemainingSec));
        const mins = Math.floor(sec / 60);
        const rem = sec % 60;
        const timeStr = `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;

        if (state.phase === 'intermission') {
            this.timerEl.textContent = `⏳ INTERMISSION: ${timeStr}`;
            this.timerEl.style.borderColor = '#38bdf8';
            this.timerEl.style.color = '#7dd3fc';
        } else {
            this.timerEl.textContent = `🌋 LAVA RISING: ${timeStr}`;
            this.timerEl.style.borderColor = '#fb923c';
            this.timerEl.style.color = '#fed7aa';
        }

        this.heightEl.textContent = `📏 ${state.heightMeters.toFixed(1)}m · 🏆 ${state.wins} Wins`;
        this.statsEl.textContent = `👥 ${state.realPlayerCount}/${state.maxPlayers} (${state.alivePlayerCount} Alive) · 💰 ${state.coins}`;

        if (!state.alive && state.phase === 'round_active') {
            this.statusBanner.style.display = 'block';
            this.statusBanner.textContent = '🔥 You fell into the lava! Spectating until next round...';
        } else {
            this.statusBanner.style.display = 'none';
        }
    }

    public destroy(): void {
        this.root.remove();
    }
}
