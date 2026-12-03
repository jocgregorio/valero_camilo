(() => {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const canParallax = window.matchMedia('(min-width: 901px) and (pointer: fine)');
  const easeOut = progress => 1 - (1 - progress) ** 3;
  const clamp = value => Math.min(1, Math.max(0, value));

  document.getElementById('year').textContent = new Date().getFullYear();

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

  const players = [...document.querySelectorAll('#video video')];
  for (const player of players) {
    const frame = player.closest('.video-frame');
    player.addEventListener('play', () => {
      frame.classList.add('is-playing', 'has-started');
      for (const other of players) {
        if (other !== player) other.pause();
      }
    });
    for (const event of ['pause', 'ended', 'emptied', 'error']) {
      player.addEventListener(event, () => frame.classList.remove('is-playing'));
    }
  }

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
