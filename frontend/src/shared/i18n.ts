import type { StudyCatalogMeta, StudyCategory, StudyId } from '../config/brand';

export type LocalePreference = 'auto' | 'es' | 'en';
export type ResolvedLocale = 'es' | 'en';

const STORAGE_KEY = 'prismStudioLocale';

export function resolveLocale(
  pref: LocalePreference,
  navLanguages?: ReadonlyArray<string>,
): ResolvedLocale {
  if (pref === 'es' || pref === 'en') return pref;
  const langs: ReadonlyArray<string> =
    navLanguages ??
    (typeof navigator !== 'undefined'
      ? navigator.languages && navigator.languages.length > 0
        ? navigator.languages
        : navigator.language
          ? [navigator.language]
          : []
      : []);
  for (let i = 0; i < langs.length; i++) {
    const raw = (langs[i] || '').trim().toLowerCase();
    if (!raw) continue;
    // Match primary language tag: Spanish speakers get ES; everyone else defaults to EN
    if (raw === 'es' || raw.startsWith('es-')) return 'es';
    if (raw === 'en' || raw.startsWith('en-')) return 'en';
    return 'en';
  }
  return 'en';
}

export function loadInitialLocalePref(): LocalePreference {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'auto' || saved === 'es' || saved === 'en') return saved;
  } catch {
    // ignore storage errors
  }
  return 'auto';
}

export function persistLocalePref(pref: LocalePreference): void {
  try {
    localStorage.setItem(STORAGE_KEY, pref);
  } catch {
    // ignore storage errors
  }
}

