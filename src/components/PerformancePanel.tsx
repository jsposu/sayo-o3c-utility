import React from 'react';
import { Copy } from 'lucide-react';
import type { KeyConfig, KeyId, PollingRate, Profile } from '../types';

interface PerformancePanelProps {
  profile: Profile;
  selectedKeys: KeyId[];
  activeHardwareHz: number;
  onToggleKey: (k: KeyId) => void;
  onSelectAllKeys: () => void;
  onUpdateKeyConfig: (targets: KeyId[], patch: Partial<KeyConfig>) => void;
  onApplyKeyToAll: (source: KeyId) => void;
  onUpdatePollingRate: (hz: PollingRate) => void;
}

const KEY_IDS: KeyId[] = ['K1', 'K2', 'K3'];
const POLLING_RATES: PollingRate[] = [1000, 2000, 4000, 8000];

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

function keysHaveSamePerf(a: KeyConfig, b: KeyConfig): boolean {
  return (
    Math.abs(a.actuationMm - b.actuationMm) < 0.001 &&
    a.rtEnabled === b.rtEnabled &&
    a.continuousRt === b.continuousRt &&
    Math.abs(a.rtPressMm - b.rtPressMm) < 0.001 &&
    Math.abs(a.rtReleaseMm - b.rtReleaseMm) < 0.001
  );
}

