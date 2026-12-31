import type { KeyConfig, KeyId, KnobConfig, PacketLogEntry, PollingRate, Profile, RgbConfig, ScreenConfig } from '../types';
import {
  extractGifFramesIfAnimated,
  renderCustomImageDataUrlToCanvas,
  renderScreensaverFrame,
  SS_H,
  SS_W,
} from '../utils/screensaverRenderer';

export const SAYO_VID = 0x8089;
export const SAYO_O3C_PID = 0x0009;
export const SAYO_REPORT_ID_HS = 0x22; // 8000 Hz High-Speed (usagePage 0xFF12, 1024 B)
export const SAYO_REPORT_ID_FS = 0x21; // 1000 Hz Full-Speed (usagePage 0xFF11, 64 B — factory-reset default!)
export const SAYO_DEFAULT_ECHO = 0x12;

export const LINUX_UDEV_CMD =
  `echo 'SUBSYSTEM=="hidraw", ATTRS{idVendor}=="8089", TAG+="uaccess"' | sudo tee /etc/udev/rules.d/70-sayodevice.rules && sudo udevadm control --reload-rules && sudo udevadm trigger`;

// Verified API v2 command IDs (Report ID 0x22, usagePage 0xFF12)
// NOTE: Report ID 0x02 (firmware flash), bootloader, reboot, recovery, lock/unlock,
// and calibration/reset_zero_pos are intentionally NEVER implemented here.
export const CMD = {
  INFO: 0x00,
  DEVICE_NAME: 0x01,
  SYS_INFO: 0x02,
  SETTING: 0x03,
  SAVE_ALL: 0x0d,
  KEY: 0x10,
  LIGHT: 0x11,
  COLOR_TABLE: 0x12,
  HALL_INFO_UM: 0x15,
  ANALOG_KEY_2: 0x1c,
  KEY_STATUS: 0x1e,
  IMAGE: 0x20,
  SCREEN_MAIN: 0x22,
  SCREEN_SLEEP: 0x23,
  DISPLAY: 0x25,
  DISPLAY_OVERRIDE: 0x3e,
} as const;

export interface WebHidCollectionLike {
  usagePage?: number;
  usage?: number;
}

export interface WebHidInputReportEventLike extends Event {
  reportId: number;
  data: DataView;
}

export interface WebHidDeviceLike {
  opened: boolean;
  productName?: string;
  vendorId: number;
  productId: number;
  collections?: WebHidCollectionLike[];
  open: () => Promise<void>;
  close: () => Promise<void>;
  sendReport: (reportId: number, data: Uint8Array) => Promise<void>;
  addEventListener: (type: string, listener: (ev: Event) => void) => void;
  removeEventListener: (type: string, listener: (ev: Event) => void) => void;
}

interface NavigatorWithHid extends Navigator {
  hid?: {
    requestDevice: (opts: {
      filters: Array<{ vendorId: number; usagePage?: number }>;
    }) => Promise<WebHidDeviceLike[]>;
    getDevices: () => Promise<WebHidDeviceLike[]>;
    addEventListener?: (type: string, listener: (ev: Event) => void) => void;
    removeEventListener?: (type: string, listener: (ev: Event) => void) => void;
  };
}

export interface V2Command {
  cmdId: number;
  index?: number;
  data?: Uint8Array;
}

export interface ParsedV2SubPacket {
  cmdId: number;
  index: number;
  status: number;
  data: Uint8Array;
}

export interface SayoDeviceInfo {
  modelCode: number;
  firmwareVersion: number;
  firmwareHex: string;
  apiList: number[];
  name: string;
  lcdWidth: number;
  lcdHeight: number;
  lcdHz: number;
}

export interface AnalogKeyRecord {
  keyIndex: number;
  rawData: number;
  rawUm: number;
  zeroPos: number;
  maxValue: number;
  strokeSteps: number; // * 0.05 mm
  rtMode: number;      // 0 = off, 1 = RT, 2 = RT + Full Stroke
  polar: number;
  switchType: number;
  triggerLevelUm: number;
  releaseLevelUm: number;
  rapidTriggerTopUm: number;
  rapidTriggerAreaUm: number;
  rapidTriggerLevelUm: number;
  rapidReleaseLevelUm: number;
  rawBytes: Uint8Array; // exact 24-byte snapshot to preserve calibration & flags
}

export interface HardwareDeviceConfig {
  pollingRate: PollingRate;
  maxUsbSpeedCode: number;
  sleepTimeoutMin: number;
  maxSleepTimeoutMin: number;
}

export interface HardwareHandshake {
  info: SayoDeviceInfo;
  analogKeys: Record<KeyId, AnalogKeyRecord | null>;
  bindings: Record<KeyId, { binding: string; label: string } | null>;
  knob: Partial<KnobConfig> | null;
  deviceConfig: HardwareDeviceConfig | null;
}

export function usbSpeedToPollingRate(code: number): PollingRate {
  switch (code) {
    case 1:
      return 8000;
    case 2:
      return 4000;
    case 3:
      return 2000;
    default:
      return 1000;
  }
}

export function pollingRateToUsbSpeed(hz: PollingRate): number {
  switch (hz) {
    case 8000:
      return 1;
    case 4000:
      return 2;
    case 2000:
      return 3;
    default:
      return 0;
  }
}

const HID_KEYCODE_MAP: Record<number, [string, string]> = {
  0x04: ['A', 'A'], 0x05: ['B', 'B'], 0x06: ['C', 'C'], 0x07: ['D', 'D'],
  0x08: ['E', 'E'], 0x09: ['F', 'F'], 0x0a: ['G', 'G'], 0x0b: ['H', 'H'],
  0x0c: ['I', 'I'], 0x0d: ['J', 'J'], 0x0e: ['K', 'K'], 0x0f: ['L', 'L'],
  0x10: ['M', 'M'], 0x11: ['N', 'N'], 0x12: ['O', 'O'], 0x13: ['P', 'P'],
  0x14: ['Q', 'Q'], 0x15: ['R', 'R'], 0x16: ['S', 'S'], 0x17: ['T', 'T'],
  0x18: ['U', 'U'], 0x19: ['V', 'V'], 0x1a: ['W', 'W'], 0x1b: ['X', 'X'],
  0x1c: ['Y', 'Y'], 0x1d: ['Z', 'Z'],
  0x1e: ['1', '1'], 0x1f: ['2', '2'], 0x20: ['3', '3'], 0x21: ['4', '4'],
  0x22: ['5', '5'], 0x23: ['6', '6'], 0x24: ['7', '7'], 0x25: ['8', '8'],
  0x26: ['9', '9'], 0x27: ['0', '0'],
  0x28: ['Enter', 'ENT'], 0x29: ['Escape', 'ESC'], 0x2a: ['Backspace', 'BSP'],
  0x2b: ['Tab', 'TAB'], 0x2c: ['Space', 'SPC'],
  0x3a: ['F1', 'F1'], 0x3b: ['F2', 'F2'], 0x3c: ['F3', 'F3'], 0x3d: ['F4', 'F4'],
  0x3e: ['F5', 'F5'], 0x3f: ['F6', 'F6'], 0x40: ['F7', 'F7'], 0x41: ['F8', 'F8'],
  0x42: ['F9', 'F9'], 0x43: ['F10', 'F10'], 0x44: ['F11', 'F11'], 0x45: ['F12', 'F12'],
  0x4f: ['ArrowRight', '→'], 0x50: ['ArrowLeft', '←'],
  0x51: ['ArrowDown', '↓'], 0x52: ['ArrowUp', '↑'],
  0x2d: ['-', '-'], 0x2e: ['=', '='],
};

const KEY_NAME_TO_HID: Record<string, number> = Object.fromEntries(
  Object.entries(HID_KEYCODE_MAP).map(([code, [name]]) => [name.toLowerCase(), Number(code)])
);

const MEDIA_ACTION_CODES: Record<string, number> = {
  'brightness +': 0x01,
  'brightness -': 0x02,
  mute: 0x08,
  'vol +': 0x0a,
  'vol -': 0x0b,
  'play/pause': 0x0c,
  mediaplay: 0x0c,
  'prev track': 0x0e,
  mediaprev: 0x0e,
  'next track': 0x0f,
  medianext: 0x0f,
};

const MEDIA_CODE_TO_KNOB: Record<number, string> = {
  0x01: 'Brightness +',
  0x02: 'Brightness -',
  0x08: 'Mute',
  0x0a: 'Vol +',
  0x0b: 'Vol -',
  0x0c: 'Play/Pause',
  0x0e: 'Prev Track',
  0x0f: 'Next Track',
};

/**
 * Encodes a keybind or knob action string into an 8-byte SayoDevice API_KEY_DATA (Fn0 at 0x10..0x17).
 * Modes verified from sayodevice_protocol.xlsx Sheet 3:
 *   0x01 = Keyboard [mod, key0, key1, key2]
 *   0x02 = Mouse    [btn, dx, dy, wheel]
 *   0x03 = Media    [mediaCode, repeat, 0, 0]
 */
