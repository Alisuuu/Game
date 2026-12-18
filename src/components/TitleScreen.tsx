import { Music, SkipForward, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useState } from 'react';
import { TITLE_KEY_ART_IMAGE } from '../game/assets';
import { arcadeAudio } from '../game/audio';
import { MusicTrack } from '../game/soundtrack';
import { GameMode, SaveData } from '../game/types';

interface TitleScreenProps {
  save: SaveData;
  onStartMode: (mode: GameMode) => void;
  onStartBossRush: () => void;
  onOpenMoveList: () => void;
  onToggleMute: () => void;
}

const EMBERS = Array.from({ length: 18 }, (_, i) => ({
  left: `${(i * 17 + 8) % 95}%`,
  duration: `${5 + (i % 5) * 1.4}s`,
  delay: `${-(i * 0.7)}s`,
  size: i % 3 === 0 ? 5 : 3,
}));

export function TitleScreen({
  save,
  onStartMode,
  onStartBossRush,
  onOpenMoveList,
  onToggleMute,
}: TitleScreenProps) {
  const isMuted = !save.musicEnabled && !save.sfxEnabled;
  const [currentTrack, setCurrentTrack] = useState<MusicTrack | null>(() => arcadeAudio.getCurrentTrack());

  useEffect(() => {
    return arcadeAudio.onTrackChange(setCurrentTrack);
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0b0a0f] flex flex-col justify-between">
      {/* Full-bleed Key Art Backdrop */}
      <img
        src={TITLE_KEY_ART_IMAGE}
        alt="Arte principal de The Crown of Fighters"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover object-center scale-[1.01]"
      />
      {/* Measured Contrast Scrim */}
      <div className="absolute inset-0 bg-gradient-to-b from-black/75 via-black/35 to-black/90" />
      <div className="absolute inset-0 bg-gradient-to-r from-black/60 via-transparent to-black/60" />

      {/* Drifting embers */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        {EMBERS.map((e, idx) => (
          <span
            key={idx}
            className="animate-ember absolute bottom-[-16px] rounded-full bg-amber-400/80 shadow-[0_0_8px_#f59e0b]"
            style={{
              left: e.left,
              width: e.size,
              height: e.size,
              animationDuration: e.duration,
              animationDelay: e.delay,
            }}
          />
        ))}
      </div>

      {/* Top Bar */}
      <header className="relative z-10 flex items-center justify-between gap-8 px-6 md:px-10 py-5">
        <div className="flex items-center gap-4 text-xs text-stone-300 tabular-nums">
          <span>Recorde: <strong className="text-amber-400 font-mono">{save.highScore.toLocaleString('pt-BR')}</strong></span>
          <span aria-hidden="true" className="text-stone-600">·</span>
          <span>Melhor Combo: <strong className="text-white font-mono">{save.bestCombo} hits</strong></span>
          <span aria-hidden="true" className="text-stone-600">·</span>
          <span>Torneios: <strong className="text-white font-mono">{save.arcadeClears}</strong></span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              arcadeAudio.unlock();
              arcadeAudio.nextTrack();
            }}
            title="Trocar faixa musical"
            aria-label="Trocar música"
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-200 bg-black/50 hover:bg-black/75 border border-amber-400/25 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Music className="w-3.5 h-3.5 text-amber-400" />
            <span className="max-w-[140px] truncate">{currentTrack ? currentTrack.title : 'Coroa de Fogo'}</span>
            <SkipForward className="w-3 h-3 opacity-80" />
          </button>

          <button
            onClick={() => {
              arcadeAudio.unlock();
              onToggleMute();
            }}
            aria-label={isMuted ? 'Ativar áudio' : 'Silenciar áudio'}
            className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-stone-200 bg-black/50 hover:bg-black/75 border border-white/15 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            <span>{isMuted ? 'Som desligado' : 'Som ligado'}</span>
          </button>
        </div>
      </header>

      {/* Hero Title Block */}
      <main className="relative z-10 flex flex-col items-center justify-center px-6 text-center -mt-6">
        <p className="text-xs md:text-sm font-medium tracking-[0.28em] text-amber-400/95 mb-3">
          Torneio Mundial 3x3 · 30 Lutadores · 4 Arenas
        </p>
        <h1
          className="font-arcade italic font-extrabold tracking-tight leading-[0.88] text-transparent bg-clip-text bg-gradient-to-b from-amber-100 via-amber-400 to-red-600 drop-shadow-[0_10px_28px_rgba(0,0,0,0.95)]"
          style={{ fontSize: 'clamp(3.6rem, 9.2vw, 7.6rem)', textWrap: 'balance' }}
        >
          THE CROWN OF FIGHTERS
        </h1>
        <p className="mt-4 max-w-xl text-sm md:text-base text-stone-200/90 drop-shadow">
          Escolha seu trio, domine os 4 tipos de pulo, esquivas, Modo MAX e Desperation Moves para conquistar a coroa.
        </p>

        {/* Primary Arcade Mode Selection */}
        <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={() => {
              arcadeAudio.playUiConfirm();
              onStartMode('ARCADE');
            }}
            className="kof-panel px-9 py-3.5 bg-gradient-to-r from-red-600 via-amber-500 to-amber-400 hover:brightness-110 text-stone-950 font-arcade italic font-extrabold text-2xl tracking-wider shadow-[0_10px_30px_rgba(239,68,68,0.45)] transition-transform active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
          >
            Jogar Arcade 3x3
          </button>

          <button
            onClick={() => {
              arcadeAudio.playUiConfirm();
              onStartMode('VERSUS_3V3');
            }}
            className="kof-panel px-7 py-3.5 bg-stone-900/90 hover:bg-stone-800 text-white border border-white/20 font-arcade italic font-bold text-2xl tracking-wide transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Versus 2P
          </button>

          <button
            onClick={() => {
              arcadeAudio.playUiConfirm();
              onStartMode('SINGLE_1V1');
            }}
            className="kof-panel px-7 py-3.5 bg-stone-900/90 hover:bg-stone-800 text-white border border-white/20 font-arcade italic font-bold text-2xl tracking-wide transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Duelo 1x1
          </button>

          <button
            onClick={() => {
              arcadeAudio.playUiConfirm();
              onStartMode('TRAINING');
            }}
            className="kof-panel px-7 py-3.5 bg-stone-900/90 hover:bg-stone-800 text-white border border-white/20 font-arcade italic font-bold text-2xl tracking-wide transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Treino
          </button>

          <button
            onClick={() => {
              arcadeAudio.playVsClash();
              onStartBossRush();
            }}
            className="kof-panel px-7 py-3.5 bg-gradient-to-r from-fuchsia-900 via-red-900 to-amber-700 hover:brightness-115 text-amber-200 border border-amber-400/70 font-arcade italic font-extrabold text-2xl tracking-wide shadow-[0_6px_22px_rgba(192,38,211,0.4)] transition-transform active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
          >
            Desafio Boss
          </button>
        </div>

        <button
          onClick={() => {
            arcadeAudio.playUiMove();
            onOpenMoveList();
          }}
          className="mt-5 text-sm font-medium text-stone-300 hover:text-amber-300 underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap"
        >
          Ver Guia de Golpes e Controles
        </button>
      </main>

      {/* Bottom Controls Reference Strip */}
      <footer className="relative z-10 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 px-6 py-4 text-xs text-stone-400">
        <span>P1: <strong className="text-stone-200 font-mono">WASD</strong> Mover</span>
        <span aria-hidden="true">·</span>
        <span><strong className="text-stone-200 font-mono">J K U I</strong> Ataques</span>
        <span aria-hidden="true">·</span>
        <span><strong className="text-stone-200 font-mono">L</strong> Esquiva</span>
        <span aria-hidden="true">·</span>
        <span><strong className="text-stone-200 font-mono">O</strong> Golpe CD</span>
        <span aria-hidden="true">·</span>
        <span><strong className="text-amber-300 font-mono">H</strong> Modo MAX</span>
      </footer>
    </div>
  );
}
