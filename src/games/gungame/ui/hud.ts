import { GAME_MODE_CATALOG, MAP_CATALOG, RARITY_META, UTILITY_CATALOG, WEAPON_CATALOG } from '../catalog';
import { computeKillReward } from '../state/gameState';
import { GameModeType, GameState, MapId } from '../types';

export class GunGameHUD {
    private root: HTMLDivElement;
    private crosshairEl: HTMLDivElement;
    private hitmarkerEl: HTMLDivElement;
    private killPopupEl: HTMLDivElement;
    private damageFlashEl: HTMLDivElement;
    private damageArcEl: HTMLDivElement;
    private bannerEl: HTMLDivElement;
    private timerEl: HTMLDivElement;
    private arenaTopBar: HTMLDivElement;
    private ammoBox: HTMLDivElement;
    private utilityEl: HTMLDivElement;
    private ammoCountEl: HTMLDivElement;
    private ammoSubEl: HTMLDivElement;
    private hubPanel: HTMLDivElement;
    private hubPhaseEl: HTMLDivElement;
    private mapVoteBox: HTMLDivElement;
    private mapVoteButtons: { id: MapId; btn: HTMLButtonElement; countEl: HTMLSpanElement }[] = [];
    private modeVoteBox: HTMLDivElement;
    private modeVoteButtons: { id: GameModeType; btn: HTMLButtonElement; countEl: HTMLSpanElement }[] = [];
    private playBtn: HTMLButtonElement;
    private weaponsBtn: HTMLButtonElement;
    private hpEl: HTMLSpanElement;
    private hpBarFill: HTMLDivElement;
    private weaponEl: HTMLSpanElement;
    private nextWeaponEl: HTMLSpanElement;
    private playersEl: HTMLSpanElement;
    private hubPlayersEl: HTMLSpanElement;
    private killsEl: HTMLSpanElement;
    private leaderEl: HTMLDivElement;
    private feedEl: HTMLDivElement;
    private winOverlay: HTMLDivElement;
    private winTitle: HTMLHeadingElement;
    private winSub: HTMLParagraphElement;
    private hitmarkerTimer = 0;
    private killPopupTimer = 0;
    private damageFlashTimer = 0;
    private damageArcTimer = 0;
    private damageArcAngleDeg = 0;
    private bannerTimer = 0;

    constructor(
        onOpenWeapons: () => void,
        onTeleportPlay: () => void,
        onReturnHub: () => void,
        private onVoteMap: (mapId: MapId) => void,
        private onVoteMode: (modeId: GameModeType) => void,
        private onOpenMiniDuels?: () => void,
    ) {
        this.root = document.createElement('div');
        this.root.id = 'gungame-hud';
        this.root.style.cssText = 'position:fixed;inset:0;pointer-events:none;font-family:system-ui,sans-serif;color:#f8fafc;z-index:20;';

        // Punane tabamuse ääris (damage vignette)
        this.damageFlashEl = document.createElement('div');
        this.damageFlashEl.style.cssText = 'position:absolute;inset:0;box-shadow:inset 0 0 90px rgba(239,68,68,0.85);opacity:0;transition:opacity 0.1s;pointer-events:none;';

        // Suunatud punane kaar ekraani keskel (näitab kust suunast lasti)
        this.damageArcEl = document.createElement('div');
        this.damageArcEl.style.cssText = 'position:absolute;left:50%;top:50%;width:160px;height:160px;transform:translate(-50%,-50%) rotate(0deg);opacity:0;pointer-events:none;';
        this.damageArcEl.innerHTML = `
            <svg width="160" height="160" viewBox="0 0 160 160">
                <path d="M 42 22 A 70 70 0 0 1 118 22" fill="none" stroke="#ef4444" stroke-width="10" stroke-linecap="round"/>
            </svg>
        `;

        // Sihik + Hitmarker (✕)
        this.crosshairEl = document.createElement('div');
        this.crosshairEl.style.cssText = 'display:none;position:absolute;left:50%;top:50%;width:18px;height:18px;transform:translate(-50%,-50%);border:2px solid rgba(56,189,248,0.9);border-radius:50%;box-shadow:0 0 6px rgba(0,0,0,0.6);';
        const dot = document.createElement('div');
        dot.style.cssText = 'position:absolute;left:50%;top:50%;width:4px;height:4px;transform:translate(-50%,-50%);background:#ef4444;border-radius:50%;';
        this.hitmarkerEl = document.createElement('div');
        this.hitmarkerEl.textContent = '✕';
        this.hitmarkerEl.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);font-size:22px;font-weight:900;color:#facc15;text-shadow:0 0 8px #ef4444;opacity:0;';
        this.crosshairEl.append(dot, this.hitmarkerEl);

