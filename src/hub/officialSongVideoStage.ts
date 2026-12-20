import * as THREE from 'three';
import { AvatarRig } from '../shared/avatar/AvatarRig';
import { AvatarConfig } from '../shared/avatar/types';
import { DEFAULT_AVATAR_CONFIG } from '../shared/avatar/catalog';
import { PRESET_OUTFITS } from '../shared/avatar/outfits';
import { supabase } from '../lib/supabase';
import { getCurrentUserProfile, isOwnerUser, isPlayardOwner } from '../auth';

const OWNER_USER_ID = '5cc22da5-ea52-4623-8978-09a2c33bc5b2';
const BPM = 128;
const BEAT_SEC = 60 / BPM; // 0.46875s
const BAR_SEC = BEAT_SEC * 4; // 1.875s

// Verified Playard Owner default look (instant spawn before optional cloud/local refresh)
const OWNER_FALLBACK_CONFIG: AvatarConfig = {
    ...DEFAULT_AVATAR_CONFIG,
    bodyId: 'body_standard',
    skinColor: '#1e272e',
    faceId: 'face_smile',
    hairId: 'hair_shadow_spikes',
    hairColor: '#111111',
    topId: 'top_cyber_ninja_tunic',
    pantsId: 'pants_samurai_hakama',
    shoesId: 'shoes_shadow_ninja_tabi',
    hatId: 'hat_royal_crown',
    accessoryId: null,
    backId: 'back_dual_plasma_katanas',
    activeEmote: 'dance',
    movementStyle: 'anim_style_ninja',
};

interface FormationSlot {
    id: string;
    x: number;
    z: number;
    yaw: number;
    ringColor: number;
    isOwner?: boolean;
    outfitId?: string;
    tagLabel?: string;
    emotsByPhase: {
        intro: string;
        verse: string;
        build: string;
        dropA: string;
        dropB: string;
        bridge: string;
        finale: string;
    };
}

// Playard Owner front & center, 6 distinct avatars forming two symmetric diagonals behind him
const STAGE_FORMATION: FormationSlot[] = [
    {
        id: 'owner_center',
        x: 0,
        z: 3.2,
        yaw: 0,
        ringColor: 0xffd32a,
        isOwner: true,
        tagLabel: 'Playard Owner',
        emotsByPhase: {
            intro: 'wave',
            verse: 'dance',
            build: 'hype_clap',
            dropA: 'dance',
            dropB: 'cheer',
            bridge: 'levitate',
            finale: 'dance',
        },
    },
    {
        id: 'diag_l1_popstar',
        x: -2.45,
        z: 0.7,
        yaw: 0.14,
        ringColor: 0xff6bcb,
        outfitId: 'outfit_chibi_anime',
        emotsByPhase: {
            intro: 'dance',
            verse: 'dance',
            build: 'cheer',
            dropA: 'dance',
            dropB: 'dab',
            bridge: 'wave',
            finale: 'cheer',
        },
    },
    {
        id: 'diag_r1_cosmonaut',
        x: 2.45,
        z: 0.7,
        yaw: -0.14,
        ringColor: 0x38bdf8,
        outfitId: 'outfit_space_explorer',
        emotsByPhase: {
            intro: 'dance',
            verse: 'robot_dance',
            build: 'hype_clap',
            dropA: 'moonwalk',
            dropB: 'dance',
            bridge: 'levitate',
            finale: 'dance',
        },
    },
    {
        id: 'diag_l2_synthwave',
        x: -4.8,
        z: -1.7,
        yaw: 0.2,
        ringColor: 0xe056fd,
        outfitId: 'outfit_retro_synthwave',
        emotsByPhase: {
            intro: 'guitar',
            verse: 'dance',
            build: 'flex',
            dropA: 'guitar',
            dropB: 'robot_dance',
            bridge: 'moonwalk',
            finale: 'guitar',
        },
    },
    {
        id: 'diag_r2_demon',
        x: 4.8,
        z: -1.7,
        yaw: -0.2,
        ringColor: 0xff4757,
        outfitId: 'outfit_infernal_demon',
        emotsByPhase: {
            intro: 'flex',
            verse: 'dance',
            build: 'cheer',
            dropA: 'dance',
            dropB: 'hype_clap',
            bridge: 'matrix_dodge',
            finale: 'cheer',
        },
    },
    {
        id: 'diag_l3_archmage',
        x: -7.1,
        z: -4.1,
        yaw: 0.26,
        ringColor: 0xa855f7,
        outfitId: 'outfit_star_sorcerer',
        emotsByPhase: {
            intro: 'levitate',
            verse: 'dance',
            build: 'hype_clap',
            dropA: 'dance',
            dropB: 'cheer',
            bridge: 'levitate',
            finale: 'dance',
        },
    },
    {
        id: 'diag_r3_viking',
        x: 7.1,
        z: -4.1,
        yaw: -0.26,
        ringColor: 0xf59e0b,
        outfitId: 'outfit_viking_warlord',
        emotsByPhase: {
            intro: 'cheer',
            verse: 'dance',
            build: 'flex',
            dropA: 'dance',
            dropB: 'hype_clap',
            bridge: 'salute',
            finale: 'cheer',
        },
    },
];

