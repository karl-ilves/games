import { MATERIAL_OPTIONS, SKY_PRESETS, TOOLBOX_ITEMS } from '../catalog';
import { MaterialKind, PartKind, SkyPreset, StudioObject, StudioProject, TemplateId } from '../types';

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
    onBackToHub: () => void;
}

export class StudioUI {
    private root: HTMLDivElement;
    private explorerList: HTMLDivElement;
    private propsPanel: HTMLDivElement;
    private playBtn: HTMLButtonElement;
    private statusBadge: HTMLSpanElement;

    constructor(private project: StudioProject, private cb: StudioUICallbacks) {
        this.root = document.createElement('div');
        this.root.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:20;display:flex;flex-direction:column;justify-content:space-between;';

        // Top Toolbar (Roblox Studio ribbon)
        const topBar = document.createElement('div');
        topBar.style.cssText = 'pointer-events:auto;display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 12px;background:rgba(15,23,42,0.92);border-bottom:1px solid rgba(56,189,248,0.35);';

        const backBtn = this.makeBtn('← Hub', '#1e293b', '#e2e8f0', cb.onBackToHub);
        const titleInput = document.createElement('input');
        titleInput.value = project.title;
        titleInput.placeholder = 'Game Title...';
        titleInput.style.cssText = 'padding:6px 10px;border-radius:8px;border:1px solid #334155;background:#020617;color:#f8fafc;font-weight:700;font-size:13px;width:150px;';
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

        this.playBtn = this.makeBtn('▶ Playtest', '#22c55e', '#052e16', cb.onTogglePlay);
        const dupBtn = this.makeBtn('Duplicate', '#334155', '#f8fafc', cb.onDuplicateSelected);
        const delBtn = this.makeBtn('Delete', '#991b1b', '#fecaca', cb.onDeleteSelected);
        const pubBtn = this.makeBtn('🚀 Publish', '#38bdf8', '#082f49', cb.onPublish);

        this.statusBadge = document.createElement('span');
        this.statusBadge.style.cssText = 'margin-left:auto;font-size:12px;font-weight:800;color:#4ade80;';

        topBar.append(backBtn, titleInput, tplSelect, skySelect, this.playBtn, dupBtn, delBtn, pubBtn, this.statusBadge);

        // Middle Area: Left Toolbox + Right Explorer/Properties
        const midRow = document.createElement('div');
        midRow.style.cssText = 'flex:1;display:flex;justify-content:space-between;align-items:stretch;padding:10px;overflow:hidden;';

        const toolbox = document.createElement('div');
        toolbox.style.cssText = 'pointer-events:auto;width:168px;max-height:100%;overflow-y:auto;background:rgba(15,23,42,0.88);border:1px solid rgba(148,163,184,0.28);border-radius:12px;padding:8px;display:flex;flex-direction:column;gap:5px;';
        toolbox.innerHTML = '<div style="font-size:11px;font-weight:900;color:#38bdf8;margin-bottom:2px;">🧰 TOOLBOX</div>';
        for (const item of TOOLBOX_ITEMS) {
            const b = document.createElement('button');
            b.textContent = `${item.icon} ${item.label}`;
            b.style.cssText = 'text-align:left;padding:6px 8px;border-radius:8px;border:1px solid #334155;background:#1e293b;color:#f8fafc;font-size:12px;font-weight:700;cursor:pointer;';
            b.addEventListener('click', () => cb.onAddPart(item.kind));
            toolbox.appendChild(b);
        }

        const rightCol = document.createElement('div');
        rightCol.style.cssText = 'pointer-events:auto;width:230px;max-height:100%;display:flex;flex-direction:column;gap:8px;';

        const explorerBox = document.createElement('div');
        explorerBox.style.cssText = 'flex:1;min-height:140px;overflow-y:auto;background:rgba(15,23,42,0.88);border:1px solid rgba(148,163,184,0.28);border-radius:12px;padding:8px;';
        explorerBox.innerHTML = '<div style="font-size:11px;font-weight:900;color:#facc15;margin-bottom:4px;">🌳 EXPLORER</div>';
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
        this.playBtn.textContent = isPlaying ? '⏹ Stop' : '▶ Playtest';
        this.playBtn.style.background = isPlaying ? '#ef4444' : '#22c55e';
        this.playBtn.style.color = isPlaying ? '#ffffff' : '#052e16';
    }

