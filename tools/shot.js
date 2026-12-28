// Прогон игры без экрана: node tools/shot.js <сценарий.js> [порт] [ширина] [высота]. Картинки падают в папку OUT (или рядом со сценарием).
// LOW=1: снимать как на слабом телефоне. CLAUDE=1: как внутри артефакта claude.ai (для папки dist из build-artifact.mjs).
// Время в игре идёт только внутри sim(). Сценарий: module.exports = async ({ p, snap, sim, travel }) => { await p.evaluate(() => enter()); await sim(1); await snap('start'); }
const {chromium}=require('playwright');
(async()=>{const [,,file,port='8099',W='400',H='800']=process.argv;const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:+W,height:+H}});
p.on('console',m=>{if(['error','warning'].includes(m.type()))console.log(m.type(),m.text().slice(0,1200))});let broken,err;p.on('pageerror',e=>{err=1;console.log('ОШИБКА',e.message,e.stack);broken?.()});p.on('response',r=>r.status()>399&&console.log(r.status(),r.url()));
if(process.env.CLAUDE)await p.addInitScript(()=>{window.claude={}});
await p.addInitScript(()=>{const r=window.requestAnimationFrame.bind(window);window.__raf=r;window.requestAnimationFrame=f=>f.name==='frame'?0:r(f)});
await p.goto('http://localhost:'+port+'/?dev');const t0=Date.now();
await Promise.race([p.waitForFunction('window.G&&(G.ready||G.failed)',null,{timeout:45000,polling:150}).catch(e=>console.log('timeout')),new Promise(r=>{broken=()=>setTimeout(r,300);if(err)broken()})]);if(await p.evaluate('!window.G||!G.ready')){console.log('НЕ ЗАПУСТИЛАСЬ');process.exit(1)}broken=null;console.log('boot',Date.now()-t0);
const dir=process.env.OUT||require('path').dirname(require('path').resolve(file));
const snap=async(n)=>{const t=Date.now();await p.evaluate(l=>{G.low=l;G.renderer.info.reset();G.render()},!!process.env.LOW);await p.screenshot({path:dir+'/'+n+'.png'});console.log(n,Date.now()-t,'мс',await p.evaluate(()=>{G.renderer.info.autoReset=false;G.renderer.info.reset();G.render();const i=G.renderer.info.render;G.renderer.info.autoReset=true;return i.calls+' вызовов '+Math.round(i.triangles/1000)+'k тр.'}))};
const sim=(s,fps=30)=>p.evaluate(([s,fps])=>{for(let i=0;i<s*fps;i++)G.step(1/fps)},[s,fps]);
const travel=(id,at)=>p.evaluate(([id,at])=>G.travel(id,at),[id,at]);
await require(require('path').resolve(file))({p,snap,sim,travel});await b.close()})().catch(e=>{console.error(e);process.exit(1)})
