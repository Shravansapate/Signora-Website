const {test,expect}=require('@playwright/test');

test.use({isMobile:true,hasTouch:true,viewport:{width:390,height:715},deviceScaleFactor:2});

test('touch scrolling survives toolbar resize, reverse swipes and sticky release',async({page})=>{
  await page.goto('/');
  await page.waitForSelector('html:not(.preloader-active):not(.preloader-revealing)');
  await page.waitForFunction(()=>!!document.querySelector('#services').servicesSequence?.tween);
  const cdp=await page.context().newCDPSession(page);
  async function swipe(from,to){
    const touch=(type,y)=>cdp.send('Input.dispatchTouchEvent',{
      type,touchPoints:y==null?[]:[{x:176,y}]
    });
    await touch('touchStart',from);
    for(let i=1;i<=10;i++){
      await touch('touchMove',Math.round(from+(to-from)*i/10));
      await page.waitForTimeout(20);
    }
    await page.waitForTimeout(130);
    await touch('touchEnd');
    await page.waitForTimeout(450);
  }
  const y=()=>page.evaluate(()=>scrollY);
  const frame=section=>page.evaluate(section=>{
    const root=document.querySelector(section);
    return (root.scrollSequence||root.servicesSequence).target;
  },section);
  await swipe(580,220);
  const forward=await y();
  expect(forward).toBeGreaterThan(150);
  await swipe(220,430);
  expect(await y()).toBeLessThan(forward);
  for(const sel of ['.sequence-hero','#services']){
    const stage=page.locator(sel==='#services'?'.service-portrait':'.sequence-stage');
    const end=await page.locator(sel).evaluate(el=>{
      const t=(el.scrollSequence||el.servicesSequence).tween.scrollTrigger;
      scrollTo({top:t.start+.53*(t.end-t.start),behavior:'instant'});
      return t.end;
    });
    await page.waitForTimeout(550);
    const initial=await frame(sel),offset=await y(),top=(await stage.boundingBox()).y;
    expect(initial).toBeGreaterThan(0);
    for(const height of [794,715]){
      await page.setViewportSize({width:390,height});
      await page.waitForTimeout(500);
      expect(await y()).toBe(offset);
      expect(await frame(sel)).toBe(initial);
      expect((await stage.boundingBox()).y).toBeCloseTo(top,0);
      if(sel==='.sequence-hero')expect((await page.locator('.sequence-media').boundingBox()).height).toBeGreaterThanOrEqual(height);
    }
    await page.evaluate(end=>scrollTo({top:end-60,behavior:'instant'}),end);
    await swipe(580,210);
    expect(await y()).toBeGreaterThan(end);
    expect((await stage.boundingBox()).y).toBeLessThan(top-40);
  }
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect(page.locator('.sequence-hero')).not.toHaveClass(/sequence-sticky/);
  await expect(page.locator('.services-track')).not.toHaveClass(/has-motion/);
});
