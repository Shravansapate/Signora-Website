import { ScrollSequence } from './scroll-sequence.js';

// Reuse the hero's two-request loader, bitmap disposal and rAF renderer.
// Services uses a separate scroll range and the original source frame timings.
class ServicesSequence extends ScrollSequence {
  constructor(root, libraries) {
    super(root, libraries);
    this.visible = false;
    this.track = root.parentElement;
    this.reel = root.querySelector('.service-reel');
    this.portrait = root.querySelector('.service-portrait');
    this.stacked = matchMedia('(max-width: 767px), (max-height: 610px)');

    this.stacked.addEventListener('change', this.onMode);
  }

  configure() {
    if (!this.manifest || this.destroyed) return;
    this.tween?.scrollTrigger?.kill();
    this.tween?.kill();
    this.tween = null;
    this.release();
    this.measureViewport();
    this.track.classList.toggle('tall-phone',this.mobile.matches && this.layoutHeight>=740);
    this.track.classList.toggle('has-motion', !this.reduced.matches);
    if (this.reduced.matches) {
      this.config = null;
      this.progress = 0;
      return;
    }
    this.mode = this.mobile.matches ? 'mobile' : 'desktop';
    this.config = this.manifest[this.mode];
    this.budget = (this.mobile.matches ? 16 : 40) * 1024 * 1024;
    this.resize();
    const stacked = this.stacked.matches;
    const focus = this.root.querySelector('.service-focus');
    const withCopy = getComputedStyle(focus).position === 'sticky';
    const stage = withCopy ? focus : stacked ? this.portrait : this.root;
    const target = withCopy ? focus.parentElement : stacked ? this.reel : this.track;
    const state = { progress: 0 };
    this.tween = this.gsap.to(state, {
      progress: 1, ease: 'none', onUpdate: () => this.update(state.progress),
      scrollTrigger: {
        trigger: target,
        start: () => 'top ' + parseFloat(getComputedStyle(stage).top) + 'px',
        end: () => '+=' + Math.max(1, target.offsetHeight - stage.offsetHeight),
        scrub: .16, refreshPriority: -1, invalidateOnRefresh: true
      }
    });
    this.update(this.tween.scrollTrigger.progress);
    this.ScrollTrigger.refresh();
  }

  update(progress) {
    // The head turns by frame 120. The palm clears the opening near 280
    // and settles around 320. Keep the small movements in the last 160 frames.
    const map = this.gsap.utils.mapRange;
    let frame = 1;
    if (progress > .8) frame = map(.8,1,320,this.manifest.sourceCount,progress);
    else if (progress > .35) frame = map(.35,.8,120,320,progress);
    else if (progress > .15) frame = map(.15,.35,1,120,progress);
    this.source = Math.round(frame);
    const index = this.manifest.starts.findLastIndex(start => start <= this.source);
    this.progress = progress;
    if (index !== this.target) {
      this.direction = index > this.target ? 1 : -1;
      this.target = index;
      this.schedule();
      this.requestDraw();
    }
  }

  frameURL(index) {
    const number = this.manifest.starts[index];
    if (number === 1) return this.mode === 'mobile'
      ? '/frames/services/mobile/poster.webp'
      : '/frames/services/poster.webp';
    return super.frameURL(number - 1);
  }

  resize() {
    // Keep the entire image, including the hand and shadow, at exactly 16:9.
    const limit = this.mobile.matches ? 960 : 1440;
    const width = Math.min(limit, Math.round(this.canvas.clientWidth * Math.min(devicePixelRatio,1.5)));
    if (!width || this.canvas.width === width) return;
    this.canvas.width = width;
    this.canvas.height = Math.round(width * 9 / 16);
    this.focusX = .5;
    this.drawn = -1;
    this.root.classList.remove('sequence-ready');
    this.requestDraw();
  }

  destroy() {
    this.track.classList.remove('tall-phone');
    this.stacked.removeEventListener('change',this.onMode);
    this.track.classList.remove('has-motion');
    super.destroy();
  }
}

const constrained = navigator.connection?.saveData || navigator.deviceMemory <= 2 || navigator.hardwareConcurrency <= 2;
if (!constrained && window.gsap && window.ScrollTrigger && window.ResizeObserver && window.IntersectionObserver && Array.prototype.findLastIndex) {
  gsap.registerPlugin(ScrollTrigger);
  customElements.define('services-track', class extends HTMLElement {
    connectedCallback() {
      const root = this.querySelector('[data-services-sequence]');
      this.player = root.servicesSequence = new ServicesSequence(root,{gsap,ScrollTrigger});
      this.player.init().then(() => {
        const failed = !this.player.manifest || Boolean(root.dataset.sequenceError);
        window.__signoraModuleReady?.('services', {
          status: failed ? 'degraded' : 'ready',
          reason: root.dataset.sequenceError || ''
        });
      });
    }
    disconnectedCallback() { this.player?.destroy(); }
  });
} else {
  for (const root of document.querySelectorAll('[data-services-sequence]')) {
    window.__signoraModuleReady?.('services', {status: 'degraded', reason: 'Scroll animation is unavailable.'});
    window.__signoraSequenceReady?.(root, {degraded: true, fallbackReady: true});
  }
}