    public refresh(project: StudioProject, selectedId: string | null): void {
        this.project = project;
        this.explorerList.innerHTML = '';
        for (const obj of project.objects) {
            const row = document.createElement('button');
            const sel = obj.id === selectedId;
            row.textContent = `${obj.name} (${obj.kind})`;
            row.style.cssText = `text-align:left;padding:5px 8px;border-radius:6px;border:1px solid ${sel ? '#38bdf8' : 'transparent'};background:${sel ? '#0c4a6e' : '#1e293b'};color:#f8fafc;font-size:11px;font-weight:700;cursor:pointer;`;
            row.addEventListener('click', () => this.cb.onSelectObject(obj.id));
            this.explorerList.appendChild(row);
        }

        const selected = project.objects.find((o) => o.id === selectedId) || null;
        if (!selected) {
            this.propsPanel.innerHTML = '<div style="color:#94a3b8;font-weight:700;">Select an object in Explorer or 3D view to edit Properties.</div>';
            return;
        }

        this.propsPanel.innerHTML = '<div style="font-size:11px;font-weight:900;color:#a855f7;margin-bottom:6px;">⚙️ PROPERTIES</div>';
        this.addTextProp('Name', selected.name, (v) => this.cb.onUpdateObject({ ...selected, name: v }));
        this.addNumProp('Pos X', selected.x, (v) => this.cb.onUpdateObject({ ...selected, x: v }));
        this.addNumProp('Pos Y', selected.y, (v) => this.cb.onUpdateObject({ ...selected, y: v }));
        this.addNumProp('Pos Z', selected.z, (v) => this.cb.onUpdateObject({ ...selected, z: v }));
        this.addNumProp('Size W', selected.w, (v) => this.cb.onUpdateObject({ ...selected, w: Math.max(0.4, v) }));
        this.addNumProp('Size H', selected.h, (v) => this.cb.onUpdateObject({ ...selected, h: Math.max(0.2, v) }));
        this.addNumProp('Size D', selected.d, (v) => this.cb.onUpdateObject({ ...selected, d: Math.max(0.4, v) }));
        this.addNumProp('Rotate Y', selected.rotY, (v) => this.cb.onUpdateObject({ ...selected, rotY: v }));
        this.addColorProp('Color', selected.color, (v) => this.cb.onUpdateObject({ ...selected, color: v }));
        this.addMaterialProp(selected.material, (v) => this.cb.onUpdateObject({ ...selected, material: v }));
        this.addBoolProp('CanCollide', selected.canCollide, (v) => this.cb.onUpdateObject({ ...selected, canCollide: v }));
    }

    private addTextProp(label: string, val: string, onChange: (v: string) => void): void {
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;gap:6px;';
        row.innerHTML = `<span style="color:#cbd5e1;font-weight:700;">${label}</span>`;
        const inp = document.createElement('input');
        inp.value = val;
        inp.style.cssText = 'width:110px;padding:3px 6px;border-radius:6px;border:1px solid #334155;background:#020617;color:#fff;font-size:11px;';
        inp.addEventListener('change', () => onChange(inp.value));
        row.appendChild(inp);
        this.propsPanel.appendChild(row);
    }

    private addNumProp(label: string, val: number, onChange: (v: number) => void): void {
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;gap:6px;';
        row.innerHTML = `<span style="color:#cbd5e1;font-weight:700;">${label}</span>`;
        const inp = document.createElement('input');
        inp.type = 'number';
        inp.step = '0.5';
        inp.value = String(Number(val.toFixed(2)));
        inp.style.cssText = 'width:90px;padding:3px 6px;border-radius:6px;border:1px solid #334155;background:#020617;color:#fff;font-size:11px;';
        inp.addEventListener('change', () => onChange(parseFloat(inp.value) || 0));
        row.appendChild(inp);
        this.propsPanel.appendChild(row);
    }

    private addColorProp(label: string, val: string, onChange: (v: string) => void): void {
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;';
        row.innerHTML = `<span style="color:#cbd5e1;font-weight:700;">${label}</span>`;
        const inp = document.createElement('input');
        inp.type = 'color';
        inp.value = val;
        inp.style.cssText = 'width:46px;height:24px;border:none;background:none;cursor:pointer;';
        inp.addEventListener('input', () => onChange(inp.value));
        row.appendChild(inp);
        this.propsPanel.appendChild(row);
    }

    private addMaterialProp(val: MaterialKind, onChange: (v: MaterialKind) => void): void {
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;';
        row.innerHTML = '<span style="color:#cbd5e1;font-weight:700;">Material</span>';
        const sel = document.createElement('select');
        sel.style.cssText = 'width:100px;padding:3px 6px;border-radius:6px;border:1px solid #334155;background:#020617;color:#fff;font-size:11px;';
        for (const m of MATERIAL_OPTIONS) {
            const opt = document.createElement('option');
            opt.value = m.id;
            opt.textContent = m.label;
            if (m.id === val) opt.selected = true;
            sel.appendChild(opt);
        }
        sel.addEventListener('change', () => onChange(sel.value as MaterialKind));
        row.appendChild(sel);
        this.propsPanel.appendChild(row);
    }

    private addBoolProp(label: string, val: boolean, onChange: (v: boolean) => void): void {
        const row = document.createElement('label');
        row.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-top:4px;cursor:pointer;';
        row.innerHTML = `<span style="color:#cbd5e1;font-weight:700;">${label}</span>`;
        const inp = document.createElement('input');
        inp.type = 'checkbox';
        inp.checked = val;
        inp.addEventListener('change', () => onChange(inp.checked));
        row.appendChild(inp);
        this.propsPanel.appendChild(row);
    }
}
