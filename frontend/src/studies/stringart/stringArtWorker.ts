import { PRISM_CORE_WASM_B64 } from '../../shared/wasm/prismCoreBytes';

export interface WorkerGreedyRequest {
  residual: Float32Array;
  strideW: number;
  nails: ReadonlyArray<{ x: number; y: number }>;
  maxLines: number;
  minDist: number;
  subtractAmt: number;
  startNail: number;
  isSumMode: boolean;
}

export interface WorkerRgbGreedyRequest {
  targetRgb: Float32Array;
  bgRgb: [number, number, number];
  strideW: number;
  nails: ReadonlyArray<{ x: number; y: number }>;
  palette: ReadonlyArray<[number, number, number]>;
  maxLines: number;
  minDist: number;
  alphaStep: number;
}

export interface WorkerSolveResult {
  pairs: Int32Array | null;
  cancelled: boolean;
}

const WORKER_SCRIPT = `
let wasmExports = null;
let initPromise = null;

function decodeB64(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function ensureWasm(b64) {
  if (wasmExports) return Promise.resolve(wasmExports);
  if (initPromise) return initPromise;
  initPromise = WebAssembly.instantiate(decodeB64(b64), {}).then(({ instance }) => {
    const ex = instance.exports;
    if (
      !(ex.memory instanceof WebAssembly.Memory) ||
      typeof ex.wasm_alloc !== 'function' ||
      typeof ex.wasm_dealloc !== 'function' ||
      typeof ex.stringart_solve_greedy !== 'function' ||
      typeof ex.stringart_solve_rgb_greedy !== 'function'
    ) {
      throw new Error('Invalid prism-core exports');
    }
    wasmExports = ex;
    return wasmExports;
  });
  return initPromise;
}

self.onmessage = async (ev) => {
  const msg = ev.data;
  if (msg.type === 'init') {
    try {
      await ensureWasm(msg.b64);
      self.postMessage({ type: 'ready' });
    } catch {
      self.postMessage({ type: 'init-error' });
    }
    return;
  }
  if (msg.type === 'solve') {
    const { id, residual, strideW, nailsXY, nailsCount, maxLines, minDist, subtractAmt, startNail, isSumMode } = msg;
    const w = wasmExports;
    const allocs = [];
    try {
      if (!w) {
        self.postMessage({ id, ok: false, fatal: true });
        return;
      }
      const resBytes = residual.byteLength;
      const nailsBytes = nailsXY.byteLength;
      const outBytes = maxLines * 2 * 4;
      const rPtr = w.wasm_alloc(resBytes, 4);
      if (!rPtr) throw new Error('alloc residual failed');
      allocs.push([rPtr, resBytes, 4]);
      const nPtr = w.wasm_alloc(nailsBytes, 4);
      if (!nPtr) throw new Error('alloc nails failed');
      allocs.push([nPtr, nailsBytes, 4]);
      const oPtr = w.wasm_alloc(outBytes, 4);
      if (!oPtr) throw new Error('alloc out failed');
      allocs.push([oPtr, outBytes, 4]);

      new Float32Array(w.memory.buffer, rPtr, residual.length).set(residual);
      new Int32Array(w.memory.buffer, nPtr, nailsXY.length).set(nailsXY);
      const emitted = w.stringart_solve_greedy(
        rPtr, residual.length, strideW, nPtr, nailsCount, maxLines, minDist, subtractAmt, startNail, isSumMode ? 1 : 0, oPtr, maxLines
      );
      if (emitted <= 0) {
        self.postMessage({ id, ok: false });
        return;
      }
      const pairs = new Int32Array(emitted * 2);
      pairs.set(new Int32Array(w.memory.buffer, oPtr, emitted * 2));
      self.postMessage({ id, ok: true, pairs }, [pairs.buffer]);
    } catch {
      wasmExports = null;
      initPromise = null;
      self.postMessage({ id, ok: false, fatal: true });
    } finally {
      if (w) {
        for (let i = allocs.length - 1; i >= 0; i--) {
          try {
            w.wasm_dealloc(allocs[i][0], allocs[i][1], allocs[i][2]);
          } catch {
            // Trapped instance; memory is discarded below.
          }
        }
      }
    }
    return;
  }
  if (msg.type === 'solve-rgb') {
    const { id, targetRgb, bgRgb, strideW, nailsXY, nailsCount, paletteRgb, paletteCount, maxLines, minDist, alphaStep } = msg;
    const w = wasmExports;
    const allocs = [];
    try {
      if (!w) {
        self.postMessage({ id, ok: false, fatal: true });
        return;
      }
      const tBytes = targetRgb.byteLength;
      const bBytes = bgRgb.byteLength;
      const nBytes = nailsXY.byteLength;
      const pBytes = paletteRgb.byteLength;
      const oBytes = maxLines * 3 * 4;
      const tPtr = w.wasm_alloc(tBytes, 4); if (!tPtr) throw new Error('alloc tgt failed'); allocs.push([tPtr, tBytes, 4]);
      const bPtr = w.wasm_alloc(bBytes, 4); if (!bPtr) throw new Error('alloc bg failed'); allocs.push([bPtr, bBytes, 4]);
      const nPtr = w.wasm_alloc(nBytes, 4); if (!nPtr) throw new Error('alloc nails failed'); allocs.push([nPtr, nBytes, 4]);
      const pPtr = w.wasm_alloc(pBytes, 4); if (!pPtr) throw new Error('alloc pal failed'); allocs.push([pPtr, pBytes, 4]);
      const oPtr = w.wasm_alloc(oBytes, 4); if (!oPtr) throw new Error('alloc out failed'); allocs.push([oPtr, oBytes, 4]);

      new Float32Array(w.memory.buffer, tPtr, targetRgb.length).set(targetRgb);
      new Float32Array(w.memory.buffer, bPtr, bgRgb.length).set(bgRgb);
      new Int32Array(w.memory.buffer, nPtr, nailsXY.length).set(nailsXY);
      new Float32Array(w.memory.buffer, pPtr, paletteRgb.length).set(paletteRgb);
      const emitted = w.stringart_solve_rgb_greedy(
        tPtr, targetRgb.length, bPtr, strideW, nPtr, nailsCount, pPtr, paletteCount, maxLines, minDist, alphaStep, oPtr, maxLines
      );
      if (emitted <= 0) {
        self.postMessage({ id, ok: false });
        return;
      }
      const pairs = new Int32Array(emitted * 3);
      pairs.set(new Int32Array(w.memory.buffer, oPtr, emitted * 3));
      self.postMessage({ id, ok: true, pairs }, [pairs.buffer]);
    } catch {
      wasmExports = null;
      initPromise = null;
      self.postMessage({ id, ok: false, fatal: true });
    } finally {
      if (w) {
        for (let i = allocs.length - 1; i >= 0; i--) {
          try {
            w.wasm_dealloc(allocs[i][0], allocs[i][1], allocs[i][2]);
          } catch {
            // Trapped instance; memory is discarded below.
          }
        }
      }
    }
  }
};
`;

