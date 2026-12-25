import type { ResolvedLocale } from '../../shared/i18n';

/**
 * Pure zero-dependency ES -> EN lookup dictionary for the MacroMural 3D study.
 * Dynamic templates (house counts, percentages, export progress, preset labels,
 * toast messages, and notices) are handled by `trMuralDyn`.
 */
export const MURAL_EN_MAP: Readonly<Record<string, string>> = {
  // Common subject nouns & source labels
  'macromural 3D': '3D macromural',
  'la nueva imagen': 'the new image',
  'el enlace nuevo': 'the new link',
  'el enlace ingresado': 'the entered link',
  'imagen del portapapeles': 'clipboard image',
  'enlace del portapapeles': 'clipboard link',
  'pegado_portapapeles.png': 'pasted_clipboard.png',
  'imagen_portapapeles.png': 'clipboard_image.png',
  'imagen_url.png': 'url_image.png',

  // Built-in preset labels & generated filenames
  'Luchador': 'Luchador',
  'Catrina': 'Catrina',
  'Gato': 'Cat',
  'Sol Azteca': 'Aztec Sun',
  'Gato.png': 'Cat.png',
  'Sol Azteca.png': 'Aztec Sun.png',

  // Title preset button labels (overlay text stays universal English)
  'Mural': 'Mural',
  'Colonia': 'Hillside',
  'Ángulo': 'Angle',
  '¿Qué es?': 'What is it?',

  // Inspector shell & footer
  'Mural Anamórfico': 'Anamorphic Mural',
  'Sin imagen': 'No image',
  'Cambios pendientes': 'Changes pending',
  'Mural listo': 'Mural ready',
  'Listo para generar': 'Ready to generate',
  'Generar MacroMural': 'Generate MacroMural',
  'Actualizar MacroMural': 'Update MacroMural',
  'Al día · Repetir animación': 'Up to date · Replay animation',
  'Esperando imagen': 'Waiting for image',
  'Cerro listo': 'Hill ready',

  // Sidebar Section 1: Source & framing
  'Proporción': 'Aspect ratio',
  'Auto (según imagen)': 'Auto (match image)',
  'Cuadrado (1:1)': 'Square (1:1)',
  'Póster (3:4)': 'Poster (3:4)',
  'Retrato (4:5)': 'Portrait (4:5)',
  'Clásico (4:3)': 'Classic (4:3)',
  'Panorámico (16:9)': 'Widescreen (16:9)',
  'Encuadre': 'Fit mode',
  'Ajustar completo': 'Fit (contain)',
  'Llenar (recortar)': 'Fill (crop)',
  'Estirar al área': 'Stretch to area',
  'Recorte fondo': 'Background cut',
  'Mantener original': 'Keep original',
  'Auto (bordes/alpha)': 'Auto (edges/alpha)',
  'Quitar exterior': 'Remove outer',
  'Quitar + huecos': 'Remove + holes',
  'Tolerancia de recorte': 'Cutout tolerance',
  'Encuadre y posición': 'Framing & position',
  'Centrar sujeto': 'Center subject',
  'Reset encuadre': 'Reset framing',
  'Margen': 'Margin',
  'Margen de imagen': 'Image margin',
  'Zoom': 'Zoom',
  'Zoom de imagen': 'Image zoom',
  'Mover X': 'Offset X',
  'Mover imagen en X': 'Image offset X',
  'Mover Y': 'Offset Y',
  'Mover imagen en Y': 'Image offset Y',

  // Sidebar Section 2: Hillside, halo & text
  'Cerro y textos': 'Hillside & text',
  'Escenario 3D': '3D Stage',
  'Ambiente': 'Environment',
  'Cerro CDMX (día)': 'CDMX hillside (day)',
  'Atardecer dorado': 'Golden sunset',
  'Noche urbana': 'Urban night',
  'Cerro costero': 'Coastal hillside',
  'Mostrar contador (CASAS / %)': 'Show counter (HOUSES / %)',
  'Texto superior del mural': 'Mural top headline',
  '¿RECONOCES\nESTE MURAL?': 'CAN YOU GUESS\nTHE MURAL?',
  'Marca de agua del mural': 'Mural watermark',
  'Marca de agua (@cuenta)': 'Watermark (@handle)',
  'Colores de fondo y letras': 'Background & text colors',
  'Auto': 'Auto',
  'Cielo / fondo': 'Sky / background',
  'Color de letras': 'Text color',
  'Contorno de texto': 'Text outline',
  'Acento de revelado': 'Reveal accent',
  'Halo en casas vecinas': 'Neighbor house halo',
  'Apagado': 'Off',
  'Pintar zona de halo (estilo Ecatepec)': 'Paint halo zone (Ecatepec style)',
  'Color del halo': 'Halo color',
  'Color personalizado': 'Custom color',
  'Color personalizado del halo': 'Custom halo color',

  // Sidebar Section 3: Anamorphic mural & audio
  'Mural anamórfico': 'Anamorphic mural',
  'Órbita & Pintura': 'Orbit & Paint',
  'Cobertura': 'Coverage',
  'Todo el cerro (adaptable)': 'Full hillside (adaptive)',
  'Colonia central (con halo)': 'Central block (with halo)',
  'Animación': 'Animation',
  'Órbita + Pintado (viral)': 'Orbit + Paint (viral)',
  'Ángulo secreto (órbita)': 'Secret angle (orbit)',
  'Pintado en vivo (ola)': 'Live paint (wave)',
  'Densidad': 'Density',
  'Media (~8,000 casas)': 'Medium (~8,000 houses)',
  'Densa (~12,000 casas)': 'Dense (~12,000 houses)',
  'Ultra (~16,000 casas)': 'Ultra (~16,000 houses)',
  'Tamaño del mural': 'Mural scale',
  'Borde suave (casa por casa)': 'Soft edge (house by house)',
  'Borde suave casa por casa': 'Soft edge house by house',
  'Realismo en fachadas y ventanas': 'Facade & window realism',
  'Velocidad': 'Speed',
  'Velocidad de animación': 'Animation speed',
  'Giro, pausa final y audio': 'Orbit, final hold & audio',
  'Entrada órbita': 'Orbit entry',
  'Desde la izquierda': 'From the left',
  'Desde la derecha': 'From the right',
  'Pausa final de revelación': 'Final reveal hold',
  'Ambiente sonoro': 'Sound ambience',
  'Escuchar acorde final': 'Preview reveal chord',
  'Probar': 'Test',
  'Rodillo suave': 'Soft roller',
  'Aerosol urbano': 'Urban spray',
  'Brisa de cerro': 'Hillside breeze',
  'Volumen': 'Volume',
  'Volumen de audio': 'Audio volume',

  // CanvasStage
  'Vertical (1080×1920)': 'Vertical (1080×1920)',
  'Cuadrado (1080×1080)': 'Square (1080×1080)',
  'Horizontal (1920×1080)': 'Landscape (1920×1080)',
  'Vistas del flujo': 'Workflow views',
  'Original': 'Original',
  'Vista previa': 'Preview',
  'Primero pulsa Generar macromural': 'Click Generate MacroMural first',
  'Formato del video': 'Video format',
  'Alternar comparativa lado a lado con la imagen original':
    'Toggle side-by-side comparison with the original image',
  'Comparando': 'Comparing',
  'Comparar': 'Compare',
  'Imagen original': 'Original image',
  'Clic en el fondo para dejar las casas sin pintar':
    'Click the background to leave houses unpainted',
  'Borrar color': 'Erase color',
  'Arrastra la imagen para acomodarla sobre el cerro':
    'Drag the image to position it on the hillside',
  'Mover imagen': 'Move image',
  'Limpiar': 'Clear',
  'Actualizar': 'Update',
  'Animar 3D': 'Animate 3D',
  'Espacio de trabajo MacroMural 3D': 'MacroMural 3D workspace',
  'Pinta cualquier imagen sobre miles de casas en una sierra volcánica estilo CDMX con vista previa 3D real. Arrastra una imagen, pégala con Cmd/Ctrl+V o prueba un ejemplo.':
    'Paint any image across thousands of houses on a CDMX-style volcanic hillside with a live 3D preview. Drop an image, paste with Cmd/Ctrl+V, or try a sample.',
  'Seleccionar imagen…': 'Choose image…',
  'Probar ejemplo': 'Try sample',
  'Minimizar miniatura': 'Collapse thumbnail',
  'Mostrar imagen original': 'Show original image',
  'Clic para editar encuadre o fondo en Vista previa':
    'Click to edit framing or background in Preview',
  'Editar encuadre o fondo en Vista previa': 'Edit framing or background in Preview',
  'Referencia': 'Reference',
  'Controles de zoom del área de trabajo': 'Workspace zoom controls',
  'Centrar en pantalla': 'Fit to screen',
  'Centrar': 'Reset view',
  'Alejar': 'Zoom out',
  'Restablecer vista (100%)': 'Reset view (100%)',
  'Acercar': 'Zoom in',

  // TransportBar
  'Controles de reproducción y exportación': 'Playback and export controls',
  'Pausar': 'Pause',
  'Reproducir': 'Play',
  'Reiniciar recorrido': 'Restart animation',
  'Ir al ángulo exacto': 'Jump to exact angle',
  'Desactivar bucle': 'Disable loop',
  'Activar bucle': 'Enable loop',
  'Repetir en bucle': 'Loop playback',
  'Bucle': 'Loop',
  'Silenciar audio': 'Mute audio',
  'Activar audio': 'Unmute audio',
  'Activar/silenciar audio': 'Toggle audio mute',
  'Audio': 'Audio',
  'Mudo': 'Muted',
  'Progreso del mural': 'Mural progress',
  'Exportar imagen PNG actual': 'Export current PNG image',
  'Exportar animación en GIF89a': 'Export animated GIF89a',
  'Formato de video': 'Video format',
  'Clic para cancelar la exportación': 'Click to cancel export',
  'Exportar': 'Export',
  'Salir de pantalla completa (Esc)': 'Exit fullscreen (Esc)',
  'Salir de pantalla completa': 'Exit fullscreen',
  'Pantalla completa': 'Fullscreen',
  'Salir': 'Exit',

  // Workspace overlay & toasts
  'Suelta tu imagen en MacroMural 3D': 'Drop your image into MacroMural 3D',
  'PNG, JPG, WebP, SVG o imagen arrastrada del navegador':
    'PNG, JPG, WebP, SVG, or an image dragged from the browser',
  'Cerrar notificación': 'Dismiss notification',
  'Espera a que termine la exportación actual.': 'Wait for the current export to finish.',
  'Pega un enlace de imagen válido antes de cargar.':
    'Paste a valid image URL before loading.',
  'Ajustes restablecidos a los valores base.': 'Settings reset to default values.',

  // Engine phase labels
  'Listo': 'Ready',
  'Mural completado': 'Mural complete',
  'Pintando cerro': 'Painting hillside',
  'Buscando ángulo': 'Finding angle',

  // Engine notices, export messages & errors
  'No hay imagen cargada': 'No image loaded',
  'No se pudo leer el archivo de imagen.': 'Could not read the image file.',
  'Error al cargar imagen.': 'Error loading image.',
  'Ingresa un enlace de imagen válido.': 'Enter a valid image URL.',
  'Cargando imagen desde enlace...': 'Loading image from URL...',
  'No se pudo cargar la imagen desde ese enlace.': 'Could not load image from that URL.',
  'URL bloqueada por CORS o inválida; descarga la foto o pégala con Cmd/Ctrl+V.':
    'URL blocked by CORS or invalid; download the image or paste it with Cmd/Ctrl+V.',
  'Preparando exportación 1080p...': 'Preparing 1080p export...',
  'Error al exportar video.': 'Error exporting video.',
  'Cancelando exportación...': 'Canceling export...',
  'Preparando GIF…': 'Preparing GIF…',
  'Contexto 2D no disponible para GIF.': '2D context unavailable for GIF.',
  'Error exportando GIF.': 'Error exporting GIF.',
  'Exportación cancelada.': 'Export canceled.',
  'Construyendo cerro y casas en 1080p...': 'Building hillside and houses in 1080p...',
  'Se perdió el contexto WebGL durante la exportación de video.':
    'WebGL context was lost during video export.',

  // Shared drop / clipboard / guarded-action messages
  'Acceso al portapapeles restringido. Presiona Cmd/Ctrl + V directo sobre la ventana.':
    'Clipboard access is restricted. Press Cmd/Ctrl + V directly in the window.',
  'El enlace del portapapeles no es una imagen segura o válida.':
    'The clipboard URL is not a valid or safe image link.',
  'No se encontró ninguna imagen ni enlace válido en el portapapeles.':
    'No image or valid URL found in the clipboard.',
  'El navegador bloqueó el botón Pegar o no se pudo cargar el elemento. Prueba Cmd/Ctrl + V directo.':
    'The browser blocked the Paste button or could not load the item. Try Cmd/Ctrl + V directly.',
  'No se pudo leer la imagen del portapapeles.': 'Could not read image from clipboard.',
  'El enlace pegado no es válido o fue bloqueado por seguridad.':
    'The pasted URL is invalid or blocked for security.',
  'El enlace bloquea CORS; descarga la foto o pégala con Cmd/Ctrl+V.':
    'That URL blocks CORS; download the image or paste it with Cmd/Ctrl+V.',
  'No se pudo leer esa imagen.': 'Could not read that image.',
  'Formato no compatible. Suelta una imagen PNG, JPG, WebP o SVG.':
    'Unsupported format. Drop a PNG, JPG, WebP, or SVG image.',
  'No se pudo completar la carga de imagen.': 'Could not finish loading the image.',
  'Espera a que termine la operación actual antes de cambiar de imagen.':
    'Wait for the current operation to finish before changing the image.',

  // Shared GIF & video encoder messages
  'Datos inválidos para generar GIF.': 'Invalid data for GIF encoding.',
  'Error en el Worker de codificación GIF.': 'Error in the GIF encoder Worker.',
  'No se pudo inicializar el canvas para GIF.': 'Could not initialize canvas for GIF.',
  'Cuantizando paleta y comprimiendo GIF…': 'Quantizing palette and compressing GIF…',
  'GIF listo.': 'GIF ready.',
  'No se recibió descripción AVC del codificador.':
    'Did not receive AVC description from encoder.',
  'Codificando pista de audio...': 'Encoding audio track...',
  'Preparando grabación...': 'Preparing recording...',
  'Este navegador no soporta exportación de video MP4/WebM.':
    'This browser does not support MP4/WebM video export.',
  'Este navegador no soporta captureStream para exportar video.':
    'This browser does not support captureStream for video export.',
};

