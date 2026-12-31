import type { KeyId, Profile, TelemetrySnapshot } from '../types';

export const SCREEN_W = 160;
export const SCREEN_H = 80;

// Tiny 3x5 bitmap font for razor-sharp authentic 160x80 IPS rendering
const FONT_3X5: Record<string, string[]> = {
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'],
  '7': ['111', '001', '010', '010', '010'],
  '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '111'],
  A: ['010', '101', '111', '101', '101'],
  B: ['110', '101', '110', '101', '110'],
  C: ['111', '100', '100', '100', '111'],
  D: ['110', '101', '101', '101', '110'],
  E: ['111', '100', '110', '100', '111'],
  F: ['111', '100', '110', '100', '100'],
  G: ['111', '100', '101', '101', '111'],
  H: ['101', '101', '111', '101', '101'],
  I: ['111', '010', '010', '010', '111'],
  J: ['001', '001', '001', '101', '111'],
  K: ['101', '101', '110', '101', '101'],
  L: ['100', '100', '100', '100', '111'],
  M: ['101', '111', '111', '101', '101'],
  N: ['111', '101', '101', '101', '101'],
  O: ['111', '101', '101', '101', '111'],
  P: ['111', '101', '111', '100', '100'],
  Q: ['111', '101', '101', '111', '001'],
  R: ['110', '101', '110', '101', '101'],
  S: ['111', '100', '111', '001', '111'],
  T: ['111', '010', '010', '010', '010'],
  U: ['101', '101', '101', '101', '111'],
  V: ['101', '101', '101', '101', '010'],
  W: ['101', '101', '111', '111', '101'],
  X: ['101', '101', '010', '101', '101'],
  Y: ['101', '101', '010', '010', '010'],
  Z: ['111', '001', '010', '100', '111'],
  ':': ['000', '010', '000', '010', '000'],
  ',': ['000', '000', '000', '010', '100'],
  '.': ['000', '000', '000', '000', '010'],
  '/': ['001', '001', '010', '100', '100'],
  '-': ['000', '000', '111', '000', '000'],
  '!': ['010', '010', '010', '000', '010'],
  ' ': ['000', '000', '000', '000', '000'],
};

function drawPixelText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  scale = 1
): void {
  ctx.fillStyle = color;
  const upper = text.toUpperCase();
  let cx = Math.round(x);
  const cy = Math.round(y);
  for (let i = 0; i < upper.length; i++) {
    const glyph = FONT_3X5[upper[i]] ?? FONT_3X5[' '];
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 3; col++) {
        if (glyph[row][col] === '1') {
          ctx.fillRect(cx + col * scale, cy + row * scale, scale, scale);
        }
      }
    }
    cx += 4 * scale;
  }
}

function drawStatsHud(
  ctx: CanvasRenderingContext2D,
  profile: Profile,
  telemetry: TelemetrySnapshot,
  timeMs: number
) {
  const accent = profile.screen.accentColor || '#FF4D00';
  ctx.fillStyle = '#0D1014';
  ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);

  // Subtle horizontal scanlines
  ctx.fillStyle = 'rgba(255,255,255,0.025)';
  for (let y = 0; y < SCREEN_H; y += 2) {
    ctx.fillRect(0, y, SCREEN_W, 1);
  }

  // Left stats text (crisp Swiss monospace look)
  const kps = Math.round(telemetry.kps);
  const max = Math.round(telemetry.maxKps);
  const count = telemetry.totalCount.toLocaleString('en-US');

  drawPixelText(ctx, 'KPS:', 7, 13, '#A1A8B3', 2);
  drawPixelText(ctx, String(kps).padStart(2, '0'), 42, 13, accent, 2);

  drawPixelText(ctx, 'MAX:', 7, 33, '#A1A8B3', 2);
  drawPixelText(ctx, String(max).padStart(2, '0'), 42, 33, accent, 2);

  drawPixelText(ctx, 'COUNT:', 7, 55, '#A1A8B3', 2);
  drawPixelText(ctx, count, 56, 55, '#F4F4F2', 2);

  // Right live sparkline area graph
  const gx = 78;
  const gy = 8;
  const gw = 75;
  const gh = 36;

  // Gentle grid inside graph
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let i = 0; i <= 4; i++) {
    ctx.fillRect(gx, gy + Math.round((gh / 4) * i), gw, 1);
  }

  const hist = telemetry.kpsHistory;
  const maxScale = Math.max(18, max + 4);
  const stepX = gw / Math.max(1, hist.length - 1);

  ctx.beginPath();
  ctx.moveTo(gx, gy + gh);
  for (let i = 0; i < hist.length; i++) {
    const idleWave = kps === 0 && max === 0 ? 3 + Math.sin(timeMs / 450 + i * 0.45) * 1.8 : 0;
    const val = Math.min(maxScale, hist[i] + idleWave);
    const px = gx + i * stepX;
    const py = gy + gh - (val / maxScale) * (gh - 4);
    ctx.lineTo(px, py);
  }
  ctx.lineTo(gx + gw, gy + gh);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fill();

  ctx.beginPath();
  for (let i = 0; i < hist.length; i++) {
    const idleWave = kps === 0 && max === 0 ? 3 + Math.sin(timeMs / 450 + i * 0.45) * 1.8 : 0;
    const val = Math.min(maxScale, hist[i] + idleWave);
    const px = gx + i * stepX;
    const py = gy + gh - (val / maxScale) * (gh - 4);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Bottom border subtle accent line
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(7, 48, SCREEN_W - 14, 1);

  // Corner polling badge
  drawPixelText(ctx, profile.pollingRate === 8000 ? '8K' : profile.pollingRate === 4000 ? '4K' : '1K', 142, 6, '#64748B', 1);
}