function encodeKeyOrKnobAction(rawAction: string): Uint8Array | null {
  const act = rawAction.trim();
  const lower = act.toLowerCase();

  // Media shortcuts
  const mediaCode = MEDIA_ACTION_CODES[lower];
  if (mediaCode !== undefined) {
    return new Uint8Array([0x03, 0x00, 0x00, 0x00, mediaCode, 0x00, 0x00, 0x00]);
  }

  // Mouse wheel actions
  if (lower === 'scroll up') {
    return new Uint8Array([0x02, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01]);
  }
  if (lower === 'scroll down') {
    return new Uint8Array([0x02, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xff]);
  }

  // Named knob keyboard shortcuts
  if (lower === 'zoom +') {
    return new Uint8Array([0x01, 0x00, 0x00, 0x00, 0x01, 0x2e, 0x00, 0x00]); // Ctrl + =
  }
  if (lower === 'zoom -') {
    return new Uint8Array([0x01, 0x00, 0x00, 0x00, 0x01, 0x2d, 0x00, 0x00]); // Ctrl + -
  }
  if (lower === 'reset 100%') {
    return new Uint8Array([0x01, 0x00, 0x00, 0x00, 0x01, 0x27, 0x00, 0x00]); // Ctrl + 0
  }
  if (lower === 'frame -') {
    return new Uint8Array([0x01, 0x00, 0x00, 0x00, 0x00, 0x50, 0x00, 0x00]); // ArrowLeft
  }
  if (lower === 'frame +') {
    return new Uint8Array([0x01, 0x00, 0x00, 0x00, 0x00, 0x4f, 0x00, 0x00]); // ArrowRight
  }

  // Generic keyboard combo (e.g. "Ctrl+Z", "Shift+A", "Space", "ArrowUp")
  let mod = 0;
  const parts = act.split('+').map((p) => p.trim()).filter(Boolean);
  let keyPart = parts.pop() || '';
  for (const p of parts) {
    const pl = p.toLowerCase();
    if (pl === 'ctrl' || pl === 'control') mod |= 0x01;
    else if (pl === 'shift') mod |= 0x02;
    else if (pl === 'alt') mod |= 0x04;
    else if (pl === 'gui' || pl === 'meta' || pl === 'win') mod |= 0x08;
  }
  if (keyPart.toLowerCase() === 'spc') keyPart = 'space';
  const hid = KEY_NAME_TO_HID[keyPart.toLowerCase()];
  if (hid === undefined) return null;
  return new Uint8Array([0x01, 0x00, 0x00, 0x00, mod, hid, 0x00, 0x00]);
}

function decodeKnobAction(data: Uint8Array): string | null {
  if (data.length < 0x18) return null;
  const mode = data[0x10];
  if (mode === 0x03) {
    return MEDIA_CODE_TO_KNOB[data[0x14]] ?? null;
  }
  if (mode === 0x02) {
    const wheel = data[0x17];
    if (wheel === 0x01) return 'Scroll Up';
    if (wheel === 0xff) return 'Scroll Down';
    return null;
  }
  if (mode === 0x01) {
    const mod = data[0x14];
    const hid = data[0x15];
    if (mod === 0x01 && hid === 0x2e) return 'Zoom +';
    if (mod === 0x01 && hid === 0x2d) return 'Zoom -';
    if (mod === 0x01 && hid === 0x27) return 'Reset 100%';
    const mapped = HID_KEYCODE_MAP[hid];
    if (mapped) return mapped[0];
  }
  return null;
}

function decodeKeyBinding(data: Uint8Array): { binding: string; label: string } | null {
  if (data.length < 0x16) return null;
  const mode = data[0x10];
  if (mode === 0x03) {
    const code = data[0x14];
    if (code === 0x0e) return { binding: 'MediaPrev', label: 'PREV' };
    if (code === 0x0c) return { binding: 'MediaPlay', label: 'PLAY' };
    if (code === 0x0f) return { binding: 'MediaNext', label: 'NEXT' };
    return null;
  }
  if (mode === 0x01) {
    const mod = data[0x14];
    const hid = data[0x15];
    const mapped = HID_KEYCODE_MAP[hid];
    if (!mapped) return null;
    if (mod & 0x01) {
      const b = `Ctrl+${mapped[0]}`;
      const lbl = mapped[0] === 'Z' ? 'UNDO' : mapped[0] === 'C' ? 'COPY' : mapped[0] === 'V' ? 'PASTE' : b.slice(0, 5);
      return { binding: b, label: lbl };
    }
    return { binding: mapped[0], label: mapped[1] };
  }
  return null;
}

let logSeq = 1;

export function makePacketLog(
  dir: 'TX' | 'RX' | 'INFO',
  bytes: Uint8Array | null,
  desc: string
): PacketLogEntry {
  const now = new Date();
  const ts = now.toTimeString().slice(0, 8) + '.' + String(now.getMilliseconds()).padStart(3, '0');
  const hex = bytes
    ? Array.from(bytes.slice(0, 14))
        .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
        .join(' ') + (bytes.length > 14 ? ' …' : '')
    : '—';
  return { id: logSeq++, ts, dir, hex, desc };
}

export function isWebHidSupported(): boolean {
  return typeof navigator !== 'undefined' && Boolean((navigator as NavigatorWithHid).hid);
}

/**
 * Calculates SayoDevice API v2 16-bit LE word sum checksum over the FULL 1024-byte wire frame
 * (including Report ID 0x22 at byte 0, with checksum bytes 2..3 zeroed).
 */
export function calcV2Checksum(fullFrame: Uint8Array): number {
  let sum = 0;
  for (let i = 0; i < fullFrame.length; i += 2) {
    if (i === 2) continue; // skip checksum word
    const lo = fullFrame[i];
    const hi = i + 1 < fullFrame.length ? fullFrame[i + 1] : 0;
    sum = (sum + (lo | (hi << 8))) & 0xffff;
  }
  return sum;
}

/**
 * Builds a report payload ready for `device.sendReport(reportId, payload)`.
 * Supports both High-Speed 1024 B (`reportId = 0x22`) and Full-Speed 64 B (`reportId = 0x21`).
 */
export function buildV2ReportPayload(
  commands: V2Command[],
  echo = SAYO_DEFAULT_ECHO,
  reportId = SAYO_REPORT_ID_HS,
  frameSize = 1024
): Uint8Array {
  const full = new Uint8Array(frameSize);
  full[0] = reportId & 0xff;
  full[1] = echo & 0xff;

  let off = 4;
  for (const cmd of commands) {
    const data = cmd.data ?? new Uint8Array(0);
    const totalLen = 4 + data.length;
    const paddedLen = (totalLen + 3) & ~3;
    if (off + paddedLen > full.length) {
      throw new Error(`Command payload exceeds ${frameSize}B frame (${off + paddedLen}B).`);
    }
    full[off] = totalLen & 0xff;
    full[off + 1] = (totalLen >> 8) & 0xff;
    full[off + 2] = cmd.cmdId & 0xff;
    full[off + 3] = (cmd.index ?? 0) & 0xff;
    if (data.length > 0) {
      full.set(data, off + 4);
    }
    off += paddedLen;
  }

  const cs = calcV2Checksum(full);
  full[2] = cs & 0xff;
  full[3] = (cs >> 8) & 0xff;
  return full.slice(1); // frameSize - 1 bytes for WebHID sendReport(reportId, payload)
}

/**
 * Parses sub-packets from a WebHID `inputreport` DataView (excludes leading Report ID byte).
 */
export function parseV2Response(dataView: DataView): {
  echo: number;
  checksum: number;
  commands: ParsedV2SubPacket[];
} {
  const bytes = new Uint8Array(dataView.buffer, dataView.byteOffset, dataView.byteLength);
  const echo = bytes[0] ?? 0;
  const checksum = bytes.length >= 3 ? bytes[1] | (bytes[2] << 8) : 0;
  const commands: ParsedV2SubPacket[] = [];

  let off = 3;
  while (off + 4 <= bytes.length) {
    const rawHdr = bytes[off] | (bytes[off + 1] << 8);
    const len = rawHdr & 0x03ff;
    const status = rawHdr >> 10;
    if (len < 4 || off + len > bytes.length) break;
    const cmdId = bytes[off + 2];
    const index = bytes[off + 3];
    const data = bytes.slice(off + 4, off + len);
    commands.push({ cmdId, index, status, data });
    off += (len + 3) & ~3;
  }

  return { echo, checksum, commands };
}

function readU16LE(b: Uint8Array, off: number): number {
  return b[off] | (b[off + 1] << 8);
}

function readU32LE(b: Uint8Array, off: number): number {
  return (b[off] | (b[off + 1] << 8) | (b[off + 2] << 16) | (b[off + 3] << 24)) >>> 0;
}

function writeU16LE(b: Uint8Array, off: number, val: number): void {
  const v = Math.max(0, Math.min(0xffff, Math.round(val)));
  b[off] = v & 0xff;
  b[off + 1] = (v >> 8) & 0xff;
}

function writeU32LE(b: Uint8Array, off: number, val: number): void {
  const v = val >>> 0;
  b[off] = v & 0xff;
  b[off + 1] = (v >> 8) & 0xff;
  b[off + 2] = (v >> 16) & 0xff;
  b[off + 3] = (v >> 24) & 0xff;
}

function parseAnalogRecord(index: number, data: Uint8Array): AnalogKeyRecord | null {
  if (data.length < 24) return null;
  const rawBytes = data.slice(0, 24);
  return {
    keyIndex: index,
    rawData: readU16LE(rawBytes, 0),
    rawUm: readU16LE(rawBytes, 2),
    zeroPos: readU16LE(rawBytes, 4),
    maxValue: readU16LE(rawBytes, 6),
    strokeSteps: rawBytes[8],
    rtMode: rawBytes[9],
    polar: rawBytes[10],
    switchType: rawBytes[11],
    triggerLevelUm: readU16LE(rawBytes, 12),
    releaseLevelUm: readU16LE(rawBytes, 14),
    rapidTriggerTopUm: readU16LE(rawBytes, 16),
    rapidTriggerAreaUm: readU16LE(rawBytes, 18),
    rapidTriggerLevelUm: readU16LE(rawBytes, 20),
    rapidReleaseLevelUm: readU16LE(rawBytes, 22),
    rawBytes,
  };
}

function decodeUtf16Le(data: Uint8Array): string {
  try {
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    let out = '';
    for (let i = 0; i + 1 < view.byteLength; i += 2) {
      const code = view.getUint16(i, true);
      if (code === 0) break;
      out += String.fromCharCode(code);
    }
    return out.trim();
  } catch {
    return '';
  }
}

/**
 * Encodes a 160x80 canvas into little-endian 16-bit 565 bytes (25,600 bytes)
 * for SayoDevice O3C direct display streaming (`0x3E` + `0x25`).
 * Default `rgb565` matches orange=#FF4D00 correctly; `bgr565` swaps R/B for alternate panels.
 */
