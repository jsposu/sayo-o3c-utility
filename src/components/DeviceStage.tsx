import React, { useRef, useState } from 'react';
import { Camera, RotateCcw } from 'lucide-react';
import type { KeyId, Profile, TabId, TelemetrySnapshot, ThemeMode } from '../types';
import { ScreenCanvas } from './ScreenCanvas';

interface DeviceStageProps {
  theme: ThemeMode;
  profile: Profile;
  telemetry: TelemetrySnapshot;
  selectedKey: KeyId | 'ALL';
  onSelectKey: (k: KeyId) => void;
  onNavigateTab: (tab: TabId) => void;
  onPressKey: (k: KeyId) => void;
  onReleaseKey: (k: KeyId) => void;
  onManualDepth: (k: KeyId, depthMm: number | null) => void;
  customPhotoUrl: string | null;
  onUploadCustomPhoto: (url: string) => void;
  onResetCustomPhoto: () => void;
  onResetCounters: () => void;
  screenCanvasRef: React.MutableRefObject<HTMLCanvasElement | null>;
  hardwareConnected: boolean;
  tareEnabled: boolean;
  onToggleTare: () => void;
  hasRestOffset: boolean;
}

// Measured exact normalized % bounds of public/assets/sayo-o3c-black.png (469x498)
const PHOTO_BOUNDS = {
  aspect: '469 / 498',
  screen: { left: 50.53, top: 41.16, width: 29.0, height: 15.66 },
  knob: { left: 14.93, top: 39.96, width: 21.54, height: 20.28 },
  keys: {
    K1: { left: 10.45, top: 69.28, width: 22.17, height: 19.68 },
    K2: { left: 37.53, top: 69.28, width: 21.11, height: 19.68 },
    K3: { left: 66.74, top: 69.28, width: 22.39, height: 19.68 },
  } as Record<KeyId, { left: number; top: number; width: number; height: number }>,
};

const KEY_IDS: KeyId[] = ['K1', 'K2', 'K3'];

