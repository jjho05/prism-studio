import type { ResolvedLocale } from '../../shared/i18n';
import { COMMON_EN_MAP } from '../../shared/i18nCommon';

/**
 * Pure zero-dependency ES -> EN lookup dictionary for the PaintStroke 3D study
 * (workspace shell, inspector controls, stage HUD, transport bar, presets, and
 * engine/export notices). Dynamic templates are handled by `trPaintStrokeDyn`.
 *
 * Canvas/video overlays (`topText`, `watermark`, `scene3d.ts` headlines) stay
 * unified universal English and are intentionally not translated here.
 */
export const PAINTSTROKE_EN_MAP: Readonly<Record<string, string>> = {
  ...COMMON_EN_MAP,
  // Brand / Shell / Subject noun
  'Óleo & Pincel 3D': 'Oil & 3D Brush',
  'Suelta tu imagen en PaintStroke 3D': 'Drop your image into PaintStroke 3D',
  'Cerrar notificación': 'Dismiss notification',

  // Action labels (ConfirmReplaceModal)

  // Presets (engine/presets.ts)
  'Tigre Blanco': 'White Tiger',
  'Zorro Óleo': 'Oil Fox',
  'Girasoles': 'Sunflowers',

  // CanvasStage topbar & tabs
  'Pintura 3D': '3D Painting',
  'Primero pulsa Generar pintura 3D': 'Click Generate 3D Painting first',
  'Formato del lienzo': 'Canvas aspect ratio',
  'Comparar': 'Compare',
  'Trazos': 'Strokes',

  // CanvasStage preview tools HUD
  'Arrastra la imagen para acomodarla dentro del lienzo':
    'Drag the image to position it on the canvas',
  'Actualizar pintura': 'Update painting',
  'Pintar 3D': 'Paint 3D',

  // CanvasStage empty state
  'Espacio de trabajo PaintStroke 3D': 'PaintStroke 3D workspace',
  'Arrastra una imagen aquí, pégala con Cmd/Ctrl+V, selecciónala o prueba un ejemplo al instante.':
    'Drag an image here, paste with Cmd/Ctrl+V, browse for a file, or try a sample instantly.',
  'Seleccionar imagen…': 'Choose image…',

  // CanvasStage origin PiP
  // CanvasStage zoom HUD

  // Sidebar footer & CTAs
  'Cambios pendientes': 'Changes pending',
  'Pintura lista': 'Painting ready',
  'Listo para pintar': 'Ready to paint',
  'Generar pintura 3D': 'Generate 3D painting',
  'Actualizar pintura 3D': 'Update 3D painting',
  'Pintura al día · Repintar': 'Painting up to date · Repaint',

  // Sidebar Section 1: Source, framing & canvas
  'Lienzo 3D': '3D Canvas',
  'Encuadre': 'Fit mode',
  'Ajustar completo': 'Fit whole image',
  'Estirar al lienzo': 'Stretch to canvas',
  'Recorte fondo': 'Background cut',
  'Quitar exterior': 'Remove exterior',
  'Tolerancia de recorte': 'Cut tolerance',
  'Base lienzo': 'Canvas base',
  'Color base del lienzo': 'Canvas base color',
  'Margen': 'Padding',
  'Margen de imagen': 'Image padding',
  'Mover imagen en X': 'Move image X',
  'Mover imagen en Y': 'Move image Y',

  // Sidebar Section 2: Easel & text
  'Caballete y textos': 'Easel & text',
  'Taller 3D': '3D Studio',
  'Taller de Arte': 'Art Studio',
  'Atelier Cálido': 'Warm Atelier',
  'Galería Clara': 'Bright Gallery',
  'Estudio Oscuro': 'Dark Studio',
  'Mostrar contador (STROKES / %)': 'Show counter (STROKES / %)',
  'Pintura': 'Painting',
  'Retrato': 'Portrait',
  'Texto superior de la pintura': 'Top painting headline',
  'Marca de agua de la pintura': 'Painting watermark',
  'Colores del fondo y caballete': 'Background & easel colors',
  'Fondo 3D': '3D backdrop',
  'Color fondo 3D': '3D backdrop color',
  'Color personalizado del fondo 3D': 'Custom 3D backdrop color',
  'Caballete': 'Easel',
  'Color de caballete': 'Easel color',
  'Color personalizado del caballete': 'Custom easel color',

  // Sidebar Section 3: Brushstrokes, medium & audio
  'Pinceladas y técnica': 'Brushstrokes & medium',
  'Capa 0 → 100%': 'Layer 0 → 100%',
  'Técnica': 'Medium',
  'Óleo Impasto': 'Oil Impasto',
  'Acuarela Aguada': 'Watercolor Wash',
  'Acrílico Vivo': 'Bold Acrylic',
  'Carboncillo / Sepia': 'Charcoal / Sepia',
  'Progresión': 'Progression',
  'Por capas (clásico)': 'Layered (classic)',
  'Desde el centro (realista)': 'From center (realistic)',
  'Barrido gradual (arriba → abajo)': 'Gradual sweep (top → bottom)',
  'Por tonos (sombras → luces)': 'By tone (shadows → highlights)',
  'Detalle': 'Detail',
  'Rápido (fidelidad base)': 'Fast (base fidelity)',
  'Medio (recomendado)': 'Medium (recommended)',
  'Alto (alta fidelidad)': 'High (high fidelity)',
  'Ultra (máximo detalle)': 'Ultra (maximum detail)',
  'Velocidad del pincel': 'Brush speed',
  'Duración objetivo': 'Target duration',
  'Duración objetivo del video': 'Target video duration',
  'Máx. 180 s': 'Max 180 s',
  'Volver a duración automática según velocidad': 'Reset to speed-driven automatic duration',
  'Paleta de madera': 'Wooden mixing palette',
  'Mezclando colores': 'Mixing colors',
  'Cargando pigmento': 'Loading pigment',
  'Etapas, foto HD y audio ASMR': 'Stages, HD photo & ASMR audio',
  'Fluido': 'Smooth',
  'Pausa entre etapas': 'Stage pause',
  'Fluido (0s)': 'Smooth (0s)',
  'Superponer foto HD al final': 'Crossfade HD photo at end',
  'Sonido de pincel': 'Brush sound',
  'Escuchar acorde final': 'Preview final chime',
  'Cerdas en Tela': 'Canvas Bristles',
  'Acuarela Suave': 'Soft Watercolor',
  'Óleo Espátula': 'Impasto Palette Knife',
  'Carboncillo Seco': 'Dry Charcoal',

  // TransportBar
  'Reiniciar desde lienzo en blanco': 'Restart from blank canvas',
  'Ir al cuadro terminado': 'Jump to finished painting',
  'Activar/silenciar audio ASMR': 'Toggle ASMR audio',
  'Progreso de pintura': 'Painting progress',

  // Painting stage names (painterEngine.ts & timelinePlanner.ts)
  'Lienzo en blanco': 'Blank canvas',
  'Obra terminada': 'Finished painting',
  'Obra progresiva': 'Progressive painting',
  'Desde el centro': 'From center',
  'Barrido gradual': 'Gradual sweep',
  'Por tonos': 'By tone',
  'Boceto / Aguada': 'Sketch / Underwash',
  'Bloqueo de Masas': 'Mass Blocking',
  'Volumen y Capas': 'Volume & Layers',
  'Detalles Finos': 'Fine Details',
  'Acabado Fiel': 'Final Polish',

  // Engine notices, errors & progress (studioEngine.ts, videoExport.ts)
  'Espera a que termine la exportación actual.': 'Wait for the current export to finish.',
  'Espera a que termine la operación actual antes de cambiar de imagen.':
    'Wait for the current operation to finish before changing the image.',
  'No se pudo cargar la imagen.': 'Could not load image.',
  'Pega un enlace de imagen válido antes de cargar.':
    'Paste a valid image URL before loading.',
  'Cargando imagen desde enlace…': 'Loading image from URL…',
  'No se pudo exportar PNG porque el visor 3D perdió el contexto gráfico.':
    'Could not export PNG because the 3D viewer lost its WebGL context.',
  'Preparando caballete 3D en 1080p...': 'Preparing 3D easel at 1080p...',
  // Shared encoder & drop helper notices surfaced in PaintStroke UI
  'Error en el Worker de codificación GIF.': 'Error in the GIF encoder Worker.',
  'No se pudo completar la carga de imagen.': 'Could not finish loading the image.',
  'Acceso al portapapeles restringido. Presiona Cmd/Ctrl + V directo sobre la ventana.':
    'Clipboard access restricted. Press Cmd/Ctrl+V directly on the window.',
  'El enlace del portapapeles no es una imagen segura o válida.':
    'The clipboard link is not a safe or valid image URL.',
  'No se encontró ninguna imagen ni enlace válido en el portapapeles.':
    'No valid image or link found in the clipboard.',
  'El navegador bloqueó el botón Pegar o no se pudo cargar el elemento. Prueba Cmd/Ctrl + V directo.':
    'The browser blocked the Paste button or could not load the item. Try pressing Cmd/Ctrl+V directly.',
  'No se pudo leer la imagen del portapapeles.': 'Could not read the clipboard image.',
  'El enlace pegado no es válido o fue bloqueado por seguridad.':
    'The pasted link is invalid or was blocked for security reasons.',
  'El enlace bloquea CORS; descarga la foto o pégala con Cmd/Ctrl+V.':
    'That link blocks CORS; download the image or paste it with Cmd/Ctrl+V.',
};