export function encodeCanvasToDisplay565(
  canvas: HTMLCanvasElement,
  colorOrder: 'rgb565' | 'bgr565' = 'rgb565'
): Uint8Array {
  const w = 160;
  const h = 80;
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const ctx = off.getContext('2d');
  if (!ctx) return new Uint8Array(w * h * 2);
  ctx.drawImage(canvas, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const out = new Uint8Array(w * h * 2);
  for (let i = 0; i < w * h; i++) {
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

/**
 * Converts a 160x80 canvas into standard big-endian RGB565 bytes for `.bin` file export.
 */
export function encodeCanvasToRGB565(canvas: HTMLCanvasElement): Uint8Array {
  const w = 160;
  const h = 80;
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const ctx = off.getContext('2d');
  if (!ctx) return new Uint8Array(w * h * 2);
  ctx.drawImage(canvas, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const out = new Uint8Array(w * h * 2);
  for (let i = 0; i < w * h; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const rgb565 = ((r & 0xf8) << 8) | ((g & 0xfc) << 3) | (b >> 3);
    out[i * 2] = (rgb565 >> 8) & 0xff;
    out[i * 2 + 1] = rgb565 & 0xff;
  }
  return out;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return { r: 255, g: 77, b: 0 };
  return {
    r: parseInt(clean.slice(0, 2), 16) || 0,
    g: parseInt(clean.slice(2, 4), 16) || 0,
    b: parseInt(clean.slice(4, 6), 16) || 0,
  };
}

/**
 * Packs SayoDevice API v2 LED mode byte (offset 0x10 of CMD 0x11):
 *   bits 7..6: speed (3=1x slow, 2=2x, 1=4x, 0=8x fast)
 *   bits 5..4: colorMode (0=static, 1=loop palette table, 2=random table, 3=random)
 *   bits 3..0: mode (0x00=static, 0x02=breathing, 0x04=wave, 0x0E=fade out)
 */
function packSayoLedMode(speed: number, colorMode: number, mode: number): number {
  const speedBits = speed >= 8 ? 0 : speed >= 6 ? 1 : speed >= 4 ? 2 : 3;
  return ((speedBits & 0x3) << 6) | ((colorMode & 0x3) << 4) | (mode & 0x0f);
}

function hexToRgb565(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  return ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
}

// Verified CMD 0x22 (ScreenMain) LCD_DRAW_DATA layer builders (defaults to 56B on O3C FW 0x090C)
function buildNullLayer(size = 56): Uint8Array {
  return new Uint8Array(size);
}

function buildClearLayer(color565: number, size = 56): Uint8Array {
  const b = new Uint8Array(size);
  b[0] = 0xff; // Clear screen
  b[1] = 0x00;
  b[2] = 0x00; // key_event = 0 (always show)
  b[3] = 0x00; // fn_mask = 0 (never masked)
  writeU16LE(b, 4, 160);
  writeU16LE(b, 6, 80);
  writeU16LE(b, 12, color565);
  return b;
}

function buildAsciiLayer(text: string, x: number, y: number, color565: number, size = 56): Uint8Array {
  const b = new Uint8Array(size);
  b[0] = 0x04; // ASCII text
  b[1] = 0x00;
  b[2] = 0x00;
  b[3] = 0x00;
  b[4] = 0x01; // 16x8 font
  b[5] = 0x01; // transparent background
  writeU16LE(b, 8, x);
  writeU16LE(b, 10, y);
  writeU16LE(b, 12, color565);
  const maxChars = Math.max(0, size - 21);
  const clean = text.slice(0, maxChars);
  for (let i = 0; i < clean.length; i++) {
    b[20 + i] = clean.charCodeAt(i) & 0x7f;
  }
  return b;
}

function buildWidgetLayer(
  subIndex: number,
  widgetId: number,
  x: number,
  y: number,
  color565: number,
  bgColor565 = 0x0000,
  mixedMode = 1,
  size = 56
): Uint8Array {
  const b = new Uint8Array(size);
  b[0] = 0x02; // Widget
  b[1] = subIndex & 0xff;
  b[2] = 0x00;
  b[3] = 0x00;
  b[4] = widgetId & 0xff; // 1=vertical pressure, 4=native BongoCat, 6=clock
  b[5] = mixedMode & 0xff;
  writeU16LE(b, 8, x);
  writeU16LE(b, 10, y);
  writeU16LE(b, 12, color565);
  writeU16LE(b, 14, bgColor565);
  return b;
}

function buildCounterLayer(keyIndex: number, x: number, y: number, color565: number, size = 56): Uint8Array {
  const b = new Uint8Array(size);
  b[0] = 0x03; // Counter
  b[1] = keyIndex & 0xff;
  b[2] = 0x00;
  b[3] = 0x00;
  b[5] = 0x01;
  b[6] = 0x06;
  writeU16LE(b, 8, x);
  writeU16LE(b, 10, y);
  writeU16LE(b, 12, color565);
  return b;
}

function buildPictureLayer(picIndex: number, x: number, y: number, size = 56): Uint8Array {
  const b = new Uint8Array(size);
  b[0] = 0x07; // CustomPic (user image uploaded via CMD 0x20 index=1)
  b[1] = 0x00;
  b[2] = 0x00;
  b[3] = 0x00;
  b[4] = picIndex & 0xff;
  writeU16LE(b, 8, x);
  writeU16LE(b, 10, y);
  return b;
}

function rgb565DistSq(a: number, b: number): number {
  const ar = (a >> 11) & 0x1f;
  const ag = (a >> 5) & 0x3f;
  const ab = a & 0x1f;
  const br = (b >> 11) & 0x1f;
  const bg = (b >> 5) & 0x3f;
  const bb = b & 0x1f;
  const dr = (ar - br) * 2;
  const dg = ag - bg;
  const db = (ab - bb) * 2;
  return dr * dr + dg * dg + db * db;
}

/**
 * Encodes 1 or more 160x80 LE16 565 frames for SayoDevice DISPLAY_DATA:
 * - Single-frame images (`frames.length === 1`) ALWAYS use uncompressed `type = 2`
 *   (avoids O3C hanging on "loading" with single-frame `type = 6`).
 * - Multi-frame animations (`frames.length > 1`) use `type = 6` Palette+RLE
 *   (verified from sayodevice_protocol.xlsx Sheet 7).
 */
export function encodeSayoCompressedAsset(
  frames: Uint8Array[],
  delayMs = 90
): Uint8Array {
  const pixelCount = SS_W * SS_H;
  if (frames.length === 0) return new Uint8Array(12);

  if (frames.length === 1) {
    const raw = new Uint8Array(12 + frames[0].length);
    raw[0] = 2; // uncompressed RGB565
    raw[1] = 1;
    writeU16LE(raw, 2, 0);
    writeU16LE(raw, 4, SS_W);
    writeU16LE(raw, 6, SS_H);
    writeU32LE(raw, 8, frames[0].length);
    raw.set(frames[0], 12);
    return raw;
  }

  // 1. Histogram across all frames to build shared palette (max 250 entries <= 0xFC)
  const counts = new Map<number, number>();
  for (const frame of frames) {
    for (let i = 0; i < pixelCount; i++) {
      const col = frame[i * 2] | (frame[i * 2 + 1] << 8);
      counts.set(col, (counts.get(col) ?? 0) + 1);
    }
  }

  const sorted = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 250);
  const palette = sorted.map(([col]) => col);
  const colToIdx = new Map<number, number>();
  palette.forEach((col, idx) => colToIdx.set(col, idx));

  const resolveIdx = (col: number): number => {
    const exact = colToIdx.get(col);
    if (exact !== undefined) return exact;
    let bestIdx = 0;
    let bestD = Infinity;
    for (let i = 0; i < palette.length; i++) {
      const d = rgb565DistSq(col, palette[i]);
      if (d < bestD) {
        bestD = d;
        bestIdx = i;
      }
    }
    colToIdx.set(col, bestIdx);
    return bestIdx;
  };

  // 2. Encode palette table (LE16) + RLE stream
  const stream: number[] = [];
  for (const col of palette) {
    stream.push(col & 0xff, (col >> 8) & 0xff);
  }

  const clampedDelay = Math.max(20, Math.min(2000, Math.round(delayMs)));
  for (let f = 0; f < frames.length; f++) {
    const frame = frames[f];
    let i = 0;
    while (i < pixelCount) {
      const idx = resolveIdx(frame[i * 2] | (frame[i * 2 + 1] << 8));
      let run = 1;
      while (i + run < pixelCount && run < 255) {
        const nextCol = frame[(i + run) * 2] | (frame[(i + run) * 2 + 1] << 8);
        if (resolveIdx(nextCol) !== idx) break;
        run++;
      }
      if (run >= 4) {
        stream.push(0xff, run, idx);
      } else {
        for (let k = 0; k < run; k++) stream.push(idx);
      }
      i += run;
    }

    if (f < frames.length - 1) {
      stream.push(0xff, 0x02, clampedDelay & 0xff, (clampedDelay >> 8) & 0xff);
    } else {
      stream.push(0xff, 0x03, clampedDelay & 0xff, (clampedDelay >> 8) & 0xff);
    }
  }

  const paddedLen = (stream.length + 3) & ~3;

  const out = new Uint8Array(12 + paddedLen);
  out[0] = 6; // compressed palette+RLE
  out[1] = frames.length & 0xff;
  out[2] = palette.length & 0xff;
  out[3] = 0;
  writeU16LE(out, 4, SS_W);
  writeU16LE(out, 6, SS_H);
  writeU32LE(out, 8, paddedLen);
  out.set(stream, 12);
  return out;
}

function makeOffscreenCanvas(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = SS_W;
  canvas.height = SS_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize 160x80 offscreen canvas');
  return { canvas, ctx };
}

interface PendingWaiter {
  echo: number;
  resolve: (cmds: ParsedV2SubPacket[]) => void;
  reject: (err: Error) => void;
  timer: number;
}

/**
 * Serialized SayoDevice O3C API v2 client (Report ID 0x22, 1024-byte frames).
 */
export class SayoClient {
  readonly device: WebHidDeviceLike;
  readonly isHighSpeed: boolean;
  readonly reportId: number;
  readonly frameSize: number;
  private onLog: (entry: PacketLogEntry) => void;
  private queue: Promise<unknown> = Promise.resolve();
  private pending: PendingWaiter | null = null;
  private echoSeq = 0x12;
  private analogCache: Partial<Record<number, AnalogKeyRecord>> = {};
  private keyCache: Partial<Record<number, Uint8Array>> = {};
  private lightCache: Partial<Record<number, Uint8Array>> = {};
  private colorTableIndices: number[] = [];
  private colorTableSize = 32;
  private deviceConfigCache: Uint8Array | null = null;
  private originalScreenLayers: Uint8Array[] = [];
  private screenLayerCount = 16;
  private screenLayerSize = 56;
  private closed = false;
  private inputHandler: (ev: Event) => void;

  constructor(device: WebHidDeviceLike, onLog: (entry: PacketLogEntry) => void) {
    this.device = device;
    this.isHighSpeed = Boolean(device.collections?.some((c) => c.usagePage === 0xff12));
    this.reportId = this.isHighSpeed ? SAYO_REPORT_ID_HS : SAYO_REPORT_ID_FS;
    this.frameSize = this.isHighSpeed ? 1024 : 64;
    this.onLog = onLog;
    this.inputHandler = (ev: Event) => this.handleInputReport(ev);
    device.addEventListener('inputreport', this.inputHandler);
  }

  private nextEcho(): number {
    this.echoSeq = this.echoSeq >= 0xfe ? 0x10 : this.echoSeq + 1;
    return this.echoSeq;
  }

  private handleInputReport(ev: Event): void {
    const rep = ev as WebHidInputReportEventLike;
    if (rep.reportId !== this.reportId) return;
    const parsed = parseV2Response(rep.data);
    // Ignore unsolicited echo=0x00 waveform push frames (cmd 0xFF)
    if (parsed.echo === 0x00) return;

    if (this.pending && parsed.echo === this.pending.echo) {
      const w = this.pending;
      this.pending = null;
      window.clearTimeout(w.timer);
      w.resolve(parsed.commands);
    }
  }

  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.queue.then(fn, fn);
    this.queue = run.catch(() => {});
    return run;
  }

  private async transactRaw(
    commands: V2Command[],
    timeoutMs = 400,
    echoOverride?: number
  ): Promise<ParsedV2SubPacket[]> {
    if (this.closed || !this.device.opened) {
      throw new Error('Device disconnected');
    }
    const echo = echoOverride ?? this.nextEcho();
    const payload = buildV2ReportPayload(commands, echo, this.reportId, this.frameSize);

    const waitPromise = new Promise<ParsedV2SubPacket[]>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        if (this.pending && this.pending.echo === echo) {
          this.pending = null;
          reject(new Error(`Timeout waiting for cmd 0x${commands[0].cmdId.toString(16).toUpperCase()}`));
        }
      }, timeoutMs);
      this.pending = { echo, resolve, reject, timer };
    });

    await this.device.sendReport(this.reportId, payload);
    return waitPromise;
  }

  /**
   * Automatically sends commands in batches that fit within BOTH request and reply limits:
   * - High-Speed (1024 B): up to 8 commands or 900 B payload per packet
   * - Full-Speed (64 B): 1 command per packet so 47–60 B replies never truncate!
   */
  private async transactBatched(
    commands: V2Command[],
    timeoutMs = 400
  ): Promise<ParsedV2SubPacket[]> {
    if (!this.isHighSpeed) {
      const out: ParsedV2SubPacket[] = [];
      for (const cmd of commands) {
        const res = await this.transactRaw([cmd], timeoutMs);
        out.push(...res);
      }
      return out;
    }

    const out: ParsedV2SubPacket[] = [];
    let batch: V2Command[] = [];
    let batchBytes = 4;
    for (const cmd of commands) {
      const cmdLen = ((4 + (cmd.data?.length ?? 0)) + 3) & ~3;
      if (batch.length > 0 && (batchBytes + cmdLen > 960 || batch.length >= 6)) {
        out.push(...(await this.transactRaw(batch, timeoutMs)));
        batch = [];
        batchBytes = 4;
      }
      batch.push(cmd);
      batchBytes += cmdLen;
    }
    if (batch.length > 0) {
      out.push(...(await this.transactRaw(batch, timeoutMs)));
    }
    return out;
  }

  private async sendFireAndForget(commands: V2Command[], echo = 0x04): Promise<void> {
    if (this.closed || !this.device.opened) return;
    const payload = buildV2ReportPayload(commands, echo, this.reportId, this.frameSize);
    await this.device.sendReport(this.reportId, payload);
  }

  async close(): Promise<void> {
    this.closed = true;
    if (this.pending) {
      window.clearTimeout(this.pending.timer);
      this.pending.reject(new Error('Client closed'));
      this.pending = null;
    }
    this.device.removeEventListener('inputreport', this.inputHandler);
    if (this.device.opened) {
      await this.device.close();
    }
  }

  async handshake(): Promise<HardwareHandshake> {
    return this.enqueue(async () => {
      const infoRes = await this.transactBatched([
        { cmdId: CMD.INFO, index: 0 },
        { cmdId: CMD.SYS_INFO, index: 0 },
      ]);
      const infoPkt = infoRes.find((r) => r.cmdId === CMD.INFO);
      const sysPkt = infoRes.find((r) => r.cmdId === CMD.SYS_INFO);
      if (!infoPkt || infoPkt.data.length < 12) {
        throw new Error('Unexpected INFO (0x00) response from device.');
      }

      const modelCode = readU16LE(infoPkt.data, 0);
      const firmwareVersion = readU16LE(infoPkt.data, 2);
      const apiList = Array.from(infoPkt.data.slice(12));
      if (modelCode === 0 || !apiList.includes(CMD.ANALOG_KEY_2) || !apiList.includes(CMD.SAVE_ALL)) {
        throw new Error('Unsupported firmware or bootloader mode (missing 0x1C / 0x0D).');
      }

      let lcdWidth = 160;
      let lcdHeight = 80;
      let lcdHz = 60;
      if (sysPkt && sysPkt.data.length >= 6) {
        lcdWidth = readU16LE(sysPkt.data, 0) || 160;
        lcdHeight = readU16LE(sysPkt.data, 2) || 80;
        lcdHz = readU16LE(sysPkt.data, 4) || 60;
      }

      let name = this.device.productName || 'SayoDevice O3C';
      try {
        const nameRes = await this.transactRaw([{ cmdId: CMD.DEVICE_NAME, index: 0 }], 250);
        const namePkt = nameRes.find((r) => r.cmdId === CMD.DEVICE_NAME);
        if (namePkt && namePkt.data.length >= 2) {
          const decoded = decodeUtf16Le(namePkt.data);
          if (decoded) name = decoded;
        }
      } catch {
        // Keep productName fallback
      }

      const fwHex = `0x${firmwareVersion.toString(16).padStart(4, '0').toUpperCase()}`;
      this.onLog(
        makePacketLog(
          'RX',
          infoPkt.data,
          `Handshake OK (${this.isHighSpeed ? '8000Hz 0x22' : '1000Hz 0x21'}): ${name} · FW ${fwHex} · ${lcdWidth}×${lcdHeight}@${lcdHz}Hz`
        )
      );

      // Read real analog configs for K1, K2, K3 (0x1C)
      const analogRes = await this.transactBatched([
        { cmdId: CMD.ANALOG_KEY_2, index: 0 },
        { cmdId: CMD.ANALOG_KEY_2, index: 1 },
        { cmdId: CMD.ANALOG_KEY_2, index: 2 },
      ]);
      const analogKeys: Record<KeyId, AnalogKeyRecord | null> = { K1: null, K2: null, K3: null };
      const keyIds: KeyId[] = ['K1', 'K2', 'K3'];
      for (let i = 0; i < 3; i++) {
        const p = analogRes.find((r) => r.cmdId === CMD.ANALOG_KEY_2 && r.index === i);
        if (p && p.status === 0) {
          const rec = parseAnalogRecord(i, p.data);
          if (rec) {
            this.analogCache[i] = rec;
            analogKeys[keyIds[i]] = rec;
            this.onLog(
              makePacketLog(
                'RX',
                rec.rawBytes,
                `Read ${keyIds[i]}: trig ${(rec.triggerLevelUm / 1000).toFixed(2)}mm · RT ${rec.rtMode > 0 ? `${(rec.rapidTriggerLevelUm / 1000).toFixed(2)}/${(rec.rapidReleaseLevelUm / 1000).toFixed(2)}` : 'OFF'} · rest ${(rec.rawUm / 1000).toFixed(2)}mm`
              )
            );
          }
        }
      }

      // Read real key bindings (0..2) AND knob actions (3=press, 4=left, 5=right) via CMD 0x10
      const bindings: Record<KeyId, { binding: string; label: string } | null> = {
        K1: null,
        K2: null,
        K3: null,
      };
      const knob: Partial<KnobConfig> = {};
      try {
        const keyRes = await this.transactBatched(
          [0, 1, 2, 3, 4, 5].map((i) => ({ cmdId: CMD.KEY, index: i })),
          320
        );
        for (let i = 0; i < 6; i++) {
          const kp = keyRes.find((r) => r.cmdId === CMD.KEY && r.index === i);
          if (!kp || kp.status !== 0 || kp.data.length < 0x18) continue;
          this.keyCache[i] = kp.data.slice();
          if (i < 3) {
            bindings[keyIds[i]] = decodeKeyBinding(kp.data);
          } else {
            const act = decodeKnobAction(kp.data);
            if (act) {
              if (i === 3) knob.press = act;
              else if (i === 4) knob.rotateLeft = act;
              else if (i === 5) knob.rotateRight = act;
            }
          }
        }
        this.onLog(
          makePacketLog(
            'RX',
            null,
            `CMD 0x10 loaded: Knob L=${knob.rotateLeft ?? '?'} / R=${knob.rotateRight ?? '?'} / Press=${knob.press ?? '?'}`
          )
        );
      } catch {
        // Optional
      }

      // Probe available ColorTable (CMD 0x12) palette slots for directional Rainbow Wave
      try {
        const ctRes = await this.transactBatched(
          [0, 1, 2, 3, 4, 5].map((i) => ({ cmdId: CMD.COLOR_TABLE, index: i })),
          280
        );
        const found: number[] = [];
        for (let i = 0; i < 6; i++) {
          const cp = ctRes.find((r) => r.cmdId === CMD.COLOR_TABLE && r.index === i);
          if (cp && cp.status === 0 && cp.data.length >= 20) {
            found.push(i);
            this.colorTableSize = cp.data.length;
          }
        }
        this.colorTableIndices = found;
        this.onLog(
          makePacketLog(
            'RX',
            null,
            `CMD 0x12 palettes: [${found.join(', ') || 'none'}] × ${this.colorTableSize}B`
          )
        );
      } catch {
        // Optional probe
      }

      // Cache original onboard ScreenMain (0x22) layers 0..15 and detect exact count + byte size
      try {
        const indices = Array.from({ length: 16 }, (_, i) => i);
        const scRes = await this.transactBatched(
          indices.map((i) => ({ cmdId: CMD.SCREEN_MAIN, index: i })),
          350
        );
        const cached: Uint8Array[] = [];
        for (let i = 0; i < 16; i++) {
          const sp = scRes.find((r) => r.cmdId === CMD.SCREEN_MAIN && r.index === i);
          if (sp && sp.status === 0 && sp.data.length >= 20) {
            cached.push(sp.data.slice());
          }
        }
        if (cached.length > 0) {
          this.originalScreenLayers = cached;
          this.screenLayerCount = cached.length;
          this.screenLayerSize = cached[0].length;
        }
        this.onLog(
          makePacketLog(
            'RX',
            null,
            `ScreenMain detected: ${this.screenLayerCount} layers × ${this.screenLayerSize}B`
          )
        );
      } catch {
        // Optional cache — keeps 16 × 56B defaults
      }

      // Read device settings (CMD 0x03) for USB polling rate & LCD sleep timeout
      let deviceConfig: HardwareDeviceConfig | null = null;
      try {
        const cfgRes = await this.transactRaw([{ cmdId: CMD.SETTING, index: 0 }], 300);
        const cfgPkt = cfgRes.find((r) => r.cmdId === CMD.SETTING && r.index === 0);
        if (cfgPkt && cfgPkt.status === 0 && cfgPkt.data.length >= 24) {
          this.deviceConfigCache = cfgPkt.data.slice();
          const usbSpeedCode = cfgPkt.data[22];
          const maxUsbSpeedCode = cfgPkt.data[23];
          const sleepTimeoutMin = cfgPkt.data[10];
          const maxSleepTimeoutMin = cfgPkt.data[11] || 30;
          deviceConfig = {
            pollingRate: usbSpeedToPollingRate(usbSpeedCode),
            maxUsbSpeedCode,
            sleepTimeoutMin,
            maxSleepTimeoutMin,
          };
          this.onLog(
            makePacketLog(
              'RX',
              cfgPkt.data.subarray(0, 14),
              `CMD 0x03: USB=${deviceConfig.pollingRate}Hz (code ${usbSpeedCode}/${maxUsbSpeedCode}) · Sleep=${sleepTimeoutMin}m (max ${maxSleepTimeoutMin}m)`
            )
          );
        }
      } catch {
        // Optional read
      }

      return {
        info: { modelCode, firmwareVersion, firmwareHex: fwHex, apiList, name, lcdWidth, lcdHeight, lcdHz },
        analogKeys,
        bindings,
        knob: Object.keys(knob).length > 0 ? knob : null,
        deviceConfig,
      };
    });
  }

  /**
   * Reads real live Hall-effect travel (0x15) AND key status bitmask (0x1E) in one 1024B packet.
   */
  async pollLiveState(): Promise<{ depthMm: Record<KeyId, number>; keyMask: number } | null> {
    if (this.closed || !this.device.opened) return null;
    try {
      const res = await this.enqueue(() =>
        this.transactRaw(
          [
            { cmdId: CMD.HALL_INFO_UM, index: 0x01, data: new Uint8Array([0x00]) },
            { cmdId: CMD.KEY_STATUS, index: 0x00 },
          ],
          120
        )
      );
      const p = res.find((r) => r.cmdId === CMD.HALL_INFO_UM && r.index === 0x01);
      if (!p || p.data.length < 6) return null;
      const ks = res.find((r) => r.cmdId === CMD.KEY_STATUS);
      const keyMask = ks && ks.data.length >= 1 ? ks.data[0] : 0;
      return {
        depthMm: {
          K1: Math.min(4.0, readU16LE(p.data, 0) / 1000),
          K2: Math.min(4.0, readU16LE(p.data, 2) / 1000),
          K3: Math.min(4.0, readU16LE(p.data, 4) / 1000),
        },
        keyMask,
      };
    } catch {
      return null;
    }
  }

  /**
   * Safely read-modify-writes K1..K3 analog settings (0x1C), RGB (0x11), USB speed (0x03),
   * then commits to flash (0x0D). Preserves calibration & all untouched bytes!
   */
  async saveProfile(profile: Profile): Promise<{ usbSpeedChanged: boolean }> {
    return this.enqueue(async () => {
      const keyIds: KeyId[] = ['K1', 'K2', 'K3'];

      for (let i = 0; i < 3; i++) {
        const cfg: KeyConfig = profile.keys[keyIds[i]];

        // Always fetch fresh record first so calibration bytes stay 100% intact
        const readRes = await this.transactRaw([{ cmdId: CMD.ANALOG_KEY_2, index: i }], 300);
        const readPkt = readRes.find((r) => r.cmdId === CMD.ANALOG_KEY_2 && r.index === i);
        const fresh = readPkt && readPkt.status === 0 ? parseAnalogRecord(i, readPkt.data) : this.analogCache[i];
        if (!fresh) {
          this.onLog(makePacketLog('INFO', null, `Skipped ${keyIds[i]}: could not read 0x1C record`));
          continue;
        }

        const out = fresh.rawBytes.slice();
        const strokeUm = Math.max(500, fresh.strokeSteps * 50 || 4000);
        const triggerUm = Math.max(50, Math.min(strokeUm, Math.round(cfg.actuationMm * 1000)));
        let releaseUm = readU16LE(out, 14);
        if (releaseUm === 0) {
          releaseUm = Math.max(50, triggerUm - 100);
        } else if (releaseUm > triggerUm) {
          releaseUm = triggerUm;
        }

        const rtMode = cfg.rtEnabled ? (cfg.continuousRt ? 2 : 1) : 0;
        const rtPressUm = Math.max(20, Math.min(2000, Math.round(cfg.rtPressMm * 1000)));
        const rtReleaseUm = Math.max(20, Math.min(2000, Math.round(cfg.rtReleaseMm * 1000)));

        out[9] = rtMode;
        writeU16LE(out, 12, triggerUm);
        writeU16LE(out, 14, releaseUm);
        writeU16LE(out, 20, rtPressUm);
        writeU16LE(out, 22, rtReleaseUm);

        const writeRes = await this.transactRaw([{ cmdId: CMD.ANALOG_KEY_2, index: i, data: out }], 350);
        const ack = writeRes.find((r) => r.cmdId === CMD.ANALOG_KEY_2 && r.index === i);
        if (ack && ack.status === 0) {
          const updated = parseAnalogRecord(i, ack.data);
          if (updated) this.analogCache[i] = updated;
          this.onLog(
            makePacketLog(
              'TX',
              out,
              `Write ${keyIds[i]} OK: ACT ${(triggerUm / 1000).toFixed(2)}mm · RT ${rtMode > 0 ? `ON(${rtMode}) ${(rtPressUm / 1000).toFixed(2)}/${(rtReleaseUm / 1000).toFixed(2)}` : 'OFF'}`
            )
          );
        } else {
          this.onLog(makePacketLog('INFO', null, `Write ${keyIds[i]} returned status ${ack?.status ?? 'none'}`));
        }
      }

      // Safe read-modify-write for keybinds (0..2) and knob actions (3=press, 4=left, 5=right)
      await this.writeKeybindsAndKnobInternal(profile);

      // Safe read-modify-write for key LEDs (0x11) + directional rainbow palettes (0x12)
      await this.writeRgbInternal(profile.rgb);

      // Safe read-modify-write for USB polling rate (0x03 offset 22)
      const usbSpeedChanged = await this.writeDeviceSettingsInternal({
        pollingRate: profile.pollingRate,
      });

      // Commit RAM changes to flash (0x0D with magic constant 0x7296 -> [0x96, 0x72])
      const savePayload = new Uint8Array([0x96, 0x72]);
      const saveRes = await this.transactRaw([{ cmdId: CMD.SAVE_ALL, index: 0, data: savePayload }], 600);
      const saveAck = saveRes.find((r) => r.cmdId === CMD.SAVE_ALL);
      this.onLog(
        makePacketLog(
          saveAck && saveAck.status === 0 ? 'RX' : 'INFO',
          savePayload,
          saveAck && saveAck.status === 0
            ? 'Saved to O3C flash (cmd 0x0D ACK)'
            : 'Flash save (0x0D) sent — awaiting confirmation'
        )
      );
      return { usbSpeedChanged };
    });
  }

  /**
   * Public safe read-modify-write for USB polling rate (`offset 22`) and LCD sleep timeout (`offset 10`).
   */
  async writeDeviceSettings(
    opts: { pollingRate?: PollingRate; sleepTimeoutMin?: number },
    commitToFlash = false
  ): Promise<boolean> {
    return this.enqueue(async () => {
      const usbSpeedChanged = await this.writeDeviceSettingsInternal(opts);
      if (commitToFlash) {
        const savePayload = new Uint8Array([0x96, 0x72]);
        await this.transactRaw([{ cmdId: CMD.SAVE_ALL, index: 0, data: savePayload }], 800);
      }
      return usbSpeedChanged;
    });
  }

  private async writeDeviceSettingsInternal(opts: {
    pollingRate?: PollingRate;
    sleepTimeoutMin?: number;
  }): Promise<boolean> {
    if (!this.deviceConfigCache || this.deviceConfigCache.length < 24) {
      try {
        const rd = await this.transactRaw([{ cmdId: CMD.SETTING, index: 0 }], 300);
        const pkt = rd.find((r) => r.cmdId === CMD.SETTING && r.index === 0);
        if (pkt && pkt.status === 0 && pkt.data.length >= 24) {
          this.deviceConfigCache = pkt.data.slice();
        }
      } catch {
        return false;
      }
    }
    if (!this.deviceConfigCache || this.deviceConfigCache.length < 24) return false;

    const out = this.deviceConfigCache.slice();
    let changed = false;
    let usbSpeedChanged = false;

    if (opts.pollingRate !== undefined) {
      const targetCode = pollingRateToUsbSpeed(opts.pollingRate);
      const maxCode = out[23] || 3;
      const clamped = Math.max(0, Math.min(maxCode, targetCode));
      if (out[22] !== clamped) {
        out[22] = clamped;
        changed = true;
        usbSpeedChanged = true;
      }
    }

    if (opts.sleepTimeoutMin !== undefined) {
      const maxSleep = out[11] || 30;
      const clamped = Math.max(0, Math.min(maxSleep, Math.round(opts.sleepTimeoutMin)));
      if (out[10] !== clamped) {
        out[10] = clamped;
        changed = true;
      }
    }

    if (!changed) return false;

    const res = await this.transactRaw([{ cmdId: CMD.SETTING, index: 0, data: out }], 400);
    const ack = res.find((r) => r.cmdId === CMD.SETTING && r.index === 0);
    if (ack && ack.status === 0) {
      this.deviceConfigCache = ack.data.length >= 24 ? ack.data.slice() : out;
      this.onLog(
        makePacketLog(
          'TX',
          new Uint8Array([out[10], out[11], out[22], out[23]]),
          `CMD 0x03 updated: USB=${usbSpeedToPollingRate(out[22])}Hz · Sleep=${out[10]}m`
        )
      );
      return usbSpeedChanged;
    }
    this.onLog(
      makePacketLog(
        'INFO',
        null,
        `CMD 0x03 write returned status=0x${(ack?.status ?? 0xff).toString(16).toUpperCase()}`
      )
    );
    return false;
  }

  /**
   * Live-applies RGB settings to K1..K3 via CMD 0x11 (preserving header bytes 0x00..0x0F).
   * Optionally commits changes permanently to O3C flash (CMD 0x0D).
   */
  async applyRgb(rgb: RgbConfig, commitToFlash = false): Promise<void> {
    return this.enqueue(async () => {
      await this.writeRgbInternal(rgb);
      if (commitToFlash) {
        const savePayload = new Uint8Array([0x96, 0x72]);
        const saveRes = await this.transactRaw(
          [{ cmdId: CMD.SAVE_ALL, index: 0, data: savePayload }],
          600
        );
        const saveAck = saveRes.find((r) => r.cmdId === CMD.SAVE_ALL);
        this.onLog(
          makePacketLog(
            saveAck && saveAck.status === 0 ? 'RX' : 'INFO',
            savePayload,
            saveAck && saveAck.status === 0
              ? 'RGB saved to O3C flash (cmd 0x0D ACK)'
              : 'RGB flash save (0x0D) sent'
          )
        );
      }
    });
  }

  private async writeKeybindsAndKnobInternal(profile: Profile): Promise<void> {
    const missing = [0, 1, 2, 3, 4, 5].filter((idx) => !this.keyCache[idx]);
    if (missing.length > 0) {
      try {
        const rd = await this.transactBatched(
          missing.map((idx) => ({ cmdId: CMD.KEY, index: idx })),
          300
        );
        for (const idx of missing) {
          const kp = rd.find((r) => r.cmdId === CMD.KEY && r.index === idx);
          if (kp && kp.status === 0 && kp.data.length >= 0x18) {
            this.keyCache[idx] = kp.data.slice();
          }
        }
      } catch {
        // continue with cached slots
      }
    }

    const targets: Array<[number, string, string]> = [
      [0, 'K1', profile.keys.K1.binding],
      [1, 'K2', profile.keys.K2.binding],
      [2, 'K3', profile.keys.K3.binding],
      [3, 'Knob Press', profile.knob.press],
      [4, 'Knob Left', profile.knob.rotateLeft],
      [5, 'Knob Right', profile.knob.rotateRight],
    ];

    for (const [idx, label, action] of targets) {
      const cached = this.keyCache[idx];
      const fn0 = encodeKeyOrKnobAction(action);
      if (!cached || !fn0) continue;

      let differs = false;
      for (let b = 0; b < 8; b++) {
        if (cached[0x10 + b] !== fn0[b]) {
          differs = true;
          break;
        }
      }
      if (!differs) continue;

      const out = cached.slice();
      out.set(fn0, 0x10);
      const res = await this.transactRaw([{ cmdId: CMD.KEY, index: idx, data: out }], 350);
      const ack = res.find((r) => r.cmdId === CMD.KEY && r.index === idx);
      if (ack && ack.status === 0) {
        this.keyCache[idx] = ack.data.length >= 0x18 ? ack.data.slice() : out;
        this.onLog(
          makePacketLog('TX', fn0, `Write ${label} OK → ${action} (CMD 0x10 idx ${idx})`)
        );
      } else {
        this.onLog(
          makePacketLog(
            'INFO',
            fn0,
            `Write ${label} failed (status=0x${(ack?.status ?? 0xff).toString(16).toUpperCase()})`
          )
        );
      }
    }
  }

  private async writeRgbInternal(rgb: RgbConfig): Promise<void> {
    const base = hexToRgb(rgb.color);
    const scale = rgb.mode === 'off' ? 0 : Math.max(0, Math.min(100, rgb.brightness)) / 100;
    const r = Math.round(base.r * scale);
    const g = Math.round(base.g * scale);
    const b = Math.round(base.b * scale);

    // Ensure cached 56-byte CMD 0x11 templates exist so bytes 0x00..0x0F (incl. 0x0C fillet_angle!) stay untouched
    const missing = ([0, 1, 2] as const).filter((idx) => !this.lightCache[idx]);
    if (missing.length > 0) {
      try {
        const rd = await this.transactBatched(
          missing.map((idx) => ({ cmdId: CMD.LIGHT, index: idx })),
          280
        );
        for (const idx of missing) {
          const lp = rd.find((x) => x.cmdId === CMD.LIGHT && x.index === idx);
          if (lp && lp.status === 0 && lp.data.length >= 24) {
            this.lightCache[idx] = lp.data.slice();
          }
        }
      } catch {
        // Continue with cached/skipped entries
      }
    }

    let modeByte = packSayoLedMode(3, 0, 0x00); // static
    let eventByte = 0x00;
    let lightTime = 0x64;
    let darkTime = 0x64;
    let tableNums: [number, number, number] = [0, 0, 0];
    let outR = r;
    let outG = g;
    let outB = b;

    const dir = rgb.rainbowDirection || 'ltr';

    switch (rgb.mode) {
      case 'static':
        modeByte = packSayoLedMode(3, 0, 0x00);
        eventByte = 0x00;
        break;
      case 'reactive':
        modeByte = packSayoLedMode(rgb.speed, 0, 0x0e); // FADE_OUT on keypress
        eventByte = 0x01;
        break;
      case 'breathing':
        modeByte = packSayoLedMode(rgb.speed, 0, 0x02); // BREATHING
        eventByte = 0x00;
        break;
      case 'rainbow': {
        modeByte = packSayoLedMode(rgb.speed, 1, 0x04); // WAVE looping color table
        eventByte = 0x00;
        outR = Math.round(255 * scale);
        outG = Math.round(255 * scale);
        outB = Math.round(255 * scale);

        const palScale = rgb.brightness > 0 ? Math.max(0.05, scale) : 0;
        const stops: Array<[number, number, number]> = [
          [255, 0, 0],     // Red
          [255, 220, 0],   // Yellow
          [0, 255, 60],    // Green
          [0, 220, 255],   // Cyan
          [0, 60, 255],    // Blue
          [220, 0, 255],   // Magenta
        ];
        const buildTable = (shift: number): Uint8Array => {
          const tbl = new Uint8Array(Math.max(this.colorTableSize, 2 + stops.length * 3));
          tbl[0] = stops.length;
          tbl[1] = 0;
          for (let s = 0; s < stops.length; s++) {
            const [sr, sg, sb] = stops[(s + shift) % stops.length];
            tbl[2 + s * 3] = Math.round(sr * palScale);
            tbl[2 + s * 3 + 1] = Math.round(sg * palScale);
            tbl[2 + s * 3 + 2] = Math.round(sb * palScale);
          }
          return tbl;
        };

        const avail = this.colorTableIndices;
        const slots: [number, number, number] =
          avail.includes(1) && avail.includes(2) && avail.includes(3)
            ? [1, 2, 3]
            : avail.length >= 3
              ? [avail[0], avail[1], avail[2]]
              : [avail[0] ?? 1, avail[0] ?? 1, avail[0] ?? 1];

        try {
          if (dir === 'sync' || slots[0] === slots[1]) {
            await this.transactRaw([{ cmdId: CMD.COLOR_TABLE, index: slots[0], data: buildTable(0) }], 280);
            tableNums = [slots[0], slots[0], slots[0]];
          } else {
            await this.transactBatched(
              [
                { cmdId: CMD.COLOR_TABLE, index: slots[0], data: buildTable(0) },
                { cmdId: CMD.COLOR_TABLE, index: slots[1], data: buildTable(5) },
                { cmdId: CMD.COLOR_TABLE, index: slots[2], data: buildTable(4) },
              ],
              320
            );
            tableNums = dir === 'rtl' ? [slots[2], slots[1], slots[0]] : [slots[0], slots[1], slots[2]];
          }
        } catch {
          tableNums = [1, 1, 1];
        }
        break;
      }
      case 'off':
        modeByte = packSayoLedMode(3, 0, 0x00);
        eventByte = 0x00;
        lightTime = 0x00;
        darkTime = 0x00;
        outR = 0;
        outG = 0;
        outB = 0;
        break;
    }

    const writeCmds: V2Command[] = [];
    for (let i = 0; i < 3; i++) {
      const cached = this.lightCache[i];
      if (!cached || cached.length < 24) continue;
      const out = cached.slice();
      // Preserve 0x00..0x0F (including 0x0C fillet_angle!) verbatim
      out[0x10] = modeByte;
      out[0x11] = eventByte;
      out[0x12] = lightTime;
      out[0x13] = darkTime;
      out[0x14] = outR;
      out[0x15] = outG;
      out[0x16] = outB;
      out[0x17] = tableNums[i];
      this.lightCache[i] = out;
      writeCmds.push({ cmdId: CMD.LIGHT, index: i, data: out });
    }

    if (writeCmds.length === 0) {
      this.onLog(makePacketLog('INFO', null, 'RGB skipped: could not read CMD 0x11 from O3C'));
      return;
    }

    try {
      await this.transactBatched(writeCmds, 300);
      this.onLog(
        makePacketLog(
          'TX',
          new Uint8Array([modeByte, eventByte, lightTime, darkTime, outR, outG, outB, tableNums[0]]),
          rgb.mode === 'rainbow'
            ? `RGB RAINBOW (${dir.toUpperCase()}) tbl=[${tableNums.join(',')}] @ ${rgb.brightness}% → K1..K3`
            : `RGB ${rgb.mode.toUpperCase()} (${outR},${outG},${outB}) @ ${rgb.brightness}% → K1..K3`
        )
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Write failed';
      this.onLog(makePacketLog('INFO', null, `RGB write error: ${msg}`));
    }
  }

  /**
   * Sends a live 160x80 16-bit 565 frame directly to the physical SayoDevice O3C IPS screen
   * using verified `0x3E` (enter direct display override) + 26x `0x25` chunks (1012B each).
   */
  async flashScreenFrame(
    canvas: HTMLCanvasElement,
    colorOrder: 'rgb565' | 'bgr565' = 'rgb565',
    onProgress?: (pct: number) => void,
    silent = false
  ): Promise<void> {
    return this.enqueue(async () => {
      const frame = encodeCanvasToDisplay565(canvas, colorOrder);
      // High-Speed (1024 B): 1012 B pixel chunks; Full-Speed (64 B): 52 B pixel chunks (4+4+52 = 60 B <= 60 B)
      const chunkSize = this.isHighSpeed ? 1012 : 52;
      const totalChunks = Math.ceil(frame.length / chunkSize);

      // 0x3E enter direct display mode (payload: 4 zero bytes + 0x01)
      await this.sendFireAndForget(
        [{ cmdId: CMD.DISPLAY_OVERRIDE, index: 0, data: new Uint8Array([0, 0, 0, 0, 1]) }],
        0x04
      );

      if (!silent) {
        this.onLog(
          makePacketLog(
            'TX',
            new Uint8Array([this.reportId, 0x04, 0x3e, 0x00, 0x01]),
            `Display override ON (0x3E) · ${frame.length}B ${colorOrder.toUpperCase()} (${totalChunks} chunks)`
          )
        );
      }

      for (let i = 0; i < totalChunks; i++) {
        const offset = i * chunkSize;
        const slice = frame.subarray(offset, offset + chunkSize);
        const data = new Uint8Array(4 + slice.length);
        writeU32LE(data, 0, offset);
        data.set(slice, 4);
        await this.sendFireAndForget([{ cmdId: CMD.DISPLAY, index: 0, data }], 0x04);
        if (!this.isHighSpeed && i % 32 === 0) {
          await new Promise((r) => window.setTimeout(r, 1));
        }
        if (onProgress && (i % Math.max(1, Math.floor(totalChunks / 12)) === 0 || i === totalChunks - 1)) {
          onProgress(Math.round(((i + 1) / totalChunks) * 100));
        }
      }

      if (!silent) {
        this.onLog(
          makePacketLog('RX', new Uint8Array([0x22, 0x04, 0x25, 0x00]), `O3C 160×80 frame sent (${colorOrder.toUpperCase()})`)
        );
      }
    });
  }

  /**
   * Uploads 1 or more DISPLAY_DATA assets (static, compressed RLE, or multi-frame animations)
   * into the O3C user image flash bank (`CMD 0x20`, `index = 1`) aligned to 4KB SPI sectors.
   */
  private async uploadDisplayAssetsToFlash(
    assets: Uint8Array[],
    onProgress?: (pct: number) => void
  ): Promise<void> {
    // 1. Probe max user image flash capacity using address 0xFFFFFFFF
    let maxBytes = 0;
    try {
      const probeRes = await this.transactRaw(
        [{ cmdId: CMD.IMAGE, index: 1, data: new Uint8Array([0xff, 0xff, 0xff, 0xff]) }],
        500
      );
      const probePkt = probeRes.find((r) => r.cmdId === CMD.IMAGE && r.index === 1);
      if (probePkt && probePkt.status === 0x11 && probePkt.data.length >= 4) {
        maxBytes = readU32LE(probePkt.data, 0);
      }
      this.onLog(
        makePacketLog(
          'RX',
          probePkt?.data ?? null,
          `CMD 0x20 user image bank probe: status=0x${(probePkt?.status ?? 0xff).toString(16).toUpperCase()} max=${maxBytes}B`
        )
      );
    } catch {
      this.onLog(makePacketLog('INFO', null, 'CMD 0x20 capacity probe timed out — continuing upload'));
    }

    // 2. Concatenate all DISPLAY_DATA assets & zero-pad to 4096B sector alignment
    const rawTotal = assets.reduce((sum, a) => sum + a.length, 0);
    const alignedLen = Math.ceil(rawTotal / 4096) * 4096;

    if (maxBytes > 0 && alignedLen > maxBytes) {
      throw new Error(`Assets (${alignedLen}B) exceed O3C user flash capacity (${maxBytes}B)`);
    }

    const buf = new Uint8Array(alignedLen);
    let writeOff = 0;
    for (const a of assets) {
      buf.set(a, writeOff);
      writeOff += a.length;
    }

    // 3. Stream chunks using exact divisors of 4096B SPI flash sector & 256B page
    //    High-Speed (1024B): 512B chunks (4096 / 512 = 8)
    //    Full-Speed (64B):   32B chunks  (4096 / 32  = 128)
    const chunkSize = this.isHighSpeed ? 512 : 32;
    const totalChunks = Math.ceil(alignedLen / chunkSize);

    this.onLog(
      makePacketLog(
        'TX',
        buf.subarray(0, 12),
        `Uploading ${assets.length} display asset(s) to O3C flash (${rawTotal}B / ${alignedLen}B, ${totalChunks} chunks)`
      )
    );

    for (let i = 0; i < totalChunks; i++) {
      const addr = i * chunkSize;
      const slice = buf.subarray(addr, Math.min(alignedLen, addr + chunkSize));
      const pkt = new Uint8Array(4 + slice.length);
      writeU32LE(pkt, 0, addr);
      pkt.set(slice, 4);

      let res: ParsedV2SubPacket[] | null = null;
      let lastErr: unknown = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          res = await this.transactRaw([{ cmdId: CMD.IMAGE, index: 1, data: pkt }], 1200);
          break;
        } catch (err) {
          lastErr = err;
        }
      }
      if (!res) {
        throw lastErr instanceof Error ? lastErr : new Error(`Asset upload timed out at offset ${addr}`);
      }

      const ack = res.find((r) => r.cmdId === CMD.IMAGE && r.index === 1);
      if (!ack || ack.status !== 0) {
        const st = ack ? `0x${ack.status.toString(16).toUpperCase()}` : 'none';
        throw new Error(`CMD 0x20 write failed at offset ${addr} (status=${st})`);
      }

      if (onProgress && (i % Math.max(1, Math.floor(totalChunks / 18)) === 0 || i === totalChunks - 1)) {
        onProgress(Math.round(((i + 1) / totalChunks) * 100));
      }
    }

    // 4. Finalize with 0xFFFFFFFF probe (mirrors sayo_api_rs set_addressable_data)
    try {
      await this.transactRaw(
        [{ cmdId: CMD.IMAGE, index: 1, data: new Uint8Array([0xff, 0xff, 0xff, 0xff]) }],
        500
      );
    } catch {
      // Non-fatal finalize probe
    }

    this.onLog(
      makePacketLog('RX', new Uint8Array([0x20, 0x01]), `Uploaded ${assets.length} asset(s) to O3C flash OK (${alignedLen}B)`)
    );
  }

  /**
   * Saves BOTH Main Screen (`CMD 0x22`, official native O3C layouts or uploaded Image/GIF)
   * AND anti-burn-in Nature Screensaver (`CMD 0x23`) + Idle Timeout (`CMD 0x03`) to O3C flash!
   */
  async savePermanentScreen(
    screen: ScreenConfig,
    _canvas?: HTMLCanvasElement | null,
    onProgress?: (pct: number) => void
  ): Promise<void> {
    return this.enqueue(async () => {
      // Exit any active 0x3E stream override first so onboard layers take over cleanly
      await this.sendFireAndForget(
        [{ cmdId: CMD.DISPLAY_OVERRIDE, index: 0, data: new Uint8Array([0, 0, 0, 0, 0]) }],
        0x04
      );

      const count = Math.max(8, this.screenLayerCount);
      const sz = this.screenLayerSize;
      const order = screen.colorOrder || 'rgb565';
      const accent565 = hexToRgb565(screen.accentColor || '#FF4D00');
      const tag = (screen.gamerTag || 'SAYO // O3C').trim();

      const assets: Uint8Array[] = [];
      const mainLayers: Uint8Array[] = Array.from({ length: count }, () => buildNullLayer(sz));
      const sleepLayers: Uint8Array[] = Array.from({ length: count }, () => buildNullLayer(sz));

      // --- 1. Build Main Screen (CMD 0x22) ---
      if (screen.template === 'bongo_cat') {
        mainLayers[0] = buildClearLayer(0xffff, sz);
        mainLayers[1] = buildWidgetLayer(0, 4, 0, 0, 0x0000, 0xffff, 1, sz); // Native 60 FPS Bongo Cat
        mainLayers[2] = buildAsciiLayer(tag, 4, 2, accent565, sz);
        mainLayers[3] = buildCounterLayer(0, 0, 62, 0x0000, sz);
        mainLayers[4] = buildCounterLayer(1, 56, 62, 0x0000, sz);
        mainLayers[5] = buildCounterLayer(2, 112, 62, 0x0000, sz);
      } else if (screen.template === 'key_press') {
        mainLayers[0] = buildClearLayer(0x0000, sz);
        mainLayers[1] = buildAsciiLayer(tag, 12, 2, accent565, sz);
        mainLayers[2] = buildWidgetLayer(0, 1, 19, 20, accent565, 0x0000, 1, sz); // Native vertical pressure
        mainLayers[3] = buildWidgetLayer(1, 1, 69, 20, accent565, 0x0000, 1, sz);
        mainLayers[4] = buildWidgetLayer(2, 1, 119, 20, accent565, 0x0000, 1, sz);
        mainLayers[5] = buildCounterLayer(0, 0, 62, accent565, sz);
        mainLayers[6] = buildCounterLayer(1, 56, 62, accent565, sz);
        mainLayers[7] = buildCounterLayer(2, 112, 62, accent565, sz);
      } else if (screen.template === 'custom_image') {
        // custom_image: decode animated GIF or render data URL directly to a dedicated 160x80 canvas
        if (!screen.customImageDataUrl) {
          throw new Error('Upload a PNG, JPG, or GIF image first');
        }
        let mainAsset: Uint8Array | null = null;
        const decoded = await extractGifFramesIfAnimated(
          screen.customImageDataUrl,
          order,
          screen.customImageFit,
          16
        );
        if (decoded && decoded.frames.length > 1) {
          mainAsset = encodeSayoCompressedAsset(decoded.frames, decoded.delayMs);
          this.onLog(
            makePacketLog('INFO', null, `Encoded animated GIF: ${decoded.frames.length} frames (${mainAsset.length}B)`)
          );
        }
        if (!mainAsset) {
          const off = await renderCustomImageDataUrlToCanvas(
            screen.customImageDataUrl,
            screen.customImageFit,
            screen.rotation,
            screen.brightness
          );
          mainAsset = encodeSayoCompressedAsset([encodeCanvasToDisplay565(off, order)]);
        }
        assets.push(mainAsset);
        mainLayers[0] = buildPictureLayer(0, 0, 0, sz);
      } else {
        // sayo_native: pure onboard factory SayoDevice O3C key display interface
        mainLayers[0] = buildClearLayer(0x0000, sz);
        mainLayers[1] = buildWidgetLayer(0, 5, 0, 0, accent565, 0x0000, 1, sz); // Native Key Display widget
        mainLayers[2] = buildAsciiLayer(tag, 4, 2, accent565, sz);
        mainLayers[3] = buildCounterLayer(0, 0, 62, 0xffff, sz);
        mainLayers[4] = buildCounterLayer(1, 56, 62, 0xffff, sz);
        mainLayers[5] = buildCounterLayer(2, 112, 62, 0xffff, sz);
      }

      // --- 2. Build Anti-Burn-In Nature Screensaver (CMD 0x23 ScreenSleep) ---
      const ssId = screen.screensaver || 'snowfall';
      if (ssId === 'blackout') {
        sleepLayers[0] = buildClearLayer(0x0000, sz);
      } else {
        const { canvas: ssC, ctx: ssCtx } = makeOffscreenCanvas();
        const renderSsAsset = (frameCount: number, delayMs: number): Uint8Array => {
          const frames: Uint8Array[] = [];
          for (let i = 0; i < frameCount; i++) {
            renderScreensaverFrame(ssCtx, ssId, i / frameCount, screen.accentColor);
            frames.push(encodeCanvasToDisplay565(ssC, order));
          }
          return encodeSayoCompressedAsset(frames, delayMs);
        };

        let ssAsset = renderSsAsset(20, 90);
        const mainBytes = assets.reduce((s, a) => s + a.length, 0);
        if (mainBytes + ssAsset.length > 230_000) {
          // Auto-trim to 12 frames so main screen + screensaver always fit inside 245,760B
          ssAsset = renderSsAsset(12, 140);
        }
        const sleepPicIdx = assets.length;
        assets.push(ssAsset);
        sleepLayers[0] = buildPictureLayer(sleepPicIdx, 0, 0, sz);
        this.onLog(
          makePacketLog('INFO', null, `Screensaver "${ssId}" packed as Asset #${sleepPicIdx} (${ssAsset.length}B)`)
        );
      }

      // --- 3. Upload assets to CMD 0x20 user flash bank ---
      if (assets.length > 0) {
        await this.uploadDisplayAssetsToFlash(assets, (p) => onProgress?.(Math.round(p * 0.72)));
      }

      // --- 4. Write ALL ScreenMain (0x22) layers ---
      for (let i = 0; i < count; i++) {
        const res = await this.transactRaw(
          [{ cmdId: CMD.SCREEN_MAIN, index: i, data: mainLayers[i] }],
          500
        );
        const ack = res.find((r) => r.cmdId === CMD.SCREEN_MAIN && r.index === i);
        if (!ack || ack.status !== 0) {
          const st = ack ? `0x${ack.status.toString(16).toUpperCase()}` : 'none';
          throw new Error(`ScreenMain layer ${i} rejected (status=${st})`);
        }
        onProgress?.(72 + Math.round(((i + 1) / count) * 12));
      }

      // --- 5. Write ALL ScreenSleep (0x23) layers ---
      for (let i = 0; i < count; i++) {
        const res = await this.transactRaw(
          [{ cmdId: CMD.SCREEN_SLEEP, index: i, data: sleepLayers[i] }],
          500
        );
        const ack = res.find((r) => r.cmdId === CMD.SCREEN_SLEEP && r.index === i);
        if (!ack || ack.status !== 0) {
          const st = ack ? `0x${ack.status.toString(16).toUpperCase()}` : 'none';
          throw new Error(`ScreenSleep layer ${i} rejected (status=${st})`);
        }
        onProgress?.(84 + Math.round(((i + 1) / count) * 10));
      }

      // --- 6. Update LCD idle sleep timeout (CMD 0x03 offset 10) ---
      if (screen.sleepTimeoutMin !== undefined) {
        await this.writeDeviceSettingsInternal({ sleepTimeoutMin: screen.sleepTimeoutMin });
      }

      // --- 7. Commit to SPI flash permanently (0x0D with magic 0x7296) ---
      const savePayload = new Uint8Array([0x96, 0x72]);
      const saveRes = await this.transactRaw(
        [{ cmdId: CMD.SAVE_ALL, index: 0, data: savePayload }],
        1000
      );
      const saveAck = saveRes.find((r) => r.cmdId === CMD.SAVE_ALL);
      if (!saveAck || saveAck.status !== 0) {
        const st = saveAck ? `0x${saveAck.status.toString(16).toUpperCase()}` : 'none';
        throw new Error(`Flash commit (0x0D) failed (status=${st})`);
      }

      await new Promise((r) => window.setTimeout(r, 60));
      await this.sendFireAndForget(
        [{ cmdId: CMD.DISPLAY_OVERRIDE, index: 0, data: new Uint8Array([0, 0, 0, 0, 0]) }],
        0x04
      );
      onProgress?.(100);

      this.onLog(
        makePacketLog(
          'RX',
          savePayload,
          `Saved "${screen.template}" + screensaver "${ssId}" (${count}×0x22, ${count}×0x23, 0x0D ACK)`
        )
      );
    });
  }

  /**
   * Exits direct display override (0x3E payload byte = 0x00) to restore the O3C's native screen.
   */
  async exitScreenOverride(): Promise<void> {
    return this.enqueue(async () => {
      await this.sendFireAndForget(
        [{ cmdId: CMD.DISPLAY_OVERRIDE, index: 0, data: new Uint8Array([0, 0, 0, 0, 0]) }],
        0x04
      );
      this.onLog(
        makePacketLog(
          'TX',
          new Uint8Array([0x22, 0x04, 0x3e, 0x00, 0x00]),
          `Restored onboard O3C screen (0x3E exit${this.originalScreenLayers.length ? ', backup cached' : ''})`
        )
      );
    });
  }
}

