/**
 * Zero-dependency animated GIF89a encoder (median-cut 256-color global palette + LZW + NETSCAPE2.0 loop).
 * Runs 100% locally in an inline Blob Web Worker (with synchronous fallback) so index.html stays
 * single-file portable and the main UI thread never freezes during palette quantization or LZW.
 */

export interface GifEncodeFrame {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
}

export interface GifEncodeOptions {
  width: number;
  height: number;
  frames: ReadonlyArray<Uint8ClampedArray>;
  /** Frame delay in centiseconds (1/100 s). e.g. 8 = 80 ms ≈ 12.5 fps */
  delayCs: number;
  /** 0 = loop forever */
  loopCount?: number;
  maxColors?: number;
  onProgress?: (pct: number) => void;
}

/**
 * Self-contained encoder kernel with NO external references and NO class-field syntax
 * so Vite/esbuild-bundled `encodeGifKernel.toString()` executes identically inside a Blob Worker.
 */
export function encodeGifKernel(opts: {
  width: number;
  height: number;
  frames: Array<Uint8ClampedArray | null>;
  delayCs: number;
  loopCount: number;
  maxColors: number;
  shouldAbort?: () => boolean;
  onProgress?: (pct: number) => void;
}): Uint8Array {
  const width = opts.width;
  const height = opts.height;
  const frames = opts.frames;
  const delayCs = opts.delayCs;
  const loopCount = opts.loopCount;
  const maxColors = opts.maxColors;
  const shouldAbort = opts.shouldAbort;
  const onProgress = opts.onProgress;

  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    width > 65535 ||
    height > 65535 ||
    frames.length === 0 ||
    !Number.isFinite(delayCs)
  ) {
    throw new Error('Datos inválidos para generar GIF.');
  }

  function makeBox(pixels: Uint8Array) {
    let rMin = 255;
    let rMax = 0;
    let gMin = 255;
    let gMax = 0;
    let bMin = 255;
    let bMax = 0;
    for (let i = 0; i < pixels.length; i += 3) {
      const r = pixels[i];
      const g = pixels[i + 1];
      const b = pixels[i + 2];
      if (r < rMin) rMin = r;
      if (r > rMax) rMax = r;
      if (g < gMin) gMin = g;
      if (g > gMax) gMax = g;
      if (b < bMin) bMin = b;
      if (b > bMax) bMax = b;
    }
    return { pixels: pixels, rMin: rMin, rMax: rMax, gMin: gMin, gMax: gMax, bMin: bMin, bMax: bMax };
  }

  function boxRange(box: { rMin: number; rMax: number; gMin: number; gMax: number; bMin: number; bMax: number }): number {
    const dr = box.rMax - box.rMin;
    const dg = box.gMax - box.gMin;
    const db = box.bMax - box.bMin;
    return dr >= dg && dr >= db ? dr : dg >= db ? dg : db;
  }

  function buildMedianCutPalette(samples: Uint8Array, colorsLimit: number): { palette: Uint8Array; activeCount: number } {
    const count = Math.floor(samples.length / 3);
    if (count === 0) return { palette: new Uint8Array([0, 0, 0, 255, 255, 255]), activeCount: 2 };

    const boxes = [makeBox(samples)];
    while (boxes.length < colorsLimit) {
      let bestIdx = -1;
      let bestScore = -1;
      for (let i = 0; i < boxes.length; i++) {
        const b = boxes[i];
        if (b.pixels.length < 6) continue;
        const range = boxRange(b);
        if (range === 0) continue;
        const score = range * Math.sqrt(b.pixels.length / 3);
        if (score > bestScore) {
          bestScore = score;
          bestIdx = i;
        }
      }
      if (bestIdx < 0) break;

      const target = boxes.splice(bestIdx, 1)[0];
      const dr = target.rMax - target.rMin;
      const dg = target.gMax - target.gMin;
      const db = target.bMax - target.bMin;
      const ch = dr >= dg && dr >= db ? 0 : dg >= db ? 1 : 2;
      const n = Math.floor(target.pixels.length / 3);

      const hist = new Uint32Array(256);
      for (let i = 0; i < target.pixels.length; i += 3) {
        hist[target.pixels[i + ch]]++;
      }
      const half = n >> 1;
      let acc = 0;
      let splitVal = 127;
      for (let v = 0; v < 256; v++) {
        acc += hist[v];
        if (acc >= half) {
          splitVal = v;
          break;
        }
      }

      let leftCount = 0;
      for (let i = 0; i < target.pixels.length; i += 3) {
        if (target.pixels[i + ch] <= splitVal) leftCount++;
      }
      if (leftCount === 0 || leftCount === n) {
        leftCount = n >> 1;
        boxes.push(
          makeBox(target.pixels.slice(0, leftCount * 3)),
          makeBox(target.pixels.slice(leftCount * 3)),
        );
        continue;
      }

      const left = new Uint8Array(leftCount * 3);
      const right = new Uint8Array((n - leftCount) * 3);
      let li = 0;
      let ri = 0;
      for (let i = 0; i < target.pixels.length; i += 3) {
        if (target.pixels[i + ch] <= splitVal) {
          left[li++] = target.pixels[i];
          left[li++] = target.pixels[i + 1];
          left[li++] = target.pixels[i + 2];
        } else {
          right[ri++] = target.pixels[i];
          right[ri++] = target.pixels[i + 1];
          right[ri++] = target.pixels[i + 2];
        }
      }
      boxes.push(makeBox(left), makeBox(right));
    }

    let palSize = 2;
    while (palSize < boxes.length && palSize < 256) palSize <<= 1;
    const palette = new Uint8Array(palSize * 3);
    const activePalLen = Math.min(palSize, boxes.length);
    for (let i = 0; i < activePalLen; i++) {
      const p = boxes[i].pixels;
      const m = Math.max(1, Math.floor(p.length / 3));
      let sr = 0;
      let sg = 0;
      let sb = 0;
      for (let j = 0; j < p.length; j += 3) {
        sr += p[j];
        sg += p[j + 1];
        sb += p[j + 2];
      }
      palette[i * 3] = Math.round(sr / m);
      palette[i * 3 + 1] = Math.round(sg / m);
      palette[i * 3 + 2] = Math.round(sb / m);
    }
    return { palette: palette, activeCount: Math.max(1, activePalLen) };
  }

  function sampleFramesForPalette(maxSamples: number): Uint8Array {
    const pickCount = Math.min(4, frames.length);
    const picks: number[] = [];
    for (let k = 0; k < pickCount; k++) {
      picks.push(Math.round((k * (frames.length - 1)) / Math.max(1, pickCount - 1)));
    }
    const perFrame = Math.max(256, Math.floor(maxSamples / picks.length));
    const out: number[] = [];
    for (let pi = 0; pi < picks.length; pi++) {
      const rgba = frames[picks[pi]];
      if (!rgba) continue;
      const pxCount = Math.floor(rgba.length / 4);
      const step = Math.max(1, Math.floor(pxCount / perFrame));
      for (let p = 0; p < pxCount; p += step) {
        const o = p * 4;
        out.push(rgba[o], rgba[o + 1], rgba[o + 2]);
      }
    }
    return new Uint8Array(out);
  }

  function buildQuantizer(palette: Uint8Array, activeCount: number) {
    const n = Math.max(1, Math.min(Math.floor(palette.length / 3), activeCount));
    const cache = new Int16Array(32768).fill(-1);
    return function mapColor(r: number, g: number, b: number): number {
      const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      const hit = cache[key];
      if (hit >= 0) return hit;
      let best = 0;
      let bestDist = Infinity;
      for (let i = 0; i < n; i++) {
        const o = i * 3;
        const dr = r - palette[o];
        const dg = g - palette[o + 1];
        const db = b - palette[o + 2];
        const dist = dr * dr * 3 + dg * dg * 4 + db * db * 2;
        if (dist < bestDist) {
          bestDist = dist;
          best = i;
          if (dist === 0) break;
        }
      }
      cache[key] = best;
      return best;
    };
  }

  function createWriter() {
    const chunks: Uint8Array[] = [];
    let buf = new Uint8Array(4096);
    let pos = 0;

    function writeByte(b: number): void {
      if (pos >= buf.length) {
        chunks.push(buf);
        buf = new Uint8Array(8192);
        pos = 0;
      }
      buf[pos++] = b & 0xff;
    }

    return {
      writeByte: writeByte,
      writeU16: function (v: number): void {
        writeByte(v & 0xff);
        writeByte((v >> 8) & 0xff);
      },
      writeAscii: function (s: string): void {
        for (let i = 0; i < s.length; i++) writeByte(s.charCodeAt(i));
      },
      writeBytes: function (arr: Uint8Array): void {
        for (let i = 0; i < arr.length; i++) writeByte(arr[i]);
      },
      toUint8Array: function (): Uint8Array {
        let total = pos;
        for (let i = 0; i < chunks.length; i++) total += chunks[i].length;
        const out = new Uint8Array(total);
        let off = 0;
        for (let i = 0; i < chunks.length; i++) {
          out.set(chunks[i], off);
          off += chunks[i].length;
        }
        out.set(buf.subarray(0, pos), off);
        return out;
      },
    };
  }

  function writeLzwData(
    out: ReturnType<typeof createWriter>,
    indices: Uint8Array,
    minCodeSize: number,
  ): void {
    const safeMin = Math.max(2, Math.min(8, minCodeSize));
    out.writeByte(safeMin);

    const clearCode = 1 << safeMin;
    const eoiCode = clearCode + 1;
    let codeSize = safeMin + 1;
    let nextCode = eoiCode + 1;

    const HASH_SIZE = 8192;
    const hashKeys = new Int32Array(HASH_SIZE).fill(-1);
    const hashVals = new Int16Array(HASH_SIZE);

    let bitAcc = 0;
    let bitCount = 0;
    const subBlock = new Uint8Array(255);
    let subLen = 0;

    function flushSub(): void {
      if (subLen > 0) {
        out.writeByte(subLen);
        for (let i = 0; i < subLen; i++) out.writeByte(subBlock[i]);
        subLen = 0;
      }
    }

    function emit(code: number, widthBits: number): void {
      bitAcc |= code << bitCount;
      bitCount += widthBits;
      while (bitCount >= 8) {
        subBlock[subLen++] = bitAcc & 0xff;
        bitAcc >>= 8;
        bitCount -= 8;
        if (subLen === 255) flushSub();
      }
    }

    emit(clearCode, codeSize);

    if (indices.length > 0) {
      let prefix = indices[0];
      for (let i = 1; i < indices.length; i++) {
        const k = indices[i];
        const key = (prefix << 8) | k;
        let h = ((key * 2654435761) >>> 19) & (HASH_SIZE - 1);
        let found = -1;
        while (hashKeys[h] !== -1) {
          if (hashKeys[h] === key) {
            found = hashVals[h];
            break;
          }
          h = (h + 1) & (HASH_SIZE - 1);
        }

        if (found >= 0) {
          prefix = found;
        } else {
          emit(prefix, codeSize);
          if (nextCode < 4096) {
            hashKeys[h] = key;
            hashVals[h] = nextCode;
            if (nextCode === 1 << codeSize && codeSize < 12) {
              codeSize++;
            }
            nextCode++;
          } else {
            emit(clearCode, codeSize);
            hashKeys.fill(-1);
            nextCode = eoiCode + 1;
            codeSize = safeMin + 1;
          }
          prefix = k;
        }
      }
      emit(prefix, codeSize);
    }

    emit(eoiCode, codeSize);
    if (bitCount > 0) {
      subBlock[subLen++] = bitAcc & 0xff;
    }
    flushSub();
    out.writeByte(0);
  }

  const samples = sampleFramesForPalette(20000);
  const palInfo = buildMedianCutPalette(samples, Math.max(2, Math.min(256, maxColors)));
  const palette = palInfo.palette;
  const palColors = Math.floor(palette.length / 3);
  let colorBits = 1;
  while (1 << colorBits < palColors && colorBits < 8) colorBits++;
  const minCodeSize = Math.max(2, colorBits);

  const mapPixel = buildQuantizer(palette, palInfo.activeCount);
  const out = createWriter();

  out.writeAscii('GIF89a');
  out.writeU16(width);
  out.writeU16(height);
  out.writeByte(0x80 | ((colorBits - 1) << 4) | (colorBits - 1));
  out.writeByte(0);
  out.writeByte(0);
  out.writeBytes(palette);

  if (frames.length > 1) {
    out.writeByte(0x21);
    out.writeByte(0xff);
    out.writeByte(11);
    out.writeAscii('NETSCAPE2.0');
    out.writeByte(3);
    out.writeByte(1);
    out.writeU16(loopCount);
    out.writeByte(0);
  }

  const pxCount = width * height;
  const indices = new Uint8Array(pxCount);
  const safeDelay = Math.max(2, Math.min(65535, Math.round(delayCs)));

  for (let f = 0; f < frames.length; f++) {
    if (shouldAbort && shouldAbort()) {
      throw new Error('Exportación cancelada.');
    }
    const rgba = frames[f];
    if (!rgba) continue;
    if (rgba.length < pxCount * 4) {
      throw new Error('Dimensiones de frame RGBA inválidas para GIF.');
    }
    for (let i = 0; i < pxCount; i++) {
      const o = i * 4;
      indices[i] = mapPixel(rgba[o], rgba[o + 1], rgba[o + 2]);
    }
    // Release raw RGBA frame buffer immediately once quantized so peak memory drops during LZW
    frames[f] = null;

    out.writeByte(0x21);
    out.writeByte(0xf9);
    out.writeByte(4);
    out.writeByte(0x04);
    out.writeU16(safeDelay);
    out.writeByte(0);
    out.writeByte(0);

    out.writeByte(0x2c);
    out.writeU16(0);
    out.writeU16(0);
    out.writeU16(width);
    out.writeU16(height);
    out.writeByte(0);

    writeLzwData(out, indices, minCodeSize);
    if (onProgress) onProgress(Math.round(((f + 1) / frames.length) * 100));
  }

  out.writeByte(0x3b);
  return out.toUint8Array();
}