const ES_MESSAGES = {
  // Navbar
  'nav.aria': 'Navegación principal de la suite',
  'nav.homeTitleActive': 'Menú principal de estudios',
  'nav.homeTitle': 'Volver al menú principal',
  'nav.prevStudy': 'Estudio anterior',
  'nav.nextStudy': 'Siguiente estudio',
  'nav.studiesCount': 'Estudios ({count})',
  'nav.pickerSub': 'Mosaicos · Arte · Math',
  'nav.allLabs': 'Todos los laboratorios',
  'nav.homeGallery': 'Inicio · Galería ({count} motores)',
  'nav.escToClose': 'ESC para cerrar',
  'nav.sendImage': 'Enviar imagen',
  'nav.sendImageAria': 'Enviar imagen actual a otro estudio',
  'nav.sendImageTitle': 'Enviar la imagen actual a otro estudio sin perder tu sesión',
  'nav.useImageIn': 'Usar imagen en ({count})',
  'nav.themeGroupAria': 'Tema de apariencia',
  'nav.themeAuto': 'Auto',
  'nav.themeLight': 'Claro',
  'nav.themeDark': 'Oscuro',
  'nav.langGroupAria': 'Idioma de la interfaz',
  'nav.langAuto': 'Auto',
  'nav.langEs': 'ES',
  'nav.langEn': 'EN',

  // App notices
  'app.busySwitch': 'Espera a que termine la generación o exportación actual antes de cambiar de laboratorio.',
  'app.busySend': 'Espera a que termine la operación actual antes de enviar o cambiar de laboratorio.',
  'app.busyExport': 'Espera a que termine la exportación o generación actual.',
  'app.studyBusy': '{name} está ocupado en este momento.',
  'app.handoffBusy': 'Espera a que termine la operación actual antes de exportar y cambiar de laboratorio.',
  'app.handoffPngFailed': 'No se pudo exportar la imagen PNG antes de continuar. Intenta de nuevo.',
  'app.handoffPngError': 'Error guardando PNG antes de cambiar.',
  'app.handoffVideoError': 'Error exportando video.',
  'app.closeNotice': 'Cerrar notificación',
  'app.newImageLabel': 'la nueva imagen',

  // Error boundary
  'err.title': 'Algo se rompió en la vista actual',
  'err.fallback': 'Ocurrió un error inesperado en la interfaz.',
  'err.reload': 'Volver al inicio',

  // Confirm replace modal
  'confirm.titleClear': '¿Quitar la {subject} actual?',
  'confirm.titleReplace': '¿Reemplazar la {subject} actual?',
  'confirm.closeAria': 'Cerrar aviso',
  'confirm.bodyStart': 'Ya generaste la {subject} de ',
  'confirm.bodyMid': ' y aún no has guardado PNG ni video. ',
  'confirm.fallbackImage': 'la imagen actual',
  'confirm.fallbackTrack': 'la pista actual',
  'confirm.clearImageBody': 'Si quitas la foto volverás al lienzo vacío y se perderá este resultado.',
  'confirm.clearOtherBody': 'Si quitas esta {subject} volverás al estado vacío y se perderá este resultado.',
  'confirm.replacePrefix': 'Si cargas ',
  'confirm.replaceSuffix': ', la {subject} anterior se reemplazará.',
  'confirm.savePngClearImage': 'Guardar PNG y quitar foto',
  'confirm.savePngClear': 'Guardar PNG y quitar',
  'confirm.savePngContinue': 'Guardar PNG y continuar',
  'confirm.exportVideoFirst': 'Exportar {fmt} antes',
  'confirm.discardClear': 'Quitar sin guardar',
  'confirm.discardReplace': 'Reemplazar sin guardar',
  'confirm.cancel': 'Cancelar',

  // Shared Inspector Shell
  'inspector.aria': 'Inspector de {name}',
  'inspector.sectionsAria': 'Secciones del inspector',
  'inspector.tab.source.title': 'Fuente y encuadre',
  'inspector.tab.motor.title': 'Motor y estilo',
  'inspector.tab.scene.title': 'Escena, texto y audio',
  'inspector.tab.export.title': 'Salida y exportación',
  'inspector.resetTitle': 'Restablecer ajustes del motor',
  'inspector.resetBtn': 'Reset',
  'inspector.outputFormat': 'Formato de salida',
  'inspector.exportFormatAria': 'Formato de exportación',
  'inspector.downloadPng': 'Descargar captura PNG',
  'inspector.exportGif': 'Exportar GIF animado (.gif)',
  'inspector.exportCode': 'Exportar como código',
  'inspector.cancelExport': 'Cancelar exportación ({pct}%)',
  'inspector.cancelExportNoPct': 'Cancelar exportación…',
  'inspector.exportVideo': 'Exportar video {fmt}',
  'inspector.defaultMeta': 'Sin archivo',

  // Shared Source Section
  'source.title': 'Imagen',
  'source.loaded': 'Cargada',
  'source.empty': 'Sin archivo',
  'source.moreAria': 'Más opciones de entrada',
  'source.moreTitle': 'Más opciones',
  'source.pasteClipboard': 'Pegar desde portapapeles',
  'source.hideUrl': 'Ocultar enlace URL',
  'source.importUrlMenu': 'Importar desde enlace URL…',
  'source.removeImage': 'Quitar imagen',
  'source.dropTitle': 'Arrastra una imagen o haz clic',
  'source.dropHint': 'PNG, JPG, WebP, SVG o pega con Cmd/Ctrl+V',
  'source.selectBtn': 'Seleccionar…',
  'source.pasteBtn': 'Pegar',
  'source.pasteTitle': 'Pegar imagen (Cmd/Ctrl+V)',
  'source.urlTitle': 'Cargar desde enlace URL',
  'source.activeImage': 'Imagen activa',
  'source.changeBtn': 'Cambiar',
  'source.changeTitle': 'Reemplazar por otra imagen',
  'source.removeBtn': 'Quitar',
  'source.removeTitle': 'Quitar imagen actual y volver al espacio vacío',
  'source.removeAria': 'Quitar imagen actual',
  'source.urlInputAria': 'Enlace URL de imagen',
  'source.urlPlaceholder': 'https://ejemplo.com/imagen.png',
  'source.importBtn': 'Importar',

  // Shared Color & Camera Controls
  'color.auto': 'Auto',
  'color.customTitle': 'Color personalizado de {label}',
  'camera.defaultLabel': 'Cámara 3D (zoom)',
  'camera.defaultAria': 'Zoom de cámara 3D (alejar o acercar)',
  'camera.resetTitle': 'Volver al encuadre base (1.00×)',

  // Hub Landing
  'hub.dropTitle': 'Suelta tu imagen en {brand}',
  'hub.dropSub': 'Prepárala aquí para abrirla directo en los estudios de imagen',
  'hub.heroAria': 'Resumen de la suite',
  'hub.heroEyebrow': 'SUITE CREATIVA LOCAL · {count} MOTORES',
  'hub.heroLead': 'Convierte imágenes y sonido en simulaciones 2D/3D de alta retención. Sesiones independientes, cero servidores y exportación directa de 720p a 4K.',
  'hub.exploreStudies': 'Explorar estudios',
  'hub.changeBaseImage': 'Cambiar imagen base',
  'hub.loadBaseImage': 'Cargar imagen base',
  'hub.removeBaseImage': 'Quitar imagen base',
  'hub.heroSpecs': '{count} MOTORES · 16,384 PX MAX · 105 EFECTOS ASCII · MP4 · MOV · WEBM · WAV · PNG',
  'hub.dockAria': 'Acceso rápido a los {count} estudios',
  'hub.openLabAria': 'Abrir {name}',
  'hub.dockDefaultCaption': 'Haz clic en cualquier icono para abrir el laboratorio · Cmd/Ctrl+V para pegar imagen',
  'hub.sec01Label': '01 — ESTUDIOS DISPONIBLES ({count})',
  'hub.filterPlaceholder': 'Filtrar estudios…',
  'hub.filterAria': 'Filtrar estudios por nombre o técnica',
  'hub.clearFilter': 'Limpiar filtro',
  'hub.filterCatAria': 'Filtrar estudios por categoría',
  'hub.allCats': 'Todos ({count})',
  'hub.noMatches': 'No hay estudios que coincidan con «{q}».',
  'hub.viewAll': 'Ver los {count} estudios',
  'hub.gridAria': 'Estudios disponibles',
  'hub.sessionActive': 'Activa',
  'hub.sessionActiveTitle': 'Tienes una sesión abierta en este lab',
  'hub.capsAria': 'Capacidades',
  'hub.openWithImage': 'Abrir con imagen',
  'hub.openOnly': 'Solo abrir',
  'hub.openOnlyTitle': 'Entrar sin reemplazar lo que ya tenías en este estudio',
  'hub.returnTo': 'Volver a {name}',
  'hub.openStudy': 'Abrir {name}',
  'hub.intakeAria': 'Preparar imagen base',
  'hub.intakeLabel': 'ENTRADA RÁPIDA',
  'hub.intakeTitle': 'Prepara una imagen base',
  'hub.intakeDesc': 'Arrastra PNG/JPG/WebP/SVG o pega aquí para abrirla directo en cualquiera de los {count} motores de imagen.',
  'hub.fileBtn': 'Archivo',
  'hub.pasteBtn': 'Pegar',
  'hub.urlBtn': 'URL',
  'hub.loadUrlBtn': 'Cargar',
  'hub.readyForCount': 'LISTA PARA LOS {count} MOTORES',
  'hub.removeImageBtn': 'Quitar imagen',
  'hub.sec02Label': '02 — PIPELINE DE PRODUCCIÓN LOCAL',
  'hub.sec02Meta': 'CUATRO ETAPAS UNIFICADAS',
  'hub.pipelineAria': 'Etapas del flujo de trabajo',
  'hub.pipe1Title': 'Ingesta universal',
  'hub.pipe1Desc': 'Arrastra PNG/JPG/SVG, pega con Cmd/Ctrl+V o ingresa audio vía MP3, WAV, MIDI, captura de pestaña y YouTube.',
  'hub.pipe2Title': 'Encuadre y análisis',
  'hub.pipe2Desc': 'Adapta proporciones, quita fondos con cuentagotas o recorta fragmentos musicales con detector automático de BPM.',
  'hub.pipe3Title': 'Síntesis en 19 motores',
  'hub.pipe3Desc': 'Epiciclos, bloques 2ⁿ, gelatina, óleo, macromurales, hilorama, dados, Rubik, dominó, 105 efectos ASCII, fluidos, grafito, láser CNC, canicas Galton, bricks/perler/diamond, pines 3D, vitral Voronoi, scratchboard y fórmulas.',
  'hub.pipe4Title': 'Salida multiformato',
  'hub.pipe4Desc': 'Ajusta ritmo, pausa final y audio ASMR; exporta en local de 720p a 4K en MP4, MOV, WebM, WAV o PNG sin subir archivos.',
  'hub.sec03Label': '03 — FORMATOS, ASPECTOS Y ATAJOS',
  'hub.sec03Meta': 'SALIDA LISTA PARA PUBLICAR',
  'hub.specsAria': 'Formatos de salida y atajos',
  'hub.aspectsHeading': 'Tres encuadres adaptativos',
  'hub.aspectsDesc': 'Cambia la relación de aspecto en tiempo real dentro de cada laboratorio; en móvil el reproductor se ajusta al formato como YouTube y soporta pantalla completa.',
  'hub.aspect916': 'Vertical · Reels / Shorts',
  'hub.aspect11': 'Cuadrado · Feed Social',
  'hub.aspect169': 'Panorámico · YouTube',
  'hub.sc1Title': 'Pegar imagen desde el portapapeles',
  'hub.sc1Detail': 'Funciona desde el Inicio o dentro de cualquier estudio de imagen activo',
  'hub.sc2Title': 'Arrastrar y soltar archivos o URLs',
  'hub.sc2Detail': 'Compatible con archivos locales o imágenes arrastradas desde otra pestaña',
  'hub.sc3Title': 'Borrado de fondo por cuentagotas',
  'hub.sc3Detail': 'Haz clic en la Vista previa para eliminar el fondo con tolerancia ajustable',
  'hub.sc4Title': 'Visualizador a pantalla completa',
  'hub.sc4Detail': 'Reproduce la animación en modo cine tanto en escritorio como en móvil',
  'hub.sc4Key': 'PANTALLA COMPLETA',
  'hub.sc5Title': 'Enviar imagen entre estudios',
  'hub.sc5Detail': 'Cruza la imagen actual hacia cualquiera de los otros motores de imagen sin perder tu sesión',
  'hub.sc5Key': 'ENVIAR IMAGEN ↗',
  'hub.footerSub': 'PROCESAMIENTO Y EXPORTACIÓN 100% EN TU NAVEGADOR',
  'hub.backToTop': 'Arriba ↑',
  'hub.errInvalidDims': 'La imagen no tiene dimensiones válidas.',
  'hub.errLoadImage': 'No se pudo cargar la imagen.',
  'hub.errInvalidUrl': 'Ingresa un enlace HTTP/HTTPS o data:image válido.',
  'hub.errLoadFile': 'No se pudo cargar el archivo.',
  'hub.errCors': 'La URL bloquea acceso CORS; copia y pega la imagen.',
  'hub.errPaste': 'No se pudo pegar la imagen.',
  'hub.errLoadUrl': 'No se pudo cargar el enlace (CORS).',
  'hub.errLoadPastedUrl': 'No se pudo cargar el enlace pegado.',
} as const;

