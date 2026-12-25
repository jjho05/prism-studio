import React from 'react';
import * as THREE from 'three';
import { rangeFillStyle } from './brandIcons';
import { useI18n } from './i18nContext';

export interface CameraFramingPreset {
  fov: number;
  lookY: number;
  offsetY: number;
  offsetZ: number;
}

/**
 * Positions a perspective camera along its view ray toward `(0, lookY, 0)`,
 * keeping framing centered while scaling distance by `sizeBoost / cameraZoom`.
 */
export function applyPerspectiveCameraFraming(
  camera: THREE.PerspectiveCamera,
  preset: CameraFramingPreset,
  sizeBoost: number,
  cameraZoom: number,
): void {
  const safeZoom = Math.max(0.65, Math.min(1.5, Number.isFinite(cameraZoom) ? cameraZoom : 1.0));
  const camScale = sizeBoost / safeZoom;
  camera.fov = preset.fov;
  camera.position.set(0.0, preset.lookY + preset.offsetY * camScale, preset.offsetZ * camScale);
  camera.lookAt(0, preset.lookY, 0);
  camera.updateProjectionMatrix();
}

interface StudioCameraZoomSliderProps {
  value: number;
  disabled?: boolean;
  label?: string;
  ariaLabel?: string;
  min?: number;
  max?: number;
  onChange: (nextZoom: number) => void;
}

export const StudioCameraZoomSlider: React.FC<StudioCameraZoomSliderProps> = ({
  value,
  disabled = false,
  label,
  ariaLabel,
  min = 0.65,
  max = 1.5,
  onChange,
}) => {
  const { t } = useI18n();
  const resolvedLabel = label ?? t('camera.defaultLabel');
  const resolvedAria = ariaLabel ?? t('camera.defaultAria');
  const safeZoom = Number.isFinite(value) ? value : 1.0;
  const isModified = Math.abs(safeZoom - 1.0) > 0.01;

  return (
    <div className="macos-slider-group">
      <div className="macos-slider-head">
        <span>{resolvedLabel}</span>
        <span className="macos-val-text" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span>{safeZoom.toFixed(2)}×</span>
          {isModified && (
            <button
              type="button"
              className="macos-btn macos-btn-xs"
              style={{ height: 24, padding: '0 7px', fontSize: 10 }}
              disabled={disabled}
              title={t('camera.resetTitle')}
              onClick={() => onChange(1.0)}
            >
              1.0×
            </button>
          )}
        </span>
      </div>
      <input
        type="range"
        className="macos-range"
        style={rangeFillStyle(safeZoom, min, max)}
        min={min}
        max={max}
        step={0.01}
        disabled={disabled}
        value={safeZoom}
        aria-label={resolvedAria}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
    </div>
  );
};
