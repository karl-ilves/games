import { UTILITY_CATALOG, WEAPON_CATALOG } from '../catalog';
import { GameState, UtilityId } from '../types';

/**
 * Dedicated HUD & overlays for Mini Duels:
 * - 2s GUN GAME intro splash with gun shooting target
 * - Top score + timer bar (Your Team | Timer | Enemy Team)
 * - 20s Weapon -> Utility loadout picker
 * - Round WIN / LOSS banner
 */
export class DuelHUD {
    private root: HTMLDivElement;
    private splashEl: HTMLDivElement;
    private topBar: HTMLDivElement;
    private yourScoreEl: HTMLDivElement;
    private timerEl: HTMLDivElement;
    private enemyScoreEl: HTMLDivElement;
    private loadoutEl: HTMLDivElement;
    private loadoutTitle: HTMLDivElement;
    private loadoutGrid: HTMLDivElement;
    private resultEl: HTMLDivElement;

    constructor() {
        this.root = document.createElement('div');
        this.root.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:55;font-family:system-ui,sans-serif;color:#f8fafc;';

        // 2-second intro splash
        this.splashEl = document.createElement('div');
        this.splashEl.style.cssText = 'display:none;position:absolute;inset:0;background:#020617;flex-direction:column;align-items:center;justify-content:center;gap:28px;pointer-events:auto;';
        this.splashEl.innerHTML = `
            <div style="font-size:46px;font-weight:900;letter-spacing:4px;color:#38bdf8;text-shadow:0 0 28px rgba(56,189,248,0.7);">GUN GAME</div>
            <div style="display:flex;align-items:center;gap:40px;font-size:38px;">
                <span style="display:inline-block;animation:ggShoot 0.35s infinite alternate;">🔫</span>
                <span style="font-size:22px;color:#facc15;font-weight:900;">━━━▶</span>
                <span style="display:inline-block;">🎯</span>
            </div>
            <style>@keyframes ggShoot{from{transform:translateX(0)}to{transform:translateX(-8px) rotate(-6deg)}}</style>
        `;

        // Top score & timer bar
        this.topBar = document.createElement('div');
        this.topBar.style.cssText = 'display:none;position:absolute;top:14px;left:50%;transform:translateX(-50%);background:rgba(15,23,42,0.88);border:1px solid rgba(56,189,248,0.45);border-radius:14px;padding:8px 22px;gap:26px;align-items:center;backdrop-filter:blur(8px);';
        this.yourScoreEl = document.createElement('div');
        this.yourScoreEl.style.cssText = 'text-align:center;font-weight:900;color:#38bdf8;font-size:15px;';
        this.timerEl = document.createElement('div');
        this.timerEl.style.cssText = 'font-size:22px;font-weight:900;color:#facc15;min-width:64px;text-align:center;';
        this.enemyScoreEl = document.createElement('div');
        this.enemyScoreEl.style.cssText = 'text-align:center;font-weight:900;color:#ef4444;font-size:15px;';
        this.topBar.append(this.yourScoreEl, this.timerEl, this.enemyScoreEl);

        // 20s Loadout picker
        this.loadoutEl = document.createElement('div');
        this.loadoutEl.style.cssText = 'display:none;position:absolute;inset:0;background:rgba(2,6,23,0.75);flex-direction:column;align-items:center;justify-content:center;gap:14px;pointer-events:auto;padding:20px;';
        this.loadoutTitle = document.createElement('div');
        this.loadoutTitle.style.cssText = 'font-size:22px;font-weight:900;color:#38bdf8;';
        this.loadoutGrid = document.createElement('div');
        this.loadoutGrid.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px;justify-content:center;max-width:620px;';
        this.loadoutEl.append(this.loadoutTitle, this.loadoutGrid);

        // Round result banner (WIN / LOSS)
        this.resultEl = document.createElement('div');
        this.resultEl.style.cssText = 'display:none;position:absolute;inset:0;align-items:center;justify-content:center;font-size:64px;font-weight:900;letter-spacing:6px;text-shadow:0 6px 30px rgba(0,0,0,0.85);';

        this.root.append(this.splashEl, this.topBar, this.loadoutEl, this.resultEl);
        document.body.appendChild(this.root);
    }

    public showSplash(onDone: () => void): void {
        this.splashEl.style.display = 'flex';
        setTimeout(() => {
            this.splashEl.style.display = 'none';
            onDone();
        }, 2000);
    }

    public showTopBar(yourScore: number, enemyScore: number, secLeft: number, phaseLabel?: string): void {
        this.topBar.style.display = 'flex';
        this.yourScoreEl.innerHTML = `<div style="font-size:20px;">${yourScore}</div><div style="font-size:11px;opacity:0.85;">Your Team</div>`;
        this.timerEl.textContent = phaseLabel ? `${phaseLabel} ${Math.ceil(secLeft)}s` : `${Math.ceil(secLeft)}s`;
        this.enemyScoreEl.innerHTML = `<div style="font-size:20px;">${enemyScore}</div><div style="font-size:11px;opacity:0.85;">Enemy</div>`;
    }

    public showWeaponPicker(state: GameState, onPick: (weaponIdx: number, utilityId: UtilityId) => void): void {
        this.loadoutEl.style.display = 'flex';
        this.loadoutTitle.textContent = 'Choose Your Weapon';
        this.loadoutGrid.innerHTML = '';

        const unlockedW: number[] = (state as any).unlockedWeaponIndices || (state as any).unlockedWeapons || [0];
        WEAPON_CATALOG.forEach((w, idx) => {
            if (!unlockedW.includes(idx)) return;
            const btn = document.createElement('button');
            btn.textContent = w.name;
            btn.style.cssText = 'padding:12px 18px;border:none;border-radius:10px;background:#1e293b;color:#f8fafc;border:1px solid #38bdf8;font-weight:800;font-size:14px;cursor:pointer;';
            btn.addEventListener('click', () => this.showUtilityPicker(state, idx, onPick));
            this.loadoutGrid.appendChild(btn);
        });
    }

    private showUtilityPicker(state: GameState, weaponIdx: number, onPick: (weaponIdx: number, utilityId: UtilityId) => void): void {
        this.loadoutTitle.textContent = 'Choose Your Utility';
        this.loadoutGrid.innerHTML = '';

        const unlockedU: string[] = (state as any).unlockedUtilities || ['grenade', 'medkit', 'smoke', 'molotov', 'flashbang'];
        UTILITY_CATALOG.forEach((u) => {
            if (!unlockedU.includes(u.id)) return;
            const btn = document.createElement('button');
            btn.textContent = `${u.icon} ${u.name}`;
            btn.style.cssText = 'padding:12px 18px;border:none;border-radius:10px;background:#1e293b;color:#f8fafc;border:1px solid #facc15;font-weight:800;font-size:14px;cursor:pointer;';
            btn.addEventListener('click', () => {
                this.hideLoadout();
                onPick(weaponIdx, u.id);
            });
            this.loadoutGrid.appendChild(btn);
        });
    }

    public hideLoadout(): void {
        this.loadoutEl.style.display = 'none';
    }

    public showRoundResult(won: boolean): void {
        this.resultEl.style.display = 'flex';
        this.resultEl.style.color = won ? '#22c55e' : '#ef4444';
        this.resultEl.textContent = won ? 'WIN' : 'LOSS';
        setTimeout(() => {
            this.resultEl.style.display = 'none';
        }, 2500);
    }

    public hideAll(): void {
        this.splashEl.style.display = 'none';
        this.topBar.style.display = 'none';
        this.loadoutEl.style.display = 'none';
        this.resultEl.style.display = 'none';
    }
}