interface PendingCall {
  resolve: (res: WorkerSolveResult) => void;
}

function isPosInt(v: number): boolean {
  return Number.isInteger(v) && v > 0;
}

class StringArtWorkerClient {
  private worker: Worker | null = null;
  private workerUrl: string | null = null;
  private readyPromise: Promise<boolean> | null = null;
  private resolveInit: ((ok: boolean) => void) | null = null;
  private disabled = false;
  private nextId = 1;
  private runToken = 0;
  private pending = new Map<number, PendingCall>();

  getRunToken(): number {
    return this.runToken;
  }

  isRunCancelled(token: number): boolean {
    return token !== this.runToken;
  }

  private ensureWorker(): Promise<boolean> {
    if (this.disabled || typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
      this.disabled = true;
      return Promise.resolve(false);
    }
    if (this.readyPromise) return this.readyPromise;
    this.readyPromise = new Promise<boolean>((resolve) => {
      this.resolveInit = resolve;
      try {
        const blob = new Blob([WORKER_SCRIPT], { type: 'text/javascript' });
        this.workerUrl = URL.createObjectURL(blob);
        const worker = new Worker(this.workerUrl);
        this.worker = worker;

        let settled = false;
        const finish = (ok: boolean) => {
          if (settled) return;
          settled = true;
          this.resolveInit = null;
          if (!ok) this.disableAndClear();
          resolve(ok);
        };

        worker.onmessage = (
          ev: MessageEvent<{ type?: string; id?: number; ok?: boolean; fatal?: boolean; pairs?: Int32Array }>,
        ) => {
          if (this.worker !== worker) return;
          const data = ev.data;
          if (data.type === 'ready') {
            finish(true);
            return;
          }
          if (data.type === 'init-error') {
            finish(false);
            return;
          }
          if (typeof data.id === 'number') {
            const p = this.pending.get(data.id);
            if (p) {
              this.pending.delete(data.id);
              if (!data.ok && data.fatal) {
                this.disableAndClear();
                p.resolve({ pairs: null, cancelled: false });
                return;
              }
              p.resolve({
                pairs: data.ok && data.pairs && data.pairs.length > 0 ? data.pairs : null,
                cancelled: false,
              });
            }
          }
        };

        worker.onerror = () => {
          if (this.worker !== worker) return;
          finish(false);
          // Also tear down after post-init runtime errors so we fall back cleanly instead of caching a broken worker.
          this.disableAndClear();
        };

        worker.postMessage({ type: 'init', b64: PRISM_CORE_WASM_B64 });
      } catch {
        this.resolveInit = null;
        this.disableAndClear();
        resolve(false);
      }
    });
    return this.readyPromise;
  }

