import { useCallback, useEffect, useRef, useState } from 'react';
import type { KeyConfig, KeyId, KeyTelemetry, Profile, TelemetrySnapshot } from '../types';

const KEY_IDS: KeyId[] = ['K1', 'K2', 'K3'];

export interface LiveHardwareState {
  depthMm: Record<KeyId, number>;
  keyMask: number;
}

function initialKeyTelemetry(): KeyTelemetry {
  return {
    depthMm: 0,
    pressed: false,
    physicalDown: false,
    peakMm: 0,
    troughMm: 0,
    lastChangeTs: 0,
  };
}

function normalizeBindingToKey(binding: string): string {
  const b = binding.trim().toLowerCase();
  if (b === 'space' || b === 'spc') return ' ';
  if (b === 'arrowup' || b === '↑') return 'arrowup';
  if (b === 'arrowdown' || b === '↓') return 'arrowdown';
  if (b === 'arrowleft' || b === '←') return 'arrowleft';
  if (b === 'arrowright' || b === '→') return 'arrowright';
  if (b === 'esc' || b === 'escape') return 'escape';
  if (b.startsWith('ctrl+')) return b.slice(5);
  return b;
}

function evaluateRapidTrigger(
  prev: KeyTelemetry,
  newDepthMm: number,
  cfg: KeyConfig
): { nextPressed: boolean; nextPeak: number; nextTrough: number } {
  const maxTravel = 4.0;
  const clamped = Math.max(0, Math.min(maxTravel, newDepthMm));
  const effTop = cfg.deadzoneTopMm;
  const effBot = maxTravel - cfg.deadzoneBottomMm;

  if (!cfg.rtEnabled) {
    const pressed = clamped >= Math.max(effTop, cfg.actuationMm);
    return { nextPressed: pressed, nextPeak: clamped, nextTrough: clamped };
  }

  let pressed = prev.pressed;
  let peak = prev.peakMm;
  let trough = prev.troughMm;

  if (clamped <= effTop) {
    return { nextPressed: false, nextPeak: clamped, nextTrough: clamped };
  }

  if (cfg.continuousRt && clamped >= effBot) {
    return { nextPressed: true, nextPeak: clamped, nextTrough: clamped };
  }

  if (!pressed) {
    if (clamped < trough) trough = clamped;
    const canRetrigger = cfg.continuousRt || clamped >= cfg.actuationMm;
    if (clamped >= cfg.actuationMm && (prev.peakMm === 0 || clamped >= trough + cfg.rtPressMm)) {
      pressed = true;
      peak = clamped;
    } else if (canRetrigger && trough > effTop && clamped >= trough + cfg.rtPressMm) {
      pressed = true;
      peak = clamped;
    }
  } else {
    if (clamped > peak) peak = clamped;
    if (clamped <= peak - cfg.rtReleaseMm) {
      pressed = false;
      trough = clamped;
    } else if (!cfg.continuousRt && clamped < cfg.actuationMm) {
      pressed = false;
      trough = clamped;
    }
  }

  return { nextPressed: pressed, nextPeak: peak, nextTrough: trough };
}

