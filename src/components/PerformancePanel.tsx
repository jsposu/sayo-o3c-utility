import React from 'react';
import { ArrowRight, Check, Save, Zap } from 'lucide-react';
import type { KeyConfig, KeyId, PollingRate, Profile, ScreenTemplateId, TelemetrySnapshot } from '../types';
import { ScreenCanvas } from './ScreenCanvas';

interface PerformancePanelProps {
  profile: Profile;
  telemetry: TelemetrySnapshot;
  selectedKey: KeyId | 'ALL';
  onSelectKey: (k: KeyId | 'ALL') => void;
  onUpdateKeyConfig: (scope: KeyId | 'ALL', patch: Partial<KeyConfig>) => void;
  onUpdatePollingRate: (hz: PollingRate) => void;
  onSelectScreenTemplate: (tpl: ScreenTemplateId) => void;
  onFlashScreen: () => void;
  onSaveProfile: () => void;
  onOpenDisplayStudio: () => void;
  flashProgress: number | null;
  saving: boolean;
}

const QUICK_CHIPS: Array<{ id: ScreenTemplateId; label: string }> = [
  { id: 'stats_hud', label: 'Stats HUD' },
  { id: 'bongo_cat', label: 'Bongo Cat' },
  { id: 'custom_image', label: 'Custom GIF' },
  { id: 'minimal_clock', label: 'Clock' },
];

