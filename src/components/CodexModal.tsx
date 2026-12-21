import React, { useEffect, useState } from 'react';
import { BookOpen, Eye, Lock, X } from 'lucide-react';
import { BOONS } from '../game/data/boons';
import { ASURA_CODEX, REALM_LABELS } from '../game/data/codex';
import { LEVELS } from '../game/data/levels';
import { VAHANA_POWERS } from '../game/systems/VahanaPowers';
import type { SaveProgress, VahanaType } from '../types/game';

type CodexTab = 'devas' | 'asuras' | 'vahanas' | 'boons';

const VAHANA_HANDLING_LABEL: Record<VahanaType, string> = {
  deer_chariot: 'Balanced chariot · Agile turn',
  golden_tri_chariot: 'Balanced tri-chariot · Wide sweep',
  wind_deer: 'Light mount · Fastest steering',
  ram: 'Compact mount · High knockback',
  makara: 'Heavy-medium mount · Broad trample',
  buffalo: 'Heavy mount · Crushing impact',
  vimana: 'Hovering chariot · Crisp handling',
  seven_horse_chariot: 'Grand chariot · Wide trample lane',
  peacock: 'Light mount · Rapid cornering',
  airavata_and_chariot: 'Colossal mount · Widest trample',
};

function formatElement(el: string): string {
  return el.charAt(0).toUpperCase() + el.slice(1);
}

interface CodexModalProps {
  save: SaveProgress;
  canPreviewDeva: boolean;
  onPreviewDeva: (level: number) => void;
  onClose: () => void;
}

