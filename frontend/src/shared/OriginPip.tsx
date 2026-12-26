import React, { useEffect, useState } from 'react';
import { COMMON_EN_MAP, lookupEn } from './i18nCommon';
import { useI18n } from './i18nContext';

export interface OriginPipProps {
  thumbUrl: string;
  sourceKey?: string | number;
  alt?: string;
  frameTitle?: string;
  frameAriaLabel?: string;
  collapseTitle?: string;
  collapseAriaLabel?: string;
  expandTitle?: string;
  expandAriaLabel?: string;
  onOpen: () => void;
}

export const OriginPip: React.FC<OriginPipProps> = ({
  thumbUrl,
  sourceKey,
  alt,
  frameTitle,
  frameAriaLabel,
  collapseTitle,
  collapseAriaLabel,
  expandTitle,
  expandAriaLabel,
  onOpen,
}) => {
  const { locale } = useI18n();
  const tx = (s: string) => lookupEn(COMMON_EN_MAP, s, locale);
  const [open, setOpen] = useState(true);

  useEffect(() => {
    if (sourceKey !== undefined) {
      setOpen(true);
    }
  }, [sourceKey]);

  return (
    <div className={`workspace-origin-pip ${open ? '' : 'is-collapsed'}`}>
      <div className="origin-pip-head">
        <span className="origin-pip-label">{tx('Original')}</span>
        <button
          type="button"
          className="origin-pip-toggle"
          aria-expanded={open}
          title={open ? (collapseTitle ?? tx('Minimizar miniatura')) : (expandTitle ?? tx('Mostrar imagen original'))}
          aria-label={
            open
              ? (collapseAriaLabel ?? collapseTitle ?? tx('Minimizar miniatura'))
              : (expandAriaLabel ?? expandTitle ?? tx('Mostrar imagen original'))
          }
          onClick={() => setOpen((v) => !v)}
        >
          {open ? '−' : '+'}
        </button>
      </div>
      {open && (
        <button
          type="button"
          className="origin-pip-frame"
          title={frameTitle ?? tx('Clic para editar encuadre o fondo en Vista previa')}
          aria-label={frameAriaLabel ?? frameTitle ?? tx('Editar encuadre o fondo en Vista previa')}
          onClick={onOpen}
        >
          <img src={thumbUrl} alt={alt ?? tx('Referencia')} draggable={false} />
        </button>
      )}
    </div>
  );
};
