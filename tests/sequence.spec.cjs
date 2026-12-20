const { test, expect } = require('@playwright/test');
const stats = page => page.evaluate(()=>document.querySelector('[data-sora-sequence]').scrollSequence.getStats());
async function ready(page) {
 await page.goto('/');
 // The preloader restores scroll position and releases the scrollbar gutter on exit.
 await page.waitForSelector('html:not(.preloader-active):not(.preloader-revealing)',{timeout:16000});
 await expect.poll(async()=>(await stats(page))?.drawn).toBe(0);
}
async function seek(page, progress, frameCount) {
 await page.evaluate(p=>{
   const trigger=document.querySelector('[data-sora-sequence]').scrollSequence.tween.scrollTrigger;
   window.scrollTo({top: trigger.start+(trigger.end-trigger.start)*p,behavior:'instant'});
 },progress);
 await expect.poll(async()=>(await stats(page)).target).toBe(Math.round(progress*(frameCount-1)));
 await expect.poll(async()=>(await stats(page)).drawn).toBe(Math.round(progress*(frameCount-1)));
}
test('desktop: complete forward/reverse mapping, rapid changes, cache bounds and cleanup',async({page},testInfo)=>{
 await page.setViewportSize({width:1440,height:1000});
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await ready(page);
  expect((await stats(page)).loads).toBeLessThan(20);
 await expect(page.locator('.sequence-canvas')).toHaveCount(1);
 const distance=await page.evaluate(()=>{const t=document.querySelector('[data-sora-sequence]').scrollSequence.tween.scrollTrigger;return t.end-t.start;});
 expect(distance).toBeCloseTo(5000, 1);
 for(const p of [.1,.3,.5,.7,.9,1,.65,.2,0]) await seek(page,p,600);
 await page.evaluate(async()=>{const t=document.querySelector('[data-sora-sequence]').scrollSequence.tween.scrollTrigger;for(const p of [.9,.1,.8,.2,.95,.02,.5]){scrollTo({top:t.start+(t.end-t.start)*p,behavior:'instant'});await new Promise(r=>setTimeout(r,18));}});
 await seek(page,.5,600);
 expect(await page.evaluate(()=>document.querySelector('[data-sora-sequence]').scrollSequence.frameURL(599))).toContain('/frame_0600.webp');
 await page.screenshot({path:testInfo.outputPath('desktop-understands.png')});
 await page.waitForTimeout(600);
 const before=await stats(page);
 await page.waitForTimeout(600);
 const after=await stats(page);
 expect(after.loads).toBe(before.loads);
 expect(after.decodedBytes).toBeLessThanOrEqual(after.budgetBytes);
 expect(after.inFlight).toBeLessThanOrEqual(2);
 expect(after.errors).toBe(0);expect(errors).toEqual([]);
 await testInfo.attach('desktop-metrics',{body:JSON.stringify(after,null,2),contentType:'application/json'});
 await page.evaluate(()=>document.querySelector('[data-sora-sequence]').scrollSequence.destroy());
 expect((await stats(page)).decodedBytes).toBe(0);
 expect(await page.locator('.pin-spacer').count()).toBe(0);
});
test('render performance under 4x CPU slowdown',async({page},testInfo)=>{
 await page.setViewportSize({width:1440,height:900});
 const session=await page.context().newCDPSession(page);
 await session.send('Emulation.setCPUThrottlingRate',{rate:4});
 await ready(page);
 const cadence=await page.evaluate(async()=>{
   const s=document.querySelector('[data-sora-sequence]').scrollSequence;
   const t=s.tween.scrollTrigger, samples=[];let previous=performance.now();
   for(let i=0;i<=100;i++){
     await new Promise(requestAnimationFrame);
     const now=performance.now();samples.push(now-previous);previous=now;
     scrollTo({top:t.start+(t.end-t.start)*i/100,behavior:'instant'});
   }
   return {samples,stats:s.getStats()};
 });
 await session.send('Emulation.setCPUThrottlingRate',{rate:1});
 await seek(page,1,600);
 cadence.settledStats=await stats(page);
 expect(cadence.stats.peakBytes).toBeLessThanOrEqual(cadence.stats.budgetBytes);
 await testInfo.attach('throttled-render-metrics',{body:JSON.stringify(cadence,null,2),contentType:'application/json'});
});
test('coalesces scroll-driven work to one render frame',async({page})=>{
 await ready(page);
 const result=await page.evaluate(async()=>{
   const s=document.querySelector('[data-sora-sequence]').scrollSequence;
   const original=s.updateCopy;
   let copies=0;
   s.updateCopy=function(){copies++;return original.call(this)};
   for(let i=1;i<=100;i++) s.update(i/100);
   const before=copies;
   await new Promise(requestAnimationFrame);
   s.updateCopy=original;
   return {before,copies,target:s.target};
 });
 expect(result.before).toBe(0);
 expect(result.copies).toBe(1);
 expect(result.target).toBe(599);
});
test('responsive composition and mobile sequence',async({page},testInfo)=>{
 for(const width of [360,390,768,1024,1440,1920]){
   await page.setViewportSize({width,height:width<768?844:1000});
   await ready(page);
   const mode=width<768?'mobile':'desktop';
   expect((await stats(page)).mode).toBe(mode);
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
   await seek(page,.5,width<768?300:600);
   const mediaRect=await page.locator('.sequence-media').boundingBox();
   expect(mediaRect.width).toBe(width);
   expect(mediaRect.height).toBe(width<768?844:1000);
   expect(mediaRect.x).toBe(0);
   expect(Math.abs(mediaRect.y)).toBeLessThan(1);
   const distance=await page.evaluate(()=>{const t=document.querySelector('[data-sora-sequence]').scrollSequence.tween.scrollTrigger;return t.end-t.start;});
   expect(distance).toBeCloseTo(width<768?2954:5000, 1);
   await page.screenshot({path:testInfo.outputPath(`viewport-${width}.png`)});
   await seek(page,1,width<768?300:600);
   await seek(page,0,width<768?300:600);
   expect((await stats(page)).decodedBytes).toBeLessThanOrEqual((await stats(page)).budgetBytes);
 }
});
test('reduced motion uses poster, no pin and no frame downloads; runtime preference change works',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});
 const frames=[];page.on('request',r=>{if(/frame_\d/.test(r.url()))frames.push(r.url());});
 await page.goto('/');
 await expect(page.locator('.sequence-static')).toHaveCount(1);
 expect(await page.locator('.pin-spacer').count()).toBe(0);
 expect(frames).toEqual([]);
 await expect(page.locator('.sequence-poster')).toBeVisible();
 await page.emulateMedia({reducedMotion:'no-preference'});
 await page.waitForTimeout(500);
 await expect.poll(async()=>(await stats(page)).drawn).toBe(0);
 await page.waitForTimeout(150);
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.waitForTimeout(500);
 await expect.poll(async()=>(await stats(page)).decodedBytes).toBe(0);
});
test('slow and missing frames keep a visible poster or previous frame',async({page})=>{
 await page.route('**/frame_*.webp',async route=>{await new Promise(r=>setTimeout(r,150));await route.continue();});
 await ready(page);
 await seek(page,.9,600);
 expect((await stats(page)).inFlight).toBeLessThanOrEqual(2);
 await page.unrouteAll({behavior:'wait'});
 await page.route('**/frame_*.webp',route=>route.fulfill({status:404,body:''}));
 await page.evaluate(()=>{const t=document.querySelector('[data-sora-sequence]').scrollSequence.tween.scrollTrigger;scrollTo({top:t.start+(t.end-t.start)*.3,behavior:'instant'});});
 await expect.poll(async()=>(await stats(page)).errors).toBeGreaterThan(0);
 await expect(page.locator('.sequence-poster')).toBeVisible();
 expect((await stats(page)).errors).toBeGreaterThan(0);
});
test('runtime breakpoint changes dispose the old cache and select mobile assets',async({page})=>{
 await ready(page);
 await seek(page,.5,600);
 await page.setViewportSize({width:390,height:844});
 await expect.poll(async()=>(await stats(page)).mode).toBe('mobile');
 await seek(page,.5,300);
 expect((await stats(page)).decodedBytes).toBeLessThanOrEqual(24*1024*1024);
});
test('without JavaScript the poster, message and navigation remain usable',async({browser,baseURL})=>{
 const context=await browser.newContext({javaScriptEnabled:false});
 const page=await context.newPage();await page.goto(baseURL);
 await expect(page.locator('.sequence-poster')).toBeVisible();
 await expect(page.locator('.sequence-chapter').first()).toBeVisible();
 expect(await page.locator('.pin-spacer').count()).toBe(0);
 await context.close();
});
test('reference styling uses local fonts with usable hero links',async({page},testInfo)=>{
 for(const width of [390,1440]){
  await page.setViewportSize({width,height:900});
  await ready(page);
  await page.evaluate(()=>document.fonts.ready);
  const fonts=await page.evaluate(()=>({headline:document.fonts.check('italic 480 64px Fraunces'),body:document.fonts.check('16px "Manrope"'),family:getComputedStyle(document.querySelector('.sequence-chapter h2')).fontFamily,accentFamily:getComputedStyle(document.querySelector('.sequence-chapter h2 em')).fontFamily}));
  expect(fonts.headline).toBe(true);expect(fonts.body).toBe(true);expect(fonts.family).toContain('Manrope');expect(fonts.accentFamily).toContain('Fraunces');
  const paragraph=await page.locator('.sequence-chapter').first().locator('p').boundingBox();
  const actions=await page.locator('.sequence-actions').boundingBox();
  expect(paragraph.y+paragraph.height).toBeLessThan(actions.y);
  await expect(page.getByRole('link',{name:'Explore Solutions',exact:true})).toHaveAttribute('href','/solutions');
  await expect(page.getByRole('link',{name:'Explore Our Story'})).toHaveAttribute('href','#story');
  await page.screenshot({path:testInfo.outputPath(`reference-${width}.png`)});
 }
});
