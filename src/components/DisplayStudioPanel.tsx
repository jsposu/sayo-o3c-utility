import React, { useRef } from 'react';
import { Download, Grid3X3, Moon, Radio, RotateCw, Save, Upload } from 'lucide-react';
import type { Profile, ScreenConfig, ScreenTemplateId, ScreensaverId, TelemetrySnapshot } from '../types';
import { ACCENT_SWATCHES, SCREENSAVER_LIST } from '../data/presets';
import { ScreenCanvas } from './ScreenCanvas';
import { encodeCanvasToRGB565 } from '../hid/sayoProtocol';
import { downloadCanvasPng, downloadRgb565Bin } from '../utils/screenRenderer';

interface DisplayStudioPanelProps {
  profile: Profile;
  telemetry: TelemetrySnapshot;
  subMode: 'main' | 'screensaver';
  onChangeSubMode: (mode: 'main' | 'screensaver') => void;
  maxSleepTimeoutMin: number;
  onUpdateScreen: (patch: Partial<ScreenConfig>) => void;
  onToggleStream: () => void;
  onSavePermanentScreen: () => void;
  liveStreaming: boolean;
  isHighSpeed: boolean;
  flashProgress: number | null;
  saveScreenProgress: number | null;
  screenCanvasRef: React.MutableRefObject<HTMLCanvasElement | null>;
}

const TEMPLATES: Array<{ id: ScreenTemplateId; name: string; desc: string }> = [
  { id: 'sayo_native', name: 'SayoDevice Native', desc: 'Original O3C factory key interface' },
  { id: 'key_press', name: 'Key Press Bars', desc: 'Native 60 FPS vertical key pressure' },
  { id: 'bongo_cat', name: 'Bongo Cat', desc: 'Original 60 FPS reactive Bongo Cat' },
  { id: 'custom_image', name: 'Image / GIF', desc: 'Upload PNG, JPG, or animated GIF' },
];

const TIMEOUT_OPTIONS = [0, 1, 2, 5, 10, 15];

