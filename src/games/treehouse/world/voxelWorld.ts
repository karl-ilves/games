import * as THREE from 'three';
import { BLOCK_DEFS, WORLD_RADIUS } from '../catalog';
import { blockKey, parseBlockKey, TreehouseState } from '../state/treehouseState';
import { BlockType } from '../types';

export class VoxelWorld {
  public readonly scene: THREE.Scene;
  public readonly blockGroup = new THREE.Group();
  public readonly highlightMesh: THREE.LineSegments;
  public readonly blockMeshes = new Map<string, THREE.Object3D>();
  private readonly torchLights = new Map<string, THREE.PointLight>();
  private readonly materials = new Map<BlockType, THREE.MeshLambertMaterial>();

  private readonly cubeGeo = new THREE.BoxGeometry(1, 1, 1);
  private readonly ladderRailGeo = new THREE.BoxGeometry(0.1, 1, 0.1);
  private readonly ladderRungGeo = new THREE.BoxGeometry(0.7, 0.08, 0.08);
  private readonly torchStickGeo = new THREE.BoxGeometry(0.14, 0.55, 0.14);
  private readonly torchFlameGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
  private readonly chestLatchGeo = new THREE.BoxGeometry(0.18, 0.16, 0.08);

  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly playerLantern: THREE.PointLight;
  private readonly daySky = new THREE.Color(0x7dd3fc);
  private readonly caveSky = new THREE.Color(0x0b1120);

  constructor(private readonly state: TreehouseState) {
    this.scene = new THREE.Scene();
    this.scene.background = this.daySky.clone();
    this.scene.fog = new THREE.Fog(0x7dd3fc, 22, 62);

    this.hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x334155, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfffbeb, 1.05);
    this.sunLight.position.set(18, 32, 14);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 90;
    const d = 24;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.scene.add(this.sunLight);

    this.playerLantern = new THREE.PointLight(0xfef08a, 0.45, 11);
    this.scene.add(this.playerLantern);

