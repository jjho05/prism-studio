export type StudyId =
  | 'fourier'
  | 'pixelcut'
  | 'paintstroke'
  | 'soundfunc'
  | 'mural'
  | 'stringart'
  | 'dicemosaic'
  | 'rubikmosaic'
  | 'dominomosaic'
  | 'ascii'
  | 'fluid'
  | 'pencilsketch'
  | 'jellycut'
  | 'laseretch'
  | 'marbledrop'
  | 'brickmosaic'
  | 'pinart'
  | 'voronoiglass'
  | 'scratchboard';

export type RouteView = 'hub' | StudyId;
export type StudyInputKind = 'image' | 'audio';
export type StudyCategory = 'math' | 'mosaic' | 'art';

export interface SharedSourcePayload {
  canvas: HTMLCanvasElement;
  name: string;
}

export interface StudyCatalogMeta {
  id: StudyId;
  category: StudyCategory;
  name: string;
  shortName: string;
  badge: string;
  accent: string;
  inputKind: StudyInputKind;
  tagline: string;
  description: string;
  highlights: ReadonlyArray<string>;
  idealFor: string;
}

export interface StudyCategoryMeta {
  id: StudyCategory;
  label: string;
  shortLabel: string;
}

/** Central brand identity — rename here to rebrand the entire suite at once. */
export const STUDIO_BRAND = {
  name: 'Prism Studio',
  subtitle: 'Suite de Revelación Visual & Matemática',
  defaultWatermark: '@prism.studio',
};

export const STUDY_CATEGORIES: ReadonlyArray<StudyCategoryMeta> = [
  { id: 'mosaic', label: 'Mosaicos 3D', shortLabel: 'Mosaicos' },
  { id: 'art', label: 'Arte & Simulación', shortLabel: 'Arte & Sim' },
  { id: 'math', label: 'Matemática & Código', shortLabel: 'Math & Code' },
];

