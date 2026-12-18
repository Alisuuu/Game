import { useEffect, useRef, useState } from 'react';
import { drawFighterPortrait } from '../game/fighterRenderer';
import { FIGHTER_MAP } from '../game/roster';
import { onAtlasReady } from '../game/spriteAtlas';
import { FighterId } from '../game/types';

interface PortraitCanvasProps {
  fighterId: FighterId;
  width?: number;
  height?: number;
  flipped?: boolean;
  className?: string;
}

export function PortraitCanvas({
  fighterId,
  width = 160,
  height = 160,
  flipped = false,
  className = '',
}: PortraitCanvasProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const [atlasVersion, setAtlasVersion] = useState(0);

  useEffect(() => {
    return onAtlasReady(() => setAtlasVersion((v) => v + 1));
  }, []);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const def = FIGHTER_MAP[fighterId];
    if (!def) return;
    drawFighterPortrait(ctx, def, width, height, flipped);
  }, [fighterId, width, height, flipped, atlasVersion]);

  return (
    <canvas
      ref={ref}
      width={width}
      height={height}
      aria-label={`Retrato de ${FIGHTER_MAP[fighterId]?.name ?? fighterId}`}
      className={className}
    />
  );
}
