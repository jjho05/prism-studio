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
} from '../types/pixelcut';

export { computeAutoCenterTransform, trimTransparentOuterPadding };

export interface ProcessedImageResult {
  originalCanvas: HTMLCanvasElement;
  preparedCanvas: HTMLCanvasElement;
  fgMask: Uint8Array;
  width: number;
  height: number;
  slabWidth: number;
  slabDepth: number;
  sourceWidth: number;
  sourceHeight: number;
  thumbDataUrl: string;
}

export function computeSlabAspectRatio(
  mode: SlabAspectMode,
  sourceW: number,
  sourceH: number,
): number {
  return computeAspectRatioFromMode(mode, sourceW, sourceH);
}

export function detectBalancedBlockColor(source: HTMLCanvasElement | HTMLImageElement): string {
  return detectBalancedSurfaceColor(source, '#8fa1b3', 'slate');
}

export function buildAdaptedBlockImage(params: {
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
    maxSide: 560,
    targetArea: 8.6,
    maxWorldDim: 3.7,
  });

  return {
    originalCanvas: res.originalCanvas,
    preparedCanvas: res.preparedCanvas,
    fgMask: res.fgMask,
    width: res.width,
    height: res.height,
    slabWidth: res.worldWidth,
    slabDepth: res.worldDepth,
    sourceWidth: res.sourceWidth,
    sourceHeight: res.sourceHeight,
    thumbDataUrl: res.thumbDataUrl,
  };
}
