export type GameScreen = 'TITLE' | 'SELECT' | 'VS' | 'FIGHT' | 'RESULT';

export type GameMode = 'ARCADE' | 'VERSUS_3V3' | 'SINGLE_1V1' | 'TRAINING';

export type ControlScheme = 'CLASSIC' | 'SIMPLE';

export type Difficulty = 'MUITO_FACIL' | 'FACIL' | 'NORMAL' | 'DIFICIL' | 'CHEFE';
export type BossTier = 'SUB_BOSS' | 'FINAL_BOSS';

export type ElementType = 'flame' | 'lightning' | 'earth' | 'shadow' | 'crimson' | 'steel' | 'blossom' | 'ice' | 'gold' | 'wind' | 'arcane' | 'emperor';

export type TeamId =
  | 'sol_nascente'
  | 'sombra_carmesim'
  | 'flor_ferro'
  | 'arcano'
  | 'lobos_asfalto'
  | 'laminas_norte'
  | 'imperio_sombrio'
  | 'forca_tatica'
  | 'ordem_caos'
  | 'lendas_douradas';

export type FighterId =
  | 'ryuji'
  | 'kaze'
  | 'goro'
  | 'kuro'
  | 'viper'
  | 'drak'
  | 'sakura'
  | 'yuki'
  | 'helena'
  | 'shin'
  | 'zara'
  | 'omega'
  | 'ace'
  | 'rex'
  | 'maya'
  | 'kenji'
  | 'sora'
  | 'raiden'
  | 'valen'
  | 'noctis'
  | 'lilith'
  | 'titan'
  | 'nova'
  | 'blaze'
  | 'jester'
  | 'oracle'
  | 'gaia'
  | 'leon'
  | 'akira'
  | 'kronos';

export type FighterState =
  | 'IDLE'
  | 'WALK_F'
  | 'WALK_B'
  | 'RUN'
  | 'BACKSTEP'
  | 'CROUCH'
  | 'JUMP_START'
  | 'JUMP'
  | 'ATTACK'
  | 'BLOCK'
  | 'HITSTUN'
  | 'GUARD_CRUSH'
  | 'KNOCKDOWN'
  | 'WAKEUP'
  | 'ROLL_F'
  | 'ROLL_B'
  | 'THROW_START'
  | 'THROWN'
  | 'MAX_ACTIVATE'
  | 'KO'
  | 'VICTORY'
  | 'INTRO';

export type MoveType =
  | 'NORMAL'
  | 'COMMAND'
  | 'SPECIAL'
  | 'SUPER_DM'
  | 'SUPER_SDM'
  | 'SUPER_NEO'
  | 'BLOWBACK'
  | 'THROW';

export type HitHeight = 'HIGH' | 'MID' | 'LOW';

export type JumpType = 'HOP' | 'SUPER_HOP' | 'NORMAL' | 'SUPER_JUMP';

export interface HitboxRect {
  x: number; // relative to fighter x, mirrored by facing
  y: number; // relative to floor (negative is up)
  w: number;
  h: number;
}

export interface MoveDefinition {
  id: string;
  name: string;
  notation: string; // e.g. "↓↘→ + LP/HP"
  simpleNotation?: string;
  type: MoveType;
  button: 'LP' | 'LK' | 'HP' | 'HK' | 'CD' | 'THROW' | 'SPECIAL';
  motion?: 'QCF' | 'QCB' | 'DP' | 'RDP' | 'QCF2' | 'QCB2' | 'DD' | 'HCF';
  airOnly?: boolean;
  airOk?: boolean;
  crouchOnly?: boolean;
  commandForward?: boolean;
  commandForwardLp?: boolean;
  commandSlide?: boolean;
  isCloseNormal?: boolean;
  isBackThrow?: boolean;
  isAirSpecial?: boolean;
  rekkaStage?: 1 | 2 | 3;
  rekkaNextId?: string;
  isCounterStance?: boolean;
  isTeleport?: boolean;
  requiresLowHp?: boolean;
  startup: number; // frames at 60fps
  active: number;
  recovery: number;
  damage: number;
  chipDamage?: number;
  hitstun: number;
  blockstun: number;
  hitstop: number;
  guardDamage: number;
  meterGain: number;
  meterCost?: number; // in stocks (100 = 1 stock)
  requiresMax?: boolean;
  hitHeight: HitHeight;
  hitbox: HitboxRect;
  knockbackX: number;
  knockbackY: number;
  launches?: boolean;
  knockdown?: boolean;
  wallBounce?: boolean;
  groundBounce?: boolean;
  multiHit?: number; // number of hit ticks during active window
  moveVelX?: number;
  moveVelY?: number;
  invincibleFrames?: [number, number]; // [start, end]
  armorFrames?: [number, number];
  projectile?: {
    speed: number;
    radius: number;
    color: string;
    secondaryColor: string;
    life: number;
    heightOffset: number;
    shape: 'orb' | 'wave' | 'fan' | 'dagger' | 'lance' | 'pillar' | 'slash';
    hits?: number;
    arcY?: number;
  };
  isGrab?: boolean;
  grabRange?: number;
  cancelInto?: MoveType[];
  pose: string;
  effectColor: string;
}

