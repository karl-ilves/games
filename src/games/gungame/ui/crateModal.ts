import { CRATE_CATALOG, RARITY_META, UTILITY_CATALOG, WEAPON_CATALOG } from '../catalog';
import { CrateDef, GameState, UtilityId, WeaponDef, WeaponRarity } from '../types';

export class WeaponsCrateModal {
    private overlay: HTMLDivElement;
    private cratesRow: HTMLDivElement;
    private weaponsGrid: HTMLDivElement;
    private statsPanel: HTMLDivElement;
    private spinnerBox: HTMLDivElement;
    private spinnerStrip: HTMLDivElement;
    private resultLabel: HTMLDivElement;
    private weaponsTitleEl: HTMLDivElement;
    private tabWeaponsBtn: HTMLButtonElement;
    private tabUtilsBtn: HTMLButtonElement;
    private activeTab: 'weapons' | 'utilities' = 'weapons';
    private inspectedWeaponIdx: number;
    private inspectedUtilityId: UtilityId;
    private isSpinning = false;

    constructor(
        private state: GameState,
        private onWeaponUnlockedOrSelected: () => void,
        private onCrateTick?: () => void,
        private onCrateWin?: () => void,
    ) {
        this.inspectedWeaponIdx = state.selectedStartWeaponIndex;
        this.inspectedUtilityId = state.equippedUtilityId;
        this.overlay = document.createElement('div');
        this.overlay.style.cssText = 'display:none;position:fixed;inset:0;background:rgba(2,6,23,0.9);backdrop-filter:blur(8px);z-index:40;align-items:center;justify-content:center;padding:12px;font-family:system-ui,sans-serif;color:#f8fafc;';

        const card = document.createElement('div');
        card.style.cssText = 'width:100%;max-width:920px;max-height:92vh;overflow-y:auto;background:#0f172a;border:1.5px solid rgba(56,189,248,0.45);border-radius:16px;padding:16px;box-shadow:0 20px 60px rgba(0,0,0,0.7);';

        const header = document.createElement('div');
        header.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;';
        header.innerHTML = '<h2 style="margin:0;font-size:19px;color:#facc15;">🔫 WEAPONS, UTILITIES & CRATES</h2>';
        const closeBtn = document.createElement('button');
        closeBtn.textContent = '✕';
        closeBtn.style.cssText = 'background:#1e293b;border:1px solid #334155;color:#f8fafc;width:34px;height:34px;border-radius:8px;cursor:pointer;font-weight:800;';
        closeBtn.addEventListener('click', () => this.close());
        header.appendChild(closeBtn);

        // Category tabs: WEAPONS | UTILITIES
        const tabRow = document.createElement('div');
        tabRow.style.cssText = 'display:flex;gap:8px;margin-bottom:12px;';
        this.tabWeaponsBtn = document.createElement('button');
        this.tabWeaponsBtn.textContent = '🔫 WEAPONS';
        this.tabWeaponsBtn.style.cssText = 'padding:8px 18px;border-radius:10px;border:2px solid #facc15;background:#422006;color:#facc15;font-weight:900;font-size:13px;cursor:pointer;';
        this.tabUtilsBtn = document.createElement('button');
        this.tabUtilsBtn.textContent = '💣 UTILITIES';
        this.tabUtilsBtn.style.cssText = 'padding:8px 18px;border-radius:10px;border:2px solid #334155;background:#1e293b;color:#cbd5e1;font-weight:900;font-size:13px;cursor:pointer;';
        this.tabWeaponsBtn.addEventListener('click', () => this.switchTab('weapons'));
        this.tabUtilsBtn.addEventListener('click', () => this.switchTab('utilities'));
        tabRow.append(this.tabWeaponsBtn, this.tabUtilsBtn);

        const crateTitle = document.createElement('div');
        crateTitle.textContent = 'CRATES (Higher tier crates give rarer drops!)';
        crateTitle.style.cssText = 'font-size:12px;font-weight:800;color:#38bdf8;margin-bottom:8px;';

        this.cratesRow = document.createElement('div');
        this.cratesRow.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;margin-bottom:12px;';

        this.spinnerBox = document.createElement('div');
        this.spinnerBox.style.cssText = 'display:none;position:relative;overflow:hidden;height:86px;background:#020617;border:2px solid #facc15;border-radius:12px;margin-bottom:12px;';
        const centerLine = document.createElement('div');
        centerLine.style.cssText = 'position:absolute;left:50%;top:0;bottom:0;width:3px;background:#ef4444;z-index:5;transform:translateX(-50%);';
        this.spinnerStrip = document.createElement('div');
        this.spinnerStrip.style.cssText = 'display:flex;align-items:center;height:100%;gap:8px;will-change:transform;';
        this.spinnerBox.append(centerLine, this.spinnerStrip);

        this.resultLabel = document.createElement('div');
        this.resultLabel.style.cssText = 'display:none;text-align:center;font-size:15px;font-weight:900;color:#4ade80;margin-bottom:10px;';

        const bodySplit = document.createElement('div');
        bodySplit.style.cssText = 'display:flex;gap:14px;flex-wrap:wrap;align-items:flex-start;';

        const leftWrap = document.createElement('div');
        leftWrap.style.cssText = 'flex:1 1 420px;';
        this.weaponsTitleEl = document.createElement('div');
        this.weaponsTitleEl.textContent = 'ALL 20 WEAPONS (Click a weapon for stats)';
        this.weaponsTitleEl.style.cssText = 'font-size:12px;font-weight:800;color:#94a3b8;margin-bottom:8px;';
        this.weaponsGrid = document.createElement('div');
        this.weaponsGrid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(125px,1fr));gap:8px;';
        leftWrap.append(this.weaponsTitleEl, this.weaponsGrid);

