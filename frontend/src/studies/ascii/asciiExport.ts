import { ASCII_CHARSET_PRESETS } from './asciiPresets';
import { ASCII_PALETTES, type AsciiColorMode } from './effectsRenderer';

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeHexBg(override: string | undefined, fallback: string): string {
  return override && /^#[0-9a-f]{6}$/i.test(override.trim()) ? override.trim() : fallback;
}

function resolveExportCharset(effect: string, charSetId: string, customChars: string): string[] {
  let raw = '';
  if (customChars.trim().length >= 2) {
    raw = customChars;
  } else {
    const preset = ASCII_CHARSET_PRESETS.find((c) => c.id === charSetId);
    if (preset && preset.chars.length >= 2) raw = preset.chars;
    else if (effect === 'block') raw = ' ░▒▓█';
    else if (effect === 'binary') raw = ' 01';
    else if (effect === 'katakana') raw = ' .:-=アイウエオカキクケコサシスセソ';
    else if (effect === 'braille') raw = ' ⠁⠃⠇⠏⠟⠿⡿⣿';
    else if (effect === 'dots') raw = ' ·•●⬤';
    else if (effect === 'mixed') raw = ' .·:+xX#╬█';
    else raw = ' .`:-=+*#%@';
  }
  return Array.from(raw);
}

export interface AsciiTextGridSnapshot {
  cols: number;
  rows: number;
  cellLum: Float32Array;
  cellRgb: Uint8Array;
}

export function buildAsciiPlainText(
  grid: AsciiTextGridSnapshot,
  opts: { effect: string; charSet: string; customChars: string; invert?: boolean },
): string {
  const chars = resolveExportCharset(opts.effect, opts.charSet, opts.customChars);
  const maxIdx = chars.length - 1;
  const lines: string[] = [];
  // Note: cellLum from AsciiEffectProcessor is already post-tone (including invert).
  for (let r = 0; r < grid.rows; r++) {
    let row = '';
    for (let c = 0; c < grid.cols; c++) {
      const i = r * grid.cols + c;
      const lum = Math.max(0, Math.min(1, grid.cellLum[i] ?? 0));
      const idx = Math.max(0, Math.min(maxIdx, Math.round(lum * maxIdx)));
      row += chars[idx];
    }
    lines.push(row);
  }
  return lines.join('\n');
}

const HTML_CLOSE_HEAD = ['</', 'head>'].join('');

export function buildAsciiHtmlDocument(
  grid: AsciiTextGridSnapshot,
  opts: {
    effect: string;
    charSet: string;
    customChars: string;
    invert?: boolean;
    colorMode: AsciiColorMode;
    bgOverrideHex?: string;
    title?: string;
    lang?: 'es' | 'en';
  },
): string {
  const pal = ASCII_PALETTES[opts.colorMode] || ASCII_PALETTES.matrix_green;
  const bg = safeHexBg(opts.bgOverrideHex, pal.bg);
  const chars = resolveExportCharset(opts.effect, opts.charSet, opts.customChars);
  const maxIdx = chars.length - 1;
  const rowsHtml: string[] = [];

  for (let r = 0; r < grid.rows; r++) {
    let line = '';
    for (let c = 0; c < grid.cols; c++) {
      const i = r * grid.cols + c;
      const lum = Math.max(0, Math.min(1, grid.cellLum[i] ?? 0));
      const ch = escapeHtml(chars[Math.max(0, Math.min(maxIdx, Math.round(lum * maxIdx)))]);
      if (opts.colorMode === 'true_color') {
        const o = i * 3;
        line += `<span style="color:rgb(${grid.cellRgb[o]},${grid.cellRgb[o + 1]},${grid.cellRgb[o + 2]})">${ch}</span>`;
      } else {
        const alpha = (0.18 + lum * 0.82).toFixed(2);
        line += `<span style="opacity:${alpha}">${ch}</span>`;
      }
    }
    rowsHtml.push(line);
  }

  const fg = opts.colorMode === 'true_color' ? '#fff' : pal.glow;
  const title = escapeHtml(opts.title || 'Prism Studio · MatrixASCII');
  const docLang = opts.lang === 'es' ? 'es' : 'en';
  return `<!doctype html>
<html lang="${docLang}">
<head>
<meta charset="utf-8" />
<title>${title}</title>
<style>
  html,body{margin:0;height:100%;background:${bg};color:${fg};display:flex;align-items:center;justify-content:center;}
  pre{font:10px/1.05 "JetBrains Mono",ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:0.06em;margin:16px;white-space:pre;}
</style>
${HTML_CLOSE_HEAD}
<body><pre>${rowsHtml.join('\n')}</pre></body>
</html>`;
}

export function buildAsciiSvg(
  grid: AsciiTextGridSnapshot,
  opts: {
    effect: string;
    charSet: string;
    customChars: string;
    invert?: boolean;
    colorMode: AsciiColorMode;
    bgOverrideHex?: string;
  },
): string {
  const pal = ASCII_PALETTES[opts.colorMode] || ASCII_PALETTES.matrix_green;
  const bg = safeHexBg(opts.bgOverrideHex, pal.bg);
  const chars = resolveExportCharset(opts.effect, opts.charSet, opts.customChars);
  const maxIdx = chars.length - 1;
  const cw = 9;
  const ch = 12;
  const width = grid.cols * cw + 24;
  const height = grid.rows * ch + 24;
  const els: string[] = [];

  for (let r = 0; r < grid.rows; r++) {
    const y = 12 + r * ch + 9;
    let line = '';
    for (let c = 0; c < grid.cols; c++) {
      const i = r * grid.cols + c;
      const lum = Math.max(0, Math.min(1, grid.cellLum[i] ?? 0));
      const glyph = escapeHtml(chars[Math.max(0, Math.min(maxIdx, Math.round(lum * maxIdx)))]);
      if (glyph === ' ') continue;
      const x = 12 + c * cw;
      if (opts.colorMode === 'true_color') {
        const o = i * 3;
        line += `<tspan x="${x}" fill="rgb(${grid.cellRgb[o]},${grid.cellRgb[o + 1]},${grid.cellRgb[o + 2]})">${glyph}</tspan>`;
      } else {
        const op = (0.2 + lum * 0.8).toFixed(2);
        line += `<tspan x="${x}" fill-opacity="${op}">${glyph}</tspan>`;
      }
    }
    if (line) els.push(`<text y="${y}">${line}</text>`);
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
<rect width="100%" height="100%" fill="${bg}"/>
<g font-family="JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11" fill="${pal.glow}">
${els.join('\n')}
</g>
</svg>`;
}
