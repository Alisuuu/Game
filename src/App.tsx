import { useCallback, useEffect, useState } from 'react';
import { FightView } from './components/FightView';
import { MoveListModal } from './components/MoveListModal';
import { ResultScreen } from './components/ResultScreen';
import { SelectScreen } from './components/SelectScreen';
import { TitleScreen } from './components/TitleScreen';
import { VsScreen } from './components/VsScreen';
import { TEAMS } from './game/assets';
import { arcadeAudio } from './game/audio';
import { initSpriteAtlas } from './game/spriteAtlas';
import {
  BossTier,
  ControlScheme,
  Difficulty,
  FighterId,
  GameMode,
  GameScreen,
  MatchResult,
  SaveData,
  StageId,
} from './game/types';

interface ArcadeStep {
  label: string;
  members: FighterId[];
  stageId: StageId;
  bossTier?: BossTier;
}

function buildArcadeLadder(playerFirstFighter: FighterId): ArcadeStep[] {
  const playerTeamIdx = TEAMS.findIndex((t) => t.members.includes(playerFirstFighter));
  // Dedicated Gatekeeper team ("Acesso ao Boss"): Time Império Sombrio (or Ordem do Caos if player picked it)
  const gateIdx = TEAMS.findIndex((t) => t.id === 'imperio_sombrio');
  const altGateIdx = TEAMS.findIndex((t) => t.id === 'ordem_caos');
  const resolvedGateIdx = playerTeamIdx === gateIdx ? altGateIdx : gateIdx;
  const arcanoIdx = TEAMS.findIndex((t) => t.id === 'arcano');
  const lendasIdx = TEAMS.findIndex((t) => t.id === 'lendas_douradas');

  const pool = TEAMS.map((_, idx) => idx).filter(
    (idx) => idx !== playerTeamIdx && idx !== resolvedGateIdx && idx !== arcanoIdx && idx !== lendasIdx,
  );
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const picks = pool.slice(0, 3);
  const gate = TEAMS[resolvedGateIdx];

  return [
    { label: 'FASE 1 DE 6 · CLASSIFICATÓRIA', members: [...TEAMS[picks[0]].members], stageId: TEAMS[picks[0]].stageId },
    { label: 'FASE 2 DE 6 · OITAVAS DE FINAL', members: [...TEAMS[picks[1]].members], stageId: TEAMS[picks[1]].stageId },
    { label: 'FASE 3 DE 6 · QUARTAS DE FINAL', members: [...TEAMS[picks[2]].members], stageId: TEAMS[picks[2]].stageId },
    {
      label: 'FASE 4 DE 6 · GUARDIÃO DO ACESSO AO CHEFE',
      members: [...gate.members],
      stageId: gate.stageId,
    },
    {
      label: 'FASE 5 DE 6 · SUB-CHEFE DO TRONO',
      members: ['omega'],
      stageId: 'temple',
      bossTier: 'SUB_BOSS',
    },
    {
      label: 'FASE 6 DE 6 · ★ CHEFE FINAL ★',
      members: ['kronos'],
      stageId: 'colosseum',
      bossTier: 'FINAL_BOSS',
    },
  ];
}

const STORAGE_KEY = 'crown_of_fighters_save_v1';

const DEFAULT_SAVE: SaveData = {
  highScore: 0,
  bestCombo: 0,
  arcadeClears: 0,
  matchesWon: 0,
  volume: 0.55,
  musicEnabled: true,
  sfxEnabled: true,
  scanlines: true,
  controlScheme: 'CLASSIC',
  difficulty: 'NORMAL',
};

function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SAVE;
    return { ...DEFAULT_SAVE, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SAVE;
  }
}

