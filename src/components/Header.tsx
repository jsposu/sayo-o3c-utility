import React, { useState } from 'react';
import { Check, ChevronDown, Copy, Moon, PlugZap, Sun, Terminal, Unplug, Usb } from 'lucide-react';
import type { PacketLogEntry, Profile, TabId, ThemeMode } from '../types';
import { isWebHidSupported, LINUX_UDEV_CMD } from '../hid/sayoProtocol';

interface HeaderProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  minimal?: boolean;
  onGoHome?: () => void;
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  profiles: Profile[];
  activeProfileId: string;
  onSelectProfile: (id: string) => void;
  connected: boolean;
  deviceName: string | null;
  firmwareHex: string | null;
  pollingRate: number;
  onConnect: () => void;
  onDisconnect: () => void;
  packetLog: PacketLogEntry[];
  onClearLog: () => void;
  udevHintVisible: boolean;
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
  onGoHome,
  activeTab,
  onSelectTab,
  profiles,
  activeProfileId,
  onSelectProfile,
  connected,
  deviceName,
  firmwareHex,
  pollingRate,
  onConnect,
  onDisconnect,
  packetLog,
  onClearLog,
  udevHintVisible,
}) => {
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [copiedUdev, setCopiedUdev] = useState(false);
  const hidSupported = isWebHidSupported();

  const handleCopyUdev = async () => {
    try {
      await navigator.clipboard.writeText(LINUX_UDEV_CMD);
      setCopiedUdev(true);
      setTimeout(() => setCopiedUdev(false), 1800);
    } catch {
      setCopiedUdev(false);
    }
  };

  return (
    <header className="w-full">
      <div className="studio-header-wrap mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-5 py-4 lg:px-7">
        {/* Brand */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onGoHome}
            title={minimal ? 'SayoDevice O3C Studio' : 'Back to start screen'}
            className="flex items-baseline gap-0 font-mono text-[19px] font-bold tracking-[0.06em] hover:opacity-80 transition-opacity"
          >
            <span>SAYO</span>
            <span className="mx-1.5 opacity-45 font-light">//</span>
            <span>O3C</span>
            <span className="ml-1 inline-block h-2 w-2 rounded-full bg-[var(--accent)] align-top -translate-y-2.5" />
          </button>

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

        {/* Right status + WebHID + theme toggle */}
        <div className="relative flex items-center gap-2 shrink-0">
          {!minimal && (
            <button
              type="button"
              onClick={() => setPopoverOpen((v) => !v)}
              className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-3 py-1.5 font-mono text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
              title="USB-C / WebHID status"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  connected ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.65)]' : 'bg-amber-500'
                }`}
              />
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
          {popoverOpen && (
            <div className="absolute right-0 top-12 z-50 w-[360px] rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-4 shadow-2xl">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-[var(--border)]">
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2 w-2 rounded-full ${connected ? 'bg-emerald-500' : 'bg-amber-500'}`}
                    />
                    <span className="font-mono text-[12px] font-semibold">
                      {`${deviceName || 'O3C'}${firmwareHex ? ` · FW ${firmwareHex}` : ''}`}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                    {hidSupported
                      ? 'WebHID API v2 (VID 0x8089 · Report 0x22 · 0xFF12).'
                      : 'WebHID unavailable. Use Chrome, Edge, Brave, or Opera for USB.'}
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
                {!connected ? (
                  <button
                    type="button"
                    disabled={!hidSupported}
                    onClick={onConnect}
                    className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-3 py-2 text-[12px] font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                  >
                    <PlugZap className="h-3.5 w-3.5" />
                    <span>Connect SayoDevice</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onDisconnect}
                    className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-chip)] px-3 py-2 text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-chip-hover)] transition-colors"
                  >
                    <Unplug className="h-3.5 w-3.5" />
                    <span>Disconnect</span>
                  </button>
                )}
              </div>

              {/* Linux udev permissions helper when Failed to open occurs */}
              {udevHintVisible && !connected && (
                <div className="mt-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                      Linux udev Permissions Fix
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyUdev}
                      className="flex items-center gap-1 rounded border border-amber-500/40 bg-[var(--bg-card)] px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--text-primary)] hover:border-amber-500"
                    >
                      {copiedUdev ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                      <span>{copiedUdev ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <code className="mt-2 block break-all rounded bg-black/15 p-2 font-mono text-[9.5px] leading-relaxed text-[var(--text-primary)]">
                    {LINUX_UDEV_CMD}
                  </code>
                  <p className="mt-1.5 text-[10.5px] text-[var(--text-secondary)]">
                    Run in terminal, then unplug &amp; replug your SayoDevice O3C.
                  </p>
                </div>
              )}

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
                      No packets yet. Click &quot;Save to O3C&quot; or &quot;Flash Screen&quot;.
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