export function useRapidTriggerSim(
  profile: Profile,
  liveHardwareRef: React.MutableRefObject<LiveHardwareState | null>,
  tareOffsets: Record<KeyId, number> | null
) {
  const profileRef = useRef(profile);
  profileRef.current = profile;

  const tareRef = useRef(tareOffsets);
  tareRef.current = tareOffsets;

  const stateRef = useRef<Record<KeyId, KeyTelemetry>>({
    K1: initialKeyTelemetry(),
    K2: initialKeyTelemetry(),
    K3: initialKeyTelemetry(),
  });

  const manualDepthRef = useRef<Partial<Record<KeyId, number | null>>>({});
  const pressLatchUntilRef = useRef<Record<KeyId, number>>({ K1: 0, K2: 0, K3: 0 });
  const logicalPressedRef = useRef<Record<KeyId, boolean>>({ K1: false, K2: false, K3: false });
  const pressTimesRef = useRef<number[]>([]);
  const keyCountsRef = useRef<Record<KeyId, number>>({ K1: 0, K2: 0, K3: 0 });
  const totalCountRef = useRef<number>(0);
  const maxKpsRef = useRef<number>(0);
  const historyRef = useRef<number[]>(Array(32).fill(0));
  const lastHistTickRef = useRef<number>(performance.now());

  const [snapshot, setSnapshot] = useState<TelemetrySnapshot>({
    keys: {
      K1: initialKeyTelemetry(),
      K2: initialKeyTelemetry(),
      K3: initialKeyTelemetry(),
    },
    counts: { K1: 0, K2: 0, K3: 0 },
    kps: 0,
    maxKps: 0,
    totalCount: 0,
    kpsHistory: Array(32).fill(0),
  });

  const pressKey = useCallback((id: KeyId) => {
    manualDepthRef.current[id] = null;
    stateRef.current[id].physicalDown = true;
  }, []);

  const releaseKey = useCallback((id: KeyId) => {
    stateRef.current[id].physicalDown = false;
  }, []);

  const setManualDepth = useCallback((id: KeyId, depthMm: number | null) => {
    manualDepthRef.current[id] = depthMm;
    if (depthMm === null) {
      stateRef.current[id].physicalDown = false;
    }
  }, []);

  const resetCounters = useCallback(() => {
    pressTimesRef.current = [];
    keyCountsRef.current = { K1: 0, K2: 0, K3: 0 };
    totalCountRef.current = 0;
    maxKpsRef.current = 0;
    historyRef.current = Array(32).fill(0);
  }, []);

  // Listen to real OS keyboard presses ALWAYS (works both in Demo Mode AND during Live Stream!)
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.repeat) return;
      const pressedKey = e.key.toLowerCase();
      for (const id of KEY_IDS) {
        const bound = normalizeBindingToKey(profileRef.current.keys[id].binding);
        if (pressedKey === bound) {
          manualDepthRef.current[id] = null;
          stateRef.current[id].physicalDown = true;
        }
      }
    };

    const onUp = (e: KeyboardEvent) => {
      const pressedKey = e.key.toLowerCase();
      for (const id of KEY_IDS) {
        const bound = normalizeBindingToKey(profileRef.current.keys[id].binding);
        if (pressedKey === bound) {
          stateRef.current[id].physicalDown = false;
        }
      }
    };

    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  // Combined physics + real hardware Hall-effect (0x15) + key status mask (0x1E) + OS keypresses
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let lastEmit = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      let changed = false;
      const keys = stateRef.current;
      const hw = liveHardwareRef.current;
      const tare = tareRef.current;

      for (let i = 0; i < KEY_IDS.length; i++) {
        const id = KEY_IDS[i];
        const k = keys[id];
        const cfg = profileRef.current.keys[id];
        const manual = manualDepthRef.current[id];

        let snappedDepth = 0;
        let evalDepth = 0;
        let forcedDown = false;

        if (manual !== null && manual !== undefined) {
          snappedDepth = manual;
          evalDepth = manual;
        } else if (hw !== null) {
          const rawMm = hw.depthMm[id];
          const offset = tare ? tare[id] : 0;
          const hwRel = Math.max(0, Math.min(4.0, rawMm - offset));
          // Combine OS keydown + hardware 0x15 travel so fast taps never drop during Live Stream!
          if (k.physicalDown) {
            snappedDepth = Math.max(hwRel, Math.min(4.0, Math.max(cfg.actuationMm + 0.5, k.depthMm + dt * 28)));
            forcedDown = true;
          } else {
            snappedDepth = hwRel;
          }
          evalDepth = snappedDepth;
        } else {
          const targetDepth = k.physicalDown ? 4.0 : 0.0;
          const speed = k.physicalDown ? 38 : 26;
          const nextDepth = k.depthMm + (targetDepth - k.depthMm) * Math.min(1, dt * speed);
          snappedDepth = Math.abs(nextDepth - targetDepth) < 0.008 ? targetDepth : nextDepth;
          evalDepth = snappedDepth;
        }

        const evalRes = evaluateRapidTrigger(k, evalDepth, cfg);
        const rawPressed = forcedDown ? true : evalRes.nextPressed;
        const wasLogicalPressed = logicalPressedRef.current[id];

        if (rawPressed && !wasLogicalPressed) {
          pressTimesRef.current.push(now);
          keyCountsRef.current[id] += 1;
          totalCountRef.current += 1;
          // 130 ms visual press latch so rapid taps always appear on physical screen streams!
          pressLatchUntilRef.current[id] = now + 130;
          k.lastChangeTs = now;
          changed = true;
        } else if (!rawPressed && wasLogicalPressed) {
          k.lastChangeTs = now;
          changed = true;
        }
        logicalPressedRef.current[id] = rawPressed;

        const visualPressed = rawPressed || now < pressLatchUntilRef.current[id];
        if (visualPressed !== k.pressed) {
          changed = true;
        }

        if (Math.abs(snappedDepth - k.depthMm) > 0.002) {
          changed = true;
        }

        k.depthMm = snappedDepth;
        k.pressed = visualPressed;
        k.peakMm = evalRes.nextPeak;
        k.troughMm = evalRes.nextTrough;
      }

      const cutoff = now - 1000;
      while (pressTimesRef.current.length && pressTimesRef.current[0] < cutoff) {
        pressTimesRef.current.shift();
      }
      const kps = pressTimesRef.current.length;
      if (kps > maxKpsRef.current) maxKpsRef.current = kps;

      if (now - lastHistTickRef.current >= 180) {
        lastHistTickRef.current = now;
        historyRef.current = [...historyRef.current.slice(1), kps];
        changed = true;
      }

      if (changed || now - lastEmit > 80) {
        lastEmit = now;
        setSnapshot({
          keys: {
            K1: { ...keys.K1 },
            K2: { ...keys.K2 },
            K3: { ...keys.K3 },
          },
          counts: { ...keyCountsRef.current },
          kps,
          maxKps: maxKpsRef.current,
          totalCount: totalCountRef.current,
          kpsHistory: historyRef.current,
        });
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [liveHardwareRef]);

  return {
    snapshot,
    pressKey,
    releaseKey,
    setManualDepth,
    resetCounters,
  };
}
