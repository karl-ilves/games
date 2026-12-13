import { BEHAVIOR_OPTIONS, MATERIAL_OPTIONS, SKY_PRESETS, TOOLBOX_ITEMS } from '../catalog';
import { BehaviorKind, MaterialKind, PartKind, SkyPreset, StudioObject, StudioProject, TemplateId } from '../types';

export interface StudioUICallbacks {
    onAddPart: (kind: PartKind) => void;
    onSelectObject: (id: string) => void;
    onUpdateObject: (obj: StudioObject) => void;
    onDeleteSelected: () => void;
    onDuplicateSelected: () => void;
    onChangeTemplate: (template: TemplateId) => void;
    onChangeSky: (sky: SkyPreset) => void;
    onChangeTitle: (title: string) => void;
    onTogglePlay: () => void;
    onPublish: () => void;
    onUndo: () => void;
    onToggleSnap: () => boolean;
}

export class StudioUI {
    private root: HTMLDivElement;
    private explorerList: HTMLDivElement;
    private propsPanel: HTMLDivElement;
    private playBtn: HTMLButtonElement;
    private statusBadge: HTMLSpanElement;

    constructor(private project: StudioProject, private cb: StudioUICallbacks) {
        this.root = document.createElement('div');
        // Top padding 54px so the global Playard "Back to Hub" pill never overlaps studio buttons
        this.root.style.cssText = 'position:fixed;inset:0;padding-top:54px;pointer-events:none;z-index:20;display:flex;flex-direction:column;justify-content:space-between;';

        const topBar = document.createElement('div');
        topBar.style.cssText = 'pointer-events:auto;display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 12px;background:rgba(15,23,42,0.92);border-bottom:1px solid rgba(56,189,248,0.35);';

        const titleInput = document.createElement('input');
        titleInput.value = project.title;
        titleInput.placeholder = 'Game Title...';
        titleInput.style.cssText = 'padding:6px 10px;border-radius:8px;border:1px solid #334155;background:#020617;color:#f8fafc;font-weight:700;font-size:13px;width:140px;';
        titleInput.addEventListener('input', () => cb.onChangeTitle(titleInput.value));

        const tplSelect = document.createElement('select');
        tplSelect.style.cssText = 'padding:6px 8px;border-radius:8px;border:1px solid #334155;background:#1e293b;color:#f8fafc;font-size:12px;font-weight:700;';
        tplSelect.innerHTML = `
            <option value="">Templates...</option>
            <option value="baseplate">🧱 Baseplate</option>
            <option value="obby">🏃 Obby Course</option>
            <option value="arena">⚔️ Arena</option>
            <option value="void">🌌 Blank Void</option>
        `;
        tplSelect.addEventListener('change', () => {
            if (tplSelect.value) {
                cb.onChangeTemplate(tplSelect.value as TemplateId);
                tplSelect.value = '';
            }
        });

        const skySelect = document.createElement('select');
        skySelect.style.cssText = 'padding:6px 8px;border-radius:8px;border:1px solid #334155;background:#1e293b;color:#f8fafc;font-size:12px;font-weight:700;';
        for (const [k, v] of Object.entries(SKY_PRESETS)) {
            const opt = document.createElement('option');
            opt.value = k;
            opt.textContent = v.label;
            if (k === project.sky) opt.selected = true;
            skySelect.appendChild(opt);
        }
        skySelect.addEventListener('change', () => cb.onChangeSky(skySelect.value as SkyPreset));

        this.playBtn = this.makeBtn('▶ Play', '#22c55e', '#052e16', cb.onTogglePlay);
        const undoBtn = this.makeBtn('↩ Undo', '#334155', '#f8fafc', cb.onUndo);
        const snapBtn = this.makeBtn('🧲 Snap: 1m', '#1e293b', '#38bdf8', () => {
            const on = cb.onToggleSnap();
            snapBtn.textContent = on ? '🧲 Snap: 1m' : '🧲 Snap: Off';
        });
        const pubBtn = this.makeBtn('🚀 Publish', '#38bdf8', '#082f49', cb.onPublish);

        const camHint = document.createElement('span');
        camHint.textContent = 'Camera: Right-Drag + WASD + Q/E';
        camHint.style.cssText = 'font-size:11px;font-weight:700;color:#94a3b8;';

        this.statusBadge = document.createElement('span');
        this.statusBadge.style.cssText = 'margin-left:auto;font-size:12px;font-weight:800;color:#4ade80;';

        topBar.append(titleInput, tplSelect, skySelect, this.playBtn, undoBtn, snapBtn, pubBtn, camHint, this.statusBadge);

        const midRow = document.createElement('div');
        midRow.style.cssText = 'flex:1;display:flex;justify-content:space-between;align-items:stretch;padding:10px;overflow:hidden;';

        const toolbox = document.createElement('div');
        toolbox.style.cssText = 'pointer-events:auto;width:155px;max-height:100%;overflow-y:auto;background:rgba(15,23,42,0.88);border:1px solid rgba(148,163,184,0.28);border-radius:12px;padding:8px;display:flex;flex-direction:column;gap:5px;';
        toolbox.innerHTML = '<div style="font-size:11px;font-weight:900;color:#38bdf8;margin-bottom:2px;">🧰 ADD PART</div>';
        for (const item of TOOLBOX_ITEMS) {
            const b = document.createElement('button');
            b.textContent = `${item.icon} ${item.label}`;
            b.style.cssText = 'text-align:left;padding:6px 8px;border-radius:8px;border:1px solid #334155;background:#1e293b;color:#f8fafc;font-size:12px;font-weight:700;cursor:pointer;';
            b.addEventListener('click', () => cb.onAddPart(item.kind));
            toolbox.appendChild(b);
        }

        const rightCol = document.createElement('div');
        rightCol.style.cssText = 'pointer-events:auto;width:215px;max-height:100%;display:flex;flex-direction:column;gap:8px;';

        const explorerBox = document.createElement('div');
        explorerBox.style.cssText = 'flex:0.8;min-height:110px;overflow-y:auto;background:rgba(15,23,42,0.88);border:1px solid rgba(148,163,184,0.28);border-radius:12px;padding:8px;';
        explorerBox.innerHTML = '<div style="font-size:11px;font-weight:900;color:#facc15;margin-bottom:4px;">🌳 OBJECTS</div>';
        this.explorerList = document.createElement('div');
        this.explorerList.style.cssText = 'display:flex;flex-direction:column;gap:3px;';
        explorerBox.appendChild(this.explorerList);

        this.propsPanel = document.createElement('div');
        this.propsPanel.style.cssText = 'flex:1.4;overflow-y:auto;background:rgba(15,23,42,0.88);border:1px solid rgba(148,163,184,0.28);border-radius:12px;padding:8px;font-size:12px;';

        rightCol.append(explorerBox, this.propsPanel);
        midRow.append(toolbox, rightCol);
        this.root.append(topBar, midRow);
        document.body.appendChild(this.root);
    }