export interface FighterPalette {
  skin: string;
  skinShadow: string;
  hair: string;
  hairHighlight: string;
  primary: string;
  primaryDark: string;
  secondary: string;
  accent: string;
  outline: string;
  aura: string;
  eye: string;
}

export interface FighterRig {
  height: number; // visual height in logical px (~185-235)
  width: number; // body width scale (0.85-1.38)
  hairStyle: 'spiky' | 'swept' | 'buzz' | 'long_eye' | 'braid' | 'mohawk' | 'ponytail' | 'bob' | 'twintails' | 'master' | 'masked' | 'emperor';
  outfit: 'jacket' | 'vest' | 'gi' | 'coat' | 'tactical' | 'brawler' | 'kunoichi' | 'tunic' | 'cropped' | 'sage' | 'mystic' | 'royal';
  accessory?: 'headband' | 'gloves_spark' | 'belt_black' | 'straps' | 'daggers' | 'gauntlets' | 'fans' | 'scarf' | 'anklets' | 'hat' | 'mask' | 'cape';
}

export interface FighterStats {
  power: number; // 1-10
  speed: number;
  defense: number;
  reach: number;
  technique: number;
}

export interface FighterDefinition {
  id: FighterId;
  name: string;
  title: string;
  teamId: TeamId;
  teamName: string;
  origin: string;
  fightingStyle: string;
  bio: string;
  element: ElementType;
  maxHp: number;
  walkForwardSpeed: number;
  walkBackSpeed: number;
  runSpeed: number;
  jumpVelY: number;
  jumpVelX: number;
  gravity: number;
  defenseMult: number;
  palette: FighterPalette;
  rig: FighterRig;
  stats: FighterStats;
  quote: string;
  moves: MoveDefinition[];
}

export interface TeamDefinition {
  id: TeamId;
  name: string;
  subtitle: string;
  accent: string;
  stageId: StageId;
  members: [FighterId, FighterId, FighterId];
}

export type StageId = 'osaka' | 'harbor' | 'temple' | 'colosseum';

export interface StageDefinition {
  id: StageId;
  name: string;
  location: string;
  image: string;
  floorY: number; // logical y (0..720)
  weather: 'rain' | 'sunset_dust' | 'petals_embers' | 'spotlights';
  ambientTint: string;
  musicMood: 'urban' | 'sunset' | 'mystic' | 'final';
  fallbackGradient: string;
}

export interface ActiveProjectile {
  id: number;
  ownerIndex: 0 | 1;
  fighterId: FighterId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  secondaryColor: string;
  damage: number;
  chipDamage: number;
  hitstun: number;
  blockstun: number;
  hitstop: number;
  guardDamage: number;
  knockbackX: number;
  knockbackY: number;
  launches: boolean;
  knockdown: boolean;
  life: number;
  maxLife: number;
  hitsLeft: number;
  hitCooldown: number;
  shape: 'orb' | 'wave' | 'fan' | 'dagger' | 'lance' | 'pillar' | 'slash';
  facing: 1 | -1;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  type: 'spark' | 'smoke' | 'ring' | 'slash' | 'text' | 'debris' | 'ember' | 'petal';
  angle?: number;
  spin?: number;
  text?: string;
}

export interface RibbonPoint {
  x: number;
  y: number;
}

