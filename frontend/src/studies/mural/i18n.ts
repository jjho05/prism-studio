import type { ResolvedLocale } from '../../shared/i18n';
import { COMMON_EN_MAP } from '../../shared/i18nCommon';

/**
 * Pure zero-dependency ES -> EN lookup dictionary for the MacroMural 3D study.
 * Dynamic templates (house counts, percentages, export progress, preset labels,
 * toast messages, and notices) are handled by `trMuralDyn`.
 */
export const MURAL_EN_MAP: Readonly<Record<string, string>> = {
  ...COMMON_EN_MAP,
  // Common subject nouns & source labels
  'pegado_portapapeles.png': 'pasted_clipboard.png',
  'imagen_portapapeles.png': 'clipboard_image.png',
  'imagen_url.png': 'url_image.png',

  // Built-in preset labels & generated filenames
  'Luchador': 'Luchador',
  'Catrina': 'Catrina',
  'Sol Azteca': 'Aztec Sun',
  'Gato.png': 'Cat.png',
  'Sol Azteca.png': 'Aztec Sun.png',

  // Title preset button labels (overlay text stays universal English)
  'Mural': 'Mural',
  'Colonia': 'Hillside',
  'Ángulo': 'Angle',

  // Inspector shell & footer
  'Mural Anamórfico': 'Anamorphic Mural',
  'Cambios pendientes': 'Changes pending',
  'Mural listo': 'Mural ready',
  'Generar MacroMural': 'Generate MacroMural',
  'Actualizar MacroMural': 'Update MacroMural',
  'Al día · Repetir animación': 'Up to date · Replay animation',
  'Cerro listo': 'Hill ready',

  // Sidebar Section 1: Source & framing
  'Encuadre': 'Fit mode',
  'Ajustar completo': 'Fit (contain)',
  'Estirar al área': 'Stretch to area',
  'Recorte fondo': 'Background cut',
  'Quitar exterior': 'Remove outer',
  'Tolerancia de recorte': 'Cutout tolerance',
  'Margen': 'Margin',
  'Margen de imagen': 'Image margin',
  'Mover imagen en X': 'Image offset X',
  'Mover imagen en Y': 'Image offset Y',

  // Sidebar Section 2: Hillside, halo & text
  'Cerro y textos': 'Hillside & text',
  'Escenario 3D': '3D Stage',
  'Cerro CDMX (día)': 'CDMX hillside (day)',
  'Atardecer dorado': 'Golden sunset',
  'Noche urbana': 'Urban night',
  'Cerro costero': 'Coastal hillside',
  'Mostrar contador (CASAS / %)': 'Show counter (HOUSES / %)',
  'Texto superior del mural': 'Mural top headline',
  '¿RECONOCES\nESTE MURAL?': 'CAN YOU GUESS\nTHE MURAL?',
  'Marca de agua del mural': 'Mural watermark',
  'Colores de fondo y letras': 'Background & text colors',
  'Cielo / fondo': 'Sky / background',
  'Halo en casas vecinas': 'Neighbor house halo',
  'Apagado': 'Off',
  'Pintar zona de halo (estilo Ecatepec)': 'Paint halo zone (Ecatepec style)',
  'Color del halo': 'Halo color',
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
  'Velocidad de animación': 'Animation speed',
  'Giro, pausa final y audio': 'Orbit, final hold & audio',
  'Entrada órbita': 'Orbit entry',
  'Desde la izquierda': 'From the left',
  'Desde la derecha': 'From the right',
  'Ambiente sonoro': 'Sound ambience',
  'Escuchar acorde final': 'Preview reveal chord',
  'Rodillo suave': 'Soft roller',
  'Aerosol urbano': 'Urban spray',
  'Brisa de cerro': 'Hillside breeze',

  // CanvasStage
  'Primero pulsa Generar macromural': 'Click Generate MacroMural first',
  'Comparar': 'Compare',
  'Clic en el fondo para dejar las casas sin pintar':
    'Click the background to leave houses unpainted',
  'Arrastra la imagen para acomodarla sobre el cerro':
    'Drag the image to position it on the hillside',
  'Animar 3D': 'Animate 3D',
  'Espacio de trabajo MacroMural 3D': 'MacroMural 3D workspace',
  'Pinta cualquier imagen sobre miles de casas en una sierra volcánica estilo CDMX con vista previa 3D real. Arrastra una imagen, pégala con Cmd/Ctrl+V o prueba un ejemplo.':
    'Paint any image across thousands of houses on a CDMX-style volcanic hillside with a live 3D preview. Drop an image, paste with Cmd/Ctrl+V, or try a sample.',
  'Seleccionar imagen…': 'Choose image…',
  'Centrar en pantalla': 'Fit to screen',
  'Centrar': 'Reset view',

  // TransportBar
  'Controles de reproducción y exportación': 'Playback and export controls',
  'Reiniciar recorrido': 'Restart animation',
  'Ir al ángulo exacto': 'Jump to exact angle',
  'Progreso del mural': 'Mural progress',
  'Exportar animación en GIF89a': 'Export animated GIF89a',

  // Workspace overlay & toasts
  'Suelta tu imagen en MacroMural 3D': 'Drop your image into MacroMural 3D',
  'Cerrar notificación': 'Dismiss notification',
  'Espera a que termine la exportación actual.': 'Wait for the current export to finish.',
  'Pega un enlace de imagen válido antes de cargar.':
    'Paste a valid image URL before loading.',

  // Engine phase labels
  'Mural completado': 'Mural complete',
  'Pintando cerro': 'Painting hillside',
  'Buscando ángulo': 'Finding angle',

  // Engine notices, export messages & errors
  'No se pudo leer el archivo de imagen.': 'Could not read the image file.',
  'Error al cargar imagen.': 'Error loading image.',
  'Ingresa un enlace de imagen válido.': 'Enter a valid image URL.',
  'Cargando imagen desde enlace...': 'Loading image from URL...',
  'No se pudo cargar la imagen desde ese enlace.': 'Could not load image from that URL.',
  'Preparando exportación 1080p...': 'Preparing 1080p export...',
  'Error al exportar video.': 'Error exporting video.',
  'Construyendo cerro y casas en 1080p...': 'Building hillside and houses in 1080p...',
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
  'No se pudo completar la carga de imagen.': 'Could not finish loading the image.',
  'Espera a que termine la operación actual antes de cambiar de imagen.':
    'Wait for the current operation to finish before changing the image.',

  // Shared GIF & video encoder messages
  'Error en el Worker de codificación GIF.': 'Error in the GIF encoder Worker.',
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