function drawBongoCat(
  ctx: CanvasRenderingContext2D,
  profile: Profile,
  telemetry: TelemetrySnapshot,
  timeMs: number
) {
  const accent = profile.screen.accentColor || '#FF4D00';
  ctx.fillStyle = '#0C0E12';
  ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);

  // Faint dot grid
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let y = 4; y < SCREEN_H; y += 8) {
    for (let x = 4; x < SCREEN_W; x += 8) {
      ctx.fillRect(x, y, 1, 1);
    }
  }

  const k1 = telemetry.keys.K1.pressed;
  const k2 = telemetry.keys.K2.pressed;
  const k3 = telemetry.keys.K3.pressed;
  const bounce = k1 || k2 || k3 ? 2 : Math.sin(timeMs / 420) > 0.6 ? 1 : 0;

  // Desk line (diagonal like classic Bongo Cat)
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 48);
  ctx.lineTo(160, 74);
  ctx.stroke();

  // Mini keypad on desk
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(36, 56, 40, 12);
  ctx.fillStyle = k1 ? accent : '#475569';
  ctx.fillRect(40, 58, 10, 6);
  ctx.fillStyle = k2 ? accent : '#475569';
  ctx.fillRect(52, 58, 10, 6);
  ctx.fillStyle = k3 ? '#00D1FF' : '#475569';
  ctx.fillRect(64, 58, 10, 6);

  // Cat body & head (pixel stylized crisp silhouette)
  const hx = 68;
  const hy = 20 + bounce;

  ctx.fillStyle = '#F8FAFC';
  // Body blob
  ctx.beginPath();
  ctx.ellipse(hx + 22, hy + 28, 28, 20, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(hx - 4, hy + 26, 54, 24);

  // Ears
  ctx.beginPath();
  ctx.moveTo(hx - 2, hy + 14);
  ctx.lineTo(hx + 4, hy - 2);
  ctx.lineTo(hx + 16, hy + 10);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(hx + 28, hy + 10);
  ctx.lineTo(hx + 40, hy - 2);
  ctx.lineTo(hx + 46, hy + 14);
  ctx.closePath();
  ctx.fill();

  // Inner ears
  ctx.fillStyle = accent;
  ctx.fillRect(hx + 5, hy + 5, 4, 4);
  ctx.fillRect(hx + 36, hy + 5, 4, 4);

  // Head outline top curve
  ctx.fillStyle = '#0C0E12';
  // Eyes
  ctx.fillRect(hx + 12, hy + 18, 4, 4);
  ctx.fillRect(hx + 30, hy + 18, 4, 4);
  // Mouth (w shape)
  ctx.fillRect(hx + 19, hy + 23, 2, 2);
  ctx.fillRect(hx + 21, hy + 25, 2, 2);
  ctx.fillRect(hx + 23, hy + 23, 2, 2);
  ctx.fillRect(hx + 25, hy + 25, 2, 2);
  ctx.fillRect(hx + 27, hy + 23, 2, 2);

  // Left paw (attached shoulder -> slams K1)
  ctx.fillStyle = '#F8FAFC';
  ctx.strokeStyle = '#F8FAFC';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(hx + 2, hy + 28);
  if (k1) {
    ctx.lineTo(48, 56);
    ctx.stroke();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(46, 58, 7, Math.PI, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.lineTo(hx - 14, hy + 16 + bounce);
    ctx.stroke();
  }

  // Right paw (attached shoulder -> slams K2 / K3)
  ctx.strokeStyle = '#F8FAFC';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(hx + 44, hy + 28);
  if (k2 || k3) {
    ctx.lineTo(66, 58);
    ctx.stroke();
    ctx.strokeStyle = k3 ? '#00D1FF' : accent;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(64, 60, 7, Math.PI, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.lineTo(hx + 56, hy + 18 + bounce);
    ctx.stroke();
  }

  // Top-left & top-right HUD counters
  drawPixelText(ctx, 'KPS', 8, 8, '#94A3B8', 2);
  drawPixelText(ctx, String(Math.round(telemetry.kps)).padStart(2, '0'), 8, 22, accent, 2);
  drawPixelText(ctx, profile.screen.gamerTag || 'O3C', 112, 8, '#CBD5E1', 1);
  drawPixelText(ctx, String(telemetry.totalCount), 8, 68, '#64748B', 1);
}

function drawMinimalClock(
  ctx: CanvasRenderingContext2D,
  profile: Profile,
  telemetry: TelemetrySnapshot
) {
  const accent = profile.screen.accentColor || '#FF4D00';
  ctx.fillStyle = '#09090B';
  ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);

  // Swiss corner brackets
  ctx.fillStyle = accent;
  ctx.fillRect(4, 4, 8, 2);
  ctx.fillRect(4, 4, 2, 8);
  ctx.fillRect(SCREEN_W - 12, SCREEN_H - 6, 8, 2);
  ctx.fillRect(SCREEN_W - 6, SCREEN_H - 12, 2, 8);

  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');

  drawPixelText(ctx, profile.screen.gamerTag || 'SAYO // O3C', 12, 11, '#71717A', 1);
  drawPixelText(ctx, `${hh}:${mm}`, 14, 26, '#FAFAFA', 4);
  drawPixelText(ctx, ss, 116, 36, accent, 2);

  ctx.fillStyle = '#27272A';
  ctx.fillRect(12, 57, SCREEN_W - 24, 1);

  drawPixelText(ctx, profile.name.toUpperCase(), 12, 64, '#A1A1AA', 1);
  drawPixelText(ctx, `KPS ${Math.round(telemetry.kps)}`, 68, 64, accent, 1);
  drawPixelText(ctx, `${profile.pollingRate / 1000}KHZ`, 122, 64, '#71717A', 1);
}

function drawTravelBars(
  ctx: CanvasRenderingContext2D,
  profile: Profile,
  telemetry: TelemetrySnapshot
) {
  const accent = profile.screen.accentColor || '#FF4D00';
  ctx.fillStyle = '#0B0D10';
  ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);

  const ids: KeyId[] = ['K1', 'K2', 'K3'];
  const barW = 38;
  const gap = 11;
  const startX = 12;
  const topY = 14;
  const barH = 48;

  drawPixelText(ctx, 'RT MONITOR', 12, 5, '#64748B', 1);
  drawPixelText(ctx, `KPS ${Math.round(telemetry.kps)}`, 112, 5, accent, 1);

  ids.forEach((id, i) => {
    const x = startX + i * (barW + gap);
    const t = telemetry.keys[id];
    const cfg = profile.keys[id];

    ctx.fillStyle = '#181C23';
    ctx.fillRect(x, topY, barW, barH);
    ctx.strokeStyle = t.pressed ? accent : '#2C3440';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, topY + 0.5, barW - 1, barH - 1);

    const fillPx = Math.max(0, Math.min(barH - 2, Math.round((t.depthMm / 4.0) * (barH - 2))));
    ctx.fillStyle = t.pressed ? accent : '#94A3B8';
    ctx.fillRect(x + 1, topY + barH - 1 - fillPx, barW - 2, fillPx);

    // Actuation line
    const actY = topY + Math.round((cfg.actuationMm / 4.0) * (barH - 2));
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, actY, barW, 1);

    drawPixelText(ctx, `${id} ${t.depthMm.toFixed(1)}`, x + 2, topY + barH + 5, t.pressed ? accent : '#A1A1AA', 1);
  });
}

