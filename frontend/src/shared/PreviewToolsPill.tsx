import React, { useRef } from 'react';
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
  const eyedropperBtnRef = useRef<HTMLButtonElement | null>(null);
  const moveBtnRef = useRef<HTMLButtonElement | null>(null);
  const generateBtnRef = useRef<HTMLButtonElement | null>(null);

  const restoreFocusAfterUnmount = () => {
    const preferred =
      previewTool === 'eyedropper' ? eyedropperBtnRef.current : moveBtnRef.current;
    const fallback = generateBtnRef.current;
    if (preferred && !preferred.disabled) {
      preferred.focus();
    } else if (fallback && !fallback.disabled) {
      fallback.focus();
    }
  };

  return (
    <div
      className="mask-tools-pill macos-hud-pill"
      role="group"
      aria-label={ariaLabel ?? tx('Herramientas de vista previa')}
    >
      <div className="macos-seg" role="group" aria-label={ariaLabel ?? tx('Herramientas de vista previa')}>
        <button
          ref={eyedropperBtnRef}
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
          ref={moveBtnRef}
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
          <button
            type="button"
            className="macos-btn macos-btn-xs"
            disabled={disabled}
            onClick={() => {
              if (customBgSeedCount === 1) {
                restoreFocusAfterUnmount();
              }
              onUndoSeed();
            }}
          >
            {`${tx('Deshacer')} (${customBgSeedCount})`}
          </button>
          <button
            type="button"
            className="macos-btn macos-btn-xs"
            disabled={disabled}
            onClick={() => {
              restoreFocusAfterUnmount();
              onClearSeeds();
            }}
          >
            {tx('Limpiar')}
          </button>
        </>
      )}
      <button
        ref={generateBtnRef}
        type="button"
        disabled={disabled}
        className={`macos-btn macos-btn-xs ${ctaWarning ? 'is-warning' : 'is-accent'}`}
        onClick={onGenerate}
      >
        <PlayIcon size={11} />
        <span>{ctaLabel}</span>
      </button>
    </div>
  );
};
