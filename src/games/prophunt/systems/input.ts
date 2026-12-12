export interface PropHuntInputState {
    moveX: number;
    moveZ: number;
    yawDelta: number;
    pitchDelta: number;
    jump: boolean;
    action: boolean;
    lockToggle: boolean;
}

export class PropHuntInput {
    public readonly isMobile: boolean;
    private keys = new Set<string>();
    private pendingYaw = 0;
    private pendingPitch = 0;
    private joyX = 0;
    private joyZ = 0;
    private jumpQueued = false;
    private actionQueued = false;
    private lockQueued = false;
    private mobileOverlay: HTMLDivElement | null = null;

    constructor(private canvas: HTMLCanvasElement) {
        this.isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || window.innerWidth < 768;

        window.addEventListener('keydown', (e) => {
            this.keys.add(e.code);
            if (e.code === 'Space') this.jumpQueued = true;
            if (e.code === 'KeyE') this.actionQueued = true;
            if (e.code === 'KeyF') this.lockQueued = true;
        });
        window.addEventListener('keyup', (e) => this.keys.delete(e.code));

        window.addEventListener('mousemove', (e) => {
            if (document.pointerLockElement === this.canvas) {
                this.pendingYaw -= e.movementX * 0.0024;
                this.pendingPitch -= e.movementY * 0.0020;
            }
        });
        window.addEventListener('mousedown', (e) => {
            if (e.button === 0 && document.pointerLockElement === this.canvas) {
                this.actionQueued = true;
            }
        });

        if (this.isMobile) {
            this.buildMobileControls();
        }
    }

    private buildMobileControls(): void {
        const overlay = document.createElement('div');
        overlay.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:25;';

        const joyBase = document.createElement('div');
        joyBase.style.cssText = 'position:absolute;left:16px;bottom:18px;width:94px;height:94px;border-radius:50%;background:rgba(15,23,42,0.45);border:2px solid rgba(148,163,184,0.5);pointer-events:auto;touch-action:none;';
        const joyKnob = document.createElement('div');
        joyKnob.style.cssText = 'position:absolute;left:50%;top:50%;width:38px;height:38px;margin:-19px 0 0 -19px;border-radius:50%;background:rgba(56,189,248,0.85);';
        joyBase.appendChild(joyKnob);

        let joyTouchId: number | null = null;
        joyBase.addEventListener('touchstart', (e) => {
            e.preventDefault();
            joyTouchId = e.changedTouches[0].identifier;
        }, { passive: false });
        joyBase.addEventListener('touchmove', (e) => {
            e.preventDefault();
            for (const t of Array.from(e.changedTouches)) {
                if (t.identifier !== joyTouchId) continue;
                const r = joyBase.getBoundingClientRect();
                const dx = t.clientX - (r.left + r.width / 2);
                const dy = t.clientY - (r.top + r.height / 2);
                const max = r.width * 0.42;
                const dist = Math.hypot(dx, dy);
                const clamped = Math.min(dist, max);
                const ang = Math.atan2(dy, dx);
                const kx = Math.cos(ang) * clamped;
                const ky = Math.sin(ang) * clamped;
                joyKnob.style.transform = `translate(${kx}px, ${ky}px)`;
                this.joyX = kx / max;
                this.joyZ = ky / max;
            }
        }, { passive: false });
        const resetJoy = () => {
            joyTouchId = null;
            this.joyX = 0;
            this.joyZ = 0;
            joyKnob.style.transform = 'translate(0px, 0px)';
        };
        joyBase.addEventListener('touchend', resetJoy);
        joyBase.addEventListener('touchcancel', resetJoy);

        const lookArea = document.createElement('div');
        lookArea.style.cssText = 'position:absolute;right:0;top:70px;width:55%;height:calc(100% - 70px);pointer-events:auto;touch-action:none;';
        let lookId: number | null = null;
        let lastX = 0;
        let lastY = 0;
        lookArea.addEventListener('touchstart', (e) => {
            const t = e.changedTouches[0];
            lookId = t.identifier;
            lastX = t.clientX;
            lastY = t.clientY;
        }, { passive: true });
        lookArea.addEventListener('touchmove', (e) => {
            for (const t of Array.from(e.changedTouches)) {
                if (t.identifier !== lookId) continue;
                this.pendingYaw -= (t.clientX - lastX) * 0.0055;
                this.pendingPitch -= (t.clientY - lastY) * 0.0045;
                lastX = t.clientX;
                lastY = t.clientY;
            }
        }, { passive: true });
        lookArea.addEventListener('touchend', () => { lookId = null; });

        const jumpBtn = document.createElement('button');
        jumpBtn.textContent = 'JUMP';
        jumpBtn.style.cssText = 'position:absolute;right:18px;bottom:20px;width:64px;height:64px;border-radius:50%;background:rgba(56,189,248,0.85);color:#fff;font-weight:900;font-size:12px;border:2px solid #bae6fd;pointer-events:auto;touch-action:manipulation;';
        jumpBtn.addEventListener('touchstart', (e) => { e.preventDefault(); this.jumpQueued = true; }, { passive: false });

        const actBtn = document.createElement('button');
        actBtn.textContent = 'TAG';
        actBtn.style.cssText = 'position:absolute;right:92px;bottom:24px;width:58px;height:58px;border-radius:50%;background:rgba(239,68,68,0.85);color:#fff;font-weight:900;font-size:12px;border:2px solid #fecaca;pointer-events:auto;touch-action:manipulation;';
        actBtn.addEventListener('touchstart', (e) => { e.preventDefault(); this.actionQueued = true; }, { passive: false });

        const lockBtn = document.createElement('button');
        lockBtn.textContent = 'LOCK';
        lockBtn.style.cssText = 'position:absolute;right:20px;bottom:94px;padding:6px 10px;border-radius:8px;background:rgba(15,23,42,0.8);color:#facc15;font-weight:800;font-size:11px;border:1.5px solid #facc15;pointer-events:auto;touch-action:manipulation;';
        lockBtn.addEventListener('touchstart', (e) => { e.preventDefault(); this.lockQueued = true; }, { passive: false });

        overlay.append(lookArea, joyBase, jumpBtn, actBtn, lockBtn);
        document.body.appendChild(overlay);
        this.mobileOverlay = overlay;
    }

    public poll(): PropHuntInputState {
        let moveX = this.joyX;
        let moveZ = this.joyZ;
        if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
        if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
        if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ -= 1;
        if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ += 1;

        const out: PropHuntInputState = {
            moveX,
            moveZ,
            yawDelta: this.pendingYaw,
            pitchDelta: this.pendingPitch,
            jump: this.jumpQueued,
            action: this.actionQueued,
            lockToggle: this.lockQueued,
        };
        this.pendingYaw = 0;
        this.pendingPitch = 0;
        this.jumpQueued = false;
        this.actionQueued = false;
        this.lockQueued = false;
        return out;
    }

    public destroy(): void {
        this.mobileOverlay?.remove();
    }
}