export const DisplayStudioPanel: React.FC<DisplayStudioPanelProps> = ({
  profile,
  telemetry,
  subMode,
  onChangeSubMode,
  maxSleepTimeoutMin,
  onUpdateScreen,
  onToggleStream,
  onSavePermanentScreen,
  liveStreaming,
  isHighSpeed,
  flashProgress,
  saveScreenProgress,
  screenCanvasRef,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const { screen } = profile;
  const activeScreensaver: ScreensaverId = screen.screensaver || 'snowfall';
  const activeTimeout = screen.sleepTimeoutMin ?? 2;
  const timeoutChoices = TIMEOUT_OPTIONS.filter((m) => m === 0 || m <= Math.max(1, maxSleepTimeoutMin));

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const dataUrl = reader.result;
      // Preserve raw GIF data URLs so animated frames stay intact for ImageDecoder
      if (file.type === 'image/gif' || dataUrl.startsWith('data:image/gif')) {
        onUpdateScreen({ template: 'custom_image', customImageDataUrl: dataUrl });
        return;
      }
      // Downscale static PNG/JPG/WebP cleanly so it fits inside localStorage & reloads reliably
      const img = new Image();
      img.onload = () => {
        const maxW = 320;
        const maxH = 160;
        const scale = Math.min(1, maxW / Math.max(1, img.naturalWidth), maxH / Math.max(1, img.naturalHeight));
        const dw = Math.max(1, Math.round(img.naturalWidth * scale));
        const dh = Math.max(1, Math.round(img.naturalHeight * scale));
        const off = document.createElement('canvas');
        off.width = dw;
        off.height = dh;
        const ctx = off.getContext('2d');
        if (!ctx) {
          onUpdateScreen({ template: 'custom_image', customImageDataUrl: dataUrl });
          return;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(img, 0, 0, dw, dh);
        onUpdateScreen({ template: 'custom_image', customImageDataUrl: off.toDataURL('image/png') });
      };
      img.onerror = () => {
        onUpdateScreen({ template: 'custom_image', customImageDataUrl: dataUrl });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleExportPng = () => {
    if (screenCanvasRef.current) {
      downloadCanvasPng(screenCanvasRef.current, `sayo-o3c-${screen.template}.png`);
    }
  };

  const handleExportBin = () => {
    if (screenCanvasRef.current) {
      const bytes = encodeCanvasToRGB565(screenCanvasRef.current);
      downloadRgb565Bin(bytes, `sayo-o3c-${screen.template}-160x80.bin`);
    }
  };

  return (
    <div className="studio-card rounded-2xl p-6 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[19px] font-semibold tracking-tight">Display Studio — 160×80 IPS</h2>
          <p className="mt-0.5 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
            {subMode === 'screensaver'
              ? 'ANTI BURN-IN SCREENSAVER // CMD 0x23 (SCREENSLEEP)'
              : '0.96" NATIVE COLOR // LIVE 60 FPS & RLE ANIMATIONS'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Sub-mode pill: Main Screen | Screensaver */}
          <div className="flex items-center rounded-lg border border-[var(--border)] bg-[var(--bg-chip)] p-0.5 font-mono text-[11px]">
            <button
              type="button"
              onClick={() => onChangeSubMode('main')}
              className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                subMode === 'main'
                  ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              Main Screen
            </button>
            <button
              type="button"
              onClick={() => onChangeSubMode('screensaver')}
              className={`flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors ${
                subMode === 'screensaver'
                  ? 'bg-[var(--bg-card)] text-[var(--accent)] shadow-sm'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Moon className="h-3 w-3" />
              <span>Screensaver</span>
            </button>
          </div>
        </div>
      </div>

      {/* Large preview */}
      <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg-card-subtle)] p-6">
        <div className="w-full max-w-[360px] overflow-hidden rounded-[4px] border border-black/50 shadow-xl" style={{ aspectRatio: '2 / 1' }}>
          <ScreenCanvas
            profile={profile}
            telemetry={telemetry}
            showGrid={screen.showPixelGrid}
            previewScreensaver={subMode === 'screensaver' ? activeScreensaver : null}
            className="h-full w-full"
          />
        </div>
        {subMode === 'main' && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onUpdateScreen({ showPixelGrid: !screen.showPixelGrid })}
              className={`flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px] transition-colors ${
                screen.showPixelGrid
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
              }`}
            >
              <Grid3X3 className="h-3 w-3" />
              <span>Grid</span>
            </button>
            <button
              type="button"
              onClick={() => onUpdateScreen({ rotation: screen.rotation === 0 ? 180 : 0 })}
              className="flex items-center gap-1 rounded-md border border-[var(--border)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors"
            >
              <RotateCw className="h-3 w-3" />
              <span>{screen.rotation}°</span>
            </button>
          </div>
        )}
      </div>

      {subMode === 'screensaver' ? (
        <div className="space-y-5">
          <div>
            <div className="mb-2.5 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
              Nature Anti Burn-In Themes (Pure Black)
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {SCREENSAVER_LIST.map((ss) => {
                const active = activeScreensaver === ss.id;
                return (
                  <button
                    key={ss.id}
                    type="button"
                    onClick={() => onUpdateScreen({ screensaver: ss.id })}
                    className={`flex flex-col items-start rounded-xl border p-3 text-left transition-all ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border)] bg-[var(--bg-card)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="text-[12.5px] font-semibold text-[var(--text-primary)]">{ss.name}</span>
                      {active && <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />}
                    </div>
                    <span className="mt-1 text-[11px] text-[var(--text-muted)] leading-snug">{ss.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg-card-subtle)] px-3.5 py-3">
            <div>
              <span className="font-mono text-[11px] font-semibold text-[var(--text-primary)]">
                Idle Timeout
              </span>
              <span className="ml-2 text-[11px] text-[var(--text-muted)]">
                Minutes of inactivity before switching to screensaver
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--bg-card)] p-0.5 font-mono text-[10.5px]">
              {timeoutChoices.map((m) => {
                const active = activeTimeout === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onUpdateScreen({ sleepTimeoutMin: m })}
                    className={`rounded px-2.5 py-1 font-medium transition-colors ${
                      active
                        ? 'bg-[var(--accent)] text-white'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {m === 0 ? 'Off' : `${m}m`}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <>
      {/* Template grid */}
      <div>
        <div className="mb-2.5 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
          Built-in Templates
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {TEMPLATES.map((tpl) => {
            const active = screen.template === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => onUpdateScreen({ template: tpl.id })}
                className={`flex flex-col items-start rounded-xl border p-3 text-left transition-all ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border)] bg-[var(--bg-card)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <span className="text-[12.5px] font-semibold text-[var(--text-primary)]">{tpl.name}</span>
                  {active && <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />}
                </div>
                <span className="mt-1 text-[11px] text-[var(--text-muted)] leading-snug">{tpl.desc}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Customization controls */}
      <div className="grid gap-4 border-t border-[var(--border)] pt-5 sm:grid-cols-2">
        <div>
          <label htmlFor="gamer-tag" className="mb-1.5 block font-mono text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
            Gamer Tag / Text
          </label>
          <input
            id="gamer-tag"
            type="text"
            maxLength={14}
            value={screen.gamerTag}
            onChange={(e) => onUpdateScreen({ gamerTag: e.target.value })}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg-card-subtle)] px-3 py-2 font-mono text-[12.5px] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
          />
        </div>

        <div>
          <span className="mb-1.5 block font-mono text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
            IPS Accent Color
          </span>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {ACCENT_SWATCHES.map((sw) => (
              <button
                key={sw.hex}
                type="button"
                aria-label={sw.name}
                onClick={() => onUpdateScreen({ accentColor: sw.hex })}
                className={`h-7 w-7 rounded-md border transition-transform hover:scale-105 ${
                  screen.accentColor.toUpperCase() === sw.hex ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg-card)]' : 'border-black/20'
                }`}
                style={{ backgroundColor: sw.hex }}
              />
            ))}
            <label className="flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--bg-card-subtle)] px-2 py-1 font-mono text-[10.5px] cursor-pointer">
              <input
                type="color"
                aria-label="Custom IPS accent color"
                value={screen.accentColor}
                onChange={(e) => onUpdateScreen({ accentColor: e.target.value })}
                className="h-5 w-5 cursor-pointer rounded border-0 bg-transparent p-0"
              />
              <span className="uppercase">{screen.accentColor}</span>
            </label>
          </div>
        </div>
      </div>

      {/* Panel pixel color order toggle (fixes orange appearing blue on some panels) */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg-card-subtle)] px-3.5 py-2.5">
        <div>
          <span className="font-mono text-[11px] font-semibold text-[var(--text-primary)]">
            Display Color Order
          </span>
          <span className="ml-2 text-[11px] text-[var(--text-muted)]">
            Switch if orange &amp; blue look swapped on your O3C
          </span>
        </div>
        <div className="flex items-center rounded-md border border-[var(--border)] bg-[var(--bg-card)] p-0.5 font-mono text-[10.5px]">
          {(['rgb565', 'bgr565'] as const).map((ord) => {
            const active = (screen.colorOrder || 'rgb565') === ord;
            return (
              <button
                key={ord}
                type="button"
                onClick={() => onUpdateScreen({ colorOrder: ord })}
                className={`rounded px-2.5 py-1 uppercase font-medium transition-colors ${
                  active ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {ord}
              </button>
            );
          })}
        </div>
      </div>

      {/* Brightness + upload */}
      <div className="grid gap-4 sm:grid-cols-2 items-center">
        <div>
          <div className="mb-1.5 flex items-center justify-between font-mono text-[11px]">
            <span className="text-[var(--text-muted)] uppercase tracking-wider">IPS Brightness</span>
            <span className="text-[var(--text-primary)] font-medium">{screen.brightness}%</span>
          </div>
          <input
            type="range"
            min={10}
            max={100}
            step={5}
            value={screen.brightness}
            onChange={(e) => onUpdateScreen({ brightness: Number(e.target.value) })}
            className="studio-slider"
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-card-subtle)] px-3 py-2 text-[12px] font-medium text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Upload PNG / GIF</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/gif,image/webp"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
          {screen.template === 'custom_image' && (
            <button
              type="button"
              onClick={() => onUpdateScreen({ customImageFit: screen.customImageFit === 'cover' ? 'contain' : 'cover' })}
              className="rounded-lg border border-[var(--border)] px-2.5 py-2 font-mono text-[10.5px] uppercase text-[var(--text-secondary)] hover:border-[var(--border-strong)]"
            >
              {screen.customImageFit}
            </button>
          )}
        </div>
      </div>
        </>
      )}

      {/* Actions */}
      <div className="space-y-3 border-t border-[var(--border)] pt-5">
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={flashProgress !== null}
            onClick={onToggleStream}
            title="Stream this 160×80 frame live to your O3C over USB-C (auto-refreshes past the ~1s watchdog). Click again to stop and restore the native screen."
            className={`relative flex flex-1 min-w-[170px] items-center justify-center gap-2 overflow-hidden rounded-lg px-4 py-2.5 text-[13px] font-semibold transition-colors disabled:opacity-90 ${
              liveStreaming
                ? 'border border-emerald-500 bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/20'
                : 'bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)]'
            }`}
          >
            {flashProgress !== null && (
              <span className="absolute inset-y-0 left-0 bg-black/20 transition-all duration-100" style={{ width: `${flashProgress}%` }} />
            )}
            <Radio className={`relative h-4 w-4 ${liveStreaming ? 'animate-pulse' : ''}`} />
            <span className="relative flex items-center gap-1.5">
              {flashProgress !== null ? (
                `Starting… ${flashProgress}%`
              ) : liveStreaming ? (
                <>
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                  Stop Stream
                </>
              ) : (
                'Stream to O3C'
              )}
            </span>
          </button>

          <button
            type="button"
            disabled={saveScreenProgress !== null}
            onClick={onSavePermanentScreen}
            title="Uploads your custom image/template (or native 60 FPS Bongo Cat, Travel Bars, Clock) permanently into O3C flash so it stays even unplugged"
            className="relative flex items-center justify-center gap-1.5 overflow-hidden rounded-lg border border-[var(--border-strong)] bg-[var(--bg-card)] px-4 py-2.5 font-mono text-[11.5px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-80 transition-colors"
          >
            {saveScreenProgress !== null && (
              <span className="absolute inset-y-0 left-0 bg-[var(--accent)]/20 transition-all duration-100" style={{ width: `${saveScreenProgress}%` }} />
            )}
            <Save className="relative h-3.5 w-3.5" />
            <span className="relative">
              {saveScreenProgress !== null ? `Saving… ${saveScreenProgress}%` : 'Save to Flash'}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <p className="flex-1 min-w-[220px] text-[11px] text-[var(--text-muted)]">
            <strong className="text-[var(--text-secondary)]">Stream to O3C</strong> previews the active screen live. <strong className="text-[var(--text-secondary)]">Save to Flash</strong> writes both your animated/live Main Screen and nature Screensaver permanently to O3C flash.
          </p>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleExportPng}
              className="flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--bg-chip)] px-2.5 py-1 font-mono text-[10.5px] font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors"
            >
              <Download className="h-3 w-3" />
              <span>PNG</span>
            </button>
            <button
              type="button"
              onClick={handleExportBin}
              className="flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--bg-chip)] px-2.5 py-1 font-mono text-[10.5px] font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors"
            >
              <Download className="h-3 w-3" />
              <span>.bin</span>
            </button>
          </div>
        </div>

        {!isHighSpeed && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] text-[var(--text-primary)]">
            USB is in <strong>1000Hz (64B)</strong> mode after factory reset. Switch USB speed back to <strong>8000Hz</strong> in the O3C menu for fast 12+ FPS streaming — or click <strong>Save to Flash</strong> for smooth 60 FPS native widgets!
          </div>
        )}
      </div>
    </div>
  );
};