export interface FighterRuntime {
  playerIndex: 0 | 1;
  def: FighterDefinition;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  hp: number;
  displayHp: number; // trailing damage bar
  maxHp: number;
  guard: number;
  maxGuard: number;
  power: number; // 0 to maxPower
  maxPower: number; // 300 normal, 400 2nd, 500 anchor (3v3)
  maxModeTimer: number; // frames remaining
  maxModeDuration: number;
  state: FighterState;
  stateFrame: number;
  currentMove: MoveDefinition | null;
  moveHitConnected: boolean;
  moveHitsDone: number;
  moveHitCooldown: number;
  hitstunFrames: number;
  blockstunFrames: number;
  invincibleFrames: number;
  wakeupInvuln: number;
  flashFrames: number;
  shakeOffset: number;
  jumpType: JumpType;
  juggleCount: number;
  wallBounced: boolean;
  groundBounced: boolean;
  comboCount: number;
  comboTimer: number;
  comboDamage: number;
  bossTier?: BossTier;
  maxComboReached: number;
  superCount: number;
  totalDamageDealt: number;
  koDone: boolean;
  inputLocked: boolean;
  ribbon: RibbonPoint[];
  lastHitMoveId: string | null;
  counterBannerTimer: number;
  isLastMember: boolean;
  pendingThrowTarget: boolean;
  hasAirAttacked: boolean;
}

export interface HudSnapshot {
  phase: 'INTRO' | 'FIGHT' | 'SUPER_FLASH' | 'ROUND_OVER' | 'KO_SLOW' | 'MATCH_OVER';
  round: number;
  timer: number;
  bannerText: string;
  bannerSub: string;
  bannerKey: number;
  bannerColor: string;
  p1: {
    id: FighterId;
    name: string;
    hp: number;
    displayHp: number;
    maxHp: number;
    guard: number;
    maxGuard: number;
    power: number;
    maxPower: number;
    maxModeRatio: number;
    combo: number;
    comboDamage: number;
    team: FighterId[];
    activeSlot: number;
    defeated: boolean[];
    wins: number;
    counter: boolean;
    guardCrush: boolean;
    quickMoves?: {
      slot: 'sp1' | 'sp2' | 'sp3' | 'dm1' | 'dm2' | 'neo';
      keyLabel: string;
      name: string;
      notation: string;
      kind: 'SPECIAL' | 'DM' | 'SDM' | 'NEO';
      ready: boolean;
      costLabel: string;
    }[];
    inputTape?: string[];
  };
  p2: {
    id: FighterId;
    name: string;
    hp: number;
    displayHp: number;
    maxHp: number;
    guard: number;
    maxGuard: number;
    power: number;
    maxPower: number;
    maxModeRatio: number;
    combo: number;
    comboDamage: number;
    bossTier?: BossTier;
    team: FighterId[];
    activeSlot: number;
    defeated: boolean[];
    wins: number;
    counter: boolean;
    guardCrush: boolean;
  };
  score: number;
  stageName: string;
  paused: boolean;
  showHitboxes: boolean;
  dummyMode: DummyMode;
  matchWinner: 0 | 1 | -1 | null;
}

export type DummyMode = 'STAND' | 'CROUCH' | 'GUARD' | 'ATTACK' | 'JUMP';

export interface MatchResult {
  winner: 0 | 1 | -1; // -1 draw
  mode: GameMode;
  difficulty: Difficulty;
  p1Team: FighterId[];
  p2Team: FighterId[];
  mvpId: FighterId;
  score: number;
  maxCombo: number;
  totalDamage: number;
  supersUsed: number;
  stageId: StageId;
  arcadeStageIndex: number;
  arcadeComplete: boolean;
  arcadeTotalStages?: number;
  bossTier?: BossTier;
  timeRemaining: number;
}

export interface SaveData {
  highScore: number;
  bestCombo: number;
  arcadeClears: number;
  matchesWon: number;
  volume: number;
  musicEnabled: boolean;
  sfxEnabled: boolean;
  scanlines: boolean;
  controlScheme: ControlScheme;
  difficulty: Difficulty;
}

export interface InputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  lp: boolean;
  lk: boolean;
  hp: boolean;
  hk: boolean;
  roll: boolean;
  cd: boolean;
  max: boolean;
  sp1?: boolean;
  sp2?: boolean;
  sp3?: boolean;
  dm1?: boolean;
  dm2?: boolean;
  neo?: boolean;
}

export interface InputFrame extends InputState {
  pressed: {
    lp: boolean;
    lk: boolean;
    hp: boolean;
    hk: boolean;
    roll: boolean;
    cd: boolean;
    max: boolean;
    up: boolean;
    down: boolean;
    left: boolean;
    right: boolean;
    sp1: boolean;
    sp2: boolean;
    sp3: boolean;
    dm1: boolean;
    dm2: boolean;
    neo: boolean;
  };
  dir: number; // numpad notation relative to facing (1-9)
  rawDir: number;
}
