import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { XianxiaAudio } from './audio';
import { createEnemyModel, createHeroModel, type EnemyModelRig, type HeroModelRig } from './models';
import {
  ELDER_POS,
  ENEMY_STATS,
  INITIAL_LOTUSES,
  INITIAL_SEALS,
  PLAYER_SPAWN,
  REALMS,
  SKILL_MAP,
  applyExpGain,
  buildEndRunSnapshot,
  calculateSkillDamage,
  canCastSkill,
  clampToPlayableArea,
  createTokenPool,
  getNextRealmExp,
  getRealmForExp,
  getRegionNameAt,
  groundHeightAt,
  loadSavedRecord,
  releaseAttackToken,
  requestAttackToken,
} from './rules';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import type {
  EndRunSnapshot,
  EnemyArchetype,
  EnemyState,
  GamePhase,
  HudSnapshot,
  LotusState,
  MinimapBlip,
  RealmDef,
  SavedRecord,
  SealState,
  SkillKey,
} from './types';
import { buildXianxiaWorld, type BuiltWorld } from './worldBuilder';

interface EnemyInstance {
  id: string;
  archetype: EnemyArchetype;
  rig: EnemyModelRig;
  x: number;
  y: number;
  z: number;
  homeX: number;
  homeZ: number;
  vx: number;
  vz: number;
  yaw: number;
  hp: number;
  maxHp: number;
  state: EnemyState;
  stateTimer: number;
  attackCooldown: number;
  strafeDir: number;
  chargeDirX: number;
  chargeDirZ: number;
  hitFlashTimer: number;
  bossPatternIndex: number;
  hasDealtHitThisAttack: boolean;
  alive: boolean;
}

interface Projectile {
  active: boolean;
  fromPlayer: boolean;
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  damage: number;
  life: number;
  homing: boolean;
}

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  color: THREE.Color;
}

interface ShockwaveVfx {
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  x: number;
  y: number;
  z: number;
  radius: number;
  maxRadius: number;
  speed: number;
  fromBoss: boolean;
  hitPlayer: boolean;
}

// Pre-allocated scratch helpers (zero GC inside animation loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _raycaster = new THREE.Raycaster();

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

const INITIAL_ENEMY_SPAWNS: Array<{ archetype: EnemyArchetype; x: number; z: number }> = [
  // Peach Blossom Valley (West)
  { archetype: 'fox_spirit', x: -30, z: 10 },
  { archetype: 'fox_spirit', x: -40, z: -1 },
  { archetype: 'iron_guard', x: -25, z: 4 },
  // Bamboo Temple (East)
  { archetype: 'iron_guard', x: 28, z: 9 },
  { archetype: 'shadow_assassin', x: 38, z: 12 },
  { archetype: 'shadow_assassin', x: 34, z: -6 },
  // Pagoda Courtyard & Northern Approach
  { archetype: 'iron_guard', x: -8, z: -14 },
  { archetype: 'shadow_assassin', x: 9, z: -16 },
  { archetype: 'fox_spirit', x: 0, z: -26 },
  { archetype: 'iron_guard', x: -12, z: -32 },
  { archetype: 'shadow_assassin', x: 12, z: -32 },
  // Northern Abyssal Altar World Boss
  { archetype: 'blood_boss', x: 0, z: -48 },
];

