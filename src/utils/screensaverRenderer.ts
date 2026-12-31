import type { Profile, ScreensaverId } from '../types';

export const SS_W = 160;
export const SS_H = 80;

// Deterministic PRNG so animations always loop seamlessly and stay identical across frames
function seeded(i: number): number {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

const SNOW_FLAKES = Array.from({ length: 28 }, (_, i) => ({
  x0: seeded(i * 3 + 1) * SS_W,
  y0: seeded(i * 3 + 2) * SS_H,
  depth: i % 3, // 0=far dim, 1=mid, 2=near bright
  swayAmp: 3 + seeded(i * 5 + 4) * 5,
  swayPhase: seeded(i * 7 + 3) * Math.PI * 2,
  swayCycles: i % 2 === 0 ? 1 : 2,
  driftCycles: i % 3 === 0 ? 1 : 0,
  yCycles: i % 3 === 2 ? 2 : 1,
}));

const RAIN_DROPS = Array.from({ length: 14 }, (_, i) => ({
  x: 8 + seeded(i * 11 + 2) * (SS_W - 16),
  yImpact: 42 + seeded(i * 13 + 5) * 32,
  offset: i / 14,
  speed: i % 2 === 0 ? 1 : 2,
  maxRadius: 10 + (i % 4) * 3,
}));

const FIREFLIES = Array.from({ length: 14 }, (_, i) => ({
  cx: 18 + seeded(i * 17 + 1) * (SS_W - 36),
  cy: 14 + seeded(i * 19 + 3) * (SS_H - 28),
  ax: 10 + seeded(i * 23 + 7) * 18,
  ay: 6 + seeded(i * 29 + 11) * 12,
  fx: i % 2 === 0 ? 1 : 2,
  fy: i % 3 === 0 ? 2 : 1,
  px: seeded(i * 31 + 2) * Math.PI * 2,
  py: seeded(i * 37 + 5) * Math.PI * 2,
  pulsePhase: seeded(i * 41 + 9) * Math.PI * 2,
  warm: i % 3 !== 0, // warm amber vs soft emerald
}));

export function renderScreensaverFrame(
  ctx: CanvasRenderingContext2D,
  id: ScreensaverId,
  phase: number, // [0, 1) periodic loop
  accentHex = '#FF4D00'
): void {
  const p = ((phase % 1) + 1) % 1;
  const tau = Math.PI * 2;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, SS_W, SS_H);

  switch (id) {
    case 'blackout':
      break;

    case 'snowfall': {
      for (const f of SNOW_FLAKES) {
        const y = ((f.y0 + p * f.yCycles * SS_H) % SS_H + SS_H) % SS_H;
        const x =
          ((f.x0 + Math.sin(p * tau * f.swayCycles + f.swayPhase) * f.swayAmp + p * f.driftCycles * 18) %
            SS_W +
            SS_W) %
          SS_W;
        const ix = Math.round(x);
        const iy = Math.round(y);
        if (f.depth === 0) {
          ctx.fillStyle = '#3B4C5E';
          ctx.fillRect(ix, iy, 1, 1);
        } else if (f.depth === 1) {
          ctx.fillStyle = '#8FB4D8';
          ctx.fillRect(ix, iy, 1, 1);
          ctx.fillRect(ix + 1, iy, 1, 1);
        } else {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(ix, iy, 2, 2);
          ctx.fillStyle = '#BAE6FD';
          ctx.fillRect(ix - 1, iy, 1, 1);
          ctx.fillRect(ix + 2, iy, 1, 1);
        }
      }
      break;
    }

    case 'rain_ripples': {
      // Subtle horizon sheen so the water depth feels alive without burning static lines
      const sheenY = 40;
      for (const d of RAIN_DROPS) {
        const t = (p * d.speed + d.offset) % 1;
        if (t < 0.42) {
          // Falling rain streak
          const prog = t / 0.42;
          const ry = Math.round(-6 + prog * (d.yImpact + 6));
          const rx = Math.round(d.x - prog * 4);
          ctx.fillStyle = '#1E3A5F';
          ctx.fillRect(rx + 1, ry - 7, 1, 4);
          ctx.fillStyle = '#38BDF8';
          ctx.fillRect(rx, ry - 3, 1, 4);
          ctx.fillStyle = '#BAE6FD';
          ctx.fillRect(rx, ry + 1, 1, 1);
        } else {
          // Expanding concentric water ripple on dark surface
          const rt = (t - 0.42) / 0.58;
          const rx = d.x - 4;
          const ry = Math.max(sheenY + 2, d.yImpact);
          const rad = 1 + rt * d.maxRadius;
          const alpha = 1 - rt;
          ctx.strokeStyle =
            alpha > 0.65 ? '#7DD3FC' : alpha > 0.35 ? '#0284C7' : '#0C4A6E';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.ellipse(rx, ry, rad, rad * 0.42, 0, 0, tau);
          ctx.stroke();

          if (rt > 0.25) {
            const rad2 = rad * 0.55;
            ctx.strokeStyle = alpha > 0.5 ? '#0369A1' : '#082F49';
            ctx.beginPath();
            ctx.ellipse(rx, ry, rad2, rad2 * 0.42, 0, 0, tau);
            ctx.stroke();
          }
        }
      }
      break;
    }

    case 'fireflies': {
      for (const ff of FIREFLIES) {
        const x = Math.round(ff.cx + Math.sin(p * tau * ff.fx + ff.px) * ff.ax);
        const y = Math.round(ff.cy + Math.cos(p * tau * ff.fy + ff.py) * ff.ay);
        const glow = 0.5 + 0.5 * Math.sin(p * tau + ff.pulsePhase);
        if (glow < 0.14) continue;

        const core = ff.warm ? '#FEF08A' : '#BBF7D0';
        const mid = ff.warm ? '#F59E0B' : '#22C55E';
        const outer = ff.warm ? '#451A03' : '#052E16';

        if (glow > 0.45) {
          ctx.fillStyle = outer;
          ctx.fillRect(x - 2, y - 2, 5, 5);
        }
        ctx.fillStyle = mid;
        ctx.fillRect(x - 1, y - 1, 3, 3);
        ctx.fillStyle = glow > 0.6 ? '#FFFFFF' : core;
        ctx.fillRect(x, y, 1, 1);
      }
      break;
    }

    case 'aurora_waves': {
      const ribbons = [
        { yBase: 22, amp: 10, freq: 0.045, speed: 1, col: '#064E3B', colHi: '#10B981', thick: 12 },
        { yBase: 38, amp: 12, freq: 0.038, speed: -1, col: '#0C4A6E', colHi: '#06B6D4', thick: 14 },
        { yBase: 54, amp: 9, freq: 0.052, speed: 1, col: '#312E81', colHi: '#6366F1', thick: 11 },
        { yBase: 64, amp: 6, freq: 0.06, speed: -1, col: '#111827', colHi: accentHex || '#22C55E', thick: 6 },
      ];
      for (const r of ribbons) {
        for (let x = 0; x < SS_W; x += 2) {
          const yCenter =
            r.yBase +
            Math.sin(x * r.freq + p * tau * r.speed) * r.amp +
            Math.cos(x * r.freq * 0.5 - p * tau * r.speed) * (r.amp * 0.4);
          const iy = Math.round(yCenter);
          ctx.fillStyle = r.col;
          ctx.fillRect(x, iy - r.thick, 2, r.thick * 2);
          ctx.fillStyle = r.colHi;
          ctx.fillRect(x, iy - 1, 2, 3);
        }
      }
      break;
    }
  }

  ctx.restore();
}

