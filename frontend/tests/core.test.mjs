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
process.once('exit', () => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

async function loadBundledTs(entryRelPath) {
  const outName = entryRelPath.replace(/[\\/]/g, '_').replace(/\.ts$/, '.mjs');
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
const wasmBytesMod = await loadBundledTs('src/shared/wasm/prismCoreBytes.ts');
const videoExportCoreMod = await loadBundledTs('src/shared/videoExportCore.ts');
const gifMod = await loadBundledTs('src/shared/gifEncoder.ts');
const asciiExportMod = await loadBundledTs('src/studies/ascii/asciiExport.ts');
const rubikMod = await loadBundledTs('src/studies/rubikmosaic/rubikMosaicLab.ts');
const dominoMod = await loadBundledTs('src/studies/dominomosaic/dominoMosaicLab.ts');
const wavMod = await loadBundledTs('src/studies/soundfunc/engine/wavEncoder.ts');
const i18nMod = await loadBundledTs('src/shared/i18n.ts');
const labI18nMod = await loadBundledTs('src/shared/lab/labI18n.ts');
const extraLabsMod = await loadBundledTs('src/studies/extraLabs.ts');
const sharedPresetsMod = await loadBundledTs('src/shared/lab/sharedPresets.ts');
const asciiPresetsMod = await loadBundledTs('src/studies/ascii/asciiPresets.ts');
const effectsCatalogMod = await loadBundledTs('src/studies/ascii/effectsCatalog.ts');
const fourierI18nMod = await loadBundledTs('src/studies/fourier/i18n.ts');
const paintstrokeI18nMod = await loadBundledTs('src/studies/paintstroke/i18n.ts');
const pixelcutI18nMod = await loadBundledTs('src/studies/pixelcut/i18n.ts');
const muralI18nMod = await loadBundledTs('src/studies/mural/i18n.ts');
const soundfuncI18nMod = await loadBundledTs('src/studies/soundfunc/i18n.ts');
const pixelcutPlannerMod = await loadBundledTs('src/studies/pixelcut/engine/timelinePlanner.ts');
const muralPlannerMod = await loadBundledTs('src/studies/mural/engine/timelinePlanner.ts');
const paintstrokePlannerMod = await loadBundledTs('src/studies/paintstroke/engine/timelinePlanner.ts');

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
  assert.equal(deep.error, null);
  const deepVal = deep.evalMain(0);
  assert.ok(deepVal === null || Number.isNaN(deepVal) || !Number.isFinite(deepVal));

  // Regression: piecewise branch recursion must share the step budget (no tab freeze)
  const pwRec = mathMod.compileMathFormulaProgram('f(n) = piecewise(n <= 0, 1, f(n - 1) + f(n - 1))\ny = f(25)');
  assert.equal(pwRec.error, null);
  const pwVal = pwRec.evalMain(0);
  assert.ok(pwVal === null || Number.isNaN(pwVal));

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

  // Regression: NaN smooth_strength is rejected cleanly at the JS wrapper boundary;
  // zero strength passes pixels through unchanged without darkening the mask.
  const rgba = new Uint8Array([120, 140, 160, 255, 80, 90, 100, 255, 200, 10, 20, 255, 30, 40, 50, 255]);
  const mask = new Uint8Array([1, 1, 1, 1]);
  assert.equal(wasmMod.wasmBilateralSmooth(rgba, mask, 2, 2, Number.NaN), null);
  const smoothZero = wasmMod.wasmBilateralSmooth(rgba, mask, 2, 2, 0);
  assert.ok(smoothZero);
  assert.deepEqual(Array.from(smoothZero.slice(0, 4)), [120, 140, 160, 255]);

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

  // Confirm self-contained kernel serialized for Blob Worker executes identically with zero free vars
  const standaloneKernel = new Function(`return (${gifMod.encodeGifKernel.toString()});`)();
  const workerBytes = standaloneKernel({ width: w, height: h, frames: frames.slice(), delayCs: 8, loopCount: 0, maxColors: 256 });
  assert.deepEqual(Array.from(workerBytes), Array.from(bytes));
});

test('Rubik rotateFaces90InPlace is a bijection satisfying S*S^-1=I, S^4=I, and exact dirtyMask', () => {
  for (const N of [2, 3, 4, 5]) {
    const makeFaces = () =>
      Array.from({ length: 6 }, (_, f) => {
        const arr = new Uint32Array(N * N);
        for (let i = 0; i < N * N; i++) arr[i] = f * 1000 + i + 1;
        return arr;
      });
    const orig = makeFaces();
    const cases = [
      { axis: 0, layerStart: 0, layerEnd: 0, dir: 1, expectedMask: (1 << 0) | (1 << 1) | (1 << 4) | (1 << 5) | (1 << 3) },
      { axis: 1, layerStart: N - 1, layerEnd: N - 1, dir: 1, expectedMask: (1 << 0) | (1 << 1) | (1 << 2) | (1 << 3) | (1 << 4) },
      { axis: 2, layerStart: N - 1, layerEnd: N - 1, dir: -1, expectedMask: (1 << 2) | (1 << 3) | (1 << 4) | (1 << 5) | (1 << 0) },
    ];
    if (N >= 3) {
      cases.push({ axis: 1, layerStart: 1, layerEnd: 1, dir: 1, expectedMask: (1 << 0) | (1 << 1) | (1 << 2) | (1 << 3) });
      cases.push({ axis: 2, layerStart: 1, layerEnd: 1, dir: 1, expectedMask: (1 << 2) | (1 << 3) | (1 << 4) | (1 << 5) });
    }
    if (N >= 4) {
      cases.push({ axis: 0, layerStart: 1, layerEnd: 2, dir: -1, expectedMask: (1 << 0) | (1 << 1) | (1 << 4) | (1 << 5) });
    }
    for (const c of cases) {
      const faces = makeFaces();
      const scratch = Array.from({ length: 6 }, () => new Uint32Array(N * N));
      const maskFwd = rubikMod.rotateFaces90InPlace(faces, scratch, N, c);
      assert.equal(maskFwd, c.expectedMask);

      // S * S^-1 = I
      const maskInv = rubikMod.rotateFaces90InPlace(faces, scratch, N, c, c.dir === 1 ? -1 : 1);
      assert.equal(maskInv, c.expectedMask);
      for (let f = 0; f < 6; f++) assert.deepEqual(Array.from(faces[f]), Array.from(orig[f]));

      // S^4 = I
      for (let r = 0; r < 4; r++) rubikMod.rotateFaces90InPlace(faces, scratch, N, c);
      for (let f = 0; f < 6; f++) assert.deepEqual(Array.from(faces[f]), Array.from(orig[f]));
    }
  }
});