        // Sihikust paremal: KILL / HEADSHOT + 0€ + streak 🔥
        this.killPopupEl = document.createElement('div');
        this.killPopupEl.style.cssText = 'position:absolute;left:calc(50% + 42px);top:50%;transform:translateY(-50%);text-align:left;line-height:1.25;opacity:0;transition:opacity 0.15s;pointer-events:none;text-shadow:0 2px 8px rgba(0,0,0,0.9);';

        // Üleval keskel: 5-minutiline taimer
        this.timerEl = document.createElement('div');
        this.timerEl.style.cssText = 'display:none;position:absolute;top:12px;left:50%;transform:translateX(-50%);background:rgba(15,23,42,0.88);padding:6px 18px;border-radius:12px;border:1.5px solid rgba(250,204,21,0.6);font-size:20px;font-weight:900;color:#facc15;letter-spacing:1px;';

        // Kesk-ülemine bänner
        this.bannerEl = document.createElement('div');
        this.bannerEl.style.cssText = 'position:absolute;top:62px;left:50%;transform:translateX(-50%);background:linear-gradient(135deg,rgba(250,204,21,0.95),rgba(239,68,68,0.95));color:#020617;padding:6px 18px;border-radius:999px;font-weight:900;font-size:14px;opacity:0;transition:opacity 0.2s;';

        const isMobile = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

        // Areeni ülemine riba
        this.arenaTopBar = document.createElement('div');
        this.arenaTopBar.style.cssText = 'display:none;position:absolute;top:8px;left:8px;right:8px;justify-content:space-between;align-items:flex-start;gap:6px;';

        const leftCol = document.createElement('div');
        leftCol.style.cssText = 'display:flex;flex-direction:column;gap:4px;';
        const statsBox = document.createElement('div');
        statsBox.style.cssText = `background:rgba(15,23,42,0.72);padding:${isMobile ? '5px 8px' : '8px 14px'};border-radius:10px;border:1px solid rgba(148,163,184,0.25);font-size:${isMobile ? '11px' : '13px'};line-height:1.35;`;
        statsBox.innerHTML = `
            <div>Server: <span id="gg-players" style="color:#38bdf8;font-weight:700;">1/20 · 4 NPC</span></div>
            <div>Tapamused: <span id="gg-kills" style="color:#facc15;font-weight:700;">0</span></div>
        `;
        this.leaderEl = document.createElement('div');
        this.leaderEl.style.cssText = `display:${isMobile ? 'none' : 'block'};background:rgba(15,23,42,0.75);padding:6px 12px;border-radius:10px;border:1px solid rgba(148,163,184,0.2);font-size:11px;line-height:1.4;`;
        leftCol.append(statsBox, this.leaderEl);

        // Paremal ülanurgas: Elude näitaja + relv + GunHub nupp
        const rightBox = document.createElement('div');
        rightBox.style.cssText = 'display:flex;flex-direction:column;align-items:flex-end;gap:4px;';

