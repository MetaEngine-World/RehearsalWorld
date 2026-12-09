'use strict';
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
// A touchscreen can synthesize mouse events after a tap. Pointer events keep taps
// on the player's regular controls, including on laptops with a touch display.
window.watchVideoHover = function (element, onChange) {
  let previewing = false;
  const leave = () => {
    if (!previewing) return;
    previewing = false;
    onChange(false);
  };
  element.addEventListener('pointerenter', event => {
    if (event.pointerType !== 'mouse' || reduce.matches || document.hidden) return;
    previewing = true;
    onChange(true);
  });
  reduce.addEventListener('change', () => { if (reduce.matches) leave(); });
};
const portrait = window.matchMedia('(max-aspect-ratio: 1/1)');
const montage = document.querySelector('#montage');
const motion = document.querySelector('#opening-motion');
const phase = document.querySelector('#opening-phase');
let heroEnabled = !reduce.matches;
let heroVisible = true;
let preview = null;
let startTimer = 0;
let playAttempt = 0;
const heroWanted = () => heroEnabled && heroVisible && !document.hidden;
const heroSource = () => montage.querySelectorAll('source')[portrait.matches ? 0 : 1].src;

function removePreview() {
  clearTimeout(startTimer);
  startTimer = 0;
  if (!preview) return;
  preview.onload = null;
  preview.remove();
  preview = null;
}

function showPreview() {
  if (!heroWanted() || preview) return;
  const image = new Image();
  preview = image;
  image.className = 'motion-preview';
  image.alt = '';
  image.onload = () => {
    if (preview !== image || !heroWanted()) return;
    montage.after(image);
    phase.textContent = '3D rehearsal and generated video';
  };
  image.onerror = () => {
    if (preview !== image) return;
    removePreview();
    if (montage.paused || montage.readyState < 2) {
      heroEnabled = false;
      updateHero();
    }
  };
  image.src = portrait.matches ? 'hero-portrait-motion.webp?v=a85994a63e' : 'hero-wide-motion.webp?v=e0b691fbcd';
}

function watchForStall() {
  if (!heroWanted() || startTimer || preview) return;
  startTimer = setTimeout(() => {
    startTimer = 0;
    showPreview();
  }, 1800);
}
function updateHero() {
  const attempt = ++playAttempt;
  motion.setAttribute('aria-pressed', String(heroEnabled));
  motion.setAttribute('aria-label', heroEnabled ? 'Pause montage' : 'Play montage');
  montage.autoplay = heroWanted();
  if (!heroWanted()) {
    montage.pause();
    removePreview();
    return;
  }
  // With reduced motion the native <source> elements opt out until the visitor presses Play.
  if (reduce.matches && montage.src !== heroSource()) montage.src = heroSource();
  montage.muted = true;
  if (montage.error) { showPreview(); return; }
  watchForStall();
  montage.play().catch(error => {
    if (attempt === playAttempt && error.name !== 'AbortError') showPreview();
  });
}
const updateFirstFrame = () => montage.classList.toggle('ready', montage.readyState >= 2);
montage.addEventListener('loadeddata', updateFirstFrame);
montage.addEventListener('emptied', updateFirstFrame);
updateFirstFrame();
montage.addEventListener('waiting',watchForStall);
montage.addEventListener('error',showPreview);
montage.addEventListener('timeupdate',()=>{
  const t=montage.currentTime;
  if (montage.paused || montage.seeking || !heroWanted() || t === 0) return;
  removePreview();
  const rgbOnly = t >= 3.90 && t <= 6.15;
  phase.textContent = t < 2.20 || t >= 7.60 ? '3D interaction rehearsal' :
    rgbOnly ? 'Generated video' : '3D projection and generated video';
});
window.watchVideoHover(document.querySelector('#top'), entered => {
  if (entered && !heroEnabled) { heroEnabled = true; updateHero(); }
});
motion.addEventListener('click',()=>{heroEnabled=!heroEnabled;updateHero();});
portrait.addEventListener('change',()=>{
  removePreview();
  montage.autoplay = heroWanted();
  if (heroEnabled || montage.currentSrc) montage.src = heroSource();
  updateHero();
});
reduce.addEventListener('change',()=>{heroEnabled=!reduce.matches;updateHero();});
document.addEventListener('visibilitychange',updateHero);
new IntersectionObserver(([entry])=>{
  if (heroVisible === entry.isIntersecting) return;
  heroVisible = entry.isIntersecting;
  updateHero();
}).observe(document.querySelector('#top'));
updateHero();

