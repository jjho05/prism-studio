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
        <path d="M18.5 3.5L20.5 5.5L10.5 15.5L8.5 13.5L18.5 3.5Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M8.5 13.5C6.2 13.5 4.8 15 4.5 17C4.3 18.2 3.6 19.3 3 20C5.3 20.4 7.7 19.7 9 18.3C9.8 17.5 10.5 16.5 10.5 15.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (id === 'soundfunc') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M3 14.5h18" stroke="currentColor" strokeWidth="1.4" opacity="0.4" />
        <path d="M9.5 4v16" stroke="currentColor" strokeWidth="1.4" opacity="0.4" />
        <path d="M3.5 14.5C5.2 6.8 6.8 7 8 10.5c1.1 3.2 2.4 7 4 7s2.8-9.5 4.3-9.5c1.3 0 2.3 3.5 4.2 3.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="16.3" cy="8" r="2" fill="currentColor" />
      </svg>
    );
  }
  if (id === 'mural') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M2.5 14.5L8 7.5l4.2 4.8 3.3-3.6L21.5 14.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" opacity="0.72" />
        <rect x="3" y="14.5" width="4" height="5" rx="0.8" stroke="currentColor" strokeWidth="1.5" />
        <rect x="8.2" y="12.5" width="4.4" height="7" rx="0.8" fill="currentColor" />
        <rect x="13.8" y="13.5" width="3.8" height="6" rx="0.8" stroke="currentColor" strokeWidth="1.5" />
        <rect x="18.6" y="15" width="2.8" height="4.5" rx="0.6" stroke="currentColor" strokeWidth="1.4" />
      </svg>
    );
  }
  if (id === 'stringart') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.7" />
        <path d="M5.5 7.5L18.5 16.5M18.5 7.5L5.5 16.5M12 3.5L7 19.5M12 3.5L17 19.5M3.5 12L19.5 7.5M3.5 12L19.5 16.5" stroke="currentColor" strokeWidth="1.15" opacity="0.75" />
        <circle cx="12" cy="3.5" r="1.2" fill="currentColor" />
        <circle cx="19.5" cy="12" r="1.2" fill="currentColor" />
        <circle cx="12" cy="20.5" r="1.2" fill="currentColor" />
        <circle cx="4.5" cy="12" r="1.2" fill="currentColor" />
      </svg>
    );
  }
  if (id === 'dicemosaic') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="3.5" y="3.5" width="17" height="17" rx="3.2" stroke="currentColor" strokeWidth="1.8" />
        <circle cx="8.2" cy="8.2" r="1.6" fill="currentColor" />
        <circle cx="15.8" cy="8.2" r="1.6" fill="currentColor" />
        <circle cx="12" cy="12" r="1.6" fill="currentColor" />
        <circle cx="8.2" cy="15.8" r="1.6" fill="currentColor" />
        <circle cx="15.8" cy="15.8" r="1.6" fill="currentColor" />
      </svg>
    );
  }
  if (id === 'rubikmosaic') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="3.5" y="3.5" width="4.8" height="4.8" rx="1" stroke="currentColor" strokeWidth="1.5" />
        <rect x="9.6" y="3.5" width="4.8" height="4.8" rx="1" fill="currentColor" />
        <rect x="15.7" y="3.5" width="4.8" height="4.8" rx="1" stroke="currentColor" strokeWidth="1.5" opacity="0.7" />
        <rect x="3.5" y="9.6" width="4.8" height="4.8" rx="1" fill="currentColor" opacity="0.75" />
        <rect x="9.6" y="9.6" width="4.8" height="4.8" rx="1" stroke="currentColor" strokeWidth="1.5" />
        <rect x="15.7" y="9.6" width="4.8" height="4.8" rx="1" fill="currentColor" />
        <rect x="3.5" y="15.7" width="4.8" height="4.8" rx="1" stroke="currentColor" strokeWidth="1.5" opacity="0.7" />
        <rect x="9.6" y="15.7" width="4.8" height="4.8" rx="1" fill="currentColor" opacity="0.55" />
        <rect x="15.7" y="15.7" width="4.8" height="4.8" rx="1" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    );
  }
  if (id === 'dominomosaic') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="3.2" y="5.5" width="4" height="14" rx="1" stroke="currentColor" strokeWidth="1.6" />
        <rect x="9.4" y="6.2" width="4" height="13.5" rx="1" transform="rotate(14 11.4 13)" stroke="currentColor" strokeWidth="1.6" />
        <rect x="15.2" y="7.5" width="4" height="12.5" rx="1" transform="rotate(34 17.2 13.7)" fill="currentColor" opacity="0.85" />
      </svg>
    );
  }
  if (id === 'ascii') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="3" y="4" width="18" height="16" rx="2.5" stroke="currentColor" strokeWidth="1.7" />
        <path d="M7 9l3 3-3 3" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M12.5 15h4.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
      </svg>
    );
  }
  if (id === 'fluid') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M4 14c2-4 5-5 8-3s6 1 8-3" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
        <path d="M4 18c2.2-2.6 5.2-3 8-1.4s5.6.8 8-2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" opacity="0.65" />
        <path d="M5 9.5C7 6.8 9.8 6 12.2 7.2c2.2 1.1 4.4 1 6.8-1.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" opacity="0.8" />
        <circle cx="12" cy="12" r="2" fill="currentColor" />
      </svg>
    );
  }
  if (id === 'pencilsketch') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M16.5 3.5l4 4L8 20H4v-4L16.5 3.5z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M14 6l4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M4 16l4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.7" />
        <path d="M12.5 20h7.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" opacity="0.65" />
      </svg>
    );
  }
  if (id === 'jellycut') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="4" y="5" width="16" height="14" rx="4.5" stroke="currentColor" strokeWidth="1.8" />
        <path d="M12 5v14M4 12h16" stroke="currentColor" strokeWidth="1.4" opacity="0.72" />
        <path d="M8 8.6c.8-.9 2-1.2 3.1-1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.9" />
      </svg>
    );
  }
  if (id === 'laseretch') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 3v6" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
        <path d="M9 9h6l-1.5 3.5h-3L9 9z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M12 12.5v5.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M5 19.5h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M8.5 16l2 1.5M15.5 16l-2 1.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" opacity="0.78" />
      </svg>
    );
  }
  if (id === 'marbledrop') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="5.5" r="2.2" fill="currentColor" />
        <circle cx="8" cy="11" r="1.1" fill="currentColor" opacity="0.65" />
        <circle cx="16" cy="11" r="1.1" fill="currentColor" opacity="0.65" />
        <circle cx="12" cy="13.5" r="1.1" fill="currentColor" opacity="0.65" />
        <circle cx="7" cy="18" r="2.3" stroke="currentColor" strokeWidth="1.7" />
        <circle cx="12" cy="18" r="2.3" fill="currentColor" opacity="0.88" />
        <circle cx="17" cy="18" r="2.3" stroke="currentColor" strokeWidth="1.7" />
      </svg>
    );
  }
  if (id === 'brickmosaic') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="4" y="8" width="16" height="11.5" rx="2" stroke="currentColor" strokeWidth="1.8" />
        <rect x="6.5" y="4.5" width="4" height="3.5" rx="0.8" fill="currentColor" />
        <rect x="13.5" y="4.5" width="4" height="3.5" rx="0.8" fill="currentColor" />
        <circle cx="12" cy="13.8" r="2.1" stroke="currentColor" strokeWidth="1.5" opacity="0.75" />
      </svg>
    );
  }
  if (id === 'pinart') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="3.5" y="5" width="17" height="14" rx="2.4" stroke="currentColor" strokeWidth="1.7" opacity="0.7" />
        <path d="M7.5 16v-4M10.5 16V9M13.5 16V7.5M16.5 16v-5.5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
      </svg>
    );
  }
  if (id === 'voronoiglass') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="3.5" y="3.5" width="17" height="17" rx="2.5" stroke="currentColor" strokeWidth="1.7" />
        <path d="M3.5 11l6.5-1.5L13 3.5M10 9.5l4.5 5 6-2M14.5 14.5L12 20.5M10 9.5L7.5 20.5" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        <circle cx="10" cy="9.5" r="1.4" fill="currentColor" />
      </svg>
    );
  }
  if (id === 'scratchboard') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="3.5" y="4" width="17" height="16" rx="2.2" fill="currentColor" opacity="0.2" stroke="currentColor" strokeWidth="1.7" />
        <path d="M7 15.5l4.5-6.5 3.5 4.2 2.5-3.2" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M16 4l4 4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    );
  }
  // Hub / Optical Prism brand mark
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M2 12.5L7.6 10.6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" opacity="0.7" />
      <path d="M12.2 3.2L19.8 18.6L12.2 21L4.6 18.6L12.2 3.2Z" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
      <path d="M12.2 3.2V21" stroke="currentColor" strokeWidth="1.3" opacity="0.45" />
      <path d="M15.8 9L22 5.6" stroke="#4db2ff" strokeWidth="1.55" strokeLinecap="round" />
      <path d="M16.6 10.9L22.2 9.2" stroke="#ff3b47" strokeWidth="1.55" strokeLinecap="round" />
      <path d="M17.2 12.8L22.3 12.6" stroke="#f97316" strokeWidth="1.55" strokeLinecap="round" />
      <path d="M17.8 14.8L22.2 16" stroke="#10b981" strokeWidth="1.55" strokeLinecap="round" />
      <path d="M18.4 16.8L21.9 19.6" stroke="#a855f7" strokeWidth="1.55" strokeLinecap="round" />
    </svg>
  );
};

