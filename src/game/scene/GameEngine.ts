import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GODS, type GodId, type SkillSlot } from '../gods';
import {
  PLAYER_RADIUS,
  getSafePlayerSpawn,
  resolveArenaMovement,
  type SimEnemy,
  type SimPlayer,
  type SimProjectile,
} from '../combatMath';
import type { HitFeedback, VfxBroadcast, WorldSnapshot } from '../protocol';
import { soundEngine } from '../audio';
import { loadArenaTextures, type ProceduralTextures } from './textures';
import { buildOlympusArena, type ArenaWorldHandle } from './arenaWorld';
import {
  animateEnemyRig,
  animateGodRig,
  createEnemyRig,
  createGodRig,
  type ArticulatedEnemyRig,
  type ArticulatedGodRig,
} from './godModels';
import { VfxSystem } from './vfxSystem';

export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export interface ProjectedLabel {
  id: string;
  name: string;
  x: number; // viewport px
  y: number; // viewport px
  hpRatio: number;
  isBoss: boolean;
  isPlayer: boolean;
  accentColor: string;
  level?: number;
}

export interface FloatingDamageNumber {
  id: number;
  x: number;
  y: number;
  amount: number;
  isCrit: boolean;
  isHeal: boolean;
  age: number;
  worldX: number;
  worldY: number;
  worldZ: number;
}

export interface HudFrameState {
  phase: GamePhase;
  localPlayer: SimPlayer | null;
  players: SimPlayer[];
  enemies: SimEnemy[];
  boss: SimEnemy | null;
  wave: number;
  pvpEnabled: boolean;
  bossNextIn: number;
  projectedLabels: ProjectedLabel[];
  floatingDamages: Array<{
    id: number;
    x: number;
    y: number;
    amount: number;
    isCrit: boolean;
    isHeal: boolean;
    opacity: number;
  }>;
  connected: boolean;
}

export interface GameEngineCallbacks {
  onHudUpdate: (hud: HudFrameState) => void;
  onMoveInput: (x: number, z: number, vx: number, vz: number, yaw: number) => void;
  onSkillInput: (slot: SkillSlot, yaw: number, targetX: number, targetZ: number) => void;
  onDashInput: (yaw: number) => void;
  onPhaseRequest: (phase: GamePhase) => void;
}

const _projVec = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _mouseNdc = new THREE.Vector2();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _groundHit = new THREE.Vector3();
const _camGoal = new THREE.Vector3();
const _lookGoal = new THREE.Vector3();
const _lookCurrent = new THREE.Vector3();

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

export class GameEngine {
  private container: HTMLElement;
  private callbacks: GameEngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextures;
  private arena: ArenaWorldHandle;
  private vfx: VfxSystem;
  private envRT: THREE.WebGLRenderTarget;

  // Title Screen live hero showcase rig
  private showcaseRig: ArticulatedGodRig;
  private showcaseGodId: GodId = 'poseidon';
  private showcaseLight: THREE.PointLight;

  // Live Multiplayer Entity Maps
  private playerRigs = new Map<string, ArticulatedGodRig>();
  private enemyRigs = new Map<string, ArticulatedEnemyRig>();
  private projectileMeshes = new Map<string, THREE.Mesh>();
  private projectileGeo: THREE.SphereGeometry;

  // Game & Network State
  private phase: GamePhase = 'title';
  private localPlayerId: string | null = null;
  private connected = false;
  private snapshot: WorldSnapshot = {
    serverTime: Date.now(),
    wave: 1,
    pvpEnabled: false,
    bossNextIn: 24,
    players: [],
    enemies: [],
    projectiles: [],
  };

  // Client-side responsive prediction for local hero
  private localX = 0;
  private localZ = 22;
  private localYaw = Math.PI;
  private localSpeed = 0;
  private localInitialized = false;
  private localActionAnim: SimPlayer['actionAnim'] = 'idle';
  private localActionTimer = 0;
  private localComboStep = 0;

