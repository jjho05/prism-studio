<div align="center">

# Prism Studio

**Suite creativa 100% local de 19 motores generativos para convertir imágenes, audio, MIDI y fórmulas matemáticas en simulaciones 2D/3D, dibujo a lápiz, grabado láser CNC, canicas Galton, vitral Voronoi, mosaicos físicos, efectos CRT y video 720p–4K.**

<p>
  <img src="https://img.shields.io/badge/React-19-20232a?style=flat-square&logo=react&logoColor=61dafb" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5.8-3178c6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 5.8" />
  <img src="https://img.shields.io/badge/Three.js-0.174-000000?style=flat-square&logo=threedotjs&logoColor=white" alt="Three.js 0.174" />
  <img src="https://img.shields.io/badge/Vite-6.3-646cff?style=flat-square&logo=vite&logoColor=white" alt="Vite 6.3" />
  <img src="https://img.shields.io/badge/Motores-19-f97316?style=flat-square" alt="19 motores" />
  <img src="https://img.shields.io/badge/Efectos%20ASCII-105-22c55e?style=flat-square" alt="105 efectos ASCII" />
  <img src="https://img.shields.io/badge/Build%20gzip-~948%20kB-06b6d4?style=flat-square" alt="Build ~948 kB gzip" />
  <img src="https://img.shields.io/badge/Rust%20WASM-41.2%20kB%20gzip-dea584?style=flat-square&logo=rust&logoColor=000000" alt="Rust WASM 41.2 kB gzip" />
  <img src="https://img.shields.io/badge/Tests-30%20JS%20%2B%2013%20Rust-16a34a?style=flat-square" alt="30 JS + 13 Rust tests" />
  <img src="https://img.shields.io/badge/Privacidad-100%25%20Local-10b981?style=flat-square" alt="100% Local" />
  <img src="https://img.shields.io/badge/Export-WebCodecs%20MP4%2FMOV-ec4899?style=flat-square" alt="WebCodecs MP4 y MOV" />
  <img src="https://img.shields.io/badge/Muxer-ISO%20BMFF%20Propio-8b5cf6?style=flat-square" alt="Muxer ISO BMFF propio" />
  <img src="https://img.shields.io/badge/Fuentes-woff2%20Offline-6366f1?style=flat-square" alt="Fuentes woff2 offline" />
  <a href="./.github/workflows/ci.yml"><img src="https://img.shields.io/badge/CI-GitHub%20Actions-2088ff?style=flat-square&logo=githubactions&logoColor=white" alt="CI GitHub Actions" /></a>
</p>

<p>
  <a href="#arquitectura-visual-del-hub">Hub</a> ·
  <a href="#matemáticas-compartidas-de-la-suite">Matemáticas base</a> ·
  <a href="#documentación-por-laboratorio">Los 19 laboratorios</a> ·
  <a href="#complejidad-computacional-comparada">Complejidad</a> ·
  <a href="#núcleo-rust--webassembly-prism-core">Rust/WASM</a> ·
  <a href="#presupuesto-del-bundle-arquitectura-60-fps-y-optimizaciones">Bundle &amp; 60 FPS</a> ·
  <a href="#internacionalización-y-componentes-compartidos">i18n &amp; UI</a> ·
  <a href="#suite-de-pruebas-y-ci-reproducible">Tests &amp; CI</a> ·
  <a href="#cómo-ejecutar">Ejecutar</a> ·
  <a href="#referencia-de-la-api-local-de-youtube">API YouTube</a> ·
  <a href="#exportación-muxer-iso-bmff-y-compatibilidad">ISO BMFF &amp; Export</a> ·
  <a href="#cómo-añadir-un-20º-laboratorio">Extender</a> ·
  <a href="#arquitectura">Arquitectura</a> ·
  <a href="#privacidad-y-seguridad-auditada">Seguridad</a> ·
  <a href="#preguntas-frecuentes">FAQ</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/screenshots/hub-hero-dark.jpg" />
  <source media="(prefers-color-scheme: light)" srcset="./docs/screenshots/hub-hero-light.jpg" />
  <img src="./docs/screenshots/hub-hero-dark.jpg" alt="Portada editorial de Prism Studio con Launch Dock de 19 motores (tema adaptable claro/oscuro)" width="100%" />
</picture>

<sub><em>Portada adaptable al tema de GitHub (oscuro / claro). Todas las capturas provienen del archivo compilado <code>index.html</code> ejecutando simulaciones en vivo con fotografías y obras de dominio público (Wikimedia Commons, NASA/Apollo, JWST).</em></sub>

</div>

---

## Índice

### Secciones principales

