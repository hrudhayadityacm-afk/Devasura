import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CodexModal } from './components/CodexModal';
import { GameHUD } from './components/GameHUD';
import {
  EvolutionModal,
  GameOverModal,
  LevelIntroOverlay,
  MainMenu,
  PauseModal,
  VictoryModal,
} from './components/Menus';
import { SoundEngine } from './game/audio/SoundEngine';
import {
  BOONS,
  computeAsuraAdaptation,
  isBetterGrade,
  pickThreeEvolutionBoons,
} from './game/data/boons';
import { REALM_LABELS } from './game/data/codex';
import { LEVELS } from './game/data/levels';
import { GameEngine, type TouchControlState } from './game/GameEngine';
import type {
  AttackTelemetry,
  Boon,
  CodexProgress,
  DifficultyMode,
  EndlessRunResult,
  EndlessWaveSummary,
  GameMode,
  GamePhase,
  HudSnapshot,
  SaveProgress,
  TrialSummary,
} from './types/game';

const STORAGE_KEY = 'devasura_save_v1';

function buildInitialCodex(highestUnlocked: number, boonIds: string[]): CodexProgress {
  const unlockedLevels = LEVELS.filter((l) => l.level <= highestUnlocked);
  return {
    unlockedDevaIds: unlockedLevels.map((l) => l.devaId),
    unlockedVahanaIds: unlockedLevels.map((l) => l.vahanaType),
    seenAsuraNames: [],
    asuraDefeats: {},
    discoveredBoonIds: [...boonIds],
  };
}

function createDefaultSave(): SaveProgress {
  return {
    currentLevel: 1,
    highestUnlockedLevel: 1,
    difficulty: 'normal',
    boonIds: [],
    telemetry: { light: 0, heavy: 0, special: 0, chariot: 0 },
    totalSlain: 0,
    completedGame: false,
    levelRecords: {},
    endlessBest: { easy: null, normal: null, hard: null },
    codex: buildInitialCodex(1, []),
  };
}

function mergeUnique<T>(base: T[], additions: T[]): T[] {
  const set = new Set<T>(base);
  for (const item of additions) set.add(item);
  return Array.from(set);
}

