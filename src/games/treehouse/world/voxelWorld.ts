import * as THREE from 'three';
import { WORLD_RADIUS } from '../catalog';
import { RealisticBlockFactory } from '../models/realisticMeshes';
import { blockKey, parseBlockKey, TreehouseState } from '../state/treehouseState';
import { createRealisticTextures } from './textures';

export class VoxelWorld {
  public readonly scene: THREE.Scene;
  public readonly blockGroup = new THREE.Group();
  public readonly highlightMesh: THREE.LineSegments;
  public readonly blockMeshes = new Map<string, THREE.Object3D>();
  private readonly torchLights = new Map<string, THREE.PointLight>();
  private readonly factory: RealisticBlockFactory;

  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly playerLantern: THREE.PointLight;
  private readonly daySky = new THREE.Color(0x93c5fd);
  private readonly caveSky = new THREE.Color(0x090d16);

  constructor(private readonly state: TreehouseState) {
    const tex = createRealisticTextures();
    this.factory = new RealisticBlockFactory(tex);

    this.scene = new THREE.Scene();
    this.scene.background = this.daySky.clone();
    this.scene.fog = new THREE.FogExp2(0x93c5fd, 0.014);

    this.hemiLight = new THREE.HemisphereLight(0xf0f9ff, 0x365314, 0.9);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff7ed, 1.35);
    this.sunLight.position.set(22, 34, 16);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 95;
    const d = 24;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.scene.add(this.sunLight);

    this.playerLantern = new THREE.PointLight(0xfef08a, 0.4, 13);
    this.scene.add(this.playerLantern);

    const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.03, 1.03, 1.03));
    this.highlightMesh = new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.85 })
    );
    this.highlightMesh.visible = false;
    this.scene.add(this.highlightMesh);

    this.scene.add(this.blockGroup);
    this.buildDistantForest(tex.grass, tex.bark, tex.leaves, tex.stone);
    this.rebuildAll();
  }

  private buildDistantForest(
    grassTex: THREE.Texture,
    barkTex: THREE.Texture,
    leafTex: THREE.Texture,
    stoneTex: THREE.Texture
  ): void {
    const forest = new THREE.Group();
    const groundMat = new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.95 });
    const trunkMat = new THREE.MeshStandardMaterial({ map: barkTex, roughness: 0.92 });
    const leafMat = new THREE.MeshStandardMaterial({ map: leafTex, roughness: 0.85 });
    const rockMat = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.9 });

    const ring = new THREE.Mesh(new THREE.RingGeometry(WORLD_RADIUS + 1.0, 95, 48), groundMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.48;
    ring.receiveShadow = true;
    forest.add(ring);

    for (let i = 0; i < 34; i++) {
      const ang = (i / 34) * Math.PI * 2;
      const dist = WORLD_RADIUS + 4 + (i % 4) * 5;
      const tx = Math.cos(ang) * dist;
      const tz = Math.sin(ang) * dist;
      const h = 5 + (i % 3) * 2;

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.58, h, 10), trunkMat);
      trunk.position.set(tx, h / 2 + 0.4, tz);
      trunk.castShadow = true;
      forest.add(trunk);

      for (let c = 0; c < 3; c++) {
        const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(2.1 - c * 0.25, 1), leafMat);
        crown.position.set(tx + (c - 1) * 0.7, h + 1.1 + (c === 1 ? 0.9 : 0), tz + ((c % 2) - 0.5) * 0.8);
        crown.castShadow = true;
        forest.add(crown);
      }

      if (i % 3 === 0) {
        const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(0.9 + (i % 2) * 0.4, 1), rockMat);
        boulder.position.set(tx * 0.88, 0.7, tz * 0.88);
        boulder.scale.set(1.2, 0.75, 1.0);
        forest.add(boulder);
      }
    }
    this.scene.add(forest);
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
      const obj = this.factory.create(type, x, y, z);
      this.blockGroup.add(obj);
      this.blockMeshes.set(k, obj);
      if (type === 'torch' && this.torchLights.size < 18) {
        const pt = new THREE.PointLight(0xffb74d, 1.8, 13);
        pt.position.set(x, y + 0.3, z);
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
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(bg);
      this.scene.fog.density = THREE.MathUtils.lerp(0.012, 0.055, depthFactor);
    }
    this.sunLight.intensity = THREE.MathUtils.lerp(1.35, 0.08, depthFactor);
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.9, 0.28, depthFactor);
    this.playerLantern.intensity = THREE.MathUtils.lerp(0.3, 1.6, depthFactor);
  }
}
