import { playRevealChord, playSoftClick, renderOfflineImpulseTrack } from '../../shared/lab/audioUtils';
import { SHARED_LAB_PRESETS } from '../../shared/lab/sharedPresets';
import type { LabDefinition, LabRendererHandle } from '../../shared/lab/types';

type AsciiCharset = 'ascii_dense' | 'katakana' | 'blocks' | 'binary';
type AsciiColorMode = 'matrix_green' | 'amber_crt' | 'cyber_cyan' | 'true_color';
type AsciiRevealMode = 'rain_lock' | 'scanline' | 'decrypt';

const CHARSETS: Record<AsciiCharset, string> = {
  ascii_dense: ' .`:-=+*#%@',
  katakana: ' .:-=アイウエオカキクケコサシスセソ',
  blocks: ' ░▒▓█',
  binary: ' 01',
};

const PALETTES: Record<Exclude<AsciiColorMode, 'true_color'>, { bg: string; glow: string; base: [number, number, number]; head: string }> = {
  matrix_green: { bg: '#030a05', glow: '#22c55e', base: [34, 215, 98], head: '#dcfce7' },
  amber_crt: { bg: '#0c0802', glow: '#f59e0b', base: [245, 165, 32], head: '#fef3c7' },
  cyber_cyan: { bg: '#02090e', glow: '#06b6d4', base: [34, 211, 238], head: '#cffafe' },
};