export type MessageKey = keyof typeof ES_MESSAGES;

const EN_MESSAGES: Record<MessageKey, string> = {
  // Navbar
  'nav.aria': 'Main suite navigation',
  'nav.homeTitleActive': 'Main studios menu',
  'nav.homeTitle': 'Back to main menu',
  'nav.prevStudy': 'Previous studio',
  'nav.nextStudy': 'Next studio',
  'nav.studiesCount': 'Studios ({count})',
  'nav.pickerSub': 'Mosaics · Art · Math',
  'nav.allLabs': 'All laboratories',
  'nav.homeGallery': 'Home · Gallery ({count} engines)',
  'nav.escToClose': 'ESC to close',
  'nav.sendImage': 'Send image',
  'nav.sendImageAria': 'Send image to another studio',
  'nav.sendImageTitle': 'Send the current image to another studio without losing your session',
  'nav.useImageIn': 'Use image in ({count})',
  'nav.themeGroupAria': 'Appearance theme',
  'nav.themeAuto': 'Auto',
  'nav.themeLight': 'Light',
  'nav.themeDark': 'Dark',
  'nav.langGroupAria': 'Interface language',
  'nav.langAuto': 'Auto',
  'nav.langEs': 'ES',
  'nav.langEn': 'EN',

  // App notices
  'app.busySwitch': 'Wait until the current generation or export finishes before switching labs.',
  'app.busySend': 'Wait until the current operation finishes before sending or switching labs.',
  'app.busyExport': 'Wait until the current export or generation finishes.',
  'app.studyBusy': '{name} is currently busy.',
  'app.handoffBusy': 'Wait until the current operation finishes before exporting and switching labs.',
  'app.handoffPngFailed': 'Could not export the PNG image before continuing. Please try again.',
  'app.handoffPngError': 'Error saving PNG before switching.',
  'app.handoffVideoError': 'Error exporting video.',
  'app.closeNotice': 'Close notification',
  'app.newImageLabel': 'the new image',

  // Error boundary
  'err.title': 'Something broke in the current view',
  'err.fallback': 'An unexpected error occurred in the interface.',
  'err.reload': 'Back to home',

  // Confirm replace modal
  'confirm.titleClear': 'Remove the current {subject}?',
  'confirm.titleReplace': 'Replace the current {subject}?',
  'confirm.closeAria': 'Close dialog',
  'confirm.bodyStart': 'You already generated the {subject} for ',
  'confirm.bodyMid': ' and have not saved a PNG or video yet. ',
  'confirm.fallbackImage': 'the current image',
  'confirm.fallbackTrack': 'the current track',
  'confirm.clearImageBody': 'If you remove the photo you will return to an empty canvas and lose this result.',
  'confirm.clearOtherBody': 'If you remove this {subject} you will return to the empty state and lose this result.',
  'confirm.replacePrefix': 'If you load ',
  'confirm.replaceSuffix': ', the previous {subject} will be replaced.',
  'confirm.savePngClearImage': 'Save PNG and remove photo',
  'confirm.savePngClear': 'Save PNG and remove',
  'confirm.savePngContinue': 'Save PNG and continue',
  'confirm.exportVideoFirst': 'Export {fmt} first',
  'confirm.discardClear': 'Remove without saving',
  'confirm.discardReplace': 'Replace without saving',
  'confirm.cancel': 'Cancel',

  // Shared Inspector Shell
  'inspector.aria': '{name} Inspector',
  'inspector.sectionsAria': 'Inspector sections',
  'inspector.tab.source.title': 'Source and framing',
  'inspector.tab.motor.title': 'Engine and style',
  'inspector.tab.scene.title': 'Scene, text and audio',
  'inspector.tab.export.title': 'Output and export',
  'inspector.resetTitle': 'Reset engine settings',
  'inspector.resetBtn': 'Reset',
  'inspector.outputFormat': 'Output format',
  'inspector.exportFormatAria': 'Export format',
  'inspector.downloadPng': 'Download PNG snapshot',
  'inspector.exportGif': 'Export animated GIF (.gif)',
  'inspector.exportCode': 'Export as code',
  'inspector.cancelExport': 'Cancel export ({pct}%)',
  'inspector.cancelExportNoPct': 'Cancel export…',
  'inspector.exportVideo': 'Export {fmt} video',
  'inspector.defaultMeta': 'No file',

  // Shared Source Section
  'source.title': 'Image',
  'source.loaded': 'Loaded',
  'source.empty': 'No file',
  'source.moreAria': 'More input options',
  'source.moreTitle': 'More options',
  'source.pasteClipboard': 'Paste from clipboard',
  'source.hideUrl': 'Hide URL input',
  'source.importUrlMenu': 'Import from URL…',
  'source.removeImage': 'Remove image',
  'source.dropTitle': 'Drop an image or click',
  'source.dropHint': 'PNG, JPG, WebP, SVG or paste with Cmd/Ctrl+V',
  'source.selectBtn': 'Browse…',
  'source.pasteBtn': 'Paste',
  'source.pasteTitle': 'Paste image (Cmd/Ctrl+V)',
  'source.urlTitle': 'Load from URL',
  'source.activeImage': 'Active image',
  'source.changeBtn': 'Change',
  'source.changeTitle': 'Replace with another image',
  'source.removeBtn': 'Remove',
  'source.removeTitle': 'Remove current image and return to empty canvas',
  'source.removeAria': 'Remove current image',
  'source.urlInputAria': 'Image URL',
  'source.urlPlaceholder': 'https://example.com/image.png',
  'source.importBtn': 'Import',

  // Shared Color & Camera Controls
  'color.auto': 'Auto',
  'color.customTitle': 'Custom {label} color',
  'camera.defaultLabel': '3D Camera (zoom)',
  'camera.defaultAria': '3D camera zoom (zoom out or in)',
  'camera.resetTitle': 'Reset to base framing (1.00×)',

  // Hub Landing
  'hub.dropTitle': 'Drop your image into {brand}',
  'hub.dropSub': 'Stage it here to open directly in any image studio',
  'hub.heroAria': 'Suite overview',
  'hub.heroEyebrow': 'LOCAL CREATIVE SUITE · {count} ENGINES',
  'hub.heroLead': 'Turn images and sound into high-retention 2D/3D simulations. Independent sessions, zero servers, and direct 720p to 4K export.',
  'hub.exploreStudies': 'Explore studios',
  'hub.changeBaseImage': 'Change base image',
  'hub.loadBaseImage': 'Load base image',
  'hub.removeBaseImage': 'Remove base image',
  'hub.heroSpecs': '{count} ENGINES · 16,384 PX MAX · 105 ASCII EFFECTS · MP4 · MOV · WEBM · WAV · PNG',
  'hub.dockAria': 'Quick launch dock for all {count} studios',
  'hub.openLabAria': 'Open {name}',
  'hub.dockDefaultCaption': 'Click any icon to open the lab · Cmd/Ctrl+V to paste an image',
  'hub.sec01Label': '01 — AVAILABLE STUDIOS ({count})',
  'hub.filterPlaceholder': 'Filter studios…',
  'hub.filterAria': 'Filter studios by name or technique',
  'hub.clearFilter': 'Clear filter',
  'hub.filterCatAria': 'Filter studios by category',
  'hub.allCats': 'All ({count})',
  'hub.noMatches': 'No studios match “{q}”.',
  'hub.viewAll': 'Show all {count} studios',
  'hub.gridAria': 'Available studios',
  'hub.sessionActive': 'Active',
  'hub.sessionActiveTitle': 'You have an open session in this lab',
  'hub.capsAria': 'Capabilities',
  'hub.openWithImage': 'Open with image',
  'hub.openOnly': 'Open only',
  'hub.openOnlyTitle': 'Open without replacing what you already had in this studio',
  'hub.returnTo': 'Return to {name}',
  'hub.openStudy': 'Open {name}',
  'hub.intakeAria': 'Stage base image',
  'hub.intakeLabel': 'QUICK INTAKE',
  'hub.intakeTitle': 'Stage a base image',
  'hub.intakeDesc': 'Drop PNG/JPG/WebP/SVG or paste here to open directly in any of the {count} image engines.',
  'hub.fileBtn': 'File',
  'hub.pasteBtn': 'Paste',
  'hub.urlBtn': 'URL',
  'hub.loadUrlBtn': 'Load',
  'hub.readyForCount': 'READY FOR ALL {count} ENGINES',
  'hub.removeImageBtn': 'Remove image',
  'hub.sec02Label': '02 — LOCAL PRODUCTION PIPELINE',
  'hub.sec02Meta': 'FOUR UNIFIED STAGES',
  'hub.pipelineAria': 'Workflow stages',
  'hub.pipe1Title': 'Universal intake',
  'hub.pipe1Desc': 'Drop PNG/JPG/SVG, paste with Cmd/Ctrl+V, or bring audio via MP3, WAV, MIDI, tab capture, and YouTube.',
  'hub.pipe2Title': 'Framing & analysis',
  'hub.pipe2Desc': 'Adapt aspect ratios, erase backgrounds with an eyedropper, or slice musical tracks with automatic BPM detection.',
  'hub.pipe3Title': 'Synthesis across 19 engines',
  'hub.pipe3Desc': 'Epicycles, 2ⁿ blocks, jelly, oil paint, hillside murals, string art, dice, Rubik, dominoes, 105 ASCII effects, fluids, pencil sketch, CNC laser, Galton marbles, bricks/perler/diamond, 3D pins, Voronoi glass, scratchboard, and formulas.',
  'hub.pipe4Title': 'Multi-format output',
  'hub.pipe4Desc': 'Tune pacing, reveal hold, and ASMR audio; export locally from 720p to 4K in MP4, MOV, WebM, WAV, or PNG with zero uploads.',
  'hub.sec03Label': '03 — FORMATS, ASPECTS & SHORTCUTS',
  'hub.sec03Meta': 'READY-TO-PUBLISH OUTPUT',
  'hub.specsAria': 'Output formats and shortcuts',
  'hub.aspectsHeading': 'Three adaptive framings',
  'hub.aspectsDesc': 'Switch aspect ratio live inside every lab; on mobile the player adapts like YouTube and supports fullscreen.',
  'hub.aspect916': 'Vertical · Reels / Shorts',
  'hub.aspect11': 'Square · Social Feed',
  'hub.aspect169': 'Widescreen · YouTube',
  'hub.sc1Title': 'Paste image from clipboard',
  'hub.sc1Detail': 'Works from Home or inside any active image studio',
  'hub.sc2Title': 'Drag and drop files or URLs',
  'hub.sc2Detail': 'Supports local files or images dragged from another tab',
  'hub.sc3Title': 'Eyedropper background removal',
  'hub.sc3Detail': 'Click on the Preview to erase the background with adjustable tolerance',
  'hub.sc4Title': 'Fullscreen player',
  'hub.sc4Detail': 'Play the animation in cinema mode on desktop and mobile',
  'hub.sc4Key': 'FULLSCREEN',
  'hub.sc5Title': 'Send image between studios',
  'hub.sc5Detail': 'Cross-send your current image into any other image engine without losing your session',
  'hub.sc5Key': 'SEND IMAGE ↗',
  'hub.footerSub': '100% IN-BROWSER PROCESSING & EXPORT',
  'hub.backToTop': 'Top ↑',
  'hub.errInvalidDims': 'The image has invalid dimensions.',
  'hub.errLoadImage': 'Could not load the image.',
  'hub.errInvalidUrl': 'Enter a valid HTTP/HTTPS or data:image URL.',
  'hub.errLoadFile': 'Could not load the file.',
  'hub.errCors': 'That URL blocks CORS access; copy and paste the image.',
  'hub.errPaste': 'Could not paste the image.',
  'hub.errLoadUrl': 'Could not load the URL (CORS).',
  'hub.errLoadPastedUrl': 'Could not load the pasted URL.',
};

