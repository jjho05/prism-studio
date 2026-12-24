import type { LabControlOption } from '../../shared/lab/types';

export type AsciiEffectCategory =
  | 'ascii'
  | 'pixel'
  | 'print'
  | 'geometric'
  | 'distort'
  | 'blur'
  | 'glitch'
  | 'light'
  | 'glass'
  | 'material';

export interface AsciiEffectMeta {
  id: string;
  label: string;
  category: AsciiEffectCategory;
  categoryLabel: string;
}

export const ASCII_CATEGORIES: ReadonlyArray<{ id: AsciiEffectCategory; label: string }> = [
  { id: 'ascii', label: 'ASCII & Texto' },
  { id: 'pixel', label: 'Pixel & Bloques' },
  { id: 'print', label: 'Impresión & Papel' },
  { id: 'geometric', label: 'Geométrico' },
  { id: 'distort', label: 'Distorsión' },
  { id: 'blur', label: 'Desenfoque & Enfoque' },
  { id: 'glitch', label: 'Glitch & Señal' },
  { id: 'light', label: 'Luz & Color' },
  { id: 'glass', label: 'Cristal & Óptica' },
  { id: 'material', label: 'Material & Textura' },
];

export const ASCII_EFFECTS: ReadonlyArray<AsciiEffectMeta> = [
  // ASCII & Texto (9)
  { id: 'characters', label: 'Characters (ASCII clásico)', category: 'ascii', categoryLabel: 'ASCII & Texto' },
  { id: 'ascii_studio', label: 'ASCII Studio (geométrico)', category: 'ascii', categoryLabel: 'ASCII & Texto' },
  { id: 'keycap_ascii', label: 'Keycap ASCII (teclas)', category: 'ascii', categoryLabel: 'ASCII & Texto' },
  { id: 'block', label: 'Block (░▒▓█)', category: 'ascii', categoryLabel: 'ASCII & Texto' },
  { id: 'dots', label: 'Dots (matriz de puntos)', category: 'ascii', categoryLabel: 'ASCII & Texto' },
  { id: 'mixed', label: 'Mixed (símbolos mixtos)', category: 'ascii', categoryLabel: 'ASCII & Texto' },
  { id: 'braille', label: 'Braille (Unicode 2×4)', category: 'ascii', categoryLabel: 'ASCII & Texto' },
  { id: 'katakana', label: 'Matrix Katakana', category: 'ascii', categoryLabel: 'ASCII & Texto' },
  { id: 'binary', label: 'Binary (0 / 1)', category: 'ascii', categoryLabel: 'ASCII & Texto' },

  // Pixel & Bloques (6)
  { id: 'pixel_art', label: 'Pixel Art', category: 'pixel', categoryLabel: 'Pixel & Bloques' },
  { id: 'mosaic', label: 'Mosaic (azulejos)', category: 'pixel', categoryLabel: 'Pixel & Bloques' },
  { id: 'lego', label: 'LEGO (studs 3D)', category: 'pixel', categoryLabel: 'Pixel & Bloques' },
  { id: 'voxel', label: 'Voxel (isométrico)', category: 'pixel', categoryLabel: 'Pixel & Bloques' },
  { id: 'hex_mosaic', label: 'Hex Mosaic (hexágonos)', category: 'pixel', categoryLabel: 'Pixel & Bloques' },
  { id: 'led_matrix', label: 'LED Matrix (diodos RGB)', category: 'pixel', categoryLabel: 'Pixel & Bloques' },

  // Impresión & Papel (18)
  { id: 'dither', label: 'Dither (Bayer/FS/Atkinson)', category: 'print', categoryLabel: 'Impresión & Papel' },
  { id: 'stippling', label: 'Stippling (punteado)', category: 'print', categoryLabel: 'Impresión & Papel' },
  { id: 'risograph', label: 'Risograph (duotono offset)', category: 'print', categoryLabel: 'Impresión & Papel' },
  { id: 'comic', label: 'Comic (tinta + semitono)', category: 'print', categoryLabel: 'Impresión & Papel' },
  { id: 'sketch', label: 'Sketch (lápiz grafito)', category: 'print', categoryLabel: 'Impresión & Papel' },
  { id: 'engraving', label: 'Engraving (grabado ondas)', category: 'print', categoryLabel: 'Impresión & Papel' },
  { id: 'warhol', label: 'Warhol (pop-art 2×2)', category: 'print', categoryLabel: 'Impresión & Papel' },
  { id: 'blueprint', label: 'Blueprint (cianotipo técnico)', category: 'print', categoryLabel: 'Impresión & Papel' },
  { id: 'halftone', label: 'Halftone (semitono clásico)', category: 'print', categoryLabel: 'Impresión & Papel' },
  { id: 'woodblock', label: 'Woodblock (xilografía)', category: 'print', categoryLabel: 'Impresión & Papel' },
  { id: 'posterize', label: 'Posterize (bandas planas)', category: 'print', categoryLabel: 'Impresión & Papel' },
  { id: 'mezzotint', label: 'Mezzotint (grano raspado)', category: 'print', categoryLabel: 'Impresión & Papel' },
  { id: 'pointillize', label: 'Pointillize (puntillismo)', category: 'print', categoryLabel: 'Impresión & Papel' },
  { id: 'crosshatch', label: 'Crosshatch (trama cruzada)', category: 'print', categoryLabel: 'Impresión & Papel' },
  { id: 'cmyk_drops', label: 'CMYK Drops (roseta 4 tintas)', category: 'print', categoryLabel: 'Impresión & Papel' },
  { id: 'cyanotype', label: 'Cyanotype (azul de Prusia)', category: 'print', categoryLabel: 'Impresión & Papel' },
  { id: 'honeycomb_screen', label: 'Honeycomb Screen (panal)', category: 'print', categoryLabel: 'Impresión & Papel' },
  { id: 'crumpled_print', label: 'Crumpled Print (papel arrugado)', category: 'print', categoryLabel: 'Impresión & Papel' },

  // Geométrico (13)
  { id: 'cross', label: 'Cross (cruces)', category: 'geometric', categoryLabel: 'Geométrico' },
  { id: 'diamond', label: 'Diamond (rombos)', category: 'geometric', categoryLabel: 'Geométrico' },
  { id: 'lines', label: 'Lines (ondas de amplitud)', category: 'geometric', categoryLabel: 'Geométrico' },
  { id: 'diagonal', label: 'Diagonal (bandas)', category: 'geometric', categoryLabel: 'Geométrico' },
  { id: 'low_poly', label: 'Low Poly (triángulos)', category: 'geometric', categoryLabel: 'Geométrico' },
  { id: 'droste', label: 'Droste (túnel recursivo)', category: 'geometric', categoryLabel: 'Geométrico' },
  { id: 'truchet', label: 'Truchet (laberinto de arcos)', category: 'geometric', categoryLabel: 'Geométrico' },
  { id: 'iso_extrude', label: 'Iso Extrude (barras 3D)', category: 'geometric', categoryLabel: 'Geométrico' },
  { id: 'flow_field', label: 'Flow Field (líneas de flujo)', category: 'geometric', categoryLabel: 'Geométrico' },
  { id: 'lattice', label: 'Lattice (celosía)', category: 'geometric', categoryLabel: 'Geométrico' },
  { id: 'topography', label: 'Topography (curvas de nivel)', category: 'geometric', categoryLabel: 'Geométrico' },
  { id: 'schematic', label: 'Schematic (diagrama nodos)', category: 'geometric', categoryLabel: 'Geométrico' },
  { id: 'neon_grid', label: 'Neon Grid (malla synthwave)', category: 'geometric', categoryLabel: 'Geométrico' },

  // Distorsión (8)
  { id: 'smudge', label: 'Smudge (arrastre orgánico)', category: 'distort', categoryLabel: 'Distorsión' },
  { id: 'pinch', label: 'Pinch (pellizco central)', category: 'distort', categoryLabel: 'Distorsión' },
  { id: 'spherize', label: 'Spherize (ojo de pez)', category: 'distort', categoryLabel: 'Distorsión' },
  { id: 'twirl', label: 'Twirl (espiral)', category: 'distort', categoryLabel: 'Distorsión' },
  { id: 'zigzag', label: 'ZigZag (ondas concéntricas)', category: 'distort', categoryLabel: 'Distorsión' },
  { id: 'ripple', label: 'Ripple (ondulación agua)', category: 'distort', categoryLabel: 'Distorsión' },
  { id: 'polar', label: 'Polar (coordenadas polares)', category: 'distort', categoryLabel: 'Distorsión' },
  { id: 'shear', label: 'Shear (cizalla sinusoidal)', category: 'distort', categoryLabel: 'Distorsión' },

  // Desenfoque & Enfoque (4)
  { id: 'motion_blur', label: 'Motion Blur (movimiento)', category: 'blur', categoryLabel: 'Desenfoque & Enfoque' },
  { id: 'tilt_shift', label: 'Tilt-Shift (miniatura)', category: 'blur', categoryLabel: 'Desenfoque & Enfoque' },
  { id: 'gaussian_blur', label: 'Gaussian Blur (suave)', category: 'blur', categoryLabel: 'Desenfoque & Enfoque' },
  { id: 'radial_blur', label: 'Radial Blur (zoom ráfaga)', category: 'blur', categoryLabel: 'Desenfoque & Enfoque' },

  // Glitch & Señal (10)
  { id: 'crt_screen', label: 'CRT Screen (fósforo RGB)', category: 'glitch', categoryLabel: 'Glitch & Señal' },
  { id: 'pixel_sort', label: 'Pixel Sort (estelas brillo)', category: 'glitch', categoryLabel: 'Glitch & Señal' },
  { id: 'forensics', label: 'Forensics (bordes mapa calor)', category: 'glitch', categoryLabel: 'Glitch & Señal' },
  { id: 'digital_distortion', label: 'Digital Distortion (bloques VHS)', category: 'glitch', categoryLabel: 'Glitch & Señal' },
  { id: 'datamosh', label: 'Datamosh (deriva horizontal)', category: 'glitch', categoryLabel: 'Glitch & Señal' },
  { id: 'lofi', label: 'Lofi (posterización analógica)', category: 'glitch', categoryLabel: 'Glitch & Señal' },
  { id: 'rgb_split', label: 'RGB Split (separación croma)', category: 'glitch', categoryLabel: 'Glitch & Señal' },
  { id: 'scanline_fx', label: 'Scanline (desplazamiento señal)', category: 'glitch', categoryLabel: 'Glitch & Señal' },
  { id: 'thermal', label: 'Thermal (cámara infrarroja)', category: 'glitch', categoryLabel: 'Glitch & Señal' },
  { id: 'beacon', label: 'Beacon (radar barrido)', category: 'glitch', categoryLabel: 'Glitch & Señal' },

  // Luz & Color (11)
  { id: 'disco', label: 'Disco (faceta brillante)', category: 'light', categoryLabel: 'Luz & Color' },
  { id: 'anaglyph_3d', label: 'Anaglyph 3D (rojo / cian)', category: 'light', categoryLabel: 'Luz & Color' },
  { id: 'gradient_map', label: 'Gradient Map (mapa térmico)', category: 'light', categoryLabel: 'Luz & Color' },
  { id: 'prism', label: 'Prism (dispersión espectral)', category: 'light', categoryLabel: 'Luz & Color' },
  { id: 'dreamdust', label: 'Dreamdust (destellos bokeh)', category: 'light', categoryLabel: 'Luz & Color' },
  { id: 'light_wind', label: 'Light Wind (barrido de luz)', category: 'light', categoryLabel: 'Luz & Color' },
  { id: 'kaleidoscope', label: 'Kaleidoscope (8 espejos)', category: 'light', categoryLabel: 'Luz & Color' },
  { id: 'warpbloom', label: 'Warpbloom (aura radial)', category: 'light', categoryLabel: 'Luz & Color' },
  { id: 'duotone', label: 'Duotone (editorial 2 tintas)', category: 'light', categoryLabel: 'Luz & Color' },
  { id: 'edge_glow', label: 'Edge Glow (neón Sobel)', category: 'light', categoryLabel: 'Luz & Color' },
  { id: 'aberration', label: 'Aberration (lente cromática)', category: 'light', categoryLabel: 'Luz & Color' },

  // Cristal & Óptica (15)
  { id: 'frosted_glass', label: 'Frosted Glass (esmerilado)', category: 'glass', categoryLabel: 'Cristal & Óptica' },
  { id: 'tinted_glass', label: 'Tinted Glass (vidrio ámbar/cian)', category: 'glass', categoryLabel: 'Cristal & Óptica' },
  { id: 'shatter', label: 'Shatter (cristal roto)', category: 'glass', categoryLabel: 'Cristal & Óptica' },
  { id: 'vitrine', label: 'Vitrine (vitrina biselada)', category: 'glass', categoryLabel: 'Cristal & Óptica' },
  { id: 'glass_orb', label: 'Glass Orb (esfera refractiva)', category: 'glass', categoryLabel: 'Cristal & Óptica' },
  { id: 'fluted_glass', label: 'Fluted Glass (acanalado vertical)', category: 'glass', categoryLabel: 'Cristal & Óptica' },
  { id: 'cross_reeded', label: 'Cross Reeded (acanalado cruzado)', category: 'glass', categoryLabel: 'Cristal & Óptica' },
  { id: 'hammered', label: 'Hammered (vidrio martillado)', category: 'glass', categoryLabel: 'Cristal & Óptica' },
  { id: 'diamond_glass', label: 'Diamond Glass (faceta rombo)', category: 'glass', categoryLabel: 'Cristal & Óptica' },
  { id: 'hexagon_glass', label: 'Hexagon Glass (panal óptico)', category: 'glass', categoryLabel: 'Cristal & Óptica' },
  { id: 'ice_crackle', label: 'Ice Crackle (hielo craquelado)', category: 'glass', categoryLabel: 'Cristal & Óptica' },
  { id: 'chevron_prism', label: 'Chevron Prism (galón prisma)', category: 'glass', categoryLabel: 'Cristal & Óptica' },
  { id: 'seedy_bubbles', label: 'Seedy Bubbles (burbujas vidrio)', category: 'glass', categoryLabel: 'Cristal & Óptica' },
  { id: 'glass_pixel', label: 'Glass Pixel (lentes cuadrados)', category: 'glass', categoryLabel: 'Cristal & Óptica' },
  { id: 'jello', label: 'Jello (gelatina elástica)', category: 'glass', categoryLabel: 'Cristal & Óptica' },

  // Material & Textura (11)
  { id: 'waves', label: 'Waves (ondas fluidas)', category: 'material', categoryLabel: 'Material & Textura' },
  { id: 'oil_paint', label: 'Oil Paint (empaste oleoso)', category: 'material', categoryLabel: 'Material & Textura' },
  { id: 'watercolor', label: 'Watercolor (acuarela suave)', category: 'material', categoryLabel: 'Material & Textura' },
  { id: 'chrome', label: 'Chrome (cromo metálico)', category: 'material', categoryLabel: 'Material & Textura' },
  { id: 'thin_film', label: 'Thin-Film (película iridiscente)', category: 'material', categoryLabel: 'Material & Textura' },
  { id: 'marble', label: 'Marble (mármol veteado)', category: 'material', categoryLabel: 'Material & Textura' },
  { id: 'molten_metal', label: 'Molten Metal (metal líquido)', category: 'material', categoryLabel: 'Material & Textura' },
  { id: 'crystallize', label: 'Crystallize (facetas Voronoi)', category: 'material', categoryLabel: 'Material & Textura' },
  { id: 'emboss', label: 'Emboss (bajorrelieve)', category: 'material', categoryLabel: 'Material & Textura' },
  { id: 'petrol_sheen', label: 'Petrol Sheen (tornasol oscuro)', category: 'material', categoryLabel: 'Material & Textura' },
  { id: 'heat_tint', label: 'Heat Tint (acero templado)', category: 'material', categoryLabel: 'Material & Textura' },
];

export const ASCII_EFFECT_MAP: ReadonlyMap<string, AsciiEffectMeta> = new Map(
  ASCII_EFFECTS.map((e) => [e.id, e]),
);

export const ASCII_EFFECT_OPTIONS: ReadonlyArray<LabControlOption> = ASCII_EFFECTS.map((e) => ({
  value: e.id,
  label: e.label,
  group: e.categoryLabel,
}));
