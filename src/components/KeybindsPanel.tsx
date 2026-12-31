import React, { useEffect, useState } from 'react';
import { Download, RotateCcw, Upload } from 'lucide-react';
import type { KeyConfig, KeyId, KnobConfig, Profile } from '../types';
import { KEYBIND_PRESETS, KNOB_ACTIONS, KNOB_PRESETS } from '../data/presets';

interface KeybindsPanelProps {
  profile: Profile;
  onUpdateKey: (id: KeyId, patch: Partial<KeyConfig>) => void;
  onUpdateKnob: (patch: Partial<KnobConfig>) => void;
  onRenameProfile: (name: string) => void;
  onResetProfile: () => void;
  onExportJson: () => void;
  onImportJson: (json: string) => void;
}

const KEY_IDS: KeyId[] = ['K1', 'K2', 'K3'];

export const KeybindsPanel: React.FC<KeybindsPanelProps> = ({
  profile,
  onUpdateKey,
  onUpdateKnob,
  onRenameProfile,
  onResetProfile,
  onExportJson,
  onImportJson,
}) => {
  const [recording, setRecording] = useState<KeyId | null>(null);

  useEffect(() => {
    if (!recording) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      if (e.key === 'Escape') {
        setRecording(null);
        return;
      }
      let binding = e.key.length === 1 ? e.key.toUpperCase() : e.key;
      if (e.ctrlKey && e.key !== 'Control') binding = `Ctrl+${binding}`;
      const label =
        binding === ' ' || binding === 'Space'
          ? 'SPC'
          : binding === 'ArrowUp'
            ? '↑'
            : binding === 'ArrowDown'
              ? '↓'
              : binding === 'ArrowLeft'
                ? '←'
                : binding === 'ArrowRight'
                  ? '→'
                  : binding.slice(0, 5);
      onUpdateKey(recording, { binding: binding === ' ' ? 'Space' : binding, label });
      setRecording(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [recording, onUpdateKey]);

  const handleImportFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportJson(reader.result);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Keys K1-K3 */}
      <div className="studio-card rounded-2xl p-6 space-y-5">
        <div>
          <h2 className="text-[19px] font-semibold tracking-tight">Keybinds — Teclas magnéticas</h2>
          <p className="mt-0.5 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
            CLIC EN UNA TECLA Y PULSA LA NUEVA ASIGNACIÓN
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3">
          {KEY_IDS.map((id) => {
            const isRec = recording === id;
            const k = profile.keys[id];
            return (
              <button
                key={id}
                type="button"
                onClick={() => setRecording(isRec ? null : id)}
                className={`flex flex-col items-center justify-center rounded-xl border p-4 transition-all ${
                  isRec
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] ring-2 ring-[var(--accent)]/30'
                    : 'border-[var(--border)] bg-[var(--bg-card-subtle)] hover:border-[var(--border-strong)]'
                }`}
              >
                <span className="font-mono text-[10.5px] font-semibold text-[var(--text-muted)]">{id}</span>
                <span className="mt-1.5 font-mono text-[18px] font-bold text-[var(--text-primary)]">
                  {isRec ? '…' : k.label}
                </span>
                <span className="mt-1 font-mono text-[10px] text-[var(--text-muted)]">
                  {isRec ? 'Pulsa tecla' : k.binding}
                </span>
              </button>
            );
          })}
        </div>

        {/* Presets */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {KEYBIND_PRESETS.map((pr) => (
            <button
              key={pr.id}
              type="button"
              onClick={() => {
                onUpdateKey('K1', { binding: pr.keys.K1[0], label: pr.keys.K1[1] });
                onUpdateKey('K2', { binding: pr.keys.K2[0], label: pr.keys.K2[1] });
                onUpdateKey('K3', { binding: pr.keys.K3[0], label: pr.keys.K3[1] });
              }}
              className="rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-2.5 py-2 text-left hover:border-[var(--accent)] transition-colors"
            >
              <div className="text-[12px] font-semibold text-[var(--text-primary)]">{pr.name}</div>
              <div className="font-mono text-[10px] text-[var(--text-muted)]">{pr.desc}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Rotary Knob */}
      <div className="studio-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[17px] font-semibold tracking-tight">Perilla rotativa (Knob)</h2>
            <p className="mt-0.5 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
              ENCODER CON CLIC
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {KNOB_PRESETS.map((kp) => (
              <button
                key={kp.id}
                type="button"
                onClick={() => onUpdateKnob(kp.knob)}
                className="rounded-md border border-[var(--border)] px-2 py-1 font-mono text-[10.5px] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors"
              >
                {kp.name}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {([
            ['rotateLeft', 'Girar izquierda'],
            ['rotateRight', 'Girar derecha'],
            ['press', 'Clic central'],
          ] as const).map(([field, label]) => (
            <div key={field}>
              <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                {label}
              </label>
              <select
                value={profile.knob[field]}
                onChange={(e) => onUpdateKnob({ [field]: e.target.value })}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg-card-subtle)] px-2.5 py-2 font-mono text-[12px] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              >
                {KNOB_ACTIONS.map((act) => (
                  <option key={act} value={act}>
                    {act}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </div>

      {/* Profile Management */}
      <div className="studio-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">Perfil:</span>
          <input
            type="text"
            value={profile.name}
            onChange={(e) => onRenameProfile(e.target.value)}
            className="w-28 rounded-md border border-[var(--border)] bg-[var(--bg-card-subtle)] px-2.5 py-1 font-mono text-[12px] font-medium text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onExportJson}
            className="flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-chip)] px-3 py-1.5 font-mono text-[11px] hover:border-[var(--border-strong)]"
          >
            <Download className="h-3.5 w-3.5" /> Exportar JSON
          </button>
          <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-chip)] px-3 py-1.5 font-mono text-[11px] hover:border-[var(--border-strong)]">
            <Upload className="h-3.5 w-3.5" /> Importar JSON
            <input
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => handleImportFile(e.target.files?.[0])}
            />
          </label>
          <button
            type="button"
            onClick={onResetProfile}
            className="flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-1.5 font-mono text-[11px] text-[var(--text-muted)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
        </div>
      </div>
    </div>
  );
};