        const hpBox = document.createElement('div');
        hpBox.style.cssText = `background:rgba(15,23,42,0.8);padding:${isMobile ? '5px 9px' : '8px 14px'};border-radius:10px;border:1.5px solid rgba(74,222,128,0.45);min-width:${isMobile ? '110px' : '155px'};text-align:right;`;
        hpBox.innerHTML = `
            <div style="font-size:${isMobile ? '11px' : '13px'};font-weight:800;">❤️ <span id="gg-hp" style="color:#4ade80;font-size:${isMobile ? '13px' : '16px'};">100</span></div>
            <div style="width:100%;height:5px;background:#1e293b;border-radius:999px;margin-top:3px;overflow:hidden;">
                <div id="gg-hp-fill" style="width:100%;height:100%;background:#4ade80;transition:width 0.15s;"></div>
            </div>
        `;

        const weaponBox = document.createElement('div');
        weaponBox.style.cssText = `background:rgba(15,23,42,0.72);padding:${isMobile ? '4px 8px' : '8px 14px'};border-radius:10px;border:1px solid rgba(148,163,184,0.25);text-align:right;font-size:${isMobile ? '11px' : '13px'};line-height:1.35;`;
        weaponBox.innerHTML = `
            <div><span id="gg-weapon" style="color:#facc15;font-weight:800;">Glock-18</span></div>
            <div style="display:none;"><span id="gg-next"></span></div>
        `;
        const hubBtn = document.createElement('button');
        hubBtn.textContent = '🏠 GunHub';
        hubBtn.style.cssText = 'pointer-events:auto;touch-action:manipulation;padding:4px 8px;font-size:11px;font-weight:700;border-radius:8px;border:1px solid rgba(56,189,248,0.5);background:rgba(15,23,42,0.85);color:#38bdf8;cursor:pointer;';
        hubBtn.addEventListener('click', onReturnHub);
        rightBox.append(hpBox, weaponBox, hubBtn);
        this.arenaTopBar.append(leftCol, rightBox);

        // Vasakul all (joysticki kohal): Kuulid
        this.ammoBox = document.createElement('div');
        this.ammoBox.style.cssText = `display:none;position:absolute;left:12px;bottom:${isMobile ? '116px' : '24px'};background:rgba(15,23,42,0.82);padding:${isMobile ? '6px 10px' : '8px 14px'};border-radius:10px;border:1px solid rgba(250,204,21,0.45);text-align:left;`;
        this.utilityEl = document.createElement('div');
        this.utilityEl.style.cssText = 'font-size:11px;font-weight:800;color:#d8b4fe;padding-bottom:4px;margin-bottom:4px;border-bottom:1px solid rgba(148,163,184,0.25);';
        this.ammoCountEl = document.createElement('div');
        this.ammoCountEl.style.cssText = `font-size:${isMobile ? '16px' : '22px'};font-weight:900;color:#facc15;line-height:1.1;`;
        this.ammoSubEl = document.createElement('div');
        this.ammoSubEl.style.cssText = 'font-size:10px;color:#cbd5e1;margin-top:2px;';
        this.ammoBox.append(this.utilityEl, this.ammoCountEl, this.ammoSubEl);

        // Kill feed (peidetud mobiilis, et ei segaks vaadet)
        this.feedEl = document.createElement('div');
        this.feedEl.style.cssText = `position:absolute;top:118px;right:12px;display:${isMobile ? 'none' : 'flex'};flex-direction:column;gap:4px;font-size:12px;text-align:right;`;

        // GunHub paneel
        this.hubPanel = document.createElement('div');
        this.hubPanel.style.cssText = 'position:absolute;inset:0;pointer-events:none;display:flex;flex-direction:column;justify-content:space-between;align-items:center;padding:14px;';

        const hubTop = document.createElement('div');
        hubTop.style.cssText = 'background:rgba(15,23,42,0.85);padding:10px 18px;border-radius:12px;border:1px solid rgba(56,189,248,0.45);text-align:center;pointer-events:auto;';
        hubTop.innerHTML = `
            <div style="font-weight:900;font-size:16px;color:#38bdf8;">GUNHUB (Hiir vaba)</div>
            <div id="gg-hub-phase" style="font-size:15px;font-weight:900;color:#facc15;margin-top:4px;">⏳ INTERMISSION: 00:30</div>
            <div style="font-size:12px;color:#cbd5e1;margin-top:2px;">Serveris: <span id="gg-hub-players" style="color:#4ade80;font-weight:700;">1/20 · 4 NPC</span></div>
        `;
        this.hubPhaseEl = hubTop.querySelector('#gg-hub-phase')!;

