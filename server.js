// Servidor local sin dependencias: node server.js
const http=require('http'),fs=require('fs'),os=require('os'),path=require('path');
const PORT=process.env.PORT||3000;
let open=false,winner=null;
const clients=new Set(); // {res,role}
const send=(res,o)=>res.write('data: '+JSON.stringify(o)+'\n\n');
const all=o=>clients.forEach(c=>send(c.res,o));
const presence=()=>({type:'presence',azul:[...clients].some(c=>c.role==='azul'),rojo:[...clients].some(c=>c.role==='rojo')});
const ips=()=>Object.values(os.networkInterfaces()).flat().filter(i=>i.family==='IPv4'&&!i.internal).map(i=>i.address);
const file=(res,f)=>fs.readFile(path.join(__dirname,f),(e,d)=>{if(e){res.writeHead(404).end('No encontrado');return}res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(d)});
http.createServer((req,res)=>{
  const u=new URL(req.url,'http://x');
  if(u.pathname==='/events'){
    res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache',Connection:'keep-alive'});
    const c={res,role:u.searchParams.get('role')||'host'};clients.add(c);
    send(res,{type:'state',open,winner});all(presence());
    req.on('close',()=>{clients.delete(c);all(presence())});return;
  }
  if(u.pathname==='/info'){res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({port:PORT,ips:ips()}));return}
  if(req.method==='POST'&&u.pathname==='/open'){open=true;winner=null;all({type:'state',open,winner});res.end('ok');return}
  if(req.method==='POST'&&u.pathname==='/close'){open=false;all({type:'state',open,winner});res.end('ok');return}
  if(req.method==='POST'&&u.pathname==='/buzz'){
    const t=+u.searchParams.get('team');
    if(open&&winner===null&&(t===0||t===1)){winner=t;open=false;all({type:'buzz',team:t});res.end('first')}
    else res.end('late');return;
  }
  if(u.pathname==='/azul'||u.pathname==='/rojo')return file(res,'phone.html');
  if(u.pathname==='/'||u.pathname==='/index.html')return file(res,'index.html');
  res.writeHead(404).end('No encontrado');
}).listen(PORT,'0.0.0.0',()=>{
  console.log('\n💯 100 Latinos Ligeros\n');
  console.log('Pantalla principal (laptop / TV):  http://localhost:'+PORT);
  ips().forEach(ip=>{console.log('\nCelular 1 (AZUL):  http://'+ip+':'+PORT+'/azul');console.log('Celular 2 (ROJO):  http://'+ip+':'+PORT+'/rojo')});
  console.log('\nTodos deben estar en el mismo wifi.\n');
});
