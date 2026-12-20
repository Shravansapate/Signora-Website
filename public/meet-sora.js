import { ScrollSequence } from './scroll-sequence.js';

// The source repeats exposures. "starts" maps a distinct image to its first
// position in the 60 fps timeline, so duplicates cost no extra decode or fetch.
class Greeting extends ScrollSequence {
  constructor(root, libraries) {
    super(root, libraries);
    this.visible = false;
    this.short = matchMedia('(max-width: 900px), (max-height: 680px)');
    this.watch = root.querySelector('.meet-watch');
    this.track = root.parentElement;
    this.short.addEventListener('change', this.onMode);
    // A preference change can collapse the CSS scroll track before the
    // media-query event arrives. Release decoded images on that path too.
    this.layoutObserver = new ResizeObserver(() => {
      if (this.config && this.reduced.matches) this.configure();
    });
    this.layoutObserver.observe(this.track);
  }

  configure() {
    if (this.destroyed || !this.manifest) return;
    this.measureViewport();
    this.stopPreview();
    this.tween?.scrollTrigger?.kill();
    this.tween?.kill();
    this.tween = null;
    this.release();
    this.config = null;
    this.watch.hidden = this.reduced.matches || this.inPlayground;
    // The standalone route starts at the top of the viewport. Give it a
    // short scrub even on phones, where there is no preceding section.
    const standalone = this.track.parentElement.classList.contains('brand-destination');
    this.track.classList.toggle('scrub', (standalone || !this.short.matches) && !this.reduced.matches);
    if (this.reduced.matches) {
      this.root.classList.remove('inviting');
      return;
    }
    this.mode = this.mobile.matches ? 'mobile' : 'desktop';
    this.config = this.manifest[this.mode];
    this.budget = (this.mobile.matches ? 16 : 40) * 1024 * 1024;
    this.resize();
    const stacked = this.short.matches && !standalone;
    const state = { progress: 0 };
    this.tween = this.gsap.to(state, {
      progress: 1, ease: 'none',
      onUpdate: () => {
        this.progress = state.progress;
        if (!this.preview) this.seek(this.progress);
      },
      scrollTrigger: {
        trigger: stacked ? this.root.querySelector('.meet-media') : this.track,
        start: standalone ? 0 : stacked ? 'top 88%' : 'top 33%',
        end: stacked ? 'center 29%' : () => '+=' + (this.track.offsetHeight - this.root.offsetHeight + (standalone ? 0 : innerHeight*.33 - 76)),
        scrub: .16, refreshPriority: -2, invalidateOnRefresh: true
      }
    });
    this.progress = this.tween.scrollTrigger.progress || 0;
    this.seek(this.progress);
    this.ScrollTrigger.refresh();
  }

  seek(p) {
    // The hand is already raised in frame 1. Recognition ends near 120,
    // the smile and wave near 320, then the arm lowers into the invitation.
    const map = this.gsap.utils.mapRange;
    const frame = p <= .2 ? 1 : p <= .4 ? map(.2,.4,1,120,p) :
      p <= .8 ? map(.4,.8,120,320,p) : map(.8,1,320,this.manifest.sourceCount,p);
    this.select(Math.round(frame));
    this.root.classList.toggle('inviting', p >= .8);
  }

  select(source) {
    this.source = source;
    const index = this.manifest.starts.findLastIndex(start => start <= source);
    if (index !== this.target) this.direction = index > this.target ? 1 : -1;
    this.target = index;
    this.schedule();
    this.requestDraw();
  }

  frameURL(index) {
    if (index === 0) return this.mode === 'mobile'
      ? '/frames/meet-sora/mobile/poster.webp'
      : '/frames/meet-sora/poster.webp';
    return super.frameURL(this.manifest.starts[index]-1);
  }

  schedule() {
    if (!this.inPlayground) super.schedule();
  }

  resize() {
    const width = Math.min(this.mobile.matches ? 960 : 1440,
      Math.round(this.canvas.clientWidth * Math.min(devicePixelRatio,1.5)));
    if (!width || this.canvas.width === width) return;
    this.canvas.width = width;
    this.canvas.height = Math.round(width*9/16);
    this.focusX = .5;
    this.drawn = -1;
    this.root.classList.remove('sequence-ready');
    this.requestDraw();
  }

  togglePreview() {
    this.previewTop = scrollY;
    if (this.preview && !this.previewEnded) {
      const paused = !this.preview.paused();
      this.preview.paused(paused);
      this.watch.textContent = paused ? 'Resume introduction' : 'Pause introduction';
      return;
    }
    this.stopPreview();
    const state = {frame:1};
    this.watch.textContent = 'Pause introduction';
    this.preview = this.gsap.to(state,{
      frame:this.manifest.sourceCount, duration:this.manifest.sourceCount/60, ease:'none',
      onUpdate:()=>this.select(Math.round(state.frame)),
      onComplete:()=>{this.previewEnded=true;this.watch.textContent='Replay introduction'}
    });
  }

