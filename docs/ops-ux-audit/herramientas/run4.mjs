import fs from "node:fs";
import { launch } from "./cdp.mjs";
const b = await launch();
const out = {};
const tab = async (i) => { await b.ev(`document.querySelectorAll('nav button')[${i}].click()`); await b.sleep(800); await b.ev("window.scrollTo(0,0)"); };
const clickText = (t, sel='main button') => b.ev(`(() => { const e=[...document.querySelectorAll('${sel}')].find(x=>x.textContent.trim().startsWith(${JSON.stringify(t)})); if(!e) return false; e.click(); return true; })()`);
const rect = (sel) => b.ev(`(() => { const e=document.querySelector(${JSON.stringify(sel)}); if(!e) return null; const r=e.getBoundingClientRect(); return {w:r.width,h:r.height,top:r.top}; })()`);

// ---- MOVIL 390
await b.viewport(390, 844, true);
await b.goto("http://127.0.0.1:5180/");
await b.shot("m01-resumen-pliegue");
await b.ev(`document.querySelector('.mobile-menu').click()`); await b.sleep(500);
await b.shot("m02-menu-abierto");
out.menu = await b.ev(`[...document.querySelectorAll('aside nav button')].map(e=>{const r=e.getBoundingClientRect();return Math.round(r.height)}).slice(0,3)`);
await b.ev(`document.querySelector('.mobile-close').click()`); await b.sleep(300);

await tab(2); await b.shot("m03-preparadas-pliegue");
await b.ev(`document.querySelectorAll('.article-select')[0].click()`); await b.sleep(300);
await b.ev(`window.scrollTo(0,0)`);
out.publishBtnTopAfterSelect = await b.ev(`(()=>{const e=[...document.querySelectorAll('main button')].find(x=>x.textContent.includes('Revisar y publicar'));const r=e.getBoundingClientRect();return {top:Math.round(r.top+scrollY),h:Math.round(r.height)}})()`);
await clickText("Revisar y publicar"); await b.sleep(600);
await b.shot("m04-preparadas-revision-publicacion");
out.modal = await b.ev(`(()=>{const m=document.querySelector('[role=dialog],.modal,.review-modal,.modal-backdrop');return m?{cls:m.className,role:m.getAttribute('role'),aria:m.getAttribute('aria-modal')}:null})()`);
await b.ev(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`); await b.sleep(300);
out.modalAfterEscape = await b.ev(`!!document.querySelector('.modal-backdrop,.review-modal,[role=dialog]')`);

// Videos: editor de tarjeta con teclado simulado
await b.goto("http://127.0.0.1:5180/"); await tab(5);
await b.ev(`document.querySelectorAll('.video-card')[0].scrollIntoView()`); await b.sleep(300);
await b.shot("m05-videos-tarjeta");
await b.viewport(390, 520, true); // viewport recortado = teclado virtual abierto (simulación)
await b.ev(`const i=document.querySelector('.video-card input:not([type=checkbox])'); i.focus(); i.scrollIntoView({block:'center'})`); await b.sleep(400);
await b.shot("m06-videos-titulo-teclado-simulado");
out.videoTitle = await b.ev(`(()=>{const i=document.querySelector('.video-card input:not([type=checkbox])');const r=i.getBoundingClientRect();return {tag:i.tagName,w:Math.round(r.width),h:Math.round(r.height),valueLen:i.value.length,scrollW:i.scrollWidth,clientW:i.clientWidth}})()`);
await b.ev(`const t=document.querySelector('.video-card textarea'); t.focus(); t.scrollIntoView({block:'center'})`); await b.sleep(400);
await b.shot("m07-videos-caption-teclado-simulado");
out.videoCaption = await b.ev(`(()=>{const t=document.querySelector('.video-card textarea');const r=t.getBoundingClientRect();return {w:Math.round(r.width),h:Math.round(r.height),rows:t.rows,visibleOfViewport:Math.round(r.height/innerHeight*100)+'%'}})()`);
await b.viewport(390, 844, true);

// Manual: formulario
await b.goto("http://127.0.0.1:5180/"); await tab(3); await b.shot("m08-manual-pliegue");
await b.viewport(390, 520, true);
await b.ev(`const i=document.querySelector('main input[type=text],main input:not([type])'); i&&(i.focus(), i.scrollIntoView({block:'center'}))`); await b.sleep(400);
await b.shot("m09-manual-titulo-teclado-simulado");
await b.viewport(390, 844, true);

// Cola + detalle
await b.goto("http://127.0.0.1:5180/"); await tab(7); await b.shot("m10-cola-pliegue");
await b.ev(`document.querySelectorAll('tbody tr')[2].click()`); await b.sleep(600); await b.shot("m11-cola-detalle");
out.cmdModal = await b.ev(`(()=>{const m=document.querySelector('[role=dialog]');return {dialog:!!m}})()`);
await b.goto("http://127.0.0.1:5180/"); await tab(8); await b.shot("m12-notificaciones");
await tab(6); await b.shot("m13-automatizacion-pliegue");
await tab(4); await b.shot("m14-wordpress-pliegue");
await tab(1); await b.shot("m15-scrapers-pliegue");

// ---- TABLET 768
await b.viewport(768, 1024, true);
await b.goto("http://127.0.0.1:5180/"); await tab(5); await b.shot("t01-videos-pliegue");
await tab(2); await b.shot("t02-preparadas-pliegue");
await b.ev(`document.querySelector('.mobile-menu').click()`); await b.sleep(400); await b.shot("t03-menu-abierto");

// ---- ESCRITORIO 1440
await b.viewport(1440, 900, false);
await b.goto("http://127.0.0.1:5180/"); await tab(2); await b.ev(`document.querySelectorAll('.article-select')[0].click()`); await b.sleep(300);
await clickText("Revisar y publicar"); await b.sleep(600); await b.shot("d01-preparadas-revision");
await b.goto("http://127.0.0.1:5180/"); await tab(5); await b.shot("d02-videos-pliegue");
await b.ev(`document.querySelectorAll('.video-card')[3].scrollIntoView()`); await b.sleep(300); await b.shot("d03-videos-parcial");
await tab(7); await b.ev(`document.querySelectorAll('tbody tr')[2].click()`); await b.sleep(600); await b.shot("d04-cola-detalle");
await tab(6); await b.shot("d05-automatizacion");
fs.writeFileSync("interaction.json", JSON.stringify(out, null, 1));
await b.close(); console.log(JSON.stringify(out,null,1));
