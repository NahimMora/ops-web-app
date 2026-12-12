import { launch } from "./cdp.mjs";
const b = await launch(); const out = {};
await b.viewport(390, 844, true);
await b.goto("http://127.0.0.1:5180/");
const tab = async (i) => { await b.ev(`document.querySelectorAll('nav button')[${i}].click()`); await b.sleep(800); };
for (const [i,n] of [[3,'manual'],[5,'videos'],[2,'preparadas']]) { await tab(i);
 out[n] = await b.ev(`(()=>{const f=[...document.querySelectorAll('main input:not([type=checkbox]):not([type=file]),main textarea,main select')];const s={};f.forEach(e=>{const k=getComputedStyle(e).fontSize;s[k]=(s[k]||0)+1});return {fields:f.length,fontSizes:s}})()`); }
await tab(0);
out.sidebarOnMobile = await b.ev(`(()=>{const a=document.querySelector('aside');const r=a.getBoundingClientRect();return {left:Math.round(r.left),w:Math.round(r.width)}})()`);
out.stickyAlertBg = await b.ev(`getComputedStyle(document.querySelector('.ops-alert-stack .alert, .alert.warning')||document.body).backgroundColor`);
console.log(JSON.stringify(out)); await b.close();
