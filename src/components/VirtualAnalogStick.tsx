import React, { useCallback, useEffect, useRef, useState } from 'react';

interface VirtualAnalogStickProps {
  onMove: (x: number, y: number, active: boolean) => void;
  size?: number;
}

const DIR_GATES: { deg: number; label: string; key: string }[] = [
  { deg: 0, label: '→', key: 'r' },
  { deg: 45, label: '↗', key: 'ur' },
  { deg: 90, label: '↑', key: 'u' },
  { deg: 135, label: '↖', key: 'ul' },
  { deg: 180, label: '←', key: 'l' },
  { deg: -135, label: '↙', key: 'dl' },
  { deg: -90, label: '↓', key: 'd' },
  { deg: -45, label: '↘', key: 'dr' },
];

export function VirtualAnalogStick({ onMove, size = 136 }: VirtualAnalogStickProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0, active: false, activeDeg: null as number | null });

  const maxTravel = size * 0.34;
  const knobSize = size * 0.42;

  const updateFromClientPos = useCallback(
    (clientX: number, clientY: number) => {
      const el = baseRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = clientX - cx;
      const dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      const clampedDist = Math.min(maxTravel, dist);
      const nx = dist > 0.001 ? dx / dist : 0;
      const ny = dist > 0.001 ? dy / dist : 0;
      const kx = nx * clampedDist;
      const ky = ny * clampedDist;
      const normX = kx / maxTravel;
      const normY = ky / maxTravel;

      let activeDeg: number | null = null;
      if (clampedDist / maxTravel >= 0.24) {
        const angle = Math.atan2(-normY, normX) * (180 / Math.PI);
        // Snap indicator to nearest 45-degree octagonal gate sector
        activeDeg = Math.round(angle / 45) * 45;
        if (activeDeg === -180) activeDeg = 180;
      }

      setKnob({ x: kx, y: ky, active: true, activeDeg });
      onMove(normX, normY, true);
    },
    [maxTravel, onMove],
  );

  const resetStick = useCallback(() => {
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0, active: false, activeDeg: null });
    onMove(0, 0, false);
  }, [onMove]);

  useEffect(() => {
    return () => {
      onMove(0, 0, false);
    };
  }, [onMove]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== null) return;
    e.preventDefault();
    pointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromClientPos(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    updateFromClientPos(e.clientX, e.clientY);
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    resetStick();
  };

  // Determine glowing directional ticks matching active 8-way gate
  const isGateLit = (deg: number) => {
    if (knob.activeDeg === null) return false;
    return knob.activeDeg === deg;
  };

  return (
    <div
      ref={baseRef}
      role="application"
      aria-label="Analógico Arcade"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onLostPointerCapture={resetStick}
      className="relative select-none touch-none rounded-full bg-gradient-to-b from-stone-900/75 via-black/80 to-stone-950/90 border-2 border-amber-400/50 shadow-[0_0_24px_rgba(0,0,0,0.85),inset_0_2px_12px_rgba(251,191,36,0.16)] backdrop-blur-[2px] cursor-grab active:cursor-grabbing"
      style={{ width: size, height: size }}
    >
      {/* Inner Octagonal SNK Gate Ring */}
      <div className="pointer-events-none absolute inset-[14%] rounded-full border border-white/15 bg-black/50" />
      <div className="pointer-events-none absolute inset-[30%] rounded-full border border-amber-300/20" />

      {/* 8-Way Restrictor Gate Direction Ticks */}
      {DIR_GATES.map((g) => {
        const rad = (g.deg * Math.PI) / 180;
        const rPct = 41;
        const leftPct = 50 + Math.cos(rad) * rPct;
        const topPct = 50 - Math.sin(rad) * rPct;
        const lit = isGateLit(g.deg);
        return (
          <span
            key={g.key}
            className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 text-[10px] font-bold leading-none transition-colors duration-75 ${
              lit ? 'text-amber-300 drop-shadow-[0_0_6px_rgba(251,191,36,0.95)] scale-125' : 'text-stone-400/60'
            }`}
            style={{ left: `${leftPct}%`, top: `${topPct}%` }}
          >
            {g.label}
          </span>
        );
      })}

      {/* Shaft shadow */}
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 rounded-full bg-black/70"
        style={{
          width: knobSize * 0.42,
          height: knobSize * 0.42,
          transform: `translate(calc(-50% + ${knob.x * 0.45}px), calc(-50% + ${knob.y * 0.45}px))`,
        }}
      />

      {/* Arcade Ball-Top Stick */}
      <div
        className={`pointer-events-none absolute left-1/2 top-1/2 rounded-full border-2 transition-shadow duration-75 ${
          knob.active
            ? 'bg-gradient-to-br from-amber-200 via-red-500 to-red-900 border-amber-200 shadow-[0_0_18px_rgba(239,68,68,0.85),inset_0_4px_8px_rgba(255,255,255,0.45)]'
            : 'bg-gradient-to-br from-red-300 via-red-600 to-red-950 border-amber-300/75 shadow-[0_6px_14px_rgba(0,0,0,0.85),inset_0_3px_6px_rgba(255,255,255,0.35)]'
        }`}
        style={{
          width: knobSize,
          height: knobSize,
          transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))`,
        }}
      >
        <div className="absolute top-[18%] left-[22%] w-[28%] h-[22%] rounded-full bg-white/55 blur-[1px]" />
      </div>
    </div>
  );
}
