import { FighterAI } from './ai';
import { STAGE_MAP } from './assets';
import { arcadeAudio } from './audio';
import { drawFighter, drawFighterPortrait } from './fighterRenderer';
import { KeyboardInputManager, PlayerInputBuffer } from './input';
import { FIGHTER_MAP } from './roster';
import { initSpriteAtlas } from './spriteAtlas';
import { WebGLFightRenderer } from './webglRenderer';
import {
  ActiveProjectile,
  BossTier,
  ControlScheme,
  Difficulty,
  DummyMode,
  FighterId,
  FighterRuntime,
  GameMode,
  HudSnapshot,
  InputFrame,
  MatchResult,
  MoveDefinition,
  Particle,
  StageDefinition,
  StageId,
} from './types';

const LOGICAL_W = 1280;
const LOGICAL_H = 720;
const STAGE_W = 1680;
const WALL_PAD = 88;
const MAX_FIGHTER_DIST = 1040;
const SCREEN_EDGE_PAD = 86;
const MAX_AIR_HEIGHT = -420;
const FIXED_DT = 1 / 60;

export interface EngineConfig {
  mode: GameMode;
  stageId: StageId;
  difficulty: Difficulty;
  controlScheme: ControlScheme;
  p1Team: FighterId[];
  p2Team: FighterId[];
  arcadeStageIndex: number;
  arcadeTotalStages?: number;
  bossTier?: BossTier;
  introLabel?: string;
  onHudUpdate: (hud: HudSnapshot) => void;
  onMatchEnd: (result: MatchResult) => void;
}

