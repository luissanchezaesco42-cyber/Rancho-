// uso: node render.cjs still t1 t2 ...  |  node render.cjs range ini fin [dsf]   (cuadros f3d/fNNNNN.jpg, 30 fps)
const {chromium}=require('playwright'); const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'..'); const MT={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.png':'image/png','.ttf':'font/ttf'};
const srv=http.createServer((req,res)=>{const u=decodeURIComponent(req.url.split('?')[0]);const f=path.join(ROOT,u);if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end()}res.writeHead(200,{'Content-Type':MT[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'});fs.createReadStream(f).pipe(res)});
(async()=>{
  await new Promise(r=>srv.listen(0,'127.0.0.1',r)); const port=srv.address().port; const mode=process.argv[2];
  const dsf=mode==='range'?(parseFloat(process.argv[5])||1):1;
  const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl']});
  const ctx=await browser.newContext({viewport:{width:1080,height:1920},deviceScaleFactor:dsf}); const page=await ctx.newPage();
  page.on('console',m=>{if(m.type()==='error')console.log('console:',m.text())}); page.on('pageerror',e=>console.log('pageerror:',e.message));
  await page.goto(`http://127.0.0.1:${port}/regiones3d/viewer.html`); await page.waitForFunction('window.READY===true',{timeout:240000});
  if(mode==='still'){ for(const a of process.argv.slice(3)){const t=parseFloat(a);await page.evaluate(t=>window.frame(t),t);await page.screenshot({path:path.join(__dirname,'still_'+a+'.png')});console.log('ok',a)} }
  else { const i0=parseInt(process.argv[3]),i1=parseInt(process.argv[4]); fs.mkdirSync(path.join(__dirname,'f3d'),{recursive:true}); const t0=Date.now();
    for(let i=i0;i<i1;i++){await page.evaluate(t=>window.frame(t),i/30);await page.screenshot({path:path.join(__dirname,'f3d','f'+String(i).padStart(5,'0')+'.jpg'),type:'jpeg',quality:93});if((i-i0)%30==0)console.log(i,i1,((Date.now()-t0)/1000).toFixed(0)+'s')} }
  await browser.close();srv.close();
})().catch(e=>{console.error(e);process.exit(1)});
