import { Pause, Play, RotateCcw, BookOpen, Home, Grid, Gamepad2, Eye, EyeOff, Music, SkipBack, SkipForward } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { arcadeAudio } from '../game/audio';
import { FightingGameEngine } from '../game/engine';
import { MUSIC_TRACKS, MusicTrack, MusicTrackId } from '../game/soundtrack';
import {
  BossTier,
  ControlScheme,
  Difficulty,
  DummyMode,
  FighterId,
  GameMode,
  HudSnapshot,
  MatchResult,
  StageId,
} from '../game/types';
import { PortraitCanvas } from './PortraitCanvas';
import { VirtualAnalogStick } from './VirtualAnalogStick';

interface FightViewProps {
  mode: GameMode;
  stageId: StageId;
  difficulty: Difficulty;
  controlScheme: ControlScheme;
  p1Team: FighterId[];
  p2Team: FighterId[];
  arcadeStageIndex: number;
  arcadeTotalStages?: number;
  bossTier?: BossTier;
  introLabel?: string;
  scanlines: boolean;
  onToggleScanlines: () => void;
  onToggleControlScheme: () => void;
  onOpenMoveList: (fighterId: FighterId) => void;
  onExitToSelect: () => void;
  onExitToTitle: () => void;
  onMatchEnd: (result: MatchResult) => void;
}

