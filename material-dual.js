(() => {
  const module = document.querySelector('#materials .material-dual');
  if (!module) return;

  const cases = JSON.parse(module.querySelector('.mat-data').textContent);
  const screen = module.querySelector('.mat-screen');
  const quad = screen.querySelector('.mat-atlas');
  const pair = screen.querySelector('.mat-panes');
  const pairedPanes = pair ? [...pair.querySelectorAll('.mat-pane')] : [];
  const allVideos = [...screen.querySelectorAll('video')];
  let videos = [], master;
  const transport = module.querySelector('.mat-play');
  const fullscreen = module.querySelector('.mat-full');
  const time = module.querySelector('.mat-time');
  const clock = module.querySelector('.mat-clock');
  const status = module.querySelector('.mat-status');
  const choices = [...module.querySelectorAll('.choice')];
  let frameRate = 30;
  let active, loaded = false, visible = false, wanted = false, manualPlay = false;
  let version = 0, starting = false, raf = 0, pendingFrame = null, lastSync = 0, savedOverflow = '';

  function frameTotal() {
    const seconds = Number.isFinite(master?.duration) ? master.duration : active.duration;
    return Math.max(1, Math.round(seconds * frameRate));
  }

  function displayTime() {
    const count = frameTotal();
    const seconds = pendingFrame === null ? master.currentTime : pendingFrame / frameRate;
    const frame = Math.max(0, Math.min(count - 1, Math.floor(seconds * frameRate + .001)));
    time.max = count - 1;
    time.value = frame;
    const position = (frame / frameRate).toFixed(1) + ' / ' + (count / frameRate).toFixed(1) + ' s';
    clock.textContent = position;
    time.setAttribute('aria-valuetext', position);
  }

  function paintButton() {
    transport.textContent = wanted ? 'Pause' : 'Play';
    transport.setAttribute('aria-pressed', String(wanted));
    transport.setAttribute('aria-label', (wanted ? 'Pause' : 'Play') + ' material comparison');
  }

  function pauseAll() {
    ++version;
    starting = false;
    videos.forEach(video => { video.pause(); video.playbackRate = 1; });
    cancelAnimationFrame(raf);
    raf = 0;
  }

  function animate(stamp) {
    raf = 0;
    displayTime();
    if (!wanted || master.paused) return;
    if (stamp - lastSync > 250) {
      lastSync = stamp;
      for (const follower of videos.slice(1)) {
        if (follower.seeking || follower.ended || follower.readyState < 3) continue;
        const drift = master.currentTime - follower.currentTime;
        if (Math.abs(drift) > .22) {
          follower.currentTime = Math.min(master.currentTime, (frameTotal() - 1) / frameRate);
        } else {
          follower.playbackRate = Math.abs(drift) > .035 ? 1 + Math.sign(drift) * .055 : 1;
        }
      }
    }
    raf = requestAnimationFrame(animate);
  }

  function updatePlayback() {
    if (pendingFrame !== null && videos.every(video => video.readyState >= 1)) {
      const target = Math.min(pendingFrame, frameTotal() - 1) / frameRate;
      pendingFrame = null;
      videos.forEach(video => { if (Math.abs(video.currentTime - target) > .004) video.currentTime = target; });
      displayTime();
    }
    if (!loaded || !wanted || !visible || document.hidden || starting || pendingFrame !== null) return;
    if (videos.some(video => video.seeking || video.readyState < 3 || video.error)) return;
    if (videos.every(video => !video.paused)) return;
    const attempt = version;
    starting = true;
    Promise.all(videos.map(video => video.play())).then(() => {
      if (attempt !== version) return;
      starting = false;
      if (!raf) raf = requestAnimationFrame(animate);
    }).catch(error => {
      if (attempt !== version) return;
      // User seeks, section changes, and background tabs can cancel in-flight play().
      pauseAll();
      if (error.name !== 'AbortError') {
        wanted = false;
        paintButton();
        status.hidden = false;
        status.textContent = 'Playback was interrupted. Press Play to retry.';
      }
    });
  }

  function useCompactAtlas() {
    return quad.clientWidth * (window.devicePixelRatio || 1) <= 1920;
  }

  function loadSources() {
    if (loaded) return;
    loaded = true;
    const compact = active.atlas && useCompactAtlas();
    for (const video of videos) {
      const base = video.dataset.source;
      video.preload = 'auto';
      video.src = active.atlas && compact && active.compact?.includes(video.dataset.track)
        ? base.replace('.mp4', '-compact.mp4') : base;
      video.load();
    }
  }

  function choose(item) {
    if (!item || item === active) return;
    pauseAll();
    const first = !active;
    for (const video of videos) {
      video.removeAttribute('src');
      video.load();
    }
    active = item;
    frameRate = item.fps;
    loaded = false;
    pendingFrame = 0;
    status.hidden = true;
    quad.hidden = !item.atlas;
    if (pair) pair.hidden = !!item.atlas;
    const area = item.atlas ? quad : pair;
    videos = [...area.querySelectorAll('video')];
    master = videos[0];
    if (!item.atlas) {
      for (const pane of pairedPanes) {
        const name = pane.dataset.lane === 'rigid' ? 'Rigid' : item.rightLabel;
        pane.querySelector('[data-name]').textContent = name;
        pane.querySelector('input').setAttribute('aria-label', name + ' 3D and RGB divider');
      }
    }
    for (const video of videos) {
      const pane = video.closest('.mat-pane');
      const lane = item.atlas ? item.atlas : item[pane.dataset.lane];
      const name = item.atlas ? 'Rigid and soft-body comparison' : pane.querySelector('[data-name]').textContent;
      const kind = video.dataset.track;
      video.dataset.source = lane[kind];
      video.poster = lane[kind].replace(/\.mp4$/, '.webp');
      video.setAttribute('aria-label', name + (kind === 'geometry' ? ' projected 3D' : ' generated RGB'));
    }
    module.querySelector('.mat-caption').textContent = item.name;
    choices.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.id === item.id)));
    displayTime();
    if (!first || visible) loadSources();
  }

  const dividers = [...screen.querySelectorAll('.mat-reveal')];
  function reveal(value) {
    screen.style.setProperty('--split', value + '%');
    for (const range of dividers) {
      range.value = value;
      range.setAttribute('aria-valuetext', value + ' percent projected 3D in all visible panels');
    }
  }
  reveal(dividers[0].value);
  for (const range of dividers) {
    const view = range.closest('.mat-cell, .mat-view');
    range.addEventListener('input', () => reveal(range.value));
    function point(event) {
      const rect = view.getBoundingClientRect();
      const fraction = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
      reveal(Math.round(fraction * 100));
    }
    range.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      event.preventDefault();
      range.focus({preventScroll: true});
      range.setPointerCapture(event.pointerId);
      point(event);
    });
    range.addEventListener('pointermove', event => { if (range.hasPointerCapture(event.pointerId)) point(event); });
  }
  choices.forEach(button => button.addEventListener('click', () => choose(cases.find(item => item.id === button.dataset.id))));

  allVideos.forEach(video => {
    ['loadedmetadata','canplay','seeked'].forEach(type => video.addEventListener(type, updatePlayback));
    video.addEventListener('waiting', () => {
      if (wanted && videos.includes(video) && !video.seeking && video.readyState < 3 && videos.some(track => !track.paused)) pauseAll();
    });
    video.addEventListener('ended', () => {
      if (!videos.includes(video) || !wanted || !loaded || pendingFrame !== null) return;
      pauseAll();
      pendingFrame = 0;
      updatePlayback();
    });
    video.addEventListener('error', () => {
      if (!videos.includes(video) || !loaded || !video.error) return;
      wanted = false;
      pauseAll();
      paintButton();
      status.textContent = 'One of the comparison tracks could not load. Press Play to retry.';
      status.hidden = false;
    });
  });

  function requestPlay(next) {
    wanted = next;
    paintButton();
    if (!wanted) { pauseAll(); displayTime(); return; }
    status.hidden = true;
    if (videos.some(video => video.error)) loaded = false;
    loadSources();
    updatePlayback();
  }

  transport.addEventListener('click', () => {
    manualPlay = !wanted;
    requestPlay(manualPlay);
  });
  time.addEventListener('input', () => {
    const frame = Number(time.value);
    pauseAll();
    pendingFrame = frame;
    loadSources();
    displayTime();
    updatePlayback();
  });
  // Listen on the common screen so the dividers, labels and gaps all trigger playback.
  const hoverArea = screen;
  function startPreview(event) {
    if (event.pointerType === 'touch' || document.hidden || manualPlay || wanted) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    requestPlay(true);
  }
  hoverArea.addEventListener('pointerenter', startPreview);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) { loadSources(); updatePlayback(); }
    else { manualPlay = false; requestPlay(false); }
  }, {threshold: .02}).observe(screen);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { manualPlay = false; requestPlay(false); }
  });

  function expanded() { return document.fullscreenElement === screen || screen.classList.contains('mat-expanded'); }
  function paintFull() {
    fullscreen.textContent = expanded() ? 'Exit full screen' : 'Full screen';
    fullscreen.setAttribute('aria-pressed', String(expanded()));
  }
  function fallback(on) {
    screen.classList.toggle('mat-expanded', on);
    if (on) { savedOverflow = document.documentElement.style.overflow; document.documentElement.style.overflow = 'hidden'; }
    else document.documentElement.style.overflow = savedOverflow;
    paintFull();
  }
  fullscreen.addEventListener('click', async () => {
    if (screen.classList.contains('mat-expanded')) { fallback(false); return; }
    if (document.fullscreenElement === screen) { await document.exitFullscreen(); return; }
    try { if (screen.requestFullscreen) { await screen.requestFullscreen(); return; } } catch {}
    fallback(true);
  });
  function updateResolution() {
    if (!active?.atlas || !loaded || !active.compact?.length) return;
    const track = videos.find(video => active.compact.includes(video.dataset.track));
    if (!track || track.src.endsWith('-compact.mp4') === useCompactAtlas()) return;
    const position = Math.round(master.currentTime * frameRate);
    pauseAll();
    pendingFrame = position;
    loaded = false;
    loadSources();
    updatePlayback();
  }
  new ResizeObserver(updateResolution).observe(quad);
  document.addEventListener('fullscreenchange', paintFull);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && screen.classList.contains('mat-expanded')) fallback(false);
  });

  const fragment = location.hash.slice(1);
  const initial = cases.find(item => item.id === fragment || item.episode === fragment);
  choose(initial || cases[0]);
  if (initial) {
    if (!initial.atlas) module.querySelector('details').open = true;
    module.closest('section').scrollIntoView();
  }
})();
