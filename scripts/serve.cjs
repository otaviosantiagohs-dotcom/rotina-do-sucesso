'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..','dist');
const headers=require('../vercel.json').headers[0].headers;
const api=new Map(['commercial-preview','commercial-status','admin-users','contact-extraction'].map(name=>['/api/'+name,require('../api/'+name+'.js')]));
const types={'.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.html':'text/html; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.webmanifest':'application/manifest+json'};
const files=new Map(fs.readdirSync(root,{recursive:true}).filter(f=>types[path.extname(f)]).map(f=>['/'+f.split(path.sep).join('/'),f]));
files.set('/','index.html');
if(!fs.existsSync(path.join(root,'index.html')))throw Error('Execute npm run build.');
const server=http.createServer(async(req,res)=>{
 for(const h of headers)res.setHeader(h.key,h.value);
 res.setHeader('Cache-Control','no-store');
 res.status=code=>{res.statusCode=code;return res};
 res.json=data=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data))};
 try{
  const url=new URL(req.url,'http://localhost'),route=api.get(url.pathname);
  if(route){
   req.query=Object.fromEntries(url.searchParams);
   if(req.method==='POST'){
    const chunks=[];let length=0;
    for await(const chunk of req){length+=chunk.length;if(length>4500000)return res.status(413).end();chunks.push(chunk)}
    try{req.body=JSON.parse(Buffer.concat(chunks).toString()||'{}')}catch{return res.status(400).json({status:'invalid_json'})}
   }
   return await route(req,res);
  }
  if(!['GET','HEAD'].includes(req.method))return res.status(405).end();
  const file=files.get(url.pathname);
  if(!file)return res.status(404).end();
  res.setHeader('Content-Type',types[path.extname(file)]);
  return res.end(req.method==='HEAD'?undefined:await fs.promises.readFile(path.join(root,file)));
 }catch{if(!res.headersSent)res.status(500).json({status:'internal_error'});else res.end()}
});
if(require.main===module)server.listen(Number(process.env.PORT||3000),process.env.HOST||'0.0.0.0');
module.exports=server;
