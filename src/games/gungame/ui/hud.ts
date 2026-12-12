import { WEAPON_CATALOG } from '../catalog';
import { GameState } from '../types';

export class GunGameHUD {
    private root: HTMLDivElement;
    private hpEl: HTMLSpanElement;
    private weaponEl: HTMLSpanElement;
    private nextWeaponEl: HTMLSpanElement;
    private playersEl: HTMLSpanElement;
    private killsEl: HTMLSpanElement;
    private feedEl: HTMLDivElement;
    private overlayEl: HTMLDivElement;
    private overlayTitleEl: HTMLHeadingElement;
    private overlaySubEl: HTMLParagraphElement;
    private startBtn: HTMLButtonElement;

    constructor(onStartClick: () => void) {
        this.root = document.createElement('div');
        this.root.id = 'gungame-hud';
        this.root.style.cssText = 'position:fixed;inset:0;pointer-events:none;font-family:system-ui,sans-serif;color:#f8fafc;z-index:20;';

        // Sihik keskel
        const crosshair = document.createElement('div');
        crosshair.style.cssText = 'position:absolute;left:50%;top:50%;width:16px;height:16px;transform:translate(-50%,-50%);border:2px solid rgba(56,189,248,0.9);border-radius:50%;box-shadow:0 0 6px rgba(0,0,0,0.6);';
        const dot = document.createElement('div');
        dot.style.cssText = 'position:absolute;left:50%;top:50%;width:4px;height:4px;transform:translate(-50%,-50%);background:#ef4444;border-radius:50%;';
        crosshair.appendChild(dot);

        // Ülemine riba
        const topBar = document.createElement('div');
        topBar.style.cssText = 'position:absolute;top:12px;left:12px;right:12px;display:flex;justify-content:space-between;align-items:flex-start;gap:8px;';

        const statsBox = document.createElement('div');
        statsBox.style.cssText = 'background:rgba(15,23,42,0.75);padding:8px 14px;border-radius:10px;border:1px solid rgba(148,163,184,0.25);font-size:13px;line-height:1.5;';
        statsBox.innerHTML = `
            <div>Elud: <span id="gg-hp" style="color:#4ade80;font-weight:700;">100</span></div>
            <div>Server: <span id="gg-players" style="color:#38bdf8;font-weight:700;">20/20</span></div>
            <div>Tabamused: <span id="gg-kills" style="color:#facc15;font-weight:700;">0</span></div>
        `;

        const weaponBox = document.createElement('div');
        weaponBox.style.cssText = 'background:rgba(15,23,42,0.75);padding:8px 14px;border-radius:10px;border:1px solid rgba(148,163,184,0.25);text-align:right;font-size:13px;line-height:1.5;';
        weaponBox.innerHTML = `
            <div>Relv: <span id="gg-weapon" style="color:#facc15;font-weight:800;">Glock-18</span></div>
            <div>Järgmine: <span id="gg-next" style="color:#94a3b8;">Desert Eagle</span></div>
        `;

        topBar.append(statsBox, weaponBox);

        // Kill feed
        this.feedEl = document.createElement('div');
        this.feedEl.style.cssText = 'position:absolute;top:92px;right:12px;display:flex;flex-direction:column;gap:4px;font-size:12px;text-align:right;';

        // Alguse / Võidu overlay
        this.overlayEl = document.createElement('div');
        this.overlayEl.style.cssText = 'position:absolute;inset:0;background:rgba(2,6,23,0.82);display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:auto;padding:20px;text-align:center;';

        this.overlayTitleEl = document.createElement('h1');
        this.overlayTitleEl.textContent = 'GUN GAME (20 MÄNGIJAT)';
        this.overlayTitleEl.style.cssText = 'font-size:28px;font-weight:900;margin:0 0 8px;color:#facc15;';

        this.overlaySubEl = document.createElement('p');
        this.overlaySubEl.textContent = 'Alusta Glock-18-ga ja jõua Kuldse Relvani! Arvutis: WASD + hiir. Telefonis: puutetundlikud nupud.';
        this.overlaySubEl.style.cssText = 'max-width:440px;color:#cbd5e1;font-size:14px;margin:0 0 20px;';

        this.startBtn = document.createElement('button');
        this.startBtn.textContent = 'ALUSTA MÄNGU';
        this.startBtn.style.cssText = 'padding:12px 28px;font-size:16px;font-weight:800;border-radius:10px;border:none;background:#22c55e;color:#052e16;cursor:pointer;';
        this.startBtn.addEventListener('click', onStartClick);

        this.overlayEl.append(this.overlayTitleEl, this.overlaySubEl, this.startBtn);
        this.root.append(crosshair, topBar, this.feedEl, this.overlayEl);
        document.body.appendChild(this.root);

        this.hpEl = this.root.querySelector('#gg-hp')!;
        this.playersEl = this.root.querySelector('#gg-players')!;
        this.killsEl = this.root.querySelector('#gg-kills')!;
        this.weaponEl = this.root.querySelector('#gg-weapon')!;
        this.nextWeaponEl = this.root.querySelector('#gg-next')!;
    }

    public update(state: GameState): void {
        this.hpEl.textContent = `${Math.max(0, Math.round(state.playerHp))}`;
        this.hpEl.style.color = state.playerHp > 40 ? '#4ade80' : '#ef4444';
        this.playersEl.textContent = `${state.activePlayers}/${state.maxPlayers}`;
        this.killsEl.textContent = `${state.playerKills}`;

        const current = WEAPON_CATALOG[state.playerWeaponIndex];
        const next = WEAPON_CATALOG[state.playerWeaponIndex + 1];
        this.weaponEl.textContent = `${current.name} (${state.playerWeaponIndex + 1}/${WEAPON_CATALOG.length})`;
        this.nextWeaponEl.textContent = next ? next.name : 'FINAAL!';

        this.feedEl.innerHTML = state.lastKillFeed
            .map((line) => `<div style="background:rgba(15,23,42,0.7);padding:3px 8px;border-radius:6px;">${line}</div>`)
            .join('');

        if (state.gameOver) {
            this.overlayEl.style.display = 'flex';
            this.overlayTitleEl.textContent = `VÕITJA: ${state.winnerName ?? 'Sina'}!`;
            this.overlaySubEl.textContent = `Kogusid ${state.playerKills} tabamust 20 mängijaga serveris.`;
            this.startBtn.textContent = 'MÄNGI UUESTI';
        } else if (state.started) {
            this.overlayEl.style.display = 'none';
        } else {
            this.overlayEl.style.display = 'flex';
        }
    }

    public destroy(): void {
        this.root.remove();
    }
}
