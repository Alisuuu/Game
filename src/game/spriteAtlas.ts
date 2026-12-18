import { FighterId } from './types';

export type SpriteSheetKey = 'ryuji' | 'kuro' | 'sakura' | 'goro' | 'omega';

export type PoseName =
  | 'idle'
  | 'punch'
  | 'uppercut'
  | 'special'
  | 'crouch'
  | 'kick'
  | 'sweep'
  | 'hitstun'
  | 'runA'
  | 'runB'
  | 'block'
  | 'ko';

export const SPRITE_SHEET_PATHS: Record<SpriteSheetKey, string> = {
  ryuji: '/src/assets/images/kof_sprite_ryuji_1797627856262.jpg',
  kuro: '/src/assets/images/kof_sprite_kuro_1797627856498.jpg',
  sakura: '/src/assets/images/kof_sprite_sakura_1797627857272.jpg',
  goro: '/src/assets/images/kof_sprite_goro_1797627857182.jpg',
  omega: '/src/assets/images/kof_sprite_omega_1797627860362.jpg',
};

export const SPRITE_EXT_PATHS: Record<SpriteSheetKey, string> = {
  ryuji: '/src/assets/images/kof_sprite_ryuji_ext_1797628205521.jpg',
  kuro: '/src/assets/images/kof_sprite_kuro_ext_1797628206270.jpg',
  sakura: '/src/assets/images/kof_sprite_sakura_ext_1797628207036.jpg',
  goro: '/src/assets/images/kof_sprite_goro_ext_1797628207404.jpg',
  omega: '/src/assets/images/kof_sprite_omega_ext_1797628208260.jpg',
};

export const RYUJI_MOTION_PATH = '/src/assets/images/kof_sprite_ryuji_motion_1797628209267.jpg';
export const PORTRAIT_GRID_PATH = '/src/assets/images/kof_portrait_grid_12_1797627860180.jpg';
export const PORTRAIT_GRID_EXTRA_A_PATH = '/src/assets/images/kof_portrait_grid_extra_a_1797629374400.jpg';
export const PORTRAIT_GRID_EXTRA_B_PATH = '/src/assets/images/kof_portrait_grid_extra_b_1797629373821.jpg';

const PORTRAIT_INDEX: Record<FighterId, { sheet: 0 | 1 | 2; col: number; row: number }> = {
  ryuji: { sheet: 0, col: 0, row: 0 },
  kaze: { sheet: 0, col: 1, row: 0 },
  goro: { sheet: 0, col: 2, row: 0 },
  kuro: { sheet: 0, col: 3, row: 0 },
  viper: { sheet: 0, col: 0, row: 1 },
  drak: { sheet: 0, col: 1, row: 1 },
  sakura: { sheet: 0, col: 2, row: 1 },
  yuki: { sheet: 0, col: 3, row: 1 },
  helena: { sheet: 0, col: 0, row: 2 },
  shin: { sheet: 0, col: 1, row: 2 },
  zara: { sheet: 0, col: 2, row: 2 },
  omega: { sheet: 0, col: 3, row: 2 },
  ace: { sheet: 1, col: 0, row: 0 },
  rex: { sheet: 1, col: 1, row: 0 },
  maya: { sheet: 1, col: 2, row: 0 },
  kenji: { sheet: 1, col: 0, row: 1 },
  sora: { sheet: 1, col: 1, row: 1 },
  raiden: { sheet: 1, col: 2, row: 1 },
  valen: { sheet: 1, col: 0, row: 2 },
  noctis: { sheet: 1, col: 1, row: 2 },
  lilith: { sheet: 1, col: 2, row: 2 },
  titan: { sheet: 2, col: 0, row: 0 },
  nova: { sheet: 2, col: 1, row: 0 },
  blaze: { sheet: 2, col: 2, row: 0 },
  jester: { sheet: 2, col: 0, row: 1 },
  oracle: { sheet: 2, col: 1, row: 1 },
  gaia: { sheet: 2, col: 2, row: 1 },
  leon: { sheet: 2, col: 0, row: 2 },
  akira: { sheet: 2, col: 1, row: 2 },
  kronos: { sheet: 2, col: 2, row: 2 },
};