function drawPulseWave(
  ctx: CanvasRenderingContext2D,
  profile: Profile,
  telemetry: TelemetrySnapshot,
  timeMs: number
) {
  const accent = profile.screen.accentColor || '#FF4D00';
  ctx.fillStyle = '#090B0E';
  ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);

  const energy = Math.min(1, telemetry.kps / 16 + (telemetry.keys.K1.pressed || telemetry.keys.K2.pressed || telemetry.keys.K3.pressed ? 0.45 : 0));
  const bars = 16;
  const bw = 6;
  const gap = 3;
  const startX = 9;

  for (let i = 0; i < bars; i++) {
    const wave = Math.abs(Math.sin(timeMs / (240 - energy * 120) + i * 0.55));
    const h = Math.max(4, Math.round((0.18 + wave * 0.82) * (20 + energy * 40)));
    const x = startX + i * (bw + gap);
    const y = 66 - h;
    ctx.fillStyle = i % 3 === 0 ? accent : '#E4E4E7';
    ctx.fillRect(x, y, bw, h);
    ctx.fillStyle = accent;
    ctx.fillRect(x, y - 3, bw, 2);
  }

  drawPixelText(ctx, profile.screen.gamerTag || 'SAYO // O3C', 9, 6, '#94A3B8', 1);
  drawPixelText(ctx, `${Math.round(telemetry.kps)} KPS`, 112, 6, accent, 1);
}