export function trPaintStroke(text: string, locale: ResolvedLocale): string {
  if (locale !== 'en' || !text) return text;
  const direct = PAINTSTROKE_EN_MAP[text];
  if (direct !== undefined) return direct;
  return text;
}

/**
 * Translates dynamic PaintStroke telemetry, preset labels, summary metadata,
 * export progress, and toast notices produced at runtime.
 */
export function trPaintStrokeDyn(text: string, locale: ResolvedLocale): string {
  if (locale !== 'en' || !text) return text;
  const exact = PAINTSTROKE_EN_MAP[text];
  if (exact !== undefined) return exact;

  // Source summary & telemetry
  let m = text.match(/^(.+) · Lienzo ([\d.]+×[\d.]+)$/);
  if (m) return `${trPaintStroke(m[1], 'en')} · Canvas ${m[2]}`;
  m = text.match(/^(.+) · Vista previa 100%$/);
  if (m) return `${trPaintStroke(m[1], 'en')} · 100% preview`;
  m = text.match(/^(\d+) trazos$/);
  if (m) return `${m[1]} strokes`;
  m = text.match(/^Auto \(~(\d+) s\)$/);
  if (m) return `Auto (~${m[1]} s)`;
  m = text.match(/^Deshacer \((\d+)\)$/);
  if (m) return `Undo (${m[1]})`;
  m = text.match(/^ejemplo "(.+)"$/);
  if (m) return `sample "${trPaintStroke(m[1], 'en')}"`;
  m = text.match(/^(.+) \(Preset\)$/);
  if (m) return `${trPaintStroke(m[1], 'en')} (Preset)`;
  m = text.match(/^Exportar ([A-Z0-9]+)$/);
  if (m) return `Export ${m[1]}`;

  // Export progress & completion notices
  m = text.match(/^GIF animado exportado \((.+)\)\.$/);
  if (m) return `Animated GIF exported (${m[1]}).`;
  m = text.match(/^Video \.([A-Z0-9]+) guardado en Descargas\.$/);
  if (m) return `${m[1]} video saved to Downloads.`;
  m = text.match(/^Error al exportar video: (.+)$/);
  if (m) return `Error exporting video: ${trPaintStrokeDyn(m[1], 'en')}`;
  m = text.match(/^Capturando cuadro (\d+\/\d+)…$/);
  if (m) return `Capturing frame ${m[1]}…`;
  m = text.match(/^Comprimiendo GIF (\d+)%…$/);
  if (m) return `Compressing GIF ${m[1]}%…`;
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