const FAVICON_SVG_BY_ROUTE: Record<RouteView, string> = {
  hub: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#0c0c10"/><path d="M3 16.5L10 14" stroke="#e2e8f0" stroke-width="2" stroke-linecap="round" opacity="0.75"/><path d="M16 4.5L25.5 24.5L16 27.5L6.5 24.5L16 4.5Z" fill="rgba(255,255,255,0.06)" stroke="#f8fafc" stroke-width="2" stroke-linejoin="round"/><path d="M16 4.5V27.5" stroke="#f8fafc" stroke-width="1.4" opacity="0.4"/><path d="M20.6 12.2L29 8.0" stroke="#4db2ff" stroke-width="2" stroke-linecap="round"/><path d="M21.6 14.9L29.5 12.8" stroke="#ff3b47" stroke-width="2" stroke-linecap="round"/><path d="M22.3 17.5L29.5 17.3" stroke="#f97316" stroke-width="2" stroke-linecap="round"/><path d="M23.0 20.1L29.4 21.8" stroke="#10b981" stroke-width="2" stroke-linecap="round"/><path d="M23.8 22.8L29 26.2" stroke="#a855f7" stroke-width="2" stroke-linecap="round"/></svg>`,
  fourier: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#0d1524"/><circle cx="13.5" cy="16" r="8" fill="none" stroke="#4db2ff" stroke-width="2.2"/><circle cx="21" cy="12" r="4" fill="none" stroke="#7dd3fc" stroke-width="2"/><circle cx="26" cy="16" r="2" fill="#38bdf8"/></svg>`,
  pixelcut: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#1b1012"/><rect x="6" y="6" width="8.5" height="8.5" rx="2" fill="none" stroke="#ff3b47" stroke-width="2.2"/><rect x="17.5" y="17.5" width="8.5" height="8.5" rx="2" fill="#ff3b47"/></svg>`,
  paintstroke: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#1c140d"/><path d="M23 5.5L26.5 9L14 21.5L10.5 18L23 5.5Z" fill="none" stroke="#f97316" stroke-width="2.2"/></svg>`,
  soundfunc: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#0b1a14"/><path d="M5 19C7.5 9 9.5 9.5 11.2 14c1.6 4 3.4 9 5.5 9s3.7-12 5.7-12" fill="none" stroke="#10b981" stroke-width="2.4" stroke-linecap="round"/></svg>`,
  mural: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#170f24"/><path d="M4 19.5L11 10.5l5.5 6 4.2-4.6L28 19.5" fill="none" stroke="#c084fc" stroke-width="2.1"/><rect x="11" y="17" width="6" height="9" rx="1" fill="#a855f7"/></svg>`,
  stringart: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#1f1a09"/><circle cx="16" cy="16" r="10.5" fill="none" stroke="#eab308" stroke-width="2"/><path d="M7.5 11L24.5 21M24.5 11L7.5 21M16 5.5L10 25M16 5.5L22 25" stroke="#fde047" stroke-width="1.3"/></svg>`,
  dicemosaic: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#071f1d"/><rect x="6" y="6" width="20" height="20" rx="4" fill="none" stroke="#14b8a6" stroke-width="2.2"/><circle cx="11.5" cy="11.5" r="2" fill="#2dd4bf"/><circle cx="16" cy="16" r="2" fill="#2dd4bf"/><circle cx="20.5" cy="20.5" r="2" fill="#2dd4bf"/></svg>`,
  rubikmosaic: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#210b19"/><rect x="6" y="6" width="6" height="6" rx="1" fill="#ec4899"/><rect x="13" y="6" width="6" height="6" rx="1" fill="#fbbf24"/><rect x="20" y="13" width="6" height="6" rx="1" fill="#38bdf8"/><rect x="13" y="20" width="6" height="6" rx="1" fill="#22c55e"/></svg>`,
  dominomosaic: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#101228"/><rect x="6" y="8" width="5" height="16" rx="1.2" fill="none" stroke="#818cf8" stroke-width="2"/><rect x="14" y="9" width="5" height="15" rx="1.2" transform="rotate(18 16.5 16.5)" fill="#6366f1"/></svg>`,
  ascii: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#07180c"/><path d="M9 11l5 5-5 5M16 21h7" fill="none" stroke="#22c55e" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  fluid: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#061922"/><path d="M5 18c3-6 7-7 11-3.5s7.5 1.5 11-4.5" fill="none" stroke="#06b6d4" stroke-width="2.5" stroke-linecap="round"/><circle cx="16" cy="16" r="2.5" fill="#67e8f9"/></svg>`,
  pencilsketch: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#181a20"/><path d="M21 6l5 5-13 13H8v-5L21 6z" fill="none" stroke="#e2e8f0" stroke-width="2" stroke-linejoin="round"/><path d="M18.5 8.5l5 5" stroke="#94a3b8" stroke-width="1.8"/><path d="M16 25h9" stroke="#cbd5e1" stroke-width="1.8" stroke-linecap="round"/></svg>`,
  jellycut: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#230b12"/><rect x="6" y="7" width="20" height="18" rx="5.5" fill="rgba(251,113,133,0.22)" stroke="#fb7185" stroke-width="2"/><path d="M16 7v18M6 16h20" stroke="#fda4af" stroke-width="1.6"/></svg>`,
  laseretch: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#1e1307"/><path d="M16 5v17" stroke="#f59e0b" stroke-width="2.4" stroke-linecap="round"/><path d="M7 25h18" stroke="#fcd34d" stroke-width="2.2" stroke-linecap="round"/><circle cx="16" cy="22" r="2.6" fill="#38bdf8"/></svg>`,
  marbledrop: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#091726"/><circle cx="16" cy="8" r="3" fill="#38bdf8"/><circle cx="10" cy="23" r="3.4" fill="#7dd3fc"/><circle cx="16" cy="23" r="3.4" fill="#0ea5e9"/><circle cx="22" cy="23" r="3.4" fill="#38bdf8"/></svg>`,
  brickmosaic: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#210b0c"/><rect x="6" y="12" width="20" height="13" rx="2.5" fill="#ef4444"/><rect x="9" y="7" width="5" height="5" rx="1" fill="#fca5a5"/><rect x="18" y="7" width="5" height="5" rx="1" fill="#fca5a5"/></svg>`,
  pinart: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#121a08"/><path d="M9 22v-6M13.5 22V11M18.5 22V9M23 22v-8" stroke="#a3e635" stroke-width="3" stroke-linecap="round"/></svg>`,
  voronoiglass: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#150d26"/><rect x="5" y="5" width="22" height="22" rx="3" fill="none" stroke="#8b5cf6" stroke-width="2"/><path d="M5 15l9-2 4-8M14 13l5 7 8-3M19 20l-3 7M14 13l-4 14" stroke="#c4b5fd" stroke-width="1.8"/></svg>`,
  scratchboard: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#12110e"/><path d="M7 22l6-9 5 6 7-9" fill="none" stroke="#facc15" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
};