interface PaletteSpec {
  base: SpriteSheetKey;
  hueShift: number;
  saturation: number;
  brightness: number;
  contrast: number;
  heightScale: number;
  tint?: string;
}

export const FIGHTER_SPRITE_SPECS: Record<FighterId, PaletteSpec> = {
  ryuji: { base: 'ryuji', hueShift: 0, saturation: 1.08, brightness: 1.0, contrast: 1.08, heightScale: 1.0 },
  kaze: { base: 'ryuji', hueShift: 188, saturation: 1.25, brightness: 1.04, contrast: 1.1, heightScale: 0.98, tint: '#38bdf8' },
  goro: { base: 'goro', hueShift: 0, saturation: 1.06, brightness: 1.0, contrast: 1.08, heightScale: 1.14 },
  kuro: { base: 'kuro', hueShift: 0, saturation: 1.12, brightness: 1.02, contrast: 1.1, heightScale: 1.04 },
  viper: { base: 'sakura', hueShift: -12, saturation: 1.15, brightness: 0.88, contrast: 1.16, heightScale: 0.96, tint: '#f43f5e' },
  drak: { base: 'goro', hueShift: 26, saturation: 1.15, brightness: 0.78, contrast: 1.2, heightScale: 1.08, tint: '#f97316' },
  sakura: { base: 'sakura', hueShift: 0, saturation: 1.1, brightness: 1.02, contrast: 1.08, heightScale: 0.95 },
  yuki: { base: 'sakura', hueShift: 185, saturation: 0.96, brightness: 1.08, contrast: 1.06, heightScale: 0.97, tint: '#22d3ee' },
  helena: { base: 'sakura', hueShift: 112, saturation: 1.22, brightness: 1.02, contrast: 1.08, heightScale: 0.99, tint: '#10b981' },
  shin: { base: 'goro', hueShift: 138, saturation: 0.92, brightness: 0.94, contrast: 1.1, heightScale: 1.02, tint: '#34d399' },
  zara: { base: 'omega', hueShift: 238, saturation: 1.18, brightness: 0.9, contrast: 1.12, heightScale: 1.0, tint: '#818cf8' },
  omega: { base: 'omega', hueShift: 0, saturation: 1.1, brightness: 1.02, contrast: 1.1, heightScale: 1.12 },
  ace: { base: 'ryuji', hueShift: 18, saturation: 1.28, brightness: 1.04, contrast: 1.12, heightScale: 1.0, tint: '#fb923c' },
  rex: { base: 'goro', hueShift: 46, saturation: 1.22, brightness: 1.02, contrast: 1.1, heightScale: 1.16, tint: '#facc15' },
  maya: { base: 'sakura', hueShift: 344, saturation: 1.26, brightness: 0.98, contrast: 1.12, heightScale: 0.96, tint: '#f43f5e' },
  kenji: { base: 'kuro', hueShift: 170, saturation: 0.95, brightness: 1.08, contrast: 1.08, heightScale: 1.02, tint: '#5eead4' },
  sora: { base: 'sakura', hueShift: 212, saturation: 1.05, brightness: 1.1, contrast: 1.1, heightScale: 0.95, tint: '#bae6fd' },
  raiden: { base: 'ryuji', hueShift: 205, saturation: 1.35, brightness: 1.06, contrast: 1.14, heightScale: 1.03, tint: '#60a5fa' },
  valen: { base: 'omega', hueShift: 326, saturation: 1.25, brightness: 0.88, contrast: 1.18, heightScale: 1.05, tint: '#be123c' },
  noctis: { base: 'kuro', hueShift: 265, saturation: 1.28, brightness: 0.8, contrast: 1.2, heightScale: 1.03, tint: '#a855f7' },
  lilith: { base: 'sakura', hueShift: 278, saturation: 1.32, brightness: 0.9, contrast: 1.16, heightScale: 0.97, tint: '#d946ef' },
  titan: { base: 'goro', hueShift: 96, saturation: 0.88, brightness: 0.92, contrast: 1.16, heightScale: 1.15, tint: '#4ade80' },
  nova: { base: 'sakura', hueShift: 168, saturation: 1.2, brightness: 1.06, contrast: 1.1, heightScale: 0.98, tint: '#2dd4bf' },
  blaze: { base: 'ryuji', hueShift: 34, saturation: 1.3, brightness: 0.96, contrast: 1.15, heightScale: 1.04, tint: '#ea580c' },
  jester: { base: 'kuro', hueShift: 318, saturation: 1.35, brightness: 1.02, contrast: 1.16, heightScale: 1.0, tint: '#e11d48' },
  oracle: { base: 'omega', hueShift: 158, saturation: 1.05, brightness: 1.0, contrast: 1.1, heightScale: 1.02, tint: '#2dd4bf' },
  gaia: { base: 'sakura', hueShift: 86, saturation: 1.28, brightness: 0.94, contrast: 1.1, heightScale: 0.98, tint: '#84cc16' },
  leon: { base: 'ryuji', hueShift: 48, saturation: 1.18, brightness: 1.08, contrast: 1.1, heightScale: 1.05, tint: '#fde047' },
  akira: { base: 'kuro', hueShift: 132, saturation: 1.16, brightness: 0.94, contrast: 1.14, heightScale: 1.0, tint: '#10b981' },
  kronos: { base: 'omega', hueShift: 38, saturation: 1.26, brightness: 1.05, contrast: 1.16, heightScale: 1.14, tint: '#f59e0b' },
};