| # | Sección | Qué incluye |
| :---: | :--- | :--- |
| **01** | [¿Qué es Prism Studio?](#qué-es-prism-studio) | Visión general y comparativa frente a generadores web convencionales |
| **02** | [Arquitectura visual del Hub](#arquitectura-visual-del-hub) | Launch Dock, cuadrícula `3×4`, filtros, barra `Entrada rápida` y vista móvil |
| **03** | [Matemáticas compartidas de la suite](#matemáticas-compartidas-de-la-suite) | Mapa de disciplinas + 6 bloques base ([Luminancia](#1-luminancia-perceptual-y-transferencia-de-color) · [Redmean](#2-distancia-cromática-perceptual-redmean) · [Flood-fill](#3-recorte-automático-de-fondo-por-flood-fill-imageframingts) · [Dither](#4-los-11-algoritmos-de-cuantización-y-tramado-ditherts) · [Interpolación](#5-curvas-de-interpolación-y-ángulos-mínimos) · [Estabilidad](#6-estabilidad-numérica-y-guardas-matemáticas)) |
| **04** | [Documentación por laboratorio](#documentación-por-laboratorio) | Arquitectura, capturas reales, diagramas, fórmulas y parámetros de los `19` motores |
| **05** | [Complejidad computacional comparada](#complejidad-computacional-comparada) | Costo asintótico de preparación, render por cuadro y memoria dominante |
| **06** | [Núcleo Rust / WebAssembly (`prism-core`)](#núcleo-rust--webassembly-prism-core) | 17 funciones C-ABI (+ `memory`) embebidas, benchmarks ARM64, seguridad FFI y *fallback* automático a TS |
| **07** | [Presupuesto del bundle, arquitectura 60 FPS y optimizaciones](#presupuesto-del-bundle-arquitectura-60-fps-y-optimizaciones) | Desglose exacto de `index.html`, evolución `-9.1%` / estado post-auditoría v3, flujo `subscribeProgress` sin re-renders y mejoras GPU/RAM |
| **08** | [Internacionalización y componentes compartidos](#internacionalización-y-componentes-compartidos) | `Auto | ES | EN`, `COMMON_EN_MAP` (`162`+ claves) y primitivas/hooks reutilizados en los `19` labs |
| **09** | [Suite de pruebas y CI reproducible](#suite-de-pruebas-y-ci-reproducible) | Catálogo completo de `30` pruebas JS + `13` Rust y pipeline de GitHub Actions con SHAs fijados |
| **10** | [Cómo ejecutar](#cómo-ejecutar) | [Archivo portable](#opción-1--archivo-portable-indexhtml) · [Lanzador `iniciar.py`](#opción-2--lanzador-local-endurecido-con-soporte-youtube-iniciarpy) · [Desarrollo Vite](#opción-3--desarrollo-y-compilación-con-vite) |
| **11** | [Referencia de la API local de YouTube](#referencia-de-la-api-local-de-youtube) | Endpoints `/api/yt-*`, límites y puente opcional `yt-dlp` + `ffmpeg` |
| **12** | [Exportación, muxer ISO BMFF y compatibilidad](#exportación-muxer-iso-bmff-y-compatibilidad) | WebCodecs H.264/AAC zero-copy, `MediaRecorder`, `GIF89a`, `WAV 48 kHz` y `PNG` |
| **13** | [Cómo añadir un 20º laboratorio](#cómo-añadir-un-20º-laboratorio) | Contrato `LabDefinition`, plantilla mínima y registro en la suite |
| **14** | [Arquitectura](#arquitectura) | Diagrama Mermaid de módulos y árbol completo de directorios |
| **15** | [Privacidad y seguridad auditada](#privacidad-y-seguridad-auditada) | Allowlist, defensas DNS-rebinding/CSRF, sandboxing y validación en cliente |
| **16** | [Preguntas frecuentes](#preguntas-frecuentes) | CORS, GitHub Pages, `file://`, rendimiento y licencia |
| **17** | [Atajos y evolución reciente](#atajos-y-evolución-reciente) | Controles de teclado/ratón e historial de hitos por commit (`134` commits) |
| **18** | [Stack técnico](#stack-técnico) | Dependencias y tecnologías exactas de compilación y runtime |
| **19** | [Referencias bibliográficas y fuentes](#referencias-bibliográficas-y-fuentes) | Artículos académicos, estándares internacionales y proyectos abiertos que sustentan los `19` motores |

### Directorio de laboratorios (`01`–`19`)

| # | Laboratorio | Categoría | Motor principal | Ruta |
| :---: | :--- | :--- | :--- | :--- |
| **01** | [Fourier Studio](#01--fourier-studio) | Matemática & Código | Canvas 2D + FFT Radix-2 | `#fourier` |
| **02** | [PixelCut 3D](#02--pixelcut-3d) | Mosaicos 3D | Three.js + Audio ASMR | `#pixelcut` |
| **03** | [PaintStroke 3D](#03--paintstroke-3d) | Arte & Simulación | Three.js + Tensor 2D | `#paintstroke` |
| **04** | [SoundFunc](#04--soundfunc) | Matemática & Código | Web Audio + YIN + AST | `#soundfunc` |
| **05** | [MacroMural 3D](#05--macromural-3d) | Arte & Simulación | Three.js `InstancedMesh` | `#mural` |
| **06** | [StringArt](#06--stringart) | Arte & Simulación | Canvas 2D + Worker WASM | `#stringart` |
| **07** | [DiceMosaic 3D](#07--dicemosaic-3d) | Mosaicos 3D | Three.js + Shader SDF | `#dicemosaic` |
| **08** | [RubikCube 3D](#08--rubikcube-3d) | Mosaicos 3D | Three.js `PMREM` (`N×N×N`) | `#rubikmosaic` |
| **09** | [DominoMosaic 3D](#09--dominomosaic-3d) | Mosaicos 3D | Three.js `PCFSoftShadowMap` | `#dominomosaic` |
| **10** | [MatrixASCII](#10--matrixascii) | Matemática & Código | Canvas 2D (`105` efectos CRT) | `#ascii` |
| **11** | [FluidReveal](#11--fluidreveal) | Arte & Simulación | WebGL2 FBO Navier–Stokes | `#fluid` |
| **12** | [PencilSketch 3D](#12--pencilsketch-3d) | Arte & Simulación | Three.js + XDoG / RK2 WASM | `#pencilsketch` |
| **13** | [JellyCut 3D](#13--jellycut-3d) | Mosaicos 3D | Three.js Softbody Shader + ASMR | `#jellycut` |
| **14** | [LaserEtch 3D](#14--laseretch-3d) | Arte & Simulación | Three.js CNC + Brasas + Sobel WASM | `#laseretch` |
| **15** | [MarbleDrop 3D](#15--marbledrop-3d) | Mosaicos 3D | Three.js Galton + Física parabólica | `#marbledrop` |
| **16** | [BrickMosaic 3D](#16--brickmosaic-3d) | Mosaicos 3D | Three.js + k-means++ WASM + Dither | `#brickmosaic` |
| **17** | [PinArt 3D](#17--pinart-3d) | Arte & Simulación | Three.js `InstancedMesh` (`96×96`) | `#pinart` |
| **18** | [VoronoiGlass](#18--voronoiglass) | Arte & Simulación | WebGL2 JFA `RGBA8` Ping-Pong | `#voronoiglass` |
| **19** | [ScratchBoard 3D](#19--scratchboard-3d) | Arte & Simulación | Three.js + XDoG / RK2 WASM + Foil | `#scratchboard` |

---

## ¿Qué es Prism Studio?

Prism Studio empaqueta **19 laboratorios generativos independientes** dentro de un único archivo portable ([`index.html`](./index.html), `2.84 MB` sin comprimir / **`~948 kB` gzip-6**, `946 kB` gzip-9). Toda la matemática numérica, la física en GPU, el análisis espectral/de altura de audio, la síntesis sonora y la muxificación MP4/MOV (`720p`, `1080p`, `1440p` y `4K`) ocurren localmente en el navegador: interfaz bilingüe **`Auto | ES | EN`** en vivo (detección `es*` → español, resto → inglés, con overlays de canvas en inglés universal), cero cuentas, cero servidores obligatorios, cero CDNs externos, cero proxies de imagen y tipografías **Inter** y **JetBrains Mono** embebidas solo en `woff2`.

| Dimensión | Prism Studio | Generadores web convencionales |
| :--- | :--- | :--- |
| **Procesamiento** | 100% cliente (RAM + GPU local); tus archivos nunca salen del equipo | Subida obligatoria a servidores de terceros |
| **Distribución** | Un solo [`index.html`](./index.html) (`~948 kB` gzip) o GitHub Pages | Backends dedicados, cookies y cuotas |
| **Ecosistema** | 19 motores bajo una shell unificada (`348 px`) y rutas `#hash` | Herramientas aisladas incompatibles |
| **Flujo de trabajo** | **Enviar imagen** transfiere el insumo entre los 18 labs visuales | Descargar y volver a subir manualmente |
| **Codificación** | **WebCodecs** + muxer ISO BMFF propio (H.264 + AAC), `MediaRecorder`, `WAV 48 kHz`, `GIF89a`, `PNG` | WebM sin sincronía o exportación de pago |

---

## Arquitectura visual del Hub

El Hub integra un **Launch Dock** de 19 iconos centrado en dos filas balanceadas (`10+9` en escritorio, wrap adaptable en tablet/móvil), cuadrícula de `3` columnas auto-balanceada (en escritorio `19 + Entrada rápida span-2 = 7×3` exacto sin huecos; en tablet `19 + 1 = 10×2`; en filtros impares la última tarjeta pasa a banner horizontal spotlight), buscador por categoría (`Todos`, `Mosaicos`, `Arte & Sim`, `Math & Code`) y carga rápida (`Archivo`, `Pegar`, `URL`).

<table>
  <tr>
    <td width="72%" valign="top">
      <img src="./docs/screenshots/hub-grid-dark.jpg" alt="Cuadrícula del Hub mostrando vistas previas animadas de DiceMosaic, RubikCube, DominoMosaic, MatrixASCII, FluidReveal y Entrada Rápida" width="100%" />
      <p align="center"><sub><b>Escritorio</b> · Vistas previas generadas en vivo (<code>DiceMosaic 3D</code>, <code>RubikCube 3D</code>, <code>DominoMosaic 3D</code>, <code>MatrixASCII</code>, <code>FluidReveal</code>) y carga directa.</sub></p>
    </td>
    <td width="28%" valign="top">
      <img src="./docs/screenshots/hub-mobile.jpg" alt="Portada de Prism Studio adaptada a móvil 390×844 con Launch Dock en 4 columnas" width="100%" />
      <p align="center"><sub><b>Móvil (390×844)</b> · Dock en 4 columnas, scroll nativo y visor adaptable.</sub></p>
    </td>
  </tr>
</table>

---

## Matemáticas compartidas de la suite

Antes de entrar a cada laboratorio, este mapa resume de qué **rama o materia matemática** proviene cada motor y qué **tema específico** implementa sobre el código real.

| Estudio | Disciplinas / Materias principales | Temas específicos aplicados |
| :--- | :--- | :--- |
| **01 · Fourier Studio** | Análisis Armónico · Análisis Complejo · Álgebra Lineal · Optimización Combinatoria | Series/DFT, Cooley–Tukey Radix-2, raíces en ℂ, Parseval, TSP voraz |
| **02 · PixelCut 3D** | Combinatoria · Geometría Discreta · Topología en S¹ · Acústica / DSP | Subdivisión diádica 2ⁿ, Hermite, geodésicas S¹, filtro pasa-banda, *jitter* modular |
| **03 · PaintStroke 3D** | Cálculo Multivariable · Álgebra Lineal Espectral · Geometría de Curvas · Probabilidad | Convolución, Sobel, tensor de estructura (autovectores), Bézier, PRNG `mulberry32` |
| **04 · SoundFunc** | DSP · Análisis Numérico · Teoría Musical Matemática · Lenguajes Formales | YIN (CMND), Lagrange 3 pts, escala log `12-TET`, prior gaussiano, `piecewise`, AST |
| **05 · MacroMural 3D** | Geometría Analítica · Geometría Proyectiva ℙ³ · Grupos de Lie SO(2) | Gaussianas bivariadas, matriz `MVP` anamórfica, coordenadas esféricas |
| **06 · StringArt** | Optimización Combinatoria · Teoría de Grafos · Geometría Discreta · Estadística | Greedy + tabú en grafo completo `K_N`, Bresenham, *Matching Pursuit*, kernel gaussiano |
| **07 · DiceMosaic 3D** | Geometría Analítica · Cálculo de Imágenes · Fotometría Lineal | Campos de distancia con signo (SDF), conjuntos de nivel, *unsharp mask*, cobertura óptica |
| **08 · RubikCube 3D** | Teoría de Grupos · Álgebra Lineal Numérica · Geometría Discreta · ML | Rotaciones enteras en `SO(3)` sobre red `ℤ³` hueca, mezcla reversible, **k-means++** y Voronoi |
| **09 · DominoMosaic 3D** | Física Matemática / Mecánica Clásica · Ecuaciones Diferenciales (EDO) | Péndulo invertido (aprox. acelerada), oscilador subamortiguado, divisor piramidal |
| **10 · MatrixASCII** | Matemática Discreta · Teoría de Codificación · Geometría Conforme · DSP 2D | Biyección `ℤ₂⁸ →` Braille, ley de potencia, distorsión radial, RGB split |
| **11 · FluidReveal** | Física Matemática · Ecuaciones en Derivadas Parciales (EDP) · Álgebra Numérica | Navier–Stokes 2D, Helmholtz–Hodge, Poisson–Jacobi, confinamiento de vorticidad |
| **12 · PencilSketch 3D** | Cálculo Multivariable · EDO · Geometría Diferencial · Ruido Procedural · DSP | XDoG acotado, tensor `2×2`, RK2, *paper tooth* 3 octavas, mallas curvas 3D, ruido rosa filtrado |
| **13 · JellyCut 3D** | Mecánica de Medios Continuos · Óptica Física · Combinatoria · Acústica / DSP | Incompresibilidad (`inversesqrt`), deflexión cuadrática, Fresnel + SSS Beer–Lambert, subdivisión `2ⁿ`, audio húmedo |
| **14 · LaserEtch 3D** | Termodinámica Discreta · Cálculo / Sobel · Geometría CNC · Acústica / DSP | Enfriamiento exponencial de brasa, PWM `√burn`, barrido boustrophedon, ablación inversa y zumbido/chispa ASMR |
| **15 · MarbleDrop 3D** | Probabilidad (Galton) · Cinemática Parabólica · Acústica Modal | Trayectorias inversas deterministas por tramos, rebote amortiguado, síntesis modal pentatónica cristal/acero |
| **16 · BrickMosaic 3D** | Aprendizaje No Supervisado · Teoría del Color · Física Térmica | **k-means++** (WASM) + tramado (`dither.ts`), ola de fusión Perler, brillo prismático octagonal |
| **17 · PinArt 3D** | Cálculo de Imágenes · Física Oscilatoria · Óptica PBR | *Heightmap* + realce Sobel, oscilador subamortiguado por pin, ondas radiales/diagonales y shader neón |
| **18 · VoronoiGlass** | Geometría Computacional · Algoritmos Paralelos GPU · Óptica | **Jump Flood Algorithm (JFA)** `O(log N)` empaquetado en `RGBA8`, bisectriz perpendicular, mitosis Sobel |
| **19 · ScratchBoard 3D** | Cálculo Multivariable · EDO · Óptica Iridiscente · DSP | XDoG (`B_3 − 0.98 B_1`) + tensor `2×2` (WASM), trazado RK2, sustracción `destination-out` sobre foil PBR |

Bloques matemáticos transversales implementados en [`frontend/src/shared/lab/dither.ts`](./frontend/src/shared/lab/dither.ts) y [`frontend/src/shared/imageFraming.ts`](./frontend/src/shared/imageFraming.ts).

- **Colorimetría y cuantización** (referencias base): [ITU-R BT.601 / BT.709], [IEC 61966-2-1], [Floyd & Steinberg, 1976], [Bayer, 1973] y [Arthur & Vassilvitskii, 2007]; ver la sección [Referencias bibliográficas y fuentes](#referencias-bibliográficas-y-fuentes).

### 1. Luminancia perceptual y transferencia de color

- **Materia**: Colorimetría / Álgebra Lineal (combinaciones convexas) y Análisis Real (función a trozos).
- **Tema específico**: Funcionales lineales de luminancia (`Rec. 601` / `Rec. 709`) y curva gamma electro-óptica IEC 61966-2-1.

Los tres coeficientes de luminancia forman una **combinación convexa** (suman `1.0`) que pondera la sensibilidad diferencial de los conos humanos (M > L > S): el ojo distingue más matices en verde (`58.7–71.5%`) que en rojo (`21.3–29.9%`) o azul (`7.2–11.4%`).

- **Rec. 601** (empleada en `PaintStroke`, `StringArt`, `RubikCube`, `MatrixASCII` y `PencilSketch 3D`):

$$
L_{601} = 0.299\,R + 0.587\,G + 0.114\,B
$$

- **Rec. 709** (empleada en `DiceMosaic` sobre espacio lineal):

$$
L_{709} = 0.2126\,R + 0.7152\,G + 0.0722\,B
$$

- **Transferencia lineal → sRGB (IEC 61966-2-1)** (`linearToSrgb`): los monitores no responden de forma lineal al voltaje ni el ojo percibe la luz linealmente (ley de Weber–Fechner). La función une un tramo lineal cerca de cero (evita pendiente infinita en `c = 0`) con una ley de potencia `1 / 2.4` continua en `c = 0.0031308`:

$$
\mathrm{sRGB}(c) = \begin{cases}
12.92\,c, & c \le 0.0031308 \\
1.055\,c^{1/2.4} - 0.055, & c > 0.0031308
\end{cases}
$$

### 2. Distancia cromática perceptual *redmean*

- **Materia**: Álgebra Lineal / Espacios Métricos.
- **Tema específico**: Norma euclidiana ponderada dependiente de la media roja (*métrica redmean*).

En el cubo RGB estándar, dos tonos igualmente separados por distancia euclidiana pueden verse muy distintos para el ojo humano (especialmente en piel y sombras). *Redmean* aproxima la métrica perceptual de CIELAB manteniendo una evaluación algebraica directa en tres sumas y tres multiplicaciones:

$$
d^2(\mathbf{c}_1, \mathbf{c}_2) = \left(2 + \frac{\bar{r}}{256}\right)\Delta R^2 + 4\,\Delta G^2 + \left(2 + \frac{255 - \bar{r}}{256}\right)\Delta B^2, \qquad \bar{r} = \frac{R_1 + R_2}{2}
$$

Cuando los colores tienen poca componente roja (`r̄ ≈ 0`), el peso en azul sube a `~3.0` y el rojo baja a `2.0`; cuando son cálidos (`r̄ ≈ 255`), se invierte. El canal verde domina siempre con peso `4.0`.

### 3. Recorte automático de fondo por *flood-fill* (`imageFraming.ts`)

- **Materia**: Teoría de Grafos y Geometría Discreta (malla entera `ℤ²` con vecindad-4).
- **Tema específico**: Búsqueda en anchura (**BFS**) por bola euclidiana en `ℝ³` (espacio RGB).

La imagen se modela como un grafo no dirigido donde cada píxel es un vértice conectado a sus 4 vecinos ortogonales (arriba, abajo, izquierda, derecha). Dos vértices pertenecen a la misma componente de fondo si el color del píxel cae dentro de la bola cerrada de radio `τ` centrada en el color semilla `(R₀, G₀, B₀)`:

$$
(R - R_0)^2 + (G - G_0)^2 + (B - B_0)^2 \le \tau^2, \qquad \tau = \max(8,\, \mathrm{bgTol})
$$

1. **Recorte de márgenes transparentes**: elimina filas/columnas perimetrales donde `α ≤ 12`.
2. **Detección automática de fondo**: muestrea las 4 esquinas y borde perimetral buscando coincidencias con radio euclidiano RGB `‖c₁ − c₂‖₂ < 24`.
3. **Expansión BFS** (con aceleración Rust/WASM `bg_flood_fill`, `1.88×`): recorre una sola vez cada vértice (`O(W · H)`) en tiempo y memoria. En modo `remove_holes`, también evalúa semillas interiores capturadas con cuentagotas.

### 4. Los 11 algoritmos de cuantización y tramado (`dither.ts`)

- **Materia**: Análisis Numérico, Procesamiento Digital de Imágenes y Teoría de Aproximación.
- **Tema específico**: Cuantización vectorial, *halftoning* ordenado con matrices umbral recursivas (**Bayer `2×2 / 4×4 / 8×8`**), ruido blanco estocástico y difusión discreta de error (**Floyd–Steinberg**, **Atkinson**, **Stucki**, **Burkes** y **Sierra Lite**).

Al reducir una fotografía de `16.7 millones` de colores a una paleta discreta de `k = 6–12` tonos aparecen bandas artificiales (*posterización*). El tramado (*dithering*) sustituye el error de cuantización de cada píxel por modulación espacial de alta frecuencia que el ojo promedia localmente (filtro pasa-bajas retinal). Compartidos entre `DiceMosaic 3D`, `RubikCube 3D` y el efecto `Dither` de `MatrixASCII`:

1. **Color más cercano (`closest`)**: proyección directa al índice `i` que minimiza `d²(c, pᵢ)` sin propagar residuo.
2. **Gradiente tonal (`gradient`)**: ordena la paleta por `L₆₀₁`, normaliza la luminancia entre percentiles `p04` y `p96` (elimina *outliers* de ruido extremo) y mapea uniformemente al índice `⌊t · k⌋`.
3. **Tramado ordenado Bayer `4×4` (`ordered`)**: matriz umbral periódica sin propagación de estado (paralelizable por píxel). Suma `b(x,y) = (M[x mod 4, y mod 4] − 8.5) · ρ` con `ρ = 1.4 + 4.2 · g`:

$$
M_{4\times 4} = \begin{bmatrix}
1 & 9 & 3 & 11 \\
13 & 5 & 15 & 7 \\
4 & 12 & 2 & 10 \\
16 & 8 & 14 & 6
\end{bmatrix}
$$

4. **Difusión Floyd–Steinberg (`error_diffusion`)**: algoritmo causal en orden de barrido que conserva la energía total del error (`7 + 3 + 5 + 1 = 16`, factor clásico `1/16 = 0.0625`; en la suite escalado por `ratio = 0.024 + 0.036 · g` para regular grano):

$$
K_{\mathrm{FS}} = \mathrm{ratio} \cdot \begin{bmatrix}
\cdot & \star & 7 \\
3 & 5 & 1
\end{bmatrix}
$$

5. **Difusión Atkinson (`atkinson`)**: distribuye solo `6/8` del residuo en 6 vecinos (`ratio = 0.08 + 0.075 · g`; variante clásica `1/8 = 0.125`) y descarta deliberadamente `2/8` para evitar saturación en zonas muy claras u oscuras:

$$
K_{\mathrm{Atk}} = \mathrm{ratio} \cdot \begin{bmatrix}
\cdot & \star & 1 & 1 \\
1 & 1 & 1 & \cdot \\
\cdot & 1 & \cdot & \cdot
\end{bmatrix}
$$

### 5. Curvas de interpolación y ángulos mínimos

- **Materia**: Cálculo / Análisis Numérico y Topología Diferencial elemental.
- **Tema específico**: Polinomios cúbicos de Hermite con derivada nula en extremos (`s'(0) = s'(1) = 0`) y distancia geodésica en el grupo circular `S¹ = ℝ / 2πℤ`.

- **Smoothstep cúbico de Hermite** (cuchillo 3D, cámaras, shaders): único polinomio cúbico que cumple `s(0) = 0`, `s(1) = 1`, `s'(0) = 0` y `s'(1) = 0`, logrando arranques y frenados suaves (clase `C¹`):

$$
s(t) = t^2(3 - 2t), \qquad t = \mathrm{clamp}(x,\, 0,\, 1)
$$

- **Geodésica angular mínima en `S¹`**: interpolar linealmente entre `355°` y `5°` produciría una vuelta entera de `-350°`. Reducir la diferencia al intervalo `[-π, π]` selecciona siempre el arco más corto (`+10°`):

$$
\Delta\theta = \big((\theta_b - \theta_a + \pi) \bmod 2\pi\big) - \pi, \qquad \theta(t) = \theta_a + s(t)\,\Delta\theta
$$

### 6. Estabilidad numérica y guardas matemáticas

- **Materia**: Análisis Numérico en punto flotante (IEEE 754), Álgebra de Permutaciones y Seguridad de Intérpretes.
- **Tema específico**: Saneamiento de valores no finitos, presupuestos de recursión en AST, invariantes de grupo en `S_n` y restricciones de contacto rígido.

1. **Saneamiento IEEE 754 en kernels numéricos** ([`prism-core/src/filters.rs`](./prism-core/src/filters.rs), [`prismCore.ts`](./frontend/src/shared/wasm/prismCore.ts)): los buffers de entrada pasan por `sanitize_finite` antes de convoluciones (`box_blur_sep`, `unsharp_3x3`) y los wrappers JS validan `Number.isFinite(...)`, dimensiones estrictas y potencias de 2 antes de reservar memoria lineal WASM, evitando que un `NaN` contamine toda una fila/imagen o dispare un *trap* en `panic = "abort"`.
2. **Evaluación acotada de fórmulas en `SoundFunc`** ([`mathParser.ts`](./frontend/src/studies/soundfunc/engine/mathParser.ts)): el analizador descendente recursivo admite `atan2`, funciones por tramos (`piecewise`) y cadenas comparativas (`cmpChain`), pero preserva identificadores declarados (`declaredVars`) frente a la inserción de multiplicación implícita, bloquea llamadas desconocidas y corta la evaluación con un presupuesto máximo de **`8,000` operaciones** por muestra (cero `eval` ni `new Function`).
3. **Invariantes algebraicas en `RubikCube 3D`**: cada giro discreto de `90°` de cara/capa en `rotateFaces90InPlace` está verificado como biyección exacta sobre el espacio de stickers, cumpliendo las identidades de grupo $S \cdot S^{-1} = I$ y $S^4 = I$, además de marcar de forma exacta la máscara `dirtyMask` para subir a GPU solo las `DataTexture` modificadas.
4. **Invariante de no interpenetración en `DominoMosaic 3D`**: la cadena física aplica sujeción de contacto cuerpo rígido (`contact clamp`) sobre las fichas iniciadoras para impedir que una ficha inclinada atraviese la cara de su vecina durante el colapso.

---

## Documentación por laboratorio

Cada estudio está documentado de manera independiente y abierta, con etiquetas de motor/algoritmo, captura real del build, flujo interno, **ecuaciones exactas del código fuente**, parámetros y rangos reales.

---

### 01 · Fourier Studio

<p>
  <img src="https://img.shields.io/badge/Ruta-%23fourier-4db2ff?style=flat-square" alt="Ruta #fourier" />
  <img src="https://img.shields.io/badge/Categor%C3%ADa-Math%20%26%20Code-334155?style=flat-square" alt="Math & Code" />
  <img src="https://img.shields.io/badge/Entrada-Imagen-1e293b?style=flat-square" alt="Entrada Imagen" />
  <img src="https://img.shields.io/badge/Motor-Canvas%202D-0f172a?style=flat-square" alt="Canvas 2D" />
  <img src="https://img.shields.io/badge/Algoritmo-FFT%20Radix--2%20%2B%20TSP-4db2ff?style=flat-square" alt="FFT Radix-2 + TSP" />
  <img src="https://img.shields.io/badge/Complejidad-O(N%20log%20N)-0284c7?style=flat-square" alt="O(N log N)" />
  <img src="https://img.shields.io/badge/Audio-Web%20Audio%20Sint%C3%A9tico-10b981?style=flat-square" alt="Web Audio" />
</p>

<img src="./docs/screenshots/lab-fourier.jpg" alt="Fourier Studio trazando la Torre Eiffel real con 6,717 epiciclos en iteración 5 de 5 (98.1% de fidelidad) y fórmula compleja" width="100%" />

```mermaid
flowchart LR
    A["Imagen / Silueta"] --> B["Recorte fondo + Bordes"]
    B --> C["Unión TSP + Inversión"]
    C --> D["Remuestreo N = 2^m"]
    D --> E["FFT Radix-2 (Cooley-Tukey)"]
    E --> F["Orden |c_k| + Filtro Energía"]
    F --> G["Epiciclos 2D / Ondas 1D + Audio"]
```

#### Cómo funciona por dentro

Extrae contornos cerrados desde la imagen (recorte de fondo + detector de bordes con histéresis), los encadena con heurística voraz *Traveling Salesperson Problem* (**TSP**) eligiendo si conviene invertir la dirección de cada segmento, remuestrea por longitud de arco a una potencia de 2 (`N = 2ᵐ`; hasta `8,192` muestras en modo denso) y ejecuta una **FFT compleja iterativa in-place** (`fftRadix2`) acelerada en Rust/WASM (`2.61×`). La animación reconstruye la silueta sumando epiciclos rotatorios ordenados por amplitud descendente en modo progresivo (`2–5` etapas) o simultáneo, y también ofrece un modo de **Ondas de señal 1D**.

#### Fundamento matemático — Serie 2D y mariposa Cooley–Tukey ([`fourierMath.ts`](./frontend/src/studies/fourier/engine/fourierMath.ts))

- **Disciplinas / Materias**: Análisis Matemático (Análisis Armónico) · Análisis Complejo · Álgebra Lineal · Análisis Numérico · Optimización Combinatoria / Teoría de Grafos.
- **Temas específicos**: Transformada Discreta de Fourier (**DFT**), factorización *divide-and-conquer* de **Cooley–Tukey (Radix-2)** con permutación *bit-reversal*, raíces primitivas de la unidad en `ℂ`, producto interno y base ortogonal en `ℂᴺ`, **teorema de Parseval** y heurística voraz para el Problema del Agente Viajero (**TSP**).

**De dónde viene y por qué funciona**: en el espacio vectorial complejo `ℂᴺ`, las exponenciales discretas `e^(i 2π k n / N)` constituyen una **base ortogonal**. Calcular el coeficiente `c_k` equivale exactamente a proyectar el contorno cerrado `z_n = x_n + i y_n` sobre el `k`-ésimo vector de esa base mediante producto interno. En el plano complejo, multiplicar por `e^(i k t)` rota el vector `c_k` a velocidad angular `k` sin cambiar su longitud: de ahí nacen los **epiciclos** encadenados punta con cola.

La factorización **Cooley–Tukey Radix-2** divide recursivamente una DFT de tamaño `N` en subproblemas pares e impares, reduciendo el costo aritmético de `O(N²)` (`~67 millones` de operaciones para `N = 8,192`) a `O(N log₂ N)` (`~106 mil` operaciones). Cada *mariposa* combina dos entradas con la raíz primitiva `W_L = e^(± i 2π / L)`:

$$
u = X[i+j], \qquad v = W_L^j \cdot X[i+j+L/2], \qquad \begin{cases} X[i+j] \leftarrow u + v \\ X[i+j+L/2] \leftarrow u - v \end{cases}
$$

Al normalizar por `N` y doblar los índices a frecuencias centradas `k ∈ [-N/2, N/2]` (las frecuencias altas positivas y negativas representan giros en sentido antihorario y horario respectivamente):

$$
c_k = \frac{1}{N}\sum_{n=0}^{N-1} z_n\,e^{-i\,\frac{2\pi k n}{N}}, \qquad |c_k| = \sqrt{\Re(c_k)^2 + \Im(c_k)^2}, \qquad \phi_k = \mathrm{atan2}\!\big(\Im(c_k),\,\Re(c_k)\big)
$$

Separando la componente continua DC (`c₀`, centroide geométrico del contorno) y reteniendo el subconjunto `K` de armónicos AC de mayor magnitud, la **fidelidad energética** —respaldada por la **identidad de Parseval**, que conserva la norma `L²` al cambiar de base temporal a frecuencial— y la reconstrucción parcial son:

$$
E_{\text{retenida}}(\%) = \frac{\sum_{k \in K} |c_k|^2}{\sum_{k \neq 0} |c_k|^2} \times 100, \qquad z(t) = c_0 + \sum_{k \in K} c_k\,e^{i k t}
$$

**Variables y compromisos numéricos:**

| Elemento | Rol matemático | Detalle / caso límite en el motor |
| :--- | :--- | :--- |
| `c₀` | Offset DC (promedio) | Fija el anclaje central de la figura; se excluye del denominador de energía AC |
| `|c_k|, φ_k` | Radio y fase del epiciclo `k` | Se ordenan por amplitud descendente para que los rasgos grandes aparezcan primero |
| Histéresis TSP | `costFlip + 0.25 < costKeep` | Evita alternar inversiones inestables en segmentos simétricos |
| `fft_radix2` | Núcleo `f64` en Rust/WASM | Precisión doble IEEE-754; error inverso medido `< 1e-11` |

#### Fundamento matemático — Las 5 series de Fourier 1D exactas ([`waveRenderer.ts`](./frontend/src/studies/fourier/engine/waveRenderer.ts))

En el modo **Ondas de señal**, las curvas salen de la **expansión en serie trigonométrica de funciones periódicas** en `L²[-π, π]`. La tasa de decaimiento de los coeficientes depende directamente de la **suavidad (regularidad)** de la señal: las ondas con saltos discontinuos (*cuadrada*, *sierra*, *pulsos*) decaen lentamente como `O(1/k)` y muestran el clásico sobreimpulso de `~9%` (**fenómeno de Gibbs**); las ondas continuas con derivada discontinua en esquinas (*triangular*, *senoidal rectificada*) decaen como `O(1/k²)` y convergen mucho más rápido.

| Señal | Fórmula exacta implementada en `buildWaveHarmonics` | Decaimiento |
| :--- | :--- | :---: |
| **Onda cuadrada** | $f(t) = \dfrac{4}{\pi}\displaystyle\sum_{m=1}^{N}\frac{\sin\!\big((2m-1)t\big)}{2m-1}$ | `O(1/k)` (Gibbs) |
| **Diente de sierra** | $f(t) = \dfrac{2}{\pi}\displaystyle\sum_{k=1}^{N}\frac{(-1)^{k+1}}{k}\sin(kt)$ | `O(1/k)` (Gibbs) |
| **Onda triangular** | $f(t) = \dfrac{8}{\pi^2}\displaystyle\sum_{m=1}^{N}\frac{(-1)^{m+1}}{(2m-1)^2}\sin\!\big((2m-1)t\big)$ | `O(1/k²)` |
| **Tren de pulsos** (`D = 0.24`) | $f(t) = \displaystyle\sum_{k=1}^{N}\frac{2}{k\pi}\sin(k\pi D)\cos(kt)$ | `O(1/k)` (Gibbs) |
| **Senoidal rectificada** | $f(t) = \dfrac{2}{\pi} - \dfrac{4}{\pi}\displaystyle\sum_{k=1}^{N}\frac{\cos(2kt)}{4k^2 - 1}$ | `O(1/k²)` |
| **Señal de imagen 2D** | Toma los `N` armónicos AC dominantes de `imageArms[0]` normalizados a la suma de los 4 mayores | Empírico |

**Parámetros y rangos reales**
- `traceMode`: `single` (1 trazo TSP, hasta `8,192` pasos) o multibrazo (`2–48` brazos).
- `edgeDetail`: `10%–100%` · `harmonicsPct`: `1%–100%` · `strokeWidth`: `6–60` (`8–45` en ondas) · `fillAlpha`: `0%–100%`.
- `progressive` (`2–5` etapas) / `simultaneous` (`100%`) · `bgTol`: `5–90` · `waveMaxHarmonics`: `1–60` · `speed`: `2–30`.
- **Timbres sintéticos**: `tiktok_crystal`, `soft_harmonic`, `digital_pulse`.

**Consejo técnico**: en retratos o imágenes complejas, baja `edgeDetail` a `50–65%` y activa `remove_holes` para logotipos con interiores cerrados.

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

<img src="./docs/screenshots/lab-pixelcut.jpg" alt="PixelCut 3D completado sobre fotografía real de tigre de Bengala con 254 cortes y 16,384 píxeles en mesa de jardín" width="100%" />

#### Cómo funciona por dentro

Posiciona la fotografía sobre un bloque sólido 3D y lo subdivide ronda por ronda alternando planos de corte en los ejes `X` y `Z` mediante un cuchillo animado en `Three.js`. Cada ronda duplica la resolución visible (`1 → 2 → 4 → 8 → … → 16,384` bloques), promediando el color RGB real de cada subcelda, mientras un motor **Web Audio** dispara golpes ASMR sincronizados exactamente en el `34%` de cada corte (instante de impacto contra la mesa). Al final la cámara hace un acercamiento suave y centra el mosaico para el *reveal*.

#### Fundamento matemático ([`timelinePlanner.ts`](./frontend/src/studies/pixelcut/engine/timelinePlanner.ts) y [`audioSynth.ts`](./frontend/src/studies/pixelcut/engine/audioSynth.ts))

- **Disciplinas / Materias**: Combinatoria y Geometría Discreta · Cálculo (interpolación cúbica) · Topología elemental en `S¹` · Acústica y Procesamiento Digital de Señales (**DSP**) · Teoría de Números (aritmética modular).
- **Temas específicos**: Particionamiento binario diádico (`2ᵃ × 2ᵇ`), invariante combinatoria de cortes ortogonales en el plano, interpolación de **Hermite**, geodésica angular mínima en `S¹`, filtros digitales pasa-banda (*biquad*), síntesis sustractiva de ruido blanco y *pitch jitter* en `ℤ/16ℤ`.

**De dónde viene y por qué funciona**: si se parte un rectángulo mediante cortes rectos completos paralelos a los ejes, cada corte sobre `X` incrementa en `+1` el número de columnas y cada corte sobre `Z` incrementa en `+1` el número de filas. Por inducción matemática, llegar a una grilla diádica de `W = 2ᵃ` por `H = 2ᵇ` celdas requiere **exactamente** `C(W, H) = (W − 1) + (H − 1)` cortes, con independencia del orden en que se alternen las rondas:

$$
P = W \cdot H = 2^{a+b}, \qquad C(W, H) = (W - 1) + (H - 1), \qquad R = a + b \text{ rondas}
$$

**Ejemplo comprobable**: para el máximo `16,384 px` (`128 × 128`, es decir `a = 7, b = 7`), el total es `R = 14` rondas de duplicación y `C = (128 − 1) + (128 − 1) = 254` cortes exactos — el mismo número que muestra el contador en vivo (`254 CUTS`).

| Objetivo | Cuadrícula (`W × H`) | Rondas (`2ʳ`) | Cortes exactos `C(W,H)` |
| :---: | :---: | :---: | :---: |
| `64 px` | `8 × 8` | `6` | `14` |
| `128 px` | `16 × 8` | `7` | `22` |
| `256 px` | `16 × 16` | `8` | `30` |
| `512 px` | `32 × 16` | `9` | `46` |
| `1,024 px` | `32 × 32` | `10` | `62` |
| `2,048 px` | `64 × 32` | `11` | `94` |
| `4,096 px` | `64 × 64` | `12` | `126` |
| `8,192 px` | `128 × 64` | `13` | `190` |
| **`16,384 px`** | **`128 × 128`** | **`14`** | **`254`** |

**Cinemática en `S¹` y síntesis acústica DSP ASMR**:

- Cada corte recorre 4 poses clave (`start → chopBottom → sliceEnd → liftEnd`) interpoladas con **smoothstep cúbico de Hermite** para acelerar y desacelerar la hoja sin saltos bruscos de velocidad.
- La rotación `rotY` de la hoja al alternar de eje `X` a eje `Z` se evalúa mediante la geodésica mínima `lerpAngle` en `S¹`, evitando giros antinaturales de `270°` cuando basta girar `90°`.
- El sonido de cada impacto usa **síntesis sustractiva**: un buffer cacheado de ruido blanco (`0.4 s` en `WeakMap`) atraviesa un filtro pasa-banda con barrido exponencial de frecuencia (`1800 Hz → 5200 Hz` en `0.38 s`) que emula la fricción de la cuchilla abriendo el material, sumado a un *thock* subgrave cuya frecuencia decae exponencialmente hacia `48 Hz` en `0.065 s` (respuesta aproximada de una placa de madera).
- Un compresor `DynamicsCompressorNode` (`threshold = -10 dB`, `ratio = 5:1`) evita distorsión cuando los cortes finales se acumulan en ráfagas rápidas, y el *pitch jitter* determinista modula el tono entre `0.92×` y `1.07×` usando un generador congruencial `mod 16` (coprimo con `17`, recorre los 16 valores sin repetirse):

$$
j(i) = 0.92 + 0.01\cdot\big((17\,i) \bmod 16\big) \in [0.92,\, 1.07]
$$

**Opciones reales**: escenarios `garden_table`, `studio_clean`, `wood_studio`, `dark_marble`, `pastel_minimal`; materiales `clay_matte`, `soap_glossy`, `marble_stone`, `cake_velvet`; proporción del bloque `auto`, `1:1`, `3:4`, `4:5`, `4:3`, `16:9`; relleno `solid`, `gradient`, `blur`.

```mermaid
flowchart LR
  A["Imagen fuente"] --> B["Bloque 3D WebGL"]
  B --> C["Rondas ortogonales X / Z"]
  C --> D["Cuchillo Hermite + S1"]
  D --> E["Audio DSP ASMR en 34%"]
  E --> F["16,384 px / 254 cortes"]
```

---

### 03 · PaintStroke 3D

<p>
  <img src="https://img.shields.io/badge/Ruta-%23paintstroke-f97316?style=flat-square" alt="Ruta #paintstroke" />
  <img src="https://img.shields.io/badge/Categor%C3%ADa-Arte%20%26%20Sim-334155?style=flat-square" alt="Arte & Sim" />
  <img src="https://img.shields.io/badge/Entrada-Imagen-1e293b?style=flat-square" alt="Entrada Imagen" />
  <img src="https://img.shields.io/badge/Motor-Three.js%20%2B%20Canvas-0f172a?style=flat-square" alt="Three.js + Canvas" />
  <img src="https://img.shields.io/badge/Algoritmo-Hertzmann%20%2B%20Tensor%202D-f97316?style=flat-square" alt="Hertzmann + Tensor 2D" />
  <img src="https://img.shields.io/badge/PRNG-mulberry32%20Determinista-ea580c?style=flat-square" alt="mulberry32" />
  <img src="https://img.shields.io/badge/Grilla%20NN-24%C3%9724%20Espacial-c2410c?style=flat-square" alt="Grilla 24x24" />
</p>

<img src="./docs/screenshots/lab-paintstroke.jpg" alt="PaintStroke 3D pintando La joven de la perla de Vermeer con 6,314 pinceladas de óleo sobre caballete 3D" width="100%" />

#### Cómo funciona por dentro

Implementa un planificador pictórico multiescala inspirado en **Aaron Hertzmann** (SIGGRAPH 1998) que mantiene una simulación en memoria de un lienzo *offscreen*. En cada capa compara lo ya pintado contra la imagen objetivo estilizada, siembra trazos donde el error residual es mayor, curva cada pincelada siguiendo **Bézier cuadráticas** tangentes a los bordes (interrumpiendo el trazo cuando el color cambia bruscamente para no emborronar rasgos como ojos o labios) y finalmente reordena los miles de trazos minimizando el recorrido aéreo del pincel 3D sobre el caballete.

#### Fundamento matemático ([`painterEngine.ts`](./frontend/src/studies/paintstroke/engine/painterEngine.ts))

- **Disciplinas / Materias**: Cálculo Multivariable y Análisis Vectorial · Álgebra Lineal (teoría espectral de matrices simétricas) · Procesamiento Digital de Imágenes · Geometría Diferencial de Curvas · Probabilidad / Números Pseudoaleatorios · Estructuras de Datos Espaciales.
- **Temas específicos**: Convolución discreta 2D, operadores gaussiano y **Sobel**, **tensor de estructura de Harris–Förstner** (autovalores y autovectores en `ℝ²`), curvas **Bézier cuadráticas** sobre campo de direcciones, optimización residual voraz multiescala (**Hertzmann**), PRNG `mulberry32` y búsqueda de vecino más cercano (**NN**) con poda geométrica por cota inferior.

**1. Convolución discreta 2D (doble gaussiano `3×3` + Sobel)**

El ruido de alta frecuencia de una fotografía rompe las derivadas numéricas. Primero se suaviza la luminancia con dos pasadas del núcleo gaussiano discreto `K_G` y después se estiman las derivadas parciales `∂L/∂x` y `∂L/∂y` mediante los operadores separables de Sobel:

$$
K_G = \frac{1}{16}\begin{bmatrix}1&2&1\\2&4&2\\1&2&1\end{bmatrix}, \qquad
S_x = \begin{bmatrix}-1&0&1\\-2&0&2\\-1&0&1\end{bmatrix}, \qquad
S_y = \begin{bmatrix}-1&-2&-1\\0&0&0\\1&2&1\end{bmatrix}
$$

**2. Álgebra Lineal Espectral — Tensor de estructura de Harris–Förstner**

¿Cómo sabe el pincel *en qué dirección* pintar una mejilla o una curva del turbante? Si promediáramos directamente `(g_x, g_y)`, bordes opuestos se cancelarían entre sí. En su lugar se promedia el **producto exterior** del gradiente, construyendo una matriz real simétrica semidefinida positiva `2×2`:

$$
J = \overline{\nabla L\,\nabla L^\top} = \begin{pmatrix}\overline{g_x^2} & \overline{g_x g_y}\\ \overline{g_x g_y} & \overline{g_y^2}\end{pmatrix}
$$

Por el **teorema espectral**, `J` tiene autovalores reales `λ_max ≥ λ_min ≥ 0` y autovectores ortogonales: el de `λ_max` apunta a través del borde y el de **`λ_min`** apunta **a lo largo del contorno** (la dirección natural de una pincelada). Usando la identidad trigonométrica de ángulo doble sobre `d = g_y² − g_x²` y `c = −2 g_x g_y` suavizados, el ángulo tangente y la anisotropía del borde se obtienen en forma cerrada sin factorización iterativa:

$$
\|\nabla L\| = \sqrt{g_x^2 + g_y^2}, \qquad \mathrm{coherencia} = \sqrt{d^2 + c^2} = \lambda_{\max} - \lambda_{\min}, \qquad \theta(x, y) = \frac{1}{2}\mathrm{atan2}(c,\, d)
$$

Si `coherencia > 0.0022`, el trazo abraza el contorno real (`θ`); en regiones planas sin borde (fondos lisos), usa un campo fluido sintético `θ₀(x, y) = 0.42 + 0.55 · sin(0.015x + 0.012y)` para dar movimiento pictórico. Todo el cálculo corre en Rust/WASM (`paint_gradient_field`, **`6.97×`** más rápido que JS).

**3. Optimización residual multiescala (`maxColorDrift`)**

Inspirado en la técnica académica del óleo (*bloqueo → forma → detalle*), el motor ejecuta pasadas progresivas que reducen el radio del pincel y la tolerancia máxima de deriva cromática entre el inicio del trazo y la imagen objetivo (`paint_error_buf`, **`2.07×`** en WASM):

$$
\mathrm{maxColorDrift}: \quad 92 \;\to\; 54 \;\to\; 38 \;\to\; 28 \;\to\; 20 \;\to\; 15 \text{ (Etapa 5B)}
$$

Un valor de `92` permite brochazos largos en fondos y sombras; `15` en la Etapa 5B obliga al pincel fino a detenerse exactamente en bordes de pupilas, pestañas y reflejos.

**4. PRNG determinista y búsqueda espacial `24×24`**

- **`mulberry32`** (semilla `1337 + 17w + 31h`, incremento `0x6d2b79f5`) garantiza determinismo absoluto: mover la barra de tiempo (*scrub*) o exportar a `1080p` produce exactamente los mismos `6,314` trazos.
- **Ordenamiento de vecino más cercano (NN)** (`paint_nn_order`): distribuye los trazos en una grilla espacial `24×24` y expande anillos concéntricos de radio `r`. Por desigualdad triangular, si la mejor distancia al cuadrado ya es menor o igual a la frontera mínima del siguiente anillo, la búsqueda poda exactamente sin perder optimalidad:

$$
d_{\text{best}}^2 \le \left(\frac{r - 1}{24}\right)^2 \quad \Longrightarrow \quad \text{detener expansión}
$$

**Parámetros reales**: estilos `oil_impasto`, `watercolor`, `acrylic_bold`, `charcoal_sketch`; orden `layers`, `progressive`, `sweep`, `palette` (5 cubetas tonales en `L_601/255` con cortes `0.22, 0.44, 0.66, 0.84`); detalle `fast`, `medium` *(recomendado)*, `high`, `ultra`; escenarios `art_studio`, `warm_atelier`, `clean_gallery`, `dark_studio`; audio `canvas_brush`, `watercolor_soft`, `impasto_palette`, `charcoal_dry`.

```mermaid
flowchart LR
  A["Imagen fuente"] --> B["Tensor estructural (WASM)"]
  B --> C["Residual multiescala"]
  C --> D["Mulberry32 + grilla NN 24x24"]
  D --> E["Caballete 3D + pincel animado"]
```

---

### 04 · SoundFunc

<p>
  <img src="https://img.shields.io/badge/Ruta-%23soundfunc-10b981?style=flat-square" alt="Ruta #soundfunc" />
  <img src="https://img.shields.io/badge/Categor%C3%ADa-Math%20%26%20Code-334155?style=flat-square" alt="Math & Code" />
  <img src="https://img.shields.io/badge/Entrada-Audio%20%7C%20MIDI%20%7C%20F%C3%B3rmula-1e293b?style=flat-square" alt="Audio MIDI Fórmula" />
  <img src="https://img.shields.io/badge/Algoritmo-YIN%20Pitch%20%2B%20AST-10b981?style=flat-square" alt="YIN + AST" />
  <img src="https://img.shields.io/badge/Rango-MIDI%2024%E2%80%93108-059669?style=flat-square" alt="MIDI 24-108" />
  <img src="https://img.shields.io/badge/Funciones%20AST-28%20built--ins-047857?style=flat-square" alt="28 funciones AST" />
  <img src="https://img.shields.io/badge/Export-WAV%2048%20kHz-065f46?style=flat-square" alt="WAV 48 kHz" />
</p>

<img src="./docs/screenshots/lab-soundfunc.jpg" alt="SoundFunc mostrando la gráfica cartesiana y ecuaciones piecewise sincronizadas a 93.9 BPM" width="100%" />

#### Cómo funciona por dentro

Analiza audio (MP3/WAV/M4A/MP4, captura de pestaña hasta `24 s`, o clips locales de YouTube vía `iniciar.py`/Vite) y archivos `.mid`, separa dos pistas monofónicas (**melodía** y **bajo**), estima el **BPM**, cuantiza cada altura a una escala musical y compila la partitura en **ecuaciones `piecewise` estilo Desmos** que se grafican y resaltan en vivo al compás del audio. Incorpora un **Piano Roll** interactivo dinámico (`MIDI 24–108`) y un editor de **Fórmula Libre** con evaluación segura por AST.

#### Fundamento matemático — Pitch YIN, Temperamento Igual y Tempo ([`audioAnalyzer.ts`](./frontend/src/studies/soundfunc/engine/audioAnalyzer.ts))

- **Disciplinas / Materias**: Procesamiento Digital de Señales (**DSP**) · Análisis Numérico · Teoría Musical Matemática · Probabilidad y Estadística · Cálculo a Trozos y Aritmética Modular · Teoría de Lenguajes Formales y Compiladores.
- **Temas específicos**: Estimador de frecuencia fundamental **YIN** (diferencia media acumulativa normalizada **CMND**), interpolación parabólica de **Lagrange** en 3 puntos, escala logarítmica de **temperamento igual (`12-TET`)**, prior bayesiano gaussiano para tempo (**MAP**), funciones definidas a trozos (`piecewise`), envolventes exponenciales de primer orden, aritmética modular y gramática libre de contexto (**AST** por descenso recursivo).

**1. Detección de altura fundamental `f₀` con YIN (`yin_detect_pitch` en Rust/WASM)**

Una señal periódica de periodo `T₀ = f_s / f₀` cumple `s[t+j] ≈ s[t+j+τ]` cuando el retardo `τ` coincide con `T₀`. La autocorrelación cruda se sesga hacia retardos largos y subarmónicos; YIN resuelve ambos problemas calculando la **diferencia cuadrática** `d_t(τ)`, normalizándola por su **media acumulada** `d'_t(τ)` (**CMND**) y refinando el mínimo discreto a resolución submuestra mediante la parábola única que pasa por los 3 puntos `(τ−1, s₀), (τ, s₁), (τ+1, s₂)`:

$$
d_t(\tau) = \sum_{j=0}^{W-1}\big(s_{t+j} - s_{t+j+\tau}\big)^2, \qquad d'_t(\tau) = \frac{\tau\, d_t(\tau)}{\sum_{j=1}^{\tau} d_t(j)}, \qquad \hat{\tau} = \tau + \frac{s_2 - s_0}{2(2s_1 - s_2 - s_0)}
$$

Se emplean ventanas de `~36 ms` para melodía (mayor resolución temporal en pasajes rápidos) y `~55 ms` para bajo (al menos dos periodos completos en notas graves). La frecuencia fundamental es `f₀ = f_s / τ̂`.

**2. Escala logarítmica musical (`12-TET`) y prior gaussiano de tempo**

La percepción humana del tono es **logarítmica**: duplicar la frecuencia equivale siempre a subir una octava (`12` semitonos, razón `2^(1/12)` por semitono). Con el estándar de concierto `A4 = 440 Hz → MIDI 69`, el mapeo y la estimación de tempo por autocorrelación ponderada en `BPM ∈ [68, 168]` cumplen:

$$
m = \mathrm{round}\!\left(69 + 12\log_2\!\frac{f_0}{440}\right), \qquad w(\mathrm{BPM}) = \exp\!\left(-\left(\frac{\mathrm{BPM}-108}{48}\right)^2\right), \qquad \Delta t_{\text{paso}} = \frac{60}{\mathrm{BPM}\cdot s_{\text{beat}}}
$$

El factor gaussiano `w(BPM)` centrado en `108 BPM` (`σ = 48`) actúa como **regularizador MAP** (*Maximum A Posteriori*): penaliza suavemente errores típicos de doble o medio tiempo (`½×` / `2×`), por ejemplo confundir un pulso de `94 BPM` con `188 BPM` o `47 BPM`.

#### Ecuaciones generadas por el compilador (`formulaCompiler.ts`)

- **Melodía `y`** con envolvente de decaimiento exponencial de primer orden (imita la caída rápida de energía de una cuerda pulsada o synth pluck; `v = mod(steps, 1)`, compuerta `v < 0.81` para dejar respiro entre notas):

$$
y(x) = \frac{1}{s_y}\cdot \begin{cases}
M(k) - \delta + 1.1\,e^{-18\,v}, & M(k) > 0 \;\land\; v < 0.81 \\
\mathrm{undef}\;(0/0), & \text{en otro caso}
\end{cases}
$$

- **Bajo `y₂`** agrupado en tramos sostenidos de duración `gate = 0.91 · Δm`:

$$
y_2(x) = \frac{1}{s_y}\cdot \begin{cases}
-B - \delta + (B + 8.858)\,e^{-8\,t}, & t < \mathrm{gate}(m) \\
\mathrm{undef}\;(0/0), & \text{en otro caso}
\end{cases}
$$

- **Batería sintetizada matemáticamente** (`groove` y `drop`), donde cada golpe se expresa como una curva continua evaluable en la misma gráfica cartesiana:

$$
\mathrm{Kick}(u) = \frac{-15 + 22\,e^{-9u}}{7.79}, \qquad \mathrm{Snare}(u) = \frac{2 + 5.5\,e^{-10u} + 2.6\sin(85\pi u)}{7.79}, \qquad \mathrm{Hat}(u) = \frac{18.5 + 2.4\sin(150\pi u)}{7.79}
$$

#### Síntesis DSP Web Audio y Parser AST seguro

- **Síntesis (`synthEngine.ts`)**: compresor maestro (`threshold = -12 dB`, `knee = 10`, `ratio = 4:1`, ganancia `0.95`), Kick senoidal con barrido `145 Hz → 42 Hz` en `0.14 s` y Snare híbrido (ruido HPF `1200 Hz` + cuerpo triangular `195 → 98 Hz`).
- **Compilador / Parser AST (`mathParser.ts`)**: parser de **descenso recursivo** puro que construye un árbol sintáctico abstracto sin `eval` ni `new Function`, con tope de `8,000` evaluaciones contra bucles o expresiones patológicas. Incluye **28 funciones integradas** (+ `piecewise`): `sin`, `cos`, `tan`, `sec`, `csc`, `cot`, `asin`, `acos`, `atan`, `atan2`, `sinh`, `cosh`, `tanh`, `exp`, `ln`, `log`, `log2`, `log10`, `sqrt`, `cbrt`, `abs`, `sign`, `floor`, `ceil`, `round`, `mod`, `min`, `max` (más las constantes `pi`, `e`, `tau` y `phi`).
- **Presets reales**: 4 musicales (`Dreamy Synth`, `Cosmic Clockwork`, `Midnight Piano`, `Neon 8-Bit`) y 5 de Fórmula Libre (`Drop + Batería`, `tan(x³/20)`, `2sin·cos`, `Sub Láser`, `Escalera Fibonacci`). Exportación adicional a **WAV estéreo `48 kHz`**.

```mermaid
flowchart LR
  A["Audio / MIDI / Formula"] --> B["Parser AST sin eval"]
  B --> C["Compilador y/y2 + bateria"]
  C --> D["Graficador 2D cartesiano"]
  C --> E["Sintesis DSP + WAV 48 kHz"]
```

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

<img src="./docs/screenshots/lab-macromural.jpg" alt="MacroMural 3D: La gran ola de Kanagawa de Hokusai proyectada anamórficamente sobre 11,926 casas en ladera 3D" width="100%" />

#### Cómo funciona por dentro

Modela una ladera inspirada en la Sierra de Guadalupe con hasta **`~16,000` viviendas instanciadas** en `InstancedMesh` (muros, azoteas, techos de lámina, tabique y tinacos), vegetación, un mapa de entorno equirectangular sintético (`128×64`) para reflejos ambientales y cielo con nubes animadas. La fotografía se proyecta **anamórficamente** desde una cámara maestra fija (*sweet spot*): en vistas laterales o aéreas la imagen se desarma a lo largo del relieve, y cuando la órbita vuelve al punto focal la composición encaja al milímetro sobre fachadas y azoteas.

#### Fundamento matemático — Topografía multi-gaussiana y Geometría Proyectiva ([`scene3d.ts`](./frontend/src/studies/mural/engine/scene3d.ts))

- **Disciplinas / Materias**: Geometría Analítica y Superficies · Geometría Proyectiva (`ℙ³`) y Álgebra Lineal 3D · Grupos de Lie elementales (`SO(2)`) · Cálculo Multivariable · Coordenadas Esféricas.
- **Temas específicos**: Superposición de **gaussianas bivariadas elípticas** y armónicos trigonométricos (modelado procedural de relieve), **proyección anamórfica por matriz vista-proyección (`MVP`)** en coordenadas homogéneas, rotaciones planares `SO(2)` y parametrización esférica `(r, θ, φ)` de la cámara orbital.

**1. Superficie topográfica analítica `y(x, z)`**

La pendiente urbana de la ladera sigue una potencia `1.18` (más suave abajo y más empinada arriba) perturbada por tres ondas trigonométricas de frecuencias inconmensurables para romper la simetría artificial:

$$
y_{\text{base}}(x, z) = 12.2\cdot\mathrm{clamp}\!\left(\frac{29 - z}{48},\, 0,\, 1\right)^{1.18} + 0.52\sin(0.048x + 0.3) + 0.32\cos(0.09z - 0.03x) + 0.12\sin(0.14x + 0.13z)
$$

Hacia el horizonte (`z ∈ [-14, -25]`), se deforma lateralmente el eje `x` con `w_x = x + 1.4 · sin(0.19 z)` y se superponen 4 campanas gaussianas elípticas más 4 octavas de cañadas erosionadas `G(x, z)`:

$$
y_{\text{sierra}}(x, z) = \sum_{k=1}^{4} A_k \exp\!\left(-\left(\frac{w_x - x_k}{\sigma_{x,k}}\right)^2 - \left(\frac{z - z_k}{\sigma_{z,k}}\right)^2\right) + G(x, z)
$$

| Pico volcánico | Centro `(x_k, z_k)` | Ancho `(σ_{x,k}, σ_{z,k})` | Altura `A_k` |
| :--- | :---: | :---: | :---: |
| `mainPeak` | `(-5.0, -33.5)` | `(14.5, 11.8)` | `10.6` |
| `leftPeak` | `(-31.5, -34.5)` | `(12.5, 11.5)` | `9.8` |
| `rightRidge` | `(19.5, -33.0)` | `(21.0, 12.5)` | `5.8` |
| `farRPeak` | `(42.0, -35.0)` | `(14.0, 12.0)` | `4.5` |

**2. Proyección anamórfica en espacio proyectivo `ℙ³`**

Cada vértice de fachada en coordenadas de mundo `p = (x, y, z, 1)ᵀ ∈ ℙ³` obtiene sus coordenadas de textura `(u, v)` proyectándose con la matriz de la **cámara maestra** (`sweetCamera`), seguida de la división de perspectiva clásica (*perspective divide*):

$$
\mathbf{q} = P_{\text{sweet}}\,V_{\text{sweet}}\,\mathbf{p}, \qquad (u, v) = \frac{1}{2}\!\left(\frac{q_x}{q_w},\,\frac{q_y}{q_w}\right) + \frac{1}{2}
$$

Por invariancia proyectiva, dos casas situadas a `25 m` de diferencia en profundidad reciben el color exacto que les corresponde en el rayo visual que parte del centro focal `SWEET_CAM_POS = (0, 14.8, 56.0)` mirando a `LOOK_TARGET = (0, 8.9, -7.5)` (`FOV = 30.5°` en `16:9`, `45°` en `9:16`). Cualquier otro punto de vista rompe la colinealidad de los rayos y revela la ilusión óptica.

**3. Orientación `SO(2)` y órbita esférica**

- Cada vivienda rota alrededor del eje vertical `Y` con una matriz planar de `SO(2)` (`cos rotY`, `sin rotY`) para asentarse orgánicamente sobre las curvas de nivel del terreno.
- La trayectoria aérea en vivo parametriza la cámara en coordenadas esféricas alrededor del pivote `(x₀, y₀, z₀)`:

$$
x_c = x_0 + r\cos(\phi)\sin(\theta), \qquad y_c = y_0 + r\sin(\phi), \qquad z_c = z_0 + r\cos(\phi)\cos(\theta)
$$

**Parámetros reales**: escenarios `cdmx_hill`, `golden_sunset`, `night_city`, `coastal_hill`; cobertura `full_hill` / `hero_center`; modos `combo` (Órbita + Pintado), `orbit`, `paint`; densidad `medium (~8k)`, `dense (~12k)`, `ultra (~16k)`; audio `roller_soft`, `spray_mist`, `aerial_wind`.

```mermaid
flowchart LR
  A["Imagen fuente"] --> B["Terreno gaussiano + casas instanciadas"]
  B --> C["Proyeccion sweetCamera P3"]
  C --> D["Shader de pintado + recorte UV"]
  D --> E["Orbita esferica -> reveal alineado"]
```

---

### 06 · StringArt

<p>
  <img src="https://img.shields.io/badge/Ruta-%23stringart-eab308?style=flat-square" alt="Ruta #stringart" />
  <img src="https://img.shields.io/badge/Categor%C3%ADa-Arte%20%26%20Sim-334155?style=flat-square" alt="Arte & Sim" />
  <img src="https://img.shields.io/badge/Entrada-Imagen-1e293b?style=flat-square" alt="Entrada Imagen" />
  <img src="https://img.shields.io/badge/Motor-Canvas%202D%20Incremental-0f172a?style=flat-square" alt="Canvas 2D" />
  <img src="https://img.shields.io/badge/Algoritmo-Greedy%20%2B%20fjzll%20%2B%20Roy-eab308?style=flat-square" alt="Greedy fjzll Roy" />
  <img src="https://img.shields.io/badge/Cach%C3%A9-O(%CE%94%20cuerdas)%2Fframe-ca8a04?style=flat-square" alt="O(delta cuerdas)" />
</p>

<img src="./docs/screenshots/lab-stringart.jpg" alt="StringArt: retrato real de Nikola Tesla tejido en hilorama rectangular adaptado de 220 clavos y 3,600 cuerdas" width="100%" />

#### Cómo funciona por dentro

Construye un hilorama de hilo continuo sobre bastidor **rectangular adaptado**, circular o cuadrado. El cálculo voraz corre fuera del hilo principal mediante un **Web Worker inline (Blob)** ([`stringArtWorker.ts`](./frontend/src/studies/stringart/stringArtWorker.ts)) que invoca el kernel Rust/WASM con caché simétrico de cuerdas (`u16`, hasta **`3.64×`** más rápido que JS y con *fallback* transparente a TypeScript). La reproducción en vivo mantiene un lienzo caché incremental que únicamente dibuja las cuerdas nuevas (`O(Δ cuerdas)`).

#### Fundamento matemático ([`algorithm.ts`](./frontend/src/studies/stringart/algorithm.ts))

- **Disciplinas / Materias**: Optimización Combinatoria · Teoría de Grafos · Geometría Discreta / Computacional · Análisis Numérico · Estadística (*Kernel Weighting*).
- **Temas específicos**: Optimización voraz (*greedy*) con **lista tabú** sobre el grafo completo `K_N`, rasterización entera de segmentos (**algoritmo de Bresenham**), penalización sublineal de longitud (*fjzll*), aproximación discreta de ***Matching Pursuit***, votación por **kernel gaussiano** en RGB y *box blur* separable `5×5`.

**1. Formulación como problema inverso sobre `K_N`**

Colocar `N` clavos en el perímetro define un **grafo completo `K_N`** cuyas aristas son todas las cuerdas posibles entre pares de clavos: `E = N(N − 1) / 2`. Para `220` clavos hay **`24,090` cuerdas candidatas**; para `280` clavos hay **`39,060`**. Reconstruir una imagen objetivo `b` usando `L` cuerdas equivale a resolver el sistema lineal binario `A · x ≈ b` con `x_e ∈ {0, 1}`, un problema combinatorio **NP-difícil** en forma exacta.

En lugar de búsqueda exhaustiva, el motor aplica una variante discreta de ***Matching Pursuit***: parte del residual `R` (`0–255`, mayor valor = más oscuridad por cubrir), evalúa en cada paso todas las cuerdas que salen del clavo actual `i`, descarta los últimos `20` clavos visitados (`sum`) o `18` (`avg`) mediante una **lista tabú** (evita ciclos cortos de ida y vuelta sobre la misma zona) y escoge `j*` maximizando la correlación ponderada:

$$
S_{\text{avg}}(i, j) = \frac{1}{|L_{i,j}|}\sum_{p \in L_{i,j}} R[p], \qquad S_{\text{sum}}(i, j) = \frac{1}{|L_{i,j}|^{0.28}}\sum_{p \in L_{i,j}} R[p]
$$

**2. Por qué importa el exponente `0.28` (*fjzll*) y el piso `R_min`**

- El modo **`avg`** divide entre `|L_{i,j}|`: favorece cuerdas cortas de alta densidad media y suele lograr mejor definición facial en retratos (como Tesla).
- El modo **`sum`** amortigua por `|L_{i,j}|^0.28`: evita el sesgo opuesto (que cuerdas diametrales muy largas absorban todo el presupuesto) manteniendo contraste global nítido.
- Tras tender la cuerda elegida, cada píxel de la línea `L_{i,j}` descuenta una opacidad `α`:

$$
R[p] \leftarrow \mathrm{clamp}\big(R[p] - \alpha,\; R_{\min},\; 255\big), \qquad R_{\min} = \begin{cases} 0, & \text{modo } \texttt{sum} \\ -255, & \text{modo } \texttt{avg} \end{cases}
$$

Permitir `R_min = -255` en `avg` introduce una fuerte **penalización por sobre-oscurecimiento**, evitando apilar decenas de hilos redundantes en zonas ya saturadas, además de corte temprano L2 (`bestScore <= subtractAmt * 0.5`) tras `500` cuerdas.

**3. Rasterización Bresenham y color adaptativo (*Roy Hachnochi*)**

- **Bresenham + caché simétrico `u16`**: rasteriza cada cuerda `(a, b)` usando únicamente aritmética entera. Como `L_{a,b} = L_{b,a}` en el sentido no dirigido, `stringart.rs` precalcula y almacena en memoria únicamente el triángulo superior `a < b` empaquetado en `u16`, reduciendo a la mitad la memoria y eliminando recomputaciones en los `4,200` pasos.
- **Modo `adaptive_color` (`algorithm.ts`)**: aplica `applyUnsharp(lum01, gridW, gridH, 0.72, 2)` y selecciona hasta **`4` tintas adaptativas por tono HSV** mediante `selectHsvAdaptivePalette(img, gridW, gridH, 4)` (*hue-binned*). El resultado alimenta el solver conjunto **`source-over` RGB** en Rust/WASM (`stringart_solve_rgb_greedy`, `alphaStep = 0.12`, distancia mínima entre clavos `minDist = 0.065 N` y duración extendida de `28 s` activos + pausa final). Si no hay suficiente croma para paleta adaptativa (`palette === null`), cae automáticamente a un **trío monocromo de 3 pasadas** (`#0a0c10`, `#3f4550`, `#8d8070`).

**Parámetros reales**: `frame` (`rect_auto`, `circle`, `square`), `mode` (`black_on_white`, `white_on_black`, `adaptive_color`, `color_rgb`), `solverMode` (`avg`, `sum`), `nailCount` (`120–280`, paso `10`, def. `280`), `lineCount` (`800–6,800`, paso `100`, def. `4,800`), `contrast` (`0.80×–1.90×`, def. `1.25×`), `threadOpacity` (`12%–40%`, def. `22%`).

```mermaid
flowchart LR
  A["Imagen fuente"] --> B["Unsharp + percentiles"]
  B --> C["Worker + WASM Bresenham greedy"]
  C --> D["Residual mono / RGB conjunto"]
  D --> E["Lienzo incremental + clavos"]
```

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

<img src="./docs/screenshots/lab-dicemosaic.jpg" alt="DiceMosaic 3D reconstruyendo la Mona Lisa de Leonardo da Vinci con 10,176 dados bicolor mediante shader SDF" width="100%" />

#### Cómo funciona por dentro

Renderiza hasta **`18,000` dados 3D** con una sola llamada de dibujo (`InstancedMesh`). En lugar de aplicar texturas bitmap (que se pixelan o sufren artefactos de *mipmap* al acercar cámara), cada punto (*pip*) cóncavo y cada bisel lateral se evalúan analíticamente en GPU por píxel dentro de un *fragment shader* mediante **Signed Distance Fields (SDF)**. En el tema `dual_bw`, combina `6` dados negros (puntos blancos) + `6` dados blancos (puntos negros) para conseguir **12 niveles reales de reflectancia física**.

#### Fundamento matemático ([`diceMosaicLab.ts`](./frontend/src/studies/dicemosaic/diceMosaicLab.ts))

- **Disciplinas / Materias**: Geometría Analítica y Diferencial Elemental · Cálculo de Imágenes (filtros pasa-altas) · Física Óptica / Fotometría Lineal · Análisis Numérico (*anti-aliasing* analítico).
- **Temas específicos**: **Campos de Distancia con Signo (SDF)** en `ℝ²`, conjuntos de nivel implícitos `{d(p) = 0}`, propiedad Lipschitz-1 (`‖∇d‖ = 1`), interpolación *smoothstep*, realce *unsharp mask* `3×3`, mezcla lineal de reflectancias por área y cuantización con difusión de error.

**1. Realce de alta frecuencia `3×3` (*unsharp mask*, `amount = 0.34`)**

Al submuestrear un retrato a `96–140` columnas, los bordes suaves (ojos, cejas, comisura de la Mona Lisa) pierden contraste. Restar la versión suavizada `K_G * L` aísla el componente de **alta frecuencia** (`∇²L` discreto) y lo suma de vuelta escalado por `0.34` (kernel `unsharp_3x3` acelerado en Rust/WASM):

$$
L' = \mathrm{clamp}\!\big(L + 0.34\,(L - K_G * L),\, 0,\, 1\big)
$$

**2. Fotometría lineal — por qué los dados NO son uniformes**

El ojo responde a la **luminancia física lineal** promediada sobre la cara del dado, proporcional al área total cubierta por los puntos circulares `a_p = min(0.62, p · π · r_p²)`:

$$
L_{\text{cara}}(p) = (1 - a_p)\,L_{\text{cuerpo}} + a_p\,L_{\text{pip}}, \qquad a_p = \min\!\big(0.62,\; p\,\pi\,r_p^2\big)
$$

En vez de asumir un reparto ingenuo `1/6, 2/6, …, 6/6`, la tabla calibra cada radio UV `r_p` para conservar espacios limpios entre puntos y mapear con precisión los tonos de piel y sombras:

| Cara `p` | Radio UV `r_p` | Cobertura real `a_p` | Fracción de cuerpo `1 − a_p` |
| :---: | :---: | :---: | :---: |
| `1` | `0.086` | `~2.3%` | `~97.7%` |
| `2` | `0.110` | `~7.6%` | `~92.4%` |
| `3` | `0.120` | `~13.6%` | `~86.4%` |
| `4` | `0.130` | `~21.2%` | `~78.8%` |
| `5` | `0.140` | `~30.8%` | `~69.2%` |
| `6` | `0.150` | `~42.4%` | `~57.6%` |

**3. Geometría Analítica SDF y *anti-aliasing* independiente de resolución**

En un cuadrado unitario centrado, la distancia con signo al punto más cercano es la unión booleana (`min`) de `p` discos de centro `c_k` y radio `r_p`:

$$
d(\mathbf{p}) = \min_{k=1}^{p} \|\mathbf{p} - \mathbf{c}_k\|_2 - r_p, \qquad \alpha_{\text{pip}} = 1 - \mathrm{smoothstep}(-\mathrm{aa},\, \mathrm{aa},\, d(\mathbf{p}))
$$

El valor de `d(p)` es negativo dentro del punto, `0` sobre el contorno exacto y positivo afuera. Como toda SDF euclidiana cumple la condición de **Lipschitz-1** (`‖∇d‖ = 1` casi en todas partes), `smoothstep(−aa, aa, d)` produce una transición subpíxel idéntica a cualquier distancia de cámara sin pixelarse jamás. Además, la concavidad interna atenúa la luz con `clamp(0.92 + 0.08 · d / r, 0.88, 1.0)` creando un sombreado esférico realista sin geometría adicional.

**Parámetros reales**: `layout` (`giant_cube` cubo gigante de dados 3D / `mosaic_wall` mosaico plano en mesa), `theme` (`dual_bw`, `obsidian_white`, `ivory_black`, `casino_red`, `brass_gold`), `ditherMethod` (los **11** compartidos en `dither.ts`), `cubeDim` (`18–52`, paso `2`, def. `42`), `cols` (`24–140`, paso `2`, def. `96`, tope `18,000` dados en mesa), `pattern` (`wave`, `spiral`, `rows`), `activeDuration` (`10–90 s`, def. `24 s`), `contrast` (`0.75×–1.80×`), `camZoom` (`0.80×–1.40×`).

```mermaid
flowchart LR
  A["Imagen fuente"] --> B["Muestreo de caras + 11 dithers"]
  B --> C["Shader SDF con AA subpixel"]
  C --> D["Cubo gigante / mesa instanciada"]
  D --> E["Ensamblado 3D + click acrilico"]
```

---

### 08 · RubikCube 3D

<p>
  <img src="https://img.shields.io/badge/Ruta-%23rubikmosaic-ec4899?style=flat-square" alt="Ruta #rubikmosaic" />
  <img src="https://img.shields.io/badge/Categor%C3%ADa-Mosaicos%203D-334155?style=flat-square" alt="Mosaicos 3D" />
  <img src="https://img.shields.io/badge/Entrada-Imagen-1e293b?style=flat-square" alt="Entrada Imagen" />
  <img src="https://img.shields.io/badge/Motor-Three.js%20PMREM-0f172a?style=flat-square" alt="Three.js PMREM" />
  <img src="https://img.shields.io/badge/Geometr%C3%ADa-Cubo%20Gigante%20N%C3%97N%C3%97N-be185d?style=flat-square" alt="Cubo gigante N×N×N" />
  <img src="https://img.shields.io/badge/Algoritmo-Giros%2090%C2%B0%20%2B%20k--means%2B%2B-ec4899?style=flat-square" alt="Giros 90° + k-means++" />
</p>

<img src="./docs/screenshots/lab-rubikmosaic.jpg" alt="RubikCube 3D: cubo gigante 22×22×22 mezclándose y resolviendo La noche estrellada de Van Gogh al 73% con giros reales de capa" width="100%" />

```mermaid
flowchart LR
    A["1. Muestreo N×N (color real o k-means++)"] --> B["2. 6 texturas RGBA DataTexture N×N"]
    B --> C["3. 3 bloques rígidos (36 triángulos) + Shader SDF"]
    C --> D["4. Reversión exacta de M giros (90° en SO(3)) → Cubo resuelto"]
```

#### Cómo funciona por dentro

Simula un **único cubo Rubik gigante `N×N×N`** (`10×10×10` hasta **`256×256×256`**, por defecto **`64×64×64`**) usando **solo 3 bloques rígidos (`36` triángulos totales)** y **6 `DataTexture` `RGBA8` (`N×N`, `~1.57 MB` VRAM en `N = 256`)** con **mipmaps** (`LinearMipmapLinearFilter`) y **shader SDF procedural de stickers redondeados** (`clearcoat`, corte interior oscuro concéntrico y fade de Nyquist sin moiré). La cara frontal `+Z` muestra tu imagen en color real (`full_color`), paleta adaptativa `k = 6` o colores WCA; las otras `5` caras conservan los vinilos clásicos del cubo. Un generador determinista aplica `M` giros mecánicos de capa fina o bloque ancho (`16–500`, def. **`250`**) y luego los reproduce en orden inverso y dirección opuesta hasta dejar el cubo resuelto al `100%` (manteniendo el retrato frontal derecho durante el clímax final).

#### Fundamento matemático ([`rubikMosaicLab.ts`](./frontend/src/studies/rubikmosaic/rubikMosaicLab.ts))

- **Disciplinas / Materias**: Teoría de Grupos (subgrupo finito de rotaciones del cubo) · Álgebra Lineal Numérica y Ciencia de Datos (**ML** no supervisado) · Geometría Discreta (`ℤ²`) · Cinemática 3D (`SO(3)`).
- **Temas específicos**: Permutaciones exactas de stickers de **`90°`** sobre `6` caras `N×N`, inversión de palabras en el grupo de giros, agrupamiento **k-means++** determinista (`rubik_kmeans` en Rust/WASM), particiones de **Voronoi** en `ℝ³` y tramado espacial.

**1. Arquitectura constante de `36` triángulos y `6` caras `N×N`**

En lugar de instanciar `6 N²` cubies físicos, el volumen se parte dinámicamente en **3 sub-bloques rígidos** a lo largo del eje del giro activo (bloque inferior fijo, rebanada central rotatoria y bloque superior fijo). Así, subir de `N = 64` a `N = 256` mantiene la geometría en `36` triángulos y solo escala las 6 texturas:

$$
\mathrm{VRAM}_{6\text{ caras}}(N) = 6 \cdot N^2 \cdot 4\text{ bytes} \;\xrightarrow{N=256}\; 1.57\text{ MB}
$$

**2. Rotaciones exactas de `90°` e inversión garantizada**

Cada giro de capa `(axis, layerStart, layerEnd, dir ∈ {+1, −1})` transforma en aritmética entera exacta tanto las posiciones `(x, y, z)` como las normales `(nx, ny, nz)` de los stickers pertenecientes a la rebanada, coincidiendo con `THREE.Quaternion.setFromAxisAngle(axis, dir · π/2)`:

$$
R_x(\pm 90^\circ): (x,\,y,\,z) \mapsto (x,\,\mp z,\,\pm y), \qquad R_y(\pm 90^\circ): (x,\,y,\,z) \mapsto (\pm z,\,y,\,\mp x), \qquad R_z(\pm 90^\circ): (x,\,y,\,z) \mapsto (\mp y,\,\pm x,\,z)
$$

Si la mezcla ejecuta la secuencia de movimientos `S = [m_1, m_2, …, m_M]`, la solución es la palabra inversa exacta `S⁻¹ = [m_M⁻¹, …, m_1⁻¹]` con `dir` invertido, garantizando convergencia matemática al estado resuelto sin depender de heurísticas.

**3. Cuantización opcional con k-means++ (`rubik_kmeans` en Rust/WASM)**

En `adaptive_6`, el motor selecciona `k = 6` colores de sticker minimizando la varianza intraclase (**WCSS**) bajo distancia perceptual ponderada (`0.30, 0.59, 0.11` ≈ `Rec. 601`):

$$
\mathrm{WCSS} = \sum_{c=1}^{6}\sum_{\mathbf{x} \in C_c}\Big(0.30\,(x_R - \mu_{c,R})^2 + 0.59\,(x_G - \mu_{c,G})^2 + 0.11\,(x_B - \mu_{c,B})^2\Big)
$$

La inicialización determinista ancla el píxel más oscuro `L₆₀₁`, escoge greedy los `5` centroides más lejanos y aplica `12` iteraciones de **Lloyd**.

**Parámetros reales**: `palette` (`full_color`, `adaptive_6`, `wca_no_green`, `wca_classic`, `high_contrast`, `pastel_pop`), `ditherMethod` (los **11** compartidos) + `ditherGrain` (`10%–100%`, def. `40%`), `cubeDim` (`10–256`, paso `2`, def. **`64`**), `scrambleMoves` (`16–500`, paso `2`, def. **`250`**), `activeDuration` (`12–120 s`, def. **`45 s`**), `saturation` (`0.70×–1.70×`, def. `1.10×`), `camZoom` (`0.80×–1.40×`).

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

<img src="./docs/screenshots/lab-dominomosaic.jpg" alt="DominoMosaic 3D: fotografía real The Blue Marble (Apollo 17, NASA) en 14,622 fichas sobre madera" width="100%" />

```mermaid
flowchart LR
    A["Acto 1: Cadena curva inicial"] --> B["Acto 2: Divisor piramidal (12 niveles)"]
    B --> C["Acto 3: Cascada 11k–23k fichas"]
    C --> D["Grúa cenital + Reveal final"]
```

#### Cómo funciona por dentro

Coreografía física en 3 actos estilo *Hevesh5* con sombras suaves `PCFSoftShadowMap` (`2048×2048`), reflejos `PMREM` (`RoomEnvironment`) y texturas procedurales `512×512` con filtrado anisotrópico (`anisotropy = 4`) para los 3 pisos (`wood_gym`, `concrete_studio`, `slate_dark`). La escena arranca siguiendo una fila curva de dominós con cámara dron continua $C^1$, atraviesa un divisor piramidal de `12` niveles y desencadena la cascada de `11,000–23,000` fichas bajo **`6` patrones reales de caída** que revelan la imagen, rematando con un plano cenital de grúa.

#### Fundamento matemático ([`dominoMosaicLab.ts`](./frontend/src/studies/dominomosaic/dominoMosaicLab.ts))

- **Disciplinas / Materias**: Física Matemática / Mecánica Clásica · Ecuaciones Diferenciales Ordinarias (**EDO**) · Cálculo y Curvas Paramétricas · Combinatoria / Estructuras de Expansión por Niveles.
- **Temas específicos**: Ecuación del **péndulo invertido** rígido (referencia física) con sustituto analítico acelerado, **oscilador armónico subamortiguado** (rebote inelástico al impacto), envolvente sinusoidal amortiguada y abanico de propagación piramidal.

**1. Referencia física — Ecuación diferencial del péndulo invertido**

Una ficha rectangular homogénea de longitud `L` articulada en su arista inferior bajo gravedad `g` posee momento de inercia `I = (1/3) m L²`. Por la segunda ley rotacional de Newton (`τ = I · α`), el torque gravitacional `m g (L/2) sin θ` produce la EDO no lineal:

$$
\ddot{\theta} = \frac{3g}{2L}\sin\theta
$$

Al inicio (`θ ≈ 0°`) la aceleración es pequeña y crece conforme la ficha se inclina. Resolver numéricamente esa EDO junto con detecciones de choque rígido entre **`23,000` cuerpos** en el navegador impediría el *scrubbing* instantáneo en tiempo real.

**2. Curva acelerada por gravedad + restricción rígida de contacto**

Las fichas iniciales usan curva `0.22 u + 0.78 u²` (contacto exacto `~22°` en `u = 0.50`) seguida de un **clamp rígido hacia atrás** (`H sin(θ − φ) + T = d cos φ`) que impide que una ficha atraviese a la siguiente; el divisor y campo usan `0.38 u + 0.62 u²` con rebote subamortiguado `0.028 · exp(−110 t_s) · sin(260 t_s)`:

$$
\theta_{\max} = \varphi + \arcsin\!\left(\mathrm{clamp}_{[0,1]}\!\left(\frac{d\cos\varphi - T}{H}\right)\right), \qquad \Delta\theta_{\text{rebote}}(t_s) = 0.028\,e^{-110\,t_s}\sin(260\,t_s)
$$

- **Audio físico de 3 capas**: transiente bandpass de ABS (`2.4–3.9 kHz`), resonancia hueca (`1420 → 720 Hz`) y golpe de madera (`285 → 118 Hz`), disparado 1 a 1 con cada impacto de la cadena inicial.
- **Cámara anclada**: el Acto 1 rastrea `sampleStarterByTime(rawP)` linealmente por tiempo de simulación real, pasando al divisor piramidal de `12` niveles y a la cascada completa (`11k–23k` fichas).

**Parámetros reales**: `floor` (`wood_gym`, `concrete_studio`, `slate_dark`), `colorMode` (`full_color`, `two_tone`, `neon_indigo`), `cols` (`48–160`, paso `4`, def. `120`), `wave` (`fan_cascade`, `s_snake`, `spiral_in`, `double_split`, `radial`, `diagonal`), `activeDuration` (`14–90 s`, def. **`45 s`**), `camZoom` (`0.80×–1.40×`).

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

<img src="./docs/screenshots/lab-matrixascii.jpg" alt="MatrixASCII con 105 efectos en 10 categorías mostrando a Buzz Aldrin (Apollo 11, NASA) en glifos Block de fósforo verde CRT" width="100%" />

#### Cómo funciona por dentro

Estudio completo con panel lateral derecho dedicado (`268 px`) que lista **los 105 efectos reales** en 10 categorías con **miniaturas renderizadas en vivo** (`IntersectionObserver`), pestañas **`Explorar` / `★ Favoritos` / `Recetas`** (`10` recetas curadas + guardar tus propias en `localStorage`), botón **`Aleatorio`**, `17` charsets + cadena personalizada, `16` paletas retro, `11` algoritmos dither y un **pipeline Post-FX apilable** (`scanlines`, `RGB Split`, `bloom`, grano, *glitch tear*, viñeta y curvatura CRT). Incluye **`canvasMode: 'direct'`** por defecto (edición directa borde a borde sobre la proporción real de la imagen, con selector `Solo imagen | Reel`), **`12` animaciones de revelado** (`18 s` activos por defecto) y exportación a **`PNG`**, **`GIF89a` animado**, **`MP4/MOV/WebM`**, **`.txt`**, **`.html`** y **`.svg`**.

#### Fundamento matemático ([`effectsRenderer.ts`](./frontend/src/studies/ascii/effectsRenderer.ts))

- **Disciplinas / Materias**: Matemática Discreta y Teoría de la Codificación · Geometría Conforme / Transformaciones Radiales · Procesamiento Digital de Imágenes 2D · Pseudoaleatoriedad Determinista.
- **Temas específicos**: Biyección `ℤ₂⁸ ↔` bloque Unicode **Braille** (`U+2800`–`U+28FF`, `256` patrones), cuantización perceptual por ley de potencia (`γ = 0.72`), mapeos radiales de distorsión óptica (*barril* y *cojín*), desplazamiento diferencial de canales cromáticos (`RGB Split`) y funciones *hash* deterministas 2D.

**1. Teoría de codificación — Biyección binaria Braille `2×4`**

En ASCII tradicional, cada celda de texto solo representa un escalar de luminancia (`1` grado de libertad). El bloque Unicode **Braille Patterns** (`U+2800` + `0…255`) define una **biyección exacta** entre cada vector binario de 8 bits `(b₀, …, b₇) ∈ {0, 1}⁸` y el glifo correspondiente de una submatriz `2×4`, multiplicando por **`8×`** la resolución espacial efectiva por celda:

$$
\mathrm{codepoint} = \texttt{0x2800} + \sum_{k=0}^{7} b_k\,2^k
$$

**2. Ley de potencia en *halftoning* y geometría radial**

- **Halftone / puntos perceptuales**: el área visible de un disco es `π r²`. Para que el brillo percibido crezca de forma agradable sin ahogar los medios tonos, el radio usa el exponente compresor `0.72` sobre la luminancia `L₆₀₁ ∈ [0, 1]`: `r = r_max · (1 − L)^0.72` (o `L^0.72` si `invert` está activo).
- **Distorsión óptica radial** (*pinch / spherize / barrel*): preserva el ángulo polar `θ` (simetría rotacional) y transforma exclusivamente la distancia normalizada al centro `r ∈ [0, 1]` con intensidad `α`. Como `r < 1`, elevar a un exponente `> 1` empuja píxeles hacia el borde (**barril**) y `< 1` los comprime hacia el centro (**cojín**):

$$
r'_{\text{barril}} = r^{\,1 + 0.55\,\alpha}, \qquad r'_{\text{cojín}} = r^{\,1 - 0.36\,\alpha}
$$

**3. Post-FX determinista — `Glitch Tear` y aberración cromática**

- **`Glitch Tear`**: particiona la imagen en `⌈10 g⌉` bandas horizontales y desplaza cada banda con un *hash* determinista 2D recortado (`clip`) dentro del marco (`shift ∈ [−22g, +22g] px`), garantizando reproducibilidad cuadro a cuadro al exportar video.
- **`RGB Split`**: modela la aberración cromática lateral de una lente desplazando los canales `R` y `B` en sentidos opuestos (`±Δx ∈ [1, 24] px`) manteniendo `G` anclado en el centro.

**Catálogo completo de los 105 efectos reales** ([`effectsCatalog.ts`](./frontend/src/studies/ascii/effectsCatalog.ts))

| Categoría | Total | Efectos incluidos |
| :--- | :---: | :--- |
| **Impresión & Papel** | `18` | Dither (Bayer/FS/Atkinson) · Stippling · Risograph · Comic · Sketch · Engraving · Warhol (2×2) · Blueprint · Halftone · Woodblock · Posterize · Mezzotint · Pointillize · Crosshatch · CMYK Drops · Cyanotype · Honeycomb Screen · Crumpled Print |
| **Cristal & Óptica** | `15` | Frosted Glass · Tinted Glass · Shatter · Vitrine · Glass Orb · Fluted Glass · Cross Reeded · Hammered · Diamond Glass · Hexagon Glass · Ice Crackle · Chevron Prism · Seedy Bubbles · Glass Pixel · Jello |
| **Geométrico** | `13` | Cross · Diamond · Lines · Diagonal · Low Poly · Droste · Truchet · Iso Extrude · Flow Field · Lattice · Topography · Schematic · Neon Grid |
| **Luz & Color** | `11` | Disco · Anaglyph 3D · Gradient Map · Prism · Dreamdust · Light Wind · Kaleidoscope · Warpbloom · Duotone · Edge Glow · Aberration |
| **Material & Textura** | `11` | Waves · Oil Paint · Watercolor · Chrome · Thin-Film · Marble · Molten Metal · Crystallize · Emboss · Petrol Sheen · Heat Tint |
| **Glitch & Señal** | `10` | CRT Screen · Pixel Sort · Forensics · Digital Distortion · Datamosh · Lofi · RGB Split · Scanline · Thermal · Beacon |
| **ASCII & Texto** | `9` | Characters · ASCII Studio · Keycap ASCII · Block (`░▒▓█`) · Dots · Mixed · Braille (`2×4`) · Matrix Katakana · Binary (`0/1`) |
| **Distorsión** | `8` | Smudge · Pinch · Spherize · Twirl · ZigZag · Ripple · Polar · Shear |
| **Pixel & Bloques** | `6` | Pixel Art · Mosaic · LEGO (studs 3D) · Voxel (isométrico) · Hex Mosaic · LED Matrix |
| **Desenfoque & Enfoque** | `4` | Motion Blur · Tilt-Shift · Gaussian Blur · Radial Blur |

**Parámetros reales**: `colorMode` (`matrix_green`, `true_color`, `amber_crt`, `cyber_cyan`, `synthwave`, `monochrome`), `revealMode` (`rain_lock`, `scanline`, `sweep_bt`, `sweep_lr`, `sweep_rl`, `pixel_wave`, `diag_tr`, `decrypt`, `radial_iris`, `ripple_in`, `spiral_lock`, `shimmer`), `cols` (`32–128`), `strength` (`0.30×–1.60×`), `contrast` (`0.60×–2.00×`), `saturation` (`0.00×–2.00×`), `brightness` (`-35%` a `+35%`), `fxScanlines`, `fxRgbSplit` (`0–18 px`), `fxBloom`, `fxGrain`, `fxGlitch`, `fxVignette`, `fxCurvature`, `invert`.

```mermaid
flowchart LR
  A["Imagen fuente"] --> B["Tono + paleta retro"]
  B --> C["105 efectos vector / pixel / optica"]
  C --> D["12 modos de revelado"]
  D --> E["Post-FX CRT apilable + TXT/HTML/SVG"]
```

---

### 11 · FluidReveal

<p>
  <img src="https://img.shields.io/badge/Ruta-%23fluid-06b6d4?style=flat-square" alt="Ruta #fluid" />
  <img src="https://img.shields.io/badge/Categor%C3%ADa-Arte%20%26%20Sim-334155?style=flat-square" alt="Arte & Sim" />
  <img src="https://img.shields.io/badge/Entrada-Imagen-1e293b?style=flat-square" alt="Entrada Imagen" />
  <img src="https://img.shields.io/badge/Motor-WebGL2%20FBO%20Shaders-0f172a?style=flat-square" alt="WebGL2 FBO" />
  <img src="https://img.shields.io/badge/F%C3%ADsica-Navier--Stokes%202D-06b6d4?style=flat-square" alt="Navier-Stokes 2D" />
  <img src="https://img.shields.io/badge/Grillas-SIM%20128%20%7C%20DYE%20512-0891b2?style=flat-square" alt="SIM 128 DYE 512" />
  <img src="https://img.shields.io/badge/Post--FX-Bloom%20L3%20%2B%20Sunrays%2016-0e7490?style=flat-square" alt="Bloom + Sunrays" />
</p>

<img src="./docs/screenshots/lab-fluidreveal.jpg" alt="FluidReveal: simulación Navier-Stokes en vivo condensando los Pilares de la Creación (JWST, NASA) al 51%" width="100%" />

```mermaid
flowchart LR
    S["1. Splat (u, dye)"] --> C["2. Curl ω"]
    C --> V["3. Vorticity Conf."]
    V --> D["4. Divergence ∇·u"]
    D --> P["5. 18× Jacobi Pressure"]
    P --> G["6. Gradient Subtract"]
    G --> A["7. Advection (u, dye)"]
    A --> FX["Bloom (3 niv.) + Sunrays (16 it.) + Display"]
```

#### Cómo funciona por dentro

Solver Euleriano **Navier–Stokes 2D incompresible** ejecutado íntegramente en GPU sobre pares `ping-pong` de *framebuffers* WebGL2 (`SIM_RES = 128×128` para velocidad/presión, `DYE_RES = 512×512` para tinta y fotografía, `BLOOM_LEVELS = 3`, `dt ∈ [0.012, 0.0334] s`). Verifica `EXT_color_buffer_float` al iniciar, realiza `20` pasos deterministas de precalentamiento antes del cuadro 0 y soporta rebobinado estable sin acumular deriva.

#### Fundamento matemático — Navier–Stokes, Chorin y las 7 pasadas GPU ([`fluidLab.ts`](./frontend/src/studies/fluid/fluidLab.ts))

- **Disciplinas / Materias**: Física Matemática / Mecánica de Medios Continuos · Ecuaciones en Derivadas Parciales (**EDP**) · Cálculo Vectorial · Álgebra Lineal Numérica (métodos iterativos) · Análisis Numérico.
- **Temas específicos**: **Ecuaciones de Navier–Stokes 2D incompresibles**, proyección por división de operadores de **Chorin**, **descomposición de Helmholtz–Hodge**, **ecuación elíptica de Poisson** resuelta con iteración de **Jacobi** (`18` pasadas), **confinamiento de vorticidad**, advección semi-lagrangiana (método de características) y *ray marching* radial para haces volumétricos.

**1. Las ecuaciones continuas de partida**

El fluido idealizado incompresible de densidad constante `ρ` obedece la conservación de momento lineal y la restricción de incompresibilidad (volumen constante en cada celda):

$$
\frac{\partial \mathbf{u}}{\partial t} + (\mathbf{u}\cdot\nabla)\mathbf{u} = -\frac{1}{\rho}\nabla p + \mathbf{f}, \qquad \nabla\cdot\mathbf{u} = 0
$$

donde `u = (u, v)` es el campo de velocidades, `p` es la presión escalar y `f` agrupa fuerzas externas (*splats* iniciales y vorticidad).

**2. Proyección de Chorin y descomposición de Helmholtz–Hodge**

El método de **Chorin** separa el paso temporal en dos etapas: primero actualiza la velocidad libremente (ignorando la presión) obteniendo un campo intermedio `w` con divergencia distinta de cero; luego invoca el **teorema de Helmholtz–Hodge**, que garantiza que todo campo vectorial suficientemente regular se descompone de forma única en una parte libre de divergencia más un gradiente escalar (`w = u + ∇p`). Tomando divergencia a ambos lados aparece la **ecuación elíptica de Poisson**:

$$
\nabla^2 p = \nabla\cdot\mathbf{w}
$$

Resolver `p` y restar `∇p` proyecta la velocidad de regreso al subespacio incompresible `∇ · u = 0`. En GPU eso se traduce en exactamente **7 pasadas por cuadro**:

1. **Splat gaussiano**: inyecta impulso y tinta mediante una campana bivariada centrada en `p`:

$$
\mathbf{s}(\mathbf{x}) = \mathbf{c}\exp\!\left(-\frac{\|\mathbf{x} - \mathbf{p}\|^2}{\max(1.5\times 10^{-5},\, r)}\right)
$$

2. **Vorticidad escalar (*curl*)**: mide la rotación infinitesimal local del fluido (`ω = ∂v/∂x − ∂u/∂y` discreto en diferencias centradas):

$$
\omega = \frac{1}{2}\left(\frac{\partial v}{\partial x} - \frac{\partial u}{\partial y}\right)
$$

3. **Confinamiento de vorticidad**: la advección interpolada introduce disipación numérica que aplasta los remolinos pequeños. Esta fuerza artificial apunta hacia donde crece `|ω|`, devolviendo energía rotacional realista:

$$
\mathbf{F} = \varepsilon\,\frac{\nabla|\omega|}{\|\nabla|\omega|\| + 10^{-4}} \times \omega
$$

4. **Divergencia** con condición de frontera reflexiva (*no-slip* en bordes de pantalla):

$$
\nabla\cdot\mathbf{u} = \frac{1}{2}(u_R - u_L + v_T - v_B)
$$

5. **18 iteraciones de Jacobi para Poisson**: en diferencias finitas `5-puntos`, el sistema lineal disperso `Ap = b` se relaja en paralelo por cada texel (los valores `L, R, B, T` son vecinos ortogonales):

$$
p_{i,j}^{(k+1)} = \frac{p_L^{(k)} + p_R^{(k)} + p_B^{(k)} + p_T^{(k)} - (\nabla\cdot\mathbf{u})_{i,j}}{4}
$$

6. **Sustracción de gradiente**: aplica `u ← u − ∇p` completando la proyección Helmholtz–Hodge (`∇ · u ≈ 0`).
7. **Advección semi-lagrangiana** (método de características hacia atrás, **incondicionalmente estable** incluso para números de Courant altos; `λ_u = 0.25` para velocidad, `λ_dye = 1.1` para tinta):

$$
\mathbf{q}(\mathbf{x},\, t + \Delta t) = \frac{\mathbf{q}\big(\mathbf{x} - \Delta t\,\mathbf{u}(\mathbf{x}),\, t\big)}{1 + \lambda\,\Delta t}
$$

**3. Curvas de transición caos → fotografía, 5 vórtices y Post-FX GPU**

Con `uReveal = p ∈ [0, 1]`, la curva de turbulencia sostiene caos intenso más allá del `60%` mediante `9` pasadas *curl* y `5` vórtices contrarrotativos (`c_1..c_5`) antes de condensar la imagen real en la recta final (`72% → 99%`). La mezcla de tinta usa `smoothstep` escalados (`s_{a,b}`):

$$
\mathrm{chaos}(p) = \Big(\mathrm{clamp}\big(1 - s_{0.58,\,0.99}(p),\,0,\,1\big)\Big)^{0.78}, \qquad \mathrm{revealBase}(p) = s_{0.60,\,0.98}(p)
$$

Las estelas neón siguen activas hasta `68%` (`dyeFade = s_{0.68,\,0.97}(p)` y `dyeRevealBoost` con peso `0.48` sobre `s_{0.58,\,0.88}(p)`), mientras la energía de inyección Navier–Stokes solo decae desde `p = 0.58`.

- **Bloom piramidal (`3` niveles)**: aplica umbral cuadrático *soft-knee* (`threshold = 0.56`) y desenfoque/recombinación aditiva.
- **Rayos volumétricos (*sunrays*)**: *ray marching* radial de `16` muestras por píxel con atenuación geométrica (`density = 0.3`, `decay = 0.95`, `exposure = 0.72`, `weight = 0.85`).

**Parámetros reales**: `mode` (`pavel_chaos`, `unswirl_full`, `ebru_full`), `colorTheme` (`pavel_hsv`, `photo_vivid`, `neon_cyber`), `activeDuration` (`12–60 s`, def. `28 s`), `swirlStrength` (`0.60×–2.00×`), `vorticity` (`14–60`, def. `40`), toggles `shading`, `bloom`, `sunrays`.

---

### 12 · PencilSketch 3D

<p>
  <img src="https://img.shields.io/badge/Ruta-%23pencilsketch-94a3b8?style=flat-square" alt="Ruta #pencilsketch" />
  <img src="https://img.shields.io/badge/Categor%C3%ADa-Arte%20%26%20Sim-334155?style=flat-square" alt="Arte & Sim" />
  <img src="https://img.shields.io/badge/Entrada-Imagen-1e293b?style=flat-square" alt="Entrada Imagen" />
  <img src="https://img.shields.io/badge/Motor-Three.js%20PCFSoft%20%2B%20WASM-0f172a?style=flat-square" alt="Three.js PCFSoft + WASM" />
  <img src="https://img.shields.io/badge/Entornos-4%203D%20%2B%20Hoja%202D-64748b?style=flat-square" alt="4 entornos 3D + 2D" />
  <img src="https://img.shields.io/badge/Estilos-5%20T%C3%A9cnicas%20%C2%B7%207%20Papeles-475569?style=flat-square" alt="5 técnicas y 7 papeles" />
  <img src="https://img.shields.io/badge/Audio-ASMR%20Grafito%2048%20kHz-334155?style=flat-square" alt="Audio ASMR 48 kHz" />
</p>

<img src="./docs/screenshots/lab-pencilsketch.jpg" alt="PencilSketch 3D: retrato real de Nikola Tesla dibujado con tiza blanca sobre plano azul en cuaderno espiral 3D de nogal oscuro con lápiz físico y sombras" width="100%" />

```mermaid
flowchart LR
    A["1. Rec. 601 + XDoG + Tensor 2×2 (WASM)"] --> B["2. Trazo 2H + Contorno HB (RK2 + NN)"]
    B --> C["3. Sombra 2B + Capas 4B/6B/8B"]
    C --> D["4. Tortillón al grano + Luces tiza"]
    D --> E["Textura ≤1152 px → Malla curva 3D + Lápiz físico + ASMR"]
```

#### Cómo funciona por dentro

A diferencia de un filtro de bordes en escala de grises, **PencilSketch 3D** sintetiza un **plan vectorial completo de trazos** ordenado en cuatro etapas reales de taller (`0 → 22%` boceto guía `2H` suelto y contornos `HB` ahusados, `22 → 48%` sombreado base `2B`, `48 → 84%` capas densas `4B/6B/8B` y refuerzo focal de siluetas, y `84 → 100%` difuminado sutil *tortillón* modulado por el grano del papel más luces de goma/tiza blanca). Reutiliza los kernels **Rust/WASM** de `prism-core` (`paint_gradient_field`, `box_blur_sep` y `paint_nn_order`) con *fallback* transparente a TypeScript y caché incremental offscreen `O(Δ trazos)`. La hoja final se proyecta en tiempo real sobre una malla **Three.js WebGL2** con curvatura parabólica real dentro de **`4` entornos físicos** (`sketchbook_spiral`, `giant_poster`, `open_journal`, `clipboard_wood`, más `flat_sheet` 2D), con un **lápiz hexagonal 3D** cuyas sombras (`PCFSoftShadowMap`, `2048×2048`) caen directamente sobre el trazo activo, `4` superficies de escritorio, `4` modos de cámara cinematográfica y audio ASMR sintetizado (`48 kHz`).

#### Fundamento matemático ([`sketchEngine.ts`](./frontend/src/studies/pencilsketch/sketchEngine.ts), [`sketchScene3d.ts`](./frontend/src/studies/pencilsketch/sketchScene3d.ts) y [`pencilSketchLab.ts`](./frontend/src/studies/pencilsketch/pencilSketchLab.ts))

- **Disciplinas / Materias**: Cálculo Multivariable y Análisis de Imágenes · Ecuaciones Diferenciales Ordinarias (**EDO**) · Álgebra Lineal Espectral · Geometría Computacional y Proyectiva · Síntesis Estocástica de Texturas · Acústica / DSP.
- **Temas específicos**: Estiramiento adaptativo por percentiles con piso de papel blanco, **Diferencia de Gaussianas Extendida (XDoG)** acotada por gradiente, **tensor de estructura `2×2`** (campo tangente unitario), integración numérica **Runge–Kutta de 2.º orden (RK2 / punto medio)**, ordenamiento espacial vecino más cercano en rejilla `24×24`, **ruido de valor multi-octava** (*paper tooth*), deformación superficial paramétrica `z(u, v)` y filtrado pasa-banda de ruido rosa.

**1. Luminancia adaptativa `Rec. 601`, piso de papel blanco y forma tonal**

Cada píxel RGBA se compone sobre papel blanco según su opacidad `α` y se transforma con luminancia `Rec. 601` (`L ∈ [0, 1]`). Para evitar que un fondo claro o la piel iluminada queden cubiertos por un velo gris de filtro, se aplica estiramiento por percentiles `[p_2, p_94]` mezclado con la luminancia original (`78% / 22%` en `sketch_natural`, `68% / 32%` en el resto) seguido de un piso estricto `w_0` (`0.16` en `sketch_natural`, `0.06` en técnicas clásicas) y una curva de potencia controlada por `contrast = c`:

$$
L_{\text{eff}} = \beta\,L_{\text{norm}} + (1 - \beta)\,L_{\text{raw}}, \qquad d = \mathrm{clamp}\!\left(\left(\mathrm{clamp}\!\left(\frac{1 - L_{\text{eff}} - w_0}{1 - w_0}\right)\right)^{\frac{1}{\max(0.7,\,0.88c)}} \cdot \min(1.48,\,1.02c)\right)\cdot\alpha
$$

Toda zona con `1 − L_eff ≤ w_0` produce `d = 0` exacto, garantizando **papel algodón `100%` limpio** alrededor del sujeto y en las altas luces.

**2. Diferencia de Gaussianas Extendida (XDoG) acotada y tensor de estructura `2×2`**

Los pliegues finos de retrato e ilustración (párpados, puente nasal, labios, mechones) se extraen combinando la magnitud de gradiente normalizada `g_norm` (`p_97` de Sobel vía `paint_gradient_field`) con el valle local entre dos pasadas de `box_blur_sep` (`r_1 = 1` y `r_2 = 3`). Una compuerta lineal `c_gate` evita que pequeñas variaciones en fondos lisos o mejillas disparen contornos espurios:

$$
v = \max\big(0,\; B_3(L) - 0.982\,B_1(L)\big), \qquad e = \alpha\,\mathrm{clamp}\!\Big(0.68\,g_{\mathrm{norm}} + 0.62\,\mathrm{clamp}(6.4\,v)\cdot\min(1,\,0.22 + 1.65\,g_{\mathrm{norm}})\Big)
$$

El campo de dirección tangente `T(x, y)` proviene del autovector principal del tensor de estructura suavizado `J` (`td = G_y² − G_x²`, `tc = −2 G_x G_y`) calculado en Rust/WASM.

**3. Trazado bidireccional RK2, ordenamiento NN y presión ahusada**

Cada semilla de contorno sobre `e(x, y)` se integra hacia adelante y hacia atrás (`±T`) con paso `h = 2.0 px` usando el **método del punto medio (RK2)**, imponiendo consistencia de signo (`k · v_prev ≥ 0`) para eliminar inversiones angulares:

$$
\mathbf{m}_n = \mathbf{x}_n + \frac{h}{2}\,\mathbf{T}(\mathbf{x}_n), \qquad \mathbf{x}_{n+1} = \mathbf{x}_n + h\,\mathbf{T}(\mathbf{m}_n)
$$

Tras un suavizado laplaciano `[1/4, 1/2, 1/4]`, las cadenas se ordenan mediante `paint_nn_order` partiendo del centroide ponderado por `e(x, y) · exp(−3.8 ((x − 0.5)² + (y − 0.42)²))` (prioriza el rostro o sujeto focal). Al renderizar contornos (`kind ∈ {0, 4}`), el grosor de cada trazo se modula sinusoidalmente en hasta `5` segmentos para imitar la entrada fina, presión media y salida levantada de la muñeca humana:

$$
w(u) = w_{\text{pico}}\big(0.58 + 0.62\sin(\pi u)\big), \qquad u \in [0, 1]
$$

**4. Planos tonales y las `5` técnicas de trazo**

| Técnica (`technique`) | Ángulos / Geometría | Umbrales de oscuridad `d` | Espaciado base (px × `1/hatchDensity`) | Rol visual |
| :--- | :--- | :--- | :--- | :--- |
| **`sketch_natural`** *(def.)* | Boceto `2H` suelto + `0.88`, `−0.74`, `0.96`, `0.16 rad` | `≥0.22` (`2B`), `≥0.44` (`4B`), `≥0.68`/`0.78` (`6B/8B`) | `3.6`, `3.1`, `2.35`, `2.55` | Papel blanco puro + planos de cuaderno estilo manga/retrato |
| **`crosshatch`** | `0.72`, `−0.78`, `0.29`, `1.34 rad` | `≥0.14`, `≥0.32`, `≥0.52`, `≥0.72` | `4.1`, `3.5`, `3.2`, `3.3` | Achurado académico clásico progresivo |
| **`flow_contour`** | Líneas de corriente sobre `T(x, y)` y `T + π/2` | `≥0.14`, `≥0.34`, `≥0.55` | `4.6`, `3.7`, `3.8` | Grabado curvo que envuelve facciones y volumen |
| **`scribble`** | Bucles orgánicos (`5–11` lazos Bézier) | `≥0.15`, `≥0.34`, `≥0.56` | `7.6`, `6.1`, `5.0` | Boceto expresivo y gestual con orden NN |
| **`stipple`** | Puntos direccionados en ondas radiales (`≤28k` sombra) | `≥0.12`, `≥0.34`, `≥0.58` | `3.6`, `3.0`, `2.7` | Puntillismo de pluma/grafito desde el foco |

En todas las técnicas, la fase final añade contornos de refuerzo **`6B`** en bordes de alto contraste y hasta `650` destellos de **goma/tiza blanca** (`L > 0.84` y `e > 0.08`).

**5. Física óptica del *paper tooth*, *tortillón* y color**

El sustrato prensado en frío (`H(x, y) ∈ [0, 1]`) combina `3` octavas de ruido de valor determinista con líneas de papel verjurado (`0.06 sin(0.85 y)`). La capa de difuminado (*tortillón*) filtra las zonas claras (`d_g = clamp((d − 0.22)/0.72)` en `sketch_natural`) para que el pigmento solo atrape crestas a baja presión y rellene valles en sombras profundas:

$$
\tau(x, y) = \mathrm{clamp}\!\left(\frac{H(x, y)\,(0.62 + 0.42\,\gamma_g) + 0.96\,d_g - 0.14}{0.82},\;0,\;1\right)
$$

En **`color_pencil`**, los trazos de sombreado conservan el color RGB muestreado con realce de saturación (`1.52×` en trazo, `1.48×` en lavado base), mientras los contornos `2H/HB/6B` permanecen en grafito oscuro; en papeles oscuros (`blueprint_white`, `night_chalk`), la capa tonal invierte a tiza (`1 − d`) en modo `screen`.

**6. Geometría curva 3D, cámara paramétrica y audio ASMR**

La malla `PlaneGeometry(sw, sh, 28, 22)` eleva cada vértice según el entorno físico (con `cx, cy ∈ [0, 1]` acotados para evitar `NaN` en los bordes) y el lápiz hexagonal 3D evalúa esa misma función en tiempo real para apoyar la punta con precisión milimétrica:

$$
\Delta y_{\text{espiral}} = 0.068\sin\!\big(\pi\,c_x^{0.72}\big) + 0.24\,(c_x - 0.65)_+\,(c_y - 0.65)_+, \qquad \Delta y_{\text{diario}} = 0.14\sin\!\big(0.92\pi\,c_x^{0.65}\big) + 0.18\,(c_x - 0.70)_+\,(c_y - 0.70)_+
$$

La distancia base de cámara (`FOV = 36°`) se calcula paramétricamente desde la relación de aspecto del lienzo (`9:16`, `1:1`, `16:9`) para mantener márgenes seguros sobre títulos y contadores (`fillH = 0.39` vertical / `0.49` horizontal, `fillW = 0.78 / 0.72`):

$$
d_{\text{hero}} = \frac{1}{\mathrm{zoom}}\max\!\left(\frac{H_{\text{hoja}}}{2\,\tan(18^\circ)\,\text{fill}_H},\;\frac{W_{\text{marco}}}{2\,\tan(18^\circ)\,a_{\text{canvas}}\,\text{fill}_W}\right)
$$

El audio **ASMR** sintetiza ruido rosa (`3` filtros de primer orden) pasado por un filtro `bandpass` cuya frecuencia y factor `Q` siguen la etapa activa: `HB` (`3300 Hz`, `Q = 3.2`), `2B` (`2450 Hz`, `Q = 2.1`), `4B/6B` (`1850 Hz`, `Q = 2.1`) y *tortillón* (`1250 Hz`, `Q = 1.15`), replicado exactamente en `OfflineAudioContext` (`48 kHz`) al exportar MP4/MOV/WebM.

**Parámetros reales**: `environment` (`sketchbook_spiral`, `giant_poster`, `open_journal`, `clipboard_wood`, `flat_sheet`), `deskSurface` (`oak_wood`, `dark_walnut`, `studio_slate`, `white_marble`), `cameraMode` (`artist_macro`, `overhead_desk`, `hero_angle`, `orbit_reveal`), `cameraZoom` (`0.65×–1.65×`), `medium` (`graphite_white`, `graphite_cream`, `charcoal_kraft`, `sanguine`, `blueprint_white`, `night_chalk`, `color_pencil`), `technique` (`sketch_natural`, `crosshatch`, `flow_contour`, `scribble`, `stipple`), `activeDuration` (`12–180 s`, def. `45 s`), `detailLevel` (`0.50–1.60×`), `hatchDensity` (`0.60–1.60×`), `contrast` (`0.75–1.85×`), `blendStrength` (`0–100%`, def. `26%`), `paperGrain` (`0–100%`, def. `40%`), toggles `showPencil`, `showProps` y `showHighlights`.

---

### 13 · JellyCut 3D

<p>
  <img src="https://img.shields.io/badge/Ruta-%23jellycut-fb7185?style=flat-square" alt="Ruta #jellycut" />
  <img src="https://img.shields.io/badge/Categor%C3%ADa-Mosaicos%203D-334155?style=flat-square" alt="Mosaicos 3D" />
  <img src="https://img.shields.io/badge/Entrada-Imagen-1e293b?style=flat-square" alt="Entrada Imagen" />
  <img src="https://img.shields.io/badge/Motor-Three.js%20%2B%20GLSL%20Softbody-0f172a?style=flat-square" alt="Three.js GLSL Softbody" />
  <img src="https://img.shields.io/badge/F%C3%ADsica-Wobble%20que%20preserva%20volumen-fb7185?style=flat-square" alt="Wobble" />
  <img src="https://img.shields.io/badge/M%C3%A1x-16%2C384%20cubos%20(254%20cortes)-e11d48?style=flat-square" alt="16,384 cubos" />
  <img src="https://img.shields.io/badge/Audio-ASMR%20H%C3%BAmedo-10b981?style=flat-square" alt="ASMR húmedo" />
</p>

<img src="./docs/screenshots/lab-jellycut.jpg" alt="JellyCut 3D en acrílico oscuro espejo cortando bloques elásticos y translúcidos de gelatina en 6×4" width="100%" />

#### Cómo funciona por dentro

Variante independiente de `PixelCut 3D` enfocada en **gelatina cuadrada translúcida y elástica**. Reutiliza sin duplicar el planificador diádico (`timelinePlanner.ts`) y el muestreador de grillas (`pixelSampler.ts`) para dividir ronda por ronda el bloque `2ⁿ` hasta `16,384` piezas, pero reemplaza el cubo rígido por un **bloque cojín biselado** (`ExtrudeGeometry` normalizada con base succionada en `y = 0`), `MeshPhysicalMaterial` (`clearcoat = 1.0`, `ior = 1.44`, reflejos `PMREM` `RoomEnvironment`) y un *vertex/fragment shader* personalizado (`onBeforeCompile`) sin transparencia multi-capa — evitando artefactos de ordenamiento GPU en `InstancedMesh` de hasta `16,384` instancias.

#### Fundamento matemático ([`jellyCutLab.ts`](./frontend/src/studies/jellycut/jellyCutLab.ts))

- **Disciplinas / Materias**: Mecánica de Medios Continuos (elasticidad isocórica) · Óptica Física (Beer–Lambert y Fresnel) · Combinatoria (`2ⁿ` cortes) · Ruido Procedural 3D · Acústica / DSP.
- **Temas específicos**: Deformación que preserva volumen (`det F = 1`), perfil de cizalladura cuadrático tipo viga en voladizo, oscilador armónico amortiguado con fase espacial determinista, dispersión subsuperficial aproximada (*SSS*), burbujas 3D en celdas hash y síntesis *wet squish + bloop* sincronizada al impacto (`44%`).

**1. Elasticidad isocórica (preservación de volumen) y onda *jiggle* amortiguada**

Cuando la hoja presiona el plano `c` (`dist` al eje `X` o `Z`) o tras cada corte (`uJiggleAge = Δt`), el factor vertical de compresión `s_y` y la expansión lateral `s_xz` satisfacen aproximadamente `s_y · s_xz² = 1` con la base anclada al plato (`h = 0`), mientras una flexión cuadrática `b = h²` curva el cuerpo hacia arriba con escala acotada en grillas densas para evitar desgarros:

$$
s_y = \mathrm{clamp}\!\big(1 - 0.24\,p_{\text{hoja}} - 0.14\,h\,e^{-3.6\,\Delta t}\cos(19.5\,\Delta t + \varphi)\big), \qquad s_{xz} = \frac{1}{\sqrt{s_y}}
$$

**2. Óptica de gelatina translúcida (SSS sintético, menisco y burbujas 3D)**

El fragment shader mantiene `transparent: false` para rendimiento estable a `16,384` instancias y combina realce de croma seguro para grises, oscurecimiento húmedo de menisco en `y < 0.22`, burbujas esféricas 3D suspendidas (atenuadas suavemente entre `14` y `40` celdas por lado) y emisión subsuperficial + borde de Fresnel tintado con el propio pigmento de cada cubo:

$$
\mathbf{E}_{\text{gel}} = \Big(\mathbf{c}\,(0.16 + 0.24\,y_{\text{top}}) + (0.72\,\mathbf{c} + 0.08)\,\big(1 - |\mathbf{n}\cdot\mathbf{v}|\big)^{2.35}(0.44 + 0.50\,j)\Big)\,g_{\text{reveal}}
$$

**3. Síntesis acústica húmeda ASMR (`live` y `offline` `48 kHz`)**

Cada corte al `44%` de su duración dispara dos capas: un barrido pasa-banda sobre ruido filtrado (`1650 Hz → 420 Hz`, `Q = 1.85`, duración `120 ms`) que simula el paso liso de la hoja húmeda por el gel, más un oscilador senoidal amortiguado de resonancia gelatinosa (*bloop*: `142 → 86 → 116 → 98 Hz`), rematando con un acorde cálido `F4–A4–C5–E5` en la revelación final.

**Parámetros reales**: `environment` (`ceramic_studio`, `pastel_mint`, `wood_kitchen`, `neon_dark`), `maxPixelsTarget` (`64`, `256`, `512`, `1024`, `2048`, `4096` def., `8192`, `16384`), `jellyHeight` (`0.55–1.45×`, def. `0.92×`), `wobbleStrength` (`0.15–2.00×`, def. `0.42×`), `juiciness` (`20–100%`, def. `80%`), `cutSpeed` (`0.35–2.50×`, def. `0.58×` → `~40.7 s` en `4096`), `roundPauseSec` (`0.20–2.00 s`, def. `1.00 s`), `cameraZoom` (`0.75–1.45×`) y toggle `revealFinalPhoto` (def. `false`).

```mermaid
flowchart LR
  A["Imagen base"] --> B["pixelSampler + timelinePlanner (reuso)"]
  B --> C["InstancedMesh Extrude cojín y=0"]
  C --> D["Shader Wobble (inversesqrt) + SSS + burbujas"]
  D --> E["Cuchillo espejo + ASMR húmedo (44%)"]
  E --> F["16,384 cubos / 254 cortes"]
```

---

### 14 · LaserEtch 3D

<p>
  <img src="https://img.shields.io/badge/Ruta-%23laseretch-f59e0b?style=flat-square" alt="Ruta #laseretch" />
  <img src="https://img.shields.io/badge/Categor%C3%ADa-Arte%20%26%20Sim-334155?style=flat-square" alt="Arte & Sim" />
  <img src="https://img.shields.io/badge/Motor-Three.js%20CNC%20%2B%20WASM-0f172a?style=flat-square" alt="Three.js CNC" />
  <img src="https://img.shields.io/badge/Modos-Raster%20%C2%B7%20PWM%20%C2%B7%20Contorno-d97706?style=flat-square" alt="Raster PWM Contorno" />
</p>

<img src="./docs/screenshots/lab-laseretch.jpg" alt="LaserEtch 3D grabando aluminio anodizado negro sobre cama de panal con chispas y láser UV azul" width="100%" />

#### Cómo funciona por dentro

Simula una grabadora láser CNC 3D de escritorio con rieles 2020 V-slot, cama de panal procedural, pinzas de latón, bloque paso a paso NEMA17, diodo con 7 aletas de disipación y escudo óptico. Opera exclusivamente sobre `workCanvas` (nunca muestra píxeles antes de que pase el haz) y superpone una capa `emberCanvas` de brasa incandescente que se enfría exponencialmente detrás del punto focal, más chispas `InstancedMesh` y humo deterministas.

#### Fundamento matemático ([`laserEtchLab.ts`](./frontend/src/studies/laseretch/laserEtchLab.ts))

- **Disciplinas / Materias**: Termodinámica Discreta · Procesamiento de Imágenes (Sobel) · Cinemática CNC · Acústica / DSP.
- **Temas específicos**: Decaimiento térmico exponencial, semitono PWM proporcional a raíz cuadrada de energía, recorrido boustrophedon, ablación inversa en aluminio anodizado y zumbido paso a paso modulado por quemado.

$$
I_{\text{brasa}}(\Delta t) = b_0\,e^{-k\,\Delta t}, \qquad r_{\text{PWM}} = r_{\max}\sqrt{\mathrm{burn}(x, y)}
$$

**Parámetros reales**: `material` (`oak_wood`, `dark_walnut`, `saddle_leather`, `anodized_black`), `mode` (`boustrophedon_raster`, `halftone_pwm`, `contour_scan`), `beamColor` (`blue_uv`, `amber_co2`, `green_diode`), `resolution` (`64`, `96`, `128`, `160`), `contrast` (`0.7–1.8×`), `activeDuration` (`12–120 s`, def. `42 s`), `cameraZoom` (`0.75–1.45×`), toggles `showGantry`, `showSparks`, `revealEnhance`.

```mermaid
flowchart LR
  A["Imagen fuente"] --> B["Sobel WASM + mapa burn"]
  B --> C["Pórtico CNC + workCanvas"]
  C --> D["Brasa exp(-k dt) + chispas"]
  D --> E["Audio stepper + chispa 48 kHz"]
```

---

### 15 · MarbleDrop 3D

<p>
  <img src="https://img.shields.io/badge/Ruta-%23marbledrop-38bdf8?style=flat-square" alt="Ruta #marbledrop" />
  <img src="https://img.shields.io/badge/Categor%C3%ADa-Mosaicos%203D-334155?style=flat-square" alt="Mosaicos 3D" />
  <img src="https://img.shields.io/badge/Motor-Three.js%20Galton%204%2C096-0f172a?style=flat-square" alt="Galton 4,096" />
  <img src="https://img.shields.io/badge/Audio-Clink%20Modal%20ASMR-10b981?style=flat-square" alt="Clink modal" />
</p>

<img src="./docs/screenshots/lab-marbledrop.jpg" alt="MarbleDrop 3D soltando canicas brillantes en tablero Galton de acrílico obsidiana" width="100%" />

#### Cómo funciona por dentro

Tablero inclinado tipo Galton / Pachinko en 3D con pernos metálicos escalonados y hasta `4,096` canicas (`64×64`) de cristal brillante, perla cerámica o cromo metálico (`InstancedMesh` + `PMREM`). Cada canica precalcula en `prepare` una trayectoria parabólica determinista a través de `3–5` rebotes en pernos reales hasta apilarse de abajo hacia arriba en su columna exacta — `100%` reproducible al arrastrar la barra de tiempo (*scrubbing*) en `O(1)`.

#### Fundamento matemático ([`marbleDropLab.ts`](./frontend/src/studies/marbledrop/marbleDropLab.ts))

- **Disciplinas / Materias**: Probabilidad (tablero de Galton) · Mecánica Clásica (cinemática parabólica) · Acústica Modal.
- **Temas específicos**: Apilamiento monótono por columna, interpolación parabólica por tramos con micro-rebote amortiguado y síntesis modal pentatónica (`2` osciladores con razón inarmónica de vidrio/acero).

$$
y_i(u) = y_0 + (y_1 - y_0)\,u + 4\,h_{\text{arco}}\,u(1 - u), \qquad u \in [0, 1]
$$

**Parámetros reales**: `environment` (`walnut_frame`, `obsidian_acrylic`, `birch_studio`, `mint_arcade`), `marbleFinish` (`glossy_glass`, `ceramic_pearl`, `metallic_chrome`), `gridSize` (`24..64`, def. `40`), `dropPattern` (`wave_rain`, `color_sort`, `left_to_right`, `spiral_columns`), `cameraMode` (`follow_reveal`, `straight_on`, `angled_macro`), `activeDuration` (`12–120 s`, def. `42 s`), `cameraZoom` (`0.75–1.45×`), toggles `showPegs`, `revealFinalPhoto`.

```mermaid
flowchart LR
  A["Imagen RGB"] --> B["Grilla bottom-to-top por columna"]
  B --> C["Rutas parabólicas Galton O(1)"]
  C --> D["InstancedMesh cristal/cromo PMREM"]
  D --> E["Clinks modales 48 kHz"]
```

---

### 16 · BrickMosaic 3D

<p>
  <img src="https://img.shields.io/badge/Ruta-%23brickmosaic-ef4444?style=flat-square" alt="Ruta #brickmosaic" />
  <img src="https://img.shields.io/badge/Categor%C3%ADa-Mosaicos%203D-334155?style=flat-square" alt="Mosaicos 3D" />
  <img src="https://img.shields.io/badge/Acabados-ABS%20%C2%B7%20Perler%20%C2%B7%20Diamond-dc2626?style=flat-square" alt="ABS Perler Diamond" />
  <img src="https://img.shields.io/badge/WASM-k--means%2B%2B%20%2B%20Dither-dea584?style=flat-square" alt="WASM k-means" />
</p>

<img src="./docs/screenshots/lab-brickmosaic.jpg" alt="BrickMosaic 3D armando ladrillos ABS por color sobre tapete de corte verde azulado" width="100%" />

#### Cómo funciona por dentro

Mosaico táctil 3D en `3` acabados reales sobre `InstancedMesh` (hasta `64×64` = `4,096` piezas): **ladrillos ABS 1×1** con stud torneado (`LatheGeometry`), **cuentas Perler huecas** con una ola de planchado térmico final (`0.84 → 1.0`) que funde las piezas en mosaico LDPE, y **Diamond Painting** con gemas octogonales facetadas y destellos prismáticos de 4 puntas. Reutiliza `wasmRubikKmeans` (con *fallback* JS) y `quantizeRgbPalette` de [`dither.ts`](./frontend/src/shared/lab/dither.ts).

#### Fundamento matemático ([`brickMosaicLab.ts`](./frontend/src/studies/brickmosaic/brickMosaicLab.ts))

- **Disciplinas / Materias**: Aprendizaje No Supervisado · Colorimetría Digital · Geometría Paramétrica · Física Térmica Simplificada.
- **Temas específicos**: Cuantización vectorial **k-means++** determinista, difusión de error (`Floyd–Steinberg`, `Atkinson`, `Bayer 4×4`), agrupación cromática (*color-by-color*) y transición de fusión térmica por frente diagonal.

$$
\phi_{\text{melt}}(x, z, t) = \mathrm{smoothstep}\!\big(f(t) - \delta,\; f(t) + \delta,\; x + z\big)
$$

**Parámetros reales**: `craftStyle` (`lego_brick`, `perler_bead`, `diamond_drill`), `environment` (`craft_mat`, `white_studio`, `warm_oak`, `dark_slate`), `gridSize` (`24..64`, def. `40`), `paletteMode` (`true_color`, `adaptive_16`, `adaptive_24`, `adaptive_32`, `classic_bricks`), `ditherMethod` (`none`, `error_diffusion`, `atkinson`, `bayer_4`), `buildOrder` (`color_by_color`, `row_by_row`, `spiral_center`, `diagonal_wave`, `random_rain`), `activeDuration` (`12–120 s`, def. `40 s`), `cameraZoom`, `revealFinalPhoto`.

```mermaid
flowchart LR
  A["Foto"] --> B["wasmRubikKmeans + dither.ts"]
  B --> C["Orden viral (color/espiral/ola)"]
  C --> D["ABS · Perler (plancha) · Diamond (glow)"]
  D --> E["Snap ABS / sizzle térmico 48 kHz"]
```

---

### 17 · PinArt 3D

<p>
  <img src="https://img.shields.io/badge/Ruta-%23pinart-a3e635?style=flat-square" alt="Ruta #pinart" />
  <img src="https://img.shields.io/badge/Categor%C3%ADa-Arte%20%26%20Sim-334155?style=flat-square" alt="Arte & Sim" />
  <img src="https://img.shields.io/badge/M%C3%A1x-96%C3%9796%20(9%2C216%20pines)-65a30d?style=flat-square" alt="9,216 pines" />
</p>

<img src="./docs/screenshots/lab-pinart.jpg" alt="PinArt 3D con 4,096 pines en acabado neón cyber emergiendo en pulso radial" width="100%" />

#### Cómo funciona por dentro

Recrea la escultura metálica clásica de pines dentro de un marco mecanizado con pernos en las 4 esquinas y placa posterior perforada (`1024×1024`). Hasta `9,216` pines (`LatheGeometry` redondeada en `InstancedMesh`) emergen según el mapa de altura + realce de bordes Sobel bajo `4` olas deterministas mientras la cámara barre desde `-38°` lateral hasta vista frontal hero.

#### Fundamento matemático ([`pinArtLab.ts`](./frontend/src/studies/pinart/pinArtLab.ts))

- **Disciplinas / Materias**: Cálculo de Imágenes · Mecánica de Oscilaciones · Óptica PBR.
- **Temas específicos**: Estiramiento por percentiles (`3%–97%`), realce local *unsharp* + magnitud Sobel `3×3` y respuesta subamortiguada determinista por pin.

$$
z_{ij}(t) = H_{ij}\cdot\mathrm{clamp}\!\Big(1 - e^{-\zeta\,\Delta t_{ij}}\cos(\omega\,\Delta t_{ij}),\; 0,\; 1.18\Big)
$$

**Parámetros reales**: `pinFinish` (`brushed_steel`, `warm_brass`, `photo_color`, `neon_cyber`, `matte_obsidian`), `environment` (`dark_studio`, `bright_gallery`, `walnut_desk`, `slate_blue`), `waveMode` (`radial_pulse`, `sweep_wave`, `magnetic_rise`, `center_bloom`), `gridSize` (`36`, `48`, `64`, `80`, `96`), `reliefDepth` (`0.4–2.2×`, def. `1.25×`), `invertDepth`, `activeDuration` (`10–90 s`, def. `32 s`), `cameraZoom`, `revealPhotoOverlay`.

```mermaid
flowchart LR
  A["Luminancia + Sobel 3x3"] --> B["Heightmap H(i,j)"]
  B --> C["Ola determinista amortiguada"]
  C --> D["InstancedMesh 9,216 pines PBR/neón"]
  D --> E["Órbita -38° → 0° + shimmer metálico"]
```

---

### 18 · VoronoiGlass

<p>
  <img src="https://img.shields.io/badge/Ruta-%23voronoiglass-8b5cf6?style=flat-square" alt="Ruta #voronoiglass" />
  <img src="https://img.shields.io/badge/Categor%C3%ADa-Arte%20%26%20Sim-334155?style=flat-square" alt="Arte & Sim" />
  <img src="https://img.shields.io/badge/Motor-WebGL2%20JFA%20RGBA8-7c3aed?style=flat-square" alt="WebGL2 JFA" />
  <img src="https://img.shields.io/badge/M%C3%A1x-2%2C048%20celdas-6d28d9?style=flat-square" alt="2,048 celdas" />
</p>

<img src="./docs/screenshots/lab-voronoiglass.jpg" alt="VoronoiGlass renderizando vitral catedral retroiluminado de 1,024 celdas en WebGL2 JFA" width="100%" />

#### Cómo funciona por dentro

Implementa **Jump Flood Algorithm (JFA+1)** en WebGL2 puro empaquetando coordenadas `(x, y)` de `16` bits dentro de texturas `RGBA8` (`RG`/`BA`, sin requerir `EXT_color_buffer_float` — compatible con Safari/móvil). Arranca con `24` paneles orbitando y aplica mitosis ponderada por bordes Sobel + filtro *blue-noise* en grilla `64×64` hasta `2,048` cristales retroiluminados con bisectriz perpendicular exacta y *fallback* Canvas2D automático.

#### Fundamento matemático ([`voronoiGlassLab.ts`](./frontend/src/studies/voronoiglass/voronoiGlassLab.ts))

- **Disciplinas / Materias**: Geometría Computacional · Algoritmos Paralelos en GPU · Óptica.
- **Temas específicos**: Teselación de Voronoi exacta en `O(log N)` pasadas `ping-pong`, distancia perpendicular al borde entre semillas vecinas `s₁, s₂` y normalización de biseles 3D por vecindario diamante radio `2`.

$$
d_{\perp}(\mathbf{p}) = \left(\mathbf{p} - \frac{\mathbf{s}_1 + \mathbf{s}_2}{2}\right)\cdot\frac{\mathbf{s}_2 - \mathbf{s}_1}{\|\mathbf{s}_2 - \mathbf{s}_1\|}
$$

**Parámetros reales**: `glassStyle` (`stained_glass`, `crystal_shards`, `roman_stone`, `neon_cells`), `seedCount` (`256`, `512`, `1024`, `1600`, `2048`), `borderWidth` (`0.5–4.0 px`, def. `1.6 px`), `glassRelief` (`0.0–1.5×`, def. `0.85×`), `backlight` (`0.0–1.5×`, def. `0.75×`), `activeDuration` (`10–90 s`, def. `34 s`), `revealFinalPhoto`.

```mermaid
flowchart LR
  A["Sobel + blue-noise 64×64"] --> B["Splat gl.POINTS -> RGBA8 (16-bit)"]
  B --> C["Ping-pong JFA+1 O(log N)"]
  C --> D["Bisectriz exacta + relieve / contraluz"]
  D --> E["Vitral · Cristal · Romano · Neón"]
```

---

### 19 · ScratchBoard 3D

<p>
  <img src="https://img.shields.io/badge/Ruta-%23scratchboard-facc15?style=flat-square" alt="Ruta #scratchboard" />
  <img src="https://img.shields.io/badge/Categor%C3%ADa-Arte%20%26%20Sim-334155?style=flat-square" alt="Arte & Sim" />
  <img src="https://img.shields.io/badge/WASM-XDoG%20%2B%20RK2-dea584?style=flat-square" alt="WASM XDoG RK2" />
  <img src="https://img.shields.io/badge/Audio-Raspado%20ASMR-10b981?style=flat-square" alt="Raspado ASMR" />
</p>

<img src="./docs/screenshots/lab-scratchboard.jpg" alt="ScratchBoard 3D raspando lámina negra mate con buril de palo de rosa sobre foil arcoíris" width="100%" />

#### Cómo funciona por dentro

Lámina negra mate de tinta china montada en marco de madera y latón sobre escritorio 3D. Un buril físico torneado (`LatheGeometry`, punta exactamente en `(0, 0, 0)`) va sustrayendo tinta mediante `destination-out` sobre `CanvasTexture` (`1408 px` lado mayor, *scrub-safe*) para exponer una capa inferior PBR de **foil arcoíris**, **pan de oro**, **prisma holográfico**, **plata** o **color real**, soltando virutas negras `InstancedMesh` al ritmo del raspado ASMR (`2600–4800 Hz`).

#### Fundamento matemático ([`scratchBoardLab.ts`](./frontend/src/studies/scratchboard/scratchBoardLab.ts))

- **Disciplinas / Materias**: Cálculo Multivariable · Ecuaciones Diferenciales Ordinarias (EDO) · Óptica Iridiscente · Acústica / DSP.
- **Temas específicos**: Reúso de `wasmBoxBlurSeparable` + `wasmPaintGradientField` para contornos XDoG (`B_3(L) − 0.98 B_1(L)`), integración **RK2** en Etapa 1 (`0–32%`) y tramado ahusado (`-37°`, `+51°`, `+8°`) ordenado con *boustrophedon* + vecino más cercano en Etapa 2 (`32–100%`).

$$
e_{\text{XDoG}} = \mathrm{clamp}\!\big(B_3(L) - 0.98\,B_1(L)\big), \qquad \alpha_{\text{tinta}} \leftarrow \alpha_{\text{tinta}}\,(1 - m_{\text{buril}})
$$

**Parámetros reales**: `foilType` (`rainbow_foil`, `gold_leaf`, `holographic_prism`, `silver_frost`, `true_color`), `deskSurface` (`walnut_table`, `oak_desk`, `dark_slate`, `white_marble`), `cameraMode` (`artist_macro`, `overhead_desk`, `hero_angle`), `detailLevel` (`0.6–1.6×`), `hatchDensity` (`0.6–1.6×`), `contrast` (`0.75–1.8×`), `activeDuration` (`12–120 s`, def. `46 s`), `cameraZoom`, `showStylus`, `showDust`.

```mermaid
flowchart LR
  A["Foto"] --> B["WASM XDoG + tensor 2×2"]
  B --> C["RK2 contornos + trama cruzada"]
  C --> D["destination-out sobre foil PBR"]
  D --> E["Buril 1:1 + virutas + ASMR 2.6–4.8 kHz"]
```

---

## Complejidad computacional comparada

| Estudio | Fase de preparación | Render por cuadro | Memoria dominante |
| :--- | :--- | :--- | :--- |
| **Fourier Studio** | $O(N \log N)$ FFT + $O(C^2)$ TSP | $O(|K|)$ suma de epiciclos | Buffers `Float64Array(N)` |
| **PixelCut 3D** | $O(W \cdot H)$ árbol de cortes | $O(P)$ bloques (draw/instanced) | Geometría y color por celda |
| **PaintStroke 3D** | $O(W \cdot H \cdot \text{pasadas})$ + NN grilla `24×24` | $O(\Delta\text{trazos})$ incremental | Canvas simulado + `errBuf` |
| **SoundFunc** | $O(S \cdot W \cdot \tau_{\max})$ YIN | $O(\text{puntos visibles})$ + AST $\le 8\text{k}$ | Pistas `Float32Array` |
| **MacroMural 3D** | $O(H_{\text{casas}})$ instancing (`8k–16k`) | GPU `InstancedMesh` | Buffers de instancia + terreno |
| **StringArt** | $O(L \cdot N_{\text{clavos}} \cdot \overline{|l|})$ greedy | $O(\Delta\text{cuerdas})$ caché offscreen | Residual `Float32Array` |
| **DiceMosaic 3D** | $O(W \cdot H)$ unsharp + dither | GPU `InstancedMesh` SDF (`≤18k`) | 1 shader analítico (cero atlas) |
| **RubikCube 3D** | $O(6 N^2 + M \cdot N^2)$ | 3 bloques rígidos (`36` tris) + shader SDF | `6` `DataTexture` `RGBA8` (`≤1.57 MB` en `256³`) |
| **DominoMosaic 3D** | $O(C \cdot R)$ layout (`≤23k`) | GPU `InstancedMesh` + `2048²` shadow | Instancias + `RoomEnvironment` |
| **MatrixASCII** | $O(\text{cols} \cdot \text{rows})$ | $O(\text{celdas})$ + Post-FX | Canvas offscreen de efecto |
| **FluidReveal** | 20 pasos precalentamiento FBO | $O(\text{SIM}^2 \cdot 18 + \text{DYE}^2)$ GPU | 2× vel + 2× press + 2× dye + bloom |
| **PencilSketch 3D** | $O(W \cdot H)$ XDoG/tensor + trazos | $O(\Delta\text{trazos})$ + WebGL `PCFSoftShadowMap` | Textura `≤2048 px` (`4K`) + mallas `Instanced/3D` + `RoomEnvironment` |
| **JellyCut 3D** | $O(W \cdot H)$ árbol de cortes (`timelinePlanner`) | GPU `InstancedMesh` softbody (`≤16,384` instancias) | 1 shader `onBeforeCompile` + `RoomEnvironment` |
| **LaserEtch 3D** | $O(W \cdot H)$ Sobel + scanlines CNC | $O(\Delta\text{líneas})$ `workCanvas` + brasa | Texturas `≤1024²` + `emberCanvas` + partículas |
| **MarbleDrop 3D** | $O(N)$ rutas parabólicas Galton (`≤4,096`) | $O(N)$ closed-form en `InstancedMesh` | Arrays tipados planos + `PMREM` |
| **BrickMosaic 3D** | $O(N \cdot k)$ `rubik_kmeans` + `dither` | GPU `InstancedMesh` (`≤4,096` piezas) | Mallas ABS/Perler/Diamond + chispas |
| **PinArt 3D** | $O(W \cdot H)$ *heightmap* + Sobel `3×3` | GPU `InstancedMesh` (`≤9,216` pines) | Buffers de instancia + `RoomEnvironment` |
| **VoronoiGlass** | $O(N_{\text{seeds}})$ muestreo Sobel + *blue-noise* | GPU WebGL2 JFA+1 (`O(\log M)` pases `RGBA8`) | 2 FBO `RGBA8` + textura semilla `GL_POINTS` |
| **ScratchBoard 3D** | $O(W \cdot H)$ XDoG + RK2 (`WASM`) | $O(\Delta\text{trazos})$ `destination-out` + buril | Foil PBR + `CanvasTexture` `1408 px` |

---

## Núcleo Rust / WebAssembly (`prism-core`)

Prism Studio incorpora un módulo numérico **zero-dependency en Rust compilado a WebAssembly** ([`prism-core/`](./prism-core/)) sin `wasm-bindgen` ni `wasm-pack`: solo C-ABI `extern "C"` operando directo sobre memoria lineal de WASM (`wasm_alloc` / `wasm_dealloc`), `opt-level = 3`, `lto = true`, `panic = "abort"` y `strip = true`, con **fallback automático a TypeScript** si WebAssembly no está disponible.

- **Tamaño del `.wasm`**: `103.4 kB` (`103,375 B`) sin comprimir / **`41.2 kB` gzip** (`41,167 B`, embebido inline en base64 dentro de [`index.html`](./index.html), sin servidores ni headers COOP/COEP). `StringArt` ejecuta el solver mono y RGB conjunto en un **Web Worker inline (Blob)** para no bloquear el hilo principal.
- **Portabilidad intacta**: funciona igual en **GitHub Pages**, `localhost` y `file://`.
- **Cero sobreingeniería**: React, Three.js, shaders GLSL, Web Audio y WebCodecs permanecen en JS/navegador donde ya rinden al máximo; Rust acelera únicamente los cuellos de botella de CPU pura.

| Kernel (`prism-core`) | Carga medida (Node v25 · ARM64) | JS | Rust/WASM | Factor | Paridad |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **`paint_gradient_field`** | Doble gaussiano + Sobel + tensor 2D (`560×560`) | `96.6 ms` | **`13.9 ms`** | **`6.97×`** | Verificada |
| **`stringart_solve_greedy`** | `280` clavos / `4,200` cuerdas (caché `u16`) | `377.2 ms` | **`103.8 ms`** | **`3.64×`** | Simétrica (mismo conteo) |
| **`stringart_solve_greedy`** | `220` clavos / `2,600` cuerdas (caché `u16`) | `173.8 ms` | **`50.6 ms`** | **`3.43×`** | Simétrica (mismo conteo) |
| **`fft_radix2`** | Cooley-Tukey `f64` (`N=8192 × 20`) | `9.2 ms` | **`3.5 ms`** | **`2.61×`** | Test inverso `<1e-11` |
| **`paint_error_buf`** | Distancia residual RGBA (`560×560`) | `2.5 ms` | **`1.2 ms`** | **`2.07×`** | Exacta |
| **`bg_flood_fill`** | BFS recorte de fondo (`1024×1024`) | `11.9 ms` | **`6.3 ms`** | **`1.88×`** | `diffs = 0` |
| **`yin_detect_pitch`** | YIN CMND (`120` frames, `win=794`) | `10.2 ms` | **`8.7 ms`** | **`1.17×`** | `440.08 Hz` |
| **`bilateral_smooth`** | Filtro bilateral 2 pasadas (`512×512`) | `20.6 ms` | **`17.8 ms`** | **`1.16×`** | `maxDiff = 0` |
| **`dither_quantize_rgb`** | Floyd-Steinberg (`512×512`, `6` tonos) | `18.1 ms` | `18.7 ms` | `0.97×` | `diffs = 0` |

Además incluye `unsharp_3x3`, `box_blur_sep` (`DiceMosaic`, `StringArt` `5×5` y `PencilSketch 3D`), `rubik_kmeans` (k-means++ determinista `12` iteraciones, reutilizado también por `PencilSketch 3D` para el rack de `8` lápices de color) y `paint_nn_order` (grilla espacial `24×24`, mantenida y probada en `prism-core`; `PaintStroke 3D` y `PencilSketch 3D` usan ahora encadenamiento boustrophedon con reversa `p0↔p1`).

#### Referencia completa de la frontera C-ABI (`17` funciones exportadas + `memory`, `0` imports)

| Símbolo exportado (`lib.rs`) | Módulo Rust | Estudios consumidores | Validación / guarda en frontera |
| :--- | :--- | :--- | :--- |
| `wasm_alloc` / `wasm_dealloc` | `lib.rs` | [`prismCore.ts`](./frontend/src/shared/wasm/prismCore.ts) | Alineación válida, `checked_mul`, liberación en `finally` (`freeAll`) |
| `stringart_solve_greedy` | `stringart.rs` | `StringArt` (Blob Worker) | `safe_slice_ref`/`safe_slice_mut`, retorno `0` si `emitted <= 0` |
| `stringart_solve_rgb_greedy` | `stringart.rs` | `StringArt` RGB (Blob Worker) | Múltiples carretes con paridad de índices `u16` |
| `dither_quantize_rgb` | `dither.rs` | `DiceMosaic`, `RubikCube`, `MatrixASCII` | Rango de paleta `[1, 256]`, chequeo de longitud `w·h·3` |
| `dither_quantize_ramp` | `dither.rs` | `DiceMosaic`, `MatrixASCII` | `11` métodos de cuantización escalar |
| `fft_radix2` | `fft.rs` | `Fourier Studio` | Exige `N` potencia de 2 (verificado antes de reservar) |
| `detect_bpm` | `audio.rs` | `SoundFunc` | Autocorrelación de envolvente sobre mono `f32` |
| `yin_detect_pitch` | `audio.rs` | `SoundFunc` | Estimador CMND con umbral aperiódico |
| `paint_error_buf` | `paintstroke.rs` | `PaintStroke 3D` | Distancia residual RGBA con `safe_slice_*` |
| `paint_gradient_field` | `paintstroke.rs` | `PaintStroke 3D`, `PencilSketch 3D` | Doble gaussiano + Sobel + tensor de estructura `2×2` |
| `paint_nn_order` | `paintstroke.rs` | `prism-core` (suite de tests) | Orden vecino más cercano sobre grilla `24×24` |
| `bilateral_smooth` | `filters.rs` | `PencilSketch 3D`, preprocesado | Guarda `NaN`/`Infinity` en `smooth_strength` → `null` |
| `bg_flood_fill` | `filters.rs` | `imageFraming.ts` (todos los labs visuales) | BFS con `safe_slice_mut`, cero diferencias frente a TS |
| `unsharp_3x3` | `filters.rs` | `DiceMosaic`, `StringArt`, `PencilSketch 3D` | `sanitize_finite` en coeficientes y bordes |
| `box_blur_sep` | `filters.rs` | `DiceMosaic`, `StringArt`, `PencilSketch 3D` | Pasadas separables `H`/`V` con `sanitize_finite` |
| `rubik_kmeans` | `palette.rs` | `RubikCube 3D`, `PencilSketch 3D` | Inicialización determinista k-means++ (`k > 0`, `12` iters) |

**Seguridad ante fallos y reproducibilidad**: [`prismCore.ts`](./frontend/src/shared/wasm/prismCore.ts) envuelve cada invocación con `handleWasmError`: si una instancia `panic = "abort"` llegase a lanzar `WebAssembly.RuntimeError`, el módulo se desactiva de forma permanente en esa sesión y todas las llamadas futuras caen sin errores visibles a la implementación TypeScript. El CI fija **`rustc 1.100.1`** para producir un binario `prism_core.wasm` **idéntico byte a byte** entre macOS ARM64 y Ubuntu `x86_64` (el binario no contiene rutas locales `/Users/...`, solo `/rustc/<commit>` y `dlmalloc.rs`).

**Conteo de lenguajes (`.gitattributes`)**: [`index.html`](./index.html), `prismCoreBytes.ts` y `prism_core.wasm` están marcados como `linguist-generated=true` en [`.gitattributes`](./.gitattributes) para que las estadísticas del repositorio reflejen el código fuente real (TypeScript, CSS, Rust, Python, HTML y Shell) en lugar de quedar ocultas por el bundle compilado.

**Compilar y probar `prism-core`** (requiere `rustup target add wasm32-unknown-unknown`):

```bash
./prism-core/build.sh    # corre cargo test (13 tests), compila wasm32 release y regenera prismCoreBytes.ts
cd frontend && npm run build
```

---

## Presupuesto del bundle, arquitectura 60 FPS y optimizaciones

### Desglose real de [`index.html`](./index.html)

| Componente inline | Tamaño (caracteres) | Cuota | Notas |
| :--- | :---: | :---: | :--- |
| **JavaScript** *(React 19 + Three.js 0.174 + 19 motores)* | `2,374,529` | **`83.6%`** | Único bloque no reducible sin code splitting ni quitar Three.js |
| **Fuentes `woff2`** *(Inter `400/600/700/900` + JetBrains Mono `400/700`)* | `206,760` | **`7.3%`** | Pesos `500`, `800` y mono `600` podados en `fonts.css` |
| **Rust / WASM** *(`prism_core.wasm` en base64)* | `137,836` | **`4.9%`** | `103,375 B` crudos / `41.2 kB` gzip (`17` funciones C-ABI + `memory`, `0` imports) |
| **CSS puro** *(`suite.css` + `studio-common.css` + `fourier.css` + `studio3d.css`)* | `116,452` | **`4.1%`** | **`18.0 kB` gzip-6** minificado inline; tokens/reglas muertas podadas |
| **Total [`index.html`](./index.html)** | **`2,841,274 B` UTF-8** | **`100%`** | **`947,812 B` (`~948 kB`) gzip-6** · `945,564 B` gzip-9 |

### Evolución del bloque de optimización (`36dd06c` → `c32c9fe`)

| Commit | Cambio principal | Raw (`index.html`) | Gzip-6 | Impacto adicional |
| :--- | :--- | :---: | :---: | :--- |
| *Base (`7301823`)* | Estado previo al bloque | `2,582.88 kB` | `896.05 kB` | — |
| **`36dd06c`** | Poda `woff2`, `COMMON_EN_MAP` (`-561` duplicados), `subscribeProgress` a 60 FPS | `2,475.99 kB` | `820.83 kB` | **-106.9 kB raw / -75.2 kB gz (`-8.4%`)** |
| **`9957d8b`** | `rustc 1.100.1` fijado en CI + `sha256sum` en mismatch WASM | `2,475.99 kB` | `820.83 kB` | Paridad reproducible ARM64 ↔ `x86_64` |
| **`2eeee8c`** | `SharedTransportBar`, `StageZoomHud` y `OriginPip` unificados (`-35` i18n) | `2,452.84 kB` | `814.67 kB` | **`-707` LOC netas** |
| **`12cdbf0`** | Poda CSS muerto (`--accent-strong`, `.zoom-fs-btn`) y fusión de duplicados | `2,450.89 kB` | `814.32 kB` | **`-79` LOC netas** |
| **`aaff722`** | Mux MP4/MOV zero-copy, `1× chaosWarp` en Fluid, batching ASCII | `2,451.02 kB` | `814.58 kB` | **~50% menos pico RAM al exportar MP4**, shader 3× más ligero |
| **`c32c9fe`** | `PreviewToolsPill`, poda de exports muertos, `esbuild`, Actions `v7` y 4 tests | **`2,449.00 kB`** | **`814.32 kB`** | **-133.9 kB raw / -81.7 kB gz (`-9.1%`)** · `0` warnings CI |

### Aislamiento de progreso a 60 FPS (cero re-renders de React)

Durante reproducción o arrastre de la línea de tiempo (*scrubbing*), los motores **no** llaman `setState`. En su lugar emiten a través de `subscribeProgress`, y [`SharedTransportBar.tsx`](./frontend/src/shared/SharedTransportBar.tsx), la telemetría del header y el cursor del `PianoRollEditor` actualizan directamente los nodos DOM vía `ref` y `classList`:

```mermaid
sequenceDiagram
    participant RAF as Motor (requestAnimationFrame / seek)
    participant Sub as subscribeProgress(cb)
    participant TB as SharedTransportBar (DOM refs)
    participant PR as PianoRollEditor (data-sf-step-*)
    participant React as Árbol React (Sidebar / Gallery / Hub)
    RAF->>Sub: emitProgress(t, duration, telemetría)
    Sub->>TB: ref.value / --range-pct / textContent
    Sub->>PR: classList.toggle('is-current' / 'is-now')
    Note over React: 0 re-renders durante play o scrub continuo
```

### Optimizaciones clave de runtime y memoria

- **Muxer ISO BMFF zero-copy** ([`videoExportCore.ts`](./frontend/src/shared/videoExportCore.ts)): `buildIsoBmffVideoParts()` devuelve `[ftyp, moovFinal, mdatHeader, ...mdatParts]` y entrega los segmentos directamente a `new Blob(parts, { type })`, evitando duplicar el video completo (50–150 MB) en un `Uint8Array` contiguo adicional; `mp4Box()` escribe cabecera + payload en una sola reserva.
- **Shader `FluidReveal` 3× más ligero** ([`fluidLab.ts`](./frontend/src/studies/fluid/fluidLab.ts)): en `DISPLAY_FRAG`, el relieve especular (`uShading > 0.5 && chaos > 0.02`) ahora muestrea `uPhoto` en `warped + (0.0045, 0)` y `warped + (0, 0.0045)` en vez de re-ejecutar `chaosWarp()` (`9` pasadas de curl + `5` vórtices) **3 veces por píxel** a `1080×1920`.
- **Batching de corridas horizontales en `MatrixASCII`** ([`effectsRenderer.ts`](./frontend/src/studies/ascii/effectsRenderer.ts)): durante `rain_lock`, `decrypt`, `pixel_wave`, `diag_tr` y `spiral_lock`, las celdas desbloqueadas contiguas de cada fila se copian con una sola llamada `drawImage` (`runStartX..runEndX`), reduciendo miles de blits individuales a ~`1` por fila junto con caché `lastFillStyle` y strings de color precalculados fuera del ciclo.

---

## Internacionalización y componentes compartidos

### Pipeline bilingüe `Auto | ES | EN` cero-dependencias

- **Detección automática** ([`i18n.ts`](./frontend/src/shared/i18n.ts), [`i18nContext.tsx`](./frontend/src/shared/i18nContext.tsx)): `resolveLocale()` selecciona español (`'es'`) cuando el idioma del navegador empieza por `es*` e inglés (`'en'`) para cualquier otro código, con conmutación en caliente desde la barra superior (sin recargar la página ni perder sesiones vivas).
- **Overlays de canvas universales**: los títulos y estados dibujados sobre los videos/exports (`CANVAS_STAGE_EN`, `Fourier`, `SoundFunc`, `DiceMosaic`, `RubikCube`, `DominoMosaic`, `MatrixASCII`, `FluidReveal`, `PencilSketch`) se mantienen en inglés universal para facilitar compartir clips internacionalmente.
- **Deduplicación centralizada** ([`i18nCommon.ts`](./frontend/src/shared/i18nCommon.ts)): **`COMMON_EN_MAP`** agrupa **`162` claves exactas compartidas** + helper `lookupEn()`. Cada diccionario (`labI18n.ts` y los `5` `studies/*/i18n.ts`) hace spread `...COMMON_EN_MAP` primero y conserva únicamente claves propias o *overrides* intencionales (**`596` entradas duplicadas eliminadas**: `561` en `36dd06c` + `35` en `2eeee8c`).

### Primitivas de UI y hooks unificados (`frontend/src/shared/`)

| Módulo | Rol en la suite (`19` labs) |
| :--- | :--- |
| [`StudioInspectorShell.tsx`](./frontend/src/shared/StudioInspectorShell.tsx) | Panel lateral izquierdo de `348 px`, riel vertical de iconos, acordeones y CTA fijo inferior |
| [`StudioSourceSection.tsx`](./frontend/src/shared/StudioSourceSection.tsx) | Carga de archivo, drag & drop, pegado global, selector URL, presets y encuadre |
| [`SharedTransportBar.tsx`](./frontend/src/shared/SharedTransportBar.tsx) | Barra de transporte y banner de exportación con progreso 60 FPS vía `ref`, `extraExportSlot` (`WAV` en SoundFunc) y escala normalizada (`0..2000` en Fourier) |
| [`StageZoomHud.tsx`](./frontend/src/shared/StageZoomHud.tsx) | Controles `−`, `%`, `+`, `Reset view` + helpers `STAGE_ASPECT_OPTIONS`, `getStageInternalResolution` y `computeWorkspaceGridStyle` |
| [`OriginPip.tsx`](./frontend/src/shared/OriginPip.tsx) | Miniatura flotante de referencia original con estado colapsable propio |
| [`PreviewToolsPill.tsx`](./frontend/src/shared/PreviewToolsPill.tsx) | Pill flotante unificada (`Erase color | Move image | Undo/Clear | CTA`) en `LabWorkspace`, `PixelCut`, `MacroMural` y `PaintStroke` |
| [`ConfirmReplaceModal.tsx`](./frontend/src/shared/ConfirmReplaceModal.tsx) | Diálogo de confirmación accesible al reemplazar insumos activos |
| `useStageViewportGestures.ts` | Zoom anclado al cursor, paneo táctil/ratón, doble clic reset y herramienta gotero/arrastre |
| `useStageFullscreen.ts` | Pantalla completa con fallback CSS (`is-stage-fullscreen`) y cierre con `Esc` |
| `usePlaybackSpaceShortcut.ts` | Atajo global `Espacio` que respeta inputs, modales y botones enfocados |
| `useGlobalImageDrop.ts` / `useGuardedSourceAction.ts` | Drop/paste global con validación `dropHelper.ts` y protección contra sobrescritura accidental |

---

## Suite de pruebas y CI reproducible

### Pruebas unitarias en Node (`30/30`, `frontend/tests/core.test.mjs`)

Ejecutadas con `node:test` + `esbuild 0.25.12` (declarado explícitamente en `devDependencies`):

| Dominio | Pruebas incluidas |
| :--- | :--- |
| **Seguridad y red** (`3`) | `unwrapClientImageUrl` · `iniciar.py` `validate_youtube_url` · `iniciar.py` `_parse_local_host_header`, `</head>` final y redirects codificados |
| **Rust / WASM** (`3`) | Instanciación, `NaN`/bounds y paridad JS · byte-sync `prism_core.wasm` ↔ `PRISM_CORE_WASM_B64` · parity happy-path de `8` wrappers adicionales + overflow `detect_bpm` |
| **Dither y color** (`3`) | `quantizeRgbPalette` + `11/11` `quantizeScalarRamp` · `bayer_2`/`bayer_8`/`ordered` · `atkinson`/`burkes`/`sierra_lite` deterministas y distintos |
| **Matemáticas y AST** (`3`) | `mathParser` (`piecewise`, presupuesto recursión) · `atan2` y `cmpChain` · `phi`, `f(x) == 1` y preferencia de expresión sobre constante auxiliar |
| **Export y media** (`6`) | `gifEncoder` (`NETSCAPE2.0` + LZW + buffer corto) · `wavEncoder` RIFF/PCM · `videoExportCore` resoluciones/FPS · `buildIsoBmffVideoParts` zero-copy · `MOV`/sin-audio (`stss`/`stsz`/`stco`), ASC `44.1 kHz` mono y `esds` base-128 |
| **Simulaciones y planificadores** (`6`) | `Rubik` biyección `S·S⁻¹=I`, `S⁴=I` (`N=2..5`, capa interior `axis=1`) · `Domino` contact clamp · `pixelcut` `timelinePlanner` (`1 → 256`) · `mural` `timelinePlanner` (`combo`/`orbit`/`paint`) · `paintstroke` `timelinePlanner` · `ascii` `effectsCatalog` (`105` IDs únicos) |
| **Export ASCII e i18n** (`6`) | `asciiExport` doble inversión/surrogates/`bgOverrideHex` · `buildAsciiHtmlDocument` `lang` (`en`/`es`) · `resolveLocale` y paridad · `labI18n` (`14` labs declarativos + `105` efectos) · `5` módulos `i18n.ts` custom · claves/templates Wave 2 |

### Pruebas unitarias en Rust (`13/13`, `prism-core/src/`)

| Archivo | Tests |
| :--- | :--- |
| `stringart.rs` | `greedy_finds_dark_chord_and_reduces_residual` · `rgb_greedy_picks_cobalt_thread_for_blue_band` |
| `palette.rs` | `kmeans_recovers_distinct_primary_colors` |
| `dither.rs` | `rgb_closest_picks_exact_colors` · `ramp_fs_produces_mixed_levels_for_midgray` |
| `paintstroke.rs` | `gradient_field_detects_vertical_edge` · `nn_order_visits_all_strokes_starting_closest` |
| `filters.rs` | `bilateral_preserves_masked_background_and_smooths_fg` · `bg_flood_fill_removes_border_keeps_center` · `box_blur_preserves_constant_field` · `box_blur_and_unsharp_sanitize_non_finite_values` |
| `fft.rs` | `forward_then_inverse_recovers_signal` |
| `audio.rs` | `yin_detects_a4_440hz` |

### Pipeline de GitHub Actions ([`.github/workflows/ci.yml`](./.github/workflows/ci.yml))

Cada `push` o `pull_request` a `main` ejecuta en `ubuntu-latest` (`timeout-minutes: 20`, `node-version: 22` para build/tests, **`0` warnings** con Actions `node24` fijadas por **commit SHA inmutable**: `checkout@3d3c42e5...` / `v7.0.1`, `setup-node@8fccf151...` / `v7.2.0` y `dtolnay/rust-toolchain@e3de266d...`):

| Paso | Comando / verificación | Garantía |
| :---: | :--- | :--- |
| **1** | `python3 -m py_compile iniciar.py` · `bash -n Abrir_PrismStudio.command prism-core/build.sh` | Sintaxis de lanzadores |
| **2** | `cargo fmt --check` · `cargo clippy --locked --all-targets -- -D warnings` · `clippy --locked --target wasm32-unknown-unknown -- -D warnings` | Formato y cero warnings Rust nativo y WASM |
| **3** | `cargo test --locked --manifest-path prism-core/Cargo.toml` | `13/13` tests numéricos en Rust |
| **4** | `rustc 1.100.1` (`cargo build --locked`) + `cmp` + `sha256sum` + verificación base64 `prismCoreBytes.ts` | Binario WASM reproducible byte a byte con diagnósticos |
| **5** | `npm ci` · `npm run build` (`tsc` browser + node + `vite build`) | Build estricto single-file |
| **6** | `git diff --exit-code index.html` | El [`index.html`](./index.html) publicado coincide exactamente con el código fuente |
| **7** | `npm test` (`node --test tests/core.test.mjs`) | `30/30` pruebas JS, i18n, planners, zero-copy MP4, `iniciar.py` y paridad WASM |

---

## Cómo ejecutar

### Opción 1 — Archivo portable [`index.html`](./index.html)
Abre [`index.html`](./index.html) directamente o publícalo en GitHub Pages. No requiere instalación para los 11 motores de imagen ni para presets, archivos locales, MIDI y fórmulas en **SoundFunc**.

> **macOS**: [`Abrir_PrismStudio.command`](./Abrir_PrismStudio.command) ejecuta `python3 ./iniciar.py` (servidor `127.0.0.1` con soporte YouTube) y solo cae a `open "./index.html"` vía `file://` si falta `python3` o `iniciar.py`.

### Opción 2 — Lanzador local endurecido con soporte YouTube ([`iniciar.py`](./iniciar.py))
Requiere Python 3 y (solo para YouTube) [`yt-dlp`](https://github.com/yt-dlp/yt-dlp) y [`ffmpeg`](https://ffmpeg.org/):

```bash
python3 iniciar.py
```

Levanta el servidor en `http://127.0.0.1:4198/` (o el siguiente puerto libre), sirve únicamente `/` e `/index.html` y abre el navegador.

### Opción 3 — Desarrollo y compilación con Vite
```bash
cd frontend
npm install
npm run dev         # http://localhost:5198/ con middleware /api/yt-*
npm test            # Pruebas unitarias (dropHelper, dither, mathParser, WASM, GIF, videoExport y cobertura i18n)
npm run typecheck   # tsc -p tsconfig.json --noEmit && tsc -p tsconfig.node.json --noEmit
npm run build       # npm run typecheck && vite build → ../index.html (archivo único)
```

**Integración continua ([`.github/workflows/ci.yml`](./.github/workflows/ci.yml))**: ver la tabla detallada en [Suite de pruebas y CI reproducible](#suite-de-pruebas-y-ci-reproducible) (`py_compile`, `bash -n`, `cargo fmt`, `clippy --locked` nativo y `wasm32`, `13` tests Rust, WASM reproducible con `rustc 1.100.1`, `npm ci`, `npm run build`, `git diff --exit-code index.html` y `30` pruebas JS).

---

## Referencia de la API local de YouTube

Implementada simétricamente en [`iniciar.py`](./iniciar.py) y [`frontend/vite.config.ts`](./frontend/vite.config.ts) solo para `127.0.0.1` / `localhost`:

| Método y ruta | Cuerpo JSON | Respuesta `200 OK` | Códigos de error (`iniciar.py`) |
| :--- | :--- | :--- | :--- |
| `GET /api/yt-status` | *(ninguno)* | `{"ok": true, "ytDlp": true, "ffmpeg": true}` | `403` Host/Origin inválido |
| `POST /api/yt-info` | `{"url": "https://youtu.be/..."}` | `{"ok": true, "title": "...", "duration": 213.0, "uploader": "..."}` | `400` URL/JSON · `403` Origen · `415` Content-Type · `422` `yt-dlp` · `429` Concurrencia (`>2`) · `500` · `503` Sin `yt-dlp` · `504` Timeout (`30 s`) |
| `POST /api/yt-audio` | `{"url": "https://youtu.be/...", "startSec": 0, "durationSec": 16}` | **`audio/wav`** estéreo `44,100 Hz` `pcm_s16le` (streaming directo) | `400` (no numérico/no finito; los finitos se recortan a `[0,36000]` y `[4,35]`) · `403` · `415` · `422` · `429` · `500` · `503` · `504` (`75 s` / `35 s`) |

```bash
curl -sS http://127.0.0.1:4198/api/yt-status
```

---

## Exportación, muxer ISO BMFF y compatibilidad

[`videoExportCore.ts`](./frontend/src/shared/videoExportCore.ts) incluye un **muxer binario ISO BMFF propio** (sin `ffmpeg.wasm` de `30 MB`) que ensambla los átomos MP4 (`isom`/`avc1`) y MOV QuickTime (`qt  `) mediante **`buildIsoBmffVideoParts()`** — devolviendo `[ftyp, moovFinal, mdatHeader, ...mdatParts]` directo a `new Blob(parts, { type })` sin duplicar el video completo en RAM (y manteniendo `buildIsoBmffVideoFile()` como wrapper `Uint8Array`), con `vidTimescale = 90,000 Hz` y `vidStep = round(90000 / fps)`:

```mermaid
flowchart TD
    Root["Archivo MP4 / MOV"] --> FTYP["ftyp (isom/avc1 ó qt  )"]
    Root --> MOOV["moov"]
    Root --> MDAT["mdat (chunks H.264 + AAC)"]
    MOOV --> MVHD["mvhd"]
    MOOV --> VTRAK["trak (video) → tkhd → mdia (mdhd, hdlr, minf)"]
    MOOV --> ATRAK["trak (audio) → tkhd → mdia (mdhd, hdlr, minf)"]
    VTRAK --> VSTBL["stbl: stsd (avc1/avcC) · stts · stss · stsc · stsz · stco"]
    ATRAK --> ASTBL["stbl: stsd (mp4a/esds) · stts · stsc · stsz · stco"]
```

| Formato | Resoluciones (`9:16` / `1:1` / `16:9`) | Motor | Detalles técnicos |
| :--- | :--- | :--- | :--- |
| **MP4** | `1080×1920` / `1080×1080` / `1920×1080` | **WebCodecs** (`VideoEncoder` H.264 + `AudioEncoder` AAC) | Backpressure de colas y aislamiento si falla `AudioEncoder` |
| **MOV** | Mismas resoluciones | **WebCodecs** contenedor QuickTime | Cancelación limpia desde barra de transporte o `Export` |
| **WebM** *(o MP4 Safari)* | Mismas resoluciones | `MediaRecorder` + `captureStream(0)` + `requestFrame()` | Frame 0 dibujado antes de audio; `ObjectURL` revocado a los `30 s` |
| **GIF animado** *(todos los 19 labs)* | Proporción directa (`≤640 px`) o del lienzo (`≤520–560 px`) | [`gifEncoder.ts`](./frontend/src/shared/gifEncoder.ts) propio (GIF89a + median-cut 256c + LZW) en **Blob Web Worker** | Transferable zero-copy, handshake `'ready'`, bucle `NETSCAPE2.0` y fallback síncrono |
| **WAV** *(SoundFunc)* | Estéreo **`48 kHz`** | `OfflineAudioContext` + `wavEncoder.ts` | Loop exacto sin pérdida |
| **PNG** | Resolución activa del lienzo | Captura directa de canvas | Instantáneo desde barra inferior |

| Entorno | 11 estudios imagen | SoundFunc (Local/MIDI/Fórmula) | YouTube (`/api/yt-*`) | Export MP4/MOV |
| :--- | :---: | :---: | :---: | :---: |
| Chrome / Edge / Brave (escritorio) | Completo | Completo (+ captura de pestaña) | Con `iniciar.py` / Vite | WebCodecs nativo |
| Firefox (escritorio) | Completo | Completo | Con `iniciar.py` / Vite | WebM / fallback según versión |
| Safari (macOS / iOS moderno) | Completo | Completo | Con `iniciar.py` (macOS) | `MediaRecorder` MP4 / WebM |
| GitHub Pages / estático | Completo | Sin YouTube (cero sondeos) | No aplica | Según navegador |
| `file://` (sin servidor / fallback de [`Abrir_PrismStudio.command`](./Abrir_PrismStudio.command)) | Completo | Sin YouTube (`clipboard.read()` restringible) | No aplica | Según navegador |

---

## Cómo añadir un 20º laboratorio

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
3. **Compila**: `cd frontend && npm run build`. El estudio aparecerá automáticamente en Launch Dock, Hub, `SuiteNavbar`, ruta `#milab` y el menú **Enviar imagen**.

---

## Arquitectura

```mermaid
flowchart TD
    Hub["HubLanding + Launch Dock (19 iconos)"] --> App["App.tsx (Hash Routing · Sesiones · Handoff)"]
    Nav["SuiteNavbar (Picker · Enviar imagen · Tema)"] --> App
    App --> Shell["StudioInspectorShell (348 px, pestañas persistentes)"]
    App --> Base["5 Motores Base (Fourier · PixelCut · PaintStroke · MacroMural · SoundFunc)"]
    App --> Lab["LabWorkspace + labEngine.ts"]
    Lab --> Extra["14 Motores Procedurales (StringArt · Dice · Rubik · Domino · MatrixASCII · Fluid · PencilSketch · JellyCut · LaserEtch · MarbleDrop · BrickMosaic · PinArt · VoronoiGlass · ScratchBoard)"]
    Base --> Shared["videoExportCore · gifEncoder · i18n/i18nCommon · SharedTransportBar · StageZoomHud · OriginPip · PreviewToolsPill · dither · imageFraming · dropHelper · threeDispose"]
    Extra --> Shared
    Shared --> Wasm["prism-core (Rust/WASM · 17 funciones + memory · fallback TS · Blob Worker StringArt)"]
    Base -->|"Solo localhost"| YT["iniciar.py / Vite Middleware (/api/yt-*)"]
```

```text
prism-studio/
├── .gitattributes              # Marca bundle/WASM como linguist-generated + binarios
├── .github/workflows/ci.yml    # CI node24 SHAs fijados (checkout@v7.0.1, setup-node@v7.2.0, node 22, rustc 1.100.1, --locked)
├── index.html                  # Build portable único (~2.84 MB / ~948 kB gzip)
├── iniciar.py                  # Servidor local endurecido + puente opcional yt-dlp/ffmpeg
├── Abrir_PrismStudio.command   # Lanzador macOS (prefiere iniciar.py; fallback a ./index.html)
├── README.md
├── docs/screenshots/           # 23 capturas reales (dark/light hero, grid, móvil y los 19 estudios)
├── prism-core/                 # Núcleo cero-dependencias Rust -> WASM (103.4 kB / 41.2 kB gzip)
│   ├── Cargo.toml
│   ├── build.sh                # cargo test (13 tests) + wasm32 release + prismCoreBytes.ts
│   └── src/                    # lib.rs, stringart.rs, paintstroke.rs, filters.rs, palette.rs, dither.rs, fft.rs, audio.rs
└── frontend/
    ├── app.html                # HTML fuente, pre-paint de tema y favicon SVG
    ├── package.json            # React 19, TypeScript 5.8, Three.js 0.174, Vite 6.3, esbuild 0.25.12, @fontsource
    ├── tsconfig.json           # Typecheck estricto de navegador
    ├── tsconfig.node.json      # Typecheck estricto de vite.config.ts
    ├── vite.config.ts          # vite-plugin-singlefile + middleware local /api/yt-* endurecido
    ├── tests/core.test.mjs     # 30 pruebas unitarias, planners, zero-copy MP4, iniciar.py, i18n y paridad WASM (node:test + esbuild)
    └── src/
        ├── App.tsx             # Hash routing, sesiones vivas y handoff entre estudios
        ├── main.tsx
        ├── config/brand.ts     # Marca (STUDIO_BRAND) y catálogo (STUDY_CATALOG)
        ├── components/         # AppErrorBoundary, HubLanding, SuiteNavbar, StudyCardPreview, PrismAmbientCanvas
        ├── shared/             # i18n, i18nCommon, Inspector, SharedTransportBar, StageZoomHud, OriginPip, PreviewToolsPill, gifEncoder, exportCore, dropHelper, threeDispose
        │   ├── wasm/           # prismCore.ts (C-ABI + failover TS), prismCoreBytes.ts, prism_core.wasm
        │   └── lab/            # LabWorkspace, labEngine.ts, labI18n.ts, dither, audioUtils, sharedPresets, types
        ├── styles/             # fonts.css (woff2-only), suite.css, studio-common.css, studio3d.css
        └── studies/            # 19 módulos independientes (5 custom con i18n.ts + 14 labs declarativos en extraLabs.ts)
```

---

## Privacidad y seguridad auditada

1. **Allowlist estática estricta** en [`iniciar.py`](./iniciar.py): hereda directo de `BaseHTTPRequestHandler`, solo responde `GET` a `/` e `/index.html`, devuelve `405` a `HEAD` y `404` a `/.git/config`, `/iniciar.py` o dotfiles.
2. **Defensa DNS-rebinding y CSRF simple** (simétrica en `iniciar.py` y `vite.config.ts`): valida `Host` (`127.0.0.1` / `localhost` / `[::1]`), exige `Origin` con esquema `http://` cuando está presente, valida `Sec-Fetch-Site` y `Content-Type: application/json` (`403` / `415`).
3. **Validación estricta de URLs de YouTube**: exige `https://`, bloquea credenciales (`@` en `netloc`), `\`, caracteres de control, puertos custom y `/redirect`; admite solo `youtube.com`, `youtu.be`, `music.youtube.com` y `youtube-nocookie.com`, devolviendo la URL normalizada.
4. **Aislamiento y resiliencia de subprocesos**: `yt-dlp` y `ffmpeg` corren sin `shell=True`, en sesión/grupo de procesos propio (`killpg` al cancelar o expirar timeout para no dejar `ffmpeg` huérfanos), con `--ignore-config`, `--no-exec`, `--use-extractors youtube`, `--max-filesize 60M`, `--socket-timeout 15`, semáforo (`2`), tope de `8 MB` en stdout de metadatos, guarda `headers_sent` en streaming WAV y errores sanitizados sin trazas.
5. **Cabeceras de seguridad locales**: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` y `Content-Security-Policy` en `iniciar.py` (más `Cache-Control: no-store` en `/api/yt-*`).
6. **Validación y failover en cliente**: [`dropHelper.ts`](./frontend/src/shared/dropHelper.ts) limita decodificación a `MAX_SOURCE_DIM = 4096 px`, rechaza `javascript:` / `file:`, ignora parámetros de redirección vacíos (`imgurl=`) y valida `http(s)` con `new URL(...)`. [`prismCore.ts`](./frontend/src/shared/wasm/prismCore.ts) y `prism-core/src/lib.rs` verifican alineación, overflow y valores finitos, desactivando el módulo ante `WebAssembly.RuntimeError` con caída limpia a TypeScript; **SoundFunc** evalúa fórmulas por AST recursivo con tope de `8,000` operaciones (cero `eval`).
7. **Superficie mínima**: cero `dangerouslySetInnerHTML`, `innerHTML` o proxy `wsrv.nl` en `frontend/src/`, cero sondeos a `/api/yt-status` en hosting estático y `postMessage` usado exclusivamente dentro de los 2 **Blob Web Workers** locales (`stringArtWorker.ts` y `gifEncoder.ts`).

---

## Preguntas frecuentes

- **¿Por qué falla una imagen cargada por URL?** Los navegadores bloquean lectura de píxeles si el servidor remoto no envía cabeceras CORS. Como no se usa proxy externo, usa `Copiar imagen` + `Cmd / Ctrl + V` o arrastra el archivo descargado.
- **¿Puedo extraer YouTube desde GitHub Pages?** No. Requiere `python3 iniciar.py` o `npm run dev` en local con `yt-dlp` y `ffmpeg` instalados.
- **¿Qué cambia al abrir en `file://`?** Si se abre [`index.html`](./index.html) directo (o si [`Abrir_PrismStudio.command`](./Abrir_PrismStudio.command) cae a fallback por no encontrar `python3`/`iniciar.py`), funcionan los 18 labs de imagen y SoundFunc local/MIDI/fórmulas, pero sin puente YouTube y algunos navegadores restringen `navigator.clipboard.read()`.
- **¿Cómo acelerar vistas con `18k` dados o `23k` dominós?** Reduce temporalmente `cols` (o usa `Media ~8,000` en MacroMural) al ajustar encuadre y súbelo justo antes de exportar. Los `8` labs WebGL liberan contexto y texturas al salir.
- **¿Cómo renombro la suite?** Edita `STUDIO_BRAND` y `STUDY_CATALOG` en [`frontend/src/config/brand.ts`](./frontend/src/config/brand.ts) y recompila con `cd frontend && npm run build`.
- **¿Qué licencia aplica?** El repositorio actualmente **no incluye archivo `LICENSE`** en la raíz; no se declara una licencia open-source explícita hasta que el autor publique una.

---

## Atajos y evolución reciente

**Atajos**: `Espacio` reproducir / pausar · `Cmd / Ctrl + V` pegar imagen/enlace global · `Esc` cerrar menús, salir de pantalla completa o cancelar reemplazo · `Rueda` zoom anclado al cursor (respeta Piano Roll y scroll móvil) · `Doble clic` en slider procedural restablece valor por defecto · `Atrás / Adelante` historial real `#hash`.

**Hitos recientes (`134` commits)**:
- **`Audit v3` (Olas 1–3)** · Fix crítico de inyección `</head>` en `iniciar.py` (`rsplit` + `${'</'}head>` en `asciiExport`), cancelación de export y bloqueos Piano Roll/`phi` en `SoundFunc`, caché GPU de keyframes + `dFdx`/`dFdy` en `FluidReveal`, `Compare` + `customChars` en `MatrixASCII`, race/init-hang en `StringArt`, listón `open_journal` en `PencilSketch`, `revealCanvas` muerto eliminado en `Fourier`, `clearSnapshots()` en `PaintStroke`, hardening `Host`/CSP/slots/`tmpDir`/`-protocol_whitelist file`, `esds` base-128 + guarda `< 4 GiB` en `videoExportCore`, `detect_bpm` overflow + 4 wrappers WASM + `memory_size` en `prism-core`, contraste WCAG AA en `.macos-menu-item:hover` y Piano Roll fullscreen móvil, A11y en primitivas compartidas, SHAs inmutables + `--locked` en CI y **`30/30`** tests JS.
- **`c32c9fe`** · `PreviewToolsPill` unificada en `4` vistas, poda de exports muertos (`LabVideoFormatAlias`, `getPrismCore`, `isPrismCoreReady`), `esbuild 0.25.12` explícito, Actions `v7` (`node24`, `0` warnings) y `4` tests de `timelinePlanner`/`effectsCatalog` (**`25/25`**).
- **`aaff722`** · `buildIsoBmffVideoParts()` zero-copy directo a `Blob`, `1× chaosWarp` en `FluidReveal` (antes `3×`/píxel) y batching de corridas horizontales + caché `lastFillStyle` en `MatrixASCII`.
- **`12cdbf0`** · Poda CSS (`--accent-strong`, `.zoom-fs-btn`, tokens sin uso) y fusión de reglas duplicadas en `suite.css` y `studio-common.css` (`-79` LOC netas).
- **`2eeee8c`** · Unificación de `SharedTransportBar`, `StageZoomHud` y `OriginPip` en los **12 estudios** (`-707` LOC netas) + `-35` claves i18n duplicadas.
- **`9957d8b`** · CI fijado en **`rustc 1.100.1`** para paridad WASM byte a byte macOS ARM64 ↔ Ubuntu `x86_64` con diagnósticos `sha256sum`.
- **`36dd06c`** · Poda de pesos `woff2` redundantes, extracción de `COMMON_EN_MAP` (`-561` duplicados) y progreso a 60 FPS por refs DOM (`-106.9 kB` raw / `-75.2 kB` gzip).
- **`7301823`** · Auditoría v2 Ola 3: paridad de seguridad `vite.config.ts` ↔ `iniciar.py` (`killpg`, `8 MB` cap, `[::1]`, headers), hardening `safe_slice_*` / `sanitize_finite` en `prism-core`, fix `declaredVars` en `mathParser` y `20/20` tests.
- **`35936d0` / `e279939`** · Auditoría v2 Olas 1 y 2: seek/rewind completo en `FluidReveal`, recuperación `webglcontextrestored` y `cornerAo` en `MacroMural`, primer Play con sonido en `SoundFunc`, throttling offline en `PixelCut`, 4 aristas traseras en `DiceMosaic`, `dither` y `exportExtra` en `MatrixASCII`, `stringArtWorker` sin leaks ni fallbacks post-unmount, `onended` en Web Audio, paridad i18n/A11y y fixes responsive (`<= 960px` / `390px` / `1021–1199px`).
- **`48198b9` → `de85ea5`** · Sistema i18n **ES/EN** cero-dependencias con selector `Auto | ES | EN` en los **12 estudios** (`es*` → español, resto → inglés) y unificación de todos los overlays de canvas/video a inglés universal.
- **`78f9098` / `8bd1bc6`** · `GIF89a` en **Blob Web Worker** zero-copy, `prism-core` limpio bajo `cargo clippy -- -D warnings`, `tsconfig.node.json`, `Reset`/`revealHold` en los 5 estudios custom y capturas frescas.
- **`PencilSketch 3D` (evolución 3D + trazo natural)** · Estilo **`sketch_natural`** (papel blanco puro en luces, contornos ahusados con boceto `2H`, planos de achurado limpios y negros `6B/8B` sin lavado gris) + **Three.js WebGL2** con `4` entornos físicos (`sketchbook_spiral`, `giant_poster`, `open_journal`, `clipboard_wood`, más `flat_sheet` 2D), `4` escritorios, `4` cámaras y lápiz hexagonal 3D con sombras reales.
- **`b11fcae`** · Incorporación inicial de `PencilSketch` como 12º laboratorio (`crosshatch`, `flow_contour`, `scribble`, `stipple`, `7` papeles, audio ASMR de grafito y cuadrícula `3×4` + barra `Entrada rápida` en el Hub).
- **`1004052`** · `FluidReveal`: curva de caos tardía con `5` vórtices contrarrotativos y energía sostenida más allá del `60%` para evitar spoilear la foto antes del remate.
- **`c6a9151` / `50d82be`** · `RubikCube 3D` (un único cubo gigante `N×N×N` con giros enteros exactos de `90°` y reversión limpia) y `DominoMosaic 3D` (cámara dron continua $C^1$ + `6` patrones reales de caída).
- **`d647d58` → `7dd66eb`** · Homogenización de chrome/controles en los estudios, atajo global `Espacio`, toasts centrados con auto-cierre, `StringArt` con solver RGB conjunto en Rust/WASM y duración `2×`, controles `Auto`/fijos de color y velocidad `2×` en `DiceMosaic`.
- **`8ab9a52`** · Fix real en `yt-dlp` (`--allowed-extractors` inexistente → `--use-extractors youtube`) verificado en vivo contra YouTube (`audio/wav` `44.1 kHz` con `ffprobe`), junto con pruebas E2E Playwright de los 11 estudios, móvil `390×844` y exportaciones reales (`PNG`, `WAV 48 kHz` y `MP4 H.264+AAC 1080p`).
- **`69a816c`** · Endurecimiento post-auditoría de `iniciar.py`, `prism-core` (`filters`, `stringart`, `dither`, `audio`), `prismCore.ts` y `dropHelper.ts`; Web Worker inline (Blob) para `StringArt`, suite `node:test` (`frontend/tests/core.test.mjs`) y CI en GitHub Actions.
- **`7e176be`** · Ola 2 de `prism-core`: filtro bilateral, BFS flood-fill, `unsharp_3x3`, `box_blur_sep`, `rubik_kmeans`, caché simétrico `u16` de cuerdas (`3.64×` en StringArt) y `.gitattributes` para Linguist.
- **`82ef6a3`** · Núcleo inicial Rust/WASM cero-dependencias (`prism-core`) con C-ABI directo y fallback automático a TypeScript (`paint_gradient_field` `6.97×`, `fft_radix2` `2.61×`, `yin_detect_pitch`).
- **`212ff49` / `405d830` / `5076f0c` / `fb62fa6`** · Capturas reales de los 11 estudios, hero dark/light adaptable, documentación matemática por estudio (ecuaciones MathJax con `\mathrm`), catálogo de `105` efectos ASCII, tabla de complejidad y diagrama ISO BMFF.
- **`ba54eaa`** · Ola 1: correcciones P0 de estado/WebGL/DoS, endurecimiento de `iniciar.py` y Vite `/api/yt-*`, eliminación de `wsrv.nl`.
- **`cb13110` / `c3860ef`** · Ola 2: sincronía `videoExportCore` (`AudioEncoder`, fallback Safari MP4, `captureStream(0)`), pestañas persistentes, `FluidReveal`, `MatrixASCII` y encuadre 3D dinámico.
- **`eca7516`** · Hash routing con historial real (`pushState` + `popstate`) y recorte de `1.9 MB` usando únicamente fuentes `woff2`.
- **`d444b4c`** · Ola 3: contraste WCAG, `54` `aria-label`s, navbar responsive y limpieza de CSS muerto.
- **`08a8e38` / `9110605` / `0550998`** · Rediseño editorial del Hub con Launch Dock y unificación de los 11 estudios sobre `StudioInspectorShell`.
- **`45270b8` → `fa5e701`** · Incorporación de `StringArt`, `DiceMosaic 18k`, `RubikMosaic 1:1:1`, `DominoMosaic 23k`, `MatrixASCII 105` y `FluidReveal`.
- **`cd3fffc`** · Fundación de Prism Studio (`Fourier Studio`, `PixelCut 3D` y `PaintStroke 3D`).

---

## Stack técnico

React `19` · TypeScript `5.8` (`strict: true`) · Rust `1.100.1` (`wasm32-unknown-unknown`, cero crates externos, build reproducible `--locked`) · Three.js `0.174` (WebGL2, `InstancedMesh`, `PMREM`, `PCFSoftShadowMap`, SDF & Navier-Stokes shaders) · Web Audio API · `OfflineAudioContext` (`48 kHz` WAV) · WebCodecs (`VideoEncoder` / `AudioEncoder`) + muxer ISO BMFF zero-copy propio · `GIF89a` propio (`median-cut` + LZW) · `MediaRecorder` · Vite `6.3` · `vite-plugin-singlefile` `2.2` · `esbuild` `0.25.12` · `node:test` (`30` tests) · `cargo test` (`13` tests) · GitHub Actions CI (`node 22`, Actions `node24` fijadas por SHA) · `@fontsource/inter` & `@fontsource/jetbrains-mono` (`woff2`) · Python `3` stdlib + `yt-dlp` + `ffmpeg`.

---

## Referencias bibliográficas y fuentes

Las siguientes publicaciones científicas, especificaciones técnicas y proyectos abiertos respaldan los algoritmos, modelos físicos, espacios de color y contenedores multimedia implementados en Prism Studio.

### Procesamiento de señales, transformadas y audio

1. **Cooley, J. W., & Tukey, J. W. (1965).** *An algorithm for the machine calculation of complex Fourier series.* Mathematics of Computation, 19(90), 297–301. DOI: [10.1090/S0025-5718-1965-0178586-1](https://doi.org/10.1090/S0025-5718-1965-0178586-1) — Base de `fft_radix2` en `Fourier Studio` (`prism-core/src/fft.rs`).
2. **de Cheveigné, A., & Kawahara, H. (2002).** *YIN, a fundamental frequency estimator for speech and music.* The Journal of the Acoustical Society of America (JASA), 111(4), 1917–1930. DOI: [10.1121/1.1458024](https://doi.org/10.1121/1.1458024) — Fundamento de `yin_detect_pitch` y CMND en `SoundFunc` (`prism-core/src/audio.rs`).
3. **Mallat, S. G., & Zhang, Z. (1993).** *Matching Pursuits with Time-Frequency Dictionaries.* IEEE Transactions on Signal Processing, 41(12), 3397–3415. — Inspiración teórica de la selección voraz iterativa sobre diccionario de cuerdas en `StringArt`.

### Procesamiento de imágenes, renderizado no fotorrealista (NPR) y color

4. **Sobel, I., & Feldman, G. (1968).** *A 3×3 Isotropic Gradient Operator for Image Processing.* Stanford Artificial Intelligence Project (SAIL). — Operadores discretos `G_x`, `G_y` en `PaintStroke 3D`, `MatrixASCII` y `PencilSketch 3D`.
5. **Hertzmann, A. (1998).** *Painterly Rendering with Curved Brush Strokes of Multiple Sizes.* Proceedings of the 25th Annual Conference on Computer Graphics and Interactive Techniques (SIGGRAPH '98), ACM. — Base conceptual de capas grueso-a-fino alineadas al gradiente en `PaintStroke 3D`.
6. **Kyprianidis, J. E., Kang, H., & Döllner, J. (2009).** *Image and Video Abstraction by Anisotropic Kuwahara Filtering.* Computer Graphics Forum, 28(7), 1955–1963. — Orientación anisotrópica basada en tensor de estructura `2×2` empleada en `PaintStroke 3D` y `PencilSketch 3D`.
7. **Winnemöller, H., Kyprianidis, J. E., & Olsen, S. C. (2012).** *XDoG: An eXtended Difference-of-Gaussians Compendium including Advanced Image Stylization.* Computers & Graphics, 36(6), 740–753. (Extensión de NPAR 2011.) — Base de la detección de contornos y pliegues con suavizado por umbral en `PencilSketch 3D`.
8. **Bresenham, J. E. (1965).** *Algorithm for computer control of a digital plotter.* IBM Systems Journal, 4(1), 25–30. — Rasterización entera de segmentos de cuerda (`stringart.rs`).
9. **Floyd, R. W., & Steinberg, L. (1976).** *An adaptive algorithm for spatial grey scale.* Proceedings of the Society for Information Display (SID), 17(2), 75–77. — Difusión de error clásica compartida en `dither.ts` / `dither.rs`.
10. **Bayer, B. E. (1973).** *An optimum method for two-level rendition of continuous-tone pictures.* IEEE International Conference on Communications (ICC '73), pp. 26.11–26.15. — Matrices recursivas de tramado ordenado `2ⁿ×2ⁿ` en `DiceMosaic 3D`, `RubikCube 3D` y `MatrixASCII`.
11. **Atkinson, B. (década de 1980).** *Atkinson dithering algorithm.* Apple Computer (nota técnica clásica de Macintosh). — Variante de alto contraste que difunde `6/8` del error hacia `6` vecinos (`dither.ts` / `dither.rs`).
12. **Tomasi, C., & Manduchi, R. (1998).** *Bilateral Filtering for Gray and Color Images.* Proceedings of the Sixth International Conference on Computer Vision (ICCV '98), IEEE, pp. 839–846. — Fundamento de `bilateral_smooth` (`prism-core/src/filters.rs`) que suaviza ruido preservando bordes de luminancia/color.

### Simulación física, fluidos en GPU y geometría analítica

13. **Chorin, A. J. (1968).** *Numerical solution of the Navier-Stokes equations.* Mathematics of Computation, 22(104), 745–762. — Método de pasos fraccionados (proyección velocidad–presión) y ecuación elíptica de Poisson en `FluidReveal`.
14. **Stam, J. (1999).** *Stable Fluids.* Proceedings of the 26th Annual Conference on Computer Graphics and Interactive Techniques (SIGGRAPH '99), pp. 121–128. DOI: [10.1145/311535.311548](https://doi.org/10.1145/311535.311548) — Advección semi-lagrangiana incondicionalmente estable.
15. **Fedkiw, R., Stam, J., & Jensen, H. W. (2001).** *Visual Simulation of Smoke.* Proceedings of SIGGRAPH '01, ACM. — Confinamiento de vorticidad para preservar energía en remolinos pequeños (`FluidReveal`).
16. **Stam, J. (2003).** *Real-Time Fluid Dynamics for Games.* Proceedings of the Game Developers Conference (GDC '03). — Formulación euleriana compacta para tiempo real en rejilla discreta.
17. **Harris, M. J. (2004).** *Fast Fluid Dynamics Simulation on the GPU.* En R. Fernando (Ed.), *GPU Gems* (Vol. 1, cap. 38), Addison-Wesley. — Implementación mediante *fragment shaders* y *framebuffers* `ping-pong` (Jacobi, divergencia, sustracción de gradiente).
18. **Quilez, I. (s. f.).** *2D Distance Functions.* Artículos técnicos de referencia en gráficos en tiempo real. — Campos de distancia con signo (**SDF**) para el *shader* analítico de dados y biseles en `DiceMosaic 3D`.

### Aprendizaje automático, cuantización y compresión

19. **Arthur, D., & Vassilvitskii, S. (2007).** *k-means++: The Advantages of Careful Seeding.* Proceedings of the 18th Annual ACM-SIAM Symposium on Discrete Algorithms (SODA '07), pp. 1027–1035. — Inicialización de centroides alejados aplicada en forma determinista en `rubik_kmeans` (`RubikCube 3D`).
20. **Heckbert, P. S. (1982).** *Color image quantization for frame buffer display.* ACM SIGGRAPH Computer Graphics, 16(3), 297–307. DOI: [10.1145/965145.801294](https://doi.org/10.1145/965145.801294) — Algoritmo *median-cut* de `256` colores empleado por el codificador local `GIF89a` (`gifEncoder.ts`).
21. **Welch, T. A. (1984).** *A Technique for High-Performance Data Compression.* IEEE Computer, 17(6), 8–19. — Compresión de diccionario dinámico **LZW** implementada en `gifEncoder.ts`.

### Estándares técnicos, formatos y proyectos de referencia

22. **ITU-R BT.601 & ITU-R BT.709.** *Studio encoding parameters of digital television* (`BT.601`) y *Parameter values for the HDTV standards* (`BT.709`). — Coeficientes convexos de luminancia perceptual (`Rec. 601` y `Rec. 709`).
23. **IEC 61966-2-1.** *Multimedia systems and equipment — Colour measurement and management — Part 2-1: Colour management — Default RGB colour space — sRGB.* — Curva de transferencia electro-óptica linealización ↔ sRGB.
24. **ISO/IEC 14496-12 (y 14496-10 / 14496-3).** *ISO Base Media File Format (ISOBMFF)*, codificación *AVC / H.264* y *AAC-LC*. — Estructura de cajas `ftyp`, `moov`, `trak`, `stbl`, `avcC`, `esds` y `mdat` del muxer MP4/MOV zero-copy (`videoExportCore.ts`).
25. **CompuServe Incorporated (1990).** *Graphics Interchange Format, Version 89a (GIF89a).* — Especificación del contenedor animado y bloque de extensión de bucle `NETSCAPE2.0`.
26. **W3C Media Working Group.** *WebCodecs API Specification* — Interfaz nativa del navegador para `VideoEncoder` / `AudioEncoder` en exportación acelerada H.264/AAC.
27. **W3C WebAssembly Working Group.** *WebAssembly Core Specification, Version 2.0.* — Semántica de memoria lineal, tipos numéricos y ejecución aislada usada por `prism-core`.
28. **Vrellis, P. (2016).** *A New Way to Knit* (algoritmo de retratos continuos en bastidor circular) y referencias abiertas **`PavelDoGreat/WebGL-Fluid-Simulation`** (referente visual y de *post-processing* de `FluidReveal`).
29. **Rong, G., & Tan, T.-S. (2006).** *Jump Flooding in GPU with Applications to Voronoi Diagram and Distance Transform.* Proceedings of the 2006 Symposium on Interactive 3D Graphics and Games (I3D '06), ACM, pp. 109–116. DOI: [10.1145/1111411.1111431](https://doi.org/10.1145/1111411.1111431) — Base del pase `JFA+1` en `VoronoiGlass` (`RGBA8` empaquetado 16-bit).

### Mapa rápido de fuentes por laboratorio

| Estudio / Módulo | Referencias clave |
| :--- | :--- |
| **Matemáticas compartidas & Export** | `[9]`, `[10]`, `[11]`, `[12]`, `[20]`, `[21]`, `[22]`, `[23]`, `[24]`, `[25]`, `[26]`, `[27]` |
| **01 · Fourier Studio** | `[1]`, `[27]` |
| **03 · PaintStroke 3D** | `[4]`, `[5]`, `[6]`, `[27]` |
| **04 · SoundFunc** | `[2]`, `[27]` |
| **06 · StringArt** | `[3]`, `[8]`, `[27]`, `[28]` |
| **07 · DiceMosaic 3D** | `[9]`, `[10]`, `[11]`, `[18]`, `[22]`, `[23]` |
| **08 · RubikCube 3D** | `[9]`, `[10]`, `[19]`, `[22]` |
| **10 · MatrixASCII** | `[4]`, `[9]`, `[10]`, `[11]`, `[22]` |
| **11 · FluidReveal** | `[13]`, `[14]`, `[15]`, `[16]`, `[17]`, `[28]` |
| **12 · PencilSketch 3D** | `[4]`, `[6]`, `[7]`, `[12]`, `[22]` |
| **13 · JellyCut 3D** | `[22]`, `[23]`, `[27]` |
| **14 · LaserEtch 3D** | `[4]`, `[22]`, `[27]` |
| **15 · MarbleDrop 3D** | `[22]`, `[23]` |
| **16 · BrickMosaic 3D** | `[9]`, `[10]`, `[11]`, `[19]`, `[27]` |
| **17 · PinArt 3D** | `[4]`, `[22]` |
| **18 · VoronoiGlass** | `[4]`, `[29]` |
| **19 · ScratchBoard 3D** | `[4]`, `[6]`, `[7]`, `[12]`, `[27]` |

> **Nota sobre créditos de imágenes de prueba**: todas las capturas en [`docs/screenshots/`](./docs/screenshots/) usan exclusivamente fotografías y obras de dominio público (Wikimedia Commons, NASA / Apollo 17 y JWST / ESA / CSA / STScI).
