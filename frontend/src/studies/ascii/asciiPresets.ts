export interface AsciiCharsetPreset {
  id: string;
  label: string;
  chars: string;
}

export const ASCII_CHARSET_PRESETS: ReadonlyArray<AsciiCharsetPreset> = [
  { id: 'auto', label: 'Según estilo', chars: '' },
  { id: 'standard', label: 'Standard', chars: ' .`:-=+*#%@' },
  { id: 'classic', label: 'Classic ASCII', chars: ' .,:;i1tfLCG08@' },
  { id: 'ink', label: 'Ink Dense', chars: ' .\'`^",:;Il!i><~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$' },
  { id: 'minimal', label: 'Minimal', chars: ' .:-+#' },
  { id: 'forensic', label: 'Forensic', chars: ' ·.-=+xX#■' },
  { id: 'blocks', label: 'Blocks', chars: ' ░▒▓█' },
  { id: 'bars', label: 'Bars', chars: ' ▁▂▃▄▅▆▇█' },
  { id: 'quadrants', label: 'Quadrants', chars: ' ▖▞▜█' },
  { id: 'braille_dots', label: 'Braille Ramp', chars: ' ⠁⠃⠇⠏⠟⠿⡿⣿' },
  { id: 'numeric', label: 'Numeric', chars: ' 17408' },
  { id: 'binary', label: 'Binary', chars: ' 01' },
  { id: 'hacker', label: 'Hacker', chars: ' .:/\\|><*#01$' },
  { id: 'alpha', label: 'Alpha', chars: ' acemnswxMW' },
  { id: 'dots', label: 'Dots', chars: ' ·•●⬤' },
  { id: 'geometric', label: 'Geometric', chars: ' ·○◔◑◕●' },
  { id: 'math', label: 'Math', chars: ' ·−+×÷±∑∫∞' },
  { id: 'katakana', label: 'Katakana', chars: ' .:-=アイウエオカキクケコサシスセソ' },
];

export interface AsciiRetroPalette {
  id: string;
  label: string;
  colors: ReadonlyArray<[number, number, number]>;
}

export const ASCII_RETRO_PALETTES: ReadonlyArray<AsciiRetroPalette> = [
  { id: 'auto', label: 'Según tema / imagen', colors: [] },
  { id: 'mono1', label: 'Mono 1-bit', colors: [[10, 12, 16], [244, 246, 250]] },
  { id: 'grey2', label: 'Gris 2-bit (4)', colors: [[12, 12, 14], [90, 94, 102], [176, 180, 188], [246, 246, 248]] },
  { id: 'grey3', label: 'Gris 3-bit (8)', colors: [[8, 8, 10], [42, 42, 46], [78, 78, 84], [116, 116, 122], [154, 154, 160], [190, 190, 196], [224, 224, 228], [250, 250, 252]] },
  { id: 'gameboy', label: 'Game Boy (4)', colors: [[15, 56, 15], [48, 98, 48], [139, 172, 15], [155, 188, 15]] },
  { id: 'cga0', label: 'CGA 0 (4)', colors: [[0, 0, 0], [85, 255, 85], [255, 85, 85], [255, 255, 85]] },
  { id: 'cga1', label: 'CGA 1 (4)', colors: [[0, 0, 0], [85, 255, 255], [255, 85, 255], [255, 255, 255]] },
  { id: 'pico8', label: 'Pico-8 (8)', colors: [[29, 43, 83], [126, 37, 83], [0, 135, 81], [171, 82, 54], [255, 0, 77], [255, 163, 0], [41, 173, 255], [255, 241, 232]] },
  { id: 'c64', label: 'Commodore 64 (8)', colors: [[0, 0, 0], [64, 49, 141], [136, 57, 50], [103, 182, 189], [139, 63, 150], [85, 160, 73], [191, 206, 114], [255, 255, 255]] },
  { id: 'nes', label: 'NES Pop (8)', colors: [[12, 12, 14], [0, 64, 168], [184, 30, 30], [0, 148, 68], [248, 120, 48], [104, 188, 252], [248, 216, 120], [252, 252, 252]] },
  { id: 'rgb3', label: 'RGB 3-bit (8)', colors: [[0, 0, 0], [255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 0], [0, 255, 255], [255, 0, 255], [255, 255, 255]] },
  { id: 'cyberpunk', label: 'Cyberpunk (6)', colors: [[12, 8, 28], [58, 16, 98], [236, 38, 143], [0, 229, 255], [255, 230, 0], [245, 248, 255]] },
  { id: 'pastel', label: 'Pastel (6)', colors: [[42, 46, 62], [180, 142, 173], [136, 192, 208], [163, 190, 140], [235, 203, 139], [244, 239, 230]] },
  { id: 'risograph', label: 'Risograph (4)', colors: [[246, 240, 228], [24, 58, 132], [240, 72, 118], [242, 198, 42]] },
  { id: 'sepia', label: 'Sepia (5)', colors: [[28, 18, 12], [86, 56, 36], [148, 108, 72], [204, 172, 132], [244, 232, 208]] },
  { id: 'matrix', label: 'Matrix Phosphor (5)', colors: [[3, 10, 5], [10, 62, 28], [22, 138, 62], [68, 224, 112], [220, 252, 231]] },
];

