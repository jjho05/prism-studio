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
  stringart_solve_rgb_greedy: (
    targetRgbPtr: number,
    targetRgbLen: number,
    bgRgbPtr: number,
    strideW: number,
    nailsXyPtr: number,
    nailsCount: number,
    paletteRgbPtr: number,
    paletteCount: number,
    maxLines: number,
    minDist: number,
    alphaStep: number,
    outTriplesPtr: number,
    outTriplesCap: number,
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
  bilateral_smooth: (
    srcRgbaPtr: number,
    fgMaskPtr: number,
    w: number,
    h: number,
    smoothStrength: number,
    outRgbaPtr: number,
  ) => number;
  bg_flood_fill: (
    rgbaPtr: number,
    w: number,
    h: number,
    clustersPtr: number,
    clusterCount: number,
    tolSq: number,
    removeHoles: number,
    fgOutPtr: number,
  ) => number;
  unsharp_3x3: (lumPtr: number, cols: number, rows: number, amount: number, outPtr: number) => number;
  box_blur_sep: (
    srcPtr: number,
    cols: number,
    rows: number,
    radius: number,
    outPtr: number,
  ) => number;
  rubik_kmeans: (rgbPtr: number, pixelCount: number, k: number, outRgbPtr: number) => number;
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
    typeof rec.stringart_solve_rgb_greedy === 'function' &&
    typeof rec.dither_quantize_rgb === 'function' &&
    typeof rec.dither_quantize_ramp === 'function' &&
    typeof rec.fft_radix2 === 'function' &&
    typeof rec.detect_bpm === 'function' &&
    typeof rec.yin_detect_pitch === 'function' &&
    typeof rec.paint_error_buf === 'function' &&
    typeof rec.paint_gradient_field === 'function' &&
    typeof rec.paint_nn_order === 'function' &&
    typeof rec.bilateral_smooth === 'function' &&
    typeof rec.bg_flood_fill === 'function' &&
    typeof rec.unsharp_3x3 === 'function' &&
    typeof rec.box_blur_sep === 'function' &&
    typeof rec.rubik_kmeans === 'function'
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

const MAX_WASM_BYTES = 0x7fffffff;

function handleWasmError(err: unknown): boolean {
  if (err instanceof WebAssembly.RuntimeError) {
    // Once a panic=abort instance traps, disable it so every caller falls back cleanly to TS.
    cachedExports = null;
    initFailed = true;
    return true;
  }
  return false;
}

function freeAll(
  wasm: PrismWasmExports,
  allocs: Array<[number, number, number]>,
  trapped = false,
): void {
  if (trapped) return;
  for (let i = allocs.length - 1; i >= 0; i--) {
    const [ptr, size, align] = allocs[i];
    if (ptr !== 0 && size > 0) {
      try {
        wasm.wasm_dealloc(ptr, size, align);
      } catch (err) {
        if (handleWasmError(err)) return;
      }
    }
  }
}

function isPosInt(v: number): boolean {
  return Number.isInteger(v) && v > 0;
}

function safeMulBytes(count: number, elemBytes: number): number | null {
  if (!isPosInt(count) || !isPosInt(elemBytes)) return null;
  const total = count * elemBytes;
  if (!Number.isSafeInteger(total) || total > MAX_WASM_BYTES) return null;
  return total;
}

function safeGridCount(w: number, h: number): number | null {
  if (!isPosInt(w) || !isPosInt(h)) return null;
  const n = w * h;
  if (!Number.isSafeInteger(n) || n > MAX_WASM_BYTES) return null;
  return n;
}

function isValidNailCoord(v: number, bound: number): boolean {
  return Number.isInteger(v) && v >= 0 && v < bound;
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
  if (
    !wasm ||
    opts.nails.length < 3 ||
    !isPosInt(opts.maxLines) ||
    !isPosInt(opts.strideW) ||
    opts.residual.length < opts.strideW ||
    !Number.isFinite(opts.startNail) ||
    !Number.isFinite(opts.subtractAmt) ||
    opts.subtractAmt <= 0 ||
    !Number.isInteger(opts.minDist) ||
    opts.minDist < 0
  ) {
    return null;
  }
  const gridH = Math.floor(opts.residual.length / opts.strideW);
  if (gridH <= 0) return null;
  for (let i = 0; i < opts.nails.length; i++) {
    const nx = opts.nails[i].x;
    const ny = opts.nails[i].y;
    if (!isValidNailCoord(nx, opts.strideW) || !isValidNailCoord(ny, gridH)) return null;
  }
  const safeStart = ((Math.trunc(opts.startNail) % opts.nails.length) + opts.nails.length) % opts.nails.length;

  const resBytes = safeMulBytes(opts.residual.length, 4);
  const nailsBytes = safeMulBytes(opts.nails.length, 8);
  const outBytes = safeMulBytes(opts.maxLines, 8);
  if (resBytes === null || nailsBytes === null || outBytes === null) return null;
  const allocs: Array<[number, number, number]> = [];
  let trapped = false;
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
      nailsView[i * 2] = opts.nails[i].x;
      nailsView[i * 2 + 1] = opts.nails[i].y;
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
      safeStart,
      opts.isSumMode ? 1 : 0,
      outPtr,
      opts.maxLines,
    );

    // Re-create views AFTER call in case Rust Vec growth resized WASM memory.
    if (emitted <= 0) return null;
    opts.residual.set(new Float32Array(wasm.memory.buffer, resPtr, opts.residual.length));
    const pairs = new Int32Array(emitted * 2);
    pairs.set(new Int32Array(wasm.memory.buffer, outPtr, emitted * 2));
    return pairs;
  } catch (err) {
    trapped = handleWasmError(err);
    return null;
  } finally {
    freeAll(wasm, allocs, trapped);
  }
}

