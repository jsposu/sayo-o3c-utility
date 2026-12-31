import React from 'react';
import { RotateCcw, Save, Zap } from 'lucide-react';

interface UnsavedChangesBarProps {
  dirtySections: string[];
  connected: boolean;
  saving: boolean;
  onSave: () => void;
  onDiscard: () => void;
}

export const UnsavedChangesBar: React.FC<UnsavedChangesBarProps> = ({
  dirtySections,
  connected,
  saving,
  onSave,
  onDiscard,
}) => {
  if (dirtySections.length === 0) return null;

  return (
    <div
      role="region"
      aria-label="Unsaved changes"
      className="fixed bottom-5 left-1/2 z-40 w-[calc(100%-2rem)] max-w-[640px] -translate-x-1/2 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-card)]/95 px-4 py-3 shadow-2xl backdrop-blur-md"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--accent)] animate-pulse" />
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-[var(--text-primary)] leading-tight">
              Unsaved changes
            </div>
            <div className="truncate font-mono text-[10.5px] text-[var(--text-muted)]">
              Modified: {dirtySections.join(' · ')}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={saving}
            onClick={onDiscard}
            className="flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-chip)] px-3 py-2 font-mono text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:opacity-50 transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Discard</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={onSave}
            className="flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2 font-mono text-[11.5px] font-semibold text-white shadow-sm hover:bg-[var(--accent-hover)] disabled:opacity-60 transition-colors"
          >
            {saving ? <Zap className="h-3.5 w-3.5 animate-pulse" /> : <Save className="h-3.5 w-3.5" />}
            <span>{saving ? 'Saving…' : 'Save to O3C'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
