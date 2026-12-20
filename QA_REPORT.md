# QA report

## Scroll sequence performance update

The SORA hero retains its complete 600-frame desktop/60 fps and 300-frame mobile/30 fps sequences. All three scroll-driven sequences now use display-sized WebP delivery variants (1440×810 desktop; 960×540 mobile), while the original source images remain unchanged. The shared renderer coalesces scroll state, frame scheduling, chapter-copy updates and canvas drawing into a single animation-frame callback.

For manifest-selected sequence frames, the delivered payload drops from 136,605,018 to 88,643,720 bytes (47,961,298 bytes / 35.1% saved): SORA 39,822,026→26,573,912 (33.3%), Services 34,373,670→23,280,078 (32.3%), and Meet SORA 62,409,322→38,789,730 (37.9%). The 88,643,720-byte derivative set is stored alongside the unchanged originals. Representative frame comparisons across all three reels measured SSIM 0.9883–0.9958; this samples image fidelity and is not a full-sequence visual certification.

Lighthouse 13.9.1 before/after context:

| Environment | Viewport | Performance | FCP | LCP | TBT | CLS | Speed Index | Total bytes |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Before, production site | Desktop | 68 | 946 ms | 2,961 ms | 199 ms | 0.0253 | 3,367 ms | 1,537,111 |
| Before, production site | Mobile | 92 | 927 ms | 927 ms | 317 ms | 0.0090 | 3,048 ms | 814,200 |
| After, local preview after Vercel `--public` build | Desktop | 99 | 337 ms | 826 ms | 21 ms | 0.0100 | 963 ms | 1,099,153 |
| After, local preview after Vercel `--public` build | Mobile | 96 | 1,057 ms | 1,057 ms | 216 ms | 0.0090 | 2,341 ms | 795,633 |

The Lighthouse before/after runs use different origins (production versus localhost), so the scores and page-level timings are directional, not a controlled comparison. The production site has not been deployed with these changes; no field Core Web Vitals or physical-device 60 fps claim is made.

Validation: `npm test` passes all 26 Playwright tests, covering six responsive widths, 4× CPU-throttled scroll, delayed frame responses, missing-frame fallback, cache bounds, reduced motion and resource disposal. `npm run build`, `npm run test:vercel` (3/3), and `npm run test:contact` (5/5) pass. The exact Vercel `--public` build published 2,287 assets; local HTTP smoke checks returned 200 for the homepage and optimized hero, Services and Meet SORA frames. Contact integration is unchanged. A pre-existing local preview exited with SQLite `database is locked` during concurrent testing; all contact tests passed again when run sequentially.

## SORA hero verification — 20 December 2026

Seven Playwright tests passed in Microsoft Edge Chromium on this Windows workspace. The suite verifies:

- Desktop mapping from first to final frame and back, intermediate chapters and rapid direction changes.
- Desktop 500vh and mobile 350vh pin distances; one canvas; automatic asset selection.
- Responsive layouts at 360, 390, 768, 1024, 1440 and 1920 pixels. Screenshots were captured and inspected, including the corrected tablet composition.
- Stable cache/load counts at idle; at most two active requests; bounded retained decoded image memory.
- Runtime desktop-to-mobile switching and release of the previous cache.
- Reduced motion at load and runtime preference changes: poster, no pin, no frame downloads, cache disposal.
- Slow loading and missing frames: visible fallback remains available; missing-frame simulation intentionally returns 404.
- JavaScript-free poster, copy and navigation.
- Explicit teardown: cache released and pin spacer removed.
- Simulated 4x CPU slowdown with continuous rapid scroll and endpoint recovery.

The desktop forward/reverse test recorded 165 successful frame loads, zero frame errors and a peak retained decoded cache of 65,318,400 bytes (62.29 MiB), under the 64 MiB budget. Mobile cache checks remained under the 24 MiB budget. The desktop browser reported no uncaught JavaScript errors. Draw-call maximum was 3.4 ms in the desktop mapping test; timings are machine-specific and measure the main-thread call, not GPU completion.

The 4x CPU test recorded 21 drawn frames during 101 rapid-scroll samples and 25 after settling to the last frame. The final frame was 599 of 600. Sampled rAF intervals had a 6.7 ms median and 54 ms p95. Fast scrolling skips unavailable intermediate frames and retains the nearest decoded image; it catches up once the target settles. These measurements do not establish 60 fps playback or real-phone performance. Physical mobile devices, Safari and Firefox were not tested. Retained cache bytes are estimated from image dimensions; total browser/GPU process memory was not profiled.

The CPU experiment initially revealed request starvation from cancelling nearby in-flight frames too aggressively. The loader now allows those frames to complete while cancelling large jumps. Final tests passed after that correction.

`npm run build` and `npm run lint` pass. These are JavaScript syntax checks, not a bundler or full static analyzer. The HTTP smoke test passes: all 13 requested routes return 200, missing routes return 404, contact submission returns the intended 503. The route checks preserve earlier prototype behavior.

Tests: `npm test`. JSON results and screenshots: `test-results/` (generated, ignored by Git). For an existing server, set SORA_TEST_URL first. Current development preview runs at http://localhost:3001 because port 3000 was already occupied.

## Remaining broader website limitations

The scroll hero is implemented using the supplied official SORA artwork. The rest of the site remains the previous prototype: most product simulations, enquiry delivery/server-side validation/spam protection, canonical domain, sitemap, Open Graph, structured data and final legal notices remain unfinished. Custom licensed font files have not been supplied. No Lighthouse targets or WCAG conformance claims are made. No deployment was performed.