export const DeviceStage: React.FC<DeviceStageProps> = ({
  theme,
  profile,
  telemetry,
  selectedKey,
  onSelectKey,
  onNavigateTab,
  onPressKey,
  onReleaseKey,
  onManualDepth,
  customPhotoUrl,
  onUploadCustomPhoto,
  onResetCustomPhoto,
  onResetCounters,
  screenCanvasRef,
  hardwareConnected,
  tareEnabled,
  onToggleTare,
  hasRestOffset,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [draggingBar, setDraggingBar] = useState<KeyId | null>(null);

  const imgSrc = customPhotoUrl || `${import.meta.env.BASE_URL}assets/sayo-o3c-black.png`;
  const isCustomPhoto = Boolean(customPhotoUrl);

  // Compute subtle ambient RGB glow color
  const anyPressed = telemetry.keys.K1.pressed || telemetry.keys.K2.pressed || telemetry.keys.K3.pressed;
  const rgbVisible = profile.rgb.mode !== 'off' && profile.rgb.brightness > 0;
  const rgbOpacity = rgbVisible
    ? Math.min(
        0.55,
        (profile.rgb.brightness / 100) * (profile.rgb.mode === 'reactive' ? (anyPressed ? 0.55 : 0.08) : 0.38)
      )
    : 0;
  const rgbColor =
    profile.rgb.mode === 'rainbow' ? '#FF4D00' : profile.rgb.color || '#FF4D00';

  const handlePhotoFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUploadCustomPhoto(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const updateBarDepthFromPointer = (id: KeyId, clientY: number, el: HTMLDivElement) => {
    const rect = el.getBoundingClientRect();
    const ratio = (clientY - rect.top) / rect.height;
    const depth = Math.max(0, Math.min(4.0, (1 - ratio) * 4.0));
    onManualDepth(id, depth);
  };

  return (
    <section className="studio-card flex flex-col overflow-hidden rounded-2xl">
      {/* Top Studio Stage */}
      <div
        className="relative flex min-h-[380px] flex-1 items-center justify-center overflow-hidden sm:min-h-[430px]"
        style={{ background: 'var(--bg-stage-radial)' }}
      >
        {/* Subtle studio camera/upload control */}
        <div className="absolute right-3.5 top-3.5 z-20 flex items-center gap-1.5">
          {isCustomPhoto && (
            <button
              type="button"
              onClick={onResetCustomPhoto}
              className="flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--bg-card)]/90 px-2.5 py-1 font-mono text-[10px] font-medium text-[var(--text-secondary)] backdrop-blur hover:text-[var(--text-primary)]"
              title="Restore studio photo"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Restore</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--bg-card)]/90 px-2.5 py-1 font-mono text-[10px] font-medium text-[var(--text-secondary)] backdrop-blur hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors"
            title="Upload a real photo of your own SayoDevice O3C"
          >
            <Camera className="h-3 w-3" />
            <span>My photo</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handlePhotoFile(e.target.files?.[0])}
          />
        </div>

        {/* Live subtle KPS badge in top-left */}
        <div className="absolute left-3.5 top-3.5 z-20 flex items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--bg-card)]/85 px-2.5 py-1 font-mono text-[10px] text-[var(--text-secondary)] backdrop-blur">
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
          <span>KPS {Math.round(telemetry.kps)}</span>
          <span className="opacity-35">|</span>
          <button
            type="button"
            onClick={onResetCounters}
            className="hover:text-[var(--accent)] transition-colors"
            title="Reset counter"
          >
            MAX {Math.round(telemetry.maxKps)}
          </button>
        </div>

        {/* Main centered device photo stage */}
        <div className="relative flex h-full w-full items-start justify-center px-6 pb-20">
          {/* Photo + live overlays + SVG callouts locked in ONE shared coordinate box! */}
          <div
            className={`relative select-none ${isCustomPhoto ? 'mt-8 max-w-[420px] w-full' : 'w-[280px] sm:w-[300px] xl:w-[348px]'}`}
            style={isCustomPhoto ? undefined : { aspectRatio: PHOTO_BOUNDS.aspect }}
          >
            {/* Subtle ambient studio shadow under the chassis */}
            {!isCustomPhoto && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-[8%] top-[35%] h-[63%] w-[84%] rounded-[26px]"
                style={{
                  boxShadow:
                    theme === 'dark'
                      ? '0 32px 60px -12px rgba(0,0,0,0.85), 0 0 0 1px rgba(255,255,255,0.03)'
                      : '0 26px 46px -14px rgba(0,0,0,0.28)',
                }}
              />
            )}

            {/* Real matte-black SayoDevice O3C photograph */}
            <img
              src={imgSrc}
              alt="Real matte-black SayoDevice O3C"
              draggable={false}
              className={`relative z-0 block w-full ${
                isCustomPhoto ? 'h-auto rounded-xl object-contain shadow-xl' : 'h-full object-contain'
              }`}
            />

            {/* Technical callout lines + clickable labels anchored directly to photo % coordinates */}
            {!isCustomPhoto && (
              <svg
                className="pointer-events-none absolute inset-0 z-20 hidden overflow-visible sm:block"
                viewBox="0 0 100 106"
              >
                {/* Knob leader (top-left outside chassis) */}
                <polyline
                  points="-8,26 6,26 19,46"
                  fill="none"
                  stroke="var(--callout-line)"
                  strokeWidth="0.42"
                  strokeOpacity="0.82"
                />
                <circle cx="19" cy="46" r="1.0" fill="var(--callout-line)" />
                <text
                  x="-11"
                  y="27.5"
                  textAnchor="end"
                  onClick={() => onNavigateTab('keybinds')}
                  className="pointer-events-auto cursor-pointer font-mono transition-colors hover:fill-[var(--accent)]"
                  fill="var(--text-primary)"
                  fontSize="4.1"
                  fontWeight="500"
                >
                  Knob
                </text>

                {/* Display leader (orange accent, top-right corner of bezel so text isn't covered) */}
                <polyline
                  points="103,26 93,26 78.5,44.5"
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="0.46"
                />
                <circle cx="78.5" cy="44.5" r="1.05" fill="var(--accent)" />
                <text
                  x="106"
                  y="27.5"
                  textAnchor="start"
                  onClick={() => onNavigateTab('display')}
                  className="pointer-events-auto cursor-pointer font-mono transition-colors hover:fill-[var(--accent)]"
                  fill="var(--text-primary)"
                  fontSize="4.0"
                  fontWeight="500"
                >
                  IPS 160×80
                </text>

                {/* K1 leader (cleanly down-left outside chassis) */}
                <polyline
                  points="-6,108 6,108 21.5,84"
                  fill="none"
                  stroke="var(--callout-line)"
                  strokeWidth="0.42"
                  strokeOpacity="0.82"
                />
                <circle cx="21.5" cy="84" r="1.0" fill="var(--callout-line)" />
                <text
                  x="-9"
                  y="109.5"
                  textAnchor="end"
                  onClick={() => onSelectKey('K1')}
                  className="pointer-events-auto cursor-pointer font-mono transition-colors hover:fill-[var(--accent)]"
                  fill={selectedKey === 'K1' ? 'var(--accent)' : 'var(--text-primary)'}
                  fontSize="4.4"
                  fontWeight="600"
                >
                  K1
                </text>

                {/* K2 leader (straight down centered below chassis) */}
                <line
                  x1="50"
                  y1="84"
                  x2="50"
                  y2="112"
                  stroke="var(--callout-line)"
                  strokeWidth="0.42"
                  strokeOpacity="0.82"
                />
                <circle cx="50" cy="84" r="1.0" fill="var(--callout-line)" />
                <text
                  x="50"
                  y="119"
                  textAnchor="middle"
                  onClick={() => onSelectKey('K2')}
                  className="pointer-events-auto cursor-pointer font-mono transition-colors hover:fill-[var(--accent)]"
                  fill={selectedKey === 'K2' ? 'var(--accent)' : 'var(--text-primary)'}
                  fontSize="4.4"
                  fontWeight="600"
                >
                  K2
                </text>

                {/* K3 leader (cleanly down-right outside chassis) */}
                <polyline
                  points="106,108 94,108 78.5,84"
                  fill="none"
                  stroke="var(--callout-line)"
                  strokeWidth="0.42"
                  strokeOpacity="0.82"
                />
                <circle cx="78.5" cy="84" r="1.0" fill="var(--callout-line)" />
                <text
                  x="109"
                  y="109.5"
                  textAnchor="start"
                  onClick={() => onSelectKey('K3')}
                  className="pointer-events-auto cursor-pointer font-mono transition-colors hover:fill-[var(--accent)]"
                  fill={selectedKey === 'K3' ? 'var(--accent)' : 'var(--text-primary)'}
                  fontSize="4.4"
                  fontWeight="600"
                >
                  K3
                </text>
              </svg>
            )}

            {/* Live RGB ambient halo around key row */}
            {!isCustomPhoto && rgbVisible && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute z-[1] rounded-2xl blur-md transition-opacity duration-200"
                style={{
                  left: '11%',
                  top: '70%',
                  width: '78%',
                  height: '20%',
                  background:
                    profile.rgb.mode === 'rainbow'
                      ? 'linear-gradient(90deg, #ff4d00, #f59e0b, #22c55e, #00d1ff, #a855f7)'
                      : rgbColor,
                  opacity: rgbOpacity,
                  mixBlendMode: 'screen',
                }}
              />
            )}

            {/* Live 160x80 IPS Canvas mounted directly inside the real glass bezel */}
            {!isCustomPhoto && (
              <button
                type="button"
                onClick={() => onNavigateTab('display')}
                title="Open 160×80 display editor"
                className="group absolute z-[5] overflow-hidden rounded-[2px] border border-black/40 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                style={{
                  left: `${PHOTO_BOUNDS.screen.left}%`,
                  top: `${PHOTO_BOUNDS.screen.top}%`,
                  width: `${PHOTO_BOUNDS.screen.width}%`,
                  height: `${PHOTO_BOUNDS.screen.height}%`,
                }}
              >
                <ScreenCanvas
                  profile={profile}
                  telemetry={telemetry}
                  canvasRef={screenCanvasRef}
                  className="h-full w-full"
                />
                <span className="pointer-events-none absolute inset-0 ring-0 ring-[var(--accent)] transition group-hover:ring-1" />
              </button>
            )}

            {/* Interactive Knob hotspot */}
            {!isCustomPhoto && (
              <button
                type="button"
                onClick={() => onNavigateTab('keybinds')}
                title="Configure rotary knob"
                className="absolute z-[5] rounded-full transition hover:ring-2 hover:ring-[var(--accent)]/60 focus:outline-none"
                style={{
                  left: `${PHOTO_BOUNDS.knob.left}%`,
                  top: `${PHOTO_BOUNDS.knob.top}%`,
                  width: `${PHOTO_BOUNDS.knob.width}%`,
                  height: `${PHOTO_BOUNDS.knob.height}%`,
                }}
              />
            )}

            {/* Interactive K1 / K2 / K3 hotspots (click to select, hold to test press!) */}
            {!isCustomPhoto &&
              KEY_IDS.map((id) => {
                const box = PHOTO_BOUNDS.keys[id];
                const t = telemetry.keys[id];
                const selected = selectedKey === id;
                const scale = t.pressed ? 0.96 : 1;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectKey(id)}
                    onPointerDown={() => onPressKey(id)}
                    onPointerUp={() => onReleaseKey(id)}
                    onPointerLeave={() => onReleaseKey(id)}
                    title={`${id} (${profile.keys[id].binding}) — Hold to test press`}
                    className={`absolute z-[6] rounded-[8px] transition-all duration-75 focus:outline-none ${
                      selected
                        ? 'ring-2 ring-[var(--accent)]/85'
                        : 'hover:ring-1 hover:ring-[var(--accent)]/50'
                    }`}
                    style={{
                      left: `${box.left}%`,
                      top: `${box.top}%`,
                      width: `${box.width}%`,
                      height: `${box.height}%`,
                      transform: `scale(${scale})`,
                      background: t.pressed ? 'rgba(255, 77, 0, 0.16)' : 'transparent',
                      boxShadow: t.pressed
                        ? `0 0 18px 2px ${profile.rgb.mode === 'off' ? 'rgba(255,77,0,0.28)' : `${rgbColor}66`}`
                        : undefined,
                    }}
                  />
                );
              })}

            {/* Hidden screen canvas ref mount if user replaced photo */}
            {isCustomPhoto && (
              <div className="hidden">
                <ScreenCanvas profile={profile} telemetry={telemetry} canvasRef={screenCanvasRef} />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom 3-Channel Real-Time Travel Telemetry (matching Template 2!) */}
      <div className="border-t border-[var(--border)] bg-[var(--bg-card)] px-6 py-5 sm:px-7">
        <div className="grid grid-cols-[50px_1fr] gap-4 items-stretch">
          {/* Y-axis millimeter ticks */}
          <div className="flex h-[126px] flex-col justify-between pr-1 text-right font-mono text-[10px] text-[var(--text-muted)]">
            <span>4.0 mm</span>
            <span>3.0 mm</span>
            <span>2.0 mm</span>
            <span>1.0 mm</span>
            <span>0.0 mm</span>
          </div>

          {/* 3 vertical bars (K1, K2, K3) */}
          <div className="relative grid grid-cols-3 gap-6 sm:gap-10">
            {/* Background guide gridlines */}
            <div className="pointer-events-none absolute inset-x-0 top-0 flex h-[126px] flex-col justify-between">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="w-full border-t border-[var(--border)]/70" />
              ))}
            </div>

            {KEY_IDS.map((id) => {
              const t = telemetry.keys[id];
              const cfg = profile.keys[id];
              const fillPct = Math.max(0, Math.min(100, (t.depthMm / 4.0) * 100));
              const actPct = Math.max(0, Math.min(100, (cfg.actuationMm / 4.0) * 100));
              const isSelected = selectedKey === id || selectedKey === 'ALL';

              return (
                <div key={id} className="relative z-10 flex flex-col items-center">
                  {/* Interactive bar column (hold/drag to sweep exact mm!) */}
                  <div
                    role="slider"
                    aria-label={`${id} travel depth`}
                    aria-valuemin={0}
                    aria-valuemax={4}
                    aria-valuenow={Number(t.depthMm.toFixed(2))}
                    tabIndex={0}
                    onClick={() => onSelectKey(id)}
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      setDraggingBar(id);
                      updateBarDepthFromPointer(id, e.clientY, e.currentTarget);
                    }}
                    onPointerMove={(e) => {
                      if (draggingBar === id) {
                        updateBarDepthFromPointer(id, e.clientY, e.currentTarget);
                      }
                    }}
                    onPointerUp={() => {
                      setDraggingBar(null);
                      onManualDepth(id, null);
                    }}
                    className={`relative h-[126px] w-full max-w-[96px] cursor-ns-resize overflow-hidden rounded-lg border transition-colors ${
                      t.pressed
                        ? 'border-[var(--accent)]'
                        : isSelected && selectedKey !== 'ALL'
                          ? 'border-[var(--border-strong)]'
                          : 'border-[var(--border)]'
                    }`}
                    style={{ backgroundColor: 'var(--bar-track)' }}
                    title="Drag up/down to test Rapid Trigger in mm"
                  >
                    {/* Live orange depth fill */}
                    <div
                      className="absolute inset-x-0 bottom-0 transition-[height] duration-75"
                      style={{
                        height: `${fillPct}%`,
                        backgroundColor: t.pressed ? 'var(--accent)' : 'rgba(255, 77, 0, 0.55)',
                      }}
                    />

                    {/* Actuation threshold marker line */}
                    <div
                      className="pointer-events-none absolute inset-x-0 border-t border-dashed border-[var(--text-primary)]/45"
                      style={{ bottom: `${actPct}%` }}
                    />
                  </div>

                  {/* Label + live mm readout */}
                  <button
                    type="button"
                    onClick={() => onSelectKey(id)}
                    className="mt-2.5 flex items-baseline gap-2 font-mono text-[12px] transition-colors"
                  >
                    <span className={`font-semibold ${selectedKey === id ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'}`}>
                      {id}
                    </span>
                    <span className={t.depthMm > 0.01 ? 'font-semibold text-[var(--accent)]' : 'text-[var(--text-muted)]'}>
                      {t.depthMm.toFixed(2)} mm
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-2 text-[11px] text-[var(--text-muted)] font-mono">
          <div className="flex flex-wrap items-center gap-2.5">
            {hardwareConnected ? (
              <span className="flex items-center gap-1.5 text-emerald-500 font-semibold">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                LIVE HALL SENSOR (0x15)
              </span>
            ) : (
              <span>
                Live test: press{' '}
                <strong className="text-[var(--text-secondary)]">
                  {profile.keys.K1.label} · {profile.keys.K2.label} · {profile.keys.K3.label}
                </strong>{' '}
                or drag the bars
              </span>
            )}
            {hardwareConnected && (
              <button
                type="button"
                onClick={onToggleTare}
                title="Subtract resting offset visually (does NOT modify device calibration). If a key rests > 0.30 mm, recalibrate it in the O3C menu."
                className={`rounded border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                  tareEnabled
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : hasRestOffset
                      ? 'border-amber-500/60 text-amber-500 hover:bg-amber-500/10'
                      : 'border-[var(--border)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                {tareEnabled ? 'Tare ON (relative)' : hasRestOffset ? 'Tare Rest (offset!)' : 'Tare Rest'}
              </button>
            )}
          </div>
          <span>
            RT: {profile.keys.K1.rtEnabled ? `${profile.keys.K1.rtPressMm.toFixed(2)}/${profile.keys.K1.rtReleaseMm.toFixed(2)} mm` : 'OFF'}
          </span>
        </div>
      </div>
    </section>
  );
};
