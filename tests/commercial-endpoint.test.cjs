'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=require('../api/commercial-preview.js');
async function call(req){const res={headers:{},code:0,setHeader(k,v){this.headers[k]=v;},status(n){this.code=n;return this;},json(v){this.body=v;return this;}};await endpoint({headers:{},query:{},...req},res);return res;}
test('endpoint denies unauthenticated read and write before SQL',async()=>{for(const method of ['GET','POST']){const r=await call({method,query:{month:'2026-11'}});assert.equal(r.code,401);assert.equal(r.headers['Cache-Control'],'private, no-store');}});
test('endpoint denies unrecognized methods and malformed competence',async()=>{assert.equal((await call({method:'DELETE'})).code,405);assert.equal((await call({method:'GET',headers:{authorization:'Bearer abc'},query:{month:'2026-13'}})).code,400);});
