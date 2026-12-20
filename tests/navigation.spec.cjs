const { test, expect } = require('@playwright/test');

test('navigation follows the glass surface and active section in both directions',async({page})=>{
 await page.setViewportSize({width:1366,height:768});
 await page.goto('/');
 await page.waitForFunction(()=>!!document.querySelector('#sora').greeting?.tween &&
  !!document.querySelector('#services').servicesSequence?.tween &&
  !!document.querySelector('.sequence-hero').scrollSequence?.tween);
 const header=page.locator('.header');
 const glass=()=>header.evaluate(el=>getComputedStyle(el,'::before').backdropFilter);
 await expect.poll(glass).toContain('blur(0px)');
 await page.evaluate(()=>scrollTo({top:250,behavior:'instant'}));
 await expect.poll(glass).toContain('blur(4px)');
 const stops=[
  ['services-track','light','Services'],['.brand-solutions','dark','Solutions'],
  ['meet-sora','light','SORA'],['.brand-about','dark','Our Story'],['.brand-contact','light','Contact']
 ];
 for(const [selector,theme,label] of [...stops,...stops.slice(0,-1).reverse()]){
  await page.locator(selector).first().evaluate(el=>scrollTo({top:scrollY+el.getBoundingClientRect().top+20,behavior:'instant'}));
  await expect(header).toHaveAttribute('data-theme',theme);
  await expect(header.locator('a[aria-current]')).toHaveText(label);
  await expect(header).toHaveCSS('top','0px');
 }
 await page.locator('.brand-solutions').first().evaluate(el=>scrollTo({top:scrollY+el.getBoundingClientRect().top-65,behavior:'instant'}));
 await expect(header.locator('a[aria-current]')).toHaveText('Solutions');
 await expect(header).toHaveAttribute('data-theme','light');
 await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
 await expect.poll(glass).toContain('blur(0px)');
 await expect(header.locator('a[aria-current]')).toHaveText('Home');
});

test('navigation fits narrow screens, supports keyboard dismissal and reduced motion',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});
 for(const width of [320,390,768,801,1024,1440]){
  await page.setViewportSize({width,height:780});
  await page.goto('/services');
  const bar=page.locator('.header');
  await expect(bar).toHaveAttribute('data-theme','light');
  expect(await bar.evaluate(el=>el.scrollWidth<=innerWidth)).toBe(true);
  await expect(bar).toHaveCSS('transition-duration','0s');
  if(width<=800){
   const toggle=page.locator('.menu');
   await toggle.click();
   await expect(page.locator('#nav')).toBeVisible();
   await page.keyboard.press('Escape');
   await expect(toggle).toBeFocused();
   await expect(toggle).toHaveAttribute('aria-expanded','false');
  }
 }
});
