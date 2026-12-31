import React from 'react';
import { Save, Zap } from 'lucide-react';
import type { Profile, RgbConfig, RgbMode } from '../types';
import { ACCENT_SWATCHES } from '../data/presets';

interface RgbPanelProps {
  profile: Profile;
  onUpdateRgb: (patch: Partial<RgbConfig>) => void;
  onSaveRgb: () => void;
  connected: boolean;
  saving: boolean;
}

const MODES: Array<{ id: RgbMode; label: string }> = [
  { id: 'static', label: 'Static' },
  { id: 'reactive', label: 'Reactive' },
  { id: 'breathing', label: 'Breathing' },
  { id: 'rainbow', label: 'Rainbow' },
  { id: 'off', label: 'Off' },
];

export const RgbPanel: React.FC<RgbPanelProps> = ({
  profile,
  onUpdateRgb,
  onSaveRgb,
  connected,
  saving,
}) => {
  const { rgb } = profile;

  return (
    <div className="studio-card rounded-2xl p-6 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-[19px] font-semibold tracking-tight">RGB Lighting</h2>
            <span
              className={`rounded-full border px-2 py-0.5 font-mono text-[9.5px] font-semibold ${
                connected
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-500'
                  : 'border-[var(--border)] bg-[var(--bg-chip)] text-[var(--text-muted)]'
              }`}
            >
              {connected ? 'LIVE HW' : 'DEMO SIM'}
            </span>
          </div>
          <p className="mt-0.5 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
            UNDER-KEYCAP BACKLIGHT K1 · K2 · K3 (CMD 0x11)
          </p>
        </div>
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

      {/* Save RGB to Flash */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-5">
        <p className="text-[11.5px] text-[var(--text-muted)] max-w-[260px]">
          {connected
            ? 'Changes preview live on your O3C LEDs. Click Save to persist in flash.'
            : 'Connect via USB-C to control the real SayoDevice O3C LEDs live.'}
        </p>
        <button
          type="button"
          disabled={saving}
          onClick={onSaveRgb}
          className="flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2.5 font-mono text-[12px] font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 transition-colors"
        >
          {saving ? <Zap className="h-3.5 w-3.5 animate-pulse" /> : <Save className="h-3.5 w-3.5" />}
          <span>{saving ? 'Saving…' : 'Save RGB to O3C'}</span>
        </button>
      </div>
    </div>
  );
};
