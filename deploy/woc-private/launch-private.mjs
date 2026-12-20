// Expose the game's normal account entry point; the inner game server binds loopback.
import {spawn} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {createServer,request} from 'node:http';
import {connect} from 'node:net';

const port=Number(process.env.PORT??10000), inner=18787;
const local=process.env.WOC_LOCAL_TEST==='1';
if(port===inner||(!local&&!process.env.RENDER_EXTERNAL_URL)){
  throw new Error('Provide a valid external origin and distinct ports');
}
const origin=local?`http://127.0.0.1:${port}`:new URL(process.env.RENDER_EXTERNAL_URL).origin;
const child=spawn(process.execPath,['dist-server/server.cjs'],{stdio:'inherit',env:{...process.env,PORT:String(inner),PUBLIC_ORIGIN:origin,HOST:'127.0.0.1',REQUIRE_WEB_LOGIN:'1'}});
child.on('exit',code=>process.exit(code??1));
// The normal game account is the only player login. Discard legacy gate cookies.
const cookieName=local?'woc-test':'__Host-woc-test';
// Keep the manifest and icons available to Chrome's installer.
const installAssets = new Map([
 ['/manifest.webmanifest','application/manifest+json'],
 ['/icon-192.png','image/png'],
 ['/icon-512.png','image/png'],
 ['/apple-touch-icon.png','image/png'],
].map(([path,type])=>[path,{type,body:readFileSync(new URL('../../public'+path,import.meta.url))}]));
function clearCookies(headers){
 const c=String(headers.cookie??'').split(';').map(s=>s.trim()).filter(s=>!s.startsWith(cookieName+'=')).join('; ');
 if(c)headers.cookie=c;else delete headers.cookie;
}
function playerPath(path){
 if(!path.startsWith('/')||path.startsWith('//'))return null;
 try{
  return new URL(decodeURIComponent(path).replaceAll('\\','/'),origin).pathname;
 }catch{return null;}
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
 // Return old bookmarks and stale gate forms to the game's login page.
 if(path==='/__private'){
  res.writeHead(303,{'Location':'/','Cache-Control':'no-store'});
  return res.end();
 }
 // Do not publish operations and administrative endpoints with the player UI.
 const normalized=playerPath(path);
 if(!normalized||/^(?:admin|internal|metrics|livez|readyz)(?:\/|$)/i.test(normalized.slice(1))){
  res.writeHead(404,{'Cache-Control':'no-store'});
  return res.end();
 }
 const headers={...r.headers};clearCookies(headers);
 const upstream=request({host:'127.0.0.1',port:inner,method:r.method,path:r.url,headers},s=>{res.writeHead(s.statusCode??502,{...s.headers,'X-Robots-Tag':'noindex'});s.pipe(res);});
 upstream.on('error',()=>{if(!res.headersSent)res.writeHead(502);res.end('Game still starting');});r.pipe(upstream);
});
server.on('upgrade',(r,socket,head)=>{
 if((r.url??'').split('?')[0]!=='/ws'||r.headers.origin!==origin){socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');return;}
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
