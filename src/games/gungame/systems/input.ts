import { GameMode } from '../types';

export interface InputState {
    moveX: number;
    moveZ: number;
    yawDelta: number;
    pitchDelta: number;
    firing: boolean;
    autoFire: boolean;
    aiming: boolean;
    jump: boolean;
    reload: boolean;
    useUtility: boolean;
    slotSelect: 1 | 2 | null;
    isMobile: boolean;
}

export class GunGameInput {
    private keys = new Set<string>();
    private firingMouse = false;
    private aimingMouse = false;
    private firingTouch = false;
    private autoFireEnabled = false;
    private jumpPressed = false;
    private reloadPressed = false;
    private useUtilityPressed = false;
    private pendingSlot: 1 | 2 | null = null;
    private yawDelta = 0;
    private pitchDelta = 0;
    private touchMoveX = 0;
    private touchMoveZ = 0;
    private lookTouchId: number | null = null;
    private lastLookX = 0;
    private lastLookY = 0;
    private mode: GameMode = 'gunhub';
    public readonly isMobile: boolean;
    private mobileOverlay: HTMLDivElement | null = null;
    private fireBtn: HTMLButtonElement | null = null;
    private reloadBtn: HTMLButtonElement | null = null;
    private autoBtn: HTMLButtonElement | null = null;
    private utilBtn: HTMLButtonElement | null = null;

    constructor(private canvas: HTMLCanvasElement) {
        this.isMobile = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
        this.bindDesktop();
        if (this.isMobile) {
            this.createMobileControls();
        }
    }

    public setMode(mode: GameMode): void {
        this.mode = mode;
        if (mode === 'gunhub') {
            this.firingMouse = false;
            this.firingTouch = false;
            if (document.pointerLockElement === this.canvas) {
                document.exitPointerLock?.();
            }
        }
        if (this.fireBtn) this.fireBtn.style.display = mode === 'arena' ? 'block' : 'none';
        if (this.reloadBtn) this.reloadBtn.style.display = mode === 'arena' ? 'block' : 'none';
        if (this.autoBtn) this.autoBtn.style.display = mode === 'arena' ? 'block' : 'none';
        if (this.utilBtn) this.utilBtn.style.display = mode === 'arena' ? 'block' : 'none';
    }