const HUB_TITLE_BY_LOCALE: Record<'es' | 'en', string> = {
  es: `${STUDIO_BRAND.name} — 19 Motores de Revelación Visual & Matemática`,
  en: `${STUDIO_BRAND.name} — 19 Visual & Math Reveal Engines`,
};

const TITLE_BY_ROUTE: Record<RouteView, string> = {
  hub: HUB_TITLE_BY_LOCALE.es,
  fourier: `Fourier Studio — ${STUDIO_BRAND.name}`,
  pixelcut: `PixelCut 3D — ${STUDIO_BRAND.name}`,
  paintstroke: `PaintStroke 3D — ${STUDIO_BRAND.name}`,
  soundfunc: `SoundFunc — ${STUDIO_BRAND.name}`,
  mural: `MacroMural 3D — ${STUDIO_BRAND.name}`,
  stringart: `StringArt — ${STUDIO_BRAND.name}`,
  dicemosaic: `DiceMosaic 3D — ${STUDIO_BRAND.name}`,
  rubikmosaic: `RubikCube 3D — ${STUDIO_BRAND.name}`,
  dominomosaic: `DominoMosaic 3D — ${STUDIO_BRAND.name}`,
  ascii: `MatrixASCII — ${STUDIO_BRAND.name}`,
  fluid: `FluidReveal — ${STUDIO_BRAND.name}`,
  pencilsketch: `PencilSketch 3D — ${STUDIO_BRAND.name}`,
  jellycut: `JellyCut 3D — ${STUDIO_BRAND.name}`,
  laseretch: `LaserEtch 3D — ${STUDIO_BRAND.name}`,
  marbledrop: `MarbleDrop 3D — ${STUDIO_BRAND.name}`,
  brickmosaic: `BrickMosaic 3D — ${STUDIO_BRAND.name}`,
  pinart: `PinArt 3D — ${STUDIO_BRAND.name}`,
  voronoiglass: `VoronoiGlass — ${STUDIO_BRAND.name}`,
  scratchboard: `ScratchBoard 3D — ${STUDIO_BRAND.name}`,
};

