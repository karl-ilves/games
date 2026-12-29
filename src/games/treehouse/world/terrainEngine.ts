import * as THREE from 'three';
import { GRID_RES, GROUNDWATER_LEVEL, PROP_DEFS, WATER_LEVEL, WORLD_SIZE } from '../catalog';
import { RealisticPropsFactory } from '../models/propsBuilder';
import { buildDistantHorizon, buildGiantOakTree, buildWorldTreeMesh } from '../models/realisticTree';
import { riverCenterZ, TreehouseState } from '../state/treehouseState';
import { PlacedProp, PropType, WorldTree } from '../types';
import { createRealisticTextures, RealisticTextures } from './textures';

interface DebrisParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
}

export class TerrainWorld {
  public readonly scene: THREE.Scene;
  public readonly terrainMesh: THREE.Mesh;
  public readonly waterMesh: THREE.Mesh;
  public readonly propsGroup = new THREE.Group();
  public readonly treesGroup = new THREE.Group();
  public readonly oakGroup: THREE.Group;
  public readonly digCursor: THREE.Mesh;
  public ghostGroup: THREE.Group | null = null;
  public isNight = false;

  private ghostType: PropType | null = null;
  private readonly tex: RealisticTextures;
  private readonly factory: RealisticPropsFactory;
  private readonly propMeshes = new Map<string, THREE.Group>();
  private readonly propLights = new Map<string, THREE.PointLight>();
  private readonly treeMeshes = new Map<string, THREE.Group>();
  private readonly particles: DebrisParticle[] = [];
  private readonly particleGeo = new THREE.SphereGeometry(0.09, 6, 5);
  private readonly dirtMat = new THREE.MeshStandardMaterial({ color: 0x6b442a, roughness: 0.95 });
  private readonly stoneMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9 });
  private readonly crystalMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x06b6d4, emissiveIntensity: 1.0 });

  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly playerLantern: THREE.PointLight;
  private readonly stars: THREE.Points;
  private readonly daySky = new THREE.Color(0x87ceeb);
  private readonly nightSky = new THREE.Color(0x0a1024);
  private readonly caveSky = new THREE.Color(0x070a12);

  constructor(private readonly state: TreehouseState) {
    this.tex = createRealisticTextures();
    this.factory = new RealisticPropsFactory(this.tex);

    this.scene = new THREE.Scene();
    this.scene.background = this.daySky.clone();
    this.scene.fog = new THREE.FogExp2(0x87ceeb, 0.0075);

    this.hemiLight = new THREE.HemisphereLight(0xf0f9ff, 0x3b5228, 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfffbeb, 1.4);
    this.sunLight.position.set(30, 48, 22);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 140;
    const d = 42;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.scene.add(this.sunLight);

    this.playerLantern = new THREE.PointLight(0xfef08a, 0.35, 16);
    this.scene.add(this.playerLantern);

    // Night stars dome
    const starPos = new Float32Array(300 * 3);
    for (let i = 0; i < 300; i++) {
      const a = Math.random() * Math.PI * 2;
      const b = Math.random() * Math.PI * 0.45;
      const r = 130;
      starPos[i * 3] = Math.cos(a) * Math.cos(b) * r;
      starPos[i * 3 + 1] = Math.sin(b) * r + 15;
      starPos[i * 3 + 2] = Math.sin(a) * Math.cos(b) * r;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xf8fafc, size: 0.7 }));
    this.stars.visible = false;
    this.scene.add(this.stars);

    // Smooth deformable terrain mesh
    const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, GRID_RES, GRID_RES);
    geo.rotateX(-Math.PI / 2);
    const colors = new Float32Array((GRID_RES + 1) * (GRID_RES + 1) * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.terrainMesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.02 })
    );
    this.terrainMesh.receiveShadow = true;
    this.scene.add(this.terrainMesh);

    // Flowing river & lake water plane
    this.waterMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE),
      new THREE.MeshStandardMaterial({
        color: 0x0284c7,
        roughness: 0.12,
        metalness: 0.25,
        transparent: true,
        opacity: 0.74,
      })
    );
    this.waterMesh.rotation.x = -Math.PI / 2;
    this.waterMesh.position.y = WATER_LEVEL;
    this.scene.add(this.waterMesh);

    // Underground groundwater table
    const groundwater = new THREE.Mesh(
      new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE),
      new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.15, transparent: true, opacity: 0.75 })
    );
    groundwater.rotation.x = -Math.PI / 2;
    groundwater.position.y = GROUNDWATER_LEVEL;
    this.scene.add(groundwater);

    const ringGeo = new THREE.RingGeometry(1.5, 1.8, 32);
    ringGeo.rotateX(-Math.PI / 2);
    this.digCursor = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.75, side: THREE.DoubleSide })
    );
    this.digCursor.visible = false;
    this.scene.add(this.digCursor);

    this.oakGroup = buildGiantOakTree(this.tex);
    this.scene.add(this.oakGroup);
    this.scene.add(buildDistantHorizon(this.tex));
    this.scene.add(this.treesGroup);
    this.scene.add(this.propsGroup);

    this.syncTerrainMesh();
    this.rebuildAllProps();
    this.rebuildAllTrees();
  }

  public toggleDayNight(): boolean {
    this.isNight = !this.isNight;
    this.stars.visible = this.isNight;
    return this.isNight;
  }

  public syncTerrainMesh(): void {
    const posAttr = this.terrainMesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    const colAttr = this.terrainMesh.geometry.getAttribute('color') as THREE.BufferAttribute;

    const cGrass = new THREE.Color(0x3d8240);
    const cSand = new THREE.Color(0xc2a878);
    const cSnow = new THREE.Color(0xf1f5f9);
    const cDirt = new THREE.Color(0x6b442a);
    const cStone = new THREE.Color(0x64748b);
    const cDeep = new THREE.Color(0x1e293b);
    const tmp = new THREE.Color();

    for (let iz = 0; iz <= GRID_RES; iz++) {
      for (let ix = 0; ix <= GRID_RES; ix++) {
        const i = iz * (GRID_RES + 1) + ix;
        const wx = (ix / GRID_RES - 0.5) * WORLD_SIZE;
        const wz = (iz / GRID_RES - 0.5) * WORLD_SIZE;
        const h = this.state.heights[i];
        posAttr.setY(i, h);

        const nearRiver = Math.abs(wz - riverCenterZ(wx)) < 6.2;
        if (h >= 10.2) {
          tmp.copy(cStone).lerp(cSnow, Math.min(1, (h - 10.2) / 3.0));
        } else if (h >= 4.2) {
          tmp.copy(cGrass).lerp(cStone, Math.min(1, (h - 4.2) / 3.0));
        } else if (nearRiver && h >= -1.8 && h <= 0.35) {
          tmp.copy(cSand);
        } else if (h >= -0.35) {
          tmp.copy(cGrass);
        } else if (h >= -2.5) {
          tmp.copy(cGrass).lerp(cDirt, Math.min(1, (-h - 0.35) / 2.15));
        } else if (h >= -6.0) {
          tmp.copy(cDirt).lerp(cStone, Math.min(1, (-h - 2.5) / 3.5));
        } else {
          tmp.copy(cStone).lerp(cDeep, Math.min(1, (-h - 6.0) / 4.0));
        }
        colAttr.setXYZ(i, tmp.r, tmp.g, tmp.b);
      }
    }

    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    this.terrainMesh.geometry.computeVertexNormals();
  }

  public rebuildAllTrees(): void {
    for (const m of this.treeMeshes.values()) this.treesGroup.remove(m);
    this.treeMeshes.clear();
    for (const t of this.state.trees) this.mountTree(t);
  }

  public mountTree(t: WorldTree): void {
    const mesh = buildWorldTreeMesh(t, this.tex);
    this.treesGroup.add(mesh);
    this.treeMeshes.set(t.id, mesh);
  }

  public unmountTree(id: string): void {
    const m = this.treeMeshes.get(id);
    if (m) {
      this.treesGroup.remove(m);
      this.treeMeshes.delete(id);
    }
  }

  public rebuildAllProps(): void {
    for (const m of this.propMeshes.values()) this.propsGroup.remove(m);
    this.propMeshes.clear();
    for (const l of this.propLights.values()) this.scene.remove(l);
    this.propLights.clear();
    for (const p of this.state.props) this.mountProp(p);
  }

  public mountProp(p: PlacedProp): void {
    const mesh = this.factory.create(p.type, p.id, false);
    mesh.position.set(p.x, p.y, p.z);
    mesh.rotation.y = p.rotY;
    this.propsGroup.add(mesh);
    this.propMeshes.set(p.id, mesh);

    if (PROP_DEFS[p.type].isLight && this.propLights.size < 20) {
      const light = new THREE.PointLight(p.type === 'campfire' ? 0xff7b29 : 0xffb74d, 2.2, 18);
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
    const mat = oreType === 'crystal' ? this.crystalMat : depth < -2.5 ? this.stoneMat : this.dirtMat;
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
    // Grow planted saplings smoothly
    for (const t of this.state.trees) {
      if (t.growth < 1.0) {
        t.growth = Math.min(1.0, t.growth + dt * 0.035);
        const m = this.treeMeshes.get(t.id);
        if (m) m.scale.setScalar(t.growth);
      }
    }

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
    const baseSky = this.isNight ? this.nightSky : this.daySky;
    const bg = baseSky.clone().lerp(this.caveSky, depthFactor);
    (this.scene.background as THREE.Color).copy(bg);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(bg);
      this.scene.fog.density = THREE.MathUtils.lerp(this.isNight ? 0.014 : 0.0075, 0.045, depthFactor);
    }
    const sunBase = this.isNight ? 0.22 : 1.4;
    const hemiBase = this.isNight ? 0.32 : 0.95;
    this.sunLight.intensity = THREE.MathUtils.lerp(sunBase, 0.08, depthFactor);
    this.hemiLight.intensity = THREE.MathUtils.lerp(hemiBase, 0.25, depthFactor);
    this.playerLantern.intensity = THREE.MathUtils.lerp(this.isNight ? 1.4 : 0.3, 1.9, depthFactor);
  }
}
