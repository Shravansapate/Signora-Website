(() => {
  const html = document.documentElement;
  const overlay = document.querySelector('#signora-preloader');
  const isActive = Boolean(overlay && html.classList.contains('preloader-active'));
  const moduleStates = window.__signoraModuleStates || Object.create(null);
  const sequenceStates = window.__signoraSequenceStates || new WeakMap();
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const initialScrollY = Number.isFinite(window.__signoraSavedScrollY) ? window.__signoraSavedScrollY : scrollY;
  let phase = isActive ? 'loading' : 'bypassed';
  let displayed = 0;
  let target = 0;
  let raf = 0;
  let lastFrame = 0;
  let completed = false;
  let messageStage = -1;
  let messageTimer = 0;
  let timeoutTimer = 0;
  let revealTimer = 0;
  const groups = new Map();
  const sequenceRequirements = [];
  const moduleRequirements = new Set();
  const states = {
    number: overlay?.querySelector('[data-progress-number]'),
    bar: overlay?.querySelector('[data-progress-bar]'),
    progress: overlay?.querySelector('.preloader-progress'),
    message: overlay?.querySelector('[data-loading-message]'),
    welcome: overlay?.querySelector('[data-loading-welcome]'),
    status: overlay?.querySelector('[data-system-status]')
  };

  const api = {
    isActive: () => isActive && !completed,
    sequenceState: (root, detail) => receiveSequenceState(root, detail),
    getSnapshot: () => ({
      phase,
      progress: Number(states.number?.textContent || 0),
      target: Math.floor(target * 100),
      completed: [...groups].filter(([, group]) => group.settled && group.ok).map(([name]) => name),
      failed: [...groups].filter(([, group]) => group.settled && !group.ok).map(([name]) => name),
      pending: [...groups].filter(([, group]) => !group.settled).map(([name]) => name)
    })
  };
  window.SignoraPreloader = api;

  if (!isActive) {
    clearTimeout(window.__signoraPreloaderFailsafe);
    return;
  }

  const startTime = performance.now();
  const isVisible = element => {
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < innerHeight;
  };
  const roots = [
    {selector: '[data-sora-sequence]', module: 'sequence', type: 'sora'},
    {selector: '[data-services-sequence]', module: 'services', type: 'services'},
    {selector: '#sora', module: 'meet', type: 'sora'}
  ];

  for (const candidate of roots) {
    const root = document.querySelector(candidate.selector);
    if (!root || !isVisible(root)) continue;
    sequenceRequirements.push({root, module: candidate.module, type: candidate.type, frame: false, buffer: false, failed: false});
    moduleRequirements.add(candidate.module);
  }

  const visibleContactForm = [...document.querySelectorAll('.conversation, #enquiry')].some(isVisible);
  if (visibleContactForm) moduleRequirements.add('contact');

  const hasSequence = sequenceRequirements.length > 0;
  const hasSora = sequenceRequirements.some(requirement => requirement.type === 'sora');
  const weights = {dom: 8, styles: 13, fonts: 14, brand: 10, artwork: 19, layout: 10};
  if (moduleRequirements.size) weights.modules = 10;
  if (hasSequence) {
    weights.sequenceFrame = 10;
    weights.sequenceBuffer = 6;
  }
  for (const [name, weight] of Object.entries(weights)) groups.set(name, {weight, settled: false, ok: false, reason: ''});
  const totalWeight = Object.values(weights).reduce((sum, weight) => sum + weight, 0);

  for (const sibling of document.body.children) {
    if (sibling === overlay || sibling.localName === 'script') continue;
    sibling.inert = true;
    if (sibling.localName === 'main') sibling.setAttribute('aria-busy', 'true');
  }

  function setMessage(stage, text) {
    if (stage < messageStage || !states.message) return;
    messageStage = stage;
    if (messageTimer) clearTimeout(messageTimer);
    states.message.classList.add('is-changing');
    messageTimer = setTimeout(() => {
      states.message.textContent = text;
      states.message.classList.remove('is-changing');
      messageTimer = 0;
    }, 110);
  }

  function updateProgress() {
    const readyWeight = [...groups.values()].reduce((sum, group) => sum + (group.settled && group.ok ? group.weight : 0), 0);
    target = readyWeight / totalWeight;
    if (raf || completed) return;
    raf = requestAnimationFrame(animateProgress);
  }

  function animateProgress(now) {
    raf = 0;
    if (completed) return;
    const elapsed = lastFrame ? Math.min(64, now - lastFrame) : 16;
    lastFrame = now;
    const next = target - (target - displayed) * Math.exp(-elapsed / 115);
    displayed = target - next < 0.001 ? target : next;
    const percent = Math.min(99, Math.floor(displayed * 100));
    states.number.textContent = String(percent).padStart(2, '0');
    states.progress.setAttribute('aria-valuenow', String(percent));
    states.bar.style.transform = `scaleX(${displayed})`;

    if (displayed < target) {
      raf = requestAnimationFrame(animateProgress);
      return;
    }

    lastFrame = 0;
    if ([...groups.values()].every(group => group.settled)) {
      const succeeded = [...groups.values()].every(group => group.ok);
      if (succeeded) showReady();
      else {
        const failure = [...groups.values()].find(group => !group.ok);
        revealDegraded(failure?.reason || 'Some essential assets were unavailable. Opening the available experience.');
      }
    }
  }

  function settle(name, ok, reason = '') {
    const group = groups.get(name);
    if (!group || group.settled || completed) return;
    group.settled = true;
    group.ok = Boolean(ok);
    group.reason = reason;

    if (name === 'styles' || name === 'fonts') setMessage(hasSora ? 2 : 1, hasSora ? 'Awakening SORA.' : 'Preparing your experience.');
    if (name === 'brand' || name === 'modules') setMessage(hasSora ? 3 : 2, 'Preparing your experience.');
    if (name === 'artwork' || name === 'sequenceFrame') setMessage(hasSora ? 4 : 3, 'Bringing intelligence to life.');
    updateProgress();
  }

  function allModulesSettled() {
    if (!moduleRequirements.size) return;
    const statuses = [...moduleRequirements].map(name => moduleStates[name]);
    if (statuses.some(status => !status)) return;
    const failed = statuses.find(status => status.status !== 'ready');
    settle('modules', !failed, failed?.reason || (failed ? 'A route initializer did not start.' : ''));
  }

  function evaluateSequenceGroups() {
    if (!sequenceRequirements.length) return;
    const frameSettled = sequenceRequirements.every(item => item.frame || item.failed);
    const bufferSettled = sequenceRequirements.every(item => item.buffer || item.failed);
    if (frameSettled) settle('sequenceFrame', sequenceRequirements.every(item => item.frame && !item.failed), 'The initial sequence frame is unavailable.');
    if (bufferSettled) settle('sequenceBuffer', sequenceRequirements.every(item => item.buffer && !item.failed), 'The initial frame buffer is unavailable.');
  }

  function receiveSequenceState(root, detail = {}) {
    if (!api.isActive() || !root) return;
    const requirement = sequenceRequirements.find(item => item.root === root);
    if (!requirement) return;
    if (detail.reducedMotion) {
      requirement.frame = true;
      requirement.buffer = true;
    } else if (detail.degraded || detail.initialFrameFailed || detail.bufferFailed) {
      requirement.failed = true;
    } else {
      requirement.frame ||= Boolean(detail.frameReady);
      requirement.buffer ||= Boolean(detail.bufferReady);
    }
    evaluateSequenceGroups();
  }

  function settleModule(name, result) {
    const state = typeof result === 'string' ? {status: result} : result || {status: 'ready'};
    moduleStates[name] = state;
    if (name === 'brand') settle('brand', state.status === 'ready', state.reason || 'The site interface did not initialize.');
    allModulesSettled();
  }

  function finishDegraded(reason) {
    if (completed) return;
    for (const [name, group] of groups) {
      if (!group.settled) {
        group.settled = true;
        group.ok = false;
        group.reason = reason;
      }
    }
    updateProgress();
    if (reason) {
      for (const group of groups.values()) {
        if (!group.ok && !group.reason) group.reason = reason;
      }
    }
  }

  function showReady() {
    if (completed || phase !== 'loading') return;
    completed = true;
    clearTimeout(timeoutTimer);
    clearTimeout(window.__signoraPreloaderFailsafe);
    phase = 'ready';
    html.dataset.preloader = phase;
    overlay.dataset.phase = phase;
    states.number.textContent = '100';
    states.progress.setAttribute('aria-valuenow', '100');
    states.bar.style.transform = 'scaleX(1)';
    states.status.textContent = 'SYSTEM ONLINE';
    states.message.textContent = 'Experience ready.';
    states.welcome.hidden = false;
    window.dispatchEvent(new CustomEvent('signora:preloader:ready', {detail: api.getSnapshot()}));
    if (reducedMotion.matches) finishReveal();
    else requestAnimationFrame(() => requestAnimationFrame(beginReveal));
  }

  function revealDegraded(reason) {
    if (phase === 'revealing' || phase === 'active') return;
    completed = true;
    clearTimeout(timeoutTimer);
    clearTimeout(window.__signoraPreloaderFailsafe);
    cancelAnimationFrame(raf);
    raf = 0;
    phase = 'degraded';
    html.dataset.preloader = phase;
    overlay.dataset.phase = phase;
    states.status.textContent = 'SYSTEM DEGRADED';
    states.welcome.hidden = true;
    overlay.dataset.degradedReason = reason || 'initialization-fallback';
    states.message.textContent = reason?.toLowerCase().includes('timed out')
      ? 'Taking longer than expected. Opening a simplified experience.'
      : 'Some visuals could not be prepared. Opening the available experience.';
    states.progress.setAttribute('aria-valuenow', String(Math.floor(target * 100)));
    window.dispatchEvent(new CustomEvent('signora:preloader:degraded', {detail: api.getSnapshot()}));
    beginReveal();
  }

  function beginReveal() {
    if (reducedMotion.matches) {
      finishReveal();
      return;
    }
    phase = phase === 'degraded' ? 'degraded' : 'revealing';
    overlay.dataset.phase = 'revealing';
    html.classList.add('preloader-revealing');
    html.classList.remove('preloader-active');
    requestAnimationFrame(() => {
      overlay.dataset.phase = 'revealing';
    });
    const finish = event => {
      if (event && (event.target !== overlay || event.propertyName !== 'transform')) return;
      overlay.removeEventListener('transitionend', finish);
      clearTimeout(revealTimer);
      finishReveal();
    };
    overlay.addEventListener('transitionend', finish);
    revealTimer = setTimeout(() => finish(), 1100);
  }

  function finishReveal() {
    if (phase === 'active') return;
    clearTimeout(revealTimer);
    clearTimeout(messageTimer);
    cancelAnimationFrame(raf);
    raf = 0;
    phase = phase === 'degraded' ? 'degraded' : 'active';
    overlay.dataset.phase = 'active';
    html.dataset.preloader = phase;
    html.classList.remove('preloader-active', 'preloader-revealing');
    window.removeEventListener('signora:module-ready', handleModuleEvent);
    window.removeEventListener('signora:sequence-state', handleSequenceEvent);
    for (const sibling of document.body.children) {
      if (sibling === overlay || sibling.localName === 'script') continue;
      sibling.inert = false;
      if (sibling.localName === 'main') sibling.removeAttribute('aria-busy');
    }
    if (initialScrollY > 0 && scrollY === 0 && !location.hash)
      window.scrollTo({top: initialScrollY, behavior:'instant'});
    window.ScrollTrigger?.refresh();
    window.dispatchEvent(new CustomEvent('signora:preloader:active', {detail: api.getSnapshot()}));
  }

  function track(name, promise) {
    Promise.resolve(promise).then(
      result => settle(name, result.ok, result.reason),
      error => settle(name, false, error instanceof Error ? error.message : String(error))
    );
  }

  async function loadStylesheets() {
    const links = [...document.querySelectorAll('link[rel="stylesheet"]')];
    const results = await Promise.all(links.map(link => {
      if (window.__signoraAssetFailures?.includes(link.href)) return Promise.resolve({ok: false, reason: `Stylesheet unavailable: ${link.href}`});
      if (link.sheet) return Promise.resolve({ok: true});
      return new Promise(resolve => {
        let timer;
        const done = ok => {
          clearTimeout(timer);
          resolve({ok, reason: ok ? '' : `Stylesheet unavailable: ${link.href}`});
        };
        link.addEventListener('load', () => done(true), {once: true});
        link.addEventListener('error', () => done(false), {once: true});
        timer = setTimeout(() => done(false), 8000);
      });
    }));
    const failure = results.find(result => !result.ok);
    return failure || {ok: true};
  }

  async function loadFont(family, sample) {
    let failure = new Error(`Font unavailable: ${family}`);
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const faces = await document.fonts.load(family, sample);
        if (faces.length && faces.every(face => face.status === 'loaded')) return {ok: true};
      } catch (error) {
        failure = error;
      }
      if (attempt === 0) await new Promise(resolve => setTimeout(resolve, 120));
    }
    return {ok: false, reason: failure.message};
  }

  async function loadFonts() {
    const fonts = [
      ['400 32px "Michroma Loader"', '0123456789%'],
      ['400 16px "Space Grotesk Loader"', 'Initializing intelligence.'],
      ['500 16px "Manrope"', 'Signora AI'],
      ['italic 500 32px "Fraunces"', 'Intelligence, reimagined.']
    ];
    const results = await Promise.all(fonts.map(([family, sample]) => loadFont(family, sample)));
    return results.find(result => !result.ok) || {ok: true};
  }

  async function decodeImage(image) {
    let failure = new Error(`Image unavailable: ${image.currentSrc || image.src}`);
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        if (!image.complete && !image.decode) {
          await new Promise((resolve, reject) => {
            image.addEventListener('load', resolve, {once: true});
            image.addEventListener('error', () => reject(new Error(failure.message)), {once: true});
          });
        }
        if (image.decode) await image.decode();
        if (image.naturalWidth > 0) return {ok: true};
        throw failure;
      } catch (error) {
        failure = error instanceof Error ? error : failure;
        if (attempt === 0) await new Promise(resolve => requestAnimationFrame(resolve));
      }
    }
    return {ok: false, reason: failure.message};
  }

  async function waitForVideo(video) {
    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) return {ok: true};
    return new Promise(resolve => {
      let timer;
      const done = ok => {
        clearTimeout(timer);
        video.removeEventListener('loadeddata', onReady);
        video.removeEventListener('canplay', onReady);
        video.removeEventListener('error', onError);
        resolve({ok, reason: ok ? '' : `Video unavailable: ${video.currentSrc || video.src}`});
      };
      const onReady = () => done(video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA);
      const onError = () => done(false);
      video.addEventListener('loadeddata', onReady);
      video.addEventListener('canplay', onReady);
      video.addEventListener('error', onError);
      timer = setTimeout(() => done(false), 8000);
    });
  }

  async function loadArtwork() {
    const images = [...document.querySelectorAll('main img')].filter(isVisible);
    const videos = [...document.querySelectorAll('main video')].filter(isVisible);
    const results = await Promise.all([
      ...images.map(decodeImage),
      ...videos.map(waitForVideo)
    ]);
    return results.find(result => !result.ok) || {ok: true};
  }

  function waitForLayout() {
    return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => {
      const rect = overlay.getBoundingClientRect();
      resolve(rect.width >= document.documentElement.clientWidth - 1 && rect.height >= document.documentElement.clientHeight - 1
        ? {ok: true}
        : {ok: false, reason: 'The loading screen did not initialize its layout.'});
    })));
  }

  function handleModuleEvent(event) {
    const {name, state} = event.detail || {};
    if (!name || !state) return;
    moduleStates[name] = state;
    if (name === 'brand') settle('brand', state.status === 'ready', state.reason || 'The site interface did not initialize.');
    allModulesSettled();
  }

  function handleSequenceEvent(event) {
    const {root, state} = event.detail || {};
    receiveSequenceState(root, state);
  }

  setMessage(0, 'Initializing intelligence.');
  setMessage(1, 'Establishing connections.');
  if (hasSora) setMessage(2, 'Awakening SORA.');
  window.addEventListener('signora:module-ready', handleModuleEvent);
  window.addEventListener('signora:sequence-state', handleSequenceEvent);

  track('dom', Promise.resolve({ok: document.readyState !== 'loading', reason: 'The document did not finish parsing.'}));
  const stylesheets = loadStylesheets();
  track('styles', stylesheets);
  track('fonts', loadFonts());
  track('artwork', loadArtwork());
  track('layout', stylesheets.then(result => result.ok
    ? waitForLayout()
    : {ok: false, reason: 'Stylesheets did not initialize the loading screen.'}));
  if (moduleStates.brand) {
    settle('brand', moduleStates.brand.status === 'ready', moduleStates.brand.reason || 'The site interface did not initialize.');
  }
  if (moduleRequirements.size) {
    allModulesSettled();
    for (const requirement of sequenceRequirements) {
      const state = sequenceStates.get(requirement.root);
      if (state) receiveSequenceState(requirement.root, state);
    }
  }

  timeoutTimer = setTimeout(() => finishDegraded('Initialization timed out. Opening the available experience.'), Math.max(0, 12000 - (performance.now() - startTime)));
})();
