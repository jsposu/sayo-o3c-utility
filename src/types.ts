export type ThemeMode = 'light' | 'dark';

export type TabId = 'performance' | 'display' | 'keybinds' | 'rgb';

export type KeyId = 'K1' | 'K2' | 'K3';

export type PollingRate = 1000 | 2000 | 4000 | 8000;

export type ScreensaverId =
  | 'snowfall'
  | 'rain_ripples'
  | 'fireflies'
  | 'aurora_waves'
  | 'blackout';

export interface KeyConfig {
  actuationMm: number;      // 0.10 - 4.00
  rtEnabled: boolean;
  continuousRt: boolean;
  rtPressMm: number;        // 0.05 - 2.00
  rtReleaseMm: number;      // 0.05 - 2.00
  deadzoneTopMm: number;    // 0.00 - 0.50
  deadzoneBottomMm: number; // 0.00 - 0.50
  binding: string;          // e.g. 'Z', 'X', 'Escape', 'Space', 'ArrowUp'
  label: string;            // display badge
}

export interface KnobConfig {
  rotateLeft: string;
  rotateRight: string;
  press: string;
}

export type ScreenTemplateId =
  | 'sayo_native'
  | 'key_press'
  | 'bongo_cat'
  | 'custom_image';

export interface ScreenConfig {
  template: ScreenTemplateId;
  gamerTag: string;
  accentColor: string;
  colorOrder?: 'rgb565' | 'bgr565';
  brightness: number; // 10 - 100
  rotation: 0 | 180;
  showPixelGrid: boolean;
  customImageDataUrl: string | null;
  customImageFit: 'cover' | 'contain';
  screensaver?: ScreensaverId;
  sleepTimeoutMin?: number; // 0 = Off, 1..30 minutes
}

export type RgbMode = 'static' | 'reactive' | 'breathing' | 'rainbow' | 'off';

export type RainbowDirection = 'ltr' | 'rtl' | 'sync';

export interface RgbConfig {
  mode: RgbMode;
  color: string;
  brightness: number; // 0 - 100
  speed: number;      // 1 - 10
  rainbowDirection?: RainbowDirection;
}

export interface Profile {
  id: string;
  name: string;
  pollingRate: PollingRate;
  keys: Record<KeyId, KeyConfig>;
  knob: KnobConfig;
  screen: ScreenConfig;
  rgb: RgbConfig;
}

export interface PacketLogEntry {
  id: number;
  ts: string;
  dir: 'TX' | 'RX' | 'INFO';
  hex: string;
  desc: string;
}

export interface KeyTelemetry {
  depthMm: number;          // 0.00 - 4.00
  pressed: boolean;         // logical Rapid Trigger output state
  physicalDown: boolean;    // user holding key / button
  peakMm: number;
  troughMm: number;
  lastChangeTs: number;
}

export interface TelemetrySnapshot {
  keys: Record<KeyId, KeyTelemetry>;
  counts: Record<KeyId, number>;
  kps: number;
  maxKps: number;
  totalCount: number;
  kpsHistory: number[]; // 32 samples
}
