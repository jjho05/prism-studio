import React, { useEffect, useRef } from 'react';

interface StyleGalleryThumbProps {
  effectId: string;
  sourceCanvas: HTMLCanvasElement | null;
  params: Record<string, unknown>;
  sourceSeq: number;
  renderThumb: (opts: {
    effectId: string;
    sourceCanvas: HTMLCanvasElement | null;
    params: Record<string, unknown>;
    targetCanvas: HTMLCanvasElement;
  }) => void;
}

/**
 * Lazy IntersectionObserver thumbnail canvas for style gallery cards.
 * Only renders when visible in the gallery viewport to stay 60fps across 100+ styles.
 */
export const StyleGalleryThumb: React.FC<StyleGalleryThumbProps> = ({
  effectId,
  sourceCanvas,
  params,
  sourceSeq,
  renderThumb,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const visibleRef = useRef(false);
  const colorMode = String(params.colorMode ?? 'matrix_green');

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return undefined;

    const paint = () => {
      if (!canvasRef.current) return;
      renderThumb({
        effectId,
        sourceCanvas,
        params,
        targetCanvas: canvasRef.current,
      });
    };

    if (typeof IntersectionObserver === 'undefined') {
      paint();
      return undefined;
    }

    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            visibleRef.current = true;
            paint();
            obs.unobserve(el);
          }
        }
      },
      { rootMargin: '120px' },
    );
    obs.observe(el);

    if (visibleRef.current) {
      paint();
    }

    return () => obs.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectId, sourceSeq, colorMode, renderThumb]);

  return (
    <canvas
      ref={canvasRef}
      width={120}
      height={76}
      className="studio-gallery-thumb"
      aria-hidden="true"
    />
  );
};
