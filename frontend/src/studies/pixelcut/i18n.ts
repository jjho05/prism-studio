import type { ResolvedLocale } from '../../shared/i18n';

/**
 * Pure zero-dependency ES -> EN dictionary for PixelCut 3D UI chrome, presets,
 * controls, tooltips, notices, and export progress strings. Dynamic readouts
 * (cut counts, grid dims, progress counters, preset names) use `trPixelCutDyn`.
 */
export const PIXELCUT_EN_MAP: Readonly<Record<string, string>> = {
  // Brand & shell chrome
  '2ⁿ Cortes ASMR': '2ⁿ ASMR Cuts',
  'Suelta tu imagen en PixelCut 3D': 'Drop your image into PixelCut 3D',
  'PNG, JPG, WebP, SVG o imagen arrastrada del navegador':
    'PNG, JPG, WebP, SVG, or an image dragged from the browser',
  'Cerrar notificación': 'Close notification',

  // Built-in presets (presets.ts)
  'Gato Gris': 'Gray Cat',
  'Zorro Naranja': 'Orange Fox',
  'Oso Panda': 'Panda Bear',
  'Lobo Ártico': 'Arctic Wolf',

  // CanvasStage topbar & tabs
  'Vistas del flujo': 'Workflow views',
  'Original': 'Original',
  'Vista previa': 'Preview',
  'Simulación 3D': '3D Simulation',
  'Primero pulsa Generar simulación 3D': 'First click Generate 3D simulation',
  'Formato del lienzo': 'Canvas format',
  'Vertical (1080×1920)': 'Vertical (1080×1920)',
  'Cuadrado (1080×1080)': 'Square (1080×1080)',
  'Horizontal (1920×1080)': 'Landscape (1920×1080)',
  'Alternar comparativa lado a lado con la imagen original':
    'Toggle side-by-side comparison with the original image',
  'Comparando': 'Comparing',
  'Comparar': 'Compare',
  'Esperando imagen': 'Waiting for image',
  'Imagen original': 'Original image',

  // CanvasStage preview tools, empty state, PiP & zoom HUD
  'Clic en el fondo para borrar colores': 'Click the background to erase colors',
  'Borrar color': 'Erase color',
  'Arrastra la imagen para acomodarla dentro del bloque':
    'Drag the image to reposition it inside the block',
  'Mover imagen': 'Move image',
  'Limpiar': 'Clear',
  'Actualizar 3D': 'Update 3D',
  'Generar 3D': 'Generate 3D',
  'Espacio de trabajo PixelCut 3D': 'PixelCut 3D Workspace',
  'Arrastra una imagen aquí, pégala con Cmd/Ctrl+V, selecciónala o prueba un ejemplo al instante.':
    'Drag an image here, paste with Cmd/Ctrl+V, browse, or try a sample right away.',
  'Seleccionar imagen…': 'Select image…',
  'Probar ejemplo': 'Try sample',
  'Minimizar miniatura': 'Collapse thumbnail',
  'Mostrar imagen original': 'Show original image',
  'Clic para editar encuadre o fondo en Vista previa':
    'Click to edit framing or background in Preview',
  'Editar encuadre o fondo en Vista previa': 'Edit framing or background in Preview',
  'Imagen adaptada': 'Adapted image',
  'Controles de zoom del área de trabajo': 'Workspace zoom controls',
  'Centrar en pantalla': 'Center on screen',
  'Centrar': 'Center',
  'Alejar': 'Zoom out',
  'Restablecer vista (100%)': 'Reset view (100%)',
  'Acercar': 'Zoom in',

  // SidebarControls footer & CTA
  'Sin imagen': 'No image',
  'Cambios pendientes': 'Pending changes',
  'Simulación lista': 'Simulation ready',
  'Listo para generar': 'Ready to generate',
  'Generar simulación 3D': 'Generate 3D simulation',
  'Actualizar simulación 3D': 'Update 3D simulation',
  'Simulación al día · Recalcular': 'Up to date · Recalculate',

  // SidebarControls: Source & framing
  'Bloque 3D': '3D block',
  'Auto (según imagen)': 'Auto (match image)',
  'Cuadrado (1:1)': 'Square (1:1)',
  'Póster (3:4)': 'Poster (3:4)',
  'Retrato (4:5)': 'Portrait (4:5)',
  'Clásico (4:3)': 'Classic (4:3)',
  'Panorámico (16:9)': 'Widescreen (16:9)',
  'Encuadre': 'Framing',
  'Ajustar completo': 'Fit whole image',
  'Llenar (recortar)': 'Fill (crop)',
  'Estirar al bloque': 'Stretch to block',
  'Recorte fondo': 'Bg removal',
  'Mantener original': 'Keep original',
  'Auto (bordes/alpha)': 'Auto (edges/alpha)',
  'Quitar exterior': 'Remove outer',
  'Quitar + huecos': 'Remove + holes',
  'Tolerancia de recorte': 'Removal tolerance',
  'Relleno bloque': 'Block fill',
  'Color sólido': 'Solid color',
  'Degradado': 'Gradient',
  'Blur espejo': 'Mirror blur',
  'Color del bloque': 'Block color',
  'Color auto': 'Auto color',
  'Color personalizado': 'Custom color',
  'Color de fondo personalizado': 'Custom background color',
  'Segundo color del degradado': 'Second gradient color',
  'Encuadre y posición': 'Framing & position',
  'Centrar sujeto': 'Center subject',
  'Reset encuadre': 'Reset framing',
  'Margen': 'Padding',
  'Margen de imagen': 'Image padding',
  'Zoom': 'Zoom',
  'Zoom de imagen': 'Image zoom',
  'Mover X': 'Offset X',
  'Mover imagen en X': 'Move image on X axis',
  'Mover Y': 'Offset Y',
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
  'General': 'General',
  'Imagen': 'Image',
  'Animal': 'Animal',
  'Logo': 'Logo',
  '¿Qué es?': 'What is it?',
  'Texto superior del video': 'Top video headline',
  'Marca de agua del video': 'Video watermark',
  'Marca de agua (@cuenta)': 'Watermark (@handle)',
  'Colores del entorno y mesa': 'Environment & table colors',
  'Auto': 'Auto',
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
  'Pausa final (reveal)': 'Final hold (reveal)',
  'Pausa final de revelación': 'Final reveal hold',
  'Superponer foto HD al final': 'Overlay HD photo at the end',
  'Timbre ASMR': 'ASMR timbre',
  'Escuchar efecto final de revelación': 'Preview final reveal sound',
  'Probar': 'Test',
  'Jabón Crujiente': 'Crisp Soap',
  'Arcilla Suave': 'Soft Clay',
  'Madera Seca': 'Dry Wood',
  'Cristal / Hielo': 'Crystal / Ice',
  'Volumen': 'Volume',
  'Volumen de audio': 'Audio volume',

  // TransportBar
  'Controles de reproducción y exportación': 'Playback & export controls',
  'Pausar': 'Pause',
  'Reproducir': 'Play',
  'Reiniciar desde 0 cortes': 'Restart from 0 cuts',
  'Ir al reveal final': 'Jump to final reveal',
  'Desactivar bucle': 'Disable loop',
  'Activar bucle': 'Enable loop',
  'Repetir en bucle': 'Loop playback',
  'Bucle': 'Loop',
  'Silenciar audio': 'Mute audio',
  'Activar audio': 'Unmute audio',
  'Activar/silenciar audio ASMR': 'Mute/unmute ASMR audio',
  'Audio': 'Audio',
  'Mudo': 'Muted',
  'Progreso de cortes': 'Cut progress',
  'Exportar imagen PNG actual': 'Export current PNG image',
  'Exportar animación en GIF89a': 'Export GIF89a animation',
  'Formato de video': 'Video format',
  'Clic para cancelar la exportación': 'Click to cancel export',
  'Exportar': 'Export',
  'Salir de pantalla completa (Esc)': 'Exit fullscreen (Esc)',
  'Salir de pantalla completa': 'Exit fullscreen',
  'Pantalla completa': 'Fullscreen',
  'Salir': 'Exit',

  // Workspace action labels & notices
  'la nueva imagen': 'the new image',
  'el enlace nuevo': 'the new link',
  'el enlace ingresado': 'the entered link',
  'imagen del portapapeles': 'clipboard image',
  'enlace del portapapeles': 'clipboard link',
  'Imagen URL': 'Image URL',
  'Ajustes restablecidos a los valores base.': 'Settings reset to default values.',
  'Espera a que termine la exportación actual.': 'Wait until the current export finishes.',
  'Espera a que termine la operación actual antes de cambiar de imagen.':
    'Wait until the current operation finishes before changing the image.',

  // Engine notices & export/error messages (studioEngine.ts & videoExport.ts)
  'No hay imagen cargada': 'No image loaded',
  'No se pudo cargar esa imagen.': 'Could not load that image.',
  'No se pudo cargar la imagen.': 'Could not load the image.',
  'Pega un enlace de imagen válido antes de cargar.': 'Paste a valid image link before loading.',
  'Cargando imagen desde enlace…': 'Loading image from link…',
  'No se pudo cargar la imagen desde esa URL (puede bloquear CORS; prueba copiar y pegar con Cmd/Ctrl+V).':
    'Could not load the image from that URL (it may block CORS; try copying and pasting with Cmd/Ctrl+V).',
  'Carga una imagen antes de exportar PNG.': 'Load an image before exporting PNG.',
  'No se pudo exportar PNG porque el visor 3D perdió el contexto gráfico.':
    'Could not export PNG because the 3D viewer lost its graphics context.',
  'Imagen PNG guardada en Descargas.': 'PNG image saved to Downloads.',
  'Cancelando exportación…': 'Canceling export…',
  'Preparando GIF…': 'Preparing GIF…',
  'Contexto 2D no disponible para GIF.': '2D context unavailable for GIF.',
  'Error exportando GIF.': 'Error exporting GIF.',
  'Exportación cancelada.': 'Export canceled.',
  'Iniciando exportación...': 'Starting export...',
  'Formato no soportado': 'Unsupported format',
  'Exportación de video cancelada.': 'Video export canceled.',
  'Preparando escena 3D en 1080p...': 'Preparing 1080p 3D scene...',
  'Se perdió el contexto WebGL durante la exportación de video.':
    'WebGL context was lost during video export.',

  // Shared media encoder & drop/clipboard messages
  'Datos inválidos para generar GIF.': 'Invalid data for GIF encoding.',
  'Dimensiones de frame RGBA inválidas para GIF.': 'Invalid RGBA frame dimensions for GIF.',
  'Error codificando GIF.': 'Error encoding GIF.',
  'Error enviando cuadros al Worker GIF.': 'Error sending frames to GIF Worker.',
  'Error en el Worker de codificación GIF.': 'Error in GIF encoder Worker.',
  'No se pudo inicializar el canvas para GIF.': 'Could not initialize canvas for GIF.',
  'Cuantizando paleta y comprimiendo GIF…': 'Quantizing palette and compressing GIF…',
  'GIF listo.': 'GIF ready.',
  'FPS inválido para exportar video.': 'Invalid FPS for video export.',
  'No se pudo generar la imagen PNG.': 'Could not generate PNG image.',
  'No se pudo completar la carga de imagen.': 'Could not finish loading the image.',
  'No se recibió descripción AVC del codificador.': 'Did not receive AVC description from encoder.',
  'Codificando pista de audio...': 'Encoding audio track...',
  'Preparando grabación...': 'Preparing recording...',
  'Este navegador no soporta exportación de video MP4/WebM.':
    'This browser does not support MP4/WebM video export.',
  'Este navegador no soporta captureStream para exportar video.':
    'This browser does not support captureStream for video export.',
  'Acceso al portapapeles restringido. Presiona Cmd/Ctrl + V directo sobre la ventana.':
    'Clipboard access is restricted. Press Cmd/Ctrl + V directly on the window.',
  'El enlace del portapapeles no es una imagen segura o válida.':
    'The clipboard link is not a safe or valid image.',
  'No se encontró ninguna imagen ni enlace válido en el portapapeles.':
    'No image or valid link found in the clipboard.',
  'El navegador bloqueó el botón Pegar o no se pudo cargar el elemento. Prueba Cmd/Ctrl + V directo.':
    'The browser blocked the Paste button or could not load the item. Try Cmd/Ctrl + V directly.',
  'No se pudo leer la imagen del portapapeles.': 'Could not read the image from the clipboard.',
  'No se pudo leer esa imagen.': 'Could not read that image.',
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
