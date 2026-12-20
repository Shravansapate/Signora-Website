const {test,expect}=require('@playwright/test');

for(const [width,height,path] of [[1440,900,'/'],[1366,768,'/sora'],[390,844,'/sora'],[820,980,'/sora']]){
 test('Meet SORA greeting, reverse, pause, reduced motion and disposal '+width,async({page},testInfo)=>{
  const models=[],errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',req=>{if(req.url().endsWith('.glb'))models.push(req.url())});
  await page.setViewportSize({width,height});await page.goto(path);
  await page.waitForSelector('html:not(.preloader-active):not(.preloader-revealing)',{timeout:16000});
  await page.evaluate(()=>document.fonts.ready);
  await page.waitForFunction(()=>!!document.querySelector('#sora').greeting?.tween);
  if(path==='/')await page.waitForFunction(()=>!!document.querySelector('#services').servicesSequence?.tween && !!document.querySelector('.sequence-hero').scrollSequence?.tween);
  const section=page.locator('#sora');
  const frameURLs=await section.evaluate(el=>[el.greeting.frameURL(0),el.greeting.frameURL(1)]);
  expect(new URL(frameURLs[0],'http://localhost').pathname).toBe(width<768?'/frames/meet-sora/mobile/poster.webp':'/frames/meet-sora/poster.webp');
  expect(new URL(frameURLs[1],'http://localhost').pathname).toContain(`/frames/meet-sora/optimized/${width<768?'mobile':'desktop'}/frame_`);
  const state=()=>section.evaluate(el=>({source:el.greeting.source,...el.greeting.getStats()}));
  async function seek(fraction,source){
   await section.evaluate((el,f)=>{
    const t=el.greeting.tween.scrollTrigger;
    scrollTo({top:t.start+f*(t.end-t.start),behavior:'instant'});
   },fraction);
   await expect.poll(async()=>Math.abs((await state()).source-source)).toBeLessThanOrEqual(2);
   await expect.poll(async()=>{const s=await state();return s.drawn===s.target}).toBe(true);
  }
  await seek(.1,1);await seek(.4,120);await seek(.65,245);
  const box=await section.locator('.meet-photo').boundingBox();
  expect(box.x+box.width*.48).toBeGreaterThan(0);
  expect(box.y+box.height*.14).toBeGreaterThan(71);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:testInfo.outputPath('wave-'+width+'.jpg')});
  await seek(1,480);await seek(.4,120);
  const stats=await state();
  expect(stats.errors).toBe(0);expect(stats.peakBytes).toBeLessThanOrEqual(stats.budgetBytes);
  expect(stats.inFlight).toBeLessThanOrEqual(2);
  const watch=page.locator('.meet-watch');
  await watch.click();await expect(watch).toHaveText('Pause introduction');
  await page.waitForTimeout(300);await watch.click();await expect(watch).toHaveText('Resume introduction');
  const paused=(await state()).source;await page.waitForTimeout(100);expect((await state()).source).toBe(paused);
  await seek(.8,320);
  await expect(watch).toHaveText('Watch introduction');
  expect(models).toEqual([]);
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect.poll(async()=>(await state()).decodedBytes).toBe(0);
  await expect(watch).toBeHidden();
  await expect(section.locator('.viewer-poster')).toBeVisible();
  expect(await section.evaluate(el=>{const g=el.greeting;el.parentElement.remove();return g.destroyed&&!g.raf&&!g.pending.size})).toBe(true);
  expect(errors).toEqual([]);
 });
}
test('Meet SORA exits with Escape and restores the invitation',async({page})=>{
 await page.goto('/sora');
 const start=page.locator('[data-start-sora]');
 await start.click();await expect(page.locator('.viewer-host')).toBeFocused({timeout:15000});
 await page.keyboard.press('Escape');await expect(start).toBeFocused();
 await expect(page.locator('.viewer-host canvas')).toHaveCount(0);
 await expect(page.locator('.meet-watch')).toBeVisible();
 await expect(page.locator('.meet-photo')).toHaveCSS('opacity','1');
});