export const I18N_MESSAGES: Record<ResolvedLocale, Record<MessageKey, string>> = {
  es: ES_MESSAGES,
  en: EN_MESSAGES,
};

export function translate(
  locale: ResolvedLocale,
  key: MessageKey,
  vars?: Record<string, string | number>,
): string {
  const table = I18N_MESSAGES[locale] ?? ES_MESSAGES;
  let text = table[key] ?? ES_MESSAGES[key];
  if (vars) {
    for (const k of Object.keys(vars)) {
      text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(vars[k]));
    }
  }
  return text;
}

const EN_CATEGORY_LABELS: Record<StudyCategory, { label: string; shortLabel: string }> = {
  mosaic: { label: '3D Mosaics', shortLabel: 'Mosaics' },
  art: { label: 'Art & Simulation', shortLabel: 'Art & Sim' },
  math: { label: 'Math & Code', shortLabel: 'Math & Code' },
};

export function getLocalizedCategoryLabel(
  cat: { id: StudyCategory; label: string; shortLabel: string },
  locale: ResolvedLocale,
  short = false,
): string {
  if (locale === 'es') return short ? cat.shortLabel : cat.label;
  const en = EN_CATEGORY_LABELS[cat.id];
  return short ? en.shortLabel : en.label;
}

interface StudyCopyEn {
  badge: string;
  tagline: string;
  description: string;
  highlights: ReadonlyArray<string>;
}

