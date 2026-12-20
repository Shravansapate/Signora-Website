const {createGzip} = require('node:zlib');
const {pipeline} = require('node:stream');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const envFile=path.join(__dirname,'.env');
if(fs.existsSync(envFile)) process.loadEnvFile(envFile);
const contactAPI=require('./contact-api.cjs').createContact();
const sequenceHero = fs.readFileSync(path.join(__dirname, 'public/sora-hero.html'), 'utf8');
const robotsPolicy = fs.readFileSync(path.join(__dirname, 'robots.txt'), 'utf8').trim();
// Explicit asset routes keep source sequences in place and avoid exposing the workspace.
const sequenceAssets = {
 '/style.css': ['public/style.css','text/css'],
 '/app.js': ['public/app.js','text/javascript'],
 '/contact.js': ['public/contact.js','text/javascript'],
 '/meet-sora.js': ['public/meet-sora.js','text/javascript'],
 '/meet-sora.css': ['public/meet-sora.css','text/css'],
 '/frames/meet-sora/manifest.json': ['public/frames/meet-sora/manifest.json','application/json'],
 '/frames/meet-sora/poster.webp': ['public/frames/meet-sora/frame_0001.webp','image/webp'],
 '/frames/meet-sora/mobile/poster.webp': ['public/frames/meet-sora/mobile/frame_0001.webp','image/webp'],
 '/services-sequence.js': ['public/services-sequence.js','text/javascript'],
 '/frames/services/manifest.json': ['public/frames/services/manifest.json','application/json'],
 '/frames/services/poster.webp': ['public/frames/services/frame_0001.webp','image/webp'],
 '/frames/services/mobile/poster.webp': ['public/frames/services/mobile/frame_0001.webp','image/webp'],
 '/brand.css': ['public/brand.css', 'text/css'],
 '/brand.js': ['public/brand.js', 'text/javascript'],
 '/sora-viewer.js': ['public/sora-viewer.js', 'text/javascript'],
 '/models/sora-desktop.glb': ['sora-desktop.glb', 'model/gltf-binary'],
 '/models/sora-mobile.glb': ['sora-mobile.glb', 'model/gltf-binary'],
 '/models/sora-master.glb': ['sora-master.glb', 'model/gltf-binary'],
 '/vendor/three/three.module.js': ['node_modules/three/build/three.module.js', 'text/javascript'],
 '/vendor/three/three.core.js': ['node_modules/three/build/three.core.js', 'text/javascript'],
 '/fonts/manrope.woff2': ['node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2','font/woff2'],
 '/fonts/fraunces.woff2': ['node_modules/@fontsource-variable/fraunces/files/fraunces-latin-full-italic.woff2','font/woff2'],
 '/sequence.css': ['public/sequence.css', 'text/css'],
 '/scroll-sequence.js': ['public/scroll-sequence.js', 'text/javascript'],
 '/sequence-init.js': ['public/sequence-init.js', 'text/javascript'],
 '/preloader.js': ['public/preloader.js', 'text/javascript'],
 '/preloader.css': ['public/preloader.css', 'text/css'],
 '/fonts/michroma-loader.woff2': ['public/fonts/michroma-latin.woff2', 'font/woff2'],
 '/fonts/space-grotesk-loader.woff2': ['public/fonts/space-grotesk-latin.woff2', 'font/woff2'],
 '/vendor/gsap.min.js': ['node_modules/gsap/dist/gsap.min.js', 'text/javascript'],
 '/vendor/ScrollTrigger.min.js': ['node_modules/gsap/dist/ScrollTrigger.min.js', 'text/javascript'],
 '/animations/sora/poster.webp': ['public/animations/sora/poster.webp', 'image/webp'],
 '/animations/sora/manifest.json': ['public/animations/sora/manifest.json', 'application/json'],
};
function serveSequenceAsset(url, req, res) {
 const frame = url.match(/^\/animations\/sora\/(desktop|mobile)\/frame_(\d{4})\.webp$/);
 let entry = sequenceAssets[url];
 if (/^\/frames\/meet-sora\/(?:mobile\/)?frame_\d{4}\.webp$/.test(url)) entry = ['public'+url,'image/webp'];
 if (/^\/frames\/services\/(?:mobile\/)?frame_\d{4}\.webp$/.test(url)) entry = ['public'+url,'image/webp'];
 const artwork = url.match(/^\/images\/([a-z0-9-]+\.webp)$/);
 if (artwork) entry = [`public/images/${artwork[1]}`, 'image/webp'];
 const addon = url.match(/^\/vendor\/three\/addons\/([a-zA-Z0-9_/-]+\.js)$/);
 if (addon) entry = [`node_modules/three/examples/jsm/${addon[1]}`, 'text/javascript'];
 if (frame) entry = [`signora_sora_${frame[1]}/${frame[1]}/frame_${frame[2]}.webp`, 'image/webp'];
 if (!entry) return false;
 const filename = path.join(__dirname, entry[0]);
 fs.stat(filename, (error, stat) => {
  if (res.destroyed || res.writableEnded) return;
  if (error || !stat.isFile()) { res.writeHead(404); res.end(); return; }
  const compressible = /^(text\/|application\/json)/.test(entry[1]);
  const gzip = compressible && acceptsGzip(req);
  if (compressible) res.setHeader('Vary','Accept-Encoding');
  const etag = `"${gzip?'gz-':''}${stat.size}-${Math.round(stat.mtimeMs)}"`;
  res.setHeader('Cache-Control', /^(image|font|model)\//.test(entry[1]) ? 'public, max-age=86400' : 'public, max-age=0, must-revalidate');
  res.setHeader('ETag', etag);
  if (req.headers['if-none-match'] === etag) { res.writeHead(304); res.end(); return; }
  res.writeHead(200, { 'Content-Type': entry[1], ...(gzip ? {'Content-Encoding':'gzip'} : {'Content-Length':stat.size}), 'X-Content-Type-Options': 'nosniff' });
  if (req.method === 'HEAD') { res.end(); return; }
  const source = fs.createReadStream(filename);
  pipeline(gzip ? [source,createGzip({level:4}),res] : [source,res], error=>{if(error)res.destroy()});
 });
 return true;
}
const products = {
 chat: ['Chat','Make every conversation count.','Context-aware assistants help answer customer questions, qualify leads and bring the right information into reach.','Knowledge-base answers · Customer support · Human handoff'],
 voice: ['Voice','A more natural way to connect.','Give customers and teams a way to find information and navigate business workflows through speech.','Voice interfaces · Multilingual conversations · Customer support'],
 agents: ['Agents','From a question to a task completed.','AI agents can coordinate practical workflows, from qualifying an enquiry to scheduling a follow-up, with human approval for sensitive actions.','Telephony · Scheduling · CRM updates'],
 jarvis: ['Jarvis','A little more room to think.','A personalized assistant brings tasks, context and information together to help make your day more manageable.','Personal context · Task assistance · Knowledge management'],
 automate: ['Automate','Make your systems work together.','Connect the tools your business already uses and reduce repetitive work across everyday processes.','CRM and ERP · Reminders · Document workflows'],
 translation: ['Translation','The future should speak everyone’s language.','We are developing an accessibility initiative exploring how voice and text can be communicated through Indian Sign Language using a 3D avatar.','Accessible announcements · Education · Communication']
};
const industries = {'Healthcare & clinics':'Help with appointment scheduling, administrative reminders and front-desk enquiries.','Pharmacies':'Connect stock information and support consent-based refill reminders.','Retail & e-commerce':'Help customers find products, get support and check order updates.','Real estate':'Qualify enquiries, share property information and coordinate visits.','Education':'Support admissions, administration and accessible learning experiences.','Hospitality & restaurants':'Respond to guest questions and help coordinate reservations.','Logistics & transportation':'Share multilingual information and explore accessible public announcements.','Manufacturing':'Connect operational notifications, documents and reporting.','Professional services':'Organize enquiries, follow-ups and administrative workflows.','Small businesses & enterprise':'Bring people, information and existing systems together around the work that matters.'};
const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const link = (href,label,cls='') => `<a class="${cls}" href="${href}">${label}</a>`;
const nav = `<header class="header"><a class="logo" href="/" aria-label="Signora AI home">signora<span>✳</span></a><nav aria-label="Main navigation" id="nav"><a href="/">Home</a><a href="/services">Services</a><a href="/solutions">Solutions</a><a href="/sora">SORA</a><a href="/about">Our Story</a><a href="/contact">Contact</a></nav><a class="nav-cta" href="/contact">Get in touch <span aria-hidden="true">↗</span></a><button class="menu" aria-expanded="false" aria-controls="nav">Menu</button></header>`;
const preloaderBoot = `<script>
(()=> {
 const root=document.documentElement;
 const navigation=performance.getEntriesByType('navigation')[0];
 const sameOriginReferrer=(()=>{try{return document.referrer&&new URL(document.referrer).origin===location.origin}catch{return false}})();
 const shouldShow=navigation?.type==='reload'||!sameOriginReferrer;
 const modules=window.__signoraModuleStates=Object.create(null);
 const sequences=window.__signoraSequenceStates=new WeakMap();
 window.__signoraAssetFailures=[];
 window.__signoraModuleReady=(name,result)=> {
  const state=typeof result==='string'?{status:result}:result||{status:'ready'};
  modules[name]=state;
  window.dispatchEvent(new CustomEvent('signora:module-ready',{detail:{name,state}}));
 };
 window.__signoraSequenceReady=(root,state)=>{
  if(root)sequences.set(root,state);
  if(window.SignoraPreloader?.isActive())window.SignoraPreloader.sequenceState(root,state);
  window.dispatchEvent(new CustomEvent('signora:sequence-state',{detail:{root,state}}));
 };
 document.addEventListener('error',event=>{
  const element=event.target;
  if(element?.localName==='link'&&element.rel==='stylesheet')window.__signoraAssetFailures.push(element.href);
 },true);
 window.addEventListener('pagehide',()=>{
  try{sessionStorage.setItem('signora-scroll-state',JSON.stringify({href:location.href,y:scrollY}))}catch{}
 });
 if(!shouldShow)return;
 let savedY=scrollY;
 if(navigation?.type==='reload'){
  try{
   const saved=JSON.parse(sessionStorage.getItem('signora-scroll-state')||'null');
   if(saved?.href===location.href&&Number.isFinite(saved.y)){savedY=saved.y;history.scrollRestoration='manual'}
   sessionStorage.removeItem('signora-scroll-state');
  }catch{}
 }
 window.__signoraSavedScrollY=savedY;
 root.classList.add('preloader-active');
 window.__signoraPreloaderFailsafe=setTimeout(()=>{
  if(!window.SignoraPreloader?.isActive())root.classList.remove('preloader-active','preloader-revealing');
 },15000);
})();
</script>`;
const preloaderMarkup = `<section class="signora-preloader" id="signora-preloader" data-phase="loading" role="region" aria-label="Signora AI loading">
 <div class="preloader-atmosphere" aria-hidden="true"></div>
 <div class="preloader-layout">
  <div class="preloader-top">
   <span class="preloader-wordmark" aria-label="Signora AI">SIGNORA<span>✳</span></span>
   <div class="preloader-status"><i aria-hidden="true"></i><span data-system-status>SYSTEM INITIALIZING</span></div>
  </div>
  <div class="preloader-center">
   <p class="preloader-index" aria-hidden="true">SIGNORA / INTELLIGENCE SYSTEM <span>01</span></p>
   <p class="preloader-percentage" aria-hidden="true"><span data-progress-number>00</span><span>%</span></p>
   <div class="preloader-progress" role="progressbar" aria-label="Signora AI loading progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
    <span data-progress-bar></span>
   </div>
   <p class="preloader-message" data-loading-message aria-live="polite" aria-atomic="true">Initializing intelligence.</p>
   <p class="preloader-welcome" data-loading-welcome hidden>WELCOME TO SIGNORA.</p>
  </div>
  <div class="preloader-bottom">
   <p>ENTERING THE EXPERIENCE</p>
   <p>INTELLIGENCE, REIMAGINED.</p>
  </div>
 </div>
 <span class="preloader-edge" aria-hidden="true"></span>
</section>`;
const footer = `<footer><div class="footer-top"><div><a class="logo" href="/">signora<span>✳</span></a><p>Intelligence, made human.</p></div><div class="footer-links"><div><small>EXPLORE</small><a href="/solutions">Solutions</a><a href="/industries">Industries</a><a href="/about">Our Story</a></div><div><small>CONNECT</small><a href="/contact">Start a conversation</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a></div></div></div><div class="footer-bottom"><span>© ${new Date().getFullYear()} Signora AI</span><span>Designed for a more human future.</span></div></footer>`;
const demo = `<div class="demo" id="demo"><div class="demo-head"><span>● &nbsp; SIGNORA CHAT</span><span>EXAMPLE / NOT LIVE AI</span></div><div class="demo-body"><p class="bubble customer">Hi, can I book an appointment?</p><p class="bubble answer" id="answer" aria-live="polite">Of course. Our example clinic is open Monday to Friday, 9 am–5 pm. Please contact the front desk to arrange a time.</p></div><div class="demo-actions"><span>Try an example question</span><button data-answer="hours">What are your hours?</button><button data-answer="booking">How do I book?</button></div></div>`;
const site = require('./site-content.cjs')({products, industries, demo, sequenceHero, esc});
const home = site.home();
const page = (label,title,body) => `<main id="main"><section class="page-hero"><p class="overline">${label}</p><h1>${title}</h1>${body}</section></main>`;
function content(url) {
 if(url==='/') return ['Intelligence, made human', home];
 if(url==='/services') return ['AI services',site.services()];
 if(url==='/sora') return ['Meet SORA',site.sora()];
 if(url==='/solutions') return ['AI solutions',site.solutions()];
 if(url.startsWith('/solutions/')) {const key=url.slice(11);if(!Object.hasOwn(products,key))return null;return [products[key][0],site.product(key)];}
 if(url==='/industries') return ['Industries',site.industries()];
 if(url==='/about') return ['About',site.about()];
 if(url==='/contact') return ['Contact',site.contact()];
 if(url==='/privacy'||url==='/terms') return [url==='/privacy'?'Privacy':'Terms',page('SIGNORA AI / INFORMATION',url==='/privacy'?'Privacy':'Terms of use',`<p>This website is a pre-launch implementation. A final ${url==='/privacy'?'privacy notice describing data collection, retention and contact details':'terms of use document'} must be supplied by Signora AI before publication.</p>${link('/contact','Contact us ↗','text-link')}`)];
 return null;
}
const descriptions={
 '/':'Explore Signora AI’s chatbots, voice interfaces, business automation and accessible communication projects. Meet SORA, our interactive AI character.',
 '/services':'Compare six Signora AI services, from context-aware chatbots and voice AI to personal assistants, workflow automation and ISL accessibility.',
 '/solutions':'Explore AI solutions for accessible public announcements, inclusive education, pharmacy operations and business workflows.',
 '/industries':'Find practical uses for Signora AI in healthcare, education, retail, logistics, hospitality, manufacturing and professional services.',
 '/sora':'Meet SORA in an interactive 3D playground. Rotate the model, explore gestures and learn about the character behind Signora AI.',
 '/about':'Discover why Signora AI builds tools for human-centered automation, business communication and Indian Sign Language accessibility.',
 '/contact':'Discuss a project or partnership with Signora AI. Share the workflow you want to improve and the AI services you are exploring.',
 ...Object.fromEntries(Object.entries(products).map(([key,p])=>['/solutions/'+key,p[2]]))
};
const publicSite=process.env.SITE_URL || process.env.CONTACT_PUBLIC_ORIGIN ||
 (process.env.VERCEL_URL ? 'https://'+process.env.VERCEL_URL : null);
const siteOrigin=publicSite ? new URL(publicSite).origin : null;
function acceptsGzip(req){
 return /(?:^|,)\s*gzip\s*(?:,|$)/i.test(req.headers['accept-encoding']||'');
}
function html(title,body,url,origin){
 const description=esc(descriptions[url] || 'Signora AI information');
 const canonical=origin+url;
 const preview=origin+'/images/sora-story.webp';
 const pageTitle=esc(title)+' | Signora AI';
 const schema={'@context':'https://schema.org','@type':'WebSite',name:'Signora AI',url:origin+'/',publisher:{'@type':'Organization',name:'Signora AI',url:origin+'/'}};
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${pageTitle}</title>
<meta name="description" content="${description}">
<meta name="theme-color" content="#0b0d10">
${preloaderBoot}<link rel="stylesheet" href="/preloader.css"><script defer src="/preloader.js"></script>
${Object.hasOwn(descriptions,url)?`
<link rel="canonical" href="${canonical}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Signora AI">
<meta property="og:title" content="${pageTitle}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${preview}">
<meta property="og:image:alt" content="SORA standing in a sunlit courtyard">
<meta name="twitter:card" content="summary_large_image">
${url==='/'?'<script type="application/ld+json">'+JSON.stringify(schema)+'</script>':''}`:'<meta name="robots" content="noindex">'}
<link rel="stylesheet" href="/style.css">${url==='/solutions/chat'?'<script src="/app.js" defer></script>':''}<script type="importmap">{"imports":{"three":"/vendor/three/three.module.js","three/addons/":"/vendor/three/addons/"}}</script><script type="module" src="/brand.js"></script>${body.includes("data-sora-sequence") ? '<link rel="preload" href="/animations/sora/poster.webp" as="image" fetchpriority="high"><link rel="preload" href="/fonts/fraunces.woff2" as="font" type="font/woff2" crossorigin><link rel="preload" href="/fonts/manrope.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/sequence.css"><script src="/vendor/gsap.min.js" defer></script><script src="/vendor/ScrollTrigger.min.js" defer></script><script type="module" src="/sequence-init.js"></script>' : ''}<link rel="stylesheet" href="/brand.css">${body.includes("<meet-sora") ? '<link rel="stylesheet" href="/meet-sora.css">' : ""}</head><body>${preloaderMarkup}<a class="skip" href="#main">Skip to content</a>${nav}${body}${footer}</body></html>`}
const handleRequest=(req,res)=>{
 let url;
 try {
  const requestUrl=new URL(req.url,'http://localhost');
  url=requestUrl.pathname==='/api/index'
   ? requestUrl.searchParams.get('__signora_route') || requestUrl.pathname
   : requestUrl.pathname;
  if(!url.startsWith('/') || url.startsWith('//')) throw new Error('Invalid request path');
 }
 catch {res.writeHead(400);return res.end()}
 if(serveSequenceAsset(url,req,res))return;
 if(url==='/api/contact'||url==='/api/contact/status'||(req.method==='POST'&&url==='/contact')){
   return contactAPI(req,res,url==='/api/contact/status');
 }
 const host=req.headers.host;
 const local=/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host);
 const origin=siteOrigin || (local?'http://'+host:'http://localhost:'+(process.env.PORT||3000));
 if(url==='/robots.txt'){
  res.writeHead(200,{'Content-Type':'text/plain'});
  return res.end(robotsPolicy+'\nSitemap: '+origin+'/sitemap.xml\n');
 }
 if(url==='/sitemap.xml'){
  res.writeHead(200,{'Content-Type':'application/xml; charset=utf-8'});
  return res.end('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+
   Object.keys(descriptions).map(route=>'<url><loc>'+origin+route+'</loc></url>').join('')+'</urlset>');
 }
 const found=content(url);
 const body=found || ['Not found',page('404','Page not found',link('/','Return home ↗','text-link'))];
 const gzip=acceptsGzip(req);
 res.writeHead(found?200:404,{'Content-Type':'text/html; charset=utf-8','Vary':'Accept-Encoding',...(gzip?{'Content-Encoding':'gzip'}:{})});
 if(req.method==='HEAD')return res.end();
 const document=html(...body,url,origin);
 if(!gzip)return res.end(document);
 if(res.destroyed||res.writableEnded)return;
 const stream=createGzip({level:4});
 pipeline(stream,res,err=>{if(err)res.destroy()});
 stream.end(document);
};

if(require.main===module){
 http.createServer(handleRequest).listen(process.env.PORT||3000,()=>console.log('Signora running on http://localhost:'+(process.env.PORT||3000)));
}

module.exports=handleRequest;