export function renderScreenFrame(
  ctx: CanvasRenderingContext2D,
  profile: Profile,
  telemetry: TelemetrySnapshot,
  timeMs: number,
  customImg: HTMLImageElement | null
): void {
  ctx.save();
  ctx.imageSmoothingEnabled = false;

  if (profile.screen.rotation === 180) {
    ctx.translate(SCREEN_W, SCREEN_H);
    ctx.rotate(Math.PI);
  }

  switch (profile.screen.template) {
    case 'stats_hud':
      drawStatsHud(ctx, profile, telemetry, timeMs);
      break;
    case 'bongo_cat':
      drawBongoCat(ctx, profile, telemetry, timeMs);
      break;
    case 'minimal_clock':
      drawMinimalClock(ctx, profile, telemetry);
      break;
    case 'travel_bars':
      drawTravelBars(ctx, profile, telemetry);
      break;
    case 'pulse_wave':
      drawPulseWave(ctx, profile, telemetry, timeMs);
      break;
    case 'custom_image':
      ctx.fillStyle = '#09090B';
      ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
      if (customImg && customImg.complete && customImg.naturalWidth > 0) {
        const ir = customImg.naturalWidth / customImg.naturalHeight;
        const sr = SCREEN_W / SCREEN_H;
        let dw = SCREEN_W;
        let dh = SCREEN_H;
        let dx = 0;
        let dy = 0;
        if (profile.screen.customImageFit === 'cover') {
          if (ir > sr) {
            dw = SCREEN_H * ir;
            dx = (SCREEN_W - dw) / 2;
          } else {
            dh = SCREEN_W / ir;
            dy = (SCREEN_H - dh) / 2;
          }
        } else {
          if (ir > sr) {
            dh = SCREEN_W / ir;
            dy = (SCREEN_H - dh) / 2;
          } else {
            dw = SCREEN_H * ir;
            dx = (SCREEN_W - dw) / 2;
          }
        }
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(customImg, dx, dy, dw, dh);
      } else {
        drawPixelText(ctx, 'NO IMAGE LOADED', 34, 30, '#71717A', 1);
        drawPixelText(ctx, 'UPLOAD PNG / GIF', 30, 44, profile.screen.accentColor || '#FF4D00', 1);
      }
      break;
  }

  // Apply brightness dimming
  const bright = Math.max(0.1, Math.min(1, profile.screen.brightness / 100));
  if (bright < 0.99) {
    ctx.fillStyle = `rgba(0,0,0,${(1 - bright).toFixed(2)})`;
    ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
  }

  ctx.restore();
}

export function downloadCanvasPng(canvas: HTMLCanvasElement, filename = 'sayo-o3c-160x80.png'): void {
  const url = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
}

export function downloadRgb565Bin(bytes: Uint8Array, filename = 'sayo-o3c-160x80.bin'): void {
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
