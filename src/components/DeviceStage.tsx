import React, { useState } from 'react';
import type { KeyId, Profile, ScreensaverId, TabId, TelemetrySnapshot, ThemeMode } from '../types';
import { ScreenCanvas } from './ScreenCanvas';

interface DeviceStageProps {
  theme: ThemeMode;
  profile: Profile;
  telemetry: TelemetrySnapshot;
  selectedKeys: KeyId[];
  onToggleKey: (k: KeyId) => void;
  onNavigateTab: (tab: TabId) => void;
  onPressKey: (k: KeyId) => void;
  onReleaseKey: (k: KeyId) => void;
  onManualDepth: (k: KeyId, depthMm: number | null) => void;
  onResetCounters: () => void;
  screenCanvasRef: React.MutableRefObject<HTMLCanvasElement | null>;
  previewScreensaver?: ScreensaverId | null;
  tareEnabled: boolean;
  onToggleTare: () => void;
  hasRestOffset: boolean;
}

// Pixel-verified normalized % bounds of public/assets/sayo-o3c-black.png (469x498)
const PHOTO_BOUNDS = {
  aspect: '469 / 498',
  screen: { left: 50.9, top: 42.9, width: 28.1, height: 13.5 },
  knob: { left: 14.0, top: 39.6, width: 21.5, height: 20.3 },
  keys: {
    K1: { left: 12.8, top: 68.5, width: 22.6, height: 20.8 },
    K2: { left: 38.6, top: 68.5, width: 22.6, height: 20.8 },
    K3: { left: 64.4, top: 68.5, width: 22.6, height: 20.8 },
  } as Record<KeyId, { left: number; top: number; width: number; height: number }>,
};

const KEY_IDS: KeyId[] = ['K1', 'K2', 'K3'];

