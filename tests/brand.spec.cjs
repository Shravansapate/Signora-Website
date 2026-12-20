const {test,expect}=require('@playwright/test');

test('six-screen story and destination pages fit all target widths',async({page},testInfo)=>{
 for(const width of [320,360,375,390,430,768,1024,1280,1440,1920,2560]){
  await page.setViewportSize({width,height:width<768?844:960});
  for(const path of ['/services','/solutions','/about','/contact','/industries','/solutions/chat']){
   const response=await page.goto(path);expect(response.status()).toBe(200);
   await page.evaluate(()=>document.fonts.ready);
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
   await expect(page.locator('h1')).toHaveCount(1);
   for(const img of await page.locator('.brand-screen img').all()){
    await img.evaluate(img=>img.closest('.brand-screen').scrollIntoView({behavior:'instant'}));
    await expect.poll(()=>img.evaluate(img=>img.complete&&img.naturalWidth>0)).toBe(true);
   }
   if([390,1440].includes(width)) {await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:testInfo.outputPath(`${path.replaceAll('/','-')}-${width}.png`)});}
  }
 }
 await page.goto('/');
 await expect(page.locator('.sequence-hero')).toHaveCount(1);
 await expect(page.locator('.brand-screen')).toHaveCount(5);
});

test('solution panels show distinct crops of the panorama',async({page})=>{
 await page.setViewportSize({width:1440,height:960});
 await page.goto('/solutions');
 const panels=page.locator('.application-panel');
 await expect(panels).toHaveCount(4);
 await page.locator('.application-panels').scrollIntoViewIfNeeded();
 await expect.poll(()=>panels.locator('img').evaluateAll(images=>images.every(img=>img.complete&&img.naturalWidth===1600))).toBe(true);
 const crops=await panels.locator('.application-art img').evaluateAll(images=>images.map(img=>({
  fit:getComputedStyle(img).objectFit,
  position:getComputedStyle(img).objectPosition
 })));
 expect(crops.every(crop=>crop.fit==='cover')).toBe(true);
 expect(new Set(crops.map(crop=>crop.position)).size).toBe(4);
 expect(crops[0].position).toBe('0% 50%');
 expect(crops[3].position).toBe('100% 50%');
});

test('footer exposes the Signora AI Instagram profile with an accessible icon link',async({page})=>{
 await page.goto('/');
 const instagram=page.getByRole('link',{name:'Follow Signora AI on Instagram (opens in a new tab)'});
 await expect(instagram).toHaveAttribute('href','https://www.instagram.com/signora_ai/');
 await expect(instagram).toHaveAttribute('target','_blank');
 await expect(instagram).toHaveAttribute('rel','noopener noreferrer');
 await expect(instagram.locator('svg')).toHaveAttribute('aria-hidden','true');
});


