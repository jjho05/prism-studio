import { PRISM_CORE_WASM_B64 } from './prismCoreBytes';

interface PrismWasmExports {
  memory: WebAssembly.Memory;
  wasm_alloc: (size: number, align: number) => number;
  wasm_dealloc: (ptr: number, size: number, align: number) => void;
  stringart_solve_greedy: (
    residualPtr: number,
    residualLen: number,
    strideW: number,
    nailsXyPtr: number,
    nailsCount: number,
    maxLines: number,
    minDist: number,
    subtractAmt: number,
    startNail: number,
    solverMode: number,
    outPairsPtr: number,
    outPairsCap: number,
  ) => number;
  dither_quantize_rgb: (
    rgbPtr: number,
    width: number,
    height: number,
    palPtr: number,
    palLen: number,
    method: number,
    grainStrength: number,
    outPtr: number,
  ) => number;
  dither_quantize_ramp: (
    valsPtr: number,
    width: number,
    height: number,
    levelsPtr: number,
    levelsLen: number,
    method: number,
    outPtr: number,
  ) => number;
  fft_radix2: (rePtr: number, imPtr: number, n: number, inverse: number) => number;
  detect_bpm: (monoPtr: number, monoLen: number, fs: number) => number;
  yin_detect_pitch: (
    framePtr: number,
    frameLen: number,
    startIdx: number,
    winSize: number,
    fs: number,
    minHz: number,
    maxHz: number,
    threshold: number,
    outPtr: number,
  ) => number;
  paint_error_buf: (targetPtr: number, simPtr: number, pixelCount: number, outErrPtr: number) => number;
  paint_gradient_field: (
    rawLumPtr: number,
    w: number,
    h: number,
    outMagPtr: number,
    outTanPtr: number,
  ) => number;
  paint_nn_order: (
    nxPtr: number,
    nyPtr: number,
    x1Ptr: number,
    y1Ptr: number,
    count: number,
    startX: number,
    startY: number,
    outOrderPtr: number,
  ) => number;
}

let cachedExports: PrismWasmExports | null = null;
let initPromise: Promise<PrismWasmExports | null> | null = null;
let initFailed = false;

function decodeBase64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function isPrismWasmExports(obj: unknown): obj is PrismWasmExports {
  if (!obj || typeof obj !== 'object') return false;
  const rec = obj as Record<string, unknown>;
  return (
    rec.memory instanceof WebAssembly.Memory &&
    typeof rec.wasm_alloc === 'function' &&
    typeof rec.wasm_dealloc === 'function' &&
    typeof rec.stringart_solve_greedy === 'function' &&
    typeof rec.dither_quantize_rgb === 'function' &&
    typeof rec.dither_quantize_ramp === 'function' &&
    typeof rec.fft_radix2 === 'function' &&
    typeof rec.detect_bpm === 'function' &&
    typeof rec.yin_detect_pitch === 'function' &&
    typeof rec.paint_error_buf === 'function' &&
    typeof rec.paint_gradient_field === 'function' &&
    typeof rec.paint_nn_order === 'function'
  );
}

/**
 * Lazily instantiates the embedded zero-dependency Rust/WASM compute core.
 * Safe on file://, GitHub Pages, and localhost; falls back silently to TS if unavailable.
 */
export function initPrismCore(): Promise<PrismWasmExports | null> {
  if (cachedExports) return Promise.resolve(cachedExports);
  if (initFailed) return Promise.resolve(null);
  if (initPromise) return initPromise;
  if (typeof WebAssembly === 'undefined' || typeof atob === 'undefined') {
    initFailed = true;
    return Promise.resolve(null);
  }
  initPromise = (async () => {
    try {
      const bytes = decodeBase64ToBytes(PRISM_CORE_WASM_B64);
      const { instance } = await WebAssembly.instantiate(bytes as BufferSource, {});
      if (isPrismWasmExports(instance.exports)) {
        cachedExports = instance.exports;
        return cachedExports;
      }
      initFailed = true;
      return null;
    } catch {
      initFailed = true;
      return null;
    }
  })();
  return initPromise;
}