const EN_STUDY_CATALOG: Record<StudyId, StudyCopyEn> = {
  fourier: {
    badge: 'FFT & Epicycles',
    tagline: 'Vector contours, rotating epicycles, and 1D waves',
    description:
      'Decomposes any image or symbol into dozens or thousands of rotating circles using the Fast Fourier Transform and harmonic graphing.',
    highlights: [
      'Progressive epicycles, HD Photo, and Silhouettes',
      'π Simulation mode + 1D signal waves',
      'Live formula + title and watermark',
    ],
  },
  pixelcut: {
    badge: '2ⁿ ASMR Cuts',
    tagline: '3D blocks split exponentially with a real blade',
    description:
      'Places your image on a 3D slab and subdivides it round by round (1, 2, 4, 8… up to 16,384 pixels) with animated cuts and tactile ASMR audio.',
    highlights: [
      'Up to 128×128 (16,384 blocks) with 3D knife',
      'Glossy Soap, Matte Clay, Marble, or Cake',
      'Full framing, background removal, and vertical hook',
    ],
  },
  paintstroke: {
    badge: 'Oil & 3D Brush',
    tagline: 'Continuous 0 → 100% painting on a 3D easel',
    description:
      'A 3D brush builds your artwork layer by layer: from a loose watery underpainting to fine strokes in oil impasto, watercolor, acrylic, or charcoal.',
    highlights: [
      'Residual-error guided painting without hard seams',
      'Continuous 0 → 100% flow into final reveal',
      'Oil Impasto, Watercolor, Acrylic, and Charcoal',
    ],
  },
  soundfunc: {
    badge: 'Audio & Formulas',
    tagline: 'Piecewise math functions that play in real time',
    description:
      'Turns YouTube links, MP3/WAV audio, MIDI files, or tab captures into Desmos-style piecewise equations with synced curves and live branch highlighting.',
    highlights: [
      'Dual Melody + Bass extractor with BPM detection',
      'Formulas highlighted in sync with every note',
      'Editable Piano Roll, synth timbres, and original mix',
    ],
  },
  mural: {
    badge: 'Anamorphic Hill',
    tagline: 'Anamorphic mural projected across a 3D hillside neighborhood',
    description:
      'Recreates viral hillside macromurals: thousands of houses with rooftops, brick walls, solar panels, and water tanks reveal your image.',
    highlights: [
      'Up to ~16,000 3D houses with tin roofs & brickwork',
      'Organic house-by-house border + moving clouds',
      'Orbit + Paint (~25s), Secret Angle, and Live Wave',
    ],
  },
  stringart: {
    badge: 'Algorithmic Thread',
    tagline: 'A single continuous thread between nails recreates any portrait',
    description:
      'Greedy optimization inspired by Petros Vrellis, Roy Hachnochi (adaptive HSV palette + dithering), and fjzll (sum-clamped solver) on frame shapes fitted to your photo.',
    highlights: [
      'Fitted rectangle, classic circle, or square frame',
      'Black/White, Adaptive Color (Roy), and CMYK',
      'Balanced Average or Total Sum (fjzll) optimizer',
    ],
  },
  dicemosaic: {
    badge: '3D Dice Cube',
    tagline: 'One giant cube assembled from thousands of real 1–6 dice in 3D',
    description:
      'Builds a single giant N×N×N cube (up to 52³ across all 6 faces) or a flat tabletop mosaic up to 18,000 dice, with crisp SDF pips, 11 dithers, and acrylic audio.',
    highlights: [
      'Giant 3D dice cube (6 faces) + flat mosaic mode',
      'Dual B&W (12 tones) with PMREM clearcoat materials',
      '11 calibrated dithering methods & 10–90 s duration',
    ],
  },
  rubikmosaic: {
    badge: 'Giant 3D Cube',
    tagline: 'A single giant N×N×N Rubik cube that scrambles and solves itself',
    description:
      'One giant Rubik cube (10×10 up to 256×256 via procedural DataTexture shader) starting scrambled and solving with real 90° slice turns to reveal your photo.',
    highlights: [
      'Single giant N×N×N cube (up to 256×256×256)',
      'True photo color, adaptive k-means++, or WCA palettes',
      'Exact reversal up to 500 moves (45 s default, 12–120 s)',
    ],
  },
  dominomosaic: {
    badge: 'Realistic 3D Chain',
    tagline: 'Curved starter chain → pyramid split → thousands of glossy tiles',
    description:
      'Hevesh5-inspired physics: starts with a curved domino line with rigid-body contact clamping, triggers a 12-level pyramid fan, and topples 11,000–23,000 tiles (45 s default) with 3-layer ABS audio.',
    highlights: [
      'Curved rigid-contact starter + 12-level pyramid fan',
      'Up to ~23,000 sharp tiles with real proportions',
      '45 s default active (14–90 s) + maple, concrete, or slate',
    ],
  },
  ascii: {
    badge: '105 Effects · CRT',
    tagline: 'Full ASCII Magic-style studio with 105 real effects and CRT Post-FX',
    description:
      'Complete 10-category studio: ASCII, 2×4 Braille, LEGO, Voxel, Risograph, Warhol, Comic, Blueprint, Pixel Sort, fluted glass, Voronoi, and stackable Post-FX.',
    highlights: [
      '105 real effects across 10 categories (zero fakes)',
      'Unicode 2×4 Braille, LEGO studs, CMYK & Low Poly',
      'Stackable Post-FX: curved CRT, RGB Split, Bloom, Grain',
    ],
  },
  fluid: {
    badge: 'Pavel N-S Fullscreen',
    tagline: 'Fullscreen Navier-Stokes fluid born from chaos to reveal your photo',
    description:
      'Aspect-matched fullscreen fluid simulation (no cramped box): begins in turbulent Pavel-style chaos and condenses into your image over 28 s by default.',
    highlights: [
      'Fullscreen Pavel chaos (shading, bloom, sunrays)',
      'Edge-to-edge across 9:16, 1:1, or 16:9',
      'Adjustable duration (12–60 s, 28 s default)',
    ],
  },
  pencilsketch: {
    badge: '3D Notebook · Graphite',
    tagline: 'Natural pencil drawing in a 3D spiral notebook, giant sheet, or journal',
    description:
      'Variable HB–6B hand strokes on clean paper (not a filter): drawn live inside a spiral notebook, giant clipped sheet, or open 3D journal with physical pencil and ASMR audio.',
    highlights: [
      '3D environments: spiral notebook, giant sheet & journal',
      'Natural pencil + crosshatch, flow, gesture & stipple',
      'Macro 3D camera + physical pencil with real shadows',
    ],
  },
  jellycut: {
    badge: '2ⁿ Jelly ASMR',
    tagline: 'Translucent, bouncy square gelatin block sliced in 2ⁿ rounds',
    description:
      'Playful PixelCut variant: a beveled translucent gelatin block with micro air bubbles, volume-preserving wobble/jiggle physics, mirror-polished blade, and wet ASMR audio.',
    highlights: [
      'Up to 128×128 rounded translucent jelly cubes',
      'Volume-preserving wobble/jiggle & subsurface glow',
      'Ceramic platter, pastel mint, warm wood, or dark mirror',
    ],
  },
  laseretch: {
    badge: 'CNC Laser Engraving',
    tagline: '3D CNC laser engraver with cooling embers, sparks, and honeycomb bed',
    description:
      'Realistic 3D gantry laser engraving oak, walnut, leather, or black anodized aluminum via raster scan, PWM halftone, or Sobel contour + fill with glowing cooling embers and ASMR crackle.',
    highlights: [
      'Moving 2020 V-slot gantry, finned diode & safety shield',
      'Oak, walnut, leather & bright silver aluminum ablation',
      'CNC raster, PWM halftone or Sobel contour (WASM) + smoke',
    ],
  },
  marbledrop: {
    badge: '3D Galton Marbles',
    tagline: 'Thousands of glossy marbles cascade through Galton pegs into your image',
    description:
      'Inclined 3D Galton / Pachinko display board releasing up to 4,096 glass, pearl, or chrome marbles with deterministic parabolic bounces and metallic clink ASMR.',
    highlights: [
      'Up to 64×64 marbles with exact parabolic trajectories',
      'Glossy glass, ceramic pearl, or chrome PMREM finish',
      '4 drop patterns & 4 wood/acrylic frames',
    ],
  },
  brickmosaic: {
    badge: 'Bricks · Perler · Diamond',
    tagline: '1×1 bricks, fusible Perler beads, or faceted diamond drills in 3D',
    description:
      'Tactile mosaic in three physical finishes: glossy ABS stud bricks, hollow Perler beads with a live iron-melt wave, and octagonal Diamond Painting drills with prismatic glints.',
    highlights: [
      'Adaptive k-means++ (WASM) palettes + classic dithering',
      'Live thermal ironing wave across Perler beads',
      'Viral color-by-color, spiral, diagonal, or row builds',
    ],
  },
  pinart: {
    badge: '3D Metallic Relief',
    tagline: 'Metallic pin-impression bed of up to 9,216 pins sculpting your photo',
    description:
      'Iconic tactile sculpture with gleaming cylindrical pins (up to 96×96), Sobel edge-enhanced relief, 5 PBR finishes, and 4 animated waves orbiting smoothly into hero view.',
    highlights: [
      'Up to 96×96 pins with PBR reflections & Sobel boost',
      'Steel, brass, photo color, cyber neon, or matte obsidian',
      'Radial pulse, sweep wave, magnetic rise, or center bloom',
    ],
  },
  voronoiglass: {
    badge: 'GPU Voronoi Stained Glass',
    tagline: 'WebGL2 Jump Flood Voronoi stained glass splitting along image edges',
    description:
      'GPU-accelerated Jump Flood Algorithm (JFA) packed in RGBA8: starts with orbiting panes and subdivides along Sobel contours into up to 2,048 backlit glass shards.',
    highlights: [
      'Float-FBO-free WebGL2 JFA (Safari & mobile safe)',
      'Cathedral glass, crystal shards, roman stone & neon cells',
      'Live backlight, 3D bevel relief, and lead width',
    ],
  },
  scratchboard: {
    badge: 'Stylus & Scratchboard',
    tagline: 'Matte black board carved live by a steel stylus over rainbow or gold foil',
    description:
      '3D matte India-ink card scraped live by a physical stylus locked 1:1 to the stroke tip, revealing rainbow foil, brushed gold, holographic prism, silver, or true color with falling ink curls.',
    highlights: [
      'RK2 contours and cross-hatching via Rust/WASM',
      'Rainbow foil, gold leaf, holographic, silver, or photo RGB',
      'Turned engraving stylus, ink dust & metallic scraping ASMR',
    ],
  },
};

