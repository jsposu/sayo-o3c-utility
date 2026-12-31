import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_PROFILES } from './data/presets';
import {
  connectSayoDevice,
  makePacketLog,
  SayoClient,
  simulateFlashScreen,
  simulateSaveProfile,
} from './hid/sayoProtocol';
import { useRapidTriggerSim } from './hooks/useRapidTriggerSim';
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
import { DeviceStage } from './components/DeviceStage';
import { PerformancePanel } from './components/PerformancePanel';
import { DisplayStudioPanel } from './components/DisplayStudioPanel';
import { KeybindsPanel } from './components/KeybindsPanel';
import { RgbPanel } from './components/RgbPanel';

const STORAGE_PROFILES = 'sayo_o3c_profiles_v1';
const STORAGE_ACTIVE = 'sayo_o3c_active_v1';
const STORAGE_THEME = 'sayo_o3c_theme_v1';
const STORAGE_PHOTO = 'sayo_o3c_custom_photo_v1';

function loadProfiles(): Profile[] {
  try {
    const raw = localStorage.getItem(STORAGE_PROFILES);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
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
  const [selectedKey, setSelectedKey] = useState<KeyId | 'ALL'>('ALL');
  const [customPhotoUrl, setCustomPhotoUrl] = useState<string | null>(
    () => localStorage.getItem(STORAGE_PHOTO)
  );

  // Real WebHID SayoClient state
  const [client, setClient] = useState<SayoClient | null>(null);
  const [deviceName, setDeviceName] = useState<string | null>(null);
  const [firmwareHex, setFirmwareHex] = useState<string | null>(null);
  const [udevHintVisible, setUdevHintVisible] = useState(false);
  const [packetLog, setPacketLog] = useState<PacketLogEntry[]>([]);
  const [flashProgress, setFlashProgress] = useState<number | null>(null);
  const [screenHold, setScreenHold] = useState(false);
  const [liveStreaming, setLiveStreaming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Live hardware Hall-effect depth ref + optional visual tare baseline
  const liveHardwareDepthRef = useRef<Record<KeyId, number> | null>(null);
  const [tareEnabled, setTareEnabled] = useState(false);
  const [tareOffsets, setTareOffsets] = useState<Record<KeyId, number> | null>(null);
  const [hasRestOffset, setHasRestOffset] = useState(false);

  const screenCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const busyIoRef = useRef(false);

  const activeProfile =
    profiles.find((p) => p.id === activeProfileId) || profiles[0];

  const { snapshot, pressKey, releaseKey, setManualDepth, resetCounters } =
    useRapidTriggerSim(activeProfile, liveHardwareDepthRef, tareEnabled ? tareOffsets : null);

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

  // Cleanup WebHID client on unmount
  useEffect(() => {
    return () => {
      if (client) {
        client.close().catch(() => {});
      }
    };
  }, [client]);

  // Real 0x15 live Hall-effect travel polling loop (~30 Hz when connected & idle)
  useEffect(() => {
    if (!client) {
      liveHardwareDepthRef.current = null;
      return;
    }

    let cancelled = false;
    let timer = 0;

    const poll = async () => {
      if (cancelled) return;
      if (!busyIoRef.current) {
        const d = await client.pollAnalogTravel();
        if (d && !cancelled) {
          liveHardwareDepthRef.current = d;
        }
      }
      if (!cancelled) {
        timer = window.setTimeout(poll, liveStreaming ? 85 : 32);
      }
    };

    poll();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [client, liveStreaming]);

  // Screen hold / live streaming loop over 0x3E + 0x25 BGR565:
  // - liveStreaming: ~11 FPS (90 ms) for smooth animations (Bongo Cat, Stats HUD, Pulse Wave)
  // - screenHold:    keepalive every 450 ms to defeat O3C's ~1-second hardware streaming watchdog!
  useEffect(() => {
    if (!client || (!liveStreaming && !screenHold)) return;

    let cancelled = false;
    let timer = 0;

    const pushLoop = async () => {
      if (cancelled) return;
      if (!busyIoRef.current && screenCanvasRef.current) {
        try {
          await client.flashScreenFrame(screenCanvasRef.current, undefined, true);
        } catch {
          setLiveStreaming(false);
          setScreenHold(false);
          return;
        }
      }
      if (!cancelled) {
        timer = window.setTimeout(pushLoop, liveStreaming ? 90 : 450);
      }
    };

    pushLoop();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [client, liveStreaming, screenHold]);

  // Real live RGB push when editing RGB settings while connected (debounced 140ms)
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

  const updateActiveProfile = useCallback(
    (updater: (p: Profile) => Profile) => {
      setProfiles((prev) =>
        prev.map((p) => (p.id === activeProfile.id ? updater(p) : p))
      );
    },
    [activeProfile.id]
  );

  const handleUpdateKeyConfig = useCallback(
    (scope: KeyId | 'ALL', patch: Partial<KeyConfig>) => {
      updateActiveProfile((p) => {
        if (scope === 'ALL') {
          return {
            ...p,
            keys: {
              K1: { ...p.keys.K1, ...patch },
              K2: { ...p.keys.K2, ...patch },
              K3: { ...p.keys.K3, ...patch },
            },
          };
        }
        return {
          ...p,
          keys: { ...p.keys, [scope]: { ...p.keys[scope], ...patch } },
        };
      });
    },
    [updateActiveProfile]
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
      handleUpdateKeyConfig('ALL', shared);
      setSelectedKey('ALL');
      showToast(
        `Applied ${source} (${src.actuationMm.toFixed(2)}mm · RT ${src.rtEnabled ? `${src.rtPressMm.toFixed(2)}/${src.rtReleaseMm.toFixed(2)}` : 'OFF'}) to all keys — click Save to O3C`
      );
    },
    [activeProfile.keys, handleUpdateKeyConfig, showToast]
  );

  const handleUpdatePollingRate = useCallback(
    (pollingRate: PollingRate) => {
      updateActiveProfile((p) => ({ ...p, pollingRate }));
    },
    [updateActiveProfile]
  );

  const handleUpdateScreen = useCallback(
    (patch: Partial<ScreenConfig>) => {
      updateActiveProfile((p) => ({ ...p, screen: { ...p.screen, ...patch } }));
    },
    [updateActiveProfile]
  );

  const handleUpdateKnob = useCallback(
    (patch: Partial<KnobConfig>) => {
      updateActiveProfile((p) => ({ ...p, knob: { ...p.knob, ...patch } }));
    },
    [updateActiveProfile]
  );

  const handleUpdateRgb = useCallback(
    (patch: Partial<RgbConfig>) => {
      updateActiveProfile((p) => ({ ...p, rgb: { ...p.rgb, ...patch } }));
    },
    [updateActiveProfile]
  );

  const handleConnect = async () => {
    try {
      const dev = await connectSayoDevice();
      setUdevHintVisible(false);

      const newClient = new SayoClient(dev, appendLog);
      const hs = await newClient.handshake();

      setClient(newClient);
      setDeviceName(hs.info.name);
      setFirmwareHex(hs.info.firmwareHex);

      // Sync REAL hardware settings & bindings into active profile!
      const restMap: Record<KeyId, number> = { K1: 0, K2: 0, K3: 0 };
      let offsetFound = false;

      updateActiveProfile((p) => {
        const nextKeys = { ...p.keys };
        (['K1', 'K2', 'K3'] as KeyId[]).forEach((id) => {
          const rec = hs.analogKeys[id];
          const bnd = hs.bindings[id];
          if (rec) {
            const restMm = rec.rawUm / 1000;
            restMap[id] = restMm;
            if (restMm > 0.25) offsetFound = true;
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
        return { ...p, keys: nextKeys };
      });

      setTareOffsets(restMap);
      setHasRestOffset(offsetFound);
      liveHardwareDepthRef.current = restMap;

      showToast(
        offsetFound
          ? `Connected: ${hs.info.name} (FW ${hs.info.firmwareHex}) — rest offset detected, toggle Tare if needed`
          : `Connected: ${hs.info.name} (FW ${hs.info.firmwareHex})`
      );
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Failed to connect via WebHID';
      const isUdev = raw.startsWith('UDEV_PERMISSION:') || /failed to open/i.test(raw);
      const cleanMsg = raw.replace(/^UDEV_PERMISSION:/, '');
      if (isUdev) {
        setUdevHintVisible(true);
      }
      appendLog(makePacketLog('INFO', null, cleanMsg));
      showToast(cleanMsg);
    }
  };

  const handleDisconnect = async () => {
    setLiveStreaming(false);
    setScreenHold(false);
    if (client) {
      await client.close().catch(() => {});
      setClient(null);
    }
    setDeviceName(null);
    setFirmwareHex(null);
    setHasRestOffset(false);
    setTareEnabled(false);
    liveHardwareDepthRef.current = null;
    appendLog(makePacketLog('INFO', null, 'Device disconnected (Demo Mode active)'));
    showToast('Disconnected — Demo Mode active');
  };

  const handleToggleTare = () => {
    if (!tareEnabled && liveHardwareDepthRef.current) {
      // Snapshot current live resting depths as visual zero
      setTareOffsets({ ...liveHardwareDepthRef.current });
      setTareEnabled(true);
      showToast('Visual tare enabled (current rest = 0.00 mm)');
    } else {
      setTareEnabled(false);
      showToast('Showing raw hardware Hall sensor mm');
    }
  };

  const handleSaveProfile = async () => {
    setSaving(true);
    busyIoRef.current = true;
    try {
      if (client) {
        await client.saveProfile(activeProfile);
        showToast(`Saved "${activeProfile.name}" to O3C flash!`);
      } else {
        await simulateSaveProfile(activeProfile, appendLog);
        showToast(`Profile "${activeProfile.name}" synced (Demo)`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Save failed';
      appendLog(makePacketLog('INFO', null, `Save error: ${msg}`));
      showToast(`Save error: ${msg}`);
    } finally {
      busyIoRef.current = false;
      setSaving(false);
    }
  };

  const handleSaveRgb = async () => {
    setSaving(true);
    busyIoRef.current = true;
    try {
      if (client) {
        await client.applyRgb(activeProfile.rgb, true);
        showToast('RGB saved to O3C flash!');
      } else {
        appendLog(
          makePacketLog(
            'TX',
            null,
            `RGB ${activeProfile.rgb.mode.toUpperCase()} ${activeProfile.rgb.color} @ ${activeProfile.rgb.brightness}% (Demo)`
          )
        );
        showToast('RGB updated (Demo — connect USB to save to O3C)');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'RGB save failed';
      appendLog(makePacketLog('INFO', null, `RGB save error: ${msg}`));
      showToast(`RGB save error: ${msg}`);
    } finally {
      busyIoRef.current = false;
      setSaving(false);
    }
  };

  const handleFlashScreen = async () => {
    if (!screenCanvasRef.current) return;
    setFlashProgress(5);
    busyIoRef.current = true;
    try {
      if (client) {
        await client.flashScreenFrame(screenCanvasRef.current, (pct) => setFlashProgress(pct));
        setScreenHold(true);
        showToast('Holding 160×80 frame on your O3C (auto-refresh defeats 1s timeout)');
      } else {
        await simulateFlashScreen((pct) => setFlashProgress(pct), appendLog);
        showToast('160×80 flash simulated (connect via USB to write real O3C)');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Flash failed';
      appendLog(makePacketLog('INFO', null, `Flash error: ${msg}`));
      showToast(`Flash error: ${msg}`);
    } finally {
      busyIoRef.current = false;
      setTimeout(() => setFlashProgress(null), 400);
    }
  };

  const handleSavePermanentScreen = async () => {
    if (!client) return;
    setLiveStreaming(false);
    setScreenHold(false);
    setSaving(true);
    busyIoRef.current = true;
    try {
      await client.savePermanentScreen(activeProfile.screen);
      showToast('Native layout saved permanently to O3C flash (stays even unplugged!)');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Permanent save failed';
      appendLog(makePacketLog('INFO', null, `Screen save error: ${msg}`));
      showToast(`Screen save error: ${msg}`);
    } finally {
      busyIoRef.current = false;
      setSaving(false);
    }
  };

  const handleRestoreNativeScreen = async () => {
    if (!client) return;
    setLiveStreaming(false);
    setScreenHold(false);
    busyIoRef.current = true;
    try {
      await client.exitScreenOverride();
      showToast('Restored onboard SayoDevice O3C screen');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to restore screen');
    } finally {
      busyIoRef.current = false;
    }
  };

  const handleToggleLiveStream = () => {
    if (!client) return;
    setLiveStreaming((prev) => {
      const next = !prev;
      showToast(next ? 'Live streaming 160×80 to O3C!' : 'Live stream stopped');
      return next;
    });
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
      showToast(`Profile "${parsed.name || activeProfile.name}" imported`);
    } catch {
      showToast('Import failed: invalid JSON file');
    }
  };

  const handleResetProfile = () => {
    const def = DEFAULT_PROFILES.find((d) => d.id === activeProfile.id) || DEFAULT_PROFILES[0];
    updateActiveProfile(() => ({ ...def }));
    showToast(`Profile "${def.name}" reset`);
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

  return (
    <div className="min-h-screen flex flex-col">
      <Header
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        profiles={profiles}
        activeProfileId={activeProfile.id}
        onSelectProfile={setActiveProfileId}
        connected={Boolean(client)}
        deviceName={deviceName}
        firmwareHex={firmwareHex}
        pollingRate={activeProfile.pollingRate}
        onConnect={handleConnect}
        onDisconnect={handleDisconnect}
        packetLog={packetLog}
        onClearLog={() => setPacketLog([])}
        udevHintVisible={udevHintVisible}
      />

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-5 pb-10 lg:px-7">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.18fr_0.92fr] items-start">
          {/* Left Hero Bento Card (Real Matte-Black O3C Photo + Live Travel Bars) */}
          <DeviceStage
            theme={theme}
            profile={activeProfile}
            telemetry={snapshot}
            selectedKey={selectedKey}
            onSelectKey={(k) => setSelectedKey(k)}
            onNavigateTab={setActiveTab}
            onPressKey={pressKey}
            onReleaseKey={releaseKey}
            onManualDepth={setManualDepth}
            customPhotoUrl={customPhotoUrl}
            onUploadCustomPhoto={handleUploadCustomPhoto}
            onResetCustomPhoto={handleResetCustomPhoto}
            onResetCounters={resetCounters}
            screenCanvasRef={screenCanvasRef}
            hardwareConnected={Boolean(client)}
            tareEnabled={tareEnabled}
            onToggleTare={handleToggleTare}
            hasRestOffset={hasRestOffset}
          />

          {/* Right Contextual Column */}
          <div>
            {activeTab === 'performance' && (
              <PerformancePanel
                profile={activeProfile}
                telemetry={snapshot}
                selectedKey={selectedKey}
                onSelectKey={setSelectedKey}
                onUpdateKeyConfig={handleUpdateKeyConfig}
                onApplyKeyToAll={handleApplyKeyToAll}
                onUpdatePollingRate={handleUpdatePollingRate}
                onSelectScreenTemplate={(tpl) => handleUpdateScreen({ template: tpl })}
                onFlashScreen={handleFlashScreen}
                onSavePermanentScreen={handleSavePermanentScreen}
                onRestoreNativeScreen={handleRestoreNativeScreen}
                screenHold={screenHold}
                liveStreaming={liveStreaming}
                onToggleLiveStream={handleToggleLiveStream}
                onSaveProfile={handleSaveProfile}
                onOpenDisplayStudio={() => setActiveTab('display')}
                flashProgress={flashProgress}
                saving={saving}
                connected={Boolean(client)}
              />
            )}

            {activeTab === 'display' && (
              <DisplayStudioPanel
                profile={activeProfile}
                telemetry={snapshot}
                onUpdateScreen={handleUpdateScreen}
                onFlashScreen={handleFlashScreen}
                onSavePermanentScreen={handleSavePermanentScreen}
                onRestoreNativeScreen={handleRestoreNativeScreen}
                screenHold={screenHold}
                liveStreaming={liveStreaming}
                onToggleLiveStream={handleToggleLiveStream}
                connected={Boolean(client)}
                flashProgress={flashProgress}
                screenCanvasRef={screenCanvasRef}
              />
            )}

            {activeTab === 'keybinds' && (
              <KeybindsPanel
                profile={activeProfile}
                onUpdateKey={(id, patch) => handleUpdateKeyConfig(id, patch)}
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
                onSaveRgb={handleSaveRgb}
                connected={Boolean(client)}
                saving={saving}
              />
            )}
          </div>
        </div>
      </main>

      {/* Subtle toast feedback */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-card)] px-4 py-2.5 font-mono text-[12px] text-[var(--text-primary)] shadow-2xl"
        >
          <span className="mr-2 inline-block h-2 w-2 rounded-full bg-[var(--accent)]" />
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
