import type { ResolvedLocale } from '../../shared/i18n';
import { COMMON_EN_MAP } from '../../shared/i18nCommon';

/**
 * Pure zero-dependency ES -> EN dictionary for PixelCut 3D UI chrome, presets,
 * controls, tooltips, notices, and export progress strings. Dynamic readouts
 * (cut counts, grid dims, progress counters, preset names) use `trPixelCutDyn`.
 */
export const PIXELCUT_EN_MAP: Readonly<Record<string, string>> = {
  ...COMMON_EN_MAP,
  // Brand & shell chrome
  '2ⁿ Cortes ASMR': '2ⁿ ASMR Cuts',
  'Suelta tu imagen en PixelCut 3D': 'Drop your image into PixelCut 3D',
  'Cerrar notificación': 'Close notification',

  // Built-in presets (presets.ts)
  'Zorro Naranja': 'Orange Fox',
  'Oso Panda': 'Panda Bear',
  'Lobo Ártico': 'Arctic Wolf',

  // CanvasStage topbar & tabs
  'Simulación 3D': '3D Simulation',
  'Primero pulsa Generar simulación 3D': 'First click Generate 3D simulation',
  'Formato del lienzo': 'Canvas format',
  'Comparar': 'Compare',

  // CanvasStage preview tools, empty state, PiP & zoom HUD
  'Arrastra la imagen para acomodarla dentro del bloque':
    'Drag the image to reposition it inside the block',
  'Actualizar 3D': 'Update 3D',
  'Generar 3D': 'Generate 3D',
  'Espacio de trabajo PixelCut 3D': 'PixelCut 3D Workspace',
  'Arrastra una imagen aquí, pégala con Cmd/Ctrl+V, selecciónala o prueba un ejemplo al instante.':
    'Drag an image here, paste with Cmd/Ctrl+V, browse, or try a sample right away.',
  'Seleccionar imagen…': 'Select image…',
  'Imagen adaptada': 'Adapted image',
  'Centrar en pantalla': 'Center on screen',
  'Centrar': 'Center',

  // SidebarControls footer & CTA
  'Cambios pendientes': 'Pending changes',
  'Generar simulación 3D': 'Generate 3D simulation',
  'Actualizar simulación 3D': 'Update 3D simulation',

  // SidebarControls: Source & framing
  'Bloque 3D': '3D block',
  'Encuadre': 'Framing',
  'Ajustar completo': 'Fit whole image',
  'Estirar al bloque': 'Stretch to block',
  'Recorte fondo': 'Bg removal',
  'Quitar exterior': 'Remove outer',
  'Tolerancia de recorte': 'Removal tolerance',
  'Relleno bloque': 'Block fill',
  'Color del bloque': 'Block color',
  'Margen': 'Padding',
  'Margen de imagen': 'Image padding',
  'Mover imagen en X': 'Move image on X axis',
  'Mover imagen en Y': 'Move image on Y axis',

  // SidebarControls: Scene, materials & overlays
  'Escena y textos': 'Scene & overlays',
  'Estudio 3D': '3D Studio',
  'Entorno': 'Environment',
  'Jardín (Viral)': 'Garden (Viral)',
  'Estudio Limpio': 'Clean Studio',
  'Madera Cálida': 'Warm Wood',
  'Mármol Oscuro': 'Dark Marble',
  'Pastel': 'Pastel',
  'Material': 'Material',
  'Arcilla Mate': 'Matte Clay',
  'Jabón Glossy': 'Glossy Soap',
  'Mármol': 'Marble',
  'Mostrar contador (CUTS / PIXELS)': 'Show counter (CUTS / PIXELS)',
  'Mostrar pasto y macetas': 'Show grass & planters',
  'Logo': 'Logo',
  'Texto superior del video': 'Top video headline',
  'Marca de agua del video': 'Video watermark',
  'Colores del entorno y mesa': 'Environment & table colors',
  'Fondo 3D': '3D background',
  'Color fondo 3D': '3D background color',
  'Color personalizado del fondo 3D': 'Custom 3D background color',
  'Color mesa': 'Table color',
  'Color de mesa': 'Table color',
  'Color personalizado de la mesa': 'Custom table color',

  // SidebarControls: 2^n subdivision & audio
  'Subdivisión 2ⁿ y ritmo': '2ⁿ subdivision & pacing',
  'Resolución': 'Resolution',
  'Velocidad de corte': 'Cut speed',
  'Pausas, revelación y timbre ASMR': 'Pauses, reveal & ASMR timbre',
  'Pausa en cada ronda (×2)': 'Pause per round (×2)',
  'Pausa en cada ronda': 'Pause per round',
  'Superponer foto HD al final': 'Overlay HD photo at the end',
  'Timbre ASMR': 'ASMR timbre',
  'Escuchar efecto final de revelación': 'Preview final reveal sound',
  'Jabón Crujiente': 'Crisp Soap',
  'Arcilla Suave': 'Soft Clay',
  'Madera Seca': 'Dry Wood',
  'Cristal / Hielo': 'Crystal / Ice',

  // TransportBar
  'Controles de reproducción y exportación': 'Playback & export controls',
  'Reiniciar desde 0 cortes': 'Restart from 0 cuts',
  'Ir al reveal final': 'Jump to final reveal',
  'Activar/silenciar audio ASMR': 'Mute/unmute ASMR audio',
  'Progreso de cortes': 'Cut progress',
  'Exportar animación en GIF89a': 'Export GIF89a animation',

  // Workspace action labels & notices
  'Espera a que termine la exportación actual.': 'Wait until the current export finishes.',
  'Espera a que termine la operación actual antes de cambiar de imagen.':
    'Wait until the current operation finishes before changing the image.',

  // Engine notices & export/error messages (studioEngine.ts & videoExport.ts)
  'No se pudo cargar la imagen.': 'Could not load the image.',
  'Pega un enlace de imagen válido antes de cargar.': 'Paste a valid image link before loading.',
  'Cargando imagen desde enlace…': 'Loading image from link…',
  'No se pudo exportar PNG porque el visor 3D perdió el contexto gráfico.':
    'Could not export PNG because the 3D viewer lost its graphics context.',
  'Preparando escena 3D en 1080p...': 'Preparing 1080p 3D scene...',
  // Shared media encoder & drop/clipboard messages
  'Error en el Worker de codificación GIF.': 'Error in GIF encoder Worker.',
  'No se pudo completar la carga de imagen.': 'Could not finish loading the image.',
  'Acceso al portapapeles restringido. Presiona Cmd/Ctrl + V directo sobre la ventana.':
    'Clipboard access is restricted. Press Cmd/Ctrl + V directly on the window.',
  'El enlace del portapapeles no es una imagen segura o válida.':
    'The clipboard link is not a safe or valid image.',
  'No se encontró ninguna imagen ni enlace válido en el portapapeles.':
    'No image or valid link found in the clipboard.',
  'El navegador bloqueó el botón Pegar o no se pudo cargar el elemento. Prueba Cmd/Ctrl + V directo.':
    'The browser blocked the Paste button or could not load the item. Try Cmd/Ctrl + V directly.',
  'No se pudo leer la imagen del portapapeles.': 'Could not read the image from the clipboard.',
  'El enlace pegado no es válido o fue bloqueado por seguridad.':
    'The pasted link is invalid or was blocked for security.',
  'El enlace bloquea CORS; descarga la foto o pégala con Cmd/Ctrl+V.':
    'The link blocks CORS; download the photo or paste it with Cmd/Ctrl+V.',
  'Formato no compatible. Suelta una imagen PNG, JPG, WebP o SVG.':
    'Unsupported format. Drop a PNG, JPG, WebP, or SVG image.',
};