/**
 * Pure synchronous GIF89a byte encoder (also directly unit-testable in Node).
 */
export function encodeGifBytes(opts: GifEncodeOptions): Uint8Array {
  return encodeGifKernel({
    width: opts.width,
    height: opts.height,
    frames: opts.frames.slice(),
    delayCs: opts.delayCs,
    loopCount: opts.loopCount ?? 0,
    maxColors: opts.maxColors ?? 256,
    onProgress: opts.onProgress,
  });
}

async function encodeGifInWorker(opts: {
  width: number;
  height: number;
  frames: Uint8ClampedArray[];
  delayCs: number;
  loopCount: number;
  maxColors: number;
  shouldAbort?: () => boolean;
  onProgress?: (pct: number) => void;
}): Promise<Uint8Array> {
  if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
    return encodeGifKernel(opts);
  }
  const workerSource = `
const encodeGifKernel = ${encodeGifKernel.toString()};
self.onmessage = function (ev) {
  const m = ev.data;
  try {
    const bytes = encodeGifKernel({
      width: m.width,
      height: m.height,
      frames: m.buffers.map(function (b) { return new Uint8ClampedArray(b); }),
      delayCs: m.delayCs,
      loopCount: m.loopCount,
      maxColors: m.maxColors,
      onProgress: function (pct) { self.postMessage({ type: 'progress', pct: pct }); },
    });
    m.buffers.length = 0;
    self.postMessage({ type: 'done', bytes: bytes.buffer }, [bytes.buffer]);
  } catch (err) {
    self.postMessage({ type: 'error', message: err && err.message ? err.message : 'Error codificando GIF.' });
  }
};
self.postMessage({ type: 'ready' });`;

  let workerUrl = '';
  let worker: Worker | null = null;
  let abortPoll: number | null = null;
  try {
    workerUrl = URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }));
    worker = new Worker(workerUrl);
  } catch {
    if (workerUrl) URL.revokeObjectURL(workerUrl);
    return encodeGifKernel(opts);
  }

  return new Promise<Uint8Array>((resolve, reject) => {
    let transferred = false;
    const cleanup = () => {
      if (abortPoll !== null) {
        window.clearInterval(abortPoll);
        abortPoll = null;
      }
      if (worker) {
        worker.onmessage = null;
        worker.onerror = null;
        worker.terminate();
        worker = null;
      }
      if (workerUrl) {
        URL.revokeObjectURL(workerUrl);
        workerUrl = '';
      }
    };

    const sendFrames = () => {
      if (!worker || transferred) return;
      transferred = true;
      // Zero-copy transfer of frame RGBA buffers to worker, releasing main-thread references immediately
      const buffers: ArrayBuffer[] = [];
      try {
        for (let i = 0; i < opts.frames.length; i++) {
          const view = opts.frames[i];
          const copyable =
            view.byteOffset === 0 && view.byteLength === view.buffer.byteLength
              ? (view.buffer as ArrayBuffer)
              : view.slice().buffer;
          buffers.push(copyable);
        }
        worker.postMessage(
          {
            width: opts.width,
            height: opts.height,
            buffers,
            delayCs: opts.delayCs,
            loopCount: opts.loopCount,
            maxColors: opts.maxColors,
          },
          buffers,
        );
        opts.frames.length = 0;
      } catch (err) {
        cleanup();
        reject(err instanceof Error ? err : new Error('Error enviando cuadros al Worker GIF.'));
      }
    };

    if (opts.shouldAbort) {
      abortPoll = window.setInterval(() => {
        if (opts.shouldAbort?.()) {
          cleanup();
          reject(new Error('Exportación cancelada.'));
        }
      }, 120);
    }

    worker!.onmessage = (ev: MessageEvent) => {
      const data = ev.data as { type: string; pct?: number; bytes?: ArrayBuffer; message?: string };
      if (data.type === 'ready') {
        sendFrames();
        return;
      }
      if (data.type === 'progress') {
        opts.onProgress?.(data.pct ?? 0);
        return;
      }
      if (data.type === 'done' && data.bytes) {
        cleanup();
        resolve(new Uint8Array(data.bytes));
        return;
      }
      if (data.type === 'error') {
        cleanup();
        reject(new Error(data.message || 'Error codificando GIF.'));
      }
    };
    worker!.onerror = () => {
      const aborted = Boolean(opts.shouldAbort?.());
      cleanup();
      if (aborted) {
        reject(new Error('Exportación cancelada.'));
        return;
      }
      if (!transferred) {
        try {
          resolve(encodeGifKernel(opts));
        } catch (err) {
          reject(err instanceof Error ? err : new Error('Error codificando GIF.'));
        }
        return;
      }
      reject(new Error('Error en el Worker de codificación GIF.'));
    };
  });
}

