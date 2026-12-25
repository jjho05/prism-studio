import type { ResolvedLocale } from '../../shared/i18n';

/**
 * Pure zero-dependency ES -> EN lookup dictionary for Fourier Studio.
 * Dynamic templates (telemetry stats, progress readouts, notices, counts, and error wrappers)
 * are handled by `trFourierDyn`.
 */
export const FOURIER_EN_MAP: Readonly<Record<string, string>> = {
  // Brand & shell chrome
  'FFT & Epiciclos': 'FFT & Epicycles',
  'Sin imagen': 'No image',
  'Calculando…': 'Computing…',
  'Cambios pendientes': 'Changes pending',
  'Simulación lista': 'Simulation ready',
  'Listo para generar': 'Ready to generate',
  'Calculando epiciclos…': 'Computing epicycles…',
  'Actualizar simulación': 'Update simulation',
  'Simulación al día · Recalcular': 'Up to date · Recalculate',
  'Generar simulación': 'Generate simulation',

  // Workspace drop overlay, toast & guard labels
  'Suelta tu imagen en Fourier Studio': 'Drop your image into Fourier Studio',
  'PNG, JPG, WebP, SVG o imagen arrastrada del navegador':
    'PNG, JPG, WebP, SVG, or an image dragged from the browser',
  'Cerrar notificación': 'Dismiss notification',
  'la nueva imagen': 'the new image',
  'el enlace nuevo': 'the new link',
  'el enlace ingresado': 'the entered link',
  'imagen del portapapeles': 'clipboard image',
  'enlace del portapapeles': 'clipboard link',
  'simulación': 'simulation',

  // Presets (presets.ts)
  'Curva π': 'π Curve',
  'Gato': 'Cat',
  'Estrella': 'Star',
  'Corazón': 'Heart',

  // CanvasStage topbar, overlays, HUD & tooltips
  'Vistas de imagen': 'Image views',
  'Original': 'Original',
  'Vista previa': 'Preview',
  'Simulación': 'Simulation',
  'Primero pulsa Generar simulación': 'Click Generate simulation first',
  'Formato de video y lienzo': 'Video and canvas aspect ratio',
  'Vertical (1080×1920)': 'Vertical (1080×1920)',
  'Cuadrado (1080×1080)': 'Square (1080×1080)',
  'Horizontal (1920×1080)': 'Landscape (1920×1080)',
  'Comparar lado a lado la imagen original contra la vista previa recortada':
    'Compare original image side by side with cropped preview',
  'Comparando': 'Comparing',
  'Comparar': 'Compare',
  'Modos especiales de Fourier': 'Special Fourier modes',
  'Salir de Simulación π y volver a imagen manual':
    'Exit π Simulation and return to manual image',
  'Simular curva paramétrica π': 'Simulate parametric π curve',
  'Simulación π': 'π Simulation',
  'Salir de Ondas y volver a imagen manual': 'Exit Waves and return to manual image',
  'Ver gráficas de ondas de señal con Fourier': 'View Fourier signal wave plots',
  'Ondas de señal': 'Signal waves',
  'Volver al modo de ingresar imágenes manualmente': 'Return to manual image input mode',
  '← Volver a imagen': '← Back to image',
  '← Subir imagen': '← Upload image',
  'Ondas 1D · Fasores en vivo': '1D Waves · Live phasors',
  'Imagen original': 'Original image',
  'Esperando imagen': 'Waiting for image',
  'Espacio de trabajo Fourier': 'Fourier workspace',
  'Arrastra una imagen aquí, pégala con Cmd/Ctrl+V, selecciónala o prueba la curva π al instante.':
    'Drag an image here, paste with Cmd/Ctrl+V, browse for one, or try the π curve right away.',
  'Seleccionar imagen…': 'Choose image…',
  'Probar Simulación π': 'Try π Simulation',
  'Clic para quitar fondo · Arrastra para mover': 'Click to remove background · Drag to pan',
  'Deshacer': 'Undo',
  'Limpiar': 'Clear',
  'Vista individual': 'Single view',
  'Comparar lado a lado': 'Compare side by side',
  'Minimizar miniatura': 'Collapse thumbnail',
  'Mostrar imagen original': 'Show original image',
  'Abrir vista previa y ajuste de fondo': 'Open preview and background removal',
  'Controles de zoom del área de trabajo': 'Workspace zoom controls',
  'Centrar en pantalla': 'Reset view',
  'Centrar': 'Reset view',
  'Alejar': 'Zoom out',
  'Restablecer vista (100%)': 'Reset view (100%)',
  'Acercar': 'Zoom in',

  // Sidebar: Waves 1D mode
  'Señal periódica': 'Periodic signal',
  'Serie 1D': '1D Series',
  'Forma de onda': 'Waveform',
  'Onda cuadrada': 'Square wave',
  'Diente de sierra': 'Sawtooth',
  'Onda triangular': 'Triangle wave',
  'Tren de pulsos': 'Pulse train',
  'Senoidal rectificada': 'Rectified sine',
  'Señal de tu imagen 2D': 'Your 2D image signal',
  'Disposición visual': 'Visual layout',
  'Disposición de gráficas': 'Chart layout',
  'Cuadrícula 2×2': '2×2 Grid',
  'Onda por onda': 'Wave by wave',
  'Iteración y ondas': 'Iteration & waves',
  'Armónicos máximos (N)': 'Max harmonics (N)',
  'Velocidad de oscilación': 'Oscillation speed',
  'Grosor de trazo': 'Stroke width',
  'Opacidad de fasores': 'Phasor opacity',
  'Iterar automáticamente (1 → N)': 'Auto-iterate (1 → N)',
  'Animar ondas individuales': 'Animate individual waves',
  'Mostrar ecuación de la onda': 'Show wave equation',

  // Sidebar: Source & mask cutout
  'Recorte': 'Cutout',
  'Automático (Bordes)': 'Auto (Edges)',
  'Quitar fondo exterior': 'Remove outer background',
  'Quitar fondo y huecos': 'Remove background & holes',
  'Sin recorte (Original)': 'No cutout (Original)',
  'Sensibilidad de recorte': 'Cutout sensitivity',
  'Tolerancia de fondo': 'Background tolerance',

  // Sidebar: Render modes & swatches
  'Trazos': 'Lines',
  'Relleno': 'Fill',
  'Foto HD': 'HD Photo',
  'Silueta': 'Silhouette',
  'Auto': 'Auto',
  'Sin contorno': 'No outline',
  'Imagen': 'Image',
  'Color del fondo': 'Background color',
  'Elegir cualquier color de fondo personalizado': 'Pick any custom background color',
  'Color de fondo personalizado': 'Custom background color',
  'Automático (según tema)': 'Auto (match theme)',
  'Negro puro (#000000)': 'Pure black (#000000)',
  'Obsidiana (#0b0e14)': 'Obsidian (#0b0e14)',
  'Azul medianoche (#0f172a)': 'Midnight blue (#0f172a)',
  'Índigo profundo (#1e1b4b)': 'Deep indigo (#1e1b4b)',
  'Esmeralda oscuro (#064e3b)': 'Dark emerald (#064e3b)',
  'Gris pizarra (#e2e8f0)': 'Slate gray (#e2e8f0)',
  'Blanco puro (#ffffff)': 'Pure white (#ffffff)',
  'Sin contorno (solo relleno)': 'No outline (fill only)',
  'Automático (contraste)': 'Auto (contrast)',
  'Blanco (#f8fafc)': 'White (#f8fafc)',
  'Negro (#0b0e14)': 'Black (#0b0e14)',
  'Azul (#4db2ff)': 'Blue (#4db2ff)',
  'Cian (#22d3ee)': 'Cyan (#22d3ee)',
  'Coral (#fb7185)': 'Coral (#fb7185)',
  'Amarillo (#facc15)': 'Yellow (#facc15)',
  'Color de la imagen': 'Image color',

  // Sidebar: Style & stroke section
  'Estilo y trazo': 'Style & stroke',
  '1 trazo continuo': '1 continuous path',
  'Modo de dibujo': 'Drawing mode',
  'Tipo de trazado y brazos': 'Tracing mode and arms',
  '1 trazo (1 brazo)': '1 path (1 arm)',
  'Multibrazos': 'Multi-arm',
  'Cantidad de brazos': 'Number of arms',
  'Color del contorno': 'Outline color',
  'Sin contorno solo aplica en modos con relleno (Relleno / Foto HD)':
    'No outline only applies to fill modes (Fill / HD Photo)',
  'Elegir cualquier color personalizado': 'Pick any custom color',
  'Color de trazo personalizado': 'Custom stroke color',
  'Grosor de línea': 'Line width',
  'Topología y secuencia': 'Topology & sequence',
  'Progresiva': 'Progressive',
  'Directa': 'Direct',
  'Iteración': 'Iteration',
  'Progresiva (2–5 etapas)': 'Progressive (2–5 stages)',
  'Directa (100%)': 'Direct (100%)',
  'Saltos TSP': 'TSP jumps',
  'Ocultos (Calca limpia)': 'Hidden (Clean trace)',
  'Sutiles': 'Subtle',
  'Línea continua': 'Solid line',
  'Opacidad de relleno': 'Fill opacity',

  // Sidebar: Fourier series section
  'Series de Fourier': 'Fourier series',
  'FFT 2D': '2D FFT',
  'Detalle de contornos': 'Contour detail',
  'Armónicos activos': 'Active harmonics',
  'Calibración, vista y timbre': 'Calibration, view & timbre',
  'Suavizado previo': 'Pre-smoothing',
  'Opacidad de epiciclos': 'Epicycle opacity',
  'Velocidad de trazo': 'Drawing speed',
  'Mostrar ecuación Σ(t)': 'Show Σ(t) equation',
  'Guía translúcida de imagen': 'Translucent image guide',
  'Título y marca en video': 'Video headline & watermark',
  'General': 'General',
  'Fourier': 'Fourier',
  '¿Qué es?': 'What is it?',
  'Título opcional arriba...': 'Optional top headline...',
  'Título superior del video': 'Top video headline',
  'Marca de agua opcional (@cuenta)': 'Optional watermark (@handle)',
  'Marca de agua opcional': 'Optional watermark',
  'Pausa final (reveal)': 'Final hold (reveal)',
  'Pausa final de revelación': 'Final reveal hold',
  'Timbre de audio': 'Audio timbre',
  'Probar': 'Test',
  'Cristal armónico': 'Harmonic crystal',
  'Armónico suave': 'Soft harmonic',
  'Pulso digital': 'Digital pulse',
  'Volumen': 'Volume',
  'Volumen de audio': 'Audio volume',

  // TransportBar
  'Controles de reproducción y exportación': 'Playback and export controls',
  'Pausar': 'Pause',
  'Reproducir': 'Play',
  'Reiniciar animación': 'Restart animation',
  'Ir al final (100%)': 'Jump to end (100%)',
  'Ir al final': 'Jump to end',
  'Desactivar bucle': 'Disable loop',
  'Activar bucle': 'Enable loop',
  'Reproducción en bucle activada (se repite al terminar)':
    'Loop playback enabled (repeats when finished)',
  'Reproducción en bucle desactivada (se detiene al final)':
    'Loop playback disabled (stops at end)',
  'Bucle': 'Loop',
  'Silenciar audio': 'Mute audio',
  'Activar audio': 'Unmute audio',
  'Sonido activado': 'Sound on',
  'Sonido silenciado': 'Sound muted',
  'Audio': 'Audio',
  'Mudo': 'Muted',
  'Progreso de animación': 'Animation progress',
  'Exportar imagen PNG actual': 'Export current PNG image',
  'Exportar animación en GIF89a': 'Export animated GIF89a',
  'Formato de video': 'Video format',
  'Clic para cancelar la exportación actual': 'Click to cancel the current export',
  'Exportar': 'Export',
  'Salir de pantalla completa (Esc)': 'Exit fullscreen (Esc)',
  'Salir de pantalla completa': 'Exit fullscreen',
  'Pantalla completa': 'Fullscreen',
  'Salir': 'Exit',

  // Engine status, loading, preview & record button labels
  'Vista previa interactiva en el lienzo principal al cargar imagen.':
    'Interactive preview appears on the main canvas when an image is loaded.',
  'Vectorizando y calculando FFT 2D...': 'Vectorizing and computing 2D FFT...',
  'Optimizando ruta TSP y FFT 2D en núcleo C...':
    'Optimizing TSP route and 2D FFT in C core...',
  'Vectorizando y calculando FFT 2D en navegador...':
    'Vectorizing and computing 2D FFT in browser...',
  'Generar MP4': 'Generate MP4',
  'Generar MOV': 'Generate MOV',
  'Generar WEBM': 'Generate WEBM',
  'Detener': 'Stop',
  'Preparando GIF…': 'Preparing GIF…',

  // Engine notices & export pipeline messages
  'Espera a que termine la operación actual.': 'Wait for the current operation to finish.',
  'Espera a que termine la operación actual antes de cambiar de imagen.':
    'Wait for the current operation to finish before changing the image.',
  'Pega un enlace de imagen válido antes de cargar.':
    'Paste a valid image link before loading.',
  'Ajustes restablecidos a los valores base.': 'Settings reset to default values.',
  'Cargando imagen desde enlace…': 'Loading image from link…',
  'No se pudo cargar el archivo.': 'Could not load file.',
  'No se pudo pegar la imagen.': 'Could not paste image.',
  'No se pudo cargar la URL.': 'Could not load URL.',
  'No se detectaron contornos visibles con los ajustes actuales; ajusta el recorte o la tolerancia.':
    'No visible contours detected with the current settings; adjust cutout mode or tolerance.',
  'Error generando simulación.': 'Error generating simulation.',
  'Carga una imagen antes de exportar PNG.': 'Load an image before exporting PNG.',
  'No se pudo generar la imagen PNG.': 'Could not generate PNG image.',
  'Imagen PNG guardada en Descargas.': 'PNG image saved to Downloads.',
  'La exportación de video está disponible en la pestaña Simulación; en Ondas usa PNG.':
    'Video export is available in the Simulation tab; use PNG in Waves mode.',
  'Carga una imagen y pulsa Generar Simulación antes de exportar el video.':
    'Load an image and click Generate simulation before exporting video.',
  'Formato no soportado': 'Unsupported format',
  'Exportación cancelada.': 'Export canceled.',
  'La exportación GIF está disponible en Simulación; en Ondas usa PNG.':
    'GIF export is available in Simulation mode; use PNG in Waves mode.',
  'Carga una imagen y pulsa Generar Simulación antes de exportar GIF.':
    'Load an image and click Generate simulation before exporting GIF.',
  'Contexto 2D no disponible para GIF.': '2D context unavailable for GIF.',
  'Error exportando GIF.': 'Error exporting GIF.',
  'Navegador sin soporte WebCodecs ni MediaRecorder.':
    'Browser supports neither WebCodecs nor MediaRecorder.',
  'Error en la grabación MediaRecorder del navegador.': 'Browser MediaRecorder error.',
  'No se pudo iniciar MediaRecorder.': 'Could not start MediaRecorder.',
  'Contexto offscreen 2D no disponible.': 'Offscreen 2D context unavailable.',
  'No se pudo crear el lienzo para el ejemplo.': 'Could not create canvas for the sample.',

  // imageLoader.ts errors
  'No se pudo inicializar contexto 2D temporal.': 'Could not initialize temporary 2D context.',
  'No se pudo decodificar la imagen desde el origen dado.':
    'Could not decode image from the given source.',
  'Ingresa una URL válida de imagen.': 'Enter a valid image URL.',
  'El enlace debe iniciar con http://, https:// o ser data:image/.':
    'The link must start with http://, https://, or be data:image/.',
  'El servidor devolvió un formato de imagen inválido.':
    'The server returned an invalid image format.',
  'El servidor de ese enlace bloquea acceso CORS desde el navegador. Descarga la imagen o cópiala y pégala con Cmd/Ctrl + V.':
    'That link’s server blocks CORS access in the browser. Download the image or copy and paste it with Cmd/Ctrl+V.',
  'No se pudo crear el lienzo para la curva de prueba Pi.':
    'Could not create canvas for the Pi test curve.',

  // Shared videoExportCore / gifEncoder / dropHelper / useGlobalImageDrop messages
  'Codificando pista de audio...': 'Encoding audio track...',
  'Preparando grabación...': 'Preparing recording...',
  'Cuantizando paleta y comprimiendo GIF…': 'Quantizing palette and compressing GIF…',
  'GIF listo.': 'GIF ready.',
  'No se recibió descripción AVC del codificador.':
    'Did not receive AVC description from encoder.',
  'Este navegador no soporta exportación de video MP4/WebM.':
    'This browser does not support MP4/WebM video export.',
  'Este navegador no soporta captureStream para exportar video.':
    'This browser does not support captureStream for video export.',
  'Datos inválidos para generar GIF.': 'Invalid data for GIF encoding.',
  'Dimensiones de frame RGBA inválidas para GIF.': 'Invalid RGBA frame dimensions for GIF.',
  'Error codificando GIF.': 'Error encoding GIF.',
  'Error enviando cuadros al Worker GIF.': 'Error sending frames to GIF Worker.',
  'Error en el Worker de codificación GIF.': 'Error in the GIF encoder Worker.',
  'No se pudo inicializar el canvas para GIF.': 'Could not initialize canvas for GIF.',
  'FPS inválido para exportar video.': 'Invalid FPS for video export.',
  'No se pudo completar la carga de imagen.': 'Could not finish loading the image.',
  'No se pudo leer la imagen del portapapeles.': 'Could not read image from clipboard.',
  'El enlace pegado no es válido o fue bloqueado por seguridad.':
    'The pasted link is invalid or blocked for security.',
  'El enlace bloquea CORS; descarga la foto o pégala con Cmd/Ctrl+V.':
    'Link blocked by CORS; download the image or paste it with Cmd/Ctrl+V.',
  'No se pudo leer esa imagen.': 'Could not read that image.',
  'Formato no compatible. Suelta una imagen PNG, JPG, WebP o SVG.':
    'Unsupported format. Drop a PNG, JPG, WebP, or SVG image.',
  'Acceso al portapapeles restringido. Presiona Cmd/Ctrl + V directo sobre la ventana.':
    'Clipboard access restricted. Press Cmd/Ctrl+V directly on the window.',
  'El enlace del portapapeles no es una imagen segura o válida.':
    'The clipboard link is not a safe or valid image.',
  'No se encontró ninguna imagen ni enlace válido en el portapapeles.':
    'No valid image or link found in clipboard.',
  'El navegador bloqueó el botón Pegar o no se pudo cargar el elemento. Prueba Cmd/Ctrl + V directo.':
    'Browser blocked the Paste button or could not load the item. Try Cmd/Ctrl+V directly.',
};

