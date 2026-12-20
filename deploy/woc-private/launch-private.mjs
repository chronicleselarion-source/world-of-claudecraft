// Test realm only. Keeps the upstream game and both HTTP/WS endpoints private.
import {spawn} from 'node:child_process';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createServer,request} from 'node:http';
import {connect} from 'node:net';

const port=Number(process.env.PORT??10000), inner=18787;
const pass=process.env.WOC_TEST_ACCESS;
const local=process.env.WOC_LOCAL_TEST==='1';
if(!pass||pass.length<16||port===inner||(!local&&!process.env.RENDER_EXTERNAL_URL)){
  throw new Error('Provide WOC_TEST_ACCESS (16+ characters), a valid external origin and distinct ports');
}
const origin=local?`http://127.0.0.1:${port}`:new URL(process.env.RENDER_EXTERNAL_URL).origin;
const child=spawn(process.execPath,['dist-server/server.cjs'],{stdio:'inherit',env:{...process.env,PORT:String(inner),PUBLIC_ORIGIN:origin,HOST:'127.0.0.1',REQUIRE_WEB_LOGIN:'1'}});
child.on('exit',code=>process.exit(code??1));
const sessions=new Map(), limit=new Map();
const ttl=4*3600*1000;
const cookieName=local?'woc-test':'__Host-woc-test';
const cookie=(r)=>String(r.headers.cookie??'').split(';').map(s=>s.trim()).find(s=>s.startsWith(cookieName+'='))?.slice(cookieName.length+1);
const auth=r=>(sessions.get(cookie(r))??0)>Date.now();
// Chrome's installer fetches these public presentation assets without the
// invite cookie. Keep the allowlist exact; HTML, API, and WebSockets stay gated.
const installAssets = new Map([
 ['/manifest.webmanifest','application/manifest+json'],
 ['/icon-192.png','image/png'],
 ['/icon-512.png','image/png'],
 ['/apple-touch-icon.png','image/png'],
].map(([path,type])=>[path,{type,body:readFileSync(new URL('../../public'+path,import.meta.url))}]));
const page='<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>World of Claudecraft – приватний тест</title><link rel="manifest" href="/manifest.webmanifest"><link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><meta name="theme-color" content="#161c23"><style>body{background:#161c23;color:#f5e5bb;font:18px system-ui;margin:12vh auto;padding:24px;max-width:440px}input,button{box-sizing:border-box;font:inherit;width:100%;margin-top:12px;padding:13px;border-radius:8px}button{background:#e8c178;border:0;color:#231708}h1{line-height:1.1}</style><h1>World of Claudecraft</h1><p>Приватний тестовий сервер.</p><form method=post action="/__private"><label>Код доступу<input type=password name=code required maxlength=120 autocomplete=current-password></label><button>Увійти</button></form>';
function clearCookies(headers){
 const c=String(headers.cookie??'').split(';').map(s=>s.trim()).filter(s=>!s.startsWith(cookieName+'=')).join('; ');
 if(c)headers.cookie=c;else delete headers.cookie;
}
function health(res){
 const q=request({host:'127.0.0.1',port:inner,path:'/livez',method:'GET',timeout:2000},s=>{s.resume();res.writeHead(s.statusCode===200?200:503,{'Cache-Control':'no-store'});res.end(s.statusCode===200?'ready':'starting');});
 q.on('timeout',()=>q.destroy());q.on('error',()=>{if(!res.headersSent)res.writeHead(503);res.end('starting');});q.end();
}
const server=createServer(async(r,res)=>{
 const path=(r.url??'').split('?')[0];
 if(path==='/__woc_ready')return health(res);
 const asset=installAssets.get(path);
 if(asset&&(r.method==='GET'||r.method==='HEAD')){
  res.writeHead(200,{'Content-Type':asset.type,'Content-Length':asset.body.length,'Cache-Control':'public, max-age=300','X-Content-Type-Options':'nosniff'});
  return res.end(r.method==='HEAD'?undefined:asset.body);
 }
 if(path==='/__private'&&r.method==='POST'){
  const key=(String(r.headers['x-forwarded-for']??'').split(',').at(-1)?.trim()||r.socket.remoteAddress);
  const ts=Date.now(); let entry=limit.get(key);
  if(!entry||entry.until<ts){entry={until:ts+60_000,count:0};if(limit.size>2500)limit.clear();limit.set(key,entry);}
  if(++entry.count>10||r.headers.origin!==origin||!String(r.headers['content-type']??'').startsWith('application/x-www-form-urlencoded')){res.writeHead(403);return res.end();}
  let bytes='';for await(const chunk of r){bytes+=chunk;if(bytes.length>640){res.writeHead(413);return res.end();}}
  const code=Buffer.from(new URLSearchParams(bytes).get('code')??''),expected=Buffer.from(pass);
  if(code.length!==expected.length||!timingSafeEqual(code,expected)){res.writeHead(403,{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store'});return res.end(page+'<p>Невірний код.</p>');}
  const sid=randomBytes(32).toString('base64url');
  for(const [id,expiry] of sessions)if(expiry<ts)sessions.delete(id);
  if(sessions.size>=500){res.writeHead(503);return res.end();}
  sessions.set(sid,ts+ttl);
  res.writeHead(303,{'Location':'/','Set-Cookie':`${cookieName}=${sid}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${ttl/1000}${local?'':'; Secure'}`,'Cache-Control':'no-store'});
  return res.end();
 }
 if(!auth(r)){
  res.writeHead(path==='/'&&r.method==='GET'?200:401,{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex'});
  return res.end(page);
 }
 const headers={...r.headers};clearCookies(headers);
 const upstream=request({host:'127.0.0.1',port:inner,method:r.method,path:r.url,headers},s=>{res.writeHead(s.statusCode??502,s.headers);s.pipe(res);});
 upstream.on('error',()=>{if(!res.headersSent)res.writeHead(502);res.end('Game still starting');});r.pipe(upstream);
});
server.on('upgrade',(r,socket,head)=>{
 if(!auth(r)||r.headers.origin!==origin){socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');return;}
 const upstream=connect(inner,'127.0.0.1',()=>{
  const header={...r.headers};clearCookies(header);
  upstream.write(`GET ${r.url} HTTP/1.1\r\n`+Object.entries(header).flatMap(([k,v])=>Array.isArray(v)?v.map(i=>k+': '+i):[k+': '+v]).join('\r\n')+'\r\n\r\n');
  if(head.length)upstream.write(head);
  upstream.pipe(socket);socket.pipe(upstream);
 });
 upstream.on('error',()=>socket.destroy());socket.on('error',()=>upstream.destroy());
 upstream.on('close',()=>socket.destroy());socket.on('close',()=>upstream.destroy());
});
const stop=()=>{server.close();child.kill('SIGTERM');};
process.on('SIGTERM',stop);process.on('SIGINT',stop);
server.listen(port,'0.0.0.0');
