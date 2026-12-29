import * as THREE from 'three';
import { BlockType } from '../types';
import { RealisticTextures } from '../world/textures';

export class RealisticBlockFactory {
  private readonly mats: Record<string, THREE.MeshStandardMaterial>;

  private readonly cubeGeo = new THREE.BoxGeometry(1, 1, 1);
  private readonly smoothSoilGeo = new THREE.BoxGeometry(1.01, 1.01, 1.01);
  private readonly cylinderTrunkGeo = new THREE.CylinderGeometry(0.56, 0.62, 1.04, 14);
  private readonly foliageGeo = new THREE.DodecahedronGeometry(0.72, 1);
  private readonly tuftGeo = new THREE.ConeGeometry(0.08, 0.24, 5);
  private readonly crystalGeo = new THREE.OctahedronGeometry(0.24, 0);
  private readonly nuggetGeo = new THREE.DodecahedronGeometry(0.16, 0);
  private readonly railGeo = new THREE.CylinderGeometry(0.05, 0.05, 1.0, 8);
  private readonly rungGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.72, 8);

  constructor(tex: RealisticTextures) {
    this.mats = {
      grass: new THREE.MeshStandardMaterial({ map: tex.grass, roughness: 0.92, metalness: 0.02 }),
      dirt: new THREE.MeshStandardMaterial({ map: tex.dirt, roughness: 0.96, metalness: 0.0 }),
      stone: new THREE.MeshStandardMaterial({ map: tex.stone, roughness: 0.88, metalness: 0.05 }),
      bedrock: new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.95, metalness: 0.1 }),
      iron: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.35, metalness: 0.78 }),
      gold: new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0x854d0e, emissiveIntensity: 0.2, roughness: 0.25, metalness: 0.88 }),
      crystal: new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x06b6d4, emissiveIntensity: 0.7, roughness: 0.12, metalness: 0.2, transparent: true, opacity: 0.88 }),
      bark: new THREE.MeshStandardMaterial({ map: tex.bark, roughness: 0.92, metalness: 0.0 }),
      leaves: new THREE.MeshStandardMaterial({ map: tex.leaves, roughness: 0.85, metalness: 0.0 }),
      plank: new THREE.MeshStandardMaterial({ map: tex.plank, roughness: 0.78, metalness: 0.04 }),
      beam: new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.85, metalness: 0.05 }),
      glass: new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.08, metalness: 0.15, transparent: true, opacity: 0.38 }),
      shingle: new THREE.MeshStandardMaterial({ map: tex.shingle, roughness: 0.82, metalness: 0.05 }),
      concrete: new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.85, metalness: 0.08 }),
      flame: new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf97316, emissiveIntensity: 1.5, roughness: 0.2 }),
      ironDark: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.8 }),
    };
  }

  public create(type: BlockType, x: number, y: number, z: number): THREE.Object3D {
    const obj = this.buildMesh(type, x, y, z);
    obj.position.set(x, y, z);
    obj.userData.blockPos = [x, y, z];
    return obj;
  }

  private buildMesh(type: BlockType, x: number, y: number, z: number): THREE.Object3D {
    if (type === 'log') {
      const m = new THREE.Mesh(this.cylinderTrunkGeo, this.mats.bark);
      m.castShadow = true;
      m.receiveShadow = true;
      return m;
    }

    if (type === 'leaves') {
      const g = new THREE.Group();
      const main = new THREE.Mesh(this.foliageGeo, this.mats.leaves);
      main.rotation.set((x * 0.7) % 3, (y * 0.9) % 3, (z * 0.5) % 3);
      main.scale.set(1.05, 0.9, 1.05);
      main.castShadow = true;
      main.receiveShadow = true;
      g.add(main);
      return g;
    }

    if (type === 'grass') {
      const g = new THREE.Group();
      const base = new THREE.Mesh(this.smoothSoilGeo, this.mats.grass);
      base.receiveShadow = true;
      g.add(base);
      if ((Math.abs(x * 7 + z * 13) % 5) === 0 && !(x >= -2 && x <= 3 && z >= -2 && z <= 3)) {
        for (let i = 0; i < 3; i++) {
          const blade = new THREE.Mesh(this.tuftGeo, this.mats.leaves);
          blade.position.set((i - 1) * 0.2, 0.6, ((i * 3) % 2 - 0.5) * 0.22);
          blade.rotation.z = (i - 1) * 0.18;
          g.add(blade);
        }
      }
      return g;
    }

    if (type === 'iron_ore' || type === 'gold_ore') {
      const g = new THREE.Group();
      const rock = new THREE.Mesh(this.cubeGeo, this.mats.stone);
      rock.receiveShadow = true;
      g.add(rock);
      const oreMat = type === 'gold_ore' ? this.mats.gold : this.mats.iron;
      for (const [ox, oy, oz] of [[0.42, 0.15, 0.2], [-0.42, -0.1, -0.15], [0.1, 0.42, -0.2], [0.2, -0.15, 0.42]]) {
        const nug = new THREE.Mesh(this.nuggetGeo, oreMat);
        nug.position.set(ox, oy, oz);
        g.add(nug);
      }
      return g;
    }

    if (type === 'crystal') {
      const g = new THREE.Group();
      const base = new THREE.Mesh(this.cubeGeo, this.mats.stone);
      base.receiveShadow = true;
      g.add(base);
      for (let i = 0; i < 3; i++) {
        const shard = new THREE.Mesh(this.crystalGeo, this.mats.crystal);
        shard.position.set((i - 1) * 0.24, 0.52, (i % 2 === 0 ? 0.12 : -0.12));
        shard.rotation.set(0.2 * i, i * 0.8, (i - 1) * 0.35);
        shard.scale.set(0.8, 1.5, 0.8);
        g.add(shard);
      }
      return g;
    }

    if (type === 'wood_plank') {
      const g = new THREE.Group();
      const deck = new THREE.Mesh(new THREE.BoxGeometry(1, 0.24, 1), this.mats.plank);
      deck.position.y = 0.38;
      deck.castShadow = true;
      deck.receiveShadow = true;
      const beam1 = new THREE.Mesh(new THREE.BoxGeometry(1, 0.18, 0.16), this.mats.beam);
      beam1.position.set(0, 0.18, -0.32);
      const beam2 = new THREE.Mesh(new THREE.BoxGeometry(1, 0.18, 0.16), this.mats.beam);
      beam2.position.set(0, 0.18, 0.32);
      g.add(deck, beam1, beam2);
      return g;
    }

    if (type === 'wall') {
      const g = new THREE.Group();
      const panel = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 0.92), this.mats.plank);
      panel.castShadow = true;
      panel.receiveShadow = true;
      const postL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.02, 1.0), this.mats.beam);
      postL.position.x = -0.43;
      const postR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.02, 1.0), this.mats.beam);
      postR.position.x = 0.43;
      g.add(panel, postL, postR);
      return g;
    }

    if (type === 'window') {
      const g = new THREE.Group();
      const pane = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.88, 0.1), this.mats.glass);
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(1, 0.1, 0.18), this.mats.beam);
      topBar.position.y = 0.45;
      const botBar = new THREE.Mesh(new THREE.BoxGeometry(1, 0.1, 0.18), this.mats.beam);
      botBar.position.y = -0.45;
      const leftBar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1, 0.18), this.mats.beam);
      leftBar.position.x = -0.45;
      const rightBar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1, 0.18), this.mats.beam);
      rightBar.position.x = 0.45;
      g.add(pane, topBar, botBar, leftBar, rightBar);
      return g;
    }

    if (type === 'roof') {
      const g = new THREE.Group();
      const slope = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.22, 1.15), this.mats.shingle);
      slope.rotation.x = 0.28;
      slope.castShadow = true;
      slope.receiveShadow = true;
      g.add(slope);
      return g;
    }

    if (type === 'ladder') {
      const g = new THREE.Group();
      const l = new THREE.Mesh(this.railGeo, this.mats.beam);
      l.position.x = -0.34;
      const r = new THREE.Mesh(this.railGeo, this.mats.beam);
      r.position.x = 0.34;
      g.add(l, r);
      for (const ry of [-0.32, 0, 0.32]) {
        const rung = new THREE.Mesh(this.rungGeo, this.mats.plank);
        rung.rotation.z = Math.PI / 2;
        rung.position.y = ry;
        g.add(rung);
      }
      return g;
    }

    if (type === 'torch') {
      const g = new THREE.Group();
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.56, 8), this.mats.beam);
      stick.position.y = -0.18;
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.08, 8), this.mats.ironDark);
      collar.position.y = 0.06;
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.22, 8), this.mats.flame);
      flame.position.y = 0.2;
      g.add(stick, collar, flame);
      return g;
    }

    if (type === 'chest') {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.52, 0.64), this.mats.plank);
      body.position.y = -0.22;
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.84, 12, 1, false, 0, Math.PI), this.mats.beam);
      lid.rotation.z = Math.PI / 2;
      lid.rotation.y = Math.PI / 2;
      lid.position.y = 0.04;
      const lock = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.08), this.mats.gold);
      lock.position.set(0, -0.02, 0.34);
      g.add(body, lid, lock);
      return g;
    }

    const mat =
      type === 'dirt' ? this.mats.dirt
      : type === 'stone' ? this.mats.stone
      : type === 'stone_brick' ? this.mats.concrete
      : this.mats.bedrock;
    const mesh = new THREE.Mesh(this.cubeGeo, mat);
    mesh.receiveShadow = true;
    mesh.castShadow = y >= 0;
    return mesh;
  }
}
