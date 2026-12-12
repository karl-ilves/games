import { WEAPON_CATALOG } from '../catalog';
import { GameState } from '../types';

export class GunGameHUD {
    private root: HTMLDivElement;
    private crosshairEl: HTMLDivElement;
    private arenaTopBar: HTMLDivElement;
    private ammoBox: HTMLDivElement;
    private ammoCountEl: HTMLDivElement;
    private ammoSubEl: HTMLDivElement;
    private hubPanel: HTMLDivElement;
    private weaponsBtn: HTMLButtonElement;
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

    constructor(
        onOpenWeapons: () => void,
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

        // Paremal all nurgas: Kuulid (Ammo counter)
        this.ammoBox = document.createElement('div');
        this.ammoBox.style.cssText = 'display:none;position:absolute;right:16px;bottom:16px;background:rgba(15,23,42,0.82);padding:10px 16px;border-radius:12px;border:1px solid rgba(250,204,21,0.45);text-align:right;';
        this.ammoCountEl = document.createElement('div');
        this.ammoCountEl.style.cssText = 'font-size:24px;font-weight:900;color:#facc15;line-height:1.1;';
        this.ammoSubEl = document.createElement('div');
        this.ammoSubEl.style.cssText = 'font-size:11px;color:#cbd5e1;margin-top:2px;';
        this.ammoBox.append(this.ammoCountEl, this.ammoSubEl);

        // Kill feed
        this.feedEl = document.createElement('div');
        this.feedEl.style.cssText = 'position:absolute;top:116px;right:12px;display:flex;flex-direction:column;gap:4px;font-size:12px;text-align:right;';

        // GunHub paneel (hiir vaba, paremal "Weapons" nupp relva ikooniga, all ainult PLAY nupp)
        this.hubPanel = document.createElement('div');
        this.hubPanel.style.cssText = 'position:absolute;inset:0;pointer-events:none;display:flex;flex-direction:column;justify-content:space-between;align-items:center;padding:14px;';

        const hubTop = document.createElement('div');
        hubTop.style.cssText = 'background:rgba(15,23,42,0.82);padding:10px 18px;border-radius:12px;border:1px solid rgba(56,189,248,0.45);text-align:center;pointer-events:auto;';
        hubTop.innerHTML = `
            <div style="font-weight:900;font-size:16px;color:#38bdf8;">GUNHUB (Hiir vaba)</div>
            <div style="font-size:12px;color:#cbd5e1;margin-top:2px;">Serveris: <span id="gg-hub-players" style="color:#facc15;font-weight:700;">1/20 · 4 NPC</span> · Liigu: WASD / Joystick</div>
        `;

        // Paremal: Weapons nupp koos relva pildiga (ainult GunHubis!)
        this.weaponsBtn = document.createElement('button');
        this.weaponsBtn.style.cssText = 'position:absolute;right:16px;top:50%;transform:translateY(-50%);pointer-events:auto;display:flex;flex-direction:column;align-items:center;gap:4px;padding:12px 14px;border-radius:14px;border:2px solid #facc15;background:rgba(15,23,42,0.88);color:#facc15;font-weight:900;font-size:12px;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,0.45);';
        this.weaponsBtn.innerHTML = `
            <svg width="42" height="24" viewBox="0 0 64 36" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect x="6" y="8" width="46" height="9" rx="2" fill="#facc15"/>
                <rect x="48" y="10" width="12" height="4" rx="1" fill="#94a3b8"/>
                <rect x="12" y="17" width="10" height="14" rx="2" transform="rotate(12 12 17)" fill="#cbd5e1"/>
                <rect x="26" y="17" width="8" height="8" rx="1" fill="#475569"/>
            </svg>
            <span>WEAPONS</span>
        `;
        this.weaponsBtn.addEventListener('click', onOpenWeapons);

        const playBtn = document.createElement('button');
        playBtn.textContent = '▶ PLAY (Teleporteeru areenile)';
        playBtn.style.cssText = 'pointer-events:auto;padding:13px 30px;font-size:16px;font-weight:900;border-radius:12px;border:none;background:linear-gradient(135deg,#22c55e,#16a34a);color:#052e16;cursor:pointer;box-shadow:0 6px 20px rgba(34,197,94,0.4);';
        playBtn.addEventListener('click', onTeleportPlay);

        this.hubPanel.append(hubTop, this.weaponsBtn, playBtn);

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

        this.root.append(this.crosshairEl, this.arenaTopBar, this.ammoBox, this.feedEl, this.hubPanel, this.winOverlay);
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
        this.ammoBox.style.display = isArena && !state.gameOver ? 'block' : 'none';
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

        if (state.isReloading) {
            const pct = Math.round(state.reloadProgress * 100);
            this.ammoCountEl.textContent = `LAEN... ${pct}%`;
            this.ammoCountEl.style.color = '#38bdf8';
            this.ammoSubEl.textContent = 'Salve vahetus';
        } else {
            this.ammoCountEl.textContent = `${state.ammoInMag} / ${current.magSize}`;
            this.ammoCountEl.style.color = state.ammoInMag <= 3 ? '#ef4444' : '#facc15';
            this.ammoSubEl.textContent = 'Kuulid (R = Lae)';
        }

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