export function getPrismCore(): PrismWasmExports | null {
  return cachedExports;
}

export function isPrismCoreReady(): boolean {
  return cachedExports !== null;
}

function freeAll(wasm: PrismWasmExports, allocs: Array<[number, number, number]>): void {
  for (let i = allocs.length - 1; i >= 0; i--) {
    const [ptr, size, align] = allocs[i];
    if (ptr !== 0 && size > 0) {
      wasm.wasm_dealloc(ptr, size, align);
    }
  }
}

export function wasmStringArtGreedy(opts: {
  residual: Float32Array;
  strideW: number;
  nails: ReadonlyArray<{ x: number; y: number }>;
  maxLines: number;
  minDist: number;
  subtractAmt: number;
  startNail: number;
  isSumMode: boolean;
}): Int32Array | null {
  const wasm = cachedExports;
  if (!wasm || opts.nails.length < 3 || opts.maxLines <= 0) return null;

  const resBytes = opts.residual.length * 4;
  const nailsBytes = opts.nails.length * 2 * 4;
  const outBytes = opts.maxLines * 2 * 4;
  const allocs: Array<[number, number, number]> = [];
  try {
    const resPtr = wasm.wasm_alloc(resBytes, 4);
    if (!resPtr) return null;
    allocs.push([resPtr, resBytes, 4]);

    const nailsPtr = wasm.wasm_alloc(nailsBytes, 4);
    if (!nailsPtr) return null;
    allocs.push([nailsPtr, nailsBytes, 4]);

    const outPtr = wasm.wasm_alloc(outBytes, 4);
    if (!outPtr) return null;
    allocs.push([outPtr, outBytes, 4]);

    // Populate views AFTER all allocations so memory.grow() cannot detach them.
    new Float32Array(wasm.memory.buffer, resPtr, opts.residual.length).set(opts.residual);
    const nailsView = new Int32Array(wasm.memory.buffer, nailsPtr, opts.nails.length * 2);
    for (let i = 0; i < opts.nails.length; i++) {
      nailsView[i * 2] = opts.nails[i].x | 0;
      nailsView[i * 2 + 1] = opts.nails[i].y | 0;
    }

    const emitted = wasm.stringart_solve_greedy(
      resPtr,
      opts.residual.length,
      opts.strideW,
      nailsPtr,
      opts.nails.length,
      opts.maxLines,
      opts.minDist,
      opts.subtractAmt,
      opts.startNail,
      opts.isSumMode ? 1 : 0,
      outPtr,
      opts.maxLines,
    );

    // Re-create views AFTER call in case Rust Vec growth resized WASM memory.
    opts.residual.set(new Float32Array(wasm.memory.buffer, resPtr, opts.residual.length));
    const pairs = new Int32Array(emitted * 2);
    if (emitted > 0) {
      pairs.set(new Int32Array(wasm.memory.buffer, outPtr, emitted * 2));
    }
    return pairs;
  } catch {
    return null;
  } finally {
    freeAll(wasm, allocs);
  }
}

