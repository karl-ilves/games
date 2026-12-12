export interface LavaInputState {
    moveX: number;
    moveZ: number;
    yawDelta: number;
    pitchDelta: number;
    jump: boolean;
}

export class LavaInput {
    public readonly isMobile: boolean;
    private keys = new Set<string>();
    private pendingYaw = 0;
    private pendingPitch = 0;
    private joyX = 0;
    private joyZ = 0;
    private touchJump = false;
    private mobileOverlay: HTMLDivElement | null = null;

    constructor(private canvas: HTMLCanvasElement) {
        this.isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || window.innerWidth < 768;

        window.addEventListener('keydown', (e) => this.keys.add(e.code));
        window.addEventListener('keyup', (e) => this.keys.delete(e.code));

        window.addEventListener('mousemove', (e) => {
            if (document.pointerLockElement === this.canvas) {
                this.pendingYaw -= e.movementX * 0.0024;
                this.pendingPitch -= e.movementY * 0.0020;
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
        joyBase.style.cssText = 'position:absolute;left:16px;bottom:18px;width:96px;height:96px;border-radius:50%;background:rgba(15,23,42,0.45);border:2px solid rgba(148,163,184,0.5);pointer-events:auto;touch-action:none;';
        const joyKnob = document.createElement('div');
        joyKnob.style.cssText = 'position:absolute;left:50%;top:50%;width:40px;height:40px;margin:-20px 0 0 -20px;border-radius:50%;background:rgba(251,146,60,0.85);';
        joyBase.appendChild(joyKnob);

        let joyTouchId: number | null = null;
        joyBase.addEventListener('touchstart', (e) => {
            e.preventDefault();
            const t = e.changedTouches[0];
            joyTouchId = t.identifier;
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
        jumpBtn.style.cssText = 'position:absolute;right:20px;bottom:24px;width:70px;height:70px;border-radius:50%;background:rgba(251,146,60,0.85);color:#fff;font-weight:900;font-size:13px;border:2px solid #fed7aa;pointer-events:auto;touch-action:none;';
        jumpBtn.addEventListener('touchstart', (e) => { e.preventDefault(); this.touchJump = true; }, { passive: false });
        jumpBtn.addEventListener('touchend', () => { this.touchJump = false; });

        overlay.append(lookArea, joyBase, jumpBtn);
        document.body.appendChild(overlay);
        this.mobileOverlay = overlay;
    }

    public poll(): LavaInputState {
        let moveX = this.joyX;
        let moveZ = this.joyZ;
        if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
        if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
        if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ -= 1;
        if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ += 1;

        const yawDelta = this.pendingYaw;
        const pitchDelta = this.pendingPitch;
        this.pendingYaw = 0;
        this.pendingPitch = 0;

        return {
            moveX,
            moveZ,
            yawDelta,
            pitchDelta,
            jump: this.keys.has('Space') || this.touchJump,
        };
    }

    public destroy(): void {
        this.mobileOverlay?.remove();
    }
}
