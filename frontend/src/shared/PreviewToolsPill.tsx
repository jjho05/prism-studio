import React from 'react';
import { EyedropperIcon, MoveHandIcon, PlayIcon } from './brandIcons';
import { COMMON_EN_MAP, lookupEn } from './i18nCommon';
import { useI18n } from './i18nContext';

export type PreviewToolMode = 'eyedropper' | 'move';

export interface PreviewToolsPillProps {
  previewTool: PreviewToolMode;
  customBgSeedCount: number;
  ctaLabel: string;
  ctaWarning?: boolean;
  disabled?: boolean;
  eyedropperTitle?: string;
  moveTitle?: string;
  ariaLabel?: string;
  onSelectTool: (tool: PreviewToolMode) => void;
  onUndoSeed: () => void;
  onClearSeeds: () => void;
  onGenerate: () => void;
}

export const PreviewToolsPill: React.FC<PreviewToolsPillProps> = ({
  previewTool,
  customBgSeedCount,
  ctaLabel,
  ctaWarning = false,
  disabled = false,
  eyedropperTitle,
  moveTitle,
  ariaLabel,
  onSelectTool,
  onUndoSeed,
  onClearSeeds,
  onGenerate,
}) => {
  const { locale } = useI18n();
  const tx = (s: string) => lookupEn(COMMON_EN_MAP, s, locale);

  return (
    <div
      className="mask-tools-pill macos-hud-pill"
      role="toolbar"
      aria-label={ariaLabel ?? (locale === 'en' ? 'Preview tools' : 'Herramientas de vista previa')}
    >
      <div className="macos-seg">
        <button
          type="button"
          disabled={disabled}
          aria-pressed={previewTool === 'eyedropper'}
          className={`macos-seg-btn ${previewTool === 'eyedropper' ? 'is-active' : ''}`}
          title={eyedropperTitle}
          onClick={() => onSelectTool('eyedropper')}
        >
          <EyedropperIcon size={12} />
          <span>{tx('Borrar color')}</span>
        </button>
        <button
          type="button"
          disabled={disabled}
          aria-pressed={previewTool === 'move'}
          className={`macos-seg-btn ${previewTool === 'move' ? 'is-active' : ''}`}
          title={moveTitle}
          onClick={() => onSelectTool('move')}
        >
          <MoveHandIcon size={12} />
          <span>{tx('Mover imagen')}</span>
        </button>
      </div>
      {customBgSeedCount > 0 && (
        <>
          <button type="button" className="macos-btn macos-btn-xs" onClick={onUndoSeed}>
            {locale === 'en' ? `Undo (${customBgSeedCount})` : `Deshacer (${customBgSeedCount})`}
          </button>
          <button type="button" className="macos-btn macos-btn-xs" onClick={onClearSeeds}>
            {tx('Limpiar')}
          </button>
        </>
      )}
      <button
        type="button"
        className={`macos-btn macos-btn-xs ${ctaWarning ? 'is-warning' : 'is-accent'}`}
        onClick={onGenerate}
      >
        <PlayIcon size={11} />
        <span>{ctaLabel}</span>
      </button>
    </div>
  );
};