  stopPreview() {
    this.preview?.kill();
    this.preview = null;
    this.previewEnded = false;
    this.watch.textContent = 'Watch introduction';
  }

  setPlayground(active) {
    this.inPlayground = active;
    this.watch.hidden = active || !this.config;
    this.stopPreview();
    if (active) {this.stopRequests();this.trimCache()}
    else if (this.config) this.seek(this.progress);
  }

  destroy() {
    this.short.removeEventListener('change',this.onMode);
    this.stopPreview();
    this.track.classList.remove('scrub');
    super.destroy();
  }
}

class MeetSora extends HTMLElement {
  connectedCallback() {
    const root = this.querySelector('#sora');
    const start = root.querySelector('[data-start-sora]');
    const viewer = this.querySelector('[data-sora-viewer]');
    const host = viewer.querySelector('.viewer-host');
    const watch = this.querySelector('.meet-watch');
    this.events = new AbortController();
    const options = {signal:this.events.signal};
    const constrained = navigator.connection?.saveData || navigator.deviceMemory <= 2 || navigator.hardwareConcurrency <= 2;
    if (!constrained && window.gsap && window.ScrollTrigger && window.ResizeObserver && window.IntersectionObserver && Array.prototype.findLastIndex) {
      gsap.registerPlugin(ScrollTrigger);
      const player = this.player = root.greeting = new Greeting(root,{gsap,ScrollTrigger});
      player.init().then(() => {
        const failed = !player.manifest || Boolean(root.dataset.sequenceError);
        window.__signoraModuleReady?.('meet', {
          status: failed ? 'degraded' : 'ready',
          reason: root.dataset.sequenceError || ''
        });
      });
      watch.addEventListener('click',()=>player.togglePreview(),options);
      // Explicit playback yields immediately to native scrolling.
      const resumeScroll = ()=>{
        if (!player.preview) return;
        player.stopPreview();
        player.seek(player.progress);
      };
      window.addEventListener('scroll',()=>{
        // A pending browser scroll event may arrive after focusing the button.
        if (Math.abs(scrollY-player.previewTop)>3) resumeScroll();
      },{...options,passive:true});
      document.addEventListener('visibilitychange',()=>{if(document.hidden) resumeScroll()},options);
    } else {
      window.__signoraModuleReady?.('meet', {status: 'degraded', reason: 'Scroll animation is unavailable.'});
      window.__signoraSequenceReady?.(root, {degraded: true, fallbackReady: true});
    }
    start.hidden = false;
    const resetLabel = ()=>{start.innerHTML='Try the playground <span aria-hidden="true">&rarr;</span>'};
    const exit = ()=>{
      if (!root.classList.contains('viewer-active')) return;
      root.classList.remove('viewer-active');
      this.player?.setPlayground(false);
      viewer.querySelector('.viewer-toolbar').hidden = true;
      host.tabIndex = -1;
      resetLabel();
      start.focus({preventScroll:true});
      const old = viewer.soraViewer;
      old.pause();
      this.exitTimer = setTimeout(()=>this.disposeViewer(),old.reduced.matches ? 0 : 460);
    };
    this.querySelector('[data-exit-sora]').addEventListener('click',exit,options);
    this.addEventListener('keydown',event=>{if(event.key==='Escape') exit()},options);
    start.addEventListener('click',async()=>{
      if (root.classList.contains('viewer-active')) return exit();
      this.disposeViewer();
      start.disabled = true;
      start.textContent = 'Opening SORA…';
      this.player?.setPlayground(true);
      try {
        const {SoraViewer} = await import('./sora-viewer.js');
        if (options.signal.aborted) return;
        const model = viewer.soraViewer = new SoraViewer(viewer);
        await model.init();
        if (options.signal.aborted) return;
        if (!model.model) throw Error('Unavailable');
        root.classList.add('viewer-active');
        start.textContent = 'Back to introduction';
        host.tabIndex = 0;
        host.focus({preventScroll:true});
        if (host.getBoundingClientRect().top < 72) host.scrollIntoView({block:'center',behavior:model.reduced.matches?'instant':'smooth'});
      } catch {
        if (options.signal.aborted) return;
        this.player?.setPlayground(false);
        start.textContent = 'Try the playground again';
        viewer.querySelector('.viewer-status').textContent = 'The 3D view is unavailable. You can still watch SORA here.';
      } finally {start.disabled=false}
    },options);
  }

  disposeViewer() {
    clearTimeout(this.exitTimer);
    const viewer = this.querySelector('[data-sora-viewer]');
    viewer.soraViewer?.destroy();
    viewer.soraViewer = null;
    viewer.querySelector('.viewer-status').textContent = '';
    viewer.querySelector('[data-sora-gesture]').value = '';
    delete viewer.dataset.modelVariant;
    delete viewer.dataset.gesture;
  }

  disconnectedCallback() {
    this.events.abort();
    this.player?.destroy();
    this.disposeViewer();
  }
}
customElements.define('meet-sora',MeetSora);
