/* Reusable, dependency-injected canvas sequence. GSAP owns scroll; rAF owns drawing. */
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
    this.onPageShow = event => { if (event.persisted && !this.destroyed) { this.ScrollTrigger.refresh(); this.schedule(); } };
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
        if (this.visible) { this.schedule(); this.requestDraw(); } else { this.stopRequests(); this.trimCache(); }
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
  }

  update(progress) {
    const next = Math.round(progress * (this.config.frameCount - 1));
    this.direction = next === this.target ? this.direction : Math.sign(next - this.target);
    this.progress = progress;
    this.target = next;
    this.copyPending = true;
    this.schedule();
    this.requestDraw();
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
      chapter.style.setProperty('--lift', (local < .5 ? 1 : -1) * (1 - finalOpacity));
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
    if (!this.config || this.destroyed || this.reduced.matches || !this.visible || document.hidden) return;
    const radius = this.mode === 'mobile' ? 5 : 7;
    const wanted = [this.target];
    for (let step = 1; step <= radius; step++) {
      wanted.push(this.target + step * this.direction, this.target - step * this.direction);
    }
    // Never ask for more decoded frames than can fit: prevents cache churn while idle.
    const decodedWidth = 'createImageBitmap' in window ? Math.min(this.config.width, this.mode === 'mobile' ? 960 : 1440) : this.config.width;
    const frameBytes = decodedWidth * Math.round(decodedWidth * this.config.height / this.config.width) * 4;
    const capacity = Math.max(1, Math.floor(this.budget / frameBytes));
    const valid = wanted.filter(index => index >= 0 && index < this.config.frameCount).slice(0, capacity);
    // Let nearby in-flight decodes finish during continuous fast scrolling.
    // Cancelling every frame outside the tiny preload window starves playback on slow CPUs.
    const jumpThreshold = Math.max(radius * 4, Math.round(this.config.frameCount * 0.15));
    for (const [index, controller] of this.pending) if (Math.abs(index - this.target) > jumpThreshold) controller.abort();
    for (const index of valid) {
      if (this.pending.size >= 2) break;
      if (!this.cache.has(index) && !this.pending.has(index) && !this.failed.has(index)) this.load(index);
    }
  }

  async load(index) {
    const controller = new AbortController();
    const timeout = setTimeout(() => { if (epoch === this.epoch) this.failed.add(index); controller.abort(); }, 15000);
    const epoch = this.epoch;
    const config = this.config;
    this.pending.set(index, controller);
    let image;
    try {
      const response = await fetch(this.frameURL(index), { signal: controller.signal, cache: 'force-cache' });
      if (!response.ok) throw new Error(`Frame ${index} unavailable`);
      const blob = await response.blob();
      if (controller.signal.aborted) return;
      if ('createImageBitmap' in window) {
        const width = Math.min(config.width, this.mode === 'mobile' ? 960 : 1440);
        image = await createImageBitmap(blob, { resizeWidth: width, resizeHeight: Math.round(width * config.height / config.width) });
      } else {
        const url = URL.createObjectURL(blob);
        try { image = new Image(); image.src = url; await image.decode(); } finally { URL.revokeObjectURL(url); }
      }
      if (this.destroyed || epoch !== this.epoch || controller.signal.aborted) { image.close?.(); return; }
      const bytes = image.width * image.height * 4;
      this.evict(bytes);
      this.cache.set(index, { image, bytes });
      this.bytes += bytes;
      this.metrics.loads++;
      this.metrics.peakBytes = Math.max(this.metrics.peakBytes, this.bytes);
      this.requestDraw();
      this.reportInitialization();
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

  evict(incomingBytes) {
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
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.canvas.width = Math.max(1, Math.round(rect.width * dpr));
    this.canvas.height = Math.max(1, Math.round(rect.height * dpr));
    this.focusX = parseFloat(getComputedStyle(this.canvas).objectPosition) / 100 || 0.5;
    this.drawn = -1;
    this.requestDraw();
  }

  requestDraw() {
    if (this.raf || this.destroyed || this.reduced.matches || !this.visible) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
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
    let index = this.cache.has(this.target) ? this.target : [...this.cache.keys()].reduce((a, b) => Math.abs(a - this.target) <= Math.abs(b - this.target) ? a : b);
    if (this.drawn === index) return;
    const { image } = this.cache.get(index);
    const start = performance.now();
    const scale = Math.max(this.canvas.width / image.width, this.canvas.height / image.height);
    const width = image.width * scale, height = image.height * scale;
    this.ctx.fillStyle = '#0b0d10';
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    this.ctx.drawImage(image, (this.canvas.width - width) * this.focusX, (this.canvas.height - height) / 2, width, height);
    this.drawn = index;
    this.root.classList.add('sequence-ready');
    this.reportInitialization();
    const elapsed = performance.now() - start;
    this.metrics.draws++;
    this.metrics.totalDrawMs += elapsed;
    this.metrics.maxDrawMs = Math.max(this.metrics.maxDrawMs, elapsed);
  }

  stopRequests() { for (const controller of this.pending.values()) controller.abort(); }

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