        this.mapVoteBox = document.createElement('div');
        this.mapVoteBox.style.cssText = 'display:none;pointer-events:auto;background:rgba(15,23,42,0.9);padding:12px 16px;border-radius:14px;border:1.5px solid #38bdf8;gap:10px;flex-wrap:wrap;justify-content:center;max-width:92vw;';
        for (const m of MAP_CATALOG) {
            const btn = document.createElement('button');
            btn.style.cssText = `padding:10px 14px;border-radius:10px;border:2px solid ${m.color};background:#1e293b;color:#f8fafc;cursor:pointer;text-align:left;min-width:140px;touch-action:manipulation;`;
            btn.innerHTML = `<div style="font-weight:900;font-size:13px;color:${m.color};">${m.name}</div><div style="font-size:11px;color:#cbd5e1;">Votes: <span class="gg-vote-cnt">0</span></div>`;
            btn.addEventListener('click', () => this.onVoteMap(m.id));
            this.mapVoteBox.appendChild(btn);
            this.mapVoteButtons.push({ id: m.id, btn, countEl: btn.querySelector('.gg-vote-cnt')! });
        }

        this.modeVoteBox = document.createElement('div');
        this.modeVoteBox.style.cssText = 'display:none;pointer-events:auto;background:rgba(15,23,42,0.9);padding:12px 16px;border-radius:14px;border:1.5px solid #a855f7;gap:10px;flex-wrap:wrap;justify-content:center;max-width:92vw;';
        for (const m of GAME_MODE_CATALOG) {
            const btn = document.createElement('button');
            btn.style.cssText = `padding:10px 14px;border-radius:10px;border:2px solid ${m.color};background:#1e293b;color:#f8fafc;cursor:pointer;text-align:left;min-width:140px;touch-action:manipulation;`;
            btn.innerHTML = `<div style="font-weight:900;font-size:13px;color:${m.color};">${m.name}</div><div style="font-size:11px;color:#cbd5e1;">Votes: <span class="gg-mode-cnt">0</span></div>`;
            btn.addEventListener('click', () => this.onVoteMode(m.id));
            this.modeVoteBox.appendChild(btn);
            this.modeVoteButtons.push({ id: m.id, btn, countEl: btn.querySelector('.gg-mode-cnt')! });
        }

        this.weaponsBtn = document.createElement('button');
        this.weaponsBtn.style.cssText = 'position:absolute;right:16px;top:50%;transform:translateY(-50%);pointer-events:auto;touch-action:manipulation;display:flex;flex-direction:column;align-items:center;gap:4px;padding:12px 14px;border-radius:14px;border:2px solid #facc15;background:rgba(15,23,42,0.88);color:#facc15;font-weight:900;font-size:12px;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,0.45);';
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

        this.playBtn = document.createElement('button');
        this.playBtn.textContent = '▶ PLAY (Deploy to Arena)';
        this.playBtn.style.cssText = 'display:none;pointer-events:auto;touch-action:manipulation;padding:13px 30px;font-size:16px;font-weight:900;border-radius:12px;border:none;background:linear-gradient(135deg,#22c55e,#16a34a);color:#052e16;cursor:pointer;box-shadow:0 6px 20px rgba(34,197,94,0.4);';
        this.playBtn.addEventListener('click', onTeleportPlay);

        const miniDuelsBtn = document.createElement('button');
        miniDuelsBtn.textContent = '⚔️ Mini Duels';
        miniDuelsBtn.style.cssText = 'pointer-events:auto;touch-action:manipulation;padding:13px 22px;font-size:16px;font-weight:900;border-radius:12px;border:none;background:linear-gradient(135deg,#38bdf8,#0284c7);color:#082f49;cursor:pointer;box-shadow:0 6px 20px rgba(56,189,248,0.4);';
        miniDuelsBtn.addEventListener('click', () => this.onOpenMiniDuels?.());

