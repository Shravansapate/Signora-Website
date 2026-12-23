// Observe the full scroll tracks, since their sticky children stop at the header.
function setupNavigation(header) {
 const nav=header.querySelector('nav');
 const menu=header.querySelector('.menu');
 const links=[...nav.querySelectorAll('a')];
 const routes=new Map([
  ['services-track','/services'],['.brand-solutions','/solutions'],['meet-sora','/sora'],
  ['.brand-about','/about'],['.brand-contact','/contact'],['.sequence-hero','/']
 ]);
 const sections=[...document.querySelectorAll('main > section,main > services-track,main > meet-sora,footer')];
 const light='services-track,meet-sora,.brand-detail,.garden-contact';
 const home=location.pathname==='/';
 const events=new AbortController(), options={signal:events.signal};
 let observer,raf=0,depth=-1,current;
 function setMenu(open) {
  nav.classList.toggle('open',open);
  menu.setAttribute('aria-expanded',String(open));
 }
 menu.addEventListener('click',event=>{
  const open=!nav.classList.contains('open');
  setMenu(open);
  if(open)links[0].focus({preventScroll:true});
 },options);
 nav.addEventListener('click',e=>{if(e.target.closest('a'))setMenu(false)},options);
 document.addEventListener('keydown',event=>{
  if(event.key==='Escape' && nav.classList.contains('open')){setMenu(false);menu.focus()}
 },options);
 const dismiss=e=>{if(nav.classList.contains('open') && !header.contains(e.target))setMenu(false)};
 document.addEventListener('pointerdown',dismiss,options);
 document.addEventListener('focusin',dismiss,options);
 matchMedia('(max-width:800px)').addEventListener('change',()=>setMenu(false),options);

 function selectSection() {
  const edge=header.offsetHeight+2;
  const section=sections.find(el=>{
   const rect=el.getBoundingClientRect();
   return rect.top<=edge && rect.bottom>=edge;
  }) || sections[0];
  if(!section)return;
  // Keep dark lettering while any ivory surface is still behind the links.
  const overLight=section.matches(light) || sections.some(el=>{
   if(!el.matches(light))return false;
   const rect=el.getBoundingClientRect();
   return rect.top<edge && rect.bottom>0;
  });
  const theme=overLight?'light':'dark';
  if(header.dataset.theme!==theme)header.dataset.theme=theme;
  if(current===section)return;
  current=section;
  const route=home?[...routes].find(([selector])=>section.matches(selector))?.[1]:location.pathname.startsWith('/solutions/') || location.pathname==='/industries'?'/solutions':location.pathname;
  for(const link of links){
   if(link.pathname===route)link.setAttribute('aria-current',home && route!=='/'?'location':route===location.pathname?'page':'true');
   else link.removeAttribute('aria-current');
  }
 }
 function observe() {
  observer?.disconnect();
  const y=scrollY;
  if(window.IntersectionObserver){
   const bottom=Math.max(0,document.documentElement.clientHeight-header.offsetHeight-2);
   observer=new IntersectionObserver(selectSection,{rootMargin:'0px 0px -'+bottom+'px 0px',threshold:[0,.001]});
   sections.forEach(el=>observer.observe(el));
  }
  selectSection();
  setDepth(y);
 }
 function setDepth(y){
  const next=home?Math.min(1,Math.max(0,y/150)):1;
  if(next!==depth){
   depth=next;
   header.style.setProperty('--depth',depth.toFixed(3));
  }
 }
 const schedule=()=>{
  if(raf || (observer && depth===1 && scrollY>=150))return;
  raf=requestAnimationFrame(()=>{
   raf=0;
   const y=scrollY;
   if(!observer)selectSection();
   setDepth(y);
  });
 };
 // The glass only changes within the first 150px of the homepage.
 if(home || !window.IntersectionObserver)window.addEventListener('scroll',schedule,{...options,passive:true});
 window.addEventListener('resize',observe,options);
 window.addEventListener('pageshow',event=>{if(event.persisted)observe()},options);
 window.addEventListener('pagehide',event=>{
  if(event.persisted)return;
  events.abort();observer?.disconnect();cancelAnimationFrame(raf);
 },options);
 // During the opening overlay, let the browser perform its first layout
 // before reading section bounds. Internal navigation stays synchronous.
 if(document.documentElement.classList.contains('preloader-active') && window.ResizeObserver){
  const initialLayout=new ResizeObserver(()=>{
   initialLayout.disconnect();
   if(!events.signal.aborted)observe();
  });
  initialLayout.observe(header);
 }else{
  observe();
 }
}
setupNavigation(document.querySelector('.header'));

// The journey advances only while open. Manual navigation always pauses playback.
const journey = document.querySelector('.journey');
if (journey) {
 const open = document.querySelector('.story-play');
 const slides = [...journey.querySelectorAll('section')];
 const toggle = journey.querySelector('[data-toggle]');
 const motion = matchMedia('(prefers-reduced-motion: reduce)');
 let index = 0, timer;
 function show(next, playing) {
  clearTimeout(timer);
  timer = null;
  index = (next + slides.length) % slides.length;
  slides.forEach((slide,i)=>slide.hidden = i !== index);
  journey.querySelector('output').textContent = (index+1)+' / '+slides.length;
  const last = index === slides.length - 1;
  toggle.textContent = playing ? 'Pause' : last ? 'Replay' : 'Play';
  if (playing) timer = setTimeout(()=>show(last ? index : index+1,!last),8000);
 }
 open.hidden = false;
 open.onclick = ()=>{journey.showModal();show(0,!motion.matches)};
 journey.onclose = ()=>clearTimeout(timer);
 toggle.onclick = ()=>show(!timer && index===slides.length-1 ? 0 : index,!timer);
 journey.querySelectorAll('[data-step]').forEach(btn=>{
  btn.onclick = ()=>show(index+Number(btn.dataset.step),false);
 });
 window.addEventListener('pagehide',()=>clearTimeout(timer));
 const pause = ()=>{if(journey.open) show(index,false)};
 motion.addEventListener('change',pause);
 document.addEventListener('visibilitychange',()=>{if(document.hidden) pause()});
}
window.__signoraModuleReady?.('brand',{status:'ready'});

