import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

const frontendDir = path.resolve(import.meta.dirname, '..');
const esbuildBin = path.join(frontendDir, 'node_modules', '.bin', 'esbuild');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism_tests_'));

async function loadBundledTs(entryRelPath) {
  const outName = path.basename(entryRelPath).replace(/\.ts$/, '.mjs');
  const outPath = path.join(tmpDir, outName);
  execFileSync(
    esbuildBin,
    [path.join(frontendDir, entryRelPath), '--bundle', '--format=esm', '--platform=node', `--outfile=${outPath}`],
    { stdio: 'pipe' },
  );
  return import(pathToFileURL(outPath).href);
}

const dropMod = await loadBundledTs('src/shared/dropHelper.ts');
const ditherMod = await loadBundledTs('src/shared/lab/dither.ts');
const mathMod = await loadBundledTs('src/studies/soundfunc/engine/mathParser.ts');
const wasmMod = await loadBundledTs('src/shared/wasm/prismCore.ts');
const gifMod = await loadBundledTs('src/shared/gifEncoder.ts');
const asciiExportMod = await loadBundledTs('src/studies/ascii/asciiExport.ts');

test.after(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('unwrapClientImageUrl blocks unsafe schemes and redirect wrappers', () => {
  assert.equal(dropMod.unwrapClientImageUrl('javascript:alert(1)'), '');
  assert.equal(dropMod.unwrapClientImageUrl('file:///etc/passwd'), '');
  assert.equal(dropMod.unwrapClientImageUrl('https://www.google.com/url?q=javascript:alert(1)'), '');
  assert.equal(dropMod.unwrapClientImageUrl('https://www.google.com/imgres?imgurl=file:///etc/passwd'), '');
  assert.equal(dropMod.unwrapClientImageUrl('https://www.google.com/imgres?imgurl='), '');
  assert.equal(dropMod.unwrapClientImageUrl('https://duckduckgo.com/?uddg=javascript:void(0)'), '');
  assert.equal(
    dropMod.unwrapClientImageUrl('https://www.google.com/url?q=https%3A%2F%2Fexample.com%2Fa.png'),
    'https://example.com/a.png',
  );
  assert.equal(
    dropMod.unwrapClientImageUrl('https://evil-google.com/url?q=https://other.com/x.png'),
    'https://evil-google.com/url?q=https://other.com/x.png',
  );
});

test('dither quantizeRgbPalette & all 11 quantizeScalarRamp methods return valid indices', () => {
  const rgb = new Float32Array([255, 0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255]);
  const palette = [
    [255, 0, 0],
    [0, 255, 0],
    [0, 0, 255],
    [255, 255, 255],
  ];
  const out = ditherMod.quantizeRgbPalette({ rgb, width: 2, height: 2, palette, method: 'closest' });
  assert.deepEqual(Array.from(out), [0, 1, 2, 3]);

  const vals = new Float32Array(64);
  for (let i = 0; i < 64; i++) vals[i] = i / 63;
  const levels = [0, 0.25, 0.5, 0.75, 1];
  const methods = ditherMod.DITHER_METHOD_OPTIONS.map((o) => o.value);
  assert.equal(methods.length, 11);

  const outputs = {};
  for (const method of methods) {
    const ramp = ditherMod.quantizeScalarRamp({ values: vals, width: 8, height: 8, levels, method });
    assert.equal(ramp.length, 64);
    for (const idx of ramp) assert.ok(idx >= 0 && idx < levels.length);
    outputs[method] = Array.from(ramp).join(',');
  }
  // Confirm previously missing methods no longer collapse identically to Floyd-Steinberg
  assert.notEqual(outputs.bayer_2, outputs.error_diffusion);
  assert.notEqual(outputs.bayer_8, outputs.error_diffusion);
  assert.notEqual(outputs.white_noise, outputs.error_diffusion);
  assert.notEqual(outputs.stucki, outputs.error_diffusion);
});

test('mathParser evaluates piecewise safely, keeps budget on recursion, and rejects unknown calls', () => {
  const ok = mathMod.compileMathFormulaProgram('y = piecewise(x < 0, -1, 1)');
  assert.equal(ok.error, null);
  assert.equal(ok.evalMain(-2), -1);
  assert.equal(ok.evalMain(2), 1);

  const deep = mathMod.compileMathFormulaProgram('f(x) = f(x) + f(x)\ny = f(1)');
  if (!deep.error) {
    const val = deep.evalMain(0);
    assert.ok(val === null || Number.isNaN(val) || !Number.isFinite(val));
  }

  // Regression: piecewise branch recursion must share the step budget (no tab freeze)
  const pwRec = mathMod.compileMathFormulaProgram('f(n) = piecewise(n <= 0, 1, f(n - 1) + f(n - 1))\ny = f(25)');
  if (!pwRec.error) {
    const t0 = Date.now();
    const val = pwRec.evalMain(0);
    assert.ok(Date.now() - t0 < 500, 'piecewise recursion bypassed step budget');
    assert.ok(val === null || Number.isNaN(val));
  }

  // Unknown identifiers/calls must fail safely without throwing or returning Infinity
  const bad = mathMod.compileMathFormulaProgram('y = sine(x)');
  assert.ok(Boolean(bad.error) || bad.evalMain(1) === null);
  const sinOk = mathMod.compileMathFormulaProgram('y = sin(x)');
  assert.equal(sinOk.error, null);
  assert.ok(Math.abs(sinOk.evalMain(Math.PI / 2) - 1) < 1e-9);
});

test('prism-core WASM instantiates, handles NaN/bounds guards, and matches JS math', async () => {
  const exportsObj = await wasmMod.initPrismCore();
  assert.ok(exportsObj !== null, 'prism-core WASM should instantiate');

  const re = new Float64Array([1, 2, -1, 0, 3, -2, 0.5, 1.5]);
  const im = new Float64Array(8);
  const orig = re.slice();
  assert.equal(wasmMod.wasmFftRadix2(re, im, false), true);
  assert.equal(wasmMod.wasmFftRadix2(re, im, true), true);
  for (let i = 0; i < 8; i++) {
    assert.ok(Math.abs(re[i] / 8 - orig[i]) < 1e-11);
  }

  const lum = new Float32Array(16).fill(0.5);
  const blur = wasmMod.wasmBoxBlurSeparable(lum, 4, 4, 1);
  assert.ok(blur && blur.every((v) => Math.abs(v - 0.5) < 1e-5));
  assert.equal(wasmMod.wasmBoxBlurSeparable(lum, 4, 4, -1), null);
  assert.ok(wasmMod.wasmUnsharp3x3(lum, 4, 4, 0.3)?.every((v) => Math.abs(v - 0.5) < 1e-5));

  // Regression: NaN smooth_strength must pass pixels through unchanged, not blacken mask
  const rgba = new Uint8Array([120, 140, 160, 255, 80, 90, 100, 255, 200, 10, 20, 255, 30, 40, 50, 255]);
  const mask = new Uint8Array([1, 1, 1, 1]);
  const smoothNan = wasmMod.wasmBilateralSmooth(rgba, mask, 2, 2, Number.NaN);
  assert.ok(smoothNan);
  assert.deepEqual(Array.from(smoothNan.slice(0, 4)), [120, 140, 160, 255]);

  // Regression: invalid StringArt WASM bounds must return null (never empty Int32Array)
  assert.equal(
    wasmMod.wasmStringArtGreedy({
      residual: new Float32Array(16),
      strideW: 4,
      nails: [{ x: 0, y: 0 }, { x: 1, y: 0 }],
      maxLines: 10,
      minDist: 2,
      subtractAmt: 10,
      startIdx: 0,
      isSumMode: true,
    }),
    null,
  );
  assert.equal(
    wasmMod.wasmStringArtRgbGreedy({
      targetRgb: new Float32Array(12),
      bgRgb: [255, 255, 255],
      strideW: 2,
      nails: [{ x: 0, y: 0 }, { x: 1, y: 0 }],
      palette: [[0, 0, 0]],
      maxLines: 10,
      minDist: 1,
      alphaStep: 0.12,
    }),
    null,
  );

  // K-means sanity check: 4 pixels, k = 2 clusters
  const sampleRgb = new Float32Array([255, 0, 0, 250, 5, 5, 0, 0, 255, 5, 5, 250]);
  const km = wasmMod.wasmRubikKmeans(sampleRgb, 4, 2);
  assert.ok(km && km.length === 2);

  assert.equal(
    wasmMod.wasmQuantizeRgbPalette({ rgb: new Float32Array(3), width: 2, height: 2, palette: [[0, 0, 0]], methodCode: 0, grainStrength: 0.5 }),
    null,
  );
});

test('asciiExport avoids double-inversion, handles surrogate pairs, and validates bgOverrideHex', () => {
  const grid = {
    cols: 2,
    rows: 1,
    cellLum: new Float32Array([0, 1]),
    cellRgb: new Uint8Array([255, 0, 0, 0, 255, 0]),
  };
  const txt = asciiExportMod.buildAsciiPlainText(grid, {
    effect: 'characters',
    charSet: 'auto',
    customChars: '🌑🌕',
    invert: true, // cellLum is already post-tone, must NOT invert again
  });
  assert.equal(txt, '🌑🌕');

  const html = asciiExportMod.buildAsciiHtmlDocument(grid, {
    effect: 'characters',
    charSet: 'auto',
    customChars: ' .#',
    colorMode: 'matrix_green',
    bgOverrideHex: '#123456',
  });
  assert.ok(html.includes('background:#123456'));

  const badBg = asciiExportMod.buildAsciiSvg(grid, {
    effect: 'characters',
    charSet: 'auto',
    customChars: ' .#',
    colorMode: 'matrix_green',
    bgOverrideHex: 'red;background:url(x)',
  });
  assert.ok(!badBg.includes('url(x)'));
});

test('gifEncoder produces valid GIF89a with NETSCAPE2.0 loop and multi-frame LZW stream', () => {
  const w = 64;
  const h = 48;
  const frames = [];
  for (let f = 0; f < 5; f++) {
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const o = (y * w + x) * 4;
        rgba[o] = (x * 4 + f * 37) & 255;
        rgba[o + 1] = (y * 5 + f * 19) & 255;
        rgba[o + 2] = ((x ^ y) * 3 + f * 53) & 255;
        rgba[o + 3] = 255;
      }
    }
    frames.push(rgba);
  }
  const bytes = gifMod.encodeGifBytes({ width: w, height: h, frames, delayCs: 8 });
  assert.equal(String.fromCharCode(...bytes.subarray(0, 6)), 'GIF89a');
  assert.equal(bytes[bytes.length - 1], 0x3b);
  assert.ok(Buffer.from(bytes).includes(Buffer.from('NETSCAPE2.0')));
  assert.ok(bytes.length > 1000);
});