test('Domino rigid-body contact clamp prevents interpenetration on starter chains', () => {
  const h = 1.0;
  const t = 0.125;
  const d = 0.5;
  // Neighbor upright (phi = 0): max tilt obeys H * sin(theta) + T <= d
  const theta0 = dominoMod.clampDominoTiltToFrontNeighbor(1.2, 0, d, t, h);
  assert.ok(h * Math.sin(theta0) + t <= d + 1e-9);
  assert.ok(theta0 < 0.4 && theta0 > 0.35);

  // Neighbor already leaning (phi = 0.5): clamped tilt never exceeds phi + asin((d cos phi - t)/H)
  const phi = 0.5;
  const theta1 = dominoMod.clampDominoTiltToFrontNeighbor(1.4, phi, d, t, h);
  assert.ok(h * Math.sin(theta1 - phi) + t <= d * Math.cos(phi) + 1e-9);
  // Smaller tilt stays untouched
  assert.equal(dominoMod.clampDominoTiltToFrontNeighbor(0.2, phi, d, t, h), 0.2);
});

test('wavEncoder emits valid 16-bit PCM RIFF/WAVE header and clamps samples', async () => {
  const fakeBuf = {
    numberOfChannels: 2,
    sampleRate: 48000,
    length: 4,
    getChannelData: (ch) => (ch === 0 ? new Float32Array([-2, -0.5, 0.5, 2]) : new Float32Array([0, 0.25, -0.25, 1])),
  };
  const blob = wavMod.encodeAudioBufferToWavBlob(fakeBuf);
  const ab = await blob.arrayBuffer();
  const bytes = new Uint8Array(ab);
  const dv = new DataView(ab);
  assert.equal(bytes.length, 44 + 4 * 2 * 2);
  assert.equal(String.fromCharCode(...bytes.subarray(0, 4)), 'RIFF');
  assert.equal(String.fromCharCode(...bytes.subarray(8, 12)), 'WAVE');
  assert.equal(String.fromCharCode(...bytes.subarray(12, 16)), 'fmt ');
  assert.equal(dv.getUint16(20, true), 1); // PCM
  assert.equal(dv.getUint16(22, true), 2); // stereo
  assert.equal(dv.getUint32(24, true), 48000);
  assert.equal(dv.getUint16(34, true), 16); // 16-bit
  assert.equal(dv.getInt16(44, true), -32768); // clamped -2 -> -1
  assert.equal(dv.getInt16(44 + 12, true), 32767); // clamped +2 -> +1
});

test('iniciar.py validate_youtube_url blocks SSRF/redirects and allows valid YouTube URLs', () => {
  const repoRoot = path.resolve(frontendDir, '..');
  const script = [
    'import sys',
    `sys.path.insert(0, ${JSON.stringify(repoRoot)})`,
    'import iniciar',
    'ok = ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", "https://youtu.be/dQw4w9WgXcQ", "https://m.youtube.com/watch?v=abc"]',
    'for u in ok: assert iniciar.validate_youtube_url(u) == u',
    'bad = ["http://www.youtube.com/watch?v=1", "https://127.0.0.1/watch?v=1", "https://evil-youtube.com/watch?v=1", "https://user@youtube.com/watch?v=1", "https://www.youtube.com:8443/watch?v=1", "https://www.youtube.com/redirect?q=https://evil.com", "javascript:alert(1)", "https://www.youtube.com\\\\@evil.com"]',
    'for u in bad:',
    '    try:',
    '        iniciar.validate_youtube_url(u)',
    '        raise AssertionError(f"should reject {u}")',
    '    except ValueError:',
    '        pass',
    'print("OK")',
  ].join('\n');
  const out = execFileSync('python3', ['-c', script], { encoding: 'utf8' }).trim();
  assert.equal(out, 'OK');
});

test('i18n resolveLocale selects ES for Spanish, EN for everything else, and maintains full key parity', () => {
  assert.equal(i18nMod.resolveLocale('auto', ['es-MX', 'en-US']), 'es');
  assert.equal(i18nMod.resolveLocale('auto', ['es']), 'es');
  assert.equal(i18nMod.resolveLocale('auto', ['en-GB', 'es-ES']), 'en');
  assert.equal(i18nMod.resolveLocale('auto', ['fr-FR', 'de-DE']), 'en');
  assert.equal(i18nMod.resolveLocale('auto', ['ja-JP']), 'en');
  assert.equal(i18nMod.resolveLocale('auto', []), 'en');
  assert.equal(i18nMod.resolveLocale('es', ['en-US']), 'es');
  assert.equal(i18nMod.resolveLocale('en', ['es-MX']), 'en');
  assert.deepEqual(i18nMod.getI18nCoverageIssues(), []);
  assert.equal(i18nMod.translate('en', 'nav.studiesCount', { count: 12 }), 'Studios (12)');
  assert.equal(i18nMod.translate('es', 'nav.studiesCount', { count: 12 }), 'Estudios (12)');
});

