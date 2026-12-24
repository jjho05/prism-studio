import React, { useEffect, useRef } from 'react';

interface PrismAmbientCanvasProps {
  isLight: boolean;
}

/**
 * Subtle interactive spectral harmonic field behind the Hub Hero,
 * preserving pointer position across theme switches and redrawing on resize under reduced-motion.
 */
export const PrismAmbientCanvas: React.FC<PrismAmbientCanvasProps> = ({ isLight }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef({ px: 0.55, py: 0.45, tx: 0.55, ty: 0.45 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const reduceMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    let rafId = 0;
    let startMs: number | null = null;

    const rays = [
      { color: isLight ? 'rgba(12, 117, 219, 0.22)' : 'rgba(77, 178, 255, 0.22)', freq: 2.1, amp: 26, phase: 0.0, yOff: -0.08 },
      { color: isLight ? 'rgba(225, 29, 72, 0.16)' : 'rgba(255, 55, 95, 0.19)', freq: 2.7, amp: 20, phase: 1.4, yOff: 0.0 },
      { color: isLight ? 'rgba(217, 119, 6, 0.16)' : 'rgba(245, 158, 11, 0.18)', freq: 1.8, amp: 22, phase: 2.8, yOff: 0.08 },
    ];

    const drawFrame = (now: number) => {
      if (startMs === null) startMs = now;
      const t = reduceMotion ? 0 : Math.max(0, (now - startMs) / 1000);
      const ptr = pointerRef.current;
      ptr.px += (ptr.tx - ptr.px) * 0.05;
      ptr.py += (ptr.ty - ptr.py) * 0.05;

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const gx = w * (0.25 + ptr.px * 0.45);
      const gy = h * (0.25 + ptr.py * 0.45);
      const rad = ctx.createRadialGradient(gx, gy, 10, gx, gy, Math.max(w, h) * 0.52);
      rad.addColorStop(0, isLight ? 'rgba(38, 142, 245, 0.08)' : 'rgba(77, 178, 255, 0.09)');
      rad.addColorStop(0.55, isLight ? 'rgba(255, 45, 85, 0.03)' : 'rgba(255, 55, 95, 0.04)');
      rad.addColorStop(1, 'transparent');
      ctx.fillStyle = rad;
      ctx.fillRect(0, 0, w, h);

      const steps = 64;
      for (const ray of rays) {
        ctx.strokeStyle = ray.color;
        ctx.lineWidth = Math.max(1.2, w * 0.0011);
        ctx.beginPath();
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const x = u * w;
          const envelope = Math.sin(u * Math.PI);
          const wave =
            Math.sin(u * Math.PI * ray.freq + t * 0.55 + ray.phase) * ray.amp * (h / 520) * envelope +
            Math.cos(u * Math.PI * (ray.freq * 1.6) - t * 0.35) * (ray.amp * 0.35) * (h / 520);
          const pull = (ptr.py - 0.5) * 48 * envelope;
          const y = h * (0.58 + ray.yOff) + wave + pull;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    };

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(320, Math.floor(rect.width * dpr));
      const h = Math.max(240, Math.floor(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      if (reduceMotion) {
        drawFrame(performance.now());
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointerRef.current.tx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      pointerRef.current.ty = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    };

    let isVisible = true;

    const loop = (now: number) => {
      drawFrame(now);
      if (!reduceMotion && isVisible) {
        rafId = requestAnimationFrame(loop);
      } else {
        rafId = 0;
      }
    };

    const parent = canvas.parentElement;
    resize();
    let ro: ResizeObserver | null = null;
    if (parent && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => resize());
      ro.observe(parent);
    } else {
      window.addEventListener('resize', resize);
    }

    let io: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(
        (entries) => {
          const vis = entries.some((e) => e.isIntersecting);
          isVisible = vis;
          if (vis && !reduceMotion && rafId === 0) {
            rafId = requestAnimationFrame(loop);
          } else if (!vis && rafId !== 0) {
            cancelAnimationFrame(rafId);
            rafId = 0;
          }
        },
        { threshold: 0.05 },
      );
      io.observe(canvas);
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    rafId = requestAnimationFrame(loop);

    return () => {
      if (rafId !== 0) cancelAnimationFrame(rafId);
      ro?.disconnect();
      io?.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, [isLight]);

  return <canvas ref={canvasRef} className="hub-ambient-canvas" aria-hidden="true" />;
};