export const CodexModal: React.FC<CodexModalProps> = ({
  save,
  canPreviewDeva,
  onPreviewDeva,
  onClose,
}) => {
  const [tab, setTab] = useState<CodexTab>('devas');
  const [previewedLevel, setPreviewedLevel] = useState<number | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const unlockedDevas = new Set(save.codex.unlockedDevaIds);
  const unlockedVahanas = new Set(save.codex.unlockedVahanaIds);
  const seenAsuras = new Set(save.codex.seenAsuraNames);
  const discoveredBoons = new Set([...save.codex.discoveredBoonIds, ...save.boonIds]);
  const activeBoons = new Set(save.boonIds);

  const tabs: Array<{ id: CodexTab; label: string; count: string }> = [
    { id: 'devas', label: 'Devas', count: `${unlockedDevas.size}/${LEVELS.length}` },
    { id: 'asuras', label: 'Asuras', count: `${seenAsuras.size}/${ASURA_CODEX.length}` },
    { id: 'vahanas', label: 'Vahanas', count: `${unlockedVahanas.size}/${LEVELS.length}` },
    { id: 'boons', label: 'Boons', count: `${discoveredBoons.size}/${BOONS.length}` },
  ];

  const handlePreview = (level: number) => {
    if (!canPreviewDeva) return;
    setPreviewedLevel(level);
    onPreviewDeva(level);
  };

  return (
    <div
      className={`fixed inset-0 z-40 flex p-4 sm:p-6 ${
        canPreviewDeva
          ? 'items-center justify-start bg-[#06070c]/72'
          : 'items-center justify-center bg-[#06070c]/88'
      }`}
    >
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col rounded-2xl border border-amber-500/30 bg-[#0c0f17] shadow-2xl animate-fade-up">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 px-6 py-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-amber-300">
              <BookOpen className="h-3.5 w-3.5" />
              <span>Pantheon Codex</span>
            </div>
            <h2 className="font-display mt-1 text-2xl sm:text-3xl font-bold text-stone-50">
              Records of Swarga
            </h2>
            <p className="mt-1 text-xs text-stone-400">
              {canPreviewDeva
                ? 'Select any unlocked Deva to inspect them in the sanctuary behind this codex.'
                : 'Mythological notes, elemental matchups, and your recorded Asura defeats.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Codex"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-stone-900 text-stone-300 hover:border-amber-400/50 hover:text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Interactive Tab Bar */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-white/10 px-6 py-3">
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-amber-500 text-stone-950'
                    : 'text-stone-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                {t.label}{' '}
                <span className={`font-mono-num ml-1 ${active ? 'text-stone-900' : 'text-stone-500'}`}>
                  {t.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Entries (hairline dividers, zero nested bordered boxes) */}
        <div className="flex-1 overflow-y-auto px-6 py-2 divide-y divide-white/10">
          {tab === 'devas' &&
            LEVELS.map((lvl) => {
              const unlocked = unlockedDevas.has(lvl.devaId);
              const record = save.levelRecords[lvl.level];
              return (
                <div key={lvl.devaId} className="py-4">
                  {unlocked ? (
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                          <h3 className="font-display text-lg font-bold text-stone-50">
                            {lvl.level}. {lvl.devaName}
                          </h3>
                          <span className="text-xs text-amber-300/90">{lvl.devaTitle}</span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-stone-400">
                          <span>{lvl.rankLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span>{REALM_LABELS[lvl.arena.themeKind]}</span>
                          <span aria-hidden="true">·</span>
                          <span style={{ color: lvl.accentColor }}>
                            {formatElement(lvl.element)}
                          </span>
                          {record && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-num text-amber-200">
                                Best Grade {record.bestGrade}
                              </span>
                            </>
                          )}
                        </div>
                        <p className="mt-2 text-xs leading-relaxed text-stone-300">
                          <span className="font-semibold text-stone-100">{lvl.weaponName}:</span>{' '}
                          {lvl.weaponDesc}
                        </p>
                        {lvl.weaponCreativeNote && (
                          <p className="mt-1 text-[11px] text-stone-400">
                            Note: {lvl.weaponCreativeNote}
                          </p>
                        )}
                        <p className="mt-1.5 text-xs leading-relaxed text-stone-300">
                          <span className="font-semibold text-amber-200">
                            Special — {lvl.specialName}:
                          </span>{' '}
                          {lvl.specialDesc}
                        </p>
                      </div>
                      {canPreviewDeva && (
                        <button
                          type="button"
                          onClick={() => handlePreview(lvl.level)}
                          className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                            previewedLevel === lvl.level
                              ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                              : 'border-white/15 text-stone-300 hover:border-amber-400/50 hover:text-white'
                          }`}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>{previewedLevel === lvl.level ? 'Viewing' : 'Preview'}</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 text-stone-500">
                      <Lock className="h-4 w-4 shrink-0" />
                      <div className="text-xs">
                        <span className="font-display font-semibold text-stone-400">
                          Trial {lvl.level} — Locked Deva
                        </span>
                        <span className="ml-2">
                          Reach Level {lvl.level} in Campaign to unlock this record.
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

          {tab === 'asuras' &&
            ASURA_CODEX.map((entry) => {
              const seen = seenAsuras.has(entry.name);
              const defeats = save.codex.asuraDefeats[entry.name] ?? 0;
              return (
                <div key={entry.name} className="py-4">
                  {seen ? (
                    <div>
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div className="flex flex-wrap items-baseline gap-x-2.5">
                          <h3 className="font-display text-base font-bold text-stone-50">
                            {entry.name}
                          </h3>
                          <span className="text-xs text-rose-300/90">{entry.roleLabel}</span>
                        </div>
                        <span className="font-mono-num text-xs text-stone-400">
                          Defeated: {defeats}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-stone-400">
                        <span>First seen Level {entry.firstLevel}</span>
                        <span aria-hidden="true">·</span>
                        <span>Weak to {formatElement(entry.weakness)}</span>
                        <span aria-hidden="true">·</span>
                        <span>Resists {formatElement(entry.resistance)}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {entry.isCanonicalPair ? 'Canonical pairing' : 'Creative adaptation'}
                        </span>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-stone-300">
                        {entry.lore}
                      </p>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 text-stone-500">
                      <Lock className="h-4 w-4 shrink-0" />
                      <div className="text-xs">
                        <span className="font-display font-semibold text-stone-400">
                          Unrecorded Asura
                        </span>
                        <span className="ml-2">
                          Encounter in Level {entry.firstLevel} or Endless Mode to record.
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

          {tab === 'vahanas' &&
            LEVELS.map((lvl) => {
              const unlocked = unlockedVahanas.has(lvl.vahanaType);
              const power = VAHANA_POWERS[lvl.vahanaType];
              return (
                <div key={lvl.vahanaType} className="py-4">
                  {unlocked ? (
                    <div>
                      <div className="flex flex-wrap items-baseline gap-x-2.5">
                        <h3 className="font-display text-base font-bold text-stone-50">
                          {lvl.vahanaName}
                        </h3>
                        <span className="text-xs text-amber-300/90">
                          Bearer: {lvl.devaName}
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-stone-400">
                        {VAHANA_HANDLING_LABEL[lvl.vahanaType]}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span className="font-mono-num">
                          {power.strikeCooldownSec}s strike · {power.cooldownSec}s power
                        </span>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-stone-300">
                        {lvl.vahanaDesc}
                      </p>
                      <p className="mt-1.5 text-xs leading-relaxed text-stone-300">
                        <span className="font-semibold" style={{ color: power.accentColor }}>
                          Vahana Strike (R) — {power.strikeName}:
                        </span>{' '}
                        {power.strikeDesc}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-stone-300">
                        <span className="font-semibold" style={{ color: power.accentColor }}>
                          Active Power (F) — {power.name}:
                        </span>{' '}
                        {power.desc}
                      </p>
                      <p className="mt-1 text-[11px] text-stone-400">
                        Battle Assist: {power.assistDesc}
                      </p>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 text-stone-500">
                      <Lock className="h-4 w-4 shrink-0" />
                      <div className="text-xs">
                        <span className="font-display font-semibold text-stone-400">
                          Locked Vahana
                        </span>
                        <span className="ml-2">
                          Reach Level {lvl.level} in Campaign to unlock this mount.
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

          {tab === 'boons' &&
            BOONS.map((boon) => {
              const discovered = discoveredBoons.has(boon.id);
              const equipped = activeBoons.has(boon.id);
              const categoryLabel =
                boon.category === 'weapon'
                  ? 'Weapon Upgrade'
                  : boon.category === 'vahana'
                  ? 'Vahana Upgrade'
                  : 'Defensive Blessing';
              return (
                <div key={boon.id} className="py-4">
                  {discovered ? (
                    <div>
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div className="flex flex-wrap items-baseline gap-x-2.5">
                          <h3 className="font-display text-base font-bold text-stone-50">
                            {boon.name}
                          </h3>
                          <span className="text-xs" style={{ color: boon.accentColor }}>
                            {categoryLabel}
                          </span>
                        </div>
                        {equipped && (
                          <span className="text-xs font-medium text-emerald-300">
                            Active in Campaign
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-stone-300">
                        {boon.summary}
                      </p>
                      <p className="mt-1 text-[11px] text-stone-400">
                        Visual: {boon.visualEffectDesc}
                      </p>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 text-stone-500">
                      <Lock className="h-4 w-4 shrink-0" />
                      <div className="text-xs">
                        <span className="font-display font-semibold text-stone-400">
                          Undiscovered {categoryLabel}
                        </span>
                        <span className="ml-2">
                          Offer this boon in Divine Evolution after clearing a trial or wave.
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
};
