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
  <img src="https://img.shields.io/badge/Build%20gzip-~790%20kB-06b6d4?style=flat-square" alt="Build ~790 kB gzip" />
  <img src="https://img.shields.io/badge/Rust%20WASM-38.0%20kB%20gzip-dea584?style=flat-square&logo=rust&logoColor=000000" alt="Rust WASM 38.0 kB gzip" />
  <img src="https://img.shields.io/badge/Privacidad-100%25%20Local-10b981?style=flat-square" alt="100% Local" />
  <img src="https://img.shields.io/badge/Export-WebCodecs%20MP4%2FMOV-ec4899?style=flat-square" alt="WebCodecs MP4 y MOV" />
  <img src="https://img.shields.io/badge/Muxer-ISO%20BMFF%20Propio-8b5cf6?style=flat-square" alt="Muxer ISO BMFF propio" />
  <img src="https://img.shields.io/badge/Fuentes-woff2%20Offline-6366f1?style=flat-square" alt="Fuentes woff2 offline" />
  <a href="./.github/workflows/ci.yml"><img src="https://img.shields.io/badge/CI-GitHub%20Actions-2088ff?style=flat-square&logo=githubactions&logoColor=white" alt="CI GitHub Actions" /></a>
</p>

<p>
  <a href="#arquitectura-visual-del-hub">Hub</a> ·
  <a href="#matemáticas-compartidas-de-la-suite">Matemáticas base</a> ·
  <a href="#documentación-por-laboratorio">Los 11 laboratorios</a> ·
  <a href="#complejidad-computacional-comparada">Complejidad</a> ·
  <a href="#núcleo-rust--webassembly-prism-core">Rust/WASM</a> ·
  <a href="#cómo-ejecutar">Ejecutar</a> ·
  <a href="#referencia-de-la-api-local-de-youtube">API YouTube</a> ·
  <a href="#exportación-muxer-iso-bmff-y-compatibilidad">ISO BMFF &amp; Export</a> ·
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

<sub><em>Portada adaptable al tema de GitHub (oscuro / claro). Todas las capturas provienen del archivo compilado <code>index.html</code> ejecutando simulaciones en vivo con fotografías y obras de dominio público (Wikimedia Commons, NASA/Apollo, JWST).</em></sub>

</div>

---

## Índice de navegación rápida