export function wasmStringArtRgbGreedy(opts: {
  targetRgb: Float32Array;
  bgRgb: [number, number, number];
  strideW: number;
  nails: ReadonlyArray<{ x: number; y: number }>;
  palette: ReadonlyArray<[number, number, number]>;
  maxLines: number;
  minDist: number;
  alphaStep: number;
}): Int32Array | null {
  const wasm = cachedExports;
  const k = opts.palette.length;
  if (
    !wasm ||
    opts.nails.length < 3 ||
    k === 0 ||
    k > 12 ||
    !isPosInt(opts.maxLines) ||
    !isPosInt(opts.strideW) ||
    !Number.isFinite(opts.alphaStep) ||
    !Number.isInteger(opts.minDist) ||
    opts.minDist < 0
  ) {
    return null;
  }
  const pixelCount = Math.floor(opts.targetRgb.length / 3);
  const gridH = Math.floor(pixelCount / opts.strideW);
  if (gridH <= 0 || gridH * opts.strideW !== pixelCount) return null;
  for (let i = 0; i < opts.nails.length; i++) {
    const nx = opts.nails[i].x;
    const ny = opts.nails[i].y;
    if (!isValidNailCoord(nx, opts.strideW) || !isValidNailCoord(ny, gridH)) return null;
  }

  const tgtBytes = safeMulBytes(pixelCount, 12);
  const bgBytes = 3 * 4;
  const nailsBytes = safeMulBytes(opts.nails.length, 8);
  const palBytes = safeMulBytes(k, 12);
  const outBytes = safeMulBytes(opts.maxLines, 12);
  if (tgtBytes === null || nailsBytes === null || palBytes === null || outBytes === null) {
    return null;
  }
  const allocs: Array<[number, number, number]> = [];
  let trapped = false;
  try {
    const tgtPtr = wasm.wasm_alloc(tgtBytes, 4);
    if (!tgtPtr) return null;
    allocs.push([tgtPtr, tgtBytes, 4]);
    const bgPtr = wasm.wasm_alloc(bgBytes, 4);
    if (!bgPtr) return null;
    allocs.push([bgPtr, bgBytes, 4]);
    const nailsPtr = wasm.wasm_alloc(nailsBytes, 4);
    if (!nailsPtr) return null;
    allocs.push([nailsPtr, nailsBytes, 4]);
    const palPtr = wasm.wasm_alloc(palBytes, 4);
    if (!palPtr) return null;
    allocs.push([palPtr, palBytes, 4]);
    const outPtr = wasm.wasm_alloc(outBytes, 4);
    if (!outPtr) return null;
    allocs.push([outPtr, outBytes, 4]);

    new Float32Array(wasm.memory.buffer, tgtPtr, pixelCount * 3).set(opts.targetRgb.subarray(0, pixelCount * 3));
    const bgView = new Float32Array(wasm.memory.buffer, bgPtr, 3);
    bgView[0] = opts.bgRgb[0];
    bgView[1] = opts.bgRgb[1];
    bgView[2] = opts.bgRgb[2];
    const nailsView = new Int32Array(wasm.memory.buffer, nailsPtr, opts.nails.length * 2);
    for (let i = 0; i < opts.nails.length; i++) {
      nailsView[i * 2] = opts.nails[i].x;
      nailsView[i * 2 + 1] = opts.nails[i].y;
    }
    const palView = new Float32Array(wasm.memory.buffer, palPtr, k * 3);
    for (let i = 0; i < k; i++) {
      palView[i * 3] = opts.palette[i][0];
      palView[i * 3 + 1] = opts.palette[i][1];
      palView[i * 3 + 2] = opts.palette[i][2];
    }

    const emitted = wasm.stringart_solve_rgb_greedy(
      tgtPtr,
      pixelCount * 3,
      bgPtr,
      opts.strideW,
      nailsPtr,
      opts.nails.length,
      palPtr,
      k,
      opts.maxLines,
      opts.minDist,
      opts.alphaStep,
      outPtr,
      opts.maxLines,
    );
    if (emitted <= 0) return null;
    const triples = new Int32Array(emitted * 3);
    triples.set(new Int32Array(wasm.memory.buffer, outPtr, emitted * 3));
    return triples;
  } catch (err) {
    trapped = handleWasmError(err);
    return null;
  } finally {
    freeAll(wasm, allocs, trapped);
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
  if (
    !wasm ||
    opts.palette.length === 0 ||
    opts.palette.length > 256 ||
    !Number.isFinite(opts.grainStrength)
  ) {
    return null;
  }

  const n = safeGridCount(opts.width, opts.height);
  if (n === null) return null;
  const rgbBytes = safeMulBytes(n, 12);
  const palBytes = safeMulBytes(opts.palette.length, 12);
  if (rgbBytes === null || palBytes === null || opts.rgb.length < n * 3) return null;
  const outBytes = n;
  const allocs: Array<[number, number, number]> = [];
  let trapped = false;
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
  } catch (err) {
    trapped = handleWasmError(err);
    return null;
  } finally {
    freeAll(wasm, allocs, trapped);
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
  if (!wasm || opts.levels.length === 0 || opts.levels.length > 256) {
    return null;
  }

  const n = safeGridCount(opts.width, opts.height);
  if (n === null || opts.values.length < n) return null;
  const valBytes = safeMulBytes(n, 4);
  const lvBytes = safeMulBytes(opts.levels.length, 4);
  if (valBytes === null || lvBytes === null) return null;
  const outBytes = n;
  const allocs: Array<[number, number, number]> = [];
  let trapped = false;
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
  } catch (err) {
    trapped = handleWasmError(err);
    return null;
  } finally {
    freeAll(wasm, allocs, trapped);
  }
}