export function getLocalizedStudyMeta(
  study: StudyCatalogMeta,
  locale: ResolvedLocale,
): { badge: string; tagline: string; description: string; highlights: ReadonlyArray<string> } {
  if (locale === 'es') {
    return {
      badge: study.badge,
      tagline: study.tagline,
      description: study.description,
      highlights: study.highlights,
    };
  }
  return EN_STUDY_CATALOG[study.id];
}

export const EN_MARQUEE_ITEMS: ReadonlyArray<string> = [
  'FOURIER · 2D FFT',
  'PIXELCUT 3D · 16,384 PX',
  'PAINTSTROKE 3D · OIL IMPASTO',
  'SOUNDFUNC · AUDIO TO FORMULAS',
  'MACROMURAL 3D · ~16,000 HOUSES',
  'STRINGART · ADAPTIVE FRAME',
  'DICEMOSAIC 3D · DUAL 12-TONE',
  'RUBIKCUBE 3D · GIANT N×N CUBE',
  'DOMINOMOSAIC 3D · PYRAMID CASCADE',
  'MATRIXASCII · 105 EFFECTS & CRT',
  'FLUIDREVEAL · GPU NAVIER-STOKES',
  'PENCILSKETCH · HB–6B GRAPHITE',
  'JELLYCUT 3D · WOBBLE ASMR',
  'LASERETCH 3D · CNC ENGRAVER',
  'MARBLEDROP 3D · GALTON BOARD',
  'BRICKMOSAIC 3D · PERLER & GEMS',
  'PINART 3D · 9,216 METAL PINS',
  'VORONOIGLASS · WEBGL2 JFA',
  'SCRATCHBOARD 3D · FOIL STYLUS',
  '100% LOCAL PROCESSING',
];

