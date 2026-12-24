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
      typeof ex.stringart_solve_greedy !== 'function'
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
    const allocs = [];
    try {
      const w = wasmExports;
      if (!w) {
        self.postMessage({ id, ok: false });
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
      const pairs = new Int32Array(emitted * 2);
      if (emitted > 0) pairs.set(new Int32Array(w.memory.buffer, oPtr, emitted * 2));
      self.postMessage({ id, ok: true, pairs }, [pairs.buffer]);
    } catch {
      wasmExports = null;
      initPromise = null;
      self.postMessage({ id, ok: false });
    } finally {
      const w = wasmExports;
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
  resolve: (pairs: Int32Array | null) => void;
}

class StringArtWorkerClient {
  private worker: Worker | null = null;
  private workerUrl: string | null = null;
  private readyPromise: Promise<boolean> | null = null;
  private disabled = false;
  private nextId = 1;
  private pending = new Map<number, PendingCall>();

  private ensureWorker(): Promise<boolean> {
    if (this.disabled || typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
      this.disabled = true;
      return Promise.resolve(false);
    }
    if (this.readyPromise) return this.readyPromise;
    this.readyPromise = new Promise<boolean>((resolve) => {
      try {
        const blob = new Blob([WORKER_SCRIPT], { type: 'text/javascript' });
        this.workerUrl = URL.createObjectURL(blob);
        const worker = new Worker(this.workerUrl);
        this.worker = worker;

        let settled = false;
        const finish = (ok: boolean) => {
          if (settled) return;
          settled = true;
          if (!ok) this.disableAndClear();
          resolve(ok);
        };

        worker.onmessage = (ev: MessageEvent<{ type?: string; id?: number; ok?: boolean; pairs?: Int32Array }>) => {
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
              p.resolve(data.ok && data.pairs ? data.pairs : null);
            }
          }
        };

        worker.onerror = () => {
          finish(false);
          // Also tear down after post-init runtime errors so we fall back cleanly instead of caching a broken worker.
          this.disableAndClear();
        };

        worker.postMessage({ type: 'init', b64: PRISM_CORE_WASM_B64 });
      } catch {
        this.disableAndClear();
        resolve(false);
      }
    });
    return this.readyPromise;
  }

  private failAllPending(): void {
    for (const p of this.pending.values()) {
      p.resolve(null);
    }
    this.pending.clear();
  }

  private disableAndClear(): void {
    this.disabled = true;
    this.dispose();
  }

  async solveGreedy(req: WorkerGreedyRequest): Promise<Int32Array | null> {
    if (req.nails.length < 3 || req.maxLines <= 0) return null;
    const ready = await this.ensureWorker();
    if (!ready || !this.worker) return null;

    const nailsXY = new Int32Array(req.nails.length * 2);
    for (let i = 0; i < req.nails.length; i++) {
      nailsXY[i * 2] = req.nails[i].x | 0;
      nailsXY[i * 2 + 1] = req.nails[i].y | 0;
    }
    // Each channel pass in solveStringArtAsync owns its own single-use residual buffer,
    // so no residual write-back is required across passes.
    const residualCopy = new Float32Array(req.residual);
    const id = this.nextId++;

    return new Promise<Int32Array | null>((resolve) => {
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
            startNail: req.startNail,
            isSumMode: req.isSumMode,
          },
          [residualCopy.buffer, nailsXY.buffer],
        );
      } catch {
        this.pending.delete(id);
        resolve(null);
      }
    });
  }

  dispose(): void {
    this.failAllPending();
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
}

export const stringArtWorkerClient = new StringArtWorkerClient();
