(() => {
  const gallery = document.querySelector('#pointworld .pw-gallery');
  if (!gallery) return;
  const player = gallery.querySelector('video');
  const rail = gallery.querySelector('.pw-rail');
  const buttons = [...rail.querySelectorAll('button')];
  const caption = gallery.querySelector('figcaption');
  const count = gallery.querySelector('.pw-counter');
  const layout = matchMedia('(max-width: 640px)');
  let index = 0;
  let revision = 0;

  function loadScene(play, startTime = 0) {
    const button = buttons[index];
    const root = (button.dataset.mediaRoot || 'media/pw-3d/') + button.dataset.key + (layout.matches ? '-tall' : '-wide');
    const generation = ++revision;
    player.pause();
    player.poster = root + '.webp';
    player.src = root + '.mp4';
    player.querySelector('a').href = player.src;
    player.setAttribute('aria-label', button.textContent.trim() + ', synchronized 3D comparison');
    if (startTime > 0) player.addEventListener('loadedmetadata', () => {
      if (revision === generation) player.currentTime = Math.min(startTime, player.duration);
    }, {once: true});
    player.load();
    if (play) player.play().catch(() => {});
  }
  function choose(next, focus = false) {
    index = (next + buttons.length) % buttons.length;
    const button = buttons[index];
    buttons.forEach((other, i) => other.setAttribute('aria-pressed', String(i === index)));
    caption.textContent = button.dataset.note;
    count.textContent = [index + 1, buttons.length].map(n => String(n).padStart(2, '0')).join(' / ');
    const offset = button.getBoundingClientRect().left - rail.getBoundingClientRect().left;
    if (offset < 0 || offset + button.offsetWidth > rail.clientWidth) {
      rail.scrollTo({left: rail.scrollLeft + offset - (rail.clientWidth - button.offsetWidth) / 2, behavior:'instant'});
    }
    if (focus) button.focus({preventScroll:true});
    loadScene(true);
  }
  rail.addEventListener('click', event => {
    const i = buttons.indexOf(event.target.closest('button'));
    if (i >= 0) choose(i);
  });
  rail.addEventListener('keydown', event => {
    const current = buttons.indexOf(event.target);
    if (current < 0) return;
    const positions = {ArrowLeft:current-1, ArrowRight:current+1, Home:0, End:buttons.length-1};
    if (!(event.key in positions)) return;
    event.preventDefault();
    choose(positions[event.key], true);
  });
  for (const button of gallery.querySelectorAll('[data-step]')) {
    button.addEventListener('click', () => choose(index + Number(button.dataset.step)));
  }
  layout.addEventListener('change', () => loadScene(!player.paused, player.currentTime));
  if (layout.matches) player.poster = 'media/pw-3d/' + buttons[0].dataset.key + '-tall.webp';
  window.watchVideoHover?.(player, entered => {
    if (entered) player.play().catch(() => {});
    else if (!document.fullscreenElement?.contains(player)) player.pause();
  });
  new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting && !document.fullscreenElement?.contains(player)) player.pause();
  }).observe(player);
  document.addEventListener('visibilitychange', () => { if (document.hidden) player.pause(); });
})();