const SOURCE_LABEL_EN: Readonly<Record<string, string>> = {
  imagen: 'image',
  portapapeles: 'clipboard',
  'data-url': 'data-url',
  'imagen remota': 'remote image',
};

function translateVecSummary(vecTxt: string): string {
  const mShapes = vecTxt.match(/^(\d+)\s+formas\s+\+\s+(\d+)\s+detalles$/);
  if (mShapes) return `${mShapes[1]} shapes + ${mShapes[2]} details`;
  const mPaths = vecTxt.match(/^(\d+)\s+trazos$/);
  if (mPaths) return `${mPaths[1]} paths`;
  return vecTxt;
}

function translateArmMode(modeTxt: string): string {
  if (modeTxt === '1 trazo TSP') return '1 TSP path';
  const mAuto = modeTxt.match(/^(\d+)\s+brazos?\s+\(auto\/(\d+)\)$/);
  if (mAuto) {
    const n = mAuto[1];
    return `${n} arm${n === '1' ? '' : 's'} (auto/${mAuto[2]})`;
  }
  const mArms = modeTxt.match(/^(\d+)\s+brazos?$/);
  if (mArms) {
    const n = mArms[1];
    return `${n} arm${n === '1' ? '' : 's'}`;
  }
  return modeTxt;
}