function createAsciiRenderer(): LabRendererHandle {
  let cols = 0;
  let rows = 0;
  let lumGrid: Float32Array = new Float32Array(0);
  let rgbGrid: Uint8Array = new Uint8Array(0);
  let colDelay: Float32Array = new Float32Array(0);
  let cellRand: Float32Array = new Float32Array(0);
  let lastTickBucket = -1;

  return {
    getBaseDurationSec: (_params, holdSec) => 8.8 + holdSec,
    getSummaryMeta: () =>
      cols > 0 ? `${cols}×${rows} (${(cols * rows).toLocaleString('en-US')} glifos)` : 'Listo',
    getPhaseLabel: (prog, isReveal) =>
      isReveal
        ? `Compilado · ${(cols * rows).toLocaleString('en-US')} glifos`
        : `Decodificando ${Math.round(prog * 100)}%`,
    prepare: (ctx, params) => {
      const aspect = ctx.processed.preparedCanvas.width / Math.max(1, ctx.processed.preparedCanvas.height);
      cols = Math.max(36, Math.min(130, Math.round(Number(params.cols ?? 84))));
      // Monospace glyphs are ~1.7x taller than wide, so divide rows to preserve true photo geometry!
      rows = Math.max(18, Math.min(110, Math.round(cols / Math.max(0.45, Math.min(2.2, aspect)) / 1.18)));
      const N = cols * rows;

      const tmp = document.createElement('canvas');
      tmp.width = cols;
      tmp.height = rows;
      const tCtx = tmp.getContext('2d', { willReadFrequently: true })!;
      tCtx.drawImage(ctx.processed.preparedCanvas, 0, 0, cols, rows);
      const data = tCtx.getImageData(0, 0, cols, rows).data;

      const rawLum = new Float32Array(N);
      rgbGrid = new Uint8Array(N * 3);
      for (let i = 0; i < N; i++) {
        const o = i * 4;
        rgbGrid[i * 3] = data[o];
        rgbGrid[i * 3 + 1] = data[o + 1];
        rgbGrid[i * 3 + 2] = data[o + 2];
        rawLum[i] = (0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2]) / 255;
      }

      // Percentile auto-contrast so backlit portraits stay crisp
      const sorted = Array.from(rawLum).sort((a, b) => a - b);
      const lo = sorted[Math.floor(N * 0.03)] ?? 0;
      const hi = sorted[Math.floor(N * 0.97)] ?? 1;
      const span = Math.max(0.1, hi - lo);
      const contrast = Number(params.contrast ?? 1.25);
      const invert = Boolean(params.invert ?? false);

      lumGrid = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        let v = Math.max(0, Math.min(1, (rawLum[i] - lo) / span));
        v = Math.max(0, Math.min(1, (v - 0.5) * contrast + 0.5));
        lumGrid[i] = invert ? 1 - v : v;
      }

      colDelay = new Float32Array(cols);
      for (let c = 0; c < cols; c++) {
        colDelay[c] = ((c * 37 + 13) % 23) / 68; // 0..0.34 jitter per rain column
      }
      cellRand = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        cellRand[i] = ((i * 2654435761) >>> 0) / 4294967296;
      }
      lastTickBucket = -1;
    },
    renderFrame: ({ canvas, timeSec, durationSec, holdSec, params, isPreview }) => {
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      if (!ctx || cols === 0) {
        return { eyebrowText: 'MATRIX ASCII', headlineText: 'LISTO' };
      }

      const colorMode = (params.colorMode as AsciiColorMode) || 'matrix_green';
      const charsetId = (params.charset as AsciiCharset) || 'ascii_dense';
      const revealMode = (params.revealMode as AsciiRevealMode) || 'rain_lock';
      const scanlines = Boolean(params.scanlines ?? true);
      const glyphs = CHARSETS[charsetId];
      const pal = colorMode === 'true_color' ? PALETTES.matrix_green : PALETTES[colorMode];

      ctx.fillStyle = colorMode === 'true_color' ? '#05070b' : pal.bg;
      ctx.fillRect(0, 0, w, h);

      // Fit character matrix neatly leaving breathing room for top/bottom text overlays
      const padX = w * 0.06;
      const maxMatW = w - padX * 2;
      const maxMatH = h * 0.58;
      const cellRatio = 0.85; // slightly vertical crisp CRT glyph aspect
      let cellW = maxMatW / cols;
      let cellH = cellW / cellRatio;
      if (cellH * rows > maxMatH) {
        cellH = maxMatH / rows;
        cellW = cellH * cellRatio;
      }
      const matW = cellW * cols;
      const matH = cellH * rows;
      const ox = (w - matW) * 0.5;
      const oy = h * 0.455 - matH * 0.5;

      // Subtle CRT outer frame + soft phosphor backdrop glow
      const glow = ctx.createRadialGradient(w * 0.5, oy + matH * 0.5, matW * 0.1, w * 0.5, oy + matH * 0.5, Math.max(matW, matH) * 0.72);
      glow.addColorStop(0, colorMode === 'true_color' ? 'rgba(56,189,248,0.08)' : `${pal.glow}18`);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      const fontSize = Math.max(7, Math.min(28, cellH * 1.02));
      ctx.font = `700 ${fontSize.toFixed(1)}px "Geist Mono", "JetBrains Mono", ui-monospace, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const activeDur = Math.max(0.2, durationSec - holdSec);
      const rawP = isPreview ? 1 : Math.max(0, Math.min(1, timeSec / activeDur));
      const frameTick = Math.floor(timeSec * 14);
      let lockedCount = 0;

      for (let r = 0; r < rows; r++) {
        const y = oy + (r + 0.5) * cellH;
        const rowNorm = r / Math.max(1, rows - 1);
        for (let c = 0; c < cols; c++) {
          const i = r * cols + c;
          const x = ox + (c + 0.5) * cellW;
          const lum = lumGrid[i];

          let locked = false;
          let headGlow = false;
          if (isPreview || rawP >= 0.999) {
            locked = true;
          } else if (revealMode === 'scanline') {
            const beam = rawP * 1.06;
            locked = rowNorm <= beam;
            headGlow = Math.abs(rowNorm - beam) < 0.028;
          } else if (revealMode === 'decrypt') {
            locked = rawP >= cellRand[i] * 0.92;
            headGlow = !locked && rawP >= cellRand[i] * 0.92 - 0.06;
          } else {
            // Falling rain head locking into portrait character
            const colHead = (rawP * 1.42) - colDelay[c];
            locked = rowNorm <= colHead;
            headGlow = Math.abs(rowNorm - colHead) < 0.045;
          }

          if (locked) {
            lockedCount++;
            const gi = Math.max(0, Math.min(glyphs.length - 1, Math.round(lum * (glyphs.length - 1))));
            const ch = glyphs[gi];
            if (ch === ' ' && !headGlow) continue;
            if (colorMode === 'true_color') {
              const rr = rgbGrid[i * 3];
              const gg = rgbGrid[i * 3 + 1];
              const bb = rgbGrid[i * 3 + 2];
              ctx.fillStyle = headGlow ? '#ffffff' : `rgb(${rr},${gg},${bb})`;
            } else {
              const alpha = Math.max(0.12, Math.min(1, 0.16 + lum * 0.88));
              ctx.fillStyle = headGlow
                ? pal.head
                : `rgba(${pal.base[0]},${pal.base[1]},${pal.base[2]},${alpha.toFixed(2)})`;
            }
            ctx.fillText(ch, x, y);
          } else if (headGlow || ((c * 13 + r * 7 + frameTick) % 9 === 0)) {
            const gi = 1 + ((c * 19 + r * 29 + frameTick * 3) % Math.max(1, glyphs.length - 1));
            const ch = glyphs[gi];
            if (ch === ' ') continue;
            ctx.fillStyle = headGlow
              ? pal.head
              : `rgba(${pal.base[0]},${pal.base[1]},${pal.base[2]},0.22)`;
            ctx.fillText(ch, x, y);
          }
        }
      }

      if (revealMode === 'scanline' && !isPreview && rawP < 0.995) {
        const beamY = oy + Math.min(1, rawP * 1.06) * matH;
        ctx.fillStyle = `${pal.glow}66`;
        ctx.fillRect(ox - 8, beamY - 2, matW + 16, 4);
      }

      // Authentic CRT horizontal scanlines + subtle bezel
      if (scanlines) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
        for (let sy = 0; sy < h; sy += 4) {
          ctx.fillRect(0, sy, w, 1.5);
        }
      }

      ctx.strokeStyle = colorMode === 'true_color' ? 'rgba(255,255,255,0.16)' : `${pal.glow}38`;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(ox - 8, oy - 8, matW + 16, matH + 16);

      const isReveal = rawP >= 0.999;
      return {
        eyebrowText: `${lockedCount.toLocaleString('en-US')} / ${(cols * rows).toLocaleString('en-US')} GLIFOS`,
        headlineText: isReveal ? 'IMAGEN COMPILADA' : `${Math.round(rawP * 100)}% DECODIFICADO`,
        highlightHeadline: isReveal,
        milestonePop: isReveal ? Math.max(0, 1 - (timeSec - activeDur) * 2.8) : 0,
      };
    },
    onLiveAudioTick: ({ curTime, durationSec, holdSec, soundVol }) => {
      if (soundVol <= 1 || cols === 0) return;
      if (curTime >= durationSec - holdSec) return;
      const bucket = Math.floor(curTime * 18);
      if (bucket !== lastTickBucket) {
        lastTickBucket = bucket;
        playSoftClick({
          freq: 1180 + ((bucket * 211) % 740),
          decaySec: 0.022,
          gain: (soundVol / 100) * 0.024,
          type: 'square',
        });
      }
    },
    playRevealChime: (vol) => playRevealChord(vol, 523.25),
    renderOfflineAudio: ({ durationSec, holdSec, soundVol }) =>
      renderOfflineImpulseTrack({
        durationSec,
        holdSec,
        soundVol,
        baseHz: 1120,
        eventDensityPerSec: 18,
        wave: 'square',
        chordBaseHz: 523.25,
      }),
    dispose: () => {
      lumGrid = new Float32Array(0);
      rgbGrid = new Uint8Array(0);
    },
  };
}

export const ASCII_LAB: LabDefinition = {
  id: 'ascii',
  studyId: 'ascii',
  displayName: 'MatrixASCII',
  shortName: 'MatrixASCII',
  badge: 'Terminal & CRT',
  accent: '#22c55e',
  emptyTitle: 'Espacio de trabajo MatrixASCII',
  emptyDescription:
    'Compila cualquier fotografía en lluvia de caracteres ASCII, Katakana Matrix, bloques Unicode o binario con barrido CRT y scanlines. Arrastra una foto, pégala con Cmd/Ctrl+V o prueba un ejemplo.',
  generateLabel: 'Compilar terminal',
  compareRightTitle: 'SALIDA ASCII',
  exportPrefix: 'matrixascii',
  subjectNoun: 'animación ASCII',
  defaultTopText: '¿DECODIFICAS\nLA IMAGEN?',
  defaultWatermark: '@matrixascii.studio',
  defaultBgMode: 'keep',
  defaultBgFillColor: '#030a05',
  defaultFitMode: 'cover',
  defaultAspect: '9:16',
  defaultSlabAspect: 'auto',
  defaultHoldSec: 3.5,
  defaultSoundVol: 65,
  presets: SHARED_LAB_PRESETS,
  prepMaxSide: 520,
  rebuildKeys: ['cols', 'contrast', 'invert'],
  defaultParams: {
    charset: 'ascii_dense',
    colorMode: 'matrix_green',
    revealMode: 'rain_lock',
    cols: 86,
    contrast: 1.28,
    invert: false,
    scanlines: true,
  },
  controls: [
    {
      kind: 'select',
      key: 'charset',
      label: 'Conjunto de caracteres',
      options: [
        { value: 'ascii_dense', label: 'ASCII clásico (. : - = + * # % @)' },
        { value: 'katakana', label: 'Matrix Katakana' },
        { value: 'blocks', label: 'Bloques Unicode (░▒▓█)' },
        { value: 'binary', label: 'Binario (0 / 1)' },
      ],
    },
    {
      kind: 'select',
      key: 'colorMode',
      label: 'Fósforo / Color',
      options: [
        { value: 'matrix_green', label: 'Verde Matrix CRT' },
        { value: 'amber_crt', label: 'Ámbar Terminal' },
        { value: 'cyber_cyan', label: 'Cian Eléctrico' },
        { value: 'true_color', label: 'Color Original' },
      ],
    },
    {
      kind: 'select',
      key: 'revealMode',
      label: 'Animación de revelado',
      options: [
        { value: 'rain_lock', label: 'Lluvia Matrix que fija' },
        { value: 'scanline', label: 'Barrido CRT línea por línea' },
        { value: 'decrypt', label: 'Desencriptado aleatorio' },
      ],
    },
    {
      kind: 'slider',
      key: 'cols',
      label: 'Columnas (resolución)',
      min: 40,
      max: 124,
      step: 4,
    },
    {
      kind: 'slider',
      key: 'contrast',
      label: 'Contraste',
      min: 0.7,
      max: 1.9,
      step: 0.05,
      format: (v) => `${v.toFixed(2)}×`,
    },
    {
      kind: 'toggle',
      key: 'scanlines',
      label: 'Scanlines CRT',
    },
    {
      kind: 'toggle',
      key: 'invert',
      label: 'Invertir luminancia',
    },
  ],
  createRenderer: createAsciiRenderer,
};
