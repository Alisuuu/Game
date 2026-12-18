import { StageDefinition } from './types';

export interface StageShapeEmitter {
  draw(
    x: number,
    y: number,
    w: number,
    h: number,
    mode: number,
    color: [number, number, number, number],
    color2?: [number, number, number, number],
    additive?: boolean,
    rot?: number,
    pivotX?: number,
    pivotY?: number,
  ): void;
}

export interface StageLifeContext {
  stage: StageDefinition;
  stageW: number;
  logicalH: number;
  frame: number;
  camX: number;
  excitement: number; // 0..1 based on combo, danger HP, super flash
  powerGlow: number; // 0..1 based on max fighter power
  isKoSlow: boolean;
  superActive: boolean;
}

function hash1(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Draw an animated cheering silhouette spectator (head, torso, waving arms) */
function drawSpectator(
  ops: StageShapeEmitter,
  x: number,
  baseY: number,
  scale: number,
  hop: number,
  armRaise: number,
  color: [number, number, number, number],
  hasUmbrella = false,
  umbrellaCol?: [number, number, number, number],
) {
  const y = baseY - hop;
  const bw = 18 * scale;
  const bh = 32 * scale;
  const headR = 7.5 * scale;

  // Torso
  ops.draw(x - bw * 0.5, y - bh, bw, bh + 18 * scale, 0, color);
  // Head
  ops.draw(x - headR, y - bh - headR * 1.85, headR * 2, headR * 2, 1, color);

  // Arms raising during cheering/combos
  if (armRaise > 0.15) {
    const ah = (18 + armRaise * 14) * scale;
    const aw = 5.5 * scale;
    const spread = 0.25 + armRaise * 0.42;
    ops.draw(x - bw * 0.46, y - bh + 4 * scale, aw, ah, 0, color, undefined, false, -Math.PI + spread, aw * 0.5, ah);
    ops.draw(x + bw * 0.46, y - bh + 4 * scale, aw, ah, 0, color, undefined, false, Math.PI - spread, aw * 0.5, ah);
  }

  // Osaka umbrella silhouette
  if (hasUmbrella && umbrellaCol) {
    const ux = x + 3 * scale;
    const uy = y - bh - 26 * scale;
    ops.draw(ux - 24 * scale, uy - 9 * scale, 48 * scale, 22 * scale, 3, umbrellaCol);
  }
}

/** Draw animated background crowd band reactive to match excitement */
function drawCrowdRow(
  ops: StageShapeEmitter,
  ctx: StageLifeContext,
  count: number,
  baseY: number,
  scale: number,
  parallaxShift: number,
  color: [number, number, number, number],
  style: 'city' | 'pier' | 'arena_back' | 'arena_front',
) {
  const span = ctx.stageW + 180;
  const t = ctx.frame * 0.085;
  for (let i = 0; i < count; i++) {
    const seed = hash1(i * 3.7 + (style === 'arena_back' ? 19 : 5));
    const x = -90 + (i / count) * span + (seed - 0.5) * 26 + parallaxShift;
    const wave = Math.sin(t * (1 + ctx.excitement * 1.1) - i * 0.55);
    const cheerBounce = Math.max(0, wave) * (2.5 + ctx.excitement * 11.5 + (seed > 0.7 ? 2.5 : 0));
    const armWave = ctx.excitement > 0.22
      ? Math.min(1, ctx.excitement * 0.9 + (Math.sin(t * 2.2 + i * 1.7) * 0.5 + 0.5) * 0.4)
      : seed > 0.65
        ? Math.max(0, Math.sin(t * 0.7 + i * 1.9)) * 0.55
        : 0;

    const hasUmbrella = style === 'city' && seed > 0.62;
    const uCol: [number, number, number, number] =
      i % 3 === 0 ? [0.08, 0.24, 0.32, 0.85] : i % 3 === 1 ? [0.22, 0.09, 0.24, 0.85] : [0.1, 0.12, 0.18, 0.9];

    drawSpectator(
      ops,
      x,
      baseY + (seed - 0.5) * 6,
      scale * (0.9 + seed * 0.22),
      cheerBounce,
      armWave,
      color,
      hasUmbrella,
      uCol,
    );
  }
}

/** Layer rendered behind the fighters (parallax sky lights, crowds, trains, lanterns, spotlights) */
export function drawLivingStageBack(ops: StageShapeEmitter, ctx: StageLifeContext) {
  const { stage, stageW, frame, camX, excitement, powerGlow, superActive } = ctx;
  const floorY = stage.floorY;
  const midCam = camX - stageW * 0.5;
  const t = frame * 0.016;
  const damp = superActive ? 0.45 : 1;

  if (stage.id === 'osaka') {
    // 1. Distant rare lightning flash behind the rain clouds
    const boltCycle = frame % 340;
    if (boltCycle >= 0 && boltCycle < 14 && !superActive) {
      const flashA = boltCycle < 4 ? 0.22 : boltCycle < 8 ? 0.08 : 0.16 * (1 - (boltCycle - 8) / 6);
      ops.draw(0, 0, stageW, floorY - 60, 0, [0.65, 0.85, 1.0, flashA], undefined, true);
      const bx = 380 + (Math.floor(frame / 340) % 3) * 410 - midCam * 0.3;
      ops.draw(bx - 55, 10, 110, floorY * 0.62, 10, [0.75, 0.94, 1.0, flashA * 2.1], [1, 1, 1, 1], true);
    }

    // 2. Pulsing neon signage glow halos along the mid-ground skyline
    const neonLights: { x: number; y: number; w: number; h: number; c: [number, number, number, number]; sp: number }[] = [
      { x: 180, y: 210, w: 190, h: 120, c: [0.06, 0.85, 1.0, 0.22], sp: 2.1 },
      { x: 460, y: 175, w: 220, h: 140, c: [1.0, 0.18, 0.62, 0.20], sp: 1.7 },
      { x: 760, y: 225, w: 210, h: 120, c: [1.0, 0.68, 0.14, 0.20], sp: 2.8 },
      { x: 1090, y: 190, w: 230, h: 135, c: [0.22, 0.95, 0.78, 0.19], sp: 1.5 },
      { x: 1410, y: 215, w: 195, h: 125, c: [1.0, 0.24, 0.44, 0.21], sp: 2.4 },
    ];
    for (let i = 0; i < neonLights.length; i++) {
      const n = neonLights[i];
      const pulse = 0.72 + 0.28 * Math.sin(t * n.sp + i * 1.4) + excitement * 0.25;
      ops.draw(
        n.x - midCam * 0.32 - n.w * 0.5,
        n.y - n.h * 0.5,
        n.w,
        n.h,
        1,
        [n.c[0], n.c[1], n.c[2], n.c[3] * pulse * damp],
        [1, 1, 1, 1],
        true,
      );
    }

    // 3. Elevated night train streaking across Osaka skyline every ~7 seconds
    const trainCycle = (frame % 460) / 460;
    if (trainCycle < 0.58) {
      const prog = trainCycle / 0.58;
      const tx = -420 + prog * (stageW + 840) + midCam * 0.22;
      const ty = floorY - 195;
      // Dark train silhouette
      ops.draw(tx, ty, 380, 26, 0, [0.04, 0.05, 0.09, 0.72]);
      // Headlight beam
      ops.draw(tx + 365, ty + 13, 180, 24, 6, [1.0, 0.94, 0.75, 0.45 * damp], [1, 1, 1, 1], true, 0, 0, 12);
      // Warm glowing passenger windows
      for (let w = 0; w < 9; w++) {
        ops.draw(tx + 18 + w * 39, ty + 7, 26, 11, 0, [1.0, 0.86, 0.48, 0.75 * damp], undefined, true);
      }
      // Subtle cyan rail reflection
      ops.draw(tx - 60, ty + 28, 460, 14, 6, [0.22, 0.82, 1.0, 0.16 * damp], undefined, true);
    }

    // 4. Umbrella-holding sidewalk spectators cheering behind the barrier
    drawCrowdRow(ops, ctx, 20, floorY - 10, 0.88, -midCam * 0.12, [0.05, 0.06, 0.10, 0.86], 'city');

    // 5. Shimmering wet-street neon puddle reflections across the asphalt floor
    const reflColors: [number, number, number][] = [
      [0.12, 0.85, 1.0],
      [1.0, 0.25, 0.65],
      [1.0, 0.72, 0.2],
    ];
    for (let i = 0; i < 8; i++) {
      const rx = 120 + i * 205 + Math.sin(t * 1.3 + i * 1.7) * 18;
      const rw = 115 + Math.sin(t * 2.4 + i) * 28;
      const rc = reflColors[i % reflColors.length];
      const ra = (0.12 + 0.07 * Math.sin(t * 3.1 + i * 2.3)) * damp;
      ops.draw(rx - rw * 0.5, floorY + 12 + (i % 3) * 18, rw, 22, 1, [rc[0], rc[1], rc[2], ra], [1, 1, 1, 1], true);
    }

    // 6. Animated raindrop splash ripples on the wet street floor
    for (let i = 0; i < 16; i++) {
      const phase = ((frame * 0.055 + hash1(i * 11.3) * 10) % 1);
      const bucket = Math.floor(frame * 0.055 + hash1(i * 11.3) * 10);
      const rx = 40 + hash1(i * 7.1 + bucket * 13.7) * (stageW - 80);
      const ry = floorY + 6 + hash1(i * 4.3 + bucket * 9.1) * 52;
      const rad = 6 + phase * 24;
      const ra = (1 - phase) * 0.28 * damp;
      ops.draw(rx - rad, ry - rad * 0.28, rad * 2, rad * 0.56, 2, [0.7, 0.9, 1.0, ra], [1, 1, 1, 1], true);
    }
    return;
  }

  if (stage.id === 'harbor') {
    // 1. Volumetric golden-hour sunbeams slanting across the pier
    for (let i = 0; i < 5; i++) {
      const bx = 180 + i * 270 - midCam * 0.26 + Math.sin(t * 0.35 + i) * 28;
      const ang = 0.28 + Math.sin(t * 0.22 + i * 1.1) * 0.05;
      ops.draw(
        bx,
        -60,
        150 + (i % 2) * 55,
        floorY + 140,
        6,
        [1.0, 0.78, 0.38, (0.09 + 0.03 * Math.sin(t * 0.8 + i)) * damp],
        [1.0, 0.95, 0.75, 1.0],
        true,
        ang,
        75,
        0,
      );
    }

    // 2. Sweeping harbor lighthouse beacon
    const sweep = Math.sin(t * 0.55) * 0.55;
    ops.draw(
      stageW * 0.76 - midCam * 0.3,
      floorY - 265,
      620,
      58,
      6,
      [1.0, 0.92, 0.58, 0.16 * damp],
      [1, 1, 1, 1],
      true,
      sweep - 0.15,
      0,
      29,
    );

    // 3. Shimmering sunset ocean wave glints on the horizon
    for (let i = 0; i < 14; i++) {
      const wx = 80 + i * 112 + Math.sin(t * 0.9 + i * 1.3) * 26 - midCam * 0.2;
      const wy = floorY - 122 + (i % 4) * 14;
      const ww = 64 + Math.sin(t * 2.2 + i * 2.1) * 24;
      const wa = (0.14 + 0.10 * Math.sin(t * 2.9 + i * 1.7)) * damp;
      ops.draw(wx - ww * 0.5, wy, ww, 8, 6, [1.0, 0.85, 0.45, wa], [1, 1, 1, 1], true);
    }

    // 4. Soaring animated seagulls drifting across the dusk sky
    for (let i = 0; i < 6; i++) {
      const sp = 0.22 + hash1(i * 5.2) * 0.25;
      const gx = ((frame * sp + i * 280) % (stageW + 240)) - 120 - midCam * 0.18;
      const gy = 86 + hash1(i * 9.4) * 155 + Math.sin(t * 1.5 + i * 2.1) * 14;
      const flap = Math.sin(t * (5.2 + (i % 3) * 0.8) + i * 1.6) * 0.45;
      const bCol: [number, number, number, number] = [0.18, 0.11, 0.12, 0.82];
      // Left & right wing segments
      ops.draw(gx - 15, gy, 16, 3.2, 0, bCol, undefined, false, -0.25 + flap, 15, 1.6);
      ops.draw(gx, gy, 16, 3.2, 0, bCol, undefined, false, 0.25 - flap, 0, 1.6);
      // Tiny bird body shadow dot
      ops.draw(gx - 2.5, gy - 1.5, 5, 3, 1, bCol);
    }

    // 5. Dockside spectators cheering behind the wooden railing
    drawCrowdRow(ops, ctx, 18, floorY - 12, 0.86, -midCam * 0.14, [0.12, 0.08, 0.08, 0.84], 'pier');

    // 6. Subtle warm golden floor sheen
    ops.draw(0, floorY - 4, stageW, 85, 6, [1.0, 0.68, 0.28, 0.11 * damp], [1.0, 0.9, 0.6, 1], true);
    return;
  }

  if (stage.id === 'temple') {
    // 1. Diagonal sacred shafts of moonlight / twilight breaking through smoke
    for (let i = 0; i < 4; i++) {
      const lx = 220 + i * 330 - midCam * 0.24 + Math.sin(t * 0.3 + i) * 20;
      ops.draw(
        lx,
        -40,
        165,
        floorY + 120,
        6,
        [1.0, 0.86, 0.56, (0.08 + 0.04 * Math.sin(t * 0.7 + i * 1.4)) * damp],
        [1, 0.98, 0.85, 1],
        true,
        0.24,
        82,
        0,
      );
    }

    // 2. Rolling mystic mist banks drifting across the temple courtyard
    for (let i = 0; i < 10; i++) {
      const sp = 0.28 + (i % 3) * 0.14;
      const mx = ((frame * sp + i * 210) % (stageW + 460)) - 230 - midCam * 0.2;
      const my = floorY - 115 + (i % 3) * 32 + Math.sin(t * 0.6 + i) * 8;
      ops.draw(mx, my, 360, 120, 3, [0.85, 0.80, 0.92, 0.12 * damp]);
    }

    // 3. Swaying warm red-amber temple paper lanterns along the eaves
    const lanternXs = [190, 410, 640, 960, 1190, 1420];
    for (let i = 0; i < lanternXs.length; i++) {
      const sway = Math.sin(t * 1.6 + i * 1.3) * 7;
      const lx = lanternXs[i] - midCam * 0.22 + sway;
      const ly = 148 + (i % 2) * 36;
      const flicker = 0.86 + 0.14 * Math.sin(t * 7.5 + i * 3.1);
      // Warm glow halo
      ops.draw(lx - 58, ly - 58, 116, 116, 1, [1.0, 0.44, 0.12, 0.24 * flicker * damp], [1.0, 0.86, 0.42, 1], true);
      // Hanging cord
      ops.draw(lx - 1.2, ly - 95, 2.4, 82, 0, [0.16, 0.08, 0.06, 0.72]);
      // Lantern paper body
      ops.draw(lx - 14, ly - 18, 28, 36, 1, [0.95, 0.24, 0.14, 0.92], [1.0, 0.85, 0.42, 1], true);
    }

    // 4. Floating glowing spirit wisps / fireflies drifting in sinuous paths
    for (let i = 0; i < 14; i++) {
      const wx = 110 + hash1(i * 6.3) * (stageW - 220) + Math.sin(t * (0.9 + (i % 4) * 0.25) + i * 2.2) * 38;
      const wy = floorY - 55 - ((frame * (0.35 + (i % 3) * 0.15) + hash1(i * 4.1) * 340) % 340);
      const pulse = 0.45 + 0.55 * Math.sin(t * 3.6 + i * 1.8);
      const col: [number, number, number, number] =
        i % 2 === 0 ? [1.0, 0.78, 0.28, 0.58 * pulse * damp] : [0.55, 0.95, 1.0, 0.46 * pulse * damp];
      ops.draw(wx - 16, wy - 16, 32, 32, 8, col, [1, 1, 1, 1], true);
    }

    // 5. Arcane stone courtyard floor seal faintly pulsing with fighters' energy
    const sealAlpha = (0.14 + powerGlow * 0.20 + excitement * 0.16) * damp;
    ops.draw(
      stageW * 0.5,
      floorY + 12,
      460,
      115,
      7,
      [1.0, 0.62, 0.18, sealAlpha],
      [1.0, 0.92, 0.58, 1.0],
      true,
      t * 0.14,
      230,
      57.5,
    );
    return;
  }

  // COLOSSEUM — Grand Championship Arena!
  // 1. Six crisscrossing sweeping stadium spotlights (speed up with hype!)
  const spotSpeed = 0.55 + excitement * 0.95 + (superActive ? 0.6 : 0);
  const spotColors: [number, number, number][] = [
    [1.0, 0.86, 0.46],
    [1.0, 0.36, 0.24],
    [0.45, 0.78, 1.0],
  ];
  for (let i = 0; i < 6; i++) {
    const sx = 180 + i * 250 - midCam * 0.25;
    const sweep = Math.sin(t * spotSpeed + i * 1.15) * 0.48 + (i % 2 === 0 ? -0.15 : 0.15);
    const col = spotColors[i % spotColors.length];
    ops.draw(
      sx,
      -40,
      175,
      floorY + 160,
      6,
      [col[0], col[1], col[2], (0.14 + excitement * 0.09) * damp],
      [1.0, 0.98, 0.88, 1.0],
      true,
      sweep,
      87.5,
      0,
    );
  }

  // 2. Massive 2-tier roaring spectator crowd with wave motion
  drawCrowdRow(ops, ctx, 30, floorY - 56, 0.72, -midCam * 0.22, [0.06, 0.04, 0.08, 0.80], 'arena_back');
  drawCrowdRow(ops, ctx, 24, floorY - 12, 0.92, -midCam * 0.12, [0.04, 0.03, 0.06, 0.92], 'arena_front');

  // 3. Random camera flashbulbs popping across the dark stands
  const flashRate = 4 + Math.floor(excitement * 10);
  for (let i = 0; i < flashRate; i++) {
    const bucket = Math.floor(frame * 0.16 + i * 3.7);
    const trigger = hash1(bucket * 17.3 + i * 41.1);
    if (trigger > 0.78) {
      const fx = 60 + hash1(bucket * 7.7 + i * 19.1) * (stageW - 120) - midCam * 0.18;
      const fy = floorY - 140 + hash1(bucket * 11.9 + i * 23.3) * 115;
      const fs = 22 + (trigger - 0.78) * 90;
      ops.draw(fx - fs * 0.5, fy - fs * 0.5, fs, fs, 8, [1.0, 0.96, 0.85, 0.78], [1, 1, 1, 1], true);
    }
  }

  // 4. Blazing championship fire braziers on left and right arena pillars
  const brazierXs = [150, stageW - 150];
  for (let i = 0; i < brazierXs.length; i++) {
    const bx = brazierXs[i];
    const by = floorY - 108;
    const flick = 0.88 + 0.18 * Math.sin(t * 14 + i * 2.5);
    // Brazier pedestal glow
    ops.draw(bx - 110, by - 95, 220, 190, 1, [1.0, 0.42, 0.08, 0.28 * flick * damp], [1.0, 0.86, 0.35, 1], true);
    // Multi-layer animated flame plume
    ops.draw(bx - 32 * flick, by - 115 * flick, 64 * flick, 130 * flick, 9, [1.0, 0.38, 0.08, 0.88], [1.0, 0.92, 0.42, 1], true);
    ops.draw(bx - 18 * flick, by - 78 * flick, 36 * flick, 90 * flick, 9, [1.0, 0.78, 0.2, 0.9], [1, 1, 1, 1], true);
    // Rising embers from each brazier
    for (let e = 0; e < 4; e++) {
      const ep = ((frame * 0.04 + e * 0.25 + i * 0.5) % 1);
      const ex = bx + Math.sin(t * 5 + e * 2.1 + i) * (18 + ep * 22);
      const ey = by - 40 - ep * 165;
      ops.draw(ex - 6, ey - 6, 12, 12, 1, [1.0, 0.72, 0.2, (1 - ep) * 0.85], [1, 1, 1, 1], true);
    }
  }

  // 5. Golden arena confetti / spark shower during high excitement or K.O.
  if (excitement > 0.45 || ctx.isKoSlow) {
    const count = ctx.isKoSlow ? 26 : 14;
    for (let i = 0; i < count; i++) {
      const cy = ((frame * (1.8 + (i % 4) * 0.55) + hash1(i * 13.7) * 520) % (floorY + 20));
      const cx = 60 + hash1(i * 8.1) * (stageW - 120) + Math.sin(t * 2.5 + i) * 32;
      const col: [number, number, number, number] =
        i % 3 === 0 ? [1.0, 0.86, 0.28, 0.85] : i % 3 === 1 ? [1.0, 0.45, 0.25, 0.8] : [1.0, 1.0, 1.0, 0.75];
      ops.draw(cx - 4, cy - 4, 8, 8, 0, col, undefined, true, t * 4 + i);
    }
  }
}

/** Subtle foreground atmospheric layer drifting past fighters' feet for true SNK 2.5D depth */
export function drawLivingStageFront(ops: StageShapeEmitter, ctx: StageLifeContext) {
  const { stage, stageW, frame, superActive } = ctx;
  const floorY = stage.floorY;
  const damp = superActive ? 0.35 : 1;

  if (stage.id === 'temple') {
    for (let i = 0; i < 6; i++) {
      const mx = ((frame * (0.48 + (i % 2) * 0.2) + i * 320) % (stageW + 480)) - 240;
      const my = floorY - 26 + (i % 2) * 28;
      ops.draw(mx, my, 380, 92, 3, [0.88, 0.82, 0.94, 0.08 * damp]);
    }
  } else if (stage.id === 'harbor') {
    for (let i = 0; i < 5; i++) {
      const mx = ((frame * (0.55 + (i % 2) * 0.22) + i * 360) % (stageW + 460)) - 230;
      ops.draw(mx, floorY - 12, 340, 74, 3, [1.0, 0.76, 0.42, 0.065 * damp], undefined, true);
    }
  } else if (stage.id === 'osaka') {
    // Faint drifting rain mist right above wet asphalt
    for (let i = 0; i < 5; i++) {
      const mx = ((frame * 0.65 + i * 350) % (stageW + 480)) - 240;
      ops.draw(mx, floorY - 18, 360, 76, 3, [0.48, 0.78, 0.98, 0.065 * damp]);
    }
  } else if (stage.id === 'colosseum') {
    // Warm arena dust haze near bottom corners
    for (let i = 0; i < 4; i++) {
      const mx = ((frame * 0.42 + i * 420) % (stageW + 480)) - 240;
      ops.draw(mx, floorY - 16, 400, 82, 3, [1.0, 0.56, 0.22, 0.06 * damp], undefined, true);
    }
  }
}