export const ES_MARQUEE_ITEMS: ReadonlyArray<string> = [
  'FOURIER · FFT 2D',
  'PIXELCUT 3D · 16,384 PX',
  'PAINTSTROKE 3D · ÓLEO IMPASTO',
  'SOUNDFUNC · AUDIO A FÓRMULAS',
  'MACROMURAL 3D · ~16,000 CASAS',
  'STRINGART · BASTIDOR ADAPTADO',
  'DICEMOSAIC 3D · BICOLOR 12 TONOS',
  'RUBIKCUBE 3D · CUBO GIGANTE N×N',
  'DOMINOMOSAIC 3D · CASCADA PIRAMIDAL',
  'MATRIXASCII · 105 EFECTOS Y CRT',
  'FLUIDREVEAL · NAVIER-STOKES GPU',
  'PENCILSKETCH · GRAFITO HB–6B',
  'JELLYCUT 3D · GELATINA ASMR',
  'LASERETCH 3D · LÁSER CNC',
  'MARBLEDROP 3D · CANICAS GALTON',
  'BRICKMOSAIC 3D · BRICKS Y PERLER',
  'PINART 3D · 9,216 PINES',
  'VORONOIGLASS · VITRAL JFA GPU',
  'SCRATCHBOARD 3D · BURIL Y FOIL',
  'PROCESAMIENTO 100% LOCAL',
];

/** Returns true if every ES message key has a non-empty EN counterpart. */
export function getI18nCoverageIssues(): string[] {
  const issues: string[] = [];
  const esKeys = Object.keys(ES_MESSAGES) as MessageKey[];
  const enKeys = Object.keys(EN_MESSAGES) as MessageKey[];
  for (const k of esKeys) {
    if (!EN_MESSAGES[k] || !EN_MESSAGES[k].trim()) issues.push(`Missing/empty EN key: ${k}`);
  }
  for (const k of enKeys) {
    if (!(k in ES_MESSAGES)) issues.push(`Extra EN key not in ES: ${k}`);
  }
  return issues;
}
