# SAYO // O3C — Studio Utility

Web utility minimalista estilo *Studio Precision* para configurar tu **SayoDevice O3C negro** directamente desde el navegador usando **WebHID**, lista para hostearse gratis en **GitHub Pages**.

## Características principales

- **Diseño Studio Precision Minimal** con interruptor instantáneo de fondo **Blanco (`#F4F4F2`) / Negro (`#0B0B0C`)** y acentos naranja (`#FF4D00`).
- **Fotografía real del SayoDevice O3C negro** con zonas interactivas alineadas sobre la perilla, la pantallita y las 3 teclas físicas (`K1`, `K2`, `K3`). También incluye el botón **`Mi foto`** para subir una foto real tomada desde arriba de tu propia unidad.
- **Actuation & Rapid Trigger en vivo**:
  - Ajuste global o por tecla (`Todas` | `K1` | `K2` | `K3`).
  - Actuación `0.10–4.00 mm`, `RT Press` / `RT Release` hasta `0.05 mm`, `Continuous RT` y selector de polling (`1KHz` / `4KHz` / `8KHz`).
  - **Simulador físico en tiempo real** con barras de recorrido en milímetros: pulsa las teclas asignadas (`Z · X · C` en el perfil `osu!`), haz clic sobre las keycaps o arrastra las barras verticalmente.
- **IPS Display Studio (160×80 px)**:
  - Renderizado nativo `160×80` en tiempo real integrado dentro del bisel de la foto.
  - 6 plantillas: **Stats HUD**, **Bongo Cat**, **Minimal Clock**, **Travel Bars**, **Pulse Wave** y **Imagen / GIF personalizada**.
  - Exportación a **PNG `160×80`** y **RGB565 `.bin` (`25,600 bytes`)**, más botón **Flash Screen**.
- **Keybinds, Perilla y RGB**:
  - Grabador interactivo de teclas, presets rápidos (`osu!`, `Geometry Dash`, `Edición`, `Media`), remapeo del encoder rotativo, perfiles exportables/importables en JSON y control de retroiluminación RGB.
- **WebHID + Modo Demo**:
  - Compatible con navegadores Chromium (Chrome, Edge, Brave, Opera) mediante `VID 0x8089`.
  - Si no conectas el dispositivo, funciona al 100% en **Modo Demo** con log de paquetes TX/RX en vivo.

## Desarrollo local

```bash
npm install
npm run dev
```

Compilar para producción:

```bash
npm run build
npm run preview
```

## Publicar gratis en GitHub Pages

El repositorio ya incluye `.github/workflows/deploy.yml` y `base: './'` en `vite.config.ts`.

1. Crea un repositorio vacío en GitHub (por ejemplo `sayo-o3c-utility`).
2. Conecta este proyecto y súbelo a `main`:
   ```bash
   git remote add origin https://github.com/TU_USUARIO/sayo-o3c-utility.git
   git branch -M main
   git push -u origin main
   ```
3. En GitHub, ve a **Settings → Pages → Build and deployment → Source** y selecciona **GitHub Actions**.
4. Cada push a `main` publicará automáticamente la web en `https://TU_USUARIO.github.io/sayo-o3c-utility/`.

> **Nota sobre WebHID:** Para que el navegador permita conectarse por USB-C a tu SayoDevice O3C (`VID 0x8089`), abre la página desde **HTTPS** (GitHub Pages ya usa HTTPS) o `http://localhost` usando Chrome, Edge, Brave u Opera. El protocolo exacto de paquetes puede variar entre revisiones de firmware del O3C; la app incluye un visor de paquetes TX/RX en el botón `8000Hz · USB-C` para depuración.