test('labI18n covers all 7 declarative labs, presets, dither methods, and 105 ASCII effects', () => {
  const { LAB_EN_MAP, trLabText, trLabDynamic } = labI18nMod;
  const missing = [];
  const requireKey = (ctx, val) => {
    if (!val) return;
    if (!Object.prototype.hasOwnProperty.call(LAB_EN_MAP, val)) {
      missing.push(`${ctx}: ${val}`);
    }
  };

  for (const [id, def] of Object.entries(extraLabsMod.EXTRA_LAB_DEFS)) {
    if (!def) continue;
    requireKey(`${id}.badge`, def.badge);
    requireKey(`${id}.emptyTitle`, def.emptyTitle);
    requireKey(`${id}.emptyDescription`, def.emptyDescription);
    requireKey(`${id}.generateLabel`, def.generateLabel);
    requireKey(`${id}.subjectNoun`, def.subjectNoun);
    // Canvas overlays must remain unified universal English
    assert.ok(!/[¿¡]/.test(def.defaultTopText), `${id}.defaultTopText contains Spanish punctuation: ${def.defaultTopText}`);
    assert.ok(
      !/\b(SALIDA|RESUELTO|CAÍDO|HILORAMA|DADOS|DIBUJO|FLUIDO)\b/.test(def.compareRightTitle),
      `${id}.compareRightTitle contains Spanish: ${def.compareRightTitle}`,
    );
    for (const c of def.controls) {
      requireKey(`${id}.ctrl.${c.key}.label`, c.label);
      if (c.kind === 'text' && c.placeholder) requireKey(`${id}.ctrl.${c.key}.placeholder`, c.placeholder);
      if (c.kind === 'select') {
        for (const o of c.options) {
          requireKey(`${id}.ctrl.${c.key}.opt.${o.value}`, o.label);
          if (o.group) requireKey(`${id}.ctrl.${c.key}.group`, o.group);
        }
      }
    }
    for (const p of def.presets) requireKey(`${id}.preset.${p.id}`, p.label);
    for (const rec of def.recipes ?? []) requireKey(`${id}.recipe.${rec.id}.subtitle`, rec.subtitle);
    for (const ex of def.extraExports ?? []) requireKey(`${id}.extraExport.${ex.id}`, ex.label);
  }

  for (const o of ditherMod.DITHER_METHOD_OPTIONS) requireKey(`dither.${o.value}`, o.label);
  for (const p of sharedPresetsMod.SHARED_LAB_PRESETS) requireKey(`sharedPreset.${p.id}`, p.label);
  for (const c of asciiPresetsMod.ASCII_CHARSET_PRESETS) requireKey(`asciiCharset.${c.id}`, c.label);
  for (const rp of asciiPresetsMod.ASCII_RETRO_PALETTES) requireKey(`asciiPalette.${rp.id}`, rp.label);
  for (const cat of effectsCatalogMod.ASCII_CATEGORIES) requireKey(`asciiCat.${cat.id}`, cat.label);
  for (const eff of effectsCatalogMod.ASCII_EFFECTS) {
    requireKey(`asciiEff.${eff.id}`, eff.label);
    requireKey(`asciiEffCat.${eff.id}`, eff.categoryLabel);
  }
  assert.deepEqual(missing, []);

  // Spot-check dynamic templates
  assert.equal(trLabText('Hilorama Algorítmico', 'en'), 'Algorithmic String Art');
  assert.equal(trLabText('Hilorama Algorítmico', 'es'), 'Hilorama Algorítmico');
  assert.equal(trLabDynamic('280 clavos · 4800 cuerdas', 'en'), '280 nails · 4800 threads');
  assert.equal(trLabDynamic('Cubo 64×64×64 · 250 giros', 'en'), 'Cube 64×64×64 · 250 moves');
  assert.equal(trLabDynamic('Armando cubo 45%', 'en'), 'Building cube 45%');
  assert.equal(trLabDynamic('12,000 fichas caídas · 100%', 'en'), '12,000 dominoes fallen · 100%');
  assert.equal(trLabDynamic('Cubo 42³ (10,584 dados)', 'en'), 'Cube 42³ (10,584 dice)');
  assert.equal(trLabDynamic('Lápiz natural · 1,200 trazos', 'en'), 'Natural pencil · 1,200 strokes');
  assert.equal(trLabDynamic('Renderizando Keycap ASCII 55%', 'en'), 'Rendering Keycap ASCII 55%');
  assert.equal(trLabDynamic('Impresión & Papel · 84×48', 'en'), 'Print & Paper · 84×48');
  assert.equal(trLabDynamic('Video MP4 exportado.', 'en'), 'MP4 video exported.');
  assert.equal(trLabDynamic('GIF animado exportado (312 kB).', 'en'), 'Animated GIF exported (312 kB).');
  assert.equal(trLabDynamic('ejemplo "Gato"', 'en'), 'sample "Cat"');
  assert.equal(trLabDynamic('105 Efectos', 'en'), '105 Effects');
});

