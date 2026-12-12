import { WEAPON_CATALOG } from '../catalog';
import { GameState } from '../types';

export class GunGameHUD {
    private root: HTMLDivElement;
    private crosshairEl: HTMLDivElement;
    private arenaTopBar: HTMLDivElement;
    private hubPanel: HTMLDivElement;
    private hpEl: HTMLSpanElement;
    private weaponEl: HTMLSpanElement;
    private nextWeaponEl: HTMLSpanElement;
    private playersEl: HTMLSpanElement;
    private hubPlayersEl: HTMLSpanElement;
    private killsEl: HTMLSpanElement;
    private feedEl: HTMLDivElement;
    private winOverlay: HTMLDivElement;
    private winTitle: HTMLHeadingElement;
    private winSub: HTMLParagraphElement;
    private weaponButtons: HTMLButtonElement[] = [];

    constructor(
        onSelectWeapon: (idx: number) => void,
        onTeleportPlay: () => void,
        onReturnHub: () => void,
    ) {
        this.root = document.createElement('div');
        this.root.id = 'gungame-hud';
        this.root.style.cssText = 'position:fixed;inset:0;pointer-events:none;font-family:system-ui,sans-serif;color:#f8fafc;z-index:20;';

        // Sihik (ainult areenil)
        this.crosshairEl = document.createElement('div');
        this.crosshairEl.style.cssText = 'display:none;position:absolute;left:50%;top:50%;width:16px;height:16px;transform:translate(-50%,-50%);border:2px solid rgba(56,189,248,0.9);border-radius:50%;box-shadow:0 0 6px rgba(0,0,0,0.6);';
        const dot = document.createElement('div');
        dot.style.cssText = 'position:absolute;left:50%;top:50%;width:4px;height:4px;transform:translate(-50%,-50%);background:#ef4444;border-radius:50%;';
        this.crosshairEl.appendChild(dot);

        // Areeni ülemine riba
        this.arenaTopBar = document.createElement('div');
        this.arenaTopBar.style.cssText = 'display:none;position:absolute;top:12px;left:12px;right:12px;justify-content:space-between;align-items:flex-start;gap:8px;';

        const statsBox = document.createElement('div');
        statsBox.style.cssText = 'background:rgba(15,23,42,0.78);padding:8px 14px;border-radius:10px;border:1px solid rgba(148,163,184,0.25);font-size:13px;line-height:1.45;';
        statsBox.innerHTML = `
            <div>Elud: <span id="gg-hp" style="color:#4ade80;font-weight:700;">100</span></div>
            <div>Server: <span id="gg-players" style="color:#38bdf8;font-weight:700;">1/20 · 4 NPC</span></div>
            <div>Tabamused: <span id="gg-kills" style="color:#facc15;font-weight:700;">0</span></div>
        `;

        const rightBox = document.createElement('div');
        rightBox.style.cssText = 'display:flex;flex-direction:column;align-items:flex-end;gap:6px;';
        const weaponBox = document.createElement('div');
        weaponBox.style.cssText = 'background:rgba(15,23,42,0.78);padding:8px 14px;border-radius:10px;border:1px solid rgba(148,163,184,0.25);text-align:right;font-size:13px;line-height:1.45;';
        weaponBox.innerHTML = `
            <div>Relv: <span id="gg-weapon" style="color:#facc15;font-weight:800;">Glock-18</span></div>
            <div>Järgmine: <span id="gg-next" style="color:#94a3b8;">Desert Eagle</span></div>
        `;
        const hubBtn = document.createElement('button');
        hubBtn.textContent = '🏠 GunHub';
        hubBtn.style.cssText = 'pointer-events:auto;padding:5px 10px;font-size:12px;font-weight:700;border-radius:8px;border:1px solid rgba(56,189,248,0.5);background:rgba(15,23,42,0.85);color:#38bdf8;cursor:pointer;';
        hubBtn.addEventListener('click', onReturnHub);
        rightBox.append(weaponBox, hubBtn);
        this.arenaTopBar.append(statsBox, rightBox);

        // Kill feed
        this.feedEl = document.createElement('div');
        this.feedEl.style.cssText = 'position:absolute;top:116px;right:12px;display:flex;flex-direction:column;gap:4px;font-size:12px;text-align:right;';

        // GunHub paneel (hiir vaba, relvavalik ja all PLAY nupp)
        this.hubPanel = document.createElement('div');
        this.hubPanel.style.cssText = 'position:absolute;inset:0;pointer-events:none;display:flex;flex-direction:column;justify-content:space-between;align-items:center;padding:14px;';

        const hubTop = document.createElement('div');
        hubTop.style.cssText = 'background:rgba(15,23,42,0.82);padding:10px 18px;border-radius:12px;border:1px solid rgba(56,189,248,0.45);text-align:center;pointer-events:auto;';
        hubTop.innerHTML = `
            <div style="font-weight:900;font-size:16px;color:#38bdf8;">GUNHUB · OOTESaal (Hiir vaba)</div>
            <div style="font-size:12px;color:#cbd5e1;margin-top:2px;">Serveris: <span id="gg-hub-players" style="color:#facc15;font-weight:700;">1/20 · 4 NPC</span> · Liigu: WASD / Joystick</div>
        `;

        const hubBottom = document.createElement('div');
        hubBottom.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:10px;pointer-events:auto;max-width:95vw;';

        const weaponRow = document.createElement('div');
        weaponRow.style.cssText = 'display:flex;flex-wrap:wrap;justify-content:center;gap:6px;background:rgba(15,23,42,0.85);padding:8px 10px;border-radius:12px;border:1px solid rgba(148,163,184,0.25);';
        WEAPON_CATALOG.forEach((w, idx) => {
            const btn = document.createElement('button');
            btn.textContent = w.name;
            btn.style.cssText = 'padding:6px 10px;font-size:12px;font-weight:700;border-radius:8px;border:1px solid #334155;background:#1e293b;color:#e2e8f0;cursor:pointer;';
            btn.addEventListener('click', () => onSelectWeapon(idx));
            weaponRow.appendChild(btn);
            this.weaponButtons.push(btn);
        });

        const playBtn = document.createElement('button');
        playBtn.textContent = '▶ PLAY (Teleporteeru areenile)';
        playBtn.style.cssText = 'padding:13px 30px;font-size:16px;font-weight:900;border-radius:12px;border:none;background:linear-gradient(135deg,#22c55e,#16a34a);color:#052e16;cursor:pointer;box-shadow:0 6px 20px rgba(34,197,94,0.4);';
        playBtn.addEventListener('click', onTeleportPlay);

        hubBottom.append(weaponRow, playBtn);
        this.hubPanel.append(hubTop, hubBottom);

        // Võidu ekraan
        this.winOverlay = document.createElement('div');
        this.winOverlay.style.cssText = 'display:none;position:absolute;inset:0;background:rgba(2,6,23,0.85);flex-direction:column;align-items:center;justify-content:center;pointer-events:auto;text-align:center;padding:20px;';
        this.winTitle = document.createElement('h1');
        this.winTitle.style.cssText = 'font-size:28px;color:#facc15;margin:0 0 8px;';
        this.winSub = document.createElement('p');
        this.winSub.style.cssText = 'color:#cbd5e1;margin:0 0 18px;';
        const backBtn = document.createElement('button');
        backBtn.textContent = '🏠 Tagasi GunHubi';
        backBtn.style.cssText = 'padding:12px 24px;font-size:15px;font-weight:800;border-radius:10px;border:none;background:#38bdf8;color:#0f172a;cursor:pointer;';
        backBtn.addEventListener('click', onReturnHub);
        this.winOverlay.append(this.winTitle, this.winSub, backBtn);

        this.root.append(this.crosshairEl, this.arenaTopBar, this.feedEl, this.hubPanel, this.winOverlay);
        document.body.appendChild(this.root);

        this.hpEl = this.root.querySelector('#gg-hp')!;
        this.playersEl = this.root.querySelector('#gg-players')!;
        this.hubPlayersEl = this.root.querySelector('#gg-hub-players')!;
        this.killsEl = this.root.querySelector('#gg-kills')!;
        this.weaponEl = this.root.querySelector('#gg-weapon')!;
        this.nextWeaponEl = this.root.querySelector('#gg-next')!;
    }