export class XianxiaEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureSet;
  private world: BuiltWorld;
  private hero: HeroModelRig;
  private audio: XianxiaAudio;
  private keyLight: THREE.DirectionalLight;

  private enemies: EnemyInstance[] = [];
  private tokenPool = createTokenPool();
  private seals: SealState[] = [];
  private lotuses: LotusState[] = [];

  // Pooled particles (InstancedMesh)
  private particleMesh: THREE.InstancedMesh;
  private particles: ParticleSlot[] = [];
  private particleCursor = 0;

  // Pooled projectiles (player flying swords + enemy demon orbs)
  private projectiles: Projectile[] = [];

  // Expanding shockwave rings (Thunder Tribulation + Boss crimson ring)
  private shockwaves: ShockwaveVfx[] = [];

  // Vertical Thunder Pillar & Breakthrough Beam VFX
  private thunderPillar: THREE.Mesh;
  private thunderPillarMat: THREE.MeshBasicMaterial;
  private thunderPillarTimer = 0;

  // Game State
  private phase: GamePhase = 'title';
  private savedRecord: SavedRecord = loadSavedRecord();
  private endSnapshot: EndRunSnapshot | null = null;
  private defeatDelayTimer = 0;
  private victoryDelayTimer = 0;

  // Player Physics & Combat State
  private px = PLAYER_SPAWN.x;
  private py = groundHeightAt(PLAYER_SPAWN.x, PLAYER_SPAWN.z) + 0.6;
  private pz = PLAYER_SPAWN.z;
  private pvx = 0;
  private pvy = 0;
  private pvz = 0;
  private pYaw = PLAYER_SPAWN.yaw;
  private grounded = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private airJumpsLeft = 1;
  private isGliding = false;
  private stridePhase = 0;
  private squashX = 1;
  private squashY = 1;

  // Player RPG Stats
  private hp = REALMS[0].maxHp;
  private maxHp = REALMS[0].maxHp;
  private ghostHp = REALMS[0].maxHp;
  private qi = REALMS[0].maxQi;
  private maxQi = REALMS[0].maxQi;
  private exp = 0;
  private realm: RealmDef = REALMS[0];
  private score = 0;
  private elapsedSec = 0;
  private enemiesDefeated = 0;
  private damageTaken = 0;
  private comboCount = 0;
  private comboDecayTimer = 0;

  // Skills & Combat Timers
  private skillCooldowns: Record<SkillKey, number> = {
    sword: 0,
    myriad: 0,
    thunder: 0,
    bagua: 0,
    dash: 0,
  };
  private swordComboStep = 0;
  private swordComboResetTimer = 0;
  private attackAnimTimer = 0;
  private attackHitDone = false;
  private dashTimer = 0;
  private dashDirX = 0;
  private dashDirZ = -1;
  private invulnTimer = 0;
  private shieldTimer = 0;
  private playerHitFlash = 0;

  // Juice: Hitstop & Camera Trauma
  private hitstopTimer = 0;
  private trauma = 0;

  // Camera Rig
  private camYaw = 0; // 0 => camera sits South (+Z) looking North (-Z) through Paifang toward Pagoda
  private camPitch = 0.28;
  private camDistance = 9.4;
  private camCurrentPos = new THREE.Vector3(0, 6, 42);
  private camCurrentLook = new THREE.Vector3(0, 2.5, 18);

  // Banner notifications
  private bannerTitle: string | null = null;
  private bannerSubtitle: string | null = null;
  private bannerTimer = 0;
  private interactPrompt: string | null = null;

  // Unified Input Hub (held vs justPressed)
  private heldKeys = new Set<string>();
  private justPressed = new Set<string>();
  private isPointerDragging = false;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private pointerMoved = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Loop & Lifecycle
  private frameId = 0;
  private lastTimeMs = 0;
  private totalTime = 0;
  private hudEmitAccum = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver;
  private disposables: Array<{ dispose: () => void }> = [];

  constructor(
    container: HTMLElement,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    autostart = false,
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.audio = new XianxiaAudio();

    // 1. Renderer setup with mandatory software-WebGL guard & ACES Filmic pipeline
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.setAttribute('data-testid', 'game-canvas');
    container.appendChild(this.renderer.domElement);

    // 2. Scene, Horizon-Matched Sky/Fog, and Studio RoomEnvironment IBL
    this.scene = new THREE.Scene();
    const horizonHex = 0xc9dce0;
    this.scene.background = new THREE.Color(horizonHex);
    this.scene.fog = new THREE.FogExp2(horizonHex, 0.0072);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = envRT.texture;
    this.scene.environmentIntensity = 0.52;
    this.disposables.push(envRT);
    pmrem.dispose();

    // 3. Camera
    const rect = container.getBoundingClientRect();
    const w = Math.max(1, rect.width || window.innerWidth);
    const h = Math.max(1, rect.height || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(54, w / h, 0.25, 290);
    this.renderer.setSize(w, h, false);

    // 4. Warm/Cool 3-Point Dawn Lighting Rig (same intensities on GPU & Software WebGL)
    const hemi = new THREE.HemisphereLight(0x7ab8d4, 0x2a3d30, 0.62);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xffe0b2, 1.85);
    this.keyLight.position.set(36, 58, 32);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 10;
    this.keyLight.shadow.camera.far = 150;
    const d = 48;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    const rimLight = new THREE.DirectionalLight(0x7ad6e8, 0.55);
    rimLight.position.set(-40, 26, -45);
    this.scene.add(rimLight);

    // Subtle Distant Celestial Sky Dome Gradient
    const skyGeo = new THREE.SphereGeometry(235, 24, 16);
    const skyPos = skyGeo.attributes.position;
    const skyCols = new Float32Array(skyPos.count * 3);
    const cHorizon = new THREE.Color(0xc9dce0);
    const cDawn = new THREE.Color(0xf0dec4);
    const cZenith = new THREE.Color(0x5288a8);
    for (let i = 0; i < skyPos.count; i++) {
      const yNorm = Math.max(0, Math.min(1, (skyPos.getY(i) + 20) / 220));
      _color.copy(cHorizon);
      if (yNorm < 0.25) {
        _color.lerp(cDawn, (yNorm / 0.25) * 0.48);
      } else {
        _color.copy(cHorizon).lerp(cDawn, 0.48).lerp(cZenith, (yNorm - 0.25) / 0.75);
      }
      skyCols[i * 3] = _color.r;
      skyCols[i * 3 + 1] = _color.g;
      skyCols[i * 3 + 2] = _color.b;
    }
    skyGeo.setAttribute('color', new THREE.BufferAttribute(skyCols, 3));
    const skyMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(skyDome);
    this.disposables.push(skyGeo, skyMat);

    // 5. Procedural Textures, World & Hero
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.world = buildXianxiaWorld(this.textures, this.isSoftwareGl);
    this.scene.add(this.world.root);

    this.hero = createHeroModel(
      this.textures.contactShadowMap,
      this.textures.baguaSealMap,
      !this.isSoftwareGl,
    );
    this.scene.add(this.hero.root);

    // 6. Pooled Particles (160 InstancedMesh octahedrons — zero GC)
    const maxParticles = 160;
    const pGeo = new THREE.OctahedronGeometry(0.18, 0);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, maxParticles);
    this.particleMesh.frustumCulled = false;
    this.scene.add(this.particleMesh);
    this.disposables.push(pGeo, pMat);

    for (let i = 0; i < maxParticles; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale: 0,
        color: new THREE.Color(0xffffff),
      });
      _dummy.position.set(0, -100, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, _color.setHex(0xffffff));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;

    // 7. Pooled Projectiles (18 slots: player flying swords + enemy demon orbs)
    const swordProjGeo = new THREE.ConeGeometry(0.12, 1.3, 4);
    swordProjGeo.rotateX(Math.PI / 2);
    const orbProjGeo = new THREE.OctahedronGeometry(0.32, 1);
    const playerProjMat = new THREE.MeshStandardMaterial({
      color: 0x7effe6,
      emissive: 0x26e8c8,
      emissiveIntensity: 1.5,
      roughness: 0.15,
    });
    const enemyProjMat = new THREE.MeshStandardMaterial({
      color: 0xff62b0,
      emissive: 0xd91868,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    this.disposables.push(swordProjGeo, orbProjGeo, playerProjMat, enemyProjMat);

    for (let i = 0; i < 18; i++) {
      const fromPlayer = i < 10;
      const mesh = new THREE.Mesh(
        fromPlayer ? swordProjGeo : orbProjGeo,
        fromPlayer ? playerProjMat : enemyProjMat,
      );
      mesh.visible = false;
      this.scene.add(mesh);
      this.projectiles.push({
        active: false,
        fromPlayer,
        mesh,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        damage: 0,
        life: 0,
        homing: false,
      });
    }

    // 8. Pooled Shockwave Rings (Thunder Tribulation + Boss Shockwave)
    const swGeo = new THREE.RingGeometry(0.78, 1.0, 32);
    swGeo.rotateX(-Math.PI / 2);
    this.disposables.push(swGeo);
    for (let i = 0; i < 4; i++) {
      const swMat = new THREE.MeshBasicMaterial({
        color: 0x62ffe4,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const swMesh = new THREE.Mesh(swGeo, swMat);
      swMesh.visible = false;
      this.scene.add(swMesh);
      this.disposables.push(swMat);
      this.shockwaves.push({
        active: false,
        mesh: swMesh,
        mat: swMat,
        x: 0,
        y: 0,
        z: 0,
        radius: 1,
        maxRadius: 10,
        speed: 14,
        fromBoss: false,
        hitPlayer: false,
      });
    }

    // 9. Vertical Thunder Tribulation & Breakthrough Sky Pillar
    const tpGeo = new THREE.CylinderGeometry(1.1, 2.2, 30, 14, 1, true);
    this.thunderPillarMat = new THREE.MeshBasicMaterial({
      color: 0xffe482,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.thunderPillar = new THREE.Mesh(tpGeo, this.thunderPillarMat);
    this.thunderPillar.visible = false;
    this.scene.add(this.thunderPillar);
    this.disposables.push(tpGeo, this.thunderPillarMat);

    // 10. Initialize World Entities (Enemies, Seals, Lotuses)
    this.resetWorldState();

    // 11. Pre-warm shaders on GPU (skip on Software WebGL per threejs skill)
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // 12. Bind Events & ResizeObserver
    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    if (autostart) {
      this.startGame();
    } else {
      this.syncBodyState('title');
      this.updateTitleCamera(0);
      this.animateHeroIdle(0);
      this.emitHudSnapshot();
    }

    // Render initial frame immediately so first paint shows the 3D Pagoda world (never blank)
    this.renderer.render(this.scene, this.camera);

    // Start loop
    this.lastTimeMs = performance.now();
    this.scheduleNextFrame();
  }

  private syncBodyState(phase: GamePhase): void {
    const domState = phase === 'victory' || phase === 'defeat' ? 'gameover' : phase;
    document.body.dataset.state = domState;
  }

  private resetWorldState(): void {
    // Clear existing enemies
    for (const e of this.enemies) {
      this.scene.remove(e.rig.root);
      e.rig.dispose();
    }
    this.enemies = [];
    this.tokenPool.holders.clear();

    // Spawn all open-world enemies
    INITIAL_ENEMY_SPAWNS.forEach((spec, idx) => {
      const stats = ENEMY_STATS[spec.archetype];
      const rig = createEnemyModel(
        spec.archetype,
        this.textures.contactShadowMap,
        !this.isSoftwareGl,
      );
      const y = groundHeightAt(spec.x, spec.z) + (spec.archetype === 'blood_boss' ? 0.92 : 0);
      rig.root.position.set(spec.x, y, spec.z);
      this.scene.add(rig.root);

      this.enemies.push({
        id: `enemy_${idx}_${spec.archetype}`,
        archetype: spec.archetype,
        rig,
        x: spec.x,
        y,
        z: spec.z,
        homeX: spec.x,
        homeZ: spec.z,
        vx: 0,
        vz: 0,
        yaw: 0,
        hp: stats.maxHp,
        maxHp: stats.maxHp,
        state: 'idle',
        stateTimer: 0.4 + (idx % 4) * 0.25,
        attackCooldown: 0.8,
        strafeDir: idx % 2 === 0 ? 1 : -1,
        chargeDirX: 0,
        chargeDirZ: 1,
        hitFlashTimer: 0,
        bossPatternIndex: 0,
        hasDealtHitThisAttack: false,
        alive: true,
      });
    });

    // Reset Seals
    this.seals = INITIAL_SEALS.map((s) => ({
      id: s.id,
      name: s.name,
      x: s.x,
      z: s.z,
      cleansed: false,
    }));
    for (const sv of this.world.seals) {
      sv.coreMat.color.setHex(0xff6b78);
      sv.coreMat.emissive.setHex(0xd92638);
      sv.ringMat.color.setHex(0xe6525e);
      sv.ringMat.emissive.setHex(0xa81f2c);
      sv.beamMat.color.setHex(0xff5a6a);
      sv.beamMat.opacity = 0.22;
    }

    // Reset Lotuses
    this.lotuses = INITIAL_LOTUSES.map((l) => ({
      id: l.id,
      x: l.x,
      z: l.z,
      collected: false,
    }));
    for (const lv of this.world.lotuses) {
      lv.group.visible = true;
    }

    // Reset Projectiles & Shockwaves
    for (const pr of this.projectiles) {
      pr.active = false;
      pr.mesh.visible = false;
    }
    for (const sw of this.shockwaves) {
      sw.active = false;
      sw.mesh.visible = false;
    }

    // Reset Player Position (on open Spawn Plaza facing North toward Paifang & Grand Pagoda)
    this.px = PLAYER_SPAWN.x;
    this.pz = PLAYER_SPAWN.z;
    this.py = groundHeightAt(this.px, this.pz) + 0.58;
    this.pvx = 0;
    this.pvy = 0;
    this.pvz = 0;
    this.pYaw = PLAYER_SPAWN.yaw;
    this.grounded = true;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.airJumpsLeft = 1;
    this.isGliding = false;
    this.squashX = 1;
    this.squashY = 1;

    // Reset RPG stats
    this.exp = 0;
    this.realm = getRealmForExp(0);
    this.maxHp = this.realm.maxHp;
    this.hp = this.maxHp;
    this.ghostHp = this.maxHp;
    this.maxQi = this.realm.maxQi;
    this.qi = this.maxQi;
    this.score = 0;
    this.elapsedSec = 0;
    this.enemiesDefeated = 0;
    this.damageTaken = 0;
    this.comboCount = 0;
    this.comboDecayTimer = 0;
    this.endSnapshot = null;
    this.defeatDelayTimer = 0;
    this.victoryDelayTimer = 0;

    this.skillCooldowns = { sword: 0, myriad: 0, thunder: 0, bagua: 0, dash: 0 };
    this.swordComboStep = 0;
    this.attackAnimTimer = 0;
    this.dashTimer = 0;
    this.invulnTimer = 0;
    this.shieldTimer = 0;
    this.playerHitFlash = 0;
    this.hitstopTimer = 0;
    this.trauma = 0;

    // Camera directly behind player looking North through the Paifang Archway toward the Grand Pagoda spire
    this.camYaw = 0;
    this.camPitch = 0.26;
    this.camDistance = 9.8;
    this.camCurrentPos.set(this.px, this.py + 5.6, this.pz + 9.6);
    this.camCurrentLook.set(this.px, this.py + 3.2, this.pz - 14);

    this.hero.root.position.set(this.px, this.py, this.pz);
    this.hero.root.rotation.y = this.pYaw;
    this.hero.auraRingMat.opacity = 0;
    this.hero.baguaShield.visible = false;
    this.hero.slashArc.visible = false;
    this.interactPrompt = null;
    this.bannerTitle = null;
    this.bannerSubtitle = null;
    this.bannerTimer = 0;
  }

  // =========================================================================
  // PUBLIC CONTROLS FOR REACT SHELL
  // =========================================================================
  public startGame(): void {
    this.audio.unlock();
    this.audio.playStartChime();
    this.heldKeys.clear();
    this.justPressed.clear();
    this.resetWorldState();
    this.phase = 'playing';
    this.syncBodyState('playing');
    this.showBanner('CÔN LÔN TIÊN CẢNH', 'Thanh tẩy 3 Cổ Trận rồi tiêu diệt Huyết Ma Tôn Giả', 4.2);
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.emitHudSnapshot();
  }

  public restartGame(): void {
    this.startGame();
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.heldKeys.clear();
      this.justPressed.clear();
      document.exitPointerLock?.();
      this.syncBodyState('paused');
      this.emitHudSnapshot();
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.heldKeys.clear();
      this.justPressed.clear();
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      this.syncBodyState('playing');
      this.emitHudSnapshot();
    }
  }

  public returnToTitle(): void {
    this.heldKeys.clear();
    this.justPressed.clear();
    document.exitPointerLock?.();
    this.resetWorldState();
    this.phase = 'title';
    this.syncBodyState('title');
    this.emitHudSnapshot();
  }

  public toggleMute(): void {
    this.audio.toggleMute();
    this.emitHudSnapshot();
  }

  public triggerSkill(key: SkillKey): void {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    if (key === 'sword') this.performSwordCombo();
    else if (key === 'myriad') this.performMyriadSwords();
    else if (key === 'thunder') this.performThunderTribulation();
    else if (key === 'bagua') this.performBaguaShield();
    else if (key === 'dash') this.performDash();
  }

  public triggerInteract(): void {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    this.performInteract();
  }

  public triggerJump(): void {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    this.jumpBufferTimer = 0.13;
  }

  // =========================================================================
  // INPUT HANDLING (UNIFIED HELD VS JUSTPRESSED + FOCUS LOSS HYGIENE)
  // =========================================================================
  private handleKeyDown = (e: KeyboardEvent) => {
    const code = e.code;

    // Title screen Enter / Space handshake
    if (this.phase === 'title' && (code === 'Enter' || code === 'Space')) {
      e.preventDefault();
      this.startGame();
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.phase === 'playing' || this.phase === 'paused') {
        e.preventDefault();
        this.togglePause();
      }
      return;
    }

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (code === 'KeyR' && (this.phase === 'playing' || this.phase === 'paused')) {
      this.restartGame();
      return;
    }

    if (this.phase !== 'playing') return;

    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    if (!this.heldKeys.has(code)) {
      this.justPressed.add(code);
    }
    this.heldKeys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    const code = e.code;
    this.heldKeys.delete(code);

    // Variable jump height cut when Space released while ascending
    if (code === 'Space' && this.pvy > 2.2) {
      this.pvy *= 0.48;
    }
  };

  private handlePointerDown = (e: PointerEvent) => {
    if (this.phase !== 'playing') return;
    if (e.target !== this.renderer.domElement) return;
    this.audio.unlock();
    this.isPointerDragging = true;
    this.pointerDownX = e.clientX;
    this.pointerDownY = e.clientY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.pointerMoved = false;
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.isPointerDragging || this.phase !== 'playing') return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;

    if (Math.hypot(e.clientX - this.pointerDownX, e.clientY - this.pointerDownY) > 6) {
      this.pointerMoved = true;
    }

    this.camYaw -= dx * 0.0052;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.004, 0.08, 0.72);
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (!this.isPointerDragging) return;
    this.isPointerDragging = false;
    // Quick left-click on canvas triggers Thanh Vân Kiếm sword combo!
    if (this.phase === 'playing' && !this.pointerMoved && e.button === 0) {
      this.performSwordCombo();
    }
  };

  private handleContextMenu = (e: MouseEvent) => {
    if (e.target === this.renderer.domElement) {
      e.preventDefault();
    }
  };

  private handleBlur = () => {
    this.heldKeys.clear();
    this.justPressed.clear();
    this.isPointerDragging = false;
  };

  private handleVisibilityChange = () => {
    if (document.hidden) {
      this.heldKeys.clear();
      this.justPressed.clear();
      this.isPointerDragging = false;
    }
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    el.addEventListener('contextmenu', this.handleContextMenu);
  }

  private handleResize(): void {
    if (this.disposed) return;
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(1, rect.width || window.innerWidth);
    const h = Math.max(1, rect.height || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.renderer.render(this.scene, this.camera);
  }

  // =========================================================================
  // COMBAT SKILLS & INTERACTIONS
  // =========================================================================
  private showBanner(title: string, subtitle: string, duration = 3.2): void {
    this.bannerTitle = title;
    this.bannerSubtitle = subtitle;
    this.bannerTimer = duration;
    this.emitHudSnapshot();
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    hexColor: number,
    speed = 6.5,
    upward = 3.5,
    scale = 1.0,
  ): void {
    for (let i = 0; i < count; i++) {
      const slot = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.particles.length;

      const angle = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.65) * speed;
      slot.active = true;
      slot.x = x + (Math.random() - 0.5) * 0.4;
      slot.y = y + (Math.random() - 0.5) * 0.4;
      slot.z = z + (Math.random() - 0.5) * 0.4;
      slot.vx = Math.cos(angle) * spd;
      slot.vy = upward * (0.4 + Math.random() * 0.8);
      slot.vz = Math.sin(angle) * spd;
      slot.maxLife = 0.35 + Math.random() * 0.35;
      slot.life = slot.maxLife;
      slot.scale = scale * (0.65 + Math.random() * 0.65);
      slot.color.setHex(hexColor);
    }
  }

  private spawnShockwave(
    x: number,
    y: number,
    z: number,
    maxRadius: number,
    speed: number,
    hexColor: number,
    fromBoss: boolean,
  ): void {
    const slot = this.shockwaves.find((s) => !s.active) ?? this.shockwaves[0];
    slot.active = true;
    slot.x = x;
    slot.y = y + 0.14;
    slot.z = z;
    slot.radius = 0.8;
    slot.maxRadius = maxRadius;
    slot.speed = speed;
    slot.fromBoss = fromBoss;
    slot.hitPlayer = false;
    slot.mat.color.setHex(hexColor);
    slot.mat.opacity = 0.85;
    slot.mesh.position.set(slot.x, slot.y, slot.z);
    slot.mesh.scale.setScalar(slot.radius);
    slot.mesh.visible = true;
  }

  private spawnProjectile(
    fromPlayer: boolean,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    damage: number,
    homing: boolean,
  ): void {
    const slot = this.projectiles.find((p) => !p.active && p.fromPlayer === fromPlayer);
    if (!slot) return;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.damage = damage;
    slot.life = fromPlayer ? 2.4 : 3.2;
    slot.homing = homing;
    slot.mesh.position.set(x, y, z);
    slot.mesh.visible = true;
  }

  private performSwordCombo(): void {
    if (!canCastSkill('sword', this.qi, this.skillCooldowns.sword)) return;
    this.skillCooldowns.sword = SKILL_MAP.sword.cooldown;

    if (this.swordComboResetTimer <= 0) {
      this.swordComboStep = 0;
    } else {
      this.swordComboStep = (this.swordComboStep + 1) % 3;
    }
    this.swordComboResetTimer = 1.15;
    this.attackAnimTimer = 0.28;
    this.attackHitDone = false;

    // Auto-orient gently toward nearest enemy within 7m for snappy wuxia feel
    const nearest = this.findNearestAliveEnemy(this.px, this.pz, 7.5);
    if (nearest) {
      this.pYaw = Math.atan2(nearest.x - this.px, nearest.z - this.pz);
    }

    // Forward martial lunge step
    const stepImpulse = this.swordComboStep === 2 ? 7.5 : 4.2;
    this.pvx += Math.sin(this.pYaw) * stepImpulse;
    this.pvz += Math.cos(this.pYaw) * stepImpulse;

    // Show crescent sword-qi slash arc
    this.hero.slashArc.visible = true;
    this.hero.slashArc.rotation.z = this.swordComboStep === 1 ? Math.PI * 0.2 : -Math.PI * 0.15;
    this.hero.slashArcMat.color.setHex(this.swordComboStep === 2 ? 0xffdf7a : 0x56ffe2);
    this.hero.slashArcMat.opacity = 0.88;

    this.audio.playSwordSlash(this.swordComboStep);
    this.spawnBurst(
      this.px + Math.sin(this.pYaw) * 1.3,
      this.py + 1.15,
      this.pz + Math.cos(this.pYaw) * 1.3,
      this.swordComboStep === 2 ? 12 : 6,
      this.swordComboStep === 2 ? 0xffe27a : 0x52ffe0,
      5.5,
      1.8,
      0.85,
    );
  }

  private performMyriadSwords(): void {
    if (!canCastSkill('myriad', this.qi, this.skillCooldowns.myriad)) return;
    const def = SKILL_MAP.myriad;
    this.qi -= def.qiCost;
    this.skillCooldowns.myriad = def.cooldown;
    this.audio.playMyriadSwords();

    const nearest = this.findNearestAliveEnemy(this.px, this.pz, 24);
    if (nearest) {
      this.pYaw = Math.atan2(nearest.x - this.px, nearest.z - this.pz);
    }

    const fwdX = Math.sin(this.pYaw);
    const fwdZ = Math.cos(this.pYaw);
    const rightX = Math.cos(this.pYaw);
    const rightZ = -Math.sin(this.pYaw);
    const sealsCleansed = this.getCleansedSealCount();

    // Summon 5 flying swords in a lotus halo arc
    for (let i = 0; i < 5; i++) {
      const fan = (i - 2) * 0.24;
      const cos = Math.cos(fan);
      const sin = Math.sin(fan);
      const dirX = fwdX * cos + rightX * sin;
      const dirZ = fwdZ * cos + rightZ * sin;
      const spawnX = this.px + rightX * (i - 2) * 0.55 + fwdX * 0.6;
      const spawnY = this.py + 1.5 + (2 - Math.abs(i - 2)) * 0.35;
      const spawnZ = this.pz + rightZ * (i - 2) * 0.55 + fwdZ * 0.6;
      const dmg = calculateSkillDamage('myriad', 0, this.realm, sealsCleansed, false);

      this.spawnProjectile(true, spawnX, spawnY, spawnZ, dirX * 23, 0, dirZ * 23, dmg, true);
    }

    this.spawnBurst(this.px, this.py + 1.6, this.pz, 16, 0x56ffe4, 6, 3.2, 1.0);
    this.trauma = Math.min(1, this.trauma + 0.18);
    this.emitHudSnapshot();
  }

  private performThunderTribulation(): void {
    if (!canCastSkill('thunder', this.qi, this.skillCooldowns.thunder)) return;
    const def = SKILL_MAP.thunder;
    this.qi -= def.qiCost;
    this.skillCooldowns.thunder = def.cooldown;
    this.audio.playThunderTribulation();

    // Strike nearest enemy within 12m or directly around the hero
    const target = this.findNearestAliveEnemy(this.px, this.pz, 13);
    const cx = target ? target.x : this.px + Math.sin(this.pYaw) * 3.5;
    const cz = target ? target.z : this.pz + Math.cos(this.pYaw) * 3.5;
    const cy = groundHeightAt(cx, cz);

    this.thunderPillar.position.set(cx, cy + 14, cz);
    this.thunderPillar.visible = true;
    this.thunderPillarMat.color.setHex(0xffe784);
    this.thunderPillarMat.opacity = 0.85;
    this.thunderPillarTimer = 0.55;

    this.spawnShockwave(cx, cy, cz, 8.8, 22, 0xffe478, false);
    this.spawnBurst(cx, cy + 1.4, cz, 26, 0xffe478, 10, 7.5, 1.3);

    const sealsCleansed = this.getCleansedSealCount();
    let hitAny = false;
    for (const enemy of this.enemies) {
      if (!enemy.alive || enemy.state === 'ko') continue;
      const dist = Math.hypot(enemy.x - cx, enemy.z - cz);
      if (dist <= 8.4) {
        const dmg = calculateSkillDamage(
          'thunder',
          0,
          this.realm,
          sealsCleansed,
          enemy.archetype === 'blood_boss',
        );
        this.damageEnemy(enemy, dmg, true, cx, cz);
        hitAny = true;
      }
    }

    this.hitstopTimer = hitAny ? 0.065 : 0.03;
    this.trauma = Math.min(1, this.trauma + 0.45);
    this.emitHudSnapshot();
  }

  private performBaguaShield(): void {
    if (!canCastSkill('bagua', this.qi, this.skillCooldowns.bagua)) return;
    const def = SKILL_MAP.bagua;
    this.qi -= def.qiCost;
    this.skillCooldowns.bagua = def.cooldown;
    this.shieldTimer = 6.0;
    this.hero.baguaShield.visible = true;

    // Heal 35% of Max HP
    const heal = Math.round(this.maxHp * 0.35);
    this.hp = Math.min(this.maxHp, this.hp + heal);
    this.ghostHp = Math.max(this.ghostHp, this.hp);

    this.audio.playBaguaShield();
    this.spawnShockwave(this.px, this.py, this.pz, 5.5, 16, 0x52ffe0, false);
    this.spawnBurst(this.px, this.py + 1.1, this.pz, 18, 0x52ffe0, 5, 4.5, 1.0);

    // Push back & chip nearby enemies
    const sealsCleansed = this.getCleansedSealCount();
    for (const enemy of this.enemies) {
      if (!enemy.alive || enemy.state === 'ko') continue;
      const d = Math.hypot(enemy.x - this.px, enemy.z - this.pz);
      if (d < 5.5) {
        const dmg = calculateSkillDamage(
          'bagua',
          0,
          this.realm,
          sealsCleansed,
          enemy.archetype === 'blood_boss',
        );
        this.damageEnemy(enemy, dmg, false, this.px, this.pz);
      }
    }
    this.emitHudSnapshot();
  }

  private performDash(): void {
    if (!canCastSkill('dash', this.qi, this.skillCooldowns.dash)) return;
    const def = SKILL_MAP.dash;
    this.qi -= def.qiCost;
    this.skillCooldowns.dash = def.cooldown;
    this.dashTimer = 0.2;
    this.invulnTimer = Math.max(this.invulnTimer, 0.3);

    const move = this.getMoveInputVector();
    if (move.len > 0.1) {
      this.dashDirX = move.x;
      this.dashDirZ = move.z;
      this.pYaw = Math.atan2(move.x, move.z);
    } else {
      this.dashDirX = Math.sin(this.pYaw);
      this.dashDirZ = Math.cos(this.pYaw);
    }

    this.squashX = 1.24;
    this.squashY = 0.82;
    this.audio.playDash();
    this.spawnBurst(this.px, this.py + 1.0, this.pz, 12, 0x72fff0, 5.5, 1.8, 0.9);
  }

  private performInteract(): void {
    // 1. Check nearby Ancient Seals
    for (let i = 0; i < this.seals.length; i++) {
      const s = this.seals[i];
      if (s.cleansed) continue;
      if (Math.hypot(this.px - s.x, this.pz - s.z) < 4.6) {
        s.cleansed = true;
        const sv = this.world.seals[i];
        sv.coreMat.color.setHex(0x62ffe4);
        sv.coreMat.emissive.setHex(0x1fd1b0);
        sv.ringMat.color.setHex(0x45e8c8);
        sv.ringMat.emissive.setHex(0x1aa88e);
        sv.beamMat.color.setHex(0x52ffe0);
        sv.beamMat.opacity = 0.32;

        this.audio.playSealCleansed();
        this.spawnShockwave(s.x, groundHeightAt(s.x, s.z), s.z, 9.5, 16, 0x52ffe0, false);
        this.spawnBurst(s.x, groundHeightAt(s.x, s.z) + 2, s.z, 24, 0xffe484, 7.5, 6.5, 1.2);
        this.score += 250;
        this.grantExp(135);
        this.hp = Math.min(this.maxHp, this.hp + 45);
        this.qi = this.maxQi;

        const cleansed = this.getCleansedSealCount();
        this.showBanner(
          `THANH TẨY ${s.name.toUpperCase()} (${cleansed}/${this.seals.length})`,
          cleansed === this.seals.length
            ? 'Kết giới Huyết Ma đã vỡ! Hãy tiến về Huyền Băng Tế Đàn phía Bắc!'
            : 'Linh khí tràn trề, tà khí Huyết Ma Tôn Giả đã suy yếu.',
          4.0,
        );
        this.emitHudSnapshot();
        return;
      }
    }

    // 2. Check nearby Immortal Lotuses
    for (let i = 0; i < this.lotuses.length; i++) {
      const l = this.lotuses[i];
      if (l.collected) continue;
      if (Math.hypot(this.px - l.x, this.pz - l.z) < 3.6) {
        this.collectLotus(i);
        return;
      }
    }

    // 3. Check Immortal Elder NPC at Spawn Plaza
    if (Math.hypot(this.px - ELDER_POS.x, this.pz - ELDER_POS.z) < 4.5) {
      this.hp = this.maxHp;
      this.ghostHp = this.maxHp;
      this.qi = this.maxQi;
      this.audio.playBaguaShield();
      this.spawnBurst(this.px, this.py + 1.2, this.pz, 16, 0x62ffe4, 4.5, 4.0, 1.0);
      const cleansed = this.getCleansedSealCount();
      this.showBanner(
        'TIÊN LÃO TRUYỀN CÔNG',
        cleansed < this.seals.length
          ? `Khí huyết đã hồi phục! Hãy thanh tẩy ${this.seals.length - cleansed} Cổ Trận còn lại ở Đào Hoa Cốc, Trúc Lâm và Cửu Tiêu Tháp.`
          : 'Ba Cổ Trận đã sáng! Hãy dùng Vạn Kiếm và Lôi Kiếp trảm trừ Huyết Ma Tôn Giả!',
        4.2,
      );
      this.emitHudSnapshot();
    }
  }

  private collectLotus(index: number): void {
    const l = this.lotuses[index];
    if (l.collected) return;
    l.collected = true;
    this.world.lotuses[index].group.visible = false;
    this.hp = Math.min(this.maxHp, this.hp + 38);
    this.ghostHp = Math.max(this.ghostHp, this.hp);
    this.qi = Math.min(this.maxQi, this.qi + 40);
    this.score += 80;
    this.audio.playPickupLotus();
    this.spawnBurst(l.x, groundHeightAt(l.x, l.z) + 0.8, l.z, 14, 0x62ffe4, 5, 4.5, 0.9);
    this.grantExp(48);
    this.emitHudSnapshot();
  }

  private grantExp(amount: number): void {
    const res = applyExpGain(this.exp, amount);
    this.exp = res.newExp;
    if (res.didBreakthrough) {
      this.realm = res.newRealm;
      this.maxHp = this.realm.maxHp;
      this.hp = this.maxHp;
      this.ghostHp = this.maxHp;
      this.maxQi = this.realm.maxQi;
      this.qi = this.maxQi;
      this.score += 350;

      // Update cultivation aura visual on hero
      this.hero.auraRingMat.color.set(this.realm.auraHex);
      this.hero.auraRingMat.opacity = 0.55 + this.realm.index * 0.14;
      this.hero.swordBladeMat.emissive.set(this.realm.auraHex);

      // Dramatic sky pillar & chime fanfare
      this.thunderPillar.position.set(this.px, this.py + 14, this.pz);
      this.thunderPillar.visible = true;
      this.thunderPillarMat.color.set(this.realm.auraHex);
      this.thunderPillarMat.opacity = 0.72;
      this.thunderPillarTimer = 0.9;

      this.spawnShockwave(this.px, this.py, this.pz, 10, 18, 0xffdf7a, false);
      this.spawnBurst(this.px, this.py + 1.5, this.pz, 28, 0xffdf7a, 8, 7, 1.25);
      this.audio.playBreakthrough();
      this.hitstopTimer = 0.06;
      this.trauma = Math.min(1, this.trauma + 0.35);
      this.showBanner(
        `ĐỘT PHÁ CẢNH GIỚI — ${this.realm.name.toUpperCase()}`,
        `Khí Huyết +${this.maxHp} · Linh Lực gia tăng mạnh mẽ!`,
        4.2,
      );
    }
  }

  private damageEnemy(
    enemy: EnemyInstance,
    damage: number,
    heavy: boolean,
    srcX: number,
    srcZ: number,
  ): void {
    if (!enemy.alive || enemy.state === 'ko') return;
    enemy.hp = Math.max(0, enemy.hp - damage);
    enemy.hitFlashTimer = 0.09;

    // Knockback impulse away from damage source
    const dx = enemy.x - srcX;
    const dz = enemy.z - srcZ;
    const dist = Math.hypot(dx, dz) || 1;
    const kb = enemy.archetype === 'blood_boss' ? (heavy ? 3.5 : 1.2) : heavy ? 9.5 : 5.2;
    enemy.vx += (dx / dist) * kb;
    enemy.vz += (dz / dist) * kb;

    // Combo tracking
    this.comboCount += 1;
    this.comboDecayTimer = 3.2;

    this.audio.playHitImpact(heavy || enemy.hp <= 0);
    this.spawnBurst(
      enemy.x,
      enemy.y + (enemy.archetype === 'blood_boss' ? 2.1 : 1.3),
      enemy.z,
      heavy || enemy.hp <= 0 ? 18 : 8,
      enemy.hp <= 0 ? 0xffdf7a : 0xff6270,
      heavy ? 8 : 5.5,
      4.2,
      heavy ? 1.15 : 0.85,
    );

    if (enemy.hp <= 0) {
      enemy.state = 'ko';
      enemy.stateTimer = 0.45;
      enemy.rig.telegraphRing.visible = false;
      releaseAttackToken(this.tokenPool, enemy.id);

      const stats = ENEMY_STATS[enemy.archetype];
      this.enemiesDefeated += 1;
      this.score += stats.scoreReward + this.comboCount * 10;
      this.grantExp(stats.expReward);
      this.hitstopTimer = Math.max(this.hitstopTimer, enemy.archetype === 'blood_boss' ? 0.08 : 0.045);
      this.trauma = Math.min(1, this.trauma + (enemy.archetype === 'blood_boss' ? 0.65 : 0.24));

      if (enemy.archetype === 'blood_boss') {
        this.victoryDelayTimer = 0.65;
        this.showBanner('TRẢM MA THÀNH CÔNG!', 'Huyết Ma Tôn Giả đã bị tiêu diệt!', 3.0);
      }
      this.emitHudSnapshot();
    } else if (heavy && enemy.archetype !== 'blood_boss') {
      enemy.state = 'stagger';
      enemy.stateTimer = 0.42;
      enemy.rig.telegraphRing.visible = false;
      releaseAttackToken(this.tokenPool, enemy.id);
    }
  }

  private damagePlayer(rawDamage: number, srcX: number, srcZ: number): void {
    if (this.phase !== 'playing' || this.invulnTimer > 0 || this.defeatDelayTimer > 0) return;

    const finalDmg = Math.max(1, Math.round(rawDamage * (this.shieldTimer > 0 ? 0.5 : 1.0)));
    this.hp = Math.max(0, this.hp - finalDmg);
    this.damageTaken += finalDmg;
    this.invulnTimer = 0.48;
    this.playerHitFlash = 0.14;
    this.trauma = Math.min(1, this.trauma + 0.36);
    this.hitstopTimer = 0.045;

    const dx = this.px - srcX;
    const dz = this.pz - srcZ;
    const d = Math.hypot(dx, dz) || 1;
    this.pvx += (dx / d) * 7.5;
    this.pvz += (dz / d) * 7.5;

    this.audio.playPlayerHurt();
    this.spawnBurst(this.px, this.py + 1.2, this.pz, 14, 0xff4c5b, 6, 3.5, 1.0);

    if (this.hp <= 0) {
      this.defeatDelayTimer = 0.55;
    }
    this.emitHudSnapshot();
  }

  private findNearestAliveEnemy(x: number, z: number, maxDist: number): EnemyInstance | null {
    let best: EnemyInstance | null = null;
    let bestDist = maxDist;
    for (const e of this.enemies) {
      if (!e.alive || e.state === 'ko') continue;
      const d = Math.hypot(e.x - x, e.z - z);
      if (d < bestDist) {
        bestDist = d;
        best = e;
      }
    }
    return best;
  }

  private getCleansedSealCount(): number {
    let n = 0;
    for (const s of this.seals) if (s.cleansed) n++;
    return n;
  }

  private getMoveInputVector(): { x: number; z: number; len: number } {
    let forward = 0;
    let right = 0;
    if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) forward += 1;
    if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) forward -= 1;
    if (this.heldKeys.has('KeyD')) right += 1;
    if (this.heldKeys.has('KeyA')) right -= 1;

    const len = Math.hypot(forward, right);
    if (len < 0.01) return { x: 0, z: 0, len: 0 };
    forward /= len;
    right /= len;

    // Camera forward projected onto XZ plane (camYaw = 0 looks toward -Z)
    const fwdX = -Math.sin(this.camYaw);
    const fwdZ = -Math.cos(this.camYaw);
    const rgtX = Math.cos(this.camYaw);
    const rgtZ = -Math.sin(this.camYaw);

    return {
      x: fwdX * forward + rgtX * right,
      z: fwdZ * forward + rgtZ * right,
      len: 1,
    };
  }

  // =========================================================================
  // MAIN SIMULATION TICK (CLAMPED DT + HITSTOP + SOFTWARE-WEBGL AFTERDRAW)
  // =========================================================================
  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    if (this.disposed) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (sync && state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastTimeMs) / 1000);
    this.lastTimeMs = now;
    const dt = Math.min(rawDt, 0.05);
    this.totalTime += dt;

    if (this.phase === 'title') {
      this.world.update(this.totalTime, dt);
      this.updateTitleCamera(dt);
      this.animateHeroIdle(dt);
    } else if (this.phase === 'playing') {
      // Hitstop freezes simulation physics while camera shake, flashes & render continue!
      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      } else {
        this.stepSimulation(dt);
      }
      this.updateVisualFeedback(dt);
      this.updateGameplayCamera(dt);
    }

    this.renderer.render(this.scene, this.camera);
    this.justPressed.clear();

    if (this.phase === 'playing') {
      this.hudEmitAccum += dt;
      if (this.hudEmitAccum >= 0.11) {
        this.hudEmitAccum = 0;
        this.emitHudSnapshot();
      }
    }

    this.scheduleNextFrame();
  }

  private updateTitleCamera(_dt: number): void {
    // Live World Camera Tour framing the sunlit 3-Tier Grand Pagoda & misty karst peaks on the right half
    const t = this.totalTime * 0.16;
    const radius = 33;
    const cx = Math.sin(t + 0.55) * radius;
    const cz = -4 + Math.cos(t + 0.55) * radius;
    const cy = 15.5 + Math.sin(t * 1.3) * 2.5;
    this.camera.position.set(cx, cy, cz);
    // Offset lookAt slightly left of Pagoda so Pagoda sits heroically in right 60% complementing left title lockup
    this.camera.lookAt(-6.5, 11.5, -4);
  }

  private animateHeroIdle(dt: number): void {
    this.hero.swordGroup.position.set(
      0.55,
      1.18 + Math.sin(this.totalTime * 2.4) * 0.12,
      -0.38,
    );
    this.hero.swordGroup.rotation.set(0.15, Math.sin(this.totalTime * 1.2) * 0.15, -0.35);
    this.hero.scarfLeft.rotation.x = 0.25 + Math.sin(this.totalTime * 3.1) * 0.12;
    this.hero.scarfRight.rotation.x = 0.25 + Math.cos(this.totalTime * 3.1) * 0.12;
    this.hero.auraRing.rotation.z += dt * 0.6;
  }

  private stepSimulation(dt: number): void {
    this.elapsedSec += dt;
    this.world.update(this.totalTime, dt);

    // Handle delayed Victory / Defeat beat
    if (this.victoryDelayTimer > 0) {
      this.victoryDelayTimer -= dt;
      if (this.victoryDelayTimer <= 0) {
        this.finalizeRun('victory');
        return;
      }
    }
    if (this.defeatDelayTimer > 0) {
      this.defeatDelayTimer -= dt;
      if (this.defeatDelayTimer <= 0) {
        this.finalizeRun('defeat');
        return;
      }
    }

    // Regenerate Spiritual Qi & tick cooldowns
    this.qi = Math.min(this.maxQi, this.qi + this.realm.qiRegen * dt);
    this.ghostHp = THREE.MathUtils.damp(this.ghostHp, this.hp, 4.5, dt);

    (Object.keys(this.skillCooldowns) as SkillKey[]).forEach((k) => {
      if (this.skillCooldowns[k] > 0) {
        this.skillCooldowns[k] = Math.max(0, this.skillCooldowns[k] - dt);
      }
    });

    if (this.swordComboResetTimer > 0) this.swordComboResetTimer -= dt;
    if (this.comboDecayTimer > 0) {
      this.comboDecayTimer -= dt;
      if (this.comboDecayTimer <= 0) this.comboCount = 0;
    }
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.shieldTimer > 0) {
      this.shieldTimer -= dt;
      this.hero.baguaShield.rotation.y += dt * 1.8;
      if (this.shieldTimer <= 0) this.hero.baguaShield.visible = false;
    }
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.bannerTitle = null;
        this.bannerSubtitle = null;
        this.emitHudSnapshot();
      }
    }

    // Keyboard camera yaw controls (Q/E or ArrowLeft/ArrowRight)
    if (this.heldKeys.has('KeyQ') || this.heldKeys.has('ArrowLeft')) {
      this.camYaw += dt * 2.1;
    }
    if (this.heldKeys.has('KeyE') || this.heldKeys.has('ArrowRight')) {
      this.camYaw -= dt * 2.1;
    }

    // Edge-triggered actions
    if (this.justPressed.has('Space')) this.jumpBufferTimer = 0.13;
    if (this.justPressed.has('KeyJ')) this.performSwordCombo();
    if (this.justPressed.has('Digit1')) this.performMyriadSwords();
    if (this.justPressed.has('Digit2')) this.performThunderTribulation();
    if (this.justPressed.has('Digit3')) this.performBaguaShield();
    if (this.justPressed.has('ShiftLeft') || this.justPressed.has('ShiftRight')) this.performDash();
    if (this.justPressed.has('KeyF')) this.performInteract();

    // Update Player Movement, Qinggong Double-Jump & Sword-Glide
    this.updatePlayerPhysics(dt);
    this.updatePlayerAttackAndAnimation(dt);

    // Auto-collect Immortal Lotuses when walking right over them + compute contextual prompt
    this.updateWorldInteractions();

    // Update Enemies, Projectiles, Shockwaves & Pooled Particles
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateShockwaves(dt);
    this.updateParticles(dt);

    // Keep shadow directional light centered around player for crisp shadows everywhere
    this.keyLight.position.set(this.px + 34, this.py + 56, this.pz + 30);
    this.keyLight.target.position.set(this.px, this.py, this.pz);
  }

  private updatePlayerPhysics(dt: number): void {
    const move = this.getMoveInputVector();
    const baseSpeed = 9.2 * this.realm.speedBonus;

    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      this.pvx = this.dashDirX * 23;
      this.pvz = this.dashDirZ * 23;
    } else {
      const targetVx = move.x * (this.isGliding ? baseSpeed * 1.32 : baseSpeed);
      const targetVz = move.z * (this.isGliding ? baseSpeed * 1.32 : baseSpeed);
      const accel = this.grounded ? 14 : 6.5;
      this.pvx = THREE.MathUtils.damp(this.pvx, targetVx, accel, dt);
      this.pvz = THREE.MathUtils.damp(this.pvz, targetVz, accel, dt);

      if (move.len > 0.1 && this.attackAnimTimer <= 0.08) {
        const targetYaw = Math.atan2(move.x, move.z);
        let diff = targetYaw - this.pYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.pYaw += diff * (1 - Math.exp(-13 * dt));
      }
    }

    // Coyote time & jump buffer
    if (this.grounded) {
      this.coyoteTimer = 0.11;
      this.airJumpsLeft = 1;
    } else if (this.coyoteTimer > 0) {
      this.coyoteTimer -= dt;
    }

    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer -= dt;
      if (this.coyoteTimer > 0) {
        // Ground Qinggong Jump
        this.pvy = 11.4;
        this.grounded = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.squashX = 0.84;
        this.squashY = 1.2;
        this.audio.playQinggongJump(false);
        this.spawnBurst(this.px, this.py + 0.1, this.pz, 6, 0x9cf7e6, 3.8, 1.5, 0.7);
      } else if (this.airJumpsLeft > 0) {
        // Mid-Air Qinggong Double Jump (Đạp Không)
        this.pvy = 10.6;
        this.airJumpsLeft -= 1;
        this.jumpBufferTimer = 0;
        this.squashX = 0.86;
        this.squashY = 1.18;
        this.audio.playQinggongJump(true);
        this.spawnShockwave(this.px, this.py, this.pz, 2.6, 12, 0x62ffe4, false);
        this.spawnBurst(this.px, this.py, this.pz, 10, 0x62ffe4, 4.5, 1.2, 0.8);
      }
    }

    // Sword-Riding Glide (Ngự Kiếm Phi Hành) when holding Space while falling
    this.isGliding = !this.grounded && this.pvy < 0 && this.heldKeys.has('Space');
    const gravity = this.isGliding ? 5.2 : 26.5;
    this.pvy -= gravity * dt;
    if (this.isGliding && this.pvy < -2.4) {
      this.pvy = -2.4;
      if (Math.random() < 0.45) {
        this.spawnBurst(this.px, this.py + 0.1, this.pz, 1, 0x52ffe0, 1.8, 0.2, 0.6);
      }
    }

    // Integrate position
    this.px += this.pvx * dt;
    this.pz += this.pvz * dt;
    this.py += this.pvy * dt;

    // Resolve world boundary & solid architectural/tree colliders
    const clamped = clampToPlayableArea(this.px, this.pz);
    this.px = clamped.x;
    this.pz = clamped.z;

    const playerRadius = 0.65;
    for (const col of this.world.colliders) {
      const dx = this.px - col.x;
      const dz = this.pz - col.z;
      const minD = col.radius + playerRadius;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD && dSq > 0.0001) {
        const d = Math.sqrt(dSq);
        const push = minD - d;
        this.px += (dx / d) * push;
        this.pz += (dz / d) * push;
      }
    }

    // Ground height with Spawn Plaza / Boss Altar raised plinth support
    let floorY = groundHeightAt(this.px, this.pz);
    if (Math.hypot(this.px, this.pz - 32) < 9.5) {
      floorY = groundHeightAt(0, 32) + 0.58;
    } else if (Math.hypot(this.px, this.pz + 48) < 13.8) {
      floorY = groundHeightAt(0, -48) + 0.92;
    }

    const wasGrounded = this.grounded;
    if (this.py <= floorY) {
      this.py = floorY;
      if (!wasGrounded && this.pvy < -5.5) {
        this.squashX = 1.2;
        this.squashY = 0.8;
        this.spawnBurst(this.px, floorY + 0.1, this.pz, 5, 0xd8d2c0, 3.2, 1.2, 0.6);
      }
      this.pvy = 0;
      this.grounded = true;
      this.isGliding = false;
    } else {
      this.grounded = false;
    }

    // Distance-synced stride cycle (never skates on deceleration!)
    const horizSpeed = Math.hypot(this.pvx, this.pvz);
    if (this.grounded && horizSpeed > 0.35) {
      this.stridePhase += horizSpeed * dt * 1.45;
    }
  }

  private updatePlayerAttackAndAnimation(dt: number): void {
    // Active sword hit window (windup 0.06s -> active hit at 0.08..0.22s -> recovery)
    if (this.attackAnimTimer > 0) {
      this.attackAnimTimer -= dt;
      const progress = 1 - Math.max(0, this.attackAnimTimer) / 0.28;

      if (!this.attackHitDone && progress >= 0.28) {
        this.attackHitDone = true;
        const reach = this.swordComboStep === 2 ? 4.4 : 3.6;
        const fwdX = Math.sin(this.pYaw);
        const fwdZ = Math.cos(this.pYaw);
        const sealsCleansed = this.getCleansedSealCount();
        let hitAny = false;

        for (const enemy of this.enemies) {
          if (!enemy.alive || enemy.state === 'ko') continue;
          const dx = enemy.x - this.px;
          const dz = enemy.z - this.pz;
          const dist = Math.hypot(dx, dz);
          const extraR = enemy.archetype === 'blood_boss' ? 1.4 : 0.6;
          if (dist <= reach + extraR) {
            const dot = dist > 0.01 ? (dx * fwdX + dz * fwdZ) / dist : 1;
            if (dot > -0.15 || this.swordComboStep === 2 || dist < 1.8) {
              const dmg = calculateSkillDamage(
                'sword',
                this.swordComboStep,
                this.realm,
                sealsCleansed,
                enemy.archetype === 'blood_boss',
              );
              this.damageEnemy(enemy, dmg, this.swordComboStep === 2, this.px, this.pz);
              hitAny = true;
            }
          }
        }

        if (hitAny) {
          this.hitstopTimer = this.swordComboStep === 2 ? 0.06 : 0.035;
          this.trauma = Math.min(1, this.trauma + (this.swordComboStep === 2 ? 0.26 : 0.12));
          // Regain small Qi on melee hit (classic wuxia combat flow)
          this.qi = Math.min(this.maxQi, this.qi + 6);
        }
      }

      // Animate crescent slash arc & sweeping spirit sword
      const swingAngle = (progress - 0.5) * (this.swordComboStep === 2 ? Math.PI * 2.2 : Math.PI * 1.4);
      this.hero.swordGroup.position.set(
        Math.sin(swingAngle) * 1.35,
        1.15,
        Math.cos(swingAngle) * 1.35,
      );
      this.hero.swordGroup.rotation.set(Math.PI / 2, 0, -swingAngle);
      this.hero.slashArc.rotation.y = this.swordComboStep === 2 ? progress * Math.PI * 2 : 0;
      this.hero.slashArcMat.opacity = Math.max(0, (1 - progress) * 0.85);
      this.hero.rightArm.rotation.x = -1.2 + progress * 1.4;
      if (this.attackAnimTimer <= 0) {
        this.hero.slashArc.visible = false;
      }
    } else if (this.isGliding) {
      // Ngự Kiếm Phi Hành: Flying Sword slides directly beneath hero's boots!
      this.hero.swordGroup.position.set(0, 0.08, 0.2);
      this.hero.swordGroup.rotation.set(Math.PI / 2, 0, 0);
      this.hero.rightArm.rotation.x = -0.35;
      this.hero.leftArm.rotation.x = -0.35;
    } else {
      // Idle / Running hovering Spirit Sword behind right shoulder
      this.hero.swordGroup.position.set(
        0.55,
        1.18 + Math.sin(this.totalTime * 2.6) * 0.1,
        -0.38,
      );
      this.hero.swordGroup.rotation.set(0.15, Math.sin(this.totalTime * 1.4) * 0.12, -0.35);
      const speed = Math.hypot(this.pvx, this.pvz);
      const swing = this.grounded ? Math.sin(this.stridePhase) * Math.min(1, speed / 7) * 0.65 : 0.25;
      this.hero.leftLeg.rotation.x = swing;
      this.hero.rightLeg.rotation.x = -swing;
      this.hero.leftArm.rotation.x = -swing * 0.65;
      this.hero.rightArm.rotation.x = swing * 0.65;
    }

    // Damped squash-and-stretch
    this.squashX = THREE.MathUtils.damp(this.squashX, 1, 12, dt);
    this.squashY = THREE.MathUtils.damp(this.squashY, 1, 12, dt);
    this.hero.bodyPivot.scale.set(this.squashX, this.squashY, this.squashX);

    // Flowing silk ribbons react to movement speed
    const spd = Math.hypot(this.pvx, this.pvz);
    const ribbonTrail = 0.22 + Math.min(0.85, spd * 0.075);
    this.hero.scarfLeft.rotation.x = ribbonTrail + Math.sin(this.totalTime * 6) * 0.1;
    this.hero.scarfRight.rotation.x = ribbonTrail + Math.cos(this.totalTime * 6) * 0.1;
    this.hero.auraRing.rotation.z += dt * 0.85;

    // Update Hero world transform & contact shadow ground height
    this.hero.root.position.set(this.px, this.py, this.pz);
    this.hero.root.rotation.y = this.pYaw;

    const floorY = groundHeightAt(this.px, this.pz);
    const heightAbove = Math.max(0, this.py - floorY);
    this.hero.contactShadow.position.y = -heightAbove + 0.04;
    const shadowScale = Math.max(0.35, 1 - heightAbove * 0.08);
    this.hero.contactShadow.scale.setScalar(shadowScale);
  }

  private updateWorldInteractions(): void {
    let prompt: string | null = null;

    // Auto-collect Lotuses on close walkover, or show prompt slightly further out
    for (let i = 0; i < this.lotuses.length; i++) {
      const l = this.lotuses[i];
      if (l.collected) continue;
      const d = Math.hypot(this.px - l.x, this.pz - l.z);
      if (d < 1.9) {
        this.collectLotus(i);
        break;
      } else if (d < 3.6) {
        prompt = '[F] Hái Tiên Thảo (+Khí Huyết & Tu Vi)';
      }
    }

    // Ancient Seals prompt
    for (const s of this.seals) {
      if (s.cleansed) continue;
      if (Math.hypot(this.px - s.x, this.pz - s.z) < 4.6) {
        prompt = `[F] Thanh Tẩy ${s.name}`;
        break;
      }
    }

    // Immortal Elder prompt
    if (!prompt && Math.hypot(this.px - ELDER_POS.x, this.pz - ELDER_POS.z) < 4.5) {
      prompt = '[F] Đàm Đạo cùng Tiên Lão (Hồi Phục Toàn Phần)';
    }

    if (prompt !== this.interactPrompt) {
      this.interactPrompt = prompt;
      this.emitHudSnapshot();
    }
  }

  // =========================================================================
  // 4 DISTINCT ENEMY AI POLICIES + ATTACK TOKEN POOL + TELEGRAPHS + KO
  // =========================================================================
  private updateEnemies(dt: number): void {
    const sealsCleansed = this.getCleansedSealCount();

    for (const e of this.enemies) {
      if (!e.alive) continue;

      // KO dissolve & topple transition (0.45s)
      if (e.state === 'ko') {
        e.stateTimer -= dt;
        const p = 1 - Math.max(0, e.stateTimer) / 0.45;
        e.rig.bodyPivot.rotation.x = p * (Math.PI * 0.48);
        e.rig.bodyPivot.scale.setScalar(Math.max(0.05, 1 - p * 0.85));
        if (e.stateTimer <= 0) {
          e.alive = false;
          e.rig.root.visible = false;
        }
        continue;
      }

      const stats = ENEMY_STATS[e.archetype];
      const dx = this.px - e.x;
      const dz = this.pz - e.z;
      const distToPlayer = Math.hypot(dx, dz) || 0.001;
      const dirX = dx / distToPlayer;
      const dirZ = dz / distToPlayer;

      if (e.attackCooldown > 0) e.attackCooldown -= dt;

      // Subtle floating animation on Fox Spirit & Boss Halo rotation
      if (e.archetype === 'fox_spirit') {
        e.rig.bodyPivot.position.y = 0.25 + Math.sin(this.totalTime * 3.5 + e.homeX) * 0.16;
      }
      if (e.rig.haloMesh) {
        e.rig.haloMesh.rotation.z += dt * (e.hp < e.maxHp * 0.5 ? 2.6 : 1.2);
      }

      if (e.state === 'stagger') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'approach';
        }
      } else if (e.state === 'idle' || e.state === 'patrol') {
        if (distToPlayer < stats.aggroRange) {
          e.state = 'approach';
          if (e.archetype === 'blood_boss' && this.bannerTimer <= 0) {
            this.showBanner(
              'HUYẾT MA TÔN GIẢ',
              sealsCleansed < 3
                ? `Hắc khí hộ thể còn mạnh (${sealsCleansed}/3 Cổ Trận đã thanh tẩy)`
                : 'Kết giới Hắc Khí đã phá! Toàn lực trảm ma!',
              3.5,
            );
          }
        } else {
          // Gentle patrol drift around home point
          const hx = e.homeX - e.x;
          const hz = e.homeZ - e.z;
          if (Math.hypot(hx, hz) > 2.5) {
            e.vx = THREE.MathUtils.damp(e.vx, hx * 0.5, 4, dt);
            e.vz = THREE.MathUtils.damp(e.vz, hz * 0.5, 4, dt);
            e.yaw = Math.atan2(hx, hz);
          } else {
            e.vx = THREE.MathUtils.damp(e.vx, 0, 6, dt);
            e.vz = THREE.MathUtils.damp(e.vz, 0, 6, dt);
          }
        }
      } else if (e.state === 'approach' || e.state === 'strafe') {
        e.yaw = Math.atan2(dirX, dirZ);

        // Policy 1: Iron Guard (Chaser / Melee)
        if (e.archetype === 'iron_guard') {
          if (distToPlayer > stats.attackRange * 0.9) {
            e.vx = THREE.MathUtils.damp(e.vx, dirX * stats.speed, 6, dt);
            e.vz = THREE.MathUtils.damp(e.vz, dirZ * stats.speed, 6, dt);
          } else if (e.attackCooldown <= 0 && requestAttackToken(this.tokenPool, e.id)) {
            this.beginEnemyWindup(e, stats.windupSec);
          } else {
            // Wait politely circling slightly while waiting for an attack token
            e.vx = THREE.MathUtils.damp(e.vx, -dirZ * e.strafeDir * 1.8, 5, dt);
            e.vz = THREE.MathUtils.damp(e.vz, dirX * e.strafeDir * 1.8, 5, dt);
          }
        }
        // Policy 2: Phantom Fox Spirit (Kiter / Ranged)
        else if (e.archetype === 'fox_spirit') {
          const idealDist = 11.5;
          let radial = 0;
          if (distToPlayer < 8.5) radial = -1; // Kite away!
          else if (distToPlayer > 14.5) radial = 1;
          const tx = dirX * radial * stats.speed + -dirZ * e.strafeDir * 3.2;
          const tz = dirZ * radial * stats.speed + dirX * e.strafeDir * 3.2;
          e.vx = THREE.MathUtils.damp(e.vx, tx, 5, dt);
          e.vz = THREE.MathUtils.damp(e.vz, tz, 5, dt);

          if (distToPlayer < stats.attackRange && e.attackCooldown <= 0 && requestAttackToken(this.tokenPool, e.id)) {
            this.beginEnemyWindup(e, stats.windupSec);
          }
        }
        // Policy 3: Shadow Wind Assassin (Orbiter -> Line-of-Sight Charger)
        else if (e.archetype === 'shadow_assassin') {
          const orbitSpeed = 4.6;
          const radial = distToPlayer > 8.2 ? 0.85 : distToPlayer < 5.0 ? -0.45 : 0.1;
          e.vx = THREE.MathUtils.damp(
            e.vx,
            dirX * radial * stats.speed + -dirZ * e.strafeDir * orbitSpeed,
            7,
            dt,
          );
          e.vz = THREE.MathUtils.damp(
            e.vz,
            dirZ * radial * stats.speed + dirX * e.strafeDir * orbitSpeed,
            7,
            dt,
          );
          if (distToPlayer <= stats.attackRange && e.attackCooldown <= 0 && requestAttackToken(this.tokenPool, e.id)) {
            e.chargeDirX = dirX;
            e.chargeDirZ = dirZ;
            this.beginEnemyWindup(e, stats.windupSec);
          }
        }
        // Policy 4: Blood Demon Sovereign (Multi-Phase World Boss)
        else if (e.archetype === 'blood_boss') {
          const enraged = e.hp < e.maxHp * 0.5;
          const spd = stats.speed * (enraged ? 1.25 : 1.0);
          if (distToPlayer > 4.2) {
            e.vx = THREE.MathUtils.damp(e.vx, dirX * spd, 5, dt);
            e.vz = THREE.MathUtils.damp(e.vz, dirZ * spd, 5, dt);
          } else {
            e.vx = THREE.MathUtils.damp(e.vx, 0, 6, dt);
            e.vz = THREE.MathUtils.damp(e.vz, 0, 6, dt);
          }
          if (e.attackCooldown <= 0 && distToPlayer < 17) {
            this.beginEnemyWindup(e, enraged ? stats.windupSec * 0.82 : stats.windupSec);
          }
        }
      } else if (e.state === 'windup') {
        e.stateTimer -= dt;
        e.vx = THREE.MathUtils.damp(e.vx, 0, 10, dt);
        e.vz = THREE.MathUtils.damp(e.vz, 0, 10, dt);

        // Dramatic visual crouch + growing crimson telegraph ring
        const windupProgress = 1 - Math.max(0, e.stateTimer) / Math.max(0.1, stats.windupSec);
        e.rig.bodyPivot.scale.set(1 + windupProgress * 0.14, 1 - windupProgress * 0.16, 1 + windupProgress * 0.14);
        e.rig.weaponPivot.rotation.x = -windupProgress * 1.1;
        e.rig.telegraphRing.visible = true;
        e.rig.telegraphRingMat.opacity = 0.25 + windupProgress * 0.65;
        e.rig.telegraphRing.scale.setScalar(0.65 + windupProgress * 0.45);

        if (e.stateTimer <= 0) {
          e.state = 'attack';
          e.hasDealtHitThisAttack = false;
          e.rig.bodyPivot.scale.setScalar(1);
          e.rig.telegraphRing.visible = false;

          if (e.archetype === 'shadow_assassin') {
            e.stateTimer = 0.28;
            e.vx = e.chargeDirX * 19.5;
            e.vz = e.chargeDirZ * 19.5;
          } else if (e.archetype === 'fox_spirit') {
            e.stateTimer = 0.24;
            this.spawnProjectile(
              false,
              e.x,
              e.y + 1.5,
              e.z,
              dirX * 13.5,
              0,
              dirZ * 13.5,
              stats.damage,
              true,
            );
          } else if (e.archetype === 'blood_boss') {
            e.stateTimer = 0.34;
            const pattern = e.bossPatternIndex % 3;
            e.bossPatternIndex += 1;
            if (pattern === 1) {
              // Jumpable Crimson Shockwave Ring!
              this.spawnShockwave(e.x, e.y, e.z, 15.5, 11.5, 0xff3045, true);
              this.audio.playHitImpact(true);
              this.trauma = Math.min(1, this.trauma + 0.32);
            } else if (pattern === 2) {
              // Radial 5-Orb Demon Barrage
              for (let k = -2; k <= 2; k++) {
                const ang = Math.atan2(dirX, dirZ) + k * 0.34;
                this.spawnProjectile(
                  false,
                  e.x,
                  e.y + 2.1,
                  e.z,
                  Math.sin(ang) * 12.5,
                  0,
                  Math.cos(ang) * 12.5,
                  stats.damage * 0.72,
                  false,
                );
              }
            }
          } else {
            e.stateTimer = 0.24;
          }
        }
      } else if (e.state === 'attack') {
        e.stateTimer -= dt;
        e.rig.weaponPivot.rotation.x = 1.25;

        // Melee / Charge hit check
        if (
          !e.hasDealtHitThisAttack &&
          (e.archetype === 'iron_guard' ||
            e.archetype === 'shadow_assassin' ||
            e.archetype === 'blood_boss')
        ) {
          const hitRadius =
            e.archetype === 'blood_boss' ? 4.6 : e.archetype === 'shadow_assassin' ? 2.1 : 3.0;
          if (distToPlayer < hitRadius && Math.abs(this.py - e.y) < 2.2) {
            e.hasDealtHitThisAttack = true;
            this.damagePlayer(stats.damage, e.x, e.z);
          }
        }

        if (e.stateTimer <= 0) {
          e.state = 'recover';
          e.stateTimer = e.archetype === 'blood_boss' ? 0.55 : 0.45;
          e.attackCooldown =
            e.archetype === 'blood_boss'
              ? e.hp < e.maxHp * 0.5
                ? 1.15
                : 1.65
              : 1.35 + Math.random() * 0.55;
          e.strafeDir *= -1;
          releaseAttackToken(this.tokenPool, e.id);
        }
      } else if (e.state === 'recover') {
        e.stateTimer -= dt;
        e.vx = THREE.MathUtils.damp(e.vx, 0, 8, dt);
        e.vz = THREE.MathUtils.damp(e.vz, 0, 8, dt);
        e.rig.weaponPivot.rotation.x = THREE.MathUtils.damp(e.rig.weaponPivot.rotation.x, 0, 8, dt);
        if (e.stateTimer <= 0) {
          e.state = 'approach';
        }
      }

      // Integrate enemy position & keep grounded
      e.x += e.vx * dt;
      e.z += e.vz * dt;
      const cl = clampToPlayableArea(e.x, e.z);
      e.x = cl.x;
      e.z = cl.z;

      // Soft separation between enemies so crowds never stack into a single blob
      for (const other of this.enemies) {
        if (other === e || !other.alive || other.state === 'ko') continue;
        const sx = e.x - other.x;
        const sz = e.z - other.z;
        const dSq = sx * sx + sz * sz;
        if (dSq > 0.001 && dSq < 3.6) {
          const d = Math.sqrt(dSq);
          const push = (1.9 - d) * 0.35;
          e.x += (sx / d) * push;
          e.z += (sz / d) * push;
        }
      }

      e.y =
        e.archetype === 'blood_boss' && Math.hypot(e.x, e.z + 48) < 13.8
          ? groundHeightAt(0, -48) + 0.92
          : groundHeightAt(e.x, e.z);

      e.rig.root.position.set(e.x, e.y, e.z);
      e.rig.root.rotation.y = e.yaw;
    }
  }

  private beginEnemyWindup(e: EnemyInstance, windupSec: number): void {
    e.state = 'windup';
    e.stateTimer = windupSec;
    this.audio.playEnemyTelegraph(e.archetype === 'blood_boss');
  }

  private updateProjectiles(dt: number): void {
    const sealsCleansed = this.getCleansedSealCount();
    for (const pr of this.projectiles) {
      if (!pr.active) continue;
      pr.life -= dt;
      if (pr.life <= 0) {
        pr.active = false;
        pr.mesh.visible = false;
        continue;
      }

      // Gentle homing guidance
      if (pr.homing) {
        if (pr.fromPlayer) {
          const target = this.findNearestAliveEnemy(pr.x, pr.z, 22);
          if (target) {
            const tx = target.x - pr.x;
            const ty = target.y + 1.3 - pr.y;
            const tz = target.z - pr.z;
            const d = Math.hypot(tx, ty, tz) || 1;
            const spd = 23;
            pr.vx = THREE.MathUtils.damp(pr.vx, (tx / d) * spd, 6.5, dt);
            pr.vy = THREE.MathUtils.damp(pr.vy, (ty / d) * spd, 6.5, dt);
            pr.vz = THREE.MathUtils.damp(pr.vz, (tz / d) * spd, 6.5, dt);
          }
        } else {
          const tx = this.px - pr.x;
          const tz = this.pz - pr.z;
          const d = Math.hypot(tx, tz) || 1;
          pr.vx = THREE.MathUtils.damp(pr.vx, (tx / d) * 12.5, 1.8, dt);
          pr.vz = THREE.MathUtils.damp(pr.vz, (tz / d) * 12.5, 1.8, dt);
        }
      }

      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.z += pr.vz * dt;
      pr.mesh.position.set(pr.x, pr.y, pr.z);
      pr.mesh.lookAt(pr.x + pr.vx, pr.y + pr.vy, pr.z + pr.vz);

      if (pr.fromPlayer) {
        for (const enemy of this.enemies) {
          if (!enemy.alive || enemy.state === 'ko') continue;
          const hitR = enemy.archetype === 'blood_boss' ? 2.2 : 1.35;
          if (Math.hypot(enemy.x - pr.x, enemy.z - pr.z) < hitR) {
            const dmg = calculateSkillDamage(
              'myriad',
              0,
              this.realm,
              sealsCleansed,
              enemy.archetype === 'blood_boss',
            );
            this.damageEnemy(enemy, dmg, false, pr.x, pr.z);
            pr.active = false;
            pr.mesh.visible = false;
            break;
          }
        }
      } else {
        if (Math.hypot(this.px - pr.x, this.pz - pr.z) < 1.15 && Math.abs(this.py + 1.1 - pr.y) < 1.5) {
          this.damagePlayer(pr.damage, pr.x, pr.z);
          pr.active = false;
          pr.mesh.visible = false;
        }
      }
    }
  }

  private updateShockwaves(dt: number): void {
    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      sw.radius += sw.speed * dt;
      const t = sw.radius / sw.maxRadius;
      if (t >= 1) {
        sw.active = false;
        sw.mesh.visible = false;
        continue;
      }
      sw.mesh.scale.setScalar(sw.radius);
      sw.mat.opacity = (1 - t) * 0.85;

      // Jumpable Boss Crimson Shockwave check!
      if (sw.fromBoss && !sw.hitPlayer) {
        const dist = Math.hypot(this.px - sw.x, this.pz - sw.z);
        if (Math.abs(dist - sw.radius) < 1.05 && this.py < sw.y + 1.15) {
          sw.hitPlayer = true;
          this.damagePlayer(22, sw.x, sw.z);
        }
      }
    }
  }

  private updateParticles(dt: number): void {
    let dirty = false;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      dirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _dummy.position.set(0, -100, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.vy -= 9.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const frac = p.life / p.maxLife;
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(p.life * 6, p.life * 4, 0);
      _dummy.scale.setScalar(p.scale * frac);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, p.color);
    }
    if (dirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) {
        this.particleMesh.instanceColor.needsUpdate = true;
      }
    }
  }

  private updateVisualFeedback(dt: number): void {
    // Emissive white hit-flash on enemies
    for (const e of this.enemies) {
      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer -= dt;
        const on = e.hitFlashTimer > 0;
        for (const m of e.rig.flashMaterials) {
          m.emissive.setHex(on ? 0xffffff : 0x000000);
          m.emissiveIntensity = on ? 0.9 : 0;
        }
      }
    }

    // Player hurt flash
    if (this.playerHitFlash > 0) {
      this.playerHitFlash -= dt;
      const on = this.playerHitFlash > 0;
      for (const m of this.hero.flashMaterials) {
        if (m === this.hero.swordBladeMat) continue;
        m.emissive.setHex(on ? 0xff3b4f : 0x000000);
        m.emissiveIntensity = on ? 0.65 : 0;
      }
    }

    // Vertical Thunder / Breakthrough pillar decay
    if (this.thunderPillarTimer > 0) {
      this.thunderPillarTimer -= dt;
      this.thunderPillar.rotation.y += dt * 8;
      this.thunderPillarMat.opacity = Math.max(0, this.thunderPillarTimer * 1.4);
      if (this.thunderPillarTimer <= 0) {
        this.thunderPillar.visible = false;
      }
    }

    // Decaying camera trauma
    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - dt * 1.65);
    }
  }

  private updateGameplayCamera(dt: number): void {
    // Target anchor at Hero's upper torso
    _v1.set(this.px, this.py + 1.75, this.pz);

    // Desired spherical offset behind camera yaw
    const cosPitch = Math.cos(this.camPitch);
    const desiredX = _v1.x + Math.sin(this.camYaw) * cosPitch * this.camDistance;
    const desiredY = _v1.y + Math.sin(this.camPitch) * this.camDistance + 0.8;
    const desiredZ = _v1.z + Math.cos(this.camYaw) * cosPitch * this.camDistance;
    _v2.set(desiredX, desiredY, desiredZ);

    // Wall / pillar pull-in raycast against architectural occluders
    _v3.copy(_v2).sub(_v1);
    const fullDist = _v3.length();
    if (fullDist > 0.1) {
      _v3.divideScalar(fullDist);
      _raycaster.set(_v1, _v3);
      _raycaster.far = fullDist;
      const hits = _raycaster.intersectObjects(this.world.cameraOccluders, true);
      if (hits.length > 0 && hits[0].distance < fullDist) {
        const pulled = Math.max(2.6, hits[0].distance - 0.65);
        _v2.copy(_v1).addScaledVector(_v3, pulled);
      }
    }

    // Keep camera smoothly above terrain surface
    const camGround = groundHeightAt(_v2.x, _v2.z) + 1.05;
    if (_v2.y < camGround) _v2.y = camGround;

    // Frame-rate independent exponential damping
    const dampAlpha = 1 - Math.exp(-10.5 * dt);
    this.camCurrentPos.lerp(_v2, dampAlpha);

    // Look slightly ahead of player toward horizon vista
    _v2.set(
      this.px - Math.sin(this.camYaw) * 2.4,
      this.py + 1.85,
      this.pz - Math.cos(this.camYaw) * 2.4,
    );
    this.camCurrentLook.lerp(_v2, 1 - Math.exp(-12 * dt));

    // Trauma * trauma decaying camera shake
    const shake = this.trauma * this.trauma;
    const sx = shake > 0.001 ? (Math.random() * 2 - 1) * shake * 0.45 : 0;
    const sy = shake > 0.001 ? (Math.random() * 2 - 1) * shake * 0.35 : 0;

    this.camera.position.set(
      this.camCurrentPos.x + sx,
      this.camCurrentPos.y + sy,
      this.camCurrentPos.z,
    );
    this.camera.lookAt(this.camCurrentLook);
  }

  private finalizeRun(outcome: 'victory' | 'defeat'): void {
    const boss = this.enemies.find((e) => e.archetype === 'blood_boss');
    const result = buildEndRunSnapshot({
      outcome,
      score: this.score,
      clearTimeSec: this.elapsedSec,
      realm: this.realm,
      sealsCleansed: this.getCleansedSealCount(),
      totalSeals: this.seals.length,
      enemiesDefeated: this.enemiesDefeated,
      bossHp: boss ? boss.hp : 0,
      bossMaxHp: boss ? boss.maxHp : ENEMY_STATS.blood_boss.maxHp,
      damageTaken: this.damageTaken,
      savedRecord: this.savedRecord,
    });

    this.savedRecord = result.updatedRecord;
    this.endSnapshot = result.snapshot;
    this.phase = outcome;
    this.heldKeys.clear();
    this.justPressed.clear();
    document.exitPointerLock?.();
    this.syncBodyState(outcome);

    if (outcome === 'victory') this.audio.playVictoryFanfare();
    else this.audio.playDefeatSting();

    this.emitHudSnapshot();
  }

  private emitHudSnapshot(): void {
    const boss = this.enemies.find((e) => e.archetype === 'blood_boss');
    const bossEngaged = Boolean(
      boss && boss.alive && Math.hypot(this.px - boss.x, this.pz - boss.z) < 30,
    );
    const sealsCleansed = this.getCleansedSealCount();

    const blips: MinimapBlip[] = [
      { x: ELDER_POS.x, z: ELDER_POS.z, kind: 'elder' },
    ];
    for (const s of this.seals) {
      blips.push({ x: s.x, z: s.z, kind: s.cleansed ? 'seal_done' : 'seal' });
    }
    for (const l of this.lotuses) {
      if (!l.collected) blips.push({ x: l.x, z: l.z, kind: 'lotus' });
    }
    for (const e of this.enemies) {
      if (!e.alive || e.state === 'ko') continue;
      blips.push({
        x: e.x,
        z: e.z,
        kind: e.archetype === 'blood_boss' ? 'boss' : 'enemy',
      });
    }

    const snapshot: HudSnapshot = {
      phase: this.phase,
      hp: Math.round(this.hp),
      maxHp: Math.round(this.maxHp),
      ghostHp: Math.round(this.ghostHp),
      qi: Math.round(this.qi),
      maxQi: Math.round(this.maxQi),
      exp: Math.round(this.exp),
      nextRealmExp: getNextRealmExp(this.realm.index),
      realm: this.realm,
      score: Math.round(this.score),
      comboCount: this.comboCount,
      elapsedSec: Math.round(this.elapsedSec),
      sealsCleansed,
      totalSeals: this.seals.length,
      lotusesCollected: this.lotuses.filter((l) => l.collected).length,
      totalLotuses: this.lotuses.length,
      enemiesDefeated: this.enemiesDefeated,
      bossName: ENEMY_STATS.blood_boss.name,
      bossHp: boss ? Math.round(boss.hp) : 0,
      bossMaxHp: boss ? boss.maxHp : ENEMY_STATS.blood_boss.maxHp,
      bossEngaged,
      bossWeakened: sealsCleansed >= this.seals.length,
      skillCooldowns: { ...this.skillCooldowns },
      skillMaxCooldowns: {
        sword: SKILL_MAP.sword.cooldown,
        myriad: SKILL_MAP.myriad.cooldown,
        thunder: SKILL_MAP.thunder.cooldown,
        bagua: SKILL_MAP.bagua.cooldown,
        dash: SKILL_MAP.dash.cooldown,
      },
      isGliding: this.isGliding,
      shieldActive: this.shieldTimer > 0,
      interactPrompt: this.interactPrompt,
      regionName: getRegionNameAt(this.px, this.pz),
      bannerTitle: this.bannerTitle,
      bannerSubtitle: this.bannerSubtitle,
      playerX: this.px,
      playerZ: this.pz,
      playerYaw: this.camYaw,
      minimapBlips: blips,
      muted: this.audio.isMuted(),
      endSnapshot: this.endSnapshot,
      savedRecord: this.savedRecord,
    };

    this.onHudUpdate(snapshot);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();

    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.handlePointerDown);
    el.removeEventListener('contextmenu', this.handleContextMenu);

    for (const e of this.enemies) e.rig.dispose();
    this.hero.dispose();
    this.world.dispose();
    this.textures.dispose();
    this.audio.dispose();
    for (const d of this.disposables) d.dispose();

    this.renderer.dispose();
    if (el.parentElement === this.container) {
      this.container.removeChild(el);
    }
  }
}