test('Phase 3 custom studio i18n modules cover subject nouns, non-empty maps, and dynamic templates', () => {
  const { LAB_EN_MAP } = labI18nMod;
  const requiredSubjects = ['simulación', 'simulación 3D', 'pintura 3D', 'macromural 3D', 'secuencia musical'];
  for (const s of requiredSubjects) {
    assert.ok(Object.prototype.hasOwnProperty.call(LAB_EN_MAP, s), `Missing subjectNoun in LAB_EN_MAP: ${s}`);
  }

  const maps = [
    ['fourier', fourierI18nMod.FOURIER_EN_MAP],
    ['paintstroke', paintstrokeI18nMod.PAINTSTROKE_EN_MAP],
    ['pixelcut', pixelcutI18nMod.PIXELCUT_EN_MAP],
    ['mural', muralI18nMod.MURAL_EN_MAP],
    ['soundfunc', soundfuncI18nMod.SOUNDFUNC_EN_MAP],
  ];
  for (const [name, map] of maps) {
    const keys = Object.keys(map);
    assert.ok(keys.length >= 150, `${name} map unexpectedly small: ${keys.length}`);
    for (const k of keys) {
      assert.equal(typeof map[k], 'string', `${name}[${k}] is not a string`);
      assert.ok(map[k].trim().length > 0, `${name}[${k}] is empty`);
    }
  }

  assert.equal(fourierI18nMod.trFourier('Generar simulación', 'en'), 'Generate simulation');
  assert.equal(muralI18nMod.trMural('Pausa final de revelación', 'en'), 'Final reveal hold');
  assert.equal(pixelcutI18nMod.trPixelCutDyn('Deshacer (3)', 'en'), 'Undo (3)');
  assert.equal(paintstrokeI18nMod.trPaintStrokeDyn('Deshacer (2)', 'en'), 'Undo (2)');
  assert.equal(soundfuncI18nMod.trSoundFuncDyn('Duración barrido (-12 → 12)', 'en'), 'Sweep duration (-12 → 12)');
  assert.equal(soundfuncI18nMod.trSoundFuncDyn('12.0s · 128 BPM · x ∈ [-12, 12]', 'en'), '12.0s · 128 BPM · x ∈ [-12, 12]');
  assert.equal(soundfuncI18nMod.trSoundFunc('Pausa final', 'es'), 'Pausa final');

  // Guard canvas-drawn renderer strings against Spanish regressions
  const checks = [
    ['src/studies/fourier/engine/fourierMath.ts', /'Vista previa FFT'|parecido · /],
    ['src/studies/fourier/engine/waveRenderer.ts', /title: '(?:Diente de sierra|Onda triangular|Tren de pulsos|Rectificada completa|Señal del trazo 2D|Onda cuadrada)'|Señal resultante|Onda individual|Iteración en vivo/],
    ['src/studies/paintstroke/engine/previewRenderer2d.ts', /Óleo Impasto|Acuarela|Acrílico|Carboncillo|Calculando vista previa|Resultado final|Original encuadrada/],
    ['src/studies/pixelcut/engine/previewRenderer2d.ts', /Resultado final|Original encuadrada/],
    ['src/studies/mural/engine/previewRenderer2d.ts', /Imagen original ·|Borde suave/],
  ];
  for (const [rel, pattern] of checks) {
    const src = fs.readFileSync(path.join(frontendDir, rel), 'utf8');
    assert.ok(!pattern.test(src), `Spanish canvas text leaked in ${rel}`);
  }
});

test('videoExportCore getExportResolution maps aspects and qualities and exportEncodedVideoPipeline rejects invalid fps', async () => {
  assert.deepEqual(videoExportCoreMod.getExportResolution('9:16'), { width: 1080, height: 1920 });
  assert.deepEqual(videoExportCoreMod.getExportResolution('1:1'), { width: 1080, height: 1080 });
  assert.deepEqual(videoExportCoreMod.getExportResolution('16:9'), { width: 1920, height: 1080 });
  assert.deepEqual(videoExportCoreMod.getExportResolution('9:16', '720p'), { width: 720, height: 1280 });
  assert.deepEqual(videoExportCoreMod.getExportResolution('1:1', '720p'), { width: 720, height: 720 });
  assert.deepEqual(videoExportCoreMod.getExportResolution('16:9', '720p'), { width: 1280, height: 720 });
  assert.deepEqual(videoExportCoreMod.getExportResolution('9:16', '1440p'), { width: 1440, height: 2560 });
  assert.deepEqual(videoExportCoreMod.getExportResolution('1:1', '1440p'), { width: 1440, height: 1440 });
  assert.deepEqual(videoExportCoreMod.getExportResolution('16:9', '1440p'), { width: 2560, height: 1440 });
  assert.deepEqual(videoExportCoreMod.getExportResolution('9:16', '4k'), { width: 2160, height: 3840 });
  assert.deepEqual(videoExportCoreMod.getExportResolution('1:1', '4k'), { width: 2160, height: 2160 });
  assert.deepEqual(videoExportCoreMod.getExportResolution('16:9', '4k'), { width: 3840, height: 2160 });
  assert.equal(videoExportCoreMod.getQualityLongSide('720p'), 1280);
  assert.equal(videoExportCoreMod.getQualityLongSide('1080p'), 1920);
  assert.equal(videoExportCoreMod.getQualityLongSide('1440p'), 2560);
  assert.equal(videoExportCoreMod.getQualityLongSide('4k'), 3840);
  assert.equal(videoExportCoreMod.getStoredVideoQuality(), '1080p');

  const baseParams = {
    width: 1080,
    height: 1920,
    totalFrames: 1,
    format: 'mp4',
    canvas: {},
    filenamePrefix: 'test',
    renderFrame: () => {},
    audioEnabled: false,
    onProgress: () => {},
  };

  for (const badFps of [0, -24, Number.NaN, Number.POSITIVE_INFINITY]) {
    await assert.rejects(
      () => videoExportCoreMod.exportEncodedVideoPipeline({ ...baseParams, fps: badFps }),
      { message: 'FPS inválido para exportar video.' },
    );
  }
});

test('mathParser supports atan2 and rejects unknown calls inside cmpChain', () => {
  const atan2Res = mathMod.compileMathFormulaProgram('y = atan2(1, 1)');
  assert.equal(atan2Res.error, null);
  const val = atan2Res.evalMain(0);
  assert.ok(val !== null && Math.abs(val - Math.PI / 4) < 1e-12);

  const badCmp = mathMod.compileMathFormulaProgram('y = piecewise(foo(x) < 1, 1, 0)');
  assert.ok(Boolean(badCmp.error) || badCmp.evalMain(0) === null);
});

