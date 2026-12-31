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

/**
 * Authentic factory SayoDevice O3C key-display interface on pure black (#000000):
 * Top gamer tag + KPS, 3 keycap status boxes with live analog depth meter, and 3 key counters.
 */
function drawSayoNative(
  ctx: CanvasRenderingContext2D,
  profile: Profile,
  telemetry: TelemetrySnapshot
) {
  const accent = profile.screen.accentColor || '#FF4D00';
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);

  // Header row (Gamer Tag + live KPS)
  const tag = (profile.screen.gamerTag || 'SAYO // O3C').slice(0, 14);
  drawPixelText(ctx, tag, 6, 4, accent, 1);
  const kpsStr = `KPS ${Math.round(telemetry.kps)}`;
  drawPixelText(ctx, kpsStr, SCREEN_W - kpsStr.length * 4 - 4, 4, '#E4E4E7', 1);

  ctx.fillStyle = '#27272A';
  ctx.fillRect(4, 14, SCREEN_W - 8, 1);

  const ids: KeyId[] = ['K1', 'K2', 'K3'];
  const boxW = 44;
  const boxH = 36;
  const gap = 8;
  const startX = 6;
  const topY = 19;

  ids.forEach((id, i) => {
    const x = startX + i * (boxW + gap);
    const t = telemetry.keys[id];
    const cfg = profile.keys[id];
    const lbl = (cfg.label || id).slice(0, 4).toUpperCase();

    // Key box fill & border
    ctx.fillStyle = t.pressed ? accent : '#0A0C0F';
    ctx.fillRect(x, topY, boxW, boxH);
    ctx.strokeStyle = t.pressed ? accent : '#52525B';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, topY + 0.5, boxW - 1, boxH - 1);

    // Centered key label
    const scale = lbl.length <= 2 ? 2 : 1;
    const textW = lbl.length * 4 * scale - scale;
    const textH = 5 * scale;
    const tx = x + Math.round((boxW - textW) / 2);
    const ty = topY + Math.round((boxH - 6 - textH) / 2);
    drawPixelText(ctx, lbl, tx, ty, t.pressed ? '#000000' : '#FFFFFF', scale);

    // Slim analog travel bar along the bottom edge of the key box
    const meterW = boxW - 6;
    const fillW = Math.max(0, Math.min(meterW, Math.round((t.depthMm / 4.0) * meterW)));
    ctx.fillStyle = t.pressed ? 'rgba(0,0,0,0.35)' : '#1E293B';
    ctx.fillRect(x + 3, topY + boxH - 5, meterW, 2);
    ctx.fillStyle = t.pressed ? '#FFFFFF' : accent;
    ctx.fillRect(x + 3, topY + boxH - 5, fillW, 2);

    // 5-digit tabular per-key counter directly below box
    const cntStr = String(telemetry.counts?.[id] ?? 0).padStart(5, '0');
    const cntW = cntStr.length * 4 - 1;
    drawPixelText(
      ctx,
      cntStr,
      x + Math.round((boxW - cntW) / 2),
      64,
      t.pressed ? accent : '#E4E4E7',
      1
    );
  });
}

