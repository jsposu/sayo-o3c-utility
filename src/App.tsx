import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_PROFILES } from './data/presets';
import {
  connectSayoDevice,
  makePacketLog,
  SayoClient,
  subscribeHidDisconnect,
} from './hid/sayoProtocol';
import { useRapidTriggerSim, type LiveHardwareState } from './hooks/useRapidTriggerSim';
import type {
  KeyConfig,
  KeyId,
  KnobConfig,
  PacketLogEntry,
  PollingRate,
  Profile,
  RgbConfig,
  ScreenConfig,
  TabId,
  ThemeMode,
} from './types';
import { Header } from './components/Header';
import { LandingScreen } from './components/LandingScreen';
import { DeviceStage } from './components/DeviceStage';
import { PerformancePanel } from './components/PerformancePanel';
import { DisplayStudioPanel } from './components/DisplayStudioPanel';
import { KeybindsPanel } from './components/KeybindsPanel';
import { RgbPanel } from './components/RgbPanel';
import { UnsavedChangesBar } from './components/UnsavedChangesBar';

const STORAGE_PROFILES = 'sayo_o3c_profiles_v1';
const STORAGE_ACTIVE = 'sayo_o3c_active_v1';
const STORAGE_THEME = 'sayo_o3c_theme_v1';
const STORAGE_PHOTO = 'sayo_o3c_custom_photo_v1';

type DirtySection = 'Keys' | 'Keybinds' | 'RGB' | 'Display';

function migrateTemplate(tpl?: string): Profile['screen']['template'] {
  if (tpl === 'bongo_cat' || tpl === 'custom_image' || tpl === 'sayo_native' || tpl === 'key_press') {
    return tpl;
  }
  if (tpl === 'travel_bars') return 'key_press';
  return 'sayo_native';
}

function loadProfiles(): Profile[] {
  try {
    const raw = localStorage.getItem(STORAGE_PROFILES);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((p: Profile) => ({
          ...p,
          screen: {
            ...p.screen,
            template: migrateTemplate(p.screen?.template),
            screensaver: p.screen?.screensaver || 'snowfall',
            sleepTimeoutMin: p.screen?.sleepTimeoutMin ?? 2,
          },
        }));
      }
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_PROFILES;
}

