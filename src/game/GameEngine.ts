import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type {
  AsuraAdaptationState,
  AsuraRole,
  AsuraWaveMember,
  AttackKind,
  AttackTelemetry,
  Boon,
  CombatCallout,
  DifficultyMode,
  ElementType,
  EndlessRunResult,
  EndlessWaveSummary,
  GameMode,
  GamePhase,
  HudSnapshot,
  LevelConfig,
  TrialSummary,
  VahanaType,
} from '../types/game';
import type { SoundEngine } from './audio/SoundEngine';
import { computeAsuraAdaptation, computeTrialGrade } from './data/boons';
import { generateEndlessWave, REALM_LABELS } from './data/codex';
import { DIFFICULTY_SCALING, LEVELS } from './data/levels';
import { buildArena, type ArenaScene } from './models/ArenaFactory';
import { createAsuraRig } from './models/AsuraFactory';
import { animateDevaRig, createDevaRig, type DevaRig } from './models/DevaFactory';
import { animateVahanaRig, createVahanaRig, type VahanaRig } from './models/VahanaFactory';
import { disposeObjectSubtree } from './rendering/Dispose';
import { createContactShadowTexture } from './rendering/ProceduralTextures';
import {
  clampToArena,
  isBlockedByFrontShield,
  isWithinMeleeArc,
} from './systems/Collision';
import { isBossRole, updateEnemyAI, type EnemyEntity } from './systems/EnemyAI';
import { ObjectPool, type FieldZoneSlot } from './systems/ObjectPool';
import { castDevaSpecial } from './systems/SpecialAbilities';
import {
  castMountedFollowup,
  castVahanaAssist,
  castVahanaPower,
  castVahanaStrike,
  VAHANA_POWERS,
  type VahanaDashCommand,
  type VahanaPowerContext,
} from './systems/VahanaPowers';

const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _moveVec = new THREE.Vector3();
const _tmpVec = new THREE.Vector3();

export type PlayerAction =
  | 'light'
  | 'heavy'
  | 'special'
  | 'chariot'
  | 'vahana_strike'
  | 'vahana_power'
  | 'dodge';

export interface TouchControlState {
  moveX: number;
  moveY: number;
  lookDeltaX: number;
  lookDeltaY: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onIntroFinished: () => void;
  onLevelComplete: (telemetry: AttackTelemetry, summary: TrialSummary) => void;
  onEndlessWaveCleared: (summary: EndlessWaveSummary) => void;
  onEndlessDefeated: (result: EndlessRunResult) => void;
  onPlayerDefeated: () => void;
  onPauseRequested: () => void;
  onAsuraSeen: (names: string[]) => void;
  onAsuraDefeated: (name: string) => void;
}

interface MountHandling {
  cruiseSpeed: number;
  surgeSpeed: number;
  turnRate: number;
  trampleRadius: number;
  damageScale: number;
  knockback: number;
}

const MOUNT_HANDLING: Record<VahanaType, MountHandling> = {
  deer_chariot: { cruiseSpeed: 13.8, surgeSpeed: 20.5, turnRate: 5.8, trampleRadius: 2.7, damageScale: 1.0, knockback: 10 },
  golden_tri_chariot: { cruiseSpeed: 13.6, surgeSpeed: 20.2, turnRate: 5.4, trampleRadius: 2.85, damageScale: 1.02, knockback: 10.5 },
  wind_deer: { cruiseSpeed: 15.2, surgeSpeed: 22.8, turnRate: 7.4, trampleRadius: 2.45, damageScale: 0.94, knockback: 9 },
  ram: { cruiseSpeed: 13.5, surgeSpeed: 21.0, turnRate: 6.4, trampleRadius: 2.6, damageScale: 1.08, knockback: 12 },
  makara: { cruiseSpeed: 13.2, surgeSpeed: 19.8, turnRate: 5.2, trampleRadius: 2.9, damageScale: 1.06, knockback: 11.5 },
  buffalo: { cruiseSpeed: 12.6, surgeSpeed: 19.2, turnRate: 4.8, trampleRadius: 3.1, damageScale: 1.18, knockback: 14 },
  vimana: { cruiseSpeed: 14.0, surgeSpeed: 20.8, turnRate: 6.0, trampleRadius: 2.95, damageScale: 1.05, knockback: 10.5 },
  seven_horse_chariot: { cruiseSpeed: 13.8, surgeSpeed: 21.2, turnRate: 4.7, trampleRadius: 3.25, damageScale: 1.15, knockback: 13 },
  peacock: { cruiseSpeed: 15.0, surgeSpeed: 22.5, turnRate: 7.2, trampleRadius: 2.55, damageScale: 1.0, knockback: 10 },
  airavata_and_chariot: { cruiseSpeed: 12.8, surgeSpeed: 19.8, turnRate: 4.4, trampleRadius: 3.45, damageScale: 1.24, knockback: 15.5 },
};

const ROLE_SCORE: Record<AsuraRole, number> = {
  grunt: 100,
  caster: 130,
  shield: 160,
  summoner: 190,
  captain: 260,
  miniboss: 650,
  boss_tarakasura: 1100,
  boss_vritra: 1600,
};

