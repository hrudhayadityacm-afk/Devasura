import React, { useState } from 'react';
import {
  BookOpen,
  ChevronRight,
  Lock,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { LEVELS } from '../game/data/levels';
import { VAHANA_POWERS } from '../game/systems/VahanaPowers';
import type {
  AsuraAdaptationState,
  Boon,
  DifficultyMode,
  EndlessRunResult,
  EndlessWaveSummary,
  GameMode,
  LevelConfig,
  SaveProgress,
  TrialGrade,
  TrialSummary,
} from '../types/game';

function formatTime(sec: number): string {
  const total = Math.max(0, Math.round(sec));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function gradeColorClass(grade: TrialGrade): string {
  if (grade === 'S') return 'text-amber-300';
  if (grade === 'A') return 'text-emerald-300';
  if (grade === 'B') return 'text-sky-300';
  return 'text-stone-300';
}

interface MainMenuProps {
  save: SaveProgress;
  muted: boolean;
  onToggleMute: () => void;
  onDifficultyChange: (d: DifficultyMode) => void;
  onStartNew: () => void;
  onContinue: () => void;
  onPlayLevel: (level: number) => void;
  onStartEndless: (devaLevel: number) => void;
  onOpenCodex: () => void;
  onPreviewLevel: (level: number) => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  save,
  muted,
  onToggleMute,
  onDifficultyChange,
  onStartNew,
  onContinue,
  onPlayLevel,
  onStartEndless,
  onOpenCodex,
  onPreviewLevel,
}) => {
  const [panel, setPanel] = useState<'none' | 'levels' | 'endless'>('none');
  const [selectedEndlessLevel, setSelectedEndlessLevel] = useState<number>(1);

  const hasContinue = save.currentLevel > 1 && save.currentLevel <= 10;
  const endlessBest = save.endlessBest[save.difficulty];

  const togglePanel = (target: 'levels' | 'endless') => {
    setPanel((prev) => (prev === target ? 'none' : target));
  };

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between bg-gradient-to-r from-[#07080d]/95 via-[#07080d]/74 to-transparent p-6 sm:p-12 overflow-y-auto">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-4">
        <div className="text-xs font-medium tracking-wide text-amber-300/90">
          Ten Trials of Swarga
        </div>
        <button
          type="button"
          onClick={onToggleMute}
          className="flex min-h-[40px] items-center gap-2 rounded-lg border border-white/15 bg-[#0c0e16]/90 px-3.5 py-2 text-xs font-medium text-stone-200 hover:border-amber-400/50 transition-colors"
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          <span>{muted ? 'Audio Muted' : 'Audio On'}</span>
        </button>
      </div>

      {/* Main Column (left-weighted to leave right ~60% open for live 3D diorama) */}
      <div className="my-auto max-w-xl animate-fade-up">
        <p className="text-sm font-medium text-amber-300">
          From Storm-Troop to Sovereign
        </p>
        <h1 className="font-display mt-2 text-4xl sm:text-6xl font-extrabold tracking-tight text-stone-50 [text-wrap:balance]">
          DEVASURA: Ascent to Indra
        </h1>
        <p className="mt-4 text-sm sm:text-base leading-relaxed text-stone-300">
          Ascend through ten Vedic deities across bespoke temple realms—each with a
          signature divine weapon, unique special ability, and steerable vahana mount—as
          the Asura host adapts to how you fight.
        </p>

        {/* Difficulty Selector */}
        <div className="mt-6">
          <div className="mb-2 text-xs font-medium text-stone-400">Difficulty</div>
          <div className="inline-flex rounded-lg border border-white/15 bg-[#0b0d14]/92 p-1 gap-1">
            {(['easy', 'normal', 'hard'] as DifficultyMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onDifficultyChange(mode)}
                className={`min-h-[34px] px-4 py-1.5 text-xs font-semibold rounded-md capitalize transition-colors whitespace-nowrap ${
                  save.difficulty === mode
                    ? 'bg-amber-500 text-stone-950'
                    : 'text-stone-300 hover:text-white'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        {/* Primary Actions */}
        <div className="mt-6 flex flex-wrap items-center gap-2.5">
          {hasContinue && (
            <button
              type="button"
              onClick={onContinue}
              className="flex min-h-[44px] items-center gap-2 rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-bold text-stone-950 hover:bg-amber-400 transition-colors whitespace-nowrap"
            >
              <span>Continue (Level {save.currentLevel})</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onStartNew}
            className={`flex min-h-[44px] items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-bold transition-colors whitespace-nowrap ${
              hasContinue
                ? 'border border-white/20 bg-[#0b0d14]/92 text-stone-100 hover:border-amber-400/60'
                : 'bg-amber-500 text-stone-950 hover:bg-amber-400'
            }`}
          >
            <span>{hasContinue ? 'Start New Campaign' : 'Start Campaign'}</span>
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => togglePanel('endless')}
            className={`min-h-[44px] rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
              panel === 'endless'
                ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                : 'border-white/15 bg-[#0b0d14]/92 text-stone-200 hover:border-amber-400/50'
            }`}
          >
            Endless Mode
          </button>
          <button
            type="button"
            onClick={() => togglePanel('levels')}
            className={`min-h-[44px] rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
              panel === 'levels'
                ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                : 'border-white/15 bg-[#0b0d14]/92 text-stone-200 hover:border-amber-400/50'
            }`}
          >
            Select Level
          </button>
          <button
            type="button"
            onClick={onOpenCodex}
            className="flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#0b0d14]/92 px-4 py-2.5 text-sm font-medium text-stone-200 hover:border-amber-400/50 transition-colors whitespace-nowrap"
          >
            <BookOpen className="h-4 w-4 text-amber-300" />
            <span>Codex</span>
          </button>
        </div>

        {/* Select Level Panel (flat single-elevation surface, hairline grid) */}
        {panel === 'levels' && (
          <div className="mt-5 rounded-xl border border-white/15 bg-[#0a0c12]/94 p-3.5 animate-fade-up">
            <div className="mb-2.5 flex items-center justify-between text-xs text-stone-400">
              <span>Choose a Trial · Hover to preview in sanctuary</span>
              <span className="font-mono-num">
                {save.completedGame ? 10 : save.highestUnlockedLevel} / 10 unlocked
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
              {LEVELS.map((lvl) => {
                const unlocked = lvl.level <= save.highestUnlockedLevel || save.completedGame;
                const record = save.levelRecords[lvl.level];
                return (
                  <button
                    key={lvl.level}
                    type="button"
                    disabled={!unlocked}
                    onMouseEnter={() => unlocked && onPreviewLevel(lvl.level)}
                    onFocus={() => unlocked && onPreviewLevel(lvl.level)}
                    onClick={() => onPlayLevel(lvl.level)}
                    className={`flex flex-col items-start rounded-lg px-2.5 py-2 text-left transition-colors ${
                      unlocked
                        ? 'bg-white/[0.04] hover:bg-amber-500/15 text-stone-100'
                        : 'bg-white/[0.015] text-stone-600 cursor-not-allowed'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-1">
                      <span className="font-mono-num text-[10px] text-amber-400/80">
                        {lvl.level}. {lvl.difficultyBand.split(' ')[0]}
                      </span>
                      {unlocked ? (
                        record && (
                          <span
                            className={`font-display text-xs font-extrabold ${gradeColorClass(
                              record.bestGrade
                            )}`}
                          >
                            {record.bestGrade}
                          </span>
                        )
                      ) : (
                        <Lock className="h-3 w-3 text-stone-600" />
                      )}
                    </div>
                    <span className="font-display mt-0.5 text-xs font-bold truncate w-full">
                      {lvl.devaName}
                    </span>
                    {unlocked && record && (
                      <span className="font-mono-num mt-0.5 text-[10px] text-stone-400">
                        {formatTime(record.bestTimeSec)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Endless Mode Panel */}
        {panel === 'endless' && (
          <div className="mt-5 rounded-xl border border-white/15 bg-[#0a0c12]/94 p-4 animate-fade-up">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-base font-bold text-stone-100">
                Swarga Gauntlet · Endless Mode
              </h2>
              <span className="font-mono-num text-xs text-amber-300 capitalize">
                {endlessBest
                  ? `Best Wave ${endlessBest.bestWave} · ${endlessBest.bestScore.toLocaleString()} pts (${save.difficulty})`
                  : `No record yet (${save.difficulty})`}
              </span>
            </div>
            <p className="mt-1 text-xs text-stone-400">
              Face escalating Asura waves, choose a boon after every clear, and battle a
              boss every third wave as the realm shifts.
            </p>
            <div className="mt-3 grid grid-cols-2 sm:grid-cols-5 gap-1.5">
              {LEVELS.map((lvl) => {
                const unlocked = lvl.level <= save.highestUnlockedLevel || save.completedGame;
                const chosen = selectedEndlessLevel === lvl.level;
                return (
                  <button
                    key={lvl.level}
                    type="button"
                    disabled={!unlocked}
                    onMouseEnter={() => unlocked && onPreviewLevel(lvl.level)}
                    onClick={() => {
                      setSelectedEndlessLevel(lvl.level);
                      onPreviewLevel(lvl.level);
                    }}
                    className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                      chosen
                        ? 'bg-amber-500 text-stone-950 font-bold'
                        : unlocked
                        ? 'bg-white/[0.04] text-stone-200 hover:bg-white/[0.09]'
                        : 'bg-white/[0.015] text-stone-600 cursor-not-allowed'
                    }`}
                  >
                    <span className="font-display truncate">{lvl.devaName}</span>
                    {!unlocked && <Lock className="h-3 w-3 shrink-0" />}
                  </button>
                );
              })}
            </div>
            <div className="mt-3.5 flex items-center justify-between gap-3 border-t border-white/10 pt-3">
              <div className="text-xs text-stone-300 truncate">
                Selected:{' '}
                <span className="font-semibold text-amber-200">
                  {LEVELS[selectedEndlessLevel - 1].devaName}
                </span>{' '}
                · {LEVELS[selectedEndlessLevel - 1].specialName}
              </div>
              <button
                type="button"
                onClick={() => onStartEndless(selectedEndlessLevel)}
                className="flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-bold text-stone-950 hover:bg-amber-400 transition-colors whitespace-nowrap"
              >
                <span>Start Endless</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Controls Footer (unboxed metadata separated by middle dots) */}
      <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-400">
        <span>WASD Move</span>
        <span aria-hidden="true">·</span>
        <span>Mouse Look</span>
        <span aria-hidden="true">·</span>
        <span>LMB / J Light</span>
        <span aria-hidden="true">·</span>
        <span>RMB / K Heavy</span>
        <span aria-hidden="true">·</span>
        <span>Q Special</span>
        <span aria-hidden="true">·</span>
        <span>E Mount / Dismount</span>
        <span aria-hidden="true">·</span>
        <span>R Vahana Strike</span>
        <span aria-hidden="true">·</span>
        <span>F Vahana Power</span>
        <span aria-hidden="true">·</span>
        <span>Shift Sprint / Surge</span>
        <span aria-hidden="true">·</span>
        <span>Space Dodge</span>
      </div>
    </div>
  );
};

interface LevelIntroOverlayProps {
  mode: GameMode;
  wave: number;
  realmLabel: string;
  levelConfig: LevelConfig;
  adaptation: AsuraAdaptationState;
  progress: number;
  onSkip: () => void;
}

export const LevelIntroOverlay: React.FC<LevelIntroOverlayProps> = ({
  mode,
  wave,
  realmLabel,
  levelConfig,
  adaptation,
  progress,
  onSkip,
}) => {
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-start p-6 sm:p-10 pointer-events-none">
      <div className="mx-auto w-full max-w-2xl rounded-xl border border-amber-500/30 bg-[#080a10]/92 p-5 sm:p-6 shadow-2xl pointer-events-auto animate-fade-up">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-amber-300/90">
          <span>
            {mode === 'endless'
              ? `Endless Mode · Wave ${wave} · ${realmLabel}`
              : `Level ${levelConfig.level} of 10 · ${levelConfig.rankLabel} · ${realmLabel}`}
          </span>
          {mode === 'campaign' && <span>{levelConfig.difficultyBand}</span>}
        </div>

        <h2 className="font-display mt-1.5 text-2xl sm:text-4xl font-extrabold text-stone-50">
          {levelConfig.devaName}
        </h2>
        <p className="text-sm font-medium text-amber-200/90">{levelConfig.devaTitle}</p>

        {/* Loadout & Special (hairline divider, no nested boxes) */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 border-t border-white/10 pt-3 text-xs text-stone-300">
          <div>
            <span className="text-stone-400">Weapon:</span>{' '}
            <span className="font-semibold text-stone-100">{levelConfig.weaponName}</span>
          </div>
          <div>
            <span className="text-stone-400">Vahana:</span>{' '}
            <span className="font-semibold text-stone-100">{levelConfig.vahanaName}</span>
          </div>
          <div className="sm:col-span-2 leading-relaxed">
            <span className="text-amber-300 font-semibold">
              Special (Q) — {levelConfig.specialName}:
            </span>{' '}
            {levelConfig.specialDesc}
          </div>
          <div className="sm:col-span-2 leading-relaxed">
            <span className="text-emerald-300 font-semibold">
              Vahana Strike (R) — {VAHANA_POWERS[levelConfig.vahanaType].strikeName}:
            </span>{' '}
            {VAHANA_POWERS[levelConfig.vahanaType].strikeDesc}
          </div>
          <div className="sm:col-span-2 leading-relaxed">
            <span className="text-sky-300 font-semibold">
              Vahana Power (F) — {VAHANA_POWERS[levelConfig.vahanaType].name}:
            </span>{' '}
            {VAHANA_POWERS[levelConfig.vahanaType].desc}
          </div>
        </div>

        {/* Asura Adaptation Briefing */}
        <div className="mt-3.5 border-t border-white/10 pt-3 text-xs">
          <div className="font-semibold text-rose-200">
            {mode === 'endless'
              ? 'Swarga Gauntlet'
              : `Asura Adaptation · ${adaptation.counterTraitTitle}`}
          </div>
          <p className="mt-1 text-stone-300 leading-relaxed">
            {mode === 'endless'
              ? 'Survive as many waves as possible. Every cleared wave restores 30% health and grants a boon; every third wave introduces a boss and shifts the realm.'
              : adaptation.counterTraitDesc}
          </p>
          {mode === 'campaign' && (
            <p className="mt-1 text-stone-400">{levelConfig.asuraLoreNote}</p>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between gap-4">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-stone-800">
            <div
              className="h-full bg-amber-400 transition-[width] duration-75"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
          <button
            type="button"
            onClick={onSkip}
            className="min-h-[36px] rounded-lg border border-amber-400/45 bg-amber-500/20 px-4 py-1.5 text-xs font-semibold text-amber-100 hover:bg-amber-500/35 transition-colors whitespace-nowrap"
          >
            Start Battle (Space)
          </button>
        </div>
      </div>
    </div>
  );
};

interface EvolutionModalProps {
  mode: GameMode;
  completedLevel: number;
  trialSummary: TrialSummary | null;
  endlessSummary: EndlessWaveSummary | null;
  boons: Boon[];
  onSelectBoon: (boon: Boon) => void;
}

export const EvolutionModal: React.FC<EvolutionModalProps> = ({
  mode,
  completedLevel,
  trialSummary,
  endlessSummary,
  boons,
  onSelectBoon,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#06070b]/90 p-4 overflow-y-auto">
      <div className="w-full max-w-4xl rounded-2xl border border-amber-500/30 bg-[#0d1018] p-6 sm:p-8 shadow-2xl animate-fade-up">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-amber-300">
              {mode === 'endless' && endlessSummary
                ? `Wave ${endlessSummary.waveCleared} Cleared · Score ${endlessSummary.score.toLocaleString()}`
                : `Trial ${completedLevel} Complete · Pantheon Evolution`}
            </div>
            <h2 className="font-display mt-1 text-2xl sm:text-4xl font-bold text-stone-50">
              Choose a Boon
            </h2>
            <p className="mt-1.5 text-sm text-stone-300">
              {mode === 'endless' && endlessSummary
                ? `30% health will be restored before Wave ${endlessSummary.nextWave}.${
                    endlessSummary.realmShiftedTo
                      ? ` The battlefield shifts to ${endlessSummary.realmShiftedTo}.`
                      : ''
                  }`
                : `Select one blessing to carry forward into Level ${completedLevel + 1}.`}
            </p>
          </div>

          {mode === 'campaign' && trialSummary && (
            <div className="flex items-center gap-4 text-right">
              <div>
                <div className="text-xs text-stone-400">
                  Trial Grade
                  {trialSummary.isNewBest && (
                    <span className="ml-1.5 font-semibold text-amber-300">New Best</span>
                  )}
                </div>
                <div className="mt-0.5 flex items-center justify-end gap-x-2 text-xs text-stone-300 font-mono-num">
                  <span>{formatTime(trialSummary.clearTimeSec)}</span>
                  <span className="text-stone-600">·</span>
                  <span>{trialSummary.hpRemainingPct}% HP</span>
                  <span className="text-stone-600">·</span>
                  <span>
                    {Math.round((1 - trialSummary.adaptedHitsPct) * 100)}% unadapted
                  </span>
                </div>
              </div>
              <div
                className={`font-display text-5xl font-extrabold leading-none ${gradeColorClass(
                  trialSummary.grade
                )}`}
              >
                {trialSummary.grade}
              </div>
            </div>
          )}
        </div>

        {/* 3 Boon Options (single elevation, hairline dividers, no double-nested borders) */}
        <div className="mt-6 grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-white/10 border-t border-b border-white/10">
          {boons.map((boon) => {
            const Icon =
              boon.category === 'weapon'
                ? Swords
                : boon.category === 'vahana'
                ? Sparkles
                : Shield;
            const catLabel =
              boon.category === 'weapon'
                ? 'Weapon Upgrade'
                : boon.category === 'vahana'
                ? 'Vahana Upgrade'
                : 'Defensive Blessing';
            return (
              <button
                key={boon.id}
                type="button"
                onClick={() => onSelectBoon(boon)}
                className="flex flex-col justify-between p-5 text-left transition-colors hover:bg-amber-500/[0.08] focus:bg-amber-500/[0.08]"
              >
                <div>
                  <div className="flex items-center justify-between text-xs text-stone-400">
                    <span>{catLabel}</span>
                    <Icon className="h-4 w-4" style={{ color: boon.accentColor }} />
                  </div>
                  <h3 className="font-display mt-2 text-lg font-bold text-stone-50">
                    {boon.name}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-stone-300">
                    {boon.summary}
                  </p>
                  <p className="mt-3 text-[11px] text-amber-300/90">
                    Visual: {boon.visualEffectDesc}
                  </p>
                </div>

                <div className="mt-5 inline-flex items-center gap-1 text-xs font-bold text-amber-300">
                  <span>Select Boon</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

interface PauseModalProps {
  mode: GameMode;
  wave: number;
  score: number;
  levelConfig: LevelConfig;
  muted: boolean;
  onResume: () => void;
  onRestart: () => void;
  onOpenCodex: () => void;
  onToggleMute: () => void;
  onReturnMenu: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  mode,
  wave,
  score,
  levelConfig,
  muted,
  onResume,
  onRestart,
  onOpenCodex,
  onToggleMute,
  onReturnMenu,
}) => (
  <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#06070b]/88 p-4">
    <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#0d1018] p-6 shadow-2xl">
      <div className="text-xs text-stone-400">
        {mode === 'endless'
          ? `Endless Wave ${wave} · ${levelConfig.devaName} · Score ${score.toLocaleString()}`
          : `Level ${levelConfig.level} · ${levelConfig.devaName}`}
      </div>
      <h2 className="font-display mt-1 text-2xl font-bold text-stone-50">Paused</h2>

      <div className="mt-5 flex flex-col gap-2.5">
        <button
          type="button"
          onClick={onResume}
          className="min-h-[42px] w-full rounded-lg bg-amber-500 py-2.5 text-sm font-bold text-stone-950 hover:bg-amber-400 transition-colors"
        >
          Resume
        </button>
        <button
          type="button"
          onClick={onRestart}
          className="min-h-[42px] w-full rounded-lg border border-white/15 bg-stone-900 py-2.5 text-sm font-medium text-stone-200 hover:border-amber-400/50 transition-colors"
        >
          {mode === 'endless' ? 'Restart Endless Run' : 'Restart Level'}
        </button>
        <button
          type="button"
          onClick={onOpenCodex}
          className="min-h-[42px] w-full rounded-lg border border-white/15 bg-stone-900 py-2.5 text-sm font-medium text-stone-200 hover:border-amber-400/50 transition-colors"
        >
          Open Codex
        </button>
        <button
          type="button"
          onClick={onToggleMute}
          className="min-h-[42px] w-full rounded-lg border border-white/15 bg-stone-900 py-2.5 text-sm font-medium text-stone-200 hover:border-amber-400/50 transition-colors"
        >
          {muted ? 'Unmute Audio' : 'Mute Audio'}
        </button>
        <button
          type="button"
          onClick={onReturnMenu}
          className="min-h-[42px] w-full rounded-lg border border-white/10 bg-stone-950 py-2.5 text-sm font-medium text-stone-400 hover:text-stone-100 transition-colors"
        >
          Main Menu
        </button>
      </div>
    </div>
  </div>
);

interface GameOverModalProps {
  mode: GameMode;
  levelConfig: LevelConfig;
  endlessResult: EndlessRunResult | null;
  onRetry: () => void;
  onReturnMenu: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  mode,
  levelConfig,
  endlessResult,
  onRetry,
  onReturnMenu,
}) => (
  <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#090507]/90 p-4">
    <div className="w-full max-w-md rounded-2xl border border-rose-500/35 bg-[#120b0f] p-6 text-center shadow-2xl animate-fade-up">
      <div className="text-xs font-medium text-rose-300">
        {mode === 'endless' && endlessResult
          ? `Swarga Gauntlet · Wave ${endlessResult.waveReached}`
          : `Fallen in Trial ${levelConfig.level}`}
      </div>
      <h2 className="font-display mt-1 text-3xl font-bold text-stone-50">
        {mode === 'endless' ? 'Run Complete' : 'The Asura Host Prevailed'}
      </h2>

      {mode === 'endless' && endlessResult ? (
        <div className="mt-5 grid grid-cols-3 gap-2 border-t border-b border-white/10 py-4 text-center">
          <div>
            <div className="text-[11px] text-stone-400">Wave</div>
            <div className="font-mono-num mt-0.5 text-lg font-bold text-amber-200">
              {endlessResult.waveReached}
            </div>
            {endlessResult.isNewBestWave && (
              <div className="text-[10px] font-semibold text-amber-300">New Best</div>
            )}
          </div>
          <div>
            <div className="text-[11px] text-stone-400">Score</div>
            <div className="font-mono-num mt-0.5 text-lg font-bold text-stone-100">
              {endlessResult.score.toLocaleString()}
            </div>
            {endlessResult.isNewBestScore && (
              <div className="text-[10px] font-semibold text-amber-300">New Best</div>
            )}
          </div>
          <div>
            <div className="text-[11px] text-stone-400">Slain</div>
            <div className="font-mono-num mt-0.5 text-lg font-bold text-emerald-300">
              {endlessResult.totalSlain}
            </div>
          </div>
        </div>
      ) : (
        <p className="mt-2 text-sm text-stone-300">
          {levelConfig.devaName} was overwhelmed. Watch the ground danger zones, break
          shields with Heavy strikes or your mount, and trigger your vahana power (F)
          alongside your Special (Q).
        </p>
      )}

      <div className="mt-6 flex flex-col gap-2.5">
        <button
          type="button"
          onClick={onRetry}
          className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-amber-500 py-2.5 text-sm font-bold text-stone-950 hover:bg-amber-400 transition-colors"
        >
          <RotateCcw className="h-4 w-4" />
          <span>{mode === 'endless' ? 'Play Again' : `Retry Level ${levelConfig.level}`}</span>
        </button>
        <button
          type="button"
          onClick={onReturnMenu}
          className="min-h-[42px] w-full rounded-lg border border-white/15 bg-stone-900 py-2.5 text-sm font-medium text-stone-300 hover:text-white transition-colors"
        >
          Main Menu
        </button>
      </div>
    </div>
  </div>
);

interface VictoryModalProps {
  save: SaveProgress;
  finalSummary: TrialSummary | null;
  onPlayAgain: () => void;
  onReturnMenu: () => void;
}

export const VictoryModal: React.FC<VictoryModalProps> = ({
  save,
  finalSummary,
  onPlayAgain,
  onReturnMenu,
}) => (
  <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#060810]/92 p-4 overflow-y-auto">
    <div className="w-full max-w-2xl rounded-2xl border border-amber-400/40 bg-[#0c101b] p-7 sm:p-9 shadow-2xl animate-fade-up">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-amber-300">
            Campaign Complete · Vritra Slain
          </div>
          <h2 className="font-display mt-1 text-3xl sm:text-5xl font-extrabold text-stone-50">
            Indra, Sovereign of Swarga
          </h2>
        </div>
        {finalSummary && (
          <div className="text-right shrink-0">
            <div className="text-[11px] text-stone-400">Trial 10</div>
            <div
              className={`font-display text-5xl font-extrabold leading-none ${gradeColorClass(
                finalSummary.grade
              )}`}
            >
              {finalSummary.grade}
            </div>
          </div>
        )}
      </div>

      <p className="mt-4 text-sm sm:text-base leading-relaxed text-stone-200">
        With the diamond Vajra forged from sage Dadhichi’s bones, Indra shatters Vritra’s
        tempest coils. The imprisoned rivers surge back across heaven and earth, Airavata
        trumpets in triumph, and cosmic order is restored.
      </p>

      <div className="mt-6 grid grid-cols-3 gap-3 border-t border-b border-white/10 py-4 text-center">
        <div>
          <div className="text-xs text-stone-400">Difficulty</div>
          <div className="mt-0.5 text-sm font-bold capitalize text-amber-200">
            {save.difficulty}
          </div>
        </div>
        <div>
          <div className="text-xs text-stone-400">Asuras Slain</div>
          <div className="font-mono-num mt-0.5 text-sm font-bold text-stone-100">
            {save.totalSlain}
          </div>
        </div>
        <div>
          <div className="text-xs text-stone-400">Boons Wielded</div>
          <div className="font-mono-num mt-0.5 text-sm font-bold text-emerald-300">
            {save.boonIds.length}
          </div>
        </div>
      </div>

      {/* Compact 10-trial grade strip */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
        {LEVELS.map((lvl) => {
          const rec = save.levelRecords[lvl.level];
          return (
            <div key={lvl.level} className="flex flex-col items-center min-w-[36px]">
              <span className="font-mono-num text-[10px] text-stone-500">
                L{lvl.level}
              </span>
              <span
                className={`font-display text-sm font-bold ${
                  rec ? gradeColorClass(rec.bestGrade) : 'text-stone-700'
                }`}
              >
                {rec ? rec.bestGrade : '—'}
              </span>
            </div>
          );
        })}
      </div>

      <div className="mt-7 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={onPlayAgain}
          className="min-h-[42px] rounded-lg bg-amber-500 px-6 py-2.5 text-sm font-bold text-stone-950 hover:bg-amber-400 transition-colors"
        >
          Start New Campaign
        </button>
        <button
          type="button"
          onClick={onReturnMenu}
          className="min-h-[42px] rounded-lg border border-white/15 bg-stone-900 px-5 py-2.5 text-sm font-medium text-stone-200 hover:border-amber-400/50 transition-colors"
        >
          Main Menu
        </button>
      </div>
    </div>
  </div>
);