/**
 * Seamless looping 16-bar equalizer animation for `pulse_wave` permanent flash mode.
 * Leaves clean top space (y=0..16) so the native Gamer Tag ASCII layer stays readable.
 */
export function renderPulseWaveLoopFrame(
  ctx: CanvasRenderingContext2D,
  profile: Profile,
  phase: number
): void {
  const accent = profile.screen.accentColor || '#FF4D00';
  const tau = Math.PI * 2;
  const p = ((phase % 1) + 1) % 1;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#090B0E';
  ctx.fillRect(0, 0, SS_W, SS_H);

  // Subtle top accent hairline separating Gamer Tag zone
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(8, 17, SS_W - 16, 1);

  const bars = 16;
  const bw = 6;
  const gap = 3;
  const startX = 9;

  for (let i = 0; i < bars; i++) {
    const wave =
      0.5 +
      0.5 * Math.sin(p * tau + i * 0.55) * 0.65 +
      0.5 * Math.cos(p * tau * 2 - i * 0.4) * 0.35;
    const h = Math.max(6, Math.round(wave * 42));
    const x = startX + i * (bw + gap);
    const y = 72 - h;
    ctx.fillStyle = i % 3 === 0 ? accent : '#E4E4E7';
    ctx.fillRect(x, y, bw, h);
    ctx.fillStyle = accent;
    ctx.fillRect(x, y - 3, bw, 2);
  }

  ctx.restore();
}

/**
 * Clean Swiss HUD frame background for `stats_hud` permanent flash mode (no frozen numbers —
 * native 60 FPS pressure bars & key counters render dynamically on top of this canvas!).
 */