export function trFourier(text: string, locale: ResolvedLocale): string {
  if (locale !== 'en' || !text) return text;
  const direct = FOURIER_EN_MAP[text];
  return direct !== undefined ? direct : text;
}

/**
 * Translates dynamic Fourier Studio strings: telemetry lines, preview summaries,
 * export progress banners, counts, preset replace labels, and wrapped errors.
 */
export function trFourierDyn(text: string, locale: ResolvedLocale): string {
  if (locale !== 'en' || !text) return text;
  const exact = FOURIER_EN_MAP[text];
  if (exact !== undefined) return exact;

  // Strip optional trailing " (XX%)" suffix used on export progress strings and re-attach after translation
  const pctMatch = text.match(/^(.*?)\s+\((\d+%)\)$/);
  if (pctMatch) {
    const inner = pctMatch[1];
    const translatedInner = trFourierDyn(inner, 'en');
    if (translatedInner !== inner) return `${translatedInner} (${pctMatch[2]})`;
  }

  // Wrapped error prefixes
  let m = text.match(/^Error al generar video:\s*(.+)$/);
  if (m) return `Error generating video: ${trFourierDyn(m[1], 'en')}`;
  m = text.match(/^Error HTTP\s+(\d+)$/);
  if (m) return `HTTP Error ${m[1]}`;

  // Counts & UI labels
  m = text.match(/^ejemplo "(.+)"$/);
  if (m) return `sample "${trFourier(m[1], 'en')}"`;
  m = text.match(/^Deshacer \((\d+)\)$/);
  if (m) return `Undo (${m[1]})`;
  m = text.match(/^Restaurar (\d+) muestra\(s\) manuales$/);
  if (m) return `Restore ${m[1]} manual sample${m[1] === '1' ? '' : 's'}`;
  m = text.match(/^([\d.]+)% energía$/);
  if (m) return `${m[1]}% energy`;
  m = text.match(/^Exportar ([A-Z0-9]+)$/);
  if (m) return `Export ${m[1]}`;

  // Engine telemetry & preview summary lines
  m = text.match(/^(\d+×\d+)\s+·\s+Calculando vista previa\.\.\.$/);
  if (m) return `${m[1]} · Computing preview...`;
  m = text.match(/^(\d+×\d+)\s+·\s+Analizando contornos\.\.\.$/);
  if (m) return `${m[1]} · Analyzing contours...`;
  m = text.match(/^(\d+×\d+)\s+·\s+(.+)\s+previsualizados$/);
  if (m) return `${m[1]} · ${translateVecSummary(m[2])} previewed`;
  m = text.match(/^(\d+×\d+)\s+·\s+([^·]+?)(?:\s+·\s+(\d+) clic\(s\) fondo)?$/);
  if (m) {
    const seedPart = m[3] ? ` · ${m[3]} bg pick(s)` : '';
    return `${m[1]} · ${translateVecSummary(m[2].trim())}${seedPart}`;
  }
  m = text.match(
    /^(.+?)\s+·\s+(1 trazo TSP|\d+\s+brazos?(?:\s+\(auto\/\d+\))?)(?:\s+·\s+(\d+)\s+etapas)?\s+·\s+([\d,.\s]+)\s+epiciclos\s+\(([\d.]+)%\)\s+·\s+(.+)$/,
  );
  if (m) {
    const vecPart = translateVecSummary(m[1]);
    const modePart = translateArmMode(m[2]);
    const stagePart = m[3] ? ` · ${m[3]} stages` : '';
    return `${vecPart} · ${modePart}${stagePart} · ${m[4]} epicycles (${m[5]}%) · ${m[6]}`;
  }

  // Export progress & completion notices
  m = text.match(/^Preparando ([A-Z0-9]+)\.\.\.$/);
  if (m) return `Preparing ${m[1]}...`;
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
  m = text.match(/^Capturando cuadro (\d+\/\d+)…$/);
  if (m) return `Capturing frame ${m[1]}…`;
  m = text.match(/^Comprimiendo GIF (\d+%)…$/);
  if (m) return `Compressing GIF ${m[1]}…`;
  m = text.match(/^Imagen cargada \((\d+×\d+)\)\.$/);
  if (m) return `Image loaded (${m[1]}).`;
  m = text.match(/^Video \.([A-Z0-9]+) generado \((\d+×\d+) @ (\d+)fps\) en ([\d.]+)s\.$/);
  if (m) return `.${m[1]} video exported (${m[2]} @ ${m[3]}fps) in ${m[4]}s.`;
  m = text.match(/^GIF animado exportado \((.+)\)\.$/);
  if (m) return `Animated GIF exported (${m[1]}).`;

  // imageLoader dynamic messages
  m = text.match(/^La (.+) no tiene dimensiones válidas\.$/);
  if (m) return `The ${SOURCE_LABEL_EN[m[1]] ?? m[1]} does not have valid dimensions.`;
  m = text.match(/^El servidor de (.+) no permite lectura de píxeles \(CORS\)\.$/);
  if (m) return `The server for ${SOURCE_LABEL_EN[m[1]] ?? m[1]} blocks pixel reading (CORS).`;

  return text;
}