function shortestAngleDiff(target: number, current: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export class GameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private sound: SoundEngine;

  private renderer!: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private isSoftwareGl = false;
  private reducedMotion = false;

  private keyLight!: THREE.DirectionalLight;
  private fillLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;

  private pool!: ObjectPool;
  private arenaScene: ArenaScene | null = null;
  private devaRig: DevaRig | null = null;
  private vahanaRig: VahanaRig | null = null;
  private playerShadowPlane!: THREE.Mesh;
  private contactShadowTex!: THREE.CanvasTexture;

  private enemies: EnemyEntity[] = [];
  private nextEnemyId = 1;
  private scheduledEvents: Array<{ delay: number; fn: () => void }> = [];

  private phase: GamePhase = 'menu';
  private mode: GameMode = 'campaign';
  private levelConfig: LevelConfig = LEVELS[0];
  private arenaRadius = LEVELS[0].arena.radius;
  private currentRealmLevelIndex = 9;
  private currentRealmLabel = REALM_LABELS[LEVELS[0].arena.themeKind];
  private previewLevel = 10;
  private difficulty: DifficultyMode = 'normal';
  private activeBoons: Boon[] = [];
  private adaptation!: AsuraAdaptationState;

  // Endless mode state
  private endlessWave = 1;
  private endlessScore = 0;
  private endlessTotalSlain = 0;

  // Player state
  private playerPos = new THREE.Vector3(0, 0, 12);
  private playerYaw = Math.PI;
  private playerHp = 130;
  private playerMaxHp = 130;
  private wardHp = 0;
  private playerEnergy = 100;
  private playerMaxEnergy = 100;
  private invulnTimer = 0;
  private damageFlash = 0;

  // Steerable Vahana Mount & Companion state
  private mounted = false;
  private mountFuel = 0;
  private mountMaxFuel = 5.0;
  private mountSpeed = 0;
  private mountBankAngle = 0;
  private mountSurging = false;
  private mountDashTimer = 0;
  private mountAttackPitch = 0;
  private mountAttackPitchTimer = 0;
  private mountAttackPitchDuration = 0.25;
  private mountHitCooldowns = new Map<number, number>();
  private mountSparkAccum = 0;
  private companionPos = new THREE.Vector3(2.8, 0, 12);
  private companionYaw = Math.PI;
  private companionBankAngle = 0;
  private companionAssistTimer = 2.4;
  private companionDash = {
    active: false,
    startX: 0,
    startZ: 0,
    targetX: 0,
    targetZ: 0,
    elapsed: 0,
    duration: 0.4,
    rearing: false,
    pitch: 0,
  };
  private hasteTimer = 0;

  // Camera & Juice state
  private camYaw = Math.PI;
  private camPitch = 0.34;
  private camDistance = 8.8;
  private pointerLocked = false;
  private isDraggingLook = false;
  private lastDragX = 0;
  private lastDragY = 0;
  private shakeTrauma = 0;
  private hitstopTimer = 0;
  private slowMoTimer = 0;

  // Pending round-end transition (lets final enemy death dissolve play out)
  private pendingEndKind: 'none' | 'campaign_win' | 'endless_wave' = 'none';
  private pendingEndTimer = 0;

  // Intro cutscene state
  private introTimer = 0;
  private introDuration = 4.5;

  // Combat action & input buffering state
  private attackAnim: {
    kind: 'none' | 'light' | 'heavy' | 'special' | 'dodge';
    timer: number;
    duration: number;
    comboStep: number;
    hitApplied: boolean;
  } = { kind: 'none', timer: 0, duration: 0.3, comboStep: 0, hitApplied: false };
  private comboStep = 0;
  private comboResetTimer = 0;
  private bufferedAction: { action: PlayerAction; timer: number } | null = null;

  private cooldowns = {
    light: 0,
    heavy: 0,
    special: 0,
    chariot: 0,
    vahanaStrike: 0,
    vahanaPower: 0,
    dodge: 0,
  };
  private readonly maxCooldowns = {
    heavy: 1.45,
    special: 5.8,
    chariot: 7.5,
    dodge: 1.05,
  };

  // Telemetry & trial grading metrics
  private telemetry: AttackTelemetry = {
    light: 0,
    heavy: 0,
    special: 0,
    chariot: 0,
  };
  private trialElapsed = 0;
  private trialDamageTaken = 0;
  private trialTotalHits = 0;
  private trialAdaptedHits = 0;
  private totalSlainThisLevel = 0;
  private totalEnemiesInLevel = 0;
  private callouts: CombatCallout[] = [];
  private calloutId = 1;

  // Input state
  private keys: Record<string, boolean> = {};
  public touchState: TouchControlState = {
    moveX: 0,
    moveY: 0,
    lookDeltaX: 0,
    lookDeltaY: 0,
  };

  // Loop & lifecycle
  private clock = new THREE.Clock();
  private simTime = 0;
  private frameId = 0;
  private disposed = false;
  private hudEmitAccum = 0;
  private contextLost = false;

  // Bound event listeners
  private onResizeBound = () => this.handleResize();
  private onKeyDownBound = (e: KeyboardEvent) => this.handleKeyDown(e);
  private onKeyUpBound = (e: KeyboardEvent) => this.handleKeyUp(e);
  private onMouseDownBound = (e: MouseEvent) => this.handleMouseDown(e);
  private onMouseUpBound = () => {
    this.isDraggingLook = false;
  };
  private onMouseMoveBound = (e: MouseEvent) => this.handleMouseMove(e);
  private onContextMenuBound = (e: MouseEvent) => e.preventDefault();
  private onPointerLockChangeBound = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
  };

  constructor(
    container: HTMLElement,
    sound: SoundEngine,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.sound = sound;
    this.callbacks = callbacks;
    this.adaptation = computeAsuraAdaptation(1, this.telemetry);
    if (typeof window !== 'undefined' && window.matchMedia) {
      this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    this.initRendererAndScene();
    this.loadMenuDiorama(10);
    this.bindEvents();
    this.clock.start();
    this.tick();
  }

  private detectSoftwareGl(): boolean {
    try {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }

  private initRendererAndScene(): void {
    this.isSoftwareGl = this.detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    // Studio environment reflection for PBR metals
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.78;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(56, w / h, 0.2, 440);
    this.camera.position.set(0, 6, 18);

    // 3-Point Outdoor/Studio Lighting Rig (identical intensities across GPU/SoftwareGL)
    this.keyLight = new THREE.DirectionalLight('#fffbeb', 1.9);
    this.keyLight.position.set(18, 32, 16);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 95;
    const d = 34;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.03;
    this.keyLight.shadow.radius = 2.5;
    this.scene.add(this.keyLight);

    this.fillLight = new THREE.HemisphereLight('#7dd3fc', '#1e293b', 0.85);
    this.scene.add(this.fillLight);

    this.rimLight = new THREE.DirectionalLight('#fbbf24', 0.75);
    this.rimLight.position.set(-20, 14, -22);
    this.scene.add(this.rimLight);

    // Shared contact shadow grounding texture (flagged shared so disposeObjectSubtree keeps it)
    this.contactShadowTex = createContactShadowTexture();
    this.contactShadowTex.userData = { shared: true };

    this.playerShadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(2.8, 2.8),
      new THREE.MeshBasicMaterial({
        map: this.contactShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.52,
      })
    );
    this.playerShadowPlane.rotation.x = -Math.PI / 2;
    this.playerShadowPlane.position.y = 0.02;
    this.scene.add(this.playerShadowPlane);

    // Zero-GC Object Pool
    this.pool = new ObjectPool(this.scene);

    // Post-processing Bloom on hardware GPU only
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(w, h),
        0.22,
        0.4,
        0.92
      );
      this.composer.addPass(this.bloomPass);
    }

    // WebGL Context Loss Safety
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextLost = true;
      this.emitHud();
    });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
      this.emitHud();
    });

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private loadMenuDiorama(levelNum = 10): void {
    const idx = Math.max(0, Math.min(LEVELS.length - 1, levelNum - 1));
    this.previewLevel = idx + 1;
    this.phase = 'menu';
    this.clearLevelEntities();

    const showcase = LEVELS[idx];
    this.applyArenaTheme(idx);
    this.devaRig = createDevaRig(showcase, []);
    this.devaRig.root.position.set(1.2, 0, 0.4);
    this.scene.add(this.devaRig.root);

    this.vahanaRig = createVahanaRig(
      showcase.vahanaType,
      showcase.accentColor,
      this.renderer.capabilities.getMaxAnisotropy(),
      this.contactShadowTex
    );
    this.vahanaRig.root.position.set(-2.4, 0, -2.1);
    this.vahanaRig.root.rotation.y = 0.55;
    this.scene.add(this.vahanaRig.root);

    this.playerShadowPlane.visible = true;
    this.playerShadowPlane.position.set(1.2, 0.02, 0.4);
    this.camera.fov = 56;
    this.camera.updateProjectionMatrix();
  }

  public previewDiorama(levelNum: number): void {
    if (this.phase !== 'menu') return;
    const clamped = Math.max(1, Math.min(LEVELS.length, levelNum));
    if (clamped === this.previewLevel) return;
    this.loadMenuDiorama(clamped);
  }

  private resetPlayerCombatState(config: LevelConfig, boons: Boon[], fullHeal: boolean): void {
    const hpBonus = boons.reduce((s, b) => s + (b.statMods.maxHpBonus ?? 0), 0);
    const prevMax = this.playerMaxHp;
    this.playerMaxHp = config.baseHp + hpBonus;
    if (fullHeal) {
      this.playerHp = this.playerMaxHp;
    } else {
      const gainedMax = Math.max(0, this.playerMaxHp - prevMax);
      this.playerHp = Math.min(this.playerMaxHp, this.playerHp + gainedMax);
    }

    this.wardHp = 0;
    this.playerMaxEnergy = config.baseEnergy;
    this.playerEnergy = this.playerMaxEnergy;
    this.invulnTimer = 0;
    this.mounted = false;
    this.mountFuel = 0;
    this.mountMaxFuel =
      5.0 + boons.reduce((s, b) => s + (b.statMods.mountDurationBonus ?? 0), 0);
    this.mountSpeed = 0;
    this.mountBankAngle = 0;
    this.mountSurging = false;
    this.mountDashTimer = 0;
    this.mountAttackPitch = 0;
    this.mountAttackPitchTimer = 0;
    this.mountHitCooldowns.clear();
    this.mountSparkAccum = 0;
    this.companionDash.active = false;
    this.companionAssistTimer = 2.4;
    this.companionBankAngle = 0;
    this.hasteTimer = 0;
    this.shakeTrauma = 0;
    this.hitstopTimer = 0;
    this.slowMoTimer = 0;
    this.pendingEndKind = 'none';
    this.pendingEndTimer = 0;
    this.comboStep = 0;
    this.comboResetTimer = 0;
    this.bufferedAction = null;
    this.cooldowns = {
      light: 0,
      heavy: 0,
      special: 0,
      chariot: 0,
      vahanaStrike: 0,
      vahanaPower: 0,
      dodge: 0,
    };
    this.attackAnim = { kind: 'none', timer: 0, duration: 0.3, comboStep: 0, hitApplied: false };
    this.trialElapsed = 0;
    this.trialDamageTaken = 0;
    this.trialTotalHits = 0;
    this.trialAdaptedHits = 0;
    this.totalSlainThisLevel = 0;
    this.callouts = [];
    this.scheduledEvents = [];
  }

  public startLevel(
    levelNumber: number,
    difficulty: DifficultyMode,
    boons: Boon[],
    telemetry: AttackTelemetry
  ): void {
    const idx = Math.max(0, Math.min(LEVELS.length - 1, levelNumber - 1));
    const config = LEVELS[idx];
    this.mode = 'campaign';
    this.levelConfig = config;
    this.difficulty = difficulty;
    this.activeBoons = boons;
    this.telemetry = { ...telemetry };
    this.adaptation = computeAsuraAdaptation(levelNumber, telemetry);

    this.clearLevelEntities();
    this.applyArenaTheme(idx);

    this.devaRig = createDevaRig(config, boons);
    this.scene.add(this.devaRig.root);

    this.vahanaRig = createVahanaRig(
      config.vahanaType,
      config.accentColor,
      this.renderer.capabilities.getMaxAnisotropy(),
      this.contactShadowTex
    );
    this.scene.add(this.vahanaRig.root);

    this.resetPlayerCombatState(config, boons, true);
    this.playerPos.set(0, 0, this.arenaRadius * 0.62);
    this.playerYaw = Math.PI;
    this.camYaw = Math.PI;
    this.camPitch = 0.32;
    this.camDistance = 8.8;
    this.camera.fov = 56;
    this.camera.updateProjectionMatrix();

    this.spawnEnemyWave(config.enemies, config.bossTitle);

    this.phase = 'intro';
    this.introDuration = 4.5;
    this.introTimer = 0;
    this.sound.init();
    this.sound.playShankhaFanfare();
    this.sound.setCombatIntensity(false);
    this.emitHud();
  }

  public startEndless(devaLevelNumber: number, difficulty: DifficultyMode): void {
    const idx = Math.max(0, Math.min(LEVELS.length - 1, devaLevelNumber - 1));
    const config = LEVELS[idx];
    this.mode = 'endless';
    this.levelConfig = config;
    this.difficulty = difficulty;
    this.activeBoons = [];
    this.endlessWave = 1;
    this.endlessScore = 0;
    this.endlessTotalSlain = 0;
    this.telemetry = { light: 0, heavy: 0, special: 0, chariot: 0 };
    this.adaptation = computeAsuraAdaptation(1, this.telemetry);

    const waveData = generateEndlessWave(1, config.element);
    this.clearLevelEntities();
    this.applyArenaTheme(waveData.realmLevelIndex);

    this.devaRig = createDevaRig(config, []);
    this.scene.add(this.devaRig.root);

    this.vahanaRig = createVahanaRig(
      config.vahanaType,
      config.accentColor,
      this.renderer.capabilities.getMaxAnisotropy(),
      this.contactShadowTex
    );
    this.scene.add(this.vahanaRig.root);

    this.resetPlayerCombatState(config, [], true);
    this.playerPos.set(0, 0, this.arenaRadius * 0.6);
    this.playerYaw = Math.PI;
    this.camYaw = Math.PI;
    this.camPitch = 0.32;
    this.camDistance = 8.8;
    this.camera.fov = 56;
    this.camera.updateProjectionMatrix();

    this.spawnEnemyWave(waveData.enemies, waveData.bossTitle);

    this.phase = 'intro';
    this.introDuration = 2.0;
    this.introTimer = 0;
    this.sound.init();
    this.sound.playShankhaFanfare();
    this.sound.setCombatIntensity(false);
    this.emitHud();
  }

  public advanceEndlessWave(boons: Boon[]): void {
    if (this.mode !== 'endless') return;
    this.activeBoons = boons;
    this.endlessWave += 1;

    // Update Asura adaptation every few waves based on run telemetry
    this.adaptation = computeAsuraAdaptation(
      Math.min(10, 1 + Math.floor(this.endlessWave / 2)),
      this.telemetry
    );

    const waveData = generateEndlessWave(this.endlessWave, this.levelConfig.element);
    this.clearEnemiesAndEffects();

    // Rebuild arena if realm rotated
    if (waveData.realmLevelIndex !== this.currentRealmLevelIndex) {
      if (this.arenaScene) {
        this.scene.remove(this.arenaScene.group);
        disposeObjectSubtree(this.arenaScene.group);
        this.arenaScene = null;
      }
      this.applyArenaTheme(waveData.realmLevelIndex);
    }

    // Rebuild Deva rig so newly chosen boon visuals appear immediately
    if (this.devaRig) {
      this.scene.remove(this.devaRig.root);
      disposeObjectSubtree(this.devaRig.root);
    }
    this.devaRig = createDevaRig(this.levelConfig, boons);
    this.scene.add(this.devaRig.root);

    this.resetPlayerCombatState(this.levelConfig, boons, false);
    const healAmt = Math.round(this.playerMaxHp * 0.3);
    this.playerHp = Math.min(this.playerMaxHp, this.playerHp + healAmt);

    this.playerPos.set(0, 0, this.arenaRadius * 0.56);
    this.playerYaw = Math.PI;
    this.placeCompanionAtFlank(true);

    this.spawnEnemyWave(waveData.enemies, waveData.bossTitle);
    this.phase = 'playing';
    this.sound.setCombatIntensity(true);
    this.addCallout(`Wave ${this.endlessWave} · ${waveData.realmLabel}`, 'boss');
    this.addCallout(`+${healAmt} Health Restored`, 'heal');
    this.emitHud();
  }

  private applyArenaTheme(levelIndex: number): void {
    const idx = Math.max(0, Math.min(LEVELS.length - 1, levelIndex));
    this.currentRealmLevelIndex = idx;
    const arena = LEVELS[idx].arena;
    this.arenaRadius = arena.radius;
    this.currentRealmLabel = REALM_LABELS[arena.themeKind];

    this.arenaScene = buildArena(
      arena,
      this.renderer.capabilities.getMaxAnisotropy()
    );
    this.scene.add(this.arenaScene.group);
    this.scene.fog = new THREE.FogExp2(arena.fogColor, arena.fogDensity);
    this.scene.background = new THREE.Color(arena.fogColor);

    this.keyLight.color
      .set(arena.keyLightColor)
      .lerp(new THREE.Color('#fff8eb'), 0.3);
    this.fillLight.color.set(arena.hemiSkyColor);
    this.fillLight.groundColor.set(arena.hemiGroundColor);
    this.rimLight.color
      .set(arena.accentColor)
      .lerp(new THREE.Color('#fff4dc'), 0.2);
  }

  private spawnEnemyWave(members: AsuraWaveMember[], bossTitle?: string): void {
    const diff = DIFFICULTY_SCALING[this.difficulty];
    let spawnIdx = 0;
    let totalCount = 0;
    const seenNames = new Set<string>();

    for (const wave of members) {
      seenNames.add(wave.name);
      for (let c = 0; c < wave.count; c++) {
        const isBoss = isBossRole(wave.role);
        const angle = isBoss
          ? 0
          : (spawnIdx - 2) * 0.56 + (Math.random() - 0.5) * 0.24;
        const dist = isBoss ? 12 : 10 + (spawnIdx % 3) * 4.5;

        const rig = createAsuraRig(wave.role, this.contactShadowTex);
        const pos = new THREE.Vector3(
          Math.sin(angle) * dist,
          0,
          -Math.cos(angle) * dist * 0.75
        );
        clampToArena(pos, this.arenaRadius, rig.radius + 1.5);
        rig.root.position.copy(pos);
        this.scene.add(rig.root);

        const hp = Math.round(
          wave.baseHp * diff.enemyHpMult * this.adaptation.enemyHpMultiplier
        );
        const dmg = Math.round(wave.baseDamage * diff.enemyDamageMult);
        const spd =
          wave.speed * diff.enemySpeedMult * this.adaptation.enemySpeedMultiplier;

        this.enemies.push({
          id: this.nextEnemyId++,
          name: wave.name,
          role: wave.role,
          rig,
          pos,
          vel: new THREE.Vector3(),
          knockbackVel: new THREE.Vector3(),
          yaw: 0,
          hp,
          maxHp: hp,
          damage: dmg,
          speed: spd,
          weakness: wave.weakness,
          resistance: wave.resistance,
          aiState: 'idle',
          stateTimer: 0.35 + spawnIdx * 0.14,
          attackCooldown: 0.8 + Math.random() * 0.6,
          specialCooldown: 3.4 + Math.random() * 2.0,
          attackDuration: 0.95,
          specialDuration: 1.2,
          attackDidHit: false,
          hitFlashTimer: 0,
          shieldBrokenTimer: 0,
          staggerTimer: 0,
          slowTimer: 0,
          dyingTimer: 0,
          dyingDuration: isBoss ? 1.55 : 0.85,
          dangerZoneId: -1,
          phase: 1,
          maxPhases:
            wave.role === 'boss_vritra'
              ? 3
              : wave.role === 'boss_tarakasura'
              ? 2
              : 1,
          flankSign: spawnIdx % 2 === 0 ? 1 : -1,
          dead: false,
          bossTitle: isBoss ? bossTitle : undefined,
        });

        spawnIdx++;
        totalCount++;
      }
    }

    this.totalEnemiesInLevel = totalCount;
    if (seenNames.size > 0) {
      this.callbacks.onAsuraSeen(Array.from(seenNames));
    }
  }

  private summonMinion(nearPos: THREE.Vector3): void {
    const diff = DIFFICULTY_SCALING[this.difficulty];
    const rig = createAsuraRig('grunt', this.contactShadowTex);
    const pos = new THREE.Vector3(
      nearPos.x + (Math.random() - 0.5) * 4,
      0,
      nearPos.z + (Math.random() - 0.5) * 4
    );
    clampToArena(pos, this.arenaRadius, 2);
    rig.root.position.copy(pos);
    this.scene.add(rig.root);

    const hp = Math.round(70 * diff.enemyHpMult * this.adaptation.enemyHpMultiplier);
    this.enemies.push({
      id: this.nextEnemyId++,
      name: 'Conjured Asura Shade',
      role: 'grunt',
      rig,
      pos,
      vel: new THREE.Vector3(),
      knockbackVel: new THREE.Vector3(),
      yaw: 0,
      hp,
      maxHp: hp,
      damage: Math.round(14 * diff.enemyDamageMult),
      speed: 4.9 * diff.enemySpeedMult,
      weakness: this.levelConfig.element,
      resistance: 'death',
      aiState: 'chase',
      stateTimer: 0,
      attackCooldown: 1.0,
      specialCooldown: 99,
      attackDuration: 0.9,
      specialDuration: 1.0,
      attackDidHit: false,
      hitFlashTimer: 0,
      shieldBrokenTimer: 0,
      staggerTimer: 0,
      slowTimer: 0,
      dyingTimer: 0,
      dyingDuration: 0.78,
      dangerZoneId: -1,
      phase: 1,
      maxPhases: 1,
      flankSign: 1,
      dead: false,
    });
    this.totalEnemiesInLevel++;
    this.addCallout('Asura Summoned!', 'boss');
  }

  private clearEnemiesAndEffects(): void {
    for (const e of this.enemies) {
      this.scene.remove(e.rig.root);
      disposeObjectSubtree(e.rig.root);
    }
    this.enemies = [];
    this.scheduledEvents = [];
    this.pool.clearAll();
  }

  private clearLevelEntities(): void {
    this.clearEnemiesAndEffects();
    if (this.arenaScene) {
      this.scene.remove(this.arenaScene.group);
      disposeObjectSubtree(this.arenaScene.group);
      this.arenaScene = null;
    }
    if (this.devaRig) {
      this.scene.remove(this.devaRig.root);
      disposeObjectSubtree(this.devaRig.root);
      this.devaRig = null;
    }
    if (this.vahanaRig) {
      this.scene.remove(this.vahanaRig.root);
      disposeObjectSubtree(this.vahanaRig.root);
      this.vahanaRig = null;
    }
  }

  public skipIntro(): void {
    if (this.phase !== 'intro') return;
    this.beginCombat();
  }

  private computeCompanionFlank(out: THREE.Vector3): THREE.Vector3 {
    const fx = Math.sin(this.playerYaw);
    const fz = Math.cos(this.playerYaw);
    // Right vector in Y-up right-handed coordinates: forward x up
    const rx = -fz;
    const rz = fx;
    out.set(
      this.playerPos.x + rx * 2.9 - fx * 1.35,
      0,
      this.playerPos.z + rz * 2.9 - fz * 1.35
    );
    clampToArena(out, this.arenaRadius, 2.2);
    return out;
  }

  private placeCompanionAtFlank(snap: boolean): void {
    if (!this.vahanaRig) return;
    if (snap) {
      this.computeCompanionFlank(this.companionPos);
      this.companionYaw = this.playerYaw;
    } else {
      const fx = Math.sin(this.playerYaw);
      const fz = Math.cos(this.playerYaw);
      this.companionPos.set(
        this.playerPos.x - fz * 1.4,
        0,
        this.playerPos.z + fx * 1.4
      );
      clampToArena(this.companionPos, this.arenaRadius, 2.2);
      this.companionYaw = this.playerYaw;
    }
    this.companionDash.active = false;
    this.vahanaRig.root.visible = true;
    this.vahanaRig.root.position.set(this.companionPos.x, 0, this.companionPos.z);
    this.vahanaRig.root.rotation.y = this.companionYaw;
  }

  private beginCombat(): void {
    this.phase = 'playing';
    this.playerPos.set(0, 0, this.arenaRadius * 0.56);
    this.placeCompanionAtFlank(false);
    if (this.vahanaRig) {
      this.pool.spawnBurst(
        this.companionPos.x,
        1.1,
        this.companionPos.z,
        this.levelConfig.accentColor,
        14,
        5.2,
        1.0
      );
    }
    this.sound.setCombatIntensity(true);
    this.callbacks.onIntroFinished();
    this.emitHud();
  }

  public setPhase(phase: GamePhase): void {
    this.phase = phase;
    if (phase === 'menu') {
      this.loadMenuDiorama(this.previewLevel);
    }
    if (
      phase === 'paused' ||
      phase === 'menu' ||
      phase === 'victory' ||
      phase === 'gameover'
    ) {
      this.sound.setCombatIntensity(false);
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock();
      }
    } else if (phase === 'playing') {
      this.sound.setCombatIntensity(true);
    }
  }

  public triggerAction(action: PlayerAction): void {
    if (this.phase !== 'playing') return;
    this.sound.init();

    const executed = this.executeAction(action);
    if (!executed && (action === 'light' || action === 'heavy' || action === 'dodge')) {
      this.bufferedAction = { action, timer: 0.14 };
    }
  }

  private executeAction(action: PlayerAction): boolean {
    if (action === 'dodge') return this.tryDodge();
    if (action === 'light') return this.tryLightAttack();
    if (action === 'heavy') return this.tryHeavyAttack();
    if (action === 'special') return this.trySpecial();
    if (action === 'chariot') return this.tryToggleMount();
    if (action === 'vahana_strike') return this.tryVahanaStrike();
    if (action === 'vahana_power') return this.tryVahanaPower();
    return false;
  }

  private getBoonDamageMult(): number {
    return 1 + this.activeBoons.reduce((s, b) => s + (b.statMods.damageMult ?? 0), 0);
  }

  private getAttackSpeedMult(): number {
    return 1 + this.activeBoons.reduce((s, b) => s + (b.statMods.attackSpeedMult ?? 0), 0);
  }

  private getChariotCooldownMult(): number {
    return this.activeBoons.reduce((m, b) => m * (b.statMods.chariotCooldownMult ?? 1), 1);
  }

  private getChariotMaxCooldown(): number {
    return this.maxCooldowns.chariot * this.getChariotCooldownMult();
  }

  private getVahanaStrikeMaxCooldown(): number {
    const base = VAHANA_POWERS[this.levelConfig.vahanaType].strikeCooldownSec;
    return base * this.getChariotCooldownMult();
  }

  private getVahanaPowerMaxCooldown(): number {
    const base = VAHANA_POWERS[this.levelConfig.vahanaType].cooldownSec;
    return base * this.getChariotCooldownMult();
  }

  private getInputMoveDir(): THREE.Vector3 | null {
    let inX = this.touchState.moveX;
    let inZ = this.touchState.moveY;
    if (this.keys['KeyA']) inX -= 1;
    if (this.keys['KeyD']) inX += 1;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) inZ -= 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) inZ += 1;
    const len = Math.hypot(inX, inZ);
    if (len <= 0.05) return null;
    const nx = inX / Math.max(1, len);
    const nz = inZ / Math.max(1, len);
    const sinY = Math.sin(this.camYaw);
    const cosY = Math.cos(this.camYaw);
    return _moveVec.set(nx * cosY + nz * sinY, 0, -nx * sinY + nz * cosY).normalize();
  }

  private orientForAttack(): void {
    if (this.mounted) return;
    const moveDir = this.getInputMoveDir();
    if (moveDir) {
      this.playerYaw = Math.atan2(moveDir.x, moveDir.z);
      return;
    }
    // Softly face nearest enemy in front or camera forward
    const camFwdYaw = this.camYaw + Math.PI;
    const cfx = Math.sin(camFwdYaw);
    const cfz = Math.cos(camFwdYaw);
    let bestYaw = camFwdYaw;
    let bestDist = 7.5;
    for (const e of this.enemies) {
      if (e.dead || e.aiState === 'dying') continue;
      const dx = e.pos.x - this.playerPos.x;
      const dz = e.pos.z - this.playerPos.z;
      const d = Math.hypot(dx, dz);
      if (d < bestDist && d > 0.2) {
        const dot = (dx * cfx + dz * cfz) / d;
        if (dot > 0.35) {
          bestDist = d;
          bestYaw = Math.atan2(dx, dz);
        }
      }
    }
    this.playerYaw = bestYaw;
  }

  private tryLightAttack(): boolean {
    if (this.attackAnim.kind !== 'none' || this.cooldowns.light > 0) return false;
    this.orientForAttack();
    const spd = this.getAttackSpeedMult();
    const step = this.comboStep;
    this.comboStep = (this.comboStep + 1) % 3;
    this.comboResetTimer = 1.25;

    this.attackAnim = {
      kind: 'light',
      timer: 0,
      duration: 0.28 / spd,
      comboStep: step,
      hitApplied: false,
    };
    this.cooldowns.light = 0.06;
    this.telemetry.light++;
    this.sound.playAttack('light', this.levelConfig.element);
    return true;
  }

  private tryHeavyAttack(): boolean {
    if (this.attackAnim.kind !== 'none' || this.cooldowns.heavy > 0) return false;
    this.orientForAttack();
    const spd = this.getAttackSpeedMult();
    this.comboStep = 0;
    this.attackAnim = {
      kind: 'heavy',
      timer: 0,
      duration: 0.5 / spd,
      comboStep: 0,
      hitApplied: false,
    };
    this.cooldowns.heavy = this.maxCooldowns.heavy;
    this.telemetry.heavy++;
    this.sound.playAttack('heavy', this.levelConfig.element);
    return true;
  }

  private trySpecial(): boolean {
    if (this.cooldowns.special > 0 || this.playerEnergy < 35) return false;
    this.orientForAttack();
    this.playerEnergy -= 35;
    this.cooldowns.special = this.maxCooldowns.special;
    this.comboStep = 0;
    this.attackAnim = {
      kind: 'special',
      timer: 0,
      duration: 0.5,
      comboStep: 0,
      hitApplied: false,
    };
    this.telemetry.special++;
    this.sound.playAttack('special', this.levelConfig.element);

    // Apply Kavacha Solar Ward boon on any Special cast
    const wardBonus = this.activeBoons.reduce(
      (s, b) => s + (b.statMods.shieldOnSpecial ?? 0),
      0
    );
    if (wardBonus > 0) {
      this.addWard(wardBonus, `+${wardBonus} Solar Ward`);
    }
    return true;
  }

  private tryToggleMount(): boolean {
    // Dismount early with prorated cooldown refund
    if (this.mounted) {
      this.dismountVahana(true);
      return true;
    }

    if (this.cooldowns.chariot > 0 || this.playerEnergy < 25) return false;
    this.playerEnergy -= 25;
    this.mounted = true;
    this.mountMaxFuel =
      5.0 + this.activeBoons.reduce((s, b) => s + (b.statMods.mountDurationBonus ?? 0), 0);
    this.mountFuel = this.mountMaxFuel;
    const handling = MOUNT_HANDLING[this.levelConfig.vahanaType];
    const spdMult =
      1 + this.activeBoons.reduce((s, b) => s + (b.statMods.mountSpeedMult ?? 0), 0);
    this.mountSpeed = handling.cruiseSpeed * spdMult * 0.9;
    this.mountBankAngle = 0;
    this.mountAttackPitch = 0;
    this.mountAttackPitchTimer = 0;
    this.mountHitCooldowns.clear();
    this.mountSparkAccum = 0;
    this.invulnTimer = Math.max(this.invulnTimer, 0.35);

    this.companionDash.active = false;
    if (this.vahanaRig) {
      // Burst at companion's previous position so it visibly sweeps beneath you
      this.pool.spawnBurst(
        this.companionPos.x,
        0.9,
        this.companionPos.z,
        this.levelConfig.accentColor,
        12,
        5.5,
        0.95
      );
      this.vahanaRig.root.visible = true;
      this.vahanaRig.root.position.set(this.playerPos.x, 0, this.playerPos.z);
      this.vahanaRig.root.rotation.y = this.playerYaw;
    }

    this.sound.playMountToggle(true);
    this.sound.playAttack('chariot', this.levelConfig.element);
    this.pool.spawnShockwave(
      this.playerPos.x,
      0,
      this.playerPos.z,
      this.levelConfig.accentColor,
      4.8,
      0.42
    );
    this.pool.spawnBurst(
      this.playerPos.x,
      1.0,
      this.playerPos.z,
      this.levelConfig.accentColor,
      18,
      6.8,
      1.15
    );
    this.addShake(0.2);
    return true;
  }

  private dismountVahana(early: boolean): void {
    if (!this.mounted) return;
    this.mounted = false;
    this.mountSurging = false;
    this.mountDashTimer = 0;
    this.mountAttackPitch = 0;
    this.mountAttackPitchTimer = 0;
    const usedRatio =
      this.mountMaxFuel > 0
        ? Math.max(0, Math.min(1, 1 - this.mountFuel / this.mountMaxFuel))
        : 1;
    const maxCd = this.getChariotMaxCooldown();
    this.cooldowns.chariot = early ? maxCd * (0.25 + 0.75 * usedRatio) : maxCd;
    this.mountFuel = 0;
    this.mountSpeed = 0;

    // Keep vahana beside the Deva instead of hiding it
    this.placeCompanionAtFlank(false);
    this.pool.spawnBurst(
      this.playerPos.x,
      1.1,
      this.playerPos.z,
      this.levelConfig.accentColor,
      14,
      5.5,
      1.0
    );
    this.sound.playMountToggle(false);
    this.invulnTimer = Math.max(this.invulnTimer, 0.25);
  }

  private buildVahanaPowerContext(): VahanaPowerContext {
    const chariotMult =
      1 + this.activeBoons.reduce((s, b) => s + (b.statMods.chariotDamageMult ?? 0), 0);
    const dmgMult = this.getBoonDamageMult();
    const powerDmg = this.levelConfig.chariotDamage * chariotMult * dmgMult * 0.72;
    const origin = this.mounted ? this.playerPos.clone() : this.companionPos.clone();
    const aimYaw = this.mounted ? this.playerYaw : this.camYaw + Math.PI;

    return {
      config: this.levelConfig,
      origin,
      aimYaw,
      playerPos: this.playerPos,
      playerMaxHp: this.playerMaxHp,
      playerHealMult: DIFFICULTY_SCALING[this.difficulty].playerHealMult,
      arenaRadius: this.arenaRadius,
      powerDmg,
      mounted: this.mounted,
      enemies: this.enemies,
      pool: this.pool,
      damageEnemy: (e, raw, el, ak, bs, src) =>
        this.damageEnemy(e, raw, el, ak, bs, src),
      applyKnockback: (e, x, z, force) => this.applyKnockback(e, x, z, force),
      staggerEnemy: (e, dur) => this.staggerEnemy(e, dur),
      healPlayer: (amt, label) => {
        this.playerHp = Math.min(this.playerMaxHp, this.playerHp + amt);
        if (label) this.addCallout(label, 'heal');
      },
      addEnergy: (amt) => {
        this.playerEnergy = Math.min(this.playerMaxEnergy, this.playerEnergy + amt);
      },
      addWard: (amt, label) => this.addWard(amt, label),
      grantHaste: (duration) => {
        this.hasteTimer = Math.max(this.hasteTimer, duration);
        this.addCallout('Wind Haste!', 'normal');
      },
      addCallout: (text, tone) => this.addCallout(text, tone),
      addShake: (t) => this.addShake(t),
      playThunderclap: () => this.sound.playThunderclap(),
      schedule: (delaySec, fn) => {
        this.scheduledEvents.push({ delay: delaySec, fn });
      },
    };
  }

  private triggerMountAttackMotion(pitch: number, duration: number, surge?: number): void {
    this.mountAttackPitch = pitch;
    this.mountAttackPitchDuration = Math.max(0.16, duration);
    this.mountAttackPitchTimer = this.mountAttackPitchDuration;
    if (surge && surge > 0) {
      this.mountDashTimer = Math.max(this.mountDashTimer, surge);
    }
  }

  private startCompanionDash(cmd: VahanaDashCommand | null): void {
    if (!cmd) return;
    const pitch = cmd.pitch ?? (cmd.rearing ? -0.22 : 0.16);
    if (this.mounted) {
      this.triggerMountAttackMotion(pitch, cmd.duration, cmd.mountSurge);
      return;
    }
    this.companionDash = {
      active: true,
      startX: this.companionPos.x,
      startZ: this.companionPos.z,
      targetX: cmd.targetX,
      targetZ: cmd.targetZ,
      elapsed: 0,
      duration: Math.max(0.18, cmd.duration),
      rearing: Boolean(cmd.rearing),
      pitch,
    };
    const dx = cmd.targetX - this.companionPos.x;
    const dz = cmd.targetZ - this.companionPos.z;
    if (Math.hypot(dx, dz) > 0.35) {
      this.companionYaw = Math.atan2(dx, dz);
    } else {
      const nearest = this.findNearestLivingEnemyPos(this.companionPos);
      if (nearest && nearest.distanceTo(this.companionPos) < 16) {
        this.companionYaw = Math.atan2(
          nearest.x - this.companionPos.x,
          nearest.z - this.companionPos.z
        );
      } else {
        this.companionYaw = this.camYaw + Math.PI;
      }
    }
  }

  private tryVahanaStrike(): boolean {
    if (this.cooldowns.vahanaStrike > 0 || !this.vahanaRig) return false;
    this.cooldowns.vahanaStrike = this.getVahanaStrikeMaxCooldown();
    this.telemetry.chariot++;
    this.sound.playVahanaStrike(this.levelConfig.element, 'strike');
    const cmd = castVahanaStrike(this.buildVahanaPowerContext());
    this.startCompanionDash(cmd);
    return true;
  }

  private tryVahanaPower(): boolean {
    if (this.cooldowns.vahanaPower > 0 || !this.vahanaRig) return false;
    this.cooldowns.vahanaPower = this.getVahanaPowerMaxCooldown();
    this.telemetry.chariot++;
    this.sound.playAttack('chariot', this.levelConfig.element);
    const cmd = castVahanaPower(this.buildVahanaPowerContext());
    this.startCompanionDash(cmd);
    return true;
  }

  private updateCompanionVahana(dt: number, elapsed: number): void {
    if (!this.vahanaRig) return;
    this.vahanaRig.root.visible = true;

    let animSpeed = 0.2;
    let liftY = 0;
    let attackPitch = 0;

    if (this.companionDash.active) {
      const d = this.companionDash;
      d.elapsed += dt;
      const t = Math.min(1, d.elapsed / d.duration);
      const ease = 1 - Math.pow(1 - t, 2);
      this.companionPos.x = THREE.MathUtils.lerp(d.startX, d.targetX, ease);
      this.companionPos.z = THREE.MathUtils.lerp(d.startZ, d.targetZ, ease);
      if (d.rearing) {
        liftY = Math.sin(t * Math.PI) * 0.72;
      }
      attackPitch = Math.sin(t * Math.PI) * d.pitch;
      animSpeed = 1.3;
      if (Math.random() < 0.7) {
        this.pool.spawnBurst(
          this.companionPos.x,
          0.6 + liftY,
          this.companionPos.z,
          VAHANA_POWERS[this.levelConfig.vahanaType].accentColor,
          2,
          4.0,
          0.85
        );
      }
      if (t >= 1) {
        d.active = false;
      }
    } else {
      this.computeCompanionFlank(_tmpVec);
      const prevX = this.companionPos.x;
      const prevZ = this.companionPos.z;
      const distToAnchor = Math.hypot(
        _tmpVec.x - this.companionPos.x,
        _tmpVec.z - this.companionPos.z
      );

      const followLambda = distToAnchor > 7 ? 7.5 : 5.2;
      this.companionPos.x = THREE.MathUtils.damp(
        this.companionPos.x,
        _tmpVec.x,
        followLambda,
        dt
      );
      this.companionPos.z = THREE.MathUtils.damp(
        this.companionPos.z,
        _tmpVec.z,
        followLambda,
        dt
      );

      const moved = Math.hypot(this.companionPos.x - prevX, this.companionPos.z - prevZ);
      const speed = dt > 0.0001 ? moved / dt : 0;
      animSpeed = THREE.MathUtils.clamp(0.18 + speed / 11.5, 0.18, 1.15);

      let desiredYaw = this.playerYaw;
      if (distToAnchor > 2.2 && moved > 0.02) {
        desiredYaw = Math.atan2(
          this.companionPos.x - prevX,
          this.companionPos.z - prevZ
        );
      } else {
        const nearestPos = this.findNearestLivingEnemyPos(this.companionPos);
        if (nearestPos && nearestPos.distanceTo(this.companionPos) < 14.5) {
          desiredYaw = Math.atan2(
            nearestPos.x - this.companionPos.x,
            nearestPos.z - this.companionPos.z
          );
        }
      }

      const yawDiff = shortestAngleDiff(desiredYaw, this.companionYaw);
      this.companionYaw += yawDiff * Math.min(1, dt * 6.5);
      const targetBank = THREE.MathUtils.clamp(-yawDiff * 0.25, -0.22, 0.22);
      this.companionBankAngle = THREE.MathUtils.damp(
        this.companionBankAngle,
        targetBank,
        8,
        dt
      );

      // Autonomous companion battle assist
      if (this.pendingEndKind === 'none') {
        this.companionAssistTimer -= dt;
        if (this.companionAssistTimer <= 0) {
          this.companionAssistTimer = 4.0;
          const cmd = castVahanaAssist(this.buildVahanaPowerContext());
          if (cmd) {
            this.sound.playVahanaStrike(this.levelConfig.element, 'assist');
            this.startCompanionDash(cmd);
          }
        }
      }
    }

    clampToArena(this.companionPos, this.arenaRadius, 2.0);
    this.vahanaRig.root.position.set(this.companionPos.x, liftY, this.companionPos.z);
    this.vahanaRig.root.rotation.y = this.companionYaw;
    animateVahanaRig(
      this.vahanaRig,
      elapsed,
      animSpeed,
      dt,
      this.companionDash.active ? 0 : this.companionBankAngle,
      attackPitch
    );
  }

  private tryDodge(): boolean {
    if (this.cooldowns.dodge > 0) return false;

    if (this.mounted) {
      // Mounted surge dash burst
      if (this.mountFuel < 0.45) return false;
      this.cooldowns.dodge = this.maxCooldowns.dodge * 0.9;
      this.mountDashTimer = 0.28;
      this.mountFuel = Math.max(0, this.mountFuel - 0.55);
      this.invulnTimer = Math.max(this.invulnTimer, 0.35);
      this.sound.playDodge();
      this.pool.spawnShockwave(
        this.playerPos.x,
        0,
        this.playerPos.z,
        this.levelConfig.accentColor,
        3.8,
        0.3
      );
      return true;
    }

    const moveDir = this.getInputMoveDir();
    if (moveDir) {
      this.playerYaw = Math.atan2(moveDir.x, moveDir.z);
    }

    this.cooldowns.dodge = this.maxCooldowns.dodge;
    this.invulnTimer = 0.42;
    this.attackAnim = {
      kind: 'dodge',
      timer: 0,
      duration: 0.32,
      comboStep: 0,
      hitApplied: false,
    };
    this.sound.playDodge();

    const dodgeEn = this.activeBoons.reduce(
      (s, b) => s + (b.statMods.dodgeEnergyGain ?? 0),
      0
    );
    if (dodgeEn > 0) {
      this.playerEnergy = Math.min(this.playerMaxEnergy, this.playerEnergy + dodgeEn);
      this.addCallout(`+${dodgeEn} Energy`, 'normal');
    }

    if (this.activeBoons.some((b) => b.statMods.dodgeShockwave)) {
      this.pool.spawnShockwave(this.playerPos.x, 0, this.playerPos.z, '#a855f7', 4.8, 0.4);
      for (const e of this.enemies) {
        if (e.dead || e.aiState === 'dying') continue;
        if (e.pos.distanceTo(this.playerPos) < 4.5 + e.rig.radius) {
          this.damageEnemy(e, 28, this.levelConfig.element, 'special', false);
        }
      }
    }
    return true;
  }

  private addWard(amount: number, label?: string): void {
    const cap = Math.round(this.playerMaxHp * 0.9);
    this.wardHp = Math.min(cap, this.wardHp + amount);
    if (label) this.addCallout(label, 'heal');
    this.pool.spawnBurst(this.playerPos.x, 1.3, this.playerPos.z, '#fcd34d', 14, 5.2, 1.0);
  }

  private addShake(trauma: number): void {
    if (this.reducedMotion) return;
    this.shakeTrauma = Math.min(1, this.shakeTrauma + trauma);
  }

  private addHitstop(duration: number): void {
    this.hitstopTimer = Math.max(this.hitstopTimer, duration);
  }

  private applyKnockback(enemy: EnemyEntity, fromX: number, fromZ: number, force: number): void {
    if (enemy.dead || enemy.aiState === 'dying') return;
    const dx = enemy.pos.x - fromX;
    const dz = enemy.pos.z - fromZ;
    const d = Math.hypot(dx, dz);
    if (d < 0.001) return;
    const resist = isBossRole(enemy.role) ? 0.25 : 1.0;
    enemy.knockbackVel.x += (dx / d) * force * resist;
    enemy.knockbackVel.z += (dz / d) * force * resist;
  }

  private staggerEnemy(enemy: EnemyEntity, duration: number): void {
    if (enemy.dead || enemy.aiState === 'dying') return;
    const resist = enemy.role === 'boss_vritra' ? 0.35 : isBossRole(enemy.role) ? 0.5 : 1.0;
    enemy.staggerTimer = Math.max(enemy.staggerTimer, duration * resist);
  }

  private applyAttackHit(): void {
    const kind = this.attackAnim.kind;
    const dmgMult = this.getBoonDamageMult();
    const extraProj = this.activeBoons.some((b) => b.statMods.extraProjectile);
    const fx = Math.sin(this.playerYaw);
    const fz = Math.cos(this.playerYaw);

    if (kind === 'light') {
      const step = this.attackAnim.comboStep;
      const hasCritFinisher = this.activeBoons.some((b) => b.statMods.critFinisher);
      const comboMult =
        step === 2 ? 1.38 + (hasCritFinisher ? 0.55 : 0) : step === 1 ? 1.12 : 1.0;
      const dmg = this.levelConfig.lightDamage * dmgMult * comboMult;
      const range = this.mounted ? 4.3 : 3.65;
      const arc = this.mounted ? Math.PI * 0.58 : Math.PI * 0.48;

      if (!this.mounted) {
        this.playerPos.x += fx * 0.42;
        this.playerPos.z += fz * 0.42;
      }

      let hitAny = false;
      for (const e of this.enemies) {
        if (e.dead || e.aiState === 'dying') continue;
        if (isWithinMeleeArc(this.playerPos, this.playerYaw, e.pos, range, arc, e.rig.radius)) {
          this.damageEnemy(e, dmg, this.levelConfig.element, 'light', false);
          if (step === 2) {
            this.applyKnockback(e, this.playerPos.x, this.playerPos.z, 5.5);
          }
          hitAny = true;
        }
      }
      if (hitAny && step === 2) {
        this.addShake(0.18);
        if (hasCritFinisher) {
          this.addHitstop(0.032);
          this.pool.spawnBurst(
            this.playerPos.x + fx * 2.0,
            1.2,
            this.playerPos.z + fz * 2.0,
            '#fb7185',
            14,
            7,
            1.1
          );
        }
      }

      // Ranged flair for Marut, Vayu, Surya, Indra
      if (
        this.levelConfig.devaId === 'marut' ||
        this.levelConfig.devaId === 'vayu' ||
        this.levelConfig.devaId === 'surya' ||
        this.levelConfig.devaId === 'indra'
      ) {
        this.pool.spawnProjectile({
          fromPlayer: true,
          x: this.playerPos.x + fx * 1.2,
          y: this.mounted ? 1.85 : 1.25,
          z: this.playerPos.z + fz * 1.2,
          vx: fx * 23,
          vy: 0,
          vz: fz * 23,
          damage: dmg * 0.72,
          colorHex: this.levelConfig.accentColor,
          element: this.levelConfig.element,
          attackKind: 'light',
          breaksShield: false,
          radius: 0.75,
        });
      }
      // Coordinated mount follow-up on 3-hit light combo finisher
      if (this.mounted && step === 2 && this.vahanaRig) {
        castMountedFollowup(this.buildVahanaPowerContext());
        this.sound.playVahanaStrike(this.levelConfig.element, 'assist');
        this.triggerMountAttackMotion(0.14, 0.22);
      }
    } else if (kind === 'heavy') {
      const dmg = this.levelConfig.heavyDamage * dmgMult;
      const range = this.mounted ? 5.0 : 4.4;
      const arc = this.mounted ? Math.PI * 0.72 : Math.PI * 0.62;

      if (!this.mounted) {
        this.playerPos.x += fx * 0.65;
        this.playerPos.z += fz * 0.65;
      }

      this.pool.spawnShockwave(
        this.playerPos.x + fx * 1.5,
        0,
        this.playerPos.z + fz * 1.5,
        this.levelConfig.accentColor,
        range,
        0.36
      );
      this.addShake(0.24);

      for (const e of this.enemies) {
        if (e.dead || e.aiState === 'dying') continue;
        if (isWithinMeleeArc(this.playerPos, this.playerYaw, e.pos, range, arc, e.rig.radius)) {
          this.damageEnemy(e, dmg, this.levelConfig.element, 'heavy', true);
          this.applyKnockback(e, this.playerPos.x, this.playerPos.z, 8.5);
          this.staggerEnemy(e, 0.3);
        }
      }

      if (this.activeBoons.some((b) => b.statMods.flameNovaOnHeavy)) {
        this.pool.spawnShockwave(this.playerPos.x, 0, this.playerPos.z, '#f97316', 5.8, 0.45);
        for (const e of this.enemies) {
          if (e.dead || e.aiState === 'dying') continue;
          if (e.pos.distanceTo(this.playerPos) < 5.6 + e.rig.radius) {
            this.damageEnemy(e, 24 * dmgMult, 'fire', 'heavy', true);
          }
        }
      }
      if (extraProj) {
        this.spawnPlayerFanProjectiles(3, dmg * 0.52, 'heavy');
      }
      // Coordinated mount follow-up on heavy strike while riding
      if (this.mounted && this.vahanaRig) {
        castMountedFollowup(this.buildVahanaPowerContext());
        this.sound.playVahanaStrike(this.levelConfig.element, 'assist');
        this.triggerMountAttackMotion(0.2, 0.26);
      }
    } else if (kind === 'special') {
      const specMult =
        1 + this.activeBoons.reduce((s, b) => s + (b.statMods.specialDamageMult ?? 0), 0);
      const specialDmg = this.levelConfig.specialDamage * dmgMult * specMult;

      castDevaSpecial({
        config: this.levelConfig,
        playerPos: this.playerPos,
        playerYaw: this.playerYaw,
        playerMaxHp: this.playerMaxHp,
        playerHealMult: DIFFICULTY_SCALING[this.difficulty].playerHealMult,
        arenaRadius: this.arenaRadius,
        specialDmg,
        extraProj,
        enemies: this.enemies,
        pool: this.pool,
        damageEnemy: (e, raw, el, ak, bs, src) =>
          this.damageEnemy(e, raw, el, ak, bs, src),
        applyKnockback: (e, x, z, force) => this.applyKnockback(e, x, z, force),
        staggerEnemy: (e, dur) => this.staggerEnemy(e, dur),
        healPlayer: (amt, label) => {
          this.playerHp = Math.min(this.playerMaxHp, this.playerHp + amt);
          this.addCallout(label, 'heal');
        },
        addEnergy: (amt) => {
          this.playerEnergy = Math.min(this.playerMaxEnergy, this.playerEnergy + amt);
        },
        addWard: (amt, label) => this.addWard(amt, label),
        addCallout: (text, tone) => this.addCallout(text, tone),
        addShake: (t) => this.addShake(t),
        addHitstop: (d) => this.addHitstop(d),
        playThunderclap: () => this.sound.playThunderclap(),
        schedule: (delaySec, fn) => {
          this.scheduledEvents.push({ delay: delaySec, fn });
        },
      });
    }
  }

  private spawnPlayerFanProjectiles(
    count: number,
    damage: number,
    attackKind: AttackKind
  ): void {
    for (let i = 0; i < count; i++) {
      const angle = this.playerYaw + (i - (count - 1) / 2) * 0.26;
      const fx = Math.sin(angle);
      const fz = Math.cos(angle);
      this.pool.spawnProjectile({
        fromPlayer: true,
        x: this.playerPos.x + fx * 1.1,
        y: 1.25,
        z: this.playerPos.z + fz * 1.1,
        vx: fx * 22,
        vy: 0,
        vz: fz * 22,
        damage,
        colorHex: '#fde047',
        element: this.levelConfig.element,
        attackKind,
        breaksShield: false,
        radius: 0.78,
        pierce: true,
        scale: [0.45, 0.45, 1.8],
      });
    }
  }

  private damageEnemy(
    enemy: EnemyEntity,
    rawDmg: number,
    element: ElementType,
    attackKind: AttackKind,
    breaksShield: boolean,
    sourcePos: THREE.Vector3 = this.playerPos
  ): void {
    if (enemy.dead || enemy.aiState === 'dying') return;

    // Front shield block check
    if (
      (enemy.role === 'shield' || enemy.role === 'miniboss') &&
      enemy.shieldBrokenTimer <= 0 &&
      isBlockedByFrontShield(sourcePos, enemy.pos, enemy.yaw)
    ) {
      if (breaksShield) {
        enemy.shieldBrokenTimer = 3.6;
        if (enemy.rig.shieldMesh) enemy.rig.shieldMesh.visible = false;
        this.staggerEnemy(enemy, 0.65);
        this.addHitstop(0.045);
        this.addShake(0.28);
        this.sound.playShieldBreak();
        this.addCallout('Shield Broken!', 'weakness');
        this.pool.spawnBurst(enemy.pos.x, 1.4, enemy.pos.z, '#fbbf24', 18, 7.5, 1.15);
      } else {
        this.sound.playHit(false, true);
        this.addCallout('Blocked · Use Heavy or Mount', 'resisted');
        this.pool.spawnBurst(enemy.pos.x, 1.4, enemy.pos.z, '#94a3b8', 8, 5, 0.8);
        return;
      }
    }

    let finalDmg = rawDmg;
    let calloutTone: CombatCallout['tone'] = 'normal';
    let suffix = '';

    const weakBonus = this.activeBoons.reduce(
      (s, b) => s + (b.statMods.weaknessBonusMult ?? 0),
      0
    );
    if (element === enemy.weakness) {
      finalDmg *= 1.42 + weakBonus;
      calloutTone = 'weakness';
      suffix = ' Weakness!';
    } else if (element === enemy.resistance) {
      finalDmg *= 0.65;
      calloutTone = 'resisted';
      suffix = ' Resisted';
    }

    // Track adaptation variety for Trial Grade
    this.trialTotalHits += 1;
    if (this.adaptation.dominantPlayerMove === attackKind) {
      finalDmg *= 1 - this.adaptation.resistedMoveBonus;
      this.trialAdaptedHits += 1;
      if (!suffix) suffix = ' Adapted';
    }

    const dmgInt = Math.max(1, Math.round(finalDmg));
    enemy.hp -= dmgInt;
    enemy.hitFlashTimer = 0.14;

    this.sound.playHit(calloutTone === 'weakness', false);
    this.addCallout(`${dmgInt}${suffix}`, calloutTone);
    this.pool.spawnBurst(
      enemy.pos.x,
      1.3,
      enemy.pos.z,
      calloutTone === 'weakness' ? '#fde047' : this.levelConfig.accentColor,
      11,
      6.2,
      1.0
    );

    // Lifesteal boon
    const lifesteal = this.activeBoons.reduce(
      (s, b) => s + (b.statMods.lifestealPct ?? 0),
      0
    );
    if (lifesteal > 0 && (attackKind === 'chariot' || attackKind === 'special')) {
      this.playerHp = Math.min(this.playerMaxHp, this.playerHp + Math.round(dmgInt * lifesteal));
    }

    // Chain lightning boon
    if (this.activeBoons.some((b) => b.statMods.chainLightning) && attackKind === 'light') {
      const nearest = this.enemies.find(
        (other) =>
          !other.dead &&
          other.aiState !== 'dying' &&
          other !== enemy &&
          other.pos.distanceTo(enemy.pos) < 6.5
      );
      if (nearest) {
        nearest.hp -= Math.round(dmgInt * 0.45);
        nearest.hitFlashTimer = 0.12;
        this.pool.spawnBurst(nearest.pos.x, 1.3, nearest.pos.z, '#38bdf8', 8, 5, 0.9);
        if (nearest.hp <= 0) this.beginEnemyDeath(nearest);
      }
    }

    if (enemy.hp <= 0) {
      this.beginEnemyDeath(enemy);
    }
  }

  private beginEnemyDeath(enemy: EnemyEntity): void {
    if (enemy.dead || enemy.aiState === 'dying') return;
    enemy.hp = 0;
    enemy.aiState = 'dying';
    enemy.dyingTimer = 0;
    if (enemy.dangerZoneId > 0) {
      this.pool.releaseDangerZone(enemy.dangerZoneId);
      enemy.dangerZoneId = -1;
    }
    this.pool.releaseDangerZonesByOwner(enemy.id);

    const boss = isBossRole(enemy.role);
    this.totalSlainThisLevel++;
    if (this.mode === 'endless') {
      this.endlessTotalSlain++;
      this.endlessScore += ROLE_SCORE[enemy.role] ?? 100;
    }

    this.callbacks.onAsuraDefeated(enemy.name);
    this.sound.playEnemyDeath(boss);
    this.pool.spawnBurst(
      enemy.pos.x,
      1.2,
      enemy.pos.z,
      '#fb7185',
      boss ? 36 : 20,
      boss ? 10 : 7.5,
      boss ? 1.5 : 1.2
    );
    this.pool.spawnShockwave(
      enemy.pos.x,
      0,
      enemy.pos.z,
      '#fbbf24',
      boss ? 7.5 : 3.8,
      boss ? 0.65 : 0.42
    );
    if (boss) {
      this.addShake(0.55);
      this.addHitstop(0.06);
    }

    // Check whether any living enemy remains
    const remaining = this.enemies.filter(
      (e) => !e.dead && e.aiState !== 'dying'
    ).length;
    if (remaining === 0 && this.phase === 'playing' && this.pendingEndKind === 'none') {
      this.pendingEndKind =
        this.mode === 'endless' ? 'endless_wave' : 'campaign_win';
      this.pendingEndTimer = boss ? 1.45 : 0.9;
      if (!this.reducedMotion) {
        this.slowMoTimer = 0.55;
      }
      this.pool.clearEnemyProjectilesNear(this.playerPos.x, this.playerPos.z, 120);
      this.sound.playShankhaFanfare();
    }
  }

  private finalizeRoundVictory(): void {
    const kind = this.pendingEndKind;
    this.pendingEndKind = 'none';
    this.pendingEndTimer = 0;

    if (this.mounted) {
      this.dismountVahana(false);
    }
    this.phase = 'evolution';
    this.sound.setCombatIntensity(false);
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    }

    if (kind === 'campaign_win') {
      const hpRemainingPct = Math.round(
        (this.playerHp / Math.max(1, this.playerMaxHp)) * 100
      );
      const adaptedHitsPct =
        this.trialTotalHits > 0 ? this.trialAdaptedHits / this.trialTotalHits : 0;
      const grade = computeTrialGrade({
        level: this.levelConfig.level,
        clearTimeSec: this.trialElapsed,
        hpRemainingPct,
        adaptedHitsPct,
      });

      this.callbacks.onLevelComplete(
        { ...this.telemetry },
        {
          level: this.levelConfig.level,
          grade,
          clearTimeSec: this.trialElapsed,
          hpRemainingPct,
          damageTaken: this.trialDamageTaken,
          adaptedHitsPct,
          slainCount: this.totalSlainThisLevel,
          isNewBest: false,
        }
      );
    } else if (kind === 'endless_wave') {
      const waveBonus = 250 * this.endlessWave;
      this.endlessScore += waveBonus;
      const nextWave = generateEndlessWave(
        this.endlessWave + 1,
        this.levelConfig.element
      );
      const shifted =
        nextWave.realmLevelIndex !== this.currentRealmLevelIndex
          ? nextWave.realmLabel
          : undefined;
      this.callbacks.onEndlessWaveCleared({
        waveCleared: this.endlessWave,
        nextWave: this.endlessWave + 1,
        score: this.endlessScore,
        slainCount: this.totalSlainThisLevel,
        realmShiftedTo: shifted,
      });
    }
  }

  private handleHitPlayer(rawDamage: number, unblockable = false): void {
    if (this.phase !== 'playing' || this.pendingEndKind !== 'none') return;
    if (!unblockable && this.invulnTimer > 0) return;

    const dr = Math.min(
      0.6,
      this.activeBoons.reduce((s, b) => s + (b.statMods.damageReduction ?? 0), 0)
    );
    let dmg = Math.max(1, Math.round(rawDamage * (1 - dr)));
    this.invulnTimer = 0.35;

    // Absorption Ward takes damage before Health
    if (this.wardHp > 0) {
      const absorbed = Math.min(this.wardHp, dmg);
      this.wardHp -= absorbed;
      dmg -= absorbed;
      if (absorbed > 0) {
        this.addCallout(`Ward -${absorbed}`, 'normal');
        this.pool.spawnBurst(this.playerPos.x, 1.3, this.playerPos.z, '#fcd34d', 10, 5, 0.9);
      }
    }

    if (dmg > 0) {
      this.playerHp = Math.max(0, this.playerHp - dmg);
      this.trialDamageTaken += dmg;
      this.damageFlash += 1;
      this.sound.playPlayerHurt();
      this.addCallout(`-${dmg}`, 'resisted');
      this.addShake(unblockable ? 0.42 : 0.25);
    }

    if (this.playerHp <= 0) {
      if (this.mounted) this.dismountVahana(false);
      this.phase = 'gameover';
      this.sound.setCombatIntensity(false);
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock();
      }
      if (this.mode === 'endless') {
        this.callbacks.onEndlessDefeated({
          waveReached: this.endlessWave,
          score: this.endlessScore,
          totalSlain: this.endlessTotalSlain,
          devaId: this.levelConfig.devaId,
          difficulty: this.difficulty,
          isNewBestWave: false,
          isNewBestScore: false,
        });
      } else {
        this.callbacks.onPlayerDefeated();
      }
    }
  }

  private handleFieldZoneTick(zone: FieldZoneSlot): void {
    _tmpVec.set(zone.pos.x, 0, zone.pos.z);
    for (const e of this.enemies) {
      if (e.dead || e.aiState === 'dying') continue;
      const dx = zone.pos.x - e.pos.x;
      const dz = zone.pos.z - e.pos.z;
      const d = Math.hypot(dx, dz);
      if (d <= zone.radius + e.rig.radius) {
        this.damageEnemy(e, zone.damagePerTick, zone.element, 'special', false, _tmpVec);
        if (zone.kind === 'vortex') {
          e.slowTimer = Math.max(e.slowTimer, 0.75);
        }
        if (zone.pullStrength !== 0 && d > 0.25) {
          // Positive pulls toward center, negative pushes along cyclone velocity / outward
          const resist = isBossRole(e.role) ? 0.28 : 1.0;
          if (zone.pullStrength > 0) {
            e.knockbackVel.x += (dx / d) * zone.pullStrength * resist * 0.65;
            e.knockbackVel.z += (dz / d) * zone.pullStrength * resist * 0.65;
          } else {
            const vLen = Math.hypot(zone.vel.x, zone.vel.z);
            const px = vLen > 0.5 ? zone.vel.x / vLen : -dx / d;
            const pz = vLen > 0.5 ? zone.vel.z / vLen : -dz / d;
            e.knockbackVel.x += px * Math.abs(zone.pullStrength) * resist * 0.65;
            e.knockbackVel.z += pz * Math.abs(zone.pullStrength) * resist * 0.65;
          }
        }
      }
    }
  }

  private handleFieldZoneEnd(zone: FieldZoneSlot): void {
    if (zone.burstDamageOnEnd <= 0 || this.phase !== 'playing') return;
    const color = zone.kind === 'vortex' ? '#38bdf8' : '#f97316';
    this.pool.spawnSkyPillar(zone.pos.x, zone.pos.z, zone.radius * 0.55, color, 0.55);
    this.pool.spawnShockwave(zone.pos.x, 0, zone.pos.z, color, zone.radius * 1.1, 0.48);
    this.pool.spawnBurst(zone.pos.x, 1.4, zone.pos.z, '#bae6fd', 24, 9, 1.25);
    this.addShake(0.32);

    _tmpVec.set(zone.pos.x, 0, zone.pos.z);
    for (const e of this.enemies) {
      if (e.dead || e.aiState === 'dying') continue;
      if (Math.hypot(e.pos.x - zone.pos.x, e.pos.z - zone.pos.z) <= zone.radius + e.rig.radius) {
        this.damageEnemy(e, zone.burstDamageOnEnd, zone.element, 'special', true, _tmpVec);
        this.staggerEnemy(e, 0.55);
      }
    }
  }

  private addCallout(text: string, tone: CombatCallout['tone']): void {
    this.callouts.push({
      id: this.calloutId++,
      text,
      tone,
      timestamp: performance.now(),
    });
    if (this.callouts.length > 6) {
      this.callouts.shift();
    }
  }

  private tick = (): void => {
    if (this.disposed) return;

    const rawDt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.getElapsedTime();

    if (!this.contextLost) {
      this.updateScene(rawDt, elapsed);
      if (this.isSoftwareGl || !this.composer) {
        this.renderer.render(this.scene, this.camera);
      } else {
        this.composer.render();
      }
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private placeDevaOnVahana(liftY = 0): void {
    if (!this.devaRig || !this.vahanaRig) return;
    const fx = Math.sin(this.playerYaw);
    const fz = Math.cos(this.playerYaw);
    this.devaRig.root.position.set(
      this.playerPos.x + fx * this.vahanaRig.seatOffsetZ,
      this.vahanaRig.seatHeight * 0.65 + liftY,
      this.playerPos.z + fz * this.vahanaRig.seatOffsetZ
    );
    this.devaRig.root.rotation.y = this.playerYaw;
  }

  private updateScene(rawDt: number, elapsed: number): void {
    // Update Sky & Arena landmarks/ocean/motes
    if (this.arenaScene) {
      this.arenaScene.update(rawDt, elapsed);
    }

    // Menu Showcase Orbit (framed right of center so left scrim stays open)
    if (this.phase === 'menu') {
      const orbitA = 0.35 + Math.sin(elapsed * 0.22) * 0.55;
      this.camera.position.set(
        Math.sin(orbitA) * 10.6 - 1.2,
        4.3 + Math.sin(elapsed * 0.6) * 0.3,
        Math.cos(orbitA) * 10.6
      );
      this.camera.lookAt(-1.4, 1.5, -0.4);
      if (this.devaRig) {
        animateDevaRig(
          this.devaRig,
          elapsed,
          0,
          { kind: 'none', progress: 0, comboStep: 0 },
          false,
          false
        );
      }
      if (this.vahanaRig) {
        animateVahanaRig(this.vahanaRig, elapsed, 0.25, rawDt, 0);
      }
      return;
    }

    // Level Intro Cutscene: Deva arrives on Vahana/Chariot
    if (this.phase === 'intro') {
      this.introTimer += rawDt;
      const t = Math.min(1, this.introTimer / Math.max(0.5, this.introDuration));
      const ease = 1 - Math.pow(1 - t, 3);
      const startZ = this.arenaRadius * 0.9;
      const endZ = this.arenaRadius * 0.56;
      this.playerPos.set(0, 0, THREE.MathUtils.lerp(startZ, endZ, ease));
      this.playerYaw = Math.PI;

      if (this.vahanaRig && this.devaRig) {
        this.vahanaRig.root.visible = true;
        this.vahanaRig.root.position.copy(this.playerPos);
        this.vahanaRig.root.rotation.y = this.playerYaw;
        animateVahanaRig(this.vahanaRig, elapsed, 1 - t * 0.72, rawDt, 0);
        this.placeDevaOnVahana();
        animateDevaRig(
          this.devaRig,
          elapsed,
          0,
          { kind: 'none', progress: 0, comboStep: 0 },
          true,
          false
        );
      }

      const camAng = Math.PI + (1 - ease) * 1.1;
      _camDesired.set(
        this.playerPos.x + Math.sin(camAng) * 8.6,
        3.6 + (1 - ease) * 2.1,
        this.playerPos.z + Math.cos(camAng) * 8.6
      );
      this.camera.position.copy(_camDesired);
      this.camera.lookAt(this.playerPos.x, 1.85, this.playerPos.z);

      this.hudEmitAccum += rawDt;
      if (this.hudEmitAccum >= 0.06) {
        this.hudEmitAccum = 0;
        this.emitHud();
      }

      if (t >= 1) {
        this.beginCombat();
      }
      return;
    }

    if (this.phase !== 'playing') {
      return;
    }

    // Brief hitstop freeze-frame on heavy/shield-break impacts
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - rawDt);
      this.updateCamera(rawDt);
      return;
    }

    // Slow-motion finish on last enemy defeat
    let dt = rawDt;
    if (this.slowMoTimer > 0) {
      this.slowMoTimer = Math.max(0, this.slowMoTimer - rawDt);
      dt = rawDt * 0.34;
    }
    this.simTime += dt;

    if (this.pendingEndKind === 'none') {
      this.trialElapsed += rawDt;
    } else {
      this.pendingEndTimer -= rawDt;
      if (this.pendingEndTimer <= 0) {
        this.finalizeRoundVictory();
        return;
      }
    }

    // Process pause-safe scheduled events (multi-ring specials, thunderfall, Vel rain)
    if (this.scheduledEvents.length > 0 && this.pendingEndKind === 'none') {
      const remaining: Array<{ delay: number; fn: () => void }> = [];
      for (const ev of this.scheduledEvents) {
        ev.delay -= dt;
        if (ev.delay <= 0) {
          ev.fn();
        } else {
          remaining.push(ev);
        }
      }
      this.scheduledEvents = remaining;
    }

    // Active Gameplay Update
    this.updatePlayer(dt, this.simTime);
    this.updateEnemies(dt, this.simTime);
    this.updateProjectiles();
    this.pool.update(
      dt,
      this.simTime,
      (pos) => this.findNearestLivingEnemyPos(pos),
      (zone) => this.handleFieldZoneTick(zone),
      (zone) => this.handleFieldZoneEnd(zone)
    );
    this.updateCamera(rawDt);

    // Prune expired callouts
    const now = performance.now();
    if (this.callouts.length > 0) {
      this.callouts = this.callouts.filter((c) => now - c.timestamp < 1450);
    }

    this.hudEmitAccum += rawDt;
    if (this.hudEmitAccum >= 0.06) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private findNearestLivingEnemyPos(pos: THREE.Vector3): THREE.Vector3 | null {
    let best: EnemyEntity | null = null;
    let bestSq = Infinity;
    for (const e of this.enemies) {
      if (e.dead || e.aiState === 'dying') continue;
      const dx = e.pos.x - pos.x;
      const dz = e.pos.z - pos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestSq) {
        bestSq = dSq;
        best = e;
      }
    }
    return best ? best.pos : null;
  }

  private updatePlayer(dt: number, elapsed: number): void {
    // Cooldowns & Energy Regen
    this.cooldowns.light = Math.max(0, this.cooldowns.light - dt);
    this.cooldowns.heavy = Math.max(0, this.cooldowns.heavy - dt);
    this.cooldowns.special = Math.max(0, this.cooldowns.special - dt);
    if (!this.mounted) {
      this.cooldowns.chariot = Math.max(0, this.cooldowns.chariot - dt);
    }
    this.cooldowns.vahanaStrike = Math.max(0, this.cooldowns.vahanaStrike - dt);
    this.cooldowns.vahanaPower = Math.max(0, this.cooldowns.vahanaPower - dt);
    this.cooldowns.dodge = Math.max(0, this.cooldowns.dodge - dt);
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.hasteTimer > 0) {
      this.hasteTimer = Math.max(0, this.hasteTimer - dt);
    }

    if (this.comboResetTimer > 0) {
      this.comboResetTimer -= dt;
      if (this.comboResetTimer <= 0) this.comboStep = 0;
    }

    // Consume buffered input if ready
    if (this.bufferedAction) {
      this.bufferedAction.timer -= dt;
      if (this.executeAction(this.bufferedAction.action)) {
        this.bufferedAction = null;
      } else if (this.bufferedAction.timer <= 0) {
        this.bufferedAction = null;
      }
    }

    const regenBonus = this.activeBoons.reduce(
      (s, b) => s + (b.statMods.energyRegenBonus ?? 0),
      0
    );
    this.playerEnergy = Math.min(
      this.playerMaxEnergy,
      this.playerEnergy + (9.5 + regenBonus) * dt
    );

    // Touch camera look deltas
    if (this.touchState.lookDeltaX !== 0 || this.touchState.lookDeltaY !== 0) {
      this.camYaw -= this.touchState.lookDeltaX * 0.006;
      this.camPitch = THREE.MathUtils.clamp(
        this.camPitch + this.touchState.lookDeltaY * 0.005,
        0.12,
        0.95
      );
      this.touchState.lookDeltaX = 0;
      this.touchState.lookDeltaY = 0;
    }

    // Optional keyboard look
    if (this.keys['ArrowLeft']) this.camYaw += 2.2 * dt;
    if (this.keys['ArrowRight']) this.camYaw -= 2.2 * dt;

    const isShiftHeld = Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight']);
    const moveDir = this.getInputMoveDir();
    let movingSpeedNorm = 0;

    if (this.mounted) {
      const handling = MOUNT_HANDLING[this.levelConfig.vahanaType];
      const spdMult =
        1 + this.activeBoons.reduce((s, b) => s + (b.statMods.mountSpeedMult ?? 0), 0);
      this.mountDashTimer = Math.max(0, this.mountDashTimer - dt);
      this.mountSurging = isShiftHeld || this.mountDashTimer > 0;

      // Drain mount fuel (faster while surging)
      this.mountFuel -= dt * (isShiftHeld ? 1.8 : 1.0);

      // Momentum steering relative to camera yaw
      let targetBank = 0;
      if (moveDir) {
        const targetYaw = Math.atan2(moveDir.x, moveDir.z);
        const diff = shortestAngleDiff(targetYaw, this.playerYaw);
        const maxTurn = handling.turnRate * dt;
        const stepYaw = THREE.MathUtils.clamp(diff, -maxTurn, maxTurn);
        this.playerYaw += stepYaw;
        targetBank = THREE.MathUtils.clamp(-diff * 0.35, -0.32, 0.32);
      }
      this.mountBankAngle = THREE.MathUtils.damp(this.mountBankAngle, targetBank, 8, dt);

      const desiredSpeed =
        this.mountDashTimer > 0
          ? handling.surgeSpeed * spdMult * 1.3
          : isShiftHeld
          ? handling.surgeSpeed * spdMult
          : moveDir
          ? handling.cruiseSpeed * spdMult
          : handling.cruiseSpeed * spdMult * 0.42;
      this.mountSpeed = THREE.MathUtils.damp(this.mountSpeed, desiredSpeed, 7.5, dt);

      const fx = Math.sin(this.playerYaw);
      const fz = Math.cos(this.playerYaw);
      this.playerPos.x += fx * this.mountSpeed * dt;
      this.playerPos.z += fz * this.mountSpeed * dt;
      movingSpeedNorm = this.mountSurging ? 1.0 : 0.72;

      // Tick per-enemy trample hit cooldowns
      for (const [id, cd] of this.mountHitCooldowns.entries()) {
        if (cd - dt <= 0) this.mountHitCooldowns.delete(id);
        else this.mountHitCooldowns.set(id, cd - dt);
      }

      // Trample collision whenever riding briskly
      if (this.mountSpeed >= handling.cruiseSpeed * 0.58) {
        const chariotMult =
          1 + this.activeBoons.reduce((s, b) => s + (b.statMods.chariotDamageMult ?? 0), 0);
        const surgeBonus = this.mountSurging ? 1.32 : 1.0;
        const stampedeExtra = this.activeBoons.some((b) => b.id === 'vah_thunder_hoof')
          ? 0.65
          : 0;
        const trampleDmg =
          this.levelConfig.chariotDamage *
          handling.damageScale *
          chariotMult *
          surgeBonus *
          0.72;
        const trampleRad = handling.trampleRadius + stampedeExtra;

        for (const e of this.enemies) {
          if (e.dead || e.aiState === 'dying' || this.mountHitCooldowns.has(e.id)) continue;
          if (Math.hypot(e.pos.x - this.playerPos.x, e.pos.z - this.playerPos.z) <= trampleRad + e.rig.radius) {
            this.mountHitCooldowns.set(e.id, 0.75);
            this.telemetry.chariot++;
            this.damageEnemy(e, trampleDmg, this.levelConfig.element, 'chariot', true);
            this.applyKnockback(e, this.playerPos.x, this.playerPos.z, handling.knockback);
            this.staggerEnemy(e, 0.45);
            this.addShake(0.24);
            this.pool.spawnShockwave(e.pos.x, 0, e.pos.z, this.levelConfig.accentColor, 3.2, 0.3);
          }
        }
      }

      // Mount trail & Airavata Storm Wake boon sparks while surging
      if (Math.random() < (this.mountSurging ? 0.75 : 0.35)) {
        this.pool.spawnBurst(
          this.playerPos.x - fx * 1.4,
          0.35,
          this.playerPos.z - fz * 1.4,
          this.levelConfig.accentColor,
          this.mountSurging ? 4 : 2,
          4.2,
          0.9
        );
      }
      if (this.mountSurging && this.activeBoons.some((b) => b.statMods.mountSparkTrail)) {
        this.mountSparkAccum += dt;
        if (this.mountSparkAccum >= 0.24) {
          this.mountSparkAccum = 0;
          const sx = this.playerPos.x - fx * 1.8;
          const sz = this.playerPos.z - fz * 1.8;
          this.pool.spawnShockwave(sx, 0, sz, '#60a5fa', 2.8, 0.32);
          _tmpVec.set(sx, 0, sz);
          for (const e of this.enemies) {
            if (e.dead || e.aiState === 'dying') continue;
            if (Math.hypot(e.pos.x - sx, e.pos.z - sz) <= 2.9 + e.rig.radius) {
              this.damageEnemy(e, 18 * this.getBoonDamageMult(), 'lightning', 'chariot', false, _tmpVec);
            }
          }
        }
      }

      if (this.mountFuel <= 0) {
        this.dismountVahana(false);
      }
    } else if (this.attackAnim.kind === 'dodge') {
      const fx = Math.sin(this.playerYaw);
      const fz = Math.cos(this.playerYaw);
      this.playerPos.x += fx * 18.5 * dt;
      this.playerPos.z += fz * 18.5 * dt;
      movingSpeedNorm = 1.0;
    } else if (moveDir) {
      const hasteMult = this.hasteTimer > 0 ? 1.28 : 1.0;
      const spd = this.levelConfig.moveSpeed * (isShiftHeld ? 1.38 : 1.0) * hasteMult;
      this.playerPos.addScaledVector(moveDir, spd * dt);
      const targetYaw = Math.atan2(moveDir.x, moveDir.z);
      this.playerYaw += shortestAngleDiff(targetYaw, this.playerYaw) * Math.min(1, dt * 14);
      movingSpeedNorm = isShiftHeld || this.hasteTimer > 0 ? 1.0 : 0.65;
    }

    clampToArena(this.playerPos, this.arenaRadius, this.mounted ? 2.2 : 1.5);

    // Attack animation & hit timing
    let animProgress = 0;
    if (this.attackAnim.kind !== 'none') {
      this.attackAnim.timer += dt;
      animProgress = Math.min(1, this.attackAnim.timer / Math.max(0.05, this.attackAnim.duration));

      if (
        !this.attackAnim.hitApplied &&
        this.attackAnim.kind !== 'dodge' &&
        animProgress >= (this.attackAnim.kind === 'heavy' ? 0.44 : 0.34)
      ) {
        this.attackAnim.hitApplied = true;
        this.applyAttackHit();
      }

      if (this.attackAnim.timer >= this.attackAnim.duration) {
        this.attackAnim.kind = 'none';
      }
    }

    // Position Deva & Vahana
    if (this.devaRig && this.vahanaRig) {
      if (this.mounted) {
        let mountedPitch = 0;
        let mountedLift = 0;
        if (this.mountAttackPitchTimer > 0) {
          this.mountAttackPitchTimer = Math.max(0, this.mountAttackPitchTimer - dt);
          const pt = 1 - this.mountAttackPitchTimer / Math.max(0.05, this.mountAttackPitchDuration);
          const wave = Math.sin(pt * Math.PI);
          mountedPitch = wave * this.mountAttackPitch;
          if (this.mountAttackPitch < -0.18) {
            mountedLift = wave * 0.42;
          }
        }
        this.vahanaRig.root.visible = true;
        this.vahanaRig.root.position.set(this.playerPos.x, mountedLift, this.playerPos.z);
        this.vahanaRig.root.rotation.y = this.playerYaw;
        this.companionPos.copy(this.playerPos);
        this.companionYaw = this.playerYaw;
        animateVahanaRig(
          this.vahanaRig,
          elapsed,
          this.mountSurging ? 1.25 : 0.85,
          dt,
          this.mountBankAngle,
          mountedPitch
        );
        this.placeDevaOnVahana(mountedLift);
      } else {
        this.devaRig.root.position.copy(this.playerPos);
        this.devaRig.root.rotation.y = this.playerYaw;
        this.updateCompanionVahana(dt, elapsed);
      }

      animateDevaRig(
        this.devaRig,
        elapsed,
        movingSpeedNorm,
        {
          kind: this.attackAnim.kind,
          progress: animProgress,
          comboStep: this.attackAnim.comboStep,
        },
        this.mounted,
        this.wardHp > 0
      );
    }

    this.playerShadowPlane.visible = !this.mounted;
    this.playerShadowPlane.position.set(this.playerPos.x, 0.02, this.playerPos.z);
  }

  private updateEnemies(dt: number, elapsed: number): void {
    const playerHeavyWinding =
      this.attackAnim.kind === 'heavy' &&
      this.attackAnim.timer / Math.max(0.05, this.attackAnim.duration) < 0.45;

    let anyRemoved = false;
    for (const enemy of this.enemies) {
      if (enemy.dead) continue;
      const shouldRemove = updateEnemyAI(
        enemy,
        this.enemies,
        this.playerPos,
        playerHeavyWinding,
        this.adaptation,
        this.arenaRadius,
        dt,
        elapsed,
        this.pool,
        (dmg, unblockable) => this.handleHitPlayer(dmg, unblockable),
        (boss, newPhase) => {
          this.addCallout(`${boss.name} · Phase ${newPhase}`, 'boss');
          this.sound.playShankhaFanfare();
          this.addShake(0.45);
          this.addHitstop(0.05);
        },
        (nearPos) => this.summonMinion(nearPos),
        () => this.sound.playThunderclap()
      );
      if (shouldRemove) {
        enemy.dead = true;
        this.scene.remove(enemy.rig.root);
        disposeObjectSubtree(enemy.rig.root);
        anyRemoved = true;
      }
    }

    if (anyRemoved) {
      this.enemies = this.enemies.filter((e) => !e.dead);
    }
  }

  private updateProjectiles(): void {
    for (const p of this.pool.projectiles) {
      if (!p.active) continue;
      if (p.fromPlayer) {
        for (const e of this.enemies) {
          if (e.dead || e.aiState === 'dying' || p.hitEnemyIds.has(e.id)) continue;
          _tmpVec.subVectors(e.pos, p.pos);
          _tmpVec.y = 0;
          if (_tmpVec.lengthSq() <= Math.pow(p.radius + e.rig.radius, 2)) {
            this.damageEnemy(e, p.damage, p.element, p.attackKind, p.breaksShield, p.pos);
            if (p.pierce) {
              p.hitEnemyIds.add(e.id);
            } else {
              p.active = false;
              p.mesh.visible = false;
              break;
            }
          }
        }
      } else {
        _tmpVec.subVectors(this.playerPos, p.pos);
        _tmpVec.y = 0;
        if (_tmpVec.lengthSq() <= Math.pow(p.radius + 0.72, 2)) {
          this.handleHitPlayer(p.damage, false);
          p.active = false;
          p.mesh.visible = false;
        }
      }
    }
  }

  private updateCamera(dt: number): void {
    const targetDist = this.mounted ? 11.4 : 8.8;
    this.camDistance = THREE.MathUtils.damp(this.camDistance, targetDist, 6.5, dt);

    const targetFov = this.reducedMotion
      ? 56
      : this.mounted
      ? this.mountSurging
        ? 63
        : 59
      : 56;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
      this.camera.updateProjectionMatrix();
    }

    _camTarget.set(
      this.playerPos.x,
      this.playerPos.y + (this.mounted ? 2.15 : 1.55),
      this.playerPos.z
    );

    const horizDist = Math.cos(this.camPitch) * this.camDistance;
    const vertDist = Math.sin(this.camPitch) * this.camDistance;

    _camDesired.set(
      _camTarget.x + Math.sin(this.camYaw) * horizDist,
      _camTarget.y + vertDist,
      _camTarget.z + Math.cos(this.camYaw) * horizDist
    );

    const lambda = 12;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camDesired.x, lambda, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camDesired.y, lambda, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camDesired.z, lambda, dt);

    // Damped trauma-based screen shake
    if (this.shakeTrauma > 0.005 && !this.reducedMotion) {
      const mag = this.shakeTrauma * this.shakeTrauma * 0.42;
      _camTarget.x += (Math.random() - 0.5) * mag;
      _camTarget.y += (Math.random() - 0.5) * mag * 0.7;
      _camTarget.z += (Math.random() - 0.5) * mag;
      this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.2);
    } else {
      this.shakeTrauma = 0;
    }

    this.camera.lookAt(_camTarget);
  }

  private emitHud(): void {
    const alive = this.enemies.filter((e) => !e.dead && e.aiState !== 'dying');
    const bossEntity = alive.find((e) => isBossRole(e.role));
    const chariotMax = this.getChariotMaxCooldown();

    this.callbacks.onHudUpdate({
      mode: this.mode,
      level: this.levelConfig.level,
      wave: this.endlessWave,
      score: this.endlessScore,
      realmLabel: this.currentRealmLabel,
      devaName: this.levelConfig.devaName,
      devaTitle: this.levelConfig.devaTitle,
      weaponName: this.levelConfig.weaponName,
      hp: Math.ceil(this.playerHp),
      maxHp: this.playerMaxHp,
      wardHp: Math.ceil(this.wardHp),
      energy: Math.floor(this.playerEnergy),
      maxEnergy: this.playerMaxEnergy,
      cooldowns: {
        heavy: this.cooldowns.heavy,
        heavyMax: this.maxCooldowns.heavy,
        special: this.cooldowns.special,
        specialMax: this.maxCooldowns.special,
        chariot: this.cooldowns.chariot,
        chariotMax,
        vahanaStrike: this.cooldowns.vahanaStrike,
        vahanaStrikeMax: this.getVahanaStrikeMaxCooldown(),
        vahanaPower: this.cooldowns.vahanaPower,
        vahanaPowerMax: this.getVahanaPowerMaxCooldown(),
        dodge: this.cooldowns.dodge,
        dodgeMax: this.maxCooldowns.dodge,
      },
      mounted: this.mounted,
      vahanaActionActive: this.companionDash.active || this.mountAttackPitchTimer > 0,
      mountFuel: this.mountFuel,
      mountMaxFuel: this.mountMaxFuel,
      mountSurging: this.mountSurging,
      enemiesRemaining: alive.length,
      totalEnemies: this.totalEnemiesInLevel,
      boss: bossEntity
        ? {
            name: bossEntity.name,
            title: bossEntity.bossTitle ?? this.levelConfig.bossTitle ?? 'Asura Commander',
            hp: Math.ceil(bossEntity.hp),
            maxHp: bossEntity.maxHp,
            phase: bossEntity.phase,
            maxPhases: bossEntity.maxPhases,
            weakness: bossEntity.weakness,
            resistance: bossEntity.resistance,
          }
        : null,
      pointerLocked: this.pointerLocked,
      callouts: [...this.callouts],
      introProgress:
        this.phase === 'intro'
          ? Math.min(1, this.introTimer / Math.max(0.5, this.introDuration))
          : 1,
      isSprinting: Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight']),
      chariotActive: this.mounted,
      adaptationTitle: this.adaptation.dominantPlayerMove
        ? this.adaptation.counterTraitTitle
        : null,
      activeBoons: this.activeBoons.map((b) => ({
        id: b.id,
        name: b.name,
        category: b.category,
        accentColor: b.accentColor,
      })),
      damageFlash: this.damageFlash,
      contextLost: this.contextLost,
    });
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('mouseup', this.onMouseUpBound);
    window.addEventListener('mousemove', this.onMouseMoveBound);
    document.addEventListener('pointerlockchange', this.onPointerLockChangeBound);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('mousedown', this.onMouseDownBound);
    canvas.addEventListener('contextmenu', this.onContextMenuBound);
  }

  private handleResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(w, h);
    }
  }

  private handleKeyDown(e: KeyboardEvent): void {
    this.keys[e.code] = true;

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.phase === 'playing' || this.phase === 'paused') {
        this.callbacks.onPauseRequested();
      }
      return;
    }

    if (this.phase === 'intro' && (e.code === 'Space' || e.code === 'Enter')) {
      e.preventDefault();
      this.skipIntro();
      return;
    }

    if (this.phase !== 'playing') return;

    if (e.code === 'Space') {
      e.preventDefault();
      this.triggerAction('dodge');
    } else if (e.code === 'KeyQ') {
      this.triggerAction('special');
    } else if (e.code === 'KeyE') {
      this.triggerAction('chariot');
    } else if (e.code === 'KeyR') {
      this.triggerAction('vahana_strike');
    } else if (e.code === 'KeyF') {
      this.triggerAction('vahana_power');
    } else if (e.code === 'KeyJ') {
      this.triggerAction('light');
    } else if (e.code === 'KeyK') {
      this.triggerAction('heavy');
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys[e.code] = false;
  }

  private handleMouseDown(e: MouseEvent): void {
    this.sound.init();
    if (this.phase !== 'playing') return;

    if (!this.pointerLocked && this.renderer.domElement.requestPointerLock) {
      try {
        const res = this.renderer.domElement.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      } catch {}
    }

    if (e.button === 0) {
      this.isDraggingLook = true;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      this.triggerAction('light');
    } else if (e.button === 2) {
      this.triggerAction('heavy');
    }
  }

  private handleMouseMove(e: MouseEvent): void {
    if (this.phase !== 'playing') return;

    if (this.pointerLocked) {
      this.camYaw -= e.movementX * 0.0026;
      this.camPitch = THREE.MathUtils.clamp(
        this.camPitch + e.movementY * 0.002,
        0.12,
        0.95
      );
    } else if (this.isDraggingLook) {
      const dx = e.clientX - this.lastDragX;
      const dy = e.clientY - this.lastDragY;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      this.camYaw -= dx * 0.004;
      this.camPitch = THREE.MathUtils.clamp(
        this.camPitch + dy * 0.003,
        0.12,
        0.95
      );
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('mouseup', this.onMouseUpBound);
    window.removeEventListener('mousemove', this.onMouseMoveBound);
    document.removeEventListener('pointerlockchange', this.onPointerLockChangeBound);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('mousedown', this.onMouseDownBound);
    canvas.removeEventListener('contextmenu', this.onContextMenuBound);

    this.clearLevelEntities();
    disposeObjectSubtree(this.playerShadowPlane);
    this.contactShadowTex.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