- **Mosaicos 3D**: [02 · PixelCut 3D](#02--pixelcut-3d) · [07 · DiceMosaic 3D](#07--dicemosaic-3d) · [08 · RubikMosaic 3D](#08--rubikmosaic-3d) · [09 · DominoMosaic 3D](#09--dominomosaic-3d)
- **Arte & Simulación**: [03 · PaintStroke 3D](#03--paintstroke-3d) · [05 · MacroMural 3D](#05--macromural-3d) · [06 · StringArt](#06--stringart) · [11 · FluidReveal](#11--fluidreveal)
- **Matemática & Código**: [01 · Fourier Studio](#01--fourier-studio) · [04 · SoundFunc](#04--soundfunc) · [10 · MatrixASCII](#10--matrixascii)
- **Referencia técnica**: [Matemáticas compartidas](#matemáticas-compartidas-de-la-suite) · [Complejidad comparada](#complejidad-computacional-comparada) · [API local de YouTube](#referencia-de-la-api-local-de-youtube) · [Muxer ISO BMFF & exportación](#exportación-muxer-iso-bmff-y-compatibilidad) · [Extender (12º lab)](#cómo-añadir-un-12º-laboratorio) · [Seguridad auditada](#privacidad-y-seguridad-auditada)

---

## ¿Qué es Prism Studio?

Prism Studio empaqueta **11 laboratorios generativos independientes** dentro de un único archivo portable ([`index.html`](./index.html), `2.25 MB` sin comprimir / **`~790 kB` gzip**). Toda la matemática numérica, la física en GPU, el análisis espectral/de altura de audio, la síntesis sonora y la muxificación MP4/MOV ocurren localmente en el navegador: cero cuentas, cero servidores obligatorios, cero CDNs externos, cero proxies de imagen y tipografías **Inter** y **JetBrains Mono** embebidas solo en `woff2`.

| Dimensión | Prism Studio | Generadores web convencionales |
| :--- | :--- | :--- |
| **Procesamiento** | 100% cliente (RAM + GPU local); tus archivos nunca salen del equipo | Subida obligatoria a servidores de terceros |
| **Distribución** | Un solo [`index.html`](./index.html) (`~790 kB` gzip) o GitHub Pages | Backends dedicados, cookies y cuotas |
| **Ecosistema** | 11 motores bajo una shell unificada (`348 px`) y rutas `#hash` | Herramientas aisladas incompatibles |
| **Flujo de trabajo** | **Enviar imagen** transfiere el insumo entre los 10 labs visuales | Descargar y volver a subir manualmente |
| **Codificación** | **WebCodecs** + muxer ISO BMFF propio (H.264 + AAC), `MediaRecorder`, `WAV 48 kHz`, `PNG` | WebM sin sincronía o exportación de pago |

---

## Arquitectura visual del Hub

El Hub integra un **Launch Dock** de 11 iconos con acentos propios, cuadrícula `3×4` con vistas previas animadas que replican cada motor real, filtro y buscador por categoría (`Todos`, `Mosaicos`, `Arte & Sim`, `Math & Code`) y la celda `Entrada rápida` (`Archivo`, `Pegar`, `URL`).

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

Antes de entrar a cada laboratorio, este mapa resume de qué **rama o materia matemática** proviene cada motor y qué **tema específico** implementa sobre el código real.

| Estudio | Disciplinas / Materias principales | Temas específicos aplicados |
| :--- | :--- | :--- |
| **01 · Fourier Studio** | Análisis Armónico · Análisis Complejo · Álgebra Lineal · Optimización Combinatoria | Series/DFT, Cooley–Tukey Radix-2, raíces en $\mathbb{C}$, Parseval, TSP voraz |
| **02 · PixelCut 3D** | Combinatoria · Geometría Discreta · Topología ($S^1$) · Acústica / DSP | Subdivisión diádica $2^n$, Hermite, geodésicas $S^1$, filtro pasa-banda, *jitter* modular |
| **03 · PaintStroke 3D** | Cálculo Multivariable · Álgebra Lineal Espectral · Geometría de Curvas · Probabilidad | Convolución, Sobel, tensor de estructura (autovectores), Bézier, PRNG `mulberry32` |
| **04 · SoundFunc** | DSP · Análisis Numérico · Teoría Musical Matemática · Lenguajes Formales | YIN (CMND), Lagrange 3 pts, escala log `12-TET`, prior gaussiano, `piecewise`, AST |
| **05 · MacroMural 3D** | Geometría Analítica · Geometría Proyectiva ($\mathbb{P}^3$) · Grupos de Lie ($\mathrm{SO}(2)$) | Gaussianas bivariadas, homografía/matriz `MVP` anamórfica, coordenadas esféricas |
| **06 · StringArt** | Optimización Combinatoria · Teoría de Grafos · Geometría Discreta · Estadística | Greedy + tabú en $K_N$, Bresenham, *Matching Pursuit* discreto, kernel gaussiano |
| **07 · DiceMosaic 3D** | Geometría Analítica · Cálculo de Imágenes · Fotometría Lineal | Campos de distancia con signo (SDF), conjuntos de nivel, *unsharp mask*, cobertura óptica |
| **08 · RubikMosaic 3D** | Álgebra Lineal Numérica · Estadística / ML · Geometría Computacional · $\mathrm{SO}(3)$ | Agrupamiento **k-means++**, celdas de Voronoi, tramado, rotaciones en ejes principales |
| **09 · DominoMosaic 3D** | Física Matemática / Mecánica Clásica · Ecuaciones Diferenciales (EDO) | Péndulo invertido (aprox. acelerada), oscilador subamortiguado, divisor piramidal |
| **10 · MatrixASCII** | Matemática Discreta · Teoría de Codificación · Geometría Conforme · DSP 2D | Biyección $\mathbb{Z}_2^8 \to$ Braille, ley de potencia, distorsión radial, RGB split |
| **11 · FluidReveal** | Física Matemática · Ecuaciones en Derivadas Parciales (EDP) · Álgebra Numérica | Navier–Stokes 2D, Helmholtz–Hodge, Poisson–Jacobi, confinamiento de vorticidad |

Bloques matemáticos transversales implementados en [`frontend/src/shared/lab/dither.ts`](./frontend/src/shared/lab/dither.ts) y [`frontend/src/shared/imageFraming.ts`](./frontend/src/shared/imageFraming.ts).

### 1. Luminancia perceptual y transferencia de color

> **Materia**: Colorimetría / Álgebra Lineal (combinaciones convexas) y Análisis Real (función a trozos).
> **Tema específico**: Funcionales lineales de luminancia (`Rec. 601` / `Rec. 709`) y curva gamma electro-óptica IEC 61966-2-1.

- **Rec. 601** (empleada en `PaintStroke`, `StringArt`, `RubikMosaic` y `MatrixASCII`):

$$
L_{601} = 0.299\,R + 0.587\,G + 0.114\,B
$$

- **Rec. 709** (empleada en `DiceMosaic` sobre espacio lineal):

$$
L_{709} = 0.2126\,R + 0.7152\,G + 0.0722\,B
$$

- **Transferencia lineal → sRGB (IEC 61966-2-1)** (`linearToSrgb`):

$$
\mathrm{sRGB}(c) = \begin{cases}
12.92\,c, & c \le 0.0031308 \\
1.055\,c^{1/2.4} - 0.055, & c > 0.0031308
\end{cases}
$$

### 2. Distancia cromática perceptual *redmean*

> **Materia**: Álgebra Lineal / Espacios Métricos.
> **Tema específico**: Norma euclidiana ponderada dependiente de la media roja (*métrica redmean*).

Para cuantizar tonos de piel y sombras sin el costo de convertir cada píxel a CIELAB, `pickClosestRgbIndex` minimiza la métrica ponderada *redmean*:

$$
d^2(\mathbf{c}_1, \mathbf{c}_2) = \left(2 + \frac{\bar{r}}{256}\right)\Delta R^2 + 4\,\Delta G^2 + \left(2 + \frac{255 - \bar{r}}{256}\right)\Delta B^2, \qquad \bar{r} = \frac{R_1 + R_2}{2}
$$

### 3. Recorte automático de fondo por *flood-fill* (`imageFraming.ts`)

> **Materia**: Teoría de Grafos y Geometría Discreta (malla $\mathbb{Z}^2$ con vecindad-4).
> **Tema específico**: Búsqueda en anchura (**BFS**) por bola euclidiana en $\mathbb{R}^3$ (espacio RGB).

1. **Recorte de márgenes transparentes**: elimina filas/columnas perimetrales donde $\alpha \le 12$.
2. **Detección automática de fondo**: muestrea las 4 esquinas y borde perimetral buscando coincidencias con radio euclidiano RGB $\|\mathbf{c}_1 - \mathbf{c}_2\|_2 < 24$.
3. **Flood-fill exterior (y huecos opcionales)**: expande desde el borde (o semillas del cuentagotas) aceptando píxeles que cumplen:

$$
(R - R_0)^2 + (G - G_0)^2 + (B - B_0)^2 \le \tau^2, \qquad \tau = \max(8,\, \mathrm{bgTol})
$$

### 4. Los 5 algoritmos de cuantización y tramado (`dither.ts`)

> **Materia**: Análisis Numérico, Procesamiento Digital de Imágenes y Teoría de Aproximación.
> **Tema específico**: Cuantización vectorial, *halftoning* ordenado con matrices umbral recursivas (**Bayer**) y difusión discreta de error (kernels causales 2D).

Compartidos entre `DiceMosaic 3D`, `RubikMosaic 3D` y el efecto `Dither` de `MatrixASCII`:

1. **Color más cercano (`closest`)**: proyección directa $\arg\min_i d^2(\mathbf{c}, \mathbf{p}_i)$ sin propagación de residuo.
2. **Gradiente tonal (`gradient`)**: ordena la paleta por $L_{601}$, normaliza la luminancia entre percentiles `p04` y `p96`, y mapea uniformemente al índice $\lfloor t \cdot k \rfloor$.
3. **Tramado ordenado Bayer `4×4` (`ordered`)**: agrega un umbral periódico $b(x,y) = (M_{x\bmod 4,\,y\bmod 4} - 8.5)\cdot\rho$ con $\rho = 1.4 + 4.2\,g$ (`g` = `grainStrength`):

$$
M_{4\times 4} = \begin{bmatrix}
1 & 9 & 3 & 11 \\
13 & 5 & 15 & 7 \\
4 & 12 & 2 & 10 \\
16 & 8 & 14 & 6
\end{bmatrix}
$$

4. **Difusión Floyd-Steinberg (`error_diffusion`)**: propaga el vector de error $\mathbf{e} = \mathbf{c} - \mathbf{p}_{\text{best}}$ escalado por `ratio` $= 0.024 + 0.036\,g$ (en la variante clásica $\frac{1}{16} = 0.0625$):

$$
K_{\mathrm{FS}} = \text{ratio} \cdot \begin{bmatrix}
\cdot & \star & 7 \\
3 & 5 & 1
\end{bmatrix}
$$

5. **Difusión Atkinson (`atkinson`)**: distribuye el residuo en 6 vecinos (`ratio` $= 0.08 + 0.075\,g$; en la variante clásica $\frac{1}{8} = 0.125$, disipando $\frac{2}{8}$ para mantener blancos y negros limpios):

$$
K_{\mathrm{Atk}} = \text{ratio} \cdot \begin{bmatrix}
\cdot & \star & 1 & 1 \\
1 & 1 & 1 & \cdot \\
\cdot & 1 & \cdot & \cdot
\end{bmatrix}
$$

### 5. Curvas de interpolación y ángulos mínimos

> **Materia**: Cálculo / Análisis Numérico y Topología Diferencial elemental.
> **Tema específico**: Polinomios cúbicos de Hermite con derivada nula en extremos ($s'(0)=s'(1)=0$) y distancia geodésica en el grupo circular $S^1 = \mathbb{R}/2\pi\mathbb{Z}$.

- **Smoothstep cúbico de Hermite** (cuchillo 3D, cámaras, shaders):

$$
s(t) = t^2(3 - 2t), \qquad t = \mathrm{clamp}(x,\, 0,\, 1)
$$

- **Geodésica angular mínima en $S^1$** (evita giros de `350°` en lugar de `-10°`):

$$
\Delta\theta = \big((\theta_b - \theta_a + \pi) \bmod 2\pi\big) - \pi, \qquad \theta(t) = \theta_a + s(t)\,\Delta\theta
$$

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

**Cómo funciona por dentro**
Extrae contornos cerrados desde la imagen, los encadena con heurística voraz *Traveling Salesperson Problem* (**TSP**) eligiendo si conviene invertir cada segmento, remuestrea a una longitud potencia de 2 ($N = 2^m$; hasta `8,192` muestras en modo denso) y ejecuta una **FFT compleja iterativa in-place** (`fftRadix2`) con permutación *bit-reversal*. Reconstruye la figura sumando epiciclos rotatorios ordenados por amplitud descendente, o bien proyecta series 1D en el modo **Ondas de señal**.

**Fundamento matemático — Serie 2D y mariposa Cooley-Tukey** ([`fourierMath.ts`](./frontend/src/studies/fourier/engine/fourierMath.ts))

> **Disciplinas**: Análisis Matemático (Análisis Armónico) · Análisis Complejo · Álgebra Lineal · Análisis Numérico · Optimización Combinatoria / Teoría de Grafos.
> **Temas específicos**: Transformada Discreta de Fourier (**DFT**), factorización *divide-and-conquer* de **Cooley–Tukey (Radix-2)** con permutación *bit-reversal*, raíces primitivas de la unidad en $\mathbb{C}$, base ortonormal en $\mathbb{C}^N$, **teorema de Parseval** y heurística voraz para el Problema del Agente Viajero (**TSP**).
> **De dónde viene**: en $\mathbb{C}^N$, los vectores exponenciales $\{e^{i 2\pi k n / N}\}_{k=0}^{N-1}$ forman una base ortogonal. Descomponer el contorno cerrado en sus coeficientes $c_k$ equivale a proyectar la curva como producto interno sobre cada armónico; en el plano complejo cada término $c_k e^{ikt}$ es literalmente un vector que gira a velocidad angular $k$ (un epiciclo). La factorización Radix-2 parte una DFT de tamaño $N$ en dos mitades pares/impares, bajando el costo de $O(N^2)$ a $O(N\log N)$.

Las muestras se representan en $\mathbb{C}$ como $z_n = x_n + i y_n$. La DFT discreta se factoriza en pasos de longitud $L = 2, 4, \dots, N$ con raíz primitiva $W_L = e^{\pm i 2\pi / L}$:

$$
u = X[i+j], \qquad v = W_L^j \cdot X[i+j+L/2], \qquad \begin{cases} X[i+j] \leftarrow u + v \\ X[i+j+L/2] \leftarrow u - v \end{cases}
$$

Al normalizar por $N$ y doblar índices a frecuencias centradas $k \in [-N/2,\, N/2]$:

$$
c_k = \frac{1}{N}\sum_{n=0}^{N-1} z_n\,e^{-i\,\frac{2\pi k n}{N}}, \qquad |c_k| = \sqrt{\Re(c_k)^2 + \Im(c_k)^2}, \qquad \phi_k = \mathrm{atan2}\!\big(\Im(c_k),\,\Re(c_k)\big)
$$

Separando el offset DC ($c_0$) y reteniendo el subconjunto $K$ de armónicos AC de mayor magnitud, la **fidelidad energética** (teorema de Parseval) y la trayectoria parcial son:

$$
E_{\text{retenida}}(\%) = \frac{\sum_{k \in K} |c_k|^2}{\sum_{k \neq 0} |c_k|^2} \times 100, \qquad z(t) = c_0 + \sum_{k \in K} c_k\,e^{i k t}
$$

En el encadenamiento **TSP**, se invierte un contorno solo cuando $\mathrm{costFlip} + 0.25 < \mathrm{costKeep}$ (histéresis de `0.25 px` que estabiliza las uniones).

**Fundamento matemático — Las 5 series de Fourier 1D exactas** ([`waveRenderer.ts`](./frontend/src/studies/fourier/engine/waveRenderer.ts))
Estas formas clásicas provienen de la **expansión en serie trigonométrica de funciones periódicas** ($f \in L^2[-\pi,\pi]$): la rapidez con que decaen los coeficientes refleja la regularidad de la señal — las funciones con discontinuidades de salto (*cuadrada*, *sierra*, *pulsos*) decaen como $O(1/k)$ y exhiben el **fenómeno de Gibbs**, mientras que las continuas con esquina (*triangular*, *senoidal rectificada*) decaen como $O(1/k^2)$ y convergen más suave.

| Señal | Fórmula exacta implementada en `buildWaveHarmonics` |
| :--- | :--- |
| **Onda cuadrada** | $f(t) = \dfrac{4}{\pi}\displaystyle\sum_{m=1}^{N}\frac{\sin\!\big((2m-1)t\big)}{2m-1}$ |
| **Diente de sierra** | $f(t) = \dfrac{2}{\pi}\displaystyle\sum_{k=1}^{N}\frac{(-1)^{k+1}}{k}\sin(kt)$ |
| **Onda triangular** | $f(t) = \dfrac{8}{\pi^2}\displaystyle\sum_{m=1}^{N}\frac{(-1)^{m+1}}{(2m-1)^2}\sin\!\big((2m-1)t\big)$ |
| **Tren de pulsos** ($D = 0.24$) | $f(t) = \displaystyle\sum_{k=1}^{N}\frac{2}{k\pi}\sin(k\pi D)\cos(kt)$ |
| **Senoidal rectificada** | $f(t) = \dfrac{2}{\pi} - \dfrac{4}{\pi}\displaystyle\sum_{k=1}^{N}\frac{\cos(2kt)}{4k^2 - 1}$ |
| **Señal de imagen 2D** | Toma los $N$ armónicos AC dominantes de `imageArms[0]` normalizados a la suma de los 4 mayores |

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

**Cómo funciona por dentro**
Posiciona la imagen sobre un bloque 3D y lo subdivide ronda por ronda alternando cortes en los ejes $X$ y $Z$ con un cuchillo animado. Cada ronda duplica la cantidad de bloques visibles (`1 → 2 → 4 → 8 → … → 16,384`) promediando el color de cada celda, acompañado por síntesis acústica ASMR disparada en el instante exacto de impacto (`34%` de cada corte).

**Fundamento matemático** ([`timelinePlanner.ts`](./frontend/src/studies/pixelcut/engine/timelinePlanner.ts) y [`audioSynth.ts`](./frontend/src/studies/pixelcut/engine/audioSynth.ts))

> **Disciplinas**: Combinatoria y Geometría Discreta · Cálculo (interpolación suave) · Topología elemental ($S^1$) · Acústica / Procesamiento Digital de Señales (**DSP**) · Aritmética Modular.
> **Temas específicos**: Particionamiento binario diádico en potencias de 2, invariante combinatoria de cortes ortogonales, interpolación cúbica de Hermite, camino más corto en $S^1$, síntesis sustractiva de ruido blanco con filtro pasa-banda exponencial y *jitter* determinista en $\mathbb{Z}/16\mathbb{Z}$.
> **De dónde viene**: por inducción sobre los ejes $X$ y $Z$, alcanzar $W = 2^a$ columnas y $H = 2^b$ filas exige exactamente $W - 1$ cortes en $X$ y $H - 1$ en $Z$, sin importar en qué orden se alternen. En audio, el barrido del filtro pasa-banda modela la fricción espectral del corte y el seno grave amortiguado aproxima la respuesta al impulso de un golpe sobre madera.

Para una malla de $W \times H$ píxeles físicos ($W = 2^a$, $H = 2^b$), el conteo de bloques y el número exacto de cortes planos es:

$$
P = W \cdot H = 2^{a+b}, \qquad C(W, H) = (W - 1) + (H - 1), \qquad R = a + b \text{ rondas}
$$

| Objetivo | Cuadrícula ($W \times H$) | Rondas ($2^r$) | Cortes exactos $C(W,H)$ |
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

**Cinemática del cuchillo y síntesis DSP ASMR**:
- Cada corte recorre 4 keyframes (`start → chopBottom → sliceEnd → liftEnd`) interpolados con `smoothstep` y rotación angular mínima `lerpAngle`.
- El bus maestro pasa por un `DynamicsCompressorNode` (`threshold = -10 dB`, `ratio = 5:1`).
- Cada impacto combina un **barrido de ruido blanco** (`0.4 s` cacheado en `WeakMap`) filtrado por pasa-banda exponencial $f_{\mathrm{bp}}(t): 1800 \to 5200\;\mathrm{Hz}$ en `0.38 s`, más un ***thock* subgrave** cuya frecuencia cae exponencialmente hacia `48 Hz` en `0.065 s`, modulado por *pitch jitter* determinista:

$$
j(i) = 0.92 + 0.01\cdot\big((17\,i) \bmod 16\big) \in [0.92,\, 1.07]
$$

**Opciones reales**: escenarios `garden_table`, `studio_clean`, `wood_studio`, `dark_marble`, `pastel_minimal`; materiales `clay_matte`, `soap_glossy`, `marble_stone`, `cake_velvet`; proporción del bloque `auto`, `1:1`, `3:4`, `4:5`, `4:3`, `16:9`; relleno `solid`, `gradient`, `blur`.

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

**Cómo funciona por dentro**
Implementa un planificador pictórico multiescala inspirado en **Hertzmann** que simula en vivo un lienzo offscreen: compara en cada etapa el estado pintado contra el objetivo estilizado, selecciona semillas de mayor error residual, traza curvas **Bézier cuadráticas** tangentes a los bordes (recortadas cuando cambia bruscamente el color para evitar sangrado) y ordena las pinceladas minimizando los desplazamientos del pincel 3D.

**Fundamento matemático** ([`painterEngine.ts`](./frontend/src/studies/paintstroke/engine/painterEngine.ts))

> **Disciplinas**: Cálculo Multivariable y Análisis Vectorial · Álgebra Lineal (teoría espectral) · Procesamiento de Imágenes · Geometría Diferencial de Curvas · Probabilidad / Números Pseudoaleatorios · Estructuras de Datos Geométricas.
> **Temas específicos**: Convolución 2D gaussiana y operador gradiente de **Sobel**, **tensor de estructura de Harris–Förstner** (diagonalización de matriz simétrica $2\times 2$), curvas **Bézier cuadráticas** guiadas por campo tangente, optimización residual multiescala (**Hertzmann**), PRNG `mulberry32` y búsqueda de vecino más cercano (**NN**) con poda espacial.

El tensor de estructura promedia localmente el producto exterior del gradiente de luminancia:

$$
J = \overline{\nabla L\,\nabla L^\top} = \begin{pmatrix}\overline{g_x^2} & \overline{g_x g_y}\\ \overline{g_x g_y} & \overline{g_y^2}\end{pmatrix}
$$

Sus autovalores $(\lambda_{\max}, \lambda_{\min})$ miden cuánto cambia la imagen a través y a lo largo de un borde; el ángulo del autovector de mínima variación (la **tangente del contorno**, perpendicular a $\nabla L$) se obtiene en forma cerrada mediante la identidad de ángulo doble de matrices simétricas $2\times 2$, y la coherencia $\sqrt{d^2 + c^2} = \lambda_{\max} - \lambda_{\min}$ distingue un borde real de una zona plana.

1. **Doble suavizado gaussiano `3×3` + Sobel**:

$$
K_G = \frac{1}{16}\begin{bmatrix}1&2&1\\2&4&2\\1&2&1\end{bmatrix}, \qquad
S_x = \begin{bmatrix}-1&0&1\\-2&0&2\\-1&0&1\end{bmatrix}, \qquad
S_y = \begin{bmatrix}-1&-2&-1\\0&0&0\\1&2&1\end{bmatrix}
$$

2. **Tensor de estructura 2D y orientación tangente**: con $(g_x, g_y)$ obtenidos de Sobel se suavizan $d = \overline{g_y^2 - g_x^2}$ y $c = \overline{-2 g_x g_y}$. Donde la coherencia $\sqrt{d^2 + c^2} > 0.0022$, la dirección del trazo es perpendicular al gradiente:

$$
\|\nabla L\| = \sqrt{g_x^2 + g_y^2}, \qquad \theta(x, y) = \frac{1}{2}\mathrm{atan2}(c,\, d)
$$

   En regiones planas usa un campo fluido $\theta_0(x,y) = 0.42 + 0.55\sin(0.015x + 0.012y)$.

3. **Etapas multiescala Hertzmann (`maxColorDrift`)**: las pasadas progresan desde brochazos anchos hasta el remate ultrafino (ojos, brillos, tipografía) reduciendo el umbral máximo de deriva de color permitido:

$$
\text{maxColorDrift}: \quad 92 \;\to\; 54 \;\to\; 38 \;\to\; 28 \;\to\; 20 \;\to\; 15 \text{ (Etapa 5B)}
$$

4. **Determinismo y ordenamiento espacial `24×24`**: emplea el PRNG `mulberry32` (semilla `1337 + 17w + 31h`, incremento `0x6d2b79f5`) para que *scrub* y exportación coincidan píxel por píxel. El vecino más cercano se busca por anillos concéntricos en una grilla `24×24` con poda exacta cuando la mejor distancia hallada ya es menor al borde del anillo siguiente:

$$
d_{\text{best}}^2 \le \left(\frac{r - 1}{24}\right)^2 \quad \Longrightarrow \quad \text{detener expansión}
$$

**Parámetros reales**: estilos `oil_impasto`, `watercolor`, `acrylic_bold`, `charcoal_sketch`; orden `layers`, `progressive`, `sweep`, `palette` (5 cubetas tonales en `L_601/255` con cortes `0.22, 0.44, 0.66, 0.84`); detalle `fast`, `medium` *(recomendado)*, `high`, `ultra`; escenarios `art_studio`, `warm_atelier`, `clean_gallery`, `dark_studio`; audio `canvas_brush`, `watercolor_soft`, `impasto_palette`, `charcoal_dry`.

---

### 04 · SoundFunc

<p>
  <img src="https://img.shields.io/badge/Ruta-%23soundfunc-10b981?style=flat-square" alt="Ruta #soundfunc" />
  <img src="https://img.shields.io/badge/Categor%C3%ADa-Math%20%26%20Code-334155?style=flat-square" alt="Math & Code" />
  <img src="https://img.shields.io/badge/Entrada-Audio%20%7C%20MIDI%20%7C%20F%C3%B3rmula-1e293b?style=flat-square" alt="Audio MIDI Fórmula" />
  <img src="https://img.shields.io/badge/Algoritmo-YIN%20Pitch%20%2B%20AST-10b981?style=flat-square" alt="YIN + AST" />
  <img src="https://img.shields.io/badge/Rango-MIDI%2024%E2%80%93108-059669?style=flat-square" alt="MIDI 24-108" />
  <img src="https://img.shields.io/badge/Funciones%20AST-27%20built--ins-047857?style=flat-square" alt="27 funciones AST" />
  <img src="https://img.shields.io/badge/Export-WAV%2048%20kHz-065f46?style=flat-square" alt="WAV 48 kHz" />
</p>

<img src="./docs/screenshots/lab-soundfunc.jpg" alt="SoundFunc mostrando la gráfica cartesiana y ecuaciones piecewise sincronizadas a 93.9 BPM" width="100%" />

**Cómo funciona por dentro**
Analiza audio (MP3/WAV/M4A/MP4, captura de pestaña hasta `24 s`, o clips locales de YouTube vía `iniciar.py`/Vite) y archivos `.mid`, extrae dos pistas (**melodía** + **bajo**), estima el **BPM**, ajusta las alturas a una escala tonal y compila el resultado en **ecuaciones `piecewise` estilo Desmos** que se resaltan en tiempo real al compás de la reproducción. Incluye un **Piano Roll** interactivo dinámico (`MIDI 24–108`) y editor **Fórmula Libre**.

**Fundamento matemático — Pitch YIN y Tempo** ([`audioAnalyzer.ts`](./frontend/src/studies/soundfunc/engine/audioAnalyzer.ts))

> **Disciplinas**: Procesamiento Digital de Señales (**DSP**) · Análisis Numérico · Teoría Musical Matemática · Probabilidad y Estadística · Cálculo a Trozos y Aritmética Modular · Teoría de Lenguajes Formales.
> **Temas específicos**: Algoritmo **YIN** (diferencia media acumulativa normalizada **CMND**), interpolación parabólica de 3 puntos (Lagrange), escala logarítmica de **temperamento igual (`12-TET`)**, prior gaussiano para estimación de tempo (MAP), funciones definidas por tramos (`piecewise`), decaimiento exponencial de primer orden y gramática libre de contexto (**AST** recursivo).
> **De dónde viene**: una señal periódica cumple $s_{t+j} \approx s_{t+j+\tau}$ cuando $\tau$ coincide con su periodo fundamental $T_0 = f_s / f_0$; normalizar con la media acumulada evita los sesgos de amplitud y octavas falsas de la autocorrelación cruda. La percepción musical es logarítmica (duplicar frecuencia = subir una octava), por eso el mapeo a MIDI usa $\log_2$. Por último, el prior gaussiano centrado en `108 BPM` actúa como regularizador suave contra errores de doble o medio tiempo (`½×` / `2×`).

Sobre ventanas de `~36 ms` (melodía) y `~55 ms` (bajo), el detector **YIN** calcula la función de diferencia cuadrática, su normalización media acumulativa (`CMND`) y refina el mínimo $\tau$ por interpolación parabólica:

$$
d_t(\tau) = \sum_{j=0}^{W-1}\big(s_{t+j} - s_{t+j+\tau}\big)^2, \qquad d'_t(\tau) = \frac{\tau\, d_t(\tau)}{\sum_{j=1}^{\tau} d_t(j)}, \qquad \hat{\tau} = \tau + \frac{s_2 - s_0}{2(2s_1 - s_2 - s_0)}
$$

La nota MIDI (cuantizada a escala mayor/menor) y el tempo por autocorrelación en $\text{BPM} \in [68, 168]$ con prior gaussiano en `108 BPM` (evita saltos de octava rítmica `½×`/`2×`) cumplen:

$$
m = \mathrm{round}\!\left(69 + 12\log_2\!\frac{f_0}{440}\right), \qquad w(\text{BPM}) = \exp\!\left(-\left(\frac{\text{BPM}-108}{48}\right)^2\right), \qquad \Delta t_{\text{paso}} = \frac{60}{\text{BPM}\cdot s_{\text{beat}}}
$$

**Ecuaciones generadas por el compilador (`formulaCompiler.ts`)**
- **Melodía (`y`)** con envolvente de decaimiento exponencial (`v = mod(steps, 1)`, gate `v < 0.81`):

$$
y(x) = \frac{1}{s_y}\cdot \begin{cases}
M(k) - \delta + 1.1\,e^{-18\,v}, & M(k) > 0 \;\land\; v < 0.81 \\
\mathrm{undef}\;(0/0), & \text{en otro caso}
\end{cases}
$$

- **Bajo (`y₂`)** agrupado en spans de duración `gate = 0.91 · Δm`:

$$
y_2(x) = \frac{1}{s_y}\cdot \begin{cases}
-B - \delta + (B + 8.858)\,e^{-8\,t}, & t < \mathrm{gate}(m) \\
\mathrm{undef}\;(0/0), & \text{en otro caso}
\end{cases}
$$

- **Batería sintetizada matemáticamente** (`groove` y `drop`):

$$
\text{Kick}(u) = \frac{-15 + 22\,e^{-9u}}{7.79}, \qquad \text{Snare}(u) = \frac{2 + 5.5\,e^{-10u} + 2.6\sin(85\pi u)}{7.79}, \qquad \text{Hat}(u) = \frac{18.5 + 2.4\sin(150\pi u)}{7.79}
$$

**Síntesis DSP Web Audio (`synthEngine.ts`)**: compresor maestro (`threshold = -12 dB`, `knee = 10`, `ratio = 4:1`, ganancia `0.95`), Kick senoidal con barrido `145 Hz → 42 Hz` en `0.14 s` y Snare híbrido (ruido HPF `1200 Hz` + cuerpo triangular `195 → 98 Hz`).

**Parser AST seguro (`mathParser.ts`)**: descenso recursivo puro (cero `eval` / `new Function`, tope de `8,000` evaluaciones) con **27 funciones integradas**: `sin`, `cos`, `tan`, `sec`, `csc`, `cot`, `asin`, `acos`, `atan(a[,b])`, `sinh`, `cosh`, `tanh`, `exp`, `ln`, `log`, `log2`, `log10`, `sqrt`, `cbrt`, `abs`, `sign`, `floor`, `ceil`, `round`, `mod`, `min`, `max` + `piecewise`.

**Presets reales**: 4 musicales (`Dreamy Synth`, `Cosmic Clockwork`, `Midnight Piano`, `Neon 8-Bit`) y 5 de Fórmula Libre (`Drop + Batería`, `tan(x³/20)`, `2sin·cos`, `Sub Láser`, `Escalera Fibonacci`). Exportación adicional a **WAV estéreo `48 kHz`**.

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

**Cómo funciona por dentro**
Modela una ladera inspirada en la Sierra de Guadalupe con hasta **`~16,000` viviendas instanciadas** (muros, azoteas, lámina, tabique y tinacos), árboles, mapa de entorno equirectangular sintético (`128×64`) y cielo con nubes dinámicas. La imagen se proyecta anamórficamente usando la matriz de una cámara maestra (*sweet spot*): desde ángulos laterales el mural se quiebra en la topografía y al alinearse la órbita vuelve a encajar con precisión.

**Fundamento matemático — Topografía multi-gaussiana** ([`scene3d.ts`](./frontend/src/studies/mural/engine/scene3d.ts))

> **Disciplinas**: Geometría Analítica y Superficies · Geometría Proyectiva ($\mathbb{P}^3$) y Álgebra Lineal 3D · Grupos de Lie elementales ($\mathrm{SO}(2)$) · Cálculo Multivariable · Coordenadas Esféricas.
> **Temas específicos**: Superposición de gaussianas bivariadas elípticas y ondas trigonométricas (modelado topográfico), **proyección anamórfica por matriz vista-proyección (`MVP`)** en coordenadas homogéneas, rotaciones planares $\mathrm{SO}(2)$ y parametrización esférica $(r,\theta,\phi)$.
> **De dónde viene**: el mural anamórfico es una aplicación directa de **geometría proyectiva**. Un punto de mundo $\mathbf{p} = (x,y,z,1)^\top \in \mathbb{P}^3$ en cada fachada se transforma con la cámara maestra (`sweetCamera`) mediante $\mathbf{q} = P_{\text{sweet}}\,V_{\text{sweet}}\,\mathbf{p}$ y división de perspectiva $(u, v) = \frac{1}{2}(q_x/q_w,\, q_y/q_w) + \frac{1}{2}$. Por invariancia proyectiva, todas las casas ubicadas a profundidades distintas se alinean en una imagen coherente *únicamente* cuando la cámara en vivo coincide con el centro focal de proyección.

La rampa base y las ondulaciones del terreno siguen:

$$
y_{\text{base}}(x, z) = 12.2\cdot\mathrm{clamp}\!\left(\frac{29 - z}{48},\, 0,\, 1\right)^{1.18} + 0.52\sin(0.048x + 0.3) + 0.32\cos(0.09z - 0.03x) + 0.12\sin(0.14x + 0.13z)
$$

Hacia el fondo ($z \in [-14, -25]$) se suma el relieve volcánico con desplazamiento lateral $w_x = x + 1.4\sin(0.19z)$ y 4 picos elípticos gaussianos + 4 octavas de cañadas erosionadas (`gullies`):

$$
y_{\text{sierra}}(x, z) = \sum_{k=1}^{4} A_k \exp\!\left(-\left(\frac{w_x - x_k}{\sigma_{x,k}}\right)^2 - \left(\frac{z - z_k}{\sigma_{z,k}}\right)^2\right) + G(x, z)
$$

| Pico volcánico | Centro $(x_k, z_k)$ | Ancho $(\sigma_{x,k}, \sigma_{z,k})$ | Altura $A_k$ |
| :--- | :---: | :---: | :---: |
| `mainPeak` | `(-5.0, -33.5)` | `(14.5, 11.8)` | `10.6` |
| `leftPeak` | `(-31.5, -34.5)` | `(12.5, 11.5)` | `9.8` |
| `rightRidge` | `(19.5, -33.0)` | `(21.0, 12.5)` | `5.8` |
| `farRPeak` | `(42.0, -35.0)` | `(14.0, 12.0)` | `4.5` |

**Proyección anamórfica y cámara esférica**:
- Cámara maestra: `LOOK_TARGET = (0, 8.9, -7.5)`, `SWEET_CAM_POS = (0, 14.8, 56.0)`, `SWEET_CAM_FOV = 30.5°` (FOV adaptativo: `45°` en `9:16`, `30.5°` en `16:9`).
- Cada vivienda se orienta mediante rotación $\mathrm{SO}(2)$ (`cos rotY`, `sin rotY`), y su UV anamórfico se obtiene proyectando sus coordenadas de mundo a través de `sweetCamera.projectionMatrix`.
- Órbita en vivo: $x_c = x_0 + r\cos(\phi)\sin(\theta)$, $y_c = y_0 + r\sin(\phi)$, $z_c = z_0 + r\cos(\phi)\cos(\theta)$.

**Parámetros reales**: escenarios `cdmx_hill`, `golden_sunset`, `night_city`, `coastal_hill`; cobertura `full_hill` / `hero_center`; modos `combo` (Órbita + Pintado), `orbit`, `paint`; densidad `medium (~8k)`, `dense (~12k)`, `ultra (~16k)`; audio `roller_soft`, `spray_mist`, `aerial_wind`.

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

**Cómo funciona por dentro**
Construye un hilorama de hilo continuo sobre bastidor **rectangular adaptado**, circular o cuadrado. El cálculo voraz corre fuera del hilo principal mediante un **Web Worker inline (Blob)** ([`stringArtWorker.ts`](./frontend/src/studies/stringart/stringArtWorker.ts)) que invoca el kernel Rust/WASM (con *fallback* transparente a TypeScript); la reproducción en vivo mantiene un lienzo caché incremental que solo dibuja las cuerdas nuevas (`O(Δ cuerdas)`).

**Fundamento matemático** ([`algorithm.ts`](./frontend/src/studies/stringart/algorithm.ts))

> **Disciplinas**: Optimización Combinatoria · Teoría de Grafos · Geometría Discreta / Computacional · Análisis Numérico · Estadística (*Kernel Weighting*).
> **Temas específicos**: Optimización voraz (*greedy*) con lista tabú sobre el grafo completo $K_N$ ($\binom{N}{2}$ cuerdas: `24,090` con `220` clavos, `39,060` con `280`), rasterización entera de segmentos (**algoritmo de Bresenham**), penalización sublineal de longitud (*fjzll*), aproximación discreta de ***Matching Pursuit***, votación por **kernel gaussiano** en RGB y *box blur* separable `5×5`.
> **De dónde viene**: reconstruir una imagen con $L$ cuerdas continuas equivale a resolver un problema inverso binario $A\mathbf{x} \approx \mathbf{b}$ ($x_e \in \{0,1\}$), computacionalmente intratable en forma exacta. El algoritmo voraz se comporta como un *Matching Pursuit* discreto: selecciona en cada paso el átomo (cuerda) con mayor correlación contra el error residual y resta su contribución $\alpha$.

Sea $R$ la matriz residual (`0–255`, mayor valor = más oscuridad pendiente) y $L_{i,j}$ los píxeles sobre la cuerda entre los clavos $i$ y $j$. Con cola tabú de los últimos `20` clavos (`sum`) o `22` (`avg`), el paso voraz elige $j^*$ que maximiza:

$$
S_{\text{avg}}(i, j) = \frac{1}{|L_{i,j}|}\sum_{p \in L_{i,j}} R[p], \qquad S_{\text{sum}}(i, j) = \frac{1}{|L_{i,j}|^{0.28}}\sum_{p \in L_{i,j}} R[p]
$$

El amortiguamiento $|L_{i,j}|^{0.28}$ en el optimizador *fjzll* (`sum`) evita que cuerdas perimetrales largas acaparen todo el presupuesto en detrimento de los rasgos faciales. Después de colocar cada cuerda se actualiza el residual:

$$
R[p] \leftarrow \mathrm{clamp}\big(R[p] - \alpha,\; R_{\min},\; 255\big), \qquad R_{\min} = \begin{cases} 0, & \text{modo } \texttt{sum} \\ -18, & \text{modo } \texttt{avg} \end{cases}
$$

En **Color adaptativo** (*Roy Hachnochi*), cada píxel muestreado vota sobre un diccionario fijo de `24` hilos con kernel gaussiano normalizado $w_c = \exp\!\big(-\|\mathbf{x} - \mathbf{c}\|_2 / 128\big)$, anclando el hilo negro para preservar ojos y contornos, y filtrando cada máscara con un *box blur* separable `5×5`.

**Parámetros reales**: `frame` (`rect_auto`, `circle`, `square`), `mode` (`black_on_white`, `white_on_black`, `adaptive_color`, `color_rgb`), `solverMode` (`avg`, `sum`), `nailCount` (`100–280`, paso `10`, def. `220`), `lineCount` (`600–4,200`, paso `100`, def. `2,600`), `contrast` (`0.80×–1.80×`), `threadOpacity` (`14%–42%`).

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

**Cómo funciona por dentro**
Renderiza hasta **`18,000` dados 3D** con un único `InstancedMesh`. En lugar de texturas rasterizadas (que se borronean al acercar cámara), cada punto (*pip*) y cada bisel lateral se evalúan analíticamente en GPU mediante **Signed Distance Fields (SDF)**. En `dual_bw` combina `6` dados negros + `6` blancos para ofrecer **12 niveles reales de reflectancia física**.

**Fundamento matemático** ([`diceMosaicLab.ts`](./frontend/src/studies/dicemosaic/diceMosaicLab.ts))

> **Disciplinas**: Geometría Analítica y Diferencial Elemental · Cálculo de Imágenes (filtros pasa-altas) · Física Óptica / Fotometría Lineal · Análisis Numérico (anti-aliasing).
> **Temas específicos**: **Campos de Distancia con Signo (SDF)** en $\mathbb{R}^2$, conjuntos de nivel implícitos $\{d(\mathbf{p}) = 0\}$, interpolación *smoothstep*, realce *unsharp mask* (`3×3`), mezcla lineal de reflectancias por área y difusión discreta de error.
> **De dónde viene**: una función SDF devuelve la distancia euclidiana exacta al borde de una figura (negativa adentro, positiva afuera) y cumple la propiedad de Lipschitz $\|\nabla d\| = 1$. Esa propiedad permite evaluar círculos y biseles en el *fragment shader* con *anti-aliasing* analítico independiente de la resolución: sin texturas, sin pixelado y sin artefactos al acercar cámara.

1. **Realce `3×3` (*unsharp mask*, `amount = 0.34`)** para rescatar ojos, cejas, pelo y texto antes del muestreo:

$$
L' = \mathrm{clamp}\!\big(L + 0.34\,(L - K_G * L),\, 0,\, 1\big)
$$

2. **Calibración física de área y reflectancia lineal por cara** ($a_p = \min(0.62, p\pi r_p^2)$):

| Cara ($p$) | Radio UV ($r_p$) | Cobertura real ($a_p$) | Luminancia física lineal |
| :---: | :---: | :---: | :---: |
| `1` | `0.086` | `~2.3%` | $(1 - 0.023)\,L_{\text{cuerpo}} + 0.023\,L_{\text{pip}}$ |
| `2` | `0.110` | `~7.6%` | $(1 - 0.076)\,L_{\text{cuerpo}} + 0.076\,L_{\text{pip}}$ |
| `3` | `0.120` | `~13.6%` | $(1 - 0.136)\,L_{\text{cuerpo}} + 0.136\,L_{\text{pip}}$ |
| `4` | `0.130` | `~21.2%` | $(1 - 0.212)\,L_{\text{cuerpo}} + 0.212\,L_{\text{pip}}$ |
| `5` | `0.140` | `~30.8%` | $(1 - 0.308)\,L_{\text{cuerpo}} + 0.308\,L_{\text{pip}}$ |
| `6` | `0.150` | `~42.4%` | $(1 - 0.424)\,L_{\text{cuerpo}} + 0.424\,L_{\text{pip}}$ |

3. **Evaluación SDF y anti-aliasing analítico en el fragment shader**:

$$
d(\mathbf{p}) = \min_{k=1}^{p} \|\mathbf{p} - \mathbf{c}_k\|_2 - r_p, \qquad \alpha_{\text{pip}} = 1 - \mathrm{smoothstep}(-\mathrm{aa},\, \mathrm{aa},\, d(\mathbf{p}))
$$

   La concavidad del punto atenúa la luz con `clamp(0.92 + 0.08 · d / r, 0.88, 1.0)` y los biseles de esquina se suavizan por tamaño de píxel proyectado.

**Parámetros reales**: `theme` (`dual_bw`, `obsidian_white`, `ivory_black`, `casino_red`, `brass_gold`), `ditherMethod` (los 5 compartidos), `cols` (`24–140`, paso `2`, def. `96`, tope `18,000` dados), `pattern` (`wave`, `spiral`, `rows`), `contrast` (`0.75×–1.80×`), `camZoom` (`0.80×–1.50×`).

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

<img src="./docs/screenshots/lab-rubikmosaic.jpg" alt="RubikMosaic 3D: La noche estrellada de Van Gogh en mural 18×18 de 324 cubos 3×3 reales" width="100%" />

**Cómo funciona por dentro**
Construye un mural con verdaderos **cubos `3×3` de profundidad `1:1:1`**, stickers moldeados en las 6 caras, barniz físico `clearcoat = 0.72` e iluminación `PMREM` (`RoomEnvironment`). Acto 1: apilado en bastidor. Acto 2 (`0.28 → 0.86`): cada cubo emerge en $Z$, gira mecánicamente en 3D y encaja en la paleta resuelta.

**Fundamento matemático** ([`rubikMosaicLab.ts`](./frontend/src/studies/rubikmosaic/rubikMosaicLab.ts))

> **Disciplinas**: Álgebra Lineal Numérica y Ciencia de Datos (Aprendizaje No Supervisado) · Geometría Computacional · Cinemática 3D ($\mathrm{SO}(3)$) · Teoría de Cuantización Vectorial.
> **Temas específicos**: Agrupamiento **k-means++** determinista, particiones de **Voronoi** en el espacio cromático $\mathbb{R}^3$, tramado espacial y rotaciones finitas sobre ejes principales en $\mathrm{SO}(3)$.
> **De dónde viene**: k-means busca los $k = 6$ centroides $\{\boldsymbol{\mu}_1,\dots,\boldsymbol{\mu}_k\}$ que minimizan la varianza intraclase (WCSS) bajo una distancia euclidiana ponderada perceptualmente (`0.30, 0.59, 0.11`). Cada píxel queda asignado a su celda de Voronoi más cercana; la inicialización determinista **k-means++** evita mínimos locales pobres separando los centroides iniciales desde el tono más oscuro.

En `adaptive_6`, la paleta óptima de $k = 6$ stickers se calcula mediante **k-means++ determinista**: ancla primero el píxel de menor luminancia $L_{601}$, elige greedy los $k-1$ centroides más alejados en RGB perceptual y ejecuta `12` iteraciones minimizando:

$$
d^2(\mathbf{x}, \boldsymbol{\mu}_c) = 0.30\,(x_R - \mu_{c,R})^2 + 0.59\,(x_G - \mu_{c,G})^2 + 0.11\,(x_B - \mu_{c,B})^2
$$

El número total de stickers frontales es $9 \cdot \mathrm{cubesX} \cdot \mathrm{cubesY}$ (`18×18` → `324` cubos / `2,916` stickers). Durante la fase de resolución ($u \in [0,1]$):

$$
\Delta z(u) = 0.72\,s\,\sin(\pi u), \qquad \theta_{x,y}(u) = 2\pi\,u^{0.85}, \qquad \theta_z(u) = \frac{\pi}{2}\sin(\pi u)
$$

**Parámetros reales**: `palette` (`adaptive_6`, `wca_no_green`, `wca_classic`, `high_contrast`, `pastel_pop`), `ditherMethod` (5 compartidos) + `ditherGrain` (`10%–100%`), `cubesX` (`8–24`, def. `18`), `order` (`cubes`, `center_out`, `diagonal`, `random`), `activeDuration` (`12–40 s`, def. `20 s`), `saturation` (`0.70×–1.70×`), `camZoom` (`0.80×–1.40×`).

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
    A["Acto 1: Cadena curva inicial"] --> B["Acto 2: Divisor piramidal (8 niveles)"]
    B --> C["Acto 3: Cascada 11k–23k fichas"]
    C --> D["Grúa cenital + Reveal final"]
```

**Cómo funciona por dentro**
Coreografía física en 3 actos estilo *Hevesh5* con sombras suaves `PCFSoftShadowMap` (`2048×2048`), reflejos `PMREM` (`RoomEnvironment`) y texturas procedurales `512×512` con `anisotropy = 4` para los 3 pisos (`wood_gym`, `concrete_studio`, `slate_dark`).

**Fundamento matemático** ([`dominoMosaicLab.ts`](./frontend/src/studies/dominomosaic/dominoMosaicLab.ts))

> **Disciplinas**: Física Matemática / Mecánica Clásica · Ecuaciones Diferenciales Ordinarias (**EDO**) · Cálculo y Curvas Paramétricas · Combinatoria / Estructuras en Árbol.
> **Temas específicos**: Ecuación del **péndulo invertido** rígido (referencia física) con sustituto analítico acelerado, **oscilador armónico subamortiguado** (rebote inelástico al impacto), envolvente sinusoidal amortiguada y abanico de propagación por niveles.
> **De dónde viene**: una ficha rígida homogénea que cae bajo gravedad obedece la EDO $\ddot{\theta} = \frac{3g}{2L}\sin\theta$. Para animar hasta `23,000` fichas en tiempo real dentro de un `InstancedMesh` sin integrar paso a paso una simulación de cuerpos rígidos, el motor reemplaza esa aceleración creciente por una ley de potencia analítica $\theta(u) = \theta_{\text{rest}}\,u^{1.85}$ y modela el micro-rebote del choque usando la solución clásica del oscilador lineal subamortiguado ($\gamma = 52$, $\omega_d = 115$).

- **Trayectoria de la fila curva inicial** ($u \in [0, 1]$):

$$
x(u) = 1.45\sin(1.35\pi u)\,(1 - 0.88\,u)
$$

- **Divisor piramidal**: `8` niveles (`tiers = 8`) que abren la onda desde un único vértice `apexZ` hasta cubrir todo el ancho `worldW`.
- **Dinámica de caída y rebote inelástico** ($u \in [0, 1]$ durante la caída; $t_s = t - t_{\text{fin}}$ tras el impacto):

$$
\theta(u) = \theta_{\text{rest}}\,u^{1.85}, \qquad \Delta\theta_{\text{rebote}}(t_s) = 0.045\,e^{-52\,t_s}\sin(115\,t_s)
$$

**Parámetros reales**: `floor` (`wood_gym`, `concrete_studio`, `slate_dark`), `colorMode` (`full_color`, `two_tone`, `neon_indigo`), `cols` (`48–160`, paso `4`, def. `120`), `wave` (`fan_cascade`, `radial`, `diagonal`), `activeDuration` (`14–55 s`, def. `34 s`), `camZoom` (`0.80×–1.40×`).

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

**Cómo funciona por dentro**
Estudio completo con panel lateral derecho dedicado (`264 px`) que lista **los 105 efectos reales** en 10 categorías con búsqueda instantánea, más un pipeline **Post-FX apilable** independiente del efecto base.

**Fundamento matemático** ([`effectsRenderer.ts`](./frontend/src/studies/ascii/effectsRenderer.ts))

> **Disciplinas**: Matemática Discreta y Teoría de la Codificación · Geometría Conforme / Transformaciones Radiales · Procesamiento Digital de Imágenes 2D · Pseudoaleatoriedad Determinista.
> **Temas específicos**: Biyección $\mathbb{Z}_2^8 \leftrightarrow$ bloque Unicode **Braille** (`U+2800`–`U+28FF`, `256` patrones), cuantización perceptual por ley de potencia ($\gamma = 0.72$), mapeos radiales de distorsión óptica (*barril* y *cojín*), desplazamiento diferencial de canales cromáticos (`RGB Split`) y funciones *hash* deterministas 2D.
> **De dónde viene**: cada glifo Braille codifica una matriz binaria de $2\times 4$ subpíxeles como un entero de 8 bits en base 2, multiplicando por `8` la densidad efectiva de resolución textual respecto a ASCII plano. Las distorsiones ópticas alteran únicamente el radio polar $r$ respecto al centro del cuadro manteniendo el ángulo $\theta$ intacto (simetría radial).

- **Codificación Braille Unicode `2×4`**: mapea los 8 subpíxeles binarizados $(b_0, \dots, b_7) \in \{0, 1\}^8$ directamente al bloque Unicode `U+2800`:

$$
\text{codepoint} = \texttt{0x2800} + \sum_{k=0}^{7} b_k\,2^k
$$

- **Halftone / puntos perceptuales**: con $L_{601} \in [0,1]$, $r = r_{\max}(1 - L)^{0.72}$ (o $L^{0.72}$ invertido).
- **Distorsión óptica radial** (*pinch / barrel* con intensidad $\alpha$):

$$
r'_{\text{barril}} = r^{\,1 + 0.55\,\alpha}, \qquad r'_{\text{cojín}} = r^{\,1 - 0.36\,\alpha}
$$

- **Post-FX**: `Glitch Tear` divide la imagen en $\lceil 10 g \rceil$ franjas con desplazamiento determinista recortado (`clip`) dentro del marco (`shift ∈ [-22g, +22g] px`); `RGB Split` separa canales reales R/B en $\pm\Delta x \in [1, 24]\;\mathrm{px}$.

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

**Parámetros reales**: `colorMode` (`matrix_green`, `true_color`, `amber_crt`, `cyber_cyan`, `synthwave`, `monochrome`), `revealMode` (`rain_lock`, `scanline`, `decrypt`, `pixel_wave`, `radial_iris`), `cols` (`32–128`), `strength` (`0.30×–1.60×`), `contrast` (`0.60×–2.00×`), `saturation` (`0.00×–2.00×`), `brightness` (`-35%` a `+35%`), `fxScanlines`, `fxRgbSplit` (`0–18 px`), `fxBloom`, `fxGrain`, `fxGlitch`, `fxVignette`, `fxCurvature`, `invert`.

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

**Cómo funciona por dentro**
Solver Euleriano **Navier-Stokes 2D incompresible** a pantalla completa (`SIM_RES = 128×128`, `DYE_RES = 512×512`, `BLOOM_LEVELS = 3`, `dt ∈ [0.012, 0.0334] s`) sobre pares `ping-pong` FBO WebGL2 con verificación de `EXT_color_buffer_float` y rebobinado determinista (20 pasos de precalentamiento antes del cuadro 0).

**Fundamento matemático — Las 7 pasadas del solver** ([`fluidLab.ts`](./frontend/src/studies/fluid/fluidLab.ts))

> **Disciplinas**: Física Matemática / Mecánica de Medios Continuos · Ecuaciones en Derivadas Parciales (**EDP**) · Cálculo Vectorial · Álgebra Lineal Numérica · Análisis Numérico.
> **Temas específicos**: **Ecuaciones de Navier–Stokes 2D incompresibles**, proyección de **Chorin** (*operator splitting*), **descomposición de Helmholtz–Hodge**, **ecuación elíptica de Poisson** resuelta con iteración de **Jacobi** (`18` pasos), **confinamiento de vorticidad**, advección semi-lagrangiana (método de características) y *ray marching* radial para haces volumétricos.

El fluido idealizado incompresible sin fricción dominante obedece la conservación de momento y masa:

$$
\frac{\partial \mathbf{u}}{\partial t} + (\mathbf{u}\cdot\nabla)\mathbf{u} = -\frac{1}{\rho}\nabla p + \mathbf{f}, \qquad \nabla\cdot\mathbf{u} = 0
$$

Por el teorema de **Helmholtz–Hodge**, todo campo vectorial $\mathbf{w}$ se descompone en una parte libre de divergencia más un gradiente escalar ($\mathbf{w} = \mathbf{u} + \nabla p$). Aplicando divergencia a ambos lados aparece la ecuación de Poisson $\nabla^2 p = \nabla\cdot\mathbf{w}$, cuya solución permite restar $\nabla p$ y recuperar un flujo incompresible en cada cuadro GPU.

1. **Splat gaussiano**: $\mathbf{s}(\mathbf{x}) = \mathbf{c}\exp\!\left(-\dfrac{\|\mathbf{x} - \mathbf{p}\|^2}{\max(1.5\times 10^{-5},\, r)}\right)$.
2. **Vorticidad (curl)**: $\omega = \dfrac{1}{2}\left(\dfrac{\partial v}{\partial x} - \dfrac{\partial u}{\partial y}\right)$.
3. **Confinamiento de vorticidad**: $\mathbf{F} = \varepsilon\,\dfrac{\nabla|\omega|}{\|\nabla|\omega|\| + 10^{-4}}\times\omega$ (reinyecta rotación perdida por disipación numérica).
4. **Divergencia**: $\nabla\cdot\mathbf{u} = \dfrac{1}{2}(u_R - u_L + v_T - v_B)$ con frontera reflexiva (*no-slip*).
5. **18 iteraciones de Jacobi para presión**: $p_{i,j}^{(k+1)} = \dfrac{p_L^{(k)} + p_R^{(k)} + p_B^{(k)} + p_T^{(k)} - (\nabla\cdot\mathbf{u})_{i,j}}{4}$.
6. **Proyección Helmholtz–Hodge**: $\mathbf{u} \leftarrow \mathbf{u} - \nabla p$ garantizando $\nabla\cdot\mathbf{u} \approx 0$.
7. **Advección semi-lagrangiana con disipación** ($\lambda_u = 0.25$ para velocidad, $\lambda_{\text{dye}} = 1.1$ para tinta):

$$
\mathbf{q}(\mathbf{x},\, t + \Delta t) = \frac{\mathbf{q}\big(\mathbf{x} - \Delta t\,\mathbf{u}(\mathbf{x}),\, t\big)}{1 + \lambda\,\Delta t}
$$

**Curvas de transición caos → fotografía** (`uReveal` $= p \in [0, 1]$):

$$
\mathrm{chaos}(p) = \Big(\mathrm{clamp}\big(1 - s_{0.06,\,0.96}(p),\,0,\,1\big)\Big)^{1.32}, \qquad \mathrm{revealBase}(p) = s_{0.22,\,0.92}(p)
$$

El *bloom* piramidal usa umbral cuadrático *soft-knee* (`threshold = 0.6`) y los rayos volumétricos radiales acumulan `16` iteraciones (`density = 0.3`, `decay = 0.95`, `exposure = 0.72`, `weight = 0.85`).

**Parámetros reales**: `mode` (`pavel_chaos`, `unswirl_full`, `ebru_full`), `colorTheme` (`pavel_hsv`, `photo_vivid`, `neon_cyber`), `activeDuration` (`12–60 s`, def. `28 s`), `swirlStrength` (`0.60×–2.00×`), `vorticity` (`14–60`, def. `40`), toggles `shading`, `bloom`, `sunrays`.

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
| **RubikMosaic 3D** | $O(12 \cdot k \cdot S)$ k-means++ | GPU `InstancedMesh` (`≤576` cubos) | Texturas de stickers + PMREM |
| **DominoMosaic 3D** | $O(C \cdot R)$ layout (`≤23k`) | GPU `InstancedMesh` + `2048²` shadow | Instancias + `RoomEnvironment` |
| **MatrixASCII** | $O(\text{cols} \cdot \text{rows})$ | $O(\text{celdas})$ + Post-FX | Canvas offscreen de efecto |
| **FluidReveal** | 20 pasos precalentamiento FBO | $O(\text{SIM}^2 \cdot 18 + \text{DYE}^2)$ GPU | 2× vel + 2× press + 2× dye + bloom |

---

## Núcleo Rust / WebAssembly (`prism-core`)

Prism Studio incorpora un módulo numérico **zero-dependency en Rust compilado a WebAssembly** ([`prism-core/`](./prism-core/)) sin `wasm-bindgen` ni `wasm-pack`: solo C-ABI `extern "C"` operando directo sobre memoria lineal de WASM (`wasm_alloc` / `wasm_dealloc`), `opt-level = 3`, `lto = true`, `panic = "abort"` y `strip = true`, con **fallback automático a TypeScript** si WebAssembly no está disponible.

- **Tamaño del `.wasm`**: `94.0 kB` sin comprimir / **`38.0 kB` gzip** (embebido inline en base64 dentro de [`index.html`](./index.html), sin servidores ni headers COOP/COEP). `StringArt` ejecuta el solver en un **Web Worker inline (Blob)** para no bloquear el hilo principal.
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

Además incluye `unsharp_3x3`, `box_blur_sep` (`DiceMosaic` y `StringArt` `5×5`), `rubik_kmeans` (k-means++ determinista `12` iteraciones) y `paint_nn_order` (grilla espacial `24×24`).

**Conteo de lenguajes (`.gitattributes`)**: [`index.html`](./index.html), `prismCoreBytes.ts` y `prism_core.wasm` están marcados como `linguist-generated=true` en [`.gitattributes`](./.gitattributes) para que las estadísticas del repositorio reflejen el código fuente real (TypeScript, CSS, Rust, Python, HTML y Shell) en lugar de quedar ocultas por el bundle compilado.

**Compilar y probar `prism-core`** (requiere `rustup target add wasm32-unknown-unknown`):

```bash
./prism-core/build.sh    # corre cargo test (11 tests), compila wasm32 release y regenera prismCoreBytes.ts
cd frontend && npm run build
```

---

## Cómo ejecutar

### Opción 1 — Archivo portable [`index.html`](./index.html)
Abre [`index.html`](./index.html) directamente o publícalo en GitHub Pages. No requiere instalación para los 10 motores de imagen ni para presets, archivos locales, MIDI y fórmulas en **SoundFunc**.

> **macOS**: [`Abrir_PrismStudio.command`](./Abrir_PrismStudio.command) ejecuta `open "./index.html"` vía `file://` (en `file://` no corre el puente de YouTube y algunos navegadores restringen `navigator.clipboard.read()`).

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
npm test            # Pruebas unitarias (dropHelper, dither, mathParser y paridad WASM)
npm run typecheck   # tsc --noEmit (strict: true)
npm run build       # tsc --noEmit && vite build → ../index.html (archivo único)
```

**Integración continua ([`.github/workflows/ci.yml`](./.github/workflows/ci.yml))**: cada `push` o `pull_request` a `main` ejecuta `cargo test --manifest-path prism-core/Cargo.toml` (`11` tests), `npm ci`, `npm run build` (`tsc --noEmit && vite build`) y `npm test` (`node --test tests/core.test.mjs`, `4` pruebas de `dropHelper`, `dither`, `mathParser` y paridad WASM).

---

## Referencia de la API local de YouTube

Implementada simétricamente en [`iniciar.py`](./iniciar.py) y [`frontend/vite.config.ts`](./frontend/vite.config.ts) solo para `127.0.0.1` / `localhost`:

| Método y ruta | Cuerpo JSON | Respuesta `200 OK` | Códigos de error (`iniciar.py`) |
| :--- | :--- | :--- | :--- |
| `GET /api/yt-status` | *(ninguno)* | `{"ok": true, "ytDlp": true, "ffmpeg": true}` | `403` Host/Origin inválido |
| `POST /api/yt-info` | `{"url": "https://youtu.be/..."}` | `{"ok": true, "title": "...", "duration": 213.0, "uploader": "..."}` | `400` URL/JSON · `403` Origen · `415` Content-Type · `422` `yt-dlp` · `429` Concurrencia (`>2`) · `500` · `503` Sin `yt-dlp` · `504` Timeout (`30 s`) |
| `POST /api/yt-audio` | `{"url": "https://youtu.be/...", "startSec": 0, "durationSec": 16}` | **`audio/wav`** estéreo `44,100 Hz` `pcm_s16le` (streaming directo) | `400` (`startSec ∈ [0,36000]`, `durationSec ∈ [4,35]`) · `403` · `415` · `422` · `429` · `500` · `503` · `504` (`75 s` / `35 s`) |

```bash
curl -sS http://127.0.0.1:4198/api/yt-status
```

---

## Exportación, muxer ISO BMFF y compatibilidad

[`videoExportCore.ts`](./frontend/src/shared/videoExportCore.ts) incluye un **muxer binario ISO BMFF propio** (sin `ffmpeg.wasm` de `30 MB`) que ensambla los átomos MP4 (`isom`/`avc1`) y MOV QuickTime (`qt  `) directamente en `Uint8Array`, con `vidTimescale = 90,000 Hz` y `vidStep = round(90000 / fps)`:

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
| **WAV** *(SoundFunc)* | Estéreo **`48 kHz`** | `OfflineAudioContext` + `wavEncoder.ts` | Loop exacto sin pérdida |
| **PNG** | Resolución activa del lienzo | Captura directa de canvas | Instantáneo desde barra inferior |

| Entorno | 10 estudios imagen | SoundFunc (Local/MIDI/Fórmula) | YouTube (`/api/yt-*`) | Export MP4/MOV |
| :--- | :---: | :---: | :---: | :---: |
| Chrome / Edge / Brave (escritorio) | Completo | Completo (+ captura de pestaña) | Con `iniciar.py` / Vite | WebCodecs nativo |
| Firefox (escritorio) | Completo | Completo | Con `iniciar.py` / Vite | WebM / fallback según versión |
| Safari (macOS / iOS moderno) | Completo | Completo | Con `iniciar.py` (macOS) | `MediaRecorder` MP4 / WebM |
| GitHub Pages / estático | Completo | Sin YouTube (cero sondeos) | No aplica | Según navegador |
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
3. **Compila**: `cd frontend && npm run build`. El estudio aparecerá automáticamente en Launch Dock, Hub, `SuiteNavbar`, ruta `#milab` y el menú **Enviar imagen**.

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
    Shared --> Wasm["prism-core (Rust/WASM · fallback TS · Blob Worker StringArt)"]
    Base -->|"Solo localhost"| YT["iniciar.py / Vite Middleware (/api/yt-*)"]
```

```text
prism-studio/
├── .gitattributes              # Marca bundle/WASM como linguist-generated + binarios
├── .github/workflows/ci.yml    # CI: cargo test, npm ci, npm run build, npm test
├── index.html                  # Build portable único (~2.25 MB / ~790 kB gzip)
├── iniciar.py                  # Servidor local endurecido + puente opcional yt-dlp/ffmpeg
├── Abrir_PrismStudio.command   # Acceso directo macOS a ./index.html
├── README.md
├── docs/screenshots/           # 15 capturas reales (dark/light hero, grid, móvil y los 11 estudios)
├── prism-core/                 # Núcleo cero-dependencias Rust -> WASM (94.0 kB / 38.0 kB gzip)
│   ├── Cargo.toml
│   ├── build.sh                # cargo test (11 tests) + wasm32 release + prismCoreBytes.ts
│   └── src/                    # lib.rs, stringart.rs, paintstroke.rs, filters.rs, palette.rs, dither.rs, fft.rs, audio.rs
└── frontend/
    ├── app.html                # HTML fuente, pre-paint de tema y favicon SVG
    ├── package.json            # React 19, TypeScript 5.8, Three.js 0.174, Vite 6.3, @fontsource
    ├── tsconfig.json
    ├── vite.config.ts          # vite-plugin-singlefile + middleware local /api/yt-*
    ├── tests/core.test.mjs     # Pruebas unitarias y paridad WASM (node:test + esbuild)
    └── src/
        ├── App.tsx             # Hash routing, sesiones vivas y handoff entre estudios
        ├── main.tsx
        ├── config/brand.ts     # Marca (STUDIO_BRAND) y catálogo (STUDY_CATALOG)
        ├── components/         # HubLanding, SuiteNavbar, StudyCardPreview, PrismAmbientCanvas
        ├── shared/             # Inspector, ConfirmReplaceModal, gestos, exportCore, dropHelper, threeDispose
        │   ├── wasm/           # prismCore.ts (C-ABI + failover TS), prismCoreBytes.ts, prism_core.wasm
        │   └── lab/            # LabWorkspace, GenerativeLabEngine, dither, audioUtils, sharedPresets, types
        ├── styles/             # fonts.css (woff2-only), suite.css, studio-common.css, studio3d.css
        └── studies/            # 11 módulos independientes (incl. stringart/stringArtWorker.ts)
```

---

## Privacidad y seguridad auditada

1. **Allowlist estática estricta** en [`iniciar.py`](./iniciar.py): hereda directo de `BaseHTTPRequestHandler`, solo responde `GET` a `/` e `/index.html`, devuelve `405` a `HEAD` y `404` a `/.git/config`, `/iniciar.py` o dotfiles.
2. **Defensa DNS-rebinding y CSRF simple**: valida `Host` (`127.0.0.1` / `localhost`), exige `Origin` con esquema `http://` cuando está presente, valida `Sec-Fetch-Site` y `Content-Type: application/json` (`403` / `415`).
3. **Validación estricta de URLs de YouTube**: exige `https://`, bloquea credenciales (`@` en `netloc`), `\`, caracteres de control, puertos custom y `/redirect`; admite solo `youtube.com`, `youtu.be`, `music.youtube.com` y `youtube-nocookie.com`.
4. **Aislamiento y resiliencia de subprocesos**: `yt-dlp` y `ffmpeg` corren sin `shell=True`, con `--ignore-config`, `--no-exec`, `--use-extractors youtube`, `--max-filesize 60M`, `--socket-timeout 15`, semáforo (`2`), guarda `headers_sent` en streaming WAV, captura `BrokenPipeError`/`ConnectionResetError` y errores sanitizados sin trazas.
5. **Cabeceras de seguridad locales**: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` y `Referrer-Policy: no-referrer`.
6. **Validación y failover en cliente**: [`dropHelper.ts`](./frontend/src/shared/dropHelper.ts) limita decodificación a `MAX_SOURCE_DIM = 4096 px`, rechaza `javascript:` / `file:`, ignora parámetros de redirección vacíos (`imgurl=`) y valida `http(s)` con `new URL(...)`. [`prismCore.ts`](./frontend/src/shared/wasm/prismCore.ts) desactiva el módulo ante `WebAssembly.RuntimeError` y cae limpiamente a TypeScript; **SoundFunc** evalúa fórmulas por AST recursivo con tope de `8,000` operaciones (cero `eval`).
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

**Hitos recientes (`75+` commits)**:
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

React `19` · TypeScript `5.8` (`strict: true`) · Rust (`wasm32-unknown-unknown`, cero crates externos) · Three.js `0.174` (WebGL2, `InstancedMesh`, `PMREM`, `PCFSoftShadowMap`, SDF & Navier-Stokes shaders) · Web Audio API · `OfflineAudioContext` (`48 kHz` WAV) · WebCodecs (`VideoEncoder` / `AudioEncoder`) + muxer ISO BMFF propio · `MediaRecorder` · Vite `6.3` · `vite-plugin-singlefile` `2.2` · `node:test` · GitHub Actions CI · `@fontsource/inter` & `@fontsource/jetbrains-mono` (`woff2`) · Python `3` stdlib + `yt-dlp` + `ffmpeg`.