  private failAllPending(cancelled: boolean): void {
    for (const p of this.pending.values()) {
      p.resolve({ pairs: null, cancelled });
    }
    this.pending.clear();
  }

  private teardown(cancelled: boolean): void {
    this.failAllPending(cancelled);
    if (this.resolveInit) {
      const resolve = this.resolveInit;
      this.resolveInit = null;
      resolve(false);
    }
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    if (this.workerUrl) {
      URL.revokeObjectURL(this.workerUrl);
      this.workerUrl = null;
    }
    this.readyPromise = null;
  }

  cancelActive(): void {
    this.runToken++;
    this.teardown(true);
  }

  private disableAndClear(): void {
    this.disabled = true;
    this.teardown(false);
  }

  async solveGreedy(req: WorkerGreedyRequest, expectedToken?: number): Promise<WorkerSolveResult> {
    const callToken = expectedToken ?? this.runToken;
    if (this.isRunCancelled(callToken)) return { pairs: null, cancelled: true };

    if (
      req.nails.length < 3 ||
      !isPosInt(req.maxLines) ||
      !isPosInt(req.strideW) ||
      req.residual.length < req.strideW
    ) {
      return { pairs: null, cancelled: false };
    }
    const gridH = Math.floor(req.residual.length / req.strideW);
    if (gridH <= 0) return { pairs: null, cancelled: false };
    for (let i = 0; i < req.nails.length; i++) {
      const nx = req.nails[i].x | 0;
      const ny = req.nails[i].y | 0;
      if (nx < 0 || ny < 0 || nx >= req.strideW || ny >= gridH) {
        return { pairs: null, cancelled: false };
      }
    }
    const safeStart =
      ((Math.trunc(req.startNail) % req.nails.length) + req.nails.length) % req.nails.length;

    const ready = await this.ensureWorker();
    if (this.isRunCancelled(callToken)) return { pairs: null, cancelled: true };
    if (!ready || !this.worker) return { pairs: null, cancelled: false };

    const nailsXY = new Int32Array(req.nails.length * 2);
    for (let i = 0; i < req.nails.length; i++) {
      nailsXY[i * 2] = req.nails[i].x | 0;
      nailsXY[i * 2 + 1] = req.nails[i].y | 0;
    }
    // Each channel pass in solveStringArtAsync owns its own single-use residual buffer,
    // so no residual write-back is required across passes.
    const residualCopy = new Float32Array(req.residual);
    const id = this.nextId++;

    return new Promise<WorkerSolveResult>((resolve) => {
      this.pending.set(id, { resolve });
      try {
        this.worker!.postMessage(
          {
            type: 'solve',
            id,
            residual: residualCopy,
            strideW: req.strideW,
            nailsXY,
            nailsCount: req.nails.length,
            maxLines: req.maxLines,
            minDist: req.minDist,
            subtractAmt: req.subtractAmt,
            startNail: safeStart,
            isSumMode: req.isSumMode,
          },
          [residualCopy.buffer, nailsXY.buffer],
        );
      } catch {
        this.pending.delete(id);
        resolve({ pairs: null, cancelled: this.isRunCancelled(callToken) });
      }
    });
  }

