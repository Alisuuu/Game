import { useEffect } from 'react';
import { STAGE_MAP } from '../game/assets';
import { arcadeAudio } from '../game/audio';
import { FIGHTER_MAP } from '../game/roster';
import { BossTier, FighterId, StageId } from '../game/types';
import { PortraitCanvas } from './PortraitCanvas';

interface VsScreenProps {
  p1Team: FighterId[];
  p2Team: FighterId[];
  stageId: StageId;
  roundLabel?: string;
  bossTier?: BossTier;
  onDone: () => void;
}

export function VsScreen({ p1Team, p2Team, stageId, roundLabel, bossTier, onDone }: VsScreenProps) {
  const stage = STAGE_MAP[stageId];

  useEffect(() => {
    arcadeAudio.playVsClash();
    const timer = window.setTimeout(onDone, 2200);
    return () => clearTimeout(timer);
  }, [onDone]);

  return (
    <div
      onClick={onDone}
      className="relative w-full h-full overflow-hidden bg-[#0b0a0f] flex flex-col items-center justify-center cursor-pointer"
    >
      {/* Stage Backdrop */}
      <img
        src={stage.image}
        alt={stage.name}
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover opacity-35 blur-[2px] scale-105"
      />
      <div className={`absolute inset-0 ${
        bossTier === 'FINAL_BOSS'
          ? 'bg-gradient-to-r from-amber-950/80 via-black/70 to-red-950/85'
          : bossTier === 'SUB_BOSS'
            ? 'bg-gradient-to-r from-fuchsia-950/80 via-black/70 to-purple-950/85'
            : 'bg-gradient-to-r from-amber-950/75 via-black/65 to-red-950/75'
      }`} />

      {/* Impact Flash */}
      <div className="absolute inset-0 bg-white pointer-events-none animate-vs-flash" />

      <div className="relative z-10 w-full max-w-6xl px-6">
        {roundLabel && (
          <div className={`text-center tracking-[0.26em] font-semibold mb-4 ${
            bossTier === 'FINAL_BOSS'
              ? 'text-sm text-amber-300'
              : bossTier === 'SUB_BOSS'
                ? 'text-sm text-fuchsia-300'
                : 'text-xs text-amber-400'
          }`}>
            {roundLabel} · {stage.name}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-11 gap-4 items-center">
          {/* P1 Team */}
          <div className="md:col-span-5 flex flex-col items-center gap-3">
            <div className="font-arcade italic text-2xl font-bold text-amber-400 tracking-wide">
              {p1Team.length === 3 ? 'Time Desafiante' : FIGHTER_MAP[p1Team[0]].teamName}
            </div>
            <div className="flex items-end justify-center gap-3">
              {p1Team.map((fid, idx) => (
                <div
                  key={fid}
                  className={`relative overflow-hidden border-2 border-amber-400 shadow-2xl ${
                    idx === 0 ? 'w-36 h-48 md:w-44 md:h-56 z-10' : 'w-24 h-36 md:w-28 md:h-40 opacity-90'
                  }`}
                >
                  <PortraitCanvas fighterId={fid} width={180} height={220} className="w-full h-full object-cover" />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 to-transparent p-2">
                    <div className="font-arcade italic text-lg font-extrabold text-white leading-none">
                      {FIGHTER_MAP[fid].name}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Center VS */}
          <div className="md:col-span-1 flex items-center justify-center py-2">
            <span className="font-arcade italic font-extrabold text-7xl md:text-8xl text-transparent bg-clip-text bg-gradient-to-b from-amber-200 via-amber-400 to-red-600 drop-shadow-[0_10px_28px_rgba(0,0,0,0.95)] animate-banner-slam">
              VS
            </span>
          </div>

          {/* P2 Team */}
          <div className="md:col-span-5 flex flex-col items-center gap-3">
            <div className={`font-arcade italic text-2xl font-bold tracking-wide ${
              bossTier === 'FINAL_BOSS'
                ? 'text-amber-300'
                : bossTier === 'SUB_BOSS'
                  ? 'text-fuchsia-300'
                  : 'text-red-400'
            }`}>
              {bossTier === 'FINAL_BOSS'
                ? '★ CHEFE FINAL ★'
                : bossTier === 'SUB_BOSS'
                  ? 'SUB-CHEFE · GUARDIÃO'
                  : FIGHTER_MAP[p2Team[0]].teamName}
            </div>
            <div className="flex items-end justify-center gap-3 flex-row-reverse">
              {p2Team.map((fid, idx) => (
                <div
                  key={fid}
                  className={`relative overflow-hidden border-2 border-red-500 shadow-2xl ${
                    idx === 0 ? 'w-36 h-48 md:w-44 md:h-56 z-10' : 'w-24 h-36 md:w-28 md:h-40 opacity-90'
                  }`}
                >
                  <PortraitCanvas fighterId={fid} width={180} height={220} flipped className="w-full h-full object-cover" />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 to-transparent p-2 text-right">
                    <div className="font-arcade italic text-lg font-extrabold text-white leading-none">
                      {FIGHTER_MAP[fid].name}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <p className="relative z-10 mt-8 text-xs text-stone-400">
        Clique para começar imediatamente
      </p>
    </div>
  );
}