export function wasmQuantizeRgbPalette(opts: {
  rgb: Float32Array;
  width: number;
  height: number;
  palette: ReadonlyArray<[number, number, number]>;
  methodCode: 0 | 1 | 2 | 3;
  grainStrength: number;
}): Uint8Array | null {
  const wasm = cachedExports;
  if (!wasm || opts.palette.length === 0) return null;

  const n = opts.width * opts.height;
  const rgbBytes = n * 3 * 4;
  const palBytes = opts.palette.length * 3 * 4;
  const outBytes = n;
  const allocs: Array<[number, number, number]> = [];
  try {
    const rgbPtr = wasm.wasm_alloc(rgbBytes, 4);
    if (!rgbPtr) return null;
    allocs.push([rgbPtr, rgbBytes, 4]);

    const palPtr = wasm.wasm_alloc(palBytes, 4);
    if (!palPtr) return null;
    allocs.push([palPtr, palBytes, 4]);

    const outPtr = wasm.wasm_alloc(outBytes, 1);
    if (!outPtr) return null;
    allocs.push([outPtr, outBytes, 1]);

    new Float32Array(wasm.memory.buffer, rgbPtr, n * 3).set(opts.rgb.subarray(0, n * 3));
    const palView = new Float32Array(wasm.memory.buffer, palPtr, opts.palette.length * 3);
    for (let i = 0; i < opts.palette.length; i++) {
      palView[i * 3] = opts.palette[i][0];
      palView[i * 3 + 1] = opts.palette[i][1];
      palView[i * 3 + 2] = opts.palette[i][2];
    }

    const ok = wasm.dither_quantize_rgb(
      rgbPtr,
      opts.width,
      opts.height,
      palPtr,
      opts.palette.length,
      opts.methodCode,
      opts.grainStrength,
      outPtr,
    );
    if (ok !== 1) return null;
    return new Uint8Array(wasm.memory.buffer, outPtr, n).slice();
  } catch {
    return null;
  } finally {
    freeAll(wasm, allocs);
  }
}

export function wasmQuantizeScalarRamp(opts: {
  values: Float32Array;
  width: number;
  height: number;
  levels: ReadonlyArray<number>;
  methodCode: 0 | 1 | 2 | 3;
}): Uint8Array | null {
  const wasm = cachedExports;
  if (!wasm || opts.levels.length === 0) return null;

  const n = opts.width * opts.height;
  const valBytes = n * 4;
  const lvBytes = opts.levels.length * 4;
  const outBytes = n;
  const allocs: Array<[number, number, number]> = [];
  try {
    const valPtr = wasm.wasm_alloc(valBytes, 4);
    if (!valPtr) return null;
    allocs.push([valPtr, valBytes, 4]);

    const lvPtr = wasm.wasm_alloc(lvBytes, 4);
    if (!lvPtr) return null;
    allocs.push([lvPtr, lvBytes, 4]);

    const outPtr = wasm.wasm_alloc(outBytes, 1);
    if (!outPtr) return null;
    allocs.push([outPtr, outBytes, 1]);

    new Float32Array(wasm.memory.buffer, valPtr, n).set(opts.values.subarray(0, n));
    const lvView = new Float32Array(wasm.memory.buffer, lvPtr, opts.levels.length);
    for (let i = 0; i < opts.levels.length; i++) lvView[i] = opts.levels[i];

    const ok = wasm.dither_quantize_ramp(
      valPtr,
      opts.width,
      opts.height,
      lvPtr,
      opts.levels.length,
      opts.methodCode,
      outPtr,
    );
    if (ok !== 1) return null;
    return new Uint8Array(wasm.memory.buffer, outPtr, n).slice();
  } catch {
    return null;
  } finally {
    freeAll(wasm, allocs);
  }
}

export function wasmFftRadix2(re: Float64Array, im: Float64Array, inverse: boolean): boolean {
  const wasm = cachedExports;
  const n = re.length;
  if (!wasm || n < 2 || im.length !== n) return false;

  const bytes = n * 8;
  const allocs: Array<[number, number, number]> = [];
  try {
    const rePtr = wasm.wasm_alloc(bytes, 8);
    if (!rePtr) return false;
    allocs.push([rePtr, bytes, 8]);

    const imPtr = wasm.wasm_alloc(bytes, 8);
    if (!imPtr) return false;
    allocs.push([imPtr, bytes, 8]);

    new Float64Array(wasm.memory.buffer, rePtr, n).set(re);
    new Float64Array(wasm.memory.buffer, imPtr, n).set(im);

    const ok = wasm.fft_radix2(rePtr, imPtr, n, inverse ? 1 : 0);
    if (ok !== 1) return false;

    re.set(new Float64Array(wasm.memory.buffer, rePtr, n));
    im.set(new Float64Array(wasm.memory.buffer, imPtr, n));
    return true;
  } catch {
    return false;
  } finally {
    freeAll(wasm, allocs);
  }
}