function drawPaw(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angleRad: number,
  slapped: boolean
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angleRad);

  const ink = '#18181B';
  const pink = '#FFA3C2';

  // Soft white paw silhouette with crisp classic Bongo Cat black lineart
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();
  if (slapped) {
    // Flattened cute tapping paw resting on the desk / keypad
    ctx.ellipse(0, 0, 10.5, 6.2, 0, 0, Math.PI * 2);
  } else {
    // Raised chubby waving paw
    ctx.moveTo(-7, 10);
    ctx.quadraticCurveTo(-9, -4, -3, -9);
    ctx.quadraticCurveTo(0, -11, 3, -9);
    ctx.quadraticCurveTo(9, -4, 7, 10);
    ctx.quadraticCurveTo(0, 12, -7, 10);
    ctx.closePath();
  }
  ctx.fill();
  ctx.stroke();

  // Cute pink toe beans when paw is raised
  if (!slapped) {
    ctx.fillStyle = pink;
    // Main pad
    ctx.beginPath();
    ctx.ellipse(0, 1.5, 3.3, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // 3 tiny toes
    ctx.beginPath();
    ctx.arc(-3.6, -3.2, 1.5, 0, Math.PI * 2);
    ctx.arc(0, -4.6, 1.6, 0, Math.PI * 2);
    ctx.arc(3.6, -3.2, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawBongoCat(
  ctx: CanvasRenderingContext2D,
  profile: Profile,
  telemetry: TelemetrySnapshot,
  timeMs: number
) {
  const accent = profile.screen.accentColor || '#FF4D00';
  const ink = '#18181B';
  const pink = '#FFA3C2';

  // Authentic SayoDevice Bongo Cat: clean pure white canvas with smooth anti-aliased lineart
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);

  const k1 = telemetry.keys.K1.pressed;
  const k2 = telemetry.keys.K2.pressed;
  const k3 = telemetry.keys.K3.pressed;
  const leftHit = k1;
  const rightHit = k2 || k3;
  const squash = leftHit || rightHit ? 1.5 : Math.sin(timeMs / 520) * 0.6;

  // Cat body + head tucked cleanly behind the slanted desk
  ctx.save();
  ctx.translate(95, 44 + squash);

  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Iconic seamless round chubby Bongo Cat head + ears + shoulders silhouette
  ctx.beginPath();
  // Bottom-left shoulder behind table
  ctx.moveTo(-36, 26);
  ctx.bezierCurveTo(-37, 4, -33, -12, -26, -18);
  // Left ear (smooth classic cat ear curve)
  ctx.quadraticCurveTo(-28, -32, -22, -34);
  ctx.quadraticCurveTo(-15, -34, -9, -24);
  // Forehead curve
  ctx.quadraticCurveTo(0, -27, 9, -24);
  // Right ear
  ctx.quadraticCurveTo(15, -34, 22, -34);
  ctx.quadraticCurveTo(28, -32, 26, -18);
  // Right cheek & shoulder behind table
  ctx.bezierCurveTo(33, -12, 37, 4, 36, 26);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Soft blush cheeks
  ctx.fillStyle = pink;
  ctx.globalAlpha = 0.65;
  ctx.beginPath();
  ctx.ellipse(-16, -2.5, 4.2, 2.3, 0, 0, Math.PI * 2);
  ctx.ellipse(16, -2.5, 4.2, 2.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Cute round black eyes
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.arc(-11, -8, 2.8, 0, Math.PI * 2);
  ctx.arc(11, -8, 2.8, 0, Math.PI * 2);
  ctx.fill();

  // Classic curved `:3` / `w` Bongo Cat mouth
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(-6, -4.5);
  ctx.quadraticCurveTo(-3, 0, 0, -4.5);
  ctx.quadraticCurveTo(3, 0, 6, -4.5);
  ctx.stroke();

  ctx.restore();

  // Classic diagonal white table foreground (clips cat torso cleanly behind desk)
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(0, 48);
  ctx.lineTo(160, 72);
  ctx.lineTo(160, 80);
  ctx.lineTo(0, 80);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-2, 47.5);
  ctx.lineTo(162, 72.5);
  ctx.stroke();

  // Cute mini 3-key bongo keypad sitting in perspective on the desk
  ctx.save();
  ctx.translate(64, 58.5);
  ctx.rotate(0.15);
  ctx.fillStyle = '#F4F4F5';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(-18, -5, 38, 12, 2.5);
  ctx.fill();
  ctx.stroke();

  const keys: Array<[boolean, number, string]> = [
    [k1, -14, accent],
    [k2, -3, accent],
    [k3, 8, '#00D1FF'],
  ];
  keys.forEach(([pressed, kx, color]) => {
    ctx.fillStyle = pressed ? color : '#FFFFFF';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.2;
    ctx.fillRect(kx, pressed ? -1.5 : -3, 8.5, pressed ? 5.5 : 7);
    ctx.strokeRect(kx, pressed ? -1.5 : -3, 8.5, pressed ? 5.5 : 7);
  });
  ctx.restore();

  // Left paw (raises playfully, slaps mini pad on K1)
  if (leftHit) {
    drawPaw(ctx, 56, 56.5, 0.15, true);
    // Cute comic tap lines
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(41, 52);
    ctx.lineTo(45, 55);
    ctx.moveTo(43, 47);
    ctx.lineTo(47, 51);
    ctx.stroke();
  } else {
    drawPaw(ctx, 63, 40 + squash * 0.5, -0.32, false);
  }

  // Right paw (raises playfully, slaps desk/pad on K2 or K3)
  if (rightHit) {
    drawPaw(ctx, 79, 60.5, 0.15, true);
    ctx.strokeStyle = k3 ? '#00D1FF' : accent;
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(91, 54);
    ctx.lineTo(95, 51);
    ctx.moveTo(94, 59);
    ctx.lineTo(99, 57);
    ctx.stroke();
  } else {
    drawPaw(ctx, 130, 44 + squash * 0.5, 0.34, false);
  }

  // Clean crisp dark HUD counters in top-left (authentic SayoDevice Bongo Cat Count UI)
  ctx.imageSmoothingEnabled = false;
  drawPixelText(ctx, 'KPS', 7, 7, '#71717A', 1);
  drawPixelText(ctx, String(Math.round(telemetry.kps)).padStart(2, '0'), 7, 15, accent, 2);
  drawPixelText(ctx, 'CNT', 7, 31, '#71717A', 1);
  drawPixelText(ctx, String(telemetry.totalCount), 7, 39, ink, 1);

  ctx.restore();
}

/**
 * Default SayoDevice vertical key-pressure animation (matches native Widget #1 + counters).
 */
function drawKeyPress(
  ctx: CanvasRenderingContext2D,
  profile: Profile,
  telemetry: TelemetrySnapshot
) {
  const accent = profile.screen.accentColor || '#FF4D00';
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);

  const tag = (profile.screen.gamerTag || 'SAYO // O3C').slice(0, 14);
  drawPixelText(ctx, tag, 12, 4, accent, 1);

  const ids: KeyId[] = ['K1', 'K2', 'K3'];
  const barW = 36;
  const gap = 14;
  const startX = 12;
  const topY = 16;
  const barH = 42;

  ids.forEach((id, i) => {
    const x = startX + i * (barW + gap);
    const t = telemetry.keys[id];
    const cfg = profile.keys[id];

    ctx.fillStyle = '#111318';
    ctx.fillRect(x, topY, barW, barH);
    ctx.strokeStyle = t.pressed ? accent : '#3F3F46';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, topY + 0.5, barW - 1, barH - 1);

    const fillPx = Math.max(0, Math.min(barH - 2, Math.round((t.depthMm / 4.0) * (barH - 2))));
    ctx.fillStyle = t.pressed ? accent : '#A1A1AA';
    ctx.fillRect(x + 1, topY + barH - 1 - fillPx, barW - 2, fillPx);

    // Actuation threshold marker
    const actY = topY + Math.round((cfg.actuationMm / 4.0) * (barH - 2));
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, actY, barW, 1);

    // Live per-key counter directly below bar
    const cntStr = String(telemetry.counts?.[id] ?? 0).padStart(5, '0');
    const cntW = cntStr.length * 4 - 1;
    drawPixelText(
      ctx,
      cntStr,
      x + Math.round((barW - cntW) / 2),
      topY + barH + 6,
      t.pressed ? accent : '#E4E4E7',
      1
    );
  });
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
    case 'key_press':
      drawKeyPress(ctx, profile, telemetry);
      break;
    case 'bongo_cat':
      drawBongoCat(ctx, profile, telemetry, timeMs);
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
    case 'sayo_native':
    default:
      drawSayoNative(ctx, profile, telemetry);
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
