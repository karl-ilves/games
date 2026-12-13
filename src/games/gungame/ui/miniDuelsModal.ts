import { supabase } from '../../../lib/supabase';

export type DuelMode = '1v1' | '2v2' | '3v3';

export interface DuelMatchConfig {
    mode: DuelMode;
    teamSize: number;
    realPlayers: string[];
}

/**
 * Mini Duels matchmaking modal (1v1, 2v2, 3v3).
 * Searches for real players across servers; at 37s fills remaining slots with realistic NPCs.
 */
export class MiniDuelsModal {
    private el: HTMLDivElement;
    private menuBox: HTMLDivElement;
    private searchBox: HTMLDivElement;
    private searchText: HTMLDivElement;
    private timer: any = null;
    private elapsed = 0;
    private activeMode: DuelMode | null = null;
    private channel: any = null;
    private onStartDuel: (cfg: DuelMatchConfig) => void;

    constructor(localName: string, onStartDuel: (cfg: DuelMatchConfig) => void) {
        this.onStartDuel = onStartDuel;

        this.el = document.createElement('div');
        this.el.style.cssText = 'display:none;position:fixed;inset:0;z-index:70;background:rgba(2,6,23,0.85);align-items:center;justify-content:center;font-family:system-ui,sans-serif;pointer-events:auto;';

        const card = document.createElement('div');
        card.style.cssText = 'background:#0f172a;border:1px solid rgba(56,189,248,0.45);border-radius:16px;padding:24px 28px;min-width:300px;max-width:90vw;text-align:center;color:#f8fafc;box-shadow:0 12px 40px rgba(0,0,0,0.6);';

        const title = document.createElement('h2');
        title.textContent = '⚔️ Mini Duels';
        title.style.cssText = 'margin:0 0 14px;font-size:22px;color:#38bdf8;';
        card.appendChild(title);

        this.menuBox = document.createElement('div');
        this.menuBox.style.cssText = 'display:flex;flex-direction:column;gap:10px;';

        (['1v1', '2v2', '3v3'] as DuelMode[]).forEach((mode) => {
            const btn = document.createElement('button');
            btn.textContent = `${mode} Duel`;
            btn.style.cssText = 'padding:12px 20px;border:none;border-radius:10px;background:linear-gradient(135deg,#38bdf8,#0284c7);color:#082f49;font-weight:900;font-size:15px;cursor:pointer;';
            btn.addEventListener('click', () => this.startSearch(mode, localName));
            this.menuBox.appendChild(btn);
        });

        const closeBtn = document.createElement('button');
        closeBtn.textContent = 'Cancel';
        closeBtn.style.cssText = 'margin-top:6px;padding:9px 16px;border:1px solid rgba(148,163,184,0.35);border-radius:8px;background:transparent;color:#cbd5e1;font-weight:700;cursor:pointer;';
        closeBtn.addEventListener('click', () => this.close());
        this.menuBox.appendChild(closeBtn);

        this.searchBox = document.createElement('div');
        this.searchBox.style.cssText = 'display:none;flex-direction:column;gap:14px;align-items:center;';
        this.searchText = document.createElement('div');
        this.searchText.style.cssText = 'font-size:16px;font-weight:700;color:#e2e8f0;line-height:1.4;';
        const cancelSearchBtn = document.createElement('button');
        cancelSearchBtn.textContent = 'Cancel Search';
        cancelSearchBtn.style.cssText = 'padding:9px 18px;border:none;border-radius:8px;background:#ef4444;color:#fff;font-weight:800;cursor:pointer;';
        cancelSearchBtn.addEventListener('click', () => this.close());
        this.searchBox.append(this.searchText, cancelSearchBtn);

        card.append(this.menuBox, this.searchBox);
        this.el.appendChild(card);
        document.body.appendChild(this.el);
    }

    public open(): void {
        this.menuBox.style.display = 'flex';
        this.searchBox.style.display = 'none';
        this.el.style.display = 'flex';
    }

    public close(): void {
        this.stopSearch();
        this.el.style.display = 'none';
    }

    private startSearch(mode: DuelMode, localName: string): void {
        this.stopSearch();
        this.activeMode = mode;
        this.elapsed = 0;
        this.menuBox.style.display = 'none';
        this.searchBox.style.display = 'flex';

        const teamSize = mode === '1v1' ? 1 : mode === '2v2' ? 2 : 3;
        const needed = teamSize * 2;
        const foundPlayers = new Set<string>([localName]);

        if (supabase) {
            this.channel = supabase.channel('gungame_mini_duels_lobby', { config: { presence: { key: localName } } });
            this.channel
                .on('presence', { event: 'sync' }, () => {
                    const state = this.channel?.presenceState?.() || {};
                    for (const key of Object.keys(state)) {
                        const entries = state[key] as any[];
                        if (entries?.some((e) => e.mode === mode)) {
                            foundPlayers.add(key);
                        }
                    }
                    if (foundPlayers.size >= needed) {
                        this.finishSearch(mode, teamSize, Array.from(foundPlayers));
                    }
                })
                .subscribe(async (status: string) => {
                    if (status === 'SUBSCRIBED') {
                        await this.channel?.track({ name: localName, mode, ts: Date.now() });
                    }
                });
        }

        const updateLabel = () => {
            if (this.elapsed < 10) {
                this.searchText.textContent = `Searching for players (${mode})... ${this.elapsed}s`;
            } else {
                this.searchText.textContent = `Searching for players (${mode})... ${this.elapsed}s\n(NPCs will join at 37s)`;
            }
        };
        updateLabel();

        this.timer = setInterval(() => {
            this.elapsed += 1;
            updateLabel();
            if (this.elapsed >= 37) {
                this.finishSearch(mode, teamSize, Array.from(foundPlayers));
            }
        }, 1000);
    }

    private finishSearch(mode: DuelMode, teamSize: number, realPlayers: string[]): void {
        this.close();
        this.onStartDuel({ mode, teamSize, realPlayers });
    }

    private stopSearch(): void {
        if (this.timer) {
            clearInterval(this.timer);
            this.timer = null;
        }
        if (this.channel) {
            this.channel.unsubscribe();
            this.channel = null;
        }
        this.activeMode = null;
    }
}
