# Herramientas de captura (auditoría R2)

Reproducen las capturas de `../capturas/`. Sin dependencias nuevas (Node 22 y Chrome instalados). Solo lectura:
el servidor responde 405 a todo lo que no sea GET y todos los datos son ficticios.

1. `npx vite build --config vite.config.ts --outDir <carpeta-temporal> --emptyOutDir` (compila la interfaz actual sin tocar `dist/`).
2. `node mock.mjs <carpeta-temporal> 5180` (sirve el build con datos ficticios en 127.0.0.1).
3. Con `cdp.mjs` en la misma carpeta: `node matrix.mjs` (33 páginas completas + métricas) y `node run4.mjs` (interacciones),
   `run5.mjs` / `run6.mjs` (mediciones de distancia y tamaños de campo). Crean `./shots` y `./chrome-profile`.

No ejecutar en producción sin necesidad: usan unos segundos de CPU. No incluyen credenciales.

Clip de ejemplo para la vista previa (ffmpeg): `ffmpeg -f lavfi -i color=c=0x3a3a3a:s=360x640:d=2:r=24 -pix_fmt yuv420p placeholder/clip.mp4`
(carpeta `placeholder/` junto a `mock.mjs`).
