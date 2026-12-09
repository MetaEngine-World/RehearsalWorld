'use strict';
(() => {
  const root = document.querySelector('#views');
  const player = root.querySelector('.roam-player');
  const frame = root.querySelector('.roam-frame');
  const video = player.querySelector('video');
  const play = root.querySelector('.play');
  const seek = root.querySelector('.time');
  const full = root.querySelector('.full');
  const choices = [...root.querySelectorAll('[data-scene]')];
  let playingRequested = false;
  let visible = false;
  let pickerVisible = false;
  let previousOverflow = '';
  let destroyMap;
  let activeId = choices[0].dataset.scene;
  function updatePlayback() {
    if ((visible || pickerVisible) && playingRequested && !document.hidden) video.play().catch(() => {});
    else video.pause();
  }
  function updatePlayButton() {
    play.setAttribute('aria-pressed', String(!video.paused));
    play.textContent = video.paused ? 'Play' : 'Pause';
    play.setAttribute('aria-label', video.paused ? 'Play moving camera' : 'Pause moving camera');
  }
  function choose(id, replaceSource) {
    const take = window.cameraTakes[id];
    if (!take) return;
    activeId = id;
    if (destroyMap) { destroyMap(); destroyMap = null; }
    if (replaceSource) {
      video.pause();
      video.src = take.video || 'media/roam/' + id + '.mp4';
      video.poster = take.poster || 'media/roam/' + id + '.webp';
      video.load();
    }
    const [w,h] = take.size;
    player.style.setProperty('--native-width', w + 'px');
    player.style.setProperty('--native-aspect', w + '/' + h);
    player.style.setProperty('--native-ratio', w / h);
    root.querySelector('.roam-caption .case-name').textContent = take.name;
    video.setAttribute('aria-label', take.name + '. ' + take.note);
    choices.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.scene === id)));
    seek.value = 0;
    if (take.points) destroyMap = window.RehearsalCameraPath.mount(frame, video, take);
    updatePlayback();
  }
  const updateSeek = () => {
    if (Number.isFinite(video.duration) && video.duration > 0) {
      seek.value = Math.round(1000 * video.currentTime / video.duration);
      seek.setAttribute('aria-valuetext', video.currentTime.toFixed(1) + ' of ' + video.duration.toFixed(1) + ' seconds');
    }
  };
  video.addEventListener('timeupdate', updateSeek);
  video.addEventListener('loadedmetadata', updateSeek);
  video.addEventListener('playing', updatePlayButton);
  video.addEventListener('pause', updatePlayButton);
  window.watchVideoHover(player, entered => {
    playingRequested = entered;
    updatePlayback();
  });
  play.addEventListener('click', () => {playingRequested = video.paused; updatePlayback();});
  seek.addEventListener('input', () => {
    if (Number.isFinite(video.duration)) video.currentTime = Math.min(video.duration - .001, video.duration * seek.value / 1000);
  });
  const fullLabel = () => {
    const active = document.fullscreenElement === player || player.classList.contains('expanded');
    full.textContent = active ? 'Exit full screen' : 'Full screen';
    full.setAttribute('aria-label', active ? 'Exit fullscreen' : 'Enter fullscreen');
  };
  function expand(state) {
    player.classList.toggle('expanded', state);
    if (state) {previousOverflow = document.documentElement.style.overflow; document.documentElement.style.overflow = 'hidden';}
    else document.documentElement.style.overflow = previousOverflow;
    fullLabel();
  }
  full.addEventListener('click', async () => {
    if (player.classList.contains('expanded')) return expand(false);
    if (document.fullscreenElement === player) return document.exitFullscreen();
    if (player.requestFullscreen) {
      try {await player.requestFullscreen(); return;} catch {}
    }
    expand(true);
  });
  document.addEventListener('fullscreenchange', fullLabel);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && player.classList.contains('expanded')) expand(false);
  });
  let hoverChoice = null;
  function previewChoice(button) {
    playingRequested = true;
    if (activeId !== button.dataset.scene) choose(button.dataset.scene, true);
    else updatePlayback();
  }
  for (const button of choices) {
    window.watchVideoHover(button, entered => {
      if (entered) {
        hoverChoice = button;
        previewChoice(button);
      } else if (hoverChoice === button) {
        hoverChoice = null;
        playingRequested = false;
        updatePlayback();
      }
    });
    button.addEventListener('click', () => previewChoice(button));
  }
  document.addEventListener('visibilitychange', updatePlayback);
  root.querySelector('.roam-controls').hidden = false;
  const linkedScene = new URLSearchParams(location.search).get('view');
  const linked = (!location.hash || location.hash === '#views') && choices.some(button => button.dataset.scene === linkedScene);
  choose(linked ? linkedScene : activeId, linked && linkedScene !== activeId);
  if (linked) window.addEventListener('pageshow', () => root.scrollIntoView({block:'start',behavior:'instant'}), {once:true});
  video.controls = false;
  new IntersectionObserver(([entry]) => {
    if (visible && !entry.isIntersecting && !pickerVisible) playingRequested = false;
    visible = entry.isIntersecting;
    if (visible && !video.readyState && video.preload === 'none') {
      video.preload = 'metadata';
      video.load();
    }
    updatePlayback();
  }, {threshold: .05}).observe(frame);
  new IntersectionObserver(([entry]) => {
    pickerVisible = entry.isIntersecting;
    if (!visible && !pickerVisible) playingRequested = false;
    updatePlayback();
  }).observe(root.querySelector('.case-picker'));
})();

