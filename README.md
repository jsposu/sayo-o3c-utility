# SAYO // O3C — Studio Utility

Minimal **Studio Precision** WebHID utility for configuring the matte-black **SayoDevice O3C** Hall-effect keypad directly from Chromium browsers, hosted on **GitHub Pages**.

**Live Demo:** https://jsposu.github.io/sayo-o3c-utility/

## Features

- **Light / Dark Theme (`Light` / `Dark`)** with vermilion-orange (`#FF4D00`) accents and `localStorage` persistence.
- **Real Matte-Black SayoDevice O3C Photo** with interactive callout hotspots (`Knob`, `IPS 160×80`, `K1`, `K2`, `K3`) and a **`My photo`** uploader to swap in your own top-down photo.
- **Actuation & Rapid Trigger**:
  - Global or per-key tuning (`All` | `K1` | `K2` | `K3`).
  - Actuation `0.10–4.00 mm`, `RT Press` / `RT Release` down to `0.05 mm`, `Continuous RT`, and polling rate (`1KHz` / `4KHz` / `8KHz`).
  - Live **3-channel millimeter travel telemetry** responding to keyboard input (`Z · X · C` in `osu!`), clicking keycaps, or dragging bars.
- **IPS Display Studio (160×80 px)**:
  - Live `160×80` canvas rendered flush inside the physical screen bezel.
  - 6 built-in templates: **Stats HUD**, **Bongo Cat** (classic white-background SayoDevice style), **Minimal Clock**, **Travel Bars**, **Pulse Wave**, and **Image / GIF**.
  - Export to **PNG `160×80`** or **RGB565 `.bin` (`25,600 bytes`)**, plus **Flash Screen**.
- **Keybinds, Rotary Knob & RGB**:
  - Interactive key recorder, 1-click presets (`osu!`, `Geometry Dash`, `Editing`, `Media`), knob encoder mapping, JSON profile export/import, and live RGB underglow preview.
- **WebHID (`VID 0x8089`) + Demo Mode**:
  - Explicitly filters the O3C vendor HID interfaces (`0xFF00` / `0xFF11` / `0xFF12`) with exact **63-byte** report payloads for `reportId 0x02` and a live TX/RX packet log.

## Linux WebHID Permissions (`Failed to open the device`)

On Linux, `/dev/hidraw*` defaults to `root:root` (`0600`). Run this once, then unplug and replug your SayoDevice O3C:

```bash
echo 'SUBSYSTEM=="hidraw", ATTRS{idVendor}=="8089", TAG+="uaccess"' | sudo tee /etc/udev/rules.d/70-sayodevice.rules && sudo udevadm control --reload-rules && sudo udevadm trigger
```

## Local Development

```bash
npm install
npm run dev
npm run build
```
