export interface InputState {
    moveX: number;
    moveZ: number;
    yawDelta: number;
    pitchDelta: number;
    firing: boolean;
    jump: boolean;
    isMobile: boolean;
}

export class GunGameInput {
    private keys = new Set<string>();
    private firingMouse = false;
    private firingTouch = false;
    private jumpPressed = false;
    private yawDelta = 0;
    private pitchDelta = 0;
    private touchMoveX = 0;
    private touchMoveZ = 0;
    private lookTouchId: number | null = null;
    private lastLookX = 0;
    private lastLookY = 0;
    public readonly isMobile: boolean;
    private mobileOverlay: HTMLDivElement | null = null;

    constructor(private canvas: HTMLCanvasElement) {
        this.isMobile = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
        this.bindDesktop();
        if (this.isMobile) {
            this.createMobileControls();
        }
    }

    private bindDesktop(): void {
        window.addEventListener('keydown', (e) => {
            this.keys.add(e.code);
            if (e.code === 'Space') this.jumpPressed = true;
        });
        window.addEventListener('keyup', (e) => {
            this.keys.delete(e.code);
        });
        window.addEventListener('mousemove', (e) => {
            if (document.pointerLockElement === this.canvas) {
                this.yawDelta -= e.movementX * 0.0022;
                this.pitchDelta -= e.movementY * 0.0022;
            }
        });
        window.addEventListener('mousedown', (e) => {
            if (e.button === 0 && document.pointerLockElement === this.canvas) {
                this.firingMouse = true;
            }
        });
        window.addEventListener('mouseup', (e) => {
            if (e.button === 0) this.firingMouse = false;
        });
    }

    private createMobileControls(): void {
        const overlay = document.createElement('div');
        overlay.id = 'gg-mobile-controls';
        overlay.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:25;user-select:none;';

        // Vasak virtuaalne joystick liikumiseks
        const joyBase = document.createElement('div');
        joyBase.style.cssText = 'position:absolute;left:24px;bottom:28px;width:116px;height:116px;border-radius:50%;background:rgba(15,23,42,0.45);border:2px solid rgba(148,163,184,0.5);pointer-events:auto;touch-action:none;';
        const joyKnob = document.createElement('div');
        joyKnob.style.cssText = 'position:absolute;left:38px;top:38px;width:40px;height:40px;border-radius:50%;background:rgba(56,189,248,0.85);pointer-events:none;';
        joyBase.appendChild(joyKnob);

        let joyTouchId: number | null = null;
        joyBase.addEventListener('touchstart', (e) => {
            e.preventDefault();
            const t = e.changedTouches[0];
            joyTouchId = t.identifier;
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
                const maxR = 42;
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

        // Parem ala kaamera pööramiseks
        const lookArea = document.createElement('div');
        lookArea.style.cssText = 'position:absolute;right:0;top:0;width:55%;height:100%;pointer-events:auto;touch-action:none;';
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

        // Tulistamisnupp
        const fireBtn = document.createElement('button');
        fireBtn.textContent = 'TULI';
        fireBtn.style.cssText = 'position:absolute;right:26px;bottom:34px;width:82px;height:82px;border-radius:50%;background:rgba(239,68,68,0.85);color:#fff;font-weight:800;border:2px solid #fca5a5;pointer-events:auto;touch-action:none;';
        fireBtn.addEventListener('touchstart', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.firingTouch = true;
        }, { passive: false });
        fireBtn.addEventListener('touchend', () => { this.firingTouch = false; });
        fireBtn.addEventListener('touchcancel', () => { this.firingTouch = false; });

        // Hüppenupp
        const jumpBtn = document.createElement('button');
        jumpBtn.textContent = 'HÜPE';
        jumpBtn.style.cssText = 'position:absolute;right:122px;bottom:42px;width:62px;height:62px;border-radius:50%;background:rgba(59,130,246,0.8);color:#fff;font-weight:700;font-size:12px;border:2px solid #93c5fd;pointer-events:auto;touch-action:none;';
        jumpBtn.addEventListener('touchstart', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.jumpPressed = true;
        }, { passive: false });

        overlay.append(lookArea, joyBase, fireBtn, jumpBtn);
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
            jump: this.jumpPressed,
            isMobile: this.isMobile,
        };

        this.yawDelta = 0;
        this.pitchDelta = 0;
        this.jumpPressed = false;
        return state;
    }

    public destroy(): void {
        this.mobileOverlay?.remove();
    }
}