export function syncBrowserBrandForRoute(route: RouteView, locale: 'es' | 'en' = 'es'): void {
  if (typeof document === 'undefined') return;
  document.title = route === 'hub' ? HUB_TITLE_BY_LOCALE[locale] : TITLE_BY_ROUTE[route];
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

export const FullscreenIcon: React.FC<{ active: boolean; size?: number }> = ({ active, size = 13 }) =>
  active ? (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" />
    </svg>
  ) : (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
    </svg>
  );

export const STUDY_ACCENT_GRADIENT: Record<StudyId, string> = {
  fourier: 'linear-gradient(135deg, #268ef5, #38bdf8)',
  pixelcut: 'linear-gradient(135deg, #dc2626, #ff454f)',
  paintstroke: 'linear-gradient(135deg, #ea580c, #fb923c)',
  soundfunc: 'linear-gradient(135deg, #059669, #34d399)',
  mural: 'linear-gradient(135deg, #7c3aed, #a855f7)',
  stringart: 'linear-gradient(135deg, #ca8a04, #facc15)',
  dicemosaic: 'linear-gradient(135deg, #0d9488, #2dd4bf)',
  rubikmosaic: 'linear-gradient(135deg, #db2777, #f472b6)',
  dominomosaic: 'linear-gradient(135deg, #4f46e5, #818cf8)',
  ascii: 'linear-gradient(135deg, #16a34a, #4ade80)',
  fluid: 'linear-gradient(135deg, #0891b2, #22d3ee)',
  pencilsketch: 'linear-gradient(135deg, #64748b, #cbd5e1)',
  jellycut: 'linear-gradient(135deg, #e11d48, #fda4af)',
  laseretch: 'linear-gradient(135deg, #d97706, #fbbf24)',
  marbledrop: 'linear-gradient(135deg, #0284c7, #7dd3fc)',
  brickmosaic: 'linear-gradient(135deg, #dc2626, #f87171)',
  pinart: 'linear-gradient(135deg, #65a30d, #bef264)',
  voronoiglass: 'linear-gradient(135deg, #7c3aed, #c4b5fd)',
  scratchboard: 'linear-gradient(135deg, #ca8a04, #fde047)',
};

export const STUDY_ICON_INK: Record<StudyId, string> = {
  fourier: '#061526',
  pixelcut: '#ffffff',
  paintstroke: '#0d0906',
  soundfunc: '#031c14',
  mural: '#ffffff',
  stringart: '#141103',
  dicemosaic: '#041d19',
  rubikmosaic: '#ffffff',
  dominomosaic: '#ffffff',
  ascii: '#04140a',
  fluid: '#03151b',
  pencilsketch: '#0f172a',
  jellycut: '#ffffff',
  laseretch: '#1c0f02',
  marbledrop: '#041625',
  brickmosaic: '#ffffff',
  pinart: '#101a03',
  voronoiglass: '#ffffff',
  scratchboard: '#1a1402',
};

export const PlayIcon: React.FC<{ size?: number }> = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M8 5v14l11-7z" />
  </svg>
);