    private makeBtn(text: string, bg: string, color: string, onClick: () => void): HTMLButtonElement {
        const b = document.createElement('button');
        b.textContent = text;
        b.style.cssText = `padding:6px 12px;border-radius:8px;border:none;background:${bg};color:${color};font-weight:800;font-size:12px;cursor:pointer;`;
        b.addEventListener('click', onClick);
        return b;
    }

    public setStatus(text: string, isError = false): void {
        this.statusBadge.textContent = text;
        this.statusBadge.style.color = isError ? '#f87171' : '#4ade80';
    }

    public setPlayMode(isPlaying: boolean): void {
        this.playBtn.textContent = isPlaying ? '⏹ Stop' : '▶ Play';
        this.playBtn.style.background = isPlaying ? '#ef4444' : '#22c55e';
        this.playBtn.style.color = isPlaying ? '#ffffff' : '#052e16';
    }

    public refresh(project: StudioProject, selectedId: string | null): void {
        this.project = project;
        this.explorerList.innerHTML = '';
        for (const obj of project.objects) {
            const row = document.createElement('button');
            const sel = obj.id === selectedId;
            row.textContent = obj.name;
            row.style.cssText = `text-align:left;padding:5px 8px;border-radius:6px;border:1px solid ${sel ? '#38bdf8' : 'transparent'};background:${sel ? '#0c4a6e' : '#1e293b'};color:#f8fafc;font-size:11px;font-weight:700;cursor:pointer;`;
            row.addEventListener('click', () => this.cb.onSelectObject(obj.id));
            this.explorerList.appendChild(row);
        }

        const s = project.objects.find((o) => o.id === selectedId) || null;
        if (!s) {
            this.propsPanel.innerHTML = '<div style="color:#94a3b8;font-weight:700;">Click any part in 3D or Objects list to edit.</div>';
            return;
        }

        this.propsPanel.innerHTML = `<div style="font-size:11px;font-weight:900;color:#a855f7;margin-bottom:6px;">⚙️ ${s.name}</div>`;

        // Simple Move buttons
        this.addButtonRow('Move', [
            ['◀', () => this.cb.onUpdateObject({ ...s, x: s.x - 1 })],
            ['▶', () => this.cb.onUpdateObject({ ...s, x: s.x + 1 })],
            ['▲', () => this.cb.onUpdateObject({ ...s, y: s.y + 1 })],
            ['▼', () => this.cb.onUpdateObject({ ...s, y: s.y - 1 })],
            ['⬆', () => this.cb.onUpdateObject({ ...s, z: s.z - 1 })],
            ['⬇', () => this.cb.onUpdateObject({ ...s, z: s.z + 1 })],
        ]);

        // Simple Size & Rotate buttons
        this.addButtonRow('Size', [
            ['Bigger +', () => this.cb.onUpdateObject({ ...s, w: s.w + 1, d: s.d + 1 })],
            ['Smaller -', () => this.cb.onUpdateObject({ ...s, w: Math.max(0.5, s.w - 1), d: Math.max(0.5, s.d - 1) })],
            ['↻ 45°', () => this.cb.onUpdateObject({ ...s, rotY: (s.rotY + 45) % 360 })],
        ]);

        // Color & Material
        const styleRow = document.createElement('div');
        styleRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:6px;margin:6px 0;';
        const colInp = document.createElement('input');
        colInp.type = 'color';
        colInp.value = s.color;
        colInp.style.cssText = 'width:44px;height:26px;border:none;background:none;cursor:pointer;';
        colInp.addEventListener('input', () => this.cb.onUpdateObject({ ...s, color: colInp.value }));

        const matSel = document.createElement('select');
        matSel.style.cssText = 'flex:1;padding:4px 6px;border-radius:6px;border:1px solid #334155;background:#020617;color:#fff;font-size:11px;';
        for (const m of MATERIAL_OPTIONS) {
            const opt = document.createElement('option');
            opt.value = m.id;
            opt.textContent = m.label;
            if (m.id === s.material) opt.selected = true;
            matSel.appendChild(opt);
        }
        matSel.addEventListener('change', () => this.cb.onUpdateObject({ ...s, material: matSel.value as MaterialKind }));
        styleRow.append(colInp, matSel);
        this.propsPanel.appendChild(styleRow);

        // Behavior (Spin, Float, Patrol)
        const behRow = document.createElement('div');
        behRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:6px;margin:4px 0;';
        behRow.innerHTML = '<span style="font-size:10px;font-weight:800;color:#94a3b8;">Behavior</span>';
        const behSel = document.createElement('select');
        behSel.style.cssText = 'flex:1;padding:4px 6px;border-radius:6px;border:1px solid #334155;background:#020617;color:#fff;font-size:11px;';
        for (const b of BEHAVIOR_OPTIONS) {
            const opt = document.createElement('option');
            opt.value = b.id;
            opt.textContent = b.label;
            if ((s.behavior || 'none') === b.id) opt.selected = true;
            behSel.appendChild(opt);
        }
        behSel.addEventListener('change', () => this.cb.onUpdateObject({ ...s, behavior: behSel.value as BehaviorKind }));
        behRow.appendChild(behSel);
        this.propsPanel.appendChild(behRow);

        // Transparency slider
        const transRow = document.createElement('div');
        transRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:6px;margin:4px 0;';
        transRow.innerHTML = '<span style="font-size:10px;font-weight:800;color:#94a3b8;">Transparency</span>';
        const transInp = document.createElement('input');
        transInp.type = 'range';
        transInp.min = '0';
        transInp.max = '0.9';
        transInp.step = '0.1';
        transInp.value = String(s.transparency ?? 0);
        transInp.style.cssText = 'flex:1;cursor:pointer;';
        transInp.addEventListener('input', () => this.cb.onUpdateObject({ ...s, transparency: parseFloat(transInp.value) }));
        transRow.appendChild(transInp);
        this.propsPanel.appendChild(transRow);

        // Quick actions: Script, Duplicate & Delete
        const actRow = document.createElement('div');
        actRow.style.cssText = 'display:flex;gap:4px;margin-top:8px;';
        const scr = this.makeBtn('📜 Script', '#4338ca', '#e0e7ff', () => this.openScriptModal(s));
        const dup = this.makeBtn('Copy', '#334155', '#f8fafc', this.cb.onDuplicateSelected);
        const del = this.makeBtn('Delete', '#991b1b', '#fecaca', this.cb.onDeleteSelected);
        scr.style.flex = '1';
        dup.style.flex = '1';
        del.style.flex = '1';
        actRow.append(scr, dup, del);
        this.propsPanel.appendChild(actRow);
    }

