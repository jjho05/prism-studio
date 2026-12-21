import {
  buildAdaptedSurfaceImage,
  computeAspectRatioFromMode,
  computeAutoCenterTransform,
  detectBalancedSurfaceColor,
  trimTransparentOuterPadding,
} from '../../../shared/imageFraming';
import type {
  BgMode,
  BlockBgStyle,
  CustomBgSeed,
  ImageFitMode,
  SlabAspectMode,
} from '../types/mural';

export { computeAutoCenterTransform, trimTransparentOuterPadding };

export interface ProcessedImageResult {
  originalCanvas: HTMLCanvasElement;
  preparedCanvas: HTMLCanvasElement;
  /** Prepared image preserving alpha channel so hillside houses show untouched outside the subject silhouette. */
  alphaMaskCanvas: HTMLCanvasElement;
  fgMask: Uint8Array;
  width: number;
  height: number;
  muralWorldW: number;
  muralWorldH: number;
  sourceWidth: number;
  sourceHeight: number;
  thumbDataUrl: string;
}

export function computeMuralAspectRatio(
  mode: SlabAspectMode,
  sourceW: number,
  sourceH: number,
): number {
  return computeAspectRatioFromMode(mode, sourceW, sourceH);
}

export function detectBalancedMuralColor(source: HTMLCanvasElement | HTMLImageElement): string {
  return detectBalancedSurfaceColor(source, '#2596e8', 'easel');
}

export function buildAdaptedMuralImage(params: {
  source: HTMLCanvasElement | HTMLImageElement;
  slabAspect: SlabAspectMode;
  bgMode: BgMode;
  bgTol: number;
  blockBgStyle: BlockBgStyle;
  bgFillColor: string;
  bgFillColor2: string;
  fitMode: ImageFitMode;
  imagePaddingPct: number;
  imageZoom: number;
  imageOffsetX: number;
  imageOffsetY: number;
  customBgSeeds: CustomBgSeed[];
}): ProcessedImageResult {
  const res = buildAdaptedSurfaceImage({
    ...params,
    maxSide: 900,
    targetArea: 14.5,
    maxWorldDim: 5.0,
  });

  // Build an alpha-aware mural texture so transparent background / eyedropper-removed
  // pixels leave the hillside houses unpainted (or showing the optional halo zone).
  const alphaMaskCanvas = document.createElement('canvas');
  alphaMaskCanvas.width = res.width;
  alphaMaskCanvas.height = res.height;
  const aCtx = alphaMaskCanvas.getContext('2d', { willReadFrequently: true })!;
  aCtx.drawImage(res.preparedCanvas, 0, 0);

  if (params.bgMode !== 'keep' || params.customBgSeeds.length > 0) {
    const imgData = aCtx.getImageData(0, 0, res.width, res.height);
    const data = imgData.data;
    const mask = res.fgMask;
    const count = Math.min(mask.length, res.width * res.height);
    for (let i = 0; i < count; i++) {
      if (mask[i] === 0) {
        data[i * 4 + 3] = 0;
      }
    }
    aCtx.putImageData(imgData, 0, 0);
  } else {
    // Even in 'keep' mode, preserve intrinsic PNG transparency from the original framing.
    const oCanvas = document.createElement('canvas');
    oCanvas.width = res.width;
    oCanvas.height = res.height;
    const oCtx = oCanvas.getContext('2d', { willReadFrequently: true })!;
    oCtx.drawImage(res.originalCanvas, 0, 0, res.width, res.height);
    const oData = oCtx.getImageData(0, 0, res.width, res.height).data;
    let hasAlpha = false;
    for (let i = 3; i < oData.length; i += 16) {
      if (oData[i] < 240) {
        hasAlpha = true;
        break;
      }
    }
    if (hasAlpha) {
      const mData = aCtx.getImageData(0, 0, res.width, res.height);
      const md = mData.data;
      for (let i = 3; i < md.length; i += 4) {
        md[i] = oData[i];
      }
      aCtx.putImageData(mData, 0, 0);
    }
  }

  return {
    originalCanvas: res.originalCanvas,
    preparedCanvas: res.preparedCanvas,
    alphaMaskCanvas,
    fgMask: res.fgMask,
    width: res.width,
    height: res.height,
    muralWorldW: res.worldWidth,
    muralWorldH: res.worldDepth,
    sourceWidth: res.sourceWidth,
    sourceHeight: res.sourceHeight,
    thumbDataUrl: res.thumbDataUrl,
  };
}
