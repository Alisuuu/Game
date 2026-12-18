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
  ControlScheme,
  Difficulty,
  FighterId,
  GameMode,
  GameScreen,
  MatchResult,
  SaveData,
  StageId,
} from './game/types';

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
  const [arcadeLadder, setArcadeLadder] = useState<number[]>([1, 4, 6, 9]);
  const [lastResult, setLastResult] = useState<MatchResult | null>(null);
  const [moveListOpen, setMoveListOpen] = useState(false);
  const [moveListFighter, setMoveListFighter] = useState<FighterId>('ryuji');

  useEffect(() => {
    initSpriteAtlas();
  }, []);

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

  const handleConfirmSelect = useCallback(
    (team1: FighterId[], team2: FighterId[], stg: StageId) => {
      setP1Team(team1);
      if (mode === 'ARCADE') {
        const playerTeamIdx = TEAMS.findIndex((t) => t.members.includes(team1[0]));
        const bossTeamIdx = playerTeamIdx === TEAMS.length - 1 ? 3 : TEAMS.length - 1;
        const pool = TEAMS.map((_, idx) => idx).filter((idx) => idx !== playerTeamIdx && idx !== bossTeamIdx);
        for (let i = pool.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [pool[i], pool[j]] = [pool[j], pool[i]];
        }
        const ladder = [...pool.slice(0, 3), bossTeamIdx];
        const firstOpp = TEAMS[ladder[0]];
        setArcadeLadder(ladder);
        setP2Team([...firstOpp.members]);
        setStageId(firstOpp.stageId);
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
    const nextOpp = TEAMS[arcadeLadder[nextIdx]] ?? TEAMS[TEAMS.length - 1];
    setArcadeStageIndex(nextIdx);
    setP2Team([...nextOpp.members]);
    setStageId(nextOpp.stageId);
    setScreen('VS');
  }, [arcadeStageIndex, arcadeLadder]);

  return (
    <div className="w-screen h-screen bg-[#0b0a0f] overflow-hidden relative">
      {screen === 'TITLE' && (
        <TitleScreen
          save={save}
          onStartMode={handleStartMode}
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
          roundLabel={
            mode === 'ARCADE'
              ? arcadeStageIndex === 3
                ? 'GRANDE FINAL DO TORNEIO'
                : `FASE ${arcadeStageIndex + 1} DE 4`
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
            arcadeAudio.stopMusic();
            setScreen('TITLE');
          }}
          onMatchEnd={handleMatchEnd}
        />
      )}

      {screen === 'RESULT' && lastResult && (
        <ResultScreen
          result={lastResult}
          onNextArcade={handleNextArcade}
          onRematch={() => setScreen('VS')}
          onChangeTeam={() => setScreen('SELECT')}
          onTitle={() => {
            arcadeAudio.stopMusic();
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
