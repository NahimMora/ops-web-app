import fs from "node:fs";
import { launch } from "./cdp.mjs";
const names = ["resumen","scrapers","preparadas","manual","wordpress","videos","automatizacion","cola","notificaciones","auditoria","seguridad"];
const vps = [["390",390,844,true],["768",768,1024,true],["1440",1440,900,false]];
const b = await launch();
const metrics = {};
const probe = `(() => {
  const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width>0 && r.height>0 && s.visibility!=='hidden' && s.display!=='none'; };
  const inter = [...document.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea,[role=button]')].filter(vis);
  const small = inter.filter(e => { const r=e.getBoundingClientRect(); return r.height<44 || r.width<44; });
  const smallBox = inter.filter(e => { const r=e.getBoundingClientRect(); return r.height<32; });
  const fs = {}; let tiny=0, textEls=0;
  [...document.querySelectorAll('main *, aside *, header *')].forEach(e => { if (!vis(e)) return; const has=[...e.childNodes].some(n=>n.nodeType===3 && n.textContent.trim()); if(!has) return; textEls++; const f=parseFloat(getComputedStyle(e).fontSize); fs[f]=(fs[f]||0)+1; if (f<12) tiny++; });
  const over = [...document.querySelectorAll('main *')].filter(e => vis(e) && e.getBoundingClientRect().right > innerWidth+1).length;
  return { innerWidth, docScrollWidth: document.documentElement.scrollWidth, hOverflow: document.documentElement.scrollWidth>innerWidth+1, pageHeight: document.documentElement.scrollHeight, interactive: inter.length, under44: small.length, under32h: smallBox.length, textEls, tinyUnder12: tiny, fontSizes: fs, elementsPastRightEdge: over };
})()`;
for (const [label, w, h, mobile] of vps) {
  await b.viewport(w, h, mobile);
  await b.goto("http://127.0.0.1:5180/");
  metrics[label] = {};
  for (let i = 0; i < names.length; i++) {
    await b.ev(`document.querySelectorAll('nav button')[${i}].click()`);
    await b.sleep(900);
    await b.ev(`window.scrollTo(0,0)`);
    metrics[label][names[i]] = await b.ev(probe);
    await b.shot(`${label}-${String(i+1).padStart(2,"0")}-${names[i]}`, true);
  }
}
fs.writeFileSync("metrics.json", JSON.stringify(metrics, null, 1));
await b.close();
console.log("ok");
