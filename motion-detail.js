/* One small atlas of actual projected material-point positions, sampled from the same
   rollout and camera as the rendered left video. The RGB pixels remain untouched. */
(() => {
  const stage=document.querySelector('#geometry .stage');
  const left=stage?.querySelector('video.left');
  if(!left)return;
  const canvas=document.createElement('canvas');
  canvas.className='trajectory-tips'; canvas.setAttribute('aria-hidden','true');
  canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;clip-path:inset(0 calc(100% - var(--cut)) 0 0)';
  left.after(canvas);
  const ctx=canvas.getContext('2d'); if(!ctx)return;
  const minMotion=matchMedia('(prefers-reduced-motion:reduce)');
  let active=false, near=false, catalogLoading=false;
  let lastMedia=NaN, source='', handle=0;
  function clear(){ctx.clearRect(0,0,canvas.width,canvas.height);}
  function draw(){
    clear();
    if(!active || document.hidden || !left.videoWidth || left.readyState<2 || left.seeking)return;
    const match=left.currentSrc.match(/\/selected\/(G\d+)\/geometry\.mp4/);
    const clip=match && window.RehearsalParticleSamples?.[match[1]];
    if(!clip)return;
    const t=Number.isFinite(lastMedia) && source===left.currentSrc?lastMedia:left.currentTime;
    const frame=Math.min(clip.sequence.length-1,Math.max(0,Math.floor(t*clip.fps+.001)));
    const pts=clip.states[clip.sequence[frame]];if(!pts)return;
    const w=canvas.width,h=canvas.height,s=Math.min(w/1920,h/1080);
    const padX=(w-s*1920)/2,padY=(h-s*1080)/2;
    const pixel=Math.min(2,devicePixelRatio || 1);
    // Size in screen pixels: legible on a phone without erasing the calibrated motion trails.
    const r=Math.max(1.55*pixel,Math.min(3.8*pixel,6.0*s));
    const ring=['#8be8ed','#a5baff','#9ce3cf'];
    const centers=['#254f68','#4b527e','#305b56'];
    // A short luminous tail samples the same tracked particle at earlier visible times.
    // Discontinuities / missing projections start a new path instead of crossing the image.
    const history=Array.from(new Set(clip.sequence.slice(Math.max(0,frame-15),frame+1)));
    ctx.lineCap='round';ctx.lineJoin='round';
    if(history.length>1){
      for(let i=0;i<pts.length;i+=2){
        if(pts[i]<0)continue;
        let previous=null;ctx.beginPath();
        for(const state of history){
          const row=clip.states[state];
          if(!row||row[i]<0){previous=null;continue;}
          const x=padX+(row[i]+.5)*s,y=padY+(row[i+1]+.5)*s;
          if(previous&&Math.hypot(x-previous[0],y-previous[1])<s*130)ctx.lineTo(x,y);else ctx.moveTo(x,y);
          previous=[x,y];
        }
        ctx.strokeStyle=ring[(i>>1)%3];ctx.lineWidth=r*1.65;ctx.globalAlpha=.15;ctx.stroke();
        ctx.lineWidth=r*.45;ctx.globalAlpha=.55;ctx.stroke();
      }
    }
    for(let i=0;i<pts.length;i+=2){
      if(pts[i]<0)continue;
      const group=(i>>1)%3;
      const p=minMotion.matches?.55:(.5+.5*Math.cos(2*Math.PI*(t/1.65+group*.055)));
      const x=padX+(pts[i]+.5)*s,y=padY+(pts[i+1]+.5)*s;
      const radius=r*(.90+.14*p);
      ctx.fillStyle=ring[group];ctx.globalAlpha=.10+p*.12;
      ctx.beginPath();ctx.arc(x,y,radius*(1.66+p*.35),0,2*Math.PI);ctx.fill();
      ctx.globalAlpha=.96;ctx.fillStyle=centers[group];ctx.strokeStyle=ring[group];ctx.lineWidth=radius*.56;
      ctx.beginPath();ctx.arc(x,y,radius*.79,0,2*Math.PI);ctx.fill();ctx.stroke();
      ctx.fillStyle='#f0ffff';ctx.globalAlpha=.5+.3*p;ctx.beginPath();ctx.arc(x,y,radius*.24,0,2*Math.PI);ctx.fill();
    }
    ctx.globalAlpha=1;
  }
  function resize(){
    const ratio=Math.min(2,devicePixelRatio||1),w=Math.ceil(canvas.clientWidth*ratio),h=Math.ceil(canvas.clientHeight*ratio);
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    draw();
  }
  function load(){
    if(!near||catalogLoading||window.RehearsalParticleSamples)return;
    catalogLoading=true;const script=document.createElement('script');
    script.src='particle-samples.js?v=14';script.async=true;script.onload=draw;
    script.onerror=()=>{catalogLoading=false;};document.head.appendChild(script);
  }
  function schedule(){
    if(handle||!active||document.hidden||left.paused||typeof left.requestVideoFrameCallback!=='function')return;
    handle=left.requestVideoFrameCallback((now,meta)=>{handle=0;lastMedia=meta.mediaTime;source=left.currentSrc;draw();schedule();});
  }
  function stop(){if(handle){left.cancelVideoFrameCallback(handle);handle=0;}}
  new IntersectionObserver(([e])=>{near=e.isIntersecting;load();},{rootMargin:'360px'}).observe(stage);
  new IntersectionObserver(([e])=>{active=e.isIntersecting;if(active){resize();schedule();}else{stop();clear();}}).observe(stage);
  new ResizeObserver(resize).observe(stage);
  ['playing','loadeddata','seeked','pause','timeupdate'].forEach(evt=>left.addEventListener(evt,()=>{
    if(evt==='seeked'||evt==='loadeddata'||evt==='pause'||typeof left.requestVideoFrameCallback!=='function'){
      lastMedia=left.currentTime;source=left.currentSrc;draw();
    }
    if(evt==='pause')stop();else schedule();
  }));
  left.addEventListener('emptied',()=>{lastMedia=NaN;source='';stop();clear();});
  left.addEventListener('seeking',clear);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else{draw();schedule();}});
  minMotion.addEventListener('change',draw);
})();