export interface CroppedPose {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
  anchorX: number;
  anchorY: number;
  refH: number; // uniform standing reference height for this entire 2x2 sheet
}

const fighterPoseMap = new Map<FighterId, Partial<Record<PoseName, CroppedPose>>>();
const portraitCache = new Map<FighterId, HTMLCanvasElement>();
const listeners = new Set<() => void>();

let initialized = false;
let portraitLoaded = false;

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function notify() {
  listeners.forEach((cb) => cb());
}

function chromaKeyAndCropQuadrant(
  img: HTMLImageElement,
  col: number,
  row: number,
): CroppedPose {
  const qw = Math.floor(img.naturalWidth / 2);
  const qh = Math.floor(img.naturalHeight / 2);
  const pad = 4;
  const sx = col * qw + pad;
  const sy = row * qh + pad;
  const sw = qw - pad * 2;
  const sh = qh - pad * 2;

  const tmp = document.createElement('canvas');
  tmp.width = sw;
  tmp.height = sh;
  const ctx = tmp.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

  const imgData = ctx.getImageData(0, 0, sw, sh);
  const d = imgData.data;

  let minX = sw;
  let minY = sh;
  let maxX = 0;
  let maxY = 0;

  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const i = (y * sw + x) * 4;
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];

      const greenExcess = g - Math.max(r, b);
      if (g > 110 && greenExcess > 48) {
        d[i + 3] = 0;
      } else if (g > 85 && greenExcess > 24) {
        const alpha = Math.max(0, Math.min(1, 1 - (greenExcess - 24) / 28));
        d[i + 1] = Math.min(g, Math.max(r, b) + 12);
        d[i + 3] = Math.round(d[i + 3] * alpha);
      } else if (greenExcess > 10 && g > 70) {
        d[i + 1] = Math.min(g, Math.max(r, b) + 8);
      }

      if (d[i + 3] > 32) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);

  if (maxX <= minX || maxY <= minY) {
    return { canvas: tmp, w: sw, h: sh, anchorX: 0.5, anchorY: 1, refH: sh };
  }

  const cw = maxX - minX + 1;
  const ch = maxY - minY + 1;
  const cropped = document.createElement('canvas');
  cropped.width = cw;
  cropped.height = ch;
  const cCtx = cropped.getContext('2d')!;
  cCtx.drawImage(tmp, minX, minY, cw, ch, 0, 0, cw, ch);

  return { canvas: cropped, w: cw, h: ch, anchorX: 0.5, anchorY: 1, refH: ch };
}

