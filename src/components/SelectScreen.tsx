import { ArrowLeft, Music, Shuffle } from 'lucide-react';
import { useState } from 'react';
import { SELECT_BACKDROP_IMAGE, STAGES, TEAMS } from '../game/assets';
import { arcadeAudio } from '../game/audio';
import { ELEMENT_LABELS, FIGHTERS, FIGHTER_MAP } from '../game/roster';
import { MUSIC_TRACKS, MusicTrackId } from '../game/soundtrack';
import { ControlScheme, Difficulty, FighterId, GameMode, StageId } from '../game/types';
import { FighterPreviewCanvas } from './FighterPreviewCanvas';
import { PortraitCanvas } from './PortraitCanvas';

interface SelectScreenProps {
  mode: GameMode;
  difficulty: Difficulty;
  controlScheme: ControlScheme;
  onChangeDifficulty: (d: Difficulty) => void;
  onChangeControlScheme: (c: ControlScheme) => void;
  onBack: () => void;
  onConfirm: (p1Team: FighterId[], p2Team: FighterId[], stageId: StageId) => void;
}

const DIFF_LABELS: { id: Difficulty; label: string }[] = [
  { id: 'MUITO_FACIL', label: 'Muito Fácil' },
  { id: 'FACIL', label: 'Fácil' },
  { id: 'NORMAL', label: 'Normal' },
  { id: 'DIFICIL', label: 'Difícil' },
  { id: 'CHEFE', label: 'Chefe' },
];