export default function App() {
  const [save, setSave] = useState<SaveData>(loadSave);
  const [screen, setScreen] = useState<GameScreen>('TITLE');
  const [mode, setMode] = useState<GameMode>('ARCADE');
  const [p1Team, setP1Team] = useState<FighterId[]>(['ryuji', 'kaze', 'goro']);
  const [p2Team, setP2Team] = useState<FighterId[]>(['kuro', 'viper', 'drak']);
  const [stageId, setStageId] = useState<StageId>('osaka');
  const [arcadeStageIndex, setArcadeStageIndex] = useState(0);
  const [arcadeLadder, setArcadeLadder] = useState<ArcadeStep[]>(() => buildArcadeLadder('ryuji'));
  const [lastResult, setLastResult] = useState<MatchResult | null>(null);
  const [moveListOpen, setMoveListOpen] = useState(false);
  const [moveListFighter, setMoveListFighter] = useState<FighterId>('ryuji');

  useEffect(() => {
    initSpriteAtlas();
    try {
      const savedTrack = localStorage.getItem('crown_of_fighters_track_v1');
      if (savedTrack) {
        arcadeAudio.setPreferredBattleTrack(savedTrack as Parameters<typeof arcadeAudio.setPreferredBattleTrack>[0]);
      }
    } catch {
      // ignore storage errors
    }

    const unlockOnce = () => {
      arcadeAudio.unlock();
    };
    window.addEventListener('pointerdown', unlockOnce, { once: true });
    window.addEventListener('keydown', unlockOnce, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
  }, []);

  useEffect(() => {
    if (screen === 'TITLE') {
      arcadeAudio.startTrack('title');
    } else if (screen === 'SELECT') {
      arcadeAudio.startTrack('select');
    } else if (screen === 'RESULT') {
      arcadeAudio.startTrack('victory');
    }
  }, [screen]);

  useEffect(() => {
    arcadeAudio.setVolume(save.volume);
    arcadeAudio.setMusicEnabled(save.musicEnabled);
    arcadeAudio.setSfxEnabled(save.sfxEnabled);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
    } catch {
      // ignore storage quota errors
    }
  }, [save]);

  const updateSave = useCallback((patch: Partial<SaveData>) => {
    setSave((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleToggleMute = useCallback(() => {
    setSave((prev) => {
      const muted = !prev.musicEnabled && !prev.sfxEnabled;
      return { ...prev, musicEnabled: muted, sfxEnabled: muted };
    });
  }, []);

  const handleStartMode = useCallback((m: GameMode) => {
    arcadeAudio.unlock();
    setMode(m);
    setArcadeStageIndex(0);
    setScreen('SELECT');
  }, []);

  const handleStartBossRush = useCallback(() => {
    arcadeAudio.unlock();
    const bossSteps: ArcadeStep[] = [
      {
        label: 'DESAFIO BOSS 1/2 · SUB-CHEFE',
        members: ['omega'],
        stageId: 'temple',
        bossTier: 'SUB_BOSS',
      },
      {
        label: 'DESAFIO BOSS 2/2 · ★ CHEFE FINAL ★',
        members: ['kronos'],
        stageId: 'colosseum',
        bossTier: 'FINAL_BOSS',
      },
    ];
    setMode('ARCADE');
    setArcadeLadder(bossSteps);
    setArcadeStageIndex(0);
    setP2Team(['omega']);
    setStageId('temple');
    setScreen('VS');
  }, []);

  const handleConfirmSelect = useCallback(
    (team1: FighterId[], team2: FighterId[], stg: StageId) => {
      setP1Team(team1);
      if (mode === 'ARCADE') {
        const ladder = buildArcadeLadder(team1[0]);
        setArcadeLadder(ladder);
        setP2Team([...ladder[0].members]);
        setStageId(ladder[0].stageId);
        setArcadeStageIndex(0);
      } else {
        setP2Team(team2);
        setStageId(stg);
      }
      setScreen('VS');
    },
    [mode],
  );

  const handleMatchEnd = useCallback(
    (result: MatchResult) => {
      setLastResult(result);
      setSave((prev) => ({
        ...prev,
        highScore: Math.max(prev.highScore, result.score),
        bestCombo: Math.max(prev.bestCombo, result.maxCombo),
        matchesWon: prev.matchesWon + (result.winner === 0 ? 1 : 0),
        arcadeClears: prev.arcadeClears + (result.arcadeComplete ? 1 : 0),
      }));
      setScreen('RESULT');
    },
    [],
  );

  const handleNextArcade = useCallback(() => {
    const nextIdx = Math.min(arcadeLadder.length - 1, arcadeStageIndex + 1);
    const nextStep = arcadeLadder[nextIdx] ?? arcadeLadder[arcadeLadder.length - 1];
    setArcadeStageIndex(nextIdx);
    setP2Team([...nextStep.members]);
    setStageId(nextStep.stageId);
    setScreen('VS');
  }, [arcadeStageIndex, arcadeLadder]);

  const activeStep = mode === 'ARCADE' ? arcadeLadder[arcadeStageIndex] : undefined;

  return (
    <div className="w-screen h-screen bg-[#0b0a0f] overflow-hidden relative">
      {screen === 'TITLE' && (
        <TitleScreen
          save={save}
          onStartMode={handleStartMode}
          onStartBossRush={handleStartBossRush}
          onOpenMoveList={() => {
            setMoveListFighter('ryuji');
            setMoveListOpen(true);
          }}
          onToggleMute={handleToggleMute}
        />
      )}

      {screen === 'SELECT' && (
        <SelectScreen
          mode={mode}
          difficulty={save.difficulty}
          controlScheme={save.controlScheme}
          onChangeDifficulty={(d: Difficulty) => updateSave({ difficulty: d })}
          onChangeControlScheme={(c: ControlScheme) => updateSave({ controlScheme: c })}
          onBack={() => setScreen('TITLE')}
          onConfirm={handleConfirmSelect}
        />
      )}

      {screen === 'VS' && (
        <VsScreen
          p1Team={p1Team}
          p2Team={p2Team}
          stageId={stageId}
          bossTier={activeStep?.bossTier}
          roundLabel={
            mode === 'ARCADE'
              ? activeStep?.label ?? `FASE ${arcadeStageIndex + 1} DE ${arcadeLadder.length}`
              : mode === 'TRAINING'
              ? 'SESSÃO DE TREINO'
              : 'BATALHA DECISIVA'
          }
          onDone={() => setScreen('FIGHT')}
        />
      )}

      {screen === 'FIGHT' && (
        <FightView
          mode={mode}
          stageId={stageId}
          difficulty={save.difficulty}
          controlScheme={save.controlScheme}
          p1Team={p1Team}
          p2Team={p2Team}
          arcadeStageIndex={arcadeStageIndex}
          arcadeTotalStages={arcadeLadder.length}
          bossTier={activeStep?.bossTier}
          introLabel={activeStep?.label}
          scanlines={save.scanlines}
          onToggleScanlines={() => updateSave({ scanlines: !save.scanlines })}
          onToggleControlScheme={() =>
            updateSave({
              controlScheme: save.controlScheme === 'CLASSIC' ? 'SIMPLE' : 'CLASSIC',
            })
          }
          onOpenMoveList={(fid) => {
            setMoveListFighter(fid);
            setMoveListOpen(true);
          }}
          onExitToSelect={() => setScreen('SELECT')}
          onExitToTitle={() => {
            setScreen('TITLE');
          }}
          onMatchEnd={handleMatchEnd}
        />
      )}

      {screen === 'RESULT' && lastResult && (
        <ResultScreen
          result={lastResult}
          ladderLabels={mode === 'ARCADE' ? arcadeLadder.map((s) => s.label) : undefined}
          onNextArcade={handleNextArcade}
          onRematch={() => setScreen('VS')}
          onChangeTeam={() => setScreen('SELECT')}
          onTitle={() => {
            setScreen('TITLE');
          }}
        />
      )}

      {moveListOpen && (
        <MoveListModal
          initialFighterId={moveListFighter}
          controlScheme={save.controlScheme}
          onClose={() => setMoveListOpen(false)}
        />
      )}
    </div>
  );
}
