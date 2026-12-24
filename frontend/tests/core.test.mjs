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

test('dither quantizeRgbPalette & quantizeScalarRamp return valid palette indices', () => {
  const rgb = new Float32Array([255, 0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255]);
  const palette = [
    [255, 0, 0],
    [0, 255, 0],
    [0, 0, 255],
    [255, 255, 255],
  ];
  const out = ditherMod.quantizeRgbPalette({ rgb, width: 2, height: 2, palette, method: 'closest' });
  assert.deepEqual(Array.from(out), [0, 1, 2, 3]);

  const ramp = ditherMod.quantizeScalarRamp({
    values: new Float32Array([0.05, 0.35, 0.65, 0.95]),
    width: 2,
    height: 2,
    levels: [0, 0.5, 1],
    method: 'error_diffusion',
  });
  assert.equal(ramp.length, 4);
  for (const idx of ramp) assert.ok(idx >= 0 && idx <= 2);
});

test('mathParser evaluates piecewise safely without eval and enforces step budget', () => {
  const ok = mathMod.compileMathFormulaProgram('y = piecewise(x < 0, -1, 1)');
  assert.equal(ok.error, null);
  assert.equal(ok.evalMain(-2), -1);
  assert.equal(ok.evalMain(2), 1);

  const deep = mathMod.compileMathFormulaProgram('f(x) = f(x) + f(x)\ny = f(1)');
  if (!deep.error) {
    const val = deep.evalMain(0);
    assert.ok(val === null || Number.isNaN(val) || !Number.isFinite(val));
  }
});

test('prism-core WASM instantiates and matches JS math outputs', async () => {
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
  assert.equal(wasmMod.wasmQuantizeRgbPalette({ rgb: new Float32Array(3), width: 2, height: 2, palette: [[0, 0, 0]], methodCode: 0, grainStrength: 0.5 }), null);
});