export const STUDY_CATALOG: ReadonlyArray<StudyCatalogMeta> = [
  {
    id: 'fourier',
    category: 'math',
    name: 'Fourier Studio',
    shortName: 'Fourier Studio',
    badge: 'FFT & Epiciclos',
    accent: '#4db2ff',
    inputKind: 'image',
    tagline: 'Contornos vectoriales, epiciclos rotatorios y ondas 1D',
    description:
      'Descompone cualquier imagen o símbolo en decenas o miles de círculos giratorios mediante la Transformada Rápida de Fourier y gráfica armónica.',
    highlights: [
      'Epiciclos progresivos, Foto HD y Siluetas',
      'Modo Simulación π + Ondas de señal 1D',
      'Fórmula en vivo + título y marca de agua',
    ],
    idealFor: 'Logos, retratos lineales, divulgación científica y demos visuales',
  },
  {
    id: 'pixelcut',
    category: 'mosaic',
    name: 'PixelCut 3D',
    shortName: 'PixelCut 3D',
    badge: '2ⁿ Cortes ASMR',
    accent: '#ff3b47',
    inputKind: 'image',
    tagline: 'Bloques 3D divididos exponencialmente con cuchillo real',
    description:
      'Toma tu imagen sobre un bloque 3D y la subdivide ronda por ronda (1, 2, 4, 8… hasta 16,384 píxeles) con cortes animados y audio táctil ASMR.',
    highlights: [
      'Hasta 128×128 (16,384 bloques) con cuchillo 3D',
      'Jabón Glossy, Arcilla Mate, Mármol o Pastel',
      'Encuadre completo, quita-fondo e idioma visual TikTok',
    ],
    idealFor: 'Videos cortos de "adivina la imagen", retos virales y reveals por rondas',
  },
  {
    id: 'paintstroke',
    category: 'art',
    name: 'PaintStroke 3D',
    shortName: 'PaintStroke 3D',
    badge: 'Óleo & Pincel 3D',
    accent: '#f97316',
    inputKind: 'image',
    tagline: 'Pintura continua 0 → 100% sobre caballete en 3D',
    description:
      'Un pincel 3D construye tu obra capa por capa: desde un boceto aguado misterioso hasta micro-pinceladas fieles de óleo, acuarela, acrílico o carboncillo.',
    highlights: [
      'Pintado guiado por error residual sin cortes en bordes',
      'Flujo continuo 0 → 100% sin pausas hasta el remate',
      'Estilos Óleo Impasto, Acuarela, Acrílico y Carboncillo',
    ],
    idealFor: 'Retratos artísticos, memes pintados, timelapses de taller y pósters',
  },
  {
    id: 'soundfunc',
    category: 'math',
    name: 'SoundFunc',
    shortName: 'SoundFunc',
    badge: 'Audio & Fórmulas',
    accent: '#10b981',
    inputKind: 'audio',
    tagline: 'Funciones matemáticas por tramos que suenan en tiempo real',
    description:
      'Transforma música de YouTube, audios MP3/WAV, archivos MIDI o capturas de pestaña en ecuaciones piecewise estilo Desmos con curvas sincronizadas y resaltado dinámico.',
    highlights: [
      'Extractor dual Melodía + Bajo con detector de BPM',
      'Fórmulas iluminadas al ritmo exacto de cada nota',
      'Piano Roll editable, síntesis musical y mezcla con original',
    ],
    idealFor: 'Videos "math functions you can hear", música algorítmica y divulgación',
  },
  {
    id: 'mural',
    category: 'art',
    name: 'MacroMural 3D',
    shortName: 'MacroMural',
    badge: 'Sierra Anamórfica',
    accent: '#a855f7',
    inputKind: 'image',
    tagline: 'Macromural anamórfico proyectado sobre un cerro de casas 3D',
    description:
      'Replica el efecto viral de los macromurales en cerros de CDMX: miles de casas con azoteas, ladrillo, paneles solares y tinacos revelan tu imagen.',
    highlights: [
      'Hasta ~16,000 casas 3D con azoteas, lámina y tabique',
      'Borde orgánico casa por casa + cielo con nubes en movimiento',
      'Modos Órbita + Pintado (~25s), Ángulo secreto y Ola en vivo',
    ],
    idealFor: 'Retratos virales, cultura pop, tributos urbanos y reels anamórficos',
  },
  {
    id: 'stringart',
    category: 'art',
    name: 'StringArt',
    shortName: 'StringArt',
    badge: 'Hilorama Algorítmico',
    accent: '#eab308',
    inputKind: 'image',
    tagline: 'Un solo hilo continuo entre clavos recrea cualquier retrato o paisaje',
    description:
      'Algoritmo voraz estilo Petros Vrellis, Roy Hachnochi (color adaptativo por histograma + máscara con dithering) y fjzll (optimizador de suma clamped 0–255) con bastidor adaptado a la foto.',
    highlights: [
      'Bastidor rectangular adaptado, circular o cuadrado',
      'Negro/Blanco, Color adaptativo (Roy) y CMYK',
      'Optimizador Promedio o Suma total (fjzll)',
    ],
    idealFor: 'Retratos con alta retención en Reels y TikTok',
  },
  {
    id: 'dicemosaic',
    category: 'mosaic',
    name: 'DiceMosaic 3D',
    shortName: 'DiceMosaic',
    badge: 'Cubo de Dados 3D',
    accent: '#14b8a6',
    inputKind: 'image',
    tagline: 'Un solo cubo gigante ensamblado con miles de dados reales 1–6 en 3D',
    description:
      'Construye un único cubo gigante N×N×N (hasta 52³ en sus 6 caras) o un mosaico plano en mesa con hasta 18,000 dados 3D, shader SDF sin sangrado, 11 algoritmos de tramado y audio acrílico realista.',
    highlights: [
      'Cubo gigante de dados 3D (6 caras) + modo mosaico plano',
      'Bicolor Blanco + Negro (12 tonos) y materiales con clearcoat PMREM',
      '11 algoritmos de tramado calibrados y duración 10–90 s',
    ],
    idealFor: 'Retos de "¿adivinas la foto?" y mosaicos táctiles 3D',
  },
  {
    id: 'rubikmosaic',
    category: 'mosaic',
    name: 'RubikCube 3D',
    shortName: 'RubikCube',
    badge: 'Cubo Gigante 3D',
    accent: '#ec4899',
    inputKind: 'image',
    tagline: 'Un solo cubo Rubik gigante N×N×N que se mezcla y se arma solo en 3D',
    description:
      'Un único cubo Rubik gigante (10×10 hasta 256×256 con shader procedural DataTexture) que inicia mezclado y se resuelve mediante giros reales de 90° por capas hasta revelar tu imagen.',
    highlights: [
      'Un solo cubo gigante N×N×N (hasta 256×256×256, 3 bloques rígidos)',
      'Color real de la foto, k-means++ adaptativo o paletas WCA',
      'Reversión exacta de hasta 500 giros (45 s por defecto, 12–120 s)',
    ],
    idealFor: 'Cultura pop, retratos icónicos y reveals coloridos',
  },
  {
    id: 'dominomosaic',
    category: 'mosaic',
    name: 'DominoMosaic 3D',
    shortName: 'DominoMosaic',
    badge: 'Cadena Realista 3D',
    accent: '#6366f1',
    inputKind: 'image',
    tagline: 'Cadena curva → división piramidal → miles de fichas brillantes',
    description:
      'Simulación realista estilo Hevesh5: inicia con una fila curva de dominó con contacto físico rígido, dispara un abanico piramidal de 12 niveles y derriba 11,000–23,000 fichas brillantes (45 s por defecto) con audio ABS en 3 capas.',
    highlights: [
      'Cadena inicial curva con clamp rígido + abanico piramidal de 12 niveles',
      'Hasta ~23,000 fichas nítidas con proporciones y clearcoat reales',
      '45 s activos por defecto (14–90 s) + madera, concreto o pizarra',
    ],
    idealFor: 'Timelapses hipnóticos, logos y paisajes contrastados',
  },
  {
    id: 'ascii',
    category: 'math',
    name: 'MatrixASCII',
    shortName: 'MatrixASCII',
    badge: '105 Efectos · CRT',
    accent: '#22c55e',
    inputKind: 'image',
    tagline: 'Estudio masivo ASCII Magic con 105 efectos reales y Post-FX CRT',
    description:
      'Estudio completo en 10 categorías: ASCII, Braille 2×4, LEGO, Voxel, Risograph, Warhol, Comic, Blueprint, Pixel Sort, Cristal acanalado, Voronoi y Post-FX apilable.',
    highlights: [
      '105 efectos reales en 10 categorías (cero demos falsas)',
      'Braille Unicode 2×4, LEGO studs, CMYK Drops y Low Poly',
      'Post-FX apilable: CRT curvo, RGB Split, Bloom, Grain y Glitch',
    ],
    idealFor: 'Aesthetic hacker, cultura pop, logos y ciencia ficción',
  },
  {
    id: 'fluid',
    category: 'art',
    name: 'FluidReveal',
    shortName: 'FluidReveal',
    badge: 'Pavel N-S Fullscreen',
    accent: '#06b6d4',
    inputKind: 'image',
    tagline: 'Fluido PavelDoGreat a pantalla completa que nace del caos y revela tu foto',
    description:
      'Simulación Navier-Stokes a pantalla completa adaptada al formato del video (sin recuadro cerrado): arranca en puro caos turbulento estilo Pavel y condensa la imagen en 28 s por defecto.',
    highlights: [
      'Caos Pavel fullscreen (shading, bloom, sunrays)',
      'Sin bordes: se adapta al 9:16, 1:1 o 16:9',
      'Duración ajustable (12–60 s, 28 s por defecto)',
    ],
    idealFor: 'Reveals cinematográficos, portadas musicales y loops virales',
  },
  {
    id: 'pencilsketch',
    category: 'art',
    name: 'PencilSketch 3D',
    shortName: 'PencilSketch',
    badge: 'Cuaderno 3D · Grafito',
    accent: '#94a3b8',
    inputKind: 'image',
    tagline: 'Dibujo natural a lápiz sobre cuaderno espiral, hoja gigante o diario en 3D',
    description:
      'Trazo manual variable HB–6B sobre papel limpio (sin look de filtro): se dibuja en vivo dentro de un cuaderno espiral, hoja gigante con pinzas o diario abierto en 3D con lápiz físico, accesorios y audio ASMR.',
    highlights: [
      'Entornos 3D: cuaderno espiral, hoja gigante y diario',
      'Estilo lápiz natural + achurado, flujo, gestual y punteado',
      'Cámara 3D macro + lápiz físico con sombras reales',
    ],
    idealFor: 'Retratos en timelapse, ilustraciones estilo manga y reels 3D',
  },
  {
    id: 'jellycut',
    category: 'mosaic',
    name: 'JellyCut 3D',
    shortName: 'JellyCut',
    badge: 'Gelatina 2ⁿ ASMR',
    accent: '#fb7185',
    inputKind: 'image',
    tagline: 'Bloque cuadrado de gelatina translúcida y elástica dividida en 2ⁿ',
    description:
      'Variante jugosa de PixelCut: un bloque biselado de gelatina translúcida con burbujitas internas, física wobble/jiggle que preserva volumen, cuchillo espejo y audio húmedo ASMR.',
    highlights: [
      'Hasta 128×128 cubos gelatinosos con bordes redondeados',
      'Física wobble/jiggle al corte y brillo subsuperficial',
      'Plato cerámico, menta pastel, madera o acrílico espejo',
    ],
    idealFor: 'Videos virales ASMR de gelatina, reveals jugosos y retos 2ⁿ',
  },
  {
    id: 'laseretch',
    category: 'art',
    name: 'LaserEtch 3D',
    shortName: 'LaserEtch',
    badge: 'Grabado Láser CNC',
    accent: '#f59e0b',
    inputKind: 'image',
    tagline: 'Grabadora láser CNC 3D con brasas, chispas y cama de panal',
    description:
      'Pórtico CNC 3D realista grabando sobre roble, nogal, cuero o aluminio anodizado negro mediante barrido raster, semitono PWM o contorno + relleno con brasas que se enfrían y audio ASMR.',
    highlights: [
      'Pórtico V-slot 2020 móvil, diodo con aletas y escudo óptico',
      'Roble, nogal, cuero y ablación brillante en aluminio negro',
      'Raster CNC, semitono PWM o contorno Sobel (WASM) + humo',
    ],
    idealFor: 'Reels de taller maker, regalos personalizados y reveals con chispas',
  },
  {
    id: 'marbledrop',
    category: 'mosaic',
    name: 'MarbleDrop 3D',
    shortName: 'MarbleDrop',
    badge: 'Canicas Galton 3D',
    accent: '#38bdf8',
    inputKind: 'image',
    tagline: 'Miles de canicas caen por pines Galton hasta formar tu imagen',
    description:
      'Tablero inclinado tipo Galton / Pachinko en 3D que suelta hasta 4,096 canicas de cristal, perla o cromo con rebotes parabólicos deterministas y clinks metálicos ASMR.',
    highlights: [
      'Hasta 64×64 canicas con trayectoria parabólica exacta',
      'Cristal brillante, perla cerámica o cromo metálico PMREM',
      '4 patrones de caída y 4 marcos de madera/acrílico',
    ],
    idealFor: 'Videos "wait for the last marble" y física ASMR',
  },
  {
    id: 'brickmosaic',
    category: 'mosaic',
    name: 'BrickMosaic 3D',
    shortName: 'BrickMosaic',
    badge: 'Bricks · Perler · Diamond',
    accent: '#ef4444',
    inputKind: 'image',
    tagline: 'Ladrillos 1×1, cuentas Perler fundibles o gemas Diamond en 3D',
    description:
      'Mosaico táctil en tres acabados físicos: ladrillos ABS con stud brillante, cuentas Perler con ola de planchado térmico y Diamond Painting facetado con destellos prismáticos.',
    highlights: [
      'Paletas adaptativas k-means++ (WASM) + dither clásico',
      'Ola de planchado térmico real en cuentas Perler',
      'Armado por color (estilo viral), espiral, diagonal o fila',
    ],
    idealFor: 'Retos "guess the LEGO build" y ASMR de manualidades',
  },
  {
    id: 'pinart',
    category: 'art',
    name: 'PinArt 3D',
    shortName: 'PinArt',
    badge: 'Relieve Metálico 3D',
    accent: '#a3e635',
    inputKind: 'image',
    tagline: 'Cama metálica de hasta 9,216 pines esculpiendo tu foto en 3D',
    description:
      'Escultura táctil icónica con pines cilíndricos brillantes (hasta 96×96), relieve con realce Sobel, 5 acabados PBR y 4 olas animadas mientras la cámara orbita al frente.',
    highlights: [
      'Hasta 96×96 pines con reflejos PBR y realce Sobel',
      'Acero, latón, color real, neón cyber u obsidiana mate',
      'Pulso radial, ola diagonal, elevación magnética o brote',
    ],
    idealFor: 'Reveals ópticos 3D, retratos escultóricos y loops limpios',
  },
  {
    id: 'voronoiglass',
    category: 'art',
    name: 'VoronoiGlass',
    shortName: 'Voronoi',
    badge: 'Vitral Voronoi GPU',
    accent: '#8b5cf6',
    inputKind: 'image',
    tagline: 'Vitral Voronoi en WebGL2 (Jump Flood) que se divide por bordes',
    description:
      'Acelerado por GPU con Jump Flood Algorithm (JFA) empaquetado en RGBA8: inicia con paneles orbitales y se divide por contornos Sobel en hasta 2,048 piezas de vidrio retroiluminado.',
    highlights: [
      'JFA en WebGL2 sin float-FBO (compatible con Safari/móvil)',
      'Vitral catedral, cristal facetado, mosaico romano y neón',
      'Contraluz, biselado 3D y grosor de plomo en vivo',
    ],
    idealFor: 'Creative coding, retratos tipo vitral y arte matemático',
  },
  {
    id: 'scratchboard',
    category: 'art',
    name: 'ScratchBoard 3D',
    shortName: 'Scratch',
    badge: 'Buril & Lámina Negra',
    accent: '#facc15',
    inputKind: 'image',
    tagline: 'Lámina negra raspada en vivo con buril sobre foil arcoíris u oro',
    description:
      'Lámina mate de tinta china en 3D raspada por un buril físico anclado 1:1 al trazo, revelando foil arcoíris, oro cepillado, prisma holográfico, plata o color real con virutas.',
    highlights: [
      'Contornos RK2 y tramado cruzado vía Rust/WASM',
      'Foil arcoíris, pan de oro, holográfico, plata o color real',
      'Buril torneado con virutas negras y raspado ASMR',
    ],
    idealFor: 'Timelapses ASMR de grabado y alto contraste en Reels',
  },
];
