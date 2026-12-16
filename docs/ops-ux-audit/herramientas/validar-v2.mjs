// Validación visual de Ops V2: 5 anchos x todas las secciones. Datos ficticios (mock.mjs), solo lectura.
// Uso: node validar-v2.mjs <carpeta-salida> [puerto]
import fs from "node:fs";
import { launch } from "./cdp.mjs";
const out = process.argv[2] ?? "./shots-v2"; const port = process.argv[3] ?? "5180";
fs.mkdirSync(out, { recursive: true });
const widths = [[320, 640, true], [390, 844, true], [430, 932, true], [768, 1024, true], [1440, 900, false]];
const places = ["inicio", "videos", "videos/~v-1007", "videos/~v-1008", "videos/nuevo", "noticias/encontradas", "noticias/preparadas", "noticias/preparadas/~https%3A%2F%2Fmedio.ejemplo.test%2Fnota-1", "noticias/publicadas", "noticias/nueva", "instagram", "instagram/pendientes", "mas", "mas/trabajos", "mas/avisos", "mas/estado", "mas/mantenimiento", "mas/auditoria", "mas/cuenta"];
const probe = `(() => {
  const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width>0 && r.height>0 && s.visibility!=='hidden' && s.display!=='none'; };
  const inter = [...document.querySelectorAll('button,a[href],input:not([type=hidden]):not([type=file]),select,textarea,summary')].filter(vis);
  const small = inter.filter(e => { if (e.classList.contains('link') || e.classList.contains('skip-link')) return false; const box = (e.matches('input[type=checkbox],input[type=radio]') && e.closest('label')) || e; const r=box.getBoundingClientRect(); return r.height<43.5; }).map(e => (e.textContent||e.getAttribute('aria-label')||e.tagName).trim().slice(0,24));
  let tiny = 0; [...document.querySelectorAll('main *, header *, aside *')].forEach(e => { if (!vis(e)) return; if (![...e.childNodes].some(n=>n.nodeType===3 && n.textContent.trim())) return; if (parseFloat(getComputedStyle(e).fontSize) < 12) tiny++; });
  return { hOverflow: document.documentElement.scrollWidth > innerWidth + 1, scrollWidth: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight, smallTargets: small.length, smallSample: small.slice(0,6), tinyText: tiny, fonts: [...document.fonts].filter(f=>f.status==='loaded').map(f=>f.family+' '+f.weight) };
})()`;
const b = await launch(out); const metrics = {};
for (const [w, h, mobile] of widths) {
  await b.viewport(w, h, mobile); metrics[w] = {};
  await b.goto(`http://127.0.0.1:${port}/#/inicio`);
  for (const place of places) {
    await b.ev(`location.hash = '#/${place}'`); await b.sleep(400);
    await b.ev("window.scrollTo(0,0)"); await b.sleep(120);
    metrics[w][place] = await b.ev(probe);
    const name = `${w}-${place.replace(/[/~%]+/g, "-").slice(0, 60)}`;
    await b.shot(name);
    await b.shot(name + "-full", true);
    if (place === "videos/nuevo") {
      await b.ev("document.querySelector('.sheet .segmented button:last-child').click()");
      await b.sleep(180);
      await b.shot(w + "-archivo");
    }
  }
}
fs.writeFileSync(`${out}/metricas.json`, JSON.stringify(metrics, null, 1));
await b.close();
console.log("ok");