        const playRow = document.createElement('div');
        playRow.style.cssText = 'display:flex;gap:12px;align-items:center;justify-content:center;flex-wrap:wrap;';
        playRow.append(this.playBtn, miniDuelsBtn);

        this.hubPanel.append(hubTop, this.mapVoteBox, this.modeVoteBox, this.weaponsBtn, playRow);

        // Võidu ekraan (pärast 5-min taimeri lõppu)
        this.winOverlay = document.createElement('div');
        this.winOverlay.style.cssText = 'display:none;position:absolute;inset:0;background:rgba(2,6,23,0.88);flex-direction:column;align-items:center;justify-content:center;pointer-events:auto;text-align:center;padding:20px;';
        this.winTitle = document.createElement('h1');
        this.winTitle.style.cssText = 'font-size:28px;color:#facc15;margin:0 0 8px;';
        this.winSub = document.createElement('p');
        this.winSub.style.cssText = 'color:#cbd5e1;margin:0 0 18px;';
        const backBtn = document.createElement('button');
        backBtn.textContent = '🏠 Back to GunHub';
        backBtn.style.cssText = 'padding:12px 24px;font-size:15px;font-weight:800;border-radius:10px;border:none;background:#38bdf8;color:#0f172a;cursor:pointer;';
        backBtn.addEventListener('click', onReturnHub);
        this.winOverlay.append(this.winTitle, this.winSub, backBtn);

        this.root.append(this.damageFlashEl, this.damageArcEl, this.crosshairEl, this.killPopupEl, this.timerEl, this.bannerEl, this.arenaTopBar, this.ammoBox, this.feedEl, this.hubPanel, this.winOverlay);
        document.body.appendChild(this.root);

