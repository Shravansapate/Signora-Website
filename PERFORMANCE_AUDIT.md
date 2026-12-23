# Signora frontend performance audit

23 December 2026 · Baseline `064d1af` · Local recovery branch `perf-backup-064d1af`

The main production bottleneck was delivering frames during motion. On the live homepage, requestAnimationFrame ran about 136 times per second on desktop, yet the hero changed images only 43 times over five seconds. The same browser and gesture against the local checkpoint produced 229 changes. Optimizing page load alone would miss this problem.

This audit was completed before release. Live results describe the deployment at the baseline commit. After measurements use the local production build and controlled network conditions. No live contact form was submitted.

## Why production lagged

1. **Frame arrival fell behind scrolling.** In the live trace, opening desktop frames arrived in 21–40 ms. Later frames often took 240–330 ms. Median network frame duration across the exercise was 258 ms on desktop and 252 ms on mobile, versus 5 ms and 5 ms locally. Script and manifest samples from [the live site](https://www.workwithsignora.me/) matched the checkpoint. The player fetched pairs of adjacent images and cancelled both when the target moved more than 15% of the sequence away. At 230 ms emulated latency, 13 desktop and 14 mobile requests were aborted. The last available bitmap remained onscreen even though text, scroll position and the progress indicator kept moving.
2. **The browser fetched distant artwork before the hero was pinned.** The page initially occupied a much shorter scroll range. The browser considered the 272 kB panorama and other lower images close enough for native lazy loading. The Services poster was eager. The shared player and manifest were discovered late, and the opening buffer could grow to eight hero frames on desktop or six on mobile.
3. **Caching differed by delivery path.** A sampled [live WebP](https://www.workwithsignora.me/animations/sora/desktop/frame_0300.webp) returned a Vercel cache hit with browser freshness of zero, while Node allowed one day. Live HTML also showed a cache miss with a Mumbai-to-US function hop. The existing frame fetch already used `force-cache`. Browser revalidation does not explain the first download of each distinct frame. The traces establish slow delivery, but cannot attribute every individual delay to a particular edge or origin.
4. **The loader could block a fully usable static page.** With reduced motion, Services and Meet SORA skipped playback without reporting that their posters were sufficient. They waited for a 12-second fallback. The loader also measured the whole document before first paint, rewrote the same progress text repeatedly and processed readiness twice.
5. **Some rendering work repeated unnecessarily.** The player reset its backing store on unchanged sizes, rescheduled repeated exposures, wrote styles to unchanged chapters, and filled the entire hero canvas before drawing an opaque cover image. Each secondary player refreshed all ScrollTriggers independently. The header scheduled scroll callbacks beyond its 150 px depth transition. A Meet SORA resize observer survived teardown.
6. **Camera movement regenerated a fixed shadow.** A static pose with a fixed key light and floor produced another shadow pass for every orbit and zoom. Ceramic material tuning also detached texture maps before disposal could find them.

## Changes and removals

| Files | Changes |
| --- | --- |
| `public/scroll-sequence.js` | Estimate near-future indices from velocity and measured load times. Stagger requests, retain useful in-flight work, settle to the exact frame and release obsolete work. Bound per-player transfers at four during slow-link motion and two new transfers at rest. Decode at most two bitmaps at once. Share sizing, exposure selection and refresh scheduling. Skip redundant styles, cache sorting, canvas resets and hero clears. |
| `public/meet-sora.js`, `public/services-sequence.js` | Consolidate duplicate reel sizing and source-index logic. Report reduced-motion readiness. Disconnect the greeting observer and suspend sequence work while the viewer is active. |
| `public/brand.js`, `public/preloader.js` | Batch navigation measurements, defer initial header reads to browser layout and skip unnecessary depth callbacks. Recognize the full-viewport opening hero without scanning page geometry. Keep real visibility checks for deep links, restored positions and other pages. Avoid duplicate percentage writes and finish the last half-percent promptly. |
| `server.js`, `site-content.cjs`, `vercel.json` | Emit one GSAP/ScrollTrigger pair on sequence routes, scope the Three.js import map to viewer pages and preload the shared player, opening manifest and active loader fonts. Lazy-load the lower Services poster. Give successful public HTML 300 seconds of shared freshness with 60 seconds of background revalidation. Use one day of browser freshness for WebP, GLB, WOFF2 and ICO files. Keep JS, CSS and manifests revalidatable. Contact API responses bypass the HTML policy. See [Vercel cache header behavior](https://vercel.com/docs/caching/cache-control-headers). |
| `public/brand.css`, `public/style.css`, `public/sequence.css` | Reserve the hero travel distance during loader startup. Remove unused styles for the former portrait, values, tagline and playground note, plus the portrait-only drift keyframes. Preserve every active animation and original breakpoints. |
| `public/sora-viewer.js` | Render only when a model exists. Reuse shadows for camera changes, refresh on pose/model updates, avoid unchanged WebGL resizes and dispose detached textures. |
| `tests/performance.spec.cjs`, `tests/serverless.unit.cjs` | Add slow-reversal, idle-work, deferred-download, reduced-motion and HTML cache coverage. |
| `README.md`, `SCROLL_SEQUENCE.md`, `PERFORMANCE_AUDIT.md` | Document build inputs, runtime limits, tests and results. |

No tracked files, dependencies, models, frames or active features were deleted. I verified the former selectors against templates and scripts, removed the uncalled `settleModule` function and the unused video wait path, and kept the event-based readiness path. There are no video elements or video sources in the rendered site. All declared application dependencies have consumers, including the two font packages, GSAP, Three.js and Svix for webhook validation. Playwright is used by the tests. Three.js and the GLBs still load only on playground activation. The four Solutions panels use different crops of one cached panorama. Contact delivery, retry timers and rate limits were left intact.

## Homepage load

Lighthouse 13.9.1 ran in headless Chrome 159, using the default simulated mobile settings and desktop preset. The live baseline was read-only. The checkpoint and candidate ran locally. The mobile checkpoint row uses the median of three cold runs. The other rows show individual runs, including a final cold build check after tuning the scroll scheduler. Transfer sizes use decimal kB.

| Target | Score | Requests | Transfer | LCP | Blocking time | CLS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Live desktop | 96 | 36 | 1,093 kB | 0.75 s | 70 ms | 0.01 |
| Live mobile | 90 | 33 | 790 kB | 1.63 s | 281 ms | 0.02 |
| Checkpoint desktop | 99 | 36 | 1,099 kB | 0.82 s | 17 ms | 0.01 |
| Candidate desktop | 100 | 28 | 470 kB | 0.59 s | 12 ms | 0.01 |
| Checkpoint mobile | 98 | 33 | 796 kB | 1.53 s | 160 ms | 0.02 |
| Candidate mobile | 99 | 28 | 415 kB | 1.54 s | 104 ms | 0.01 |

Initial transfer fell **57% on desktop and 48% on mobile**. Three mobile repeats of the final startup path before the last scroll-only tuning scored 98, 98 and 100, compared with 98, 97 and 99 for the checkpoint. Mobile LCP was effectively flat. Speed Index rose from 0.84 to 0.91 s on desktop and from 2.30 to 2.60 s on mobile. The animated overlay can be the largest visible content, so the separate time to its active event better describes when the visitor can scroll. One intermediate mobile audit scored 89, which prompted the final loader font and layout changes.

## Rapid scroll and rendering

Microsoft Edge ran a five-second movement from the beginning of the hero to the end in three seconds, back to 10% in 1.2 seconds and forward to 70% in 0.8 seconds. Chrome DevTools Protocol captured timeline traces, resource timings, long tasks and the target and displayed frame on every animation callback. The controlled runs used 12 Mbps download, 4 Mbps upload, a 1440 × 900 desktop viewport at 2× CPU slowdown and a 390 × 844 touch viewport at DPR 2 and 4× slowdown. The remote and unthrottled local observations used the same gesture with native CPU and network.

Each pair below reads **checkpoint → optimized**. A change counts when the sampled image index changes. The 95th percentile hold describes the gap between changes, including the first and final holds. Lag is the median absolute difference between requested and displayed frame indices. These are scrubbing measurements, separate from display refresh rate and GPU utilization.

| Network and device | Overlay released | Image changes | 95th percentile hold | Lag in frames | Aborted hero requests |
| --- | ---: | ---: | ---: | ---: | ---: |
| 230 ms desktop | 3.99 → 3.11 s | 37 → 66 | 334 → 138 ms | 68 → 27 | 13 → 0 |
| 230 ms mobile | 4.94 → 3.78 s | 34 → 52 | 355 → 261 ms | 38 → 15 | 14 → 0 |
| 80 ms desktop | 2.94 → 2.47 s | 74 → 107 | 111 → 83 ms | 33 → 9 | 0 → 0 |
| 80 ms mobile | 3.68 → 3.05 s | 48 → 72 | 193 → 174 ms | 26 → 8 | 0 → 0 |

The 80 ms mobile row uses per-metric medians over three runs, including repeats in opposite order. All other rows are single controlled comparisons. On this mobile profile the checkpoint showed 32–55 changes and the optimized build showed 52–77. The 95th percentile animation callback interval **worsened** from 41 to 48 ms by median. Long tasks varied from 0–5 before and 0–11 after. The slowest optimized run had a 207 ms image hold at the 95th percentile. Faster frame delivery does not guarantee even browser scheduling under CPU pressure.

With no network or CPU throttle, the checkpoint delivered 229 desktop and 328 mobile image changes locally, compared with 43 and 47 on the live site. That gap is the reason to validate on a network with latency.

### CPU, memory and bandwidth

- With 230 ms latency, desktop script time during the five seconds fell from 625 to 563 ms, and mobile from 759 to 628 ms. The 95th percentile animation callback interval was 12 → 13 ms and 36 → 36 ms respectively. At 80 ms the desktop used **more** script time (382 → 647 ms) while displaying 33 more changes. A faster sequence can cost more work per second.
- The hero decoded cache peaked at 62.29 MiB desktop and 23.73 MiB mobile, inside the original 64 and 24 MiB limits. The cap excludes transient decodes, HTTP cache, canvas storage, textures and GPU memory. Both secondary sequences stayed inside their separate 40 and 16 MiB budgets.
- During the 230 ms exercise, including follow-up seeks to all three scenes, actual transferred frame data rose from 2.90 to 3.75 MB desktop and 1.17 to 1.61 MB mobile. More distinct images reached the screen. No full-reel preload, transcoding or frame removal was introduced.
- In the static 3D pose, a rotation fell from 25 to 13 renderer calls and 124,912 to 62,584 submitted triangles. A pose change or reset still rendered all 25 calls. The viewer had no scheduled frame at idle. The figures measure renderer work, not battery use or system-wide GPU percentage.

### Validation

- `npm run build` passed before and after. An isolated `npm ci` and the Vercel build command `npm run lint && node build-assets.cjs --public` passed. Compared all 2,287 mapped assets byte for byte with their sources in both publication targets. Vercel's route transformer accepted the header rule, which matches 2,261 static URLs and excludes API, page, script and manifest paths.
- All 9 Node tests and all 30 Playwright tests passed. The full browser pass used one worker and a 90-second per-test ceiling. Follow-up tests covered the final navigation and request scheduling changes. Coverage includes 320–2560 px layouts, real browser touch events, viewport-height changes, rapid reversals, keyboard navigation, sticky release, chapter transitions, font loading, cache disposal, missing frames, reduced motion, no JavaScript, WebGL quality switching and contact validation with mocked delivery.
- Compared eight desktop/mobile captures at the opening hero, midpoint and two secondary reels under 230 ms latency. Six matched exactly. The remaining two had 159 and 10 edge pixels differing by at most one 8-bit color level. Four more 3D captures matched exactly. Retained the original inset canvas matte. Every measured scene reached the intended source frame after settling.
- The local, Git-ignored `test-results-perf/` directory contains the raw Lighthouse reports, browser profiles, verified gzip-compressed timeline recordings, screenshots and test logs. The live baseline uses `live`, the high-latency comparison uses `far-before` and `paced`, and the 80 ms comparison uses `before` and `near-paced` with `pair1` and `pair2` mobile repeats. The three mobile checkpoint audits use `before`, `check-before` and `repeat-before`. The final audits use `paced`. The profile harness accepts a label, a local URL and a network preset (`native`, `slow` or `far`). The project regression tests run through the existing Playwright command.

### Remaining risks

High-latency video-like scrolling still depends on individual image transfers. Frame holds can remain visible, especially on slow phones. Initial style calculation and ScrollTrigger measurements can still create a long task. The one-day media cache applies to unversioned URLs. Use a new URL when a replacement must appear immediately. Vercel edge behavior after a deployment remains unverified. The earlier live measurement only covers this connection and time window. No physical mobile GPU, Safari, real-user percentile data, battery testing or post-deployment traces were available. A real-device and live check after deployment should cover rapid reversals, touch momentum, a repeat visit and a slow first visit.
