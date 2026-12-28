import type { ResolvedLocale } from '../i18n';
import { COMMON_EN_MAP } from '../i18nCommon';

/**
 * Pure zero-dependency ES -> EN lookup dictionary for the shared declarative lab shell
 * (`LabWorkspace`), the 7 declarative lab definitions, presets, dither methods, and
 * MatrixASCII's 105-effect catalog. Dynamic templates (`summaryMeta`, `phaseLabel`,
 * export notices, and progress readouts) are handled by `trLabDynamic`.
 */
export const LAB_EN_MAP: Readonly<Record<string, string>> = {
  ...COMMON_EN_MAP,
  // Common subject nouns (ConfirmReplaceModal)
  'imagen': 'image',
  'simulación 3D': '3D simulation',
  'animación de efecto': 'effect animation',
  'cubo Rubik gigante': 'giant Rubik cube',
  'mosaico de dominó': 'domino mosaic',
  'hilorama': 'string art',
  'cubo de dados 3D': '3D dice cube',
  'dibujo': 'sketch',
  'simulación fluida': 'fluid simulation',
  'secuencia musical': 'musical sequence',

  // Shared LabWorkspace UI chrome & tooltips
  'Otros': 'Other',
  'Encuadre': 'Fit mode',
  'Llenar': 'Fill',
  'Ajustar': 'Fit',
  'Estirar': 'Stretch',
  'Carga una imagen para empezar': 'Load an image to get started',
  'Clic aquí, arrastra o Cmd/Ctrl+V': 'Click here, drag & drop, or Cmd/Ctrl+V',
  'Parámetros base': 'Base parameters',
  'Opciones': 'Options',
  'Post-FX CRT': 'CRT Post-FX',
  'Textos en video': 'Video overlays',
  'Pregunta superior': 'Top headline',
  'Marca de agua': 'Watermark',
  'Mostrar contadores y %': 'Show counters & %',
  'Colores y apariencia': 'Colors & look',
  'Fondo del escenario': 'Stage background',
  'Ritmo y audio': 'Timing & audio',
  'Pausa final': 'Final hold',
  'Volumen ASMR': 'ASMR volume',
  'Probar sonido final': 'Test reveal chime',
  'Modo de lienzo': 'Canvas mode',
  'Solo imagen': 'Image only',
  'Reel': 'Reel',
  'Edita la imagen directamente en su proporción real': 'Edit the image directly in its native aspect ratio',
  'Formato vertical/cuadrado/horizontal con títulos y marca': 'Vertical/square/landscape format with headline and watermark',
  'Comparar': 'Compare',
  'Mostrar galería de estilos': 'Show style gallery',
  'Herramientas de vista previa': 'Preview tools',
  'Arrastra la imagen para acomodarla dentro del encuadre': 'Drag the image to position it inside the frame',
  'Animar': 'Animate',
  'Seleccionar imagen…': 'Choose image…',
  'Estilos': 'Styles',
  'Aleatorio': 'Random',
  'Probar estilo aleatorio': 'Try a random style',
  'Ocultar galería de estilos': 'Hide style gallery',
  'Ocultar galería': 'Hide gallery',
  'Sección de galería': 'Gallery section',
  'Explorar': 'Explore',
  'Recetas': 'Recipes',
  'Buscar efecto o categoría…': 'Search effect or category…',
  'Buscar efecto': 'Search effect',
  'Limpiar búsqueda': 'Clear search',
  'Categorías': 'Categories',
  'Todo': 'All',
  '+ Guardar configuración actual': '+ Save current settings',
  'Mis recetas': 'My recipes',
  'Recetas curadas': 'Curated recipes',
  'Pulsa ★ en cualquier estilo para guardarlo aquí.': 'Click ★ on any style to save it here.',
  'Quitar de favoritos': 'Remove from favorites',
  'Añadir a favoritos': 'Add to favorites',
  'Doble clic para restablecer': 'Double-click to reset',
  'Procesando…': 'Processing…',
  'Cambios pendientes': 'Changes pending',
  'Actualizar animación': 'Update animation',
  'Cerrar notificación': 'Dismiss notification',

  // Engine & toast notices
  'Espera a que termine la exportación actual.': 'Wait for the current export to finish.',
  'Ya están en los valores base.': 'Already at default values.',
  'Cargando enlace…': 'Loading link…',
  'Imagen inválida.': 'Invalid image.',
  'No se pudo cargar la imagen.': 'Could not load image.',
  'Error procesando la imagen.': 'Error processing the image.',
  'No se pudo leer el archivo.': 'Could not read file.',
  'Error de red': 'Network error',
  'Imagen PNG exportada.': 'PNG image exported.',
  'No se pudo preparar la simulación.': 'Could not prepare the simulation.',
  'No se pudo exportar este formato.': 'Could not export this format.',
  'Cancelando…': 'Canceling…',
  'Preparando render…': 'Preparing render…',
  'Error en el Worker de codificación GIF.': 'Error in the GIF encoder Worker.',
  'Ingresa una URL de imagen válida.': 'Enter a valid image URL.',
  'No se pudo preparar la imagen para exportar.': 'Could not prepare image for export.',
  'No se pudo completar la carga de imagen.': 'Could not complete image load.',
  'Espera a que termine la operación actual antes de cambiar de imagen.':
    'Wait for the current operation to finish before changing the image.',
  'No se pudo leer la imagen del portapapeles.': 'Could not read image from clipboard.',
  'El enlace pegado no es válido o fue bloqueado por seguridad.':
    'The pasted link is invalid or blocked for security.',
  'El enlace bloquea CORS; descarga la foto o pégala con Cmd/Ctrl+V.':
    'Link blocked by CORS; download the image or paste it with Cmd/Ctrl+V.',
  'Acceso al portapapeles restringido. Presiona Cmd/Ctrl + V directo sobre la ventana.':
    'Clipboard access restricted. Press Cmd/Ctrl+V directly on the window.',
  'El enlace del portapapeles no es una imagen segura o válida.':
    'The clipboard link is not a safe or valid image.',
  'No se encontró ninguna imagen ni enlace válido en el portapapeles.':
    'No valid image or link found in clipboard.',
  'El navegador bloqueó el botón Pegar o no se pudo cargar el elemento. Prueba Cmd/Ctrl + V directo.':
    'Browser blocked the Paste button or could not load the item. Try Cmd/Ctrl+V directly.',

  // Shared presets (sharedPresets.ts)
  'Montaña': 'Mountain',
  'Máscara': 'Mask',
  'Prisma': 'Prism',

  // Dither method options (dither.ts)
  'Floyd–Steinberg (Error Diffusion)': 'Floyd–Steinberg (Error Diffusion)',
  'Atkinson (Puntada suave)': 'Atkinson (Soft dot)',
  'Stucki (Difusión amplia /42)': 'Stucki (Wide diffusion /42)',
  'Burkes (Rápido /32)': 'Burkes (Fast /32)',
  'Sierra Lite (Ligero /4)': 'Sierra Lite (Light /4)',
  'Ordered (Bayer 2×2)': 'Ordered (Bayer 2×2)',
  'Ordered (Bayer 4×4)': 'Ordered (Bayer 4×4)',
  'Ordered (Bayer 8×8)': 'Ordered (Bayer 8×8)',
  'Ruido blanco estocástico': 'Stochastic white noise',
  'Color más cercano (sin tramado)': 'Closest color (no dither)',
  'Gradiente tonal (rostros)': 'Tonal gradient (portraits)',

  // Shared control labels across declarative labs
  'Duración animación': 'Animation duration',
  'Contraste': 'Contrast',
  'Saturación': 'Saturation',
  'Brillo': 'Brightness',
  'Zoom de cámara': 'Camera zoom',
  'Algoritmo Dither': 'Dither algorithm',
  'Algoritmo Dither (11 métodos)': 'Dither algorithm (11 methods)',
  'Grano de tramado': 'Dither grain',

  // --- STRING ART ---
  'Hilorama Algorítmico': 'Algorithmic String Art',
  'Espacio de trabajo StringArt': 'StringArt workspace',
  'Un solo hilo continuo entre cientos de clavos recrea cualquier fotografía mediante optimización voraz. Arrastra una foto, pégala con Cmd/Ctrl+V o prueba un ejemplo.':
    'A single continuous thread between hundreds of nails recreates any photo via greedy optimization. Drag an image, paste with Cmd/Ctrl+V, or try a sample.',
  'Tejer hilorama': 'Weave string art',
  'Bastidor': 'Frame',
  'Rectangular (adaptado a la imagen)': 'Rectangular (match image)',
  'Circular clásico': 'Classic circular',
  'Cuadrado': 'Square',
  'Técnica': 'Technique',
  'Hilo negro / Papel': 'Black thread / Paper',
  'Hilo blanco / Oscuro': 'White thread / Dark',
  'Color adaptativo (Roy Hachnochi)': 'Adaptive color (Roy Hachnochi)',
  'Multicolor CMYK': 'Multicolor CMYK',
  'Optimizador': 'Optimizer',
  'Promedio balanceado (retratos)': 'Balanced average (portraits)',
  'Suma total (fjzll clamp 0–255)': 'Total sum (fjzll clamp 0–255)',
  'Clavos': 'Nails',
  'Cuerdas (hilos)': 'Threads',
  'Contraste facial': 'Face contrast',
  'Grosor / Opacidad': 'Weight / Opacity',

  // --- DICE MOSAIC ---
  'Cubo de Dados 3D': '3D Dice Cube',
  'Espacio de trabajo DiceMosaic 3D': 'DiceMosaic 3D workspace',
  'Un solo cubo gigante ensamblado con miles de dados reales 1–6 (o modo mosaico plano en mesa) usando 11 algoritmos de tramado, shader SDF sin sangrado y audio acrílico realista.':
    'A giant cube assembled from thousands of real 1–6 dice (or flat tabletop mosaic mode) using 11 dithering algorithms, bleed-free SDF shaders, and realistic acrylic audio.',
  'Armar dados 3D': 'Build 3D dice',
  'Estructura 3D': '3D layout',
  'Cubo gigante de dados 3D': 'Giant 3D dice cube',
  'Mosaico plano en mesa': 'Flat tabletop mosaic',
  'Material de dados': 'Dice material',
  'Bicolor Blanco + Negro (12 tonos)': 'Dual White + Black (12 tones)',
  'Obsidiana negro (pips blancos)': 'Obsidian black (white pips)',
  'Marfil clásico (pips negros)': 'Classic ivory (black pips)',
  'Casino rubí': 'Ruby casino',
  'Latón dorado': 'Brushed brass',
  'Dados por arista (cubo N³)': 'Dice per edge (N³ cube)',
  'Columnas de dados': 'Dice columns',
  'Patrón de armado': 'Build pattern',
  'Envolvente helicoidal': 'Helical wrap',
  'Espiral central': 'Center spiral',
  'Capa por capa (base → cima)': 'Layer by layer (base → top)',

  // --- RUBIK MOSAIC ---
  'Cubo Gigante 3D': 'Giant 3D Cube',
  'Espacio de trabajo RubikCube 3D': 'RubikCube 3D workspace',
  'Un solo cubo Rubik gigante N×N×N (hasta 256×256×256 con shader procedural) que inicia mezclado y se arma mediante giros reales de 90° por capas hasta revelar tu imagen.':
    'A single giant N×N×N Rubik cube (up to 256×256×256 with procedural shaders) that starts scrambled and solves via real 90° slice turns to reveal your image.',
  'Armar cubo 3D': 'Solve 3D cube',
  'Paleta de la cara frontal': 'Front face palette',
  'Color real de la foto': 'True photo color',
  'Adaptada (6 tonos k-means)': 'Adaptive (6 k-means tones)',
  'WCA sin Verde (ideal retratos)': 'WCA without Green (portraits)',
  'Clásica WCA (6 colores)': 'Classic WCA (6 colors)',
  'Alto contraste (incluye Negro)': 'High contrast (incl. Black)',
  'Speedcube pastel': 'Pastel speedcube',
  'Tamaño del cubo (N×N×N)': 'Cube size (N×N×N)',
  'Giros de mezcla': 'Scramble moves',

  // --- DOMINO MOSAIC ---
  'Cadena Realista 3D': 'Realistic 3D Chain',
  'Espacio de trabajo DominoMosaic 3D': 'DominoMosaic 3D workspace',
  'Cadena realista estilo Hevesh5: inicia con una fila curva de dominó, dispara un abanico piramidal y derriba miles de fichas brillantes sobre piso de madera para revelar tu foto.':
    'Hevesh5-style chain reaction: starts with a curved starter line, fires a pyramid split, and topples thousands of glossy dominoes on wood flooring to reveal your photo.',
  'Armar dominó 3D': 'Build 3D dominoes',
  'Escenario / piso': 'Stage / floor',
  'Madera estudio (estilo Hevesh5)': 'Studio wood (Hevesh5 style)',
  'Concreto galería': 'Gallery concrete',
  'Pizarra oscura': 'Dark slate',
  'Color de caras reveladas': 'Revealed face color',
  'Color completo (foto)': 'Full color (photo)',
  'Clásico dos tonos (blanco/negro)': 'Classic two-tone (black/white)',
  'Índigo neón': 'Neon indigo',
  'Fichas por fila (densidad)': 'Dominoes per row (density)',
  'Tipo de caída': 'Topple pattern',
  'Abanico piramidal (Hevesh5)': 'Pyramid fan (Hevesh5)',
  'Serpiente en S (zig-zag)': 'S-snake (zig-zag)',
  'Espiral hacia el centro': 'Inward spiral',
  'Doble choque lateral': 'Double side split',
  'Onda expansiva 360° (radial)': '360° radial wave',
  'Cascada diagonal (45°)': 'Diagonal cascade (45°)',

  // --- FLUID REVEAL ---
  'Pavel N-S': 'Pavel N-S',
  'Pavel N-S Fullscreen': 'Pavel N-S Fullscreen',
  'Espacio de trabajo FluidReveal': 'FluidReveal workspace',
  'Fluido Navier-Stokes a pantalla completa adaptado al formato del video (sin recuadro cerrado): arranca en puro caos turbulento estilo PavelDoGreat y condensa tu foto hasta el 100%.':
    'Fullscreen Navier-Stokes fluid fitted to the video frame (borderless): begins in PavelDoGreat-style turbulence and condenses your photo to 100%.',
  'Simular fluido': 'Simulate fluid',
  'Estilo de simulación': 'Simulation style',
  'Caos Pavel → Foto (pantalla completa)': 'Pavel chaos → Photo (fullscreen)',
  'Licuado caótico (foto = líquido)': 'Chaotic swirl (photo = liquid)',
  'Mármol Ebru (pantalla completa)': 'Ebru marbling (fullscreen)',
  'Paleta de tinta': 'Ink palette',
  'Espectro HSV (estilo Pavel)': 'HSV spectrum (Pavel style)',
  'Colores vibrantes de tu foto': 'Vivid colors from your photo',
  'Neón Cian / Magenta / Violeta': 'Neon Cyan / Magenta / Violet',
  'Caos / Turbulencia': 'Chaos / Turbulence',
  'Vorticidad Navier-Stokes': 'Navier-Stokes vorticity',
  'Shading líquido 3D': '3D liquid shading',
  'Bloom piramidal': 'Pyramid bloom',
  'Sunrays volumétricos': 'Volumetric sunrays',

  // --- PENCIL SKETCH 3D ---
  'Cuaderno 3D · Grafito': '3D Sketchbook · Graphite',
  'Espacio de trabajo PencilSketch 3D': 'PencilSketch 3D workspace',
  'Dibujo natural a lápiz sobre un cuaderno espiral, hoja gigante o diario abierto en 3D con lápiz real, sombras suaves, papel prensado y audio ASMR.':
    'Natural pencil drawing on a 3D spiral sketchbook, giant drafting sheet, or open journal with a live pencil, soft shadows, textured paper, and ASMR audio.',
  'Dibujar a lápiz 3D': 'Sketch in 3D',
  'Entorno 3D': '3D environment',
  'Cuaderno espiral 3D': '3D spiral sketchbook',
  'Hoja gigante / restirador 3D': 'Giant sheet / 3D drafting table',
  'Cuaderno abierto (doble página)': 'Open journal (two-page spread)',
  'Tabla de dibujo con pinza': 'Wood clipboard',
  'Hoja plana 2D (pantalla completa)': 'Flat 2D sheet (fullscreen)',
  'Superficie del escritorio': 'Desk surface',
  'Madera de roble': 'Oak wood',
  'Nogal oscuro': 'Dark walnut',
  'Pizarra mate': 'Matte slate',
  'Mármol blanco': 'White marble',
  'Cámara 3D': '3D camera',
  'Acercamiento + hero final': 'Close-up + final hero',
  'Cenital de estudio': 'Overhead studio',
  'Perspectiva 3/4': '3/4 perspective',
  'Órbita suave 3D': 'Smooth 3D orbit',
  'Zoom de cámara 3D': '3D camera zoom',
  'Papel y técnica': 'Paper & medium',
  'Grafito limpio sobre blanco': 'Clean graphite on white',
  'Grafito sobre papel crema': 'Graphite on cream paper',
  'Carboncillo y tiza (Kraft)': 'Charcoal & chalk (Kraft)',
  'Sanguina renacentista': 'Renaissance sanguine',
  'Tiza blanca sobre plano azul': 'White chalk on blueprint',
  'Tiza blanca sobre negro': 'White chalk on black',
  'Lápiz de color y grafito': 'Colored pencil & graphite',
  'Estilo de trazo': 'Stroke style',
  'Lápiz natural (estilo cuaderno)': 'Natural pencil (sketchbook)',
  'Achurado cruzado realista': 'Realistic crosshatching',
  'Flujo de contorno (grabado)': 'Contour flow (engraving)',
  'Boceto gestual (loops)': 'Gesture sketch (loops)',
  'Punteado fino (puntillismo)': 'Fine stippling',
  'Duración del dibujo': 'Drawing duration',
  'Detalle de contorno': 'Contour detail',
  'Densidad de sombreado': 'Shading density',
  'Contraste tonal': 'Tonal contrast',
  'Difuminado (tortillón)': 'Blending (stump)',
  'Grano del papel': 'Paper grain',
  'Mostrar lápiz 3D animado': 'Show animated 3D pencil',
  'Accesorios de escritorio (lápices / goma)': 'Desk props (pencils / eraser)',
  'Luces con goma / tiza blanca': 'Eraser / white chalk highlights',

  // --- MATRIX ASCII ---
  '105 Efectos': '105 Effects',
  'Espacio de trabajo MatrixASCII': 'MatrixASCII workspace',
  'Estudio completo inspirado en ASCII Magic con 105 efectos reales en 10 categorías: ASCII, Braille 2×4, LEGO, Voxel, Risograph, Warhol, Comic, Blueprint, Pixel Sort, Cristal acanalado, Voronoi y Post-FX CRT apilable.':
    'Complete studio inspired by ASCII Magic with 105 real effects across 10 categories: ASCII, Braille 2×4, LEGO, Voxel, Risograph, Warhol, Comic, Blueprint, Pixel Sort, Fluted Glass, Voronoi, and stackable CRT Post-FX.',
  'Compilar efecto': 'Compile effect',
  'Solo imagen (edición directa)': 'Image only (direct edit)',
  'Formato Reel (títulos y marca)': 'Reel format (titles & watermark)',
  'Efecto (105 estilos)': 'Effect (105 styles)',
  'Paleta retro (15)': 'Retro palette (15)',
  'Juego de caracteres (17)': 'Character set (17)',
  'Caracteres propios': 'Custom characters',
  'Ej: .:-=+*#%@': 'Ex: .:-=+*#%@',
  'Paleta / Fósforo': 'Palette / Phosphor',
  'Verde Matrix CRT': 'Matrix CRT Green',
  'Color Original': 'Original Color',
  'Ámbar Terminal': 'Terminal Amber',
  'Cian Eléctrico': 'Electric Cyan',
  'Synthwave (Magenta/Cian)': 'Synthwave (Magenta/Cyan)',
  'Monocromo Galería': 'Gallery Monochrome',
  'Animación de revelado': 'Reveal animation',
  'Lluvia Matrix que fija': 'Matrix rain lock-in',
  'Cascada vertical (T → B)': 'Vertical sweep (T → B)',
  'Ascenso vertical (B → T)': 'Vertical rise (B → T)',
  'Barrido horizontal (I → D)': 'Horizontal sweep (L → R)',
  'Barrido inverso (D → I)': 'Reverse sweep (R → L)',
  'Ola diagonal (↘)': 'Diagonal wave (↘)',
  'Diagonal inversa (↗)': 'Reverse diagonal (↗)',
  'Desencriptado aleatorio': 'Random decrypt',
  'Iris radial (centro → bordes)': 'Radial iris (center → edges)',
  'Onda entrante (bordes → centro)': 'Inward ripple (edges → center)',
  'Espiral desde el centro': 'Spiral from center',
  'Pulso / Shimmer continuo': 'Continuous pulse / Shimmer',
  'Resolución / Celdas': 'Resolution / Cells',
  'Intensidad efecto': 'Effect strength',
  'Post-FX: Scanlines': 'Post-FX: Scanlines',
  'Post-FX: RGB Split': 'Post-FX: RGB Split',
  'Post-FX: Bloom Glow': 'Post-FX: Bloom Glow',
  'Post-FX: Film Grain': 'Post-FX: Film Grain',
  'Post-FX: Glitch Tear': 'Post-FX: Glitch Tear',
  'Post-FX: Viñeta': 'Post-FX: Vignette',
  'Marco CRT curvo': 'Curved CRT frame',
  'Invertir luminancia': 'Invert luminance',
  'Texto': 'Text',
  'HTML': 'HTML',
  'Vector SVG': 'SVG Vector',

  // MatrixASCII charset presets
  'Según estilo': 'Match style',
  'Standard': 'Standard',
  'Classic ASCII': 'Classic ASCII',
  'Ink Dense': 'Ink Dense',
  'Minimal': 'Minimal',
  'Forensic': 'Forensic',
  'Blocks': 'Blocks',
  'Bars': 'Bars',
  'Quadrants': 'Quadrants',
  'Braille Ramp': 'Braille Ramp',
  'Numeric': 'Numeric',
  'Binary': 'Binary',
  'Hacker': 'Hacker',
  'Alpha': 'Alpha',
  'Dots': 'Dots',
  'Geometric': 'Geometric',
  'Math': 'Math',
  'Katakana': 'Katakana',

  // MatrixASCII retro palettes
  'Según tema / imagen': 'Match theme / image',
  'Mono 1-bit': 'Mono 1-bit',
  'Gris 2-bit (4)': 'Gray 2-bit (4)',
  'Gris 3-bit (8)': 'Gray 3-bit (8)',
  'Game Boy (4)': 'Game Boy (4)',
  'CGA 0 (4)': 'CGA 0 (4)',
  'CGA 1 (4)': 'CGA 1 (4)',
  'Pico-8 (8)': 'Pico-8 (8)',
  'Commodore 64 (8)': 'Commodore 64 (8)',
  'NES Pop (8)': 'NES Pop (8)',
  'RGB 3-bit (8)': 'RGB 3-bit (8)',
  'Cyberpunk (6)': 'Cyberpunk (6)',
  'Pastel (6)': 'Pastel (6)',
  'Risograph (4)': 'Risograph (4)',
  'Sepia (5)': 'Sepia (5)',
  'Matrix Phosphor (5)': 'Matrix Phosphor (5)',

  // MatrixASCII recipes
  'Matrix Terminal': 'Matrix Terminal',
  'Noir Braille': 'Noir Braille',
  'Vaporwave': 'Vaporwave',
  'Game Boy 4-bit': 'Game Boy 4-bit',
  'Blueprint CAD': 'Blueprint CAD',
  'Risograph Pop': 'Risograph Pop',
  'Katakana Pulse': 'Katakana Pulse',
  'Block CRT · Lluvia': 'Block CRT · Rain',
  'Unicode 2×4 · Mono': 'Unicode 2×4 · Mono',
  'Synthwave · RGB Split': 'Synthwave · RGB Split',
  'Dither · Paleta retro': 'Dither · Retro palette',
  'Cianotipo · Barrido': 'Cyanotype · Sweep',
  'Cómic Tinta': 'Ink Comic',
  'Color · Semitono': 'Color · Halftone',
  'Duotono · Grano papel': 'Duotone · Paper grain',
  'Glitch VHS': 'VHS Glitch',
  'Datamosh · Tears CRT': 'Datamosh · CRT Tears',
  'Ámbar 1984': 'Amber 1984',
  'ASCII Clásico · Terminal': 'Classic ASCII · Terminal',
  'Japonés · Shimmer': 'Japanese · Shimmer',

  // MatrixASCII categories (10)
  'ASCII & Texto': 'ASCII & Text',
  'Pixel & Bloques': 'Pixel & Blocks',
  'Impresión & Papel': 'Print & Paper',
  'Geométrico': 'Geometric',
  'Distorsión': 'Distortion',
  'Desenfoque & Enfoque': 'Blur & Focus',
  'Glitch & Señal': 'Glitch & Signal',
  'Luz & Color': 'Light & Color',
  'Cristal & Óptica': 'Glass & Optics',
  'Material & Textura': 'Material & Texture',

  // MatrixASCII effects (105)
  'Characters (ASCII clásico)': 'Characters (classic ASCII)',
  'ASCII Studio (geométrico)': 'ASCII Studio (geometric)',
  'Keycap ASCII (teclas)': 'Keycap ASCII (keycaps)',
  'Block (░▒▓█)': 'Block (░▒▓█)',
  'Dots (matriz de puntos)': 'Dots (dot matrix)',
  'Mixed (símbolos mixtos)': 'Mixed (mixed symbols)',
  'Braille (Unicode 2×4)': 'Braille (Unicode 2×4)',
  'Matrix Katakana': 'Matrix Katakana',
  'Binary (0 / 1)': 'Binary (0 / 1)',
  'Pixel Art': 'Pixel Art',
  'Mosaic (azulejos)': 'Mosaic (tiles)',
  'LEGO (studs 3D)': 'LEGO (3D studs)',
  'Voxel (isométrico)': 'Voxel (isometric)',
  'Hex Mosaic (hexágonos)': 'Hex Mosaic (hexagons)',
  'LED Matrix (diodos RGB)': 'LED Matrix (RGB diodes)',
  'Dither (Bayer/FS/Atkinson)': 'Dither (Bayer/FS/Atkinson)',
  'Stippling (punteado)': 'Stippling (dots)',
  'Risograph (duotono offset)': 'Risograph (offset duotone)',
  'Comic (tinta + semitono)': 'Comic (ink + halftone)',
  'Sketch (lápiz grafito)': 'Sketch (graphite pencil)',
  'Engraving (grabado ondas)': 'Engraving (wave lines)',
  'Warhol (pop-art 2×2)': 'Warhol (pop-art 2×2)',
  'Blueprint (cianotipo técnico)': 'Blueprint (technical cyanotype)',
  'Halftone (semitono clásico)': 'Halftone (classic dots)',
  'Woodblock (xilografía)': 'Woodblock (print cut)',
  'Posterize (bandas planas)': 'Posterize (flat bands)',
  'Mezzotint (grano raspado)': 'Mezzotint (scraped grain)',
  'Pointillize (puntillismo)': 'Pointillize (pointillism)',
  'Crosshatch (trama cruzada)': 'Crosshatch (crossed ink)',
  'CMYK Drops (roseta 4 tintas)': 'CMYK Drops (4-ink rosette)',
  'Cyanotype (azul de Prusia)': 'Cyanotype (Prussian blue)',
  'Honeycomb Screen (panal)': 'Honeycomb Screen (hex grid)',
  'Crumpled Print (papel arrugado)': 'Crumpled Print (creased paper)',
  'Cross (cruces)': 'Cross (crosses)',
  'Diamond (rombos)': 'Diamond (diamonds)',
  'Lines (ondas de amplitud)': 'Lines (amplitude waves)',
  'Diagonal (bandas)': 'Diagonal (stripes)',
  'Low Poly (triángulos)': 'Low Poly (triangles)',
  'Droste (túnel recursivo)': 'Droste (recursive tunnel)',
  'Truchet (laberinto de arcos)': 'Truchet (arc maze)',
  'Iso Extrude (barras 3D)': 'Iso Extrude (3D bars)',
  'Flow Field (líneas de flujo)': 'Flow Field (streamlines)',
  'Lattice (celosía)': 'Lattice (gridwork)',
  'Topography (curvas de nivel)': 'Topography (contour lines)',
  'Schematic (diagrama nodos)': 'Schematic (node diagram)',
  'Neon Grid (malla synthwave)': 'Neon Grid (synthwave mesh)',
  'Smudge (arrastre orgánico)': 'Smudge (organic drag)',
  'Pinch (pellizco central)': 'Pinch (center pinch)',
  'Spherize (ojo de pez)': 'Spherize (fisheye)',
  'Twirl (espiral)': 'Twirl (spiral)',
  'ZigZag (ondas concéntricas)': 'ZigZag (concentric waves)',
  'Ripple (ondulación agua)': 'Ripple (water ripples)',
  'Polar (coordenadas polares)': 'Polar (polar coordinates)',
  'Shear (cizalla sinusoidal)': 'Shear (sine shear)',
  'Motion Blur (movimiento)': 'Motion Blur (directional)',
  'Tilt-Shift (miniatura)': 'Tilt-Shift (miniature)',
  'Gaussian Blur (suave)': 'Gaussian Blur (smooth)',
  'Radial Blur (zoom ráfaga)': 'Radial Blur (zoom burst)',
  'CRT Screen (fósforo RGB)': 'CRT Screen (RGB phosphor)',
  'Pixel Sort (estelas brillo)': 'Pixel Sort (luma streaks)',
  'Forensics (bordes mapa calor)': 'Forensics (heat edges)',
  'Digital Distortion (bloques VHS)': 'Digital Distortion (VHS blocks)',
  'Datamosh (deriva horizontal)': 'Datamosh (horizontal drift)',
  'Lofi (posterización analógica)': 'Lofi (analog posterize)',
  'RGB Split (separación croma)': 'RGB Split (chroma shift)',
  'Scanline (desplazamiento señal)': 'Scanline (signal shift)',
  'Thermal (cámara infrarroja)': 'Thermal (IR camera)',
  'Beacon (radar barrido)': 'Beacon (radar sweep)',
  'Disco (faceta brillante)': 'Disco (sparkle facets)',
  'Anaglyph 3D (rojo / cian)': 'Anaglyph 3D (red / cyan)',
  'Gradient Map (mapa térmico)': 'Gradient Map (thermal map)',
  'Prism (dispersión espectral)': 'Prism (spectral split)',
  'Dreamdust (destellos bokeh)': 'Dreamdust (bokeh glints)',
  'Light Wind (barrido de luz)': 'Light Wind (light streak)',
  'Kaleidoscope (8 espejos)': 'Kaleidoscope (8 mirrors)',
  'Warpbloom (aura radial)': 'Warpbloom (radial aura)',
  'Duotone (editorial 2 tintas)': 'Duotone (2-ink editorial)',
  'Edge Glow (neón Sobel)': 'Edge Glow (Sobel neon)',
  'Aberration (lente cromática)': 'Aberration (chromatic lens)',
  'Frosted Glass (esmerilado)': 'Frosted Glass (frosted)',
  'Tinted Glass (vidrio ámbar/cian)': 'Tinted Glass (amber/cyan)',
  'Shatter (cristal roto)': 'Shatter (broken glass)',
  'Vitrine (vitrina biselada)': 'Vitrine (beveled pane)',
  'Glass Orb (esfera refractiva)': 'Glass Orb (refractive sphere)',
  'Fluted Glass (acanalado vertical)': 'Fluted Glass (vertical ribs)',
  'Cross Reeded (acanalado cruzado)': 'Cross Reeded (crossed ribs)',
  'Hammered (vidrio martillado)': 'Hammered (hammered glass)',
  'Diamond Glass (faceta rombo)': 'Diamond Glass (diamond facet)',
  'Hexagon Glass (panal óptico)': 'Hexagon Glass (optical hex)',
  'Ice Crackle (hielo craquelado)': 'Ice Crackle (crackled ice)',
  'Chevron Prism (galón prisma)': 'Chevron Prism (chevron rib)',
  'Seedy Bubbles (burbujas vidrio)': 'Seedy Bubbles (glass bubbles)',
  'Glass Pixel (lentes cuadrados)': 'Glass Pixel (square lenses)',
  'Jello (gelatina elástica)': 'Jello (elastic jelly)',
  'Waves (ondas fluidas)': 'Waves (fluid waves)',
  'Oil Paint (empaste oleoso)': 'Oil Paint (impasto)',
  'Watercolor (acuarela suave)': 'Watercolor (soft wash)',
  'Chrome (cromo metálico)': 'Chrome (metallic chrome)',
  'Thin-Film (película iridiscente)': 'Thin-Film (iridescent film)',
  'Marble (mármol veteado)': 'Marble (veined marble)',
  'Molten Metal (metal líquido)': 'Molten Metal (liquid metal)',
  'Crystallize (facetas Voronoi)': 'Crystallize (Voronoi facets)',
  'Emboss (bajorrelieve)': 'Emboss (bas-relief)',
  'Petrol Sheen (tornasol oscuro)': 'Petrol Sheen (dark sheen)',
  'Heat Tint (acero templado)': 'Heat Tint (tempered steel)',

  // JellyCut 3D
  'Gelatina 2ⁿ ASMR': '2ⁿ Jelly ASMR',
  'Espacio de trabajo JellyCut 3D': 'JellyCut 3D Workspace',
  'Bloque cuadrado de gelatina translúcida y elástica dividida ronda por ronda (2ⁿ) con cuchillo espejo, física wobble/jiggle que preserva volumen, burbujitas internas y audio húmedo ASMR.':
    'Square translucent, elastic gelatin block sliced round by round (2ⁿ) with a mirror blade, volume-preserving wobble/jiggle physics, micro air bubbles, and wet ASMR audio.',
  'Cortar gelatina 3D': 'Slice 3D jelly',
  'gelatina 3D': '3D jelly',
  'Escenario': 'Scene',
  'Plato cerámico (estudio)': 'Ceramic platter (studio)',
  'Menta pastel brillante': 'Glossy pastel mint',
  'Tabla de madera cálida': 'Warm wooden board',
  'Acrílico oscuro espejo': 'Dark mirror acrylic',
  'Cubos máximos (2ⁿ)': 'Max cubes (2ⁿ)',
  '64 (8×8 · súper gruesos)': '64 (8×8 · extra chunky)',
  '256 (16×16 · ideal)': '256 (16×16 · sweet spot)',
  '512 (32×16)': '512 (32×16)',
  '1,024 (32×32)': '1,024 (32×32)',
  '2,048 (64×32)': '2,048 (64×32)',
  '4,096 (64×64)': '4,096 (64×64)',
  '8,192 (128×64)': '8,192 (128×64)',
  '16,384 (128×128)': '16,384 (128×128)',
  'Altura de la gelatina': 'Jelly height',
  'Elasticidad (Wobble)': 'Elasticity (Wobble)',
  'Translucidez / Brillo': 'Translucency / Gloss',
  'Velocidad de corte': 'Cut speed',
  'Pausa por ronda': 'Round pause',
  'Difuminar foto final HD': 'Crossfade HD final photo',
  'Gelatina lista · 100%': 'Jelly complete · 100%',

  // LaserEtch 3D
  'Grabado Láser CNC': 'CNC Laser Engraving',
  'Espacio de trabajo LaserEtch 3D': 'LaserEtch 3D Workspace',
  'Grabadora láser CNC 3D de escritorio con cama de panal, rieles de aluminio anodizado, cabezal móvil con aletas de disipación, brasas incandescentes, chispas y humo determinista con audio ASMR.':
    'Desktop 3D CNC laser engraver with honeycomb bed, anodized aluminum rails, finned moving diode head, glowing cooling embers, deterministic sparks and smoke with ASMR audio.',
  'Grabar con láser 3D': 'Engrave with 3D laser',
  'GRABADO LÁSER': 'LASER ENGRAVING',
  'grabado láser': 'laser engraving',
  'Material': 'Material',
  'Roble natural': 'Natural oak',
  'Cuero silla': 'Saddle leather',
  'Aluminio anodizado': 'Anodized aluminum',
  'Modo de grabado': 'Engraving mode',
  'Barrido raster CNC': 'CNC raster scan',
  'Semitono PWM (puntos)': 'PWM halftone (dots)',
  'Contorno + relleno': 'Contour + fill',
  'Color del láser': 'Laser color',
  'Azul UV (405 nm)': 'UV blue (405 nm)',
  'Ámbar CO₂ (10600 nm)': 'CO₂ amber (10600 nm)',
  'Verde diodo (532 nm)': 'Diode green (532 nm)',
  'Resolución': 'Resolution',
  '64 (Grueso · rápido)': '64 (Coarse · fast)',
  '96 (Equilibrado)': '96 (Balanced)',
  '128 (Detallado · ideal)': '128 (Detailed · sweet spot)',
  '160 (Ultra fino)': '160 (Ultra fine)',
  'Contraste de quemado': 'Burn contrast',
  'Duración del grabado': 'Engraving duration',
  'Mostrar puente CNC': 'Show CNC gantry',
  'Mostrar chispas y humo': 'Show sparks & smoke',
  'Realce final al completar': 'Enhance contrast on complete',

  // MarbleDrop 3D
  'Canicas Galton 3D': '3D Galton Marbles',
  'Espacio de trabajo MarbleDrop 3D': 'MarbleDrop 3D Workspace',
  'Tablero inclinado tipo Galton / Pachinko en 3D que suelta miles de canicas brillantes por hileras de pernos metálicos hasta revelar tu imagen exacta con física determinista y clinks de cristal ASMR.':
    'Inclined 3D Galton / Pachinko board releasing thousands of glossy marbles through chrome peg rows until your exact image appears with deterministic physics and glass clink ASMR.',
  'Soltar canicas 3D': 'Drop 3D marbles',
  'mosaico de canicas': 'marble mosaic',
  'Mosaico completo · 100%': 'Mosaic complete · 100%',
  'Tablero / Escenario': 'Board / Scene',
  'Nogal y latón (estudio crema)': 'Walnut & brass (cream studio)',
  'Acrílico obsidiana y cromo': 'Obsidian acrylic & chrome',
  'Abedul claro minimalista': 'Minimalist light birch',
  'Menta pastel arcade': 'Pastel mint arcade',
  'Acabado de canicas': 'Marble finish',
  'Cristal brillante': 'Glossy glass',
  'Perla cerámica': 'Ceramic pearl',
  'Cromo metálico': 'Metallic chrome',
  'Resolución del mosaico': 'Mosaic resolution',
  '24×24 (576 canicas)': '24×24 (576 marbles)',
  '32×32 (1,024 canicas)': '32×32 (1,024 marbles)',
  '40×40 (1,600 canicas · ideal)': '40×40 (1,600 marbles · sweet spot)',
  '48×48 (2,304 canicas)': '48×48 (2,304 marbles)',
  '56×56 (3,136 canicas)': '56×56 (3,136 marbles)',
  '64×64 (4,096 canicas)': '64×64 (4,096 marbles)',
  'Patrón de caída': 'Drop pattern',
  'Lluvia en ondas': 'Wave rain',
  'Por tonos de color': 'Color-sorted cascade',
  'Barrido izquierda a derecha': 'Left-to-right sweep',
  'Movimiento de cámara': 'Camera motion',
  'Seguimiento a frontal': 'Follow to front reveal',
  'Frontal centrado': 'Centered straight-on',
  'Macro en ángulo 3D': '3D angled macro',
  'Duración de caída': 'Drop duration',
  'Mostrar pernos Galton': 'Show Galton pegs',

  // BrickMosaic 3D
  'Bricks · Perler · Diamond': 'Bricks · Perler · Diamond',
  'Espacio de trabajo BrickMosaic 3D': 'BrickMosaic 3D Workspace',
  'Mosaico táctil 3D en tres acabados físicos: ladrillos ABS con stud brillante, cuentas Perler huecas con ola de planchado térmico y gemas octogonales de Diamond Painting con destellos prismáticos.':
    'Tactile 3D mosaic in three physical finishes: glossy ABS stud bricks, hollow Perler beads with a live thermal iron-melt wave, and faceted octagonal Diamond Painting drills with prismatic sparkles.',
  'Construir mosaico 3D': 'Build 3D mosaic',
  'mosaico táctil': 'tactile mosaic',
  'Acabado táctil 3D': '3D tactile finish',
  'Ladrillos ABS (1×1 con stud)': 'ABS bricks (1×1 with stud)',
  'Cuentas Perler (fundibles + plancha)': 'Perler beads (fusible + iron)',
  'Diamond Painting (gemas 3D)': 'Diamond Painting (3D drills)',
  'Escenario de mesa': 'Tabletop scene',
  'Tapete de corte (cuadrícula verde azulado)': 'Cutting mat (teal grid)',
  'Estudio blanco minimalista': 'Minimalist white studio',
  'Mesa de roble cálido': 'Warm oak table',
  'Pizarra oscura premium': 'Premium dark slate',
  '24×24 (576 piezas)': '24×24 (576 pieces)',
  '32×32 (1,024 piezas)': '32×32 (1,024 pieces)',
  '40×40 (1,600 piezas)': '40×40 (1,600 pieces)',
  '48×48 (2,304 piezas)': '48×48 (2,304 pieces)',
  '56×56 (3,136 piezas)': '56×56 (3,136 pieces)',
  '64×64 (4,096 piezas)': '64×64 (4,096 pieces)',
  'Paleta de colores': 'Color palette',
  'Adaptativa (16 colores · k-means)': 'Adaptive (16 colors · k-means)',
  'Adaptativa (24 colores · k-means)': 'Adaptive (24 colors · k-means)',
  'Adaptativa (32 colores · k-means)': 'Adaptive (32 colors · k-means)',
  'Ladrillos clásicos (24 ABS)': 'Classic bricks (24 ABS)',
  'Algoritmo de tramado': 'Dithering algorithm',
  'Sin tramado (color más cercano)': 'No dither (nearest color)',
  'Floyd–Steinberg (difusión de error)': 'Floyd–Steinberg (error diffusion)',
  'Atkinson (puntada limpia)': 'Atkinson (clean stitch)',
  'Ordered Bayer 4×4': 'Ordered Bayer 4×4',
  'Orden de armado': 'Build order',
  'Por color (estilo viral)': 'Color by color (viral)',
  'Fila por fila (serpiente)': 'Row by row (serpentine)',
  'Ola diagonal': 'Diagonal wave',
  'Lluvia aleatoria': 'Random rain',

  // PinArt 3D
  'Relieve Metálico 3D': '3D Metallic Relief',
  'Espacio de trabajo PinArt 3D': 'PinArt 3D Workspace',
  'Escultura metálica icónica con hasta 9,216 pines cilíndricos brillantes (96×96), relieve con realce de bordes Sobel, reflejos PBR de estudio, 4 olas deterministas y audio ASMR metálico.':
    'Iconic metallic sculpture with up to 9,216 gleaming cylindrical pins (96×96), Sobel edge-enhanced relief, studio PBR reflections, 4 deterministic waves, and metallic ASMR audio.',
  'Esculpir relieve 3D': 'Sculpt 3D relief',
  'relieve de pines': 'pin relief',
  'Acabado de los pines': 'Pin finish',
  'Acero cepillado (cromo)': 'Brushed steel (chrome)',
  'Latón cálido (oro/bronce)': 'Warm brass (gold/bronze)',
  'Neón cyber (obsidiana + glow)': 'Cyber neon (obsidian + glow)',
  'Obsidiana mate (grafito)': 'Matte obsidian (graphite)',
  'Estudio oscuro': 'Dark studio',
  'Galería brillante': 'Bright gallery',
  'Escritorio de nogal': 'Walnut desk',
  'Azul pizarra editorial': 'Editorial slate blue',
  'Animación de ola': 'Wave animation',
  'Pulso radial (expansivo)': 'Radial pulse (expanding)',
  'Ola diagonal (barrido)': 'Diagonal sweep wave',
  'Elevación magnética': 'Magnetic rise',
  'Brote central (inverso)': 'Center bloom (inverse)',
  'Resolución de pines': 'Pin resolution',
  '36×36 (1,296 pines)': '36×36 (1,296 pins)',
  '48×48 (2,304 pines)': '48×48 (2,304 pins)',
  '64×64 (4,096 pines · ideal)': '64×64 (4,096 pins · sweet spot)',
  '80×80 (6,400 pines)': '80×80 (6,400 pins)',
  '96×96 (9,216 pines · máx)': '96×96 (9,216 pins · max)',
  'Profundidad del relieve': 'Relief depth',
  'Invertir relieve (oscuro al frente)': 'Invert relief (dark forward)',
  'Duración activa': 'Active duration',
  'Superponer foto final HD': 'Overlay HD final photo',

  // VoronoiGlass
  'Vitral Voronoi GPU': 'GPU Voronoi Stained Glass',
  'Espacio de trabajo VoronoiGlass': 'VoronoiGlass Workspace',
  'Vitral Voronoi acelerado por GPU con Jump Flood Algorithm (JFA): empieza con grandes paneles orbitando y se divide por contornos en hasta 2,048 piezas de vidrio retroiluminado.':
    'GPU-accelerated Jump Flood Algorithm (JFA) Voronoi stained glass: starts with large orbiting panes and splits along contours into up to 2,048 backlit glass shards.',
  'Generar vitral': 'Generate stained glass',
  'vitral Voronoi': 'Voronoi stained glass',
  'Acabado de vidrio': 'Glass finish',
  'Vitral catedral (plomo oscuro)': 'Cathedral stained glass (dark lead)',
  'Cristal facetado (borde plata)': 'Crystal shards (silver bevel)',
  'Mosaico romano (mármol / junta)': 'Roman mosaic (marble / grout)',
  'Celdas neón (vidrio ahumado)': 'Neon cells (smoked glass)',
  'Número de celdas Voronoi': 'Voronoi cell count',
  '256 (paneles grandes)': '256 (large panes)',
  '512 (vitral clásico)': '512 (classic stained glass)',
  '1,024 (equilibrado · ideal)': '1,024 (balanced · sweet spot)',
  '1,600 (alta precisión)': '1,600 (high precision)',
  '2,048 (detalle catedral)': '2,048 (cathedral detail)',
  'Grosor de plomo / borde': 'Lead / border width',
  'Relieve y bisel 3D': '3D bevel & relief',
  'Contraluz / brillo': 'Backlight / glow',
  'Revelar foto HD al final': 'Reveal HD photo at end',

  // ScratchBoard 3D
  'Buril & Lámina Negra': 'Stylus & Scratchboard',
  'Espacio de trabajo ScratchBoard 3D': 'ScratchBoard 3D Workspace',
  'Lámina negra mate de tinta china sobre escritorio 3D. Un buril de acero graba contornos y tramado cruzado revelando foil arcoíris, oro cepillado, prisma holográfico, plata o color real con virutas y audio ASMR metálico.':
    'Matte black India-ink scratchboard on a 3D desk. A steel stylus carves contours and cross-hatching to reveal rainbow foil, brushed gold, holographic prism, silver, or true photo color with ink curls and metallic scraping ASMR.',
  'Grabar lámina 3D': 'Carve 3D scratchboard',
  'lámina scratchboard': 'scratchboard',
  'Lámina completa · 100%': 'Scratchboard complete · 100%',
  'Lámina / Foil inferior': 'Underneath foil layer',
  'Arcoíris holográfico': 'Holographic rainbow',
  'Pan de oro cepillado': 'Brushed gold leaf',
  'Prisma iridiscente': 'Iridescent prism',
  'Plata clásica (ilustración)': 'Classic silver (illustration)',
  'Color fotográfico real': 'True photo color',
  'Escritorio': 'Desk surface',
  'Mesa de nogal oscuro': 'Dark walnut table',
  'Escritorio de roble claro': 'Light oak desk',
  'Pizarra arquitectónica': 'Architectural slate',
  'Mármol Carrara blanco': 'White Carrara marble',
  'Modo de cámara': 'Camera mode',
  'Macro artista (sigue el buril)': 'Artist macro (follows stylus)',
  'Cenital de escritorio': 'Overhead desk',
  'Ángulo hero 3/4': 'Hero 3/4 angle',
  'Nivel de detalle (contornos)': 'Detail level (contours)',
  'Densidad de tramado': 'Hatch density',
  'Contraste de luz': 'Light contrast',
  'Duración de grabado': 'Carving duration',
  'Mostrar buril de acero': 'Show steel stylus',
  'Virutas y polvo de tinta': 'Ink curls & dust',
};