test('dither handles empty gradient inputs and keeps bayer_2/bayer_8/ordered distinct and deterministic', () => {
  const palette = [
    [0, 0, 0],
    [255, 255, 255],
  ];
  const emptyRgb = ditherMod.quantizeRgbPalette({
    rgb: new Float32Array(0),
    width: 0,
    height: 0,
    palette,
    method: 'gradient',
  });
  assert.equal(emptyRgb.length, 0);

  const levels = [0, 0.25, 0.5, 0.75, 1];
  const emptyScalar = ditherMod.quantizeScalarRamp({
    values: new Float32Array(0),
    width: 0,
    height: 0,
    levels,
    method: 'gradient',
  });
  assert.equal(emptyScalar.length, 0);

  const w = 8;
  const h = 8;
  const vals = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    vals[i] = i / (w * h - 1);
  }
  const rgb = new Float32Array(w * h * 3).fill(115);

  const scalarPatterns = {};
  const rgbPatterns = {};
  for (const method of ['bayer_2', 'bayer_8', 'ordered']) {
    const s1 = ditherMod.quantizeScalarRamp({ values: vals, width: w, height: h, levels, method });
    const s2 = ditherMod.quantizeScalarRamp({ values: vals, width: w, height: h, levels, method });
    assert.deepEqual(Array.from(s1), Array.from(s2));
    scalarPatterns[method] = Array.from(s1).join(',');

    const r1 = ditherMod.quantizeRgbPalette({ rgb, width: w, height: h, palette, method });
    const r2 = ditherMod.quantizeRgbPalette({ rgb, width: w, height: h, palette, method });
    assert.deepEqual(Array.from(r1), Array.from(r2));
    rgbPatterns[method] = Array.from(r1).join(',');
  }

  assert.notEqual(scalarPatterns.bayer_2, scalarPatterns.bayer_8);
  assert.notEqual(scalarPatterns.bayer_2, scalarPatterns.ordered);
  assert.notEqual(scalarPatterns.bayer_8, scalarPatterns.ordered);
  assert.notEqual(rgbPatterns.bayer_2, rgbPatterns.bayer_8);
  assert.notEqual(rgbPatterns.bayer_2, rgbPatterns.ordered);
  assert.notEqual(rgbPatterns.bayer_8, rgbPatterns.ordered);
});

test('asciiExport buildAsciiHtmlDocument defaults to en and honors lang es', () => {
  const grid = {
    cols: 2,
    rows: 1,
    cellLum: new Float32Array([0.1, 0.9]),
    cellRgb: new Uint8Array([20, 40, 60, 200, 220, 240]),
  };
  const htmlDefault = asciiExportMod.buildAsciiHtmlDocument(grid, {
    effect: 'characters',
    charSet: 'auto',
    customChars: ' .#',
    colorMode: 'matrix_green',
  });
  assert.ok(htmlDefault.includes('<html lang="en">'));

  const htmlEs = asciiExportMod.buildAsciiHtmlDocument(grid, {
    effect: 'characters',
    charSet: 'auto',
    customChars: ' .#',
    colorMode: 'matrix_green',
    lang: 'es',
  });
  assert.ok(htmlEs.includes('<html lang="es">'));
});

test('gifEncoder encodeGifKernel rejects frames shorter than width * height * 4', () => {
  assert.throws(
    () =>
      gifMod.encodeGifKernel({
        width: 4,
        height: 4,
        frames: [new Uint8ClampedArray(4 * 4 * 4 - 1)],
        delayCs: 8,
        loopCount: 0,
        maxColors: 16,
      }),
    /Dimensiones de frame RGBA inválidas para GIF\./,
  );
});

test('prism_core.wasm matches decoded PRISM_CORE_WASM_B64 byte-for-byte', () => {
  const onDisk = fs.readFileSync(path.join(frontendDir, 'src/shared/wasm/prism_core.wasm'));
  const decoded = Buffer.from(wasmBytesMod.PRISM_CORE_WASM_B64, 'base64');
  assert.ok(onDisk.length > 0);
  assert.equal(decoded.length, onDisk.length);
  assert.equal(Buffer.compare(decoded, onDisk), 0);
});

test('labI18n and soundfunc i18n Wave 2 keys and dynamic templates translate cleanly', () => {
  const { LAB_EN_MAP, trLabText, trLabDynamic } = labI18nMod;
  const requiredLabKeys = [
    ['Lápiz natural', 'Natural pencil'],
    ['No se pudo generar la imagen PNG.', 'Could not generate PNG image.'],
    ['Ingresa una URL de imagen válida.', 'Enter a valid image URL.'],
    ['GIF listo.', 'GIF ready.'],
    ['Pavel N-S', 'Pavel N-S'],
  ];
  for (const [es, en] of requiredLabKeys) {
    assert.ok(Object.prototype.hasOwnProperty.call(LAB_EN_MAP, es), `Missing LAB_EN_MAP key: ${es}`);
    assert.equal(trLabText(es, 'en'), en);
  }
  assert.equal(trLabDynamic('Capturando cuadro 1/42…', 'en'), 'Capturing frame 1/42…');
  assert.equal(trLabDynamic('Comprimiendo GIF 50%…', 'en'), 'Compressing GIF 50%…');

  assert.equal(soundfuncI18nMod.trSoundFuncDyn('preset "Dreamy"', 'en'), 'preset "Dreamy"');
  assert.equal(soundfuncI18nMod.trSoundFuncDyn('preset "Sub Láser"', 'en'), 'preset "Sub Laser"');
  assert.equal(soundfuncI18nMod.trSoundFunc('Paso', 'en'), 'Step');
  assert.ok(
    Object.prototype.hasOwnProperty.call(
      soundfuncI18nMod.SOUNDFUNC_EN_MAP,
      'Error en el Worker de codificación GIF.',
    ),
  );
  assert.equal(
    soundfuncI18nMod.trSoundFunc('Error en el Worker de codificación GIF.', 'en'),
    'Error in the GIF encoder Worker.',
  );
});

