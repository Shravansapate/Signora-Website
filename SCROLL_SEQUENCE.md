# SORA scroll sequence

## Integration

The homepage uses `public/sora-hero.html`, `public/sequence.css`, `public/scroll-sequence.js` and `public/sequence-init.js`. The server inserts the hero into the homepage and loads local GSAP and ScrollTrigger once on each route with a sequence. Services and Meet SORA share the player. The playground imports Three.js on demand.

`ScrollSequence` is an ES module with injected GSAP dependencies:

```js
const sequence = new ScrollSequence(root, {
  gsap,
  ScrollTrigger,
  desktopScrollVh: 500,
  mobileScrollVh: 350,
});
await sequence.init();
// Before removing this component during client-side navigation:
sequence.destroy();
```

The root needs `data-manifest` pointing to a manifest with desktop/mobile `frameCount`, `width`, `height`, `pattern` containing `%04d`, and `startIndex`. The current manifest uses all 600 desktop frames at 60 fps and all 300 mobile frames at 30 fps, indexed from 1. URL patterns are relative to the manifest. The server maps these public frame paths onto the supplied source directories without copying unused source frames. A static/CDN deployment must publish the selected frames to `/animations/sora/desktop/` and `/animations/sora/mobile/`, or update the patterns and static host accordingly. Preserve case and zero padding. Replace the poster at its public path when changing the sequence.

## Scroll and composition

ScrollTrigger pins the stage for an additional 500vh (five viewport heights) on desktop, or 350vh (three and a half) on mobile. Distances use the current viewport height on refresh. Playback maps 0–1 linearly to frame indices 0–599 or 0–299, with a short 0.18-second scrub response. FPS describes the supplied asset sampling; this is scroll-driven playback, not a fixed-rate video.

The supplied source manifest says its original source was 24 fps with linear frame blending. The desktop and mobile sequences retain their supplied 60/30 fps sampling; no additional frames are synthesized by the website.

Each fifth introduces a new chapter. Text opacity and small vertical offsets are computed from the same progress as the image, in both directions. A persistent accessible h1 and surrounding business content explain the experience independently of animation. The fourth chapter uses 'Less routine. More possibility.' to express the automation narrative without an unlimited-capability claim. The skip link reaches the next section using native anchor navigation.

The imagery fills the viewport edge to edge behind the text at every breakpoint. Matching cover fitting in the poster and canvas preserves image proportions while cropping excess width or height. Desktop uses a centered crop; tablet and mobile place the focal point at 72% of the image width to keep SORA?s face visible. A directional contrast scrim keeps overlay text readable. Mobile copy sits below the character?s face. The source artwork, including its visible corner emblem, is unchanged.

## Loading and memory

The server prioritizes the opening poster, shared player module and first manifest. During the opening overlay, CSS reserves the hero's scroll distance so native lazy loading can defer lower artwork. The player starts with two concurrent transfers and queues the exact frame plus up to three neighbors on each side. It coalesces scroll work, copy updates and drawing in one animation-frame callback.

During continuous motion the player measures target velocity and load time, then requests a frame near the expected position at delivery. The lookahead is capped at 190 ms and 13% of the sequence. A slow connection can use up to four overlapping transfers per visible player unless Data Saver is enabled. At most two bitmaps decode at once. After 65 ms without another target change the player prioritizes the exact index and resumes the small local buffer. Requests time out after 15 seconds. On a failed request the nearest cached frame or poster stays visible.

Decoded image cache budgets are 64 MiB desktop and 24 MiB mobile for the hero, and 40 MiB desktop and 16 MiB mobile for each secondary reel. `createImageBitmap` downsamples decoded frames to at most 1440 or 960 pixels wide. Map entries track width × height × 4 bytes. Eviction removes the farthest frames first and calls `ImageBitmap.close()`. Pending decode results are discarded after a generation change or destroy. The desired window never exceeds estimated cache capacity, so an idle scene cannot continually reload evicted frames. The fallback uses decoded HTML images and object URLs that are revoked after decoding.

The published SORA, Services and Meet SORA sequences use display-sized WebP derivatives (1440×810 desktop; 960×540 mobile). Original source frames remain intact, and the build publishes only frames selected by each manifest.

These budgets cover the retained decoded frame cache, not total browser process memory. Up to two transient decodes, the compressed network/HTTP cache, poster, canvas backing store and GPU allocations are additional. DPR is capped at 1.5. Rendering uses a single requestAnimationFrame only when a new frame or resize requires it; unchanged frames are not redrawn. Offscreen scenes suspend requests and retain only the last displayed frame. A hidden tab stops requests. Full teardown cancels rAF, aborts fetches, closes bitmaps, kills the tween and ScrollTrigger, removes media/window/document listeners and disconnects observers. BFCache page restoration refreshes the scene rather than destroying it.

`root.scrollSequence.getStats()` exposes frame/cache/request counters and canvas draw timing for diagnostics. Those timings measure the draw call on the main thread, not end-to-end GPU rasterization or user-perceived frame rate.

## Accessibility and fallbacks

Reduced motion shows the poster and introductory copy with no pin or frame downloads. Changing that preference reconfigures the component. Both responsive profiles release the old cache before loading the new profile. The poster and navigation work without JavaScript, canvas support or a successful manifest fetch. Visual chapter changes are hidden from assistive technology to avoid repetitive scroll announcements; the stable h1 and readable business introduction communicate the offer. Native document scrolling and keyboard navigation remain available.

## Reference typography update
Space Grotesk headlines pair with an editorial serif accent for a more considered visual hierarchy. The story sections reveal their copy and imagery as they enter the viewport; reduced-motion preferences leave them fully visible without transitions. The first chapter adopts the user's reference wording; its secondary action links to the existing story section. The capability row links to working product and accessibility pages. The original supplied animated frames remain in use, so their environment and character poses differ from the reference screenshot. The five-part indicator starts with the first chapter marked.
