import { analyzeRgbaChroma, neutralizeRgbaInPlace } from '../../../shared/colorNeutrality';

export interface SampledImage {
  width: number;
  height: number;
  data: Uint8ClampedArray;
  sourceCanvas: HTMLCanvasElement;
}

export function prepareAdaptedSampledImage(sourceCanvas: HTMLCanvasElement): SampledImage {
  const w = Math.max(64, sourceCanvas.width);
  const h = Math.max(64, sourceCanvas.height);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(sourceCanvas, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  if (analyzeRgbaChroma(imgData.data, null, 2000).isAchromatic) {
    neutralizeRgbaInPlace(imgData.data);
    ctx.putImageData(imgData, 0, 0);
  }

  return {
    width: w,
    height: h,
    data: imgData.data,
    sourceCanvas: canvas,
  };
}

export function sampleGridByEdges(
  img: SampledImage,
  xEdges: number[],
  zEdges: number[],
): Float32Array {
  const cols = xEdges.length - 1;
  const rows = zEdges.length - 1;
  const out = new Float32Array(cols * rows * 3);
  const { width, height, data } = img;

  for (let r = 0; r < rows; r++) {
    const y0 = Math.floor(zEdges[r] * height);
    const y1 = Math.max(y0 + 1, Math.floor(zEdges[r + 1] * height));
    for (let c = 0; c < cols; c++) {
      const x0 = Math.floor(xEdges[c] * width);
      const x1 = Math.max(x0 + 1, Math.floor(xEdges[c + 1] * width));

      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let count = 0;

      const stepY = Math.max(1, Math.floor((y1 - y0) / 16));
      const stepX = Math.max(1, Math.floor((x1 - x0) / 16));

      for (let y = y0; y < y1; y += stepY) {
        const rowOff = y * width * 4;
        for (let x = x0; x < x1; x += stepX) {
          const idx = rowOff + x * 4;
          sumR += data[idx];
          sumG += data[idx + 1];
          sumB += data[idx + 2];
          count++;
        }
      }

      const outIdx = (r * cols + c) * 3;
      const inv = count > 0 ? 1 / (count * 255) : 1 / 255;
      out[outIdx] = sumR * inv;
      out[outIdx + 1] = sumG * inv;
      out[outIdx + 2] = sumB * inv;
    }
  }

  return out;
}