test('videoExportCore buildIsoBmffVideoParts aliases chunks without copying and matches buildIsoBmffVideoFile', () => {
  const vChunk0 = new Uint8Array([0, 0, 0, 2, 0x65, 0x88]);
  const vChunk1 = new Uint8Array([0, 0, 0, 2, 0x41, 0x9a]);
  const aChunk0 = new Uint8Array([0x21, 0x10, 0x05, 0x20]);
  const params = {
    width: 64,
    height: 64,
    fps: 30,
    videoDescription: new Uint8Array([1, 0x64, 0, 0x2a, 0xff]),
    videoChunks: [
      { type: 'key', ts: 0, bytes: vChunk0 },
      { type: 'delta', ts: 33333, bytes: vChunk1 },
    ],
    audioDescription: new Uint8Array([0x11, 0x90]),
    audioSampleRate: 48000,
    audioChannels: 2,
    audioChunks: [{ ts: 0, bytes: aChunk0 }],
    format: 'mp4',
  };
  const parts = videoExportCoreMod.buildIsoBmffVideoParts(params);
  assert.equal(parts.length, 6);
  assert.equal(parts[3], vChunk0);
  assert.equal(parts[4], vChunk1);
  assert.equal(parts[5], aChunk0);

  const flatFromParts = new Uint8Array(parts.reduce((acc, p) => acc + p.length, 0));
  let off = 0;
  for (const p of parts) {
    flatFromParts.set(p, off);
    off += p.length;
  }
  const flatFile = videoExportCoreMod.buildIsoBmffVideoFile(params);
  assert.deepEqual(Array.from(flatFromParts), Array.from(flatFile));
  assert.equal(String.fromCharCode(flatFile[4], flatFile[5], flatFile[6], flatFile[7]), 'ftyp');
  const mdatPos = parts[0].length + parts[1].length;
  assert.equal(String.fromCharCode(flatFile[mdatPos + 4], flatFile[mdatPos + 5], flatFile[mdatPos + 6], flatFile[mdatPos + 7]), 'mdat');
});

test('pixelcut timelinePlanner doubles cleanly and evaluates intro/slicing/pause/reveal', () => {
  const plan = pixelcutPlannerMod.buildTimelinePlan(256, 1.0, 0.8, 3.0);
  assert.equal(plan.finalCols * plan.finalRows, 256);
  assert.ok(plan.cuts.length > 0 && plan.pauses.length > 0);
  assert.ok(plan.totalDurationSec > plan.introHoldSec + 3.0);

  for (let i = 1; i < plan.cuts.length; i++) {
    assert.ok(plan.cuts[i].startTime >= plan.cuts[i - 1].endTime - 1e-6);
    assert.equal(plan.cuts[i].cutNumber, plan.cuts[i - 1].cutNumber + 1);
  }

  const intro = pixelcutPlannerMod.evaluateTimelineAt(plan, 0.1);
  assert.equal(intro.phase, 'intro');
  assert.equal(intro.totalPixels, 1);

  const midCut = plan.cuts[0];
  const slicing = pixelcutPlannerMod.evaluateTimelineAt(plan, (midCut.startTime + midCut.endTime) * 0.5);
  assert.equal(slicing.phase, 'slicing');
  assert.ok(slicing.activeCut !== null);

  const endPause = plan.pauses[0];
  const paused = pixelcutPlannerMod.evaluateTimelineAt(plan, (endPause.startTime + endPause.endTime) * 0.5);
  assert.equal(paused.phase, 'pause');

  const revealed = pixelcutPlannerMod.evaluateTimelineAt(plan, plan.totalDurationSec);
  assert.equal(revealed.phase, 'reveal');
  assert.equal(revealed.revealProgress, 1);
  assert.equal(revealed.totalPixels, 256);
});

test('mural timelinePlanner aligns camera and completes paint across all 3 modes', () => {
  for (const muralMode of ['combo', 'orbit', 'paint']) {
    const plan = muralPlannerMod.buildMuralTimeline(
      { muralMode, orbitSide: 'left', animSpeed: 1.0, revealHoldSec: 4.0 },
      12000,
    );
    assert.ok(plan.totalDurationSec > plan.holdStartSec);
    if (muralMode === 'orbit') {
      assert.equal(plan.paintPulseTimes.length, 0);
    } else {
      assert.ok(plan.paintPulseTimes.length > 0);
    }

    const startPose = muralPlannerMod.evaluateMuralTimelineAt(plan, 0);
    if (muralMode === 'orbit') {
      assert.equal(startPose.paintProgress, 1);
    } else {
      assert.equal(startPose.paintProgress, 0);
    }

    const endPose = muralPlannerMod.evaluateMuralTimelineAt(plan, plan.totalDurationSec);
    assert.equal(endPose.phase, 'reveal');
    assert.equal(endPose.alignProgress, 1);
    assert.equal(endPose.paintProgress, 1);
    assert.ok(Math.abs(endPose.yawOffsetRad) < 1e-9);
    assert.ok(Math.abs(endPose.pitchOffsetRad) < 1e-9);
  }
});

test('paintstroke timelinePlanner handles intro, binary-search active stroke, pause, and final hold', () => {
  const plan = {
    introHoldSec: 0.6,
    finalHoldSec: 2.0,
    totalDurationSec: 4.2,
    strokes: [
      {
        startTime: 0.6,
        endTime: 1.2,
        x0: 0.1,
        y0: 0.2,
        cx: 0.3,
        cy: 0.25,
        x1: 0.5,
        y1: 0.3,
        rgb: [220, 80, 40],
        stageName: 'Base',
        detailPct: 50,
      },
      {
        startTime: 1.6,
        endTime: 2.2,
        x0: 0.5,
        y0: 0.3,
        cx: 0.7,
        cy: 0.5,
        x1: 0.8,
        y1: 0.7,
        rgb: [40, 120, 220],
        stageName: 'Detail',
        detailPct: 100,
      },
    ],
    pauses: [
      {
        startTime: 1.2,
        endTime: 1.6,
        strokesCompleted: 1,
        stageName: 'Base',
        detailPct: 50,
      },
    ],
  };

  assert.equal(paintstrokePlannerMod.evaluatePaintTimelineAt(plan, 0.2, 3, 4).phase, 'intro');
  const active = paintstrokePlannerMod.evaluatePaintTimelineAt(plan, 0.9, 3, 4);
  assert.equal(active.phase, 'painting');
  assert.equal(active.completedCount, 0);
  assert.ok(active.activeStroke !== null);
  assert.equal(active.brushPose.touchingCanvas, true);

  const pause = paintstrokePlannerMod.evaluatePaintTimelineAt(plan, 1.4, 3, 4);
  assert.equal(pause.phase, 'pause');
  assert.equal(pause.completedCount, 1);

  const done = paintstrokePlannerMod.evaluatePaintTimelineAt(plan, 4.2, 3, 4);
  assert.equal(done.phase, 'reveal');
  assert.equal(done.completedCount, 2);
  assert.equal(done.revealProgress, 1);
});