export function trLabText(text: string, locale: ResolvedLocale): string {
  if (locale !== 'en' || !text) return text;
  const direct = LAB_EN_MAP[text];
  if (direct !== undefined) return direct;
  return text;
}

const FLUID_MODE_EN: Readonly<Record<string, string>> = {
  'Ebru full': 'Ebru full',
  'Licuado caótico': 'Chaotic swirl',
  'Caos Pavel': 'Pavel chaos',
};

/**
 * Translates dynamic telemetry, summary metadata, export progress, and toast strings
 * produced at runtime by `labEngine`, the 7 declarative renderers, and media encoders.
 */
export function trLabDynamic(text: string, locale: ResolvedLocale): string {
  if (locale !== 'en' || !text) return text;
  const exact = LAB_EN_MAP[text];
  if (exact !== undefined) return exact;

  // Dynamic badge / count strings
  let m = text.match(/^(\d+)\s+Efectos$/);
  if (m) return `${m[1]} Effects`;
  m = text.match(/^Efecto \((\d+) estilos\)$/);
  if (m) return `Effect (${m[1]} styles)`;
  m = text.match(/^(\d+)\s+capas$/);
  if (m) return `${m[1]} layers`;
  m = text.match(/^(\d+)\s+efectos$/);
  if (m) return `${m[1]} effects`;

  // Summary meta templates
  m = text.match(/^([^·]+) · (\d+×\d+)$/);
  if (m) {
    const cat = trLabText(m[1].trim(), 'en');
    return `${cat} · ${m[2]}`;
  }
  m = text.match(/^(\d+)\s+clavos · (\d+)\s+cuerdas$/);
  if (m) return `${m[1]} nails · ${m[2]} threads`;
  m = text.match(/^Cubo (\d+×\d+×\d+) · (\d+) giros$/);
  if (m) return `Cube ${m[1]} · ${m[2]} moves`;
  m = text.match(/^([^()]+)\(([\d,]+) fichas reales\)$/);
  if (m) return `${m[1]}(${m[2]} real dominoes)`;
  m = text.match(/^Cubo (\d+³) \(([\d,]+) dados\)$/);
  if (m) return `Cube ${m[1]} (${m[2]} dice)`;
  m = text.match(/^(\d+×\d+) \(([\d,]+) dados\)$/);
  if (m) return `${m[1]} (${m[2]} dice)`;
  m = text.match(/^(Lápiz natural|Achurado|Flujo|Gestual|Punteado) · ([\d,]+) trazos$/);
  if (m) return `${COMMON_EN_MAP[m[1]] ?? m[1]} · ${m[2]} strokes`;
  m = text.match(/^(Ebru full|Licuado caótico|Caos Pavel) · (\d+s)$/);
  if (m) return `${FLUID_MODE_EN[m[1]] ?? m[1]} · ${m[2]}`;

  // Phase label templates
  m = text.match(/^Renderizando (.+) (\d+%)$/);
  if (m) return `Rendering ${m[1]} ${m[2]}`;
  m = text.match(/^Hilorama listo · (\d+) cuerdas$/);
  if (m) return `String art ready · ${m[1]} threads`;
  m = text.match(/^Tejiendo (\d+%)$/);
  if (m) return `Weaving ${m[1]}`;
  m = text.match(/^Cubo (\d+×\d+×\d+) resuelto$/);
  if (m) return `Cube ${m[1]} solved`;
  m = text.match(/^Armando cubo (\d+%)$/);
  if (m) return `Building cube ${m[1]}`;
  m = text.match(/^([\d,]+) fichas caídas · 100%$/);
  if (m) return `${m[1]} dominoes fallen · 100%`;
  if (text === 'Doble cadena inicial') return 'Double starter chain';
  m = text.match(/^Cadena inicial · 1 → (\d+)$/);
  if (m) return `Starter chain · 1 → ${m[1]}`;
  if (text === 'Serpiente en S') return 'S-snake wave';
  if (text === 'Espiral central') return 'Center spiral';
  if (text === 'Doble choque') return 'Double split';
  if (text === 'Onda expansiva') return 'Radial wave';
  if (text === 'Cascada diagonal') return 'Diagonal cascade';
  if (text === 'División piramidal') return 'Pyramid split';
  m = text.match(/^Cascada (\d+%)$/);
  if (m) return `Cascade ${m[1]}`;
  m = text.match(/^Cubo completo · ([\d,]+) dados$/);
  if (m) return `Cube complete · ${m[1]} dice`;
  m = text.match(/^([\d,]+) dados · 100%$/);
  if (m) return `${m[1]} dice · 100%`;
  m = text.match(/^Alineando dados (\d+%)$/);
  if (m) return `Aligning dice ${m[1]}`;
  m = text.match(/^Dibujo completado · ([\d,]+) trazos$/);
  if (m) return `Sketch complete · ${m[1]} strokes`;
  m = text.match(/^Trazo guía HB · (\d+%)$/);
  if (m) return `HB guide lines · ${m[1]}`;
  m = text.match(/^Sombreado 2B · (\d+%)$/);
  if (m) return `2B shading · ${m[1]}`;
  m = text.match(/^Capas 4B\/6B · (\d+%)$/);
  if (m) return `4B/6B layers · ${m[1]}`;
  m = text.match(/^Difuminado y luces · (\d+%)$/);
  if (m) return `Blend & highlights · ${m[1]}`;
  if (text === 'Condensado · 100%') return 'Condensed · 100%';
  m = text.match(/^Gelatina ([\d,]+) px · h ([\d.]+)$/);
  if (m) return `Jelly ${m[1]} px · h ${m[2]}`;
  m = text.match(/^Cortando gelatina · (\d+%) \(meta (\d+)\)$/);
  if (m) return `Slicing jelly · ${m[1]} (target ${m[2]})`;
  // LaserEtch 3D
  m = text.match(/^(Roble|Nogal|Cuero|Aluminio) · (Barrido raster CNC|Semitono PWM|Contorno \+ relleno) · (\d+ px)$/);
  if (m) {
    const matMap: Record<string, string> = { Roble: 'Oak', Nogal: 'Walnut', Cuero: 'Leather', Aluminio: 'Aluminum' };
    const modeMap: Record<string, string> = { 'Barrido raster CNC': 'CNC raster', 'Semitono PWM': 'PWM halftone', 'Contorno + relleno': 'Contour + fill' };
    return `${matMap[m[1]] ?? m[1]} · ${modeMap[m[2]] ?? m[2]} · ${m[3]}`;
  }
  m = text.match(/^Grabado láser completado · (\d+×\d+)$/);
  if (m) return `Laser engraving complete · ${m[1]}`;
  m = text.match(/^Trazando contornos · (\d+%)$/);
  if (m) return `Tracing contours · ${m[1]}`;
  m = text.match(/^Relleno raster · (\d+%)$/);
  if (m) return `Raster fill · ${m[1]}`;
  m = text.match(/^Grabado semitono PWM · (\d+%)$/);
  if (m) return `PWM halftone engraving · ${m[1]}`;
  m = text.match(/^Barrido láser CNC · (\d+%)$/);
  if (m) return `CNC laser scan · ${m[1]}`;
  // MarbleDrop 3D
  m = text.match(/^([\d,]+) canicas \((\d+×\d+)\) · (\d+s)$/);
  if (m) return `${m[1]} marbles (${m[2]}) · ${m[3]}`;
  m = text.match(/^Soltando canicas · (\d+%) \((\d+×\d+)\)$/);
  if (m) return `Dropping marbles · ${m[1]} (${m[2]})`;
  // BrickMosaic 3D
  m = text.match(/^(\d+×\d+) · ([\d,]+) (ladrillos|cuentas Perler|gemas)$/);
  if (m) {
    const uMap: Record<string, string> = { ladrillos: 'bricks', 'cuentas Perler': 'Perler beads', gemas: 'gems' };
    return `${m[1]} · ${m[2]} ${uMap[m[3]] ?? m[3]}`;
  }
  m = text.match(/^([\d,]+) (cuentas fundidas|piezas colocadas|gemas colocadas) · 100%$/);
  if (m) {
    const sMap: Record<string, string> = { 'cuentas fundidas': 'beads fused', 'piezas colocadas': 'pieces placed', 'gemas colocadas': 'gems placed' };
    return `${m[1]} ${sMap[m[2]] ?? m[2]} · 100%`;
  }
  m = text.match(/^Planchado térmico (\d+%)$/);
  if (m) return `Thermal ironing ${m[1]}`;
  m = text.match(/^Colocando (piezas|cuentas|gemas) · (\d+%)$/);
  if (m) {
    const pMap: Record<string, string> = { piezas: 'pieces', cuentas: 'beads', gemas: 'gems' };
    return `Placing ${pMap[m[1]] ?? m[1]} · ${m[2]}`;
  }
  // PinArt 3D
  m = text.match(/^(\d+×\d+) · ([\d,]+) pines · ([\d.]+×)$/);
  if (m) return `${m[1]} · ${m[2]} pins · ${m[3]}`;
  m = text.match(/^Relieve listo · (\d+×\d+) \(100%\)$/);
  if (m) return `Relief ready · ${m[1]} (100%)`;
  m = text.match(/^Formando (pulso radial|ola diagonal|elevación magnética|brote central) · (\d+%)$/);
  if (m) {
    const wMap: Record<string, string> = { 'pulso radial': 'radial pulse', 'ola diagonal': 'sweep wave', 'elevación magnética': 'magnetic rise', 'brote central': 'center bloom' };
    return `Forming ${wMap[m[1]] ?? m[1]} · ${m[2]}`;
  }
  // VoronoiGlass
  m = text.match(/^(Cristal facetado|Mosaico romano|Celdas neón|Vitral catedral) · ([\d,]+) celdas$/);
  if (m) {
    const gMap: Record<string, string> = { 'Cristal facetado': 'Crystal shards', 'Mosaico romano': 'Roman mosaic', 'Celdas neón': 'Neon cells', 'Vitral catedral': 'Cathedral glass' };
    return `${gMap[m[1]] ?? m[1]} · ${m[2]} cells`;
  }
  m = text.match(/^Vitral completo · ([\d,]+)$/);
  if (m) return `Stained glass complete · ${m[1]}`;
  m = text.match(/^Fundiendo cristal · (\d+)$/);
  if (m) return `Melting glass · ${m[1]}`;
  m = text.match(/^Dividiendo celdas · (\d+)\/(\d+)$/);
  if (m) return `Splitting cells · ${m[1]}/${m[2]}`;
  m = text.match(/^Pulido final · (\d+%)$/);
  if (m) return `Final polish · ${m[1]}`;
  // ScratchBoard 3D
  m = text.match(/^(Arcoíris|Oro cepillado|Holográfico|Plata clásica|Color real|Foil) · ([\d,]+) trazos$/);
  if (m) {
    const fMap: Record<string, string> = { 'Arcoíris': 'Rainbow', 'Oro cepillado': 'Brushed gold', 'Holográfico': 'Holographic', 'Plata clásica': 'Classic silver', 'Color real': 'True color', Foil: 'Foil' };
    return `${fMap[m[1]] ?? m[1]} · ${m[2]} strokes`;
  }
  m = text.match(/^Grabando contornos · (\d+%) \(([\d.]+×)\)$/);
  if (m) return `Carving contours · ${m[1]} (${m[2]})`;
  m = text.match(/^Trama y sombreado · (\d+%)$/);
  if (m) return `Hatching & shading · ${m[1]}`;
  m = text.match(/^Turbulencia (\d+%)$/);
  if (m) return `Turbulence ${m[1]}`;
  m = text.match(/^Revelando (\d+%)$/);
  if (m) return `Revealing ${m[1]}`;

  // Workspace toasts & recipe strings
  m = text.match(/^Estilo aleatorio: (.+)$/);
  if (m) return `Random style: ${trLabText(m[1], 'en')}`;
  m = text.match(/^Receta "(.+)" aplicada\.$/);
  if (m) return `Recipe "${trLabDynamic(m[1], 'en')}" applied.`;
  m = text.match(/^"(.+)" guardada en Recetas\.$/);
  if (m) return `"${trLabDynamic(m[1], 'en')}" saved to Recipes.`;
  m = text.match(/^Receta #(\d+)$/);
  if (m) return `Recipe #${m[1]}`;
  m = text.match(/^(.+) · guardada$/);
  if (m) return `${m[1]} · saved`;
  m = text.match(/^ejemplo "(.+)"$/);
  if (m) return `sample "${trLabText(m[1], 'en')}"`;
  m = text.match(/^Deshacer \((\d+)\)$/);
  if (m) return `Undo (${m[1]})`;
  m = text.match(/^Sin resultados para "(.+)"$/);
  if (m) return `No results for "${m[1]}"`;
  m = text.match(/^Quitar (.+) de favoritos$/);
  if (m) return `Remove ${m[1]} from favorites`;
  m = text.match(/^Guardar (.+) en favoritos$/);
  if (m) return `Add ${m[1]} to favorites`;
  m = text.match(/^Eliminar (.+)$/);
  if (m) return `Delete ${m[1]}`;
  m = text.match(/^Estilos \(([\d,]+)\)$/);
  if (m) return `Styles (${m[1]})`;
  m = text.match(/^Estilos de (.+)$/);
  if (m) return `${m[1]} styles`;
  m = text.match(/^Suelta tu imagen en (.+)$/);
  if (m) return `Drop your image into ${m[1]}`;
  m = text.match(/^Restablecer zoom \((\d+%)\)$/);
  if (m) return `Reset zoom (${m[1]})`;

  // Export progress & completion notices
  m = text.match(/^GIF animado exportado \((.+)\)\.$/);
  if (m) return `Animated GIF exported (${m[1]}).`;
  m = text.match(/^Capturando cuadro (\d+\/\d+)…$/);
  if (m) return `Capturing frame ${m[1]}…`;
  m = text.match(/^Comprimiendo GIF (\d+%)…$/);
  if (m) return `Compressing GIF ${m[1]}…`;
  m = text.match(/^Archivo (.+) descargado\.$/);
  if (m) return `Downloaded ${m[1]}.`;
  m = text.match(/^Video ([A-Z0-9]+) exportado\.$/);
  if (m) return `${m[1]} video exported.`;
  m = text.match(/^Renderizando frame (\d+\/\d+)\.\.\.$/);
  if (m) return `Rendering frame ${m[1]}...`;
  m = text.match(/^Empaquetando ([A-Z0-9]+)\.\.\.$/);
  if (m) return `Muxing ${m[1]}...`;
  m = text.match(/^¡Video ([A-Z0-9]+) listo!$/);
  if (m) return `${m[1]} video ready!`;
  m = text.match(/^Grabando ([A-Z0-9]+) (\d+\/\d+)\.\.\.$/);
  if (m) return `Recording ${m[1]} ${m[2]}...`;
  m = text.match(/^Error grabando el stream ([A-Z0-9]+)\.$/);
  if (m) return `Error recording ${m[1]} stream.`;
  m = text.match(/^Exportar ([A-Z0-9]+)$/);
  if (m) return `Export ${m[1]}`;

  return text;
}
