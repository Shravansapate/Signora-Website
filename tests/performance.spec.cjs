const { test, expect } = require('@playwright/test');

test('reduced motion opens both standalone reels without a frame timeout', async ({ page }) => {
  const frames = [];
  page.on('request', request => {
    if (/frame_\d+\.webp/.test(request.url())) frames.push(request.url());
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const path of ['/services', '/sora']) {
    await page.goto(path);
    await expect(page.locator('html')).toHaveAttribute('data-preloader', 'active');
    const state = await page.evaluate(() => window.SignoraPreloader.getSnapshot());
    expect(state.failed).toEqual([]);
    expect(state.completed).toContain('sequenceBuffer');
  }
  expect(frames).toEqual([]);
});

test('homepage boot leaves the lower artwork and 3D models deferred', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const requests = [];
  page.on('request', request => requests.push(new URL(request.url()).pathname));
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-preloader', 'active');
  expect(requests.filter(path => /^\/(images|models|vendor\/three)\/|^\/frames\/.*\.webp$/.test(path))).toEqual([]);
  for (const path of ['/scroll-sequence.js', '/vendor/gsap.min.js', '/vendor/ScrollTrigger.min.js', '/animations/sora/manifest.json']) {
    expect(requests.filter(url => url === path)).toHaveLength(1);
  }
  await page.locator('#applications').evaluate(el => el.scrollIntoView({ behavior: 'instant' }));
  await expect.poll(() => page.locator('#applications img').first().evaluate(img => img.naturalWidth)).toBe(1600);
});

test('rapid reversals on a slow connection settle exactly and stop background work', async ({ page }) => {
  await page.route('**/frame_*.webp', async route => {
    await new Promise(resolve => setTimeout(resolve, 140));
    await route.continue();
  });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-preloader', 'active');
  const result = await page.evaluate(async () => {
    const player = document.querySelector('.sequence-hero').scrollSequence;
    const trigger = player.tween.scrollTrigger;
    let peakRequests = 0, peakDecodes = 0;
    for (const [from, to] of [[0, .85], [.85, .2], [.2, .5]]) {
      const leg = performance.now();
      let progress;
      do {
        await new Promise(requestAnimationFrame);
        progress = Math.min(1, (performance.now() - leg) / 650);
        const fraction = from + progress * (to - from);
        scrollTo({ top: trigger.start + fraction * (trigger.end - trigger.start), behavior: 'instant' });
        peakRequests = Math.max(peakRequests, player.pending.size);
        peakDecodes = Math.max(peakDecodes, player.decoding.size);
      } while (progress < 1);
    }
    return { peakRequests, peakDecodes, draws: player.metrics.draws };
  });
  expect(result.peakRequests).toBeLessThanOrEqual(4);
  expect(result.peakDecodes).toBeLessThanOrEqual(2);
  expect(result.draws).toBeGreaterThan(4);
  await page.waitForFunction(() => {
    const s = document.querySelector('.sequence-hero').scrollSequence;
    return s.drawn === 300 && s.target === 300 && !s.pending.size && !s.settleTimer && !s.raf;
  }, null, { timeout: 5000 });
  const stats = () => page.evaluate(() => document.querySelector('.sequence-hero').scrollSequence.getStats());
  const idle = await stats();
  expect(idle.peakBytes).toBeLessThanOrEqual(idle.budgetBytes);
  await page.waitForTimeout(400);
  expect((await stats()).loads).toBe(idle.loads);
  await page.unrouteAll({ behavior: 'wait' });
});