export function renderStatsHudFlashBg(
  ctx: CanvasRenderingContext2D,
  profile: Profile
): void {
  const accent = profile.screen.accentColor || '#FF4D00';
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#0D1014';
  ctx.fillRect(0, 0, SS_W, SS_H);

  // Subtle horizontal scanlines
  ctx.fillStyle = '#141920';
  for (let y = 0; y < SS_H; y += 2) {
    ctx.fillRect(0, y, SS_W, 1);
  }

  // Swiss corner brackets
  ctx.fillStyle = accent;
  ctx.fillRect(3, 3, 7, 1);
  ctx.fillRect(3, 3, 1, 7);
  ctx.fillRect(SS_W - 10, 3, 7, 1);
  ctx.fillRect(SS_W - 4, 3, 1, 7);
  ctx.fillRect(3, SS_H - 4, 7, 1);
  ctx.fillRect(3, SS_H - 10, 1, 7);
  ctx.fillRect(SS_W - 10, SS_H - 4, 7, 1);
  ctx.fillRect(SS_W - 4, SS_H - 10, 1, 7);

  // Top header divider below Gamer Tag (y=17) and counter shelf divider (y=58)
  ctx.fillStyle = '#252D38';
  ctx.fillRect(8, 17, SS_W - 16, 1);
  ctx.fillRect(8, 58, SS_W - 16, 1);

  ctx.restore();
}

function canvasTo565LE(
  canvas: HTMLCanvasElement,
  colorOrder: 'rgb565' | 'bgr565'
): Uint8Array {
  const ctx = canvas.getContext('2d');
  if (!ctx) return new Uint8Array(SS_W * SS_H * 2);
  const { data } = ctx.getImageData(0, 0, SS_W, SS_H);
  const out = new Uint8Array(SS_W * SS_H * 2);
  for (let i = 0; i < SS_W * SS_H; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const packed =
      colorOrder === 'bgr565'
        ? ((b >> 3) << 11) | ((g >> 2) << 5) | (r >> 3)
        : ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
    out[i * 2] = packed & 0xff;
    out[i * 2 + 1] = (packed >> 8) & 0xff;
  }
  return out;
}

interface ImageDecoderFrameResult {
  image: CanvasImageSource & {
    displayWidth?: number;
    displayHeight?: number;
    duration?: number; // microseconds
    close?: () => void;
  };
}

interface ImageDecoderLike {
  tracks: {
    ready: Promise<void>;
    selectedTrack?: { frameCount: number } | null;
  };
  decode: (opts: { frameIndex: number }) => Promise<ImageDecoderFrameResult>;
  close: () => void;
}

/**
 * Decodes an uploaded animated GIF data URL via Web `ImageDecoder` into up to `maxFrames`
 * 160x80 RGB565/BGR565 frames. Returns `null` for static images or unsupported browsers.
 */
export async function extractGifFramesIfAnimated(
  dataUrl: string,
  colorOrder: 'rgb565' | 'bgr565',
  fit: 'cover' | 'contain',
  maxFrames = 16
): Promise<{ frames: Uint8Array[]; delayMs: number } | null> {
  if (!dataUrl.startsWith('data:image/gif')) return null;
  const Win = window as unknown as {
    ImageDecoder?: new (init: { data: BufferSource; type: string }) => ImageDecoderLike;
  };
  if (typeof Win.ImageDecoder !== 'function') return null;

  let decoder: ImageDecoderLike | null = null;
  try {
    const resp = await fetch(dataUrl);
    const bytes = new Uint8Array(await resp.arrayBuffer());
    decoder = new Win.ImageDecoder({ data: bytes, type: 'image/gif' });
    await decoder.tracks.ready;
    const total = decoder.tracks.selectedTrack?.frameCount ?? 0;
    if (total <= 1) return null;

    const count = Math.min(total, maxFrames);
    const off = document.createElement('canvas');
    off.width = SS_W;
    off.height = SS_H;
    const ctx = off.getContext('2d');
    if (!ctx) return null;

    const frames: Uint8Array[] = [];
    let totalDurationUs = 0;

    for (let i = 0; i < count; i++) {
      const idx = Math.floor((i * total) / count);
      const res = await decoder.decode({ frameIndex: idx });
      const img = res.image;
      const iw = img.displayWidth || SS_W;
      const ih = img.displayHeight || SS_H;
      const ir = iw / ih;
      const sr = SS_W / SS_H;
      let dw = SS_W;
      let dh = SS_H;
      let dx = 0;
      let dy = 0;
      if (fit === 'cover') {
        if (ir > sr) {
          dw = SS_H * ir;
          dx = (SS_W - dw) / 2;
        } else {
          dh = SS_W / ir;
          dy = (SS_H - dh) / 2;
        }
      } else {
        if (ir > sr) {
          dh = SS_W / ir;
          dy = (SS_H - dh) / 2;
        } else {
          dw = SS_H * ir;
          dx = (SS_W - dw) / 2;
        }
      }
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, SS_W, SS_H);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(img, dx, dy, dw, dh);
      if (typeof img.duration === 'number' && img.duration > 0) {
        totalDurationUs += img.duration;
      }
      img.close?.();
      frames.push(canvasTo565LE(off, colorOrder));
    }

    const avgMs = totalDurationUs > 0 ? Math.round(totalDurationUs / count / 1000) : 90;
    const delayMs = Math.max(40, Math.min(350, avgMs));
    return { frames, delayMs };
  } catch {
    return null;
  } finally {
    try {
      decoder?.close();
    } catch {
      // ignore
    }
  }
}