interface DancerInstance {
    slot: FormationSlot;
    rig: AvatarRig;
    ringMat: THREE.MeshBasicMaterial;
}

function buildOutfitConfig(outfitId?: string): AvatarConfig {
    const preset = outfitId ? PRESET_OUTFITS.find((o) => o.id === outfitId) : undefined;
    return {
        ...DEFAULT_AVATAR_CONFIG,
        ...(preset?.config || {}),
        activeEmote: 'dance',
    };
}

function createNameBadge(text: string): { sprite: THREE.Sprite; texture: THREE.CanvasTexture; material: THREE.SpriteMaterial } {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = 'rgba(10, 15, 30, 0.9)';
        ctx.strokeStyle = '#ffd32a';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.roundRect(16, 14, 480, 68, 34);
        ctx.fill();
        ctx.stroke();

        // Crisp vector gold crown on the left side of the badge
        ctx.fillStyle = '#ffd32a';
        ctx.beginPath();
        ctx.moveTo(54, 62);
        ctx.lineTo(50, 34);
        ctx.lineTo(66, 46);
        ctx.lineTo(78, 30);
        ctx.lineTo(90, 46);
        ctx.lineTo(106, 34);
        ctx.lineTo(102, 62);
        ctx.closePath();
        ctx.fill();

        ctx.font = '800 32px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffd32a';
        ctx.fillText(`${text}  ✓`, 284, 50);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
    const sprite = new THREE.Sprite(material);
    sprite.scale.set(2.9, 0.55, 1);
    sprite.position.set(0, 4.08, 0);
    return { sprite, texture, material };
}

function createStageBanner(): { mesh: THREE.Mesh; texture: THREE.CanvasTexture; material: THREE.MeshBasicMaterial } {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const grad = ctx.createLinearGradient(0, 0, 1024, 256);
        grad.addColorStop(0, 'rgba(14, 165, 233, 0.25)');
        grad.addColorStop(0.5, 'rgba(99, 102, 241, 0.35)');
        grad.addColorStop(1, 'rgba(236, 72, 153, 0.25)');
        ctx.fillStyle = '#050914';
        ctx.fillRect(0, 0, 1024, 256);
        ctx.fillStyle = grad;
        ctx.fillRect(8, 8, 1008, 240);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 8;
        ctx.strokeRect(12, 12, 1000, 232);

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '900 84px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.fillText('PLAYARD GAMES', 512, 102);

        ctx.font = '800 38px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = '#ffd32a';
        ctx.fillText('CROWN IN THE YARD  •  OFFICIAL ANTHEM', 512, 178);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: 0.92 });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 2.85), material);
    mesh.position.set(0, 6.2, -13.2);
    return { mesh, texture, material };
}

function createOutroArtwork(): {
    mesh: THREE.Mesh;
    material: THREE.MeshBasicMaterial;
    texture: THREE.CanvasTexture;
} {
    const canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 720;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        ctx.clearRect(0, 0, 1280, 720);

        // Soft cosmic radial glow behind title card
        const glow = ctx.createRadialGradient(640, 350, 40, 640, 350, 560);
        glow.addColorStop(0, 'rgba(0, 242, 254, 0.24)');
        glow.addColorStop(0.45, 'rgba(99, 102, 241, 0.16)');
        glow.addColorStop(1, 'rgba(3, 6, 18, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, 1280, 720);

        // Ambient twinkling gold & cyan stars
        for (let i = 0; i < 42; i++) {
            const x = ((i * 293 + 97) % 1180) + 50;
            const y = ((i * 181 + 43) % 620) + 50;
            const r = (i % 3) + 1.2;
            ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 211, 42, 0.85)' : 'rgba(186, 230, 253, 0.78)';
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fill();
        }

        // Crisp royal gold crown emblem
        ctx.save();
        ctx.shadowColor = 'rgba(255, 211, 42, 0.75)';
        ctx.shadowBlur = 24;
        ctx.fillStyle = '#ffd32a';
        ctx.beginPath();
        ctx.moveTo(584, 194);
        ctx.lineTo(574, 132);
        ctx.lineTo(612, 160);
        ctx.lineTo(640, 118);
        ctx.lineTo(668, 160);
        ctx.lineTo(706, 132);
        ctx.lineTo(696, 194);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // Headline: "Playard Game"
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '900 84px "Segoe UI", system-ui, sans-serif';
        ctx.shadowColor = 'rgba(0, 242, 254, 0.65)';
        ctx.shadowBlur = 24;
        const textGrad = ctx.createLinearGradient(340, 220, 940, 320);
        textGrad.addColorStop(0, '#ffffff');
        textGrad.addColorStop(0.5, '#e0f2fe');
        textGrad.addColorStop(1, '#38bdf8');
        ctx.fillStyle = textGrad;
        ctx.fillText('Playard Game', 640, 272);
        ctx.restore();

        // Track Title: "Crown in the Yard"
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '900 66px "Segoe UI", system-ui, sans-serif';
        ctx.shadowColor = 'rgba(255, 211, 42, 0.7)';
        ctx.shadowBlur = 22;
        ctx.fillStyle = '#ffd32a';
        ctx.fillText('Crown in the Yard', 640, 372);
        ctx.restore();

        // Subtitle: "Official Song"
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '700 36px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = '#cbd5e1';
        ctx.fillText('Official Song', 640, 448);
        ctx.restore();

        // Sleek accent bar & domain tag
        const barGrad = ctx.createLinearGradient(440, 502, 840, 502);
        barGrad.addColorStop(0, 'rgba(0, 242, 254, 0)');
        barGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.95)');
        barGrad.addColorStop(1, 'rgba(255, 211, 42, 0)');
        ctx.fillStyle = barGrad;
        ctx.fillRect(420, 502, 440, 4);

        ctx.font = '700 24px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(203, 213, 225, 0.86)';
        ctx.fillText('playardgames.com', 640, 550);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        opacity: 0,
        depthTest: false,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    mesh.position.set(0, 0, -0.5);
    return { mesh, material, texture };
}

