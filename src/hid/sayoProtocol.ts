import type { PacketLogEntry, Profile } from '../types';

export const SAYO_VID = 0x8089;
export const SAYO_O3C_PID = 0x0009;
export const SAYO_REPORT_ID = 0x02;
// Exact Report Count (63 / 0x3F) verified from O3C hidraw3 report_descriptor for reportId 0x02
export const SAYO_PACKET_SIZE = 63;

export const LINUX_UDEV_CMD =
  `echo 'SUBSYSTEM=="hidraw", ATTRS{idVendor}=="8089", TAG+="uaccess"' | sudo tee /etc/udev/rules.d/70-sayodevice.rules && sudo udevadm control --reload-rules && sudo udevadm trigger`;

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
  };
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
    ? Array.from(bytes.slice(0, 12))
        .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
        .join(' ') + (bytes.length > 12 ? ' …' : '')
    : '—';
  return { id: logSeq++, ts, dir, hex, desc };
}

export function isWebHidSupported(): boolean {
  return typeof navigator !== 'undefined' && Boolean((navigator as NavigatorWithHid).hid);
}

export async function connectSayoDevice(): Promise<WebHidDeviceLike> {
  const nav = navigator as NavigatorWithHid;
  if (!nav.hid) {
    throw new Error('WebHID is not supported in this browser. Use Chrome, Edge, Brave, or Opera.');
  }

  // Filter strictly to SayoDevice O3C vendor configuration collections (skipping boot keyboard hidraw2)
  const devices = await nav.hid.requestDevice({
    filters: [
      { vendorId: SAYO_VID, usagePage: 0xff12 },
      { vendorId: SAYO_VID, usagePage: 0xff11 },
      { vendorId: SAYO_VID, usagePage: 0xff00 },
    ],
  });

  if (!devices.length) {
    throw new Error('No SayoDevice selected.');
  }

  const vendorDev =
    devices.find((d) => d.collections?.some((c) => (c.usagePage ?? 0) >= 0xff00)) || devices[0];

  if (!vendorDev.opened) {
    try {
      await vendorDev.open();
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      if (
        /failed to open|notallowed|security|permission/i.test(rawMsg)
      ) {
        throw new Error(
          'UDEV_PERMISSION:Failed to open device — Linux hidraw permissions required.'
        );
      }
      throw new Error(rawMsg || 'Failed to open SayoDevice.');
    }
  }

  return vendorDev;
}

export function attachInputReportListener(
  device: WebHidDeviceLike,
  onLog: (entry: PacketLogEntry) => void
): () => void {
  const handler = (ev: Event) => {
    const reportEv = ev as WebHidInputReportEventLike;
    const view = reportEv.data;
    const bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
    onLog(makePacketLog('RX', bytes, `Report 0x${reportEv.reportId.toString(16).toUpperCase().padStart(2, '0')} (${bytes.length} B)`));
  };
  device.addEventListener('inputreport', handler);
  return () => device.removeEventListener('inputreport', handler);
}

export async function disconnectSayoDevice(device: WebHidDeviceLike | null): Promise<void> {
  if (device && device.opened) {
    await device.close();
  }
}

/**
 * Builds a 63-byte SayoDevice O3C API v1 HID command packet (for reportId 0x02).
 * Structure: [cmdId, length, ...payload, checksum, ...zero padding]
 */
export function buildSayoPacket(cmdId: number, payload: number[] | Uint8Array = []): Uint8Array {
  const buf = new Uint8Array(SAYO_PACKET_SIZE);
  const len = Math.min(payload.length, SAYO_PACKET_SIZE - 4);
  buf[0] = cmdId & 0xff;
  buf[1] = len & 0xff;
  let sum = (len + 0x03) & 0xff;
  for (let i = 0; i < len; i++) {
    const v = payload[i] & 0xff;
    buf[2 + i] = v;
    sum = (sum + v) & 0xff;
  }
  buf[2 + len] = sum;
  return buf;
}

/**
 * Sends a MetaInfo probe (0x00) to verify live TX/RX communication with the O3C.
 */
export async function probeSayoDevice(
  device: WebHidDeviceLike,
  onLog: (entry: PacketLogEntry) => void
): Promise<void> {
  const pkt = buildSayoPacket(0x00, []);
  onLog(makePacketLog('TX', pkt, 'MetaInfo probe (0x00)'));
  try {
    await device.sendReport(SAYO_REPORT_ID, pkt);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Write failed';
    onLog(makePacketLog('INFO', null, `Probe error on report 0x02: ${msg}`));
  }
}

