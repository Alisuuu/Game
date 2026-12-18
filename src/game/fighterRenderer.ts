import { FIGHTER_SPRITE_SPECS, getFighterNamedPose, getFighterPortraitCanvas, PoseName } from './spriteAtlas';
import { FighterDefinition, FighterRuntime } from './types';

function choosePoseName(f: FighterRuntime, time: number): PoseName {
  const m = f.currentMove;
  const sf = f.stateFrame;

  switch (f.state) {
    case 'IDLE':
    case 'INTRO':
      return 'idle';
    case 'WALK_F':
    case 'WALK_B':
      return Math.floor(time / 9) % 2 === 0 ? 'idle' : f.state === 'WALK_F' ? 'runB' : 'block';
    case 'RUN':
      return Math.floor(time / 5) % 2 === 0 ? 'runA' : 'runB';
    case 'BACKSTEP':
      return 'hitstun';
    case 'CROUCH':
      return 'crouch';
    case 'JUMP_START':
      return 'crouch';
    case 'JUMP':
      return f.vy < 0 ? 'uppercut' : 'kick';
    case 'BLOCK':
      return 'block';
    case 'GUARD_CRUSH':
    case 'HITSTUN':
    case 'THROWN':
      return 'hitstun';
    case 'KNOCKDOWN':
    case 'KO':
      return 'ko';
    case 'WAKEUP':
      return sf < 6 ? 'ko' : 'crouch';
    case 'ROLL_F':
    case 'ROLL_B':
      return 'crouch';
    case 'MAX_ACTIVATE':
    case 'VICTORY':
      return 'special';
    case 'THROW_START':
      return sf < 4 ? 'punch' : 'special';
    case 'ATTACK': {
      if (!m) return 'punch';
      const inStartup = sf < m.startup;
      const inRecovery = sf >= m.startup + m.active;
      const p = m.pose;

      // Real KOF 3-phase anticipation -> active strike -> snap-back keyframes!
      if (inStartup && m.startup >= 6) {
        if (m.crouchOnly || p === 'cr_hk' || p === 'cr_lk' || p === 'cr_lp' || p === 'cr_hp' || p === 'uppercut') {
          return 'crouch';
        }
        return 'idle';
      }

      if (p === 'lp' || p === 'hp' || p === 'dash_punch' || p === 'shoulder' || p === 'cd' || p === 'cmd_overhead' || p === 'cmd_strike') {
        return inRecovery && sf > m.startup + m.active + 6 ? 'idle' : 'punch';
      }
      if (p === 'cr_lp' || p === 'cr_lk' || p === 'cr_hk' || p === 'slide') {
        return inRecovery && sf > m.startup + m.active + 5 ? 'crouch' : 'sweep';
      }
      if (p === 'cr_hp' || p === 'uppercut') {
        return inRecovery && sf > m.startup + m.active + 8 ? 'kick' : 'uppercut';
      }
      if (p === 'lk' || p === 'hk' || p === 'rush_kick' || p === 'air_lk' || p === 'air_hk' || p === 'air_lp' || p === 'air_hp') {
        return inRecovery && sf > m.startup + m.active + 6 ? 'idle' : 'kick';
      }
      if (p === 'rekka_1') return 'punch';
      if (p === 'rekka_2') return 'kick';
      if (p === 'rekka_3') return 'uppercut';
      if (p === 'counter') return 'block';
      if (p === 'fireball' || p === 'super_flame' || p === 'sdm_dragon' || p === 'stomp' || p === 'neo_max') {
        return 'special';
      }
      return 'punch';
    }
    default:
      return 'idle';
  }
}

