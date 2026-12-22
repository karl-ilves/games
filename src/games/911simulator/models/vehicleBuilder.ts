import * as THREE from 'three';
import { IncidentSeverity, UnitType } from '../types';

export interface VehicleVisual {
    group: THREE.Group;
    leftStrobe: THREE.Mesh;
    rightStrobe: THREE.Mesh;
}

export interface IncidentVisual {
    group: THREE.Group;
    ring: THREE.Mesh;
    core: THREE.Mesh;
    hitbox: THREE.Mesh;
}

/**
 * Procedurally constructs a 3D emergency vehicle (Police Cruiser, Fire Truck, or Ambulance)
 * complete with dual animated rooftop emergency strobes.
 */
export function createEmergencyVehicleVisual(type: UnitType): VehicleVisual {
    const group = new THREE.Group();

    const wheelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.2, 10);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });
    const wheelOffsets: [number, number][] = [
        [-0.58, 0.72],
        [0.58, 0.72],
        [-0.58, -0.72],
        [0.58, -0.72],
    ];
    for (const [wx, wz] of wheelOffsets) {
        const w = new THREE.Mesh(wheelGeo, wheelMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(wx, 0.28, wz);
        group.add(w);
    }

    if (type === 'police') {
        const body = new THREE.Mesh(
            new THREE.BoxGeometry(1.15, 0.56, 2.3),
            new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.4, metalness: 0.3 })
        );
        body.position.y = 0.56;
        body.castShadow = true;

        const doors = new THREE.Mesh(
            new THREE.BoxGeometry(1.18, 0.48, 0.9),
            new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 })
        );
        doors.position.set(0, 0.58, 0.05);

        const cabin = new THREE.Mesh(
            new THREE.BoxGeometry(0.96, 0.42, 1.15),
            new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35 })
        );
        cabin.position.set(0, 1.02, -0.05);

        group.add(body, doors, cabin);
    } else if (type === 'fire') {
        const body = new THREE.Mesh(
            new THREE.BoxGeometry(1.36, 0.92, 3.0),
            new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42, metalness: 0.25 })
        );
        body.position.y = 0.74;
        body.castShadow = true;

        const stripe = new THREE.Mesh(
            new THREE.BoxGeometry(1.4, 0.16, 2.6),
            new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.2 })
        );
        stripe.position.set(0, 0.68, 0);

        const ladder = new THREE.Mesh(
            new THREE.BoxGeometry(0.5, 0.14, 2.4),
            new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.6, roughness: 0.3 })
        );
        ladder.position.set(0, 1.32, -0.2);

        group.add(body, stripe, ladder);
    } else {
        const body = new THREE.Mesh(
            new THREE.BoxGeometry(1.24, 0.88, 2.65),
            new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 })
        );
        body.position.y = 0.72;
        body.castShadow = true;

        const stripe = new THREE.Mesh(
            new THREE.BoxGeometry(1.28, 0.2, 2.3),
            new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x06b6d4, emissiveIntensity: 0.2 })
        );
        stripe.position.set(0, 0.66, -0.1);

        const crossBar = new THREE.Mesh(
            new THREE.BoxGeometry(0.18, 0.32, 0.56),
            new THREE.MeshBasicMaterial({ color: 0xef4444 })
        );
        crossBar.position.set(0.65, 0.86, -0.3);

        group.add(body, stripe, crossBar);
    }

    const strobeY = type === 'police' ? 1.32 : 1.44;
    const leftColor = type === 'fire' ? 0xf59e0b : 0xef4444;
    const rightColor = type === 'police' ? 0x3b82f6 : type === 'ambulance' ? 0xffffff : 0xef4444;

    const leftStrobe = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.15, 0.24),
        new THREE.MeshStandardMaterial({ color: leftColor, emissive: leftColor, emissiveIntensity: 0.4 })
    );
    leftStrobe.position.set(-0.24, strobeY, 0.25);

    const rightStrobe = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.15, 0.24),
        new THREE.MeshStandardMaterial({ color: rightColor, emissive: rightColor, emissiveIntensity: 0.4 })
    );
    rightStrobe.position.set(0.24, strobeY, 0.25);

    group.add(leftStrobe, rightStrobe);
    return { group, leftStrobe, rightStrobe };
}

/**
 * Constructs low-poly civilian ambient traffic car.
 */
export function createCivilianCarMesh(colorHex: number): THREE.Group {
    const group = new THREE.Group();
    const chassis = new THREE.Mesh(
        new THREE.BoxGeometry(1.0, 0.45, 1.9),
        new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.55 })
    );
    chassis.position.y = 0.36;
    const cabin = new THREE.Mesh(
        new THREE.BoxGeometry(0.82, 0.32, 0.96),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4 })
    );
    cabin.position.set(0, 0.72, -0.05);
    group.add(chassis, cabin);
    return group;
}

/**
 * Creates a glowing clickable 3D beacon marker at an emergency incident coordinate.
 */
export function createIncidentBeaconVisual(incidentId: string, severity: IncidentSeverity): IncidentVisual {
    const group = new THREE.Group();
    const color = severity === 'critical' ? 0xef4444 : severity === 'medium' ? 0xf59e0b : 0x38bdf8;

    const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.6, 2.25, 28),
        new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.16;

    const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.85, 0),
        new THREE.MeshStandardMaterial({
            color,
            emissive: color,
            emissiveIntensity: 0.9,
            roughness: 0.2,
        })
    );
    core.position.y = 2.6;

    const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.48, 4.6, 12, 1, true),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, side: THREE.DoubleSide })
    );
    beam.position.y = 2.3;

    // Invisible larger raycast cylinder so tapping/clicking in WebGL is reliable on mobile & desktop
    const hitbox = new THREE.Mesh(
        new THREE.CylinderGeometry(2.6, 2.6, 5.2, 12),
        new THREE.MeshBasicMaterial({ visible: false })
    );
    hitbox.position.y = 2.5;
    hitbox.userData.incidentId = incidentId;

    group.add(ring, core, beam, hitbox);
    return { group, ring, core, hitbox };
}
