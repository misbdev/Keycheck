import {checkPassword} from './inference.mjs';
const baseHeaders={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Permissions-Policy':'camera=(), microphone=(), geolocation=()'};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...baseHeaders,'Content-Type':'application/json'}});
export async function handle(request, assets, models) {
  const url=new URL(request.url);
  if(url.pathname==='/api/health' && request.method==='GET')return json({ready:true,models:['h5','pkl'],label_mapping_confirmed:models.labelMappingConfirmed});
  if(url.pathname==='/api/check') {
    if(request.method!=='POST')return json({error:'Use POST for password checks.'},405);
    if(request.headers.get('Origin') && request.headers.get('Origin')!==url.origin)return json({error:'Cross-origin checks are not allowed.'},403);
    if(!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json'))return json({error:'Send a JSON request.'},415);
    if(Number(request.headers.get('Content-Length'))>4096)return json({error:'Request is too large.'},413);
    const reader=request.body?.getReader(); if(!reader)return json({error:'Enter a password.'},400);
    let size=0,chunks=[];
    while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>4096){await reader.cancel();return json({error:'Request is too large.'},413)}chunks.push(value)}
    const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length}
    let data;try{data=JSON.parse(new TextDecoder().decode(bytes))}catch{return json({error:'Send valid JSON.'},400)}
    if(!data || typeof data!=='object' || Array.isArray(data) || Object.keys(data).some(k=>k!=='password'))return json({error:'Send only the password field.'},400);
    try{return json(checkPassword(data.password,models))}catch(error){return json({error:error.message},400)}
  }
  if(!['GET','HEAD'].includes(request.method))return json({error:'Method not allowed.'},405);
  if(url.pathname==='/source.zip')return new Response(request.method==='HEAD'?null:Uint8Array.from(atob(assets.zip),c=>c.charCodeAt(0)),{headers:{...baseHeaders,'Content-Type':'application/zip','Content-Disposition':'attachment; filename="keycheck.zip"'}});
  const asset=({'/': [assets.html,'text/html; charset=utf-8'],'/app.js':[assets.js,'text/javascript; charset=utf-8']})[url.pathname];
  if(!asset)return json({error:'Not found.'},404);
  return new Response(request.method==='HEAD'?null:asset[0],{headers:{...baseHeaders,'Content-Type':asset[1],'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'"}});
}
