import React from 'react';
import { COMMON_EN_MAP, lookupEn } from './i18nCommon';
import { useI18n } from './i18nContext';

export type StageCanvasAspect = '9:16' | '1:1' | '16:9';

export const STAGE_ASPECT_OPTIONS: ReadonlyArray<{
  id: StageCanvasAspect;
  label: string;
  title: string;
}> = [
  { id: '9:16', label: '9:16', title: 'Vertical (1080×1920)' },
  { id: '1:1', label: '1:1', title: 'Cuadrado (1080×1080)' },
  { id: '16:9', label: '16:9', title: 'Horizontal (1920×1080)' },
];

export function getStageInternalResolution(aspect: StageCanvasAspect): { w: number; h: number } {
  if (aspect === '9:16') return { w: 1080, h: 1920 };
  if (aspect === '1:1') return { w: 1080, h: 1080 };
  return { w: 1920, h: 1080 };
}

export function computeWorkspaceGridStyle(
  isLightWorkspace: boolean,
  zoom: number,
  pan: { x: number; y: number },
): React.CSSProperties {
  const gridSize = Math.max(14, Math.min(64, Math.round(26 * zoom)));
  return {
    '--ws-dot': isLightWorkspace ? 'rgba(10, 10, 14, 0.055)' : 'rgba(255, 255, 255, 0.04)',
    backgroundSize: `${gridSize}px ${gridSize}px`,
    backgroundPosition: `calc(50% + ${pan.x.toFixed(1)}px) calc(50% + ${pan.y.toFixed(1)}px)`,
  } as React.CSSProperties;
}

export interface StageZoomHudProps {
  zoom: number;
  pan: { x: number; y: number };
  onReset: () => void;
  onStepZoom: (factor: number) => void;
  stepFactor?: number;
  minZoom?: number;
  maxZoom?: number;
}

export const StageZoomHud: React.FC<StageZoomHudProps> = ({
  zoom,
  pan,
  onReset,
  onStepZoom,
  stepFactor = 1.15,
  minZoom,
  maxZoom,
}) => {
  const { locale } = useI18n();
  const tx = (s: string) => lookupEn(COMMON_EN_MAP, s, locale);
  const pct = Math.round(zoom * 100);
  const isMoved = Math.abs(zoom - 1) > 0.01 || Math.hypot(pan.x, pan.y) > 2;
  const atMinZoom = minZoom !== undefined && zoom <= minZoom + 1e-3;
  const atMaxZoom = maxZoom !== undefined && zoom >= maxZoom - 1e-3;

  return (
    <div className="workspace-zoom-hud" role="group" aria-label={tx('Controles de zoom del área de trabajo')}>
      {isMoved && (
        <button
          type="button"
          className="zoom-hud-reset"
          title={tx('Centrar en pantalla')}
          onClick={onReset}
        >
          {tx('Centrar')}
        </button>
      )}
      <button
        type="button"
        className="zoom-hud-btn"
        disabled={atMinZoom}
        onClick={() => onStepZoom(1 / stepFactor)}
        title={tx('Alejar')}
        aria-label={tx('Alejar')}
      >
        −
      </button>
      <button
        type="button"
        className="zoom-hud-readout"
        onClick={onReset}
        aria-label={locale === 'en' ? `Reset zoom (${pct}%)` : `Restablecer zoom (${pct}%)`}
        title={tx('Clic para restablecer vista (100%)')}
      >
        {pct}%
      </button>
      <button
        type="button"
        className="zoom-hud-btn"
        disabled={atMaxZoom}
        onClick={() => onStepZoom(stepFactor)}
        title={tx('Acercar')}
        aria-label={tx('Acercar')}
      >
        +
      </button>
    </div>
  );
};
