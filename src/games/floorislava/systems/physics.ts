import * as THREE from 'three';
import { PlatformBox } from '../types';

export interface PlayerPhysicsState {
    velocityY: number;
    grounded: boolean;
}

export function stepPlayerPhysics(
    pos: THREE.Vector3,
    phys: PlayerPhysicsState,
    moveDir: THREE.Vector3,
    jumpPressed: boolean,
    platforms: PlatformBox[],
    bounds: number,
    dt: number,
): void {
    const speed = 9.2;
    pos.x = Math.max(-bounds, Math.min(bounds, pos.x + moveDir.x * speed * dt));
    pos.z = Math.max(-bounds, Math.min(bounds, pos.z + moveDir.z * speed * dt));

    if (jumpPressed && phys.grounded) {
        phys.velocityY = 10.5;
        phys.grounded = false;
    }

    phys.velocityY -= 24.0 * dt;
    const prevY = pos.y;
    pos.y += phys.velocityY * dt;
    phys.grounded = false;

    // Ground floor collision (y = 0)
    if (pos.y <= 0) {
        pos.y = 0;
        phys.velocityY = 0;
        phys.grounded = true;
    }

    // Platform top landing collision
    const playerRadius = 0.42;
    for (const p of platforms) {
        const topY = p.y + p.h * 0.5;
        const halfW = p.w * 0.5 + playerRadius;
        const halfD = p.d * 0.5 + playerRadius;
        if (
            Math.abs(pos.x - p.x) <= halfW &&
            Math.abs(pos.z - p.z) <= halfD &&
            phys.velocityY <= 0 &&
            prevY >= topY - 0.35 &&
            pos.y <= topY
        ) {
            pos.y = topY;
            phys.velocityY = 0;
            phys.grounded = true;
            break;
        }
    }
}