export const PerformancePanel: React.FC<PerformancePanelProps> = ({
  profile,
  selectedKeys,
  activeHardwareHz,
  onToggleKey,
  onSelectAllKeys,
  onUpdateKeyConfig,
  onApplyKeyToAll,
  onUpdatePollingRate,
}) => {
  const allSelected = selectedKeys.length === 3;
  const primaryKey: KeyId = selectedKeys[0] || 'K1';
  const refKey: KeyConfig = profile.keys[primaryKey];
  const rulerPct = Math.max(0, Math.min(100, (refKey.actuationMm / 4.0) * 100));

  const keysDiffer =
    !keysHaveSamePerf(profile.keys.K1, profile.keys.K2) ||
    !keysHaveSamePerf(profile.keys.K1, profile.keys.K3);
  const showApplyAll = !allSelected || keysDiffer;

  return (
    <div className="flex flex-col gap-5">
      {/* Actuation & Rapid Trigger */}
      <div className="studio-card rounded-2xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[19px] font-semibold tracking-tight text-[var(--text-primary)]">
              Actuation &amp; Rapid Trigger
            </h2>
            <p className="mt-0.5 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
              MAGNETIC HALL-EFFECT SENSORS // CALIBRATED
            </p>
          </div>

          {/* Multi-select key chips (toggle K1/K2/K3 independently or click All) */}
          <div className="flex flex-col items-end gap-1">
            <div className="flex items-center gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--bg-chip)] p-0.5 font-mono text-[11px]">
              <button
                type="button"
                onClick={onSelectAllKeys}
                className={`rounded-md px-2 py-1 font-medium transition-colors ${
                  allSelected
                    ? 'bg-[var(--bg-card)] text-[var(--accent)] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                All
              </button>
              {KEY_IDS.map((k) => {
                const active = selectedKeys.includes(k);
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => onToggleKey(k)}
                    title={`Toggle ${k} in selection (select 1, 2, or all 3 keys)`}
                    className={`rounded-md px-2 py-1 font-medium transition-colors ${
                      active
                        ? 'bg-[var(--bg-card)] text-[var(--accent)] shadow-sm'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {k}
                  </button>
                );
              })}
            </div>
            <span className="font-mono text-[9.5px] text-[var(--text-muted)]">
              Editing: <strong className="text-[var(--accent)]">{selectedKeys.join(' + ')}</strong>
            </span>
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
              onChange={(e) => onUpdateKeyConfig(selectedKeys, { actuationMm: parseFloat(e.target.value) })}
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
              onChange={(e) => onUpdateKeyConfig(selectedKeys, { rtPressMm: parseFloat(e.target.value) })}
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
              onChange={(e) => onUpdateKeyConfig(selectedKeys, { rtReleaseMm: parseFloat(e.target.value) })}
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

        {/* Precision 0.0mm - 4.0mm ruler diagram */}
        <div className="mt-6">
          <div className="relative h-5 rounded-md border border-[var(--border)] bg-[var(--bg-card-subtle)] overflow-hidden">
            <div
              className="absolute inset-y-0 left-0 bg-[var(--accent)]/12 transition-all duration-100"
              style={{ width: `${rulerPct}%` }}
            />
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
            onChange={(next) => onUpdateKeyConfig(selectedKeys, { rtEnabled: next })}
          />
          <ToggleSwitch
            label="Continuous RT"
            checked={refKey.continuousRt}
            onChange={(next) => onUpdateKeyConfig(selectedKeys, { continuousRt: next })}
          />
        </div>

        {/* USB Polling Rate (CMD 0x03) */}
        <div className="mt-5 border-t border-[var(--border)] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <span className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
              USB Polling Rate
            </span>
            <div className="flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg-chip)] p-0.5 font-mono text-[11px]">
              {POLLING_RATES.map((hz) => {
                const active = profile.pollingRate === hz;
                return (
                  <button
                    key={hz}
                    type="button"
                    onClick={() => onUpdatePollingRate(hz)}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                      active
                        ? 'bg-[var(--bg-card)] text-[var(--accent)] shadow-sm'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {hz} Hz
                  </button>
                );
              })}
            </div>
          </div>
          <p
            className={`mt-1.5 font-mono text-[10px] ${
              profile.pollingRate !== activeHardwareHz
                ? 'text-amber-500'
                : 'text-[var(--text-muted)]'
            }`}
          >
            {profile.pollingRate !== activeHardwareHz
              ? `Pending change (${activeHardwareHz} Hz → ${profile.pollingRate} Hz) — save, then unplug & replug USB-C.`
              : 'Hardware setting (CMD 0x03) — replug USB-C after saving to apply.'}
          </p>
        </div>

        {/* Conditional Apply to All footer */}
        {showApplyAll && (
          <div className="mt-5 flex items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
            <span className="text-[11.5px] text-[var(--text-muted)]">
              {keysDiffer
                ? 'Keys currently have different settings.'
                : `Editing ${selectedKeys.join(' + ')} only.`}
            </span>
            <button
              type="button"
              onClick={() => onApplyKeyToAll(primaryKey)}
              className="flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-card)] px-3 py-1.5 font-mono text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors"
              title={`Copy ${primaryKey}'s Actuation and Rapid Trigger settings to K1, K2, and K3`}
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Apply {primaryKey} to All</span>
            </button>
          </div>
        )}
      </div>

      {/* Compact Switch Overview Strip */}
      <div className="studio-card rounded-2xl p-6">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-[17px] font-semibold tracking-tight text-[var(--text-primary)]">
              Switch Overview
            </h2>
            <p className="mt-0.5 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
              CLICK TO TOGGLE SELECTION · PER-KEY STATUS
            </p>
          </div>
          {!allSelected && (
            <button
              type="button"
              onClick={onSelectAllKeys}
              className="font-mono text-[10.5px] font-medium text-[var(--accent)] hover:underline"
            >
              Select all
            </button>
          )}
        </div>

        <div className="mt-4 grid grid-cols-3 gap-3">
          {KEY_IDS.map((k) => {
            const cfg = profile.keys[k];
            const active = selectedKeys.includes(k);
            return (
              <button
                key={k}
                type="button"
                onClick={() => onToggleKey(k)}
                className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition-all ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border)] bg-[var(--bg-card-subtle)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-1">
                  <span
                    className={`font-mono text-[12px] font-bold ${
                      active ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {k} · {cfg.label}
                  </span>
                  {active && <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />}
                </div>
                <span className="mt-2 font-mono text-[15px] font-semibold tabular-nums text-[var(--text-primary)]">
                  {cfg.actuationMm.toFixed(2)} mm
                </span>
                <span className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                  {cfg.rtEnabled
                    ? `RT ${cfg.rtPressMm.toFixed(2)} / ${cfg.rtReleaseMm.toFixed(2)}`
                    : 'RT OFF'}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