export function drawFighter(
  ctx: CanvasRenderingContext2D,
  f: FighterRuntime,
  floorY: number,
  time: number,
  showHitboxes = false,
) {
  const spec = FIGHTER_SPRITE_SPECS[f.def.id];
  const poseName = choosePoseName(f, time);
  const result = getFighterNamedPose(f.def.id, poseName);

  const drawX = f.x + f.shakeOffset;
  const drawY = floorY + f.y;
  const targetH = 228 * spec.heightScale;

  // Ground contact shadow
  const airRatio = Math.max(0.24, 1 - Math.abs(f.y) / 360);
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.54)';
  ctx.beginPath();
  ctx.ellipse(f.x, floorY + 6, (poseName === 'ko' ? 98 : 66) * airRatio, 13 * airRatio, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // MAX Mode golden flame aura
  if (f.maxModeTimer > 0 || f.state === 'MAX_ACTIVATE') {
    ctx.save();
    const pulse = 1 + Math.sin(time * 0.44) * 0.16;
    const grad = ctx.createRadialGradient(
      drawX,
      drawY - targetH * 0.5,
      14,
      drawX,
      drawY - targetH * 0.5,
      targetH * 0.76 * pulse,
    );
    grad.addColorStop(0, 'rgba(254, 240, 138, 0.6)');
    grad.addColorStop(0.5, 'rgba(245, 158, 11, 0.3)');
    grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(drawX, drawY - targetH * 0.5, targetH * 0.76 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  if (result) {
    const sprite = result.pose;
    const scale = targetH / Math.max(85, sprite.refH);
    const dw = sprite.w * scale;
    const dh = sprite.h * scale;

    let sx = 1;
    let sy = 1;
    let rot = 0;
    let offsetY = 0;

    if (f.state === 'IDLE' || f.state === 'INTRO') {
      const b = Math.sin(time * 0.15 + f.playerIndex * 1.7);
      sy = 1 + b * 0.014;
      sx = 1 - b * 0.01;
    } else if (f.state === 'WALK_F' || f.state === 'WALK_B') {
      offsetY = Math.abs(Math.sin(time * 0.28)) * -5;
    } else if (f.state === 'RUN') {
      offsetY = Math.abs(Math.sin(time * 0.48)) * -7;
    } else if (f.state === 'ROLL_F' || f.state === 'ROLL_B') {
      const dir = f.state === 'ROLL_F' ? 1 : -1;
      rot = dir * f.stateFrame * 0.46;
      sy = 0.88;
    } else if (result.isFallbackKo) {
      rot = -Math.PI * 0.48;
      offsetY = -24;
    }

    // Crisp KOF afterimage ghost trail during Run, Roll, EX, Specials, Supers, MAX Mode
    const hasTrail =
      f.state === 'RUN' ||
      f.state === 'ROLL_F' ||
      f.state === 'ROLL_B' ||
      (f.state === 'ATTACK' &&
        f.currentMove &&
        (f.currentMove.type === 'SUPER_DM' ||
          f.currentMove.type === 'SUPER_SDM' ||
          f.currentMove.type === 'SUPER_NEO' ||
          f.currentMove.type === 'SPECIAL'));

    if (hasTrail) {
      for (let g = 2; g >= 1; g--) {
        ctx.save();
        ctx.translate(drawX - f.vx * g * 2.0, drawY + offsetY);
        ctx.scale(f.facing * sx, sy);
        ctx.rotate(rot);
        ctx.globalAlpha = 0.26 / g;
        ctx.drawImage(sprite.canvas, -dw / 2, -dh, dw, dh);
        ctx.restore();
      }
    }

    ctx.save();
    ctx.translate(drawX, drawY + offsetY);
    if (f.state === 'ROLL_F' || f.state === 'ROLL_B') {
      ctx.translate(0, -dh * 0.45);
      ctx.scale(f.facing * sx, sy);
      ctx.rotate(rot);
      ctx.translate(0, dh * 0.45);
    } else {
      ctx.scale(f.facing * sx, sy);
      ctx.rotate(rot);
    }

    if (f.wakeupInvuln > 0 && Math.floor(f.wakeupInvuln / 2) % 2 === 0) {
      ctx.globalAlpha = 0.6;
    } else if (f.state === 'ROLL_F' || f.state === 'ROLL_B') {
      ctx.globalAlpha = 0.82;
    }

    if (spec.tint || f.def.id === 'omega') {
      ctx.shadowColor = spec.tint ?? '#eab308';
      ctx.shadowBlur = f.maxModeTimer > 0 ? 22 : 9;
    }

    ctx.drawImage(sprite.canvas, -dw / 2, -dh, dw, dh);
    ctx.shadowBlur = 0;

    if (f.flashFrames > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = f.state === 'BLOCK' ? 'rgba(125, 211, 252, 0.72)' : 'rgba(255, 255, 255, 0.78)';
      ctx.fillRect(-dw, -dh - 20, dw * 2, dh + 40);
      ctx.restore();
    }

    ctx.restore();

    // Dynamic KOF weapon/energy slash arc during active frames
    if (
      f.state === 'ATTACK' &&
      f.currentMove &&
      f.stateFrame >= f.currentMove.startup &&
      f.stateFrame < f.currentMove.startup + f.currentMove.active
    ) {
      const m = f.currentMove;
      const isSuper = m.type === 'SUPER_DM' || m.type === 'SUPER_SDM' || m.type === 'SUPER_NEO';
      if (isSuper || m.type === 'SPECIAL' || m.type === 'BLOWBACK' || m.type === 'COMMAND') {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const cx = f.x + f.facing * (m.hitbox.x + m.hitbox.w * 0.5);
        const cy = drawY + m.hitbox.y + m.hitbox.h * 0.5;
        const rad = Math.max(m.hitbox.w, m.hitbox.h) * (m.type === 'SUPER_NEO' ? 1.25 : isSuper ? 0.95 : 0.65);
        if (rad > 8) {
          const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
          g.addColorStop(0, '#ffffff');
          g.addColorStop(0.45, m.effectColor);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(cx, cy, rad, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // Crisp Block Shield Arc
    if (f.state === 'BLOCK') {
      ctx.save();
      ctx.translate(drawX, drawY);
      ctx.scale(f.facing, 1);
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 6;
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(38, -targetH * 0.52, targetH * 0.34, -1.05, 1.05);
      ctx.stroke();
      ctx.restore();
    }
  } else {
    ctx.save();
    ctx.fillStyle = f.def.palette.primary;
    ctx.strokeStyle = f.def.palette.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(drawX - 36, drawY - 190, 72, 185, 16);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Training Hitbox / Hurtbox Debug Overlay
  if (showHitboxes) {
    ctx.save();
    const hurtH = f.state === 'CROUCH' ? 115 : 178;
    ctx.strokeStyle = '#22c55e';
    ctx.fillStyle = 'rgba(34, 197, 94, 0.16)';
    ctx.lineWidth = 2;
    ctx.fillRect(f.x - 36, drawY - hurtH, 72, hurtH);
    ctx.strokeRect(f.x - 36, drawY - hurtH, 72, hurtH);

    if (
      f.state === 'ATTACK' &&
      f.currentMove &&
      f.stateFrame >= f.currentMove.startup &&
      f.stateFrame < f.currentMove.startup + f.currentMove.active
    ) {
      const hb = f.currentMove.hitbox;
      const hx = f.facing === 1 ? f.x + hb.x : f.x - hb.x - hb.w;
      const hy = drawY + hb.y;
      ctx.strokeStyle = '#ef4444';
      ctx.fillStyle = 'rgba(239, 68, 68, 0.28)';
      ctx.fillRect(hx, hy, hb.w, hb.h);
      ctx.strokeRect(hx, hy, hb.w, hb.h);
    }
    ctx.restore();
  }
}

export function drawFighterPortrait(
  ctx: CanvasRenderingContext2D,
  def: FighterDefinition,
  width: number,
  height: number,
  flipped = false,
) {
  ctx.save();
  ctx.clearRect(0, 0, width, height);

  const imgCanvas = getFighterPortraitCanvas(def.id);
  if (imgCanvas) {
    if (flipped) {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    }
    const srcRatio = imgCanvas.width / imgCanvas.height;
    const dstRatio = width / height;
    let dw = width;
    let dh = height;
    let dx = 0;
    let dy = 0;
    if (dstRatio > srcRatio) {
      dh = width / srcRatio;
      dy = (height - dh) * 0.22;
    } else {
      dw = height * srcRatio;
      dx = (width - dw) * 0.5;
    }
    ctx.drawImage(imgCanvas, dx, dy, dw, dh);
    ctx.restore();
    return;
  }

  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#141118');
  bg.addColorStop(0.55, def.palette.primaryDark);
  bg.addColorStop(1, def.palette.secondary);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}
