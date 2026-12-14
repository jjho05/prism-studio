import React from 'react';
import { STUDIO_BRAND, type RouteView, type StudyId } from '../config/brand';

export const StudyLogoIcon: React.FC<{ id: RouteView; size?: number }> = ({ id, size = 16 }) => {
  if (id === 'fourier') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="10.5" cy="12" r="6.5" stroke="currentColor" strokeWidth="1.8" opacity="0.85" />
        <circle cx="16" cy="9.5" r="3.2" stroke="currentColor" strokeWidth="1.8" />
        <path d="M10.5 12L16 9.5L19.5 12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="19.5" cy="12" r="1.5" fill="currentColor" />
      </svg>
    );
  }
  if (id === 'pixelcut') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="3.5" y="3.5" width="7.5" height="7.5" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
        <rect x="13" y="3.5" width="7.5" height="7.5" rx="1.5" stroke="currentColor" strokeWidth="1.8" opacity="0.7" />
        <rect x="3.5" y="13" width="7.5" height="7.5" rx="1.5" stroke="currentColor" strokeWidth="1.8" opacity="0.7" />
        <rect x="13" y="13" width="7.5" height="7.5" rx="1.5" fill="currentColor" />
      </svg>
    );
  }
  if (id === 'paintstroke') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M18.5 3.5L20.5 5.5L10.5 15.5L8.5 13.5L18.5 3.5Z"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path
          d="M8.5 13.5C6.2 13.5 4.8 15 4.5 17C4.3 18.2 3.6 19.3 3 20C5.3 20.4 7.7 19.7 9 18.3C9.8 17.5 10.5 16.5 10.5 15.5"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  // Hub / Prism brand mark
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 3.2L20.8 18.5H3.2L12 3.2Z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <path d="M12 3.2V18.5" stroke="currentColor" strokeWidth="1.5" opacity="0.6" />
      <circle cx="12" cy="13.8" r="1.9" fill="currentColor" />
    </svg>
  );
};

const FAVICON_SVG_BY_ROUTE: Record<RouteView, string> = {
  hub: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#4db2ff"/><stop offset="55%" stop-color="#ff375f"/><stop offset="100%" stop-color="#f59e0b"/></linearGradient></defs><rect width="32" height="32" rx="8" fill="#121216"/><path d="M16 5L26.5 23.5H5.5L16 5Z" fill="none" stroke="url(#g)" stroke-width="2.4" stroke-linejoin="round"/><circle cx="16" cy="17.5" r="2.3" fill="#fff"/></svg>`,
  fourier: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#0d1524"/><circle cx="13.5" cy="16" r="8" fill="none" stroke="#4db2ff" stroke-width="2.2"/><circle cx="21" cy="12" r="4" fill="none" stroke="#7dd3fc" stroke-width="2"/><path d="M13.5 16L21 12L26 16" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/><circle cx="26" cy="16" r="2" fill="#38bdf8"/></svg>`,
  pixelcut: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#1b1016"/><rect x="6" y="6" width="8.5" height="8.5" rx="2" fill="none" stroke="#ff375f" stroke-width="2.2"/><rect x="17.5" y="6" width="8.5" height="8.5" rx="2" fill="none" stroke="#ff7a95" stroke-width="2.2"/><rect x="6" y="17.5" width="8.5" height="8.5" rx="2" fill="none" stroke="#ff7a95" stroke-width="2.2"/><rect x="17.5" y="17.5" width="8.5" height="8.5" rx="2" fill="#ff375f"/></svg>`,
  paintstroke: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#1c160d"/><path d="M23 5.5L26.5 9L14 21.5L10.5 18L23 5.5Z" fill="none" stroke="#f59e0b" stroke-width="2.2" stroke-linejoin="round"/><path d="M10.5 18C7.6 18 6 19.8 5.6 22.3C5.3 23.8 4.4 25 3.6 25.8C6.6 26.3 9.7 25.4 11.4 23.6C12.4 22.6 13.5 21.4 14 20.5" fill="none" stroke="#fbbf24" stroke-width="2.2" stroke-linecap="round"/></svg>`,
};

const TITLE_BY_ROUTE: Record<RouteView, string> = {
  hub: `${STUDIO_BRAND.name} — Fourier · PixelCut 3D · PaintStroke 3D`,
  fourier: `Fourier Studio — ${STUDIO_BRAND.name}`,
  pixelcut: `PixelCut 3D — ${STUDIO_BRAND.name}`,
  paintstroke: `PaintStroke 3D — ${STUDIO_BRAND.name}`,
};

export function syncBrowserBrandForRoute(route: RouteView): void {
  if (typeof document === 'undefined') return;
  document.title = TITLE_BY_ROUTE[route];
  const svg = FAVICON_SVG_BY_ROUTE[route] || FAVICON_SVG_BY_ROUTE.hub;
  const href = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  let link = document.querySelector<HTMLLinkElement>("link[rel='icon']");
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    link.type = 'image/svg+xml';
    document.head.appendChild(link);
  }
  link.href = href;
}

export const STUDY_ACCENT_GRADIENT: Record<StudyId, string> = {
  fourier: 'linear-gradient(135deg, #268ef5, #38bdf8)',
  pixelcut: 'linear-gradient(135deg, #ff375f, #fb7185)',
  paintstroke: 'linear-gradient(135deg, #d97706, #fbbf24)',
};
