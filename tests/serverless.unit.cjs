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

test('only successful public HTML gets the shared page cache policy',()=>{
  for (const route of ['/', '/api/index?__signora_route=%2Fservices', '/sora', '/contact']) {
    assert.match(request(route).headers['Cache-Control'], /max-age=0, s-maxage=300/);
  }
  assert.equal(request('/not-found').headers['Cache-Control'], 'no-store');
});

test('Vercel keeps HTML in the function and publishes browser assets as static files',()=>{
  const config=JSON.parse(fs.readFileSync(path.join(__dirname,'..','vercel.json'),'utf8'));
  assert.equal(typeof handleRequest,'function');
  assert.ok(config.functions['api/index.js']);
  assert.ok(config.functions['api/index.js'].includeFiles.length<=256);
  assert.match(config.functions['api/index.js'].includeFiles,/robots\.txt/);
  assert.match(config.functions['api/index.js'].includeFiles,/public\/sora-hero/);
  assert.equal(config.outputDirectory,'public');
  const files=require('../build-assets.cjs')();
  for (const route of ['/brand.css','/vendor/gsap.min.js','/vendor/ScrollTrigger.min.js','/fonts/manrope.woff2',
    '/vendor/three/addons/utils/SkeletonUtils.js','/models/sora-master.glb','/animations/sora/desktop/frame_0600.webp',
    '/animations/sora/mobile/frame_0300.webp']) assert.ok(files.has(route),route);
  assert.equal([...files.keys()].filter(route=>/^\/animations\/sora\/desktop\/frame_\d{4}\.webp$/.test(route)).length,600);
  assert.equal(files.has('/animations/sora/desktop/frame_0601.webp'),false);
  for(const [route,original,optimized] of [
    ['/animations/sora/desktop/frame_0300.webp','signora_sora_desktop/desktop/frame_0300.webp','signora_sora_desktop_optimized/desktop/frame_0300.webp'],
    ['/animations/sora/mobile/frame_0150.webp','signora_sora_mobile/mobile/frame_0150.webp','signora_sora_mobile_optimized/mobile/frame_0150.webp']
  ]) assert.ok(fs.statSync(path.join(__dirname,'..',optimized)).size<fs.statSync(path.join(__dirname,'..',original)).size,route);
  for (const reel of ['meet-sora','services']) {
    for (const size of ['','mobile/']) {
      const prefix='/frames/'+reel+'/'+size;
      assert.equal(files.get(prefix+'poster.webp'),`public/frames/${reel}/${size}frame_0001.webp`);
    }
    for (const [mode,frame] of [['desktop','frame_0001.webp'],['mobile','frame_0001.webp']]) {
      const route=`/frames/${reel}/optimized/${mode}/${frame}`;
      const original=path.join(__dirname,'..','public','frames',reel,mode==='mobile'?'mobile':'',frame);
      assert.ok(files.has(route),route);
      assert.ok(fs.statSync(files.get(route)).size<fs.statSync(original).size,route);
    }
    assert.equal([...files.keys()].filter(route=>route.startsWith(`/frames/${reel}/optimized/desktop/frame_`)).length,480);
    assert.equal([...files.keys()].filter(route=>route.startsWith(`/frames/${reel}/optimized/mobile/frame_`)).length,reel==='services'?190:192);
  }
  for(const [url,file] of files) assert.ok(fs.existsSync(file),url);
});