export class FightingGameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null = null;
  private glRenderer: WebGLFightRenderer | null = null;
  private stage: StageDefinition;
  private stageImg: HTMLImageElement | null = null;
  private stageImgLoaded = false;

  private config: EngineConfig;
  public input = new KeyboardInputManager();
  private p1Buffer = new PlayerInputBuffer();
  private p2Buffer = new PlayerInputBuffer();
  private ai = new FighterAI();

  private rafId: number | null = null;
  private lastTs = 0;
  private accumulator = 0;
  private frame = 0;
  private hudEmitTick = 0;

  private paused = false;
  private showHitboxes = false;
  private dummyMode: DummyMode = 'STAND';

  private phase: HudSnapshot['phase'] = 'INTRO';
  private phaseTimer = 0;
  private round = 1;
  private roundTimer = 60; // seconds (99 in KOF or 60 classic)
  private roundTimerTick = 0;
  private bannerText = 'ROUND 1';
  private bannerSub = '';
  private bannerColor = '#fbbf24';
  private bannerKey = 0;

  private hitstopFrames = 0;
  private superFlashFrames = 0;
  private superFlashOwner: 0 | 1 = 0;
  private superFlashIsSdm = false;
  private superFlashMoveName = '';
  private superFlashPortraitCanvas: HTMLCanvasElement;

  private screenShake = 0;
  private chromaStrength = 0;
  private screenFlash = 0;
  private matchEndTimeout: number | null = null;
  private camX = STAGE_W / 2;
  private camZoom = 1;

  private p1Team: FighterId[];
  private p2Team: FighterId[];
  private p1Slot = 0;
  private p2Slot = 0;
  private p1Defeated: boolean[] = [];
  private p2Defeated: boolean[] = [];
  private p1Wins = 0;
  private p2Wins = 0;
  private p1PowerCarry = 100;
  private p2PowerCarry = 100;
  private pendingQuickSlot: 'sp1' | 'sp2' | 'sp3' | 'dm1' | 'dm2' | 'neo' | null = null;

  private score = 0;
  private maxComboGlobal = 0;
  private totalDamageP1 = 0;
  private supersUsedP1 = 0;
  private matchWinner: 0 | 1 | -1 | null = null;

  private fighters: [FighterRuntime, FighterRuntime];
  private projectiles: ActiveProjectile[] = [];
  private particles: Particle[] = [];
  private weatherParticles: { x: number; y: number; vx: number; vy: number; s: number; a: number; c: string }[] = [];
  private nextProjId = 1;

  constructor(canvas: HTMLCanvasElement, config: EngineConfig) {
    this.canvas = canvas;
    try {
      this.glRenderer = new WebGLFightRenderer(canvas);
    } catch {
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Could not initialize WebGL or 2D context');
      this.ctx = context;
    }

    this.config = config;
    this.stage = STAGE_MAP[config.stageId];
    this.p1Team = [...config.p1Team];
    this.p2Team = [...config.p2Team];
    this.p1Defeated = this.p1Team.map(() => false);
    this.p2Defeated = this.p2Team.map(() => false);
    this.roundTimer = config.mode === 'TRAINING' ? 99 : 60;

    initSpriteAtlas();
    this.superFlashPortraitCanvas = document.createElement('canvas');
    this.superFlashPortraitCanvas.width = 260;
    this.superFlashPortraitCanvas.height = 260;

    this.fighters = [
      this.createFighterRuntime(0, this.p1Team[0], STAGE_W / 2 - 220, 1, this.p1PowerCarry),
      this.createFighterRuntime(1, this.p2Team[0], STAGE_W / 2 + 220, -1, this.p2PowerCarry),
    ];

    this.loadStageImage();
    this.initWeather();
    const bossBanner =
      this.config.bossTier === 'FINAL_BOSS'
        ? '★ CHEFE FINAL ★'
        : this.config.bossTier === 'SUB_BOSS'
          ? 'SUB-CHEFE'
          : 'ROUND 1';
    const bossSub =
      this.config.bossTier === 'FINAL_BOSS'
        ? `${FIGHTER_MAP[this.p2Team[0]].name} · Soberano da Coroa`
        : this.config.bossTier === 'SUB_BOSS'
          ? `${FIGHTER_MAP[this.p2Team[0]].name} · Guardião do Trono`
          : this.config.introLabel ?? this.stage.name;
    const bossCol =
      this.config.bossTier === 'FINAL_BOSS'
        ? '#fde047'
        : this.config.bossTier === 'SUB_BOSS'
          ? '#e879f9'
          : '#fbbf24';
    this.setBanner(bossBanner, bossSub, bossCol);
    this.phase = 'INTRO';
    this.phaseTimer = this.config.bossTier ? 128 : 105;
  }

  private loadStageImage() {
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      this.stageImg = img;
      this.stageImgLoaded = true;
    };
    img.src = this.stage.image;
  }

  private initWeather() {
    this.weatherParticles = [];
    const w = this.stage.weather;
    const count = w === 'rain' ? 75 : w === 'petals_embers' ? 42 : w === 'sunset_dust' ? 28 : 22;
    for (let i = 0; i < count; i++) {
      this.weatherParticles.push({
        x: Math.random() * STAGE_W,
        y: Math.random() * LOGICAL_H,
        vx: w === 'rain' ? -3.2 : w === 'petals_embers' ? -0.8 - Math.random() : 0.4 + Math.random() * 0.6,
        vy: w === 'rain' ? 14 + Math.random() * 8 : w === 'petals_embers' ? (i % 2 === 0 ? 1.5 : -1.2) : -0.4 - Math.random() * 0.4,
        s: w === 'rain' ? 16 : 3 + Math.random() * 5,
        a: 0.25 + Math.random() * 0.45,
        c:
          w === 'rain'
            ? '#cbd5e1'
            : w === 'petals_embers'
            ? i % 2 === 0
              ? '#fda4af'
              : '#fb923c'
            : w === 'sunset_dust'
            ? '#fde68a'
            : '#fef08a',
      });
    }
  }

  private createFighterRuntime(
    playerIndex: 0 | 1,
    id: FighterId,
    x: number,
    facing: 1 | -1,
    carryPower: number,
    hpOverride?: number,
  ): FighterRuntime {
    const def = FIGHTER_MAP[id];
    const team = playerIndex === 0 ? this.p1Team : this.p2Team;
    const slot = playerIndex === 0 ? this.p1Slot : this.p2Slot;
    const isLast = team.length === 3 && slot === 2;
    const bossTier = playerIndex === 1 ? this.config.bossTier : undefined;
    const hpMult = bossTier === 'FINAL_BOSS' ? 1.85 : bossTier === 'SUB_BOSS' ? 1.45 : 1;
    const scaledMaxHp = Math.round(def.maxHp * hpMult);
    const maxPower =
      bossTier === 'FINAL_BOSS'
        ? 500
        : bossTier === 'SUB_BOSS'
          ? 400
          : team.length === 3
            ? slot === 0
              ? 300
              : slot === 1
                ? 400
                : 500
            : 300;
    const startPower =
      bossTier === 'FINAL_BOSS'
        ? Math.max(carryPower, 150)
        : bossTier === 'SUB_BOSS'
          ? Math.max(carryPower, 100)
          : carryPower;
    const hp = hpOverride !== undefined ? Math.min(scaledMaxHp, hpOverride) : scaledMaxHp;

    const ribbon = Array.from({ length: 6 }, (_, i) => ({ x: x - facing * i * 10, y: this.stage.floorY - 165 }));

    return {
      playerIndex,
      def,
      x,
      y: 0,
      vx: 0,
      vy: 0,
      facing,
      hp,
      displayHp: hp,
      maxHp: scaledMaxHp,
      guard: bossTier === 'FINAL_BOSS' ? 140 : bossTier === 'SUB_BOSS' ? 120 : 100,
      maxGuard: bossTier === 'FINAL_BOSS' ? 140 : bossTier === 'SUB_BOSS' ? 120 : 100,
      power: this.config.mode === 'TRAINING' ? maxPower : Math.min(maxPower, startPower),
      maxPower,
      maxModeTimer: 0,
      maxModeDuration: 420, // 7 seconds at 60fps
      state: 'INTRO',
      stateFrame: 0,
      currentMove: null,
      moveHitConnected: false,
      moveHitsDone: 0,
      moveHitCooldown: 0,
      hitstunFrames: 0,
      blockstunFrames: 0,
      invincibleFrames: 0,
      wakeupInvuln: 0,
      flashFrames: 0,
      shakeOffset: 0,
      jumpType: 'NORMAL',
      juggleCount: 0,
      wallBounced: false,
      groundBounced: false,
      comboCount: 0,
      comboTimer: 0,
      comboDamage: 0,
      bossTier,
      maxComboReached: 0,
      superCount: 0,
      totalDamageDealt: 0,
      koDone: false,
      inputLocked: false,
      ribbon,
      lastHitMoveId: null,
      counterBannerTimer: 0,
      isLastMember: isLast,
      pendingThrowTarget: false,
      hasAirAttacked: false,
    };
  }

  public start() {
    this.input.attach();
    arcadeAudio.startMusic(this.stage.musicMood);
    this.lastTs = performance.now();
    this.emitHud();
    this.loop(this.lastTs);
  }

  public destroy() {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    if (this.matchEndTimeout !== null) {
      window.clearTimeout(this.matchEndTimeout);
      this.matchEndTimeout = null;
    }
    this.glRenderer?.destroy();
    this.glRenderer = null;
    this.input.detach();
    arcadeAudio.stopMusic();
  }

  public setPaused(p: boolean) {
    this.paused = p;
    this.emitHud();
  }

  public togglePause() {
    this.paused = !this.paused;
    this.emitHud();
  }

  public toggleHitboxes() {
    this.showHitboxes = !this.showHitboxes;
    this.emitHud();
  }

  public setDummyMode(mode: DummyMode) {
    this.dummyMode = mode;
    this.emitHud();
  }

  public setControlScheme(scheme: ControlScheme) {
    this.config.controlScheme = scheme;
  }

  public triggerQuickSlot(slot: 'sp1' | 'sp2' | 'sp3' | 'dm1' | 'dm2' | 'neo') {
    this.pendingQuickSlot = slot;
  }

  public restartMatch() {
    if (this.matchEndTimeout !== null) {
      window.clearTimeout(this.matchEndTimeout);
      this.matchEndTimeout = null;
    }
    this.paused = false;
    this.round = 1;
    this.p1Slot = 0;
    this.p2Slot = 0;
    this.p1Defeated = this.p1Team.map(() => false);
    this.p2Defeated = this.p2Team.map(() => false);
    this.p1Wins = 0;
    this.p2Wins = 0;
    this.p1PowerCarry = 100;
    this.p2PowerCarry = 100;
    this.pendingQuickSlot = null;
    this.score = 0;
    this.maxComboGlobal = 0;
    this.totalDamageP1 = 0;
    this.supersUsedP1 = 0;
    this.matchWinner = null;
    this.startRound(false);
  }

  private startRound(carryWinner: boolean) {
    const p1CarryHp = carryWinner && !this.fighters[0].koDone
      ? Math.min(this.fighters[0].maxHp, this.fighters[0].hp + Math.round(this.fighters[0].maxHp * 0.25))
      : undefined;
    const p2CarryHp = carryWinner && !this.fighters[1].koDone
      ? Math.min(this.fighters[1].maxHp, this.fighters[1].hp + Math.round(this.fighters[1].maxHp * 0.25))
      : undefined;

    this.fighters = [
      this.createFighterRuntime(0, this.p1Team[this.p1Slot], STAGE_W / 2 - 220, 1, this.p1PowerCarry, p1CarryHp),
      this.createFighterRuntime(1, this.p2Team[this.p2Slot], STAGE_W / 2 + 220, -1, this.p2PowerCarry, p2CarryHp),
    ];

    this.projectiles = [];
    this.particles = [];
    this.p1Buffer.reset();
    this.p2Buffer.reset();
    this.ai.reset();
    this.hitstopFrames = 0;
    this.superFlashFrames = 0;
    this.screenShake = 0;
    this.chromaStrength = 0;
    this.screenFlash = 0;
    this.camX = STAGE_W / 2;
    this.camZoom = 1.04;
    this.roundTimer = this.config.mode === 'TRAINING' ? 99 : 60;
    this.roundTimerTick = 0;
    this.phase = 'INTRO';
    this.phaseTimer = 95;
    this.setBanner(`ROUND ${this.round}`, this.fighters[0].def.name + ' VS ' + this.fighters[1].def.name, '#fbbf24');
    arcadeAudio.playRoundStart();
    this.emitHud();
  }

  private setBanner(text: string, sub: string, color: string) {
    this.bannerText = text;
    this.bannerSub = sub;
    this.bannerColor = color;
    this.bannerKey++;
  }

  private loop = (ts: number) => {
    const rawDt = Math.min(0.05, Math.max(0, (ts - this.lastTs) / 1000));
    this.lastTs = ts;

    try {
      if (!this.paused) {
        this.accumulator += rawDt;
        while (this.accumulator >= FIXED_DT) {
          this.step();
          this.accumulator -= FIXED_DT;
        }
      }
      this.render();
    } catch (err) {
      console.error('Fight engine frame error:', err);
    } finally {
      this.rafId = requestAnimationFrame(this.loop);
    }
  };

  private step() {
    this.frame++;
    this.updateWeather();
    this.updateParticles();

    // Always decay WebGL post-process FX smoothly
    this.chromaStrength *= 0.84;
    if (this.chromaStrength < 0.001) this.chromaStrength = 0;
    this.screenFlash *= 0.80;
    if (this.screenFlash < 0.005) this.screenFlash = 0;

    // Super flash cinematic freeze
    if (this.superFlashFrames > 0) {
      this.superFlashFrames--;
      this.screenShake = Math.max(this.screenShake * 0.9, 4);
      this.chromaStrength = Math.max(this.chromaStrength, this.superFlashIsSdm ? 0.012 : 0.007);
      if (this.superFlashFrames === 0 && this.phase === 'SUPER_FLASH') {
        this.phase = 'FIGHT';
        if (this.config.mode !== 'TRAINING' && (this.fighters[0].hp <= 0 || this.fighters[1].hp <= 0)) {
          this.triggerKO();
        }
      }
      this.hudEmitTick++;
      if (this.hudEmitTick >= 4) {
        this.hudEmitTick = 0;
        this.emitHud();
      }
      return;
    }

    // Hitstop freeze frames (never block KO_SLOW / ROUND_OVER / MATCH_OVER progression!)
    if (this.hitstopFrames > 0 && this.phase === 'FIGHT') {
      this.hitstopFrames--;
      this.fighters[0].shakeOffset = (Math.random() - 0.5) * (this.fighters[0].flashFrames > 0 ? 12 : 3);
      this.fighters[1].shakeOffset = (Math.random() - 0.5) * (this.fighters[1].flashFrames > 0 ? 12 : 3);
      return;
    } else {
      this.hitstopFrames = 0;
      this.fighters[0].shakeOffset = 0;
      this.fighters[1].shakeOffset = 0;
    }

    // Decay screen shake
    this.screenShake *= 0.84;
    if (this.screenShake < 0.2) this.screenShake = 0;

    // Phase management
    if (this.phase === 'INTRO') {
      this.phaseTimer--;
      if (this.phaseTimer === 34) {
        this.setBanner('LUTE!', '', '#ef4444');
        arcadeAudio.playUiConfirm();
      }
      if (this.phaseTimer <= 0) {
        this.phase = 'FIGHT';
        this.fighters[0].state = 'IDLE';
        this.fighters[1].state = 'IDLE';
        this.setBanner('', '', '#fbbf24');
      }
    } else if (this.phase === 'KO_SLOW') {
      this.phaseTimer--;
      // Slow-mo updates every 3rd frame
      if (this.phaseTimer % 3 === 0) {
        this.updateFightersLogic(true);
        this.enforceArenaBounds();
        this.updateProjectiles();
      }
      if (this.phaseTimer <= 0) {
        this.resolveRoundWinner();
      }
    } else if (this.phase === 'ROUND_OVER') {
      this.phaseTimer--;
      this.updateFightersLogic(true);
      this.enforceArenaBounds();
      if (this.phaseTimer <= 0) {
        this.advanceAfterRound();
      }
    } else if (this.phase === 'FIGHT') {
      // Round Timer
      if (this.config.mode !== 'TRAINING') {
        this.roundTimerTick++;
        if (this.roundTimerTick >= 60) {
          this.roundTimerTick = 0;
          this.roundTimer = Math.max(0, this.roundTimer - 1);
          if (this.roundTimer === 0) {
            this.phase = 'KO_SLOW';
            this.phaseTimer = 70;
            this.setBanner('TEMPO ESGOTADO', '', '#f59e0b');
            arcadeAudio.playKo();
          }
        }
      }

      this.updateFightersLogic(false);
      this.resolvePushCollision();
      this.enforceArenaBounds();
      this.resolveCombatHits();
      this.updateProjectiles();

      // Training mode auto-heal when idle
      if (this.config.mode === 'TRAINING') {
        const opp = this.fighters[1];
        if (opp.state === 'IDLE' || opp.state === 'CROUCH') {
          opp.hp = Math.min(opp.maxHp, opp.hp + 20);
          opp.guard = opp.maxGuard;
        }
        this.fighters[0].power = this.fighters[0].maxPower;
      }

      // Check KO (also guard against any NaN hp corruption)
      for (const f of this.fighters) {
        if (!Number.isFinite(f.hp)) f.hp = 0;
        if (!Number.isFinite(f.power)) f.power = 0;
        if (!Number.isFinite(f.guard)) f.guard = f.maxGuard;
      }
      if (this.config.mode !== 'TRAINING' && (this.fighters[0].hp <= 0 || this.fighters[1].hp <= 0)) {
        this.triggerKO();
      }
    }

    // Update trailing displayHp & camera
    for (const f of this.fighters) {
      if (f.displayHp > f.hp) {
        f.displayHp = Math.max(f.hp, f.displayHp - 5.5);
      } else {
        f.displayHp = f.hp;
      }
      if (f.counterBannerTimer > 0) f.counterBannerTimer--;
      if (f.comboTimer > 0) {
        f.comboTimer--;
        if (f.comboTimer === 0) {
          f.comboCount = 0;
          f.comboDamage = 0;
        }
      }
      if (f.maxModeTimer > 0) {
        f.maxModeTimer--;
      }
      this.updateRibbon(f);
    }

    this.updateCamera();

    this.hudEmitTick++;
    if (this.hudEmitTick >= 2) {
      this.hudEmitTick = 0;
      this.emitHud();
    }
  }

  private triggerKO() {
    this.phase = 'KO_SLOW';
    this.phaseTimer = 78;
    const p1Dead = this.fighters[0].hp <= 0;
    const p2Dead = this.fighters[1].hp <= 0;

    if (p1Dead) {
      this.fighters[0].koDone = true;
      this.fighters[0].state = 'KO';
      this.fighters[0].vx = -this.fighters[0].facing * 9;
      this.fighters[0].vy = -10.5;
    }
    if (p2Dead) {
      this.fighters[1].koDone = true;
      this.fighters[1].state = 'KO';
      this.fighters[1].vx = -this.fighters[1].facing * 9;
      this.fighters[1].vy = -10.5;
    }

    this.screenShake = 18;
    this.chromaStrength = 0.022;
    this.screenFlash = 0.6;
    this.spawnHitBurst((this.fighters[0].x + this.fighters[1].x) / 2, this.stage.floorY - 120, '#ef4444', 32, true);
    this.setBanner(p1Dead && p2Dead ? 'DUPLO K.O.' : 'K.O.!', '', '#ef4444');
    arcadeAudio.playKo();
  }

  private resolveRoundWinner() {
    const f1 = this.fighters[0];
    const f2 = this.fighters[1];
    this.p1PowerCarry = Number.isFinite(f1.power) ? f1.power : 0;
    this.p2PowerCarry = Number.isFinite(f2.power) ? f2.power : 0;

    const p1Ratio = f1.maxHp > 0 ? Math.max(0, f1.hp) / f1.maxHp : 0;
    const p2Ratio = f2.maxHp > 0 ? Math.max(0, f2.hp) / f2.maxHp : 0;

    this.phase = 'ROUND_OVER';
    this.phaseTimer = 115;

    if (p1Ratio > p2Ratio) {
      f1.state = 'VICTORY';
      this.p2Defeated[this.p2Slot] = true;
      this.p1Wins++;
      this.score += 2500 + this.roundTimer * 40 + Math.round(p1Ratio * 1500);
      this.setBanner(`${f1.def.name.toUpperCase()} VENCEU!`, f1.def.quote, '#fbbf24');
    } else if (p2Ratio > p1Ratio) {
      f2.state = 'VICTORY';
      this.p1Defeated[this.p1Slot] = true;
      this.p2Wins++;
      this.setBanner(`${f2.def.name.toUpperCase()} VENCEU!`, f2.def.quote, '#f87171');
    } else {
      // Tie-breaker so Double K.O. / Time-Out draw can never stall the match
      if (f1.totalDamageDealt >= f2.totalDamageDealt) {
        f1.state = 'VICTORY';
        this.p2Defeated[this.p2Slot] = true;
        this.p1Wins++;
        this.setBanner('EMPATE · VANTAGEM P1!', f1.def.quote, '#fbbf24');
      } else {
        f2.state = 'VICTORY';
        this.p1Defeated[this.p1Slot] = true;
        this.p2Wins++;
        this.setBanner('EMPATE · VANTAGEM P2!', f2.def.quote, '#f87171');
      }
    }
    this.emitHud();
  }

  private advanceAfterRound() {
    const is3v3 = this.p1Team.length === 3;
    if (is3v3) {
      if (this.p1Defeated[this.p1Slot]) this.p1Slot++;
      if (this.p2Defeated[this.p2Slot]) this.p2Slot++;

      if (this.p1Slot >= this.p1Team.length || this.p2Slot >= this.p2Team.length) {
        this.finishMatch(this.p2Slot >= this.p2Team.length ? 0 : 1);
        return;
      }
      this.round++;
      this.startRound(true);
    } else {
      if (this.p1Wins >= 2 || this.p2Wins >= 2) {
        this.finishMatch(this.p1Wins >= 2 ? 0 : 1);
        return;
      }
      this.round++;
      this.p1Defeated = [false];
      this.p2Defeated = [false];
      this.startRound(false);
    }
  }

  private finishMatch(winner: 0 | 1 | -1) {
    this.matchWinner = winner;
    this.phase = 'MATCH_OVER';
    const mvpId = winner === 1
      ? this.p2Team[Math.min(this.p2Slot, this.p2Team.length - 1)]
      : this.p1Team[Math.min(this.p1Slot, this.p1Team.length - 1)];

    const result: MatchResult = {
      winner,
      mode: this.config.mode,
      difficulty: this.config.difficulty,
      p1Team: this.p1Team,
      p2Team: this.p2Team,
      mvpId,
      score: this.score,
      maxCombo: this.maxComboGlobal,
      totalDamage: this.totalDamageP1,
      supersUsed: this.supersUsedP1,
      stageId: this.stage.id,
      arcadeStageIndex: this.config.arcadeStageIndex,
      arcadeTotalStages: this.config.arcadeTotalStages,
      bossTier: this.config.bossTier,
      arcadeComplete:
        this.config.mode === 'ARCADE' &&
        winner === 0 &&
        this.config.arcadeStageIndex >= (this.config.arcadeTotalStages ?? 6) - 1,
      timeRemaining: this.roundTimer,
    };

    this.emitHud();
    if (this.matchEndTimeout !== null) window.clearTimeout(this.matchEndTimeout);
    this.matchEndTimeout = window.setTimeout(() => {
      this.matchEndTimeout = null;
      this.config.onMatchEnd(result);
    }, 650);
  }

  private updateFightersLogic(passiveOnly: boolean) {
    const [p1, p2] = this.fighters;

    const p1Raw = this.input.getP1();
    if (this.pendingQuickSlot) {
      p1Raw[this.pendingQuickSlot] = true;
      this.pendingQuickSlot = null;
    }
    const p1Frame = this.p1Buffer.update(p1Raw, p1.facing, this.frame);

    let p2Frame: InputFrame;
    let aiForcedMove: MoveDefinition | null = null;
    if (this.config.mode === 'VERSUS_3V3') {
      p2Frame = this.p2Buffer.update(this.input.getP2(), p2.facing, this.frame);
    } else if (this.config.mode === 'TRAINING') {
      const dummyRaw = this.ai.computeTrainingDummy(p2, p1, this.dummyMode, this.frame);
      p2Frame = this.p2Buffer.update(dummyRaw, p2.facing, this.frame);
    } else {
      const hasProj = this.projectiles.some((pr) => pr.ownerIndex === 0);
      const aiDiff: Difficulty =
        this.config.bossTier === 'FINAL_BOSS'
          ? 'CHEFE'
          : this.config.bossTier === 'SUB_BOSS'
            ? this.config.difficulty === 'CHEFE'
              ? 'CHEFE'
              : 'DIFICIL'
            : this.config.difficulty;
      const aiRaw = this.ai.compute(p2, p1, hasProj, aiDiff);
      aiForcedMove = this.ai.pendingForcedMove;
      p2Frame = this.p2Buffer.update(aiRaw, p2.facing, this.frame);
    }

    this.stepFighter(p1, p2, p1Frame, this.p1Buffer, null, passiveOnly);
    this.stepFighter(p2, p1, p2Frame, this.p2Buffer, aiForcedMove, passiveOnly);

    // Auto face opponent when grounded and neutral
    for (const [me, opp] of [[p1, p2], [p2, p1]] as [FighterRuntime, FighterRuntime][]) {
      if (
        me.y === 0 &&
        (me.state === 'IDLE' || me.state === 'CROUCH' || me.state === 'WALK_F' || me.state === 'WALK_B')
      ) {
        if (Math.abs(opp.x - me.x) > 8) {
          me.facing = opp.x >= me.x ? 1 : -1;
        }
      }
    }
  }

  private stepFighter(
    me: FighterRuntime,
    opp: FighterRuntime,
    inp: InputFrame,
    buf: PlayerInputBuffer,
    aiForcedMove: MoveDefinition | null,
    passiveOnly: boolean,
  ) {
    me.stateFrame++;
    if (me.flashFrames > 0) me.flashFrames--;
    if (me.invincibleFrames > 0) me.invincibleFrames--;
    if (me.wakeupInvuln > 0) me.wakeupInvuln--;
    if (me.moveHitCooldown > 0) me.moveHitCooldown--;

    // Slow guard recovery when not blocking
    if (me.state !== 'BLOCK' && me.state !== 'GUARD_CRUSH' && me.guard < me.maxGuard) {
      me.guard = Math.min(me.maxGuard, me.guard + 0.08);
    }

    // Apply physics if airborne or sliding
    me.x += me.vx;
    me.y += me.vy;

    if (me.y < 0 || me.vy < 0 || me.vy > 0) {
      if (me.y < 0 || me.vy < 0) {
        me.vy += me.def.gravity;
      }
      if (me.y >= 0 && me.vy >= 0) {
        me.y = 0;
        // Ground bounce check!
        if (me.state === 'HITSTUN' && me.groundBounced === false && me.vy > 11 && me.juggleCount > 0) {
          me.groundBounced = true;
          me.vy = -8.2;
          this.screenShake = Math.max(this.screenShake, 8);
          this.spawnSmoke(me.x, this.stage.floorY, 6);
        } else if (me.state === 'HITSTUN' || me.state === 'KO') {
          me.vy = 0;
          me.vx *= 0.45;
          if (me.state !== 'KO') {
            me.state = 'KNOCKDOWN';
            me.stateFrame = 0;
            this.spawnSmoke(me.x, this.stage.floorY, 5);
          }
        } else {
          me.vy = 0;
          me.hasAirAttacked = false;
          if (me.state === 'JUMP' || (me.state === 'ATTACK' && me.currentMove?.airOnly)) {
            me.state = 'IDLE';
            me.currentMove = null;
            me.stateFrame = 0;
            this.spawnSmoke(me.x, this.stage.floorY, 3);
          }
        }
      }
    }

    // Wall clamping & Wall Bounce!
    const leftWall = WALL_PAD;
    const rightWall = STAGE_W - WALL_PAD;
    if (me.x < leftWall) {
      if (me.state === 'HITSTUN' && me.y < 0 && !me.wallBounced && me.vx < -8) {
        me.x = leftWall;
        me.vx = -me.vx * 0.55;
        me.vy = Math.min(me.vy, -8.5);
        me.wallBounced = true;
        this.screenShake = Math.max(this.screenShake, 10);
        this.spawnHitBurst(leftWall, this.stage.floorY + me.y - 90, '#fde68a', 12, false);
      } else {
        me.x = leftWall;
        if (me.vx < 0) me.vx = 0;
      }
    } else if (me.x > rightWall) {
      if (me.state === 'HITSTUN' && me.y < 0 && !me.wallBounced && me.vx > 8) {
        me.x = rightWall;
        me.vx = -me.vx * 0.55;
        me.vy = Math.min(me.vy, -8.5);
        me.wallBounced = true;
        this.screenShake = Math.max(this.screenShake, 10);
        this.spawnHitBurst(rightWall, this.stage.floorY + me.y - 90, '#fde68a', 12, false);
      } else {
        me.x = rightWall;
        if (me.vx > 0) me.vx = 0;
      }
    }

    // Ceiling clamp so nobody can ever launch out of the top of the screen
    if (me.y < MAX_AIR_HEIGHT) {
      me.y = MAX_AIR_HEIGHT;
      if (me.vy < 0) me.vy = 0;
    }

    if (passiveOnly) {
      me.vx *= 0.85;
      return;
    }

    // State-specific updates
    if (me.state === 'HITSTUN') {
      if (me.y >= 0) me.vx *= 0.84;
      me.hitstunFrames--;
      if ((me.hitstunFrames <= 0 && me.y >= 0) || (me.hitstunFrames <= -12 && me.y >= -4)) {
        me.y = 0;
        me.vy = 0;
        me.state = 'IDLE';
        me.stateFrame = 0;
        me.juggleCount = 0;
        me.wallBounced = false;
        me.groundBounced = false;
      }
      return;
    }

    if (me.state === 'GUARD_CRUSH') {
      me.vx *= 0.82;
      if (me.stateFrame >= 42) {
        me.guard = me.maxGuard * 0.65;
        me.state = 'IDLE';
        me.stateFrame = 0;
      }
      return;
    }

    if (me.state === 'BLOCK') {
      me.vx *= 0.82;
      me.blockstunFrames--;

      // Guard Cancel Roll (AB while blocking, costs 1 bar)
      if (inp.pressed.roll && me.power >= 100) {
        me.power -= 100;
        me.state = inp.dir === 4 || inp.dir === 1 ? 'ROLL_B' : 'ROLL_F';
        me.stateFrame = 0;
        me.invincibleFrames = 20;
        this.spawnFloatingText(me.x, this.stage.floorY - 190, 'GUARD CANCEL', '#38bdf8');
        arcadeAudio.playMaxActivate();
        return;
      }
      // Guard Cancel CD Blowback (O while blocking, costs 1 bar)
      if (inp.pressed.cd && me.power >= 100) {
        me.power -= 100;
        const cdMove = me.def.moves.find((m) => m.id === 'st_cd');
        if (cdMove) {
          this.startMove(me, cdMove, true);
          this.spawnFloatingText(me.x, this.stage.floorY - 190, 'COUNTER CD', '#fbbf24');
          arcadeAudio.playMaxActivate();
          return;
        }
      }

      if (me.blockstunFrames <= 0) {
        me.state = inp.down ? 'CROUCH' : 'IDLE';
        me.stateFrame = 0;
      }
      return;
    }

    if (me.state === 'KNOCKDOWN') {
      me.vx *= 0.8;
      // Wakeup Tech Roll!
      if (me.stateFrame >= 6 && me.stateFrame <= 20 && inp.pressed.roll) {
        me.state = inp.dir === 4 || inp.dir === 1 ? 'ROLL_B' : 'ROLL_F';
        me.stateFrame = 0;
        me.invincibleFrames = 20;
        arcadeAudio.playRoll();
        return;
      }
      if (me.stateFrame >= 36) {
        me.state = 'WAKEUP';
        me.stateFrame = 0;
        me.wakeupInvuln = 16;
      }
      return;
    }

    if (me.state === 'WAKEUP') {
      me.vx = 0;
      if (me.stateFrame >= 14) {
        me.state = 'IDLE';
        me.stateFrame = 0;
        me.juggleCount = 0;
        me.wallBounced = false;
        me.groundBounced = false;
      }
      return;
    }

    if (me.state === 'ROLL_F' || me.state === 'ROLL_B') {
      const dir = me.state === 'ROLL_F' ? 1 : -1;
      me.vx = me.stateFrame < 20 ? me.facing * dir * 8.2 : 0;
      if (me.stateFrame >= 24) {
        me.state = 'IDLE';
        me.vx = 0;
        me.stateFrame = 0;
      }
      return;
    }

    if (me.state === 'MAX_ACTIVATE') {
      me.vx = 0;
      if (me.stateFrame >= 18) {
        me.state = 'IDLE';
        me.stateFrame = 0;
      }
      return;
    }

    if (me.state === 'BACKSTEP') {
      me.vx = me.stateFrame < 12 ? -me.facing * 8.6 : 0;
      if (me.stateFrame === 1) me.invincibleFrames = 7;
      if (me.stateFrame >= 16) {
        me.state = 'IDLE';
        me.vx = 0;
        me.stateFrame = 0;
      }
      return;
    }

    if (me.state === 'JUMP_START') {
      if (me.stateFrame >= 3) {
        const isFwd = inp.dir === 9 || inp.dir === 6 || inp.dir === 3;
        const isBack = inp.dir === 7 || inp.dir === 4 || inp.dir === 1;
        const isHop = buf.isHop && !buf.superJumpReady;
        const isSuperJump = buf.superJumpReady;

        me.jumpType = isSuperJump ? 'SUPER_JUMP' : isHop ? 'HOP' : 'NORMAL';
        me.vy = me.def.jumpVelY * (isHop ? 0.72 : isSuperJump ? 1.15 : 1.0);
        const dirMult = isFwd ? 1 : isBack ? -1 : 0;
        me.vx = dirMult * me.facing * me.def.jumpVelX * (isSuperJump ? 1.28 : 1.0);
        me.y = -2;
        me.state = 'JUMP';
        me.stateFrame = 0;
        me.hasAirAttacked = false;
        arcadeAudio.playJump();
      }
      return;
    }

    if (me.state === 'ATTACK') {
      const m = me.currentMove;
      if (!m) {
        me.state = 'IDLE';
        return;
      }
      // Velocity bursts
      if (me.stateFrame === m.startup && m.moveVelX) {
        me.vx = me.facing * m.moveVelX;
      } else if (me.y === 0 && me.stateFrame > m.startup + m.active) {
        me.vx *= 0.8;
      }
      if (me.stateFrame === m.startup && m.moveVelY) {
        me.vy = m.moveVelY;
        me.y = Math.min(me.y, -2);
      }
      if (m.invincibleFrames && me.stateFrame >= m.invincibleFrames[0] && me.stateFrame <= m.invincibleFrames[1]) {
        me.invincibleFrames = 2;
      }

      // Teleport cross-up execution at startup end
      if (m.isTeleport && me.stateFrame === m.startup) {
        const originY = this.stage.floorY + me.y - 95;
        this.spawnHitBurst(me.x, originY, m.effectColor, 26, true);
        this.spawnHitBurst(me.x, originY, '#ffffff', 12, false);
        this.spawnSmoke(me.x, this.stage.floorY, 7);
        me.x = opp.x + opp.facing * 125;
        this.enforceArenaBounds();
        me.facing = opp.x >= me.x ? 1 : -1;
        this.spawnHitBurst(me.x, originY, m.effectColor, 26, true);
        this.spawnHitBurst(me.x, originY, '#c084fc', 14, true);
        this.spawnSmoke(me.x, this.stage.floorY, 7);
        arcadeAudio.playRoll();
      }

      // Spawn projectile at startup end with magical burst
      if (m.projectile && me.stateFrame === m.startup) {
        this.spawnProjectile(me, m);
        this.spawnHitBurst(me.x + me.facing * 62, this.stage.floorY + me.y + m.projectile.heightOffset, m.projectile.secondaryColor, 14, false);
        arcadeAudio.playFireball();
      }

      // Extravagant magical sparks while casting Specials / Supers / NEO MAX!
      if (
        (m.type === 'SUPER_DM' || m.type === 'SUPER_SDM' || m.type === 'SUPER_NEO') &&
        me.stateFrame >= m.startup &&
        me.stateFrame < m.startup + m.active &&
        me.stateFrame % 4 === 0
      ) {
        const bx = me.x + me.facing * (m.hitbox.x + Math.random() * Math.max(80, m.hitbox.w));
        const by = this.stage.floorY + me.y + m.hitbox.y + Math.random() * Math.max(80, m.hitbox.h);
        this.spawnHitBurst(bx, by, m.effectColor, m.type === 'SUPER_NEO' ? 12 : 7, m.type === 'SUPER_NEO');
      }

      // Rekka Follow-Up Chain! (works on hit, block, or whiff with LP, HP, or SP3/R!)
      if (m.rekkaNextId && me.stateFrame >= m.startup + 2 && me.stateFrame < m.startup + m.active + Math.min(14, m.recovery)) {
        if (inp.pressed.lp || inp.pressed.hp || inp.pressed.sp3) {
          const nextRekka = me.def.moves.find((mv) => mv.id === m.rekkaNextId);
          if (nextRekka) {
            this.spawnFloatingText(me.x, this.stage.floorY + me.y - 195, `CADEIA ${nextRekka.rekkaStage ?? ''}/3!`, '#fb923c');
            this.startMove(me, nextRekka, false);
            return;
          }
        }
      }

      // KOF XIV/XV Authentic RUSH COMBO! (LP -> LP -> LP -> LP chains automatically on hit!)
      if (me.moveHitConnected && inp.pressed.lp && me.stateFrame >= m.startup) {
        let rushNext: MoveDefinition | undefined;
        let rushLabel = 'RUSH!';
        if (m.id === 'st_lp_c') {
          rushNext = me.def.moves.find((mv) => mv.id === 'cmd_fwd_lp');
        } else if (m.id === 'cmd_fwd_lp') {
          rushNext = me.def.moves.find((mv) => mv.id === 'sp_rekka_1');
          rushLabel = 'RUSH → CADEIA!';
        } else if (m.id === 'sp_rekka_3' && (me.power >= 100 || this.config.mode === 'TRAINING')) {
          rushNext = me.def.moves.find((mv) => mv.type === 'SUPER_DM' && mv.id !== 'dm_rush');
          rushLabel = 'SUPER CANCEL!';
        }
        if (rushNext) {
          this.spawnFloatingText(me.x, this.stage.floorY + me.y - 210, rushLabel, rushNext.type === 'SUPER_DM' ? '#38bdf8' : '#fde047');
          this.startMove(me, rushNext, false);
          return;
        }
      }

      // Cancel Tree! Super Cancel, Dream Cancel, MAX Free Cancel & Normal->Command->Special
      const canCancel = me.moveHitConnected || (me.maxModeTimer > 0 && m.type === 'SPECIAL');
      if (canCancel && me.stateFrame >= m.startup) {
        const nextMove = this.pickTriggeredMove(me, opp, inp, buf, aiForcedMove, true);
        if (nextMove) {
          const allowed = m.cancelInto?.includes(nextMove.type) ||
            (me.maxModeTimer > 0 && m.type === 'SPECIAL' && (nextMove.type === 'SPECIAL' || nextMove.type === 'SUPER_DM' || nextMove.type === 'SUPER_SDM' || nextMove.type === 'SUPER_NEO'));
          if (allowed && nextMove.id !== m.id) {
            const isDreamCancel = (m.type === 'SUPER_DM' || m.type === 'SUPER_SDM') && (nextMove.type === 'SUPER_SDM' || nextMove.type === 'SUPER_NEO');
            const isSuperCancel = m.type === 'SPECIAL' && (nextMove.type === 'SUPER_DM' || nextMove.type === 'SUPER_SDM' || nextMove.type === 'SUPER_NEO');
            const isMaxCancel = m.type === 'SPECIAL' && nextMove.type === 'SPECIAL' && me.maxModeTimer > 0;
            if (isDreamCancel) {
              this.spawnFloatingText(me.x, this.stage.floorY + me.y - 215, 'DREAM CANCEL!', '#fde047');
              this.screenShake = Math.max(this.screenShake, 12);
            } else if (isSuperCancel) {
              this.spawnFloatingText(me.x, this.stage.floorY + me.y - 215, 'SUPER CANCEL!', '#38bdf8');
              this.screenShake = Math.max(this.screenShake, 10);
            } else if (isMaxCancel) {
              this.spawnFloatingText(me.x, this.stage.floorY + me.y - 205, 'MAX CANCEL!', '#fbbf24');
            }
            this.startMove(me, nextMove, false);
            return;
          }
        }
      }

      const rawTotal = m.startup + m.active + m.recovery;
      const totalFrames = Number.isFinite(rawTotal) && rawTotal > 0 ? rawTotal : 20;
      if (me.stateFrame >= totalFrames) {
        me.state = me.y < 0 ? 'JUMP' : 'IDLE';
        me.currentMove = null;
        me.stateFrame = 0;
        me.invincibleFrames = 0;
        if (me.y === 0) me.vx = 0;
      }
      return;
    }

    // Can activate MAX Mode from neutral
    if (inp.pressed.max && me.power >= 100 && me.maxModeTimer <= 0 && me.y === 0) {
      me.power -= 100;
      me.maxModeTimer = me.maxModeDuration;
      me.state = 'MAX_ACTIVATE';
      me.stateFrame = 0;
      this.screenShake = Math.max(this.screenShake, 8);
      this.spawnHitBurst(me.x, this.stage.floorY - 105, '#fbbf24', 24, true);
      this.spawnFloatingText(me.x, this.stage.floorY - 210, 'MODO MAX!', '#fde047');
      arcadeAudio.playMaxActivate();
      return;
    }

    // Roll from neutral grounded
    if (inp.pressed.roll && me.y === 0) {
      me.state = inp.dir === 4 || inp.dir === 1 ? 'ROLL_B' : 'ROLL_F';
      me.stateFrame = 0;
      me.invincibleFrames = 18;
      arcadeAudio.playRoll();
      return;
    }

    // Check attack / special / super inputs
    const triggeredMove = this.pickTriggeredMove(me, opp, inp, buf, aiForcedMove, false);
    if (triggeredMove) {
      this.startMove(me, triggeredMove, false);
      return;
    }

    // Air state stays in jump
    if (me.y < 0) return;

    // Grounded movement
    if (inp.dir === 7 || inp.dir === 8 || inp.dir === 9) {
      me.state = 'JUMP_START';
      me.stateFrame = 0;
      return;
    }
    if (buf.dashForwardTriggered) {
      me.state = 'RUN';
      me.stateFrame = 0;
      this.spawnSmoke(me.x, this.stage.floorY, 4);
      return;
    }
    if (buf.dashBackTriggered) {
      me.state = 'BACKSTEP';
      me.stateFrame = 0;
      this.spawnSmoke(me.x, this.stage.floorY, 3);
      return;
    }

    if (inp.dir === 1 || inp.dir === 2 || inp.dir === 3) {
      me.state = 'CROUCH';
      me.vx = 0;
      return;
    }

    if (inp.dir === 6) {
      if (me.state === 'RUN') {
        me.vx = me.facing * me.def.runSpeed;
      } else {
        me.state = 'WALK_F';
        me.vx = me.facing * me.def.walkForwardSpeed;
      }
      return;
    }

    if (inp.dir === 4) {
      me.state = 'WALK_B';
      me.vx = -me.facing * me.def.walkBackSpeed;
      return;
    }

    me.state = 'IDLE';
    me.vx = 0;
  }

  private pickTriggeredMove(
    me: FighterRuntime,
    opp: FighterRuntime,
    inp: InputFrame,
    buf: PlayerInputBuffer,
    aiForcedMove: MoveDefinition | null,
    isCancel: boolean,
  ): MoveDefinition | null {
    if (aiForcedMove) {
      if (aiForcedMove.type === 'SUPER_NEO') {
        const canNeo = me.power >= 300 || (me.maxModeTimer > 0 && me.hp / me.maxHp <= 0.35 && me.power >= 100);
        if (!canNeo) return null;
      }
      if (aiForcedMove.type === 'SUPER_SDM' && (me.power < 200 || me.maxModeTimer <= 0)) return null;
      if (aiForcedMove.type === 'SUPER_DM' && me.power < 100) return null;
      return aiForcedMove;
    }

    const moves = me.def.moves;
    const isAir = me.y < 0;
    const isCrouch = inp.down;
    const isFwd = inp.dir === 6 || inp.dir === 3;
    const dist = Math.abs(opp.x - me.x);

    const anyQuick =
      inp.pressed.sp1 ||
      inp.pressed.sp2 ||
      inp.pressed.sp3 ||
      inp.pressed.dm1 ||
      inp.pressed.dm2 ||
      inp.pressed.neo;
    const anyAttack =
      anyQuick || inp.pressed.lp || inp.pressed.lk || inp.pressed.hp || inp.pressed.hk || inp.pressed.cd;
    if (!anyAttack) return null;

    // Quick-Cast Slots (Q/E/R = 3 Specials, Z/X/C = 3 Hypers — works from neutral AND cancels!)
    if (anyQuick) {
      const neoMove = moves.find((m) => m.type === 'SUPER_NEO');
      const sdmMove = moves.find((m) => m.type === 'SUPER_SDM');
      const dm1Move = moves.find((m) => m.type === 'SUPER_DM' && m.id !== 'dm_rush');
      const dm2Move = moves.find((m) => m.id === 'dm_rush');
      const canNeo =
        me.power >= 300 ||
        (me.maxModeTimer > 0 && me.hp / me.maxHp <= 0.35 && me.power >= 100) ||
        this.config.mode === 'TRAINING';
      const canSdm = (me.power >= 200 && me.maxModeTimer > 0) || (this.config.mode === 'TRAINING' && me.maxModeTimer > 0);
      const canDm = me.power >= 100 || this.config.mode === 'TRAINING';

      if (inp.pressed.neo) {
        if (neoMove && canNeo) {
          buf.clearMotion();
          return neoMove;
        }
        if (sdmMove && canSdm) {
          buf.clearMotion();
          return sdmMove;
        }
        if (dm1Move && canDm) {
          buf.clearMotion();
          return dm1Move;
        }
      }
      if (inp.pressed.dm2 && dm2Move && canDm) {
        buf.clearMotion();
        return dm2Move;
      }
      if (inp.pressed.dm1 && dm1Move && canDm) {
        buf.clearMotion();
        return dm1Move;
      }
      if (inp.pressed.sp1) {
        const sp1 = isAir
          ? moves.find((m) => m.isAirSpecial) ?? moves.find((m) => m.id === 'sp_qcf')
          : moves.find((m) => m.id === 'sp_qcf');
        if (sp1) {
          buf.clearMotion();
          return sp1;
        }
      }
      if (inp.pressed.sp2) {
        const sp2 = moves.find((m) => m.id === 'sp_dp') ?? moves.find((m) => m.id === 'sp_qcf_k');
        if (sp2) {
          buf.clearMotion();
          return sp2;
        }
      }
      if (inp.pressed.sp3) {
        const sp3 = isAir
          ? moves.find((m) => m.isAirSpecial) ?? moves.find((m) => m.id === 'sp_rekka_1')
          : moves.find((m) => m.id === 'sp_rekka_1') ?? moves.find((m) => m.id === 'sp_qcb');
        if (sp3) {
          buf.clearMotion();
          return sp3;
        }
      }
    }

    const isDD = !isAir && buf.matchMotion('DD', this.frame);

    // 0. NEO MAX / HIDDEN SUPER (↓↓ + CD, 3 bars OR MAX Mode + HP <= 35%)
    const neoMax = moves.find((m) => m.type === 'SUPER_NEO');
    const canNeoMax = me.power >= 300 || (me.maxModeTimer > 0 && me.hp / me.maxHp <= 0.35 && me.power >= 100) || this.config.mode === 'TRAINING';
    if (neoMax && !isAir && canNeoMax && isDD && inp.pressed.cd) {
      buf.clearMotion();
      return neoMax;
    }

    // 1. SDM (MAX + 2 bars, ↓↙←↓↙← + HP)
    const sdm = moves.find((m) => m.type === 'SUPER_SDM');
    if (sdm && (me.power >= 200 && me.maxModeTimer > 0 || this.config.mode === 'TRAINING' && me.maxModeTimer > 0) && !isAir) {
      if (
        (this.config.controlScheme === 'SIMPLE' && inp.pressed.cd && inp.dir === 4) ||
        (inp.pressed.hp && buf.matchMotion('QCB2', this.frame))
      ) {
        buf.clearMotion();
        return sdm;
      }
    }

    // 2. DM2 (dm_rush, ↓↙←↓↙← + LK/HK, 1 bar)
    const dmRush = moves.find((m) => m.id === 'dm_rush');
    if (dmRush && (me.power >= 100 || this.config.mode === 'TRAINING') && !isAir) {
      if (
        (this.config.controlScheme === 'SIMPLE' && inp.pressed.cd && inp.dir === 4) ||
        ((inp.pressed.hk || inp.pressed.lk) && buf.matchMotion('QCB2', this.frame))
      ) {
        buf.clearMotion();
        return dmRush;
      }
    }

    // 3. DM1 (1 bar, ↓↘→↓↘→ + LP/HP/HK)
    const dm = moves.find((m) => m.type === 'SUPER_DM' && m.id !== 'dm_rush');
    if (dm && (me.power >= 100 || this.config.mode === 'TRAINING') && !isAir) {
      if (
        (this.config.controlScheme === 'SIMPLE' && inp.pressed.cd && isFwd) ||
        ((inp.pressed.hp || inp.pressed.hk || inp.pressed.lp) && buf.matchMotion('QCF2', this.frame))
      ) {
        buf.clearMotion();
        return dm;
      }
    }

    // 4. Specials (Air Specials, HCF, Counter Stance, Teleport, Rekka, QCF+P/K, DP+P/K, QCB+K)
    if (isAir) {
      const spAir = moves.find((m) => m.isAirSpecial);
      if (spAir) {
        if (
          (this.config.controlScheme === 'SIMPLE' && inp.down && inp.pressed.hk) ||
          buf.matchMotion('QCB', this.frame)
        ) {
          buf.clearMotion();
          return spAir;
        }
      }
      // 4b. Air Blowback CD
      if (inp.pressed.cd) {
        return moves.find((m) => m.id === 'air_cd') || moves.find((m) => m.id === 'st_cd') || null;
      }
      // 4c. Air Normals
      if (me.hasAirAttacked) return null;
      if (inp.pressed.hp) return moves.find((m) => m.id === 'air_hp') || null;
      if (inp.pressed.hk) return moves.find((m) => m.id === 'air_hk') || null;
      if (inp.pressed.lp) return moves.find((m) => m.id === 'air_lp') || null;
      if (inp.pressed.lk) return moves.find((m) => m.id === 'air_lk') || null;
      return null;
    }

    const spCounter = moves.find((m) => m.isCounterStance);
    const spTeleport = moves.find((m) => m.isTeleport);
    const spRekka = moves.find((m) => m.id === 'sp_rekka_1');
    const spHcf = moves.find((m) => m.id === 'sp_hcf');
    const spDp = moves.find((m) => m.id === 'sp_dp');
    const spDpK = moves.find((m) => m.id === 'sp_dp_k') ?? spDp;
    const spQcf = moves.find((m) => m.id === 'sp_qcf');
    const spQcfK = moves.find((m) => m.id === 'sp_qcf_k') ?? spQcf;
    const spQcbKick = moves.find((m) => m.id === 'sp_qcb') ?? spRekka;

    // Double-down tactical specials
    if (isDD) {
      if (spCounter && (inp.pressed.lp || inp.pressed.hp)) {
        buf.clearMotion();
        return spCounter;
      }
      if (spTeleport && (inp.pressed.lk || inp.pressed.hk)) {
        buf.clearMotion();
        return spTeleport;
      }
    }

    // Half-circle-forward signature special (Command Grab / Armor Charge / Super Wave)
    if (spHcf && buf.matchMotion('HCF', this.frame)) {
      buf.clearMotion();
      return spHcf;
    }

    if (this.config.controlScheme === 'SIMPLE') {
      if (spDp && inp.pressed.cd && isCrouch) return spDp;
      if (spHcf && inp.pressed.lk && inp.dir === 4 && !isCancel) return spHcf;
      if (spQcf && inp.pressed.lp && isFwd && !isCancel) return spQcf;
      if (spQcfK && inp.pressed.hk && isFwd && !isCancel) return spQcfK;
      if (spDpK && inp.pressed.lk && isCrouch && !isCancel) return spDpK;
      if (spRekka && inp.pressed.hp && inp.dir === 4) return spRekka;
      if (spQcbKick && inp.pressed.hk && inp.dir === 4) return spQcbKick;
      if (spCounter && inp.pressed.lp && inp.dir === 4 && !isCancel) return spCounter;
    }

    if (buf.matchMotion('DP', this.frame)) {
      if (spDpK && (inp.pressed.lk || inp.pressed.hk)) {
        buf.clearMotion();
        return spDpK;
      }
      if (spDp && (inp.pressed.lp || inp.pressed.hp)) {
        buf.clearMotion();
        return spDp;
      }
    }
    if (buf.matchMotion('QCF', this.frame)) {
      if (spQcfK && (inp.pressed.lk || inp.pressed.hk)) {
        buf.clearMotion();
        return spQcfK;
      }
      if (spQcf && (inp.pressed.lp || inp.pressed.hp)) {
        buf.clearMotion();
        return spQcf;
      }
    }
    if (buf.matchMotion('QCB', this.frame)) {
      if (spRekka && (inp.pressed.lp || inp.pressed.hp)) {
        buf.clearMotion();
        return spRekka;
      }
      if (spQcbKick && (inp.pressed.lk || inp.pressed.hk)) {
        buf.clearMotion();
        return spQcbKick;
      }
    }

    // 5. Close Throws (Forward HP & Back HK switching sides!)
    if (!isCancel && dist <= 94 && opp.y === 0) {
      if (inp.pressed.hp && (isFwd || inp.dir === 4)) {
        const thr = moves.find((m) => m.id === 'throw');
        if (thr) return thr;
      }
      if (inp.pressed.hk && inp.dir === 4) {
        const backThr = moves.find((m) => m.id === 'throw_hk');
        if (backThr) return backThr;
      }
    }

    // 6. Ground Blowback CD
    if (inp.pressed.cd) {
      return moves.find((m) => m.id === 'st_cd') || null;
    }

    // 7. Command Normals (↘ + HK Slide, → + HP Overhead, → + LP Target Strike)
    if (inp.dir === 3 && inp.pressed.hk) {
      const slide = moves.find((m) => m.commandSlide);
      if (slide) return slide;
    }
    if (inp.dir === 6 && inp.pressed.hp) {
      const cmd = moves.find((m) => m.commandForward);
      if (cmd) return cmd;
    }
    if (inp.dir === 6 && inp.pressed.lp) {
      const cmdLp = moves.find((m) => m.commandForwardLp);
      if (cmdLp) return cmdLp;
    }

    // 8. Crouching Normals
    if (isCrouch) {
      if (inp.pressed.lp) return moves.find((m) => m.id === 'cr_lp') || null;
      if (inp.pressed.lk) return moves.find((m) => m.id === 'cr_lk') || null;
      if (inp.pressed.hp) return moves.find((m) => m.id === 'cr_hp') || null;
      if (inp.pressed.hk) return moves.find((m) => m.id === 'cr_hk') || null;
    }

    // 9. Standing Normals (Proximity Close Normals when dist <= 118, Far otherwise!)
    const isClose = dist <= 118;
    if (inp.pressed.lp) {
      return (isClose && moves.find((m) => m.id === 'st_lp_c')) || moves.find((m) => m.id === 'st_lp') || null;
    }
    if (inp.pressed.lk) {
      return (isClose && moves.find((m) => m.id === 'st_lk_c')) || moves.find((m) => m.id === 'st_lk') || null;
    }
    if (inp.pressed.hp) {
      return (isClose && moves.find((m) => m.id === 'st_hp_c')) || moves.find((m) => m.id === 'st_hp') || null;
    }
    if (inp.pressed.hk) {
      return (isClose && moves.find((m) => m.id === 'st_hk_c')) || moves.find((m) => m.id === 'st_hk') || null;
    }

    return null;
  }

  private startMove(me: FighterRuntime, move: MoveDefinition, isGuardCancel: boolean) {
    if (move.type === 'SUPER_DM' || move.type === 'SUPER_SDM' || move.type === 'SUPER_NEO') {
      const isDesperationNeo = move.type === 'SUPER_NEO' && me.maxModeTimer > 0 && me.hp / me.maxHp <= 0.35;
      const cost = isDesperationNeo ? Math.min(100, me.power) : (move.meterCost ?? 100);
      if (me.power < cost && this.config.mode !== 'TRAINING') return;
      if (this.config.mode !== 'TRAINING') {
        me.power = Math.max(0, me.power - cost);
        if (isDesperationNeo) me.maxModeTimer = 0;
      }
      me.superCount++;
      if (me.playerIndex === 0) this.supersUsedP1++;

      // Trigger cinematic Super Flash!
      this.superFlashFrames = move.type === 'SUPER_NEO' ? 56 : move.type === 'SUPER_SDM' ? 48 : 34;
      this.superFlashOwner = me.playerIndex;
      this.superFlashIsSdm = move.type === 'SUPER_SDM' || move.type === 'SUPER_NEO';
      this.superFlashMoveName = move.name;
      this.phase = 'SUPER_FLASH';
      const pCtx = this.superFlashPortraitCanvas.getContext('2d');
      if (pCtx) {
        drawFighterPortrait(pCtx, me.def, 260, 260, me.playerIndex === 1);
      }
      arcadeAudio.playSuperFlash(this.superFlashIsSdm);
      this.chromaStrength = Math.max(this.chromaStrength, move.type === 'SUPER_NEO' ? 0.022 : 0.014);
      this.screenFlash = Math.max(this.screenFlash, move.type === 'SUPER_NEO' ? 0.52 : 0.35);
      this.spawnHitBurst(me.x, this.stage.floorY - 120, move.effectColor, move.type === 'SUPER_NEO' ? 48 : 34, true);
      if (move.type === 'SUPER_NEO') {
        this.screenShake = Math.max(this.screenShake, 18);
      }
    } else if (!isGuardCancel) {
      arcadeAudio.playWhoosh(move.type !== 'NORMAL' || move.button === 'HP' || move.button === 'HK');
    }

    me.state = 'ATTACK';
    me.currentMove = move;
    me.stateFrame = 0;
    me.moveHitConnected = false;
    me.moveHitsDone = 0;
    me.moveHitCooldown = 0;
    if (me.y === 0) me.vx = 0;
    if (move.airOnly) me.hasAirAttacked = true;
    me.power = Math.min(me.maxPower, me.power + (move.type === 'SPECIAL' ? 6 : 0));
  }

  private resolvePushCollision() {
    const [p1, p2] = this.fighters;
    if (p1.state === 'ROLL_F' || p1.state === 'ROLL_B' || p2.state === 'ROLL_F' || p2.state === 'ROLL_B') return;
    if (Math.abs(p1.y - p2.y) > 135) return;

    const minDist = 68;
    const dx = p2.x - p1.x;
    const absDx = Math.abs(dx);
    if (absDx < minDist) {
      const push = (minDist - absDx) * 0.5;
      const dir = dx >= 0 ? 1 : -1;
      p1.x = Math.max(WALL_PAD, Math.min(STAGE_W - WALL_PAD, p1.x - dir * push));
      p2.x = Math.max(WALL_PAD, Math.min(STAGE_W - WALL_PAD, p2.x + dir * push));
    }
  }

  private enforceArenaBounds() {
    const [p1, p2] = this.fighters;

    // Guard against any NaN/Infinity physics corruption
    for (const f of this.fighters) {
      if (!Number.isFinite(f.x)) f.x = STAGE_W / 2 + (f.playerIndex === 0 ? -180 : 180);
      if (!Number.isFinite(f.y)) f.y = 0;
      if (!Number.isFinite(f.vx)) f.vx = 0;
      if (!Number.isFinite(f.vy)) f.vy = 0;
      f.x = Math.max(WALL_PAD, Math.min(STAGE_W - WALL_PAD, f.x));
      if (f.y > 0) {
        f.y = 0;
        if (f.vy > 0) f.vy = 0;
      } else if (f.y < MAX_AIR_HEIGHT) {
        f.y = MAX_AIR_HEIGHT;
        if (f.vy < 0) f.vy = 0;
      }
    }

    // Classic KOF hard separation limit so both fighters NEVER leave the screen!
    const dist = p2.x - p1.x;
    const absDist = Math.abs(dist);
    if (absDist > MAX_FIGHTER_DIST) {
      const mid = (p1.x + p2.x) * 0.5;
      const half = MAX_FIGHTER_DIST * 0.5;
      if (dist >= 0) {
        p1.x = mid - half;
        p2.x = mid + half;
      } else {
        p1.x = mid + half;
        p2.x = mid - half;
      }
      // Also zero outward velocity
      if (dist >= 0) {
        if (p1.vx < 0) p1.vx = 0;
        if (p2.vx > 0) p2.vx = 0;
      } else {
        if (p1.vx > 0) p1.vx = 0;
        if (p2.vx < 0) p2.vx = 0;
      }
    }

    // Clamp to current visible camera viewport edges as a final safety guarantee
    const halfView = (LOGICAL_W / 2) / this.camZoom;
    const minVisX = Math.max(WALL_PAD, this.camX - halfView + SCREEN_EDGE_PAD);
    const maxVisX = Math.min(STAGE_W - WALL_PAD, this.camX + halfView - SCREEN_EDGE_PAD);
    for (const f of this.fighters) {
      if (f.x < minVisX) {
        f.x = minVisX;
        if (f.vx < 0) f.vx = 0;
      } else if (f.x > maxVisX) {
        f.x = maxVisX;
        if (f.vx > 0) f.vx = 0;
      }
    }
  }

  private resolveCombatHits() {
    this.checkAttackHit(this.fighters[0], this.fighters[1]);
    this.checkAttackHit(this.fighters[1], this.fighters[0]);
  }

  private checkAttackHit(att: FighterRuntime, def: FighterRuntime) {
    if (this.phase !== 'FIGHT') return;
    if (att.state !== 'ATTACK' || !att.currentMove || def.hp <= 0) return;
    const m = att.currentMove;
    if (m.isTeleport || m.isCounterStance) return;
    if (att.stateFrame < m.startup || att.stateFrame >= m.startup + m.active) return;

    const maxHits = m.multiHit ?? 1;
    if (att.moveHitsDone >= maxHits || att.moveHitCooldown > 0) return;

    // Grab logic (supports forward throw & side-switching back throw!)
    if (m.isGrab) {
      const dist = Math.abs(def.x - att.x);
      if (dist <= (m.grabRange ?? 90) && def.y === 0 && def.state !== 'KNOCKDOWN' && def.state !== 'HITSTUN' && def.wakeupInvuln <= 0) {
        if (m.isBackThrow) {
          def.x = att.x - att.facing * 72;
          att.facing = att.facing === 1 ? -1 : 1;
          def.facing = -att.facing as 1 | -1;
          this.enforceArenaBounds();
        }
        this.applyHit(att, def, m, false, true);
        att.moveHitsDone = maxHits;
        att.moveHitConnected = true;
      }
      return;
    }

    const hb = m.hitbox;
    const hx1 = att.facing === 1 ? att.x + hb.x : att.x - hb.x - hb.w;
    const hx2 = hx1 + hb.w;
    const hy1 = this.stage.floorY + att.y + hb.y;
    const hy2 = hy1 + hb.h;

    const hurtH = def.state === 'CROUCH' ? 118 : 182;
    const dx1 = def.x - 36;
    const dx2 = def.x + 36;
    const dy1 = this.stage.floorY + def.y - hurtH;
    const dy2 = this.stage.floorY + def.y;

    const overlaps = hx1 < dx2 && hx2 > dx1 && hy1 < dy2 && hy2 > dy1;
    if (!overlaps) return;

    // KOF Counter Stance / Parry check (checked BEFORE invincibility early return!)
    if (
      def.state === 'ATTACK' &&
      def.currentMove?.isCounterStance &&
      def.stateFrame >= def.currentMove.startup &&
      def.stateFrame < def.currentMove.startup + def.currentMove.active
    ) {
      const counterMove = def.currentMove;
      this.spawnFloatingText(def.x, this.stage.floorY + def.y - 210, 'CONTRA-ATAQUE!', '#38bdf8');
      this.spawnHitBurst((att.x + def.x) * 0.5, this.stage.floorY + def.y - 115, '#38bdf8', 28, true);
      arcadeAudio.playMaxActivate();
      this.screenShake = Math.max(this.screenShake, 14);
      att.moveHitsDone = maxHits;
      att.moveHitConnected = false;
      this.applyHit(def, att, counterMove, false, false);
      def.moveHitConnected = true;
      this.hitstopFrames = 10;
      return;
    }

    if (def.invincibleFrames > 0 || def.wakeupInvuln > 0 || def.state === 'KNOCKDOWN' || def.state === 'KO') return;

    // Check if defender is blocking
    const isHoldingBack =
      def.state === 'WALK_B' ||
      def.state === 'BLOCK' ||
      (def.state === 'CROUCH' && ((def.facing === 1 && this.getRawLeft(def)) || (def.facing === -1 && this.getRawRight(def))));

    const canBlockHeight =
      m.hitHeight === 'MID' ||
      (m.hitHeight === 'LOW' && def.state === 'CROUCH') ||
      (m.hitHeight === 'HIGH' && def.state !== 'CROUCH');

    const blocked = isHoldingBack && canBlockHeight && def.y === 0;

    this.applyHit(att, def, m, blocked, false);
    att.moveHitsDone++;
    att.moveHitConnected = true;
    att.moveHitCooldown = Math.max(4, Math.floor(m.active / (maxHits + 0.4)));
  }

  private getRawLeft(f: FighterRuntime): boolean {
    if (f.playerIndex === 0) return this.input.getP1().left;
    return this.config.mode === 'VERSUS_3V3' ? this.input.getP2().left : false;
  }
  private getRawRight(f: FighterRuntime): boolean {
    if (f.playerIndex === 0) return this.input.getP1().right;
    return this.config.mode === 'VERSUS_3V3' ? this.input.getP2().right : false;
  }

  private applyHit(
    att: FighterRuntime,
    def: FighterRuntime,
    m: MoveDefinition,
    blocked: boolean,
    isGrab: boolean,
  ) {
    const impactX = (att.x + def.x) * 0.5;
    const impactY = this.stage.floorY + Math.min(att.y, def.y) - 105;

    if (blocked && !isGrab) {
      def.state = 'BLOCK';
      def.blockstunFrames = m.blockstun;
      def.flashFrames = 4;
      def.vx = att.facing * Math.max(4, m.knockbackX * 0.6);
      def.guard = Math.max(0, def.guard - m.guardDamage);

      const chip = m.chipDamage ?? 0;
      if (chip > 0 && def.hp > chip) def.hp -= chip;
      att.power = Math.min(att.maxPower, att.power + Math.round(m.meterGain * 0.5));
      def.power = Math.min(def.maxPower, def.power + 6);
      this.hitstopFrames = Math.max(3, m.hitstop - 2);
      this.spawnHitBurst(impactX, impactY, '#38bdf8', 10, false);
      arcadeAudio.playBlock();

      // Guard Crush!
      if (def.guard <= 0) {
        def.state = 'GUARD_CRUSH';
        def.stateFrame = 0;
        def.hitstunFrames = 42;
        this.screenShake = 14;
        this.spawnFloatingText(def.x, this.stage.floorY - 210, 'GUARD CRUSH!', '#f43f5e');
        this.spawnHitBurst(def.x, this.stage.floorY - 120, '#f43f5e', 26, true);
        arcadeAudio.playGuardCrush();
      }
      return;
    }

    // Counter hit detection
    const isCounter = def.state === 'ATTACK' && !isGrab && def.currentMove && def.stateFrame < def.currentMove.startup + def.currentMove.active;
    const maxBonus = att.maxModeTimer > 0 ? 1.15 : 1.0;
    const bossBonus = att.bossTier === 'FINAL_BOSS' ? 1.18 : att.bossTier === 'SUB_BOSS' ? 1.1 : 1.0;
    const counterBonus = isCounter ? 1.2 : 1.0;
    const scaling = Math.max(0.35, 1 - att.comboCount * 0.08);
    const safeDefense = def.def.defenseMult > 0 && Number.isFinite(def.def.defenseMult) ? def.def.defenseMult : 1;
    const rawDmg = (m.damage * maxBonus * bossBonus * counterBonus * scaling) / safeDefense;
    const dmg = Number.isFinite(rawDmg) ? Math.max(10, Math.round(rawDmg)) : 20;

    def.hp = Number.isFinite(def.hp) ? Math.max(0, def.hp - dmg) : 0;
    def.flashFrames = 6;
    def.currentMove = null;
    def.hitstunFrames = m.hitstun + (isCounter ? 6 : 0);
    def.state = 'HITSTUN';
    def.stateFrame = 0;

    if (m.launches || m.knockdown || def.y < 0 || def.juggleCount > 0) {
      def.vy = Math.min(-6.5, m.knockbackY || -8.5);
      def.y = Math.min(def.y, -4);
      def.juggleCount++;
    }
    def.vx = att.facing * m.knockbackX;

    // Combo & Score
    att.comboCount++;
    att.comboTimer = 55;
    att.comboDamage += dmg;
    att.totalDamageDealt += dmg;
    if (att.comboCount > att.maxComboReached) att.maxComboReached = att.comboCount;
    if (att.playerIndex === 0) {
      this.totalDamageP1 += dmg;
      this.score += dmg * (1 + Math.floor(att.comboCount / 2));
      if (att.comboCount > this.maxComboGlobal) this.maxComboGlobal = att.comboCount;
    }

    // Meter gains (boosted for Sub-Boss & Final Boss!)
    const attMeterMult = att.bossTier === 'FINAL_BOSS' ? 1.55 : att.bossTier === 'SUB_BOSS' ? 1.35 : 1.0;
    const defMeterMult = def.bossTier === 'FINAL_BOSS' ? 1.45 : def.bossTier === 'SUB_BOSS' ? 1.25 : 1.0;
    if (m.type !== 'SUPER_DM' && m.type !== 'SUPER_SDM' && m.type !== 'SUPER_NEO') {
      att.power = Math.min(att.maxPower, att.power + Math.round(m.meterGain * attMeterMult));
    }
    def.power = Math.min(def.maxPower, def.power + Math.round(Math.max(8, Math.round(dmg * 0.16)) * defMeterMult));

    // Hitstop & FX
    const isNeo = m.type === 'SUPER_NEO';
    const isSuper = m.type === 'SUPER_DM' || m.type === 'SUPER_SDM' || isNeo;
    this.hitstopFrames = m.hitstop + (isCounter ? 4 : 0);
    this.screenShake = Math.max(this.screenShake, isNeo ? 20 : isSuper ? 14 : isCounter ? 12 : m.damage >= 75 ? 9 : 4);
    if (isSuper) {
      this.chromaStrength = Math.max(this.chromaStrength, isNeo ? 0.018 : 0.011);
      this.screenFlash = Math.max(this.screenFlash, isNeo ? 0.35 : 0.18);
    } else if (isCounter || m.damage >= 95) {
      this.chromaStrength = Math.max(this.chromaStrength, 0.008);
    }

    if (isCounter) {
      att.counterBannerTimer = 45;
      this.spawnFloatingText(impactX, impactY - 60, 'COUNTER!', '#ef4444');
      arcadeAudio.playHit('counter');
    } else if (isSuper) {
      arcadeAudio.playHit('super');
    } else if (m.damage >= 75) {
      arcadeAudio.playHit('heavy');
    } else {
      arcadeAudio.playHit('light');
    }

    this.spawnHitBurst(
      impactX,
      impactY,
      isCounter ? '#ef4444' : m.effectColor,
      isNeo ? 38 : isSuper ? 28 : m.damage >= 75 ? 20 : 12,
      isSuper || !!isCounter || m.type === 'SPECIAL',
    );
    if (isSuper) {
      this.spawnHitBurst(impactX, impactY, '#fef08a', isNeo ? 22 : 12, true);
    }
  }

  private spawnProjectile(owner: FighterRuntime, move: MoveDefinition) {
    const p = move.projectile!;
    this.projectiles.push({
      id: this.nextProjId++,
      ownerIndex: owner.playerIndex,
      fighterId: owner.def.id,
      x: owner.x + owner.facing * 56,
      y: p.heightOffset,
      vx: owner.facing * p.speed,
      vy: p.arcY ?? 0,
      radius: p.radius,
      color: p.color,
      secondaryColor: p.secondaryColor,
      damage: move.damage,
      chipDamage: move.chipDamage ?? 12,
      hitstun: move.hitstun,
      blockstun: move.blockstun,
      hitstop: move.hitstop,
      guardDamage: move.guardDamage,
      knockbackX: move.knockbackX,
      knockbackY: move.knockbackY,
      launches: !!move.launches,
      knockdown: !!move.knockdown,
      life: p.life,
      maxLife: p.life,
      hitsLeft: p.hits ?? 1,
      hitCooldown: 0,
      shape: p.shape,
      facing: owner.facing,
    });
  }

  private updateProjectiles() {
    const kept: ActiveProjectile[] = [];
    for (const pr of this.projectiles) {
      pr.x += pr.vx;
      pr.y += pr.vy;
      pr.life--;
      if (pr.hitCooldown > 0) pr.hitCooldown--;

      // Check collision with enemy projectile (clash!)
      let clashed = false;
      for (const other of this.projectiles) {
        if (other.ownerIndex !== pr.ownerIndex && other.life > 0 && pr.life > 0) {
          if (Math.hypot(other.x - pr.x, other.y - pr.y) < pr.radius + other.radius) {
            this.spawnHitBurst((pr.x + other.x) / 2, this.stage.floorY + (pr.y + other.y) / 2, '#fef08a', 14, true);
            pr.hitsLeft--;
            other.hitsLeft--;
            if (pr.hitsLeft <= 0) pr.life = 0;
            if (other.hitsLeft <= 0) other.life = 0;
            arcadeAudio.playBlock();
            clashed = true;
            break;
          }
        }
      }
      if (clashed && pr.life <= 0) continue;

      const target = this.fighters[pr.ownerIndex === 0 ? 1 : 0];
      const owner = this.fighters[pr.ownerIndex];
      if (this.phase === 'FIGHT' && pr.life > 0 && pr.hitCooldown <= 0 && target.hp > 0 && target.invincibleFrames <= 0 && target.state !== 'KNOCKDOWN' && target.state !== 'KO') {
        const dy = this.stage.floorY + target.y - 90 - (this.stage.floorY + pr.y);
        const dx = target.x - pr.x;
        if (Math.abs(dx) < pr.radius + 36 && Math.abs(dy) < pr.radius + 78) {
          const isBack =
            target.state === 'WALK_B' ||
            target.state === 'BLOCK' ||
            (target.state === 'CROUCH' && ((target.facing === 1 && this.getRawLeft(target)) || (target.facing === -1 && this.getRawRight(target))));
          const fakeMove: MoveDefinition = {
            id: `proj_${pr.id}`,
            name: 'Projétil',
            notation: '',
            type: pr.hitsLeft > 1 ? 'SUPER_DM' : 'SPECIAL',
            button: 'SPECIAL',
            startup: 0,
            active: 0,
            recovery: 0,
            damage: pr.damage,
            chipDamage: pr.chipDamage,
            hitstun: pr.hitstun,
            blockstun: pr.blockstun,
            hitstop: pr.hitstop,
            guardDamage: pr.guardDamage,
            meterGain: 14,
            hitHeight: 'MID',
            hitbox: { x: 0, y: 0, w: 0, h: 0 },
            knockbackX: pr.knockbackX,
            knockbackY: pr.knockbackY,
            launches: pr.launches,
            knockdown: pr.knockdown,
            pose: 'fireball',
            effectColor: pr.color,
          };
          this.applyHit(owner, target, fakeMove, isBack && target.y === 0, false);
          pr.hitsLeft--;
          pr.hitCooldown = 8;
          if (pr.hitsLeft <= 0) pr.life = 0;
        }
      }

      if (pr.life > 0 && pr.x > -100 && pr.x < STAGE_W + 100) {
        kept.push(pr);
      }
    }
    this.projectiles = kept;
  }

  private updateRibbon(f: FighterRuntime) {
    const scale = f.def.rig.height / 200;
    const anchorX = f.x - f.facing * 12;
    const anchorY = this.stage.floorY + f.y - (f.def.rig.accessory === 'cape' ? 142 : 170) * scale;
    f.ribbon[0] = { x: anchorX, y: anchorY };
    for (let i = 1; i < f.ribbon.length; i++) {
      const prev = f.ribbon[i - 1];
      const curr = f.ribbon[i];
      const targetX = prev.x - f.facing * 12 - f.vx * 0.6;
      const targetY = prev.y + 4 + Math.sin(this.frame * 0.25 + i * 0.9) * 3;
      curr.x += (targetX - curr.x) * 0.35;
      curr.y += (targetY - curr.y) * 0.35;
    }
  }

  private updateCamera() {
    const [p1, p2] = this.fighters;
    const midX = (p1.x + p2.x) * 0.5;
    const dist = Math.abs(p1.x - p2.x);
    // Guarantee zoom stays wide enough that both fighters always fit cleanly inside the frame
    const maxAllowedZoom = Math.min(1.16, (LOGICAL_W - SCREEN_EDGE_PAD * 2) / Math.max(1, dist + 140));
    const targetZoom = Math.max(1.0, Math.min(maxAllowedZoom, 1.24 - dist / 1950));
    const halfView = (LOGICAL_W / 2) / targetZoom;
    const clampedX = Math.max(halfView, Math.min(STAGE_W - halfView, midX));

    this.camX += (clampedX - this.camX) * 0.18;
    this.camZoom += (targetZoom - this.camZoom) * 0.12;
  }

  private updateWeather() {
    const w = this.stage.weather;
    for (const p of this.weatherParticles) {
      p.x += p.vx;
      p.y += p.vy;
      if (w === 'rain') {
        if (p.y > LOGICAL_H) {
          p.y = -20;
          p.x = Math.random() * STAGE_W;
        }
      } else {
        if (p.y > LOGICAL_H + 20) p.y = -10;
        if (p.y < -20) p.y = LOGICAL_H + 10;
        if (p.x < -20) p.x = STAGE_W + 20;
        if (p.x > STAGE_W + 20) p.x = -20;
      }
    }
  }

  private spawnHitBurst(x: number, y: number, color: string, count: number, big: boolean) {
    // Keep total active particles capped so 4x spectacle stays silky 60 FPS
    if (this.particles.length > 260) {
      this.particles.splice(0, this.particles.length - 200);
    }
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      size: big ? 58 : 30,
      color,
      alpha: 1,
      life: big ? 22 : 14,
      maxLife: big ? 22 : 14,
      gravity: 0,
      type: 'ring',
    });
    if (big) {
      this.particles.push({
        x,
        y,
        vx: 0,
        vy: 0,
        size: 32,
        color: '#fef08a',
        alpha: 1,
        life: 18,
        maxLife: 18,
        gravity: 0,
        type: 'ring',
      });
    }
    const burstCount = Math.min(48, Math.round(count * 1.6));
    const palette = [color, '#ffffff', '#fde047', '#38bdf8'];
    for (let i = 0; i < burstCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (big ? 7 : 4) + Math.random() * (big ? 19 : 11);
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: (big ? 9 : 5) + Math.random() * (big ? 10 : 6),
        color: palette[i % palette.length],
        alpha: 1,
        life: 16 + Math.floor(Math.random() * 18),
        maxLife: 34,
        gravity: 0.2,
        type: 'spark',
        angle: ang,
      });
    }
  }

  private spawnSmoke(x: number, y: number, count: number) {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 40,
        y: y - Math.random() * 12,
        vx: (Math.random() - 0.5) * 3.5,
        vy: -1 - Math.random() * 2,
        size: 14 + Math.random() * 14,
        color: '#e7e5e4',
        alpha: 0.45,
        life: 18 + Math.floor(Math.random() * 10),
        maxLife: 28,
        gravity: -0.05,
        type: 'smoke',
      });
    }
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string) {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: -2.2,
      size: 28,
      color,
      alpha: 1,
      life: 44,
      maxLife: 44,
      gravity: 0,
      type: 'text',
      text,
    });
  }

  private updateParticles() {
    const alive: Particle[] = [];
    for (const p of this.particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.gravity;
      p.life--;
      p.alpha = Math.max(0, p.life / p.maxLife);
      if (p.type === 'ring') p.size += 5.5;
      if (p.life > 0) alive.push(p);
    }
    this.particles = alive;
  }

  private render() {
    if (this.glRenderer) {
      this.glRenderer.render({
        stage: this.stage,
        stageImg: this.stageImgLoaded ? this.stageImg : null,
        fighters: this.fighters,
        projectiles: this.projectiles,
        particles: this.particles,
        weatherParticles: this.weatherParticles,
        camX: this.camX,
        camZoom: this.camZoom,
        screenShake: this.screenShake,
        frame: this.frame,
        showHitboxes: this.showHitboxes,
        superFlashFrames: this.superFlashFrames,
        superFlashOwner: this.superFlashOwner,
        superFlashIsSdm: this.superFlashIsSdm,
        superFlashMoveName: this.superFlashMoveName,
        superFlashPortraitCanvas: this.superFlashPortraitCanvas,
        chromaStrength: this.chromaStrength,
        screenFlash: this.screenFlash,
        isKoSlow: this.phase === 'KO_SLOW',
      });
      return;
    }

    const ctx = this.ctx;
    if (!ctx) return;
    ctx.save();
    ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);

    // Camera transform + shake
    const sx = (Math.random() - 0.5) * this.screenShake * 2;
    const sy = (Math.random() - 0.5) * this.screenShake * 2;

    ctx.translate(LOGICAL_W / 2 + sx, LOGICAL_H * 0.72 + sy);
    ctx.scale(this.camZoom, this.camZoom);
    ctx.translate(-this.camX, -LOGICAL_H * 0.72);

    // 1. Stage Background
    if (this.stageImgLoaded && this.stageImg) {
      ctx.drawImage(this.stageImg, 0, 0, STAGE_W, LOGICAL_H);
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
      grad.addColorStop(0, '#181422');
      grad.addColorStop(0.7, '#2d1c2e');
      grad.addColorStop(1, '#121016');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, STAGE_W, LOGICAL_H);
    }

    // Subtle ground tint / mood
    ctx.fillStyle = this.stage.ambientTint;
    ctx.fillRect(0, 0, STAGE_W, LOGICAL_H);

    // Dim arena heavily during Super Flash!
    if (this.superFlashFrames > 0) {
      ctx.fillStyle = this.superFlashIsSdm ? 'rgba(18, 6, 30, 0.78)' : 'rgba(8, 10, 18, 0.72)';
      ctx.fillRect(0, 0, STAGE_W, LOGICAL_H);

      // Speed rays radiating from super caster
      const caster = this.fighters[this.superFlashOwner];
      ctx.save();
      ctx.translate(caster.x, this.stage.floorY + caster.y - 115);
      ctx.strokeStyle = this.superFlashIsSdm ? '#fbbf24' : caster.def.palette.aura;
      ctx.lineWidth = 4;
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2 + this.frame * 0.08;
        ctx.globalAlpha = i % 2 === 0 ? 0.65 : 0.25;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 60, Math.sin(a) * 60);
        ctx.lineTo(Math.cos(a) * 680, Math.sin(a) * 680);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Floor baseline accent
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, this.stage.floorY + 2, STAGE_W, 95);

    // 3. Fighters (draw attacking fighter on top)
    const [p1, p2] = this.fighters;
    const p1OnTop = p1.state === 'ATTACK' && p2.state !== 'ATTACK';
    if (p1OnTop) {
      drawFighter(ctx, p2, this.stage.floorY, this.frame, this.showHitboxes);
      drawFighter(ctx, p1, this.stage.floorY, this.frame, this.showHitboxes);
    } else {
      drawFighter(ctx, p1, this.stage.floorY, this.frame, this.showHitboxes);
      drawFighter(ctx, p2, this.stage.floorY, this.frame, this.showHitboxes);
    }

    // 4. Projectiles
    for (const pr of this.projectiles) {
      this.drawProjectile(ctx, pr);
    }

    // 5. Combat Particles & Floating Text
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = p.alpha;
      if (p.type === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.type === 'spark') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle ?? 0);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size * 1.4, -2.5, p.size * 2.8, 5);
      } else if (p.type === 'smoke') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.type === 'text' && p.text) {
        ctx.font = 'italic 800 32px "Barlow Condensed", sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = '#09070d';
        ctx.lineWidth = 6;
        ctx.strokeText(p.text, p.x, p.y);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, p.y);
      }
      ctx.restore();
    }

    // 6. Stage Weather
    for (const w of this.weatherParticles) {
      ctx.save();
      ctx.globalAlpha = w.a;
      if (this.stage.weather === 'rain') {
        ctx.strokeStyle = w.c;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(w.x, w.y);
        ctx.lineTo(w.x - 4, w.y + w.s);
        ctx.stroke();
      } else {
        ctx.fillStyle = w.c;
        ctx.beginPath();
        ctx.arc(w.x, w.y, w.s * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();

    // 7. Super Flash Screen-Space Anime Cut-In Banner!
    if (this.superFlashFrames > 0) {
      ctx.save();
      const bandY = LOGICAL_H * 0.34;
      const bandH = 195;
      ctx.fillStyle = this.superFlashIsSdm ? 'rgba(146, 64, 14, 0.88)' : 'rgba(153, 27, 27, 0.85)';
      ctx.beginPath();
      ctx.moveTo(0, bandY);
      ctx.lineTo(LOGICAL_W, bandY - 28);
      ctx.lineTo(LOGICAL_W, bandY + bandH - 28);
      ctx.lineTo(0, bandY + bandH);
      ctx.closePath();
      ctx.fill();

      const slideX = this.superFlashOwner === 0 ? 110 : LOGICAL_W - 340;
      const py = bandY - 28;
      ctx.save();
      ctx.strokeStyle = this.superFlashIsSdm ? '#fef08a' : '#fbbf24';
      ctx.lineWidth = 5;
      ctx.fillStyle = '#09070d';
      ctx.fillRect(slideX - 4, py - 4, 238, 238);
      ctx.drawImage(this.superFlashPortraitCanvas, slideX, py, 230, 230);
      ctx.strokeRect(slideX - 4, py - 4, 238, 238);
      ctx.restore();

      const isNeoBanner = this.superFlashMoveName.startsWith('NEO MAX');
      ctx.font = 'italic 800 58px "Barlow Condensed", sans-serif';
      ctx.textAlign = this.superFlashOwner === 0 ? 'left' : 'right';
      const tx = this.superFlashOwner === 0 ? 378 : LOGICAL_W - 378;
      if (isNeoBanner) {
        ctx.font = 'italic 800 26px "Barlow Condensed", sans-serif';
        ctx.fillStyle = '#fde047';
        ctx.fillText('★ HIDDEN SUPER ★', tx, bandY + 46);
        ctx.font = 'italic 800 58px "Barlow Condensed", sans-serif';
      }
      ctx.strokeStyle = '#09070d';
      ctx.lineWidth = 10;
      ctx.strokeText(this.superFlashMoveName.toUpperCase(), tx, bandY + 104);
      ctx.fillStyle = isNeoBanner ? '#fef08a' : this.superFlashIsSdm ? '#fde68a' : '#f8fafc';
      ctx.fillText(this.superFlashMoveName.toUpperCase(), tx, bandY + 104);
      ctx.restore();
    }
  }

  private drawProjectile(ctx: CanvasRenderingContext2D, pr: ActiveProjectile) {
    const py = this.stage.floorY + pr.y;
    ctx.save();
    ctx.translate(pr.x, py);
    ctx.scale(pr.facing, 1);

    ctx.shadowColor = pr.color;
    ctx.shadowBlur = 22;

    if (pr.shape === 'orb') {
      const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, pr.radius * 1.35);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.45, pr.secondaryColor);
      grad.addColorStop(0.8, pr.color);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, pr.radius * 1.35, 0, Math.PI * 2);
      ctx.fill();
    } else if (pr.shape === 'wave' || pr.shape === 'slash') {
      ctx.fillStyle = pr.color;
      ctx.beginPath();
      ctx.arc(-6, 0, pr.radius * 1.25, -1.25, 1.25);
      ctx.lineTo(-pr.radius * 0.2, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = pr.secondaryColor;
      ctx.lineWidth = 5;
      ctx.stroke();
    } else if (pr.shape === 'dagger' || pr.shape === 'lance') {
      ctx.fillStyle = pr.color;
      ctx.beginPath();
      ctx.moveTo(pr.radius * 1.8, 0);
      ctx.lineTo(-pr.radius * 1.2, -pr.radius * 0.45);
      ctx.lineTo(-pr.radius * 0.7, 0);
      ctx.lineTo(-pr.radius * 1.2, pr.radius * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = pr.secondaryColor;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    } else if (pr.shape === 'fan') {
      ctx.rotate(this.frame * 0.45);
      ctx.fillStyle = pr.color;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, pr.radius * 1.2, -1.1, 1.1);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = pr.secondaryColor;
      ctx.lineWidth = 3;
      ctx.stroke();
    } else {
      // Pillar
      ctx.fillStyle = pr.color;
      ctx.fillRect(-pr.radius * 0.65, -260, pr.radius * 1.3, 360);
      ctx.fillStyle = pr.secondaryColor;
      ctx.fillRect(-pr.radius * 0.3, -260, pr.radius * 0.6, 360);
    }

    ctx.restore();
  }

  private emitHud() {
    const [p1, p2] = this.fighters;
    this.config.onHudUpdate({
      phase: this.phase,
      round: this.round,
      timer: this.roundTimer,
      bannerText: this.bannerText,
      bannerSub: this.bannerSub,
      bannerKey: this.bannerKey,
      bannerColor: this.bannerColor,
      p1: {
        id: p1.def.id,
        name: p1.def.name,
        hp: p1.hp,
        displayHp: p1.displayHp,
        maxHp: p1.maxHp,
        guard: p1.guard,
        maxGuard: p1.maxGuard,
        power: p1.power,
        maxPower: p1.maxPower,
        maxModeRatio: p1.maxModeTimer / p1.maxModeDuration,
        combo: p1.comboCount,
        comboDamage: p1.comboDamage,
        team: this.p1Team,
        activeSlot: this.p1Slot,
        defeated: [...this.p1Defeated],
        wins: this.p1Wins,
        counter: p1.counterBannerTimer > 0,
        guardCrush: p1.state === 'GUARD_CRUSH',
        quickMoves: (() => {
          const isTrain = this.config.mode === 'TRAINING';
          const sp1 = p1.def.moves.find((m) => m.id === 'sp_qcf');
          const sp2 = p1.def.moves.find((m) => m.id === 'sp_dp');
          const sp3 = p1.def.moves.find((m) => m.id === 'sp_rekka_1');
          const dm1 = p1.def.moves.find((m) => m.type === 'SUPER_DM' && m.id !== 'dm_rush');
          const dm2 = p1.def.moves.find((m) => m.id === 'dm_rush');
          const neo = p1.def.moves.find((m) => m.type === 'SUPER_NEO');
          const sdm = p1.def.moves.find((m) => m.type === 'SUPER_SDM');
          const canDm = isTrain || p1.power >= 100;
          const canSdm = (isTrain || p1.power >= 200) && p1.maxModeTimer > 0;
          const canNeo = isTrain || p1.power >= 300 || (p1.maxModeTimer > 0 && p1.hp / p1.maxHp <= 0.35 && p1.power >= 100);
          return [
            { slot: 'sp1' as const, keyLabel: 'Q', name: sp1?.name ?? 'Especial 1', notation: '↓↘→+P', kind: 'SPECIAL' as const, ready: true, costLabel: 'SP1' },
            { slot: 'sp2' as const, keyLabel: 'E', name: sp2?.name ?? 'Especial 2', notation: '→↓↘+P', kind: 'SPECIAL' as const, ready: true, costLabel: 'SP2' },
            { slot: 'sp3' as const, keyLabel: 'R', name: sp3?.name ?? 'Cadeia I', notation: '↓↙←+P x3', kind: 'SPECIAL' as const, ready: true, costLabel: 'x3' },
            { slot: 'dm1' as const, keyLabel: 'Z', name: dm1?.name ?? 'Hyper 1', notation: '↓↘→×2+P', kind: 'DM' as const, ready: canDm, costLabel: '1' },
            { slot: 'dm2' as const, keyLabel: 'X', name: dm2?.name ?? 'Hyper 2', notation: '↓↙←×2+K', kind: 'DM' as const, ready: canDm, costLabel: '1' },
            {
              slot: 'neo' as const,
              keyLabel: 'C',
              name: canNeo ? (neo?.name.replace('NEO MAX: ', '') ?? 'NEO MAX') : canSdm ? (sdm?.name ?? 'SDM') : (neo?.name.replace('NEO MAX: ', '') ?? 'NEO MAX'),
              notation: canSdm && !canNeo ? '↓↙←×2+HP' : '↓↓+CD',
              kind: canNeo ? ('NEO' as const) : canSdm ? ('SDM' as const) : ('NEO' as const),
              ready: canNeo || canSdm,
              costLabel: '3 / MAX',
            },
          ];
        })(),
        inputTape: [...this.p1Buffer.getDisplayTape()],
      },
      p2: {
        id: p2.def.id,
        name: p2.def.name,
        hp: p2.hp,
        displayHp: p2.displayHp,
        maxHp: p2.maxHp,
        guard: p2.guard,
        maxGuard: p2.maxGuard,
        power: p2.power,
        maxPower: p2.maxPower,
        maxModeRatio: p2.maxModeTimer / p2.maxModeDuration,
        combo: p2.comboCount,
        comboDamage: p2.comboDamage,
        bossTier: p2.bossTier,
        team: this.p2Team,
        activeSlot: this.p2Slot,
        defeated: [...this.p2Defeated],
        wins: this.p2Wins,
        counter: p2.counterBannerTimer > 0,
        guardCrush: p2.state === 'GUARD_CRUSH',
      },
      score: this.score,
      stageName: this.stage.name,
      paused: this.paused,
      showHitboxes: this.showHitboxes,
      dummyMode: this.dummyMode,
      matchWinner: this.matchWinner,
    });
  }
}