export function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem(STORAGE_THEME);
    return saved === 'dark' ? 'dark' : 'light';
  });
  const [activeTab, setActiveTab] = useState<TabId>('performance');
  const [profiles, setProfiles] = useState<Profile[]>(loadProfiles);
  const [activeProfileId, setActiveProfileId] = useState<string>(
    () => localStorage.getItem(STORAGE_ACTIVE) || 'osu'
  );
  // True multi-key selection: default all 3 selected, toggle K1/K2/K3 independently!
  const [selectedKeys, setSelectedKeys] = useState<KeyId[]>(['K1', 'K2', 'K3']);
  const [customPhotoUrl, setCustomPhotoUrl] = useState<string | null>(
    () => localStorage.getItem(STORAGE_PHOTO)
  );

  // Real WebHID SayoClient state (editor is gated strictly on connected client)
  const [client, setClient] = useState<SayoClient | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [deviceName, setDeviceName] = useState<string | null>(null);
  const [firmwareHex, setFirmwareHex] = useState<string | null>(null);
  const [activeHardwareHz, setActiveHardwareHz] = useState<number>(1000);
  const [maxSleepTimeoutMin, setMaxSleepTimeoutMin] = useState<number>(30);
  const [displaySubMode, setDisplaySubMode] = useState<'main' | 'screensaver'>('main');
  const [udevHintVisible, setUdevHintVisible] = useState(false);
  const [packetLog, setPacketLog] = useState<PacketLogEntry[]>([]);
  const [flashProgress, setFlashProgress] = useState<number | null>(null);
  const [saveScreenProgress, setSaveScreenProgress] = useState<number | null>(null);
  const [liveStreaming, setLiveStreaming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Persistent unsaved changes tracking across ALL tabs
  const [dirtySections, setDirtySections] = useState<DirtySection[]>([]);
  const savedProfileRef = useRef<Profile | null>(null);

  // Live hardware Hall-effect + key mask ref + visual tare baseline
  const liveHardwareRef = useRef<LiveHardwareState | null>(null);
  const [tareEnabled, setTareEnabled] = useState(false);
  const [tareOffsets, setTareOffsets] = useState<Record<KeyId, number> | null>(null);
  const [hasRestOffset, setHasRestOffset] = useState(false);

  const screenCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const busyIoRef = useRef(false);
  const unsubDisconnectRef = useRef<(() => void) | null>(null);

  const activeProfile =
    profiles.find((p) => p.id === activeProfileId) || profiles[0];

  const { snapshot, pressKey, releaseKey, setManualDepth, resetCounters } =
    useRapidTriggerSim(activeProfile, liveHardwareRef, tareEnabled ? tareOffsets : null);

  // Sync theme attribute to <html>
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(STORAGE_THEME, theme);
  }, [theme]);

  // Persist profiles & active id
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PROFILES, JSON.stringify(profiles));
    } catch {
      // ignore quota errors
    }
  }, [profiles]);

  useEffect(() => {
    localStorage.setItem(STORAGE_ACTIVE, activeProfileId);
  }, [activeProfileId]);

  useEffect(() => {
    if (activeTab !== 'display') setDisplaySubMode('main');
  }, [activeTab]);

  // Cleanup WebHID client on unmount
  useEffect(() => {
    return () => {
      if (unsubDisconnectRef.current) unsubDisconnectRef.current();
      if (client) client.close().catch(() => {});
    };
  }, [client]);

  // Fast 0x15 + 0x1E live state polling loop (single 1024B packet!)
  useEffect(() => {
    if (!client) {
      liveHardwareRef.current = null;
      return;
    }

    let cancelled = false;
    let timer = 0;

    const poll = async () => {
      if (cancelled) return;
      if (!busyIoRef.current) {
        const st = await client.pollLiveState();
        if (st && !cancelled) {
          liveHardwareRef.current = st;
        }
      }
      if (!cancelled) {
        timer = window.setTimeout(poll, liveStreaming ? 75 : 32);
      }
    };

    poll();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [client, liveStreaming]);

  // Synchronized Live Stream loop over 0x3E + 0x25:
  // Polls live hardware state → waits 1 paint frame → pushes updated 160x80 frame immediately!
  const triggerScreenPushRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!client || !liveStreaming) {
      triggerScreenPushRef.current = null;
      return;
    }

    let cancelled = false;
    let timer = 0;
    const order = activeProfile.screen.colorOrder || 'rgb565';
    const isStaticCustom = activeProfile.screen.template === 'custom_image';

    const pushLoop = async () => {
      if (cancelled) return;
      if (!busyIoRef.current && screenCanvasRef.current) {
        try {
          const st = await client.pollLiveState();
          if (st && !cancelled) {
            liveHardwareRef.current = st;
          }
          await new Promise<void>((r) => requestAnimationFrame(() => r()));
          if (!cancelled && screenCanvasRef.current) {
            await client.flashScreenFrame(screenCanvasRef.current, order, undefined, true);
          }
        } catch {
          setLiveStreaming(false);
          return;
        }
      }
      if (!cancelled) {
        const delay = isStaticCustom ? 420 : client.isHighSpeed ? 65 : 140;
        timer = window.setTimeout(pushLoop, delay);
      }
    };

    triggerScreenPushRef.current = () => {
      window.clearTimeout(timer);
      if (!cancelled) timer = window.setTimeout(pushLoop, 10);
    };

    pushLoop();
    return () => {
      cancelled = true;
      triggerScreenPushRef.current = null;
      window.clearTimeout(timer);
    };
  }, [client, liveStreaming, activeProfile.screen.colorOrder, activeProfile.screen.template]);

  // Wake screen push immediately on any keypress or screen edit while streaming!
  useEffect(() => {
    if (liveStreaming && triggerScreenPushRef.current) {
      triggerScreenPushRef.current();
    }
  }, [snapshot.totalCount, liveStreaming, activeProfile.screen]);

  // Live RGB push while connected (debounced 140ms)
  const rgbInitializedRef = useRef(false);
  useEffect(() => {
    if (!client) {
      rgbInitializedRef.current = false;
      return;
    }
    if (!rgbInitializedRef.current) {
      rgbInitializedRef.current = true;
      return;
    }
    const timer = window.setTimeout(() => {
      if (!busyIoRef.current) {
        client.applyRgb(activeProfile.rgb, false).catch(() => {});
      }
    }, 140);
    return () => window.clearTimeout(timer);
  }, [
    client,
    activeProfile.rgb.mode,
    activeProfile.rgb.color,
    activeProfile.rgb.brightness,
    activeProfile.rgb.speed,
  ]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const appendLog = useCallback((entry: PacketLogEntry) => {
    setPacketLog((prev) => [entry, ...prev].slice(0, 40));
  }, []);

  const markDirty = useCallback((section: DirtySection) => {
    setDirtySections((prev) => (prev.includes(section) ? prev : [...prev, section]));
  }, []);

  const updateActiveProfile = useCallback(
    (updater: (p: Profile) => Profile) => {
      setProfiles((prev) =>
        prev.map((p) => (p.id === activeProfile.id ? updater(p) : p))
      );
    },
    [activeProfile.id]
  );

  // Multi-select toggle: always keeps at least 1 key selected
  const handleToggleKey = useCallback((id: KeyId) => {
    setSelectedKeys((prev) => {
      if (prev.includes(id)) {
        if (prev.length === 1) return prev;
        return prev.filter((k) => k !== id);
      }
      return [...prev, id].sort();
    });
  }, []);

  const handleSelectAllKeys = useCallback(() => {
    setSelectedKeys(['K1', 'K2', 'K3']);
  }, []);

  const handleUpdateKeyConfig = useCallback(
    (targets: KeyId[], patch: Partial<KeyConfig>) => {
      updateActiveProfile((p) => {
        const nextKeys = { ...p.keys };
        targets.forEach((id) => {
          nextKeys[id] = { ...nextKeys[id], ...patch };
        });
        return { ...p, keys: nextKeys };
      });
      const isKeybindChange = 'binding' in patch || 'label' in patch;
      markDirty(isKeybindChange ? 'Keybinds' : 'Keys');
    },
    [updateActiveProfile, markDirty]
  );

  const handleApplyKeyToAll = useCallback(
    (source: KeyId) => {
      const src = activeProfile.keys[source];
      const shared: Partial<KeyConfig> = {
        actuationMm: src.actuationMm,
        rtEnabled: src.rtEnabled,
        continuousRt: src.continuousRt,
        rtPressMm: src.rtPressMm,
        rtReleaseMm: src.rtReleaseMm,
        deadzoneTopMm: src.deadzoneTopMm,
        deadzoneBottomMm: src.deadzoneBottomMm,
      };
      handleUpdateKeyConfig(['K1', 'K2', 'K3'], shared);
      setSelectedKeys(['K1', 'K2', 'K3']);
      showToast(
        `Applied ${source} (${src.actuationMm.toFixed(2)}mm · RT ${src.rtEnabled ? `${src.rtPressMm.toFixed(2)}/${src.rtReleaseMm.toFixed(2)}` : 'OFF'}) to all keys`
      );
    },
    [activeProfile.keys, handleUpdateKeyConfig, showToast]
  );

  const handleUpdatePollingRate = useCallback(
    (pollingRate: PollingRate) => {
      updateActiveProfile((p) => ({ ...p, pollingRate }));
      markDirty('Keys');
    },
    [updateActiveProfile, markDirty]
  );

  const handleUpdateScreen = useCallback(
    (patch: Partial<ScreenConfig>) => {
      updateActiveProfile((p) => ({ ...p, screen: { ...p.screen, ...patch } }));
      markDirty('Display');
    },
    [updateActiveProfile, markDirty]
  );

  const handleUpdateKnob = useCallback(
    (patch: Partial<KnobConfig>) => {
      updateActiveProfile((p) => ({ ...p, knob: { ...p.knob, ...patch } }));
      markDirty('Keybinds');
    },
    [updateActiveProfile, markDirty]
  );

  const handleUpdateRgb = useCallback(
    (patch: Partial<RgbConfig>) => {
      updateActiveProfile((p) => ({ ...p, rgb: { ...p.rgb, ...patch } }));
      markDirty('RGB');
    },
    [updateActiveProfile, markDirty]
  );

  const clearDisconnectedState = useCallback(() => {
    setLiveStreaming(false);
    setClient(null);
    setDeviceName(null);
    setFirmwareHex(null);
    setDisplaySubMode('main');
    setHasRestOffset(false);
    setTareEnabled(false);
    setDirtySections([]);
    savedProfileRef.current = null;
    liveHardwareRef.current = null;
    if (unsubDisconnectRef.current) {
      unsubDisconnectRef.current();
      unsubDisconnectRef.current = null;
    }
  }, []);

  const handleConnect = async () => {
    setConnecting(true);
    setConnectError(null);
    try {
      const dev = await connectSayoDevice();
      setUdevHintVisible(false);

      const newClient = new SayoClient(dev, appendLog);
      const hs = await newClient.handshake();

      // Watch for physical USB unplug
      unsubDisconnectRef.current = subscribeHidDisconnect(dev, () => {
        newClient.close().catch(() => {});
        clearDisconnectedState();
        showToast('SayoDevice O3C disconnected');
      });

      const restMap: Record<KeyId, number> = { K1: 0, K2: 0, K3: 0 };
      let offsetFound = false;
      let loadedProfile: Profile = activeProfile;

      setProfiles((prev) =>
        prev.map((p) => {
          if (p.id !== activeProfile.id) return p;
          const nextKeys = { ...p.keys };
          (['K1', 'K2', 'K3'] as KeyId[]).forEach((id) => {
            const rec = hs.analogKeys[id];
            const bnd = hs.bindings[id];
            if (rec) {
              const restMm = rec.rawUm / 1000;
              restMap[id] = restMm;
              if (restMm > 0.3) offsetFound = true;
              nextKeys[id] = {
                ...nextKeys[id],
                actuationMm: Math.max(0.1, Math.min(4.0, rec.triggerLevelUm / 1000)),
                rtEnabled: rec.rtMode > 0,
                continuousRt: rec.rtMode >= 2,
                rtPressMm: Math.max(0.05, Math.min(2.0, rec.rapidTriggerLevelUm / 1000)),
                rtReleaseMm: Math.max(0.05, Math.min(2.0, rec.rapidReleaseLevelUm / 1000)),
              };
            }
            if (bnd) {
              nextKeys[id] = { ...nextKeys[id], binding: bnd.binding, label: bnd.label };
            }
          });
          loadedProfile = {
            ...p,
            pollingRate: hs.deviceConfig?.pollingRate ?? (newClient.isHighSpeed ? 8000 : 1000),
            keys: nextKeys,
            screen: {
              ...p.screen,
              sleepTimeoutMin: hs.deviceConfig?.sleepTimeoutMin ?? p.screen.sleepTimeoutMin ?? 2,
            },
          };
          return loadedProfile;
        })
      );

      setActiveHardwareHz(hs.deviceConfig?.pollingRate ?? (newClient.isHighSpeed ? 8000 : 1000));
      setMaxSleepTimeoutMin(hs.deviceConfig?.maxSleepTimeoutMin ?? 30);
      savedProfileRef.current = JSON.parse(JSON.stringify(loadedProfile)) as Profile;
      setDirtySections([]);
      setTareOffsets(restMap);
      setHasRestOffset(offsetFound);
      setTareEnabled(offsetFound); // auto-tare visually when a key rests > 0.30 mm
      liveHardwareRef.current = { depthMm: restMap, keyMask: 0 };

      setClient(newClient);
      setDeviceName(hs.info.name);
      setFirmwareHex(hs.info.firmwareHex);
      showToast(`Connected: ${hs.info.name} (FW ${hs.info.firmwareHex})`);
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Failed to connect via WebHID';
      const isUdev = raw.startsWith('UDEV_PERMISSION:') || /failed to open/i.test(raw);
      const cleanMsg = raw.replace(/^UDEV_PERMISSION:/, '');
      if (isUdev) setUdevHintVisible(true);
      setConnectError(cleanMsg);
      appendLog(makePacketLog('INFO', null, cleanMsg));
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    if (client) {
      await client.close().catch(() => {});
    }
    clearDisconnectedState();
    appendLog(makePacketLog('INFO', null, 'Device disconnected'));
    showToast('SayoDevice O3C disconnected');
  };

  const handleToggleTare = () => {
    if (!tareEnabled && liveHardwareRef.current) {
      setTareOffsets({ ...liveHardwareRef.current.depthMm });
      setTareEnabled(true);
      showToast('Visual tare enabled (current rest = 0.00 mm)');
    } else {
      setTareEnabled(false);
      showToast('Showing raw hardware Hall sensor mm');
    }
  };

  const handleSaveProfile = async () => {
    if (!client) return;
    setSaving(true);
    busyIoRef.current = true;
    try {
      const { usbSpeedChanged } = await client.saveProfile(activeProfile);
      if (dirtySections.includes('Display')) {
        setLiveStreaming(false);
        setSaveScreenProgress(1);
        await client.savePermanentScreen(
          activeProfile.screen,
          screenCanvasRef.current,
          (pct) => setSaveScreenProgress(pct)
        );
      }
      savedProfileRef.current = JSON.parse(JSON.stringify(activeProfile)) as Profile;
      setDirtySections([]);
      showToast(
        usbSpeedChanged
          ? `Saved to O3C! Unplug & replug USB-C to switch to ${activeProfile.pollingRate}Hz`
          : 'All changes saved to O3C flash!'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Save failed';
      appendLog(makePacketLog('INFO', null, `Save error: ${msg}`));
      showToast(`Save error: ${msg}`);
    } finally {
      busyIoRef.current = false;
      setSaving(false);
      setTimeout(() => setSaveScreenProgress(null), 400);
    }
  };

  const handleDiscardChanges = () => {
    if (!savedProfileRef.current) return;
    const restored = JSON.parse(JSON.stringify(savedProfileRef.current)) as Profile;
    updateActiveProfile(() => restored);
    setDirtySections([]);
    showToast('Unsaved changes discarded');
  };

  const handleToggleStream = async () => {
    if (!client) return;
    if (liveStreaming) {
      setLiveStreaming(false);
      busyIoRef.current = true;
      try {
        await client.exitScreenOverride();
        showToast('Stream stopped — native O3C screen restored');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to restore screen');
      } finally {
        busyIoRef.current = false;
      }
      return;
    }

    if (!screenCanvasRef.current) return;
    setFlashProgress(5);
    busyIoRef.current = true;
    const order = activeProfile.screen.colorOrder || 'rgb565';
    try {
      await client.flashScreenFrame(screenCanvasRef.current, order, (pct) => setFlashProgress(pct));
      setLiveStreaming(true);
      showToast('Streaming 160×80 to your O3C');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Stream failed';
      appendLog(makePacketLog('INFO', null, `Stream error: ${msg}`));
      showToast(`Stream error: ${msg}`);
    } finally {
      busyIoRef.current = false;
      setTimeout(() => setFlashProgress(null), 400);
    }
  };

  const handleSavePermanentScreen = async () => {
    if (!client) return;
    setLiveStreaming(false);
    setSaving(true);
    setSaveScreenProgress(1);
    busyIoRef.current = true;
    try {
      await client.savePermanentScreen(
        activeProfile.screen,
        screenCanvasRef.current,
        (pct) => setSaveScreenProgress(pct)
      );
      if (savedProfileRef.current) {
        savedProfileRef.current = { ...savedProfileRef.current, screen: { ...activeProfile.screen } };
      }
      setDirtySections((prev) => prev.filter((s) => s !== 'Display'));
      showToast('Screen saved permanently to O3C flash!');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Permanent save failed';
      appendLog(makePacketLog('INFO', null, `Screen save error: ${msg}`));
      showToast(`Screen save error: ${msg}`);
    } finally {
      busyIoRef.current = false;
      setSaving(false);
      setTimeout(() => setSaveScreenProgress(null), 400);
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(activeProfile, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sayo-o3c-${activeProfile.id}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Profile "${activeProfile.name}" exported`);
  };

  const handleImportJson = (raw: string) => {
    try {
      const parsed = JSON.parse(raw) as Profile;
      if (!parsed.keys?.K1 || !parsed.screen) throw new Error('Invalid format');
      updateActiveProfile(() => ({ ...parsed, id: activeProfile.id }));
      setDirtySections(['Keys', 'Keybinds', 'RGB', 'Display']);
      showToast(`Profile "${parsed.name || activeProfile.name}" imported — click Save to O3C`);
    } catch {
      showToast('Import failed: invalid JSON file');
    }
  };

  const handleResetProfile = () => {
    const def = DEFAULT_PROFILES.find((d) => d.id === activeProfile.id) || DEFAULT_PROFILES[0];
    updateActiveProfile(() => ({ ...def }));
    setDirtySections(['Keys', 'Keybinds', 'RGB', 'Display']);
    showToast(`Profile "${def.name}" reset — click Save to O3C`);
  };

  const handleUploadCustomPhoto = (url: string) => {
    setCustomPhotoUrl(url);
    try {
      localStorage.setItem(STORAGE_PHOTO, url);
    } catch {
      // ignore if photo too large for localStorage
    }
    showToast('Custom photo applied');
  };

  const handleResetCustomPhoto = () => {
    setCustomPhotoUrl(null);
    localStorage.removeItem(STORAGE_PHOTO);
    showToast('Studio photo restored');
  };

  const isConnected = Boolean(client);

  return (
    <div className="min-h-screen flex flex-col">
      <Header
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        minimal={!isConnected}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        profiles={profiles}
        activeProfileId={activeProfile.id}
        onSelectProfile={setActiveProfileId}
        deviceName={deviceName}
        firmwareHex={firmwareHex}
        pollingRate={client ? (client.isHighSpeed ? 8000 : 1000) : activeProfile.pollingRate}
        onDisconnect={handleDisconnect}
        packetLog={packetLog}
        onClearLog={() => setPacketLog([])}
      />

      {!isConnected ? (
        <LandingScreen
          theme={theme}
          profile={activeProfile}
          telemetry={snapshot}
          connecting={connecting}
          connectError={connectError}
          udevHintVisible={udevHintVisible}
          onConnect={handleConnect}
          customPhotoUrl={customPhotoUrl}
        />
      ) : (
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-5 pb-24 lg:px-7">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.18fr_0.92fr] items-start">
            {/* Left Hero Bento Card (Real Matte-Black O3C Photo + Live Travel Bars) */}
            <DeviceStage
              theme={theme}
              profile={activeProfile}
              telemetry={snapshot}
              selectedKeys={selectedKeys}
              onToggleKey={handleToggleKey}
              onNavigateTab={setActiveTab}
              onPressKey={pressKey}
              onReleaseKey={releaseKey}
              onManualDepth={setManualDepth}
              customPhotoUrl={customPhotoUrl}
              onUploadCustomPhoto={handleUploadCustomPhoto}
              onResetCustomPhoto={handleResetCustomPhoto}
              onResetCounters={resetCounters}
              screenCanvasRef={screenCanvasRef}
              previewScreensaver={
                activeTab === 'display' && displaySubMode === 'screensaver'
                  ? activeProfile.screen.screensaver || 'snowfall'
                  : null
              }
              tareEnabled={tareEnabled}
              onToggleTare={handleToggleTare}
              hasRestOffset={hasRestOffset}
            />

            {/* Right Contextual Column */}
            <div>
              {activeTab === 'performance' && (
                <PerformancePanel
                  profile={activeProfile}
                  selectedKeys={selectedKeys}
                  activeHardwareHz={activeHardwareHz}
                  onToggleKey={handleToggleKey}
                  onSelectAllKeys={handleSelectAllKeys}
                  onUpdateKeyConfig={handleUpdateKeyConfig}
                  onApplyKeyToAll={handleApplyKeyToAll}
                  onUpdatePollingRate={handleUpdatePollingRate}
                />
              )}

              {activeTab === 'display' && (
                <DisplayStudioPanel
                  profile={activeProfile}
                  telemetry={snapshot}
                  subMode={displaySubMode}
                  onChangeSubMode={setDisplaySubMode}
                  maxSleepTimeoutMin={maxSleepTimeoutMin}
                  onUpdateScreen={handleUpdateScreen}
                  onToggleStream={handleToggleStream}
                  onSavePermanentScreen={handleSavePermanentScreen}
                  liveStreaming={liveStreaming}
                  isHighSpeed={Boolean(client?.isHighSpeed)}
                  flashProgress={flashProgress}
                  saveScreenProgress={saveScreenProgress}
                  screenCanvasRef={screenCanvasRef}
                />
              )}

              {activeTab === 'keybinds' && (
                <KeybindsPanel
                  profile={activeProfile}
                  onUpdateKey={(id, patch) => handleUpdateKeyConfig([id], patch)}
                  onUpdateKnob={handleUpdateKnob}
                  onRenameProfile={(name) => updateActiveProfile((p) => ({ ...p, name }))}
                  onResetProfile={handleResetProfile}
                  onExportJson={handleExportJson}
                  onImportJson={handleImportJson}
                />
              )}

              {activeTab === 'rgb' && (
                <RgbPanel
                  profile={activeProfile}
                  onUpdateRgb={handleUpdateRgb}
                />
              )}
            </div>
          </div>
        </main>
      )}

      {/* Persistent floating unsaved changes bar across ALL tabs */}
      {isConnected && (
        <UnsavedChangesBar
          dirtySections={dirtySections}
          saving={saving}
          onSave={handleSaveProfile}
          onDiscard={handleDiscardChanges}
        />
      )}

      {/* Toast feedback (positioned cleanly above floating save bar when visible) */}
      {toast && (
        <div
          role="status"
          className={`fixed right-5 z-50 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-card)] px-4 py-2.5 font-mono text-[12px] text-[var(--text-primary)] shadow-2xl transition-all ${
            isConnected && dirtySections.length > 0 ? 'bottom-24' : 'bottom-5'
          }`}
        >
          <span className="mr-2 inline-block h-2 w-2 rounded-full bg-[var(--accent)]" />
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
