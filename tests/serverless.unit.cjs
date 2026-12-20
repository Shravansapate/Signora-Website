'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const previousEnv={
  VERCEL_URL:process.env.VERCEL_URL,
  SITE_URL:process.env.SITE_URL,
  CONTACT_PUBLIC_ORIGIN:process.env.CONTACT_PUBLIC_ORIGIN,
  RESEND_API_KEY:process.env.RESEND_API_KEY,
  CONTACT_FROM_EMAIL:process.env.CONTACT_FROM_EMAIL
};
process.env.VERCEL_URL='signora-preview.vercel.app';
process.env.SITE_URL='';
process.env.CONTACT_PUBLIC_ORIGIN='';
process.env.RESEND_API_KEY='';
process.env.CONTACT_FROM_EMAIL='';
const handleRequest=require('../api/index.js');
for(const [key,value] of Object.entries(previousEnv)){
  if(value===undefined)delete process.env[key];
  else process.env[key]=value;
}

function request(url){
  const response={
    headers:{},
    writeHead(status,headers={}){
      this.statusCode=status;
      Object.assign(this.headers,headers);
      this.headersSent=true;
    },
    end(body=''){
      this.body=Buffer.isBuffer(body)?body.toString():String(body);
      this.writableEnded=true;
    }
  };
  handleRequest({
    url,
    method:'GET',
    headers:{host:'signora-preview.vercel.app','accept-encoding':''},
    socket:{remoteAddress:'127.0.0.1'}
  },response);
  return response;
}

test('Vercel function restores rewritten route and canonical origin',()=>{
  const response=request('/api/index?__signora_route=%2Fabout');
  assert.equal(response.statusCode,200);
  assert.match(response.body,/<title>About \| Signora AI<\/title>/);
  assert.match(response.body,/href="https:\/\/signora-preview\.vercel\.app\/about"/);
  const originalPath=request('/about?__signora_route=%2F');
  assert.match(originalPath.body,/<title>About \| Signora AI<\/title>/);
});

test('Vercel function routes sitemap and rejects an invalid rewritten path',()=>{
  const robots=request('/robots.txt');
  assert.equal(robots.statusCode,200);
  assert.match(robots.body,/^User-agent: \*\r?\nAllow: \/\r?\nDisallow: \/api\//);
  assert.match(robots.body,/Sitemap: https:\/\/signora-preview\.vercel\.app\/sitemap\.xml/);
  const sitemap=request('/api/index?__signora_route=%2Fsitemap.xml');
  assert.equal(sitemap.statusCode,200);
  assert.match(sitemap.body,/<urlset/);
  assert.match(sitemap.body,/https:\/\/signora-preview\.vercel\.app\/contact/);
  assert.equal(request('/api/index?__signora_route=%2F%2Fexample.com').statusCode,400);
});

test('Vercel config includes runtime-loaded SORA assets and the Node handler',()=>{
  const config=JSON.parse(fs.readFileSync(path.join(__dirname,'..','vercel.json'),'utf8'));
  assert.equal(typeof handleRequest,'function');
  assert.ok(config.functions['api/index.js']);
  assert.ok(config.functions['api/index.js'].includeFiles.length<=256);
  assert.match(config.functions['api/index.js'].includeFiles,/robots\.txt/);
  assert.match(config.functions['api/index.js'].includeFiles,/signora_sora_\{desktop\/desktop,mobile\/mobile\}/);
});
