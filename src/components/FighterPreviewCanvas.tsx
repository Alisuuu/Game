import { useEffect, useRef } from 'react';
import { drawFighter } from '../game/fighterRenderer';
import { FIGHTER_MAP } from '../game/roster';
import { initSpriteAtlas } from '../game/spriteAtlas';
import { FighterId, FighterRuntime } from '../game/types';

interface FighterPreviewCanvasProps {
  fighterId: FighterId;
  facing: 1 | -1;
  width?: number;
  height?: number;
  className?: string;
}

export function FighterPreviewCanvas({
  fighterId,
  facing,
  width = 280,
  height = 300,
  className = '',
}: FighterPreviewCanvasProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    initSpriteAtlas();
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const def = FIGHTER_MAP[fighterId];
    let frame = 0;
    let rafId = 0;

    const dummy: FighterRuntime = {
      playerIndex: facing === 1 ? 0 : 1,
      def,
      x: width / 2,
      y: 0,
      vx: 0,
      vy: 0,
      facing,
      hp: def.maxHp,
      displayHp: def.maxHp,
      maxHp: def.maxHp,
      guard: 100,
      maxGuard: 100,
      power: 0,
      maxPower: 300,
      maxModeTimer: 0,
      maxModeDuration: 420,
      state: 'IDLE',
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
      maxComboReached: 0,
      superCount: 0,
      totalDamageDealt: 0,
      koDone: false,
      inputLocked: false,
      ribbon: [],
      lastHitMoveId: null,
      counterBannerTimer: 0,
      isLastMember: false,
      pendingThrowTarget: false,
      hasAirAttacked: false,
    };

    const tick = () => {
      frame++;
      ctx.clearRect(0, 0, width, height);

      const g = ctx.createRadialGradient(width / 2, height - 30, 8, width / 2, height - 30, 108);
      g.addColorStop(0, `${def.palette.aura}55`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(width / 2, height - 28, 104, 24, 0, 0, Math.PI * 2);
      ctx.fill();

      drawFighter(ctx, dummy, height - 30, frame, false);
      rafId = requestAnimationFrame(tick);
    };

    tick();
    return () => cancelAnimationFrame(rafId);
  }, [fighterId, facing, width, height]);

  return <canvas ref={ref} width={width} height={height} className={`[image-rendering:auto] ${className}`} />;
}