export function FightView({
  mode,
  stageId,
  difficulty,
  controlScheme,
  p1Team,
  p2Team,
  arcadeStageIndex,
  arcadeTotalStages,
  bossTier,
  introLabel,
  scanlines,
  onToggleScanlines,
  onToggleControlScheme,
  onOpenMoveList,
  onExitToSelect,
  onExitToTitle,
  onMatchEnd,
}: FightViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<FightingGameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [showAnalog, setShowAnalog] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('crown_of_fighters_analog_v1');
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });

  const [showGuides, setShowGuides] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('crown_of_fighters_guides_v1');
      return saved === '1';
    } catch {
      return false;
    }
  });
  const [currentTrack, setCurrentTrack] = useState<MusicTrack | null>(() => arcadeAudio.getCurrentTrack());
  const [preferredTrack, setPreferredTrack] = useState<MusicTrackId | 'auto'>(() =>
    arcadeAudio.getPreferredBattleTrack(),
  );

  useEffect(() => {
    return arcadeAudio.onTrackChange(setCurrentTrack);
  }, []);

  const selectTrack = useCallback((choice: MusicTrackId | 'auto') => {
    arcadeAudio.unlock();
    arcadeAudio.setPreferredBattleTrack(choice);
    setPreferredTrack(choice);
    try {
      window.localStorage.setItem('crown_of_fighters_track_v1', choice);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleAnalog = useCallback(() => {
    setShowAnalog((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('crown_of_fighters_analog_v1', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      if (!next) {
        engineRef.current?.input.setAnalogP1(0, 0, false);
      }
      return next;
    });
  }, []);

  const toggleGuides = useCallback(() => {
    setShowGuides((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('crown_of_fighters_guides_v1', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const handleAnalogMove = useCallback((x: number, y: number, active: boolean) => {
    engineRef.current?.input.setAnalogP1(x, y, active);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new FightingGameEngine(canvas, {
      mode,
      stageId,
      difficulty,
      controlScheme,
      p1Team,
      p2Team,
      arcadeStageIndex,
      arcadeTotalStages,
      bossTier,
      introLabel,
      onHudUpdate: (snap) => setHud(snap),
      onMatchEnd,
    });
    engineRef.current = engine;
    engine.start();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        engine.togglePause();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      engine.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, stageId, difficulty, arcadeStageIndex, bossTier, p1Team.join(','), p2Team.join(',')]);

  useEffect(() => {
    engineRef.current?.setControlScheme(controlScheme);
  }, [controlScheme]);

  const setTouchKey = (key: keyof NonNullable<FightingGameEngine['input']['touchP1']>, down: boolean) => {
    if (!engineRef.current) return;
    engineRef.current.input.touchP1[key] = down;
  };

  const renderPowerBar = (power: number, maxPower: number, maxModeRatio: number, alignRight: boolean) => {
    const stocks = Math.floor(power / 100);
    const maxStocks = Math.floor(maxPower / 100);
    const fillPct = power >= maxPower ? 100 : power % 100;

    return (
      <div className={`flex flex-col gap-1 ${alignRight ? 'items-end' : 'items-start'}`}>
        {/* MAX mode active bar */}
        {maxModeRatio > 0 && (
          <div className="w-44 h-2 bg-black/75 border border-amber-300 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-500 animate-pulse-glow"
              style={{ width: `${maxModeRatio * 100}%` }}
            />
          </div>
        )}
        <div className={`flex items-center gap-2 ${alignRight ? 'flex-row-reverse' : ''}`}>
          {/* Power Stock Number */}
          <div className="w-10 h-9 flex items-center justify-center bg-black/80 border border-amber-400/70 kof-cut">
            <span className="font-arcade italic text-2xl font-extrabold text-amber-300 tabular-nums leading-none">
              {stocks}
            </span>
          </div>
          {/* Gauge Track */}
          <div className="w-36 sm:w-48 h-3.5 bg-black/80 border border-white/25 overflow-hidden">
            <div
              className={`h-full transition-all duration-75 ${
                stocks >= 1
                  ? 'bg-gradient-to-r from-amber-500 via-yellow-300 to-amber-400'
                  : 'bg-gradient-to-r from-sky-600 to-sky-400'
              }`}
              style={{
                width: `${fillPct}%`,
                marginLeft: alignRight ? 'auto' : 0,
              }}
            />
          </div>
          {/* Stock dots */}
          <div className="hidden sm:flex items-center gap-1">
            {Array.from({ length: maxStocks }).map((_, i) => (
              <span
                key={i}
                className={`w-2.5 h-2.5 border ${
                  i < stocks ? 'bg-amber-400 border-amber-200' : 'bg-black/60 border-white/25'
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="relative w-full h-full bg-[#0b0a0f] flex items-center justify-center overflow-hidden">
      {/* Main Full-Bleed Fighting Canvas */}
      <canvas
        ref={canvasRef}
        width={1280}
        height={720}
        className="w-full h-full object-contain bg-[#0b0a0f]"
      />

      {/* Optional CRT scanlines */}
      {scanlines && <div className="absolute inset-0 crt-scanlines" />}

      {/* Top KOF Arcade HUD */}
      {hud && (
        <div className="pointer-events-none absolute inset-x-0 top-0 p-3 md:px-6 md:pt-4 flex flex-col gap-2">
          <div className="grid grid-cols-12 items-start gap-2 md:gap-4 max-w-[1440px] mx-auto w-full">
            {/* P1 Side */}
            <div className="col-span-5 flex items-start gap-2.5">
              <div className="relative w-14 h-14 md:w-18 md:h-18 border-2 border-amber-300 bg-black shrink-0 overflow-hidden shadow-[0_0_16px_rgba(245,158,11,0.45)]">
                <PortraitCanvas fighterId={hud.p1.id} width={96} height={96} className="w-full h-full object-cover object-top" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline justify-between gap-2 mb-0.5">
                  <span className="font-arcade italic text-xl md:text-3xl font-extrabold tracking-wide text-amber-200 drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] leading-none truncate">
                    {hud.p1.name.toUpperCase()}
                  </span>
                  <span className="font-mono text-[11px] text-amber-300 tabular-nums drop-shadow">
                    {Math.round(hud.p1.hp)}/{hud.p1.maxHp}
                  </span>
                </div>
                {/* HP Bar */}
                <div className="relative h-5 md:h-7 bg-stone-950/90 border-2 border-amber-200/80 hud-skew overflow-hidden shadow-[0_4px_12px_rgba(0,0,0,0.85)]">
                  {/* Trailing damage red bar */}
                  <div
                    className="absolute inset-y-0 right-0 bg-gradient-to-l from-red-500 to-red-700 transition-all duration-150"
                    style={{ width: `${Math.max(0, (hud.p1.displayHp / hud.p1.maxHp) * 100)}%` }}
                  />
                  {/* Current HP */}
                  <div
                    className={`absolute inset-y-0 right-0 ${
                      hud.p1.hp / hud.p1.maxHp < 0.28
                        ? 'bg-gradient-to-l from-red-500 via-orange-400 to-amber-400 animate-pulse-glow'
                        : 'bg-gradient-to-b from-lime-200 via-emerald-400 to-emerald-600'
                    }`}
                    style={{ width: `${Math.max(0, (hud.p1.hp / hud.p1.maxHp) * 100)}%` }}
                  />
                  <div className="absolute inset-x-0 top-0 h-[32%] bg-white/25 pointer-events-none" />
                </div>
                {/* Guard Gauge + Team Minis */}
                <div className="flex items-center justify-between gap-2 mt-1">
                  <div className="flex items-center gap-1">
                    {hud.p1.team.map((fid, idx) => (
                      <div
                        key={fid}
                        className={`w-7 h-7 border overflow-hidden ${
                          hud.p1.defeated[idx]
                            ? 'opacity-30 grayscale border-stone-600'
                            : idx === hud.p1.activeSlot
                            ? 'border-amber-300 shadow-[0_0_8px_rgba(251,191,36,0.6)]'
                            : 'border-white/40 opacity-85'
                        }`}
                      >
                        <PortraitCanvas fighterId={fid} width={44} height={44} className="w-full h-full object-cover object-top" />
                      </div>
                    ))}
                  </div>
                  <div className="w-28 h-2 bg-black/85 border border-sky-300/60 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-sky-500 to-cyan-200"
                      style={{ width: `${(hud.p1.guard / hud.p1.maxGuard) * 100}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Center Timer & Round */}
            <div className="col-span-2 flex flex-col items-center">
              <div className="w-16 h-12 md:w-22 md:h-15 flex items-center justify-center bg-gradient-to-b from-stone-900 to-black border-2 border-amber-300 shadow-[0_0_20px_rgba(245,158,11,0.35)] kof-cut">
                <span className="font-arcade italic text-3xl md:text-5xl font-extrabold text-transparent bg-clip-text bg-gradient-to-b from-amber-100 via-amber-300 to-orange-500 tabular-nums leading-none">
                  {mode === 'TRAINING' ? '∞' : String(hud.timer).padStart(2, '0')}
                </span>
              </div>
              <span className="text-[11px] font-bold tracking-wider text-amber-200 drop-shadow mt-0.5 whitespace-nowrap">
                {mode === 'TRAINING' ? 'MODO TREINO' : `ROUND ${hud.round}`}
              </span>
            </div>

            {/* P2 Side */}
            <div className="col-span-5 flex items-start gap-2.5 flex-row-reverse">
              <div className="relative w-14 h-14 md:w-18 md:h-18 border-2 border-red-400 bg-black shrink-0 overflow-hidden shadow-[0_0_16px_rgba(239,68,68,0.45)]">
                <PortraitCanvas fighterId={hud.p2.id} width={96} height={96} flipped className="w-full h-full object-cover object-top" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline justify-between gap-2 mb-0.5 flex-row-reverse">
                  <div className="flex items-center gap-1.5 min-w-0 flex-row-reverse">
                    <span className={`font-arcade italic text-xl md:text-3xl font-extrabold tracking-wide drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] leading-none truncate ${
                      hud.p2.bossTier === 'FINAL_BOSS'
                        ? 'text-amber-300'
                        : hud.p2.bossTier === 'SUB_BOSS'
                          ? 'text-fuchsia-300'
                          : 'text-red-200'
                    }`}>
                      {hud.p2.name.toUpperCase()}
                    </span>
                    {hud.p2.bossTier && (
                      <span className={`px-1.5 py-0.5 text-[9px] font-bold tracking-wider uppercase shrink-0 border ${
                        hud.p2.bossTier === 'FINAL_BOSS'
                          ? 'bg-amber-500/90 text-stone-950 border-yellow-200'
                          : 'bg-fuchsia-600/90 text-white border-fuchsia-300'
                      }`}>
                        {hud.p2.bossTier === 'FINAL_BOSS' ? 'CHEFE FINAL' : 'SUB-CHEFE'}
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[11px] text-red-300 tabular-nums drop-shadow">
                    {Math.round(hud.p2.hp)}/{hud.p2.maxHp}
                  </span>
                </div>
                {/* HP Bar */}
                <div className="relative h-5 md:h-7 bg-stone-950/90 border-2 border-amber-200/80 hud-skew overflow-hidden shadow-[0_4px_12px_rgba(0,0,0,0.85)]">
                  <div
                    className="absolute inset-y-0 left-0 bg-gradient-to-r from-red-500 to-red-700 transition-all duration-150"
                    style={{ width: `${Math.max(0, (hud.p2.displayHp / hud.p2.maxHp) * 100)}%` }}
                  />
                  <div
                    className={`absolute inset-y-0 left-0 ${
                      hud.p2.hp / hud.p2.maxHp < 0.28
                        ? 'bg-gradient-to-r from-red-500 via-orange-400 to-amber-400 animate-pulse-glow'
                        : 'bg-gradient-to-b from-lime-200 via-emerald-400 to-emerald-600'
                    }`}
                    style={{ width: `${Math.max(0, (hud.p2.hp / hud.p2.maxHp) * 100)}%` }}
                  />
                  <div className="absolute inset-x-0 top-0 h-[32%] bg-white/25 pointer-events-none" />
                </div>
                {/* Guard Gauge + Team Minis */}
                <div className="flex items-center justify-between gap-2 mt-1 flex-row-reverse">
                  <div className="flex items-center gap-1">
                    {hud.p2.team.map((fid, idx) => (
                      <div
                        key={fid}
                        className={`w-7 h-7 border overflow-hidden ${
                          hud.p2.defeated[idx]
                            ? 'opacity-30 grayscale border-stone-600'
                            : idx === hud.p2.activeSlot
                            ? 'border-red-400 shadow-[0_0_8px_rgba(248,113,113,0.6)]'
                            : 'border-white/40 opacity-85'
                        }`}
                      >
                        <PortraitCanvas fighterId={fid} width={44} height={44} flipped className="w-full h-full object-cover object-top" />
                      </div>
                    ))}
                  </div>
                  <div className="w-28 h-2 bg-black/85 border border-sky-300/60 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-l from-sky-500 to-cyan-200 ml-auto"
                      style={{ width: `${(hud.p2.guard / hud.p2.maxGuard) * 100}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Live Combo Counters + Input Tape */}
          <div className="flex justify-between items-start px-4 md:px-10 mt-6">
            <div className="flex flex-col gap-1.5">
              {showGuides && hud.p1.inputTape && hud.p1.inputTape.length > 0 && (
                <div className="flex items-center gap-1 bg-black/60 border border-white/15 px-2 py-0.5 w-fit">
                  {hud.p1.inputTape.map((sym, idx) => (
                    <span
                      key={idx}
                      className={`font-mono text-[11px] font-bold leading-none ${
                        ['SP1', 'SP2', 'SP3'].includes(sym)
                          ? 'text-sky-300'
                          : ['DM1', 'DM2', 'NEO'].includes(sym)
                            ? 'text-amber-300'
                            : ['LP', 'LK', 'HP', 'HK', 'CD'].includes(sym)
                              ? 'text-red-300'
                              : 'text-stone-200'
                      }`}
                    >
                      {sym}
                    </span>
                  ))}
                </div>
              )}
              {hud.p1.combo >= 2 && (
                <div className="animate-banner-slam">
                  <div className="font-arcade italic text-5xl md:text-6xl font-extrabold text-amber-300 drop-shadow-[0_4px_10px_rgba(0,0,0,0.95)] leading-none tabular-nums">
                    {hud.p1.combo} HITS
                  </div>
                  <div className="text-xs font-mono text-white drop-shadow tabular-nums">
                    {hud.p1.comboDamage} dano
                  </div>
                </div>
              )}
            </div>
            <div className="text-right">
              {hud.p2.combo >= 2 && (
                <div className="animate-banner-slam">
                  <div className="font-arcade italic text-5xl md:text-6xl font-extrabold text-red-400 drop-shadow-[0_4px_10px_rgba(0,0,0,0.95)] leading-none tabular-nums">
                    {hud.p2.combo} HITS
                  </div>
                  <div className="text-xs font-mono text-white drop-shadow tabular-nums">
                    {hud.p2.comboDamage} dano
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Center Dramatic Banner (ROUND 1 / LUTE! / K.O.!) */}
      {hud?.bannerText && (
        <div
          key={hud.bannerKey}
          className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center"
        >
          <div
            className="font-arcade italic font-extrabold tracking-wide drop-shadow-[0_10px_28px_rgba(0,0,0,0.95)] animate-banner-slam"
            style={{
              fontSize: 'clamp(3.2rem, 8vw, 6.5rem)',
              color: hud.bannerColor,
              WebkitTextStroke: '3px #09070d',
            }}
          >
            {hud.bannerText}
          </div>
          {hud.bannerSub && (
            <p className="mt-1 px-4 py-1 bg-black/75 text-sm md:text-base text-stone-100 font-medium">
              {hud.bannerSub}
            </p>
          )}
        </div>
      )}

      {/* Bottom Power Gauges + Subtle Pause */}
      {hud && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 p-3 md:px-6 md:pb-4 flex items-end justify-between gap-4 max-w-[1440px] mx-auto w-full">
          {renderPowerBar(hud.p1.power, hud.p1.maxPower, hud.p1.maxModeRatio, false)}

          <div className="pointer-events-auto flex items-center gap-2">
            {mode === 'TRAINING' && (
              <div className="hidden md:flex items-center gap-1 bg-black/75 p-1 border border-white/15">
                {(['STAND', 'CROUCH', 'GUARD', 'ATTACK', 'JUMP'] as DummyMode[]).map((dm) => (
                  <button
                    key={dm}
                    onClick={() => engineRef.current?.setDummyMode(dm)}
                    className={`px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                      hud.dummyMode === dm ? 'bg-amber-500 text-stone-950' : 'text-stone-300 hover:text-white'
                    }`}
                  >
                    {dm === 'STAND' ? 'Parado' : dm === 'CROUCH' ? 'Agachado' : dm === 'GUARD' ? 'Defender' : dm === 'ATTACK' ? 'Atacar' : 'Pular'}
                  </button>
                ))}
              </div>
            )}
            <button
              onClick={toggleAnalog}
              aria-label="Alternar Analógico"
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border cursor-pointer whitespace-nowrap transition-colors ${
                showAnalog
                  ? 'bg-amber-500/90 hover:bg-amber-400 text-stone-950 border-amber-300 font-semibold'
                  : 'bg-black/75 hover:bg-black/95 text-stone-200 border-white/20'
              }`}
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              <span>Analógico</span>
            </button>
            <button
              onClick={() => engineRef.current?.setPaused(!hud.paused)}
              aria-label="Pausar"
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-black/75 hover:bg-black/95 text-stone-200 border border-white/20 cursor-pointer whitespace-nowrap"
            >
              <Pause className="w-3.5 h-3.5" />
              <span>Pausar</span>
            </button>
          </div>

          {renderPowerBar(hud.p2.power, hud.p2.maxPower, hud.p2.maxModeRatio, true)}
        </div>
      )}

      {/* Live 3 Specials + 3 Hypers Quick-Cast Strip (shows active fighter's moves & lights up Hypers when charged!) */}
      {showGuides && hud?.p1.quickMoves && (
        <div className="pointer-events-none absolute inset-x-0 bottom-[210px] md:bottom-14 flex justify-center px-2 z-10">
          <div className="pointer-events-auto flex items-stretch gap-1 bg-black/75 border border-white/15 p-1 backdrop-blur-[2px] max-w-full overflow-x-auto">
            {hud.p1.quickMoves.map((qm) => {
              const isHyper = qm.kind !== 'SPECIAL';
              const isNeo = qm.kind === 'NEO';
              const activeClass = qm.ready
                ? isNeo
                  ? 'bg-gradient-to-b from-amber-300/95 via-orange-500/90 to-red-800/95 border-yellow-200 text-stone-950 shadow-[0_0_14px_rgba(251,191,36,0.75)]'
                  : isHyper
                    ? 'bg-gradient-to-b from-red-500/90 to-red-900/95 border-amber-300 text-white shadow-[0_0_10px_rgba(239,68,68,0.65)]'
                    : 'bg-sky-950/85 hover:bg-sky-800/90 border-sky-400/70 text-sky-100'
                : 'bg-stone-950/80 border-white/15 text-stone-500 opacity-65';

              return (
                <button
                  key={qm.slot}
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    engineRef.current?.triggerQuickSlot(qm.slot);
                  }}
                  title={`${qm.name} (${qm.notation})`}
                  className={`flex flex-col items-start justify-between px-2 py-1 border text-left transition-transform active:scale-95 cursor-pointer min-w-[76px] sm:min-w-[92px] max-w-[108px] ${activeClass}`}
                >
                  <div className="w-full flex items-center justify-between gap-1">
                    <span className={`font-mono text-[10px] font-extrabold leading-none ${qm.ready && isNeo ? 'text-stone-950' : 'text-amber-300'}`}>
                      [{qm.keyLabel}]
                    </span>
                    <span className="font-mono text-[9px] leading-none opacity-85">
                      {qm.costLabel}
                    </span>
                  </div>
                  <span className="font-arcade italic text-[12px] font-bold leading-tight truncate w-full mt-0.5">
                    {qm.name}
                  </span>
                  <span className="font-mono text-[9px] leading-none opacity-80 truncate w-full">
                    {qm.notation}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Arcade Virtual Analog Stick + Action Buttons (desktop & mobile) */}
      {showAnalog && (
        <div className="pointer-events-none absolute inset-x-0 bottom-14 md:bottom-16 px-4 md:px-7 flex items-end justify-between max-w-[1440px] mx-auto w-full">
          <div className="pointer-events-auto opacity-85 hover:opacity-100 transition-opacity">
            <VirtualAnalogStick onMove={handleAnalogMove} size={132} />
          </div>

          <div className="pointer-events-auto flex flex-col items-end gap-2 opacity-85 hover:opacity-100 transition-opacity select-none touch-none">
            <div className="flex items-center gap-1.5">
              {(
                [
                  { key: 'max', label: 'MAX', cls: 'bg-amber-400/85 text-stone-950 border-amber-200 text-[10px]' },
                  { key: 'roll', label: 'ROLL', cls: 'bg-sky-600/85 text-white border-sky-300/70 text-[10px]' },
                  { key: 'cd', label: 'CD', cls: 'bg-orange-500/85 text-stone-950 border-amber-200 text-xs' },
                ] as const
              ).map((btn) => (
                <button
                  key={btn.key}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setTouchKey(btn.key, true);
                  }}
                  onPointerUp={() => setTouchKey(btn.key, false)}
                  onPointerCancel={() => setTouchKey(btn.key, false)}
                  onLostPointerCapture={() => setTouchKey(btn.key, false)}
                  className={`w-11 h-11 rounded-full border-2 font-arcade italic font-extrabold shadow-[0_4px_12px_rgba(0,0,0,0.75)] active:scale-90 transition-transform cursor-pointer ${btn.cls}`}
                >
                  {btn.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { key: 'hp', label: 'HP', cls: 'bg-gradient-to-b from-red-500/90 to-red-800/90 text-white border-red-300/80' },
                  { key: 'hk', label: 'HK', cls: 'bg-gradient-to-b from-rose-600/90 to-rose-900/90 text-white border-rose-300/80' },
                  { key: 'lp', label: 'LP', cls: 'bg-gradient-to-b from-emerald-500/90 to-emerald-800/90 text-white border-emerald-300/80' },
                  { key: 'lk', label: 'LK', cls: 'bg-gradient-to-b from-yellow-400/90 to-amber-600/90 text-stone-950 border-yellow-200/80' },
                ] as const
              ).map((btn) => (
                <button
                  key={btn.key}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setTouchKey(btn.key, true);
                  }}
                  onPointerUp={() => setTouchKey(btn.key, false)}
                  onPointerCancel={() => setTouchKey(btn.key, false)}
                  onLostPointerCapture={() => setTouchKey(btn.key, false)}
                  className={`w-12 h-12 rounded-full border-2 font-arcade italic font-extrabold text-sm shadow-[0_5px_14px_rgba(0,0,0,0.85),inset_0_2px_4px_rgba(255,255,255,0.3)] active:scale-90 transition-transform cursor-pointer ${btn.cls}`}
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Pause Modal */}
      {hud?.paused && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm max-h-[90vh] overflow-y-auto bg-[#121018] border border-amber-500/50 p-5 space-y-3.5 kof-cut shadow-2xl">
            <h2 className="font-arcade italic text-4xl font-extrabold text-amber-400 text-center">
              Pausa
            </h2>
            <div className="flex flex-col gap-2">
              <button
                onClick={() => engineRef.current?.setPaused(false)}
                className="flex items-center justify-center gap-2 py-2.5 px-4 bg-amber-500 hover:bg-amber-400 text-stone-950 font-semibold text-sm cursor-pointer"
              >
                <Play className="w-4 h-4" />
                <span>Continuar Luta</span>
              </button>
              <button
                onClick={() => onOpenMoveList(hud.p1.id)}
                className="flex items-center justify-center gap-2 py-2.5 px-4 bg-white/10 hover:bg-white/20 text-white font-medium text-sm cursor-pointer"
              >
                <BookOpen className="w-4 h-4" />
                <span>Lista de Golpes</span>
              </button>
              <button
                onClick={onToggleControlScheme}
                className="py-2 px-4 bg-white/5 hover:bg-white/15 text-stone-200 text-sm cursor-pointer"
              >
                Comandos: {controlScheme === 'CLASSIC' ? 'Clássico (Meia-Lua)' : 'Simples (Atalhos)'}
              </button>
              <button
                onClick={() => engineRef.current?.toggleHitboxes()}
                className="flex items-center justify-center gap-2 py-2 px-4 bg-white/5 hover:bg-white/15 text-stone-200 text-sm cursor-pointer"
              >
                <Grid className="w-4 h-4" />
                <span>Hitboxes: {hud.showHitboxes ? 'Ligado' : 'Desligado'}</span>
              </button>
              <button
                onClick={toggleAnalog}
                className="flex items-center justify-center gap-2 py-2 px-4 bg-white/5 hover:bg-white/15 text-stone-200 text-sm cursor-pointer"
              >
                <Gamepad2 className="w-4 h-4" />
                <span>Analógico na Tela: {showAnalog ? 'Ligado' : 'Desligado'}</span>
              </button>
              <button
                onClick={toggleGuides}
                className="flex items-center justify-center gap-2 py-2 px-4 bg-white/5 hover:bg-white/15 text-stone-200 text-sm cursor-pointer"
              >
                {showGuides ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                <span>Atalhos na Tela: {showGuides ? 'Ligado' : 'Desligado'}</span>
              </button>
              <button
                onClick={onToggleScanlines}
                className="py-2 px-4 bg-white/5 hover:bg-white/15 text-stone-200 text-sm cursor-pointer"
              >
                Efeito CRT: {scanlines ? 'Ligado' : 'Desligado'}
              </button>
              <div className="bg-black/50 border border-amber-500/25 p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs text-amber-300">
                  <span className="flex items-center gap-1.5 font-medium truncate">
                    <Music className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{currentTrack ? currentTrack.title : 'Trilha Sonora'}</span>
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => {
                        arcadeAudio.unlock();
                        const t = arcadeAudio.prevTrack();
                        setPreferredTrack(t.id);
                        try {
                          window.localStorage.setItem('crown_of_fighters_track_v1', t.id);
                        } catch {
                          // ignore
                        }
                      }}
                      aria-label="Música anterior"
                      className="p-1 bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                    >
                      <SkipBack className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => {
                        arcadeAudio.unlock();
                        const t = arcadeAudio.nextTrack();
                        setPreferredTrack(t.id);
                        try {
                          window.localStorage.setItem('crown_of_fighters_track_v1', t.id);
                        } catch {
                          // ignore
                        }
                      }}
                      aria-label="Próxima música"
                      className="p-1 bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <select
                  aria-label="Selecionar faixa musical"
                  value={preferredTrack}
                  onChange={(e) => selectTrack(e.target.value as MusicTrackId | 'auto')}
                  className="w-full bg-stone-950 border border-white/15 px-2 py-1.5 text-xs text-stone-100 cursor-pointer"
                >
                  <option value="auto">Automática (por Arena)</option>
                  {MUSIC_TRACKS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} — {t.subtitle}
                    </option>
                  ))}
                </select>
              </div>
              <button
                onClick={() => engineRef.current?.restartMatch()}
                className="flex items-center justify-center gap-2 py-2 px-4 bg-white/5 hover:bg-white/15 text-stone-200 text-sm cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Reiniciar Luta</span>
              </button>
              <button
                onClick={onExitToSelect}
                className="py-2 px-4 bg-white/5 hover:bg-white/15 text-stone-200 text-sm cursor-pointer"
              >
                Trocar Lutadores
              </button>
              <button
                onClick={onExitToTitle}
                className="flex items-center justify-center gap-2 py-2 px-4 bg-red-950/50 hover:bg-red-900/60 text-red-200 text-sm cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>Tela Inicial</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
