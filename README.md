<div align="center">

# Prism Studio

**Suite creativa 100% local de 11 motores generativos para convertir imágenes, audio, MIDI y fórmulas matemáticas en simulaciones 2D/3D, mosaicos físicos, efectos CRT y video 1080p.**

<p>
  <img src="https://img.shields.io/badge/React-19-20232a?style=flat-square&logo=react&logoColor=61dafb" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5.8-3178c6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 5.8" />
  <img src="https://img.shields.io/badge/Three.js-0.174-000000?style=flat-square&logo=threedotjs&logoColor=white" alt="Three.js 0.174" />
  <img src="https://img.shields.io/badge/Vite-6.3-646cff?style=flat-square&logo=vite&logoColor=white" alt="Vite 6.3" />
  <img src="https://img.shields.io/badge/Motores-11-f97316?style=flat-square" alt="11 motores" />
  <img src="https://img.shields.io/badge/Efectos%20ASCII-105-22c55e?style=flat-square" alt="105 efectos ASCII" />
  <img src="https://img.shields.io/badge/Build%20gzip-~733%20kB-06b6d4?style=flat-square" alt="Build ~733 kB gzip" />
  <img src="https://img.shields.io/badge/Privacidad-100%25%20Local-10b981?style=flat-square" alt="100% Local" />
  <img src="https://img.shields.io/badge/Export-WebCodecs%20MP4%2FMOV-ec4899?style=flat-square" alt="WebCodecs MP4 y MOV" />
  <img src="https://img.shields.io/badge/Fuentes-woff2%20Offline-6366f1?style=flat-square" alt="Fuentes woff2 offline" />
</p>

<p>
  <a href="#arquitectura-visual-del-hub">Hub</a> ·
  <a href="#matemáticas-compartidas-de-la-suite">Matemáticas base</a> ·
  <a href="#documentación-por-laboratorio">Los 11 laboratorios</a> ·
  <a href="#cómo-ejecutar">Ejecutar</a> ·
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

<sub><em>Portada adaptable al tema de GitHub (oscuro / claro). Todas las capturas provienen del archivo compilado <code>index.html</code>.</em></sub>

</div>

---

## Índice de navegación rápida

