import http from 'node:http';
import fs from 'node:fs';
import {handle} from '../server/handler.mjs';
const models=JSON.parse(fs.readFileSync('models/exported.json','utf8'));
const server=http.createServer(async(req,res)=>{
  try {
    const origin=`http://${req.headers.host}`;
    const headers={...req.headers};
    // The preview relay terminates HTTPS; production compares the actual origin.
    if(headers.origin && headers['x-forwarded-host'])headers.origin=origin;
    const request=new Request(origin+req.url,{method:req.method,headers,...(!['GET','HEAD'].includes(req.method)?{body:req,duplex:'half'}:{})});
    const assets={html:fs.readFileSync('web/index.html','utf8'),js:fs.readFileSync('web/app.js','utf8'),zip:fs.readFileSync('work/keycheck.zip').toString('base64')};
    const result=await handle(request,assets,models);
    res.writeHead(result.status,Object.fromEntries(result.headers));res.end(Buffer.from(await result.arrayBuffer()));
  }catch{res.writeHead(500);res.end('Preview unavailable')}
});
const portIndex=process.argv.indexOf('--port');
server.listen(Number(portIndex!==-1?process.argv[portIndex+1]:(process.env.PORT || 3000)),'0.0.0.0');
