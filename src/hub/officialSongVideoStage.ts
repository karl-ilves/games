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
    activeEmote: 'breakdance',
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
        ctx.fillStyle = 'rgba(10, 15, 30, 0.88)';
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
    private starPoints: THREE.Points | null = null;
    private spotCyan: THREE.PointLight | null = null;
    private spotMagenta: THREE.PointLight | null = null;
    private badgesToDispose: Array<{ texture: THREE.CanvasTexture; material: THREE.SpriteMaterial }> = [];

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
        this.scene.background = new THREE.Color(0x070c1a);
        this.scene.fog = new THREE.FogExp2(0x070c1a, 0.025);

        const width = container.clientWidth || 440;
        const height = container.clientHeight || 260;
        this.cameraAspect = Math.max(0.75, width / height);
        this.camera = new THREE.PerspectiveCamera(44, this.cameraAspect, 0.1, 80);
        this.camera.position.set(0, 3.6, 12.2);
        this.camera.lookAt(0, 1.85, -0.4);

        try {
            const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
            renderer.setSize(width, height);
            renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
            renderer.shadowMap.enabled = true;
            renderer.shadowMap.type = THREE.PCFSoftShadowMap;
            renderer.toneMapping = THREE.ACESFilmicToneMapping;
            renderer.toneMappingExposure = 1.15;
            container.appendChild(renderer.domElement);
            this.renderer = renderer;
        } catch (err) {
            console.warn('[PlayardDanceVideoStage] WebGL unavailable:', err);
        }

        this.buildLights();
        this.buildStageEnvironment();
        this.buildDancers();
        this.hydrateOwnerAvatar();
        this.renderSingleFrame(0);
    }

    private buildLights() {
        this.scene.add(new THREE.AmbientLight(0xdbeafe, 0.85));

        const heroKey = new THREE.DirectionalLight(0xffffff, 1.75);
        heroKey.position.set(2, 9, 8);
        heroKey.castShadow = true;
        heroKey.shadow.mapSize.set(1024, 1024);
        this.scene.add(heroKey);

        const ownerGoldSpot = new THREE.SpotLight(0xffd32a, 2.2, 22, Math.PI / 5, 0.45);
        ownerGoldSpot.position.set(0, 9.5, 6.2);
        ownerGoldSpot.target.position.set(0, 1.8, 3.1);
        this.scene.add(ownerGoldSpot, ownerGoldSpot.target);

        this.spotCyan = new THREE.PointLight(0x00f2fe, 3.2, 22);
        this.spotCyan.position.set(-5.5, 5.2, 1.5);
        this.scene.add(this.spotCyan);

        this.spotMagenta = new THREE.PointLight(0xe056fd, 3.0, 22);
        this.spotMagenta.position.set(5.5, 5.2, 1.5);
        this.scene.add(this.spotMagenta);

        const frontFill = new THREE.PointLight(0xe0f2fe, 2.2, 16);
        frontFill.position.set(0, 2.6, 6.8);
        this.scene.add(frontFill);
    }

    private buildStageEnvironment() {
        // Dark reflective stage floor & neon grid
        const floor = new THREE.Mesh(
            new THREE.CircleGeometry(18, 48),
            new THREE.MeshStandardMaterial({ color: 0x0b1224, roughness: 0.35, metalness: 0.65 })
        );
        floor.rotation.x = -Math.PI / 2;
        floor.receiveShadow = true;
        this.scene.add(floor);

        const grid = new THREE.GridHelper(30, 30, 0x00f2fe, 0x1e293b);
        grid.position.y = 0.01;
        this.scene.add(grid);

        // Curved equalizer pillars cleanly behind all dancers
        const eqGeo = new THREE.BoxGeometry(0.48, 1, 0.48);
        const barCount = 15;
        for (let i = 0; i < barCount; i++) {
            const u = (i / (barCount - 1)) * 2 - 1;
            const angle = u * 0.78;
            const radius = 13.8;
            const mat = new THREE.MeshBasicMaterial({
                color: i % 2 === 0 ? 0x00f2fe : 0xa855f7,
                transparent: true,
                opacity: 0.72,
            });
            const bar = new THREE.Mesh(eqGeo, mat);
            bar.position.set(Math.sin(angle) * radius, 0.5, -Math.cos(angle) * radius + 1.2);
            this.scene.add(bar);
            this.eqBars.push(bar);
            this.eqMaterials.push(mat);
        }

        // Cosmic background star particles
        const count = 160;
        const pos = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
            pos[i * 3] = (Math.random() - 0.5) * 28;
            pos[i * 3 + 1] = 0.5 + Math.random() * 12;
            pos[i * 3 + 2] = -12 + Math.random() * 18;
        }
        const starGeo = new THREE.BufferGeometry();
        starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        const starMat = new THREE.PointsMaterial({ color: 0xbae6fd, size: 0.14, transparent: true, opacity: 0.85 });
        this.starPoints = new THREE.Points(starGeo, starMat);
        this.scene.add(this.starPoints);
    }

    private buildDancers() {
        const localOwner = readLocalOwnerAvatar();

        for (const slot of STAGE_FORMATION) {
            const pedestalRadius = slot.isOwner ? 1.38 : 1.02;
            const pedestalHeight = slot.isOwner ? 0.14 : 0.06;

            const pad = new THREE.Mesh(
                new THREE.CylinderGeometry(pedestalRadius, pedestalRadius + 0.12, pedestalHeight, 32),
                new THREE.MeshStandardMaterial({
                    color: slot.isOwner ? 0x29200b : 0x162033,
                    roughness: 0.3,
                    metalness: 0.7,
                })
            );
            pad.position.set(slot.x, pedestalHeight / 2, slot.z);
            pad.receiveShadow = true;
            this.scene.add(pad);

            const ringMat = new THREE.MeshBasicMaterial({ color: slot.ringColor, side: THREE.DoubleSide });
            const ring = new THREE.Mesh(new THREE.RingGeometry(pedestalRadius, pedestalRadius + 0.08, 32), ringMat);
            ring.rotation.x = -Math.PI / 2;
            ring.position.set(slot.x, pedestalHeight + 0.005, slot.z);
            this.scene.add(ring);

            const cfg = slot.isOwner ? (localOwner || OWNER_FALLBACK_CONFIG) : buildOutfitConfig(slot.outfitId);
            const rig = new AvatarRig(cfg);
            rig.rootGroup.position.set(slot.x, pedestalHeight, slot.z);
            rig.rootGroup.rotation.y = slot.yaw;

            if (slot.tagLabel) {
                const badge = createNameBadge(slot.tagLabel);
                rig.rootGroup.add(badge.sprite);
                this.badgesToDispose.push({ texture: badge.texture, material: badge.material });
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
        const beatPhase = songSec / BEAT_SEC;
        const beatPulse = Math.pow(Math.max(0, Math.cos(beatPhase * Math.PI)), 2);
        // Scale time so AvatarRig's 6 rad/s groove locks cleanly to 128 BPM (6.702 rad/s)
        const rigAnimTime = songSec * (6.702 / 6);

        // Smooth camera sweep keeping Playard Owner centered and diagonal wings framed
        const narrowPullback = this.cameraAspect < 1.55 ? 1.55 / Math.max(0.85, this.cameraAspect) : 1.0;
        this.camera.position.x = Math.sin(songSec * 0.42) * 1.15;
        this.camera.position.y = 3.55 + Math.cos(songSec * 0.65) * 0.28;
        this.camera.position.z = (12.1 + Math.sin(songSec * 0.28) * 0.65) * narrowPullback;
        this.camera.lookAt(0, 1.85, -0.4);

        // Animate smooth club spotlights (gentle <= 0.6 Hz pan/glow, strictly safe vs WCAG 2.3.1 flash limit)
        if (this.spotCyan) {
            this.spotCyan.position.x = -5.5 + Math.sin(songSec * 0.8) * 1.8;
            this.spotCyan.intensity = 2.6 + beatPulse * 1.2;
        }
        if (this.spotMagenta) {
            this.spotMagenta.position.x = 5.5 + Math.cos(songSec * 0.8) * 1.8;
            this.spotMagenta.intensity = 2.6 + (1 - beatPulse) * 1.1;
        }

        // Update 3D equalizer bars smoothly to beat
        for (let i = 0; i < this.eqBars.length; i++) {
            const bar = this.eqBars[i];
            const h = 1.2 + (0.65 + 0.35 * Math.sin(beatPhase * Math.PI + i * 0.65)) * (1.8 + 1.4 * beatPulse);
            bar.scale.y = h;
            bar.position.y = h / 2;
        }

        if (this.starPoints) {
            this.starPoints.rotation.y = songSec * 0.04;
        }

        // Update Playard Owner & diagonal backup dancers
        for (let idx = 0; idx < this.dancers.length; idx++) {
            const { slot, rig } = this.dancers[idx];
            const emote = getChoreographyEmote(slot, songSec);
            const phaseOffset = slot.isOwner ? 0 : (idx % 2 === 0 ? 0.04 : -0.04);
            rig.updateAnimation(rigAnimTime + phaseOffset, emote);

            // Subtle stage bounce & facing lock toward the camera
            const sideSway = Math.sin(beatPhase * Math.PI * 0.5 + idx) * (slot.isOwner ? 0.14 : 0.1);
            rig.rootGroup.position.x = slot.x + sideSway;
            if (!['breakdance', 'headspin'].includes(emote)) {
                rig.rootGroup.rotation.y = slot.yaw + Math.sin(songSec * 1.4 + idx) * 0.08;
            }
        }

        this.renderer.render(this.scene, this.camera);
    }

    public dispose() {
        this.isDisposed = true;
        if (this.rafId !== null) {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
        this.badgesToDispose.forEach((b) => {
            b.texture.dispose();
            b.material.dispose();
        });
        this.badgesToDispose = [];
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
