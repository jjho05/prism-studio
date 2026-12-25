import type { ResolvedLocale } from '../../shared/i18n';

/**
 * Pure zero-dependency ES -> EN lookup dictionary for the PaintStroke 3D study
 * (workspace shell, inspector controls, stage HUD, transport bar, presets, and
 * engine/export notices). Dynamic templates are handled by `trPaintStrokeDyn`.
 *
 * Canvas/video overlays (`topText`, `watermark`, `scene3d.ts` headlines) stay
 * unified universal English and are intentionally not translated here.
 */
export const PAINTSTROKE_EN_MAP: Readonly<Record<string, string>> = {
  // Brand / Shell / Subject noun
  'Óleo & Pincel 3D': 'Oil & 3D Brush',
  'pintura 3D': '3D painting',
  'Suelta tu imagen en PaintStroke 3D': 'Drop your image into PaintStroke 3D',
  'PNG, JPG, WebP, SVG o imagen arrastrada del navegador':
    'PNG, JPG, WebP, SVG, or an image dragged from the browser',
  'Cerrar notificación': 'Dismiss notification',

  // Action labels (ConfirmReplaceModal)
  'la nueva imagen': 'the new image',
  'el enlace nuevo': 'the new link',
  'imagen del portapapeles': 'clipboard image',
  'enlace del portapapeles': 'clipboard link',
  'el enlace ingresado': 'the entered link',

  // Presets (engine/presets.ts)
  'Tigre Blanco': 'White Tiger',
  'Zorro Óleo': 'Oil Fox',
  'Girasoles': 'Sunflowers',
  'Gato Gris': 'Gray Cat',

  // CanvasStage topbar & tabs
  'Vistas del flujo': 'Workflow views',
  'Original': 'Original',
  'Vista previa': 'Preview',
  'Pintura 3D': '3D Painting',
  'Primero pulsa Generar pintura 3D': 'Click Generate 3D Painting first',
  'Formato del lienzo': 'Canvas aspect ratio',
  'Vertical (1080×1920)': 'Vertical (1080×1920)',
  'Cuadrado (1080×1080)': 'Square (1080×1080)',
  'Horizontal (1920×1080)': 'Landscape (1920×1080)',
  'Alternar comparativa lado a lado con la imagen original':
    'Toggle side-by-side comparison with the original image',
  'Comparando': 'Comparing',
  'Comparar': 'Compare',
  'Esperando imagen': 'Waiting for image',
  'Imagen original': 'Original image',
  'Listo': 'Ready',
  'Trazos': 'Strokes',

  // CanvasStage preview tools HUD
  'Clic en el fondo para borrar colores': 'Click the background to erase colors',
  'Borrar color': 'Erase color',
  'Arrastra la imagen para acomodarla dentro del lienzo':
    'Drag the image to position it on the canvas',
  'Mover imagen': 'Move image',
  'Limpiar': 'Clear',
  'Actualizar pintura': 'Update painting',
  'Pintar 3D': 'Paint 3D',

  // CanvasStage empty state
  'Espacio de trabajo PaintStroke 3D': 'PaintStroke 3D workspace',
  'Arrastra una imagen aquí, pégala con Cmd/Ctrl+V, selecciónala o prueba un ejemplo al instante.':
    'Drag an image here, paste with Cmd/Ctrl+V, browse for a file, or try a sample instantly.',
  'Seleccionar imagen…': 'Choose image…',
  'Probar ejemplo': 'Try sample',

  // CanvasStage origin PiP
  'Minimizar miniatura': 'Collapse thumbnail',
  'Mostrar imagen original': 'Show original image',
  'Clic para editar encuadre o fondo en Vista previa':
    'Click to edit framing or background in Preview',
  'Editar encuadre o fondo en Vista previa':
    'Edit framing or background in Preview',
  'Referencia': 'Reference',

  // CanvasStage zoom HUD
  'Controles de zoom del área de trabajo': 'Workspace zoom controls',
  'Centrar en pantalla': 'Reset view',
  'Centrar': 'Reset view',
  'Alejar': 'Zoom out',
  'Restablecer vista (100%)': 'Reset view (100%)',
  'Acercar': 'Zoom in',

  // Sidebar footer & CTAs
  'Sin imagen': 'No image',
  'Cambios pendientes': 'Changes pending',
  'Pintura lista': 'Painting ready',
  'Listo para pintar': 'Ready to paint',
  'Generar pintura 3D': 'Generate 3D painting',
  'Actualizar pintura 3D': 'Update 3D painting',
  'Pintura al día · Repintar': 'Painting up to date · Repaint',

  // Sidebar Section 1: Source, framing & canvas
  'Lienzo 3D': '3D Canvas',
  'Auto (según imagen)': 'Auto (match image)',
  'Cuadrado (1:1)': 'Square (1:1)',
  'Póster (3:4)': 'Poster (3:4)',
  'Retrato (4:5)': 'Portrait (4:5)',
  'Clásico (4:3)': 'Classic (4:3)',
  'Panorámico (16:9)': 'Widescreen (16:9)',
  'Encuadre': 'Fit mode',
  'Ajustar completo': 'Fit whole image',
  'Llenar (recortar)': 'Fill (crop)',
  'Estirar al lienzo': 'Stretch to canvas',
  'Recorte fondo': 'Background cut',
  'Mantener original': 'Keep original',
  'Auto (bordes/alpha)': 'Auto (edges/alpha)',
  'Quitar exterior': 'Remove exterior',
  'Quitar + huecos': 'Remove + holes',
  'Tolerancia de recorte': 'Cut tolerance',
  'Base lienzo': 'Canvas base',
  'Color sólido': 'Solid color',
  'Degradado': 'Gradient',
  'Blur espejo': 'Mirror blur',
  'Color base del lienzo': 'Canvas base color',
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
  'Mover imagen en X': 'Move image X',
  'Mover Y': 'Offset Y',
  'Mover imagen en Y': 'Move image Y',

  // Sidebar Section 2: Easel & text
  'Caballete y textos': 'Easel & text',
  'Taller 3D': '3D Studio',
  'Ambiente': 'Environment',
  'Taller de Arte': 'Art Studio',
  'Atelier Cálido': 'Warm Atelier',
  'Galería Clara': 'Bright Gallery',
  'Estudio Oscuro': 'Dark Studio',
  'Mostrar contador (STROKES / %)': 'Show counter (STROKES / %)',
  'Pintura': 'Painting',
  'Animal': 'Animal',
  'Retrato': 'Portrait',
  '¿Qué es?': 'What is it?',
  'Texto superior de la pintura': 'Top painting headline',
  'Marca de agua de la pintura': 'Painting watermark',
  'Marca de agua (@cuenta)': 'Watermark (@handle)',
  'Colores del fondo y caballete': 'Background & easel colors',
  'Auto': 'Auto',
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
  'Etapas, foto HD y audio ASMR': 'Stages, HD photo & ASMR audio',
  'Fluido': 'Smooth',
  'Pausa entre etapas': 'Stage pause',
  'Fluido (0s)': 'Smooth (0s)',
  'Pausa final (reveal)': 'Final hold (reveal)',
  'Pausa final de revelación': 'Final reveal hold',
  'Superponer foto HD al final': 'Crossfade HD photo at end',
  'Sonido de pincel': 'Brush sound',
  'Escuchar acorde final': 'Preview final chime',
  'Probar': 'Test',
  'Cerdas en Tela': 'Canvas Bristles',
  'Acuarela Suave': 'Soft Watercolor',
  'Óleo Espátula': 'Impasto Palette Knife',
  'Carboncillo Seco': 'Dry Charcoal',
  'Volumen': 'Volume',
  'Volumen de audio': 'Audio volume',

  // TransportBar
  'Controles de reproducción y exportación': 'Playback and export controls',
  'Pausar': 'Pause',
  'Reproducir': 'Play',
  'Reiniciar desde lienzo en blanco': 'Restart from blank canvas',
  'Ir al cuadro terminado': 'Jump to finished painting',
  'Desactivar bucle': 'Disable loop',
  'Activar bucle': 'Enable loop',
  'Repetir en bucle': 'Loop playback',
  'Bucle': 'Loop',
  'Silenciar audio': 'Mute audio',
  'Activar audio': 'Unmute audio',
  'Activar/silenciar audio ASMR': 'Toggle ASMR audio',
  'Audio': 'Audio',
  'Mudo': 'Muted',
  'Progreso de pintura': 'Painting progress',
  'Exportar imagen PNG actual': 'Export current PNG image',
  'Exportar animación en GIF89a': 'Export animated GIF89a',
  'Formato de video': 'Video format',
  'Clic para cancelar la exportación': 'Click to cancel export',
  'Exportar': 'Export',
  'Salir de pantalla completa (Esc)': 'Exit fullscreen (Esc)',
  'Salir de pantalla completa': 'Exit fullscreen',
  'Pantalla completa': 'Fullscreen',
  'Salir': 'Exit',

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
  'Ajustes restablecidos a los valores base.': 'Settings reset to default values.',
  'No hay imagen cargada': 'No image loaded',
  'No se pudo cargar esa imagen.': 'Could not load that image.',
  'No se pudo cargar la imagen.': 'Could not load image.',
  'Pega un enlace de imagen válido antes de cargar.':
    'Paste a valid image URL before loading.',
  'Cargando imagen desde enlace…': 'Loading image from URL…',
  'Imagen URL': 'Image URL',
  'No se pudo cargar la imagen desde esa URL (puede bloquear CORS; prueba copiar y pegar con Cmd/Ctrl+V).':
    'Could not load the image from that URL (it may block CORS; try copying and pasting with Cmd/Ctrl+V).',
  'Carga una imagen antes de exportar PNG.': 'Load an image before exporting PNG.',
  'No se pudo exportar PNG porque el visor 3D perdió el contexto gráfico.':
    'Could not export PNG because the 3D viewer lost its WebGL context.',
  'Imagen PNG guardada en Descargas.': 'PNG image saved to Downloads.',
  'Cancelando exportación…': 'Canceling export…',
  'Preparando GIF…': 'Preparing GIF…',
  'Contexto 2D no disponible para GIF.': '2D context unavailable for GIF.',
  'Error exportando GIF.': 'Error exporting GIF.',
  'Exportación cancelada.': 'Export canceled.',
  'Iniciando exportación...': 'Starting export...',
  'Formato no soportado': 'Unsupported format',
  'Exportación de video cancelada.': 'Video export canceled.',
  'Preparando caballete 3D en 1080p...': 'Preparing 3D easel at 1080p...',
  'Se perdió el contexto WebGL durante la exportación de video.':
    'WebGL context was lost during video export.',

  // Shared encoder & drop helper notices surfaced in PaintStroke UI
  'Datos inválidos para generar GIF.': 'Invalid data for GIF encoding.',
  'Dimensiones de frame RGBA inválidas para GIF.': 'Invalid RGBA frame dimensions for GIF.',
  'Error codificando GIF.': 'Error encoding GIF.',
  'Error enviando cuadros al Worker GIF.': 'Error sending frames to GIF Worker.',
  'Error en el Worker de codificación GIF.': 'Error in the GIF encoder Worker.',
  'No se pudo inicializar el canvas para GIF.': 'Could not initialize canvas for GIF.',
  'Cuantizando paleta y comprimiendo GIF…': 'Quantizing palette and compressing GIF…',
  'GIF listo.': 'GIF ready.',
  'FPS inválido para exportar video.': 'Invalid FPS for video export.',
  'No se pudo generar la imagen PNG.': 'Could not generate PNG image.',
  'No se pudo completar la carga de imagen.': 'Could not finish loading the image.',
  'Codificando pista de audio...': 'Encoding audio track...',
  'Preparando grabación...': 'Preparing recording...',
  'No se recibió descripción AVC del codificador.':
    'Did not receive AVC description from encoder.',
  'Este navegador no soporta exportación de video MP4/WebM.':
    'This browser does not support MP4/WebM video export.',
  'Este navegador no soporta captureStream para exportar video.':
    'This browser does not support captureStream for video export.',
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
  'No se pudo leer esa imagen.': 'Could not read that image.',
  'Formato no compatible. Suelta una imagen PNG, JPG, WebP o SVG.':
    'Unsupported format. Drop a PNG, JPG, WebP, or SVG image.',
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
