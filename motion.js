(() => {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const canParallax = window.matchMedia('(min-width: 901px) and (pointer: fine)');
  const easeOut = progress => 1 - (1 - progress) ** 3;
  const clamp = value => Math.min(1, Math.max(0, value));

  document.getElementById('year').textContent = new Date().getFullYear();

  for (const link of document.querySelectorAll('.video-link[data-video-title]')) {
    link.addEventListener('click', event => {
      if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();

      const videoId = new URL(link.href).pathname.slice(1);
      const player = document.createElement('iframe');
      player.className = 'video-player';
      player.title = link.dataset.videoTitle;
      player.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      player.allowFullscreen = true;
      player.referrerPolicy = 'strict-origin-when-cross-origin';
      player.src = 'https://www.youtube-nocookie.com/embed/' + videoId + '?autoplay=1&playsinline=1';
      link.replaceWith(player);
      player.focus();
    });
  }

  const lightbox = document.getElementById('lightbox');
  const lightboxImage = lightbox.querySelector('img');
  let opener;
  let closing = false;

  function closeLightbox() {
    if (closing || !lightbox.open) return;
    if (reduced.matches || !lightbox.animate) {
      lightbox.close();
      return;
    }
    closing = true;
    const animation = lightbox.animate(
      [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(7px) scale(.985)' }],
      { duration: 175, easing: 'cubic-bezier(.65, 0, .35, 1)' }
    );
    lightbox.classList.add('is-closing');
    animation.finished.then(() => lightbox.close(), () => lightbox.close());
  }

  document.querySelectorAll('[data-photo]').forEach(button => {
    button.addEventListener('click', () => {
      opener = button;
      lightboxImage.src = button.dataset.photo;
      lightboxImage.alt = button.querySelector('img').alt;
      lightbox.showModal();
    });
  });
  lightbox.querySelector('button').addEventListener('click', closeLightbox);
  lightbox.addEventListener('cancel', event => {
    event.preventDefault();
    closeLightbox();
  });
  lightbox.addEventListener('click', event => {
    if (event.target !== lightbox) return;
    const { left, right, top, bottom } = lightbox.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
      closeLightbox();
    }
  });
  lightbox.addEventListener('close', () => {
    closing = false;
    lightbox.classList.remove('is-closing');
    opener?.focus({ preventScroll: true });
  });

  if (!('IntersectionObserver' in window)) return;

  const counters = new Map();
  for (const number of document.querySelectorAll('.stats b')) {
    const value = Number(number.textContent);
    const stableText = document.createElement('span');
    stableText.className = 'visually-hidden';
    stableText.textContent = number.textContent;
    const visualNumber = document.createElement('span');
    visualNumber.className = 'stat-value';
    visualNumber.setAttribute('aria-hidden', 'true');
    visualNumber.textContent = number.textContent;
    number.replaceChildren(stableText, visualNumber);
    counters.set(number.parentElement, { visualNumber, value });
  }

  const hero = document.querySelector('.hero');
  const timeline = document.querySelector('.timeline');
  const stages = [...timeline.querySelectorAll('article')];
  const visibleTracks = new Set();
  const runningCounters = new Map();
  let trackHeight = 0;
  let frame = 0;
  let tracedStages = -1;
  let stageOffsets = [];

  function render(now) {
    frame = 0;
    for (const [counter, start] of runningCounters) {
      const elapsed = now - start;
      const progress = reduced.matches ? 1 : clamp(elapsed / 660);
      counter.visualNumber.textContent = Math.round(counter.value * easeOut(progress));
      if (progress === 1) runningCounters.delete(counter);
    }

    if (visibleTracks.has(timeline) && !reduced.matches) {
      const progress = clamp((window.innerHeight * .67 - timeline.getBoundingClientRect().top - 11) / trackHeight);
      timeline.style.setProperty('--track-progress', progress.toFixed(3));
      const reached = stageOffsets.filter(offset => offset <= progress * trackHeight).length;
      if (reached !== tracedStages) {
        stages.forEach((stage, index) => stage.classList.toggle('is-traced', index < reached));
        tracedStages = reached;
      }
    }
    if (visibleTracks.has(hero) && canParallax.matches && !reduced.matches) {
      const progress = clamp(-hero.getBoundingClientRect().top / hero.offsetHeight);
      hero.style.setProperty('--hero-drift', (progress * 24).toFixed(2) + 'px');
    }
    if (runningCounters.size) schedule();
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(render);
  }

  function measureTrack() {
    stageOffsets = stages.map(stage => stage.offsetTop);
    trackHeight = Math.max(1, stageOffsets.at(-1));
    timeline.style.setProperty('--track-height', trackHeight + 'px');
    schedule();
  }

  const revealObserver = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      target.classList.add('is-seen');
      const counter = counters.get(target);
      if (counter && !reduced.matches) {
        counter.visualNumber.textContent = '0';
        runningCounters.set(counter, performance.now() + (target.classList.contains('stat-goals') ? 85 : 0));
        schedule();
      }
      revealObserver.unobserve(target);
    }
  }, { rootMargin: '0px 0px -6% 0px', threshold: .12 });

  const trackObserver = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) visibleTracks.add(target);
      else visibleTracks.delete(target);
    }
    schedule();
  });
  trackObserver.observe(timeline);
  trackObserver.observe(hero);

  document.querySelectorAll('[data-reveal], .video-frame').forEach(element => revealObserver.observe(element));
  document.documentElement.classList.add('motion-ready');
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', measureTrack, { passive: true });
  if ('ResizeObserver' in window) new ResizeObserver(measureTrack).observe(timeline);
  reduced.addEventListener('change', () => {
    hero.style.removeProperty('--hero-drift');
    schedule();
  });
  canParallax.addEventListener('change', () => {
    hero.style.removeProperty('--hero-drift');
    schedule();
  });
  measureTrack();
})();
