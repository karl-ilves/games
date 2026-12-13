/**
 * Death & Spectate overlay shown when the local player dies in Gun Game.
 * Displays killer name and Play Again / GunHub buttons at the bottom.
 */
export class DeathSpectateOverlay {
    private el: HTMLDivElement;
    private titleEl: HTMLDivElement;
    private onPlayAgain: () => void;
    private onGunHub: () => void;

    constructor(onPlayAgain: () => void, onGunHub: () => void) {
        this.onPlayAgain = onPlayAgain;
        this.onGunHub = onGunHub;

        this.el = document.createElement('div');
        this.el.style.cssText = [
            'position:fixed',
            'left:50%',
            'bottom:28px',
            'transform:translateX(-50%)',
            'z-index:60',
            'display:none',
            'flex-direction:column',
            'align-items:center',
            'gap:10px',
            'background:rgba(15,23,42,0.88)',
            'border:1px solid rgba(56,189,248,0.45)',
            'border-radius:14px',
            'padding:14px 22px',
            'backdrop-filter:blur(8px)',
            'font-family:system-ui,sans-serif',
        ].join(';');

        this.titleEl = document.createElement('div');
        this.titleEl.style.cssText = 'color:#f8fafc;font-size:15px;font-weight:700;';
        this.el.appendChild(this.titleEl);

        const row = document.createElement('div');
        row.style.cssText = 'display:flex;gap:12px;';

        const playBtn = document.createElement('button');
        playBtn.textContent = 'Play Again';
        playBtn.style.cssText = 'padding:10px 20px;border:none;border-radius:8px;background:#22c55e;color:#052e16;font-weight:800;font-size:14px;cursor:pointer;';
        playBtn.addEventListener('click', () => this.onPlayAgain());

        const hubBtn = document.createElement('button');
        hubBtn.textContent = 'GunHub';
        hubBtn.style.cssText = 'padding:10px 20px;border:none;border-radius:8px;background:#38bdf8;color:#082f49;font-weight:800;font-size:14px;cursor:pointer;';
        hubBtn.addEventListener('click', () => this.onGunHub());

        row.append(playBtn, hubBtn);
        this.el.appendChild(row);
        document.body.appendChild(this.el);
    }

    public show(killerName: string): void {
        this.titleEl.textContent = `Killed by ${killerName} • Spectating`;
        this.el.style.display = 'flex';
    }

    public hide(): void {
        this.el.style.display = 'none';
    }
}
