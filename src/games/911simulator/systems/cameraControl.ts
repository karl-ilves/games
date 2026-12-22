import * as THREE from 'three';

/**
 * Interactive 3D orbital & pan camera rig with mouse, touch, wheel zoom, smooth focus-to-target,
 * and click raycasting onto 3D emergency incident markers.
 */
export class CityCameraController {
    private yaw = 0.62;
    private pitch = 0.72;
    private distance = 68;
    private target = new THREE.Vector3(0, 0, 0);
    private desiredTarget = new THREE.Vector3(0, 0, 0);

    private isDragging = false;
    private dragDistancePx = 0;
    private lastPointerX = 0;
    private lastPointerY = 0;
    private activePointers = new Map<number, { x: number; y: number }>();
    private lastPinchDist = 0;

    private raycaster = new THREE.Raycaster();
    private ndc = new THREE.Vector2();

    constructor(
        private camera: THREE.PerspectiveCamera,
        private canvas: HTMLCanvasElement,
        private getPickables: () => THREE.Object3D[],
        private onSelectIncident: (incidentId: string) => void
    ) {
        this.bindEvents();
        this.updateCameraTransform(1);
    }

    public focusOn(x: number, z: number): void {
        this.desiredTarget.set(
            Math.max(-36, Math.min(36, x)),
            0,
            Math.max(-36, Math.min(36, z))
        );
    }

    public update(dt: number): void {
        this.target.lerp(this.desiredTarget, Math.min(1, dt * 6.5));
        this.updateCameraTransform(dt);
    }

    private updateCameraTransform(_dt: number): void {
        const horiz = Math.cos(this.pitch) * this.distance;
        const y = Math.sin(this.pitch) * this.distance;
        const x = this.target.x + Math.sin(this.yaw) * horiz;
        const z = this.target.z + Math.cos(this.yaw) * horiz;
        this.camera.position.set(x, y, z);
        this.camera.lookAt(this.target);
    }

    private bindEvents(): void {
        this.canvas.addEventListener('pointerdown', (e) => {
            this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (this.activePointers.size === 1) {
                this.isDragging = true;
                this.dragDistancePx = 0;
                this.lastPointerX = e.clientX;
                this.lastPointerY = e.clientY;
            } else if (this.activePointers.size === 2) {
                const pts = Array.from(this.activePointers.values());
                this.lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
            }
        });

        window.addEventListener('pointermove', (e) => {
            if (!this.activePointers.has(e.pointerId)) return;
            this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

            if (this.activePointers.size === 2) {
                const pts = Array.from(this.activePointers.values());
                const pinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
                if (this.lastPinchDist > 0) {
                    const delta = this.lastPinchDist - pinchDist;
                    this.distance = Math.max(26, Math.min(105, this.distance + delta * 0.14));
                }
                this.lastPinchDist = pinchDist;
                return;
            }

            if (!this.isDragging) return;
            const dx = e.clientX - this.lastPointerX;
            const dy = e.clientY - this.lastPointerY;
            this.dragDistancePx += Math.hypot(dx, dy);
            this.lastPointerX = e.clientX;
            this.lastPointerY = e.clientY;

            // Left-drag pans map cleanly; shift or right-mouse orbits angle
            if (e.buttons === 2 || e.shiftKey) {
                this.yaw -= dx * 0.0065;
                this.pitch = Math.max(0.38, Math.min(1.32, this.pitch + dy * 0.005));
            } else {
                const panScale = this.distance * 0.00145;
                const sin = Math.sin(this.yaw);
                const cos = Math.cos(this.yaw);
                const moveRightX = cos;
                const moveRightZ = -sin;
                const moveForwardX = -sin;
                const moveForwardZ = -cos;
                this.desiredTarget.x = Math.max(-42, Math.min(42, this.desiredTarget.x - (dx * moveRightX - dy * moveForwardX) * panScale));
                this.desiredTarget.z = Math.max(-42, Math.min(42, this.desiredTarget.z - (dx * moveRightZ - dy * moveForwardZ) * panScale));
            }
        });

        const releasePointer = (e: PointerEvent) => {
            const wasSingleTap = this.activePointers.size === 1 && this.dragDistancePx < 8 && e.target === this.canvas;
            this.activePointers.delete(e.pointerId);
            if (this.activePointers.size < 2) this.lastPinchDist = 0;
            if (this.activePointers.size === 0) this.isDragging = false;
            if (wasSingleTap) {
                this.pickIncidentAt(e.clientX, e.clientY);
            }
        };

        window.addEventListener('pointerup', releasePointer);
        window.addEventListener('pointercancel', releasePointer);

        this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
        this.canvas.addEventListener(
            'wheel',
            (e) => {
                e.preventDefault();
                this.distance = Math.max(24, Math.min(108, this.distance + e.deltaY * 0.045));
            },
            { passive: false }
        );
    }

    private pickIncidentAt(clientX: number, clientY: number): void {
        const rect = this.canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;

        this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
        this.raycaster.setFromCamera(this.ndc, this.camera);

        const hits = this.raycaster.intersectObjects(this.getPickables(), false);
        if (hits.length > 0) {
            const incId = hits[0].object.userData?.incidentId;
            if (typeof incId === 'string') {
                this.onSelectIncident(incId);
            }
        }
    }
}