    private bindDesktop(): void {
        window.addEventListener('keydown', (e) => {
            this.keys.add(e.code);
            if (e.code === 'Space') this.jumpPressed = true;
            if (e.code === 'KeyR') this.reloadPressed = true;
            if (e.code === 'KeyG') this.useUtilityPressed = true;
            if (e.code === 'Digit1') this.pendingSlot = 1;
            if (e.code === 'Digit2') this.pendingSlot = 2;
        });
        window.addEventListener('keyup', (e) => {
            this.keys.delete(e.code);
        });
        window.addEventListener('mousemove', (e) => {
            if (this.mode === 'arena' && document.pointerLockElement === this.canvas) {
                this.yawDelta -= e.movementX * 0.0022;
                this.pitchDelta -= e.movementY * 0.0022;
            }
        });
        window.addEventListener('mousedown', (e) => {
            if (this.mode !== 'arena') return;
            if (e.button === 0 && document.pointerLockElement === this.canvas) {
                this.firingMouse = true;
            }
            if (e.button === 2 && document.pointerLockElement === this.canvas) {
                this.aimingMouse = true;
            }
        });
        window.addEventListener('mouseup', (e) => {
            if (e.button === 0) this.firingMouse = false;
            if (e.button === 2) this.aimingMouse = false;
        });
        this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    private createMobileControls(): void {
        const overlay = document.createElement('div');
        overlay.id = 'gg-mobile-controls';
        overlay.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:15;user-select:none;';

        const joyBase = document.createElement('div');
        joyBase.style.cssText = 'position:absolute;left:14px;bottom:16px;width:90px;height:90px;border-radius:50%;background:rgba(15,23,42,0.38);border:2px solid rgba(148,163,184,0.45);pointer-events:auto;touch-action:none;';
        const joyKnob = document.createElement('div');
        joyKnob.style.cssText = 'position:absolute;left:28px;top:28px;width:32px;height:32px;border-radius:50%;background:rgba(56,189,248,0.8);pointer-events:none;';
        joyBase.appendChild(joyKnob);

        let joyTouchId: number | null = null;
        joyBase.addEventListener('touchstart', (e) => {
            e.preventDefault();
            joyTouchId = e.changedTouches[0].identifier;
        }, { passive: false });

        joyBase.addEventListener('touchmove', (e) => {
            e.preventDefault();
            for (let i = 0; i < e.changedTouches.length; i++) {
                const t = e.changedTouches[i];
                if (t.identifier !== joyTouchId) continue;
                const rect = joyBase.getBoundingClientRect();
                const cx = rect.left + rect.width / 2;
                const cy = rect.top + rect.height / 2;
                const dx = t.clientX - cx;
                const dy = t.clientY - cy;
                const maxR = 32;
                const dist = Math.min(maxR, Math.hypot(dx, dy));
                const angle = Math.atan2(dy, dx);
                const nx = Math.cos(angle) * dist;
                const ny = Math.sin(angle) * dist;
                joyKnob.style.transform = `translate(${nx}px, ${ny}px)`;
                this.touchMoveX = nx / maxR;
                this.touchMoveZ = ny / maxR;
            }
        }, { passive: false });

        const resetJoy = () => {
            joyTouchId = null;
            this.touchMoveX = 0;
            this.touchMoveZ = 0;
            joyKnob.style.transform = 'translate(0px, 0px)';
        };
        joyBase.addEventListener('touchend', resetJoy);
        joyBase.addEventListener('touchcancel', resetJoy);

        const lookArea = document.createElement('div');
        lookArea.style.cssText = 'position:absolute;right:0;top:80px;width:55%;height:calc(100% - 80px);pointer-events:auto;touch-action:none;';
        lookArea.addEventListener('touchstart', (e) => {
            const t = e.changedTouches[0];
            if (this.lookTouchId === null) {
                this.lookTouchId = t.identifier;
                this.lastLookX = t.clientX;
                this.lastLookY = t.clientY;
            }
        }, { passive: true });
        lookArea.addEventListener('touchmove', (e) => {
            for (let i = 0; i < e.changedTouches.length; i++) {
                const t = e.changedTouches[i];
                if (t.identifier !== this.lookTouchId) continue;
                const dx = t.clientX - this.lastLookX;
                const dy = t.clientY - this.lastLookY;
                this.lastLookX = t.clientX;
                this.lastLookY = t.clientY;
                this.yawDelta -= dx * 0.0055;
                this.pitchDelta -= dy * 0.0045;
            }
        }, { passive: true });
        const endLook = (e: TouchEvent) => {
            for (let i = 0; i < e.changedTouches.length; i++) {
                if (e.changedTouches[i].identifier === this.lookTouchId) {
                    this.lookTouchId = null;
                }
            }
        };
        lookArea.addEventListener('touchend', endLook);
        lookArea.addEventListener('touchcancel', endLook);

        const fireBtn = document.createElement('button');
        fireBtn.textContent = 'TULI';
        fireBtn.style.cssText = 'display:none;position:absolute;right:16px;bottom:68px;width:64px;height:64px;border-radius:50%;background:rgba(239,68,68,0.75);color:#fff;font-weight:800;font-size:12px;border:2px solid rgba(252,165,165,0.8);pointer-events:auto;touch-action:none;';
        fireBtn.addEventListener('touchstart', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.firingTouch = true;
        }, { passive: false });
        fireBtn.addEventListener('touchend', () => { this.firingTouch = false; });
        fireBtn.addEventListener('touchcancel', () => { this.firingTouch = false; });
        this.fireBtn = fireBtn;

        const reloadBtn = document.createElement('button');
        reloadBtn.textContent = 'LAE';
        reloadBtn.style.cssText = 'display:none;position:absolute;right:90px;bottom:76px;width:46px;height:46px;border-radius:50%;background:rgba(245,158,11,0.75);color:#fff;font-weight:800;font-size:10px;border:2px solid rgba(253,230,138,0.8);pointer-events:auto;touch-action:none;';
        reloadBtn.addEventListener('touchstart', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.reloadPressed = true;
        }, { passive: false });
        this.reloadBtn = reloadBtn;