const ToggleSwitch: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}> = ({ checked, onChange, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className="flex items-center gap-3 text-[13px] font-medium text-[var(--text-primary)] select-none"
  >
    <span>{label}</span>
    <span
      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
        checked ? 'bg-[var(--accent)]' : 'bg-[var(--slider-track)]'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </span>
  </button>
);

export const PerformancePanel: React.FC<PerformancePanelProps> = ({
  profile,
  telemetry,
  selectedKey,
  onSelectKey,
  onUpdateKeyConfig,
  onUpdatePollingRate,
  onSelectScreenTemplate,
  onFlashScreen,
  onSaveProfile,
  onOpenDisplayStudio,
  flashProgress,
  saving,
}) => {
  const refKey: KeyConfig = selectedKey === 'ALL' ? profile.keys.K1 : profile.keys[selectedKey];
  const rulerPct = Math.max(0, Math.min(100, (refKey.actuationMm / 4.0) * 100));

  return (
    <div className="flex flex-col gap-5">
      {/* Top Module: Actuation & Rapid Trigger (matching Template 2!) */}
      <div className="studio-card rounded-2xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[19px] font-semibold tracking-tight text-[var(--text-primary)]">
              Actuation &amp; Rapid Trigger
            </h2>
            <p className="mt-0.5 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
              SENSORES MAGNÉTICOS HALL-EFFECT // CALIBRADO
            </p>
          </div>

          {/* Scope selector */}
          <div className="flex items-center rounded-lg border border-[var(--border)] bg-[var(--bg-chip)] p-0.5 font-mono text-[11px]">
            {(['ALL', 'K1', 'K2', 'K3'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onSelectKey(s)}
                className={`rounded-md px-2 py-1 font-medium transition-colors ${
                  selectedKey === s
                    ? 'bg-[var(--bg-card)] text-[var(--accent)] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {s === 'ALL' ? 'Todas' : s}
              </button>
            ))}
          </div>
        </div>

        {/* Sliders */}
        <div className="mt-6 space-y-5">
          <div className="grid grid-cols-[96px_1fr_68px] items-center gap-3">
            <label htmlFor="sl-act" className="text-[13.5px] text-[var(--text-secondary)]">
              Actuation
            </label>
            <input
              id="sl-act"
              type="range"
              min={0.1}
              max={4.0}
              step={0.05}
              value={refKey.actuationMm}
              onChange={(e) => onUpdateKeyConfig(selectedKey, { actuationMm: parseFloat(e.target.value) })}
              className="studio-slider"
              style={{
                background: `linear-gradient(to right, var(--accent) 0%, var(--accent) ${((refKey.actuationMm - 0.1) / 3.9) * 100}%, var(--slider-track) ${((refKey.actuationMm - 0.1) / 3.9) * 100}%, var(--slider-track) 100%)`,
              }}
            />
            <span className="text-right font-mono text-[13px] font-medium tabular-nums text-[var(--text-primary)]">
              {refKey.actuationMm.toFixed(2)} mm
            </span>
          </div>

          <div className="grid grid-cols-[96px_1fr_68px] items-center gap-3">
            <label htmlFor="sl-rtp" className="text-[13.5px] text-[var(--text-secondary)]">
              RT Press
            </label>
            <input
              id="sl-rtp"
              type="range"
              min={0.05}
              max={2.0}
              step={0.05}
              disabled={!refKey.rtEnabled}
              value={refKey.rtPressMm}
              onChange={(e) => onUpdateKeyConfig(selectedKey, { rtPressMm: parseFloat(e.target.value) })}
              className="studio-slider disabled:opacity-40"
              style={{
                background: `linear-gradient(to right, var(--accent) 0%, var(--accent) ${((refKey.rtPressMm - 0.05) / 1.95) * 100}%, var(--slider-track) ${((refKey.rtPressMm - 0.05) / 1.95) * 100}%, var(--slider-track) 100%)`,
              }}
            />
            <span className="text-right font-mono text-[13px] font-medium tabular-nums text-[var(--text-primary)]">
              {refKey.rtPressMm.toFixed(2)} mm
            </span>
          </div>

          <div className="grid grid-cols-[96px_1fr_68px] items-center gap-3">
            <label htmlFor="sl-rtr" className="text-[13.5px] text-[var(--text-secondary)]">
              RT Release
            </label>
            <input
              id="sl-rtr"
              type="range"
              min={0.05}
              max={2.0}
              step={0.05}
              disabled={!refKey.rtEnabled}
              value={refKey.rtReleaseMm}
              onChange={(e) => onUpdateKeyConfig(selectedKey, { rtReleaseMm: parseFloat(e.target.value) })}
              className="studio-slider disabled:opacity-40"
              style={{
                background: `linear-gradient(to right, var(--accent) 0%, var(--accent) ${((refKey.rtReleaseMm - 0.05) / 1.95) * 100}%, var(--slider-track) ${((refKey.rtReleaseMm - 0.05) / 1.95) * 100}%, var(--slider-track) 100%)`,
              }}
            />
            <span className="text-right font-mono text-[13px] font-medium tabular-nums text-[var(--text-primary)]">
              {refKey.rtReleaseMm.toFixed(2)} mm
            </span>
          </div>
        </div>

        {/* Precision 0.0mm - 4.0mm ruler diagram (matching Template 2!) */}
        <div className="mt-6">
          <div className="relative h-5 rounded-md border border-[var(--border)] bg-[var(--bg-card-subtle)] overflow-hidden">
            {/* Active actuation zone fill */}
            <div
              className="absolute inset-y-0 left-0 bg-[var(--accent)]/12 transition-all duration-100"
              style={{ width: `${rulerPct}%` }}
            />
            {/* Orange actuation marker */}
            <div
              className="absolute inset-y-0 w-[3px] -translate-x-1/2 bg-[var(--accent)] transition-all duration-100"
              style={{ left: `${rulerPct}%` }}
            />
          </div>
          <div className="mt-1.5 flex items-center justify-between font-mono text-[9.5px] text-[var(--text-muted)]">
            <span>0.0 mm</span>
            <span>1.0 mm</span>
            <span>2.0 mm</span>
            <span>3.0 mm</span>
            <span>4.0 mm</span>
          </div>
        </div>

        {/* Switches row */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border)] pt-5">
          <ToggleSwitch
            label="Rapid Trigger ON"
            checked={refKey.rtEnabled}
            onChange={(next) => onUpdateKeyConfig(selectedKey, { rtEnabled: next })}
          />
          <ToggleSwitch
            label="Continuous RT"
            checked={refKey.continuousRt}
            onChange={(next) => onUpdateKeyConfig(selectedKey, { continuousRt: next })}
          />
        </div>

        {/* Polling rate + Deadzones + Save button */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
          <div className="flex items-center gap-1.5">
            {([1000, 4000, 8000] as PollingRate[]).map((hz) => (
              <button
                key={hz}
                type="button"
                onClick={() => onUpdatePollingRate(hz)}
                className={`rounded-md border px-2 py-1 font-mono text-[10.5px] font-medium transition-colors ${
                  profile.pollingRate === hz
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                {hz === 8000 ? '8KHz' : hz === 4000 ? '4KHz' : '1KHz'}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={onSaveProfile}
            className="flex items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-chip)] px-3.5 py-1.5 font-mono text-[11.5px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-50 transition-colors"
          >
            {saving ? <Zap className="h-3.5 w-3.5 animate-pulse text-[var(--accent)]" /> : <Save className="h-3.5 w-3.5" />}
            <span>{saving ? 'Sincronizando…' : 'Guardar en O3C'}</span>
          </button>
        </div>
      </div>

      {/* Bottom Module: IPS Display 160x80 Quick Studio (matching Template 2!) */}
      <div className="studio-card rounded-2xl p-6">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-[19px] font-semibold tracking-tight text-[var(--text-primary)]">
              IPS Display 160×80
            </h2>
            <p className="mt-0.5 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
              VISTA PREVIA &amp; PERSONALIZACIÓN
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenDisplayStudio}
            className="flex items-center gap-1 font-mono text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--accent)] transition-colors"
          >
            <span>Editor</span>
            <ArrowRight className="h-3 w-3" />
          </button>
        </div>

        {/* Preview box */}
        <div className="mt-4 flex items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg-card-subtle)] py-5 px-4">
          <div className="w-[216px] overflow-hidden rounded-[3px] border border-black/40 shadow-md" style={{ aspectRatio: '2 / 1' }}>
            <ScreenCanvas profile={profile} telemetry={telemetry} showGrid={profile.screen.showPixelGrid} className="h-full w-full" />
          </div>
        </div>

        {/* Preset chips */}
        <div className="mt-4 flex flex-wrap gap-2">
          {QUICK_CHIPS.map((chip) => {
            const active = profile.screen.template === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => onSelectScreenTemplate(chip.id)}
                className={`flex items-center gap-1.5 rounded-md border px-3 py-1.5 font-mono text-[11.5px] font-medium transition-all ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                    : 'border-[var(--border)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                }`}
              >
                {active && <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />}
                <span>{chip.label}</span>
              </button>
            );
          })}
        </div>

        {/* Primary vermilion CTA */}
        <button
          type="button"
          disabled={flashProgress !== null}
          onClick={onFlashScreen}
          className="relative mt-4 flex w-full items-center justify-center gap-2 overflow-hidden rounded-lg bg-[var(--accent)] px-4 py-3 text-[13.5px] font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-90 transition-colors"
        >
          {flashProgress !== null && (
            <span
              className="absolute inset-y-0 left-0 bg-black/20 transition-all duration-100"
              style={{ width: `${flashProgress}%` }}
            />
          )}
          <span className="relative flex items-center gap-2">
            {flashProgress !== null ? (
              <>Flasheando IPS 160×80… {flashProgress}%</>
            ) : (
              <>
                <Check className="h-4 w-4 opacity-0 w-0" />
                Flash Screen
              </>
            )}
          </span>
        </button>
      </div>
    </div>
  );
};
