import { ScrollSequence } from './scroll-sequence.js';

if (window.gsap && window.ScrollTrigger) {
  gsap.registerPlugin(ScrollTrigger);
  const root = document.querySelector('[data-sora-sequence]');
  if (root) {
    const sequence = new ScrollSequence(root, { gsap, ScrollTrigger });
    // Public instance supports diagnostics and explicit teardown on client navigation.
    root.scrollSequence = sequence;
    sequence.init().then(() => {
      const failed = Boolean(root.dataset.sequenceError);
      window.__signoraModuleReady?.('sequence', {
        status: failed ? 'degraded' : 'ready',
        reason: root.dataset.sequenceError || ''
      });
    });
  }
} else {
  const root = document.querySelector('[data-sora-sequence]');
  window.__signoraModuleReady?.('sequence', {status: 'degraded', reason: 'Scroll animation is unavailable.'});
  if (root) window.__signoraSequenceReady?.(root, {degraded: true, fallbackReady: true});
}