export function wasmFftRadix2(re: Float64Array, im: Float64Array, inverse: boolean): boolean {
  const wasm = cachedExports;
  const n = re.length;
  if (!wasm || !isPosInt(n) || n < 2 || im.length !== n) return false;

  const bytes = safeMulBytes(n, 8);
  if (bytes === null || (n & (n - 1)) !== 0) return false;
  const allocs: Array<[number, number, number]> = [];
  let trapped = false;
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
  } catch (err) {
    trapped = handleWasmError(err);
    return false;
  } finally {
    freeAll(wasm, allocs, trapped);
  }
}

export function wasmDetectBpm(mono: Float32Array, fs: number): number | null {
  const wasm = cachedExports;
  const bytes = safeMulBytes(mono.length, 4);
  if (!wasm || bytes === null || !Number.isFinite(fs) || fs <= 0 || fs > 1_000_000) return null;

  const allocs: Array<[number, number, number]> = [];
  let trapped = false;
  try {
    const ptr = wasm.wasm_alloc(bytes, 4);
    if (!ptr) return null;
    allocs.push([ptr, bytes, 4]);
    new Float32Array(wasm.memory.buffer, ptr, mono.length).set(mono);
    return wasm.detect_bpm(ptr, mono.length, fs);
  } catch (err) {
    trapped = handleWasmError(err);
    return null;
  } finally {
    freeAll(wasm, allocs, trapped);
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
  if (
    !wasm ||
    !isPosInt(frame.length) ||
    !Number.isFinite(startIdx) ||
    startIdx < 0 ||
    !isPosInt(winSize) ||
    !Number.isFinite(fs) ||
    fs <= 0 ||
    fs > 1_000_000 ||
    !Number.isFinite(minHz) ||
    !Number.isFinite(maxHz) ||
    !Number.isFinite(threshold)
  ) {
    return null;
  }

  const sliceStart = Math.trunc(startIdx);
  const doubleWin = winSize * 2;
  const needed = doubleWin + 2;
  if (!Number.isSafeInteger(needed) || needed > MAX_WASM_BYTES) return null;
  if (sliceStart + doubleWin >= frame.length) {
    return { detected: false, pitch: null };
  }
  const subLen = Math.min(frame.length - sliceStart, needed);
  const inBytes = safeMulBytes(subLen, 4);
  if (inBytes === null) return null;
  const outBytes = 3 * 4;
  const allocs: Array<[number, number, number]> = [];
  let trapped = false;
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
  } catch (err) {
    trapped = handleWasmError(err);
    return null;
  } finally {
    freeAll(wasm, allocs, trapped);
  }
}