    const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.02, 1.02, 1.02));
    this.highlightMesh = new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 })
    );
    this.highlightMesh.visible = false;
    this.scene.add(this.highlightMesh);

    this.scene.add(this.blockGroup);
    this.buildDistantForest();
    this.rebuildAll();
  }

  private getMaterial(type: BlockType): THREE.MeshLambertMaterial {
    const existing = this.materials.get(type);
    if (existing) return existing;
    const def = BLOCK_DEFS[type];
    const mat = new THREE.MeshLambertMaterial({
      color: def.color,
      emissive: def.emissive ?? 0x000000,
      emissiveIntensity: def.emissiveIntensity ?? 0,
      transparent: !!def.transparent,
      opacity: def.opacity ?? 1,
    });
    this.materials.set(type, mat);
    return mat;
  }

  private buildDistantForest(): void {
    const forest = new THREE.Group();
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x5c3a21 });
    const leafMat = new THREE.MeshLambertMaterial({ color: 0x15803d });
    const groundMat = new THREE.MeshLambertMaterial({ color: 0x166534 });

    const ring = new THREE.Mesh(new THREE.RingGeometry(WORLD_RADIUS + 1.2, 80, 32), groundMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.48;
    forest.add(ring);

    for (let i = 0; i < 28; i++) {
      const ang = (i / 28) * Math.PI * 2;
      const dist = WORLD_RADIUS + 5 + (i % 3) * 4;
      const tx = Math.cos(ang) * dist;
      const tz = Math.sin(ang) * dist;
      const trunk = new THREE.Mesh(new THREE.BoxGeometry(1.2, 5, 1.2), trunkMat);
      trunk.position.set(tx, 3, tz);
      const crown = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.6, 3.8), leafMat);
      crown.position.set(tx, 6.8, tz);
      forest.add(trunk, crown);
    }
    this.scene.add(forest);
  }

  private createBlockObject(type: BlockType, x: number, y: number, z: number): THREE.Object3D {
    const mat = this.getMaterial(type);
    if (type === 'ladder') {
      const g = new THREE.Group();
      const leftRail = new THREE.Mesh(this.ladderRailGeo, mat);
      leftRail.position.set(-0.34, 0, 0);
      const rightRail = new THREE.Mesh(this.ladderRailGeo, mat);
      rightRail.position.set(0.34, 0, 0);
      g.add(leftRail, rightRail);
      for (const ry of [-0.32, 0, 0.32]) {
        const rung = new THREE.Mesh(this.ladderRungGeo, mat);
        rung.position.set(0, ry, 0);
        g.add(rung);
      }
      g.position.set(x, y, z);
      g.userData.blockPos = [x, y, z];
      return g;
    }

    if (type === 'torch') {
      const g = new THREE.Group();
      const stick = new THREE.Mesh(this.torchStickGeo, this.getMaterial('log'));
      stick.position.set(0, -0.18, 0);
      const flame = new THREE.Mesh(this.torchFlameGeo, mat);
      flame.position.set(0, 0.16, 0);
      g.add(stick, flame);
      g.position.set(x, y, z);
      g.userData.blockPos = [x, y, z];
      return g;
    }

    if (type === 'chest') {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.78, 0.86), mat);
      body.position.set(0, -0.1, 0);
      const latch = new THREE.Mesh(this.chestLatchGeo, this.getMaterial('gold_ore'));
      latch.position.set(0, -0.02, 0.44);
      g.add(body, latch);
      g.position.set(x, y, z);
      g.userData.blockPos = [x, y, z];
      return g;
    }

    const mesh = new THREE.Mesh(this.cubeGeo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = y >= 0 && type !== 'window';
    mesh.receiveShadow = true;
    mesh.userData.blockPos = [x, y, z];
    return mesh;
  }

  public rebuildAll(): void {
    for (const obj of this.blockMeshes.values()) {
      this.blockGroup.remove(obj);
    }
    this.blockMeshes.clear();

    for (const light of this.torchLights.values()) {
      this.scene.remove(light);
    }
    this.torchLights.clear();

    for (const [k] of this.state.blocks) {
      const [x, y, z] = parseBlockKey(k);
      this.syncSingleBlock(x, y, z);
    }
  }

  public syncArea(x: number, y: number, z: number): void {
    const coords: [number, number, number][] = [
      [x, y, z],
      [x + 1, y, z], [x - 1, y, z],
      [x, y + 1, z], [x, y - 1, z],
      [x, y, z + 1], [x, y, z - 1],
    ];
    for (const [bx, by, bz] of coords) {
      this.syncSingleBlock(bx, by, bz);
    }
  }

  private syncSingleBlock(x: number, y: number, z: number): void {
    const k = blockKey(x, y, z);
    const type = this.state.getBlock(x, y, z);
    const shouldShow = !!type && this.state.isBlockExposed(x, y, z);

    const existing = this.blockMeshes.get(k);
    if (!shouldShow || !type) {
      if (existing) {
        this.blockGroup.remove(existing);
        this.blockMeshes.delete(k);
      }
      const light = this.torchLights.get(k);
      if (light) {
        this.scene.remove(light);
        this.torchLights.delete(k);
      }
      return;
    }

    if (!existing) {
      const obj = this.createBlockObject(type, x, y, z);
      this.blockGroup.add(obj);
      this.blockMeshes.set(k, obj);
      if (type === 'torch' && this.torchLights.size < 18) {
        const pt = new THREE.PointLight(0xffb74d, 1.35, 11);
        pt.position.set(x, y + 0.25, z);
        this.scene.add(pt);
        this.torchLights.set(k, pt);
      }
    }
  }

  public updateDepthLighting(playerPos: THREE.Vector3): void {
    this.playerLantern.position.set(playerPos.x, playerPos.y + 1.4, playerPos.z);
    const depthFactor = THREE.MathUtils.clamp(-playerPos.y / 5, 0, 1);
    const bg = this.daySky.clone().lerp(this.caveSky, depthFactor);
    (this.scene.background as THREE.Color).copy(bg);
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.copy(bg);
      this.scene.fog.near = THREE.MathUtils.lerp(22, 6, depthFactor);
      this.scene.fog.far = THREE.MathUtils.lerp(62, 24, depthFactor);
    }
    this.sunLight.intensity = THREE.MathUtils.lerp(1.05, 0.08, depthFactor);
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.85, 0.28, depthFactor);
    this.playerLantern.intensity = THREE.MathUtils.lerp(0.35, 1.35, depthFactor);
  }
}
