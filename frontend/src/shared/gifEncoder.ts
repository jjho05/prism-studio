/**
 * Zero-dependency animated GIF89a encoder (median-cut 256-color global palette + LZW + NETSCAPE2.0 loop).
 * Runs 100% locally in the browser with no external libraries, CDNs, or WASM.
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
}

interface ColorBox {
  pixels: Uint8Array; // packed RGB triplets (len % 3 === 0)
  rMin: number;
  rMax: number;
  gMin: number;
  gMax: number;
  bMin: number;
  bMax: number;
}

function makeBox(pixels: Uint8Array): ColorBox {
  let rMin = 255, rMax = 0, gMin = 255, gMax = 0, bMin = 255, bMax = 0;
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
  return { pixels, rMin, rMax, gMin, gMax, bMin, bMax };
}

function boxRange(box: ColorBox): number {
  const dr = box.rMax - box.rMin;
  const dg = box.gMax - box.gMin;
  const db = box.bMax - box.bMin;
  return dr >= dg && dr >= db ? dr : dg >= db ? dg : db;
}

function buildMedianCutPalette(samples: Uint8Array, maxColors = 256): Uint8Array {
  const count = Math.floor(samples.length / 3);
  if (count === 0) return new Uint8Array([0, 0, 0, 255, 255, 255]);

  const boxes: ColorBox[] = [makeBox(samples)];
  while (boxes.length < maxColors) {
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

    // Bucket-sort by dominant channel (0..255) for fast O(n) median split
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
      const left = target.pixels.slice(0, leftCount * 3);
      const right = target.pixels.slice(leftCount * 3);
      boxes.push(makeBox(left), makeBox(right));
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

  // Palette length must be a power of 2 between 2 and 256
  let palSize = 2;
  while (palSize < boxes.length && palSize < 256) palSize <<= 1;
  const palette = new Uint8Array(palSize * 3);
  for (let i = 0; i < boxes.length && i < palSize; i++) {
    const p = boxes[i].pixels;
    const m = Math.max(1, Math.floor(p.length / 3));
    let sr = 0, sg = 0, sb = 0;
    for (let j = 0; j < p.length; j += 3) {
      sr += p[j];
      sg += p[j + 1];
      sb += p[j + 2];
    }
    palette[i * 3] = Math.round(sr / m);
    palette[i * 3 + 1] = Math.round(sg / m);
    palette[i * 3 + 2] = Math.round(sb / m);
  }
  return palette;
}

function sampleFramesForPalette(frames: ReadonlyArray<Uint8ClampedArray>, maxSamples = 20000): Uint8Array {
  if (frames.length === 0) return new Uint8Array(0);
  // Sample evenly across up to 4 keyframes so global palette captures full reveal
  const pickCount = Math.min(4, frames.length);
  const picks: number[] = [];
  for (let k = 0; k < pickCount; k++) {
    picks.push(Math.round((k * (frames.length - 1)) / Math.max(1, pickCount - 1)));
  }
  const perFrame = Math.max(256, Math.floor(maxSamples / picks.length));
  const out: number[] = [];
  for (const idx of picks) {
    const rgba = frames[idx];
    const pxCount = Math.floor(rgba.length / 4);
    const step = Math.max(1, Math.floor(pxCount / perFrame));
    for (let p = 0; p < pxCount; p += step) {
      const o = p * 4;
      out.push(rgba[o], rgba[o + 1], rgba[o + 2]);
    }
  }
  return new Uint8Array(out);
}

function buildQuantizer(palette: Uint8Array): (r: number, g: number, b: number) => number {
  const n = Math.floor(palette.length / 3);
  const cache = new Int16Array(32768).fill(-1); // 5-5-5 RGB LUT for fast mapping
  return (r: number, g: number, b: number): number => {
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
      // Fast perceptual distance weights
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

class ByteWriter {
  private chunks: Uint8Array[] = [];
  private buf = new Uint8Array(4096);
  private pos = 0;

  writeByte(b: number): void {
    if (this.pos >= this.buf.length) {
      this.chunks.push(this.buf);
      this.buf = new Uint8Array(8192);
      this.pos = 0;
    }
    this.buf[this.pos++] = b & 0xff;
  }

  writeU16(v: number): void {
    this.writeByte(v & 0xff);
    this.writeByte((v >> 8) & 0xff);
  }

  writeAscii(s: string): void {
    for (let i = 0; i < s.length; i++) this.writeByte(s.charCodeAt(i));
  }

  writeBytes(arr: Uint8Array): void {
    for (let i = 0; i < arr.length; i++) this.writeByte(arr[i]);
  }

  toUint8Array(): Uint8Array {
    let total = this.pos;
    for (const c of this.chunks) total += c.length;
    const out = new Uint8Array(total);
    let off = 0;
    for (const c of this.chunks) {
      out.set(c, off);
      off += c.length;
    }
    out.set(this.buf.subarray(0, this.pos), off);
    return out;
  }
}

/**
 * GIF LZW encoder using an open-addressing hash table (12-bit max code = 4096 entries).
 */