        this.statsPanel = document.createElement('div');
        this.statsPanel.style.cssText = 'flex:0 0 250px;width:100%;max-width:270px;background:#1e293b;border:1.5px solid #38bdf8;border-radius:14px;padding:14px;';

        bodySplit.append(leftWrap, this.statsPanel);
        card.append(header, tabRow, crateTitle, this.cratesRow, this.spinnerBox, this.resultLabel, bodySplit);
        this.overlay.appendChild(card);
        document.body.appendChild(this.overlay);

        this.renderCrates();
        this.renderItems();
        this.renderStatsPanel();
    }

    private switchTab(tab: 'weapons' | 'utilities'): void {
        if (this.isSpinning) return;
        this.activeTab = tab;
        this.tabWeaponsBtn.style.borderColor = tab === 'weapons' ? '#facc15' : '#334155';
        this.tabWeaponsBtn.style.background = tab === 'weapons' ? '#422006' : '#1e293b';
        this.tabWeaponsBtn.style.color = tab === 'weapons' ? '#facc15' : '#cbd5e1';

        this.tabUtilsBtn.style.borderColor = tab === 'utilities' ? '#a855f7' : '#334155';
        this.tabUtilsBtn.style.background = tab === 'utilities' ? '#3b0764' : '#1e293b';
        this.tabUtilsBtn.style.color = tab === 'utilities' ? '#d8b4fe' : '#cbd5e1';

        this.weaponsTitleEl.textContent = tab === 'weapons'
            ? 'ALL 20 WEAPONS (Click a weapon for stats)'
            : 'UTILITIES (30s CD · Medkit 60s CD · Use with G or 2 + Fire)';
        this.resultLabel.style.display = 'none';
        this.spinnerBox.style.display = 'none';
        this.renderItems();
        this.renderStatsPanel();
    }

    public open(): void {
        this.renderCrates();
        this.renderItems();
        this.renderStatsPanel();
        this.overlay.style.display = 'flex';
    }

    public close(): void {
        if (this.isSpinning) return;
        this.overlay.style.display = 'none';
    }

    private renderCrates(): void {
        this.cratesRow.innerHTML = '';
        for (const crate of CRATE_CATALOG) {
            const canAfford = this.state.money >= crate.price;
            const btn = document.createElement('button');
            btn.style.cssText = `background:linear-gradient(135deg,#1e293b,#0f172a);border:1.5px solid ${canAfford ? crate.color : '#334155'};border-radius:12px;padding:10px;color:#f8fafc;cursor:${canAfford ? 'pointer' : 'not-allowed'};text-align:left;opacity:${canAfford ? '1' : '0.6'};`;
            btn.innerHTML = `
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                    <span style="font-weight:900;font-size:13px;color:${crate.color};">${crate.name}</span>
                    <span style="font-weight:900;font-size:12px;color:${canAfford ? '#4ade80' : '#ef4444'};">${crate.price}€</span>
                </div>
                <div style="font-size:11px;color:#cbd5e1;margin-top:3px;">🔒 ${crate.lockLabel}</div>
            `;
            btn.addEventListener('click', () => this.openCrate(crate));
            this.cratesRow.appendChild(btn);
        }
    }

    private pickWeaponForCrate(crate: CrateDef): WeaponDef {
        const entries = Object.entries(crate.rarityWeights) as [WeaponRarity, number][];
        const total = entries.reduce((sum, [, w]) => sum + w, 0);
        let roll = Math.random() * total;
        let chosenRarity: WeaponRarity = 'common';
        for (const [r, weight] of entries) {
            roll -= weight;
            if (roll <= 0) {
                chosenRarity = r;
                break;
            }
        }
        const pool = WEAPON_CATALOG.filter((w) => w.rarity === chosenRarity);
        return pool[Math.floor(Math.random() * pool.length)] ?? WEAPON_CATALOG[0];
    }

    private openCrate(crate: CrateDef): void {
        if (this.isSpinning) return;
        if (this.state.money < crate.price) {
            this.resultLabel.innerHTML = `<span style="color:#ef4444;">Pole piisavalt raha! Vaja ${crate.price}€ (Sul on ${this.state.money}€).</span>`;
            this.resultLabel.style.display = 'block';
            return;
        }
        this.state.money -= crate.price;
        this.renderCrates();
        this.onWeaponUnlockedOrSelected();
        this.isSpinning = true;
        this.resultLabel.style.display = 'none';
        this.spinnerBox.style.display = 'block';
        this.spinnerStrip.style.transition = 'none';
        this.spinnerStrip.style.transform = 'translateX(0px)';

        const isUtilTab = this.activeTab === 'utilities';
        const wonWeapon = this.pickWeaponForCrate(crate);
        const wonUtil = UTILITY_CATALOG[Math.floor(Math.random() * UTILITY_CATALOG.length)];
        const totalSlots = 38;
        const winSlot = 31;
        this.spinnerStrip.innerHTML = '';

        for (let i = 0; i < totalSlots; i++) {
            if (isUtilTab) {
                const u = i === winSlot ? wonUtil : UTILITY_CATALOG[Math.floor(Math.random() * UTILITY_CATALOG.length)];
                const item = document.createElement('div');
                item.style.cssText = `min-width:112px;height:66px;background:#1e293b;border:2px solid ${u.color};border-radius:8px;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:11px;font-weight:800;padding:4px;text-align:center;`;
                item.innerHTML = `<span style="font-size:18px;">${u.icon}</span><span style="color:#f8fafc;">${u.name}</span><span style="color:${u.color};font-size:10px;">${u.cooldownSec}s CD</span>`;
                this.spinnerStrip.appendChild(item);
            } else {
                const w = i === winSlot ? wonWeapon : this.pickWeaponForCrate(crate);
                const rMeta = RARITY_META[w.rarity];
                const item = document.createElement('div');
                item.style.cssText = `min-width:112px;height:66px;background:#1e293b;border:2px solid ${rMeta.color};border-radius:8px;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:11px;font-weight:800;padding:4px;text-align:center;`;
                item.innerHTML = `<span style="font-size:18px;">🔫</span><span style="color:#f8fafc;">${w.name}</span><span style="color:${rMeta.color};font-size:10px;">${rMeta.label}</span>`;
                this.spinnerStrip.appendChild(item);
            }
        }

        const slotWidth = 120;
        const boxWidth = this.spinnerBox.clientWidth || 560;
        const targetOffset = winSlot * slotWidth - boxWidth / 2 + 56;

        let tickCount = 0;
        const tickInterval = setInterval(() => {
            tickCount += 1;
            if (tickCount <= 22) {
                this.onCrateTick?.();
            }
        }, 145);

        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                this.spinnerStrip.style.transition = 'transform 3.4s cubic-bezier(0.12, 0.85, 0.18, 1)';
                this.spinnerStrip.style.transform = `translateX(-${targetOffset}px)`;
            });
        });

        setTimeout(() => {
            clearInterval(tickInterval);
            this.isSpinning = false;
            this.onCrateWin?.();

            if (isUtilTab) {
                if (!this.state.unlockedUtilityIds.includes(wonUtil.id)) {
                    this.state.unlockedUtilityIds.push(wonUtil.id);
                }
                this.inspectedUtilityId = wonUtil.id;
                this.resultLabel.innerHTML = `🎉 UNLOCKED: <span style="color:${wonUtil.color};">${wonUtil.icon} ${wonUtil.name}</span>!`;
            } else {
                if (!this.state.unlockedWeaponIds.includes(wonWeapon.id)) {
                    this.state.unlockedWeaponIds.push(wonWeapon.id);
                }
                const idx = WEAPON_CATALOG.findIndex((w) => w.id === wonWeapon.id);
                if (idx >= 0) this.inspectedWeaponIdx = idx;

                const rMeta = RARITY_META[wonWeapon.rarity];
                this.resultLabel.innerHTML = `🎉 UNLOCKED: <span style="color:${rMeta.color};">${wonWeapon.name} (${rMeta.label})</span>!`;
            }
            this.resultLabel.style.display = 'block';
            this.renderItems();
            this.renderStatsPanel();
            this.onWeaponUnlockedOrSelected();
        }, 3550);
    }

    private renderItems(): void {
        this.weaponsGrid.innerHTML = '';
        if (this.activeTab === 'utilities') {
            for (const u of UTILITY_CATALOG) {
                const unlocked = this.state.unlockedUtilityIds.includes(u.id);
                const equipped = u.id === this.state.equippedUtilityId;
                const inspected = u.id === this.inspectedUtilityId;

                const card = document.createElement('button');
                card.style.cssText = `padding:9px 7px;border-radius:10px;border:2px solid ${inspected ? '#ffffff' : equipped ? '#facc15' : u.color};background:${unlocked ? '#1e293b' : '#0b1120'};color:${unlocked ? '#f8fafc' : '#64748b'};cursor:pointer;text-align:center;opacity:${unlocked ? '1' : '0.68'};`;
                card.innerHTML = `
                    <div style="font-size:10px;font-weight:900;color:${u.color};text-transform:uppercase;">${u.cooldownSec}s CD</div>
                    <div style="font-size:20px;margin:3px 0;">${unlocked ? u.icon : '🔒'}</div>
                    <div style="font-weight:800;font-size:11px;">${u.name}</div>
                    <div style="font-size:10px;color:#94a3b8;margin-top:2px;">${equipped ? 'EQUIPPED' : unlocked ? 'View' : 'Locked'}</div>
                `;
                card.addEventListener('click', () => {
                    this.inspectedUtilityId = u.id;
                    this.renderItems();
                    this.renderStatsPanel();
                });
                this.weaponsGrid.appendChild(card);
            }
            return;
        }

        WEAPON_CATALOG.forEach((w, idx) => {
            const unlocked = this.state.unlockedWeaponIds.includes(w.id);
            const equipped = idx === this.state.selectedStartWeaponIndex;
            const inspected = idx === this.inspectedWeaponIdx;
            const rMeta = RARITY_META[w.rarity];

            const card = document.createElement('button');
            card.style.cssText = `padding:9px 7px;border-radius:10px;border:2px solid ${inspected ? '#ffffff' : equipped ? '#facc15' : rMeta.color};background:${unlocked ? '#1e293b' : '#0b1120'};color:${unlocked ? '#f8fafc' : '#64748b'};cursor:pointer;text-align:center;opacity:${unlocked ? '1' : '0.68'};`;
            card.innerHTML = `
                <div style="font-size:10px;font-weight:900;color:${rMeta.color};text-transform:uppercase;">${rMeta.label}</div>
                <div style="font-size:18px;margin:2px 0;">${unlocked ? '🔫' : '🔒'}</div>
                <div style="font-weight:800;font-size:11px;">${w.name}</div>
                <div style="font-size:10px;color:#94a3b8;margin-top:2px;">${equipped ? 'EQUIPPED' : unlocked ? 'View' : 'Locked'}</div>
            `;
            card.addEventListener('click', () => {
                this.inspectedWeaponIdx = idx;
                this.renderItems();
                this.renderStatsPanel();
            });
            this.weaponsGrid.appendChild(card);
        });
    }

    private renderStatsPanel(): void {
        if (this.activeTab === 'utilities') {
            const u = UTILITY_CATALOG.find((x) => x.id === this.inspectedUtilityId) ?? UTILITY_CATALOG[0];
            const unlocked = this.state.unlockedUtilityIds.includes(u.id);
            const equipped = u.id === this.state.equippedUtilityId;

            this.statsPanel.innerHTML = `
                <div style="font-size:11px;font-weight:900;color:${u.color};text-transform:uppercase;">UTILITY · ${u.cooldownSec}s COOLDOWN</div>
                <div style="font-size:20px;font-weight:900;margin:4px 0 10px;">${u.icon} ${u.name}</div>
                <p style="font-size:12px;color:#cbd5e1;line-height:1.45;margin:0 0 12px;">${u.description}</p>
                <div style="font-size:11px;color:#94a3b8;margin-bottom:10px;">Controls: Press <b>G</b> or press <b>2 + Fire</b></div>
                <button id="gg-equip-util-btn" style="width:100%;padding:10px;border-radius:10px;border:none;font-weight:900;font-size:14px;cursor:${unlocked ? 'pointer' : 'not-allowed'};background:${!unlocked ? '#334155' : equipped ? '#22c55e' : '#a855f7'};color:${!unlocked ? '#94a3b8' : '#ffffff'};">
                    ${!unlocked ? 'LOCKED 🔒' : equipped ? 'EQUIPPED ✓' : 'EQUIP'}
                </button>
            `;
            const btn = this.statsPanel.querySelector('#gg-equip-util-btn');
            if (btn && unlocked && !equipped) {
                btn.addEventListener('click', () => {
                    this.state.equippedUtilityId = u.id;
                    this.renderItems();
                    this.renderStatsPanel();
                    this.onWeaponUnlockedOrSelected();
                });
            }
            return;
        }

        const w = WEAPON_CATALOG[this.inspectedWeaponIdx] ?? WEAPON_CATALOG[0];
        const unlocked = this.state.unlockedWeaponIds.includes(w.id);
        const equipped = this.inspectedWeaponIdx === this.state.selectedStartWeaponIndex;
        const rMeta = RARITY_META[w.rarity];

        const dmgPct = Math.min(100, Math.round((w.damage / 125) * 100));
        const reloadPct = Math.min(100, Math.round(((2400 - w.reloadTimeMs) / 1400) * 100));
        const walkPct = w.category === 'pistol' || w.category === 'golden' ? 95 : w.category === 'smg' ? 88 : w.category === 'shotgun' ? 75 : w.category === 'rifle' ? 78 : 62;
        const firePct = Math.min(100, Math.round(((1200 - w.fireRateMs) / 1130) * 100));

        const bar = (label: string, pct: number, color: string) => `
            <div style="margin-bottom:9px;">
                <div style="display:flex;justify-content:space-between;font-size:11px;font-weight:700;margin-bottom:3px;">
                    <span>${label}</span><span>${pct}%</span>
                </div>
                <div style="width:100%;height:7px;background:#0f172a;border-radius:999px;overflow:hidden;">
                    <div style="width:${pct}%;height:100%;background:${color};"></div>
                </div>
            </div>
        `;

        this.statsPanel.innerHTML = `
            <div style="font-size:11px;font-weight:900;color:${rMeta.color};text-transform:uppercase;">${rMeta.label}</div>
            <div style="font-size:18px;font-weight:900;margin:2px 0 12px;">${w.name}</div>
            ${bar('Damage', dmgPct, '#ef4444')}
            ${bar('Reload Speed', reloadPct, '#38bdf8')}
            ${bar('Walk Speed', walkPct, '#4ade80')}
            ${bar('Shooting Speed', firePct, '#facc15')}
            <button id="gg-equip-btn" style="width:100%;margin-top:8px;padding:10px;border-radius:10px;border:none;font-weight:900;font-size:14px;cursor:${unlocked ? 'pointer' : 'not-allowed'};background:${!unlocked ? '#334155' : equipped ? '#22c55e' : '#38bdf8'};color:${!unlocked ? '#94a3b8' : '#020617'};">
                ${!unlocked ? 'LOCKED 🔒' : equipped ? 'EQUIPPED ✓' : 'EQUIP'}
            </button>
        `;

        const equipBtn = this.statsPanel.querySelector('#gg-equip-btn');
        if (equipBtn && unlocked && !equipped) {
            equipBtn.addEventListener('click', () => {
                this.state.selectedStartWeaponIndex = this.inspectedWeaponIdx;
                this.renderItems();
                this.renderStatsPanel();
                this.onWeaponUnlockedOrSelected();
            });
        }
    }

    public destroy(): void {
        this.overlay.remove();
    }
}
