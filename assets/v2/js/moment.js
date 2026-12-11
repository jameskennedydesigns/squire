// Moment: project stills rise from below as a scattered cloud, then assemble
// into a slowly turning cylinder around the headline. Drag to spin and tilt.
import { MOMENTS, MOMENT } from './data.js';
import { clamp, mix, smooth, reducedMotion } from './effects.js';

export function createMoment(scene) {
  const deck = scene.querySelector('.tornado-cards');
  const headline = scene.querySelector('.moment-title');
  const next = scene.querySelector('.moment-continue');
  const reduced = () => reducedMotion.matches;

  headline.setAttribute('aria-label', `${MOMENT.top} ${MOMENT.insert} ${MOMENT.bottom}`);
  headline.dataset.cv = 'scenes.moment.top,scenes.moment.insert,scenes.moment.bottom';
  const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const hint = scene.querySelector('.tornado-hint'); hint.textContent = MOMENT.hint; hint.dataset.cv = 'scenes.moment.hint';
  headline.innerHTML = `<span class="moment-words" aria-hidden="true"><span>${esc(MOMENT.top)}</span><span class="moment-line"><em>${esc(MOMENT.insert)}</em><span>${esc(MOMENT.bottom)}</span></span></span><canvas class="headline-pixels" aria-hidden="true"></canvas>`;
  const pixels = headline.querySelector('.headline-pixels');
  const insert = headline.querySelector('em');

  let items = [], prepared = null;
  // Video moments: muted, looping and inline so browsers let them play on their own; they run
  // while the scene is showing (unless the visitor asked for reduced motion) and pause otherwise.
  const stillVideos = matchMedia('(prefers-reduced-motion: reduce)');
  const makeVideo = (src, poster) => {
    const v = document.createElement('video');
    v.muted = v.defaultMuted = v.loop = v.playsInline = true;
    v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true');
    if (poster) v.poster = poster;
    v.preload = 'auto'; v.src = src;
    return v;
  };
  const playVideo = v => { if (stillVideos.matches || document.hidden) { v.pause(); return; } v.play().catch(() => {}); };
  const videos = () => items.map(i => i.img).filter(v => v && v.tagName === 'VIDEO');
  const playVideos = () => videos().forEach(v => (active ? playVideo(v) : v.pause()));
  let active = false, paused = reduced(), frame = 0, last = 0, run = 0;
  let angle = 0, yaw = 0, targetYaw = 0, tilt = 0, targetTilt = 0, pan = 0, targetPan = 0, velocity = 0;
  let flight = 0, dragging = false, pointer = null, px = 0, py = 0;
  let formed = false, headlineDone = false, hovered = false, revealRun = 0, revealFrame = 0;

  const canContinue = () => active && (formed || (headlineDone && flight >= 3500));
  const sync = () => { if (canContinue()) formed = true; next.disabled = !formed; };

  function prepare(fresh = false) {
    if (fresh) { videos().forEach(v => { v.pause(); v.removeAttribute('src'); v.load(); }); deck.replaceChildren(); prepared = null; items = []; }
    if (prepared) return prepared;
    items = MOMENTS.map((asset, index) => {
      const card = document.createElement('div');
      card.className = 'tornado-card';
      card.dataset.cvImg = asset.key;
      const item = { card, index, scatter: Math.random() - .5, spin: (Math.random() - .5) * 110 };
      const asVideo = () => {
        const v = makeVideo(asset.src, asset.poster);
        v.addEventListener('error', () => (card.style.visibility = 'hidden'), { once: true });
        item.img?.replaceWith(v); if (!item.img) card.append(v);
        item.img = v;
        if (active) playVideo(v);
        return new Promise(r => { v.addEventListener('loadeddata', r, { once: true }); v.addEventListener('error', r, { once: true }); });
      };
      if (asset.video) item.ready = asVideo();
      else {
        const img = new Image(); img.alt = ''; img.decoding = 'async'; img.src = asset.src;
        item.img = img; card.append(img);
        // a file that isn't a picture may be a video with no extension in its address (an editor upload)
        item.ready = img.decode().catch(() => asVideo());
      }
      deck.append(card);
      return item;
    });
    prepared = Promise.allSettled([...items.map(i => i.ready), document.fonts.load('500 25px "Inter Display"')]);
    layout();
    return prepared;
  }

  function layout() {
    const w = scene.clientWidth, h = scene.clientHeight, narrow = w < 600;
    const radius = Math.min(w * .38, 620), step = narrow ? 48 : 65;
    const cardW = narrow ? clamp(w * .29, 106, 150) : clamp(w * .15, 145, 195);
    deck.style.transform = `translate3d(0,${pan}px,0) rotateX(${tilt}deg)`;
    const n = items.length;
    items.forEach(({ card, index, scatter, spin }) => {
      const a = index * (narrow ? 52 : 30) + angle + yaw, r = a * Math.PI / 180, depth = Math.cos(r);
      const time = flight - index * 38;
      const rise = reduced() ? 1 : clamp(time / 1400);
      const join = reduced() ? 1 : smooth((time - 950) / 1900);
      const lift = 1 - Math.pow(1 - rise, 3);
      const x = mix(scatter * w * .85, Math.sin(r) * radius, join);
      const y = mix(h * .85 + index * 12, mix((index - (n - 1) / 2) * 27, (index - (n - 1) / 2) * step, join), lift);
      const z = mix(-220, depth * radius, join);
      card.style.width = `${cardW}px`;
      card.style.height = `${cardW * 1.32}px`;
      card.style.opacity = String(clamp(rise * 3));
      card.style.transform = `translate(-50%,-50%) translate3d(${x}px,${y}px,${z}px) rotateY(${a * join}deg) rotateZ(${spin * (1 - join)}deg)`;
      card.style.filter = `brightness(${.4 + (depth + 1) * .22}) blur(${Math.max(0, -depth) * 1.2 * join}px)`;
    });
  }

  function tick(now) {
    if (!active || document.hidden) return;
    const dt = Math.min(now - last, 50); last = now;
    flight += dt;
    if (!paused && !dragging) { angle += dt * .006; targetYaw += velocity * dt / 16.67; velocity *= Math.pow(.94, dt / 16.67); }
    const k = 1 - Math.exp(-dt / 100);
    yaw = mix(yaw, targetYaw, k); tilt = mix(tilt, targetTilt, k); pan = mix(pan, targetPan, k);
    layout(); sync();
    if (!paused || flight < 3600 || dragging || Math.abs(targetYaw - yaw) > .02 || Math.abs(targetPan - pan) > .1 || Math.abs(targetTilt - tilt) > .02) frame = requestAnimationFrame(tick);
  }
  function wake() { cancelAnimationFrame(frame); if (active && !document.hidden) { last = performance.now(); frame = requestAnimationFrame(tick); } }

  // drag: horizontal spins (with momentum), vertical tilts and pans
  scene.addEventListener('pointerdown', e => {
    if (!active || e.button !== 0 || e.target.closest('button')) return;
    dragging = true; pointer = e.pointerId; velocity = 0; px = e.clientX; py = e.clientY;
    scene.setPointerCapture(pointer); scene.classList.add('explored', 'dragging'); wake();
  });
  scene.addEventListener('pointermove', e => {
    if (!dragging || e.pointerId !== pointer) return;
    const dx = e.clientX - px, dy = e.clientY - py, lim = scene.clientHeight * .3;
    targetYaw += dx * .24; velocity = clamp(dx * .18, -4, 4);
    targetTilt = clamp(targetTilt - dy * .06, -16, 16);
    targetPan = clamp(targetPan + dy * .65, -lim, lim);
    px = e.clientX; py = e.clientY;
  });
  const release = () => { dragging = false; pointer = null; scene.classList.remove('dragging'); };
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => scene.addEventListener(t, release));
  scene.addEventListener('wheel', e => {
    if (!active || e.ctrlKey || Math.abs(e.deltaY) > Math.abs(e.deltaX)) return;
    e.preventDefault(); e.stopPropagation();
    targetYaw += (e.deltaX + e.deltaY) * .1; scene.classList.add('explored'); wake();
  }, { passive: false });
  scene.addEventListener('keydown', e => {
    if (!active || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home'].includes(e.key)) return;
    e.preventDefault();
    const lim = scene.clientHeight * .3;
    if (e.key === 'ArrowLeft') targetYaw -= 24;
    if (e.key === 'ArrowRight') targetYaw += 24;
    if (e.key === 'ArrowUp') targetPan = clamp(targetPan + 70, -lim, lim);
    if (e.key === 'ArrowDown') targetPan = clamp(targetPan - 70, -lim, lim);
    if (e.key === 'Home') { targetYaw = targetTilt = targetPan = 0; velocity = 0; }
    scene.classList.add('explored'); wake();
  });

  // headline: the two lines resolve from a mosaic, then the middle word folds in
  function measureInsert() {
    insert.style.cssText = 'max-width:none;transition:none;position:absolute;visibility:hidden';
    const w = insert.getBoundingClientRect().width;
    insert.style.cssText = '';
    headline.style.setProperty('--insert-width', `${Math.ceil(w) + 2}px`);
  }
  function revealHeadline() {
    const id = ++revealRun;
    cancelAnimationFrame(revealFrame);
    scene.classList.remove('text-ready', 'for-ready');
    if (hovered) { scene.classList.add('text-ready'); return; }
    measureInsert();
    if (reduced()) { scene.classList.add('text-ready', 'for-ready'); headlineDone = true; sync(); return; }
    const box = headline.getBoundingClientRect(), K = 2;
    const W = Math.ceil(box.width * K), H = Math.ceil(box.height * K);
    const buffer = document.createElement('canvas'); buffer.width = W; buffer.height = H;
    const b = buffer.getContext('2d'), ctx = pixels.getContext('2d');
    if (!b || !ctx) { scene.classList.add('text-ready', 'for-ready'); headlineDone = true; sync(); return; }
    b.fillStyle = '#e7e7e7'; b.textBaseline = 'alphabetic';
    headline.querySelectorAll('.moment-words>span:first-child,.moment-line>span').forEach(line => {
      const r = line.getBoundingClientRect(), s = getComputedStyle(line);
      b.font = `${s.fontWeight} ${parseFloat(s.fontSize) * K}px ${s.fontFamily}`;
      b.letterSpacing = `${parseFloat(s.letterSpacing) * K}px`;
      const mark = document.createElement('span'); mark.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
      line.append(mark); const base = mark.getBoundingClientRect().top; mark.remove();
      const text = line.textContent.toUpperCase(), tw = b.measureText(text).width;
      // centred on the box: the line will sit there once the inserted word is folded away
      const lineLeft = line.closest('.moment-line') ? (box.width * K - tw) / 2 : (r.left - box.left) * K + (r.width * K - tw) / 2;
      b.fillText(text, lineLeft, (base - box.top) * K);
    });
    const src = b.getImageData(0, 0, W, H).data;
    pixels.width = W; pixels.height = H;
    const started = performance.now(), current = run;
    const draw = now => {
      if (!active || current !== run || id !== revealRun) return;
      const p = Math.min(1, (now - started) / 1900);
      ctx.clearRect(0, 0, W, H);
      const cell = p < .3 ? 8 : p < .65 ? 4 : 2;
      for (let y = 0; y < H; y += cell) for (let x = 0; x < W; x += cell) {
        const a = src[(y * W + x) * 4 + 3];
        if (a && ((x * 17 + y * 31) % 101) / 101 < p) { ctx.fillStyle = `rgba(231,231,231,${a / 255})`; ctx.fillRect(x, y, cell, cell); }
      }
      if (p < 1) { revealFrame = requestAnimationFrame(draw); return; }
      scene.classList.add('text-ready');
      // hold the finished words for 1.5s, then fold the middle word in
      setTimeout(() => {
        if (!active || current !== run || id !== revealRun || hovered) return;
        scene.classList.add('for-ready');
        setTimeout(() => { if (active && current === run && id === revealRun) { headlineDone = true; sync(); } }, 850);
      }, 1500);
    };
    revealFrame = requestAnimationFrame(draw);
  }
  headline.addEventListener('pointerenter', e => {
    if (!active || !formed || e.pointerType !== 'mouse') return;
    hovered = true; revealRun++; cancelAnimationFrame(revealFrame);
    scene.classList.add('text-ready'); scene.classList.remove('for-ready');
  });
  headline.addEventListener('pointerleave', e => {
    if (!active || e.pointerType !== 'mouse' || !hovered) return;
    hovered = false; revealHeadline();
  });

  async function start() {
    active = true; formed = headlineDone = false; next.disabled = true;
    const current = ++run;
    await Promise.race([prepare(true), new Promise(r => setTimeout(r, 2000))]);
    if (!active || current !== run) return;
    scene.classList.add('moment-active');
    playVideos();
    flight = reduced() ? 3600 : 0;
    last = performance.now(); layout();
    frame = requestAnimationFrame(tick);
    setTimeout(() => { if (active && current === run) revealHeadline(); }, reduced() ? 0 : 1300);
  }
  function reset() {
    active = false; formed = headlineDone = false; next.disabled = true; run++; revealRun++; hovered = false;
    dragging = false; velocity = 0; flight = 0; yaw = targetYaw = tilt = targetTilt = pan = targetPan = 0;
    cancelAnimationFrame(frame); cancelAnimationFrame(revealFrame);
    videos().forEach(v => v.pause());
    items.forEach(({ card }) => card.getAnimations().forEach(a => a.cancel()));
    scene.classList.remove('moment-active', 'moment-leaving', 'text-ready', 'for-ready', 'explored', 'dragging');
    pixels.getContext('2d')?.clearRect(0, 0, pixels.width, pixels.height);
  }
  async function leave() {
    active = false; run++; revealRun++;
    cancelAnimationFrame(frame); cancelAnimationFrame(revealFrame);
    const h = scene.clientHeight;
    await Promise.all(items.map(({ card, index, scatter, spin }) => {
      const from = card.style.transform;
      return card.animate(reduced() ? [{ opacity: 1 }, { opacity: 0 }] : [
        { transform: from, opacity: 1 },
        { transform: `${from} translate3d(${scatter * 180}px,40px,0) rotateZ(${spin * .1}deg)`, opacity: 1, offset: .15 },
        { transform: `${from} translate3d(${scatter * 1800}px,${-h * 3}px,0) rotateZ(${spin * 3}deg)`, opacity: 0 }
      ], { duration: reduced() ? 180 : 1500, delay: reduced() ? 0 : index * 22, easing: 'cubic-bezier(.55,0,.8,.4)', fill: 'forwards' }).finished.catch(() => {});
    }));
    if (!active) videos().forEach(v => v.pause());
  }
  function resume() {
    reset(); prepare(true);
    active = true; formed = headlineDone = true; flight = 3600;
    measureInsert();
    scene.classList.add('moment-active', 'text-ready', 'for-ready');
    layout(); sync(); wake(); playVideos();
  }
  function setPaused(v) { paused = v; wake(); }
  document.addEventListener('visibilitychange', () => { wake(); playVideos(); });
  stillVideos.addEventListener?.('change', playVideos);
  addEventListener('resize', () => { if (active) layout(); });
  return { prepare, start, reset, leave, resume, setPaused, canContinue };
}