test('ascii effectsCatalog keeps 105 unique effect IDs mapped to declared categories', () => {
  const catIds = new Set(effectsCatalogMod.ASCII_CATEGORIES.map((c) => c.id));
  const seen = new Set();
  for (const eff of effectsCatalogMod.ASCII_EFFECTS) {
    assert.ok(!seen.has(eff.id), `Duplicate effect ID: ${eff.id}`);
    seen.add(eff.id);
    assert.ok(catIds.has(eff.category), `Unknown category ${eff.category} for ${eff.id}`);
  }
  assert.equal(effectsCatalogMod.ASCII_EFFECTS.length, 105);
});

test('mathParser supports phi, rejects f(x)==1 as fn def, and prefers bare expr over helper const', () => {
  const phiProg = mathMod.compileMathFormulaProgram('y = phi');
  assert.equal(phiProg.error, null);
  assert.ok(Math.abs(phiProg.evalMain(0) - (1 + Math.sqrt(5)) / 2) < 1e-12);

  const cmpProg = mathMod.compileMathFormulaProgram('f(t) = t\ny = piecewise(f(x) == 1, 10, 0)');
  assert.equal(cmpProg.error, null);
  assert.equal(cmpProg.evalMain(1), 10);
  assert.equal(cmpProg.evalMain(2), 0);

  const helperFirst = mathMod.compileMathFormulaProgram('a = 3\na * x');
  assert.equal(helperFirst.error, null);
  assert.equal(helperFirst.evalMain(4), 12);
});

test('prism-core WASM remaining wrappers parity, overflow guards, and subarray handling', async () => {
  const exportsObj = await wasmMod.initPrismCore();
  assert.ok(exportsObj !== null);

  // Scalar ramp
  const ramp = wasmMod.wasmQuantizeScalarRamp({
    values: new Float32Array([0, 0.25, 0.5, 0.75, 1, 0.1, 0.4, 0.8, 0.2]),
    width: 3,
    height: 3,
    levels: [0, 0.33, 0.67, 1],
    methodCode: 0,
  });
  assert.ok(ramp && ramp.length === 9);

  // detectBpm huge finite fs must return null instead of trapping WASM
  assert.equal(wasmMod.wasmDetectBpm(new Float32Array(256), 1e12), null);
  const yinNeg = wasmMod.wasmEstimatePitchYin(new Float32Array(1024), -1, 512, 44100, 60, 1200, 0.15);
  assert.equal(yinNeg, null);

  // YIN pitch A4 (440 Hz)
  const fs = 44100;
  const sig = new Float32Array(4096);
  for (let i = 0; i < sig.length; i++) sig[i] = Math.sin((2 * Math.PI * 440 * i) / fs);
  const f0 = wasmMod.wasmEstimatePitchYin(sig, 0, 1024, fs, 60, 1200, 0.15);
  assert.ok(
    f0 && f0.detected && f0.pitch && Math.abs(f0.pitch.hz - 440) < 2.0,
    `Expected ~440Hz, got ${JSON.stringify(f0)}`,
  );

  // paintErrorBuf (with oversized buffers exercising subarray(0, rgbaBytes)) & paintGradientField
  const t = new Uint8ClampedArray(8 * 8 * 4 + 16).fill(200);
  const s = new Uint8ClampedArray(8 * 8 * 4 + 16).fill(100);
  const errBuf = new Float32Array(64);
  const errOk = wasmMod.wasmPaintErrorBuf(t, s, errBuf);
  assert.ok(errOk && errBuf[0] > 0);
  const rawLum = new Float32Array(8 * 8);
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) rawLum[y * 8 + x] = x / 7;
  }
  const gf = wasmMod.wasmPaintGradientField(rawLum, 8, 8);
  assert.ok(gf && gf.gradMag.length === 64 && gf.tangentAngle.length === 64 && gf.gradMag[20] > 0);

  // paintNearestNeighbor accepts subarray views cleanly
  const nx = new Float32Array([0.1, 0.9, 0.5, 0.2, 0.8]);
  const ny = new Float32Array([0.1, 0.9, 0.5, 0.2, 0.8]);
  const x1 = new Float32Array([0.15, 0.95, 0.52, 0.25, 0.85]);
  const y1 = new Float32Array([0.15, 0.95, 0.52, 0.25, 0.85]);
  const nn = wasmMod.wasmPaintNearestNeighbor(
    nx.subarray(0, 3),
    ny.subarray(0, 3),
    x1.subarray(0, 3),
    y1.subarray(0, 3),
    0.5,
    0.5,
  );
  assert.ok(nn && nn.length === 3 && nn[0] === 2);

  // bgFloodFill marks border as background (0) and keeps dark center as foreground (1)
  const img = new Uint8ClampedArray(5 * 5 * 4);
  for (let y = 0; y < 5; y++) {
    for (let x = 0; x < 5; x++) {
      const o = (y * 5 + x) * 4;
      const isCenter = x === 2 && y === 2;
      img[o] = isCenter ? 10 : 250;
      img[o + 1] = isCenter ? 10 : 250;
      img[o + 2] = isCenter ? 10 : 250;
      img[o + 3] = 255;
    }
  }
  const fgMask = wasmMod.wasmBgFloodFill(img, 5, 5, [[250, 250, 250]], 400, true);
  assert.ok(fgMask && fgMask.length === 25 && fgMask[0] === 0 && fgMask[2 * 5 + 2] === 1);

  // stringArt greedy happy path
  const nails = Array.from({ length: 16 }, (_, i) => ({
    x: Math.round(15 + 12 * Math.cos((2 * Math.PI * i) / 16)),
    y: Math.round(15 + 12 * Math.sin((2 * Math.PI * i) / 16)),
  }));
  const resGrid = new Float32Array(32 * 32);
  for (let x = 3; x <= 27; x++) resGrid[15 * 32 + x] = 255;
  const chords = wasmMod.wasmStringArtGreedy({
    residual: resGrid,
    strideW: 32,
    nails,
    maxLines: 5,
    minDist: 2,
    subtractAmt: 40,
    startNail: 0,
    isSumMode: true,
  });
  assert.ok(chords && chords.length >= 2);
});