export interface AsciiRecipe {
  id: string;
  name: string;
  subtitle: string;
  accent: string;
  params: Record<string, unknown>;
}

export const ASCII_BUILT_IN_RECIPES: ReadonlyArray<AsciiRecipe> = [
  {
    id: 'matrix_terminal',
    name: 'Matrix Terminal',
    subtitle: 'Block CRT · Lluvia',
    accent: '#22c55e',
    params: { effect: 'block', colorMode: 'matrix_green', revealMode: 'rain_lock', cols: 88, contrast: 1.35, brightness: 0.14, fxScanlines: 0.25, fxBloom: 0.35, fxRgbSplit: 0, fxGlitch: 0, fxCurvature: false },
  },
  {
    id: 'noir_braille',
    name: 'Noir Braille',
    subtitle: 'Unicode 2×4 · Mono',
    accent: '#e2e8f0',
    params: { effect: 'braille', colorMode: 'monochrome', revealMode: 'decrypt', cols: 96, contrast: 1.4, brightness: 0.1, fxScanlines: 0.15, fxBloom: 0.2, fxVignette: 0.48, fxRgbSplit: 0, fxGlitch: 0 },
  },
  {
    id: 'vaporwave_grid',
    name: 'Vaporwave',
    subtitle: 'Synthwave · RGB Split',
    accent: '#ec4899',
    params: { effect: 'neon_grid', colorMode: 'synthwave', revealMode: 'pixel_wave', cols: 76, contrast: 1.25, saturation: 1.45, fxScanlines: 0.3, fxRgbSplit: 4, fxBloom: 0.45, fxCurvature: true },
  },
  {
    id: 'gameboy_dither',
    name: 'Game Boy 4-bit',
    subtitle: 'Dither · Paleta retro',
    accent: '#8bac0f',
    params: { effect: 'dither', ditherMethod: 'ordered', retroPalette: 'gameboy', colorMode: 'true_color', revealMode: 'sweep_lr', cols: 96, contrast: 1.28, fxScanlines: 0.2, fxBloom: 0.08, fxRgbSplit: 0, fxGlitch: 0 },
  },
  {
    id: 'blueprint_cad',
    name: 'Blueprint CAD',
    subtitle: 'Cianotipo · Barrido',
    accent: '#38bdf8',
    params: { effect: 'blueprint', colorMode: 'true_color', revealMode: 'scanline', cols: 88, contrast: 1.3, fxScanlines: 0.05, fxBloom: 0.12, fxVignette: 0.25, fxRgbSplit: 0, fxGlitch: 0 },
  },
  {
    id: 'comic_ink',
    name: 'Cómic Tinta',
    subtitle: 'Color · Semitono',
    accent: '#f59e0b',
    params: { effect: 'comic', colorMode: 'true_color', revealMode: 'diag_tr', cols: 84, contrast: 1.32, saturation: 1.3, fxScanlines: 0, fxBloom: 0.06, fxGrain: 0.15, fxRgbSplit: 0, fxGlitch: 0 },
  },
  {
    id: 'risograph_pop',
    name: 'Risograph Pop',
    subtitle: 'Duotono · Grano papel',
    accent: '#f43f5e',
    params: { effect: 'risograph', colorMode: 'true_color', revealMode: 'sweep_bt', cols: 80, contrast: 1.26, saturation: 1.2, fxGrain: 0.28, fxBloom: 0.08, fxScanlines: 0, fxRgbSplit: 0 },
  },
  {
    id: 'vhs_glitch',
    name: 'Glitch VHS',
    subtitle: 'Datamosh · Tears CRT',
    accent: '#06b6d4',
    params: { effect: 'digital_distortion', colorMode: 'cyber_cyan', revealMode: 'spiral_lock', cols: 72, contrast: 1.3, fxGlitch: 0.48, fxRgbSplit: 6, fxScanlines: 0.45, fxBloom: 0.3, fxCurvature: true },
  },
  {
    id: 'amber_1984',
    name: 'Ámbar 1984',
    subtitle: 'ASCII Clásico · Terminal',
    accent: '#f59e0b',
    params: { effect: 'characters', charSet: 'classic', colorMode: 'amber_crt', revealMode: 'rain_lock', cols: 92, contrast: 1.32, brightness: 0.08, fxScanlines: 0.38, fxBloom: 0.28, fxCurvature: true, fxRgbSplit: 0 },
  },
  {
    id: 'katakana_cyber',
    name: 'Katakana Pulse',
    subtitle: 'Japonés · Shimmer',
    accent: '#10b981',
    params: { effect: 'katakana', colorMode: 'matrix_green', revealMode: 'shimmer', cols: 84, contrast: 1.38, brightness: 0.14, fxScanlines: 0.22, fxBloom: 0.36, fxRgbSplit: 2, fxGlitch: 0 },
  },
];