export function trPixelCut(text: string, locale: ResolvedLocale): string {
  if (locale !== 'en' || !text) return text;
  const direct = PIXELCUT_EN_MAP[text];
  return direct !== undefined ? direct : text;
}

/**
 * Translates dynamic PixelCut telemetry, preset labels, resolution options,
 * toast notices, and export progress strings at runtime.
 */
export function trPixelCutDyn(text: string, locale: ResolvedLocale): string {
  if (locale !== 'en' || !text) return text;
  const exact = PIXELCUT_EN_MAP[text];
  if (exact !== undefined) return exact;

  // Stage telemetry & source summary
  let m = text.match(/^(.+) · Vista previa 100%$/);
  if (m) return `${trPixelCut(m[1], 'en')} · Preview 100%`;
  m = text.match(/^(\d+×\d+) \((\d+) px\) · Cortes (\d+\/\d+)$/);
  if (m) return `${m[1]} (${m[2]} px) · Cuts ${m[3]}`;
  m = text.match(/^(.+) · Bloque ([\d.]+×[\d.]+)$/);
  if (m) return `${trPixelCut(m[1], 'en')} · Block ${m[2]}`;

  // Preview mask tools & resolution options
  m = text.match(/^Deshacer \((\d+)\)$/);
  if (m) return `Undo (${m[1]})`;
  m = text.match(/^(\d+) px \((\d+×\d+) · (\d+) cortes\)$/);
  if (m) return `${m[1]} px (${m[2]} · ${m[3]} cuts)`;

  // Preset names & sample labels
  m = text.match(/^(.+) \(Preset\)$/);
  if (m) return `${trPixelCut(m[1], 'en')} (Preset)`;
  m = text.match(/^ejemplo "(.+)"$/);
  if (m) return `sample "${trPixelCut(m[1], 'en')}"`;

  // Export progress & completion notices
  m = text.match(/^Exportar ([A-Z0-9]+)$/);
  if (m) return `Export ${m[1]}`;
  m = text.match(/^GIF animado exportado \((.+)\)\.$/);
  if (m) return `Animated GIF exported (${m[1]}).`;
  m = text.match(/^Video \.([A-Z0-9]+) guardado en Descargas\.$/);
  if (m) return `${m[1]} video saved to Downloads.`;
  m = text.match(/^Error al exportar video: (.+)$/);
  if (m) return `Error exporting video: ${trPixelCutDyn(m[1], 'en')}`;
  m = text.match(/^Capturando cuadro (\d+\/\d+)…$/);
  if (m) return `Capturing frame ${m[1]}…`;
  m = text.match(/^Comprimiendo GIF (\d+%)…$/);
  if (m) return `Compressing GIF ${m[1]}…`;
  m = text.match(/^Renderizando frame (\d+\/\d+)\.\.\.$/);
  if (m) return `Rendering frame ${m[1]}...`;
  m = text.match(/^Empaquetando ([A-Z0-9]+)\.\.\.$/);
  if (m) return `Muxing ${m[1]}...`;
  m = text.match(/^¡Video ([A-Z0-9]+) listo!$/);
  if (m) return `${m[1]} video ready!`;
  m = text.match(/^Grabando ([A-Z0-9]+) (\d+\/\d+)\.\.\.$/);
  if (m) return `Recording ${m[1]} ${m[2]}...`;
  m = text.match(/^Error grabando el stream ([A-Z0-9]+)\.$/);
  if (m) return `Error recording ${m[1]} stream.`;

  return text;
}