function getChoreographyEmote(slot: FormationSlot, songSec: number): string {
    const bar = songSec / BAR_SEC;
    if (bar < 8) return slot.emotsByPhase.intro;
    if (bar < 16) return slot.emotsByPhase.verse;
    if (bar < 24) return slot.emotsByPhase.build;
    if (bar < 40) return Math.floor((bar - 24) / 4) % 2 === 0 ? slot.emotsByPhase.dropA : slot.emotsByPhase.dropB;
    if (bar < 48) return slot.emotsByPhase.bridge;
    return slot.emotsByPhase.finale;
}

function readLocalOwnerAvatar(): AvatarConfig | null {
    try {
        const prof = getCurrentUserProfile();
        const isOwnerLoggedIn = !!(prof && (isPlayardOwner(prof.email) || isOwnerUser(prof)));
        const candidateKeys = [
            `playard_avatar_config_${OWNER_USER_ID}`,
            ...(isOwnerLoggedIn && prof?.id ? [`playard_avatar_config_${prof.id}`] : []),
            ...(isOwnerLoggedIn && prof?.username ? [`playard_avatar_config_${prof.username}`] : []),
        ];
        for (const k of candidateKeys) {
            const raw = localStorage.getItem(k);
            if (!raw) continue;
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object' && parsed.topId) {
                return { ...OWNER_FALLBACK_CONFIG, ...parsed };
            }
        }
    } catch {
        // Ignore invalid local storage JSON
    }
    return null;
}

async function fetchOwnerCloudAvatar(): Promise<AvatarConfig | null> {
    if (!supabase) return null;
    try {
        const { data: yardData } = await supabase
            .from('user_yards')
            .select('inventory')
            .eq('user_id', OWNER_USER_ID)
            .single();

        if (yardData && Array.isArray(yardData.inventory)) {
            for (const item of yardData.inventory) {
                if (typeof item === 'string' && item.startsWith('meta_avatar_config:')) {
                    const parsed = JSON.parse(item.slice('meta_avatar_config:'.length));
                    if (parsed && typeof parsed === 'object' && parsed.topId) {
                        return { ...OWNER_FALLBACK_CONFIG, ...parsed };
                    }
                }
            }
        }

        const { data: avatarData } = await supabase
            .from('user_avatars')
            .select('*')
            .eq('user_id', OWNER_USER_ID)
            .single();

        if (avatarData) {
            return {
                ...OWNER_FALLBACK_CONFIG,
                bodyId: avatarData.body_id || OWNER_FALLBACK_CONFIG.bodyId,
                skinColor: avatarData.skin_color || OWNER_FALLBACK_CONFIG.skinColor,
                faceId: avatarData.face_id || OWNER_FALLBACK_CONFIG.faceId,
                hairId: avatarData.hair_id || OWNER_FALLBACK_CONFIG.hairId,
                hairColor: avatarData.hair_color || OWNER_FALLBACK_CONFIG.hairColor,
                topId: avatarData.top_id || OWNER_FALLBACK_CONFIG.topId,
                pantsId: avatarData.pants_id || OWNER_FALLBACK_CONFIG.pantsId,
                shoesId: avatarData.shoes_id || OWNER_FALLBACK_CONFIG.shoesId,
                hatId: avatarData.hat_id !== undefined ? avatarData.hat_id : OWNER_FALLBACK_CONFIG.hatId,
                accessoryId: avatarData.accessory_id !== undefined ? avatarData.accessory_id : OWNER_FALLBACK_CONFIG.accessoryId,
                backId: avatarData.back_accessory_id !== undefined ? avatarData.back_accessory_id : OWNER_FALLBACK_CONFIG.backId,
                movementStyle: avatarData.movement_style || OWNER_FALLBACK_CONFIG.movementStyle,
            };
        }
    } catch {
        // Fallback already active
    }
    return null;
}

