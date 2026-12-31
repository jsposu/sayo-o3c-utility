import { useCallback, useEffect, useRef, useState } from 'react';
import type { KeyConfig, KeyId, KeyTelemetry, Profile, TelemetrySnapshot } from '../types';

const KEY_IDS: KeyId[] = ['K1', 'K2', 'K3'];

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
    pressed = true;
    peak = clamped;
    trough = clamped;
    return { nextPressed: pressed, nextPeak: peak, nextTrough: trough };
  }

  if (!pressed) {
    if (clamped < trough) trough = clamped;
    // Initial press via actuation point or rapid re-trigger from trough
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

export function useRapidTriggerSim(profile: Profile) {
  const profileRef = useRef(profile);
  profileRef.current = profile;

  const stateRef = useRef<Record<KeyId, KeyTelemetry>>({
    K1: initialKeyTelemetry(),
    K2: initialKeyTelemetry(),
    K3: initialKeyTelemetry(),
  });

  const manualDepthRef = useRef<Partial<Record<KeyId, number | null>>>({});
  const pressTimesRef = useRef<number[]>([]);
  const totalCountRef = useRef<number>(12840);
  const maxKpsRef = useRef<number>(0);
  const historyRef = useRef<number[]>(Array(32).fill(0));
  const lastHistTickRef = useRef<number>(performance.now());

  const [snapshot, setSnapshot] = useState<TelemetrySnapshot>({
    keys: {
      K1: initialKeyTelemetry(),
      K2: initialKeyTelemetry(),
      K3: initialKeyTelemetry(),
    },
    kps: 0,
    maxKps: 0,
    totalCount: 12840,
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
    totalCountRef.current = 0;
    maxKpsRef.current = 0;
    historyRef.current = Array(32).fill(0);
  }, []);

  // Listen to real keyboard presses matching current profile bindings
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

  // Physics + Rapid Trigger simulation loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let lastEmit = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      let changed = false;
      const keys = stateRef.current;

      for (const id of KEY_IDS) {
        const k = keys[id];
        const cfg = profileRef.current.keys[id];
        const manual = manualDepthRef.current[id];

        let targetDepth = k.physicalDown ? 4.0 : 0.0;
        if (manual !== null && manual !== undefined) {
          targetDepth = manual;
        }

        const speed = k.physicalDown ? 38 : 26;
        const nextDepth =
          manual !== null && manual !== undefined
            ? manual
            : k.depthMm + (targetDepth - k.depthMm) * Math.min(1, dt * speed);
        const snappedDepth = Math.abs(nextDepth - targetDepth) < 0.008 ? targetDepth : nextDepth;

        const { nextPressed, nextPeak, nextTrough } = evaluateRapidTrigger(k, snappedDepth, cfg);
        if (nextPressed && !k.pressed) {
          pressTimesRef.current.push(now);
          totalCountRef.current += 1;
          k.lastChangeTs = now;
          changed = true;
        } else if (!nextPressed && k.pressed) {
          k.lastChangeTs = now;
          changed = true;
        }

        if (Math.abs(snappedDepth - k.depthMm) > 0.001) {
          changed = true;
        }

        k.depthMm = snappedDepth;
        k.pressed = nextPressed;
        k.peakMm = nextPeak;
        k.troughMm = nextTrough;
      }

      // Prune presses older than 1s
      const cutoff = now - 1000;
      while (pressTimesRef.current.length && pressTimesRef.current[0] < cutoff) {
        pressTimesRef.current.shift();
      }
      const kps = pressTimesRef.current.length;
      if (kps > maxKpsRef.current) maxKpsRef.current = kps;

      // Update sparkline history every 180ms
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
  }, []);

  return {
    snapshot,
    pressKey,
    releaseKey,
    setManualDepth,
    resetCounters,
  };
}