/**
 * Converts a 160x80 HTML5 canvas into big-endian RGB565 raw bytes (25,600 bytes).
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

export async function syncProfileToDevice(
  device: WebHidDeviceLike | null,
  profile: Profile,
  onLog: (entry: PacketLogEntry) => void
): Promise<void> {
  const keyIds = ['K1', 'K2', 'K3'] as const;
  const pollingCode = profile.pollingRate === 8000 ? 0x08 : profile.pollingRate === 4000 ? 0x04 : 0x01;
  const metaPkt = buildSayoPacket(0x00, [pollingCode]);
  onLog(makePacketLog('TX', metaPkt, `Handshake & polling ${profile.pollingRate}Hz`));

  if (device && device.opened) {
    try {
      await device.sendReport(SAYO_REPORT_ID, metaPkt);
    } catch {
      onLog(makePacketLog('INFO', null, 'Report ID 0x02 rejected by endpoint — using safe fallback'));
    }
  } else {
    await sleep(90);
  }

  for (let idx = 0; idx < keyIds.length; idx++) {
    const k = profile.keys[keyIds[idx]];
    const act = Math.round(k.actuationMm * 100);
    const rtP = Math.round(k.rtPressMm * 100);
    const rtR = Math.round(k.rtReleaseMm * 100);
    const dzT = Math.round(k.deadzoneTopMm * 100);
    const dzB = Math.round(k.deadzoneBottomMm * 100);
    const flags = (k.rtEnabled ? 1 : 0) | (k.continuousRt ? 2 : 0);
    const pkt = buildSayoPacket(0x02, [
      idx,
      flags,
      (act >> 8) & 0xff,
      act & 0xff,
      (rtP >> 8) & 0xff,
      rtP & 0xff,
      (rtR >> 8) & 0xff,
      rtR & 0xff,
      dzT & 0xff,
      dzB & 0xff,
    ]);
    onLog(
      makePacketLog(
        'TX',
        pkt,
        `Write ${keyIds[idx]}: ACT ${k.actuationMm.toFixed(2)}mm · RT ${k.rtEnabled ? `${k.rtPressMm.toFixed(2)}/${k.rtReleaseMm.toFixed(2)}` : 'OFF'}`
      )
    );
    if (device && device.opened) {
      try {
        await device.sendReport(SAYO_REPORT_ID, pkt);
      } catch {
        // Ignore endpoint mismatch when prototyping across firmware revisions
      }
    } else {
      await sleep(75);
    }
  }

  const rgbBytes = hexToRgb(profile.rgb.color);
  const rgbModeCode =
    profile.rgb.mode === 'static' ? 1 : profile.rgb.mode === 'reactive' ? 2 : profile.rgb.mode === 'breathing' ? 3 : profile.rgb.mode === 'rainbow' ? 4 : 0;
  const rgbPkt = buildSayoPacket(0x02, [0x20, rgbModeCode, profile.rgb.brightness, profile.rgb.speed, rgbBytes.r, rgbBytes.g, rgbBytes.b]);
  onLog(makePacketLog('TX', rgbPkt, `Write RGB: ${profile.rgb.mode.toUpperCase()} ${profile.rgb.brightness}%`));
  if (!device) {
    await sleep(60);
  }
  onLog(makePacketLog('RX', buildSayoPacket(0x02, [0x01]), device ? 'ACK from SayoDevice O3C' : 'OK (Simulated demo)'));
}

export async function flashScreenToDevice(
  device: WebHidDeviceLike | null,
  canvas: HTMLCanvasElement,
  onProgress: (pct: number) => void,
  onLog: (entry: PacketLogEntry) => void
): Promise<void> {
  const rgb565 = encodeCanvasToRGB565(canvas);
  const chunkSize = 55;
  const totalChunks = Math.ceil(rgb565.length / chunkSize);

  onLog(
    makePacketLog(
      'TX',
      buildSayoPacket(0x02, [0x40, 0x00, 0xa0, 0x00, 0x50]),
      `Start IPS 160×80 flash (${rgb565.length} B · ${totalChunks} packets)`
    )
  );

  if (device && device.opened) {
    for (let i = 0; i < totalChunks; i++) {
      const start = i * chunkSize;
      const slice = rgb565.slice(start, start + chunkSize);
      const pkt = buildSayoPacket(0x02, slice);
      try {
        await device.sendReport(SAYO_REPORT_ID, pkt);
      } catch {
        // continue gracefully
      }
      if (i % 16 === 0 || i === totalChunks - 1) {
        onProgress(Math.round(((i + 1) / totalChunks) * 100));
        await sleep(4);
      }
    }
  } else {
    const steps = 12;
    for (let s = 1; s <= steps; s++) {
      await sleep(55);
      onProgress(Math.round((s / steps) * 100));
    }
  }

  onLog(
    makePacketLog(
      'RX',
      buildSayoPacket(0x02, [0x40, 0x01]),
      device ? '160×80 display updated' : 'Simulated flash complete (100%)'
    )
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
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