export const PauseIcon: React.FC<{ size?: number }> = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M6 5h4v14H6zm8 0h4v14h-4z" />
  </svg>
);

export const RestartIcon: React.FC<{ size?: number }> = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
    <path d="M3 3v5h5" />
  </svg>
);

export const SkipEndIcon: React.FC<{ size?: number }> = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M5 5l10 7-10 7V5zm12 0h2.5v14H17V5z" />
  </svg>
);

export const LoopIcon: React.FC<{ size?: number }> = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M17 2l4 4-4 4" />
    <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
    <path d="M7 22l-4-4 4-4" />
    <path d="M21 13v1a4 4 0 0 1-4 4H3" />
  </svg>
);

export const SoundIcon: React.FC<{ enabled: boolean; size?: number }> = ({ enabled, size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" stroke="none" />
    {enabled ? (
      <>
        <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
        <path d="M18.5 5.5a9 9 0 0 1 0 13" />
      </>
    ) : (
      <>
        <line x1="22" y1="9" x2="16" y2="15" />
        <line x1="16" y1="9" x2="22" y2="15" />
      </>
    )}
  </svg>
);

export const EyedropperIcon: React.FC<{ size?: number }> = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m2 22 1-1h3l9-9" />
    <path d="M3 21v-3l9-9" />
    <path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z" />
  </svg>
);

