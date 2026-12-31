import React, { useState } from 'react';
import { ChevronDown, Moon, Sun, Terminal, Unplug, Usb } from 'lucide-react';
import type { PacketLogEntry, Profile, TabId, ThemeMode } from '../types';

interface HeaderProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  minimal?: boolean;
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  profiles: Profile[];
  activeProfileId: string;
  onSelectProfile: (id: string) => void;
  deviceName: string | null;
  firmwareHex: string | null;
  pollingRate: number;
  onDisconnect: () => void;
  packetLog: PacketLogEntry[];
  onClearLog: () => void;
}

const TABS: Array<{ id: TabId; label: string }> = [
  { id: 'performance', label: 'Performance' },
  { id: 'display', label: 'Display 160×80' },
  { id: 'keybinds', label: 'Keybinds' },
  { id: 'rgb', label: 'RGB' },
];

export const Header: React.FC<HeaderProps> = ({
  theme,
  onToggleTheme,
  minimal = false,
  activeTab,
  onSelectTab,
  profiles,
  activeProfileId,
  onSelectProfile,
  deviceName,
  firmwareHex,
  pollingRate,
  onDisconnect,
  packetLog,
  onClearLog,
}) => {
  const [popoverOpen, setPopoverOpen] = useState(false);

  const transportDesc =
    pollingRate === 8000
      ? 'WebHID API v2 · VID 0x8089 · 0xFF12 (Report 0x22)'
      : 'WebHID API v2 · VID 0x8089 · 0xFF11 (Report 0x21)';

  return (
    <header className="w-full">
      <div className="studio-header-wrap mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-5 py-4 lg:px-7">
        {/* Brand */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-baseline gap-0 font-mono text-[19px] font-bold tracking-[0.06em] select-none">
            <span>SAYO</span>
            <span className="mx-1.5 opacity-45 font-light">//</span>
            <span>O3C</span>
            <span className="ml-1 inline-block h-2 w-2 rounded-full bg-[var(--accent)] align-top -translate-y-2.5" />
          </div>

          {/* Profile selector */}
          {!minimal && (
            <div className="relative ml-2 hidden sm:block">
              <select
                aria-label="Active profile"
                value={activeProfileId}
                onChange={(e) => onSelectProfile(e.target.value)}
                className="appearance-none rounded-md border border-[var(--border)] bg-[var(--bg-card)] pl-2.5 pr-7 py-1 font-mono text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)] outline-none hover:border-[var(--border-strong)] cursor-pointer transition-colors"
              >
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3 w-3 -translate-y-1/2 text-[var(--text-muted)]" />
            </div>
          )}
        </div>

        {/* Center segmented navigation tabs */}
        {!minimal && (
          <nav
            aria-label="Main navigation"
            className="flex items-center gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-1 shadow-sm overflow-x-auto"
          >
            {TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectTab(tab.id)}
                  className={`flex items-center gap-1.5 whitespace-nowrap rounded-md px-3.5 py-1.5 text-[13px] font-medium transition-all ${
                    active
                      ? 'bg-[var(--bg-chip)] text-[var(--text-primary)] font-semibold shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {active && <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        )}

        {/* Right status + theme toggle */}
        <div className="relative flex items-center gap-2 shrink-0">
          {!minimal && (
            <button
              type="button"
              onClick={() => setPopoverOpen((v) => !v)}
              className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-3 py-1.5 font-mono text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
              title="USB-C / WebHID status"
            >
              <span className="h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.65)]" />
              <span>{pollingRate}Hz · USB-C</span>
              <Usb className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            </button>
          )}

          {/* Theme toggle (Light / Dark) */}
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'light' ? 'Switch background to dark' : 'Switch background to light'}
            title={theme === 'light' ? 'Switch to dark background' : 'Switch to light background'}
            className="flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-2.5 py-1.5 font-mono text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors"
          >
            {theme === 'light' ? (
              <>
                <Moon className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Dark</span>
              </>
            ) : (
              <>
                <Sun className="h-3.5 w-3.5 text-[var(--accent)]" />
                <span className="hidden md:inline">Light</span>
              </>
            )}
          </button>

          {/* WebHID connection & packet log popover */}
          {!minimal && popoverOpen && (
            <div className="absolute right-0 top-12 z-50 w-[360px] rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-4 shadow-2xl">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-[var(--border)]">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    <span className="font-mono text-[12px] font-semibold">
                      {`${deviceName || 'O3C'}${firmwareHex ? ` · FW ${firmwareHex}` : ''}`}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                    {transportDesc}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPopoverOpen(false)}
                  className="text-[11px] font-mono text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  ESC
                </button>
              </div>

              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPopoverOpen(false);
                    onDisconnect();
                  }}
                  className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-chip)] px-3 py-2 text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-chip-hover)] transition-colors"
                >
                  <Unplug className="h-3.5 w-3.5" />
                  <span>Disconnect</span>
                </button>
              </div>

              <div className="mt-3">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                    <Terminal className="h-3 w-3" /> HID Packet Log
                  </span>
                  {packetLog.length > 0 && (
                    <button
                      type="button"
                      onClick={onClearLog}
                      className="font-mono text-[10px] text-[var(--text-muted)] hover:text-[var(--accent)]"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <div className="max-h-36 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--bg-card-subtle)] p-2 font-mono text-[10px] leading-relaxed">
                  {packetLog.length === 0 ? (
                    <p className="text-[var(--text-muted)]">
                      No packets yet. Click &quot;Save to O3C&quot; or &quot;Stream to O3C&quot;.
                    </p>
                  ) : (
                    packetLog.slice(0, 12).map((entry) => (
                      <div key={entry.id} className="mb-1.5 last:mb-0 border-b border-[var(--border)]/50 pb-1 last:border-b-0">
                        <div className="flex items-center justify-between">
                          <span
                            className={`font-semibold ${
                              entry.dir === 'TX'
                                ? 'text-[var(--accent)]'
                                : entry.dir === 'RX'
                                  ? 'text-emerald-500'
                                  : 'text-[var(--text-secondary)]'
                            }`}
                          >
                            {entry.dir}
                          </span>
                          <span className="text-[var(--text-muted)]">{entry.ts}</span>
                        </div>
                        <div className="text-[var(--text-primary)]">{entry.desc}</div>
                        {entry.hex !== '—' && (
                          <div className="text-[var(--text-muted)] truncate">{entry.hex}</div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
