import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_PROFILES } from './data/presets';
import {
  attachInputReportListener,
  connectSayoDevice,
  disconnectSayoDevice,
  flashScreenToDevice,
  makePacketLog,
  probeSayoDevice,
  syncProfileToDevice,
  type WebHidDeviceLike,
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

  // WebHID connection & feedback state
  const [device, setDevice] = useState<WebHidDeviceLike | null>(null);
  const [udevHintVisible, setUdevHintVisible] = useState(false);
  const [packetLog, setPacketLog] = useState<PacketLogEntry[]>([]);
  const [flashProgress, setFlashProgress] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const screenCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const detachListenerRef = useRef<(() => void) | null>(null);

  const activeProfile =
    profiles.find((p) => p.id === activeProfileId) || profiles[0];

  const { snapshot, pressKey, releaseKey, setManualDepth, resetCounters } =
    useRapidTriggerSim(activeProfile);

  // Cleanup WebHID inputreport listener on unmount
  useEffect(() => {
    return () => {
      if (detachListenerRef.current) {
        detachListenerRef.current();
        detachListenerRef.current = null;
      }
    };
  }, []);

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

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3000);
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
      setDevice(dev);

      if (detachListenerRef.current) detachListenerRef.current();
      detachListenerRef.current = attachInputReportListener(dev, appendLog);

      appendLog(makePacketLog('INFO', null, `Connected: ${dev.productName || 'SayoDevice O3C'}`));
      showToast(`Connected: ${dev.productName || 'SayoDevice O3C'}`);

      await probeSayoDevice(dev, appendLog);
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
    if (detachListenerRef.current) {
      detachListenerRef.current();
      detachListenerRef.current = null;
    }
    await disconnectSayoDevice(device);
    setDevice(null);
    appendLog(makePacketLog('INFO', null, 'Device disconnected (Demo Mode active)'));
    showToast('Disconnected — Demo Mode active');
  };

  const handleSaveProfile = async () => {
    setSaving(true);
    try {
      await syncProfileToDevice(device, activeProfile, appendLog);
      showToast(
        device
          ? `Profile "${activeProfile.name}" saved to O3C`
          : `Profile "${activeProfile.name}" synced (Demo)`
      );
    } finally {
      setSaving(false);
    }
  };

  const handleFlashScreen = async () => {
    if (!screenCanvasRef.current) return;
    setFlashProgress(5);
    try {
      await flashScreenToDevice(
        device,
        screenCanvasRef.current,
        (pct) => setFlashProgress(pct),
        appendLog
      );
      showToast(
        device
          ? '160×80 display flashed to your SayoDevice O3C'
          : '160×80 flash simulated (connect via USB to write)'
      );
    } finally {
      setTimeout(() => setFlashProgress(null), 450);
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
        connected={Boolean(device)}
        deviceName={device?.productName ?? null}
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
                onUpdatePollingRate={handleUpdatePollingRate}
                onSelectScreenTemplate={(tpl) => handleUpdateScreen({ template: tpl })}
                onFlashScreen={handleFlashScreen}
                onSaveProfile={handleSaveProfile}
                onOpenDisplayStudio={() => setActiveTab('display')}
                flashProgress={flashProgress}
                saving={saving}
              />
            )}

            {activeTab === 'display' && (
              <DisplayStudioPanel
                profile={activeProfile}
                telemetry={snapshot}
                onUpdateScreen={handleUpdateScreen}
                onFlashScreen={handleFlashScreen}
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
              <RgbPanel profile={activeProfile} onUpdateRgb={handleUpdateRgb} />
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