export const MoveHandIcon: React.FC<{ size?: number }> = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 9l-3 3 3 3" />
    <path d="M9 5l3-3 3 3" />
    <path d="M15 19l-3 3-3-3" />
    <path d="M19 9l3 3-3 3" />
    <line x1="2" y1="12" x2="22" y2="12" />
    <line x1="12" y1="2" x2="12" y2="22" />
  </svg>
);

export const CrosshairIcon: React.FC<{ size?: number }> = ({ size = 12 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="8" />
    <line x1="22" y1="12" x2="18" y2="12" />
    <line x1="6" y1="12" x2="2" y2="12" />
    <line x1="12" y1="6" x2="12" y2="2" />
    <line x1="12" y1="22" x2="12" y2="18" />
  </svg>
);

export const AutoPaletteIcon: React.FC<{ size?: number }> = ({ size = 12 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="8.5" r="1.2" fill="currentColor" stroke="none" />
    <circle cx="15.5" cy="12" r="1.2" fill="currentColor" stroke="none" />
    <circle cx="8.5" cy="12" r="1.2" fill="currentColor" stroke="none" />
    <circle cx="12" cy="15.5" r="1.2" fill="currentColor" stroke="none" />
  </svg>
);

export const CloseIcon: React.FC<{ size?: number }> = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

export const TrashIcon: React.FC<{ size?: number }> = ({ size = 12 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
  </svg>
);

export function rangeFillStyle(val: number, min: number, max: number): React.CSSProperties {
  const span = Math.max(1e-6, max - min);
  const pct = Math.max(0, Math.min(100, ((val - min) / span) * 100));
  return { '--range-pct': `${pct.toFixed(1)}%` } as React.CSSProperties;
}

export function formatTimeSec(sec: number): string {
  const totalTenths = Math.round(Math.max(0, Number.isFinite(sec) ? sec : 0) * 10);
  const m = Math.floor(totalTenths / 600);
  const wholeS = Math.floor((totalTenths % 600) / 10);
  const tenths = totalTenths % 10;
  return `${m}:${String(wholeS).padStart(2, '0')}.${tenths}`;
}
