import { STAGE_MAP } from '../game/assets';
import { arcadeAudio } from '../game/audio';
import { FIGHTER_MAP } from '../game/roster';
import { MatchResult } from '../game/types';
import { PortraitCanvas } from './PortraitCanvas';

interface ResultScreenProps {
  result: MatchResult;
  ladderLabels?: string[];
  onNextArcade: () => void;
  onRematch: () => void;
  onChangeTeam: () => void;
  onTitle: () => void;
}

export function ResultScreen({
  result,
  ladderLabels,
  onNextArcade,
  onRematch,
  onChangeTeam,
  onTitle,
}: ResultScreenProps) {
  const mvp = FIGHTER_MAP[result.mvpId];
  const stage = STAGE_MAP[result.stageId];
  const p1Won = result.winner === 0;
  const totalStages = result.arcadeTotalStages ?? ladderLabels?.length ?? 6;
  const canAdvanceArcade = result.mode === 'ARCADE' && p1Won && !result.arcadeComplete;

  return (
    <div className="relative w-full h-full flex items-center justify-center overflow-hidden bg-[#0b0a0f] p-6">
      <img
        src={stage.image}
        alt={stage.name}
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover opacity-35 blur-[2px]"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/70 to-black/80" />

      <div className="relative z-10 w-full max-w-4xl grid grid-cols-1 md:grid-cols-12 gap-8 items-center bg-[#121018]/90 border border-amber-500/40 p-6 md:p-8 kof-cut shadow-2xl">
        {/* MVP Portrait */}
        <div className="md:col-span-5 flex flex-col items-center">
          <div className="w-full max-w-[260px] aspect-[4/5] border-2 border-amber-400 overflow-hidden shadow-2xl">
            <PortraitCanvas fighterId={mvp.id} width={280} height={350} className="w-full h-full object-cover" />
          </div>
          <div className="mt-3 text-center">
            <div className="font-arcade italic text-3xl font-extrabold text-white leading-none">
              {mvp.name}
            </div>
            <div className="text-xs text-amber-400 mt-1">{mvp.title} · {mvp.teamName}</div>
          </div>
        </div>

        {/* Summary & Actions */}
        <div className="md:col-span-7 flex flex-col gap-5">
          <div>
            <p className="text-xs font-medium tracking-[0.2em] text-amber-400 uppercase mb-1">
              {result.arcadeComplete
                ? 'Campeão do Torneio!'
                : p1Won
                ? 'Vitória'
                : 'Fim de Luta'}
            </p>
            <h1 className="font-arcade italic text-5xl md:text-6xl font-extrabold text-white leading-none">
              {result.arcadeComplete
                ? 'Coroa Conquistada!'
                : p1Won
                ? 'Triunfo Confirmado'
                : 'Derrota na Arena'}
            </h1>
            <p className="mt-3 text-sm md:text-base italic text-stone-300">
              “{mvp.quote}”
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-white/10">
            <div>
              <div className="text-xs text-stone-400">Pontuação</div>
              <div className="font-arcade italic text-3xl font-bold text-amber-400 tabular-nums">
                {result.score.toLocaleString('pt-BR')}
              </div>
            </div>
            <div>
              <div className="text-xs text-stone-400">Maior Combo</div>
              <div className="font-arcade italic text-3xl font-bold text-white tabular-nums">
                {result.maxCombo}
              </div>
            </div>
            <div>
              <div className="text-xs text-stone-400">Dano Total</div>
              <div className="font-arcade italic text-3xl font-bold text-white tabular-nums">
                {result.totalDamage}
              </div>
            </div>
            <div>
              <div className="text-xs text-stone-400">Supers</div>
              <div className="font-arcade italic text-3xl font-bold text-red-400 tabular-nums">
                {result.supersUsed}
              </div>
            </div>
          </div>

          {result.mode === 'ARCADE' && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/10">
              {Array.from({ length: totalStages }).map((_, idx) => {
                const cleared = idx < result.arcadeStageIndex || (idx === result.arcadeStageIndex && p1Won);
                const current = idx === result.arcadeStageIndex;
                const isBoss = idx === totalStages - 1;
                const isSub = totalStages >= 2 && idx === totalStages - 2;
                const shortLabel = isBoss
                  ? 'Chefe Final'
                  : isSub
                    ? 'Sub-Chefe'
                    : totalStages === 6 && idx === 3
                      ? 'Guardião'
                      : `Fase ${idx + 1}`;
                return (
                  <span
                    key={idx}
                    className={`px-2 py-0.5 text-[10px] font-semibold border whitespace-nowrap ${
                      cleared
                        ? 'bg-emerald-900/60 text-emerald-200 border-emerald-400/50'
                        : current
                          ? 'bg-amber-500/90 text-stone-950 border-yellow-200'
                          : isBoss
                            ? 'bg-red-950/60 text-amber-300 border-amber-500/40'
                            : isSub
                              ? 'bg-fuchsia-950/60 text-fuchsia-300 border-fuchsia-500/40'
                              : 'bg-black/50 text-stone-400 border-white/15'
                    }`}
                  >
                    {shortLabel}
                  </span>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-2">
            {canAdvanceArcade && (
              <button
                onClick={() => {
                  arcadeAudio.playUiConfirm();
                  onNextArcade();
                }}
                className="kof-panel px-7 py-3 bg-gradient-to-r from-red-600 via-amber-500 to-amber-400 text-stone-950 font-arcade italic font-extrabold text-2xl tracking-wide hover:brightness-110 cursor-pointer whitespace-nowrap"
              >
                {result.arcadeStageIndex + 1 === totalStages - 1
                  ? 'Enfrentar Chefe Final!'
                  : totalStages >= 2 && result.arcadeStageIndex + 1 === totalStages - 2
                    ? 'Enfrentar Sub-Chefe!'
                    : `Próxima Fase (${result.arcadeStageIndex + 2}/${totalStages})`}
              </button>
            )}
            <button
              onClick={() => {
                arcadeAudio.playUiConfirm();
                onRematch();
              }}
              className={`kof-panel px-6 py-3 font-arcade italic font-bold text-xl tracking-wide cursor-pointer whitespace-nowrap ${
                canAdvanceArcade
                  ? 'bg-stone-800 hover:bg-stone-700 text-white'
                  : 'bg-gradient-to-r from-red-600 via-amber-500 to-amber-400 text-stone-950'
              }`}
            >
              Revanche
            </button>
            <button
              onClick={() => {
                arcadeAudio.playUiMove();
                onChangeTeam();
              }}
              className="px-5 py-2.5 bg-white/10 hover:bg-white/20 text-stone-100 text-sm font-medium cursor-pointer whitespace-nowrap"
            >
              Trocar Lutadores
            </button>
            <button
              onClick={() => {
                arcadeAudio.playUiBack();
                onTitle();
              }}
              className="px-5 py-2.5 bg-white/5 hover:bg-white/15 text-stone-300 text-sm font-medium cursor-pointer whitespace-nowrap"
            >
              Menu Principal
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