    public update(state: GameState): void {
        const isArena = state.mode === 'arena';
        this.crosshairEl.style.display = isArena && !state.gameOver ? 'block' : 'none';
        this.arenaTopBar.style.display = isArena ? 'flex' : 'none';
        this.feedEl.style.display = isArena ? 'flex' : 'none';
        this.hubPanel.style.display = !isArena && !state.gameOver ? 'flex' : 'none';

        const serverText = `${state.realPlayerCount}/${state.maxPlayers} · ${state.npcCount} NPC`;
        this.playersEl.textContent = serverText;
        this.hubPlayersEl.textContent = serverText;

        this.hpEl.textContent = `${Math.max(0, Math.round(state.playerHp))}`;
        this.hpEl.style.color = state.playerHp > 40 ? '#4ade80' : '#ef4444';
        this.killsEl.textContent = `${state.playerKills}`;

        const current = WEAPON_CATALOG[state.playerWeaponIndex];
        const next = WEAPON_CATALOG[state.playerWeaponIndex + 1];
        this.weaponEl.textContent = `${current.name} (${state.playerWeaponIndex + 1}/${WEAPON_CATALOG.length})`;
        this.nextWeaponEl.textContent = next ? next.name : 'FINAAL!';

        this.weaponButtons.forEach((btn, idx) => {
            const active = idx === state.selectedStartWeaponIndex;
            btn.style.borderColor = active ? '#facc15' : '#334155';
            btn.style.background = active ? '#854d0e' : '#1e293b';
            btn.style.color = active ? '#fef08a' : '#e2e8f0';
        });

        this.feedEl.innerHTML = state.lastKillFeed
            .map((line) => `<div style="background:rgba(15,23,42,0.72);padding:3px 8px;border-radius:6px;">${line}</div>`)
            .join('');

        if (state.gameOver) {
            this.winOverlay.style.display = 'flex';
            this.winTitle.textContent = `VÕITJA: ${state.winnerName ?? 'Sina'}!`;
            this.winSub.textContent = `Kogusid ${state.playerKills} tabamust!`;
        } else {
            this.winOverlay.style.display = 'none';
        }
    }

    public destroy(): void {
        this.root.remove();
    }
}