export function wasmPaintErrorBuf(
  target: Uint8ClampedArray,
  sim: Uint8ClampedArray,
  outErr: Float32Array,
): boolean {
  const wasm = cachedExports;
  const pixelCount = outErr.length;
  const rgbaBytes = safeMulBytes(pixelCount, 4);
  if (!wasm || rgbaBytes === null || target.length < rgbaBytes || sim.length < rgbaBytes) {
    return false;
  }
  const errBytes = rgbaBytes;
  const allocs: Array<[number, number, number]> = [];
  let trapped = false;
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
  } catch (err) {
    trapped = handleWasmError(err);
    return false;
  } finally {
    freeAll(wasm, allocs, trapped);
  }
}

export function wasmPaintGradientField(
  rawLum: Float32Array,
  w: number,
  h: number,
): { gradMag: Float32Array; tangentAngle: Float32Array } | null {
  const wasm = cachedExports;
  if (!wasm || !isPosInt(w) || !isPosInt(h) || w < 3 || h < 3) return null;
  const n = safeGridCount(w, h);
  if (n === null || rawLum.length < n) return null;
  const bytes = safeMulBytes(n, 4);
  if (bytes === null) return null;
  const allocs: Array<[number, number, number]> = [];
  let trapped = false;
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
  } catch (err) {
    trapped = handleWasmError(err);
    return null;
  } finally {
    freeAll(wasm, allocs, trapped);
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
  if (
    !wasm ||
    !isPosInt(n) ||
    n <= 2 ||
    ny.length < n ||
    x1.length < n ||
    y1.length < n ||
    !Number.isFinite(startX) ||
    !Number.isFinite(startY)
  ) {
    return null;
  }

  const fBytes = safeMulBytes(n, 4);
  if (fBytes === null) return null;
  const allocs: Array<[number, number, number]> = [];
  let trapped = false;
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

    new Float32Array(wasm.memory.buffer, nxPtr, n).set(nx.subarray(0, n));
    new Float32Array(wasm.memory.buffer, nyPtr, n).set(ny.subarray(0, n));
    new Float32Array(wasm.memory.buffer, x1Ptr, n).set(x1.subarray(0, n));
    new Float32Array(wasm.memory.buffer, y1Ptr, n).set(y1.subarray(0, n));

    const emitted = wasm.paint_nn_order(nxPtr, nyPtr, x1Ptr, y1Ptr, n, startX, startY, outPtr);
    if (emitted === 0) return null;
    return new Int32Array(wasm.memory.buffer, outPtr, emitted).slice();
  } catch (err) {
    trapped = handleWasmError(err);
    return null;
  } finally {
    freeAll(wasm, allocs, trapped);
  }
}