    private openScriptModal(obj: StudioObject): void {
        const modal = document.createElement('div');
        modal.style.cssText = 'position:fixed;inset:0;z-index:50;background:rgba(2,6,23,0.85);display:flex;align-items:center;justify-content:center;padding:16px;';
        const card = document.createElement('div');
        card.style.cssText = 'width:100%;max-width:480px;background:#0f172a;border:2px solid #6366f1;border-radius:14px;padding:16px;color:#f8fafc;';
        card.innerHTML = `<h3 style="margin:0 0 8px;color:#818cf8;">📜 Script: ${obj.name}</h3><p style="margin:0 0 8px;font-size:12px;color:#94a3b8;">Write custom JS/Lua-style logic for this part:</p>`;
        const ta = document.createElement('textarea');
        ta.value = obj.script || '// Example:\n// part.onTouch = () => giveCoins(10);\n';
        ta.style.cssText = 'width:100%;height:150px;background:#020617;color:#4ade80;border:1px solid #334155;border-radius:8px;padding:8px;font-family:monospace;font-size:12px;';
        const btns = document.createElement('div');
        btns.style.cssText = 'display:flex;justify-content:flex-end;gap:8px;margin-top:10px;';
        const cancel = this.makeBtn('Cancel', '#334155', '#f8fafc', () => modal.remove());
        const save = this.makeBtn('Save Script', '#22c55e', '#052e16', () => {
            this.cb.onUpdateObject({ ...obj, script: ta.value });
            modal.remove();
        });
        btns.append(cancel, save);
        card.append(ta, btns);
        modal.appendChild(card);
        document.body.appendChild(modal);
    }

    private addButtonRow(label: string, buttons: [string, () => void][]): void {
        const wrap = document.createElement('div');
        wrap.style.cssText = 'margin-bottom:6px;';
        const lbl = document.createElement('div');
        lbl.textContent = label;
        lbl.style.cssText = 'font-size:10px;font-weight:800;color:#94a3b8;margin-bottom:3px;';
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;';
        for (const [txt, fn] of buttons) {
            const b = document.createElement('button');
            b.textContent = txt;
            b.style.cssText = 'padding:4px 7px;border-radius:6px;border:1px solid #334155;background:#1e293b;color:#f8fafc;font-size:11px;font-weight:800;cursor:pointer;';
            b.addEventListener('click', fn);
            row.appendChild(b);
        }
        wrap.append(lbl, row);
        this.propsPanel.appendChild(wrap);
    }
}