function applyPaletteShift(src: CroppedPose, spec: PaletteSpec): CroppedPose {
  if (spec.hueShift === 0 && spec.saturation === 1 && spec.brightness === 1 && spec.contrast === 1) {
    return src;
  }
  const c = document.createElement('canvas');
  c.width = src.w;
  c.height = src.h;
  const ctx = c.getContext('2d')!;
  ctx.filter = `hue-rotate(${spec.hueShift}deg) saturate(${spec.saturation}) brightness(${spec.brightness}) contrast(${spec.contrast})`;
  ctx.drawImage(src.canvas, 0, 0);
  ctx.filter = 'none';
  return { ...src, canvas: c };
}

function assignNamedPoses(baseKey: SpriteSheetKey, mapping: Partial<Record<PoseName, CroppedPose>>) {
  (Object.keys(FIGHTER_SPRITE_SPECS) as FighterId[]).forEach((fid) => {
    const spec = FIGHTER_SPRITE_SPECS[fid];
    if (spec.base !== baseKey) return;
    const current = fighterPoseMap.get(fid) ?? {};
    (Object.keys(mapping) as PoseName[]).forEach((poseName) => {
      const p = mapping[poseName];
      if (p) current[poseName] = applyPaletteShift(p, spec);
    });
    fighterPoseMap.set(fid, current);
  });
}

