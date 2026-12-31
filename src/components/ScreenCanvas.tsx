import React, { useEffect, useRef } from 'react';
import type { Profile, ScreensaverId, TelemetrySnapshot } from '../types';
import { renderScreenFrame, SCREEN_H, SCREEN_W } from '../utils/screenRenderer';
import { renderScreensaverFrame } from '../utils/screensaverRenderer';

interface ScreenCanvasProps {
  profile: Profile;
  telemetry: TelemetrySnapshot;
  className?: string;
  showGrid?: boolean;
  previewScreensaver?: ScreensaverId | null;
  canvasRef?: React.MutableRefObject<HTMLCanvasElement | null>;
}

export const ScreenCanvas: React.FC<ScreenCanvasProps> = ({
  profile,
  telemetry,
  className = '',
  showGrid = false,
  previewScreensaver = null,
  canvasRef,
}) => {
  const internalRef = useRef<HTMLCanvasElement | null>(null);
  const profileRef = useRef(profile);
  const telemetryRef = useRef(telemetry);
  const screensaverRef = useRef<ScreensaverId | null>(previewScreensaver);
  const imgRef = useRef<HTMLImageElement | null>(null);

  profileRef.current = profile;
  telemetryRef.current = telemetry;
  screensaverRef.current = previewScreensaver;

  useEffect(() => {
    const url = profile.screen.customImageDataUrl;
    if (!url) {
      imgRef.current = null;
      return;
    }
    const img = new Image();
    img.src = url;
    imgRef.current = img;
  }, [profile.screen.customImageDataUrl]);

  useEffect(() => {
    let rafId = 0;
    const loop = (now: number) => {
      const canvas = internalRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const ss = screensaverRef.current;
          if (ss) {
            const phase = (now % 2400) / 2400;
            renderScreensaverFrame(ctx, ss, phase, profileRef.current.screen.accentColor);
          } else {
            renderScreenFrame(ctx, profileRef.current, telemetryRef.current, now, imgRef.current);
          }
        }
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className={`relative overflow-hidden ${className}`}>
      <canvas
        ref={(el) => {
          internalRef.current = el;
          if (canvasRef) canvasRef.current = el;
        }}
        width={SCREEN_W}
        height={SCREEN_H}
        className="block h-full w-full pixelated"
      />
      {showGrid && <div className="pointer-events-none absolute inset-0 subpixel-grid opacity-70" />}
    </div>
  );
};