export function computeGifBox(
  width: number,
  height: number,
  maxSide = 540,
): { width: number; height: number } {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const scale = Math.min(1, maxSide / Math.max(safeW, safeH));
  const w = Math.max(2, Math.round((safeW * scale) / 2) * 2);
  const h = Math.max(2, Math.round((safeH * scale) / 2) * 2);
  return { width: w, height: h };
}

export async function exportAnimatedGifPipeline(opts: {
  width: number;
  height: number;
  totalFrames: number;
  durationSec: number;
  canvas: HTMLCanvasElement;
  renderFrame: (frameIndex: number, timeSec: number) => void;
  shouldAbort?: () => boolean;
  onProgress?: (pct: number, msg: string) => void;
}): Promise<Blob> {
  const { width, height, totalFrames, durationSec, canvas, renderFrame, shouldAbort, onProgress } = opts;
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    width > 65535 ||
    height > 65535
  ) {
    throw new Error('Dimensiones inválidas para generar GIF.');
  }
  if (!Number.isInteger(totalFrames) || totalFrames < 1) {
    throw new Error('Número de cuadros inválido para generar GIF.');
  }
  if (!Number.isFinite(durationSec) || durationSec <= 0) {
    throw new Error('Duración inválida para generar GIF.');
  }
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('No se pudo inicializar el canvas para GIF.');

  const frames: Uint8ClampedArray[] = [];
  for (let i = 0; i < totalFrames; i++) {
    if (shouldAbort?.()) throw new Error('Exportación cancelada.');
    const t = totalFrames <= 1 ? durationSec : (i / (totalFrames - 1)) * durationSec;
    renderFrame(i, t);
    const img = ctx.getImageData(0, 0, width, height);
    frames.push(img.data);
    const pct = Math.round(((i + 1) / totalFrames) * 60);
    onProgress?.(pct, `Capturando cuadro ${i + 1}/${totalFrames}…`);
    if (i % 2 === 1) {
      await new Promise((r) => window.setTimeout(r, 0));
    }
  }

  if (shouldAbort?.()) throw new Error('Exportación cancelada.');
  onProgress?.(64, 'Cuantizando paleta y comprimiendo GIF…');

  const delayCs = Math.max(4, Math.round((durationSec / Math.max(1, totalFrames - 1)) * 100));
  const bytes = await encodeGifInWorker({
    width,
    height,
    frames,
    delayCs,
    loopCount: 0,
    maxColors: 256,
    shouldAbort,
    onProgress: (p) => onProgress?.(64 + Math.round(p * 0.36), `Comprimiendo GIF ${p}%…`),
  });
  if (shouldAbort?.()) throw new Error('Exportación cancelada.');
  onProgress?.(100, 'GIF listo.');
  return new Blob([bytes as Uint8Array<ArrayBuffer>], {
    type: 'image/gif',
  });
}
