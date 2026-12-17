# Prism Studio

Suite web unificada que reúne cuatro motores independientes de visualización, animación y síntesis audio-matemática en navegador, con galería de selección, sesiones separadas y transferencia directa de imágenes entre los estudios visuales.

## Estudios incluidos

1. **Fourier Studio (`FFT & Epiciclos`)**
   - Vectorización automática de contornos y rellenos + Transformada Rápida de Fourier (FFT 2D).
   - Epiciclos progresivos, multibrazo, Foto HD, Siluetas, modo `Simulación π` y laboratorio de `Ondas de señal 1D`.
   - Fórmula matemática en vivo, título superior y marca de agua opcionales.

2. **PixelCut 3D (`Corte Exponencial`)**
   - Subdivisión exponencial 3D (`1 → 2 → 4 → 8 → … → 16,384` bloques) con cuchillo animado, pausas entre rondas y audio ASMR sintético.
   - Vista previa con el resultado final pixelado/cortado real, quita-fondo interactivo (cuentagotas), encuadre libre y múltiples materiales/escenarios.

3. **PaintStroke 3D (`Pintura en Caballete`)**
   - Pintura 3D progresiva sobre caballete guiada por error residual y corte en bordes (Óleo Impasto, Acuarela, Acrílico, Carboncillo/Sepia).
   - Flujo continuo `0% → 100%` y vista previa directa del resultado pictórico final.

4. **SoundFunc (`Funciones Musicales`)**
   - Convierte presets, audio MP3/WAV, archivos MIDI, clips de YouTube o fórmulas libres (`piecewise`, derivadas y modulaciones) en curvas cartesianas animadas y audio sintetizado/mezclado en tiempo real.
   - Editor Piano Roll interactivo, resaltado en vivo de la rama activa y exportación a WAV 48 kHz o video 1080p.

## Capacidades compartidas

- **Portal tipo galería**: descripción e ilustración animada en vivo de cada estudio, drag & drop directo desde el inicio, y barra superior para saltar entre estudios sin perder cada sesión.
- **Envío entre estudios**: botón `Enviar imagen a ↗` para reutilizar la imagen activa en cualquiera de los otros motores.
- **Tema unificado**: `Auto / Claro / Oscuro`.
- **Formatos y exportación**: `9:16` (1080×1920), `1:1` (1080×1080) y `16:9` (1920×1080) en **MP4 (H.264 + AAC)**, **MOV QuickTime**, **WebM** y **PNG**.

## Cómo ejecutar

### Modo desarrollo (Vite)
```bash
cd frontend
npm install
npm run dev
```
Abre `http://localhost:5198/` en tu navegador.

### Compilar versión portable (`index.html`)
```bash
cd frontend
npm run build
```

### Lanzador rápido local (Python)
```bash
python3 iniciar.py
```
O abre directamente `Abrir_PrismStudio.command` / `index.html`.

> **Personalizar nombre/marca**: edita `STUDIO_BRAND` en `frontend/src/config/brand.ts`.
