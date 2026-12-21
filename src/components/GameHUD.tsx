import React, { useEffect, useRef, useState } from 'react';
import { Pause, Smartphone, Volume2, VolumeX } from 'lucide-react';
import type { PlayerAction, TouchControlState } from '../game/GameEngine';
import { VAHANA_POWERS } from '../game/systems/VahanaPowers';
import type { HudSnapshot, LevelConfig } from '../types/game';

interface GameHUDProps {
  hud: HudSnapshot;
  levelConfig: LevelConfig;
  muted: boolean;
  touchEnabled: boolean;
  onToggleTouch: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onAction: (action: PlayerAction) => void;
  touchRef: React.MutableRefObject<TouchControlState | null>;
}

function formatElement(el: string): string {
  return el.charAt(0).toUpperCase() + el.slice(1);
}

function shortSpecialLabel(name: string): string {
  const words = name.split(' ');
  return words.length >= 2 ? words.slice(0, 2).join(' ') : name;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  levelConfig,
  muted,
  touchEnabled,
  onToggleTouch,
  onToggleMute,
  onPause,
  onAction,
  touchRef,
}) => {
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const stickOrigin = useRef<{ x: number; y: number } | null>(null);
  const [stickOffset, setStickOffset] = useState({ x: 0, y: 0 });
  const lookTouchRef = useRef<{ x: number; y: number } | null>(null);

  // Toggle bottom action dock with H key
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyH') {
        setDockCollapsed((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const wardPct = Math.max(0, Math.min(100, (hud.wardHp / Math.max(1, hud.maxHp)) * 100));
  const enPct = Math.max(0, Math.min(100, (hud.energy / Math.max(1, hud.maxEnergy)) * 100));
  const mountPct = Math.max(
    0,
    Math.min(100, (hud.mountFuel / Math.max(0.1, hud.mountMaxFuel)) * 100)
  );

  const visibleBoons = hud.activeBoons.slice(0, 3);
  const extraBoons = Math.max(0, hud.activeBoons.length - visibleBoons.length);
  const vahanaPower = VAHANA_POWERS[levelConfig.vahanaType];

  const handleStickStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    stickOrigin.current = { x: t.clientX, y: t.clientY };
    setStickOffset({ x: 0, y: 0 });
  };

  const handleStickMove = (e: React.TouchEvent) => {
    if (!stickOrigin.current || !touchRef.current) return;
    const t = e.touches[0];
    const maxR = 42;
    const dx = t.clientX - stickOrigin.current.x;
    const dy = t.clientY - stickOrigin.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxR, dist);
    const ang = Math.atan2(dy, dx);
    const ox = Math.cos(ang) * clamped;
    const oy = Math.sin(ang) * clamped;
    setStickOffset({ x: ox, y: oy });
    touchRef.current.moveX = ox / maxR;
    touchRef.current.moveY = oy / maxR;
  };

  const handleStickEnd = () => {
    stickOrigin.current = null;
    setStickOffset({ x: 0, y: 0 });
    if (touchRef.current) {
      touchRef.current.moveX = 0;
      touchRef.current.moveY = 0;
    }
  };

  const handleLookTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    lookTouchRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleLookTouchMove = (e: React.TouchEvent) => {
    if (!lookTouchRef.current || !touchRef.current) return;
    const t = e.touches[0];
    touchRef.current.lookDeltaX += t.clientX - lookTouchRef.current.x;
    touchRef.current.lookDeltaY += t.clientY - lookTouchRef.current.y;
    lookTouchRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleLookTouchEnd = () => {
    lookTouchRef.current = null;
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4 sm:p-5">
      {/* Subtle crimson edge damage vignette */}
      {hud.damageFlash > 0 && (
        <div
          key={hud.damageFlash}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 shadow-[inset_0_0_96px_rgba(225,29,72,0.58)] animate-damage-flash"
        />
      )}

      {/* WebGL Context Lost Recovery Notice */}
      {hud.contextLost && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#08090d]/95 p-6 text-center">
          <div className="max-w-sm rounded-xl border border-amber-500/30 bg-[#0e111a] p-6">
            <h2 className="font-display text-xl font-bold text-stone-100">
              Restoring Display
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-stone-300">
              The graphics view was briefly interrupted and is recovering automatically.
              Reload the page if the battlefield does not return shortly.
            </p>
          </div>
        </div>
      )}

      {/* Top Bar: Deva Vitals (Left), Boss/Wave Counter (Center), Utility Buttons (Right) */}
      <div className="relative z-10 flex items-start justify-between gap-4">
        {/* Top-Left: Deva Status */}
        <div className="pointer-events-auto w-64 sm:w-76 rounded-xl border border-amber-500/25 bg-[#0a0c12]/90 px-4 py-3 shadow-lg">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-base font-bold tracking-wide text-amber-200 truncate">
              {hud.devaName}
            </h2>
            <span className="font-mono-num text-xs text-stone-400 shrink-0">
              {hud.mode === 'endless' ? `Wave ${hud.wave}` : `Level ${hud.level} / 10`}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-stone-400 truncate">
            {hud.realmLabel} · {hud.weaponName}
          </p>

          {/* Health & Ward Bar */}
          <div className="mt-2.5">
            <div className="flex justify-between text-[11px] text-stone-300 mb-1">
              <span>
                Health
                {hud.wardHp > 0 && (
                  <span className="font-mono-num ml-1.5 text-amber-300">
                    +{hud.wardHp} Ward
                  </span>
                )}
              </span>
              <span className="font-mono-num">
                {hud.hp} / {hud.maxHp}
              </span>
            </div>
            <div className="relative h-2 w-full overflow-hidden rounded-full bg-stone-800">
              <div
                className="h-full bg-emerald-500 transition-[width] duration-150"
                style={{ width: `${hpPct}%` }}
              />
              {hud.wardHp > 0 && (
                <div
                  className="absolute inset-y-0 left-0 bg-amber-300/65 transition-[width] duration-150"
                  style={{ width: `${wardPct}%` }}
                />
              )}
            </div>
          </div>

          {/* Divine Energy Bar */}
          <div className="mt-2">
            <div className="flex justify-between text-[11px] text-stone-300 mb-1">
              <span>Divine Energy</span>
              <span className="font-mono-num">
                {hud.energy} / {hud.maxEnergy}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-stone-800">
              <div
                className="h-full bg-amber-400 transition-[width] duration-150"
                style={{ width: `${enPct}%` }}
              />
            </div>
          </div>

          {/* Quiet Adaptation & Active Boon Summary (unboxed text, hairline divider) */}
          {(hud.adaptationTitle || visibleBoons.length > 0) && (
            <div className="mt-2.5 border-t border-white/10 pt-2 space-y-1 text-[11px] leading-snug">
              {hud.adaptationTitle && (
                <p className="text-rose-300/90 truncate" title={hud.adaptationTitle}>
                  Foe adaptation: {hud.adaptationTitle.split(' (')[0]}
                </p>
              )}
              {visibleBoons.length > 0 && (
                <p className="text-stone-400 truncate">
                  {visibleBoons.map((b, i) => (
                    <React.Fragment key={b.id}>
                      {i > 0 && <span className="mx-1 text-stone-600">·</span>}
                      <span style={{ color: b.accentColor }}>{b.name}</span>
                    </React.Fragment>
                  ))}
                  {extraBoons > 0 && (
                    <span className="ml-1 text-stone-500">+{extraBoons} more</span>
                  )}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Top-Center: Boss Bar or Asura Counter */}
        <div className="flex flex-col items-center">
          {hud.boss ? (
            <div className="w-72 sm:w-96 rounded-xl border border-rose-500/35 bg-[#0e0a0e]/92 px-4 py-2.5 shadow-lg">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-display text-sm font-bold text-rose-200 truncate">
                  {hud.boss.name}
                </span>
                <span className="font-mono-num text-xs text-rose-300 shrink-0">
                  Phase {hud.boss.phase}/{hud.boss.maxPhases}
                </span>
              </div>
              <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-stone-900 border border-rose-500/25">
                <div
                  className="h-full bg-rose-500 transition-[width] duration-150"
                  style={{
                    width: `${Math.max(
                      0,
                      Math.min(100, (hud.boss.hp / Math.max(1, hud.boss.maxHp)) * 100)
                    )}%`,
                  }}
                />
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[11px] text-stone-400">
                <span>Weak: {formatElement(hud.boss.weakness)}</span>
                <span className="font-mono-num">
                  {hud.boss.hp} / {hud.boss.maxHp}
                </span>
                <span>Resists: {formatElement(hud.boss.resistance)}</span>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-white/10 bg-[#0a0c12]/88 px-4 py-2 text-center shadow">
              <div className="text-xs text-stone-300 whitespace-nowrap">
                {hud.mode === 'endless' && (
                  <>
                    <span className="font-mono-num font-semibold text-stone-100">
                      Score {hud.score.toLocaleString()}
                    </span>
                    <span className="mx-2 text-stone-600" aria-hidden="true">
                      ·
                    </span>
                  </>
                )}
                <span className="text-stone-400">Asuras Remaining</span>{' '}
                <span className="font-mono-num font-semibold text-amber-300">
                  {hud.enemiesRemaining} / {hud.totalEnemies}
                </span>
              </div>
            </div>
          )}

          {/* Recent Combat Callouts */}
          <div className="mt-3 flex flex-col items-center gap-1">
            {hud.callouts.slice(-3).map((c) => (
              <div
                key={c.id}
                className={`text-xs font-semibold tracking-wide px-2.5 py-0.5 rounded bg-[#0a0c12]/85 ${
                  c.tone === 'weakness'
                    ? 'text-amber-300'
                    : c.tone === 'heal'
                    ? 'text-emerald-300'
                    : c.tone === 'boss'
                    ? 'text-rose-300'
                    : c.tone === 'resisted'
                    ? 'text-stone-400'
                    : 'text-stone-100'
                }`}
              >
                {c.text}
              </div>
            ))}
          </div>
        </div>

        {/* Top-Right: Utility Actions (>= 40px touch targets) */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleTouch}
            aria-label="Toggle Touch Controls"
            title="Toggle Touch Controls"
            className={`flex h-10 w-10 items-center justify-center rounded-lg border transition-colors ${
              touchEnabled
                ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                : 'border-white/15 bg-[#0a0c12]/90 text-stone-300 hover:text-white'
            }`}
          >
            <Smartphone className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
            title={muted ? 'Unmute Audio' : 'Mute Audio'}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-[#0a0c12]/90 text-stone-300 hover:text-white transition-colors"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onPause}
            aria-label="Pause Game"
            title="Pause (Esc)"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-[#0a0c12]/90 text-stone-300 hover:text-white transition-colors"
          >
            <Pause className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Touch Look Surface */}
      {touchEnabled && (
        <div
          className="pointer-events-auto fixed right-0 top-20 bottom-44 w-1/2 z-0"
          onTouchStart={handleLookTouchStart}
          onTouchMove={handleLookTouchMove}
          onTouchEnd={handleLookTouchEnd}
        />
      )}

      {/* Bottom Area: Mount Fuel Bar + Touch Controls + Collapsible Action Dock */}
      <div className="relative z-10 flex flex-col items-center gap-2">
        {touchEnabled && (
          <div className="pointer-events-auto flex w-full items-end justify-between px-2 pb-2">
            {/* Virtual Joystick */}
            <div
              onTouchStart={handleStickStart}
              onTouchMove={handleStickMove}
              onTouchEnd={handleStickEnd}
              className="relative flex h-28 w-28 items-center justify-center rounded-full border border-white/20 bg-[#0a0c12]/80"
            >
              <div
                className="h-11 w-11 rounded-full border border-amber-300/60 bg-amber-400/35"
                style={{
                  transform: `translate(${stickOffset.x}px, ${stickOffset.y}px)`,
                }}
              />
            </div>

            {/* Mobile Action Cluster */}
            <div className="flex flex-col items-start gap-2">
              <button
                type="button"
                onTouchStart={(e) => {
                  e.preventDefault();
                  onAction('vahana_strike');
                }}
                className="h-11 w-16 rounded-lg border border-emerald-400/40 bg-[#0a0c12]/90 text-xs font-semibold text-emerald-200"
              >
                {hud.cooldowns.vahanaStrike > 0.05
                  ? `${hud.cooldowns.vahanaStrike.toFixed(1)}s`
                  : 'Strike'}
              </button>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onTouchStart={(e) => {
                    e.preventDefault();
                    onAction('vahana_power');
                  }}
                  className="h-12 w-16 rounded-lg border border-emerald-400/40 bg-[#0a0c12]/90 text-xs font-semibold text-emerald-200"
                >
                  {hud.cooldowns.vahanaPower > 0.05
                    ? `${hud.cooldowns.vahanaPower.toFixed(0)}s`
                    : 'Vahana'}
                </button>
              <button
                type="button"
                onTouchStart={(e) => {
                  e.preventDefault();
                  onAction('special');
                }}
                className="h-12 w-16 rounded-lg border border-amber-400/40 bg-[#0a0c12]/90 text-xs font-semibold text-amber-200"
              >
                Special
              </button>
              <button
                type="button"
                onTouchStart={(e) => {
                  e.preventDefault();
                  onAction('chariot');
                }}
                className="h-12 w-16 rounded-lg border border-sky-400/40 bg-[#0a0c12]/90 text-xs font-semibold text-sky-200"
              >
                {hud.mounted ? 'Dismount' : 'Mount'}
              </button>
              <button
                type="button"
                onTouchStart={(e) => {
                  e.preventDefault();
                  onAction('dodge');
                }}
                className="h-14 w-16 rounded-lg border border-white/20 bg-[#0a0c12]/90 text-xs font-semibold text-stone-200"
              >
                {hud.mounted ? 'Surge' : 'Dodge'}
              </button>
              <button
                type="button"
                onTouchStart={(e) => {
                  e.preventDefault();
                  onAction('light');
                }}
                className="h-14 w-16 rounded-lg border border-amber-400/50 bg-amber-500/25 text-xs font-bold text-amber-100"
              >
                Light
              </button>
              <button
                type="button"
                onTouchStart={(e) => {
                  e.preventDefault();
                  onAction('heavy');
                }}
                className="h-14 w-16 rounded-lg border border-rose-400/50 bg-rose-500/25 text-xs font-bold text-rose-100"
              >
                Heavy
              </button>
              </div>
            </div>
          </div>
        )}

        {/* Slim Mount Fuel Bar (tucked directly above the bottom dock when mounted) */}
        {hud.mounted && (
          <div className="w-72 sm:w-80 rounded-lg border border-amber-400/35 bg-[#0a0c12]/92 px-3.5 py-2 shadow-lg">
            <div className="flex items-center justify-between text-[11px] text-amber-200 mb-1">
              <span className="font-medium truncate">{levelConfig.vahanaName}</span>
              <span className="text-stone-400 whitespace-nowrap ml-2">
                {hud.mountSurging ? 'Surging' : 'Shift Surge · E Dismount'}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-stone-800">
              <div
                className={`h-full transition-[width] duration-75 ${
                  hud.mountSurging ? 'bg-sky-400' : 'bg-amber-400'
                }`}
                style={{ width: `${mountPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Collapsible Bottom Action Dock */}
        <div className="pointer-events-auto flex flex-col items-center">
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            className="mb-1 rounded-t-lg border border-b-0 border-white/15 bg-[#0a0c12]/90 px-3 py-1 text-[11px] text-stone-400 hover:text-stone-200 transition-colors"
          >
            {dockCollapsed ? 'Show Controls (H)' : 'Hide Controls (H)'}
          </button>

          {!dockCollapsed && (
            <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#0a0c12]/92 px-3 py-2 shadow-xl">
              <AbilitySlot
                hotkey="LMB / J"
                label="Light"
                cd={0}
                maxCd={1}
                accent={levelConfig.accentColor}
                onClick={() => onAction('light')}
              />
              <AbilitySlot
                hotkey="RMB / K"
                label="Heavy"
                cd={hud.cooldowns.heavy}
                maxCd={hud.cooldowns.heavyMax}
                accent={levelConfig.accentColor}
                onClick={() => onAction('heavy')}
              />
              <AbilitySlot
                hotkey="Q · 35 EN"
                label={shortSpecialLabel(levelConfig.specialName)}
                cd={hud.cooldowns.special}
                maxCd={hud.cooldowns.specialMax}
                accent={levelConfig.accentColor}
                disabled={hud.energy < 35 && hud.cooldowns.special <= 0.05}
                onClick={() => onAction('special')}
              />
              <AbilitySlot
                hotkey={hud.mounted ? 'E' : 'E · 25 EN'}
                label={hud.mounted ? 'Dismount' : 'Mount'}
                cd={hud.mounted ? 0 : hud.cooldowns.chariot}
                maxCd={hud.cooldowns.chariotMax}
                accent={hud.mounted ? '#38bdf8' : levelConfig.accentColor}
                active={hud.mounted}
                disabled={!hud.mounted && hud.energy < 25 && hud.cooldowns.chariot <= 0.05}
                onClick={() => onAction('chariot')}
              />
              <AbilitySlot
                hotkey="R"
                label={vahanaPower.strikeShortName}
                cd={hud.cooldowns.vahanaStrike}
                maxCd={hud.cooldowns.vahanaStrikeMax}
                accent={vahanaPower.accentColor}
                active={
                  hud.vahanaActionActive &&
                  hud.cooldowns.vahanaStrike > 0.05 &&
                  hud.cooldowns.vahanaStrikeMax - hud.cooldowns.vahanaStrike < 0.55
                }
                title={`${vahanaPower.strikeName}: ${vahanaPower.strikeDesc}`}
                onClick={() => onAction('vahana_strike')}
              />
              <AbilitySlot
                hotkey="F"
                label={vahanaPower.shortName}
                cd={hud.cooldowns.vahanaPower}
                maxCd={hud.cooldowns.vahanaPowerMax}
                accent={vahanaPower.accentColor}
                active={
                  hud.vahanaActionActive &&
                  hud.cooldowns.vahanaPower > 0.05 &&
                  hud.cooldowns.vahanaPowerMax - hud.cooldowns.vahanaPower < 0.65
                }
                title={`${vahanaPower.name}: ${vahanaPower.desc}`}
                onClick={() => onAction('vahana_power')}
              />
              <AbilitySlot
                hotkey="Space"
                label={hud.mounted ? 'Surge' : 'Dodge'}
                cd={hud.cooldowns.dodge}
                maxCd={hud.cooldowns.dodgeMax}
                accent="#cbd5e1"
                onClick={() => onAction('dodge')}
              />
              <div className="hidden xl:block pl-2 border-l border-white/10 text-[11px] text-stone-400 whitespace-nowrap">
                WASD Move · Shift {hud.mounted ? 'Surge' : 'Sprint'} · Mouse Look
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface AbilitySlotProps {
  hotkey: string;
  label: string;
  cd: number;
  maxCd: number;
  accent: string;
  disabled?: boolean;
  active?: boolean;
  title?: string;
  onClick: () => void;
}

const AbilitySlot: React.FC<AbilitySlotProps> = ({
  hotkey,
  label,
  cd,
  maxCd,
  accent,
  disabled = false,
  active = false,
  title,
  onClick,
}) => {
  const ready = cd <= 0.05;
  const pct = maxCd > 0 ? Math.min(100, (cd / maxCd) * 100) : 0;

  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={`relative flex min-h-[44px] min-w-[78px] flex-col items-center justify-center overflow-hidden rounded-lg border px-3 py-1.5 text-center transition-colors ${
        active
          ? 'border-sky-400/70 bg-sky-500/15'
          : disabled
          ? 'border-white/10 bg-stone-950/75 opacity-55'
          : 'border-white/15 bg-stone-900/90 hover:border-amber-400/50'
      }`}
    >
      {!ready && (
        <div
          className="absolute inset-x-0 bottom-0 bg-black/72"
          style={{ height: `${pct}%` }}
        />
      )}
      <span className="relative z-10 text-[10px] font-medium text-stone-400 whitespace-nowrap">
        {hotkey}
      </span>
      <span
        className="relative z-10 text-xs font-semibold whitespace-nowrap font-mono-num"
        style={{ color: ready && !disabled ? accent : '#a8a29e' }}
      >
        {ready ? label : `${cd.toFixed(1)}s`}
      </span>
    </button>
  );
};