        const jumpBtn = document.createElement('button');
        jumpBtn.textContent = 'HÜPE';
        jumpBtn.style.cssText = 'position:absolute;right:90px;bottom:20px;width:46px;height:46px;border-radius:50%;background:rgba(59,130,246,0.75);color:#fff;font-weight:700;font-size:10px;border:2px solid rgba(147,197,253,0.8);pointer-events:auto;touch-action:none;';
        jumpBtn.addEventListener('touchstart', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.jumpPressed = true;
        }, { passive: false });

        const autoBtn = document.createElement('button');
        autoBtn.textContent = 'AUTO: OFF';
        autoBtn.style.cssText = 'display:none;position:absolute;right:16px;bottom:140px;padding:5px 8px;border-radius:8px;background:rgba(15,23,42,0.78);color:#94a3b8;font-weight:800;font-size:10px;border:1.5px solid #475569;pointer-events:auto;touch-action:manipulation;';
        autoBtn.addEventListener('touchstart', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.autoFireEnabled = !this.autoFireEnabled;
            autoBtn.textContent = this.autoFireEnabled ? 'AUTO: ON' : 'AUTO: OFF';
            autoBtn.style.color = this.autoFireEnabled ? '#4ade80' : '#94a3b8';
            autoBtn.style.borderColor = this.autoFireEnabled ? '#4ade80' : '#475569';
        }, { passive: false });
        this.autoBtn = autoBtn;

        const utilBtn = document.createElement('button');
        utilBtn.textContent = 'UTIL';
        utilBtn.style.cssText = 'display:none;position:absolute;right:90px;bottom:132px;width:46px;height:46px;border-radius:50%;background:rgba(168,85,247,0.85);color:#fff;font-weight:800;font-size:10px;border:2px solid #d8b4fe;pointer-events:auto;touch-action:manipulation;';
        utilBtn.addEventListener('touchstart', (e) => {
            e.preventDefault();
            this.useUtilityPressed = true;
        }, { passive: false });
        this.utilBtn = utilBtn;

        overlay.append(lookArea, joyBase, fireBtn, reloadBtn, jumpBtn, autoBtn, utilBtn);
        document.body.appendChild(overlay);
        this.mobileOverlay = overlay;
    }

    public poll(): InputState {
        let moveX = this.touchMoveX;
        let moveZ = this.touchMoveZ;

        if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
        if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
        if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ -= 1;
        if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ += 1;

        const state: InputState = {
            moveX: Math.max(-1, Math.min(1, moveX)),
            moveZ: Math.max(-1, Math.min(1, moveZ)),
            yawDelta: this.yawDelta,
            pitchDelta: this.pitchDelta,
            firing: this.firingMouse || this.firingTouch,
            autoFire: this.autoFireEnabled,
            aiming: this.aimingMouse || this.keys.has('KeyQ'),
            jump: this.jumpPressed,
            reload: this.reloadPressed,
            useUtility: this.useUtilityPressed,
            slotSelect: this.pendingSlot,
            isMobile: this.isMobile,
        };

        this.yawDelta = 0;
        this.pitchDelta = 0;
        this.jumpPressed = false;
        this.reloadPressed = false;
        this.useUtilityPressed = false;
        this.pendingSlot = null;
        return state;
    }

    public destroy(): void {
        this.mobileOverlay?.remove();
    }
}