export const DeviceStage: React.FC<DeviceStageProps> = ({
  theme,
  profile,
  telemetry,
  selectedKeys,
  onToggleKey,
  onNavigateTab,
  onPressKey,
  onReleaseKey,
  onManualDepth,
  onResetCounters,
  screenCanvasRef,
  previewScreensaver = null,
  tareEnabled,
  onToggleTare,
  hasRestOffset,
}) => {
  const [draggingBar, setDraggingBar] = useState<KeyId | null>(null);
  const [hoveredKey, setHoveredKey] = useState<KeyId | null>(null);

  const imgSrc = `${import.meta.env.BASE_URL}assets/sayo-o3c-black.png`;

  // Show orange indicator ONLY on hover or when specifically selected (not default all-3 state)
  const isKeyHighlighted = (id: KeyId) =>
    hoveredKey === id || (selectedKeys.length < 3 && selectedKeys.includes(id));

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
          {/* Photo + live overlays + SVG callouts locked in ONE shared coordinate box */}
          <div
            className="relative w-[280px] select-none sm:w-[300px] xl:w-[348px]"
            style={{ aspectRatio: PHOTO_BOUNDS.aspect }}
          >
            {/* Subtle ambient studio shadow under the chassis */}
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

            {/* Real matte-black SayoDevice O3C photograph */}
            <img
              src={imgSrc}
              alt="Real matte-black SayoDevice O3C"
              draggable={false}
              className="relative z-0 block h-full w-full object-contain"
            />

            {/* Technical callout lines for K1, K2, K3 ONLY */}
            <svg
              className="pointer-events-none absolute inset-0 z-20 hidden overflow-visible sm:block"
              viewBox="0 0 100 106"
            >
              {/* K1 leader */}
              <polyline
                points="-6,108 6,108 24.1,83.6"
                fill="none"
                stroke={isKeyHighlighted('K1') ? 'var(--accent)' : 'var(--callout-line)'}
                strokeWidth="0.45"
                strokeOpacity={isKeyHighlighted('K1') ? '1' : '0.72'}
              />
              <circle
                cx="24.1"
                cy="83.6"
                r="1.05"
                fill={isKeyHighlighted('K1') ? 'var(--accent)' : 'var(--callout-line)'}
              />
              <text
                x="-9"
                y="109.5"
                textAnchor="end"
                onClick={() => onToggleKey('K1')}
                onPointerEnter={() => setHoveredKey('K1')}
                onPointerLeave={() => setHoveredKey((prev) => (prev === 'K1' ? null : prev))}
                className="pointer-events-auto cursor-pointer font-mono transition-colors hover:fill-[var(--accent)]"
                fill={isKeyHighlighted('K1') ? 'var(--accent)' : 'var(--text-primary)'}
                fontSize="4.4"
                fontWeight="600"
              >
                K1
              </text>

              {/* K2 leader */}
              <line
                x1="49.9"
                y1="83.6"
                x2="49.9"
                y2="112"
                stroke={isKeyHighlighted('K2') ? 'var(--accent)' : 'var(--callout-line)'}
                strokeWidth="0.45"
                strokeOpacity={isKeyHighlighted('K2') ? '1' : '0.72'}
              />
              <circle
                cx="49.9"
                cy="83.6"
                r="1.05"
                fill={isKeyHighlighted('K2') ? 'var(--accent)' : 'var(--callout-line)'}
              />
              <text
                x="49.9"
                y="119"
                textAnchor="middle"
                onClick={() => onToggleKey('K2')}
                onPointerEnter={() => setHoveredKey('K2')}
                onPointerLeave={() => setHoveredKey((prev) => (prev === 'K2' ? null : prev))}
                className="pointer-events-auto cursor-pointer font-mono transition-colors hover:fill-[var(--accent)]"
                fill={isKeyHighlighted('K2') ? 'var(--accent)' : 'var(--text-primary)'}
                fontSize="4.4"
                fontWeight="600"
              >
                K2
              </text>

              {/* K3 leader */}
              <polyline
                points="106,108 94,108 75.7,83.6"
                fill="none"
                stroke={isKeyHighlighted('K3') ? 'var(--accent)' : 'var(--callout-line)'}
                strokeWidth="0.45"
                strokeOpacity={isKeyHighlighted('K3') ? '1' : '0.72'}
              />
              <circle
                cx="75.7"
                cy="83.6"
                r="1.05"
                fill={isKeyHighlighted('K3') ? 'var(--accent)' : 'var(--callout-line)'}
              />
              <text
                x="109"
                y="109.5"
                textAnchor="start"
                onClick={() => onToggleKey('K3')}
                onPointerEnter={() => setHoveredKey('K3')}
                onPointerLeave={() => setHoveredKey((prev) => (prev === 'K3' ? null : prev))}
                className="pointer-events-auto cursor-pointer font-mono transition-colors hover:fill-[var(--accent)]"
                fill={isKeyHighlighted('K3') ? 'var(--accent)' : 'var(--text-primary)'}
                fontSize="4.4"
                fontWeight="600"
              >
                K3
              </text>
            </svg>

            {/* Live RGB ambient halo around key row */}
            {rgbVisible && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute z-[1] rounded-2xl blur-md transition-opacity duration-200"
                style={{
                  left: '12%',
                  top: '70%',
                  width: '76%',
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

            {/* Live 160x80 IPS Canvas recessed inside the physical bezel cavity */}
            <button
              type="button"
              onClick={() => onNavigateTab('display')}
              title="Open 160×80 display editor"
              className="group absolute z-[5] overflow-hidden rounded-[3px] border border-transparent bg-black hover:border-[var(--accent)] focus:outline-none transition-colors"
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
                previewScreensaver={previewScreensaver}
                canvasRef={screenCanvasRef}
                className="h-full w-full"
              />
              {/* Recessed bezel depth shadow + subtle glass sheen */}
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
            </button>

            {/* Interactive Knob hotspot */}
            <button
              type="button"
              onClick={() => onNavigateTab('keybinds')}
              title="Configure rotary knob"
              className="absolute z-[5] rounded-full border-2 border-transparent hover:border-[var(--accent)] focus:outline-none transition-colors"
              style={{
                left: `${PHOTO_BOUNDS.knob.left}%`,
                top: `${PHOTO_BOUNDS.knob.top}%`,
                width: `${PHOTO_BOUNDS.knob.width}%`,
                height: `${PHOTO_BOUNDS.knob.height}%`,
              }}
            />

            {/* Interactive K1 / K2 / K3 hotspots (orange border ONLY on hover or individual selection) */}
            {KEY_IDS.map((id) => {
              const box = PHOTO_BOUNDS.keys[id];
              const t = telemetry.keys[id];
              const highlighted = isKeyHighlighted(id);
              const scale = t.pressed ? 0.96 : 1;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onToggleKey(id)}
                  onPointerEnter={() => setHoveredKey(id)}
                  onPointerDown={() => onPressKey(id)}
                  onPointerUp={() => onReleaseKey(id)}
                  onPointerLeave={() => {
                    setHoveredKey((prev) => (prev === id ? null : prev));
                    onReleaseKey(id);
                  }}
                  title={`${id} (${profile.keys[id].binding}) — Click to toggle selection, hold to test press`}
                  className="absolute z-[6] rounded-[9px] border-2 transition-all duration-75 focus:outline-none"
                  style={{
                    left: `${box.left}%`,
                    top: `${box.top}%`,
                    width: `${box.width}%`,
                    height: `${box.height}%`,
                    borderColor: highlighted ? 'var(--accent)' : 'transparent',
                    transform: `scale(${scale})`,
                    background: t.pressed ? 'rgba(255, 77, 0, 0.16)' : 'transparent',
                    boxShadow: t.pressed
                      ? `0 0 18px 2px ${profile.rgb.mode === 'off' ? 'rgba(255,77,0,0.28)' : `${rgbColor}66`}`
                      : undefined,
                  }}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom 3-Channel Real-Time Travel Telemetry */}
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
              const isHighlighted = isKeyHighlighted(id);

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
                    onClick={() => onToggleKey(id)}
                    onPointerEnter={() => setHoveredKey(id)}
                    onPointerLeave={() => setHoveredKey((prev) => (prev === id ? null : prev))}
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
                    className="relative h-[126px] w-full max-w-[96px] cursor-ns-resize overflow-hidden rounded-lg border transition-colors"
                    style={{
                      backgroundColor: 'var(--bar-track)',
                      borderColor: t.pressed || isHighlighted ? 'var(--accent)' : 'var(--border)',
                    }}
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
                    onClick={() => onToggleKey(id)}
                    onPointerEnter={() => setHoveredKey(id)}
                    onPointerLeave={() => setHoveredKey((prev) => (prev === id ? null : prev))}
                    className="mt-2.5 flex items-baseline gap-2 font-mono text-[12px] transition-colors"
                  >
                    <span className={`font-semibold ${isHighlighted ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'}`}>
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
            <span className="flex items-center gap-1.5 text-emerald-500 font-semibold">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              LIVE HALL SENSOR (0x15)
            </span>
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
          </div>
          <span>
            {profile.keys.K1.label} · {profile.keys.K2.label} · {profile.keys.K3.label}
          </span>
        </div>
      </div>
    </section>
  );
};
