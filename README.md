# Prism Studio

Suite web unificada que reúne once motores independientes de visualización procedural, simulación física 3D, efectos ASCII/shader y síntesis audio-matemática 100% en el navegador, con galería interactiva, sesiones separadas y transferencia directa de imágenes entre los estudios visuales.

## Estudios incluidos

### Motores base y audio
1. **Fourier Studio (`FFT & Epiciclos`)** — Vectorización de contornos + FFT 2D, epiciclos multibrazo, `Simulación π`, laboratorio de ondas 1D y fórmula matemática en vivo.
2. **PixelCut 3D (`Corte Exponencial`)** — Subdivisión 3D `1 → … → 16,384` bloques con cuchillo animado, materiales PBR, quita-fondo por cuentagotas y audio ASMR sintético.
3. **PaintStroke 3D (`Pintura en Caballete`)** — Pintura 3D progresiva guiada por error residual (Óleo Impasto, Acuarela, Acrílico, Carboncillo/Sepia) con flujo continuo `0% → 100%`.
4. **MacroMural 3D (`Ciudad en Cerros`)** — Proyección de imágenes como macromural arquitectónico sobre ladera urbana 3D.
5. **SoundFunc (`Funciones Musicales`)** — Convierte presets, audio MP3/WAV, MIDI, clips de YouTube (en modo local con `iniciar.py`) o fórmulas libres en curvas cartesianas animadas y audio sintetizado/mezclado con Piano Roll.

### Laboratorios procedurales y mosaicos
6. **StringArt (`Hilorama`)** — Solver voraz de cuerdas sobre bastidor rectangular adaptativo o circular.
7. **DiceMosaic (`Mosaico de Dados`)** — Hasta 18,000 dados SDF con modo dual B/N de 12 tonos y dithering serpentino adaptativo.
8. **RubikMosaic (`Cubos 3D`)** — Mosaico cuadrado de cubos Rubik 3×3 reales con paleta adaptativa de 6 caras.
9. **DominoMosaic (`Efecto Dominó`)** — Cascada física en 3 actos sobre duela de maple con divisor piramidal y mosaico denso.
10. **MatrixASCII (`105 Efectos`)** — Galería buscable de 105 efectos ASCII, semitonos, terminal CRT y postprocesado en tiempo real.
11. **FluidReveal (`Fluidos 2D`)** — Simulación de fluidos Navier-Stokes/curl a pantalla completa con advección cromática.

## Capacidades compartidas

- **Hub editorial y Launch Dock**: acceso rápido a los 11 estudios, vistas previas fieles al resultado final, drag & drop / Ctrl+V / URL directo desde el inicio e indicadores de sesión activa.
- **Inspector unificado**: barra lateral fija de 348 px con riel de 4 vistas (`Fuente | Motor | Escena | Export`), matriz de exportación `2×2` y HUD móvil sin solapamientos.
- **Envío entre estudios**: botón `Enviar imagen a ↗` para reutilizar la imagen activa en cualquier otro motor visual.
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