export function wasmBilateralSmooth(
  srcRgba: Uint8ClampedArray,
  fgMask: Uint8Array,
  w: number,
  h: number,
  smoothStrength: number,
): Uint8Array | null {
  const wasm = cachedExports;
  const n = safeGridCount(w, h);
  if (!wasm || n === null || !Number.isFinite(smoothStrength)) return null;
  const rgbaBytes = safeMulBytes(n, 4);
  if (rgbaBytes === null || srcRgba.length < rgbaBytes || fgMask.length < n) return null;
  const allocs: Array<[number, number, number]> = [];
  let trapped = false;
  try {
    const sPtr = wasm.wasm_alloc(rgbaBytes, 1);
    if (!sPtr) return null;
    allocs.push([sPtr, rgbaBytes, 1]);

    const mPtr = wasm.wasm_alloc(n, 1);
    if (!mPtr) return null;
    allocs.push([mPtr, n, 1]);

    const oPtr = wasm.wasm_alloc(rgbaBytes, 1);
    if (!oPtr) return null;
    allocs.push([oPtr, rgbaBytes, 1]);

    new Uint8Array(wasm.memory.buffer, sPtr, rgbaBytes).set(srcRgba.subarray(0, rgbaBytes));
    new Uint8Array(wasm.memory.buffer, mPtr, n).set(fgMask.subarray(0, n));

    const ok = wasm.bilateral_smooth(sPtr, mPtr, w, h, smoothStrength, oPtr);
    if (ok !== 1) return null;
    return new Uint8Array(wasm.memory.buffer, oPtr, rgbaBytes).slice();
  } catch (err) {
    trapped = handleWasmError(err);
    return null;
  } finally {
    freeAll(wasm, allocs, trapped);
  }
}

export function wasmBgFloodFill(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
  clusters: ReadonlyArray<[number, number, number]>,
  tolSq: number,
  removeHoles: boolean,
): Uint8Array | null {
  const wasm = cachedExports;
  const n = safeGridCount(w, h);
  if (!wasm || n === null || !Number.isFinite(tolSq)) return null;
  const rgbaBytes = safeMulBytes(n, 4);
  if (rgbaBytes === null || rgba.length < rgbaBytes) return null;
  const cBytes = clusters.length > 0 ? safeMulBytes(clusters.length, 12) : 0;
  if (cBytes === null) return null;
  const allocs: Array<[number, number, number]> = [];
  let trapped = false;
  try {
    const rPtr = wasm.wasm_alloc(rgbaBytes, 1);
    if (!rPtr) return null;
    allocs.push([rPtr, rgbaBytes, 1]);

    let cPtr = 0;
    if (cBytes > 0) {
      cPtr = wasm.wasm_alloc(cBytes, 4);
      if (!cPtr) return null;
      allocs.push([cPtr, cBytes, 4]);
    }

    const oPtr = wasm.wasm_alloc(n, 1);
    if (!oPtr) return null;
    allocs.push([oPtr, n, 1]);

    new Uint8Array(wasm.memory.buffer, rPtr, rgbaBytes).set(rgba.subarray(0, rgbaBytes));
    if (cPtr) {
      const cv = new Float32Array(wasm.memory.buffer, cPtr, clusters.length * 3);
      for (let i = 0; i < clusters.length; i++) {
        cv[i * 3] = clusters[i][0];
        cv[i * 3 + 1] = clusters[i][1];
        cv[i * 3 + 2] = clusters[i][2];
      }
    }

    const ok = wasm.bg_flood_fill(rPtr, w, h, cPtr, clusters.length, tolSq, removeHoles ? 1 : 0, oPtr);
    if (ok !== 1) return null;
    return new Uint8Array(wasm.memory.buffer, oPtr, n).slice();
  } catch (err) {
    trapped = handleWasmError(err);
    return null;
  } finally {
    freeAll(wasm, allocs, trapped);
  }
}

