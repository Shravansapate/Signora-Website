/* Reusable, dependency-injected canvas sequence. GSAP owns scroll; rAF owns drawing. */
let refreshFrame = 0;
function queueRefresh(ScrollTrigger) {
  if (refreshFrame) return;
  refreshFrame = requestAnimationFrame(() => {
    refreshFrame = 0;
    ScrollTrigger.refresh();
  });
}

export class ScrollSequence {
  constructor(root, { gsap, ScrollTrigger, desktopScrollVh = 500, mobileScrollVh = 350 } = {}) {
    this.root = root;
    this.gsap = gsap;
    this.ScrollTrigger = ScrollTrigger;
    this.distances = { desktop: desktopScrollVh, mobile: mobileScrollVh };
    this.canvas = root.querySelector('canvas');
    this.ctx = this.canvas.getContext('2d', { alpha: false });
    this.cache = new Map();
    this.pending = new Map();
    this.decoding = new Set();
    this.loadMs = 0;
    this.velocity = 0;
    this.lastChange = 0;
    this.failed = new Set();
    this.requestsPending = false;
    this.copyPending = false;
    this.bytes = 0;
    this.progress = 0;
    this.target = 0;
    this.drawn = -1;
    this.direction = 1;
    this.epoch = 0;
    this.visible = true;
    this.destroyed = false;
    this.metrics = { draws: 0, totalDrawMs: 0, maxDrawMs: 0, loads: 0, errors: 0, aborted: 0, peakBytes: 0 };
    this.mobile = matchMedia('(max-width: 767px)');
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)');
    this.onMode = () => this.configure();
    // A phone's toolbar or keyboard can resize the viewport mid-swipe.
    // Keep the scroll geometry until the available width actually changes.
    this.onWidthChange = () => {
      if (innerWidth !== this.layoutWidth && this.mobile.matches && this.manifest && !this.destroyed)
        this.configure();
    };
    this.onVisibility = () => { if (!document.hidden && this.visible) this.schedule(); else { this.stopRequests(); this.trimCache(); } };
    this.onPageHide = event => { if (event.persisted) this.stopRequests(); else this.destroy(); };
    this.onPageShow = event => { if (event.persisted && !this.destroyed) { queueRefresh(this.ScrollTrigger); this.schedule(); } };
  }

  async init() {
    if (!this.ctx) {
      this.root.classList.add('sequence-static');
      this.root.dataset.sequenceError = 'Canvas rendering unavailable';
      this.reportInitialization();
      return this;
    }
    this.manifestController = new AbortController();
    try {
      const response = await fetch(this.root.dataset.manifest, { signal: this.manifestController.signal });
      if (!response.ok) throw new Error('Sequence manifest unavailable');
      this.manifest = await response.json();
      for (const mode of ['desktop', 'mobile']) {
        const config = this.manifest[mode];
        if (!config || !Number.isInteger(config.frameCount) || config.frameCount < 1 || config.frameCount > 10000 || !config.pattern?.includes('%04d') || !config.width || !config.height) throw new Error('Invalid sequence manifest');
      }
      if (this.destroyed) return this;
      if (this.ScrollTrigger.isTouch === 1) this.ScrollTrigger.config({ignoreMobileResize:true});
      window.addEventListener('resize', this.onWidthChange);
      this.mobile.addEventListener('change', this.onMode);
      this.reduced.addEventListener('change', this.onMode);
      document.addEventListener('visibilitychange', this.onVisibility);
      window.addEventListener('pagehide', this.onPageHide);
      window.addEventListener('pageshow', this.onPageShow);
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.canvas);
      this.observer = new IntersectionObserver(([entry]) => {
        this.visible = entry.isIntersecting;
        if (this.visible) this.schedule();
        else { this.stopRequests(); this.trimCache(); }
      }, { rootMargin: '100px' });
      this.observer.observe(this.root.querySelector('.sequence-stage') ?? this.canvas);
      this.configure();
    } catch (error) {
      if (error.name !== 'AbortError') {
        this.root.classList.add('sequence-static');
        this.root.dataset.sequenceError = error.message;
        this.reportInitialization();
      }
    }
    return this;
  }

  reportInitialization() {
    const active = window.SignoraPreloader
      ? window.SignoraPreloader.isActive()
      : document.documentElement.classList.contains('preloader-active');
    if (!active) return;
    window.__signoraSequenceReady?.(this.root, {
      frameReady: this.drawn >= 0,
      bufferReady: this.drawn >= 0 && this.cache.size >= 3,
      reducedMotion: this.reduced.matches && Boolean(this.manifest),
      degraded: Boolean(this.root.dataset.sequenceError),
      initialFrameFailed: this.failed.has(0),
      bufferFailed: this.metrics.errors > 0 && this.pending.size === 0 && this.cache.size < 3
    });
  }

  measureViewport() {
    if (this.layoutWidth !== innerWidth) {
      this.layoutWidth = innerWidth;
      this.layoutHeight = innerHeight;
    }
    if (this.mobile.matches) this.root.style.setProperty('--phone-height', this.layoutHeight+'px');
    else this.root.style.removeProperty('--phone-height');
  }

  configureReel() {
    this.mode = this.mobile.matches ? 'mobile' : 'desktop';
    this.config = this.manifest[this.mode];
    this.budget = (this.mobile.matches ? 16 : 40) * 1024 * 1024;
    this.resize();
    queueRefresh(this.ScrollTrigger);
  }

  configure() {
    if (!this.manifest || this.destroyed) return;
    this.measureViewport();
    const progress = this.tween?.scrollTrigger?.progress ?? this.progress;
    this.tween?.scrollTrigger?.kill();
    this.tween?.kill();
    this.release();
    this.mode = this.mobile.matches ? 'mobile' : 'desktop';
    this.config = this.manifest[this.mode];
    this.budget = (this.mode === 'mobile' ? 24 : 64) * 1024 * 1024;
    this.root.dataset.sequenceMode = this.mode;
    const sticky = this.mobile.matches && !this.reduced.matches;
    this.root.classList.toggle('sequence-sticky',sticky);
    if (sticky) this.root.style.setProperty('--hero-travel', Math.round(this.layoutHeight*this.distances.mobile/100)+'px');
    else this.root.style.removeProperty('--hero-travel');
    this.root.classList.toggle('sequence-static', this.reduced.matches);
    this.chapters = [...this.root.querySelectorAll('.sequence-chapter')];
    this.accents = this.chapters.map(chapter => chapter.querySelector('em'));
    this.trackFill = this.root.querySelector('.sequence-track span');
    this.resize();
    if (this.reduced.matches) {
      this.progress = 0;
      this.updateCopy();
      this.reportInitialization();
      return;
    }
    this.progress = progress;
    const state = { progress: 0 };
    this.tween = this.gsap.to(state, {
      progress: 1, ease: 'none',
      onUpdate: () => this.update(state.progress),
      scrollTrigger: {
        trigger: this.root, start: 'top top',
        end: () => '+=' + Math.round((sticky ? this.layoutHeight : innerHeight) * this.distances[this.mode] / 100),
        pin: sticky ? false : this.root.querySelector('.sequence-stage'), scrub: 0.18,
        invalidateOnRefresh: true,
      },
    });
    this.update(progress);
    this.schedule();
  }

  update(progress) {
    const next = Math.round(progress * (this.config.frameCount - 1));
    this.progress = progress;
    this.copyPending = true;
    if (next !== this.target) this.setTarget(next);
    else this.requestDraw();
  }

  setTarget(index) {
    if (index === this.target) return;
    const now = performance.now();
    const elapsed = now - this.lastChange;
    const delta = index - this.target;
    const continuous = this.lastChange && elapsed > 0 && elapsed < 100 &&
      Math.sign(delta) === this.direction && Math.abs(delta) < this.config.frameCount * .08;
    this.velocity = continuous ? this.velocity * .65 + delta / elapsed * .35 : 0;
    this.lastChange = now;
    this.direction = Math.sign(delta);
    this.target = index;
    this.schedule();
  }

  // Each secondary timeline holds many exposures for 2–3 source frames.
  select(source) {
    this.source = source;
    this.setTarget(this.manifest.starts.findLastIndex(start => start <= source));
  }

  updateCopy() {
    if (!this.chapters || !this.trackFill) return;
    const position = Math.min(4.999, this.progress * 5);
    const active = Math.floor(position);
    this.chapters.forEach((chapter, i) => {
      const local = position - i;
      const opacity = i === active ? Math.min(1, local / 0.15, (1 - local) / 0.15) : 0;
      const finalOpacity = this.reduced.matches || (active === 0 && position < .15) || (active === 4 && position > 4.85) ? (i === active ? 1 : 0) : Math.max(0, opacity);
      if (finalOpacity === 0 && chapter.style.visibility === 'hidden') return;
      if (finalOpacity === 1 && chapter.style.opacity === '1') return;
      this.accents[i]?.style.setProperty('--lift', (local < .5 ? 1 : -1) * (1 - finalOpacity));
      chapter.style.opacity = finalOpacity;
      chapter.style.visibility = finalOpacity > 0 ? 'visible' : 'hidden';
      chapter.style.transform = `translate3d(0,${i === active ? (local < .5 ? (1 - finalOpacity) * 18 : -(1 - finalOpacity) * 12) : 0}px,0)`;
      // A persistent h1 describes the hero; visual chapter changes stay silent.
    });
    this.trackFill.style.transform = `scaleX(${0.2 + this.progress * 0.8})`;
  }

  frameURL(index) {
    const frame = index * (this.config.frameStep ?? 1) + (this.config.startIndex ?? 1);
    return new URL(this.config.pattern.replace('%04d', String(frame).padStart(4, '0')), new URL(this.root.dataset.manifest, location.href)).href;
  }

  schedule() {
    if (!this.config || this.destroyed || this.reduced.matches || !this.visible || document.hidden) return;
    this.requestsPending = true;
    this.requestDraw();
  }

  scheduleRequests() {
    if (!this.config || this.destroyed || this.reduced.matches || !this.visible || document.hidden || this.inPlayground) return;
    const count = this.config.frameCount;
    const moving = this.velocity !== 0 && performance.now() - this.lastChange < 65;
    // Avoid repeatedly cancelling a whole round trip during a fast swipe. A
    // large seek, reversal or stop still discards distant work right away.
    const jump = count * (moving ? .3 : .15);
    for (const [index, controller] of this.pending) {
      if (Math.abs(index - this.target) > jump && (!moving || Math.sign(index - this.target) === this.direction)) controller.abort();
    }

    if (moving) {
      // Sample where the scrub will be when the next bitmap arrives. Stagger
      // requests across ticks instead of downloading pairs of adjacent frames
      // that are both obsolete by the time the network responds.
      if (!this.settleTimer) this.waitForStop();
      const limit = this.loadMs > 65 && !navigator.connection?.saveData ? 4 : 2;
      if (this.pending.size >= limit) return;
      // Spread slow-link samples across the round trip. Leave one extra
      // tick of headroom for uneven scroll events on a busy phone.
      if (limit > 2 && this.pending.size && performance.now() - this.lastTransfer < this.loadMs / (limit + 1)) return;
      const travel = this.velocity * Math.min(190, this.loadMs * .85);
      const lead = Math.round(Math.min(count * .13, Math.max(-count * .13, travel)));
      const next = Math.min(count - 1, Math.max(0, this.target + lead));
      if (!this.cache.has(next) && !this.pending.has(next) && !this.failed.has(next)) this.load(next);
      return;
    }

    // Once stationary, always resolve the exact source index, then fill a
    // small local buffer for precise stepping in either direction.
    if (this.pending.size >= 2) return;
    const radius = 3;
    const wanted = [this.target];
    for (let step = 1; step <= radius; step++) {
      wanted.push(this.target + step * this.direction, this.target - step * this.direction);
    }
    // Never ask for more decoded frames than can fit: prevents cache churn while idle.
    const decodedWidth = 'createImageBitmap' in window ? Math.min(this.config.width, this.mode === 'mobile' ? 960 : 1440) : this.config.width;
    const frameBytes = decodedWidth * Math.round(decodedWidth * this.config.height / this.config.width) * 4;
    const capacity = Math.max(1, Math.floor(this.budget / frameBytes));
    const valid = wanted.filter(index => index >= 0 && index < this.config.frameCount).slice(0, capacity);
    for (const index of valid) {
      if (this.pending.size >= 2) break;
      if (!this.cache.has(index) && !this.pending.has(index) && !this.failed.has(index)) this.load(index);
    }
  }

  waitForStop() {
    const remaining = 65 - (performance.now() - this.lastChange);
    if (remaining > 0) {
      this.settleTimer = setTimeout(() => this.waitForStop(), Math.ceil(remaining));
    } else {
      this.settleTimer = 0;
      this.velocity = 0;
      this.schedule();
    }
  }

  async load(index) {
    const controller = new AbortController();
    const epoch = this.epoch;
    const started = performance.now();
    this.lastTransfer = started;
    const timeout = setTimeout(() => { if (epoch === this.epoch) this.failed.add(index); controller.abort(); }, 15000);
    const config = this.config;
    this.pending.set(index, controller);
    let image;
    try {
      const response = await fetch(this.frameURL(index), { signal: controller.signal, cache: 'force-cache' });
      if (!response.ok) throw new Error(`Frame ${index} unavailable`);
      const blob = await response.blob();
      // More overlapping transfers on a slow link must not become a burst
      // of simultaneous decodes. Keep the original two-bitmap working limit.
      while (this.decoding.size >= 2 && !controller.signal.aborted) await Promise.race(this.decoding);
      if (controller.signal.aborted) return;
      const job = this.decode(blob, config);
      const settled = job.catch(() => {});
      this.decoding.add(settled);
      try { image = await job; } finally { this.decoding.delete(settled); }
      if (this.destroyed || epoch !== this.epoch || controller.signal.aborted) { image.close?.(); return; }
      const elapsed = Math.min(300, performance.now() - started);
      this.loadMs = this.loadMs ? this.loadMs * .75 + elapsed * .25 : elapsed;
      const bytes = image.width * image.height * 4;
      this.evict(bytes);
      this.cache.set(index, { image, bytes });
      this.bytes += bytes;
      this.metrics.loads++;
      this.metrics.peakBytes = Math.max(this.metrics.peakBytes, this.bytes);
    } catch (error) {
      if (error.name === 'AbortError') this.metrics.aborted++;
      else if (epoch === this.epoch) { this.failed.add(index); this.metrics.errors++; }
    } finally {
      clearTimeout(timeout);
      if (this.pending.get(index) === controller) this.pending.delete(index);
      if (epoch === this.epoch) this.schedule();
      this.reportInitialization();
    }
  }

  async decode(blob, config) {
    if ('createImageBitmap' in window) {
      const width = Math.min(config.width, this.mode === 'mobile' ? 960 : 1440);
      return createImageBitmap(blob, { resizeWidth: width, resizeHeight: Math.round(width * config.height / config.width) });
    }
    const url = URL.createObjectURL(blob);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      return image;
    } finally { URL.revokeObjectURL(url); }
  }

  evict(incomingBytes) {
    if (this.bytes + incomingBytes <= this.budget) return;
    const candidates = [...this.cache.keys()].sort((a, b) => Math.abs(b - this.target) - Math.abs(a - this.target));
    for (const index of candidates) {
      if (this.bytes + incomingBytes <= this.budget) break;
      const frame = this.cache.get(index);
      this.bytes -= frame.bytes;
      frame.image.close?.();
      this.cache.delete(index);
    }
  }

  resize() {
    if (this.reduced.matches) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const reel = Boolean(this.manifest?.starts);
    const rect = reel ? null : this.canvas.getBoundingClientRect();
    // Both inset reels include the complete hand and shadow at exactly 16:9.
    const width = reel
      ? Math.min(this.mobile.matches ? 960 : 1440, Math.round(this.canvas.clientWidth * dpr))
      : Math.round(rect.width * dpr);
    const height = reel ? Math.round(width * 9 / 16) : Math.round(rect.height * dpr);
    if (!width || !height) return;
    const focus = reel ? .5 : parseFloat(getComputedStyle(this.canvas).objectPosition) / 100 || .5;
    if (this.canvas.width === width && this.canvas.height === height && this.focusX === focus) return;
    this.focusX = focus;
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
    this.drawn = -1;
    this.root.classList.remove('sequence-ready');
    this.requestDraw();
  }

  requestDraw() {
    if (this.raf || this.destroyed || this.reduced.matches || !this.visible || document.hidden || this.inPlayground) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      if (!this.visible || this.inPlayground || document.hidden) return;
      if (this.requestsPending) {
        this.requestsPending = false;
        this.scheduleRequests();
      }
      if (this.copyPending) {
        this.copyPending = false;
        this.updateCopy();
      }
      this.draw();
    });
  }

  draw() {
    if (!this.cache.size) return;
    if (this.drawn === this.target) return;
    let index = this.target;
    if (!this.cache.has(index)) {
      let distance = Infinity;
      for (const candidate of this.cache.keys()) {
        const gap = Math.abs(candidate - this.target);
        if (gap < distance) { index = candidate; distance = gap; }
      }
    }
    if (this.drawn === index) return;
    const { image } = this.cache.get(index);
    const start = performance.now();
    const scale = Math.max(this.canvas.width / image.width, this.canvas.height / image.height);
    const width = image.width * scale, height = image.height * scale;
    // The full-screen hero is opaque. Keep the original matte on inset reels
    // where subpixel alignment can leave a partially covered edge.
    if (this.manifest.starts) {
      this.ctx.fillStyle = '#0b0d10';
      this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }
    this.ctx.drawImage(image, (this.canvas.width - width) * this.focusX, (this.canvas.height - height) / 2, width, height);
    if (this.drawn < 0) this.root.classList.add('sequence-ready');
    this.drawn = index;
    this.reportInitialization();
    const elapsed = performance.now() - start;
    this.metrics.draws++;
    this.metrics.totalDrawMs += elapsed;
    this.metrics.maxDrawMs = Math.max(this.metrics.maxDrawMs, elapsed);
  }

  stopRequests() {
    clearTimeout(this.settleTimer);
    this.settleTimer = 0;
    this.lastChange = this.velocity = 0;
    for (const controller of this.pending.values()) controller.abort();
  }

  trimCache() {
    // Retain only the last rendered image when the scene leaves view.
    for (const [index, frame] of this.cache) {
      if (index === this.drawn) continue;
      frame.image.close?.(); this.bytes -= frame.bytes; this.cache.delete(index);
    }
  }

  release() {
    this.epoch++;
    this.stopRequests();
    this.pending.clear();
    for (const { image } of this.cache.values()) image.close?.();
    this.cache.clear(); this.failed.clear(); this.bytes = 0; this.drawn = -1;
    cancelAnimationFrame(this.raf); this.raf = 0;
    this.requestsPending = false;
    this.copyPending = false;
    this.root.classList.remove('sequence-ready');
  }

  getStats() {
    return { ...this.metrics, mode: this.mode, target: this.target, drawn: this.drawn, progress: this.progress, cachedFrames: this.cache.size, decodedBytes: this.bytes, budgetBytes: this.budget, inFlight: this.pending.size, reducedMotion: this.reduced.matches };
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.manifestController?.abort();
    this.tween?.scrollTrigger?.kill(); this.tween?.kill();
    this.release();
    this.resizeObserver?.disconnect(); this.observer?.disconnect();
    window.removeEventListener('resize', this.onWidthChange);
    this.root.classList.remove('sequence-sticky');
    this.root.style.removeProperty('--hero-travel');
    this.root.style.removeProperty('--phone-height');
    this.mobile.removeEventListener('change', this.onMode);
    this.reduced.removeEventListener('change', this.onMode);
    document.removeEventListener('visibilitychange', this.onVisibility);
    window.removeEventListener('pagehide', this.onPageHide);
    window.removeEventListener('pageshow', this.onPageShow);
    this.root.classList.add('sequence-static');
  }
}
