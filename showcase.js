'use strict';

const gallery = document.querySelector('.closing-gallery');
if (gallery) {
  const motionControl = gallery.querySelector('.closing-motion');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const rows = [...gallery.querySelectorAll('.closing-rail')].map((rail, index) => ({
    rail, direction: index === 0 ? 1 : -1, offset: 0, period: 0, hover: false, moving: false,
  }));
  const clips = new Map();
  const cards = new Map();
  let pinnedCard;
  let visible = false;
  let stopped = reducedMotion.matches;
  let touchPausedScrolling = false;
  let animation;
  let lastTime;

  function showControl(card, playing) {
    card.indicator.textContent = playing ? '\u2161' : '\u25b6';
    card.button.setAttribute('aria-label', (playing ? 'Pause ' : 'Play ') + card.button.dataset.name);
  }

  function setPlayback(card, play) {
    const video = card.video;
    if (!play) {
      if (card.requested) {
        card.requested = false;
        ++card.attempt;
        video.pause();
        showControl(card, false);
      }
      if (!card.ratio && video.hasAttribute('src')) {
        video.removeAttribute('src');
        video.load();
        card.blocked = false;
      }
      if (pinnedCard === card.button) pinnedCard = undefined;
      return;
    }
    if (card.requested || card.blocked) return;
    if (!video.hasAttribute('src')) video.src = video.dataset.src;
    card.requested = true;
    const attempt = ++card.attempt;
    showControl(card, true);
    video.play().catch(() => {
      if (attempt !== card.attempt) return;
      card.blocked = true;
      setPlayback(card, false);
    });
  }

  // Each clip has two cards in the wrapping rail. Only the visible copy plays.
  function updateClip(clip) {
    const wanted = clip.manual ?? !stopped;
    let best;
    if (wanted && visible && !document.hidden) {
      for (const card of clip.copies) {
        if (card.ratio > 0 && (card.requested || card.ratio >= .35 || clip.preferred === card)) {
          if (!best || card.ratio > best.ratio) best = card;
          if (clip.preferred === card) { best = card; break; }
        }
      }
    }
    for (const card of clip.copies) if (card !== best) setPlayback(card, false);
    if (best) setPlayback(best, true);
  }

  const shownCards = new IntersectionObserver(entries => {
    const changed = new Set();
    for (const entry of entries) {
      const card = cards.get(entry.target);
      card.ratio = entry.intersectionRatio;
      changed.add(card.clip);
    }
    changed.forEach(updateClip);
  }, {threshold: [0, .01, .35, .75, 1]});

  function bindCard(button) {
    const video = button.querySelector('video');
    const source = video.dataset.src;
    if (!clips.has(source)) clips.set(source, {manual: null, copies: []});
    const clip = clips.get(source);
    const card = {
      clip, button, video, ratio: 0, requested: false, blocked: false, attempt: 0,
      indicator: button.querySelector('.closing-card-control'),
    };
    clip.copies.push(card);
    cards.set(button, card);
    button.addEventListener('click', () => {
      clip.manual = !card.requested;
      clip.preferred = card;
      card.blocked = false;
      pinnedCard = clip.manual ? button : undefined;
      updateClip(clip);
    });
    window.watchVideoHover(button, entered => {
      if (!entered) return;
      clip.manual = true;
      clip.preferred = card;
      card.blocked = false;
      updateClip(clip);
    });
    shownCards.observe(button);
  }

  function measure(row) {
    row.period = row.copy.getBoundingClientRect().left - row.first.getBoundingClientRect().left;
    row.moving = false;
  }

  function wrap(value, period) {
    return ((value % period) + period) % period;
  }

  function tick(now) {
    const delta = lastTime === undefined ? 0 : Math.min(50, now - lastTime);
    lastTime = now;
    for (const row of rows) {
      const rail = row.rail;
      const interacting = row.hover || rail.matches(':focus-within') || Boolean(pinnedCard && rail.contains(pinnedCard));
      if (interacting || row.period <= rail.clientWidth) {
        row.moving = false;
        continue;
      }
      if (!row.moving) row.offset = wrap(rail.scrollLeft, row.period);
      row.moving = true;
      row.offset = wrap(row.offset + row.direction * delta * .019, row.period);
      rail.scrollLeft = row.offset;
    }
    animation = requestAnimationFrame(tick);
  }

  function updateMotion() {
    const scrolling = !stopped && !touchPausedScrolling;
    const running = visible && scrolling && !document.hidden;
    gallery.classList.toggle('is-drifting', scrolling);
    motionControl.textContent = stopped ? 'Play gallery' : 'Pause gallery';
    if (running && animation === undefined) {
      lastTime = undefined;
      animation = requestAnimationFrame(tick);
    } else if (!running && animation !== undefined) {
      cancelAnimationFrame(animation);
      animation = undefined;
      for (const row of rows) row.moving = false;
    }
  }

  for (const row of rows) {
    const rail = row.rail;
    const originals = [...rail.children];
    row.first = originals[0];
    for (const item of originals) {
      bindCard(item.querySelector('.closing-card'));
      const copy = item.cloneNode(true);
      copy.setAttribute('aria-hidden', 'true');
      const card = copy.querySelector('.closing-card');
      card.tabIndex = -1;
      bindCard(card);
      rail.append(copy);
      row.copy ??= copy;
    }
    rail.addEventListener('pointerenter', () => { row.hover = true; });
    rail.addEventListener('pointerleave', () => { row.hover = false; });
    rail.addEventListener('touchstart', () => {
      touchPausedScrolling = true;
      updateMotion();
    }, {passive: true});
    new ResizeObserver(() => measure(row)).observe(rail);
    measure(row);
  }

  function setGalleryPaused(paused) {
    stopped = paused;
    touchPausedScrolling = false;
    for (const clip of clips.values()) {
      if (stopped && clip.manual) clip.manual = null;
      if (!stopped) for (const card of clip.copies) card.blocked = false;
      updateClip(clip);
    }
    updateMotion();
  }

  motionControl.hidden = false;
  motionControl.addEventListener('click', () => setGalleryPaused(!stopped));
  reducedMotion.addEventListener('change', () => setGalleryPaused(reducedMotion.matches));
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    clips.forEach(updateClip);
    updateMotion();
  }).observe(gallery);
  document.addEventListener('visibilitychange', () => {
    clips.forEach(updateClip);
    updateMotion();
  });
  updateMotion();
}

