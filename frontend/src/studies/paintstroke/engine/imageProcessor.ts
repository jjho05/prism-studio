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
} from '../types/paint';

export { computeAutoCenterTransform, trimTransparentOuterPadding };

export interface ProcessedImageResult {
  originalCanvas: HTMLCanvasElement;
  preparedCanvas: HTMLCanvasElement;
  fgMask: Uint8Array;
  width: number;
  height: number;
  canvasWorldW: number;
  canvasWorldH: number;
  sourceWidth: number;
  sourceHeight: number;
  thumbDataUrl: string;
}

export function computeCanvasAspectRatio(
  mode: SlabAspectMode,
  sourceW: number,
  sourceH: number,
): number {
  return computeAspectRatioFromMode(mode, sourceW, sourceH);
}

export function detectBalancedBlockColor(source: HTMLCanvasElement | HTMLImageElement): string {
  return detectBalancedSurfaceColor(source, '#f5f2eb', 'easel');
}

export function buildAdaptedCanvasImage(params: {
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
    maxSide: 1080,
    targetArea: 8.4,
    maxWorldDim: 3.65,
  });

  return {
    originalCanvas: res.originalCanvas,
    preparedCanvas: res.preparedCanvas,
    fgMask: res.fgMask,
    width: res.width,
    height: res.height,
    canvasWorldW: res.worldWidth,
    canvasWorldH: res.worldDepth,
    sourceWidth: res.sourceWidth,
    sourceHeight: res.sourceHeight,
    thumbDataUrl: res.thumbDataUrl,
  };
}