  async solveRgbGreedy(req: WorkerRgbGreedyRequest, expectedToken?: number): Promise<WorkerSolveResult> {
    const callToken = expectedToken ?? this.runToken;
    if (this.isRunCancelled(callToken)) return { pairs: null, cancelled: true };

    const k = req.palette.length;
    if (
      req.nails.length < 3 ||
      k === 0 ||
      k > 12 ||
      !isPosInt(req.maxLines) ||
      !isPosInt(req.strideW)
    ) {
      return { pairs: null, cancelled: false };
    }
    const pixelCount = Math.floor(req.targetRgb.length / 3);
    const gridH = Math.floor(pixelCount / req.strideW);
    if (gridH <= 0 || gridH * req.strideW !== pixelCount) {
      return { pairs: null, cancelled: false };
    }
    for (let i = 0; i < req.nails.length; i++) {
      const nx = req.nails[i].x | 0;
      const ny = req.nails[i].y | 0;
      if (nx < 0 || ny < 0 || nx >= req.strideW || ny >= gridH) {
        return { pairs: null, cancelled: false };
      }
    }

    const ready = await this.ensureWorker();
    if (this.isRunCancelled(callToken)) return { pairs: null, cancelled: true };
    if (!ready || !this.worker) return { pairs: null, cancelled: false };

    const nailsXY = new Int32Array(req.nails.length * 2);
    for (let i = 0; i < req.nails.length; i++) {
      nailsXY[i * 2] = req.nails[i].x | 0;
      nailsXY[i * 2 + 1] = req.nails[i].y | 0;
    }
    const paletteRgb = new Float32Array(k * 3);
    for (let i = 0; i < k; i++) {
      paletteRgb[i * 3] = req.palette[i][0];
      paletteRgb[i * 3 + 1] = req.palette[i][1];
      paletteRgb[i * 3 + 2] = req.palette[i][2];
    }
    const bgRgb = new Float32Array([req.bgRgb[0], req.bgRgb[1], req.bgRgb[2]]);
    const targetCopy = new Float32Array(req.targetRgb.subarray(0, pixelCount * 3));
    const id = this.nextId++;

    return new Promise<WorkerSolveResult>((resolve) => {
      this.pending.set(id, { resolve });
      try {
        this.worker!.postMessage(
          {
            type: 'solve-rgb',
            id,
            targetRgb: targetCopy,
            bgRgb,
            strideW: req.strideW,
            nailsXY,
            nailsCount: req.nails.length,
            paletteRgb,
            paletteCount: k,
            maxLines: req.maxLines,
            minDist: req.minDist,
            alphaStep: req.alphaStep,
          },
          [targetCopy.buffer, bgRgb.buffer, nailsXY.buffer, paletteRgb.buffer],
        );
      } catch {
        this.pending.delete(id);
        resolve({ pairs: null, cancelled: this.isRunCancelled(callToken) });
      }
    });
  }

  dispose(): void {
    this.runToken++;
    this.teardown(true);
  }
}

export const stringArtWorkerClient = new StringArtWorkerClient();
