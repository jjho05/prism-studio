<div align="center">

# Prism Studio

**Suite creativa 100% local de 11 motores generativos para convertir imágenes, audio, MIDI y fórmulas matemáticas en simulaciones 2D/3D, mosaicos físicos, efectos CRT y video 1080p listo para publicar.**

<p>
  <img src="https://img.shields.io/badge/React-19-20232a?style=flat-square&logo=react&logoColor=61dafb" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5.8-3178c6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 5.8" />
  <img src="https://img.shields.io/badge/Three.js-0.174-000000?style=flat-square&logo=threedotjs&logoColor=white" alt="Three.js 0.174" />
  <img src="https://img.shields.io/badge/Vite-6.3-646cff?style=flat-square&logo=vite&logoColor=white" alt="Vite 6.3" />
  <img src="https://img.shields.io/badge/Motores-11-f97316?style=flat-square" alt="11 motores" />
  <img src="https://img.shields.io/badge/Efectos_ASCII-105-22c55e?style=flat-square" alt="105 efectos ASCII" />
  <img src="https://img.shields.io/badge/Build_gzip-~733_kB-06b6d4?style=flat-square" alt="733 kB gzip" />
  <img src="https://img.shields.io/badge/Ejecuci%C3%B3n-100%25_Local-10b981?style=flat-square" alt="100% Local" />
  <img src="https://img.shields.io/badge/Export-WebCodecs_MP4%2FMOV-ec4899?style=flat-square" alt="WebCodecs MP4 y MOV" />
</p>

<p>
  <a href="#galería-de-los-11-estudios">Galería</a> ·
  <a href="#fichas-técnicas-de-los-11-estudios">Estudios</a> ·
  <a href="#cómo-ejecutar">Cómo ejecutar</a> ·
  <a href="#referencia-de-la-api-local-de-youtube">API YouTube</a> ·
  <a href="#exportación-y-compatibilidad">Exportación</a> ·
  <a href="#cómo-añadir-un-12º-laboratorio">Extender</a> ·
  <a href="#arquitectura">Arquitectura</a> ·
  <a href="#privacidad-y-seguridad-auditada">Seguridad</a> ·
  <a href="#preguntas-frecuentes">FAQ</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/screenshots/hub-hero-dark.jpg" />
  <source media="(prefers-color-scheme: light)" srcset="./docs/screenshots/hub-hero-light.jpg" />
  <img src="./docs/screenshots/hub-hero-dark.jpg" alt="Portada editorial de Prism Studio con Launch Dock de 11 motores (tema adaptable claro/oscuro)" width="100%" />
</picture>

<sub><em>La portada cambia automáticamente según tu tema de GitHub (oscuro / claro). Todas las capturas provienen del build real compilado.</em></sub>

</div>

---

## ¿Qué es Prism Studio y por qué existe?

Prism Studio empaqueta **11 laboratorios generativos independientes** dentro de un único archivo portable ([`index.html`](./index.html), `2.1 MB` sin comprimir / **`~733 kB` gzip**). Todo el procesamiento de imágenes, física 3D, WebGL2, síntesis de audio y codificación de video ocurre en la RAM y GPU de tu navegador: sin cuentas, sin colas de render en la nube, sin CDNs externos, sin subir tus archivos a terceros y con tipografías **Inter** y **JetBrains Mono** embebidas en `woff2`.

| Aspecto | Prism Studio | Generadores web convencionales |
| :--- | :--- | :--- |
| **Privacidad** | 100% local en el navegador; tus imágenes y audios no salen de tu equipo | Subida obligatoria a servidores de terceros |
| **Despliegue** | Un único [`index.html`](./index.html) portable (`~733 kB` gzip) o GitHub Pages | Backends, cuentas, cookies y cuotas por minuto |
| **Motores integrados** | **11 estudios** distintos bajo una misma shell e inspector de `348 px` | Una sola herramienta aislada por página |
| **Intercambio entre motores** | Botón **Enviar imagen** + sesiones independientes con rutas `#hash` | Descargar y volver a subir manualmente |
| **Exportación de video** | **WebCodecs** nativo (H.264 + AAC) en MP4/MOV + fallback `MediaRecorder` + PNG + WAV `48 kHz` | WebM con desfase, marcas de agua o pago por 1080p |
| **Dependencias externas** | Cero CDNs y cero proxies de imagen en runtime | Fuentes, analytics y proxies externos |

---

## Hub editorial y adaptación móvil

El Hub incluye un **Launch Dock** de 11 iconos con acentos propios por motor, una cuadrícula `3×4` con vistas previas animadas que replican cada motor real, buscador y filtro por categoría (`Todos`, `Mosaicos`, `Arte & Sim`, `Math & Code`) y la celda `Entrada rápida` (`Archivo`, `Pegar`, `URL`).

<table>
  <tr>
    <td width="72%" valign="top">
      <img src="./docs/screenshots/hub-grid-dark.jpg" alt="Cuadrícula del Hub mostrando vistas previas animadas de DiceMosaic, RubikMosaic, DominoMosaic, MatrixASCII, FluidReveal y Entrada Rápida" width="100%" />
      <p align="center"><sub><b>Escritorio</b> · Vistas previas vivas (<code>DiceMosaic 3D</code>, <code>RubikMosaic 3D</code>, <code>DominoMosaic 3D</code>, <code>MatrixASCII</code>, <code>FluidReveal</code>) y acceso de carga directa.</sub></p>
    </td>
    <td width="28%" valign="top">
      <img src="./docs/screenshots/hub-mobile.jpg" alt="Portada de Prism Studio adaptada a móvil 390×844 con Launch Dock en 4 columnas" width="100%" />
      <p align="center"><sub><b>Móvil (390×844)</b> · Dock en 4 columnas, scroll nativo y reproductor adaptable.</sub></p>
    </td>
  </tr>
</table>

---

## Galería de los 11 estudios

Capturas reales tomadas sobre [`index.html`](./index.html) en `16:9` con los ejemplos integrados de cada estudio. Todos comparten el inspector lateral izquierdo de **`348 px`**, barra de transporte inferior, selector de formato (`9:16` / `1:1` / `16:9`), zoom/pan y botón **Enviar imagen**.