        this.hpEl = this.root.querySelector('#gg-hp')!;
        this.hpBarFill = this.root.querySelector('#gg-hp-fill')!;
        this.playersEl = this.root.querySelector('#gg-players')!;
        this.hubPlayersEl = this.root.querySelector('#gg-hub-players')!;
        this.killsEl = this.root.querySelector('#gg-kills')!;
        this.weaponEl = this.root.querySelector('#gg-weapon')!;
        this.nextWeaponEl = this.root.querySelector('#gg-next')!;
    }

    public triggerHitmarker(): void {
        this.hitmarkerTimer = 0.14;
    }

    public showKillPopup(isHeadshot: boolean, streak: number): void {
        const reward = computeKillReward(isHeadshot, streak);
        const multiplier = Math.min(2.0, Math.pow(1.15, Math.max(1, streak) - 1));
        const bonusPct = Math.round((multiplier - 1) * 100);
        const bonusTag = bonusPct > 0 ? ` (+${bonusPct}%)` : '';
        const title = isHeadshot
            ? '<div style="font-size:18px;font-weight:900;color:#ef4444;">HEADSHOT</div>'
            : '<div style="font-size:18px;font-weight:900;color:#facc15;">KILL</div>';
        this.killPopupEl.innerHTML = `
            ${title}
            <div style="font-size:14px;font-weight:800;color:#4ade80;">+${reward}€${bonusTag}</div>
            <div style="font-size:13px;font-weight:800;color:#fb923c;">streak ${streak} 🔥</div>
        `;
        this.killPopupTimer = 1.6;
    }

    public triggerDamageFlash(): void {
        this.damageFlashTimer = 0.22;
    }

    public triggerDamageDirection(attackerX: number, attackerZ: number, playerX: number, playerZ: number, playerYaw: number): void {
        const dx = attackerX - playerX;
        const dz = attackerZ - playerZ;
        const worldAngle = Math.atan2(-dx, -dz);
        const rel = worldAngle - playerYaw;
        this.damageArcAngleDeg = -(rel * 180) / Math.PI;
        this.damageArcTimer = 0.9;
    }

    public showBanner(text: string): void {
        this.bannerEl.textContent = text;
        this.bannerTimer = 2.0;
    }

    public update(state: GameState, dt: number, hideCrosshair = false): void {
        const isArena = state.mode === 'arena';
        this.crosshairEl.style.display = isArena && !state.gameOver && !hideCrosshair ? 'block' : 'none';
        this.timerEl.style.display = isArena && !state.gameOver ? 'block' : 'none';
        this.arenaTopBar.style.display = isArena ? 'flex' : 'none';
        this.ammoBox.style.display = isArena && !state.gameOver ? 'block' : 'none';
        this.feedEl.style.display = isArena ? 'flex' : 'none';
        this.hubPanel.style.display = !isArena && !state.gameOver ? 'flex' : 'none';

        this.hitmarkerTimer = Math.max(0, this.hitmarkerTimer - dt);
        this.hitmarkerEl.style.opacity = this.hitmarkerTimer > 0 ? '1' : '0';

        this.killPopupTimer = Math.max(0, this.killPopupTimer - dt);
        this.killPopupEl.style.opacity = this.killPopupTimer > 0 ? '1' : '0';

        this.damageFlashTimer = Math.max(0, this.damageFlashTimer - dt);
        this.damageFlashEl.style.opacity = this.damageFlashTimer > 0 ? '1' : '0';

        this.damageArcTimer = Math.max(0, this.damageArcTimer - dt);
        this.damageArcEl.style.opacity = this.damageArcTimer > 0 ? String(Math.min(1, this.damageArcTimer * 1.4)) : '0';
        this.damageArcEl.style.transform = `translate(-50%,-50%) rotate(${this.damageArcAngleDeg}deg)`;

        this.bannerTimer = Math.max(0, this.bannerTimer - dt);
        this.bannerEl.style.opacity = this.bannerTimer > 0 ? '1' : '0';

        const secLeft = Math.max(0, Math.ceil(state.matchTimeRemainingSec));
        const mins = Math.floor(secLeft / 60);
        const secs = secLeft % 60;
        this.timerEl.textContent = `⏱️ ${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
        this.timerEl.style.color = secLeft <= 30 ? '#ef4444' : '#facc15';

        const pSec = Math.max(0, Math.ceil(state.phaseTimeRemainingSec));
        if (state.lobbyPhase === 'intermission') {
            this.hubPhaseEl.textContent = `⏳ INTERMISSION: 00:${String(pSec).padStart(2, '0')}`;
            this.mapVoteBox.style.display = 'none';
            this.modeVoteBox.style.display = 'none';
            this.playBtn.style.display = 'none';
        } else if (state.lobbyPhase === 'map_vote') {
            this.hubPhaseEl.textContent = `🗳️ MAP VOTE: 00:${String(pSec).padStart(2, '0')}`;
            this.mapVoteBox.style.display = 'flex';
            this.modeVoteBox.style.display = 'none';
            this.playBtn.style.display = 'none';
            for (const item of this.mapVoteButtons) {
                const m = MAP_CATALOG.find((x) => x.id === item.id)!;
                const picked = state.myVotedMap === item.id;
                item.countEl.textContent = String(state.mapVotes[item.id] ?? 0);
                item.btn.style.borderColor = picked ? '#22c55e' : m.color;
                item.btn.style.background = picked ? '#14532d' : '#1e293b';
            }
        } else if (state.lobbyPhase === 'pre_match') {
            const chosen = MAP_CATALOG.find((m) => m.id === state.selectedMapId)?.name ?? 'Areen';
            this.hubPhaseEl.textContent = `🎮 GAME MODE (${chosen}): 00:${String(pSec).padStart(2, '0')}`;
            this.mapVoteBox.style.display = 'none';
            this.modeVoteBox.style.display = 'flex';
            this.playBtn.style.display = 'none';
            for (const item of this.modeVoteButtons) {
                const m = GAME_MODE_CATALOG.find((x) => x.id === item.id)!;
                const picked = state.myVotedMode === item.id;
                item.countEl.textContent = String(state.modeVotes[item.id] ?? 0);
                item.btn.style.borderColor = picked ? '#22c55e' : m.color;
                item.btn.style.background = picked ? '#14532d' : '#1e293b';
            }
        } else {
            this.hubPhaseEl.textContent = `🔥 MATCH ACTIVE: ${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
            this.mapVoteBox.style.display = 'none';
            this.modeVoteBox.style.display = 'none';
            this.playBtn.style.display = 'block';
        }

        const serverText = `${state.realPlayerCount}/${state.maxPlayers} · ${state.npcCount} NPC · 💰 ${state.money}€`;
        this.playersEl.textContent = serverText;
        this.hubPlayersEl.textContent = serverText;

        const hpVal = Math.max(0, Math.round(state.playerHp));
        this.hpEl.textContent = `${hpVal}`;
        const hpColor = state.playerHp > 40 ? '#4ade80' : '#ef4444';
        this.hpEl.style.color = hpColor;
        this.hpBarFill.style.width = `${Math.max(0, Math.min(100, (state.playerHp / state.playerMaxHp) * 100))}%`;
        this.hpBarFill.style.background = hpColor;
        this.killsEl.textContent = `${state.playerKills}`;

        this.leaderEl.innerHTML = `<div style="color:#94a3b8;font-weight:800;margin-bottom:2px;">🏆 LEADERBOARD</div>` +
            state.leaderboard.slice(0, 3).map((e, i) =>
                `<div style="color:${e.isLocal ? '#facc15' : '#e2e8f0'};font-weight:${e.isLocal ? '800' : '600'};">${i + 1}. ${e.name}: ${e.kills}</div>`,
            ).join('');

        const current = WEAPON_CATALOG[state.playerWeaponIndex];
        const next = WEAPON_CATALOG[state.playerWeaponIndex + 1];
        const rMeta = RARITY_META[current.rarity];
        this.weaponEl.textContent = `${current.name} (${state.playerWeaponIndex + 1}/${WEAPON_CATALOG.length})`;
        this.weaponEl.style.color = rMeta.color;
        this.nextWeaponEl.textContent = next ? `${next.name}` : 'MAX LEVEL!';

        const utilDef = UTILITY_CATALOG.find((u) => u.id === state.equippedUtilityId) ?? UTILITY_CATALOG[0];
        if (state.utilityCooldownSec > 0) {
            this.utilityEl.textContent = `${utilDef.icon} ${utilDef.name}: ⏳ ${Math.ceil(state.utilityCooldownSec)}s`;
            this.utilityEl.style.color = '#94a3b8';
        } else {
            const slotHint = state.activeSlot === 2 ? 'SELECTED · FIRE' : 'READY [G / 2]';
            this.utilityEl.textContent = `${utilDef.icon} ${utilDef.name}: ${slotHint}`;
            this.utilityEl.style.color = state.activeSlot === 2 ? '#facc15' : '#4ade80';
        }

        if (state.isReloading) {
            const pct = Math.round(state.reloadProgress * 100);
            this.ammoCountEl.textContent = `RELOADING... ${pct}%`;
            this.ammoCountEl.style.color = '#38bdf8';
            this.ammoSubEl.textContent = 'Changing Magazine';
        } else {
            this.ammoCountEl.textContent = `${state.ammoInMag} / ${current.magSize}`;
            this.ammoCountEl.style.color = state.ammoInMag <= 3 ? '#ef4444' : '#facc15';
            this.ammoSubEl.textContent = 'Ammo (R = Reload · 1 = Weapon)';
        }

        this.feedEl.innerHTML = state.lastKillFeed
            .map((line) => `<div style="background:rgba(15,23,42,0.72);padding:3px 8px;border-radius:6px;">${line}</div>`)
            .join('');

        if (state.gameOver) {
            this.winOverlay.style.display = 'flex';
            this.winTitle.textContent = `🏆 TIME'S UP! WINNER: ${state.winnerName ?? 'You'}!`;
            this.winSub.textContent = `Your kills: ${state.playerKills}`;
        } else {
            this.winOverlay.style.display = 'none';
        }
    }

    public destroy(): void {
        this.root.remove();
    }
}