  // Camera & Juice (Heroic God-of-War low-angle action framing!)
  private cameraYaw = 0;
  private cameraPitch = 0.34;
  private cameraDist = 14.2;
  private isRightDragging = false;
  private lastDragX = 0;
  private lastDragY = 0;
  private trauma = 0;
  private hitstopTimer = 0;
  private fovCurrent = 46;

  // Input State
  private keys = new Set<string>();
  private pointerClientX = 720;
  private pointerClientY = 450;
  private aimWorldX = 0;
  private aimWorldZ = 0;
  private floatingDamages: FloatingDamageNumber[] = [];
  private nextDamageId = 1;

  // Loop & Timers
  private frameId = 0;
  private disposed = false;
  private lastFrameMs = performance.now();
  private elapsedTime = 0;
  private lastHudEmitMs = 0;
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, callbacks: GameEngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = Math.max(320, container.clientWidth || window.innerWidth);
    const height = Math.max(240, container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x141b2a);
    this.scene.fog = new THREE.FogExp2(0x1f2536, 0.0046);

    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.3, 460);
    this.camera.position.set(3.2, 2.35, 6.2);
    _lookCurrent.set(0.65, 1.55, 0);
    this.camera.lookAt(_lookCurrent);

    // Mandatory Studio PBR Environment Map on EVERY device (for forged bronze/gold reflections)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    // Cinematic God-of-War Golden-Hour Key + Cool Storm Fill + Dramatic Hero Rim Rig
    const sunLight = new THREE.DirectionalLight(0xffcb82, 2.25);
    sunLight.position.set(-28, 30, -34);
    if (!this.isSoftwareGl) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(1024, 1024);
      const d = 48;
      sunLight.shadow.camera.left = -d;
      sunLight.shadow.camera.right = d;
      sunLight.shadow.camera.top = d;
      sunLight.shadow.camera.bottom = -d;
      sunLight.shadow.camera.near = 5;
      sunLight.shadow.camera.far = 140;
      sunLight.shadow.bias = -0.0005;
      sunLight.shadow.normalBias = 0.025;
    }
    this.scene.add(sunLight);

    const hemiLight = new THREE.HemisphereLight(0x698ec9, 0x261d19, 0.85);
    this.scene.add(hemiLight);

    const rimLight = new THREE.DirectionalLight(0x7cc0ff, 1.35);
    rimLight.position.set(24, 16, 26);
    this.scene.add(rimLight);

    // Warm golden front-bounce key for sculpted character faces & breastplate relief
    const heroKey = new THREE.DirectionalLight(0xffdcb0, 0.65);
    heroKey.position.set(10, 9, 18);
    this.scene.add(heroKey);

    // Hero Elemental Accent PointLight
    this.showcaseLight = new THREE.PointLight(GODS.poseidon.glowHex, 5.2, 18, 1.5);
    this.showcaseLight.position.set(1.6, 2.8, 1.8);
    this.scene.add(this.showcaseLight);

    // Load textures, build Olympus Arena & VFX engine
    this.textures = loadArenaTextures(this.renderer);
    this.arena = buildOlympusArena(this.scene, this.textures);
    this.vfx = new VfxSystem(this.scene);

    this.projectileGeo = new THREE.SphereGeometry(0.54, 14, 14);

    // Create live Title Screen God Hero Showcase standing on the central Sanctum Seal
    this.showcaseRig = createGodRig(this.showcaseGodId, this.textures);
    this.showcaseRig.root.position.set(1.75, 0, 0);
    this.showcaseRig.root.rotation.y = -0.32;
    this.scene.add(this.showcaseRig.root);

    // GPU Post-Processing Bloom (skipped on software WebGL for smooth pacing)
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.52,
        0.45,
        0.78
      );
      this.composer.addPass(this.bloomPass);
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.lastFrameMs = performance.now();
    this.tick();
  }

  public setPhase(nextPhase: GamePhase): void {
    this.phase = nextPhase;
    this.showcaseRig.root.visible = nextPhase === 'title';

    if (nextPhase === 'playing') {
      this.keys.clear();
      this.isRightDragging = false;
      const me = this.getLocalPlayer();
      if (me) {
        this.localX = me.x;
        this.localZ = me.z;
        this.localYaw = me.yaw;
        this.localInitialized = true;
      } else if (!this.localInitialized) {
        const spawn = getSafePlayerSpawn(0);
        this.localX = spawn.x;
        this.localZ = spawn.z;
        this.localYaw = spawn.yaw;
      }
      this.cameraYaw = Math.atan2(this.localX, this.localZ);
    }
    this.emitHudSnapshot(true);
  }

  public setShowcaseGod(godId: GodId): void {
    if (this.showcaseGodId === godId) return;
    this.showcaseGodId = godId;
    this.scene.remove(this.showcaseRig.root);
    this.showcaseRig = createGodRig(godId, this.textures);
    this.showcaseRig.root.position.set(1.75, 0, 0);
    this.showcaseRig.root.rotation.y = -0.32;
    this.showcaseRig.root.visible = this.phase === 'title';
    this.scene.add(this.showcaseRig.root);
    this.showcaseLight.color.setHex(GODS[godId].glowHex);
    this.vfx.spawnShowcaseBurst(1.75, 0, godId);
  }

  public setConnected(connected: boolean): void {
    this.connected = connected;
    this.emitHudSnapshot(true);
  }

  public setLocalPlayerId(id: string): void {
    this.localPlayerId = id;
    const me = this.getLocalPlayer();
    if (me) {
      this.localX = me.x;
      this.localZ = me.z;
      this.localYaw = me.yaw;
      this.localInitialized = true;
      this.cameraYaw = Math.atan2(this.localX, this.localZ);
    }
  }

  public applySnapshot(snapshot: WorldSnapshot): void {
    this.snapshot = snapshot;
    const me = this.getLocalPlayer();
    if (me) {
      if (!this.localInitialized) {
        this.localX = me.x;
        this.localZ = me.z;
        this.localYaw = me.yaw;
        this.localInitialized = true;
      } else {
        // Gentle authoritative reconciliation (snaps on dash/teleport/respawn)
        const drift = Math.hypot(me.x - this.localX, me.z - this.localZ);
        if (drift > 6.5 || !me.alive) {
          this.localX = me.x;
          this.localZ = me.z;
        } else if (drift > 0.35) {
          this.localX += (me.x - this.localX) * 0.22;
          this.localZ += (me.z - this.localZ) * 0.22;
        }
      }

      if (!me.alive && this.phase === 'playing') {
        soundEngine.playDefeat();
        this.callbacks.onPhaseRequest('gameover');
      }
    }
    this.syncEntityMeshes();
  }

  public handleVfxEvent(ev: VfxBroadcast): void {
    this.vfx.spawnFromEvent(ev);
    const isLocal = ev.ownerId === this.localPlayerId;

    if (ev.kind === 'enemy_windup') {
      soundEngine.playTelegraph();
      return;
    }
    if (ev.kind === 'level_up') {
      if (isLocal) {
        soundEngine.playLevelUp();
        this.trauma = Math.min(1, this.trauma + 0.35);
      }
      return;
    }
    if (ev.kind === 'dash') {
      if (isLocal) soundEngine.playDash();
      return;
    }
    if (ev.kind === 'enemy_slam') {
      if (ev.archetype === 'colossus') {
        this.trauma = Math.min(1, this.trauma + 0.52);
        soundEngine.playSkill('ares', 'e');
      } else {
        soundEngine.playHit(false);
      }
      return;
    }
    if (ev.godId && (ev.kind === 'primary' || ev.kind === 'q' || ev.kind === 'e' || ev.kind === 'r')) {
      if (isLocal) {
        soundEngine.playSkill(ev.godId, ev.kind);
        this.localActionAnim = ev.kind;
        this.localActionTimer = GODS[ev.godId].skills[ev.kind].duration;
        if (ev.comboStep !== undefined) this.localComboStep = ev.comboStep;
        if (ev.kind === 'r') {
          this.trauma = Math.min(1, this.trauma + 0.65);
          this.hitstopTimer = 0.055;
        } else if (ev.kind === 'q' || ev.kind === 'e') {
          this.trauma = Math.min(1, this.trauma + 0.32);
        }
      }
    }
  }

  public handleHitFeedback(hit: HitFeedback): void {
    const colorHex = hit.isHeal ? 0x40c057 : hit.godId ? GODS[hit.godId].glowHex : 0xff5a36;
    this.vfx.emitBurst(hit.x, 1.5, hit.z, colorHex, hit.isCrit ? 18 : 8, 7, 5, 0.18, 11);

    if (hit.attackerId === this.localPlayerId && !hit.isHeal) {
      soundEngine.playHit(hit.isCrit);
      if (hit.isCrit) {
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.042);
        this.trauma = Math.min(1, this.trauma + 0.28);
      }
    } else if (hit.targetId === this.localPlayerId && !hit.isHeal) {
      soundEngine.playHit(true);
      this.trauma = Math.min(1, this.trauma + 0.38);
    }

    this.floatingDamages.push({
      id: this.nextDamageId++,
      x: 0,
      y: 0,
      amount: hit.damage,
      isCrit: hit.isCrit,
      isHeal: Boolean(hit.isHeal),
      age: 0,
      worldX: hit.x + (Math.random() - 0.5) * 0.8,
      worldY: 2.6,
      worldZ: hit.z + (Math.random() - 0.5) * 0.8,
    });
    if (this.floatingDamages.length > 26) {
      this.floatingDamages.shift();
    }
  }

  public triggerSkillFromUi(slot: SkillSlot): void {
    if (this.phase !== 'playing') return;
    this.castSkill(slot);
  }

  public triggerDashFromUi(): void {
    if (this.phase !== 'playing') return;
    this.callbacks.onDashInput(this.localYaw);
  }

  private getLocalPlayer(): SimPlayer | null {
    if (!this.localPlayerId) return null;
    return this.snapshot.players.find((p) => p.id === this.localPlayerId) ?? null;
  }

  private syncEntityMeshes(): void {
    // Sync Players
    const activePlayerIds = new Set<string>();
    for (const p of this.snapshot.players) {
      activePlayerIds.add(p.id);
      let rig = this.playerRigs.get(p.id);
      if (!rig || rig.godId !== p.godId) {
        if (rig) this.scene.remove(rig.root);
        rig = createGodRig(p.godId, this.textures);
        rig.root.position.set(p.x, 0, p.z);
        rig.root.rotation.y = p.yaw;
        this.scene.add(rig.root);
        this.playerRigs.set(p.id, rig);
      }
    }
    for (const [id, rig] of this.playerRigs.entries()) {
      if (!activePlayerIds.has(id)) {
        this.scene.remove(rig.root);
        this.playerRigs.delete(id);
      }
    }

    // Sync Enemies
    const activeEnemyIds = new Set<string>();
    for (const e of this.snapshot.enemies) {
      activeEnemyIds.add(e.id);
      if (!this.enemyRigs.has(e.id)) {
        const rig = createEnemyRig(e.archetype, this.textures);
        rig.root.position.set(e.x, 0, e.z);
        rig.root.rotation.y = e.yaw;
        this.scene.add(rig.root);
        this.enemyRigs.set(e.id, rig);
      }
    }
    for (const [id, rig] of this.enemyRigs.entries()) {
      if (!activeEnemyIds.has(id)) {
        this.scene.remove(rig.root);
        this.enemyRigs.delete(id);
      }
    }

    // Sync Projectiles
    const activeProjIds = new Set<string>();
    for (const proj of this.snapshot.projectiles) {
      activeProjIds.add(proj.id);
      let mesh = this.projectileMeshes.get(proj.id);
      if (!mesh) {
        const mat = new THREE.MeshBasicMaterial({
          color: proj.colorHex,
        });
        mesh = new THREE.Mesh(this.projectileGeo, mat);
        mesh.position.set(proj.x, 1.7, proj.z);
        this.scene.add(mesh);
        this.projectileMeshes.set(proj.id, mesh);
      }
    }
    for (const [id, mesh] of this.projectileMeshes.entries()) {
      if (!activeProjIds.has(id)) {
        this.scene.remove(mesh);
        (mesh.material as THREE.Material).dispose();
        this.projectileMeshes.delete(id);
      }
    }
  }

  private updateAimPoint(): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    _mouseNdc.x = ((this.pointerClientX - rect.left) / rect.width) * 2 - 1;
    _mouseNdc.y = -((this.pointerClientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_mouseNdc, this.camera);
    if (_raycaster.ray.intersectPlane(_groundPlane, _groundHit)) {
      this.aimWorldX = _groundHit.x;
      this.aimWorldZ = _groundHit.z;
    }
  }

  private castSkill(slot: SkillSlot): void {
    const me = this.getLocalPlayer();
    if (!me || !me.alive) return;
    this.updateAimPoint();
    const dx = this.aimWorldX - this.localX;
    const dz = this.aimWorldZ - this.localZ;
    const aimYaw = Math.hypot(dx, dz) > 0.4 ? Math.atan2(dx, dz) : this.localYaw;
    this.localYaw = aimYaw;
    this.callbacks.onSkillInput(slot, aimYaw, this.aimWorldX, this.aimWorldZ);
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('contextmenu', this.onContextMenu);
    canvas.addEventListener('wheel', this.onWheel, { passive: true });
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
      return;
    }
    const code = e.code;

    if (this.phase === 'playing') {
      if (!e.repeat) {
        if (code === 'KeyQ') this.castSkill('q');
        else if (code === 'KeyE') this.castSkill('e');
        else if (code === 'KeyR') this.castSkill('r');
        else if (code === 'KeyJ') this.castSkill('primary');
        else if (code === 'Space') {
          e.preventDefault();
          this.callbacks.onDashInput(this.localYaw);
        }
      }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }
    }

    this.keys.add(code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onBlur = (): void => {
    this.keys.clear();
    this.isRightDragging = false;
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.keys.clear();
      this.isRightDragging = false;
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    this.pointerClientX = e.clientX;
    this.pointerClientY = e.clientY;
    if (this.isRightDragging && this.phase === 'playing') {
      const dx = e.clientX - this.lastDragX;
      const dy = e.clientY - this.lastDragY;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      this.cameraYaw -= dx * 0.006;
      this.cameraPitch = Math.max(0.28, Math.min(1.02, this.cameraPitch + dy * 0.0045));
    }
  };

  private onPointerDown = (e: PointerEvent): void => {
    this.pointerClientX = e.clientX;
    this.pointerClientY = e.clientY;
    if (this.phase !== 'playing') return;
    if (e.button === 2) {
      this.isRightDragging = true;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
    } else if (e.button === 0) {
      this.castSkill('primary');
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (e.button === 2) this.isRightDragging = false;
  };

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.phase !== 'playing') return;
    this.cameraDist = Math.max(11.5, Math.min(25.5, this.cameraDist + e.deltaY * 0.01));
  };

  private handleResize(): void {
    const width = Math.max(320, this.container.clientWidth || window.innerWidth);
    const height = Math.max(240, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.composer) this.composer.setSize(width, height);
    if (this.bloomPass) this.bloomPass.resolution.set(width, height);
  }

  private stepSimulation(rawDt: number): void {
    const dt = Math.min(rawDt, 0.05);
    this.elapsedTime += dt;

    // Sim-level hitstop freezes world physics briefly while camera shake & render keep ticking
    let simDt = dt;
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      simDt = dt * 0.14;
    }

    this.arena.update(this.elapsedTime, simDt);
    this.vfx.update(dt);

    // Decay trauma
    this.trauma = Math.max(0, this.trauma - dt * 1.65);

    if (this.phase === 'title') {
      // Dramatic God-of-War low-angle heroic portrait framing the sculpted god + fluted Parthenon & god-rays
      const orbitA = Math.sin(this.elapsedTime * 0.24) * 0.32;
      _camGoal.set(
        1.75 + Math.sin(orbitA) * 6.2,
        2.1 + Math.sin(this.elapsedTime * 0.45) * 0.1,
        7.35 * Math.cos(orbitA)
      );
      _lookGoal.set(0.45, 1.62, 0);
      this.camera.position.lerp(_camGoal, 1 - Math.exp(-6 * dt));
      _lookCurrent.lerp(_lookGoal, 1 - Math.exp(-6 * dt));
      this.camera.lookAt(_lookCurrent);

      this.fovCurrent = THREE.MathUtils.damp(this.fovCurrent, 44, 6, dt);
      if (Math.abs(this.camera.fov - this.fovCurrent) > 0.05) {
        this.camera.fov = this.fovCurrent;
        this.camera.updateProjectionMatrix();
      }

      this.showcaseRig.root.rotation.y = -0.32 + Math.sin(this.elapsedTime * 0.4) * 0.22;
      animateGodRig(this.showcaseRig, simDt, 0, 'idle', 0, 0, true);
      this.showcaseLight.position.set(1.75 + Math.cos(this.elapsedTime) * 1.2, 2.8, 2.0);
      return;
    }

    // Update Local Player Movement (only in 'playing')
    const me = this.getLocalPlayer();
    if (this.phase === 'playing' && me && me.alive) {
      let ix = 0;
      let iz = 0;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iz -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iz += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;

      const moveSpeed = GODS[me.godId].stats.moveSpeed;
      let vx = 0;
      let vz = 0;
      if (ix !== 0 || iz !== 0) {
        const len = Math.hypot(ix, iz);
        const nx = ix / len;
        const nz = iz / len;
        // Camera-relative planar movement
        const sinY = Math.sin(this.cameraYaw);
        const cosY = Math.cos(this.cameraYaw);
        const worldX = nx * cosY + nz * sinY;
        const worldZ = -nx * sinY + nz * cosY;
        vx = worldX * moveSpeed;
        vz = worldZ * moveSpeed;

        const next = resolveArenaMovement(
          this.localX + vx * simDt,
          this.localZ + vz * simDt,
          PLAYER_RADIUS
        );
        this.localX = next.x;
        this.localZ = next.z;
        if (this.localActionTimer <= 0) {
          this.localYaw = Math.atan2(vx, vz);
        }
      }
      this.localSpeed = Math.hypot(vx, vz);
      this.callbacks.onMoveInput(this.localX, this.localZ, vx, vz, this.localYaw);
    } else {
      this.localSpeed = 0;
    }

    if (this.localActionTimer > 0) {
      this.localActionTimer = Math.max(0, this.localActionTimer - dt);
      if (this.localActionTimer <= 0) this.localActionAnim = 'idle';
    }

    // Animate & interpolate all player rigs
    for (const p of this.snapshot.players) {
      const rig = this.playerRigs.get(p.id);
      if (!rig) continue;
      const isMe = p.id === this.localPlayerId;
      const tx = isMe ? this.localX : p.x;
      const tz = isMe ? this.localZ : p.z;
      const tyaw = isMe ? this.localYaw : p.yaw;

      const dampFactor = 1 - Math.exp(-(isMe ? 24 : 14) * dt);
      rig.root.position.x += (tx - rig.root.position.x) * dampFactor;
      rig.root.position.z += (tz - rig.root.position.z) * dampFactor;

      // Shortest-angle yaw interpolation
      let dyaw = tyaw - rig.root.rotation.y;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      rig.root.rotation.y += dyaw * Math.min(1, dt * 16);

      const spd = isMe ? this.localSpeed : Math.hypot(p.vx, p.vz);
      const anim = !p.alive ? 'dead' : isMe && this.localActionTimer > 0 ? this.localActionAnim : p.actionAnim;
      const animT = isMe && this.localActionTimer > 0 ? this.localActionTimer : p.actionTimer;
      const cStep = isMe ? this.localComboStep : p.comboStep;
      animateGodRig(rig, simDt, spd, anim, animT, cStep, false);

      if (isMe) {
        this.showcaseLight.color.setHex(GODS[p.godId].glowHex);
        this.showcaseLight.position.set(rig.root.position.x, 3.6, rig.root.position.z);
      }
    }

    // Animate & interpolate all enemies
    for (const e of this.snapshot.enemies) {
      const rig = this.enemyRigs.get(e.id);
      if (!rig) continue;
      const f = 1 - Math.exp(-12 * dt);
      rig.root.position.x += (e.x - rig.root.position.x) * f;
      rig.root.position.z += (e.z - rig.root.position.z) * f;
      let dyaw = e.yaw - rig.root.rotation.y;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      rig.root.rotation.y += dyaw * Math.min(1, dt * 12);
      animateEnemyRig(rig, simDt, Math.hypot(e.vx, e.vz), e.aiState, e.hitFlashTimer, e.koTimer);
    }

    // Interpolate projectiles
    for (const proj of this.snapshot.projectiles) {
      const mesh = this.projectileMeshes.get(proj.id);
      if (!mesh) continue;
      mesh.position.x += (proj.x - mesh.position.x) * Math.min(1, dt * 18);
      mesh.position.z += (proj.z - mesh.position.z) * Math.min(1, dt * 18);
    }

    // Heroic Third-Person God-of-War Follow Camera (epic horizon + towering Titan readability!)
    const camHoriz = Math.cos(this.cameraPitch) * this.cameraDist;
    const camHeight = Math.sin(this.cameraPitch) * this.cameraDist + 1.85;
    _camGoal.set(
      this.localX + Math.sin(this.cameraYaw) * camHoriz,
      camHeight,
      this.localZ + Math.cos(this.cameraYaw) * camHoriz
    );
    // Look slightly ahead & upward over the hero's shoulders to frame temple, sky & giant boss
    _lookGoal.set(
      this.localX - Math.sin(this.cameraYaw) * 2.4,
      2.35,
      this.localZ - Math.cos(this.cameraYaw) * 2.4
    );

    const camLerp = 1 - Math.exp(-9.5 * dt);
    this.camera.position.lerp(_camGoal, camLerp);
    _lookCurrent.lerp(_lookGoal, camLerp);

    // Trauma squared screen shake
    const shake = this.trauma * this.trauma * 0.65;
    if (shake > 0.002) {
      this.camera.position.x += (Math.random() - 0.5) * shake;
      this.camera.position.y += (Math.random() - 0.5) * shake * 0.8;
    }
    this.camera.lookAt(_lookCurrent);

    const targetFov = this.localActionAnim === 'r' ? 56 : this.localSpeed > 6 ? 51.5 : 49;
    this.fovCurrent = THREE.MathUtils.damp(this.fovCurrent, targetFov, 7, dt);
    if (Math.abs(this.camera.fov - this.fovCurrent) > 0.05) {
      this.camera.fov = this.fovCurrent;
      this.camera.updateProjectionMatrix();
    }

    // Advance floating damage numbers
    for (let i = this.floatingDamages.length - 1; i >= 0; i--) {
      const d = this.floatingDamages[i];
      d.age += dt;
      d.worldY += dt * 2.1;
      if (d.age > 0.95) this.floatingDamages.splice(i, 1);
    }
  }

  private emitHudSnapshot(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastHudEmitMs < 85) return; // <= 12Hz HUD updates
    this.lastHudEmitMs = now;

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const projectedLabels: ProjectedLabel[] = [];

    if (this.phase === 'playing') {
      // Project overhead bars for remote players & enemies (guarded with v.z >= -1 && v.z <= 1)
      for (const p of this.snapshot.players) {
        if (p.id === this.localPlayerId || !p.alive) continue;
        const rig = this.playerRigs.get(p.id);
        const wx = rig ? rig.root.position.x : p.x;
        const wz = rig ? rig.root.position.z : p.z;
        _projVec.set(wx, 3.25, wz).project(this.camera);
        if (_projVec.z >= -1 && _projVec.z <= 1) {
          projectedLabels.push({
            id: p.id,
            name: p.name,
            x: (_projVec.x * 0.5 + 0.5) * width,
            y: (-_projVec.y * 0.5 + 0.5) * height,
            hpRatio: Math.max(0, Math.min(1, p.hp / Math.max(1, p.maxHp))),
            isBoss: false,
            isPlayer: true,
            accentColor: GODS[p.godId].primaryColor,
            level: p.level,
          });
        }
      }

      for (const e of this.snapshot.enemies) {
        if (e.koTimer > 0 || e.hp <= 0) continue;
        const rig = this.enemyRigs.get(e.id);
        const wx = rig ? rig.root.position.x : e.x;
        const wz = rig ? rig.root.position.z : e.z;
        const yOff = e.archetype === 'colossus' ? 7.2 : e.archetype === 'harpy' ? 3.8 : 3.3;
        _projVec.set(wx, yOff, wz).project(this.camera);
        if (_projVec.z >= -1 && _projVec.z <= 1) {
          projectedLabels.push({
            id: e.id,
            name: e.name,
            x: (_projVec.x * 0.5 + 0.5) * width,
            y: (-_projVec.y * 0.5 + 0.5) * height,
            hpRatio: Math.max(0, Math.min(1, e.hp / Math.max(1, e.maxHp))),
            isBoss: e.archetype === 'colossus',
            isPlayer: false,
            accentColor: e.archetype === 'colossus' ? '#ff5a1f' : '#e03131',
          });
        }
      }
    }

    const projectedDamages: HudFrameState['floatingDamages'] = [];
    for (const d of this.floatingDamages) {
      _projVec.set(d.worldX, d.worldY, d.worldZ).project(this.camera);
      if (_projVec.z >= -1 && _projVec.z <= 1) {
        projectedDamages.push({
          id: d.id,
          x: (_projVec.x * 0.5 + 0.5) * width,
          y: (-_projVec.y * 0.5 + 0.5) * height,
          amount: d.amount,
          isCrit: d.isCrit,
          isHeal: d.isHeal,
          opacity: Math.max(0, 1 - d.age / 0.95),
        });
      }
    }

    const boss =
      this.snapshot.enemies.find((e) => e.archetype === 'colossus' && e.koTimer <= 0 && e.hp > 0) ??
      null;

    this.callbacks.onHudUpdate({
      phase: this.phase,
      localPlayer: this.getLocalPlayer(),
      players: this.snapshot.players,
      enemies: this.snapshot.enemies,
      boss,
      wave: this.snapshot.wave,
      pvpEnabled: this.snapshot.pvpEnabled,
      bossNextIn: this.snapshot.bossNextIn,
      projectedLabels,
      floatingDamages: projectedDamages,
      connected: this.connected,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastFrameMs) / 1000);
    this.lastFrameMs = now;

    if (this.phase !== 'paused') {
      this.stepSimulation(rawDt);
    }

    if (this.isSoftwareGl || !this.composer) {
      this.renderer.render(this.scene, this.camera);
    } else {
      this.composer.render();
    }

    this.emitHudSnapshot(false);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();

    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointermove', this.onPointerMove);
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointerup', this.onPointerUp);
    canvas.removeEventListener('contextmenu', this.onContextMenu);
    canvas.removeEventListener('wheel', this.onWheel);

    this.arena.dispose();
    this.vfx.dispose();
    this.textures.dispose();
    this.envRT.dispose();
    this.projectileGeo.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
