// Capturas puntuales de viewport (y página completa con --full). Uso: node capturar.mjs <puerto> <ancho>x<alto>[,..] <lugar>[,..] [--full]
// Las imágenes quedan en ./shots (relativo a la carpeta actual). Datos ficticios de mock.mjs; solo lectura.
import fs from "node:fs";
import { launch } from "./cdp.mjs";
const [port, sizes, places] = process.argv.slice(2); const full = process.argv.includes("--full");
fs.mkdirSync("./shots", { recursive: true });
const b = await launch();
for (const size of sizes.split(",")) {
  const [w, h] = size.split("x").map(Number); const mobile = w < 1024;
  await b.viewport(w, h, mobile); await b.goto(`http://127.0.0.1:${port}/#/inicio`); await b.sleep(1200);
  for (const place of places.split(",")) {
    const [hash, script] = place.split("!");
    await b.ev(`location.hash = '#/${hash}'`); await b.sleep(1000);
    if (script) { await b.ev(script); await b.sleep(700); }
    const name = `${w}-${hash.replaceAll("/", "-")}${script ? "-x" : ""}`;
    await b.shot(name, false); if (full) await b.shot(`${name}-full`, true);
  }
}
await b.close(); console.log("ok");