function writeLzwData(out: ByteWriter, indices: Uint8Array, minCodeSize: number): void {
  const safeMin = Math.max(2, Math.min(8, minCodeSize));
  out.writeByte(safeMin);

  const clearCode = 1 << safeMin;
  const eoiCode = clearCode + 1;
  let codeSize = safeMin + 1;
  let nextCode = eoiCode + 1;

  const HASH_SIZE = 8192; // power of 2, load factor <= 0.5
  const hashKeys = new Int32Array(HASH_SIZE).fill(-1);
  const hashVals = new Int16Array(HASH_SIZE);

  let bitAcc = 0;
  let bitCount = 0;
  const subBlock = new Uint8Array(255);
  let subLen = 0;

  const flushSub = () => {
    if (subLen > 0) {
      out.writeByte(subLen);
      for (let i = 0; i < subLen; i++) out.writeByte(subBlock[i]);
      subLen = 0;
    }
  };

  const emit = (code: number, width: number) => {
    bitAcc |= code << bitCount;
    bitCount += width;
    while (bitCount >= 8) {
      subBlock[subLen++] = bitAcc & 0xff;
      bitAcc >>= 8;
      bitCount -= 8;
      if (subLen === 255) flushSub();
    }
  };

  const resetTable = () => {
    hashKeys.fill(-1);
    nextCode = eoiCode + 1;
    codeSize = safeMin + 1;
  };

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
          // GIF decoder trails encoder by 1 entry: bump width when inserting entry 2^codeSize
          if (nextCode === 1 << codeSize && codeSize < 12) {
            codeSize++;
          }
          nextCode++;
        } else {
          emit(clearCode, codeSize);
          resetTable();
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
  out.writeByte(0); // block terminator
}

/**
 * Pure synchronous GIF89a byte encoder (also directly unit-testable in Node).
 */
export function encodeGifBytes(opts: GifEncodeOptions): Uint8Array {
  const { width, height, frames, delayCs, loopCount = 0, maxColors = 256 } = opts;
  if (width <= 0 || height <= 0 || frames.length === 0) {
    throw new Error('Datos inválidos para generar GIF.');
  }

  const samples = sampleFramesForPalette(frames);
  const palette = buildMedianCutPalette(samples, Math.max(2, Math.min(256, maxColors)));
  const palColors = Math.floor(palette.length / 3);
  let colorBits = 1;
  while (1 << colorBits < palColors && colorBits < 8) colorBits++;
  const minCodeSize = Math.max(2, colorBits);

  const mapPixel = buildQuantizer(palette);
  const out = new ByteWriter();

  // Header
  out.writeAscii('GIF89a');
  // Logical Screen Descriptor
  out.writeU16(width);
  out.writeU16(height);
  out.writeByte(0x80 | ((colorBits - 1) << 4) | (colorBits - 1)); // global color table flag + size
  out.writeByte(0); // background color index
  out.writeByte(0); // pixel aspect ratio

  // Global Color Table
  out.writeBytes(palette);

  // NETSCAPE 2.0 looping application extension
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
    const rgba = frames[f];
    for (let i = 0; i < pxCount; i++) {
      const o = i * 4;
      indices[i] = mapPixel(rgba[o], rgba[o + 1], rgba[o + 2]);
    }

    // Graphic Control Extension
    out.writeByte(0x21);
    out.writeByte(0xf9);
    out.writeByte(4);
    out.writeByte(0x04); // disposal method = do not dispose
    out.writeU16(safeDelay);
    out.writeByte(0);
    out.writeByte(0);

    // Image Descriptor
    out.writeByte(0x2c);
    out.writeU16(0);
    out.writeU16(0);
    out.writeU16(width);
    out.writeU16(height);
    out.writeByte(0); // no local color table

    writeLzwData(out, indices, minCodeSize);
  }

  out.writeByte(0x3b); // trailer
  return out.toUint8Array();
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
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('No se pudo inicializar el canvas para GIF.');

  const frames: Uint8ClampedArray[] = [];
  for (let i = 0; i < totalFrames; i++) {
    if (shouldAbort?.()) throw new Error('Exportación cancelada.');
    const t = totalFrames <= 1 ? durationSec : (i / (totalFrames - 1)) * durationSec;
    renderFrame(i, t);
    const img = ctx.getImageData(0, 0, width, height);
    frames.push(new Uint8ClampedArray(img.data));
    const pct = Math.round(((i + 1) / totalFrames) * 65);
    onProgress?.(pct, `Capturando cuadro ${i + 1}/${totalFrames}…`);
    if (i % 2 === 1) {
      await new Promise((r) => window.setTimeout(r, 0));
    }
  }

  if (shouldAbort?.()) throw new Error('Exportación cancelada.');
  onProgress?.(78, 'Cuantizando paleta y comprimiendo GIF…');
  await new Promise((r) => window.setTimeout(r, 0));

  const delayCs = Math.max(4, Math.round((durationSec / Math.max(1, totalFrames - 1)) * 100));
  const bytes = encodeGifBytes({ width, height, frames, delayCs, loopCount: 0, maxColors: 256 });
  onProgress?.(100, 'GIF listo.');
  return new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
    type: 'image/gif',
  });
}