test('videoExportCore emits valid MOV/audio-less boxes, base-128 esds, and synthesized 44.1kHz mono ASC', () => {
  const v0 = new Uint8Array([0, 0, 0, 2, 0x65, 0x88]);
  const movBytes = videoExportCoreMod.buildIsoBmffVideoFile({
    width: 64,
    height: 64,
    fps: 30,
    videoDescription: new Uint8Array([1, 0x64, 0, 0x2a, 0xff]),
    videoChunks: [{ type: 'key', ts: 0, bytes: v0 }],
    audioDescription: null,
    audioSampleRate: 48000,
    audioChannels: 2,
    audioChunks: [],
    format: 'mov',
  });
  assert.equal(String.fromCharCode(movBytes[8], movBytes[9], movBytes[10], movBytes[11]), 'qt  ');
  const txt = Buffer.from(movBytes).toString('latin1');
  for (const box of ['moov', 'stss', 'stsz', 'stco', 'mdat']) {
    assert.ok(txt.includes(box), `Missing box ${box} in MOV output`);
  }

  // Synthesized 44.1 kHz mono ASC ([0x12, 0x08]) and base-128 descriptor length
  const mp4Mono = videoExportCoreMod.buildIsoBmffVideoFile({
    width: 64,
    height: 64,
    fps: 30,
    videoDescription: new Uint8Array([1, 0x64, 0, 0x2a, 0xff]),
    videoChunks: [{ type: 'key', ts: 0, bytes: v0 }],
    audioDescription: null,
    audioSampleRate: 44100,
    audioChannels: 1,
    audioChunks: [{ ts: 0, bytes: new Uint8Array([0x21, 0x10]) }],
    format: 'mp4',
  });
  const monoBuf = Buffer.from(mp4Mono);
  assert.ok(monoBuf.includes(Buffer.from([0x05, 0x02, 0x12, 0x08])));

  const longAsc = new Uint8Array(140).fill(0x11);
  const mp4Long = videoExportCoreMod.buildIsoBmffVideoFile({
    width: 64,
    height: 64,
    fps: 30,
    videoDescription: new Uint8Array([1, 0x64, 0, 0x2a, 0xff]),
    videoChunks: [{ type: 'key', ts: 0, bytes: v0 }],
    audioDescription: longAsc,
    audioSampleRate: 48000,
    audioChannels: 2,
    audioChunks: [{ ts: 0, bytes: new Uint8Array([0x21, 0x10]) }],
    format: 'mp4',
  });
  assert.ok(Buffer.from(mp4Long).includes(Buffer.from([0x05, 0x81, 0x0c])));
  assert.throws(() =>
    videoExportCoreMod.buildIsoBmffVideoParts({
      width: 63,
      height: 64,
      fps: 30,
      videoDescription: new Uint8Array([1]),
      videoChunks: [{ type: 'key', ts: 0, bytes: v0 }],
      audioDescription: null,
      audioSampleRate: 48000,
      audioChannels: 2,
      audioChunks: [],
      format: 'mp4',
    }),
  );
});

test('dither atkinson, burkes, and sierra_lite are deterministic and distinct from error_diffusion', () => {
  const w = 16;
  const h = 16;
  const levels = [0, 85, 170, 255];
  const vals = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) vals[i] = (i / (w * h - 1)) * 255;
  const out = {};
  for (const m of ['error_diffusion', 'atkinson', 'burkes', 'sierra_lite']) {
    const a = Array.from(ditherMod.quantizeScalarRamp({ values: vals, width: w, height: h, levels, method: m })).join(',');
    const b = Array.from(ditherMod.quantizeScalarRamp({ values: vals, width: w, height: h, levels, method: m })).join(',');
    assert.equal(a, b, `${m} must be deterministic`);
    out[m] = a;
  }
  assert.notEqual(out.atkinson, out.error_diffusion);
  assert.notEqual(out.burkes, out.error_diffusion);
  assert.notEqual(out.sierra_lite, out.error_diffusion);
});

test('iniciar.py enforces strict Host parsing, targets final </head>, and blocks encoded redirects', () => {
  const repoRoot = path.resolve(frontendDir, '..');
  execFileSync(
    'python3',
    [
      '-c',
      `import sys; sys.path.insert(0, ${JSON.stringify(repoRoot)}); import iniciar
assert iniciar._parse_local_host_header('127.0.0.1:4198') == ('127.0.0.1', 4198)
assert iniciar._parse_local_host_header('localhost:4198') == ('localhost', 4198)
for bad in ['[::1]:4198', 'localhost:80@evil.com', '127.0.0.1:abc', '127.0.0.1:99999', 'evil.com:4198', '127.0.0.1/x']:
    assert iniciar._parse_local_host_header(bad) is None, bad
for bad_u in ['https://www.youtube.com//redirect?q=x', 'https://www.youtube.com/%72edirect?q=x']:
    try:
        iniciar.validate_youtube_url(bad_u)
        raise AssertionError('Should reject ' + bad_u)
    except ValueError:
        pass
sample = b'<html><head><script>const x="</head>";</script></head><body>ok</body></html>'
inj = iniciar._inject_yt_meta(sample)
assert inj.index(b'prism-yt-api') > inj.index(b'const x="</head>"')
`,
    ],
    { stdio: 'pipe' },
  );
});