for(const [width,height,path] of [[1440,960,'/'],[820,980,'/services'],[390,844,'/services']]){
 test('Services scrub, hand clearance, cache and cleanup at '+width,async({page},testInfo)=>{
  await page.setViewportSize({width,height});
  await page.goto(path);
  await page.waitForSelector('html:not(.preloader-active):not(.preloader-revealing)',{timeout:16000});
  await page.evaluate(()=>document.fonts.ready);
  const section=page.locator('#services');
  await page.waitForFunction(()=>!!document.querySelector('#services').servicesSequence?.tween);
  if(path==='/') await page.waitForFunction(()=>!!document.querySelector('.sequence-hero').scrollSequence?.tween);
  const state=()=>section.evaluate(el=>{const s=el.servicesSequence;return {...s.getStats(),source:s.source}});
  const frameURLs=await section.evaluate(el=>[el.servicesSequence.frameURL(0),el.servicesSequence.frameURL(1)]);
  expect(new URL(frameURLs[0],'http://localhost').pathname).toBe(width<768?'/frames/services/mobile/poster.webp':'/frames/services/poster.webp');
  expect(new URL(frameURLs[1],'http://localhost').pathname).toContain(`/frames/services/optimized/${width<768?'mobile':'desktop'}/frame_`);
  const seek=async(p,frame)=>{
   await section.evaluate((el,p)=>{
    const t=el.servicesSequence.tween.scrollTrigger;
    scrollTo({top:t.start+p*(t.end-t.start),behavior:'instant'});
   },p);
   await expect.poll(async()=>Math.abs((await state()).source-frame)).toBeLessThanOrEqual(1);
   await expect.poll(async()=>{const s=await state();return s.drawn===s.target}).toBe(true);
  };
  await seek(.1,1);
  await seek(.35,120);
  await seek(.8,320);
  const art=await section.locator('canvas').boundingBox();
  expect(art.x+art.width*.17).toBeGreaterThan(0);
  expect(art.x+art.width*.64).toBeLessThan(width);
  expect(art.y+art.height*.93).toBeLessThan(height);
  await page.screenshot({path:testInfo.outputPath('extended-'+width+'.png')});
  await seek(1,480);
  await seek(.35,120);
  const stats=await state();
  expect(stats.errors).toBe(0);
  expect(stats.peakBytes).toBeLessThanOrEqual(stats.budgetBytes);
  expect(stats.inFlight).toBeLessThanOrEqual(2);
  expect(stats.loads).toBeLessThan(150);
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect.poll(async()=>(await state()).decodedBytes).toBe(0);
  await expect(section.locator('canvas')).toHaveCSS('opacity','0');
  await expect(section.locator('img')).toBeVisible();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.waitForFunction(()=>!!document.querySelector('#services').servicesSequence.tween);
  expect(await section.evaluate(el=>{
   const s=el.servicesSequence;el.parentElement.remove();
   return s.destroyed && !s.cache.size && !s.pending.size && !s.raf;
  })).toBe(true);
 });
}
test('Services catalogue links and static fallback',async({page,request})=>{
 await page.route('**/frames/services/manifest.json',route=>route.abort());
 await page.goto('/services');
 await expect(page.locator('.service-portrait img')).toBeVisible();
 await expect(page.locator('.services-track')).not.toHaveClass(/has-motion/);
 const links=page.locator('.brand-service-list a');
 await expect(links).toHaveCount(6);
 for(const link of await links.all()) expect((await request.get(await link.getAttribute('href'))).status()).toBe(200);
 await page.locator('.service-link').click();
 await expect(page).toHaveURL(/#capabilities$/);
});
test('SORA uses desktop, master and mobile models; gestures, keyboard, zoom and cleanup work',async({page},testInfo)=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const loaded=[];page.on('request',r=>{if(r.url().endsWith('.glb'))loaded.push(r.url());});
 await page.setViewportSize({width:1440,height:960});
 await page.goto('/sora');expect(loaded).toEqual([]);
 await page.locator('[data-start-sora]').click();
 const viewer=page.locator('[data-sora-viewer]');
 await expect(viewer).toHaveAttribute('data-model-variant','desktop',{timeout:20000});
 await expect(page.locator('.viewer-host canvas')).toBeVisible();
 const getPosition=()=>page.evaluate(()=>document.querySelector('[data-sora-viewer]').soraViewer.camera.position.toArray());
 const initial=await getPosition();await page.getByRole('button',{name:'Rotate SORA left'}).click();expect(await getPosition()).not.toEqual(initial);
 await page.getByRole('button',{name:'Zoom in',exact:true}).click();
 const distance=await page.evaluate(()=>{const v=document.querySelector('[data-sora-viewer]').soraViewer;return v.camera.position.distanceTo(v.controls.target);});expect(distance).toBeLessThan(7.8);
 await page.getByLabel('Expression', {exact:true}).selectOption('Welcome');await expect(viewer).toHaveAttribute('data-gesture','Welcome');
 await page.getByLabel('Expression', {exact:true}).selectOption('Wave');await expect(viewer).toHaveAttribute('data-gesture','Wave');
 await page.getByRole('button',{name:'Reset SORA view'}).click();expect(await getPosition()).toEqual(initial);
 await page.locator('.viewer-host').focus();await page.keyboard.press('ArrowRight');expect(await getPosition()).not.toEqual(initial);
 await page.getByLabel('Detail',{exact:true}).selectOption('master');await expect(viewer).toHaveAttribute('data-model-variant','master',{timeout:20000});
 await page.screenshot({path:testInfo.outputPath('sora-master.png')});
 await page.evaluate(()=>document.querySelector('[data-sora-viewer]').soraViewer.destroy());
 await expect(page.locator('.viewer-host canvas')).toHaveCount(0);
 await page.setViewportSize({width:390,height:844});await page.goto('/sora');await page.locator('[data-start-sora]').click();
 await expect(viewer).toHaveAttribute('data-model-variant','mobile',{timeout:20000});
 await page.screenshot({path:testInfo.outputPath('sora-mobile.png')});
 expect(loaded.some(url=>url.endsWith('sora-desktop.glb'))).toBe(true);expect(loaded.some(url=>url.endsWith('sora-master.glb'))).toBe(true);expect(loaded.some(url=>url.endsWith('sora-mobile.glb'))).toBe(true);
 expect(errors).toEqual([]);
});