export function wasmUnsharp3x3(
  lum: Float32Array,
  cols: number,
  rows: number,
  amount: number,
): Float32Array | null {
  const wasm = cachedExports;
  const n = safeGridCount(cols, rows);
  if (!wasm || n === null || !Number.isFinite(amount) || lum.length < n) return null;
  const bytes = safeMulBytes(n, 4);
  if (bytes === null) return null;
  const allocs: Array<[number, number, number]> = [];
  let trapped = false;
  try {
    const lPtr = wasm.wasm_alloc(bytes, 4);
    if (!lPtr) return null;
    allocs.push([lPtr, bytes, 4]);
    const oPtr = wasm.wasm_alloc(bytes, 4);
    if (!oPtr) return null;
    allocs.push([oPtr, bytes, 4]);
    new Float32Array(wasm.memory.buffer, lPtr, n).set(lum.subarray(0, n));
    if (wasm.unsharp_3x3(lPtr, cols, rows, amount, oPtr) !== 1) return null;
    return new Float32Array(wasm.memory.buffer, oPtr, n).slice();
  } catch (err) {
    trapped = handleWasmError(err);
    return null;
  } finally {
    freeAll(wasm, allocs, trapped);
  }
}

export function wasmBoxBlurSeparable(
  src: Float32Array,
  cols: number,
  rows: number,
  radius: number,
): Float32Array | null {
  const wasm = cachedExports;
  if (!wasm || !Number.isInteger(radius) || radius < 0 || radius > MAX_WASM_BYTES) return null;
  const n = safeGridCount(cols, rows);
  if (n === null || src.length < n) return null;
  const clampedRadius = Math.min(radius, Math.max(cols, rows));
  const bytes = safeMulBytes(n, 4);
  if (bytes === null) return null;
  const allocs: Array<[number, number, number]> = [];
  let trapped = false;
  try {
    const sPtr = wasm.wasm_alloc(bytes, 4);
    if (!sPtr) return null;
    allocs.push([sPtr, bytes, 4]);
    const oPtr = wasm.wasm_alloc(bytes, 4);
    if (!oPtr) return null;
    allocs.push([oPtr, bytes, 4]);
    new Float32Array(wasm.memory.buffer, sPtr, n).set(src.subarray(0, n));
    if (wasm.box_blur_sep(sPtr, cols, rows, clampedRadius, oPtr) !== 1) return null;
    return new Float32Array(wasm.memory.buffer, oPtr, n).slice();
  } catch (err) {
    trapped = handleWasmError(err);
    return null;
  } finally {
    freeAll(wasm, allocs, trapped);
  }
}

export function wasmRubikKmeans(
  rgb: Float32Array,
  pixelCount: number,
  k: number,
): Array<[number, number, number]> | null {
  const wasm = cachedExports;
  if (!wasm || !isPosInt(k) || !isPosInt(pixelCount) || pixelCount < k) return null;
  const inBytes = safeMulBytes(pixelCount, 12);
  const outBytes = safeMulBytes(k, 12);
  if (inBytes === null || outBytes === null || rgb.length < pixelCount * 3) return null;
  const allocs: Array<[number, number, number]> = [];
  let trapped = false;
  try {
    const rPtr = wasm.wasm_alloc(inBytes, 4);
    if (!rPtr) return null;
    allocs.push([rPtr, inBytes, 4]);
    const oPtr = wasm.wasm_alloc(outBytes, 4);
    if (!oPtr) return null;
    allocs.push([oPtr, outBytes, 4]);
    new Float32Array(wasm.memory.buffer, rPtr, pixelCount * 3).set(rgb.subarray(0, pixelCount * 3));
    if (wasm.rubik_kmeans(rPtr, pixelCount, k, oPtr) !== 1) return null;
    const flat = new Float32Array(wasm.memory.buffer, oPtr, k * 3);
    const out: Array<[number, number, number]> = new Array(k);
    for (let i = 0; i < k; i++) {
      out[i] = [flat[i * 3], flat[i * 3 + 1], flat[i * 3 + 2]];
    }
    return out;
  } catch (err) {
    trapped = handleWasmError(err);
    return null;
  } finally {
    freeAll(wasm, allocs, trapped);
  }
}
