import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

export interface ViewportDragCustomContext {
  clientX: number;
  clientY: number;
  dx: number;
  dy: number;
}

/**
 * Shared zoom, pan, cursor-anchored wheel zoom, and pointer click/drag gesture controller
 * used across Fourier Studio, PixelCut 3D, and PaintStroke 3D.
 */
export function useStageViewportGestures(params: {
  hostRef: React.RefObject<HTMLDivElement | null>;
  minZoom?: number;
  maxZoom?: number;
  resetKey: number | string;
  clickEnabled: boolean;
  customDragEnabled?: boolean;
  onClickCanvas: (clientX: number, clientY: number) => void;
  onCustomDragMove?: (ctx: ViewportDragCustomContext) => void;
  onCustomDragEnd?: () => void;
}) {
  const {
    hostRef,
    minZoom = 0.4,
    maxZoom = 6.0,
    resetKey,
    clickEnabled,
    customDragEnabled = false,
    onClickCanvas,
    onCustomDragMove,
    onCustomDragEnd,
  } = params;

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);

  // Refs avoid React StrictMode double-updater drift and 60Hz listener churn on inline callbacks
  const zoomRef = useRef(1);
  const panRef = useRef({ x: 0, y: 0 });
  const onCustomDragEndRef = useRef(onCustomDragEnd);
  useEffect(() => {
    onCustomDragEndRef.current = onCustomDragEnd;
  }, [onCustomDragEnd]);
  const dragRef = useRef<{
    active: boolean;
    capturing: boolean;
    mode: 'pan' | 'custom';
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    originPanX: number;
    originPanY: number;
    moved: boolean;
  }>({
    active: false,
    capturing: false,
    mode: 'pan',
    pointerId: -1,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    originPanX: 0,
    originPanY: 0,
    moved: false,
  });

  const resetViewport = useCallback(() => {
    zoomRef.current = 1;
    panRef.current = { x: 0, y: 0 };
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  useEffect(() => {
    resetViewport();
  }, [resetKey, resetViewport]);

  const stepZoom = useCallback(
    (factor: number) => {
      const prev = zoomRef.current;
      let next = Math.max(minZoom, Math.min(maxZoom, Number((prev * factor).toFixed(3))));
      if (Math.abs(next - 1) < 0.03) next = 1;
      const ratio = prev > 0 ? next / prev : 1;
      const nextPan =
        next === 1
          ? { x: 0, y: 0 }
          : {
              x: Number((panRef.current.x * ratio).toFixed(2)),
              y: Number((panRef.current.y * ratio).toFixed(2)),
            };
      zoomRef.current = next;
      panRef.current = nextPan;
      setZoom(next);
      setPan(nextPan);
    },
    [maxZoom, minZoom],
  );

  // Smooth wheel zoom anchored under pointer (skips Piano Roll scrolling & non-pinch mobile scroll)
  useEffect(() => {
    const el = hostRef.current;
    if (!el) return undefined;

    const handleWheel = (e: WheelEvent) => {
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (target && target.closest('.sf-pianoroll-scroll, .sf-pianoroll-wrap')) {
        return;
      }
      if (!e.ctrlKey && !e.metaKey && window.innerWidth <= 960 && !el.closest('.is-stage-fullscreen')) {
        return;
      }
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const cx = rect.width * 0.5;
      const cy = rect.height * 0.5;
      const mx = e.clientX - rect.left - cx;
      const my = e.clientY - rect.top - cy;

      const deltaY =
        e.deltaMode === WheelEvent.DOM_DELTA_LINE
          ? e.deltaY * 16
          : e.deltaMode === WheelEvent.DOM_DELTA_PAGE
            ? e.deltaY * 400
            : e.deltaY;
      const intensity = e.ctrlKey ? 0.009 : 0.0018;
      const factor = Math.exp(-deltaY * intensity);
      const prevZoom = zoomRef.current;
      const nextZoom = Math.max(minZoom, Math.min(maxZoom, prevZoom * factor));
      const ratio = nextZoom / prevZoom;
      const prevPan = panRef.current;
      const nextPan = {
        x: mx - (mx - prevPan.x) * ratio,
        y: my - (my - prevPan.y) * ratio,
      };

      zoomRef.current = nextZoom;
      panRef.current = nextPan;
      setZoom(nextZoom);
      setPan(nextPan);
    };

    const handleLostCapture = () => {
      if (dragRef.current.active) {
        const shouldEndCustom = dragRef.current.mode === 'custom' && dragRef.current.moved;
        dragRef.current.active = false;
        dragRef.current.capturing = false;
        dragRef.current.pointerId = -1;
        setIsPanning(false);
        if (shouldEndCustom) {
          onCustomDragEndRef.current?.();
        }
      }
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    el.addEventListener('lostpointercapture', handleLostCapture);
    return () => {
      el.removeEventListener('wheel', handleWheel);
      el.removeEventListener('lostpointercapture', handleLostCapture);
    };
  }, [hostRef, maxZoom, minZoom]);

  const shouldIgnoreStageTarget = (target: HTMLElement): boolean =>
    Boolean(
      target.closest('button') ||
        target.closest('.mask-tools-pill') ||
        target.closest('.workspace-zoom-hud') ||
        target.closest('.workspace-origin-pip') ||
        target.closest('.workspace-empty-state') ||
        target.closest('.workspace-loading-state') ||
        target.closest('.sf-pianoroll-wrap'),
    );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (shouldIgnoreStageTarget(e.target as HTMLElement)) return;
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1) return;

    const mode: 'pan' | 'custom' = customDragEnabled && e.button !== 1 ? 'custom' : 'pan';
    const shouldCapture = mode === 'custom' || e.pointerType === 'mouse' || zoomRef.current > 1.02;

    dragRef.current = {
      active: true,
      capturing: shouldCapture,
      mode,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      originPanX: panRef.current.x,
      originPanY: panRef.current.y,
      moved: false,
    };

    if (shouldCapture) {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        dragRef.current.capturing = false;
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;

    const totalDx = e.clientX - st.startX;
    const totalDy = e.clientY - st.startY;
    if (!st.moved && Math.hypot(totalDx, totalDy) > 5) {
      st.moved = true;
      if (st.capturing) setIsPanning(true);
    }

    if (st.mode === 'custom') {
      const dx = e.clientX - st.lastX;
      const dy = e.clientY - st.lastY;
      st.lastX = e.clientX;
      st.lastY = e.clientY;
      if (st.moved && onCustomDragMove) {
        onCustomDragMove({ clientX: e.clientX, clientY: e.clientY, dx, dy });
      }
      return;
    }

    if (st.capturing && st.moved) {
      const nextPan = {
        x: st.originPanX + totalDx,
        y: st.originPanY + totalDy,
      };
      panRef.current = nextPan;
      setPan(nextPan);
    }
  };

  const finishPointerDrag = (e: React.PointerEvent<HTMLDivElement>, allowClick: boolean) => {
    const st = dragRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;

    const wasMoved = st.moved;
    const wasCapturing = st.capturing;
    const wasMode = st.mode;

    st.active = false;
    st.capturing = false;
    st.pointerId = -1;
    setIsPanning(false);

    if (wasCapturing) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }

    if (wasMode === 'custom' && wasMoved) {
      onCustomDragEndRef.current?.();
    }

    if (allowClick && !wasMoved && (e.button === 0 || e.pointerType !== 'mouse') && clickEnabled) {
      onClickCanvas(e.clientX, e.clientY);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => finishPointerDrag(e, true);
  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => finishPointerDrag(e, false);

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (shouldIgnoreStageTarget(e.target as HTMLElement)) return;
    resetViewport();
  };

  return {
    zoom,
    pan,
    isPanning,
    allowTouchPan: customDragEnabled || zoom > 1.02,
    resetViewport,
    stepZoom,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerCancel,
    handleDoubleClick,
  };
}
