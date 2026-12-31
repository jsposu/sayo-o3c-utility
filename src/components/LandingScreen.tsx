import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, Copy, PlugZap } from 'lucide-react';
import type { Profile, TelemetrySnapshot, ThemeMode } from '../types';
import { isWebHidSupported, LINUX_UDEV_CMD } from '../hid/sayoProtocol';
import { ScreenCanvas } from './ScreenCanvas';

interface LandingScreenProps {
  theme: ThemeMode;
  profile: Profile;
  telemetry: TelemetrySnapshot;
  connecting: boolean;
  connectError: string | null;
  udevHintVisible: boolean;
  onConnect: () => void;
}

export const LandingScreen: React.FC<LandingScreenProps> = ({
  theme,
  profile,
  telemetry,
  connecting,
  connectError,
  udevHintVisible,
  onConnect,
}) => {
  const hidSupported = isWebHidSupported();
  const [osTab, setOsTab] = useState<'linux' | 'windows'>(() =>
    typeof navigator !== 'undefined' && /win/i.test(navigator.userAgent) ? 'windows' : 'linux'
  );
  const [copiedCmd, setCopiedCmd] = useState(false);

  // Auto-open Linux tab if a udev permission error occurred
  useEffect(() => {
    if (udevHintVisible) setOsTab('linux');
  }, [udevHintVisible]);

  const imgSrc = `${import.meta.env.BASE_URL}assets/sayo-o3c-black.png`;

  const copyCmd = async () => {
    try {
      await navigator.clipboard.writeText(LINUX_UDEV_CMD);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <section className="mx-auto flex w-full max-w-[1200px] flex-1 items-center px-5 py-8 lg:px-8 lg:py-12">
      <div className="grid w-full grid-cols-1 items-center gap-10 lg:grid-cols-[0.95fr_1.05fr] lg:gap-14">
        {/* Left Hero Studio Photo */}
        <div
          className="studio-card relative flex min-h-[380px] items-start justify-center overflow-hidden rounded-3xl px-8 pb-12 sm:min-h-[460px]"
          style={{ background: 'var(--bg-stage-radial)' }}
        >
          <div
            className="relative w-[290px] sm:w-[340px] select-none"
            style={{ aspectRatio: '469 / 498' }}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-[8%] top-[35%] h-[63%] w-[84%] rounded-[26px]"
              style={{
                boxShadow:
                  theme === 'dark'
                    ? '0 34px 66px -14px rgba(0,0,0,0.88)'
                    : '0 28px 50px -14px rgba(0,0,0,0.30)',
              }}
            />
            <img
              src={imgSrc}
              alt="Real matte-black SayoDevice O3C"
              draggable={false}
              className="relative z-0 block h-full w-full object-contain"
            />
            <div
              className="pointer-events-none absolute z-[5] overflow-hidden rounded-[3px] bg-black"
              style={{ left: '50.9%', top: '42.9%', width: '28.1%', height: '13.5%' }}
            >
              <ScreenCanvas profile={profile} telemetry={telemetry} className="h-full w-full" />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-[3px]"
                style={{
                  boxShadow:
                    'inset 0 5px 8px rgba(0,0,0,0.82), inset 2px 0 5px rgba(0,0,0,0.58), inset -2px 0 5px rgba(0,0,0,0.58), inset 0 -1px 2px rgba(255,255,255,0.08)',
                  background:
                    'linear-gradient(155deg, rgba(255,255,255,0.07) 0%, rgba(255,255,255,0) 42%, rgba(0,0,0,0.14) 100%)',
                }}
              />
            </div>
          </div>
        </div>

        {/* Right Copy, Connect CTA & OS HID Setup */}
        <div className="flex flex-col gap-6">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--bg-card)] px-3 py-1 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--text-secondary)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
              WebHID API v2 · 1000 / 8000 Hz · VID 0x8089
            </div>
            <h1 className="font-mono text-[38px] font-bold leading-[1.06] tracking-tight text-[var(--text-primary)] sm:text-[46px]">
              <span>SayoDevice O3C</span>{' '}
              <span className="text-[var(--accent)]">Studio</span>
            </h1>
            <p className="mt-3 max-w-[520px] text-[15px] leading-relaxed text-[var(--text-secondary)]">
              Plug in your SayoDevice O3C over USB-C to configure Hall-effect Rapid Trigger, live millimeter travel, RGB lighting, and your 160×80 IPS display directly from the browser.
            </p>
          </div>

          {!hidSupported && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-[12.5px] text-[var(--text-primary)]"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
              <span>
                WebHID is not available in this browser. Open this page in <strong>Chrome, Edge, Brave, or Opera</strong> on desktop to connect over USB-C.
              </span>
            </div>
          )}

          {/* Single Required Connect CTA */}
          <div className="flex flex-col items-start gap-3">
            <button
              type="button"
              disabled={connecting || !hidSupported}
              onClick={onConnect}
              className="flex items-center justify-center gap-2.5 rounded-xl bg-[var(--accent)] px-7 py-3.5 text-[15px] font-semibold text-white shadow-sm hover:bg-[var(--accent-hover)] disabled:opacity-45 disabled:cursor-not-allowed transition-all"
            >
              <PlugZap className="h-4 w-4" />
              <span>{connecting ? 'Connecting…' : 'Connect SayoDevice O3C'}</span>
            </button>

            {connectError && (
              <div
                role="alert"
                className="flex w-full items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-[12px] text-[var(--text-primary)]"
              >
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                <span>{connectError}</span>
              </div>
            )}
          </div>

          {/* Linux & Windows HID Rules Card */}
          <div className="studio-card rounded-2xl p-5">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                USB-C / WebHID Setup
              </span>
              <div className="flex items-center rounded-lg border border-[var(--border)] bg-[var(--bg-chip)] p-0.5 font-mono text-[11px]">
                <button
                  type="button"
                  onClick={() => setOsTab('linux')}
                  className={`rounded-md px-3 py-1 font-medium transition-colors ${
                    osTab === 'linux'
                      ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Linux
                </button>
                <button
                  type="button"
                  onClick={() => setOsTab('windows')}
                  className={`rounded-md px-3 py-1 font-medium transition-colors ${
                    osTab === 'windows'
                      ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Windows
                </button>
              </div>
            </div>

            {osTab === 'linux' ? (
              <div className="mt-4 space-y-3 text-[12.5px] text-[var(--text-secondary)]">
                <p>
                  Chromium needs a <code className="rounded bg-[var(--bg-chip)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-primary)]">udev</code> rule at{' '}
                  <code className="font-mono text-[11px] text-[var(--text-primary)]">/etc/udev/rules.d/70-sayodevice.rules</code> so your user can access <code className="font-mono text-[11px]">/dev/hidraw*</code>:
                </p>

                <div>
                  <div className="mb-1 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                    <span>One-line terminal command</span>
                    <button
                      type="button"
                      onClick={copyCmd}
                      className="flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--accent)]"
                    >
                      {copiedCmd ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                      <span>{copiedCmd ? 'Copied' : 'Copy command'}</span>
                    </button>
                  </div>
                  <code className="block rounded-lg border border-[var(--border)] bg-[var(--bg-card-subtle)] p-2.5 font-mono text-[10px] leading-relaxed text-[var(--text-primary)] break-all">
                    {LINUX_UDEV_CMD}
                  </code>
                </div>

                <p className="text-[11.5px] text-[var(--text-muted)]">
                  Then unplug &amp; replug your SayoDevice O3C. On Ubuntu, use a native <code className="font-mono">.deb</code> / Flatpak Chrome, Brave, or Edge (Snap blocks <code className="font-mono">hidraw</code>).
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-2.5 text-[12.5px] text-[var(--text-secondary)]">
                <p>
                  Windows works natively over WebHID — <strong>no Zadig or custom driver needed</strong>.
                </p>
                <ol className="list-decimal space-y-1.5 pl-5 text-[12px] leading-relaxed">
                  <li>
                    Close <code className="font-mono text-[11px] text-[var(--text-primary)]">app.sayodevice.com</code> or the SayoDevice desktop app so the USB interface isn&apos;t locked.
                  </li>
                  <li>
                    Plug the O3C directly into a PC USB port via USB-C and use <strong>Chrome, Edge, Brave, or Opera</strong>.
                  </li>
                  <li>
                    Click <strong>Connect SayoDevice O3C</strong> above and pick <strong>SayoDevice O3C</strong> in the browser prompt.
                  </li>
                </ol>
                <p className="pt-1 text-[11.5px] text-[var(--text-muted)]">
                  If Windows still denies access, check Device Manager → Human Interface Devices and keep the default vendor HID driver (do not replace with WinUSB).
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