export function initSpriteAtlas() {
  if (initialized) return;
  initialized = true;

  // 1. Load Portrait Sheets (Sheet 0: 4x3 base 12; Sheets 1 & 2: 3x3 for 18 extra fighters)
  const loadPortraitSheet = (sheetId: 0 | 1 | 2, path: string, cols: number, rows: number) => {
    const pImg = new Image();
    pImg.referrerPolicy = 'no-referrer';
    pImg.onload = () => {
      const cellW = pImg.naturalWidth / cols;
      const cellH = pImg.naturalHeight / rows;
      const insetX = cellW * 0.032;
      const insetY = cellH * 0.032;

      (Object.keys(PORTRAIT_INDEX) as FighterId[]).forEach((fid) => {
        const entry = PORTRAIT_INDEX[fid];
        if (entry.sheet !== sheetId) return;
        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 256;
        const ctx = c.getContext('2d')!;
        ctx.drawImage(
          pImg,
          entry.col * cellW + insetX,
          entry.row * cellH + insetY,
          cellW - insetX * 2,
          cellH - insetY * 2,
          0,
          0,
          256,
          256,
        );
        portraitCache.set(fid, c);
      });
      portraitLoaded = true;
      notify();
    };
    pImg.src = path;
  };

  loadPortraitSheet(0, PORTRAIT_GRID_PATH, 4, 3);
  loadPortraitSheet(1, PORTRAIT_GRID_EXTRA_A_PATH, 3, 3);
  loadPortraitSheet(2, PORTRAIT_GRID_EXTRA_B_PATH, 3, 3);

  // 2. Load Base 2x2 Action Sheets (idle, punch, uppercut, special)
  // All 4 poses share idle.h as their locked standing reference height!
  (Object.keys(SPRITE_SHEET_PATHS) as SpriteSheetKey[]).forEach((key) => {
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      const idle = chromaKeyAndCropQuadrant(img, 0, 0);
      const punch = chromaKeyAndCropQuadrant(img, 1, 0);
      const uppercut = chromaKeyAndCropQuadrant(img, 0, 1);
      const special = chromaKeyAndCropQuadrant(img, 1, 1);
      const refH = Math.max(85, idle.h);
      assignNamedPoses(key, {
        idle: { ...idle, refH },
        punch: { ...punch, refH },
        uppercut: { ...uppercut, refH },
        special: { ...special, refH },
      });
      notify();
    };
    img.src = SPRITE_SHEET_PATHS[key];
  });

  // 3. Load Extended 2x2 Sheets (crouch, kick, sweep, hitstun)
  // All 4 poses share a single upright standing reference height so crouch/sweep/kick/hitstun never change body size!
  (Object.keys(SPRITE_EXT_PATHS) as SpriteSheetKey[]).forEach((key) => {
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      const crouch = chromaKeyAndCropQuadrant(img, 0, 0);
      const kick = chromaKeyAndCropQuadrant(img, 1, 0);
      const sweep = chromaKeyAndCropQuadrant(img, 0, 1);
      const hitstun = chromaKeyAndCropQuadrant(img, 1, 1);
      const extRefH = Math.max(
        85,
        key === 'goro'
          ? kick.h
          : key === 'omega'
            ? Math.round(hitstun.h / 0.95)
            : key === 'kuro'
              ? Math.max(Math.round(hitstun.h / 0.92), Math.round(kick.h * 0.97))
              : key === 'sakura'
                ? Math.max(Math.round(hitstun.h / 0.92), kick.h)
                : Math.max(Math.round(hitstun.h / 0.94), Math.round(kick.h * 0.96)),
      );
      assignNamedPoses(key, {
        crouch: { ...crouch, refH: extRefH },
        kick: { ...kick, refH: extRefH },
        sweep: { ...sweep, refH: extRefH },
        hitstun: { ...hitstun, refH: extRefH },
      });
      notify();
    };
    img.src = SPRITE_EXT_PATHS[key];
  });

  // 4. Load Ryuji/Kaze Dedicated Motion Sheet (runA, runB, block, ko)
  // All 4 poses share block.h (full upright stance) so running, blocking, and KO match standing size!
  const mImg = new Image();
  mImg.referrerPolicy = 'no-referrer';
  mImg.onload = () => {
    const runA = chromaKeyAndCropQuadrant(mImg, 0, 0);
    const runB = chromaKeyAndCropQuadrant(mImg, 1, 0);
    const block = chromaKeyAndCropQuadrant(mImg, 0, 1);
    const ko = chromaKeyAndCropQuadrant(mImg, 1, 1);
    const refH = Math.max(85, block.h);
    assignNamedPoses('ryuji', {
      runA: { ...runA, refH },
      runB: { ...runB, refH },
      block: { ...block, refH },
      ko: { ...ko, refH },
    });
    notify();
  };
  mImg.src = RYUJI_MOTION_PATH;
}

export function getFighterNamedPose(fighterId: FighterId, poseName: PoseName): { pose: CroppedPose; isFallbackKo?: boolean } | null {
  if (!initialized) initSpriteAtlas();
  const map = fighterPoseMap.get(fighterId);
  if (!map) return null;

  if (map[poseName]) return { pose: map[poseName]! };

  // Clean semantic fallbacks for fighters without dedicated runA/runB/block/ko sheet
  if (poseName === 'block' && map.crouch) return { pose: map.crouch };
  if (poseName === 'runA' && map.kick) return { pose: map.kick };
  if (poseName === 'runB' && map.punch) return { pose: map.punch };
  if (poseName === 'ko' && map.hitstun) return { pose: map.hitstun, isFallbackKo: true };
  if (poseName === 'kick' && map.uppercut) return { pose: map.uppercut };
  if (poseName === 'sweep' && map.crouch) return { pose: map.crouch };
  if (poseName === 'hitstun' && map.idle) return { pose: map.idle };
  if (map.idle) return { pose: map.idle };
  return null;
}

export function getFighterPortraitCanvas(fighterId: FighterId): HTMLCanvasElement | null {
  if (!initialized) initSpriteAtlas();
  if (!portraitLoaded) return null;
  return portraitCache.get(fighterId) ?? null;
}

export function onAtlasReady(cb: () => void): () => void {
  if (!initialized) initSpriteAtlas();
  return subscribe(cb);
}
