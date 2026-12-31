import React from 'react';
import type { Profile, RainbowDirection, RgbConfig, RgbMode } from '../types';
import { ACCENT_SWATCHES } from '../data/presets';

interface RgbPanelProps {
  profile: Profile;
  onUpdateRgb: (patch: Partial<RgbConfig>) => void;
}

const MODES: Array<{ id: RgbMode; label: string }> = [
  { id: 'static', label: 'Static' },
  { id: 'reactive', label: 'Reactive' },
  { id: 'breathing', label: 'Breathing' },
  { id: 'rainbow', label: 'Rainbow' },
  { id: 'off', label: 'Off' },
];

const RAINBOW_DIRS: Array<{ id: RainbowDirection; label: string }> = [
  { id: 'ltr', label: 'Left → Right' },
  { id: 'rtl', label: 'Right → Left' },
  { id: 'sync', label: 'Sync (All)' },
];

export const RgbPanel: React.FC<RgbPanelProps> = ({
  profile,
  onUpdateRgb,
}) => {
  const { rgb } = profile;

  return (
    <div className="studio-card rounded-2xl p-6 space-y-6">
      <div>
        <h2 className="text-[19px] font-semibold tracking-tight">RGB Lighting</h2>
        <p className="mt-0.5 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
          UNDER-KEYCAP BACKLIGHT K1 · K2 · K3 (CMD 0x11)
        </p>
      </div>

      {/* Mode chips */}
      <div>
        <span className="mb-2 block font-mono text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
          Mode
        </span>
        <div className="flex flex-wrap gap-2">
          {MODES.map((m) => {
            const active = rgb.mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onUpdateRgb({ mode: m.id })}
                className={`rounded-lg border px-3.5 py-2 text-[12.5px] font-medium transition-all ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                    : 'border-[var(--border)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Rainbow direction selector */}
      {rgb.mode === 'rainbow' && (
        <div>
          <span className="mb-2 block font-mono text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
            Wave Direction
          </span>
          <div className="flex flex-wrap gap-2">
            {RAINBOW_DIRS.map((d) => {
              const active = (rgb.rainbowDirection || 'ltr') === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onUpdateRgb({ rainbowDirection: d.id })}
                  className={`rounded-lg border px-3.5 py-2 text-[12.5px] font-medium transition-all ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : 'border-[var(--border)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  {d.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Color swatches + picker */}
      {rgb.mode !== 'rainbow' && rgb.mode !== 'off' && (
        <div>
          <span className="mb-2 block font-mono text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
            Color
          </span>
          <div className="flex flex-wrap items-center gap-2.5">
            {ACCENT_SWATCHES.map((sw) => (
              <button
                key={sw.hex}
                type="button"
                aria-label={sw.name}
                onClick={() => onUpdateRgb({ color: sw.hex })}
                className={`h-8 w-8 rounded-lg border transition-transform hover:scale-105 ${
                  rgb.color.toUpperCase() === sw.hex
                    ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg-card)]'
                    : 'border-black/20'
                }`}
                style={{ backgroundColor: sw.hex }}
              />
            ))}
            <label className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg-card-subtle)] px-2.5 py-1.5 font-mono text-[11px] cursor-pointer">
              <input
                type="color"
                value={rgb.color}
                onChange={(e) => onUpdateRgb({ color: e.target.value })}
                className="h-5 w-5 cursor-pointer rounded border-0 bg-transparent p-0"
              />
              <span className="uppercase">{rgb.color}</span>
            </label>
          </div>
        </div>
      )}

      {/* Sliders */}
      <div className="space-y-5 border-t border-[var(--border)] pt-5">
        <div className="grid grid-cols-[96px_1fr_52px] items-center gap-3">
          <span className="text-[13.5px] text-[var(--text-secondary)]">Brightness</span>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            disabled={rgb.mode === 'off'}
            value={rgb.brightness}
            onChange={(e) => onUpdateRgb({ brightness: Number(e.target.value) })}
            className="studio-slider disabled:opacity-40"
          />
          <span className="text-right font-mono text-[12.5px] tabular-nums">{rgb.brightness}%</span>
        </div>

        <div className="grid grid-cols-[96px_1fr_52px] items-center gap-3">
          <span className="text-[13.5px] text-[var(--text-secondary)]">Speed</span>
          <input
            type="range"
            min={1}
            max={10}
            step={1}
            disabled={rgb.mode === 'static' || rgb.mode === 'off'}
            value={rgb.speed}
            onChange={(e) => onUpdateRgb({ speed: Number(e.target.value) })}
            className="studio-slider disabled:opacity-40"
          />
          <span className="text-right font-mono text-[12.5px] tabular-nums">{rgb.speed}/10</span>
        </div>
      </div>

      {/* Live preview note (saves via persistent floating Save to O3C bar) */}
      <div className="border-t border-[var(--border)] pt-4">
        <p className="text-[11.5px] text-[var(--text-muted)]">
          Changes preview live on your O3C LEDs. Use <strong className="text-[var(--text-secondary)]">Save to O3C</strong> below to persist to flash.
        </p>
      </div>
    </div>
  );
};