test('SORA failure retains the poster; reduced motion gestures use a static pose',async({page})=>{
 await page.route('**/*.glb',route=>route.abort());await page.goto('/sora');await page.locator('[data-start-sora]').click();
 await expect(page.locator('.viewer-status')).toContainText('unavailable',{timeout:15000});await expect(page.locator('.viewer-poster')).toBeVisible();
 await page.unrouteAll({behavior:'wait'});await page.emulateMedia({reducedMotion:'reduce'});await page.goto('/sora');await page.locator('[data-start-sora]').click();
 await expect(page.locator('[data-sora-viewer]')).toHaveAttribute('data-model-variant','desktop',{timeout:20000});
 await page.getByLabel('Expression',{exact:true}).selectOption('Thinking');
 expect(await page.evaluate(()=>document.querySelector('[data-sora-viewer]').soraViewer.animationEnd)).toBe(0);
});

test('mobile navigation and enquiry preserve real outcomes',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/services');
 await page.getByRole('button',{name:'Menu',exact:true}).click();await expect(page.locator('#nav')).toBeVisible();
 await page.keyboard.press('Escape');await expect(page.getByRole('button',{name:'Menu',exact:true})).toBeFocused();
 // Never send test submissions from the browser suite, including on a configured host.
 let requests=0;
 await page.route('**/api/contact',async route=>{
  requests++;
  await new Promise(resolve=>setTimeout(resolve,300));
  await route.abort('failed');
 });
 await page.goto('/contact#enquiry');
 const submit=page.getByRole('button',{name:'Send Inquiry'});
 await submit.click();
 await expect(page.getByLabel('Your Name')).toBeFocused();
 expect(requests).toBe(0);
 await page.getByLabel('Your Name').fill('Test Visitor');
 await page.getByLabel('Company / Organization').fill('Example Business');
 await page.getByLabel('Work email').fill('test@example.com');
 await page.getByText('Add industry or budget').click();
 await page.getByLabel('Industry',{exact:true}).fill('Education');
 await page.getByLabel('What are you looking for?').selectOption('AI Chatbots');
 await page.getByLabel('Tell us about your project').fill('An illustrative test enquiry.');
 await page.getByRole('checkbox').check();
 await submit.click();
 await expect(page.locator('#enquiry button[type=submit]')).toBeDisabled();
 await page.locator('#enquiry').evaluate(form=>form.requestSubmit());
 await expect(page.getByRole('alert')).toContainText('confirm delivery');
 await expect(page.getByRole('alert').getByRole('link')).toHaveAttribute('href','mailto:workwithsignora@gmail.com?subject=Signora%20AI%20business%20inquiry');
 await expect(page.getByLabel('Work email')).toHaveValue('test@example.com');
 await expect(page.getByRole('button',{name:'Retry inquiry'})).toBeEnabled();
 expect(requests).toBe(1);
});
