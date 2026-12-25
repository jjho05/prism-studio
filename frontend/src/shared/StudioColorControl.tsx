import React from 'react';
import { useI18n } from './i18nContext';

export interface StudioColorAutoRowProps {
  label: string;
  value: string;
  fallbackHex: string;
  swatches?: ReadonlyArray<string>;
  disabled?: boolean;
  onChange: (next: string) => void;
}

/**
 * Shared Auto-vs-Fixed color row used across labs.
 * In 'auto' mode the renderer follows its active style/material; picking any swatch
 * or custom hex locks the color permanently until the user switches back to 'auto'.
 */
export const StudioColorAutoRow: React.FC<StudioColorAutoRowProps> = ({
  label,
  value,
  fallbackHex,
  swatches,
  disabled = false,
  onChange,
}) => {
  const { t } = useI18n();
  const isAuto = !value || value === 'auto';
  const normVal = isAuto ? '' : value.toLowerCase();
  const isCustom =
    !isAuto && (!swatches || !swatches.some((s) => s.toLowerCase() === normVal));

  return (
    <div className="macos-color-block">
      <div className="macos-slider-head">
        <span>{label}</span>
        <span className="macos-val-text">{isAuto ? t('color.auto') : value.toUpperCase()}</span>
      </div>
      <div className="macos-swatch-bar">
        <button
          type="button"
          disabled={disabled}
          className={`macos-btn macos-btn-xs ${isAuto ? 'is-active' : ''}`}
          onClick={() => onChange('auto')}
        >
          {t('color.auto')}
        </button>
        {swatches?.map((hex) => (
          <button
            key={hex}
            type="button"
            aria-label={`${label}: ${hex}`}
            title={hex}
            disabled={disabled}
            className={`macos-swatch ${normVal === hex.toLowerCase() ? 'is-selected' : ''}`}
            style={{ backgroundColor: hex }}
            onClick={() => onChange(hex)}
          />
        ))}
        <label
          className={`macos-custom-color ${isCustom ? 'is-selected' : ''}`}
          style={disabled ? { opacity: 0.45, pointerEvents: 'none' } : undefined}
          title={t('color.customTitle', { label: label.toLowerCase() })}
        >
          {!isAuto && (
            <span className="macos-custom-color-dot" style={{ backgroundColor: value }} />
          )}
          <input
            type="color"
            aria-label={t('color.customTitle', { label: label.toLowerCase() })}
            disabled={disabled}
            value={isAuto ? fallbackHex : value}
            onChange={(e) => onChange(e.target.value)}
          />
        </label>
      </div>
    </div>
  );
};