export function wasmDetectBpm(mono: Float32Array, fs: number): number | null {
  const wasm = cachedExports;
  if (!wasm || mono.length === 0) return null;

  const bytes = mono.length * 4;
  const allocs: Array<[number, number, number]> = [];
  try {
    const ptr = wasm.wasm_alloc(bytes, 4);
    if (!ptr) return null;
    allocs.push([ptr, bytes, 4]);
    new Float32Array(wasm.memory.buffer, ptr, mono.length).set(mono);
    return wasm.detect_bpm(ptr, mono.length, fs);
  } catch {
    return null;
  } finally {
    freeAll(wasm, allocs);
  }
}

export function wasmEstimatePitchYin(
  frame: Float32Array,
  startIdx: number,
  winSize: number,
  fs: number,
  minHz: number,
  maxHz: number,
  threshold: number,
): { detected: boolean; pitch: { hz: number; clarity: number; rms: number } | null } | null {
  const wasm = cachedExports;
  if (!wasm || frame.length === 0) return null;

  const sliceStart = Math.max(0, startIdx);
  const needed = winSize * 2 + 2;
  if (sliceStart + winSize * 2 >= frame.length) {
    return { detected: false, pitch: null };
  }
  const subLen = Math.min(frame.length - sliceStart, needed);
  const inBytes = subLen * 4;
  const outBytes = 3 * 4;
  const allocs: Array<[number, number, number]> = [];
  try {
    const inPtr = wasm.wasm_alloc(inBytes, 4);
    if (!inPtr) return null;
    allocs.push([inPtr, inBytes, 4]);

    const outPtr = wasm.wasm_alloc(outBytes, 4);
    if (!outPtr) return null;
    allocs.push([outPtr, outBytes, 4]);

    new Float32Array(wasm.memory.buffer, inPtr, subLen).set(
      frame.subarray(sliceStart, sliceStart + subLen),
    );
    const ok = wasm.yin_detect_pitch(inPtr, subLen, 0, winSize, fs, minHz, maxHz, threshold, outPtr);
    if (ok !== 1) return { detected: false, pitch: null };
    const res = new Float32Array(wasm.memory.buffer, outPtr, 3);
    return { detected: true, pitch: { hz: res[0], clarity: res[1], rms: res[2] } };
  } catch {
    return null;
  } finally {
    freeAll(wasm, allocs);
  }
}

export function wasmPaintErrorBuf(
  target: Uint8ClampedArray,
  sim: Uint8ClampedArray,
  outErr: Float32Array,
): boolean {
  const wasm = cachedExports;
  const pixelCount = outErr.length;
  if (!wasm || pixelCount === 0 || target.length < pixelCount * 4 || sim.length < pixelCount * 4) {
    return false;
  }
  const rgbaBytes = pixelCount * 4;
  const errBytes = pixelCount * 4;
  const allocs: Array<[number, number, number]> = [];
  try {
    const tPtr = wasm.wasm_alloc(rgbaBytes, 1);
    if (!tPtr) return false;
    allocs.push([tPtr, rgbaBytes, 1]);

    const sPtr = wasm.wasm_alloc(rgbaBytes, 1);
    if (!sPtr) return false;
    allocs.push([sPtr, rgbaBytes, 1]);

    const ePtr = wasm.wasm_alloc(errBytes, 4);
    if (!ePtr) return false;
    allocs.push([ePtr, errBytes, 4]);

    new Uint8Array(wasm.memory.buffer, tPtr, rgbaBytes).set(target.subarray(0, rgbaBytes));
    new Uint8Array(wasm.memory.buffer, sPtr, rgbaBytes).set(sim.subarray(0, rgbaBytes));

    const ok = wasm.paint_error_buf(tPtr, sPtr, pixelCount, ePtr);
    if (ok !== 1) return false;
    outErr.set(new Float32Array(wasm.memory.buffer, ePtr, pixelCount));
    return true;
  } catch {
    return false;
  } finally {
    freeAll(wasm, allocs);
  }
}

