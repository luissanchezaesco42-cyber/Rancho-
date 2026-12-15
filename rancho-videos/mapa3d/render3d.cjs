// uso: node render3d.cjs stills   |   node render3d.cjs video <segundos> <fps>
const {chromium}=require('playwright'); const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'..'); const MT={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.png':'image/png','.ttf':'font/ttf'};
const srv=http.createServer((req,res)=>{const u=decodeURIComponent(req.url.split('?')[0]);const f=path.join(ROOT,u);if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end()}res.writeHead(200,{'Content-Type':MT[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res)});
(async()=>{
  await new Promise(r=>srv.listen(0,'127.0.0.1',r)); const port=srv.address().port;
  const mode=process.argv[2]||'stills'; const dsf=mode==='stills'?2:(parseFloat(process.argv[5])||1);
  const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl']});
  const ctx=await browser.newContext({viewport:{width:1080,height:1920},deviceScaleFactor:dsf}); const page=await ctx.newPage();
  page.on('console',m=>{if(m.type()==='error')console.log('console:',m.text())}); page.on('pageerror',e=>console.log('pageerror:',e.message));
  await page.goto(`http://127.0.0.1:${port}/mapa3d/viewer.html`); await page.waitForFunction('window.READY===true',{timeout:180000});
  if(mode==='stills'){
    const S=[['mapa3d_a',{az:-14,el:54,dist:5900,tz:-20,grow:5}],['mapa3d_b',{az:32,el:42,dist:6100,grow:5}],['mapa3d_c',{az:-10,el:50,dist:2300,tx:-200,tz:-700,grow:5,legend:false,chip:'BARRANQUILLA · EN 3D'}]];
    for(const [n,o] of S){await page.evaluate(([t,o])=>window.frame(t,o),[5,o]);await page.screenshot({path:path.join(__dirname,n+'.png')});console.log('ok',n)}
  } else {
    const secs=parseFloat(process.argv[3])||8,fps=parseFloat(process.argv[4])||30,N=Math.round(secs*fps); fs.mkdirSync(path.join(__dirname,'frames'),{recursive:true});
    const t0=Date.now();
    for(let i=0;i<N;i++){await page.evaluate(([t,o])=>window.frame(t,o),[i/fps,{dur:secs}]);await page.screenshot({path:path.join(__dirname,'frames',`f${String(i).padStart(4,'0')}.png`)});if(i%15==0)console.log(i,N,((Date.now()-t0)/1000).toFixed(0)+'s')}
  }
  await browser.close();srv.close();
})().catch(e=>{console.error(e);process.exit(1)});