Fullscreen revision verified: all seven browser tests passed after switching the image sequence to viewport-cover rendering. An additional responsive test asserts that the media starts at the viewport origin and fills its entire width and height at all six tested sizes. Desktop and mobile fullscreen screenshots were visually inspected. Build syntax checks pass. Earlier performance figures above describe the prior composition and should not be treated as measurements of the fullscreen revision.

Michroma + Space Grotesk revision: all eight Playwright tests pass. The added visual styling test verifies both local fonts are loaded, the headline uses Michroma, introduction copy does not overlap the CTAs, and both hero actions link to working destinations. Opening screenshots were captured at 390 and 1440 pixels; the existing suite covers all six responsive sizes and the fullscreen scroll behavior. Build, lint syntax checks and route smoke tests also pass. This update retains the existing SORA image sequences rather than substituting the reference screenshot for animation.

## Six-screen brand experience and supplied GLB integration
All 12 Playwright tests passed after the final layout and model integration changes (41.7 seconds in this workspace). Existing hero regression tests still pass. New tests cover /services, /solutions, /about, /contact, /industries and a product destination at 360, 390, 768, 1024, 1440 and 1920 pixels. Each destination has one h1, loaded artwork and no document horizontal overflow. Desktop/mobile opening screenshots were captured and visually reviewed. The solutions panels crop their shared panorama with per-card object positions, showing the train, classroom, pharmacy and warehouse scenes in their intended panels.

The playground loads no GLB before activation. Browser tests verified the actual sora-desktop.glb, sora-master.glb and sora-mobile.glb requests, rotation, zoom, reset, keyboard controls, expressions and renderer teardown. No uncaught page errors occurred in the successful model test. Simulated model failure retained a usable poster and explanatory message. Reduced-motion expressions use a static pose. Mobile navigation closes with Escape and returns focus. The existing enquiry form still returns an honest unavailable state after submission.

Build and lint syntax checks pass. The original route smoke test passes. The new /services and /sora destinations are covered in browser tests. The suite uses installed Edge on Windows; physical mobile hardware and Safari/Firefox remain untested. Rendering is on demand for static poses and only runs a continuous frame loop for a finite user-triggered expression. Source GLBs were not modified; renderer lighting, ceramic roughness and lime emission were tuned at runtime.

The contact integration, full legal notices and wider SEO configuration remain outside this visual update. Contact submissions are not delivered or stored. The accessibility initiative remains labeled in development; the playground's expressions are not presented as ISL. Supporting brand artwork is generated illustration, not evidence of deployed customer sites. See ASSET_PROVENANCE.md for saved paths, built-in image-generation prompts and supplied model roles.

## Production audit follow-up

The tablet SORA preview control was being placed partly below the viewport at 820px. Reduced the responsive media height cap from 65svh to 58svh below 900px, keeping the controls reachable without changing preview or scroll logic.

Verification: the focused 820px SORA test passes; `npm test` passes all 23 tests; `npm run build`, `npm run lint`, and `npm run test:contact` pass (4 contact tests). An initial full-suite run had two Services decoded-cache cleanup timeouts; the three Services cases passed when isolated and again in the successful full run, with no Services lifecycle change. A separate fresh-server responsive check covered 15 routes at 10 widths (150 combinations) with no horizontal overflow, missing single h1s, or page errors.

Launch validation still requires the production `SITE_URL`/domain and final approved legal copy. No deployment, physical-device, Safari/Firefox, or field Core Web Vitals validation has been performed. No dependencies or source assets were removed.

Follow-up verification: the focused crop browser regression and desktop/mobile visual checks pass. The full suite had 22/24 pass this run: the Services cleanup case passed when rerun alone; the separate 360px sequence-width check still reports 345px and is unrelated to the panorama change. Build, lint and all four contact tests pass.

## Codebase cleanup — 20 December 2026

Removed four frame ZIPs after confirming every archive entry exactly matches an active sequence file, 39 unreferenced browser screenshots, seven ignored Playwright result directories, two ignored sequence artifacts, and an unserved Google Fonts stylesheet. This removed 146,846,224 bytes (about 140 MiB) before the final test run. No direct package dependency was unused; SORA frame folders, manifests, GLBs, fonts and licenses, caching code, and test scripts were retained. Machine-specific generated-image paths were removed from asset provenance before publishing.

Post-cleanup `npm run build`, `npm run lint`, and all four contact tests pass. The full Playwright run had 22/24 passing: the desktop sequence-mapping timeout passed when rerun alone, while the 360px fullscreen assertion still reports a 345px media width. The latter predates and is unrelated to cleanup.

## Vercel deployment configuration — 20 December 2026

Added a Node.js function adapter and Vercel rewrite configuration for the existing server-rendered routes. Runtime-loaded hero frames, GLBs, GSAP/Three.js modules and locally served fonts are covered by the function include glob; its 237-character pattern resolves to about 71.6 MB of files, below Vercel's 256-character glob constraint. Static files in `public/` remain Vercel static assets. Preview canonical URLs fall back to `VERCEL_URL`; set `SITE_URL` for the production domain.

Build and lint syntax checks pass, as do the three serverless route/config tests and four contact tests. The full Playwright run had 23/24 passing; the existing 360px sequence width assertion still reports 345px. Contact submissions remain unavailable on Vercel until the SQLite queue and polling worker are moved to durable managed storage and a persistent worker; this limitation is documented in README.