- **Mosaicos 3D**: [02 · PixelCut 3D](#02--pixelcut-3d) · [07 · DiceMosaic 3D](#07--dicemosaic-3d) · [08 · RubikMosaic 3D](#08--rubikmosaic-3d) · [09 · DominoMosaic 3D](#09--dominomosaic-3d)
- **Arte & Simulación**: [03 · PaintStroke 3D](#03--paintstroke-3d) · [05 · MacroMural 3D](#05--macromural-3d) · [06 · StringArt](#06--stringart) · [11 · FluidReveal](#11--fluidreveal)
- **Matemática & Código**: [01 · Fourier Studio](#01--fourier-studio) · [04 · SoundFunc](#04--soundfunc) · [10 · MatrixASCII](#10--matrixascii)
- **Referencia de ingeniería**: [Matemáticas compartidas](#matemáticas-compartidas-de-la-suite) · [API local de YouTube](#referencia-de-la-api-local-de-youtube) · [Exportación y compatibilidad](#exportación-y-compatibilidad) · [Extensión (12º lab)](#cómo-añadir-un-12º-laboratorio) · [Seguridad auditada](#privacidad-y-seguridad-auditada)

---

## ¿Qué es Prism Studio?

Prism Studio compila **11 laboratorios independientes** dentro de un único archivo portable ([`index.html`](./index.html), `2.1 MB` sin comprimir / **`~733 kB` gzip**). Toda la matemática numérica, la física en GPU, el análisis de señal de audio, la síntesis sonora y la codificación de video se ejecutan localmente en el navegador: cero cuentas, cero servidores obligatorios, cero CDNs externos, cero proxies de imagen y tipografías **Inter** y **JetBrains Mono** embebidas solo en `woff2`.

| Dimensión | Prism Studio | Generadores web convencionales |
| :--- | :--- | :--- |
| **Procesamiento** | 100% cliente (RAM + GPU local); los archivos no salen del equipo | Subida a servidores externos y colas de espera |
| **Distribución** | Un solo [`index.html`](./index.html) (`~733 kB` gzip) o GitHub Pages | Backends dedicados, cookies y límites por usuario |
| **Ecosistema** | 11 motores bajo una shell unificada (`348 px`) y rutas `#hash` | Herramientas sueltas incompatibles entre sí |
| **Flujo de datos** | **Enviar imagen** transfiere el insumo entre los 10 labs visuales | Descargar y volver a subir manualmente |
| **Video y audio** | **WebCodecs** (H.264 + AAC MP4/MOV), `MediaRecorder`, `WAV 48 kHz`, `PNG` | WebM sin sincronía o exportación restringida |

---

## Arquitectura visual del Hub

El Hub reúne un **Launch Dock** de 11 iconos con acentos propios, una cuadrícula `3×4` con vistas previas animadas fieles a cada motor, filtro/búsqueda por categoría (`Todos`, `Mosaicos`, `Arte & Sim`, `Math & Code`) y la celda `Entrada rápida` (`Archivo`, `Pegar`, `URL`).

<table>
  <tr>
    <td width="72%" valign="top">
      <img src="./docs/screenshots/hub-grid-dark.jpg" alt="Cuadrícula del Hub mostrando vistas previas animadas de DiceMosaic, RubikMosaic, DominoMosaic, MatrixASCII, FluidReveal y Entrada Rápida" width="100%" />
      <p align="center"><sub><b>Escritorio</b> · Vistas previas generadas en vivo (<code>DiceMosaic 3D</code>, <code>RubikMosaic 3D</code>, <code>DominoMosaic 3D</code>, <code>MatrixASCII</code>, <code>FluidReveal</code>) y carga directa.</sub></p>
    </td>
    <td width="28%" valign="top">
      <img src="./docs/screenshots/hub-mobile.jpg" alt="Portada de Prism Studio adaptada a móvil 390×844 con Launch Dock en 4 columnas" width="100%" />
      <p align="center"><sub><b>Móvil (390×844)</b> · Dock en 4 columnas, scroll nativo y visor adaptable.</sub></p>
    </td>
  </tr>
</table>

---

## Matemáticas compartidas de la suite

Antes de entrar a cada laboratorio, estos son los bloques matemáticos transversales implementados en [`frontend/src/shared/lab/dither.ts`](./frontend/src/shared/lab/dither.ts) y en las utilidades de color y animación que reutilizan múltiples motores.

### Luminancia perceptual y transferencia de color

- **Rec. 601** (usada en `PaintStroke`, `StringArt`, `RubikMosaic` y `MatrixASCII`):

$$
L_{601} = 0.299\,R + 0.587\,G + 0.114\,B
$$

- **Rec. 709** (usada en `DiceMosaic` sobre espacio lineal):

$$
L_{709} = 0.2126\,R + 0.7152\,G + 0.0722\,B
$$

- **Codificación lineal → sRGB (IEC 61966-2-1)** (`linearToSrgb` en `DiceMosaic`):

$$
\operatorname{sRGB}(c) = \begin{cases}
12.92\,c, & c \le 0.0031308 \\
1.055\,c^{1/2.4} - 0.055, & c > 0.0031308
\end{cases}
$$

### Distancia cromática perceptual *redmean*

Para aproximar la sensibilidad humana a tonos de piel y sombras sin transformar todo a CIELAB por píxel, `pickClosestRgbIndex` minimiza:

$$
d^2(\mathbf{c}_1, \mathbf{c}_2) = \left(2 + \frac{\bar{r}}{256}\right)\Delta R^2 + 4\,\Delta G^2 + \left(2 + \frac{255 - \bar{r}}{256}\right)\Delta B^2, \qquad \bar{r} = \frac{R_1 + R_2}{2}
$$

### Cuantización y tramado (dithering)

Los laboratorios `DiceMosaic 3D`, `RubikMosaic 3D` y el efecto `Dither` de `MatrixASCII` comparten los 5 algoritmos:

1. **Color más cercano (`closest`)**: proyección directa sin propagación de error.
2. **Gradiente tonal (`gradient`)**: ordena la paleta por luminancia, normaliza entre los percentiles `p04` y `p96` de la imagen y particiona en $k$ bandas uniformes (útil para retratos).
3. **Tramado ordenado Bayer `4×4` (`ordered`)**: añade un sesgo periódico $b(x, y) = \big(M_{x\bmod 4,\, y\bmod 4} - 8.5\big)\cdot \rho$ con $\rho \in [1.4, 5.6]$ usando:

$$
M_{4\times 4} = \begin{bmatrix}
1 & 9 & 3 & 11 \\
13 & 5 & 15 & 7 \\
4 & 12 & 2 & 10 \\
16 & 8 & 14 & 6
\end{bmatrix}
$$

4. **Difusión de error Floyd-Steinberg (`error_diffusion`)**: propaga el residuo $\mathbf{e} = \mathbf{c} - \mathbf{p}_{\text{best}}$ con pesos relativos $(7, 3, 5, 1)$ hacia $(x+1,y)$, $(x-1,y+1)$, $(x,y+1)$ y $(x+1,y+1)$ (factor escalado por `grainStrength`).
5. **Difusión de error Atkinson (`atkinson`)**: distribuye el residuo en 6 vecinos con peso uniforme `ratio` $\in [0.08, 0.155]$ hacia $(x+1,y)$, $(x+2,y)$, $(x-1,y+1)$, $(x,y+1)$, $(x+1,y+1)$ y $(x,y+2)$, preservando blancos y sombras más limpias.

### Curva de interpolación suave (`smoothstep`)

Utilizada en trayectorias de cámara, cuchillo de `PixelCut` y máscaras de shaders:

$$
s(t) = t^2(3 - 2t), \qquad t = \operatorname{clamp}\left(x,\, 0,\, 1\right)
$$

---

## Documentación por laboratorio

Cada estudio se documenta de forma abierta e independiente con sus etiquetas de tecnología/algoritmo, captura real, funcionamiento interno, **matemática exacta del código fuente** y parámetros reales.

---

### 01 · Fourier Studio

<p>
  <img src="https://img.shields.io/badge/Ruta-%23fourier-4db2ff?style=flat-square" alt="Ruta #fourier" />
  <img src="https://img.shields.io/badge/Categor%C3%ADa-Math%20%26%20Code-334155?style=flat-square" alt="Math & Code" />
  <img src="https://img.shields.io/badge/Entrada-Imagen-1e293b?style=flat-square" alt="Entrada Imagen" />
  <img src="https://img.shields.io/badge/Motor-Canvas%202D-0f172a?style=flat-square" alt="Canvas 2D" />
  <img src="https://img.shields.io/badge/Algoritmo-FFT%20Radix--2%20%2B%20TSP-4db2ff?style=flat-square" alt="FFT Radix-2 + TSP" />
  <img src="https://img.shields.io/badge/Audio-Web%20Audio%20Sint%C3%A9tico-10b981?style=flat-square" alt="Web Audio" />
</p>

<img src="./docs/screenshots/lab-fourier.jpg" alt="Fourier Studio trazando el símbolo pi con 6,717 epiciclos en iteración 5 de 5 y fórmula compleja" width="100%" />

**Qué hace y cómo funciona por dentro**
Convierte una imagen o silueta en curvas vectoriales cerradas, une segmentos mediante una heurística voraz tipo *Traveling Salesperson Problem* (**TSP**) con prueba de inversión de dirección, aplica una **Transformada Rápida de Fourier 2D compleja** (`fftRadix2`) sobre potencias de 2 y reproduce la reconstrucción como una cadena de círculos giratorios (epiciclos) ordenados por amplitud descendente. También incluye el modo **Ondas de señal 1D** y el ejemplo integrado **Simulación π**.

**Fundamento matemático** ([`fourierMath.ts`](./frontend/src/studies/fourier/engine/fourierMath.ts))
Las $N$ muestras del contorno se codifican en el plano complejo $z_n = x_n + i y_n$. La FFT radix-2 calcula los coeficientes de frecuencia discreta $k \in [-N/2,\, N/2]$:

$$
c_k = \frac{1}{N}\sum_{n=0}^{N-1} z_n\, e^{-i\,\frac{2\pi k n}{N}}, \qquad |c_k| = \sqrt{\Re(c_k)^2 + \Im(c_k)^2}, \qquad \phi_k = \operatorname{atan2}\!\big(\Im(c_k),\, \Re(c_k)\big)
$$

Tras separar el término DC ($c_0$) y ordenar los armónicos AC por $|c_k|$ descendente, se conserva la fracción $K$ marcada por `harmonicsPct`. La **fidelidad energética** mostrada en pantalla corresponde al cociente de energía de Parseval AC retenida:

$$
E_{\text{retenida}}(\%) = \frac{\sum_{k \in K} |c_k|^2}{\sum_{k \neq 0} |c_k|^2} \times 100, \qquad z(t) = c_0 + \sum_{k \in K} c_k\, e^{i k t}
$$

En la unión de contornos **TSP**, se decide si invertir un segmento comparando el costo euclidiano `costKeep` frente a `costFlip` con histéresis de `0.25 px` (`costFlip + 0.25 < costKeep`) para evitar giros inestables.

**Parámetros y rangos reales**
- `traceMode`: trazo continuo único (`single`, hasta `8,192` pasos en modo denso) o multibrazo (`2–48` brazos).
- `edgeDetail`: `10%–100%` · `harmonicsPct`: `1%–100%` · `strokeWidth`: `6–60` (`8–45` en ondas).
- `progressive` (`2–5` etapas) o `simultaneous` (`100%`) · `fillAlpha`: `0%–100%` · `bgTol`: `5–90`.
- **Ondas de señal 1D**: `square`, `sawtooth`, `triangle`, `pulse`, `rectified`, `image_signal` · `waveMaxHarmonics`: `1–60` · `speed`: `2–30`.
- **Timbres**: `tiktok_crystal`, `soft_harmonic`, `digital_pulse`.

**Consejo técnico**: en retratos o fotos con ruido de fondo, reduce `edgeDetail` a `50–65%` y usa `remove_holes` en logotipos con huecos cerrados para no gastar armónicos en trazos irrelevantes.

---

### 02 · PixelCut 3D

<p>
  <img src="https://img.shields.io/badge/Ruta-%23pixelcut-ff3b47?style=flat-square" alt="Ruta #pixelcut" />
  <img src="https://img.shields.io/badge/Categor%C3%ADa-Mosaicos%203D-334155?style=flat-square" alt="Mosaicos 3D" />
  <img src="https://img.shields.io/badge/Entrada-Imagen-1e293b?style=flat-square" alt="Entrada Imagen" />
  <img src="https://img.shields.io/badge/Motor-Three.js%20WebGL2-0f172a?style=flat-square" alt="Three.js WebGL2" />
  <img src="https://img.shields.io/badge/Algoritmo-Subdivisi%C3%B3n%202%E2%81%BF-ff3b47?style=flat-square" alt="Subdivisión 2^n" />
  <img src="https://img.shields.io/badge/M%C3%A1x-16%2C384%20px%20(254%20cortes)-b91c1c?style=flat-square" alt="16,384 px" />
  <img src="https://img.shields.io/badge/Audio-ASMR%20Sint%C3%A9tico-10b981?style=flat-square" alt="ASMR sintético" />
</p>

<img src="./docs/screenshots/lab-pixelcut.jpg" alt="PixelCut 3D completado con 254 cortes y 16,384 píxeles sobre mesa de jardín" width="100%" />

**Qué hace y cómo funciona por dentro**
Coloca la imagen en un bloque 3D sólido (con materiales físicos) y la subdivide ronda por ronda alternando cortes en los ejes $X$ y $Z$ mediante un cuchillo 3D animado. Cada ronda duplica el número de bloques visibles (`1 → 2 → 4 → 8 → … → 16,384`) mientras cada celda hereda el color promedio de su región, disparando síntesis de audio ASMR sincronizada exactamente al `34%` de cada corte.

**Fundamento matemático** ([`timelinePlanner.ts`](./frontend/src/studies/pixelcut/engine/timelinePlanner.ts))
Para alcanzar una cuadrícula ortogonal de $W \times H$ celdas (siendo $W = 2^a$ y $H = 2^b$), el número total de píxeles/bloques y de cortes físicos requeridos es exacto:

$$
P = W \cdot H = 2^{a+b}, \qquad C(W, H) = (W - 1) + (H - 1)
$$

Por ejemplo: `8×8 → 14 cortes`, `32×32 → 62 cortes`, `64×64 → 126 cortes`, `128×64 → 190 cortes`, `128×128 → 254 cortes` (`16,384 px`).

La pose del cuchillo entre los keyframes `start → chopBottom → sliceEnd → liftEnd` se interpola con *smoothstep* $s(t) = 3t^2 - 2t^3$ y rotación angular por el arco más corto en $[-\pi, \pi]$:

$$
\Delta\theta = \big((\theta_b - \theta_a + \pi) \bmod 2\pi\big) - \pi, \qquad \theta(t) = \theta_a + s(t)\,\Delta\theta
$$

**Parámetros y rangos reales**
- **Resoluciones**: `64 px (8×8 · 14)`, `128`, `256`, `512`, `1024`, `2048`, `4096`, `8192`, **`16384 px (128×128 · 254 cortes)`**.
- **Escenarios**: `garden_table` (Jardín Viral), `studio_clean`, `wood_studio`, `dark_marble`, `pastel_minimal`.
- **Materiales**: `clay_matte` (Arcilla Mate), `soap_glossy` (Jabón Glossy), `marble_stone` (Mármol), `cake_velvet` (Pastel).
- **Proporción del bloque**: `auto`, `1:1`, `3:4`, `4:5`, `4:3`, `16:9` · Encuadre: `contain`, `cover`, `stretch` · Relleno: `solid`, `gradient`, `blur`.

**Consejo técnico**: `4096 px` o `16384 px` mantienen una silueta clara incluso en rostros; en fondos planos activa el cuentagotas con `Quitar exterior` y color sólido contrastado.

---

### 03 · PaintStroke 3D

<p>
  <img src="https://img.shields.io/badge/Ruta-%23paintstroke-f97316?style=flat-square" alt="Ruta #paintstroke" />
  <img src="https://img.shields.io/badge/Categor%C3%ADa-Arte%20%26%20Sim-334155?style=flat-square" alt="Arte & Sim" />
  <img src="https://img.shields.io/badge/Entrada-Imagen-1e293b?style=flat-square" alt="Entrada Imagen" />
  <img src="https://img.shields.io/badge/Motor-Three.js%20%2B%20Canvas-0f172a?style=flat-square" alt="Three.js + Canvas" />
  <img src="https://img.shields.io/badge/Algoritmo-Tensor%20de%20Estructura%202D-f97316?style=flat-square" alt="Tensor de estructura" />
  <img src="https://img.shields.io/badge/Trazos-B%C3%A9zier%20Cuadr%C3%A1ticos-ea580c?style=flat-square" alt="Bézier cuadráticos" />
</p>

<img src="./docs/screenshots/lab-paintstroke.jpg" alt="PaintStroke 3D mostrando un tigre blanco pintado con 5,306 trazos sobre caballete" width="100%" />

**Qué hace y cómo funciona por dentro**
Construye una obra pictórica continua `0% → 100%` sobre un caballete 3D guiada por **error residual**: coloca primero pinceladas anchas de contexto y progresa hacia micro-pinceladas recortadas contra los bordes de la imagen para no emborronar ojos, contornos ni tipografía.

**Fundamento matemático** ([`painterEngine.ts`](./frontend/src/studies/paintstroke/engine/painterEngine.ts))
Sobre la luminancia suavizada con doble desenfoque gaussiano `3×3`, se aplica el operador de **Sobel** $(g_x, g_y)$ y se construye un **tensor de estructura 2D** suavizado para orientar cada pincelada tangencialmente a los bordes:

$$
\|\nabla L\| = \sqrt{g_x^2 + g_y^2}, \qquad d = \overline{g_y^2 - g_x^2}, \qquad c = \overline{-2 g_x g_y}
$$

Cuando la coherencia local $\sqrt{d^2 + c^2} > 0.0022$, el ángulo tangente de la curva cuadrática de Bézier se obtiene con:

$$
\theta(x, y) = \frac{1}{2}\operatorname{atan2}(c,\, d)
$$

Si la zona es plana (baja coherencia), el ángulo cae en un campo sinusoidal orgánico `0.42 + 0.55 sin(0.015x + 0.012y)`. Para el modo `Por tonos`, las pinceladas se agrupan en 5 cubetas de luminancia $L_{601} / 255$ con umbrales `0.22`, `0.44`, `0.66` y `0.84`.

**Parámetros y rangos reales**
- **Estilos**: `oil_impasto` (Óleo Impasto), `watercolor` (Acuarela Aguada), `acrylic_bold` (Acrílico Vivo), `charcoal_sketch` (Carboncillo / Sepia).
- **Orden de pintado**: `layers` (Por capas), `progressive` (Desde el centro), `sweep` (Barrido arriba → abajo), `palette` (Sombras → luces).
- **Detalle**: `fast`, `medium` *(recomendado)*, `high`, `ultra`.
- **Escenarios**: `art_studio`, `warm_atelier`, `clean_gallery`, `dark_studio`.
- **Audio de trazo**: `canvas_brush`, `watercolor_soft`, `impasto_palette`, `charcoal_dry`.

**Consejo técnico**: `medium` + `progressive` logra la mejor relación entre tiempo de cálculo y efecto sorpresa progresivo en retratos.

---

### 04 · SoundFunc

<p>
  <img src="https://img.shields.io/badge/Ruta-%23soundfunc-10b981?style=flat-square" alt="Ruta #soundfunc" />
  <img src="https://img.shields.io/badge/Categor%C3%ADa-Math%20%26%20Code-334155?style=flat-square" alt="Math & Code" />
  <img src="https://img.shields.io/badge/Entrada-Audio%20%7C%20MIDI%20%7C%20F%C3%B3rmula-1e293b?style=flat-square" alt="Audio MIDI Fórmula" />
  <img src="https://img.shields.io/badge/Algoritmo-YIN%20Pitch%20%2B%20AST-10b981?style=flat-square" alt="YIN + AST" />
  <img src="https://img.shields.io/badge/Rango-MIDI%2024%E2%80%93108-059669?style=flat-square" alt="MIDI 24-108" />
  <img src="https://img.shields.io/badge/Audio-WAV%2048%20kHz-047857?style=flat-square" alt="WAV 48 kHz" />
</p>

<img src="./docs/screenshots/lab-soundfunc.jpg" alt="SoundFunc mostrando la gráfica cartesiana y ecuaciones piecewise sincronizadas a 93.9 BPM" width="100%" />

**Qué hace y cómo funciona por dentro**
Extrae melodía y bajo desde archivos MP3/WAV/M4A/MP4, archivos `.mid`, captura de pestaña (hasta `24 s`) o clips de YouTube locales (`iniciar.py` / Vite), los cuantiza a una escala y los compila en ecuaciones **`piecewise`** estilo Desmos cuyas subexpresiones se iluminan en sincronía con cada nota reproducida. También permite editar en un **Piano Roll** dinámico (`MIDI 24–108`) o escribir ecuaciones arbitrarias en **Fórmula Libre**.

**Fundamento matemático** ([`audioAnalyzer.ts`](./frontend/src/studies/soundfunc/engine/audioAnalyzer.ts) y [`mathParser.ts`](./frontend/src/studies/soundfunc/engine/mathParser.ts))
Para estimar la frecuencia fundamental $f_0$ de melodía (ventana `~36 ms`) y bajo (ventana `~55 ms`), implementa el algoritmo **YIN** con diferencia normalizada acumulativa (`CMND`) e interpolación parabólica del mínimo $\tau$:

$$
d_t(\tau) = \sum_{j=0}^{W-1}\big(s_{t+j} - s_{t+j+\tau}\big)^2, \qquad d'_t(\tau) = \frac{\tau\, d_t(\tau)}{\sum_{j=1}^{\tau} d_t(j)}, \qquad \hat{\tau} = \tau + \frac{s_2 - s_0}{2(2s_1 - s_2 - s_0)}
$$

La conversión a altura MIDI estándar y la estimación de **BPM** por autocorrelación sobre $\text{BPM} \in [68, 168]$ con prior gaussiano centrado en `108 BPM` (para evitar saltos de doble/mitad de tempo) siguen:

$$
m = \operatorname{round}\!\left(69 + 12\log_2\!\frac{f_0}{440}\right), \qquad w(\text{BPM}) = \exp\!\left(-\left(\frac{\text{BPM} - 108}{48}\right)^2\right), \qquad \Delta t_{\text{paso}} = \frac{60}{\text{BPM}\cdot s_{\text{beat}}}
$$

El compilador de **Fórmula Libre** usa un parser de descenso recursivo AST propio (cero `eval` / `new Function`, tope de `8,000` operaciones) con soporte para `sin`, `cos`, `tan`, `sec`, `csc`, `cot`, `asin`, `acos`, `atan(a[,b])`, `sinh`, `cosh`, `tanh`, `exp`, `ln`, `log`, `log2`, `log10`, `sqrt`, `cbrt`, `abs`, `sign`, `floor`, `ceil`, `round`, `mod`, `min`, `max` y `piecewise`.

**Presets y parámetros reales**
- **4 presets musicales**: `Dreamy Synth`, `Cosmic Clockwork`, `Midnight Piano`, `Neon 8-Bit`.
- **5 presets de Fórmula Libre**: `Drop + Batería`, `tan(x³/20)`, `2sin·cos`, `Sub Láser`, `Escalera Fibonacci`.
- **Mezcla y batería**: `Synth / Comparar / Original` · beats `Sin beat / Groove / Drop 7/7` · control continuo de BPM (`½×` / `2×`) · temas `Papel / Oscuro / Crema / Auto` · cámara `Centrado / Seguimiento`.
- **Exportación extra**: `WAV` estéreo **`48 kHz`** vía `OfflineAudioContext`.

**Consejo técnico**: carga un preset musical y usa *Abrir ecuaciones en Fórmula Libre* para modificar frecuencias o tramos sin empezar de cero.

---

### 05 · MacroMural 3D

<p>
  <img src="https://img.shields.io/badge/Ruta-%23mural-a855f7?style=flat-square" alt="Ruta #mural" />
  <img src="https://img.shields.io/badge/Categor%C3%ADa-Arte%20%26%20Sim-334155?style=flat-square" alt="Arte & Sim" />
  <img src="https://img.shields.io/badge/Entrada-Imagen-1e293b?style=flat-square" alt="Entrada Imagen" />
  <img src="https://img.shields.io/badge/Motor-Three.js%20WebGL2-0f172a?style=flat-square" alt="Three.js WebGL2" />
  <img src="https://img.shields.io/badge/Algoritmo-Proyecci%C3%B3n%20Anam%C3%B3rfica-a855f7?style=flat-square" alt="Proyección Anamórfica" />
  <img src="https://img.shields.io/badge/Densidad-8k%E2%80%9316k%20casas-7e22ce?style=flat-square" alt="8k-16k casas" />
</p>

<img src="./docs/screenshots/lab-macromural.jpg" alt="MacroMural 3D: retrato de luchador proyectado sobre 11,926 casas en ladera 3D" width="100%" />

**Qué hace y cómo funciona por dentro**
Construye un cerro 3D poblado con miles de viviendas instanciadas (azoteas, lámina, tabique y tinacos), árboles y cielo dinámico con nubes. La imagen objetivo se proyecta anamórficamente desde el punto de vista óptimo (*sweet spot*), de modo que cada casa recibe el color exacto que corresponde a su posición en el *frustum* de la cámara maestra — desde otros ángulos el mural se fragmenta por el relieve y solo al alinearse la órbita se recompone la figura.

**Fundamento matemático** ([`scene3d.ts`](./frontend/src/studies/mural/engine/scene3d.ts))
El campo de altura del cerro combina armónicos trigonométricos de base con cuatro lomas gaussianas (`mainPeak`, `leftPeak`, `rightRidge`, `farRPeak`):

$$
y(x, z) = \sum_{k=1}^{4} A_k \exp\!\Big(-\big(\Delta x_k^2 + \Delta z_k^2\big)\Big) + y_{\text{estratos}}(x, z)
$$

Cada lote se rota respecto a la traza urbana mediante la matriz planar $\mathrm{SO}(2)$ (`cos rotY`, `sin rotY`). La proyección anamórfica evalúa la matriz `sweetCamera.projectionMatrix` sobre las coordenadas de mundo de cada vivienda, mientras que el encuadre orbital esférico en vivo calcula:

$$
x_c = x_0 + r\cos(\phi)\sin(\theta), \qquad H_{\text{vista}} = d\cdot\tan\!\left(\frac{\text{FOV}}{2}\right)
$$

**Parámetros y rangos reales**
- **Escenarios**: `cdmx_hill` (Cerro CDMX día), `golden_sunset`, `night_city`, `coastal_hill`.
- **Cobertura**: `full_hill` (Todo el cerro) o `hero_center` (Colonia central con halo).
- **Cámaras**: `combo` (Órbita + Pintado viral), `orbit` (Ángulo secreto), `paint` (Ola en vivo).
- **Densidad**: `medium (~8,000 casas)`, `dense (~12,000 casas)`, `ultra (~16,000 casas)`.
- **Audio**: `roller_soft` (Rodillo suave), `spray_mist` (Aerosol urbano), `aerial_wind` (Brisa de cerro).

**Consejo técnico**: en GPUs integradas, `medium` o `dense` aceleran considerablemente la exportación MP4 manteniendo excelente definición.

---

### 06 · StringArt

<p>
  <img src="https://img.shields.io/badge/Ruta-%23stringart-eab308?style=flat-square" alt="Ruta #stringart" />
  <img src="https://img.shields.io/badge/Categor%C3%ADa-Arte%20%26%20Sim-334155?style=flat-square" alt="Arte & Sim" />
  <img src="https://img.shields.io/badge/Entrada-Imagen-1e293b?style=flat-square" alt="Entrada Imagen" />
  <img src="https://img.shields.io/badge/Motor-Canvas%202D%20Incremental-0f172a?style=flat-square" alt="Canvas 2D" />
  <img src="https://img.shields.io/badge/Algoritmo-Greedy%20%2B%20fjzll%20%2B%20Roy-eab308?style=flat-square" alt="Greedy fjzll Roy" />
  <img src="https://img.shields.io/badge/Escala-100%E2%80%93280%20clavos-ca8a04?style=flat-square" alt="100-280 clavos" />
</p>

<img src="./docs/screenshots/lab-stringart.jpg" alt="StringArt: hilorama rectangular adaptado de 220 clavos y 2,600 cuerdas" width="100%" />

**Qué hace y cómo funciona por dentro**
Teje una secuencia continua de cuerdas entre clavos perimetrales sobre bastidor **rectangular adaptado**, circular o cuadrado. Para mantener `60 fps` al animar miles de hilos, usa un caché offscreen incremental en complejidad $O(\Delta\text{cuerdas})$ por cuadro en vez de redibujar todo el historial.

**Fundamento matemático** ([`algorithm.ts`](./frontend/src/studies/stringart/algorithm.ts))
Sea $R$ la matriz de error residual (mayor valor = mayor necesidad de tinta en ese píxel) y $L_{i,j}$ el conjunto de píxeles muestreados entre los clavos $i$ y $j$. En cada paso se elige el clavo $j^*$ fuera de la cola tabú reciente (`20` clavos en `sum`, `22` en `avg`) que maximiza:

$$
S_{\text{avg}}(i, j) = \frac{1}{|L_{i,j}|}\sum_{p \in L_{i,j}} R[p], \qquad S_{\text{sum}}(i, j) = \frac{1}{|L_{i,j}|^{0.28}}\sum_{p \in L_{i,j}} R[p]
$$

El exponente `0.28` en el modo *fjzll* (`sum`) atenúa el sesgo hacia cuerdas largas que de otro modo saturarían los bordes. Tras fijar el hilo se descuenta el residual:

$$
R[p] \leftarrow \operatorname{clamp}\big(R[p] - \alpha,\; R_{\min},\; 255\big), \qquad R_{\min} = \begin{cases} 0, & \text{modo } \texttt{sum} \\ -18, & \text{modo } \texttt{avg} \end{cases}
$$

En **Color adaptativo** (*Roy Hachnochi*), se selecciona la paleta desde un diccionario de `24` hilos por votación gaussiana normalizada $w_c = \exp\!\big(-\|\mathbf{x} - \mathbf{c}\|_2 / 128\big)$, anclando el negro para conservar ojos y contornos, y suavizando cada máscara con desenfoque separable `5×5`.

**Parámetros y rangos reales**
- `frame`: `rect_auto` (Rectangular adaptado), `circle` (Circular), `square` (Cuadrado).
- `mode`: `black_on_white`, `white_on_black`, `adaptive_color` (Roy), `color_rgb` (CMYK).
- `solverMode`: `avg` (Promedio balanceado) o `sum` (fjzll clamp `0–255`).
- `nailCount`: `100–280` (paso `10`, defecto `220`) · `lineCount`: `600–4,200` (paso `100`, defecto `2,600`).
- `contrast`: `0.80×–1.80×` · `threadOpacity`: `14%–42%`.

**Consejo técnico**: para retratos oscuros dramáticos usa `white_on_black`, `240` clavos y `3,200` cuerdas.

---

### 07 · DiceMosaic 3D

<p>
  <img src="https://img.shields.io/badge/Ruta-%23dicemosaic-14b8a6?style=flat-square" alt="Ruta #dicemosaic" />
  <img src="https://img.shields.io/badge/Categor%C3%ADa-Mosaicos%203D-334155?style=flat-square" alt="Mosaicos 3D" />
  <img src="https://img.shields.io/badge/Entrada-Imagen-1e293b?style=flat-square" alt="Entrada Imagen" />
  <img src="https://img.shields.io/badge/Motor-Three.js%20%2B%20SDF%20Shader-0f172a?style=flat-square" alt="Three.js + SDF" />
  <img src="https://img.shields.io/badge/M%C3%A1x-18%2C000%20dados-0f766e?style=flat-square" alt="18,000 dados" />
  <img src="https://img.shields.io/badge/Tonos-12%20niveles%20bicolor-14b8a6?style=flat-square" alt="12 niveles bicolor" />
</p>

<img src="./docs/screenshots/lab-dicemosaic.jpg" alt="DiceMosaic 3D con 9,216 dados bicolor blanco y negro mediante shader SDF" width="100%" />

**Qué hace y cómo funciona por dentro**
Reconstruye una imagen con hasta **`18,000` dados 3D** (`InstancedMesh`) cuyos puntos (*pips*) se dibujan analíticamente en el fragment shader mediante **Signed Distance Fields (SDF)**, evitando sangrado o desenfoque de texturas a cualquier nivel de zoom. En modo `dual_bw` combina 6 caras negras + 6 blancas para lograr **12 tonos físicos reales**.

**Fundamento matemático** ([`diceMosaicLab.ts`](./frontend/src/studies/dicemosaic/diceMosaicLab.ts))
Primero se aplica una máscara de enfoque `3×3` (`unsharp mask`, `amount = 0.34`) y luego se calibra la luminancia real esperada de cada cara $p \in \{1,\dots,6\}$ con radios calibrados $r_p \in \{0.086,\, 0.110,\, 0.120,\, 0.130,\, 0.140,\, 0.150\}$:

$$
a_p = \min\!\big(0.62,\; p\,\pi\, r_p^2\big), \qquad L_p = (1 - a_p)\,L_{\text{cuerpo}} + a_p\,L_{\text{pip}}, \qquad \hat{L}_p = \operatorname{sRGB}(L_p)
$$

En GPU, la geometría de los puntos evalúa el campo de distancia con signo $d(\mathbf{p})$ hacia los centros de cada cara y suaviza analíticamente el borde con `smoothstep`:

$$
d(\mathbf{p}) = \min_{k=1}^{p} \|\mathbf{p} - \mathbf{c}_k\|_2 - r_p, \qquad \alpha_{\text{pip}} = 1 - \operatorname{smoothstep}(-\text{aa},\; \text{aa},\; d(\mathbf{p}))
$$

El sombreado de la concavidad del punto usa `clamp(0.92 + 0.08·d/r, 0.88, 1.0)` y el bisel lateral se desvanece por píxel con `smoothstep`.

**Parámetros y rangos reales**
- `theme`: `dual_bw` (12 tonos Blanco+Negro), `obsidian_white`, `ivory_black`, `casino_red`, `brass_gold`.
- `ditherMethod`: los 5 algoritmos compartidos (`Floyd-Steinberg`, `Atkinson`, `Bayer 4×4`, `Closest`, `Gradient`).
- `cols`: `24–140` (paso `2`, defecto `96`; total capado en `18,000` dados).
- `pattern`: `wave`, `spiral`, `rows` · `contrast`: `0.75×–1.80×` · `camZoom`: `0.80×–1.50×`.

**Consejo técnico**: `dual_bw` + `Floyd-Steinberg` o `Atkinson` maximiza la lectura de ojos, bigotes y cabello.

---

### 08 · RubikMosaic 3D

<p>
  <img src="https://img.shields.io/badge/Ruta-%23rubikmosaic-ec4899?style=flat-square" alt="Ruta #rubikmosaic" />
  <img src="https://img.shields.io/badge/Categor%C3%ADa-Mosaicos%203D-334155?style=flat-square" alt="Mosaicos 3D" />
  <img src="https://img.shields.io/badge/Entrada-Imagen-1e293b?style=flat-square" alt="Entrada Imagen" />
  <img src="https://img.shields.io/badge/Motor-Three.js%20PMREM-0f172a?style=flat-square" alt="Three.js PMREM" />
  <img src="https://img.shields.io/badge/Algoritmo-k--means%2B%2B%20%2B%20Dither-ec4899?style=flat-square" alt="k-means++" />
  <img src="https://img.shields.io/badge/Geometr%C3%ADa-Cubos%201%3A1%3A1-be185d?style=flat-square" alt="Cubos 1:1:1" />
</p>

<img src="./docs/screenshots/lab-rubikmosaic.jpg" alt="RubikMosaic 3D: mural 18×18 de 324 cubos 3×3 reales" width="100%" />

**Qué hace y cómo funciona por dentro**
Construye un mural físico de verdaderos **cubos `3×3` con proporción `1:1:1` de profundidad** (stickers redondeados con clearcoat `0.35` en las 6 caras e iluminación `PMREM` `RoomEnvironment`). Anima dos actos: apilado en el bastidor y una ola de giros 3D donde cada cubo sale hacia cámara, rota y encaja con el color resuelto.

**Fundamento matemático** ([`rubikMosaicLab.ts`](./frontend/src/studies/rubikmosaic/rubikMosaicLab.ts))
En modo `adaptive_6`, la paleta óptima de $k = 6$ stickers se extrae mediante **k-means++ determinista** (sembrado por punto más lejano tras anclar el píxel de menor luminancia, evitando que un fondo grande acapare varios stickers) y `12` iteraciones de refinamiento bajo distancia perceptual RGB:

$$
d^2(\mathbf{x}, \boldsymbol{\mu}_c) = 0.30\,(x_R - \mu_{c,R})^2 + 0.59\,(x_G - \mu_{c,G})^2 + 0.11\,(x_B - \mu_{c,B})^2
$$

Cada cubo muestra $3\times 3$ stickers frontales (`tilesX = 3·cubesX`, `tilesY = 3·cubesY`). Durante el segundo acto ($u \in [0, 1]$), el desplazamiento hacia cámara y el giro angular siguen:

$$
\Delta z(u) = 0.72\,s\,\sin(\pi u), \qquad \theta(u) = 2\pi\, u^{0.85}
$$

**Parámetros y rangos reales**
- `palette`: `adaptive_6` (6 tonos k-means++), `wca_no_green`, `wca_classic`, `high_contrast`, `pastel_pop`.
- `ditherMethod`: 5 algoritmos compartidos + `ditherGrain`: `10%–100%`.
- `cubesX`: `8–24` (defecto `18` → `324` cubos / `2,916` stickers en `1:1`).
- `order`: `cubes`, `center_out`, `diagonal`, `random`.
- `activeDuration`: `12–40 s` (defecto `20 s`) · `saturation`: `0.70×–1.70×` · `camZoom`: `0.80×–1.40×`.

**Consejo técnico**: usa `wca_no_green` si buscas fidelidad al catálogo oficial WCA en retratos humanos.

---

### 09 · DominoMosaic 3D

<p>
  <img src="https://img.shields.io/badge/Ruta-%23dominomosaic-6366f1?style=flat-square" alt="Ruta #dominomosaic" />
  <img src="https://img.shields.io/badge/Categor%C3%ADa-Mosaicos%203D-334155?style=flat-square" alt="Mosaicos 3D" />
  <img src="https://img.shields.io/badge/Entrada-Imagen-1e293b?style=flat-square" alt="Entrada Imagen" />
  <img src="https://img.shields.io/badge/Motor-Three.js%20PCFSoft-0f172a?style=flat-square" alt="Three.js PCFSoft" />
  <img src="https://img.shields.io/badge/F%C3%ADsica-P%C3%A9ndulo%20%2B%20Rebote-6366f1?style=flat-square" alt="Péndulo y rebote" />
  <img src="https://img.shields.io/badge/Escala-11k%E2%80%9323k%20fichas-4338ca?style=flat-square" alt="11k-23k fichas" />
</p>

<img src="./docs/screenshots/lab-dominomosaic.jpg" alt="DominoMosaic 3D: 14,622 fichas sobre piso de madera estilo Hevesh5" width="100%" />

**Qué hace y cómo funciona por dentro**
Coreografía física en 3 actos estilo *Hevesh5* sobre piso procedural de madera, concreto o pizarra (`PCFSoftShadowMap` `2048×2048` + `RoomEnvironment` PMREM): (1) cadena curva inicial, (2) divisor piramidal de `8` niveles que abre la onda a todo el ancho, y (3) caída en cascada de **`11,000–23,000` fichas** que al tumbarse revelan la imagen final.

**Fundamento matemático** ([`dominoMosaicLab.ts`](./frontend/src/studies/dominomosaic/dominoMosaicLab.ts))
La curva de arranque sigue una sinusoide amortiguada parametrizada en $u \in [0, 1]$:

$$
x(u) = 1.45\sin(1.35\pi u)\,(1 - 0.88\,u)
$$

La caída de cada ficha aproxima la aceleración angular de un péndulo invertido ($\ddot{\theta} \propto \sin\theta$), seguida por un rebote inelástico subamortiguado al impactar la ficha siguiente ($t_s = t - t_{\text{impacto}}$):

$$
\Delta\theta_{\text{rebote}}(t_s) = 0.045\, e^{-52\,t_s}\sin(115\,t_s)
$$

**Parámetros y rangos reales**
- `floor`: `wood_gym` (Madera estudio), `concrete_studio`, `slate_dark`.
- `colorMode`: `full_color`, `two_tone` (blanco/negro), `neon_indigo`.
- `cols`: `48–160` (paso `4`, defecto `120`) · `wave`: `fan_cascade`, `radial`, `diagonal`.
- `activeDuration`: `14–55 s` (defecto `34 s`) · `camZoom`: `0.80×–1.40×`.

**Consejo técnico**: `two_tone` sobre `wood_gym` a `120–140` columnas resalta logos y retratos contrastados con máxima limpieza.

---

### 10 · MatrixASCII

<p>
  <img src="https://img.shields.io/badge/Ruta-%23ascii-22c55e?style=flat-square" alt="Ruta #ascii" />
  <img src="https://img.shields.io/badge/Categor%C3%ADa-Math%20%26%20Code-334155?style=flat-square" alt="Math & Code" />
  <img src="https://img.shields.io/badge/Entrada-Imagen-1e293b?style=flat-square" alt="Entrada Imagen" />
  <img src="https://img.shields.io/badge/Motor-Canvas%202D%20Pipeline-0f172a?style=flat-square" alt="Canvas 2D Pipeline" />
  <img src="https://img.shields.io/badge/Efectos-105%20reales%20%2F%2010%20cat.-22c55e?style=flat-square" alt="105 efectos reales" />
  <img src="https://img.shields.io/badge/Post--FX-CRT%20%2B%20RGB%20Split%20%2B%20Glitch-15803d?style=flat-square" alt="Post-FX CRT" />
</p>

<img src="./docs/screenshots/lab-matrixascii.jpg" alt="MatrixASCII con panel lateral derecho de 105 efectos en 10 categorías y gato en fósforo verde CRT" width="100%" />

**Qué hace y cómo funciona por dentro**
Laboratorio de estética retro, imprenta y óptica con un panel derecho dedicado (`264 px`) que lista **105 efectos reales** buscables en 10 categorías, más una cadena **Post-FX apilable** independiente del efecto base.

**Distribución exacta de los 105 efectos** ([`effectsCatalog.ts`](./frontend/src/studies/ascii/effectsCatalog.ts))
- `Impresión & Papel` (`18`): Dither, Stippling, Risograph, Comic, Sketch, Engraving, Warhol (`2×2`), Blueprint, Halftone, etc.
- `Cristal & Óptica` (`15`): Diamond Glass, Hexagon Glass, lentes y cristal acanalado.
- `Geométrico` (`13`): Voronoi, Low Poly y teselaciones vectoriales.
- `Luz & Color` (`11`): mapas tonales, duotonos y fósforos.
- `Material & Textura` (`11`): relieves, tejidos e impresos.
- `Glitch & Señal` (`10`): rasgado horizontal, interferencia y barrido CRT.
- `ASCII & Texto` (`9`): Characters, ASCII Studio, Keycap ASCII, Block, Dots, Mixed, Braille `2×4`, Matrix Katakana, Binary.
- `Distorsión` (`8`): pinch/barrel óptico, ondas y deformaciones.
- `Pixel & Bloques` (`6`): Pixel Art, Mosaic, LEGO studs 3D, Voxel isométrico, Hex Mosaic, LED Matrix.
- `Desenfoque & Enfoque` (`4`): suavizado y realce de bordes.

**Fundamento matemático** ([`effectsRenderer.ts`](./frontend/src/studies/ascii/effectsRenderer.ts))
- **Codificación Braille Unicode `2×4`**: cada bloque de `8` subpíxeles binarizados $(b_0,\dots,b_7) \in \{0,1\}^8$ mapea directamente a un carácter en el bloque Unicode `U+2800`:

$$
\text{codepoint} = \texttt{0x2800} + \sum_{k=0}^{7} b_k\,2^k
$$

- **Halftone / puntos por densidad perceptual**: con luminancia $L_{601} \in [0, 1]$, el radio del punto aplica compresión de potencia $r = r_{\max}\,(1 - L)^{0.72}$ (o $L^{0.72}$ en modo invertido).
- **Distorsión óptica radial** (*pinch / barrel* con intensidad $\alpha$):

$$
r' = r^{\,1 + 0.55\,\alpha} \quad (\text{barril}), \qquad r' = r^{\,1 - 0.36\,\alpha} \quad (\text{cojín})
$$

- **Post-FX CRT**: `Glitch Tear` parte el marco en $\lceil 10 g \rceil$ franjas con desplazamiento determinista recortado (`clip`) al lienzo; `RGB Split` separa canales reales R/B en $\pm\Delta x \in [1, 24]\,\text{px}$.

**Parámetros y rangos reales**
- `colorMode`: `matrix_green`, `true_color`, `amber_crt`, `cyber_cyan`, `synthwave`, `monochrome`.
- `revealMode`: `rain_lock`, `scanline`, `decrypt`, `pixel_wave`, `radial_iris`.
- `cols`: `32–128` · `strength`: `0.30×–1.60×` · `contrast`: `0.60×–2.00×` · `saturation`: `0.00×–2.00×` · `brightness`: `-35%` a `+35%`.
- **Post-FX**: `fxScanlines`, `fxRgbSplit` (`0–18 px`), `fxBloom`, `fxGrain`, `fxGlitch`, `fxVignette`, `fxCurvature`, `invert`.

---

### 11 · FluidReveal

<p>
  <img src="https://img.shields.io/badge/Ruta-%23fluid-06b6d4?style=flat-square" alt="Ruta #fluid" />
  <img src="https://img.shields.io/badge/Categor%C3%ADa-Arte%20%26%20Sim-334155?style=flat-square" alt="Arte & Sim" />
  <img src="https://img.shields.io/badge/Entrada-Imagen-1e293b?style=flat-square" alt="Entrada Imagen" />
  <img src="https://img.shields.io/badge/Motor-WebGL2%20FBO%20Shaders-0f172a?style=flat-square" alt="WebGL2 FBO" />
  <img src="https://img.shields.io/badge/F%C3%ADsica-Navier--Stokes%202D-06b6d4?style=flat-square" alt="Navier-Stokes 2D" />
  <img src="https://img.shields.io/badge/Post--FX-Bloom%20%2B%20Sunrays-0e7490?style=flat-square" alt="Bloom + Sunrays" />
</p>

<img src="./docs/screenshots/lab-fluidreveal.jpg" alt="FluidReveal: simulación Navier-Stokes a pantalla completa condensando un gato" width="100%" />

**Qué hace y cómo funciona por dentro**
Simulación de fluidos **Navier-Stokes incompresible** a pantalla completa (sin recuadro cerrado, adaptada a `9:16`, `1:1` o `16:9`) inspirada en el pipeline de *PavelDoGreat*: arranca en turbulencia caótica con filamentos luminosos, `shading` líquido 3D, `bloom` piramidal (`BLOOM_LEVELS = 3`) y `sunrays` volumétricos, y va desenrollando y condensando la fotografía original. Incluye verificación explícita de `EXT_color_buffer_float` y rebobinado determinista.

**Fundamento matemático** ([`fluidLab.ts`](./frontend/src/studies/fluid/fluidLab.ts))
En cada paso de simulación $\Delta t$ sobre grillas `ping-pong` FBO se ejecutan sucesivamente:

1. **Inyección de tinta y momento (*splat* gaussiano)**:

$$
\mathbf{s}(\mathbf{x}) = \mathbf{c}\,\exp\!\left(-\frac{\|\mathbf{x} - \mathbf{p}\|^2}{\max(1.5\times 10^{-5},\, r)}\right)
$$

2. **Vorticidad y confinamiento** (preserva remolinos finos frente a la disipación numérica):

$$
\omega = \frac{1}{2}\!\left(\frac{\partial v}{\partial x} - \frac{\partial u}{\partial y}\right), \qquad \mathbf{F} = \varepsilon\,\frac{\nabla|\omega|}{\|\nabla|\omega|\| + 10^{-4}}\times\omega
$$

3. **Divergencia y proyección de presión de Jacobi** (incompresibilidad $\nabla\cdot\mathbf{u} = 0$):

$$
p_{i,j}^{(k+1)} = \frac{p_{L}^{(k)} + p_{R}^{(k)} + p_{B}^{(k)} + p_{T}^{(k)} - (\nabla\cdot\mathbf{u})_{i,j}}{4}, \qquad \mathbf{u} \leftarrow \mathbf{u} - \nabla p
$$

4. **Advección semi-lagrangiana con disipación**:

$$
\mathbf{q}(\mathbf{x},\, t+\Delta t) = \frac{\mathbf{q}\big(\mathbf{x} - \Delta t\,\mathbf{u}(\mathbf{x}),\, t\big)}{1 + \lambda\,\Delta t}
$$

5. **Post-procesado**: *bloom* con umbral cuadrático *soft-knee*, rayos volumétricos radiales (`16` iteraciones, `density = 0.3`, `decay = 0.95`, `exposure = 0.72`) y conversión gamma IEC `linearToGamma`.

**Parámetros y rangos reales**
- `mode`: `pavel_chaos` (Caos HSV → Foto), `unswirl_full` (Foto como líquido), `ebru_full` (Mármol Ebru).
- `colorTheme`: `pavel_hsv`, `photo_vivid`, `neon_cyber`.
- `activeDuration`: `12–60 s` (defecto `28 s`) · `swirlStrength`: `0.60×–2.00×` · `vorticity`: `14–60` (defecto `40`).
- Toggles: `shading`, `bloom`, `sunrays`.

---

## Cómo ejecutar

### Opción 1 — Archivo portable [`index.html`](./index.html)
Abre [`index.html`](./index.html) directamente en el navegador o publícalo en GitHub Pages. No requiere instalación para ninguno de los 10 motores de imagen ni para presets, archivos locales, MIDI y fórmulas en **SoundFunc**.

> **macOS**: [`Abrir_PrismStudio.command`](./Abrir_PrismStudio.command) ejecuta `open "./index.html"` vía `file://` (en `file://` no corre el puente de YouTube y algunos navegadores restringen `navigator.clipboard.read()`).

### Opción 2 — Lanzador local endurecido con soporte YouTube ([`iniciar.py`](./iniciar.py))
Requiere Python 3 y (solo para extraer audio de YouTube) [`yt-dlp`](https://github.com/yt-dlp/yt-dlp) y [`ffmpeg`](https://ffmpeg.org/):

```bash
python3 iniciar.py
```

Levanta el servidor en `http://127.0.0.1:4198/` (o el siguiente puerto libre), sirve únicamente `/` e `/index.html` y abre el navegador.

### Opción 3 — Desarrollo y compilación con Vite
```bash
cd frontend
npm install
npm run dev         # http://localhost:5198/ con middleware /api/yt-*
npm run typecheck   # tsc --noEmit (strict: true)
npm run build       # tsc --noEmit && vite build → ../index.html (archivo único)
```

---

## Referencia de la API local de YouTube

Implementada de forma simétrica en [`iniciar.py`](./iniciar.py) y [`frontend/vite.config.ts`](./frontend/vite.config.ts) únicamente para `127.0.0.1` / `localhost`:

| Método y ruta | Cuerpo JSON | Respuesta `200 OK` | Códigos de error (`iniciar.py`) |
| :--- | :--- | :--- | :--- |
| `GET /api/yt-status` | *(ninguno)* | `{"ok": true, "ytDlp": true, "ffmpeg": true}` | `403` Host/Origin inválido |
| `POST /api/yt-info` | `{"url": "https://youtu.be/..."}` | `{"ok": true, "title": "...", "duration": 213.0, "uploader": "..."}` | `400` URL/JSON · `403` Origen · `415` Content-Type · `422` `yt-dlp` · `429` Concurrencia (`>2`) · `500` · `503` Sin `yt-dlp` · `504` Timeout (`30 s`) |
| `POST /api/yt-audio` | `{"url": "https://youtu.be/...", "startSec": 0, "durationSec": 16}` | **`audio/wav`** estéreo `44,100 Hz` `pcm_s16le` (streaming directo) | `400` (`startSec ∈ [0,36000]`, `durationSec ∈ [4,35]`) · `403` · `415` · `422` · `429` · `500` · `503` · `504` (`75 s` / `35 s`) |

```bash
curl -sS http://127.0.0.1:4198/api/yt-status
```

---

## Exportación y compatibilidad

### Pipelines de salida ([`videoExportCore.ts`](./frontend/src/shared/videoExportCore.ts))

| Formato | Resoluciones (`9:16` / `1:1` / `16:9`) | Motor de codificación | Notas técnicas |
| :--- | :--- | :--- | :--- |
| **MP4** | `1080×1920` / `1080×1080` / `1920×1080` | **WebCodecs** (`VideoEncoder` H.264 + `AudioEncoder` AAC) | Muxer ISO BMFF propio (`ftyp`/`moov`/`mdat`), backpressure de cola y aislamiento de errores de audio |
| **MOV** | Mismas resoluciones | **WebCodecs** QuickTime (`ftyp qt`) | Cancelación limpia desde barra de transporte o pestaña `Export` |
| **WebM** *(o fallback Safari MP4)* | Mismas resoluciones | `MediaRecorder` + `captureStream(0)` + `requestFrame()` | Frame 0 dibujado antes de arrancar audio; `ObjectURL` revocado a los `30 s` |
| **WAV** *(SoundFunc)* | Estéreo **`48 kHz`** | `OfflineAudioContext` + `wavEncoder.ts` | Loop exacto sin pérdida |
| **PNG** | Resolución activa del lienzo | Captura directa de canvas | Instantáneo desde barra inferior |

### Compatibilidad por entorno

| Entorno | 10 estudios imagen | SoundFunc (Local/MIDI/Fórmula) | YouTube (`/api/yt-*`) | Export MP4/MOV |
| :--- | :---: | :---: | :---: | :---: |
| Chrome / Edge / Brave (escritorio) | Completo | Completo (+ captura de pestaña) | Con `iniciar.py` / Vite | WebCodecs nativo |
| Firefox (escritorio) | Completo | Completo | Con `iniciar.py` / Vite | WebM / fallback según versión |
| Safari (macOS / iOS moderno) | Completo | Completo | Con `iniciar.py` (macOS) | `MediaRecorder` MP4 / WebM |
| GitHub Pages / estático | Completo | Sin YouTube (cero sondeos a `/api/yt-status`) | No aplica | Según navegador |
| `file://` ([`Abrir_PrismStudio.command`](./Abrir_PrismStudio.command)) | Completo | Sin YouTube (`clipboard.read()` restringible) | No aplica | Según navegador |

---

## Cómo añadir un 12º laboratorio

La interfaz de controles, pestañas persistentes, transporte, zoom, pan, comparativa y exportación está desacoplada en [`LabWorkspace.tsx`](./frontend/src/shared/lab/LabWorkspace.tsx) mediante [`LabDefinition`](./frontend/src/shared/lab/types.ts).

1. **Implementa el motor** en `frontend/src/studies/milab/miLab.ts`:
   ```ts
   import type { LabDefinition } from '../../shared/lab/types';

   export const MI_LAB: LabDefinition = {
     id: 'milab',
     studyId: 'milab', // tras añadir 'milab' al union StudyId en brand.ts y types.ts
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
2. **Registra el estudio** en [`frontend/src/config/brand.ts`](./frontend/src/config/brand.ts) (`StudyId` + `STUDY_CATALOG`) y en [`frontend/src/studies/extraLabs.ts`](./frontend/src/studies/extraLabs.ts) (`EXTRA_LAB_DEFS`).
3. **Compila**: `cd frontend && npm run build`. El nuevo estudio aparece automáticamente en el Launch Dock, el Hub, `SuiteNavbar`, la ruta `#milab` y el menú **Enviar imagen**.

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
    Base --> Shared["videoExportCore · dither · imageFraming · dropHelper · threeDispose · ConfirmReplaceModal"]
    Extra --> Shared
    Base -->|"Solo localhost"| YT["iniciar.py / Vite Middleware (/api/yt-*)"]
```

```text
prism-studio/
├── index.html                  # Build portable único (~2.1 MB / ~733 kB gzip)
├── iniciar.py                  # Servidor local endurecido + puente opcional yt-dlp/ffmpeg
├── Abrir_PrismStudio.command   # Acceso directo macOS a ./index.html
├── README.md
├── docs/screenshots/           # 15 capturas reales (dark/light hero, grid, móvil y los 11 estudios)
└── frontend/
    ├── app.html                # HTML fuente, pre-paint de tema y favicon SVG
    ├── package.json            # React 19, TypeScript 5.8, Three.js 0.174, Vite 6.3, @fontsource
    ├── tsconfig.json
    ├── vite.config.ts          # vite-plugin-singlefile + middleware local /api/yt-*
    └── src/
        ├── App.tsx             # Hash routing, sesiones vivas y handoff entre estudios
        ├── main.tsx
        ├── config/brand.ts     # Marca (STUDIO_BRAND) y catálogo (STUDY_CATALOG)
        ├── components/         # HubLanding, SuiteNavbar, StudyCardPreview, PrismAmbientCanvas
        ├── shared/             # Inspector, ConfirmReplaceModal, gestos, exportCore, dropHelper, threeDispose
        │   └── lab/            # LabWorkspace, GenerativeLabEngine, dither, audioUtils, sharedPresets, types
        ├── styles/             # fonts.css (woff2-only), suite.css, studio-common.css, studio3d.css
        └── studies/            # 11 módulos independientes (uno por laboratorio)
```

---

## Privacidad y seguridad auditada

1. **Allowlist estática estricta** en [`iniciar.py`](./iniciar.py): solo sirve `/` e `/index.html`; `/.git/config`, `/iniciar.py` y dotfiles devuelven `404`.
2. **Defensa DNS-rebinding y CSRF simple**: valida `Host` (`127.0.0.1` / `localhost`), `Origin`, `Sec-Fetch-Site` y `Content-Type: application/json` (`403` / `415`).
3. **Validación estricta de URLs de YouTube**: exige `https://`, bloquea credenciales, puertos custom y `/redirect`; admite solo `youtube.com`, `youtu.be`, `music.youtube.com` y `youtube-nocookie.com`.
4. **Aislamiento de subprocesos**: `yt-dlp` y `ffmpeg` corren sin `shell=True`, con `--ignore-config`, `--no-exec`, `--allowed-extractors youtube`, `--max-filesize 60M`, `--socket-timeout 15`, semáforo (`2`) y errores sanitizados sin trazas.
5. **Cabeceras de seguridad locales**: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` y `Referrer-Policy: no-referrer`.
6. **Validación en cliente**: [`dropHelper.ts`](./frontend/src/shared/dropHelper.ts) limita decodificación a `MAX_SOURCE_DIM = 4096 px` y rechaza `javascript:` / `file:`; **SoundFunc** evalúa fórmulas por AST recursivo con tope de `8,000` operaciones (cero `eval`).
7. **Superficie mínima**: cero `dangerouslySetInnerHTML`, `innerHTML`, `postMessage` o proxy `wsrv.nl` en `frontend/src/`, y cero sondeos a `/api/yt-status` en hosting estático.

---

## Preguntas frecuentes

- **¿Por qué falla una imagen cargada por URL?** Los navegadores bloquean lectura de píxeles si el servidor remoto no envía cabeceras CORS. Como no se usa proxy externo, usa `Copiar imagen` + `Cmd / Ctrl + V` o arrastra el archivo descargado.
- **¿Puedo extraer YouTube desde GitHub Pages?** No. Requiere `python3 iniciar.py` o `npm run dev` en local con `yt-dlp` y `ffmpeg` instalados.
- **¿Qué cambia al abrir con `Abrir_PrismStudio.command`?** Corre en `file://`: funcionan los 10 labs de imagen y SoundFunc local/MIDI/fórmulas, pero sin puente YouTube y algunos navegadores restringen `navigator.clipboard.read()`.
- **¿Cómo acelerar vistas con `18k` dados o `23k` dominós?** Reduce temporalmente `cols` (o usa `Media ~8,000` en MacroMural) al ajustar encuadre y súbelo justo antes de exportar. Los 7 labs WebGL liberan contexto y texturas al salir.
- **¿Cómo renombro la suite?** Edita `STUDIO_BRAND` y `STUDY_CATALOG` en [`frontend/src/config/brand.ts`](./frontend/src/config/brand.ts) y recompila con `cd frontend && npm run build`.
- **¿Qué licencia aplica?** El repositorio actualmente **no incluye archivo `LICENSE`** en la raíz; no se declara una licencia open-source explícita hasta que el autor publique una.

---

## Atajos y evolución reciente

**Atajos**: `Cmd / Ctrl + V` pegar imagen/enlace global · `Esc` cerrar menús, salir de pantalla completa o cancelar reemplazo · `Rueda` zoom anclado al cursor (respeta Piano Roll y scroll móvil) · `Doble clic` en slider procedural restablece valor por defecto · `Atrás / Adelante` historial real `#hash`.

**Hitos recientes (`68+` commits)**:
- **`fb62fa6`** · Capturas reales de los 11 estudios, hero dark/light adaptable y documentación técnica completa.
- **`ba54eaa`** · Ola 1: correcciones P0 de estado/WebGL/DoS, endurecimiento de `iniciar.py` y Vite `/api/yt-*`, eliminación de `wsrv.nl`.
- **`cb13110` / `c3860ef`** · Ola 2: sincronía `videoExportCore` (`AudioEncoder`, fallback Safari MP4, `captureStream(0)`), pestañas persistentes, `FluidReveal`, `MatrixASCII` y encuadre 3D dinámico.
- **`eca7516`** · Hash routing con historial real (`pushState` + `popstate`) y recorte de `1.9 MB` usando únicamente fuentes `woff2`.
- **`d444b4c`** · Ola 3: contraste WCAG, `54` `aria-label`s, navbar responsive y limpieza de CSS muerto.
- **`08a8e38` / `9110605` / `0550998`** · Rediseño editorial del Hub con Launch Dock y unificación de los 11 estudios sobre `StudioInspectorShell`.
- **`45270b8` → `fa5e701`** · Incorporación de `StringArt`, `DiceMosaic 18k`, `RubikMosaic 1:1:1`, `DominoMosaic 23k`, `MatrixASCII 105` y `FluidReveal`.
- **`cd3fffc`** · Fundación de Prism Studio (`Fourier Studio`, `PixelCut 3D` y `PaintStroke 3D`).

---

## Stack técnico

React `19` · TypeScript `5.8` (`strict: true`) · Three.js `0.174` (WebGL2, `InstancedMesh`, `PMREM`, `PCFSoftShadowMap`, SDF & Navier-Stokes shaders) · Web Audio API · `OfflineAudioContext` (`48 kHz` WAV) · WebCodecs (`VideoEncoder` / `AudioEncoder`) · `MediaRecorder` · Vite `6.3` · `vite-plugin-singlefile` `2.2` · `@fontsource/inter` & `@fontsource/jetbrains-mono` (`woff2`) · Python `3` stdlib + `yt-dlp` + `ffmpeg`.
