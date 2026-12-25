import type { ResolvedLocale } from '../../shared/i18n';

/**
 * Pure zero-dependency ES -> EN lookup dictionary for SoundFunc.
 * Dynamic templates (BPM, durations, `x ∈ [-span, span]`, note/step counts,
 * export progress, parser errors, preset/track labels, and toast notices)
 * are handled by `trSoundFuncDyn`.
 */
export const SOUNDFUNC_EN_MAP: Readonly<Record<string, string>> = {
  // Common UI chrome & inspector
  'Audio & Fórmulas': 'Audio & Formulas',
  'Audio y Fórmulas': 'Audio & Formulas',
  'Sin archivo': 'No file',
  'Sin pista ni fórmula': 'No track or formula',
  'Analizando ondas…': 'Analyzing waveforms…',
  'Cambios pendientes': 'Changes pending',
  'Recalcular ecuaciones': 'Recalculate equations',
  'Reanalizar fragmento': 'Reanalyze clip',
  'Cerrar notificación': 'Dismiss notification',
  'Más opciones de entrada': 'More input options',
  'Más opciones': 'More options',
  'Subir Audio / Video / MIDI…': 'Upload Audio / Video / MIDI…',
  'Detener captura de pestaña': 'Stop tab capture',
  'Capturar audio de pestaña': 'Capture tab audio',
  'Ocultar enlace YouTube': 'Hide YouTube link',
  'Importar desde YouTube…': 'Import from YouTube…',
  'Quitar pista actual': 'Remove current track',
  'Modo de entrada': 'Input mode',
  'Audio / MIDI / YT': 'Audio / MIDI / YT',
  'Fórmula Libre': 'Free Formula',
  'Fórmula Aleatoria': 'Random Formula',
  'Pista activa': 'Active track',
  'Paso': 'Step',
  'pasos': 'steps',

  // Drag overlay & dropzone
  'Suelta tu audio o MIDI en SoundFunc': 'Drop your audio or MIDI into SoundFunc',
  'MP3, WAV, M4A, MP4, WebM o archivo MIDI (.mid)': 'MP3, WAV, M4A, MP4, WebM, or MIDI (.mid) file',
  'Cargar audio o MIDI haciendo clic o arrastrando': 'Load audio or MIDI by clicking or dragging',
  'Arrastra un audio o MIDI aquí': 'Drop an audio or MIDI file here',
  'MP3, WAV, M4A, MP4, .mid o enlace YouTube': 'MP3, WAV, M4A, MP4, .mid, or YouTube link',
  'Subir…': 'Upload…',
  'Capturar audio de otra pestaña del navegador': 'Capture audio from another browser tab',
  'Pestaña': 'Tab',
  'Extraer fragmento de un video de YouTube': 'Extract a clip from a YouTube video',
  'YouTube': 'YouTube',
  'Cambiar archivo de audio o MIDI': 'Change audio or MIDI file',
  'Cambiar': 'Change',
  'Quitar': 'Remove',
  'Abrir ecuaciones en Fórmula Libre': 'Open equations in Free Formula',

  // YouTube drawer
  'Enlace de YouTube': 'YouTube link',
  'Consultar título y duración': 'Fetch title and duration',
  'Info': 'Info',
  'Inicio (s)': 'Start (s)',
  'Tramo (s)': 'Length (s)',
  'Extrayendo audio…': 'Extracting audio…',
  'Extraer y analizar YouTube': 'Extract & analyze YouTube',
  'Clip de YouTube': 'YouTube Clip',
  'Captura de pestaña (YouTube)': 'Tab Capture (YouTube)',

  // Formula mode
  'Ecuaciones matemáticas en modo Fórmula Libre': 'Math equations in Free Formula mode',
  'Aplicar y sonar': 'Apply & play',
  'Generar fórmula matemática aleatoria': 'Generate random math formula',
  'Random': 'Random',
  'Duración barrido de fórmula': 'Formula sweep duration',
  'Sintaxis matemática': 'Math syntax',

  // Title, theme & camera section
  'Título y plano cartesiano': 'Title & Cartesian plane',
  'Clásico': 'Classic',
  '¿Adivinas?': 'Guess?',
  'Drop': 'Drop',
  'Libre': 'Blank',
  'Título superior del gráfico': 'Top chart title',
  'Tema gráfica': 'Graph theme',
  'Papel': 'Paper',
  'Oscuro': 'Dark',
  'Crema': 'Cream',
  'Auto': 'Auto',
  'Fondo de gráfica': 'Graph background',
  'Color de letras': 'Text color',
  'Color de acento': 'Accent color',
  'Cámara': 'Camera',
  'Centrado': 'Centered',
  'Seguimiento': 'Follow',
  'Zoom de gráfica': 'Graph zoom',
  'Zoom del plano cartesiano': 'Cartesian plane zoom',
  'Etiquetas, fórmulas y marca': 'Labels, formulas & watermark',
  'Mostrar BPM / dominio': 'Show BPM / domain',
  'Fórmulas dinámicas en vivo': 'Live dynamic formulas',
  'Marca de agua en eje': 'Watermark on axis',
  'Marca': 'Watermark',

  // Synthesis & extraction section
  'Síntesis y extracción': 'Synthesis & extraction',
  'Timbre': 'Timbre',
  'Dreamy Synth (Viral)': 'Dreamy Synth (Viral)',
  'Electric Piano suave': 'Soft Electric Piano',
  'Celesta / Caja musical': 'Celesta / Music Box',
  'Chip 8-Bit': '8-Bit Chip',
  'Desmos Audio Trace': 'Desmos Audio Trace',
  'Escuchar muestra del timbre': 'Preview timbre sample',
  'Probar': 'Test',
  'Batería math': 'Math drums',
  'Sin beat': 'No beat',
  'Groove': 'Groove',
  'Drop 7/7': 'Drop 7/7',
  'Audio video': 'Source mix',
  'Synth': 'Synth',
  'Comparar': 'Blend',
  'Original': 'Original',
  'Tempo (BPM)': 'Tempo (BPM)',
  'Tempo de reproducción en BPM': 'Playback tempo in BPM',
  'Valor exacto de BPM': 'Exact BPM value',
  'Mitad de BPM': 'Half BPM',
  'Doble de BPM': 'Double BPM',
  'Nivel synth': 'Synth level',
  'Nivel de sintetizador': 'Synth volume level',
  'Nivel original': 'Original level',
  'Volumen de la pista original': 'Original track volume',
  'Análisis rítmico y recorte': 'Rhythm analysis & slicing',
  'Rejilla': 'Grid',
  '1/8 Corcheas': '1/8 Eighths',
  '1/16 Semic.': '1/16 Sixteenths',
  'Inicio del fragmento': 'Clip start',
  'Duración del clip': 'Clip length',
  'Sensibilidad notas': 'Note sensitivity',
  'Sensibilidad de notas': 'Note sensitivity',
  'Cuantizar a escala musical': 'Snap to musical scale',
  'BPM (0=Auto)': 'BPM (0=Auto)',
  'Mitad de tempo': 'Half tempo',
  'Doble de tempo': 'Double tempo',

  // CanvasStage
  'Vertical (1080×1920)': 'Vertical (1080×1920)',
  'Cuadrado (1080×1080)': 'Square (1080×1080)',
  'Horizontal (1920×1080)': 'Landscape (1920×1080)',
  'Vistas de SoundFunc': 'SoundFunc views',
  'Gráfica y Fórmulas': 'Graph & Formulas',
  'Piano Roll': 'Piano Roll',
  'Modo Fórmula Libre usa ecuaciones matemáticas directas':
    'Free Formula mode uses direct math equations',
  'Formato del lienzo': 'Canvas aspect ratio',
  'Esperando audio, fórmula o preset': 'Waiting for audio, formula, or preset',
  'Espacio de trabajo SoundFunc': 'SoundFunc Workspace',
  'Convierte canciones de YouTube, audios MP3/WAV, archivos MIDI o presets en funciones matemáticas que suenan y se iluminan en tiempo real.':
    'Turn YouTube links, MP3/WAV audio, MIDI files, or presets into math functions that play and highlight in real time.',
  'Probar Dreamy Synth': 'Try Dreamy Synth',
  'Probar Drop (Fórmula)': 'Try Drop (Formula)',
  'Subir Audio / MIDI…': 'Upload Audio / MIDI…',
  'Capturar pestaña': 'Capture Tab',
  'Controles de zoom del área de trabajo': 'Workspace zoom controls',
  'Centrar en pantalla': 'Reset view',
  'Centrar': 'Reset',
  'Alejar': 'Zoom out',
  'Restablecer vista (100%)': 'Reset view (100%)',
  'Acercar': 'Zoom in',

  // PianoRollEditor
  'Editor interactivo de notas': 'Interactive note editor',
  'Pausar': 'Pause',
  'Escuchar': 'Listen',
  'Ver Gráfica': 'View Graph',
  'Nota': 'Note',
  'Bajo (y₂ / B):': 'Bass (y₂ / B):',
  'Bajar 1 semitono': 'Lower 1 semitone',
  'Subir 1 semitono': 'Raise 1 semitone',

  // TransportBar
  'Controles de reproducción y exportación': 'Playback and export controls',
  'Reproducir': 'Play',
  'Reiniciar al principio': 'Restart from beginning',
  'Reiniciar': 'Restart',
  'Ver gráfica completa al 100%': 'View full graph at 100%',
  'Ir al final': 'Jump to end',
  'Desactivar bucle': 'Disable loop',
  'Activar bucle': 'Enable loop',
  'Repetir en bucle': 'Loop playback',
  'Bucle': 'Loop',
  'Silenciar audio': 'Mute audio',
  'Activar audio': 'Unmute audio',
  'Activar/silenciar audio': 'Toggle audio mute',
  'Audio': 'Audio',
  'Mudo': 'Muted',
  'Progreso de las funciones': 'Function playback progress',
  'Descargar imagen PNG de este instante': 'Download PNG snapshot of this frame',
  'Exportar animación en GIF89a': 'Export animated GIF89a',
  'Descargar audio loop WAV 48 kHz sin silencio al final':
    'Download seamless 48 kHz WAV audio loop',
  'Formato de video': 'Video format',
  'Clic para cancelar la exportación': 'Click to cancel export',
  'Exportar': 'Export',
  'Salir de pantalla completa (Esc)': 'Exit fullscreen (Esc)',
  'Salir de pantalla completa': 'Exit fullscreen',
  'Pantalla completa': 'Fullscreen',
  'Salir': 'Exit',

  // Presets & scale labels
  'Drop + Batería': 'Drop + Drums',
  'Sub Láser': 'Sub Laser',
  'Escalera Fibonacci': 'Fibonacci Stairs',
  'F#m / A Mayor': 'F#m / A Major',
  'A Menor Armónica': 'A Harmonic Minor',
  'E Menor Natural': 'E Natural Minor',
  'C Menor Pentatónica': 'C Minor Pentatonic',
  'MIDI Original': 'Original MIDI',

  // ConfirmReplaceModal action labels
  'la nueva pista': 'the new track',
  'el audio de YouTube': 'the YouTube audio',
  'la captura de pestaña': 'the tab capture',

  // Engine notices & status messages
  'Ajustes restablecidos a los valores base.': 'Settings reset to default values.',
  'Procesando archivo MIDI...': 'Processing MIDI file...',
  'No se pudo leer el archivo MIDI.': 'Could not read the MIDI file.',
  'Web Audio API no disponible en este navegador.':
    'Web Audio API is not available in this browser.',
  'Error decodificando el archivo de audio.': 'Error decoding the audio file.',
  'Error recalculando MIDI.': 'Error recalculating MIDI.',
  'Error reanalizando audio.': 'Error reanalyzing audio.',
  'Error de sintaxis en la ecuación.': 'Syntax error in equation.',
  'Pega un enlace válido de YouTube.': 'Paste a valid YouTube link.',
  'Para consultar links de YouTube directo abre Prism Studio en local con python3 iniciar.py. En navegador puro usa "Capturar pestaña" o arrastra MP3/MP4.':
    'To fetch YouTube links directly, run Prism Studio locally with python3 iniciar.py. In a standalone browser, use "Capture Tab" or drop an MP3/MP4.',
  'Consultando metadatos de YouTube...': 'Fetching YouTube metadata...',
  'No se pudo consultar el video.': 'Could not fetch video metadata.',
  'Error consultando YouTube.': 'Error fetching YouTube metadata.',
  'Pega un enlace de YouTube antes de extraer.': 'Paste a YouTube link before extracting.',
  'Extractor YouTube no disponible en este servidor estático. Ábrelo localmente con iniciar.py o usa Capturar pestaña.':
    'YouTube extractor is unavailable on this static server. Run locally with iniciar.py or use Capture Tab.',
  'Error descargando audio de YouTube.': 'Error downloading YouTube audio.',
  'Error extrayendo audio de YouTube.': 'Error extracting YouTube audio.',
  'Tu navegador no soporta captura de audio de pestaña.':
    'Your browser does not support tab audio capture.',
  'No se compartió audio. Al elegir la pestaña de YouTube activa la casilla "Compartir audio de la pestaña".':
    'No audio was shared. When picking the YouTube tab, enable "Share tab audio".',
  'Error capturando el audio de la pestaña.': 'Error capturing tab audio.',
  'No se grabó audio suficiente de la pestaña.': 'Not enough audio was recorded from the tab.',
  'Analizando captura de pestaña...': 'Analyzing tab capture...',
  'Error decodificando captura.': 'Error decoding tab capture.',
  'Grabando audio de pestaña… pulsa "Detener captura" al terminar (máx 24s).':
    'Recording tab audio… click "Stop capture" when done (max 24s).',
  'Captura de pestaña cancelada.': 'Tab capture canceled.',
  'Error iniciando captura.': 'Error starting capture.',
  'No se pudo generar la imagen PNG.': 'Could not generate PNG image.',
  'Imagen PNG guardada en Descargas.': 'PNG image saved to Downloads.',
  'Renderizando loop de audio WAV (48 kHz)...': 'Rendering WAV audio loop (48 kHz)...',
  'Exportación WAV cancelada.': 'WAV export canceled.',
  'Audio WAV (48 kHz) descargado sin silencio en extremos.':
    'WAV audio (48 kHz) downloaded with seamless loop edges.',
  'Error generando archivo WAV.': 'Error generating WAV file.',
  'Cancelando exportación...': 'Canceling export...',
  'Preparando GIF…': 'Preparing GIF…',
  'Contexto 2D no disponible para GIF.': '2D context unavailable for GIF.',
  'Error exportando GIF.': 'Error exporting GIF.',
  'Exportación cancelada.': 'Export canceled.',
  'Iniciando exportación...': 'Starting export...',
  'Exportación de video cancelada.': 'Video export canceled.',
  'Error exportando video.': 'Error exporting video.',

  // videoExport / gifEncoder / videoExportCore / synthEngine / midiParser / mathParser
  'No se pudo crear el lienzo para exportar el video.':
    'Could not create the canvas for video export.',
  'Preparando renderizado matemático 1080p...': 'Preparing 1080p math rendering...',
  'Datos inválidos para generar GIF.': 'Invalid data for GIF encoding.',
  'Dimensiones de frame RGBA inválidas para GIF.': 'Invalid RGBA frame dimensions for GIF.',
  'Error codificando GIF.': 'Error encoding GIF.',
  'Error enviando cuadros al Worker GIF.': 'Error sending frames to GIF Worker.',
  'Error en el Worker de codificación GIF.': 'Error in the GIF encoder Worker.',
  'No se pudo inicializar el canvas para GIF.': 'Could not initialize canvas for GIF.',
  'Cuantizando paleta y comprimiendo GIF…': 'Quantizing palette and compressing GIF…',
  'GIF listo.': 'GIF ready.',
  'FPS inválido para exportar video.': 'Invalid FPS for video export.',
  'No se recibió descripción AVC del codificador.':
    'Did not receive AVC description from encoder.',
  'Codificando pista de audio...': 'Encoding audio track...',
  'Preparando grabación...': 'Preparing recording...',
  'Este navegador no soporta exportación de video MP4/WebM.':
    'This browser does not support MP4/WebM video export.',
  'Este navegador no soporta captureStream para exportar video.':
    'This browser does not support captureStream for video export.',
  'AudioBuffer no soportado en este entorno.': 'AudioBuffer is not supported in this environment.',
  'Archivo MIDI truncado.': 'Truncated MIDI file.',
  'El archivo no es un MIDI estándar válido (.mid).': 'File is not a valid standard MIDI (.mid).',
  'No se encontraron notas melódicas en el archivo MIDI.':
    'No melodic notes found in the MIDI file.',
  'Expresión matemática demasiado profunda.': 'Math expression is nested too deeply.',
  'Falta un operando en la fórmula.': 'Missing operand in formula.',
  'Paréntesis sin cerrar.': 'Unclosed parenthesis.',
  'Barra de valor absoluto |...| sin cerrar.': 'Unclosed absolute value bar |...|.',
  'Falta ")" en piecewise(...).': 'Missing ")" in piecewise(...).',
  'Escribe al menos una ecuación (ej. y = tan(x^3/20)).':
    'Enter at least one equation (e.g., y = tan(x^3/20)).',
  'Error de sintaxis en la fórmula.': 'Syntax error in formula.',
  'No se pudo completar la carga de imagen.': 'Could not finish loading the file.',
  'Espera a que termine la operación actual antes de cambiar de imagen.':
    'Wait until the current operation finishes before changing the track.',
};

