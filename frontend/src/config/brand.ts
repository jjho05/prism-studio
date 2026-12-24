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
  | 'fluid';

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
      'Jabón, arcilla, cristal o madera con mesa y jardín',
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
    tagline: 'Un solo hilo continuo entre clavos recrea cualquier retrato',
    description:
      'Algoritmo voraz estilo Petros Vrellis que calcula miles de cuerdas óptimas sobre un bastidor circular o cuadrado en monocromo o hilo RGB, con audio de cuerda pulsada.',
    highlights: [
      'Bastidor circular o cuadrado (120–300 clavos)',
      'Modo clásico negro/blanco e hilo multicolor RGB',
      'Cuerda tensándose en vivo + sonido de arpa/cuerda',
    ],
    idealFor: 'Retratos con alta retención en Reels y TikTok',
  },
  {
    id: 'dicemosaic',
    category: 'mosaic',
    name: 'DiceMosaic 3D',
    shortName: 'DiceMosaic',
    badge: 'Dados 1–6 ASMR',
    accent: '#14b8a6',
    inputKind: 'image',
    tagline: 'Miles de dados 3D girando hasta mostrar el retrato por luminancia',
    description:
      'Convierte cualquier foto en una matriz 3D de dados de 6 caras (pips 1–6) con difusión de error Floyd-Steinberg, materiales de marfil/obsidiana/latón y claqueo ASMR.',
    highlights: [
      'Dados 3D con caras 1–6 nítidas e InstancedMesh',
      'Dithering Floyd-Steinberg para máxima fidelidad facial',
      'Estilos Marfil, Obsidiana, Casino Rojo y Dorado',
    ],
    idealFor: 'Retos de "¿adivinas la foto?" y mosaicos táctiles 3D',
  },
  {
    id: 'rubikmosaic',
    category: 'mosaic',
    name: 'RubikMosaic 3D',
    shortName: 'RubikMosaic',
    badge: 'Cubos 3×3 Palette',
    accent: '#ec4899',
    inputKind: 'image',
    tagline: 'Malla de cubos 3×3 que giran del caos a la paleta clásica',
    description:
      'Mapea tu imagen a los 6 colores icónicos de un cubo 3×3 (con dithering perceptual opcional) y anima cada sticker girando en ola 3D con clics mecánicos.',
    highlights: [
      'Sticker tiles brillantes 3×3 con ranura negra real',
      'Paleta WCA clásica, Pastel o Alto Contraste',
      'Ola de rotación desde mezcla aleatoria hasta 100%',
    ],
    idealFor: 'Cultura pop, retratos icónicos y reveals coloridos',
  },
  {
    id: 'dominomosaic',
    category: 'mosaic',
    name: 'DominoMosaic 3D',
    shortName: 'DominoMosaic',
    badge: 'Reacción en Cadena',
    accent: '#6366f1',
    inputKind: 'image',
    tagline: 'Miles de fichas de dominó caen en ola revelando la imagen',
    description:
      'Alinea miles de fichas 3D de pie sobre una mesa o piso oscuro; al derribarse en cascada física exponen tu fotografía completa con audio de dominó acelerado.',
    highlights: [
      'Caída física escalonada 0° → 72° con sombras reales',
      'Modo Color Completo, Clásico Dos Tonos y Neón',
      'Cámara orbital y barrido desde mesa hasta vista cenital',
    ],
    idealFor: 'Timelapses hipnóticos, logos y paisajes contrastados',
  },
  {
    id: 'ascii',
    category: 'math',
    name: 'MatrixASCII',
    shortName: 'MatrixASCII',
    badge: 'Terminal & CRT',
    accent: '#22c55e',
    inputKind: 'image',
    tagline: 'Lluvia digital y caracteres CRT compilando tu imagen en vivo',
    description:
      'Convierte fotografías en matrices de ASCII, Katakana Matrix, bloques Unicode o binario con barrido de compilación, brillo fósforo, scanlines CRT y audio retro.',
    highlights: [
      'Conjuntos ASCII, Matrix Katakana, Bloques y Binario',
      'Modos Fósforo Verde, Ámbar CRT, Cian y Color Original',
      'Lluvia de glifos que se fijan de 0% a 100%',
    ],
    idealFor: 'Aesthetic hacker, cultura pop, logos y ciencia ficción',
  },
  {
    id: 'fluid',
    category: 'art',
    name: 'FluidReveal',
    shortName: 'FluidReveal',
    badge: 'Navier-Stokes WebGL',
    accent: '#06b6d4',
    inputKind: 'image',
    tagline: 'Humo y tintas turbulentas GPU que condensan tu fotografía',
    description:
      'Simulación WebGL de fluidos Navier-Stokes en tiempo real (inspirada en PavelDoGreat): vórtices de tinta colorida fluyen y se ordenan hasta revelar tu retrato.',
    highlights: [
      'Solver GPU Navier-Stokes (advección, curl, vorticidad, presión)',
      'Condensación progresiva desde caos fluido hasta imagen nítida',
      'Modos Tinta Nocturna, Humo Eléctrico y Acuarela Oscura',
    ],
    idealFor: 'Reveals cinematográficos, portadas musicales y loops virales',
  },
];
