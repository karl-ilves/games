import * as THREE from 'three';
import { PropType } from '../types';
import { RealisticTextures } from '../world/textures';

export class RealisticPropsFactory {
  private readonly mats: Record<string, THREE.MeshStandardMaterial>;

  constructor(tex: RealisticTextures) {
    this.mats = {
      plank: new THREE.MeshStandardMaterial({ map: tex.plank, roughness: 0.76, metalness: 0.04 }),
      beam: new THREE.MeshStandardMaterial({ color: 0x4a2e18, roughness: 0.88, metalness: 0.04 }),
      bark: new THREE.MeshStandardMaterial({ map: tex.bark, roughness: 0.92 }),
      glass: new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.06, metalness: 0.2, transparent: true, opacity: 0.36 }),
      shingle: new THREE.MeshStandardMaterial({ map: tex.shingle, roughness: 0.82, metalness: 0.05 }),
      concrete: new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.86, metalness: 0.08 }),
      flame: new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf97316, emissiveIntensity: 1.8, roughness: 0.2 }),
      iron: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.85 }),
      gold: new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25, metalness: 0.88 }),
      stone: new THREE.MeshStandardMaterial({ map: tex.stone, roughness: 0.9 }),
    };
  }

  public create(type: PropType, id: string, isGhost = false): THREE.Group {
    const g = this.build(type);
    g.userData.propId = id;
    g.userData.propType = type;
    if (isGhost) {
      g.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          const cloned = (child.material as THREE.Material).clone();
          cloned.transparent = true;
          cloned.opacity = 0.45;
          child.material = cloned;
        }
      });
    }
    return g;
  }

  private build(type: PropType): THREE.Group {
    const g = new THREE.Group();

    if (type === 'deck') {
      const floor = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.2, 3.3), this.mats.plank);
      floor.position.y = 0.12;
      floor.castShadow = true;
      floor.receiveShadow = true;
      g.add(floor);
      for (const offset of [-1.2, 0, 1.2]) {
        const joist = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 0.18), this.mats.beam);
        joist.position.set(0, -0.04, offset);
        g.add(joist);
      }
      return g;
    }

    if (type === 'wall') {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.3, 0.22), this.mats.plank);
      wall.position.y = 1.15;
      wall.castShadow = true;
      wall.receiveShadow = true;
      g.add(wall);
      for (const px of [-1.42, 0, 1.42]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.35, 10), this.mats.beam);
        post.position.set(px, 1.17, 0);
        g.add(post);
      }
      return g;
    }

    if (type === 'window') {
      const pane = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.9, 0.08), this.mats.glass);
      pane.position.y = 1.15;
      const top = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.22, 0.24), this.mats.beam);
      top.position.y = 2.2;
      const bot = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.35, 0.24), this.mats.plank);
      bot.position.y = 0.175;
      const left = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.3, 10), this.mats.beam);
      left.position.set(-1.42, 1.15, 0);
      const right = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.3, 10), this.mats.beam);
      right.position.set(1.42, 1.15, 0);
      g.add(pane, top, bot, left, right);
      return g;
    }

    if (type === 'roof') {
      const leftSlope = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.18, 2.2), this.mats.shingle);
      leftSlope.position.set(0, 0.52, -0.82);
      leftSlope.rotation.x = 0.45;
      leftSlope.castShadow = true;
      const rightSlope = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.18, 2.2), this.mats.shingle);
      rightSlope.position.set(0, 0.52, 0.82);
      rightSlope.rotation.x = -0.45;
      rightSlope.castShadow = true;
      const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.65, 10), this.mats.beam);
      ridge.rotation.z = Math.PI / 2;
      ridge.position.y = 0.96;
      g.add(leftSlope, rightSlope, ridge);
      return g;
    }

    if (type === 'ladder') {
      for (const sx of [-0.36, 0.36]) {
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 3.4, 10), this.mats.beam);
        rail.position.set(sx, 1.7, 0);
        rail.castShadow = true;
        g.add(rail);
      }
      for (let ry = 0.35; ry <= 3.15; ry += 0.46) {
        const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.72, 10), this.mats.plank);
        rung.rotation.z = Math.PI / 2;
        rung.position.set(0, ry, 0);
        g.add(rung);
      }
      return g;
    }

    if (type === 'torch') {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 1.0, 10), this.mats.beam);
      post.position.y = 0.5;
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.06, 0.12, 10), this.mats.iron);
      cup.position.y = 1.0;
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 10), this.mats.flame);
      flame.position.y = 1.18;
      g.add(post, cup, flame);
      return g;
    }

    if (type === 'bunker_slab') {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.28, 3.6), this.mats.concrete);
      slab.position.y = 0.14;
      slab.castShadow = true;
      slab.receiveShadow = true;
      g.add(slab);
      return g;
    }

    if (type === 'chest') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.48, 0.68), this.mats.plank);
      body.position.y = 0.24;
      body.castShadow = true;
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 1.0, 12, 1, false, 0, Math.PI), this.mats.beam);
      lid.rotation.z = Math.PI / 2;
      lid.rotation.y = Math.PI / 2;
      lid.position.y = 0.48;
      const lock = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.08), this.mats.gold);
      lock.position.set(0, 0.44, 0.35);
      g.add(body, lid, lock);
      return g;
    }

    // Campfire
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const stone = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), this.mats.stone);
      stone.position.set(Math.cos(a) * 0.45, 0.1, Math.sin(a) * 0.45);
      stone.scale.set(1.2, 0.7, 1.0);
      g.add(stone);
    }
    for (let i = 0; i < 3; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.75, 8), this.mats.bark);
      log.position.y = 0.14;
      log.rotation.z = Math.PI / 2.2;
      log.rotation.y = (i * Math.PI) / 3;
      g.add(log);
    }
    const fire = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.55, 10), this.mats.flame);
    fire.position.y = 0.35;
    g.add(fire);
    return g;
  }
}