export function wasmPaintGradientField(
  rawLum: Float32Array,
  w: number,
  h: number,
): { gradMag: Float32Array; tangentAngle: Float32Array } | null {
  const wasm = cachedExports;
  const n = w * h;
  if (!wasm || w < 3 || h < 3 || rawLum.length < n) return null;

  const bytes = n * 4;
  const allocs: Array<[number, number, number]> = [];
  try {
    const lumPtr = wasm.wasm_alloc(bytes, 4);
    if (!lumPtr) return null;
    allocs.push([lumPtr, bytes, 4]);

    const magPtr = wasm.wasm_alloc(bytes, 4);
    if (!magPtr) return null;
    allocs.push([magPtr, bytes, 4]);

    const tanPtr = wasm.wasm_alloc(bytes, 4);
    if (!tanPtr) return null;
    allocs.push([tanPtr, bytes, 4]);

    new Float32Array(wasm.memory.buffer, lumPtr, n).set(rawLum.subarray(0, n));
    const ok = wasm.paint_gradient_field(lumPtr, w, h, magPtr, tanPtr);
    if (ok !== 1) return null;

    const gradMag = new Float32Array(wasm.memory.buffer, magPtr, n).slice();
    const tangentAngle = new Float32Array(wasm.memory.buffer, tanPtr, n).slice();
    return { gradMag, tangentAngle };
  } catch {
    return null;
  } finally {
    freeAll(wasm, allocs);
  }
}

export function wasmPaintNearestNeighbor(
  nx: Float32Array,
  ny: Float32Array,
  x1: Float32Array,
  y1: Float32Array,
  startX: number,
  startY: number,
): Int32Array | null {
  const wasm = cachedExports;
  const n = nx.length;
  if (!wasm || n <= 2) return null;

  const fBytes = n * 4;
  const allocs: Array<[number, number, number]> = [];
  try {
    const nxPtr = wasm.wasm_alloc(fBytes, 4);
    if (!nxPtr) return null;
    allocs.push([nxPtr, fBytes, 4]);

    const nyPtr = wasm.wasm_alloc(fBytes, 4);
    if (!nyPtr) return null;
    allocs.push([nyPtr, fBytes, 4]);

    const x1Ptr = wasm.wasm_alloc(fBytes, 4);
    if (!x1Ptr) return null;
    allocs.push([x1Ptr, fBytes, 4]);

    const y1Ptr = wasm.wasm_alloc(fBytes, 4);
    if (!y1Ptr) return null;
    allocs.push([y1Ptr, fBytes, 4]);

    const outPtr = wasm.wasm_alloc(fBytes, 4);
    if (!outPtr) return null;
    allocs.push([outPtr, fBytes, 4]);

    new Float32Array(wasm.memory.buffer, nxPtr, n).set(nx);
    new Float32Array(wasm.memory.buffer, nyPtr, n).set(ny);
    new Float32Array(wasm.memory.buffer, x1Ptr, n).set(x1);
    new Float32Array(wasm.memory.buffer, y1Ptr, n).set(y1);

    const emitted = wasm.paint_nn_order(nxPtr, nyPtr, x1Ptr, y1Ptr, n, startX, startY, outPtr);
    if (emitted === 0) return null;
    return new Int32Array(wasm.memory.buffer, outPtr, emitted).slice();
  } catch {
    return null;
  } finally {
    freeAll(wasm, allocs);
  }
}
