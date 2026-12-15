export interface ChromaStats {
  isAchromatic: boolean;
  avgChroma: number;
  satFrac: number;
}

/** Measures whether an RGBA image buffer is visually black-and-white / monochrome. */
export function analyzeRgbaChroma(
  rgba: Uint8ClampedArray,
  mask?: Uint8Array | null,
  sampleTarget = 2400,
): ChromaStats {
  const totalPx = Math.floor(rgba.length / 4);
  if (totalPx <= 0) {
    return { isAchromatic: false, avgChroma: 0, satFrac: 0 };
  }
  const stride = Math.max(1, Math.floor(totalPx / sampleTarget));
  let count = 0;
  let chromaSum = 0;
  let satCount = 0;

  for (let i = 0; i < totalPx; i += stride) {
    if (mask && !mask[i]) continue;
    const o = i * 4;
    if (rgba[o + 3] < 96) continue;
    const r = rgba[o];
    const g = rgba[o + 1];
    const b = rgba[o + 2];
    const ch = Math.max(r, g, b) - Math.min(r, g, b);
    chromaSum += ch;
    if (ch > 24) satCount++;
    count++;
  }

  if (count === 0) {
    return { isAchromatic: false, avgChroma: 0, satFrac: 0 };
  }
  const avgChroma = chromaSum / count;
  const satFrac = satCount / count;
  return {
    isAchromatic: avgChroma < 9.5 && satFrac < 0.025,
    avgChroma,
    satFrac,
  };
}

export function lumaByte(r: number, g: number, b: number): number {
  return Math.max(0, Math.min(255, Math.round(0.299 * r + 0.587 * g + 0.114 * b)));
}

/** Strips faint JPEG/antialiasing chroma fringes from visually black-and-white images. */
export function neutralizeRgbaInPlace(
  rgba: Uint8ClampedArray,
  mask?: Uint8Array | null,
): void {
  const totalPx = Math.floor(rgba.length / 4);
  for (let i = 0; i < totalPx; i++) {
    if (mask && !mask[i]) continue;
    const o = i * 4;
    if (rgba[o + 3] === 0) continue;
    const lum = lumaByte(rgba[o], rgba[o + 1], rgba[o + 2]);
    rgba[o] = lum;
    rgba[o + 1] = lum;
    rgba[o + 2] = lum;
  }
}