for (const video of document.querySelectorAll('.project-film, .clip-notes video')) {
  window.watchVideoHover(video, entered => {
    if (entered) video.play().catch(() => {});
    else if (!document.fullscreenElement?.contains(video)) video.pause();
  });
  new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) video.pause();
  }).observe(video);
  document.addEventListener('visibilitychange', () => { if (document.hidden) video.pause(); });
}

for (const module of document.querySelectorAll('.experiment')) {
  const lookup = new Map(JSON.parse(module.querySelector('.case-data').textContent).map(c=>[c.id,c]));
  const stage=module.querySelector('.stage'), left=module.querySelector('.left'), right=module.querySelector('.right');
  const slider=module.querySelector('.comparison'), clock=module.querySelector('.time');
  const controls=module.querySelector('.play'), full=module.querySelector('.full');
  let item=lookup.values().next().value, near=false, visible=false, requested=false;
  let loaded=false, previousOverflow='';
  const settings = module.querySelector('.material-settings');
  const mode = {comparison: 'materials', representation: 'rgb', material: 'rigid'};
  let pendingTime = null;
  function materialPair() {
    const softName = item.rightLabel || 'Cloth';
    const stages = mode.comparison === 'stages';
    settings.querySelector('[data-axis="material"]').hidden = !stages;
    settings.querySelector('[data-axis="representation"]').hidden = stages;
    settings.querySelector('[data-value="compliant"]').textContent = softName;
    for (const button of settings.querySelectorAll('button')) {
      const axis = button.parentElement.dataset.axis;
      button.setAttribute('aria-pressed', String(button.dataset.value === mode[axis]));
    }
    const labels = module.querySelectorAll('.stage-titles span');
    labels[0].textContent = stages ? 'Projected 3D' : 'Rigid';
    labels[1].textContent = stages ? 'Generated RGB' : softName;
    slider.setAttribute('aria-label', stages ? 'Reveal more of the 3D rehearsal' : 'Reveal more of the rigid material');
    if (stages) {
      const track = item[mode.material];
      return [track.geometry, track.rgb];
    }
    return [item.rigid[mode.representation], item.compliant[mode.representation]];
  }
  const sources=()=>{
    if(loaded)return;
    loaded=true;
    left.preload='auto';right.preload='auto';
    const pair = settings ? materialPair() : [item.left, item.right];
    if (settings) {
      left.poster = pair[0].replace(/\.mp4$/, '.webp');
      right.poster = pair[1].replace(/\.mp4$/, '.webp');
    }
    left.src=pair[0];right.src=pair[1];
    left.load();right.load();
  };
  const synchronize=(force=false)=>{
    if(!loaded || !left.duration || !right.duration || left.seeking || right.seeking)return;
    if(force || Math.abs(left.currentTime-right.currentTime)>.055) left.currentTime=right.currentTime;
  };
  const play=()=>{
    if(!near && !loaded)return;
    sources();
    const go=requested&&visible&&!document.hidden;
    if(go && pendingTime === null && left.readyState>=2 && right.readyState>=2){
      synchronize();
      left.play().catch(()=>{});right.play().catch(()=>{});
    }else if(!go){left.pause();right.pause();}
    controls.textContent=go?'Pause':'Play';
    controls.setAttribute('aria-label',go?'Pause comparison':'Play comparison');
    controls.setAttribute('aria-pressed',String(go));
  };
  function restoreTime() {
    if (pendingTime === null || left.readyState < 1 || right.readyState < 1) return;
    const time = Math.min(pendingTime, left.duration - .001, right.duration - .001);
    pendingTime = null;
    if (time > 0) { left.currentTime = time; right.currentTime = time; }
    play();
  }
  if (settings) {
    left.addEventListener('loadedmetadata', restoreTime);
    right.addEventListener('loadedmetadata', restoreTime);
    settings.addEventListener('click', event => {
      const button = event.target.closest('button[data-value]');
      if (!button || button.getAttribute('aria-pressed') === 'true') return;
      const axis = button.parentElement.dataset.axis;
      mode[axis] = button.dataset.value;
      pendingTime = pendingTime ?? right.currentTime;
      left.pause(); right.pause();
      loaded = false;
      sources();
    });
  }
  const updateClock=()=>{
    if (pendingTime !== null) return;
    if(right.duration){clock.value=Math.round(1000*right.currentTime/right.duration);
      clock.setAttribute('aria-valuetext',right.currentTime.toFixed(1)+' of '+right.duration.toFixed(1)+' seconds');}
    synchronize();
  };
  left.addEventListener('loadeddata',play);right.addEventListener('loadeddata',play);
  right.addEventListener('timeupdate',updateClock);
  right.addEventListener('seeked',()=>{synchronize();if(requested)play();});
  left.addEventListener('waiting',()=>{if(!right.paused)right.pause();});
  right.addEventListener('waiting',()=>{if(!left.paused)left.pause();});
  left.addEventListener('canplay',play);right.addEventListener('canplay',play);
  const select=(id)=>{
    if(!lookup.has(id))return;
    const next=lookup.get(id);
    if(next!==item){
      left.pause();right.pause();loaded=false;pendingTime=null;item=next;
      if (!settings) {
        left.poster = item.left.replace(/\.mp4(?:\?.*)?$/, '.webp');
        right.poster = item.right.replace(/\.mp4(?:\?.*)?$/, '.webp');
      }
      if(item.rightLabel) module.querySelector('.stage-titles span:last-child').textContent=item.rightLabel;
      module.querySelector('.caseid').textContent=String([...lookup.keys()].indexOf(item.id)+1).padStart(2,'0');
      module.querySelector('.case-name').textContent=item.name;
      clock.value=0;
    }
    module.querySelectorAll('.choice').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.id===id)));
    if(near)play();
  };
  for (const button of module.querySelectorAll('.choice')) {
    button.addEventListener('click', () => select(button.dataset.id));
    if (module.dataset.group === 'geometry') {
      window.watchVideoHover(button, entered => {
        requested = entered;
        if (entered) select(button.dataset.id);
        else play();
      });
    }
  }
  slider?.addEventListener('input',()=>{
    stage.style.setProperty('--cut',slider.value+'%');
    slider.setAttribute('aria-valuetext',slider.value+' percent');
  });
  window.watchVideoHover(module.querySelector('.spread-media'), entered => {
    requested=entered;
    play();
  });
  controls.addEventListener('click',()=>{near=true;requested=!requested;play();});
  clock.addEventListener('input',()=>{
    sources();
    if(!right.duration)return;
    const t=Math.min(right.duration-.001,clock.value*right.duration/1000);
    right.currentTime=t;if(left.duration)left.currentTime=t;
  });
  const toggleExpand=(state)=>{
    module.classList.toggle('expanded',state);
    if(state){previousOverflow=document.documentElement.style.overflow;document.documentElement.style.overflow='hidden';}
    else document.documentElement.style.overflow=previousOverflow;
    full.textContent=state?'Exit full screen':'Full screen';full.setAttribute('aria-label',full.textContent);
  };
  full.addEventListener('click',async()=>{
    if(module.classList.contains('expanded'))return toggleExpand(false);
    if(document.fullscreenElement){await document.exitFullscreen();return;}
    try{if(module.requestFullscreen){await module.requestFullscreen();return;}}catch{}
    toggleExpand(true);
  });
  document.addEventListener('fullscreenchange',()=>{const on=document.fullscreenElement===module;
    full.textContent=on?'Exit full screen':'Full screen';full.setAttribute('aria-label',full.textContent);});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&module.classList.contains('expanded'))toggleExpand(false);});
  document.addEventListener('visibilitychange',play);
  new IntersectionObserver(([entry])=>{near=entry.isIntersecting;if(near){sources();play();}},{rootMargin:'200px'}).observe(stage);
  new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    if(!visible)requested=false;
    play();
  },{threshold:.05}).observe(stage);
  const request=(location.hash||'').slice(1);
  if(lookup.has(request)) {select(request);module.closest('section').scrollIntoView();}
}


for (const toolbar of document.querySelectorAll('.media-toolbar')) {
  const surface = toolbar.parentElement;
  const video = surface.querySelector('video.right, video.roam-video, video[data-track="rgb"]');
  const clock = toolbar.querySelector('.media-clock');
  function reflect() {
    surface.classList.toggle('media-playing', !video.paused && !video.ended);
    if (clock) {
      const time = Math.floor(video.currentTime || 0);
      clock.textContent = Math.floor(time / 60) + ':' + String(time % 60).padStart(2, '0');
    }
  }
  for (const event of ['play', 'pause', 'ended', 'timeupdate', 'emptied']) video.addEventListener(event, reflect);
  reflect();
}
