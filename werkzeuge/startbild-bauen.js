// Startbilder (splash.png) der Android-App: Logo auf Petrol, Größen aus den vorhandenen Dateien.
// Aufruf: node werkzeuge/startbild-bauen.js (Chrome über ZT_CHROME, Playwright-Core nötig)
const fs=require('fs'),path=require('path');const {chromium}=(()=>{try{return require('playwright')}catch(e){return require('playwright-core')}})();
(async()=>{const b=await chromium.launch(process.env.ZT_CHROME?{executablePath:process.env.ZT_CHROME}:{});const p=await b.newPage();
const res='android/app/src/main/res';
for(const d of fs.readdirSync(res).filter(x=>x.startsWith('drawable'))){const f=path.join(res,d,'splash.png');if(!fs.existsSync(f))continue;
const buf=fs.readFileSync(f);const w=buf.readUInt32BE(16),h=buf.readUInt32BE(20);const s=Math.round(Math.min(w,h)*0.35);
await p.setViewportSize({width:w,height:h});
await p.setContent('<html><body style="margin:0;width:'+w+'px;height:'+h+'px;background:#0e3b4b;display:grid;place-items:center"><svg width="'+s+'" height="'+s+'" viewBox="0 0 48 48"><path d="M5 38a19 19 0 0 1 38 0" fill="none" stroke="#8fd0de" stroke-width="3" stroke-linecap="round"/><path d="M8 38l7.5-7 4.5 3.5 5-5 5.5 4.5 3-2 7.5 6z" fill="#7fbf98"/><path d="M24 9Q25.4 17.6 31.5 19 25.4 20.4 24 27.5 22.6 20.4 16.5 19 22.6 17.6 24 9z" fill="#f2c75e"/></svg></body></html>');
await p.screenshot({path:f});console.log(f,w,h);}
await b.close();})();