function loadSave(): SaveProgress {
  const fallback = createDefaultSave();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SaveProgress>;
    const highest = Math.max(
      1,
      Math.min(10, typeof parsed.highestUnlockedLevel === 'number' ? parsed.highestUnlockedLevel : 1)
    );
    const completed = Boolean(parsed.completedGame);
    const boonIds = Array.isArray(parsed.boonIds) ? parsed.boonIds : [];
    const seeded = buildInitialCodex(completed ? 10 : highest, boonIds);
    const oldCodex = parsed.codex;

    return {
      ...fallback,
      ...parsed,
      highestUnlockedLevel: highest,
      completedGame: completed,
      boonIds,
      telemetry: {
        ...fallback.telemetry,
        ...(parsed.telemetry ?? {}),
      },
      levelRecords:
        parsed.levelRecords && typeof parsed.levelRecords === 'object'
          ? parsed.levelRecords
          : {},
      endlessBest: {
        easy: parsed.endlessBest?.easy ?? null,
        normal: parsed.endlessBest?.normal ?? null,
        hard: parsed.endlessBest?.hard ?? null,
      },
      codex: {
        unlockedDevaIds: mergeUnique(
          seeded.unlockedDevaIds,
          Array.isArray(oldCodex?.unlockedDevaIds) ? oldCodex.unlockedDevaIds : []
        ),
        unlockedVahanaIds: mergeUnique(
          seeded.unlockedVahanaIds,
          Array.isArray(oldCodex?.unlockedVahanaIds) ? oldCodex.unlockedVahanaIds : []
        ),
        seenAsuraNames: Array.isArray(oldCodex?.seenAsuraNames)
          ? oldCodex.seenAsuraNames
          : [],
        asuraDefeats:
          oldCodex?.asuraDefeats && typeof oldCodex.asuraDefeats === 'object'
            ? oldCodex.asuraDefeats
            : {},
        discoveredBoonIds: mergeUnique(
          seeded.discoveredBoonIds,
          Array.isArray(oldCodex?.discoveredBoonIds) ? oldCodex.discoveredBoonIds : []
        ),
      },
    };
  } catch {
    return fallback;
  }
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const soundRef = useRef<SoundEngine | null>(null);
  const touchStateRef = useRef<TouchControlState | null>(null);

  const [save, setSave] = useState<SaveProgress>(() => loadSave());
  const [phase, setPhase] = useState<GamePhase>('menu');
  const [mode, setMode] = useState<GameMode>('campaign');
  const [activeLevel, setActiveLevel] = useState<number>(save.currentLevel);
  const [endlessDevaLevel, setEndlessDevaLevel] = useState<number>(1);
  const [endlessBoonIds, setEndlessBoonIds] = useState<string[]>([]);
  const [codexOpen, setCodexOpen] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(false);
  const [touchEnabled, setTouchEnabled] = useState<boolean>(
    () =>
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0)
  );
  const [evolutionChoices, setEvolutionChoices] = useState<Boon[]>([]);
  const [trialSummary, setTrialSummary] = useState<TrialSummary | null>(null);
  const [endlessWaveSummary, setEndlessWaveSummary] =
    useState<EndlessWaveSummary | null>(null);
  const [endlessResult, setEndlessResult] = useState<EndlessRunResult | null>(null);

  const [hud, setHud] = useState<HudSnapshot>({
    mode: 'campaign',
    level: 1,
    wave: 1,
    score: 0,
    realmLabel: REALM_LABELS[LEVELS[0].arena.themeKind],
    devaName: LEVELS[0].devaName,
    devaTitle: LEVELS[0].devaTitle,
    weaponName: LEVELS[0].weaponName,
    hp: LEVELS[0].baseHp,
    maxHp: LEVELS[0].baseHp,
    wardHp: 0,
    energy: LEVELS[0].baseEnergy,
    maxEnergy: LEVELS[0].baseEnergy,
    cooldowns: {
      heavy: 0,
      heavyMax: 1.45,
      special: 0,
      specialMax: 5.8,
      chariot: 0,
      chariotMax: 7.5,
      vahanaStrike: 0,
      vahanaStrikeMax: 2.6,
      vahanaPower: 0,
      vahanaPowerMax: 7.5,
      dodge: 0,
      dodgeMax: 1.05,
    },
    mounted: false,
    vahanaActionActive: false,
    mountFuel: 0,
    mountMaxFuel: 5,
    mountSurging: false,
    enemiesRemaining: 0,
    totalEnemies: 0,
    boss: null,
    pointerLocked: false,
    callouts: [],
    introProgress: 0,
    isSprinting: false,
    chariotActive: false,
    adaptationTitle: null,
    activeBoons: [],
    damageFlash: 0,
    contextLost: false,
  });

  // Persist save state to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
    } catch {}
  }, [save]);

  const phaseRef = useRef<GamePhase>(phase);
  phaseRef.current = phase;
  const activeLevelRef = useRef<number>(activeLevel);
  activeLevelRef.current = activeLevel;
  const saveRef = useRef<SaveProgress>(save);
  saveRef.current = save;
  const endlessBoonIdsRef = useRef<string[]>(endlessBoonIds);
  endlessBoonIdsRef.current = endlessBoonIds;
  const codexOpenRef = useRef<boolean>(codexOpen);
  codexOpenRef.current = codexOpen;

  const unlockDevaInSave = useCallback((levelNum: number) => {
    const cfg = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, levelNum - 1))];
    setSave((prev) => {
      const hasDeva = prev.codex.unlockedDevaIds.includes(cfg.devaId);
      const hasVahana = prev.codex.unlockedVahanaIds.includes(cfg.vahanaType);
      if (hasDeva && hasVahana) return prev;
      return {
        ...prev,
        codex: {
          ...prev.codex,
          unlockedDevaIds: mergeUnique(prev.codex.unlockedDevaIds, [cfg.devaId]),
          unlockedVahanaIds: mergeUnique(prev.codex.unlockedVahanaIds, [cfg.vahanaType]),
        },
      };
    });
  }, []);

  // Mount Three.js GameEngine once in isolated ref container
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const sound = new SoundEngine();
    soundRef.current = sound;

    const engine = new GameEngine(mount, sound, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onIntroFinished: () => {
        setPhase('playing');
      },
      onLevelComplete: (telemetry: AttackTelemetry, rawSummary: TrialSummary) => {
        const lvl = activeLevelRef.current;
        const prevSave = saveRef.current;
        const prevRec = prevSave.levelRecords[lvl];
        const isNewBest =
          !prevRec ||
          isBetterGrade(rawSummary.grade, prevRec.bestGrade) ||
          (rawSummary.grade === prevRec.bestGrade &&
            rawSummary.clearTimeSec < prevRec.bestTimeSec);

        const summary: TrialSummary = { ...rawSummary, isNewBest };
        setTrialSummary(summary);
        setEndlessWaveSummary(null);

        const isFinal = lvl >= 10;
        const nextLvl = Math.min(10, lvl + 1);
        const nextCfg = LEVELS[nextLvl - 1];
        const offered = isFinal ? [] : pickThreeEvolutionBoons(prevSave.boonIds);

        setSave((prev) => {
          const existing = prev.levelRecords[lvl];
          const updatedRecord = existing
            ? {
                bestGrade: isBetterGrade(rawSummary.grade, existing.bestGrade)
                  ? rawSummary.grade
                  : existing.bestGrade,
                bestTimeSec: Math.min(existing.bestTimeSec, rawSummary.clearTimeSec),
                clears: existing.clears + 1,
              }
            : {
                bestGrade: rawSummary.grade,
                bestTimeSec: rawSummary.clearTimeSec,
                clears: 1,
              };

          return {
            ...prev,
            currentLevel: isFinal ? 10 : nextLvl,
            highestUnlockedLevel: Math.max(
              prev.highestUnlockedLevel,
              isFinal ? 10 : nextLvl
            ),
            telemetry,
            totalSlain: prev.totalSlain + rawSummary.slainCount,
            completedGame: prev.completedGame || isFinal,
            levelRecords: {
              ...prev.levelRecords,
              [lvl]: updatedRecord,
            },
            codex: {
              ...prev.codex,
              unlockedDevaIds: isFinal
                ? LEVELS.map((l) => l.devaId)
                : mergeUnique(prev.codex.unlockedDevaIds, [nextCfg.devaId]),
              unlockedVahanaIds: isFinal
                ? LEVELS.map((l) => l.vahanaType)
                : mergeUnique(prev.codex.unlockedVahanaIds, [nextCfg.vahanaType]),
              discoveredBoonIds: mergeUnique(
                prev.codex.discoveredBoonIds,
                offered.map((b) => b.id)
              ),
            },
          };
        });

        if (isFinal) {
          setPhase('victory');
          engineRef.current?.setPhase('victory');
        } else {
          setEvolutionChoices(offered);
          setPhase('evolution');
        }
      },
      onEndlessWaveCleared: (summary: EndlessWaveSummary) => {
        const offered = pickThreeEvolutionBoons(endlessBoonIdsRef.current);
        setTrialSummary(null);
        setEndlessWaveSummary(summary);
        setEvolutionChoices(offered);
        setSave((prev) => ({
          ...prev,
          totalSlain: prev.totalSlain + summary.slainCount,
          codex: {
            ...prev.codex,
            discoveredBoonIds: mergeUnique(
              prev.codex.discoveredBoonIds,
              offered.map((b) => b.id)
            ),
          },
        }));
        setPhase('evolution');
      },
      onEndlessDefeated: (rawResult: EndlessRunResult) => {
        const prevBest = saveRef.current.endlessBest[rawResult.difficulty];
        const isNewBestWave = !prevBest || rawResult.waveReached > prevBest.bestWave;
        const isNewBestScore = !prevBest || rawResult.score > prevBest.bestScore;
        setEndlessResult({
          ...rawResult,
          isNewBestWave,
          isNewBestScore,
        });
        setSave((prev) => {
          const cur = prev.endlessBest[rawResult.difficulty];
          const updated =
            !cur ||
            rawResult.waveReached > cur.bestWave ||
            rawResult.score > cur.bestScore
              ? {
                  bestWave: Math.max(cur?.bestWave ?? 0, rawResult.waveReached),
                  bestScore: Math.max(cur?.bestScore ?? 0, rawResult.score),
                  bestDevaId:
                    !cur || rawResult.score >= cur.bestScore
                      ? rawResult.devaId
                      : cur.bestDevaId,
                }
              : cur;
          return {
            ...prev,
            endlessBest: {
              ...prev.endlessBest,
              [rawResult.difficulty]: updated,
            },
          };
        });
        setPhase('gameover');
      },
      onPlayerDefeated: () => {
        setEndlessResult(null);
        setPhase('gameover');
      },
      onPauseRequested: () => {
        if (codexOpenRef.current) {
          setCodexOpen(false);
          return;
        }
        if (phaseRef.current === 'playing') {
          setPhase('paused');
          engineRef.current?.setPhase('paused');
        } else if (phaseRef.current === 'paused') {
          setPhase('playing');
          engineRef.current?.setPhase('playing');
        }
      },
      onAsuraSeen: (names: string[]) => {
        setSave((prev) => {
          const next = mergeUnique(prev.codex.seenAsuraNames, names);
          if (next.length === prev.codex.seenAsuraNames.length) return prev;
          return {
            ...prev,
            codex: {
              ...prev.codex,
              seenAsuraNames: next,
            },
          };
        });
      },
      onAsuraDefeated: (name: string) => {
        setSave((prev) => ({
          ...prev,
          codex: {
            ...prev.codex,
            seenAsuraNames: mergeUnique(prev.codex.seenAsuraNames, [name]),
            asuraDefeats: {
              ...prev.codex.asuraDefeats,
              [name]: (prev.codex.asuraDefeats[name] ?? 0) + 1,
            },
          },
        }));
      },
    });

    engineRef.current = engine;
    touchStateRef.current = engine.touchState;

    return () => {
      engine.dispose();
      sound.dispose();
      engineRef.current = null;
      soundRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const launchLevel = useCallback(
    (levelNum: number, customSave?: SaveProgress) => {
      const s = customSave ?? save;
      const ownedBoons = BOONS.filter((b) => s.boonIds.includes(b.id));
      setCodexOpen(false);
      setMode('campaign');
      setActiveLevel(levelNum);
      setTrialSummary(null);
      setEndlessWaveSummary(null);
      setEndlessResult(null);
      unlockDevaInSave(levelNum);
      setPhase('intro');
      engineRef.current?.startLevel(levelNum, s.difficulty, ownedBoons, s.telemetry);
    },
    [save, unlockDevaInSave]
  );

  const launchEndless = useCallback(
    (devaLevelNum: number) => {
      setCodexOpen(false);
      setMode('endless');
      setEndlessDevaLevel(devaLevelNum);
      setEndlessBoonIds([]);
      setTrialSummary(null);
      setEndlessWaveSummary(null);
      setEndlessResult(null);
      setPhase('intro');
      engineRef.current?.startEndless(devaLevelNum, save.difficulty);
    },
    [save.difficulty]
  );

  const handleStartNew = useCallback(() => {
    const fresh: SaveProgress = {
      ...createDefaultSave(),
      difficulty: save.difficulty,
      highestUnlockedLevel: save.highestUnlockedLevel,
      completedGame: save.completedGame,
      levelRecords: save.levelRecords,
      endlessBest: save.endlessBest,
      codex: save.codex,
    };
    setSave(fresh);
    launchLevel(1, fresh);
  }, [
    save.difficulty,
    save.highestUnlockedLevel,
    save.completedGame,
    save.levelRecords,
    save.endlessBest,
    save.codex,
    launchLevel,
  ]);

  const handleContinue = useCallback(() => {
    launchLevel(save.currentLevel);
  }, [save.currentLevel, launchLevel]);

  const handleSelectBoon = useCallback(
    (boon: Boon) => {
      if (mode === 'endless') {
        const nextIds = mergeUnique(endlessBoonIds, [boon.id]);
        setEndlessBoonIds(nextIds);
        const owned = BOONS.filter((b) => nextIds.includes(b.id));
        setPhase('playing');
        engineRef.current?.advanceEndlessWave(owned);
        return;
      }

      const updatedSave: SaveProgress = {
        ...save,
        boonIds: mergeUnique(save.boonIds, [boon.id]),
        codex: {
          ...save.codex,
          discoveredBoonIds: mergeUnique(save.codex.discoveredBoonIds, [boon.id]),
        },
      };
      setSave(updatedSave);
      launchLevel(Math.min(10, activeLevel + 1), updatedSave);
    },
    [mode, endlessBoonIds, save, activeLevel, launchLevel]
  );

  const handleReturnMenu = useCallback(() => {
    setCodexOpen(false);
    setPhase('menu');
    engineRef.current?.setPhase('menu');
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((m) => {
      const next = !m;
      soundRef.current?.setMuted(next);
      return next;
    });
  }, []);

  const handleDifficultyChange = useCallback((d: DifficultyMode) => {
    setSave((prev) => ({ ...prev, difficulty: d }));
  }, []);

  const handlePreviewLevel = useCallback((levelNum: number) => {
    engineRef.current?.previewDiorama(levelNum);
  }, []);

  const currentLevelConfig = useMemo(() => {
    const num = mode === 'endless' ? endlessDevaLevel : activeLevel;
    return LEVELS[Math.max(0, Math.min(9, num - 1))];
  }, [mode, endlessDevaLevel, activeLevel]);

  const adaptation = useMemo(
    () => computeAsuraAdaptation(activeLevel, save.telemetry),
    [activeLevel, save.telemetry]
  );

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#08090d]">
      {/* Dedicated WebGL Mount Container */}
      <div ref={canvasMountRef} className="absolute inset-0 h-full w-full" />

      {phase === 'menu' && (
        <MainMenu
          save={save}
          muted={muted}
          onToggleMute={handleToggleMute}
          onDifficultyChange={handleDifficultyChange}
          onStartNew={handleStartNew}
          onContinue={handleContinue}
          onPlayLevel={(lvl) => launchLevel(lvl)}
          onStartEndless={launchEndless}
          onOpenCodex={() => setCodexOpen(true)}
          onPreviewLevel={handlePreviewLevel}
        />
      )}

      {phase === 'intro' && (
        <LevelIntroOverlay
          mode={mode}
          wave={hud.wave}
          realmLabel={hud.realmLabel}
          levelConfig={currentLevelConfig}
          adaptation={adaptation}
          progress={hud.introProgress}
          onSkip={() => engineRef.current?.skipIntro()}
        />
      )}

      {(phase === 'playing' || phase === 'paused') && (
        <GameHUD
          hud={hud}
          levelConfig={currentLevelConfig}
          muted={muted}
          touchEnabled={touchEnabled}
          onToggleTouch={() => setTouchEnabled((v) => !v)}
          onToggleMute={handleToggleMute}
          onPause={() => {
            setPhase('paused');
            engineRef.current?.setPhase('paused');
          }}
          onAction={(act) => engineRef.current?.triggerAction(act)}
          touchRef={touchStateRef}
        />
      )}

      {phase === 'paused' && !codexOpen && (
        <PauseModal
          mode={mode}
          wave={hud.wave}
          score={hud.score}
          levelConfig={currentLevelConfig}
          muted={muted}
          onResume={() => {
            setPhase('playing');
            engineRef.current?.setPhase('playing');
          }}
          onRestart={() =>
            mode === 'endless' ? launchEndless(endlessDevaLevel) : launchLevel(activeLevel)
          }
          onOpenCodex={() => setCodexOpen(true)}
          onToggleMute={handleToggleMute}
          onReturnMenu={handleReturnMenu}
        />
      )}

      {phase === 'evolution' && (
        <EvolutionModal
          mode={mode}
          completedLevel={activeLevel}
          trialSummary={trialSummary}
          endlessSummary={endlessWaveSummary}
          boons={evolutionChoices}
          onSelectBoon={handleSelectBoon}
        />
      )}

      {phase === 'gameover' && (
        <GameOverModal
          mode={mode}
          levelConfig={currentLevelConfig}
          endlessResult={endlessResult}
          onRetry={() =>
            mode === 'endless' ? launchEndless(endlessDevaLevel) : launchLevel(activeLevel)
          }
          onReturnMenu={handleReturnMenu}
        />
      )}

      {phase === 'victory' && (
        <VictoryModal
          save={save}
          finalSummary={trialSummary}
          onPlayAgain={handleStartNew}
          onReturnMenu={handleReturnMenu}
        />
      )}

      {codexOpen && (
        <CodexModal
          save={save}
          canPreviewDeva={phase === 'menu'}
          onPreviewDeva={handlePreviewLevel}
          onClose={() => setCodexOpen(false)}
        />
      )}
    </div>
  );
}
