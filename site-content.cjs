// Server-rendered editorial sections shared by the homepage and destination pages.
const {services:contactServices,budgets}=require('./contact-mail.cjs');
module.exports = function createSite({ products, industries, demo, sequenceHero, esc }) {
 const icons = {
  chat:'<path d="M21 11a8 8 0 0 1-8 8H7l-4 3V11a9 9 0 0 1 18 0Z"/>',
  voice:'<path d="M3 10v4m5-8v12m4-16v20m4-16v12m5-8v4"/>',
  jarvis:'<path d="m2 7 10-5 10 5-10 5L2 7Zm0 5 10 5 10-5M2 17l10 5 10-5"/>',
  agents:'<circle cx="12" cy="5" r="3"/><circle cx="5" cy="18" r="3"/><circle cx="19" cy="18" r="3"/><path d="m10 8-4 7m8-7 4 7M8 18h8"/>',
  automate:'<path d="m14 2-10 12h7l-1 8L21 9h-8l1-7Z"/>',
  translation:'<path d="M7 14V7a2 2 0 0 1 4 0v5-8a2 2 0 0 1 4 0v8-6a2 2 0 0 1 4 0v7-3a2 2 0 0 1 4 0v7c0 8-10 9-13 3l-5-5a2 2 0 0 1 3-3l2 2"/>',
  heart:'<path d="M12 21 3 12C-3 5 7-1 12 6c5-7 15-1 9 6l-9 9Z"/>',
  leaf:'<path d="M4 20C0 6 10 1 22 2c0 12-5 22-18 18Zm0 0L18 6"/>',
 };
 const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.jarvis}</svg>`;
 const button = (href,text,cls='') => `<a class="brand-button ${cls}" href="${href}">${text}<span aria-hidden="true">↗</span></a>`;
 const serviceItems = [
  ['chat','Context-aware Chatbots','Helpful conversations grounded in your business knowledge.'],
  ['voice','Voice AI & Telephony','Natural voice interfaces for information and customer support.'],
  ['jarvis','Jarvis Assistants','Personal assistance for work, knowledge and daily operations.'],
  ['agents','Intelligent Agents','Coordinate tasks and follow-ups, with people in control.'],
  ['automate','Business Automation','Connect your systems. Make everyday work flow.'],
  ['translation','ISL Accessibility','An initiative developing more inclusive communication.'],
 ];
 const services = (standalone=false) => `<services-track class="services-track">
 <section class="brand-screen brand-services" id="services" data-services-sequence data-manifest="/frames/services/manifest.json" aria-labelledby="services-title">
  <div class="service-feature"><div class="service-focus">
  <div class="brand-section-copy">
   <${standalone?'h1':'h2'} id="services-title">Our AI<br><em>services.</em></${standalone?'h1':'h2'}>
   <p>Answer customer questions, coordinate everyday tasks and make information more accessible.</p>
  </div>
  <div class="service-reel"><div class="service-portrait">
   <picture><source media="(max-width:767px)" srcset="/frames/services/mobile/poster.webp">
    <img src="/frames/services/poster.webp" alt="SORA in a sunlit architectural frame" width="1920" height="1080" fetchpriority="${standalone?'high':'low'}" decoding="async">
   </picture><canvas aria-hidden="true"></canvas>
  </div></div>
  </div></div>
  <div class="brand-service-list">${serviceItems.map(([slug,name,description],i)=>`<a href="/solutions/${slug}" style="--row:${i}">
   <span aria-hidden="true">0${i+1}</span>${icon(slug)}<div><h3>${name}</h3><p>${description}</p></div>
   <b aria-hidden="true">↗</b></a>`).join('')}</div>
  <a class="service-link" href="${standalone?'':'/services'}#capabilities">Explore the ecosystem <span aria-hidden="true">↗</span></a>
 </section></services-track>
 ${standalone?'<script defer src="/vendor/gsap.min.js"></script><script defer src="/vendor/ScrollTrigger.min.js"></script>':''}
 <script type="module" src="/services-sequence.js"></script>`;
 const applications = [
  ['Public announcements','Accessible information','/solutions/translation','ISL communication / In development'],
  ['Inclusive education','More ways to learn','/industries#education','Admissions, administration & accessibility'],
  ['Connected pharmacy','Less manual work','/industries#pharmacies','Stock information & consent-based reminders'],
  ['Business automation','A smoother operation','/solutions/automate','Connected systems & everyday workflows'],
 ];
 const solutions = (standalone=false) => `<section class="brand-screen brand-solutions" id="applications" aria-labelledby="applications-title">
  <div class="brand-section-copy"><${standalone?'h1':'h2'} id="applications-title">AI solutions.<br><em>Real needs.</em></${standalone?'h1':'h2'}><p>Explore how teams share public announcements, support students and manage pharmacy stock.</p>${button('/industries','Find your industry','brand-text-button')}</div>
  <div class="application-panels">${applications.map(([name,outcome,href,caption],i)=>`<a class="application-panel panel-${i}" href="${href}"><span class="application-art" style="--slice:${i*100/(applications.length-1)}%"><img src="/images/solutions-panorama.webp" width="1600" height="800" alt="" decoding="async" ${standalone?'':'loading="lazy"'}></span><div><span class="application-caption">${caption}</span><h3>${name}</h3><p>${outcome}<span aria-hidden="true">↗</span></p></div></a>`).join('')}</div>
 </section>`;
 const sora = (standalone=false) => `<meet-sora>
 <section class="brand-screen brand-playground" id="sora" data-manifest="/frames/meet-sora/manifest.json" aria-labelledby="sora-title">
  <div class="meet-heading">
   <${standalone?'h1':'h2'} id="sora-title">Meet <em>SORA.</em></${standalone?'h1':'h2'}>
  </div>
  <div class="meet-media">
   <div class="meet-photo">
    <picture><source media="(max-width:767px)" srcset="/frames/meet-sora/mobile/poster.webp">
     <img class="viewer-poster" src="/frames/meet-sora/poster.webp" width="1920" height="1080" alt="SORA seated on a sunlit stone platform with a hand raised in greeting" decoding="async" ${standalone?'fetchpriority="high"':'loading="lazy"'}>
    </picture>
    <canvas aria-hidden="true"></canvas>
   </div>
   <div class="sora-viewer" data-sora-viewer>
    <div class="viewer-host" tabindex="-1" role="img" aria-label="Interactive SORA. Drag or use left and right arrows to rotate, plus and minus to zoom, Home to reset and Escape to exit."></div>
    <p class="viewer-status" role="status"></p>
   <div class="viewer-toolbar" hidden><button data-exit-sora>Exit playground</button>
    <div class="viewer-rotation"><button data-sora-action="left" aria-label="Rotate SORA left">↶</button><button data-sora-action="right" aria-label="Rotate SORA right">↷</button></div>
    <div><button data-sora-action="in" aria-label="Zoom in">+</button><button data-sora-action="out" aria-label="Zoom out">−</button></div>
    <button data-sora-action="reset" aria-label="Reset SORA view">Reset view</button>
    <label>Expression<select aria-label="Expression" data-sora-gesture><option value="">Choose gesture</option><option>Wave</option><option>Welcome</option><option>Thinking</option><option>Happy</option></select></label>
    <label>Detail<select aria-label="Detail" data-sora-quality><option value="auto">Optimized</option><option value="master">Studio</option></select></label>
   </div>

   </div>
  </div>
  <div class="meet-copy">
   <p>Meet the personality behind Signora AI. An intelligent, expressive humanoid designed to bring technology closer to people.</p>
   <div class="meet-actions">
    <button class="brand-button" type="button" data-start-sora hidden>Try the playground <span aria-hidden="true">&rarr;</span></button>
    <button class="meet-watch" type="button" hidden>Watch introduction</button>
   </div>
   <ul class="meet-features">
    <li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 7 12 2l10 5v10l-10 5-10-5ZM2 7l10 5 10-5M12 12v10"/></svg>Interactive 3D Experience</li>
    <li>${icon('translation')}Expressive Gestures</li>
    <li>${icon('heart')}Human-Centered Intelligence</li>
   </ul>
  </div>
 </section>
 </meet-sora>
 ${standalone?'<script defer src="/vendor/gsap.min.js"></script><script defer src="/vendor/ScrollTrigger.min.js"></script>':''}
 <script type="module" src="/meet-sora.js"></script>`;
 const values = [
  ['heart','Human First','Technology built around the people who use it.','/solutions/translation'],
  ['jarvis','Practical AI','Useful tools for everyday work.','/solutions'],
  ['leaf','Meaningful Impact','Design information for more people.','/industries']
 ];
 const journey = [
  ['sora-story','Our starting point','We build AI around the people who use it, from a customer asking a question to the team answering it.'],
  ['sora-editorial','Everyday work','Our assistants keep track of conversations, answer calls and help teams follow up.'],
  ['contact-courtyard','Where we’re going','We’re developing ways to share announcements in Indian Sign Language so more people can follow along.']
 ];
 const about = (standalone=false) => `<section class="brand-screen brand-about" id="story" tabindex="-1" aria-labelledby="about-title">
  <img class="story-art" src="/images/sora-story.webp" alt="SORA standing with arms folded in a sunlit courtyard" ${standalone?'fetchpriority="high"':'loading="lazy"'} width="1672" height="941">
  <div class="story-intro">
   <span class="story-label"><b aria-hidden="true">✦</b> About <span>Signora AI</span></span>
   <${standalone?'h1':'h2'} id="about-title">Our <em>Story.</em></${standalone?'h1':'h2'}>
   <p>Signora AI builds human-centered systems that bridge technology and real-world impact, from intelligent automation to inclusive communication.</p>
   <div class="story-actions">${button(standalone?'#mission':'/about#mission','Get to know us')}
    <button class="story-play" type="button" aria-haspopup="dialog" hidden><span aria-hidden="true">▶</span>Watch Our Journey</button>
   </div>
  </div>
  <div class="story-values">${values.map(([symbol,title,copy,url])=>`<a href="${url}">${icon(symbol)}<div><h3>${title}</h3><p>${copy}</p></div><span aria-hidden="true">↗</span></a>`).join('')}</div>
  <dialog class="journey" aria-label="Our journey">
   <form method="dialog"><button aria-label="Close journey">×</button></form>
   ${journey.map(([image,title,copy])=>`<section hidden style="background-image:url('/images/${image}.webp')"><h3>${title}</h3><p>${copy}</p></section>`).join('')}
   <div><button data-step="-1">Previous</button><output></output><button data-toggle>Pause</button><button data-step="1">Next</button></div>
  </dialog>
 </section>`;
 const conversation = (standalone=false) => {
  const paths = {
   name:'M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2M17 6a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z',
   email:'M2 4h20v16H2ZM2 5l10 8 10-8',
   business:'M3 22V2h12v20M15 8h6v14H3M7 7h1m3 0h1M7 11h1m3 0h1M7 15h1m3 0h1M9 22v-4',
   phone:'M6 2 3 3q-3 4 5 13 9 8 13 5l1-4-6-3-2 3q-5-3-7-7l3-2-3-6Z',
   solution:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
   challenge:'M2 3h20v15H10l-5 4v-4H2ZM8 10l3 3 5-5',
   shield:'M12 2 3 6v6q0 6 9 10 9-4 9-10V6ZM8 11l3 3 5-5',
   team:'M2 21v-2q0-6 7-6t7 6v2M13 6a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM16 3q7 3 0 7m1 4q5 0 5 7'
  };
  const line = key=>`<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[key]}"/></svg>`;
  const field = (name,label,control)=>`<label class="inquiry-field">${line(name)}${control}<span>${label}</span></label>`;
  return `<section class="brand-screen brand-contact garden-contact" id="connect" aria-labelledby="contact-title">
   <img src="/images/contact-garden.webp" width="1881" height="836" alt="" ${standalone?'fetchpriority="high"':'loading="lazy"'}>
   <svg class="garden-arc" viewBox="0 0 650 800" preserveAspectRatio="none" aria-hidden="true"><path d="M-4 148Q285 -66 590 164M-4 646Q300 880 590 642"/></svg>
   <div class="garden-copy">
    <p class="garden-intro">Let’s create something meaningful</p>
    <${standalone?'h1':'h2'} id="contact-title">Let’s build<br><em>together<span>.</span></em></${standalone?'h1':'h2'}>
    <p>Have a project, idea or use case in mind?<br>Tell us what you want to improve, who it’s for and where you need a hand.</p>
    <ul><li>${icon('automate')}Quick<br>Response</li><li>${line('team')}Expert<br>Consultation</li><li>${line('shield')}Project<br>Collaboration</li></ul>
   </div>
   <form class="conversation" id="enquiry" method="post" action="/api/contact" aria-labelledby="conversation-title" aria-describedby="delivery-note">
    <div class="conversation-heading">${icon('chat')}<div><${standalone?'h2':'h3'} id="conversation-title">Start a Conversation</${standalone?'h2':'h3'}><p>Required fields are marked *.</p></div></div>
    <div class="inquiry-fields">
     ${field('name','Your Name *','<input name="name" autocomplete="name" maxlength="100" required placeholder=" ">')}
     ${field('email','Work Email *','<input type="email" name="email" autocomplete="email" maxlength="254" required placeholder=" ">')}
     ${field('business','Company / Organization','<input name="business" autocomplete="organization" maxlength="150" placeholder=" ">')}
     ${field('phone','Phone Number','<input type="tel" name="phone" autocomplete="tel" maxlength="32" placeholder=" ">')}
    </div>
    ${field('solution','What are you looking for? *',`<select name="solution" required><option value=""></option>${contactServices.map(label=>`<option>${esc(label)}</option>`).join('')}</select>`)}
    ${field('challenge','Tell us about your project *','<textarea name="challenge" rows="3" required maxlength="4000" placeholder=" "></textarea>')}
    <input class="trap" name="website" tabindex="-1" autocomplete="off" aria-label="Leave blank">
    <div class="inquiry-end">
     <div><details><summary>Add industry or budget</summary><label>Industry<input name="industry" maxlength="100"></label><label>Budget range<select name="budget"><option value="">Prefer not to say</option>${budgets.slice(1).map(value=>`<option>${esc(value)}</option>`).join('')}</select></label></details>
     <label class="inquiry-consent"><input type="checkbox" name="consent" required> I agree to be contacted about this inquiry. *</label></div>
     <button type="submit">Send Inquiry <span aria-hidden="true">→</span></button>
    </div>
    <p id="delivery-note">We use your details to respond to your business inquiry.</p>
    <p class="inquiry-result" role="status" tabindex="-1" hidden></p>
    <noscript>Please enable JavaScript to track delivery and keep your details if a retry is needed.</noscript>
   </form>
   <script src="/contact.js" defer></script>
  </section>`;
 };
 const contact = (standalone=false) => `<section class="brand-screen brand-contact" id="connect" aria-labelledby="contact-title">
  <img class="contact-scenery" src="/images/contact-courtyard.webp" alt="Sunlight and an olive tree in a quiet circular courtyard" width="1536" height="864" loading="lazy">
  <div class="brand-section-copy"><${standalone?'h1':'h2'} id="contact-title">Let’s build<br><em>together.</em></${standalone?'h1':'h2'}><p>Have a project, idea or use case in mind?<br>Let’s explore how Signora AI can work for you.</p>${button(standalone?'#enquiry':'/contact','Get in touch')}</div>
 </section>`;
 const productCatalogue = `<section class="brand-detail" id="capabilities"><p class="brand-kicker">ONE CONNECTED ECOSYSTEM</p><h2>Start with what<br><em>matters to you.</em></h2><div class="brand-product-catalogue">${Object.entries(products).map(([slug,p])=>`<a href="/solutions/${slug}">${icon(slug)}<div><h3>Signora ${p[0]}</h3><p>${p[2]}</p><span>${p[3]}</span></div><b aria-hidden="true">↗</b></a>`).join('')}</div></section>`;
 const industryDetails = `<section class="brand-detail brand-industry-detail"><p class="brand-kicker">BUILT AROUND YOUR BUSINESS</p><h2>Your world.<br><em>Understood.</em></h2><div class="brand-industry-grid">${Object.entries(industries).map(([name,description])=>`<article id="${name.startsWith('Education')?'education':name.startsWith('Pharmacies')?'pharmacies':name.toLowerCase().replace(/[^a-z]+/g,'-')}"><h3>${name}</h3><p>${description}</p><a href="/contact">Talk through your use case <span aria-hidden="true">↗</span></a></article>`).join('')}</div></section>`;
 return {
  home:()=>`<main id="main">${sequenceHero}${services()}${solutions()}${sora()}${about()}${conversation()}</main>`,
  services:()=>`<main id="main" class="brand-destination">${services(true)}${productCatalogue}${contact()}</main>`,
  solutions:()=>`<main id="main" class="brand-destination">${solutions(true)}${productCatalogue}${contact()}</main>`,
  industries:()=>`<main id="main" class="brand-destination">${solutions(true)}${industryDetails}${contact()}</main>`,
  sora:()=>`<main id="main" class="brand-destination">${sora(true)}<section class="brand-detail sora-details"><p class="brand-kicker">A CHARACTER WITH PURPOSE</p><h2>A familiar face.<br><em>A human perspective.</em></h2><p>SORA brings the Signora ecosystem to life. Explore a few expressions above, or discover the people-centered thinking behind the character.</p><p>These expressive animations are for character interaction. They are not Indian Sign Language.</p>${button('/solutions/translation','Explore our accessibility initiative')}</section>${contact()}</main>`,
  about:()=>`<main id="main" class="brand-destination">${about(true)}<section id="mission" class="brand-detail brand-mission"><p class="brand-kicker">WHY WE BUILD</p><h2>Intelligence<br><em>with a purpose.</em></h2><div><article><h3>Our mission</h3><p>Make advanced artificial intelligence practical, accessible and valuable for businesses, institutions and individuals.</p></article><article><h3>Our vision</h3><p>A connected ecosystem where intelligent digital systems understand, communicate, act and empower people.</p></article><article><h3>Communication for everyone</h3><p>Our Translation initiative is developing ways to improve accessible communication through Indian Sign Language. The project owner reports MoUs with two government schools serving deaf students to support that work.</p>${button('/solutions/translation','Meet the initiative','brand-text-button')}</article></div></section>${contact()}</main>`,
  contact:()=>`<main id="main" class="brand-destination">${conversation(true)}</main>`,
  product:key=>{const p=products[key];return `<main id="main" class="brand-destination"><section class="brand-screen brand-product-hero"><img class="product-scenery" src="/images/sora-editorial.webp" alt="SORA in a sunlit architectural courtyard" width="1600" height="900"><div class="brand-section-copy"><p class="brand-chapter">SIGNORA / ${p[0].toUpperCase()}<i aria-hidden="true"></i></p><h1>${p[1]}</h1><p>${p[2]}</p>${button('/contact','Explore the possibilities')}</div></section><section class="brand-detail brand-product-detail"><div><p class="brand-kicker">${key==='translation'?'AN INITIATIVE IN DEVELOPMENT':'BUILT AROUND YOUR BUSINESS'}</p><h2>${key==='translation'?'Communication.<br><em>For everyone.</em>':'Practical by design.<br><em>Personal to you.</em>'}</h2><ul>${p[3].split(' · ').map(item=>`<li>${item}</li>`).join('')}</ul></div><div>${key==='chat'?demo:`<h3>${key==='translation'?'Developing with care':'Start with your context'}</h3><p>${key==='translation'?'This initiative explores voice and text to Indian Sign Language through a 3D avatar. Verified ISL animations are not available on this website. The project owner reports MoUs with two government schools serving deaf students. No deployment or production-readiness claim is made.':'The right solution starts with understanding your customers, your people and the systems you already use. We’ll explore the workflow together and identify where AI can make a useful difference.'}</p>${button('/contact','Let’s talk','brand-text-button')}`}</div></section>${contact()}</main>`;},
 };
};