export function SelectScreen({
  mode,
  difficulty,
  controlScheme,
  onChangeDifficulty,
  onChangeControlScheme,
  onBack,
  onConfirm,
}: SelectScreenProps) {
  const teamSize = mode === 'SINGLE_1V1' || mode === 'TRAINING' ? 1 : 3;

  const [p1Team, setP1Team] = useState<FighterId[]>(teamSize === 1 ? ['ryuji'] : ['ryuji', 'kaze', 'goro']);
  const [p2Team, setP2Team] = useState<FighterId[]>(teamSize === 1 ? ['kuro'] : ['kuro', 'viper', 'drak']);
  const [pickingSide, setPickingSide] = useState<0 | 1>(0);
  const [hoveredId, setHoveredId] = useState<FighterId>('ryuji');
  const [stageId, setStageId] = useState<StageId>('osaka');
  const [preferredTrack, setPreferredTrack] = useState<MusicTrackId | 'auto'>(() =>
    arcadeAudio.getPreferredBattleTrack(),
  );

  const p1PreviewId = pickingSide === 0 ? hoveredId : p1Team[0];
  const p2PreviewId = pickingSide === 1 ? hoveredId : p2Team[0];
  const p1Info = FIGHTER_MAP[p1PreviewId];
  const p2Info = FIGHTER_MAP[p2PreviewId];

  const handleSelectFighter = (id: FighterId) => {
    arcadeAudio.playUiConfirm();
    if (pickingSide === 0) {
      if (teamSize === 1) {
        setP1Team([id]);
        if (mode === 'TRAINING') setPickingSide(1);
      } else {
        setP1Team((prev) => {
          if (prev.includes(id)) return prev.filter((x) => x !== id);
          if (prev.length >= 3) return [prev[1], prev[2], id];
          return [...prev, id];
        });
      }
    } else {
      if (teamSize === 1) {
        setP2Team([id]);
      } else {
        setP2Team((prev) => {
          if (prev.includes(id)) return prev.filter((x) => x !== id);
          if (prev.length >= 3) return [prev[1], prev[2], id];
          return [...prev, id];
        });
      }
    }
  };

  const handleQuickTeam = (members: [FighterId, FighterId, FighterId], stg: StageId) => {
    arcadeAudio.playUiConfirm();
    if (pickingSide === 0) {
      setP1Team(teamSize === 1 ? [members[0]] : [...members]);
    } else {
      setP2Team(teamSize === 1 ? [members[0]] : [...members]);
    }
    setStageId(stg);
  };

  const handleRandomize = () => {
    arcadeAudio.playUiConfirm();
    const shuffled = [...FIGHTERS].sort(() => Math.random() - 0.5).map((f) => f.id);
    if (pickingSide === 0) {
      setP1Team(shuffled.slice(0, teamSize));
    } else {
      setP2Team(shuffled.slice(0, teamSize));
    }
  };

  const canStart = p1Team.length === teamSize && p2Team.length === teamSize;

  const modeLabel =
    mode === 'ARCADE'
      ? 'Arcade 3x3'
      : mode === 'VERSUS_3V3'
      ? 'Versus Local 3x3'
      : mode === 'SINGLE_1V1'
      ? 'Duelo 1x1'
      : 'Modo Treino';

  const renderStatBar = (label: string, value: number, color: string) => (
    <div className="flex items-center gap-2 text-xs">
      <span className="w-16 text-stone-400 shrink-0">{label}</span>
      <div className="flex-1 h-2 bg-black/60 overflow-hidden border border-white/10">
        <div
          className="h-full transition-all duration-200"
          style={{ width: `${value * 10}%`, backgroundColor: color }}
        />
      </div>
      <span className="w-5 text-right font-mono text-stone-300 tabular-nums">{value}</span>
    </div>
  );

  return (
    <div className="relative w-full h-full flex flex-col bg-[#0b0a0f] overflow-hidden">
      {/* Backdrop */}
      <img
        src={SELECT_BACKDROP_IMAGE}
        alt="Fundo da seleção de lutadores"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-black/80 via-black/45 to-black/90" />

      {/* Header */}
      <header className="relative z-10 flex items-center justify-between gap-6 px-6 py-3.5 border-b border-white/10 bg-black/40">
        <div className="flex items-center gap-4">
          <button
            onClick={() => {
              arcadeAudio.playUiBack();
              onBack();
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-stone-300 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar</span>
          </button>
          <h1 className="font-arcade italic text-2xl md:text-3xl font-extrabold tracking-wide text-amber-400 whitespace-nowrap">
            Seleção de Lutadores
          </h1>
          <span className="hidden sm:inline text-xs text-stone-400">· {modeLabel} · {FIGHTERS.length} lutadores</span>
        </div>

        {/* Picking side toggle + Controls toggle */}
        <div className="flex items-center gap-3">
          <div className="flex items-center bg-black/50 p-1 border border-white/10">
            <button
              onClick={() => setPickingSide(0)}
              className={`px-3 py-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                pickingSide === 0 ? 'bg-amber-500 text-stone-950' : 'text-stone-400 hover:text-white'
              }`}
            >
              Time P1 ({p1Team.length}/{teamSize})
            </button>
            <button
              onClick={() => setPickingSide(1)}
              className={`px-3 py-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                pickingSide === 1 ? 'bg-red-600 text-white' : 'text-stone-400 hover:text-white'
              }`}
            >
              {mode === 'ARCADE' || mode === 'SINGLE_1V1' ? 'Oponente CPU' : 'Time P2'} ({p2Team.length}/{teamSize})
            </button>
          </div>

          <button
            onClick={handleRandomize}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-200 bg-white/5 hover:bg-white/15 border border-white/15 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>Aleatório</span>
          </button>
        </div>
      </header>

      {/* Main 3-Column Arena */}
      <main className="relative z-10 flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 px-5 py-4 min-h-0 overflow-y-auto lg:overflow-hidden">
        {/* P1 Preview Flank */}
        <div className="hidden lg:flex lg:col-span-3 flex-col justify-between bg-gradient-to-b from-amber-950/20 to-black/50 border border-amber-500/20 p-4">
          <div>
            <div className="flex items-center justify-between text-xs text-amber-400 mb-1">
              <span className="font-semibold">Jogador 1</span>
              <span>{ELEMENT_LABELS[p1Info.element]}</span>
            </div>
            <div className="font-arcade italic text-4xl font-extrabold text-white leading-none">
              {p1Info.name}
            </div>
            <div className="text-xs text-stone-300 mt-0.5">{p1Info.title} · {p1Info.fightingStyle}</div>
          </div>

          <div className="flex-1 flex items-center justify-center min-h-0">
            <FighterPreviewCanvas fighterId={p1PreviewId} facing={1} width={250} height={265} />
          </div>

          <div className="space-y-1.5">
            {renderStatBar('Poder', p1Info.stats.power, '#f59e0b')}
            {renderStatBar('Velocidade', p1Info.stats.speed, '#38bdf8')}
            {renderStatBar('Defesa', p1Info.stats.defense, '#10b981')}
            {renderStatBar('Alcance', p1Info.stats.reach, '#a855f7')}
          </div>

          {/* Selected P1 Team Order */}
          <div className="mt-3 pt-3 border-t border-white/10">
            <div className="text-xs text-stone-400 mb-2">Ordem de luta P1</div>
            <div className="grid grid-cols-3 gap-2">
              {Array.from({ length: teamSize }).map((_, idx) => {
                const fid = p1Team[idx];
                return (
                  <div
                    key={idx}
                    className={`relative h-14 border ${fid ? 'border-amber-400/70' : 'border-dashed border-white/20 bg-black/40'} overflow-hidden`}
                  >
                    {fid ? (
                      <>
                        <PortraitCanvas fighterId={fid} width={96} height={68} className="w-full h-full object-cover" />
                        <span className="absolute top-0 left-0 bg-amber-500 text-stone-950 font-mono text-[10px] font-bold px-1">
                          {idx + 1}º
                        </span>
                      </>
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[10px] text-stone-500">
                        {idx + 1}º
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Center: 10-Team (30-Fighter) KOF Grid */}
        <div className="lg:col-span-6 flex flex-col justify-between gap-2.5 min-h-0">
          <div className="flex-1 min-h-0 overflow-y-auto pr-1 grid grid-cols-1 sm:grid-cols-2 gap-1.5 content-start">
            {TEAMS.map((team) => (
              <div key={team.id} className="bg-black/50 border border-white/10 p-1.5">
                <div className="flex items-center justify-between gap-1.5 mb-1 px-0.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-1.5 h-3 shrink-0"
                      style={{ backgroundColor: team.accent }}
                    />
                    <span className="font-arcade italic text-sm font-bold text-white tracking-wide truncate">
                      {team.name}
                    </span>
                  </div>
                  <button
                    onClick={() => handleQuickTeam(team.members, team.stageId)}
                    className="text-[10px] font-medium text-amber-300 hover:text-amber-200 underline underline-offset-2 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Trio
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1">
                  {team.members.map((fid) => {
                    const f = FIGHTER_MAP[fid];
                    const p1Idx = p1Team.indexOf(fid);
                    const p2Idx = p2Team.indexOf(fid);
                    const isActive = hoveredId === fid;

                    return (
                      <button
                        key={fid}
                        onMouseEnter={() => {
                          setHoveredId(fid);
                          arcadeAudio.playUiMove();
                        }}
                        onFocus={() => setHoveredId(fid)}
                        onClick={() => handleSelectFighter(fid)}
                        className={`relative h-14 sm:h-[60px] overflow-hidden border transition-all cursor-pointer text-left ${
                          p1Idx >= 0
                            ? 'border-amber-400 ring-2 ring-amber-400/50'
                            : p2Idx >= 0
                            ? 'border-red-500 ring-2 ring-red-500/50'
                            : isActive
                            ? 'border-white/80 scale-[1.03] z-10'
                            : 'border-white/15 opacity-90 hover:opacity-100'
                        }`}
                      >
                        <PortraitCanvas
                          fighterId={fid}
                          width={128}
                          height={96}
                          className="w-full h-full object-cover object-top"
                        />
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/55 to-transparent px-1 py-0.5">
                          <div className="font-arcade italic text-xs font-extrabold text-white leading-none truncate">
                            {f.name}
                          </div>
                        </div>

                        {p1Idx >= 0 && (
                          <span className="absolute top-0.5 left-0.5 bg-amber-400 text-stone-950 font-mono text-[9px] font-bold px-1 leading-tight">
                            P1·{p1Idx + 1}
                          </span>
                        )}
                        {p2Idx >= 0 && (
                          <span className="absolute top-0.5 right-0.5 bg-red-600 text-white font-mono text-[9px] font-bold px-1 leading-tight">
                            {mode === 'VERSUS_3V3' ? 'P2' : 'IA'}·{p2Idx + 1}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Stage Selector Strip */}
          <div className="bg-black/50 border border-white/10 p-2.5">
            <div className="flex items-center justify-between gap-2 mb-2 px-1">
              <span className="text-xs font-medium text-stone-300">Arena de Batalha</span>
              <div className="flex items-center gap-3 text-xs">
                <button
                  onClick={() => onChangeControlScheme(controlScheme === 'CLASSIC' ? 'SIMPLE' : 'CLASSIC')}
                  className="text-amber-300 hover:text-amber-200 underline underline-offset-2 cursor-pointer whitespace-nowrap"
                >
                  Comandos: {controlScheme === 'CLASSIC' ? 'Clássico' : 'Simples'}
                </button>
              </div>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {STAGES.map((s) => (
                <button
                  key={s.id}
                  onClick={() => {
                    arcadeAudio.playUiMove();
                    setStageId(s.id);
                  }}
                  className={`relative h-14 overflow-hidden border transition-all cursor-pointer ${
                    stageId === s.id ? 'border-amber-400 ring-2 ring-amber-400/50' : 'border-white/15 opacity-70 hover:opacity-100'
                  }`}
                >
                  <img
                    src={s.image}
                    alt={s.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent flex items-end p-1.5">
                    <span className="font-arcade italic text-xs font-bold text-white leading-none truncate">
                      {s.name}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* P2 Preview Flank */}
        <div className="hidden lg:flex lg:col-span-3 flex-col justify-between bg-gradient-to-b from-red-950/20 to-black/50 border border-red-500/20 p-4">
          <div className="text-right">
            <div className="flex items-center justify-between text-xs text-red-400 mb-1">
              <span>{ELEMENT_LABELS[p2Info.element]}</span>
              <span className="font-semibold">{mode === 'VERSUS_3V3' ? 'Jogador 2' : 'Oponente CPU'}</span>
            </div>
            <div className="font-arcade italic text-4xl font-extrabold text-white leading-none">
              {p2Info.name}
            </div>
            <div className="text-xs text-stone-300 mt-0.5">{p2Info.fightingStyle} · {p2Info.title}</div>
          </div>

          <div className="flex-1 flex items-center justify-center min-h-0">
            <FighterPreviewCanvas fighterId={p2PreviewId} facing={-1} width={250} height={265} />
          </div>

          <div className="space-y-1.5">
            {renderStatBar('Poder', p2Info.stats.power, '#ef4444')}
            {renderStatBar('Velocidade', p2Info.stats.speed, '#38bdf8')}
            {renderStatBar('Defesa', p2Info.stats.defense, '#10b981')}
            {renderStatBar('Alcance', p2Info.stats.reach, '#a855f7')}
          </div>

          {/* Selected P2 Team Order */}
          <div className="mt-3 pt-3 border-t border-white/10">
            <div className="text-xs text-stone-400 mb-2 text-right">Ordem de luta {mode === 'VERSUS_3V3' ? 'P2' : 'CPU'}</div>
            <div className="grid grid-cols-3 gap-2">
              {Array.from({ length: teamSize }).map((_, idx) => {
                const fid = p2Team[idx];
                return (
                  <div
                    key={idx}
                    className={`relative h-14 border ${fid ? 'border-red-500/70' : 'border-dashed border-white/20 bg-black/40'} overflow-hidden`}
                  >
                    {fid ? (
                      <>
                        <PortraitCanvas fighterId={fid} width={96} height={68} flipped className="w-full h-full object-cover" />
                        <span className="absolute top-0 right-0 bg-red-600 text-white font-mono text-[10px] font-bold px-1">
                          {idx + 1}º
                        </span>
                      </>
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[10px] text-stone-500">
                        {idx + 1}º
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </main>

      {/* Bottom Action Bar */}
      <footer className="relative z-10 flex flex-wrap items-center justify-between gap-4 px-6 py-3 border-t border-white/10 bg-black/65">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs text-stone-400">Dificuldade:</span>
          <div className="flex items-center bg-black/60 p-0.5 border border-white/10">
            {DIFF_LABELS.map((d) => (
              <button
                key={d.id}
                onClick={() => onChangeDifficulty(d.id)}
                className={`px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  difficulty === d.id
                    ? 'bg-red-600 text-white'
                    : 'text-stone-400 hover:text-white'
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 ml-2">
            <Music className="w-3.5 h-3.5 text-amber-400" />
            <select
              aria-label="Música da luta"
              value={preferredTrack}
              onChange={(e) => {
                const val = e.target.value as MusicTrackId | 'auto';
                setPreferredTrack(val);
                arcadeAudio.unlock();
                arcadeAudio.setPreferredBattleTrack(val);
                try {
                  window.localStorage.setItem('crown_of_fighters_track_v1', val);
                } catch {
                  // ignore storage errors
                }
              }}
              className="bg-black/75 border border-white/15 px-2 py-1 text-xs text-stone-100 cursor-pointer max-w-[195px]"
            >
              <option value="auto">Música: Automática</option>
              {MUSIC_TRACKS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          disabled={!canStart}
          onClick={() => {
            arcadeAudio.playVsClash();
            onConfirm(p1Team, p2Team, stageId);
          }}
          className={`kof-panel px-10 py-2.5 font-arcade italic font-extrabold text-2xl tracking-wider transition-all whitespace-nowrap shrink-0 ${
            canStart
              ? 'bg-gradient-to-r from-red-600 via-amber-500 to-amber-400 text-stone-950 hover:brightness-110 shadow-[0_6px_24px_rgba(245,158,11,0.4)] cursor-pointer'
              : 'bg-stone-800 text-stone-500 cursor-not-allowed'
          }`}
        >
          {canStart ? 'Iniciar Luta' : `Complete os times (${p1Team.length}/${teamSize})`}
        </button>
      </footer>
    </div>
  );
}