export function trMural(text: string, locale: ResolvedLocale): string {
  if (locale !== 'en' || !text) return text;
  const direct = MURAL_EN_MAP[text];
  return direct !== undefined ? direct : text;
}

/**
 * Translates dynamic telemetry, house counts, summary metadata, preset labels,
 * export progress readouts, and runtime notices produced by the MacroMural 3D study.
 */
export function trMuralDyn(text: string, locale: ResolvedLocale): string {
  if (locale !== 'en' || !text) return text;
  const exact = MURAL_EN_MAP[text];
  if (exact !== undefined) return exact;

  // Stage telemetry & summary meta
  let m = text.match(/^Vista previa 100% · ([\d,]+) casas$/);
  if (m) return `Preview 100% · ${m[1]} houses`;
  if (text === 'Vista previa 100% · Cerro listo') return 'Preview 100% · Hill ready';

  m = text.match(/^(Listo|Mural completado|Pintando cerro|Buscando ángulo) · ([\d,]+) casas$/);
  if (m) return `${trMural(m[1], 'en')} · ${m[2]} houses`;
  m = text.match(/^(Listo|Mural completado|Pintando cerro|Buscando ángulo) · Cerro listo$/);
  if (m) return `${trMural(m[1], 'en')} · Hill ready`;

  m = text.match(/^(.+?) · ([\d,]+) casas$/);
  if (m) return `${m[1]} · ${m[2]} houses`;
  m = text.match(/^(.+?) · Cerro listo$/);
  if (m) return `${m[1]} · Hill ready`;
  m = text.match(/^([\d,]+) casas$/);
  if (m) return `${m[1]} houses`;

  // Actions, buttons & preset labels
  m = text.match(/^Deshacer \((\d+)\)$/);
  if (m) return `Undo (${m[1]})`;
  m = text.match(/^ejemplo "(.+)"$/);
  if (m) return `sample "${trMural(m[1], 'en')}"`;
  m = text.match(/^Exportar ([A-Z0-9]+)$/);
  if (m) return `Export ${m[1]}`;

  // Engine notices & errors
  m = text.match(/^No se pudo iniciar WebGL: (.+)$/);
  if (m) return `Could not initialize WebGL: ${m[1]}`;
  m = text.match(/^Video ([A-Z0-9]+) listo\.$/);
  if (m) return `${m[1]} video ready.`;
  m = text.match(/^GIF animado exportado \((.+)\)\.$/);
  if (m) return `Animated GIF exported (${m[1]}).`;

  // GIF & video encoder progress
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

  return text;
}
