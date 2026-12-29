import * as THREE from 'three';
import { GRID_RES, PROP_DEFS, WORLD_SIZE } from '../catalog';
import { RealisticPropsFactory } from '../models/propsBuilder';
import { buildGiantOakTree, buildSurroundingForest } from '../models/realisticTree';
import { TreehouseState } from '../state/treehouseState';
import { PlacedProp, PropType } from '../types';
import { createRealisticTextures } from './textures';

interface DebrisParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
}

export class TerrainWorld {
  public readonly scene: THREE.Scene;
  public readonly terrainMesh: THREE.Mesh;
  public readonly propsGroup = new THREE.Group();
  public readonly treeGroup: THREE.Group;
  public readonly digCursor: THREE.Mesh;
  public ghostGroup: THREE.Group | null = null;
  private ghostType: PropType | null = null;

  private readonly factory: RealisticPropsFactory;
  private readonly propMeshes = new Map<string, THREE.Group>();
  private readonly propLights = new Map<string, THREE.PointLight>();
  private readonly particles: DebrisParticle[] = [];
  private readonly particleGeo = new THREE.SphereGeometry(0.09, 6, 5);
  private readonly dirtMat = new THREE.MeshStandardMaterial({ color: 0x6b442a, roughness: 0.95 });
  private readonly stoneMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9 });
  private readonly crystalMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x06b6d4, emissiveIntensity: 1.0 });

  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly playerLantern: THREE.PointLight;
  private readonly daySky = new THREE.Color(0x87ceeb);
  private readonly caveSky = new THREE.Color(0x0b1120);

  constructor(private readonly state: TreehouseState) {
    const tex = createRealisticTextures();
    this.factory = new RealisticPropsFactory(tex);

    this.scene = new THREE.Scene();
    this.scene.background = this.daySky.clone();
    this.scene.fog = new THREE.FogExp2(0x87ceeb, 0.011);

    this.hemiLight = new THREE.HemisphereLight(0xf0f9ff, 0x3b5228, 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfffbeb, 1.4);
    this.sunLight.position.set(24, 38, 18);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 100;
    const d = 26;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.scene.add(this.sunLight);

    this.playerLantern = new THREE.PointLight(0xfef08a, 0.35, 15);
    this.scene.add(this.playerLantern);

    // Smooth deformable terrain mesh
    const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, GRID_RES, GRID_RES);
    geo.rotateX(-Math.PI / 2);
    const colors = new Float32Array((GRID_RES + 1) * (GRID_RES + 1) * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.93,
      metalness: 0.02,
    });
    this.terrainMesh = new THREE.Mesh(geo, terrainMat);
    this.terrainMesh.receiveShadow = true;
    this.scene.add(this.terrainMesh);

    // Smooth ground dig ring cursor
    const ringGeo = new THREE.RingGeometry(1.4, 1.65, 32);
    ringGeo.rotateX(-Math.PI / 2);
    this.digCursor = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.75, side: THREE.DoubleSide })
    );
    this.digCursor.visible = false;
    this.scene.add(this.digCursor);

    this.treeGroup = buildGiantOakTree(tex);
    this.scene.add(this.treeGroup);
    this.scene.add(buildSurroundingForest(tex));
    this.scene.add(this.propsGroup);

    this.syncTerrainMesh();
    this.rebuildAllProps();
  }

  public syncTerrainMesh(): void {
    const posAttr = this.terrainMesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    const colAttr = this.terrainMesh.geometry.getAttribute('color') as THREE.BufferAttribute;

    const cGrass = new THREE.Color(0x3d8240);
    const cDirt = new THREE.Color(0x6b442a);
    const cStone = new THREE.Color(0x64748b);
    const cDeep = new THREE.Color(0x334155);
    const tmp = new THREE.Color();

    for (let i = 0; i < posAttr.count; i++) {
      const h = this.state.heights[i];
      posAttr.setY(i, h);

      if (h >= -0.35) {
        tmp.copy(cGrass);
      } else if (h >= -2.4) {
        const t = Math.min(1, (-h - 0.35) / 2.05);
        tmp.copy(cGrass).lerp(cDirt, t);
      } else if (h >= -5.5) {
        const t = Math.min(1, (-h - 2.4) / 3.1);
        tmp.copy(cDirt).lerp(cStone, t);
      } else {
        const t = Math.min(1, (-h - 5.5) / 3.5);
        tmp.copy(cStone).lerp(cDeep, t);
      }
      colAttr.setXYZ(i, tmp.r, tmp.g, tmp.b);
    }

    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    this.terrainMesh.geometry.computeVertexNormals();
  }

  public rebuildAllProps(): void {
    for (const m of this.propMeshes.values()) this.propsGroup.remove(m);
    this.propMeshes.clear();
    for (const l of this.propLights.values()) this.scene.remove(l);
    this.propLights.clear();

    for (const p of this.state.props) {
      this.mountProp(p);
    }
  }

  public mountProp(p: PlacedProp): void {
    const mesh = this.factory.create(p.type, p.id, false);
    mesh.position.set(p.x, p.y, p.z);
    mesh.rotation.y = p.rotY;
    this.propsGroup.add(mesh);
    this.propMeshes.set(p.id, mesh);

    if (PROP_DEFS[p.type].isLight && this.propLights.size < 20) {
      const light = new THREE.PointLight(p.type === 'campfire' ? 0xff7b29 : 0xffb74d, 2.2, 16);
      light.position.set(p.x, p.y + (p.type === 'torch' ? 1.25 : 0.6), p.z);
      this.scene.add(light);
      this.propLights.set(p.id, light);
    }
  }

  public unmountProp(id: string): void {
    const m = this.propMeshes.get(id);
    if (m) {
      this.propsGroup.remove(m);
      this.propMeshes.delete(id);
    }
    const l = this.propLights.get(id);
    if (l) {
      this.scene.remove(l);
      this.propLights.delete(id);
    }
  }

  public setGhostPreview(type: PropType | null, pos?: THREE.Vector3, rotY = 0): void {
    if (!type || !pos) {
      if (this.ghostGroup) this.ghostGroup.visible = false;
      return;
    }
    if (this.ghostType !== type || !this.ghostGroup) {
      if (this.ghostGroup) this.scene.remove(this.ghostGroup);
      this.ghostGroup = this.factory.create(type, 'ghost', true);
      this.ghostType = type;
      this.scene.add(this.ghostGroup);
    }
    this.ghostGroup.visible = true;
    this.ghostGroup.position.copy(pos);
    this.ghostGroup.rotation.y = rotY;
  }

  public spawnDigParticles(pos: THREE.Vector3, oreType: 'none' | 'iron' | 'gold' | 'crystal', depth: number): void {
    const mat = oreType === 'crystal' ? this.crystalMat : depth < -2.4 ? this.stoneMat : this.dirtMat;
    for (let i = 0; i < 10; i++) {
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.set(pos.x + (Math.random() - 0.5) * 0.8, pos.y + 0.2, pos.z + (Math.random() - 0.5) * 0.8);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3((Math.random() - 0.5) * 4.5, 2.5 + Math.random() * 3.5, (Math.random() - 0.5) * 4.5),
        life: 0.55 + Math.random() * 0.35,
      });
    }
  }

  public updateEffects(dt: number, playerPos: THREE.Vector3): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= 14 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
    }

    this.playerLantern.position.set(playerPos.x, playerPos.y + 1.45, playerPos.z);
    const depthFactor = THREE.MathUtils.clamp(-playerPos.y / 4.5, 0, 1);
    const bg = this.daySky.clone().lerp(this.caveSky, depthFactor);
    (this.scene.background as THREE.Color).copy(bg);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(bg);
      this.scene.fog.density = THREE.MathUtils.lerp(0.011, 0.048, depthFactor);
    }
    this.sunLight.intensity = THREE.MathUtils.lerp(1.4, 0.1, depthFactor);
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.95, 0.3, depthFactor);
    this.playerLantern.intensity = THREE.MathUtils.lerp(0.3, 1.8, depthFactor);
  }
}