export function trSoundFunc(text: string, locale: ResolvedLocale): string {
  if (locale !== 'en' || !text) return text;
  const direct = SOUNDFUNC_EN_MAP[text];
  if (direct !== undefined) return direct;
  return text;
}

/**
 * Translates dynamic SoundFunc labels, telemetry, notices, parser errors,
 * scale labels, and media export progress strings when `locale === 'en'`.
 */
export function trSoundFuncDyn(text: string, locale: ResolvedLocale): string {
  if (locale !== 'en' || !text) return text;
  const exact = SOUNDFUNC_EN_MAP[text];
  if (exact !== undefined) return exact;

  // Generated score/formula track names
  let m = text.match(/^(.+) \(Fórmula\)$/);
  if (m) {
    const base = m[1] === 'Secuencia' ? 'Sequence' : trSoundFuncDyn(m[1], 'en');
    return `${base} (Formula)`;
  }

  // ConfirmReplaceModal action labels
  m = text.match(/^preset "(.+)"$/);
  if (m) return `preset "${trSoundFunc(m[1], 'en')}"`;
  m = text.match(/^fórmula "(.+)"$/);
  if (m) return `formula "${trSoundFunc(m[1], 'en')}"`;

  // Dynamic scale labels from audioAnalyzer
  m = text.match(/^([A-G][#b]?) (Mayor|Menor)$/);
  if (m) return `${m[1]} ${m[2] === 'Menor' ? 'Minor' : 'Major'}`;

  // Dynamic tempo & button labels
  m = text.match(/^Restablecer al tempo original \((.+) BPM\)$/);
  if (m) return `Reset to original tempo (${m[1]} BPM)`;
  m = text.match(/^Detener captura \((\d+s \/ \d+s)\) y analizar$/);
  if (m) return `Stop capture (${m[1]}) & analyze`;
  m = text.match(/^Duración barrido \((.+)\)$/);
  if (m) return `Sweep duration (${m[1]})`;
  m = text.match(/^Exportar ([A-Z0-9]+)$/);
  if (m) return `Export ${m[1]}`;

  // Engine analysis & YouTube notices
  m = text.match(/^MIDI compilado: (\d+) pasos a ([\d.]+) BPM$/);
  if (m) return `MIDI compiled: ${m[1]} steps at ${m[2]} BPM`;
  m = text.match(/^MIDI actualizado \((\d+) pasos · ([\d.]+) BPM\)\.$/);
  if (m) return `MIDI updated (${m[1]} steps · ${m[2]} BPM).`;
  m = text.match(/^Decodificando y analizando "(.+)"\.\.\.$/);
  if (m) return `Decoding and analyzing "${m[1]}"...`;
  m = text.match(/^No se pudo decodificar el audio \((.+)\)\. Usa MP3, WAV, M4A, MP4 o MIDI\.$/);
  if (m) return `Could not decode audio (${m[1]}). Use MP3, WAV, M4A, MP4, or MIDI.`;
  m = text.match(/^Extraído \(([\d.]+) BPM · (.+)\)\. Puedes afinar notas en Piano Roll o probar Mezcla\.$/);
  if (m) return `Extracted (${m[1]} BPM · ${trSoundFuncDyn(m[2], 'en')}). Fine-tune notes in Piano Roll or try Blend.`;
  m = text.match(/^Análisis actualizado \(([\d.]+) BPM · (.+)\)\.$/);
  if (m) return `Analysis updated (${m[1]} BPM · ${trSoundFuncDyn(m[2], 'en')}).`;
  m = text.match(/^Listo: "(.+)" \((\d+)s\)\. Ajusta inicio\/duración y extrae\.$/);
  if (m) return `Ready: "${m[1]}" (${m[2]}s). Adjust start/length and extract.`;
  m = text.match(/^Extrayendo tramo de YouTube \((.+)\)\.\.\.$/);
  if (m) return `Extracting YouTube clip (${m[1]})...`;

  // Export progress & completion notices
  m = text.match(/^GIF animado exportado \((.+)\)\.$/);
  if (m) return `Animated GIF exported (${m[1]}).`;
  m = text.match(/^Video ([A-Z0-9]+) descargado correctamente\.$/);
  if (m) return `${m[1]} video downloaded successfully.`;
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

  // Math parser errors
  m = text.match(/^Número decimal inválido cerca de "(.+)"\.$/);
  if (m) return `Invalid decimal number near "${m[1]}".`;
  m = text.match(/^Símbolo no reconocido "(.+)"\.$/);
  if (m) return `Unrecognized symbol "${m[1]}".`;
  m = text.match(/^Falta "\)" en ([a-zA-Z0-9_]+)\(\.\.\.\)\.$/);
  if (m) return `Missing ")" in ${m[1]}(...).`;
  m = text.match(/^Token inesperado "(.+)" en la fórmula\.$/);
  if (m) return `Unexpected token "${m[1]}" in formula.`;
  m = text.match(/^Función desconocida "(.+)"\.$/);
  if (m) return `Unknown function "${m[1]}".`;
  m = text.match(/^Falta el lado derecho en "(.+)"\.$/);
  if (m) return `Missing right-hand side in "${m[1]}".`;
  m = text.match(/^Sintaxis inesperada cerca de "(.+)"\.$/);
  if (m) return `Unexpected syntax near "${m[1]}".`;

  return text;
}