export async function connectSayoDevice(): Promise<WebHidDeviceLike> {
  const nav = navigator as NavigatorWithHid;
  if (!nav.hid) {
    throw new Error('WebHID is not supported in this browser. Use Chrome, Edge, Brave, or Opera.');
  }

  // Support BOTH High-Speed 8000Hz (0xFF12 / Report 0x22) AND Full-Speed 1000Hz (0xFF11 / Report 0x21 — factory-reset default!)
  const devices = await nav.hid.requestDevice({
    filters: [
      { vendorId: SAYO_VID, usagePage: 0xff12 },
      { vendorId: SAYO_VID, usagePage: 0xff11 },
    ],
  });

  if (!devices.length) {
    throw new Error('No SayoDevice O3C selected.');
  }

  const dev =
    devices.find((d) => d.collections?.some((c) => c.usagePage === 0xff12)) ||
    devices.find((d) => d.collections?.some((c) => c.usagePage === 0xff11)) ||
    devices[0];

  if (!dev.opened) {
    try {
      await dev.open();
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      if (/failed to open|notallowed|security|permission/i.test(rawMsg)) {
        throw new Error(
          'UDEV_PERMISSION:Failed to open device — Linux hidraw permissions required.'
        );
      }
      throw new Error(rawMsg || 'Failed to open SayoDevice.');
    }
  }

  return dev;
}

export function subscribeHidDisconnect(
  targetDevice: WebHidDeviceLike,
  onDisconnected: () => void
): () => void {
  const nav = navigator as NavigatorWithHid;
  if (!nav.hid?.addEventListener) return () => {};
  const handler = (ev: Event) => {
    const dev = (ev as unknown as { device?: WebHidDeviceLike }).device;
    if (dev === targetDevice) onDisconnected();
  };
  nav.hid.addEventListener('disconnect', handler);
  return () => nav.hid?.removeEventListener?.('disconnect', handler);
}