### Mosaicos 3D

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/lab-pixelcut.jpg" alt="PixelCut 3D completado: 254 cortes y 16,384 píxeles sobre mesa de jardín" width="100%" />
      <p align="center"><b>PixelCut 3D</b> (<code>#pixelcut</code>) · <code>128×128</code> · <code>254</code> cortes · <code>16,384 px</code></p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/lab-dicemosaic.jpg" alt="DiceMosaic 3D con 9,216 dados bicolor blanco y negro mediante shader SDF" width="100%" />
      <p align="center"><b>DiceMosaic 3D</b> (<code>#dicemosaic</code>) · <code>9,216</code> dados bicolor (12 tonos SDF)</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/lab-rubikmosaic.jpg" alt="RubikMosaic 3D: mural 18×18 de 324 cubos 3×3 reales" width="100%" />
      <p align="center"><b>RubikMosaic 3D</b> (<code>#rubikmosaic</code>) · <code>18×18</code> (<code>324</code> cubos <code>1:1:1</code>)</p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/lab-dominomosaic.jpg" alt="DominoMosaic 3D: 14,622 fichas sobre piso de madera estilo Hevesh5" width="100%" />
      <p align="center"><b>DominoMosaic 3D</b> (<code>#dominomosaic</code>) · <code>14,622</code> fichas sobre madera PMREM</p>
    </td>
  </tr>
</table>

### Arte & Simulación

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/lab-paintstroke.jpg" alt="PaintStroke 3D: tigre blanco pintado con 5,306 trazos sobre caballete" width="100%" />
      <p align="center"><b>PaintStroke 3D</b> (<code>#paintstroke</code>) · <code>5,306</code> trazos · Óleo sobre caballete</p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/lab-macromural.jpg" alt="MacroMural 3D: retrato de luchador proyectado sobre 11,926 casas en ladera 3D" width="100%" />
      <p align="center"><b>MacroMural 3D</b> (<code>#mural</code>) · <code>11,926</code> casas anamórficas en ladera</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/lab-stringart.jpg" alt="StringArt: hilorama rectangular adaptado de 220 clavos y 2,600 cuerdas" width="100%" />
      <p align="center"><b>StringArt</b> (<code>#stringart</code>) · <code>220</code> clavos · <code>2,600</code> cuerdas</p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/lab-fluidreveal.jpg" alt="FluidReveal: simulación Navier-Stokes a pantalla completa condensando un gato" width="100%" />
      <p align="center"><b>FluidReveal</b> (<code>#fluid</code>) · Navier-Stokes fullscreen · Shading &amp; Bloom</p>
    </td>
  </tr>
</table>

### Matemática & Código

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/lab-fourier.jpg" alt="Fourier Studio: símbolo pi trazado con 6,717 epiciclos en iteración 5 de 5 y fórmula compleja" width="100%" />
      <p align="center"><b>Fourier Studio</b> (<code>#fourier</code>) · <code>6,717</code> epiciclos · <code>99.5%</code> fidelidad · Fórmula en vivo</p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/lab-soundfunc.jpg" alt="SoundFunc: gráfica cartesiana sincronizada con ecuaciones piecewise a 93.9 BPM" width="100%" />
      <p align="center"><b>SoundFunc</b> (<code>#soundfunc</code>) · <code>93.9 BPM</code> · Ecuaciones <code>piecewise</code> vivas</p>
    </td>
  </tr>
  <tr>
    <td colspan="2" valign="top">
      <img src="./docs/screenshots/lab-matrixascii.jpg" alt="MatrixASCII con panel lateral derecho de 105 efectos en 10 categorías y gato en fósforo verde CRT" width="100%" />
      <p align="center"><b>MatrixASCII</b> (<code>#ascii</code>) · Inspector izquierdo (<code>348 px</code>) + galería buscable derecha (<code>264 px</code>) con <b>105 efectos reales</b> en 10 categorías y Post-FX CRT apilable.</p>
    </td>
  </tr>
</table>

---

## Fichas técnicas de los 11 estudios

| # | Estudio | Ruta | Categoría | Entrada | Escala / Motor | Uso ideal |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- |
| 01 | **Fourier Studio** | `#fourier` | Math & Code | Imagen | `2–48` brazos · FFT 2D | Logos, divulgación científica, demos |
| 02 | **PixelCut 3D** | `#pixelcut` | Mosaicos 3D | Imagen | `64` → `16,384 px` (`254` cortes) | Retos *"adivina la imagen"* |
| 03 | **PaintStroke 3D** | `#paintstroke` | Arte & Sim | Imagen | Error residual · 4 estilos | Timelapses pictóricos y retratos |
| 04 | **SoundFunc** | `#soundfunc` | Math & Code | Audio / MIDI / Fórmula | `MIDI 24–108` · WAV `48 kHz` | Videos *"math functions you can hear"* |
| 05 | **MacroMural 3D** | `#mural` | Arte & Sim | Imagen | `~8k` / `~12k` / `~16k` casas | Retratos virales y tributos urbanos |
| 06 | **StringArt** | `#stringart` | Arte & Sim | Imagen | `100–280` clavos · `600–4,200` hilos | Hiloramas minimalistas de alta retención |
| 07 | **DiceMosaic 3D** | `#dicemosaic` | Mosaicos 3D | Imagen | Hasta `18,000` dados SDF | Mosaicos táctiles y alto contraste |
| 08 | **RubikMosaic 3D** | `#rubikmosaic` | Mosaicos 3D | Imagen | `8–24` cubos/fila (`1:1:1`) | Cultura pop y reveals coloridos |
| 09 | **DominoMosaic 3D** | `#dominomosaic` | Mosaicos 3D | Imagen | `11k–23k` fichas (`14–55 s`) | Timelapses hipnóticos estilo Hevesh5 |
| 10 | **MatrixASCII** | `#ascii` | Math & Code | Imagen | `105` efectos · `32–128` cols | Estética CRT, hacker y pósters |
| 11 | **FluidReveal** | `#fluid` | Arte & Sim | Imagen | Navier-Stokes (`12–60 s`) | Portadas musicales y loops virales |

Haz clic en cada laboratorio para inspeccionar su algoritmo, parámetros verificados y recomendaciones de uso:

<details>
<summary><b>01 · Fourier Studio</b> (<code>#fourier</code>) — FFT 2D, epiciclos progresivos y ondas 1D</summary>

- **Algoritmo**: extracción de contornos vectoriales + ordenamiento TSP, Transformada Rápida de Fourier 2D y reproducción en epiciclos progresivos (`2–5` etapas) o directos (`100%`), más modo **Ondas de señal 1D** (`square`, `sawtooth`, `triangle`, `pulse`, `rectified` e `image_signal` tomada de la propia imagen 2D).
- **Controles clave**:
  - `traceMode`: trazo continuo único (`single`) o multibrazo (`2–48` brazos).
  - `edgeDetail`: `10%–100%` · `harmonicsPct`: `1%–100%` · `strokeWidth`: `6–60` (`8–45` en ondas) · `waveMaxHarmonics`: `1–60`.
  - `bgTol`: `5–90` con modos `auto`, `remove`, `remove_holes` y `keep`.
  - Timbres de audio sintético: `tiktok_crystal`, `soft_harmonic`, `digital_pulse`.
  - Visualización: Foto HD, Siluetas, **Simulación π** integrada y ecuación compleja `z(t) = Σ cₙ e^{i kₙ t}` en vivo con porcentaje de energía/fidelidad.
- **Consejo**: para retratos con mucho ruido, baja `edgeDetail` alrededor de `50–65%` y usa `remove_holes` si el logo tiene interiores vacíos.

</details>

<details>
<summary><b>02 · PixelCut 3D</b> (<code>#pixelcut</code>) — Subdivisión exponencial 2ⁿ con cuchillo 3D y ASMR</summary>

- **Algoritmo**: partición geométrica sucesiva `1 → 2 → 4 → … → 16,384` bloques con cuchillo 3D sincronizado, cámara adaptada al encuadre (`contain` / `cover` / `stretch`) y síntesis ASMR por cada corte.
- **Resoluciones exactas**: `64 px (8×8 · 14 cortes)`, `128 px (16×8 · 22 cortes)`, `256 px (16×16 · 30 cortes)`, `512 px (32×16 · 46 cortes)`, `1024 px (32×32 · 62 cortes)`, `2048 px (64×32 · 94 cortes)`, `4096 px (64×64 · 126 cortes)`, `8192 px (128×64 · 190 cortes)`, **`16384 px (128×128 · 254 cortes)`**.
- **Escenarios y materiales**: `Jardín (Viral)`, `Estudio Limpio`, `Madera Cálida`, `Mármol Oscuro`, `Pastel`; acabados `Arcilla Mate`, `Jabón Glossy`, `Mármol`, `Pastel`.
- **Proporción del bloque**: `auto`, `1:1`, `3:4`, `4:5`, `4:3`, `16:9` con relleno `solid`, `gradient` o `blur`.
- **Consejo**: `4096 px` o `16384 px` mantienen una lectura nítida al final; en fondos uniformes usa el cuentagotas con `Quitar exterior`.

</details>

<details>
<summary><b>03 · PaintStroke 3D</b> (<code>#paintstroke</code>) — Pintado guiado por error residual sobre caballete</summary>

- **Algoritmo**: síntesis de pinceladas 3D guiada por error residual (sin recortes en bordes) con progreso continuo `0% → 100%` sobre caballete de madera y paleta.
- **Controles clave**:
  - Estilos: `Óleo Impasto`, `Acuarela Aguada`, `Acrílico Vivo`, `Carboncillo / Sepia`.
  - Orden de pintado (`paintOrder`): `Por capas (clásico)`, `Desde el centro (realista)`, `Barrido gradual (arriba → abajo)`, `Por tonos (sombras → luces)`.
  - Nivel de detalle (`detailLevel`): `fast` (Rápido), `medium` (Medio, recomendado), `high` (Alto), `ultra` (Ultra).
  - Escenarios: `Taller de Arte`, `Atelier Cálido`, `Galería Clara`, `Estudio Oscuro`.
  - Texturas de audio: `Cerdas en Tela`, `Acuarela Suave`, `Óleo Espátula`, `Carboncillo Seco`.
- **Consejo**: `Medio` + `Desde el centro` logra un equilibrio excelente entre velocidad de cálculo y reconocimiento progresivo en retratos.

</details>

<details>
<summary><b>04 · SoundFunc</b> (<code>#soundfunc</code>) — Ecuaciones <code>piecewise</code> que suenan en tiempo real</summary>

- **Algoritmo**: parser matemático con AST recursivo propio (cero `eval` / `new Function`, presupuesto de `8,000` evaluaciones) que evalúa `sin`, `cos`, `tan`, `sec`, `csc`, `cot`, `asin`, `acos`, `atan(a[,b])`, `sinh`, `cosh`, `tanh`, `exp`, `ln`, `log`, `log2`, `log10`, `sqrt`, `cbrt`, `abs`, `sign`, `floor`, `ceil`, `round`, `mod`, `min`, `max` y expresiones `piecewise`.
- **Fuentes soportadas**:
  - **4 presets musicales**: `Dreamy Synth`, `Cosmic Clockwork`, `Midnight Piano`, `Neon 8-Bit`.
  - **5 presets de Fórmula Libre**: `Drop + Batería`, `tan(x³/20)`, `2sin·cos`, `Sub Láser`, `Escalera Fibonacci`.
  - **Audio / MIDI / Captura**: archivos MP3/WAV/M4A/MP4, archivos `.mid`, captura de pestaña (`hasta 24 s`) y **YouTube local** (`6–30 s` de clip vía `iniciar.py` o Vite).
- **Controles clave**: `Piano Roll` interactivo dinámico (`MIDI 24–108`), detector de BPM con ajuste fino y botones `½× / 2×`, mezcla `Synth / Comparar / Original`, beats `Sin beat / Groove / Drop 7/7`, temas `Papel`, `Oscuro`, `Crema`, `Auto`, cámara `Centrado` / `Seguimiento`, y exportación extra a **WAV `48 kHz`**.
- **Consejo**: carga cualquier preset y pulsa *Abrir ecuaciones en Fórmula Libre* para editar directamente el código matemático.

</details>

<details>
<summary><b>05 · MacroMural 3D</b> (<code>#mural</code>) — Proyección anamórfica sobre colonia en ladera</summary>

- **Algoritmo**: proyección anamórfica sobre terreno 3D con hasta ~16,000 viviendas instanciadas (azoteas, lámina, tabique y tinacos), vegetación, borde orgánico casa por casa y cielo dinámico con nubes.
- **Controles clave**:
  - Escenarios: `Cerro CDMX (día)`, `Atardecer dorado`, `Noche urbana`, `Cerro costero`.
  - Cobertura: `Todo el cerro (adaptable)` o `Colonia central (con halo)`.
  - Modos de cámara: `Órbita + Pintado (viral)`, `Ángulo secreto (órbita)`, `Pintado en vivo (ola)`.
  - Densidad: `Media (~8,000 casas)`, `Densa (~12,000 casas)`, `Ultra (~16,000 casas)`.
  - Audio ambiental: `Rodillo suave`, `Aerosol urbano`, `Brisa de cerro`.
- **Consejo**: en equipos con GPU integrada, `Media (~8,000)` o `Densa (~12,000)` exportan en MP4 mucho más rápido manteniendo excelente lectura.

</details>

<details>
<summary><b>06 · StringArt</b> (<code>#stringart</code>) — Hilorama voraz con bastidor adaptado</summary>

- **Algoritmo**: optimización voraz de cuerda continua entre clavos con caché incremental en canvas offscreen (`O(delta cuerdas)` por frame durante reproducción en vivo) y 3 técnicas: Petros Vrellis monocromo, **Color adaptativo (Roy Hachnochi)** y **Multicolor CMYK**, con optimizador `Promedio` o **Suma total (fjzll clamp `0–255`)**.
- **Controles y rangos exactos**:
  - `frame`: `rect_auto` (Rectangular adaptado), `circle` (Circular), `square` (Cuadrado).
  - `nailCount`: `100–280` (paso `10`, defecto `220`).
  - `lineCount`: `600–4,200` (paso `100`, defecto `2,600`).
  - `contrast`: `0.80×–1.80×` · `threadOpacity`: `14%–42%`.
- **Consejo**: para retratos de alto contraste prueba `white_on_black` con `240` clavos y `3,200` cuerdas.

</details>

<details>
<summary><b>07 · DiceMosaic 3D</b> (<code>#dicemosaic</code>) — Dados SDF sin sangrado (hasta 18,000)</summary>

- **Algoritmo**: `InstancedMesh` 3D con shader SDF de puntos (`pip` con radios calibrados `[0.086, 0.110, 0.120, 0.130, 0.140, 0.150]`) y máscara de enfoque `3×3`, generando hasta **`18,000` dados** mapeados a luminancia lineal física (`sRGB` ↔ lineal).
- **Controles y rangos exactos**:
  - `theme`: `dual_bw` (Bicolor Blanco + Negro, **12 tonos reales**), `obsidian_white`, `ivory_black`, `casino_red`, `brass_gold`.
  - `ditherMethod`: `Floyd-Steinberg`, `Atkinson`, `Ordered (Bayer 4×4)`, `Color más cercano`, `Gradiente tonal`.
  - `cols`: `24–140` (paso `2`, defecto `96`) · `pattern`: `wave`, `spiral`, `rows`.
  - `contrast`: `0.75×–1.80×` · `camZoom`: `0.80×–1.50×`.
- **Consejo**: `dual_bw` con `Floyd-Steinberg` o `Atkinson` ofrece la mayor fidelidad tonal en rostros y mascotas.

</details>

<details>
<summary><b>08 · RubikMosaic 3D</b> (<code>#rubikmosaic</code>) — Cubos 3×3 reales (1:1:1) con k-means++</summary>

- **Algoritmo**: geometría real `1:1:1` de cubos Rubik con stickers en las 6 caras, iluminación `PMREM` (`RoomEnvironment`), clearcoat físico y extracción determinista **k-means++** de 6 colores óptimos (anclando sombras extremas y puntos más distantes en RGB perceptual).
- **Controles y rangos exactos**:
  - `palette`: `adaptive_6` (6 tonos k-means), `wca_no_green`, `wca_classic`, `high_contrast`, `pastel_pop`.
  - `ditherMethod`: los 5 algoritmos compartidos + `ditherGrain`: `10%–100%`.
  - `cubesX`: `8–24` (defecto `18`, equivalente a `18×18 = 324` cubos / `2,916` stickers frontales en `1:1`).
  - `order`: `cubes`, `center_out`, `diagonal`, `random`.
  - `activeDuration`: `12–40 s` (defecto `20 s`) · `saturation`: `0.70×–1.70×` · `camZoom`: `0.80×–1.40×`.
- **Consejo**: `wca_no_green` evita tonos verdosos raros en retratos humanos cuando quieres conservar estética oficial WCA.

</details>

<details>
<summary><b>09 · DominoMosaic 3D</b> (<code>#dominomosaic</code>) — Cadena piramidal realista estilo Hevesh5</summary>

- **Algoritmo**: física coreografiada en 3 actos sobre piso procedural (`madera de gimnasio`, `concreto galería`, `pizarra oscura`) con `PCFSoftShadowMap` `2048×2048`, reflejos `PMREM` y cámara dinámica: fila curva inicial → divisor piramidal de 8 niveles → cascada de **`11,000–23,000` fichas**.
- **Controles y rangos exactos**:
  - `floor`: `wood_gym`, `concrete_studio`, `slate_dark`.
  - `colorMode`: `full_color`, `two_tone`, `neon_indigo`.
  - `cols`: `48–160` (paso `4`, defecto `120`) · `wave`: `fan_cascade`, `radial`, `diagonal`.
  - `activeDuration`: `14–55 s` (defecto `34 s`) · `camZoom`: `0.80×–1.40×`.
- **Consejo**: para logos planos con texto nítido, `two_tone` sobre `wood_gym` a `120–140` columnas se ve muy cinematográfico.

</details>

<details>
<summary><b>10 · MatrixASCII</b> (<code>#ascii</code>) — 105 efectos reales + Post-FX CRT apilable</summary>

- **Galería real de 105 efectos** (panel derecho dedicado de `264 px` con búsqueda y filtro por categoría):

  | Categoría | Efectos | Ejemplos |
  | :--- | :---: | :--- |
  | `Impresión & Papel` | `18` | Dither (Bayer/FS/Atkinson), Stippling, Risograph, Comic, Sketch, Engraving, Warhol, Blueprint, Halftone |
  | `Cristal & Óptica` | `15` | Diamond Glass, Hexagon Glass, fluted glass y lentes |
  | `Geométrico` | `13` | Voronoi, Low Poly y patrones vectoriales |
  | `Luz & Color` | `11` | Paletas CRT, duotonos, mapas de luminancia |
  | `Material & Textura` | `11` | Tejidos, relieves, superficies impresas |
  | `Glitch & Señal` | `10` | Glitch Tear recortado, interferencia, barrido de señal |
  | `ASCII & Texto` | `9` | Characters, ASCII Studio, Keycap ASCII, Block, Dots, Mixed, Braille `2×4`, Matrix Katakana, Binary |
  | `Distorsión` | `8` | Ondas, curvaturas y desplazamientos |
  | `Pixel & Bloques` | `6` | Pixel Art, Mosaic, LEGO studs 3D, Voxel isométrico, Hex Mosaic, LED Matrix |
  | `Desenfoque & Enfoque` | `4` | Suavizado óptico y realce de bordes |
  | **Total** | **`105`** | **Cero demos falsas** |

- **Controles y Post-FX apilable**: `colorMode` (`matrix_green`, `true_color`, `amber_crt`, `cyber_cyan`, `synthwave`, `monochrome`), `revealMode` (`rain_lock`, `scanline`, `decrypt`, `pixel_wave`, `radial_iris`), `cols` (`32–128`), `strength` (`0.30×–1.60×`), `contrast` (`0.60×–2.00×`), `saturation` (`0.00×–2.00×`), `brightness` (`-35%` a `+35%`), `fxScanlines`, `fxRgbSplit` (`0–18 px` real R/B), `fxBloom`, `fxGrain`, `fxGlitch`, `fxVignette`, `fxCurvature` (marco CRT curvo) e `invert`.

</details>

<details>
<summary><b>11 · FluidReveal</b> (<code>#fluid</code>) — Navier-Stokes a pantalla completa (estilo PavelDoGreat)</summary>

- **Algoritmo**: solver Euleriano Navier-Stokes en WebGL2 (vorticidad, divergencia, presión Jacobi, gradiente, advección, `BLOOM_LEVELS = 3`, shading líquido y sunrays volumétricos) con verificación explícita de `EXT_color_buffer_float`, rebobinado determinista y render full-bleed sin recuadro cerrado.
- **Controles y rangos exactos**:
  - `mode`: `pavel_chaos` (caos HSV → foto), `unswirl_full` (foto como líquido), `ebru_full` (mármol Ebru).
  - `colorTheme`: `pavel_hsv`, `photo_vivid`, `neon_cyber`.
  - `activeDuration`: `12–60 s` (defecto `28 s`).
  - `swirlStrength`: `0.60×–2.00×` · `vorticity`: `14–60` (defecto `40`).
  - Toggles: `shading` (líquido 3D), `bloom` (piramidal), `sunrays` (volumétricos).
- **Consejo**: si un navegador móvil antiguo no soporta render targets float, el motor maneja el estado de forma segura sin colgar la pestaña.

</details>

---

## Capacidades transversales

- **Inspector unificado (`348 px`)**: los 11 estudios comparten la misma estructura lateral con riel de 4 pestañas (`Fuente | Motor | Escena | Export`). Las pestañas inactivas se ocultan por CSS (`studio-tab-hidden`) en lugar de desmontarse, preservando URLs, campos y estado.
- **Hash routing + sesiones vivas**: URLs directas (`#fourier`, `#pixelcut`, `#mural`, `#soundfunc`, `#ascii`, etc.) con historial real (`pushState`, `hashchange`, `popstate`) para usar **Atrás / Adelante** sin recargar.
- **Handoff `Enviar imagen`**: pasa la imagen activa de cualquier laboratorio visual a cualquiera de los otros 9 sin volver a subirla.
- **Protección de trabajo (`ConfirmReplaceModal`)**: al reemplazar o quitar una simulación no exportada pregunta si deseas guardar PNG, exportar video, descartar o cancelar (`Esc`).
- **Carga universal**: arrastrar y soltar en cualquier vista, `Cmd / Ctrl + V` global desde portapapeles y carga por URL con desempaquetado seguro de enlaces de buscadores.
- **Visor profesional**: zoom con rueda anclado al cursor (respeta el scroll interno del Piano Roll y el scroll móvil), HUD `− / % / + / Centrar`, pan, cuentagotas de fondo, comparativa lado a lado y pantalla completa con barra de transporte accesible.
- **Tema y tipografía offline**: selector `Auto / Claro / Oscuro` aplicado antes del primer pintado; fuentes **Inter** (`400–900` Latin + Greek `400/900` para `π`) y **JetBrains Mono** (`400/600/700` Latin) embebidas solo en `woff2` (recorte de `~1.9 MB` en el bundle).

---

## Cómo ejecutar

### Opción 1 — Abrir [`index.html`](./index.html) directamente (portable)
Abre [`index.html`](./index.html) en un navegador moderno o publícalo tal cual en GitHub Pages. No requiere backend ni `npm install` para los 10 estudios de imagen ni para presets, archivos locales, MIDI y fórmulas en **SoundFunc**.

> **macOS**: [`Abrir_PrismStudio.command`](./Abrir_PrismStudio.command) ejecuta `open "./index.html"` por `file://` (en `file://` no corre el puente de YouTube y algunos navegadores restringen `navigator.clipboard.read()`).

### Opción 2 — Lanzador local endurecido con soporte YouTube ([`iniciar.py`](./iniciar.py))
Requiere Python 3 y (solo para extraer audio de YouTube) [`yt-dlp`](https://github.com/yt-dlp/yt-dlp) y [`ffmpeg`](https://ffmpeg.org/) en `$PATH` o en rutas estándar (`/opt/homebrew/bin`, `/usr/local/bin`, `~/.local/bin`):

```bash
python3 iniciar.py
```

Levanta el servidor en `http://127.0.0.1:4198/` (o el siguiente puerto libre), sirve únicamente `/` e `/index.html` y abre el navegador.

### Opción 3 — Desarrollo y compilación con Vite
```bash
cd frontend
npm install
npm run dev         # Servidor Vite en http://localhost:5198/ con middleware /api/yt-*
npm run typecheck   # tsc --noEmit (strict: true)
npm run build       # tsc --noEmit && vite build → ../index.html (archivo único)
```

---

## Referencia de la API local de YouTube

Tanto [`iniciar.py`](./iniciar.py) como el middleware de desarrollo en [`frontend/vite.config.ts`](./frontend/vite.config.ts) exponen los mismos tres endpoints locales (solo `127.0.0.1` / `localhost`, jamás expuestos en GitHub Pages):

| Método y ruta | Cuerpo JSON | Respuesta `200 OK` | Códigos de error posibles (`iniciar.py`) |
| :--- | :--- | :--- | :--- |
| `GET /api/yt-status` | *(sin cuerpo)* | `{"ok": true, "ytDlp": true, "ffmpeg": true}` | `403` Host/Origin inválido |
| `POST /api/yt-info` | `{"url": "https://youtu.be/..."}` | `{"ok": true, "title": "...", "duration": 213.0, "uploader": "..."}` | `400` URL/JSON inválido · `403` Origen · `415` Content-Type · `422` Fallo `yt-dlp` · `429` Concurrencia (`>2`) · `500` · `503` Sin `yt-dlp` · `504` Timeout (`30 s`) |
| `POST /api/yt-audio` | `{"url": "https://youtu.be/...", "startSec": 0, "durationSec": 16}` | Binario **`audio/wav`** estéreo `44,100 Hz` `pcm_s16le` (streaming directo) | `400` Parámetros/URL (`startSec ∈ [0, 36000]`, `durationSec ∈ [4, 35]`) · `403` · `415` · `422` · `429` · `500` · `503` · `504` Timeout (`75 s` descarga / `35 s` `ffmpeg`) |

Verificación rápida en terminal (con `python3 iniciar.py` corriendo en puerto `4198`):

```bash
curl -sS http://127.0.0.1:4198/api/yt-status
```

---

## Exportación y compatibilidad

### Formatos y pipelines ([`videoExportCore.ts`](./frontend/src/shared/videoExportCore.ts))

| Formato | Resolución | Pipeline principal | Fallback / detalles |
| :--- | :--- | :--- | :--- |
| `9:16` / `1:1` / `16:9` **MP4** | `1080×1920` / `1080×1080` / `1920×1080` | **WebCodecs** (`VideoEncoder` H.264 + `AudioEncoder` AAC) | Backpressure de colas + aislamiento de fallos de audio; en Safari/iOS WebKit usa `MediaRecorder` MP4 si está soportado |
| `9:16` / `1:1` / `16:9` **MOV** | Mismas resoluciones | **WebCodecs** contenedor QuickTime (`ftyp qt`) | Cancelación limpia desde barra de transporte o pestaña `Export` |
| **WebM** | Mismas resoluciones | `MediaRecorder` + `captureStream(0)` + `requestFrame()` manual | Frame 0 dibujado antes de iniciar audio para evitar desfase; `ObjectURL` revocado a los `30 s` |
| **WAV** *(SoundFunc)* | Estéreo **`48 kHz`** | `OfflineAudioContext` + `wavEncoder.ts` | Loop musical exacto sin pérdida |
| **PNG** | Resolución activa del lienzo | Captura directa del frame visible o resultado final | Instantáneo desde barra inferior |

### Matriz de compatibilidad

| Entorno | 10 estudios imagen | SoundFunc (Presets/MIDI/Fórmula/Archivo) | YouTube (`/api/yt-*`) | Export MP4/MOV |
| :--- | :---: | :---: | :---: | :---: |
| Chrome / Edge / Brave (escritorio) | Completo | Completo (+ captura de pestaña) | Solo vía `iniciar.py` / Vite | WebCodecs nativo |
| Firefox (escritorio) | Completo | Completo | Solo vía `iniciar.py` / Vite | WebM / fallback según versión |
| Safari (macOS / iOS moderno) | Completo | Completo | Solo vía `iniciar.py` (macOS) | `MediaRecorder` MP4 / WebM |
| GitHub Pages / hosting estático | Completo | Sin YouTube (cero peticiones a `/api/yt-status`) | No aplica | Según navegador |
| `file://` ([`Abrir_PrismStudio.command`](./Abrir_PrismStudio.command)) | Completo | Sin YouTube (`clipboard.read()` puede restringirse) | No aplica | Según navegador |

---

## Cómo añadir un 12º laboratorio

La arquitectura desacopla la shell UI ([`LabWorkspace.tsx`](./frontend/src/shared/lab/LabWorkspace.tsx)) de cada motor mediante el contrato [`LabDefinition`](./frontend/src/shared/lab/types.ts). Para integrar un nuevo estudio **sin duplicar UI ni transporte**:

1. **Crea el módulo del motor** en `frontend/src/studies/milab/miLab.ts` implementando `LabDefinition` y `LabRendererHandle`:
   ```ts
   import type { LabDefinition } from '../../shared/lab/types';

   export const MI_LAB: LabDefinition = {
     id: 'milab',
     studyId: 'milab', // tras añadir 'milab' al tipo union StudyId en brand.ts y types.ts
     displayName: 'MiLab 2D',
     shortName: 'MiLab',
     badge: 'Nuevo Motor',
     accent: '#f43f5e',
     emptyTitle: 'Espacio de trabajo MiLab',
     emptyDescription: 'Arrastra una imagen o pega con Cmd/Ctrl+V.',
     generateLabel: 'Generar animación',
     compareRightTitle: 'RESULTADO',
     exportPrefix: 'milab',
     subjectNoun: 'animación',
     defaultTopText: '¿QUÉ ES ESTO?',
     defaultWatermark: '@prism.studio',
     defaultBgMode: 'keep',
     defaultBgFillColor: '#0c0e14',
     defaultFitMode: 'cover',
     defaultAspect: '9:16',
     defaultSlabAspect: 'auto',
     defaultHoldSec: 3.5,
     defaultSoundVol: 70,
     presets: [],
     rebuildKeys: ['intensidad'],
     defaultParams: { intensidad: 1.0 },
     controls: [
       { kind: 'slider', key: 'intensidad', label: 'Intensidad', min: 0.2, max: 2.0, step: 0.1 },
     ],
     createRenderer: () => ({
       getBaseDurationSec: (_params, holdSec) => 10 + holdSec,
       getSummaryMeta: (p) => `Intensidad ${Number(p.intensidad).toFixed(1)}×`,
       getPhaseLabel: (prog, isReveal) => (isReveal ? 'Listo' : `Procesando ${Math.round(prog * 100)}%`),
       prepare: (_ctx, _params) => {},
       renderFrame: ({ canvas }) => {
         const ctx = canvas.getContext('2d');
         if (ctx) { ctx.fillStyle = '#0c0e14'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
         return { eyebrowText: 'MILAB', headlineText: 'LISTO' };
       },
       dispose: () => {},
     }),
   };
   ```
2. **Regístralo en el catálogo central** ([`frontend/src/config/brand.ts`](./frontend/src/config/brand.ts)): agrega el ID al tipo `StudyId` y su entrada en `STUDY_CATALOG` (esto habilita automáticamente Launch Dock, tarjeta del Hub, `SuiteNavbar`, ruta `#milab` y el menú **Enviar imagen**).
3. **Conéctalo en [`frontend/src/studies/extraLabs.ts`](./frontend/src/studies/extraLabs.ts)**: añádelo a `EXTRA_LAB_DEFS` (y asigna su icono vectorial / vista previa en `brandIcons.tsx` y `StudyCardPreview.tsx` si deseas un render personalizado).
4. **Verifica tipos y compila**: `cd frontend && npm run build`. Obtendrás el nuevo [`index.html`](./index.html) autocontenido listo para publicar.

---

## Arquitectura

```mermaid
flowchart TD
    Hub["HubLanding + Launch Dock (11 iconos)"] --> App["App.tsx (Hash Routing · Sesiones · Handoff)"]
    Nav["SuiteNavbar (Picker · Enviar imagen · Tema)"] --> App
    App --> Shell["StudioInspectorShell (348 px, pestañas persistentes)"]
    App --> Base["5 Motores Base (Fourier · PixelCut · PaintStroke · MacroMural · SoundFunc)"]
    App --> Lab["LabWorkspace + GenerativeLabEngine"]
    Lab --> Extra["6 Motores Procedurales (StringArt · Dice · Rubik · Domino · MatrixASCII · Fluid)"]
    Base --> Shared["videoExportCore · imageFraming · dropHelper · threeDispose · ConfirmReplaceModal"]
    Extra --> Shared
    Base -->|"Solo localhost"| YT["iniciar.py / Vite Middleware (/api/yt-*)"]
```

### Estructura del repositorio

```text
prism-studio/
├── index.html                  # Build portable único (~2.1 MB / ~733 kB gzip) generado por npm run build
├── iniciar.py                  # Servidor local endurecido + puente opcional yt-dlp/ffmpeg
├── Abrir_PrismStudio.command   # Acceso directo macOS a ./index.html
├── README.md
├── docs/
│   └── screenshots/            # 15 capturas reales (dark/light hero, grid, móvil y los 11 estudios)
└── frontend/
    ├── app.html                # HTML fuente, pre-paint de tema y favicon SVG dinámico
    ├── package.json            # React 19, TypeScript 5.8, Three.js 0.174, Vite 6.3, @fontsource
    ├── tsconfig.json
    ├── vite.config.ts          # vite-plugin-singlefile + middleware local /api/yt-*
    └── src/
        ├── App.tsx             # Orquestador de rutas #hash, sesiones vivas y envío entre estudios
        ├── main.tsx
        ├── config/brand.ts     # Identidad global (STUDIO_BRAND) y catálogo (STUDY_CATALOG)
        ├── components/         # HubLanding, SuiteNavbar, StudyCardPreview, PrismAmbientCanvas
        ├── shared/             # Inspector, ConfirmReplaceModal, gestos, exportCore, dropHelper, threeDispose
        │   └── lab/            # LabWorkspace, GenerativeLabEngine, dither, audioUtils, sharedPresets, types
        ├── styles/             # fonts.css (woff2-only), suite.css, studio-common.css, studio3d.css
        └── studies/            # 11 módulos independientes (ascii, dicemosaic, dominomosaic, fluid, fourier,
                                # mural, paintstroke, pixelcut, rubikmosaic, soundfunc, stringart)
```

---

## Privacidad y seguridad auditada

Las siguientes defensas fueron verificadas mediante pruebas automatizadas y revisión estática del código:

1. **Allowlist estática estricta** en [`iniciar.py`](./iniciar.py): solo sirve `/` e `/index.html`; `/.git/config`, `/iniciar.py` y dotfiles devuelven `404`.
2. **Protección contra DNS-rebinding y CSRF simple**: validación de `Host` (`127.0.0.1` / `localhost`), `Origin`, `Sec-Fetch-Site` y `Content-Type: application/json` en `POST` (`403` / `415`).
3. **Validación estricta de URLs de YouTube**: exige `https://`, rechaza credenciales, puertos personalizados y rutas `/redirect`, permitiendo solo `youtube.com`, `youtu.be`, `music.youtube.com` y `youtube-nocookie.com`.
4. **Aislamiento de subprocesos**: `yt-dlp` y `ffmpeg` se invocan sin `shell=True`, con `--ignore-config`, `--no-exec`, `--allowed-extractors youtube`, `--max-filesize 60M`, `--socket-timeout 15`, semáforo de concurrencia (`2`) y mensajes de error sanitizados sin filtrar trazas.
5. **Cabeceras de seguridad** en respuestas locales: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` y `Referrer-Policy: no-referrer`.
6. **Endurecimiento de entradas en cliente**: [`dropHelper.ts`](./frontend/src/shared/dropHelper.ts) limita el decodificado a `MAX_SOURCE_DIM = 4096` px y bloquea esquemas peligrosos (`javascript:`, `file:`) en URLs; el parser de **SoundFunc** usa AST recursivo (sin `eval` / `new Function`) con tope de `8,000` evaluaciones.
7. **Superficie XSS mínima y cero fugas**: sin `dangerouslySetInnerHTML`, sin `innerHTML`, sin `postMessage` en `frontend/src/`, sin proxy `wsrv.nl` y sin peticiones a `/api/yt-status` cuando se sirve desde hosting estático.

---

## Preguntas frecuentes

<details>
<summary><b>¿Por qué una imagen pegada por URL falla al cargarse?</b></summary>

Los navegadores impiden leer píxeles de servidores remotos que no envían cabeceras CORS (`Access-Control-Allow-Origin`). Prism Studio **no** enruta tus imágenes por proxies de terceros; si una URL bloquea CORS, copia la imagen directamente (`Copiar imagen`) y pégala con `Cmd / Ctrl + V` o descárgala y arrástrala al lienzo.

</details>

<details>
<summary><b>¿Puedo usar extracción de YouTube desde GitHub Pages?</b></summary>

No. GitHub Pages solo sirve archivos estáticos y SoundFunc omite automáticamente el sondeo a `/api/yt-status` fuera de `localhost`. Para usar YouTube ejecuta `python3 iniciar.py` o `cd frontend && npm run dev` en tu equipo con `yt-dlp` y `ffmpeg` instalados.

</details>

<details>
<summary><b>¿Qué pasa si abro el archivo con <code>Abrir_PrismStudio.command</code>?</b></summary>

Se abre `index.html` por protocolo `file://`, ideal para usar rápidamente los 10 motores de imagen y presets/MIDI/fórmulas de SoundFunc. En `file://`, algunos navegadores restringen `navigator.clipboard.read()` y no existe el puente local de YouTube; usa `Cmd / Ctrl + V` o `iniciar.py` si necesitas ambos.

</details>

<details>
<summary><b>¿Cómo mejorar el rendimiento en <code>DiceMosaic</code>, <code>DominoMosaic</code> o <code>MacroMural</code>?</b></summary>

Baja temporalmente el deslizador de densidad (`cols` en dados/dominós o `Media ~8,000` en MacroMural) mientras ajustas encuadre y cámara; antes de exportar MP4/MOV súbelo al valor deseado. Los 7 motores WebGL liberan contexto y texturas al salir de cada estudio para evitar saturar el límite de contextos GPU del navegador.

</details>

<details>
<summary><b>¿Cómo renombro o personalizo toda la marca de la suite?</b></summary>

Edita `STUDIO_BRAND` (`name`, `subtitle`, `defaultWatermark`) y `STUDY_CATALOG` en [`frontend/src/config/brand.ts`](./frontend/src/config/brand.ts), y recompila con `cd frontend && npm run build`.

</details>

<details>
<summary><b>¿Qué licencia tiene este repositorio?</b></summary>

Actualmente el repositorio **no incluye un archivo `LICENSE`** en la raíz, por lo que no se declara una licencia open-source explícita (todos los derechos reservados por defecto según las normas estándar de GitHub hasta que el autor publique una).

</details>

---

## Atajos y evolución reciente

**Atajos principales**:
- `Cmd / Ctrl + V` — Pegar imagen o enlace desde cualquier pantalla (Hub o estudio visual).
- `Esc` — Cerrar menús emergentes, salir de pantalla completa o cancelar `ConfirmReplaceModal`.
- `Rueda del mouse` sobre el lienzo — Zoom anclado al cursor (respeta el scroll interno del Piano Roll y el scroll móvil).
- `Doble clic` en un slider *(estudios procedurales)* — Restablecer el parámetro a su valor por defecto.
- `Atrás / Adelante` del navegador — Navegar por el historial real `#hash` entre estudios e Inicio.

**Hitos recientes del proyecto** (`67` commits):
- **`ba54eaa`** · Ola 1 de auditoría: estado/WebGL/DoS, endurecimiento de `iniciar.py` y middleware Vite `/api/yt-*`, eliminación de proxy `wsrv.nl`.
- **`cb13110` / `c3860ef`** · Ola 2: sincronía y backpressure en `videoExportCore` (`AudioEncoder`, fallback Safari MP4, `captureStream(0)`), shell persistente sin desmontar pestañas, `FluidReveal`, `MatrixASCII` y encuadre 3D dinámico.
- **`eca7516`** · Hash routing con historial real (`pushState` + `popstate`) y recorte de **`1.9 MB`** con fuentes `woff2` embebidas únicamente.
- **`d444b4c`** · Ola 3: contraste WCAG, `54` `aria-label`s, barra superior responsive (`821 px`+) y limpieza de CSS muerto.
- **`08a8e38` / `9110605` / `0550998`** · Rediseño editorial del Hub con Launch Dock de 11 iconos y unificación de los 11 estudios sobre `StudioInspectorShell`.
- **`45270b8` → `fa5e701`** · Incorporación de los 6 laboratorios procedurales (`StringArt`, `DiceMosaic 18k`, `RubikMosaic 1:1:1`, `DominoMosaic 23k`, `MatrixASCII 105`, `FluidReveal`).
- **`cd3fffc`** · Fundación de Prism Studio (`Fourier Studio`, `PixelCut 3D` y `PaintStroke 3D`).

---

## Stack técnico

- **Interfaz**: React `19` · TypeScript `5.8` (`strict: true`) · CSS modular sin frameworks externos
- **Gráficos & Física**: Three.js `0.174` (WebGL2, `InstancedMesh`, `PMREM`, `PCFSoftShadowMap`, SDF & Navier-Stokes shaders)
- **Audio & Video**: Web Audio API · `OfflineAudioContext` (`48 kHz` WAV) · WebCodecs (`VideoEncoder` / `AudioEncoder`) · `MediaRecorder`
- **Empaquetado**: Vite `6.3` · `vite-plugin-singlefile` `2.2` · `@fontsource/inter` & `@fontsource/jetbrains-mono` (`woff2`)
- **Puente opcional**: Python `3` stdlib (`http.server` + `subprocess`) · `yt-dlp` · `ffmpeg`