export class PlayardDanceVideoStage {
    private container: HTMLElement;
    private audio: HTMLAudioElement;
    private scene: THREE.Scene;
    private camera: THREE.PerspectiveCamera;
    private renderer: THREE.WebGLRenderer | null = null;
    private dancers: DancerInstance[] = [];
    private ownerRig: AvatarRig | null = null;
    private eqBars: THREE.Mesh[] = [];
    private eqMaterials: THREE.MeshBasicMaterial[] = [];
    private beamMeshes: THREE.Mesh[] = [];
    private beamMaterials: THREE.MeshBasicMaterial[] = [];
    private shockwaves: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }> = [];
    private starPoints: THREE.Points | null = null;
    private sparkPoints: THREE.Points | null = null;
    private sparkBasePositions: Float32Array | null = null;
    private spotCyan: THREE.PointLight | null = null;
    private spotMagenta: THREE.PointLight | null = null;
    private outroScene: THREE.Scene;
    private outroCamera: THREE.OrthographicCamera;
    private outroCurtainMat: THREE.MeshBasicMaterial | null = null;
    private outroCardMat: THREE.MeshBasicMaterial | null = null;
    private outroCardMesh: THREE.Mesh | null = null;
    private disposableAssets: Array<{ dispose: () => void }> = [];

    private rafId: number | null = null;
    private isDisposed = false;
    private isVisible = false;
    private isPaused = false;
    private cameraAspect = 1.6;
    private fallbackClock = 0;
    private lastFrameMs = 0;

    constructor(container: HTMLElement, audio: HTMLAudioElement, startPaused = false) {
        this.container = container;
        this.audio = audio;
        this.isPaused = startPaused;

        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x060a17);
        this.scene.fog = new THREE.FogExp2(0x060a17, 0.02);

        this.outroScene = new THREE.Scene();
        this.outroCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);

        const width = container.clientWidth || 440;
        const height = container.clientHeight || 260;
        this.cameraAspect = Math.max(0.75, width / height);
        this.camera = new THREE.PerspectiveCamera(44, this.cameraAspect, 0.1, 90);
        this.camera.position.set(0, 3.6, 12.2);
        this.camera.lookAt(0, 1.85, -0.4);

        try {
            const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
            renderer.autoClear = false;
            renderer.setSize(width, height);
            renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
            renderer.shadowMap.enabled = true;
            renderer.shadowMap.type = THREE.PCFSoftShadowMap;
            renderer.toneMapping = THREE.ACESFilmicToneMapping;
            renderer.toneMappingExposure = 1.2;
            container.appendChild(renderer.domElement);
            this.renderer = renderer;
        } catch (err) {
            console.warn('[PlayardDanceVideoStage] WebGL unavailable:', err);
        }

        this.buildLights();
        this.buildStageEnvironment();
        this.buildDancers();
        this.buildOutroOverlay();
        this.updateOutroCardScale();
        this.hydrateOwnerAvatar();
        this.renderSingleFrame(0);
    }

    private buildOutroOverlay() {
        const curtainGeo = new THREE.PlaneGeometry(2, 2);
        this.outroCurtainMat = new THREE.MeshBasicMaterial({
            color: 0x030612,
            transparent: true,
            opacity: 0,
            depthTest: false,
        });
        const curtainMesh = new THREE.Mesh(curtainGeo, this.outroCurtainMat);
        curtainMesh.position.set(0, 0, -1);
        this.outroScene.add(curtainMesh);
        this.disposableAssets.push(curtainGeo, this.outroCurtainMat);

        const card = createOutroArtwork();
        this.outroCardMat = card.material;
        this.outroCardMesh = card.mesh;
        this.outroScene.add(card.mesh);
        this.disposableAssets.push(card.mesh.geometry, card.material, card.texture);
    }

    private updateOutroCardScale(zoom = 1) {
        if (!this.outroCardMesh) return;
        const cardAspect = 16 / 9;
        if (this.cameraAspect >= cardAspect) {
            this.outroCardMesh.scale.set((cardAspect / this.cameraAspect) * zoom, zoom, 1);
        } else {
            this.outroCardMesh.scale.set(zoom, (this.cameraAspect / cardAspect) * zoom, 1);
        }
    }

    private buildLights() {
        this.scene.add(new THREE.AmbientLight(0xdbeafe, 0.95));

        const heroKey = new THREE.DirectionalLight(0xffffff, 1.85);
        heroKey.position.set(2, 10, 8);
        heroKey.castShadow = true;
        heroKey.shadow.mapSize.set(1024, 1024);
        this.scene.add(heroKey);

        const ownerGoldSpot = new THREE.SpotLight(0xffd32a, 2.8, 24, Math.PI / 5, 0.45);
        ownerGoldSpot.position.set(0, 10, 6.4);
        ownerGoldSpot.target.position.set(0, 1.8, 3.2);
        this.scene.add(ownerGoldSpot, ownerGoldSpot.target);

        this.spotCyan = new THREE.PointLight(0x00f2fe, 3.6, 25);
        this.spotCyan.position.set(-5.8, 5.4, 1.6);
        this.scene.add(this.spotCyan);

        this.spotMagenta = new THREE.PointLight(0xe056fd, 3.4, 25);
        this.spotMagenta.position.set(5.8, 5.4, 1.6);
        this.scene.add(this.spotMagenta);

        const frontFill = new THREE.PointLight(0xe0f2fe, 2.4, 18);
        frontFill.position.set(0, 2.8, 7.2);
        this.scene.add(frontFill);
    }

    private buildStageEnvironment() {
        // Dark reflective stage floor & vibrant neon grid
        const floor = new THREE.Mesh(
            new THREE.CircleGeometry(22, 64),
            new THREE.MeshStandardMaterial({ color: 0x0a1124, roughness: 0.3, metalness: 0.72 })
        );
        floor.rotation.x = -Math.PI / 2;
        floor.receiveShadow = true;
        this.scene.add(floor);

        const grid = new THREE.GridHelper(36, 36, 0x00f2fe, 0x1e293b);
        grid.position.y = 0.01;
        this.scene.add(grid);

        // Twin overhead neon concert truss arches
        const archSpecs = [
            { radius: 10.6, z: -1.6, color: 0x00f2fe },
            { radius: 12.2, z: -5.4, color: 0xa855f7 },
        ];
        for (const arch of archSpecs) {
            const geo = new THREE.TorusGeometry(arch.radius, 0.14, 10, 48, Math.PI);
            const mat = new THREE.MeshBasicMaterial({ color: arch.color, transparent: true, opacity: 0.85 });
            const mesh = new THREE.Mesh(geo, mat);
            mesh.position.set(0, 0, arch.z);
            this.scene.add(mesh);
            this.disposableAssets.push(geo, mat);
        }

        // Flanking neon concert light pillars
        const pillarGeo = new THREE.CylinderGeometry(0.16, 0.22, 9.5, 12);
        this.disposableAssets.push(pillarGeo);
        for (const side of [-1, 1]) {
            const mat = new THREE.MeshBasicMaterial({
                color: side < 0 ? 0x00f2fe : 0xe056fd,
                transparent: true,
                opacity: 0.78,
            });
            const p = new THREE.Mesh(pillarGeo, mat);
            p.position.set(side * 9.6, 4.75, -5.2);
            this.scene.add(p);
            this.disposableAssets.push(mat);
        }

        // Volumetric additive spotlight beams from overhead rig
        const beamGeo = new THREE.CylinderGeometry(0.22, 2.5, 13.5, 24, 1, true);
        this.disposableAssets.push(beamGeo);
        const beamConfigs = [
            { x: 0, z: 3.2, color: 0xffd32a, opacity: 0.16 },
            { x: -3.8, z: -0.6, color: 0x00f2fe, opacity: 0.12 },
            { x: 3.8, z: -0.6, color: 0xe056fd, opacity: 0.12 },
        ];
        for (const bc of beamConfigs) {
            const bMat = new THREE.MeshBasicMaterial({
                color: bc.color,
                transparent: true,
                opacity: bc.opacity,
                side: THREE.DoubleSide,
                depthWrite: false,
                blending: THREE.AdditiveBlending,
            });
            const beam = new THREE.Mesh(beamGeo, bMat);
            beam.position.set(bc.x, 6.75, bc.z);
            this.scene.add(beam);
            this.beamMeshes.push(beam);
            this.beamMaterials.push(bMat);
            this.disposableAssets.push(bMat);
        }

        // Expanding floor beat shockwave rings centered at Playard Owner
        const shockGeo = new THREE.RingGeometry(1.5, 1.72, 48);
        this.disposableAssets.push(shockGeo);
        for (let i = 0; i < 2; i++) {
            const sMat = new THREE.MeshBasicMaterial({
                color: i === 0 ? 0xffd32a : 0x00f2fe,
                transparent: true,
                opacity: 0,
                side: THREE.DoubleSide,
                depthWrite: false,
                blending: THREE.AdditiveBlending,
            });
            const ring = new THREE.Mesh(shockGeo, sMat);
            ring.rotation.x = -Math.PI / 2;
            ring.position.set(0, 0.03, 3.2);
            this.scene.add(ring);
            this.shockwaves.push({ mesh: ring, mat: sMat });
            this.disposableAssets.push(sMat);
        }

        // Illuminated backstage concert sign
        const banner = createStageBanner();
        this.scene.add(banner.mesh);
        this.disposableAssets.push(banner.texture, banner.material, banner.mesh.geometry);

        // Curved equalizer pillars cleanly behind all dancers
        const eqGeo = new THREE.BoxGeometry(0.48, 1, 0.48);
        this.disposableAssets.push(eqGeo);
        const barCount = 17;
        for (let i = 0; i < barCount; i++) {
            const u = (i / (barCount - 1)) * 2 - 1;
            const angle = u * 0.82;
            const radius = 14.0;
            const mat = new THREE.MeshBasicMaterial({
                color: i % 2 === 0 ? 0x00f2fe : 0xa855f7,
                transparent: true,
                opacity: 0.78,
            });
            const bar = new THREE.Mesh(eqGeo, mat);
            bar.position.set(Math.sin(angle) * radius, 0.5, -Math.cos(angle) * radius + 1.2);
            this.scene.add(bar);
            this.eqBars.push(bar);
            this.eqMaterials.push(mat);
        }

        // Cosmic background star particles
        const starCount = 220;
        const starPos = new Float32Array(starCount * 3);
        for (let i = 0; i < starCount; i++) {
            starPos[i * 3] = (Math.random() - 0.5) * 34;
            starPos[i * 3 + 1] = 0.6 + Math.random() * 14;
            starPos[i * 3 + 2] = -16 + Math.random() * 22;
        }
        const starGeo = new THREE.BufferGeometry();
        starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
        const starMat = new THREE.PointsMaterial({ color: 0xbae6fd, size: 0.14, transparent: true, opacity: 0.88 });
        this.starPoints = new THREE.Points(starGeo, starMat);
        this.scene.add(this.starPoints);
        this.disposableAssets.push(starGeo, starMat);

        // Rising golden celebration spark particles for Drop & Finale
        const sparkCount = 90;
        const sparkPos = new Float32Array(sparkCount * 3);
        for (let i = 0; i < sparkCount; i++) {
            sparkPos[i * 3] = (Math.random() - 0.5) * 16;
            sparkPos[i * 3 + 1] = Math.random() * 8;
            sparkPos[i * 3 + 2] = -4 + Math.random() * 9;
        }
        this.sparkBasePositions = sparkPos.slice();
        const sparkGeo = new THREE.BufferGeometry();
        sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
        const sparkMat = new THREE.PointsMaterial({
            color: 0xffd32a,
            size: 0.2,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.sparkPoints = new THREE.Points(sparkGeo, sparkMat);
        this.scene.add(this.sparkPoints);
        this.disposableAssets.push(sparkGeo, sparkMat);
    }

    private buildDancers() {
        const localOwner = readLocalOwnerAvatar();

        for (const slot of STAGE_FORMATION) {
            const pedestalRadius = slot.isOwner ? 1.42 : 1.04;
            const pedestalHeight = slot.isOwner ? 0.18 : 0.06;

            const pad = new THREE.Mesh(
                new THREE.CylinderGeometry(pedestalRadius, pedestalRadius + 0.14, pedestalHeight, 32),
                new THREE.MeshStandardMaterial({
                    color: slot.isOwner ? 0x2c2208 : 0x162033,
                    roughness: 0.28,
                    metalness: 0.72,
                })
            );
            pad.position.set(slot.x, pedestalHeight / 2, slot.z);
            pad.receiveShadow = true;
            this.scene.add(pad);

            const ringMat = new THREE.MeshBasicMaterial({ color: slot.ringColor, side: THREE.DoubleSide });
            const ring = new THREE.Mesh(new THREE.RingGeometry(pedestalRadius, pedestalRadius + 0.09, 32), ringMat);
            ring.rotation.x = -Math.PI / 2;
            ring.position.set(slot.x, pedestalHeight + 0.006, slot.z);
            this.scene.add(ring);

            const cfg = slot.isOwner ? (localOwner || OWNER_FALLBACK_CONFIG) : buildOutfitConfig(slot.outfitId);
            const rig = new AvatarRig(cfg);
            rig.rootGroup.position.set(slot.x, pedestalHeight, slot.z);
            rig.rootGroup.rotation.y = slot.yaw;

            if (slot.tagLabel) {
                const badge = createNameBadge(slot.tagLabel);
                rig.rootGroup.add(badge.sprite);
                this.disposableAssets.push(badge.texture, badge.material);
            }

            this.scene.add(rig.rootGroup);
            this.dancers.push({ slot, rig, ringMat });
            if (slot.isOwner) this.ownerRig = rig;
        }
    }

    private async hydrateOwnerAvatar() {
        const cloudConfig = await fetchOwnerCloudAvatar();
        if (this.isDisposed || !cloudConfig || !this.ownerRig) return;
        this.ownerRig.applyConfig(cloudConfig);
        if (this.isPaused || !this.isVisible) {
            this.renderSingleFrame(this.audio.currentTime || 0);
        }
    }

    public setVisible(visible: boolean) {
        this.isVisible = visible;
        this.syncLoopState();
    }

    public setPaused(paused: boolean) {
        this.isPaused = paused;
        this.syncLoopState();
    }

    public resize() {
        if (this.isDisposed || !this.renderer) return;
        const width = this.container.clientWidth;
        const height = this.container.clientHeight;
        if (width <= 0 || height <= 0) return;
        this.cameraAspect = Math.max(0.75, width / height);
        this.camera.aspect = this.cameraAspect;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(width, height);
        this.updateOutroCardScale();
        if (this.isPaused) {
            this.renderSingleFrame(this.audio.currentTime || this.fallbackClock);
        }
    }

    private syncLoopState() {
        const shouldAnimate = this.isVisible && !this.isPaused && !this.isDisposed && document.visibilityState !== 'hidden';
        if (shouldAnimate && this.rafId === null) {
            this.lastFrameMs = performance.now();
            this.rafId = requestAnimationFrame(this.animate);
        } else if (!shouldAnimate && this.rafId !== null) {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
        if (this.isVisible && !this.isDisposed) {
            this.renderSingleFrame(this.audio.currentTime || this.fallbackClock);
        }
    }

    private animate = (nowMs: number) => {
        if (this.isDisposed || !this.isVisible || this.isPaused) {
            this.rafId = null;
            return;
        }
        const dt = Math.min(0.05, Math.max(0, (nowMs - this.lastFrameMs) / 1000));
        this.lastFrameMs = nowMs;

        const isAudioPlaying = !this.audio.paused && !this.audio.ended;
        const songSec = isAudioPlaying ? this.audio.currentTime : (this.fallbackClock += dt);

        this.renderSingleFrame(songSec);
        this.rafId = requestAnimationFrame(this.animate);
    };

    private renderSingleFrame(songSec: number) {
        if (!this.renderer) return;
        const bar = songSec / BAR_SEC;
        const isHighEnergy = (bar >= 24 && bar < 40) || bar >= 48;
        const beatPhase = songSec / BEAT_SEC;
        const beatPulse = Math.pow(Math.max(0, Math.cos(beatPhase * Math.PI)), 2);
        const rigAnimTime = songSec * (6.702 / 6);

        // Dynamic music video camera choreography framed on Playard Owner + diagonal wings
        const narrowPullback = this.cameraAspect < 1.55 ? 1.55 / Math.max(0.85, this.cameraAspect) : 1.0;
        let camX = Math.sin(songSec * 0.45) * 1.4;
        let camY = 3.5 + Math.cos(songSec * 0.6) * 0.3;
        let camZ = 12.1;
        let lookY = 1.95;

        if (bar < 8) {
            // Intro crane swoop revealing arena
            const u = bar / 8;
            camX = Math.sin(u * Math.PI) * 2.1;
            camY = 5.4 - u * 1.85;
            camZ = 14.4 - u * 2.2;
        } else if (bar >= 16 && bar < 24) {
            // Build-up hero push-in
            const u = (bar - 16) / 8;
            camX = Math.sin(songSec * 0.6) * 0.85;
            camY = 3.4 - u * 0.35;
            camZ = 12.0 - u * 1.9;
        } else if (isHighEnergy) {
            // Drop & Finale kinetic sweep + subtle bass kick
            const punch = Math.pow(beatPulse, 3) * 0.28;
            camX = Math.sin(songSec * 0.55) * 2.4;
            camY = 3.35 + Math.cos(songSec * 0.75) * 0.38 - punch * 0.25;
            camZ = 12.0 - punch + Math.sin(songSec * 0.32) * 0.8;
        } else if (bar >= 40 && bar < 48) {
            // Starlight Bridge elevated angle
            camX = Math.sin(songSec * 0.35) * 1.8;
            camY = 4.4 + Math.cos(songSec * 0.4) * 0.3;
            camZ = 13.0;
            lookY = 2.05;
        }

        this.camera.position.set(camX, camY, camZ * narrowPullback);
        this.camera.lookAt(0, lookY, -0.4);

        // Animate smooth club spotlights & volumetric beams (<= 0.8 Hz, safe vs WCAG 2.3.1)
        if (this.spotCyan) {
            this.spotCyan.position.x = -5.8 + Math.sin(songSec * 0.8) * 2.1;
            this.spotCyan.intensity = 2.8 + beatPulse * 1.5;
        }
        if (this.spotMagenta) {
            this.spotMagenta.position.x = 5.8 + Math.cos(songSec * 0.8) * 2.1;
            this.spotMagenta.intensity = 2.8 + (1 - beatPulse) * 1.4;
        }
        for (let i = 0; i < this.beamMeshes.length; i++) {
            const bm = this.beamMeshes[i];
            if (i > 0) {
                bm.rotation.z = Math.sin(songSec * 0.7 + i) * 0.16;
            }
            const baseOp = i === 0 ? 0.15 : 0.11;
            this.beamMaterials[i].opacity = baseOp * (isHighEnergy ? 1.2 + beatPulse * 0.35 : 0.85);
        }

        // Expanding beat shockwaves on Drops & Finale
        for (let i = 0; i < this.shockwaves.length; i++) {
            const sw = this.shockwaves[i];
            if (isHighEnergy) {
                const cycle = ((beatPhase * 0.5) + i * 0.5) % 1;
                const s = 1.0 + cycle * 6.5;
                sw.mesh.scale.set(s, s, 1);
                sw.mat.opacity = (1 - cycle) * 0.55;
            } else {
                sw.mat.opacity = 0;
            }
        }

        // Update 3D equalizer bars smoothly to beat
        for (let i = 0; i < this.eqBars.length; i++) {
            const barMesh = this.eqBars[i];
            const energyBoost = isHighEnergy ? 2.5 : 1.4;
            const h = 1.3 + (0.65 + 0.35 * Math.sin(beatPhase * Math.PI + i * 0.6)) * (energyBoost + 1.5 * beatPulse);
            barMesh.scale.y = h;
            barMesh.position.y = h / 2;
        }

        if (this.starPoints) {
            this.starPoints.rotation.y = songSec * 0.04;
        }
        if (this.sparkPoints && this.sparkBasePositions) {
            const posAttr = this.sparkPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
            const arr = posAttr.array as Float32Array;
            const speed = isHighEnergy ? 1.85 : 0.55;
            for (let i = 0; i < arr.length; i += 3) {
                const baseY = this.sparkBasePositions[i + 1];
                arr[i + 1] = ((baseY + songSec * speed) % 8.5) + 0.2;
                arr[i] = this.sparkBasePositions[i] + Math.sin(songSec * 1.4 + i) * 0.35;
            }
            posAttr.needsUpdate = true;
            const smat = this.sparkPoints.material as THREE.PointsMaterial;
            smat.opacity = isHighEnergy ? 0.92 : 0.35;
        }

        // Update Playard Owner & diagonal backup dancers
        for (let idx = 0; idx < this.dancers.length; idx++) {
            const { slot, rig } = this.dancers[idx];
            const emote = getChoreographyEmote(slot, songSec);
            const phaseOffset = slot.isOwner ? 0 : (idx % 2 === 0 ? 0.04 : -0.04);
            rig.updateAnimation(rigAnimTime + phaseOffset, emote);

            const sideSway = Math.sin(beatPhase * Math.PI * 0.5 + idx) * (slot.isOwner ? 0.16 : 0.12);
            rig.rootGroup.position.x = slot.x + sideSway;
            if (!['breakdance', 'headspin'].includes(emote)) {
                rig.rootGroup.rotation.y = slot.yaw + Math.sin(songSec * 1.4 + idx) * 0.09;
            }
        }

        // 1:40 (100.0s) Outro: smooth fade-out -> fade-in "Playard Game / Official Song"
        let curtainAlpha = 0;
        let cardAlpha = 0;
        let cardZoom = 1;
        if (songSec >= 100.0) {
            const fadeOutU = Math.min(1, (songSec - 100.0) / 1.4);
            curtainAlpha = fadeOutU * fadeOutU * (3 - 2 * fadeOutU);
            if (songSec >= 101.4) {
                const fadeInV = Math.min(1, (songSec - 101.4) / 1.5);
                cardAlpha = fadeInV * fadeInV * (3 - 2 * fadeInV);
                cardZoom = 0.94 + 0.06 * cardAlpha;
                if (songSec > 107.1) {
                    const tail = Math.min(1, (songSec - 107.1) / 0.9);
                    cardAlpha *= 1 - 0.85 * tail;
                }
            }
        }

        if (this.outroCurtainMat) this.outroCurtainMat.opacity = curtainAlpha;
        if (this.outroCardMat) this.outroCardMat.opacity = cardAlpha;
        if (cardAlpha > 0) this.updateOutroCardScale(cardZoom);

        this.renderer.clear();
        if (curtainAlpha < 1) {
            this.renderer.render(this.scene, this.camera);
        }
        if (curtainAlpha > 0 || cardAlpha > 0) {
            this.renderer.clearDepth();
            this.renderer.render(this.outroScene, this.outroCamera);
        }
    }

    public dispose() {
        this.isDisposed = true;
        if (this.rafId !== null) {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
        this.disposableAssets.forEach((a) => a.dispose());
        this.disposableAssets = [];
        this.eqMaterials.forEach((m) => m.dispose());
        this.dancers.forEach((d) => d.ringMat.dispose());
        if (this.renderer) {
            if (this.renderer.domElement.parentNode) {
                this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
            }
            this.renderer.dispose();
            this.renderer = null;
        }
    }
}
