(() => {
  const WIDTH = 292;
  const HEIGHT = 128;

  function mount(container, video, spec) {
    const points = spec.points;
    const canvas = document.createElement('canvas');
    canvas.className = 'camera-path-map';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Camera path seen from above. The blue camera shows the current viewpoint.');
    container.append(canvas);

    const context = canvas.getContext('2d');
    const backdrop = document.createElement('canvas');
    const background = backdrop.getContext('2d');
    const x = points.map(p => p[1]);
    const y = points.map(p => p[2]);
    const minX = Math.min(...x), maxX = Math.max(...x);
    const minY = Math.min(...y), maxY = Math.max(...y);
    const scale = Math.min(214 / Math.max(.000001, maxX - minX), 39 / Math.max(.000001, maxY - minY));
    const poses = points.map(([t, px, py, dx, dy]) => ({
      t, x: WIDTH / 2 + (px - (minX + maxX) / 2) * scale,
      y: 85 + (py - (minY + maxY) / 2) * scale, angle: Math.atan2(dy, dx)
    }));
    const poseAt = time => poses[Math.max(0, poses.findLastIndex(p => p.t <= time + .001))];
    let active = true;
    let ticket = null;
    const cards = spec.thumbnails.map(thumb => {
      const image = new Image();
      image.decoding = 'async';
      return { image, src: thumb.src, pose: poseAt(thumb.t) };
    });

    function drawBackdrop() {
      if (!active) return;
      background.setTransform(backdrop.width / WIDTH, 0, 0, backdrop.height / HEIGHT, 0, 0);
      background.clearRect(0, 0, WIDTH, HEIGHT);
      background.strokeStyle = 'rgba(216, 231, 249, .18)';
      background.lineWidth = .65;
      background.beginPath();
      for (let gx = 12; gx < WIDTH; gx += 19) {
        background.moveTo(gx, 0); background.lineTo(gx, HEIGHT);
      }
      for (let gy = 12; gy < HEIGHT; gy += 19) {
        background.moveTo(0, gy); background.lineTo(WIDTH, gy);
      }
      background.stroke();
      background.beginPath();
      poses.forEach((p, i) => i === 0 ? background.moveTo(p.x, p.y) : background.lineTo(p.x, p.y));
      background.lineCap = 'round';
      background.lineJoin = 'round';
      background.strokeStyle = 'rgba(7, 13, 22, .84)';
      background.lineWidth = 4.9;
      background.stroke();
      background.strokeStyle = '#f1f6ff';
      background.lineWidth = 2.6;
      background.stroke();

      cards.forEach(({ image, pose }) => {
        // All thumbnails are taken from the displayed sequence at their plotted camera centers.
        const w = 54, h = 31;
        const px = Math.max(4, Math.min(WIDTH - w - 4, pose.x - w / 2));
        const py = Math.max(5, pose.y - h - 16);
        background.strokeStyle = 'rgba(224, 238, 255, .75)';
        background.lineWidth = .9;
        background.beginPath();
        background.moveTo(px+w/2, py+h);
        background.lineTo(pose.x, pose.y);
        background.stroke();
        background.beginPath();
        background.arc(pose.x, pose.y, 2.6, 0, Math.PI*2);
        background.fillStyle='#f4f8ff'; background.fill();
        if (image.naturalWidth) {
          background.fillStyle = '#c9d3e0';
          background.fillRect(px-1, py-1, w+2, h+2);
          background.drawImage(image, px, py, w, h);
        }
      });
      draw(video.currentTime);
    }

    function draw(time) {
      if (!active) return;
      canvas.hidden = time < (spec.start ?? -Infinity) || time > (spec.end ?? Infinity);
      if (canvas.hidden) return;
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(backdrop, 0, 0);
      context.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
      const pose = poseAt(time);
      context.save();
      context.translate(pose.x, pose.y);
      context.rotate(pose.angle);
      context.beginPath();
      context.moveTo(0, 0);
      context.lineTo(14, -6.7);
      context.lineTo(14, 6.7);
      context.closePath();
      context.fillStyle = 'rgba(91, 156, 255, .50)'; context.fill();
      context.lineJoin = 'round';
      context.strokeStyle = '#0a213c'; context.lineWidth = 3.5; context.stroke();
      context.strokeStyle = '#95c3ff'; context.lineWidth = 1.65; context.stroke();
      context.beginPath(); context.arc(0, 0, 3.6, 0, Math.PI*2);
      context.fillStyle = '#9bceff'; context.fill();
      context.strokeStyle = '#0a213c'; context.lineWidth = 1.1; context.stroke();
      context.restore();
    }

    function resize() {
      // Fullscreen and portrait layouts may letterbox the source. Anchor the
      // inset inside the actual video bounds so it stays on the scene.
      const box = container.getBoundingClientRect();
      if (!box.width || !box.height) return;
      const aspect = video.videoWidth ? video.videoWidth / video.videoHeight : 832 / 480;
      const frameWidth = Math.min(box.width, box.height * aspect);
      const frameHeight = frameWidth / aspect;
      canvas.style.setProperty('--path-left', (box.width-frameWidth)/2 + frameWidth*.02 + 'px');
      canvas.style.setProperty('--path-bottom', (box.height-frameHeight)/2 + frameHeight*.026 + 'px');
      canvas.style.setProperty('--path-frame-width', frameWidth+'px');
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 3);
      backdrop.width = canvas.width = Math.max(1, Math.round(rect.width * ratio));
      backdrop.height = canvas.height = Math.max(1, Math.round(rect.height * ratio));
      drawBackdrop();
    }
    function schedule() {
      if (typeof video.requestVideoFrameCallback === 'function' && ticket === null && !video.paused) {
        ticket = video.requestVideoFrameCallback((now, frame) => {
          ticket = null;
          if (!active) return;
          draw(frame.mediaTime);
          schedule();
        });
      }
    }
    const refresh = () => { draw(video.currentTime); schedule(); };
    const events = ['playing', 'loadeddata', 'seeked', 'seeking', 'timeupdate', 'pause', 'ended'];
    events.forEach(event => video.addEventListener(event, refresh));
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    for (const { image, src } of cards) {
      image.onload = drawBackdrop;
      image.src = src;
    }
    video.addEventListener('loadedmetadata', resize);
    resize();
    schedule();
    return function destroy() {
      active = false;
      observer.disconnect();
      video.removeEventListener('loadedmetadata', resize);
      if (ticket !== null) video.cancelVideoFrameCallback(ticket);
      events.forEach(event => video.removeEventListener(event, refresh));
      for (const { image } of cards) image.onload = null;
      canvas.remove();
    };
  }
  window.RehearsalCameraPath = { mount };
})();
