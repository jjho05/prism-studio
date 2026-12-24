<div align="center">

# Prism Studio

**Suite generativa 100% local de 11 motores para convertir imágenes y audio en simulaciones 2D/3D, mosaicos interactivos, efectos CRT y video listo para publicar.**

[Estudios](#los-11-estudios) · [Características](#capacidades-compartidas) · [Cómo ejecutar](#cómo-ejecutar) · [Exportación](#formatos-y-exportación) · [Arquitectura](#arquitectura) · [Seguridad](#privacidad-y-seguridad)

</div>

---

Prism Studio reúne once laboratorios independientes dentro de un único archivo compilado ([`index.html`](./index.html), ~2.0 MB autocontenido, `~733 kB` gzip) sin servidores obligatorios, sin CDNs externos y sin subir tus archivos a terceros. Funciona igual desde GitHub Pages, en modo desarrollo con Vite o desde el lanzador local `iniciar.py` (con soporte opcional para extraer clips de YouTube).

---

## Los 11 estudios

Cada estudio conserva su propia sesión en memoria y se puede abrir directo mediante enlace `#hash` (con historial funcional de botones **Atrás / Adelante** del navegador).

### Mosaicos 3D

| Estudio | Enlace | Entrada | Capacidad principal | Ideal para |
| :--- | :--- | :--- | :--- | :--- |
| **PixelCut 3D** | `#pixelcut` | Imagen | Subdivisión exponencial `1 → 2 → 4 → … → 16,384` bloques (`128×128`) con cuchillo animado, materiales Jabón Glossy / Arcilla Mate / Mármol / Pastel y audio ASMR sintético. | Retos *"adivina la imagen"* y reveals por rondas. |
| **DiceMosaic 3D** | `#dicemosaic` | Imagen | Hasta `18,000` dados 3D con shader SDF sin sangrado, modo bicolor Blanco + Negro (`12` tonos reales) o clásico `1–6`, 5 algoritmos de tramado lineal y caída ASMR. | Mosaicos táctiles y reveals de alto contraste. |
| **RubikMosaic 3D** | `#rubikmosaic` | Imagen | Mural cuadrado de cubos `3×3` reales (`1:1:1` de profundidad) con stickers en las 6 caras, paleta adaptativa por k-means o WCA y ola de giros 360°. | Cultura pop, retratos icónicos y reveals coloridos. |
| **DominoMosaic 3D** | `#dominomosaic` | Imagen | Simulación estilo Hevesh5 en 3 actos: cadena curva inicial, abanico piramidal de 8 niveles y `11,000–23,000` fichas brillantes sobre madera, concreto o pizarra (`14–55 s`, `34 s` por defecto). | Timelapses hipnóticos, logos y paisajes contrastados. |

### Arte & Simulación

| Estudio | Enlace | Entrada | Capacidad principal | Ideal para |
| :--- | :--- | :--- | :--- | :--- |
| **PaintStroke 3D** | `#paintstroke` | Imagen | Pintura continua `0% → 100%` sobre caballete 3D guiada por error residual, con estilos Óleo Impasto, Acuarela, Acrílico y Carboncillo. | Timelapses pictóricos y retratos artísticos. |
| **MacroMural 3D** | `#mural` | Imagen | Proyección anamórfica sobre ladera urbana 3D con hasta `~16,000` casas, azoteas, lámina, tinacos, cielo dinámico y modos Órbita + Pintado / Ángulo secreto / Ola en vivo. | Retratos virales y tributos urbanos estilo cerros de CDMX. |
| **StringArt** | `#stringart` | Imagen | Algoritmo voraz de hilo continuo (Petros Vrellis, color adaptativo Roy Hachnochi y suma clamped fjzll) con bastidor rectangular adaptado, circular o cuadrado. | Retratos y piezas minimalistas con alta retención. |
| **FluidReveal** | `#fluid` | Imagen | Simulación Navier-Stokes a pantalla completa (shading, bloom, sunrays) adaptada a `9:16`, `1:1` o `16:9`, desde caos turbulento hasta condensar la foto (`12–60 s`, `28 s` por defecto). | Portadas musicales, loops y reveals cinematográficos. |

### Matemática & Código

| Estudio | Enlace | Entrada | Capacidad principal | Ideal para |
| :--- | :--- | :--- | :--- | :--- |
| **Fourier Studio** | `#fourier` | Imagen | Vectorización de contornos + FFT 2D, epiciclos progresivos multibrazo, Foto HD, Siluetas, modo `Simulación π`, Ondas de señal 1D y fórmula matemática en vivo. | Logos, divulgación científica y demos visuales. |
| **SoundFunc** | `#soundfunc` | Audio / MIDI / Fórmula | Convierte presets, MP3/WAV/M4A/MP4, MIDI, captura de pestaña, clips de YouTube (en modo local con `iniciar.py`) o fórmulas libres `piecewise` en curvas cartesianas sincronizadas con Piano Roll editable (`MIDI 24–108`) y 5 presets de fórmula (incluye *Escalera Fibonacci*). | Videos *"math functions you can hear"* y síntesis musical. |
| **MatrixASCII** | `#ascii` | Imagen | Galería buscable con **105 efectos reales** en 10 categorías y Post-FX apilable (CRT curvo, separación real de canales RGB, Bloom, Grain, Scanlines y Glitch recortado al marco). | Estética hacker, pósters, ciencia ficción y logos. |

#### Las 10 categorías de `MatrixASCII` (`105` efectos)
`ASCII & Texto` · `Cristal & Óptica` · `Desenfoque & Enfoque` · `Distorsión` · `Geométrico` · `Glitch & Señal` · `Impresión & Papel` · `Luz & Color` · `Material & Textura` · `Pixel & Bloques`

---

## Capacidades compartidas

- **Hub editorial y Launch Dock**: portada unificada con acceso rápido de 11 iconos, vistas previas animadas fieles al resultado real de cada motor, búsqueda y filtro por categoría con estado vacío explícito, badges de sesión activa y celda `Entrada rápida` (`Archivo`, `Pegar`, `URL`).
- **Inspector lateral unificado (`348 px`)**: misma geometría y barra de herramientas en los 11 estudios, con riel de 4 vistas (`Fuente | Motor | Escena | Export`), estado de controles persistente entre pestañas, reseteo en lote y footer fijo con indicador de estado y botón de acción.
- **Sesiones independientes + envío directo**: salta entre estudios desde la barra superior o los enlaces `#hash` sin perder tu trabajo en otros laboratorios, y usa **Enviar imagen** para reutilizar la imagen activa en cualquiera de los otros 9 motores de imagen.
- **Protección contra pérdida de trabajo**: diálogo `ConfirmReplaceModal` antes de reemplazar o quitar una simulación no exportada (con opciones para guardar PNG, exportar video, descartar o cancelar con `Esc`).
- **Insumos flexibles**: arrastrar y soltar en cualquier vista, `Cmd / Ctrl + V` desde portapapeles, carga por URL con desempaquetado seguro de enlaces de buscadores y ejemplos integrados por estudio.
- **Zoom, encuadre y móvil**: zoom con rueda o HUD (`− / % / + / Centrar`), pan, cuentagotas de fondo, comparativa lado a lado, modo cine a pantalla completa y layout responsive móvil con scroll nativo.
- **Apariencia y tipografía offline**: selector `Auto / Claro / Oscuro` (persistente antes del primer pintado) y tipografías **Inter** (`400–900` Latin + Greek `400/900` para `π`) y **JetBrains Mono** (`400/600/700` Latin) embebidas en `woff2` sin depender de Google Fonts.

---

## Formatos y exportación

| Relación de aspecto | Resolución | Uso típico |
| :--- | :--- | :--- |
| `9:16` | `1080 × 1920` | Reels, TikTok y Shorts |
| `1:1` | `1080 × 1080` | Feed social y portadas |
| `16:9` | `1920 × 1080` | YouTube, presentaciones y escritorio |

**Pipelines de salida** (`frontend/src/shared/videoExportCore.ts`):
- **MP4 (H.264 + AAC) y MOV QuickTime**: codificación por **WebCodecs** con backpressure en cola de video y audio (`AudioEncoder`), aislamiento de fallos y cancelación limpia desde barra de transporte o pestaña `Export`.
- **WebM (y fallback MP4 en Safari/iOS WebKit)**: `MediaRecorder` con `captureStream(0)` + `requestFrame()` manual y frame 0 dibujado antes de iniciar la pista de audio para evitar desfase; timeout seguro en `AudioContext.resume()`.
- **WAV 48 kHz** *(solo SoundFunc)*: render offline del loop musical.
- **PNG**: captura directa del frame actual o resultado final.

---

## Cómo ejecutar

### Opción 1 — Abrir la versión compilada portable
Abre [`index.html`](./index.html) en cualquier navegador moderno (Chrome, Edge, Brave, Firefox o Safari) o publícalo tal cual en GitHub Pages. No requiere instalación ni servidor para los 10 motores de imagen ni para presets/archivos/MIDI/fórmulas en SoundFunc.

> **macOS**: [`Abrir_PrismStudio.command`](./Abrir_PrismStudio.command) abre `./index.html` directo por `file://` (comodidad rápida; en ese modo no corre el puente de YouTube y algunos navegadores restringen `navigator.clipboard.read()`).

### Opción 2 — Lanzador local con soporte para YouTube (`iniciar.py`)
Si quieres extraer tramos de audio desde enlaces `https://` de YouTube en **SoundFunc**, asegúrate de tener Python 3, [`yt-dlp`](https://github.com/yt-dlp/yt-dlp) y [`ffmpeg`](https://ffmpeg.org/) instalados y ejecuta:

```bash
python3 iniciar.py
```

El servidor arranca en `127.0.0.1:4198` (o el siguiente puerto libre), sirve únicamente `/` e `/index.html` y abre tu navegador automáticamente.

### Opción 3 — Modo desarrollo (Vite)
```bash
cd frontend
npm install
npm run dev
```

Abre `http://localhost:5198/` (el servidor de desarrollo incluye los mismos endpoints locales `/api/yt-status`, `/api/yt-info` y `/api/yt-audio` endurecidos).

### Verificar tipos y compilar `index.html`
```bash
cd frontend
npm run typecheck   # tsc --noEmit
npm run build       # tsc --noEmit && vite build → ../index.html (archivo único)
```

---

## Arquitectura

```mermaid
flowchart TD
    Hub["HubLanding + Launch Dock"] --> App["App.tsx (Hash Routing + Sesiones)"]
    Nav["SuiteNavbar (Picker · Enviar · Tema)"] --> App
    App --> Shell["StudioInspectorShell (348 px)"]
    App --> Base["5 Motores Base (Fourier, PixelCut, PaintStroke, MacroMural, SoundFunc)"]
    App --> Lab["LabWorkspace + GenerativeLabEngine"]
    Lab --> Extra["6 Motores Procedurales (StringArt, Dice, Rubik, Domino, ASCII, Fluid)"]
    Base --> Shared["videoExportCore · imageFraming · dropHelper · threeDispose"]
    Extra --> Shared
    Base -->|"Solo localhost"| YT["iniciar.py / Vite Middleware (/api/yt-*)"]
```

### Estructura del repositorio

```text
prism-studio/
├── index.html                  # Build portable autocontenido (~2.0 MB, generado por npm run build)
├── iniciar.py                  # Servidor local endurecido + puente opcional yt-dlp/ffmpeg
├── Abrir_PrismStudio.command   # Acceso directo macOS a ./index.html
├── README.md
└── frontend/
    ├── app.html                # HTML fuente + pre-paint de tema + favicon SVG
    ├── package.json            # React 19, TypeScript 5.8, Three.js 0.174, Vite 6.3, @fontsource
    ├── tsconfig.json
    ├── vite.config.ts          # vite-plugin-singlefile + middleware local /api/yt-*
    └── src/
        ├── App.tsx             # Orquestador de rutas #hash, sesiones y handoff entre estudios
        ├── main.tsx
        ├── config/brand.ts     # Catálogo y marca central (STUDIO_BRAND / STUDY_CATALOG)
        ├── components/         # HubLanding, SuiteNavbar, StudyCardPreview, PrismAmbientCanvas
        ├── shared/             # Inspector, ConfirmReplaceModal, gestos, exportCore, dropHelper, threeDispose
        │   └── lab/            # LabWorkspace, GenerativeLabEngine, dither, audioUtils, sharedPresets
        ├── styles/             # fonts.css (woff2-only), suite.css, studio-common.css, studio3d.css
        └── studies/            # Un módulo independiente por cada uno de los 11 motores
```

---

## Privacidad y seguridad

- **Cero servidores externos para tus archivos**: todo el procesamiento de imagen, 3D, audio y video ocurre en el navegador; se eliminó cualquier proxy de terceros y todas las tipografías van embebidas.
- **Servidores locales endurecidos** ([`iniciar.py`](./iniciar.py) y [`frontend/vite.config.ts`](./frontend/vite.config.ts)):
  - Allowlist estática (`/` y `/index.html` únicamente; dotfiles, `/.git/*` y código fuente devuelven `404`).
  - Validación de `Host` (`127.0.0.1` / `localhost`), `Origin`, `Sec-Fetch-Site` y `Content-Type: application/json` en peticiones `POST` (mitiga DNS-rebinding y CSRF simple).
  - `validate_youtube_url` exige `https://`, rechaza credenciales, puertos custom y rutas `/redirect`.
  - `yt-dlp` corre sin `shell=True`, con `--ignore-config`, `--no-exec`, `--allowed-extractors youtube`, `--max-filesize 60M`, `--socket-timeout 15`, semáforo de concurrencia (`2`) y errores sanitizados sin exponer trazas internas.
  - Cabeceras `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` y `Referrer-Policy: no-referrer`.
- **Endurecimiento en cliente**:
  - [`dropHelper.ts`](./frontend/src/shared/dropHelper.ts) limita el decodificado de imágenes a `4096 px` por lado y filtra esquemas peligrosos (`javascript:`, `file:`) en URLs.
  - El parser matemático de **SoundFunc** usa AST recursivo (cero `eval` / `new Function`) con límite de profundidad y presupuesto de `8,000` evaluaciones para impedir congelamientos por recursión exponencial.
  - **Sin `dangerouslySetInnerHTML`, `innerHTML` ni `postMessage`** en `frontend/src/`.
  - En hosts estáticos (como GitHub Pages), SoundFunc no realiza peticiones a `/api/yt-status`.

---

## Personalización y atajos

- **Renombrar o rebrandear toda la suite**: edita `STUDIO_BRAND` y `STUDY_CATALOG` en [`frontend/src/config/brand.ts`](./frontend/src/config/brand.ts) y recompila con `cd frontend && npm run build`.
- **Atajos frecuentes**:
  - `Cmd / Ctrl + V` — Pegar imagen o enlace desde cualquier vista (Hub o estudio visual).
  - `Esc` — Cerrar menús emergentes, salir de pantalla completa o cancelar diálogos.
  - `Rueda` sobre el lienzo — Zoom anclado al cursor (respeta el scroll interno del Piano Roll y el scroll móvil).
  - `Doble clic` en slider *(labs procedurales)* — Restablece ese parámetro a su valor por defecto.
  - Botones `Atrás / Adelante` del navegador — Navegación real entre estudios e Inicio gracias al hash routing.

---

## Stack técnico

- **UI**: React `19` + TypeScript `5.8` (`strict: true`)
- **3D & Shaders**: Three.js `0.174` (WebGL2, `InstancedMesh`, PMREM, SDF shaders)
- **Audio & Video**: Web Audio API, `OfflineAudioContext`, WebCodecs (`VideoEncoder` / `AudioEncoder`) y `MediaRecorder`
- **Build**: Vite `6.3` + `vite-plugin-singlefile` `2.2`
- **Tipografías**: `@fontsource/inter` y `@fontsource/jetbrains-mono` (`woff2` Latin + Greek `400/900`)
- **Puente opcional local**: Python `3` stdlib (`http.server` + `subprocess`) + `yt-dlp` + `ffmpeg`
