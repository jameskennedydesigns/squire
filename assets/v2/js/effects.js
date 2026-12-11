// Shared pixel effects: text and cards resolve from coarse blocks to sharp,
// buttons pulse to yellow through a mosaic, and scenes leave through dither masks.
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = v => { v = clamp(v); return v * v * (3 - 2 * v); };
export const mix = (a, b, k) => a + (b - a) * k;
// In the Site Editor's canvas (edit mode) every scene holds still at its finished state.
export const reducedMotion = window.CV && window.CV.still ? { matches: true, addEventListener() {}, removeEventListener() {} } : matchMedia('(prefers-reduced-motion: reduce)');
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export { BAYER };

// Measure where the browser draws an element's alphabetic baseline.
function baselineOf(target, before = false) {
  const mark = document.createElement('span');
  mark.style.cssText = 'display:inline-block;width:0;height:0;padding:0;margin:0;border:0;vertical-align:baseline';
  before ? target.before(mark) : target.append(mark);
  const y = mark.getBoundingClientRect().top;
  mark.remove();
  return y;
}
const cased = (text, style) => style.textTransform === 'uppercase' ? text.toLocaleUpperCase('en')
  : style.textTransform === 'lowercase' ? text.toLocaleLowerCase('en') : text;
const fontOf = (s, k = 1) => `${s.fontStyle} ${s.fontWeight} ${parseFloat(s.fontSize) * k}px ${s.fontFamily}`;
const spacing = (s, k = 1) => s.letterSpacing === 'normal' ? '0px' : `${parseFloat(s.letterSpacing) * k}px`;

// Split text nodes into word spans so a reveal can follow the real line wrapping.
export function wrapWords(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  nodes.forEach(node => {
    if (node.parentElement.closest('[data-pixel-word]')) return;
    const fragment = document.createDocumentFragment();
    node.textContent.split(/(\s+)/).forEach(part => {
      if (!part) return;
      if (/^\s+$/.test(part)) { fragment.append(document.createTextNode(part)); return; }
      const word = document.createElement('span');
      word.dataset.pixelWord = '';
      word.textContent = part;
      fragment.append(word);
    });
    node.replaceWith(fragment);
  });
}

// Text appears as a mosaic (8px → 4px → 2px cells) that fills in by a fixed noise order, line by line.
export function pixelReveal(element, { duration = 1600, stagger = 0, exclude = null } = {}) {
  element.querySelectorAll(':scope > .pixel-overlay').forEach(c => c.remove());
  const words = [...element.querySelectorAll('[data-pixel-word]')].filter(w => !exclude || !w.closest(exclude));
  if (reducedMotion.matches || !words.length) { words.forEach(w => (w.style.opacity = '')); return () => {}; }
  const box = element.getBoundingClientRect(), k = 2;
  const source = document.createElement('canvas'), canvas = document.createElement('canvas');
  source.width = canvas.width = Math.ceil(box.width * k);
  source.height = canvas.height = Math.ceil(box.height * k);
  const paint = source.getContext('2d'), out = canvas.getContext('2d');
  if (!paint || !out || !source.width || !source.height) return () => {};
  canvas.className = 'pixel-overlay';
  canvas.setAttribute('aria-hidden', 'true');
  const lines = [];
  words.forEach(word => {
    const r = word.getBoundingClientRect(), s = getComputedStyle(word);
    let line = lines.find(l => Math.abs(l.y - (r.top - box.top)) < 4);
    if (!line) { line = { y: r.top - box.top, h: r.height, words: [] }; lines.push(line); }
    line.words.push(word);
    paint.font = fontOf(s, k);
    paint.letterSpacing = spacing(s, k);
    paint.fillStyle = s.color;
    paint.textBaseline = 'alphabetic';
    paint.fillText(cased(word.textContent, s), (r.left - box.left) * k, (baselineOf(word) - box.top) * k);
    word.style.opacity = '0';
  });
  lines.sort((a, b) => a.y - b.y);
  element.append(canvas);
  const data = paint.getImageData(0, 0, source.width, source.height).data;
  const started = performance.now();
  let frame, stopped = false;
  function draw(now) {
    if (stopped) return;
    out.clearRect(0, 0, canvas.width, canvas.height);
    let done = true;
    lines.forEach((line, i) => {
      const p = clamp((now - started - i * stagger) / duration);
      if (p === 1) { line.words.forEach(w => (w.style.opacity = '')); return; }
      done = false;
      const cell = p < .3 ? 8 : p < .65 ? 4 : 2;
      const y0 = Math.max(0, Math.floor(line.y * k)), y1 = Math.min(canvas.height, (line.y + line.h) * k);
      for (let y = y0; y < y1; y += cell) for (let x = 0; x < canvas.width; x += cell) {
        const o = (y * canvas.width + x) * 4;
        if (data[o + 3] && ((x * 17 + y * 31) % 101) / 101 < p) {
          out.fillStyle = `rgba(${data[o]},${data[o + 1]},${data[o + 2]},${data[o + 3] / 255})`;
          out.fillRect(x, y, cell, cell);
        }
      }
    });
    if (done) canvas.remove(); else frame = requestAnimationFrame(draw);
  }
  frame = requestAnimationFrame(draw);
  return () => { stopped = true; cancelAnimationFrame(frame); canvas.remove(); words.forEach(w => (w.style.opacity = '')); };
}

// A card (image + text) snapshotted once, then shown as a mosaic whose cells shrink as progress → 1.
export function pixelCard(element) {
  const canvas = document.createElement('canvas'), source = document.createElement('canvas'), small = document.createElement('canvas');
  canvas.className = 'card-pixels';
  canvas.setAttribute('aria-hidden', 'true');
  element.append(canvas);
  const ctx = canvas.getContext('2d'), paint = source.getContext('2d'), sample = small.getContext('2d');
  let ready = false, last = -1;
  async function prepare() {
    if (element.textContent.trim()) await document.fonts.ready;
    const media = await Promise.all([...element.querySelectorAll('img,video')].map(async el => {
      try {
        if (el.tagName === 'IMG') { if (el.dataset.src && !el.src) el.src = el.dataset.src; await el.decode(); return { el, image: el }; }
        const image = new Image(); image.src = el.poster; await image.decode(); return { el, image };
      } catch { return null; }
    }));
    const w = element.offsetWidth, h = element.offsetHeight;
    if (!w || !h) return;
    source.width = canvas.width = w; source.height = canvas.height = h;
    paint.fillStyle = getComputedStyle(element).backgroundColor;
    paint.fillRect(0, 0, w, h);
    const rect = element.getBoundingClientRect(), sx = w / rect.width, sy = h / rect.height;
    media.filter(Boolean).forEach(({ el, image }) => {
      const r = el.getBoundingClientRect(), x = (r.left - rect.left) * sx, y = (r.top - rect.top) * sy, rw = r.width * sx, rh = r.height * sy;
      const iw = image.naturalWidth, ih = image.naturalHeight;
      if (!iw || !ih) return;
      const s = getComputedStyle(el), contain = s.objectFit === 'contain';
      const scale = contain ? Math.min(rw / iw, rh / ih) : Math.max(rw / iw, rh / ih);
      const [px = '50%', py = '50%'] = s.objectPosition.split(' ');
      const at = (v, room) => v.endsWith('%') ? room * parseFloat(v) / 100 : parseFloat(v) || 0;
      paint.save(); paint.beginPath(); paint.rect(x, y, rw, rh); paint.clip();
      paint.drawImage(image, x + at(px, rw - iw * scale), y + at(py, rh - ih * scale), iw * scale, ih * scale);
      paint.restore();
    });
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT), nodes = [];
    while (walker.nextNode()) if (walker.currentNode.textContent.trim()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      const s = getComputedStyle(node.parentElement);
      if (s.visibility === 'hidden' || s.display === 'none') continue;
      paint.font = fontOf(s); paint.letterSpacing = spacing(s); paint.fillStyle = s.color; paint.textBaseline = 'alphabetic';
      for (const m of [...node.textContent.matchAll(/\S+/g)]) {
        const range = document.createRange();
        range.setStart(node, m.index); range.setEnd(node, m.index + m[0].length);
        const rects = range.getClientRects(); if (!rects.length) continue;
        const r = rects[0];
        // Inter Display metrics: ascent .96875em, descent .2421875em; the range box is the font's content area
        const fs = parseFloat(s.fontSize);
        const base = r.top + (r.height - fs * 1.2109) / 2 + fs * .96875;
        paint.fillText(cased(m[0], s), (r.left - rect.left) * sx, (base - rect.top) * sy);
      }
    }
    ready = true; last = -1;
  }
  function set(progress) {
    const p = progress >= .995 ? 1 : Math.max(0, progress);
    canvas.style.opacity = String(Math.min(1, (1 - p) / .12));
    element.classList.toggle('card-resolving', ready && p < .88);
    if (p === 1 || !ready) return;
    const cell = Math.max(1, Math.round(28 * (1 - p) ** 2));
    if (cell === last) return;
    last = cell;
    small.width = Math.max(1, Math.ceil(source.width / cell));
    small.height = Math.max(1, Math.ceil(source.height / cell));
    sample.drawImage(source, 0, 0, small.width, small.height);
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(small, 0, 0, canvas.width, canvas.height);
  }
  return { prepare, set, remove() { canvas.remove(); element.classList.remove('card-resolving'); } };
}

// Ordered-dither masks (4×4 Bayer, 8px cells): level 0 shows everything, 16 nothing.
let masks;
export function ditherMasks() {
  if (masks) return masks;
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d');
  masks = Array.from({ length: 17 }, (_, level) => {
    g.clearRect(0, 0, 32, 32); g.fillStyle = '#fff';
    BAYER.forEach((v, i) => { if (v >= level) g.fillRect(i % 4 * 8, Math.floor(i / 4) * 8, 8, 8); });
    return `url("${c.toDataURL()}")`;
  });
  return masks;
}
function setMask(el, level) { el.style.maskImage = el.style.webkitMaskImage = ditherMasks()[level]; el.style.maskSize = el.style.webkitMaskSize = '32px 32px'; }
function clearMask(el) { el.style.maskImage = el.style.webkitMaskImage = el.style.maskSize = el.style.webkitMaskSize = ''; }

// Rise off the top of the screen while dissolving through the dither masks.
export function flyAway(element) {
  const reduced = reducedMotion.matches, duration = reduced ? 180 : 1450, started = performance.now();
  const anim = element.animate(reduced ? [{ opacity: 1 }, { opacity: 0 }] : [{ translate: '0 0', opacity: 1 }, { translate: '0 -115vh', opacity: 0 }],
    { duration, easing: 'cubic-bezier(.55,0,.8,.4)', fill: 'forwards' });
  let frame;
  const draw = now => {
    const p = Math.min(1, (now - started) / duration);
    if (!reduced) setMask(element, Math.min(16, Math.floor(Math.max(0, (p - .15) / .85) * 17)));
    if (p < 1) frame = requestAnimationFrame(draw);
  };
  frame = requestAnimationFrame(draw);
  return { done: anim.finished.catch(() => {}), cancel() { cancelAnimationFrame(frame); anim.cancel(); clearMask(element); } };
}
export function scatterAway(elements, delayFrom = 0) {
  const reduced = reducedMotion.matches;
  const fx = elements.map(element => {
    const duration = reduced ? 160 : 1100 + Math.random() * 450, delay = reduced ? 0 : delayFrom + Math.random() * 160;
    const anim = element.animate(reduced ? [{ opacity: 1 }, { opacity: 0 }] : [
      { translate: '0 0', rotate: '0deg', opacity: 1 },
      { translate: `${(Math.random() - .5) * 60}vw -125vh`, rotate: `${(Math.random() - .5) * 45}deg`, opacity: 0 }
    ], { duration, delay, easing: 'cubic-bezier(.45,0,.8,.3)', fill: 'forwards' });
    const started = performance.now() + delay;
    let frame;
    const draw = now => { const p = clamp((now - started) / duration); if (!reduced) setMask(element, Math.min(16, Math.floor(p * p * 17))); if (p < 1) frame = requestAnimationFrame(draw); };
    frame = requestAnimationFrame(draw);
    return { done: anim.finished.catch(() => {}), cancel() { cancelAnimationFrame(frame); anim.cancel(); clearMask(element); } };
  });
  return { done: Promise.all(fx.map(f => f.done)), cancel() { fx.forEach(f => f.cancel()); } };
}

// Draw every visible text node inside root onto a 2D context, where `origin` is the rect the
// context's 0,0 stands for and k its scale.
function paintText(root, paint, origin, k, color) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes = [];
  while (walker.nextNode()) if (walker.currentNode.textContent.trim()) nodes.push(walker.currentNode);
  for (const node of nodes) {
    const s = getComputedStyle(node.parentElement);
    if (s.visibility === 'hidden' || node.parentElement.closest('.sr-only')) continue;
    const range = document.createRange(); range.selectNodeContents(node);
    const b = range.getBoundingClientRect();
    const wrap = document.createElement('span'); wrap.style.cssText = 'padding:0;margin:0;border:0';
    node.before(wrap); wrap.append(node);
    const base = baselineOf(wrap); wrap.replaceWith(node);
    paint.font = fontOf(s, k); paint.letterSpacing = spacing(s, k); paint.fillStyle = color; paint.textBaseline = 'alphabetic';
    paint.fillText(cased(node.textContent.trim(), s), (b.left - origin.left) * k, (base - origin.top) * k);
  }
}

// Text that glitches into place: the buttons' mosaic, coarse and flickering with a few torn
// bands while p is low, resolving to crisp type at p = 1. `text` is the element to draw (it
// stays hidden meanwhile); the canvas goes into `host`, which it covers.
export function glitchText(host, text, { color = '#fff' } = {}) {
  const canvas = document.createElement('canvas'), source = document.createElement('canvas'), small = document.createElement('canvas');
  canvas.className = 'glitch-text'; canvas.setAttribute('aria-hidden', 'true');
  host.append(canvas);
  const ctx = canvas.getContext('2d'), sample = small.getContext('2d');
  let ready = false, last = -1;
  const K = Math.min(2, window.devicePixelRatio || 1);
  function prepare() {
    const r = host.getBoundingClientRect(); if (!r.width) return false;
    source.width = canvas.width = Math.ceil(r.width * K); source.height = canvas.height = Math.ceil(r.height * K);
    paintText(text, source.getContext('2d'), r, K, color);
    return (ready = true);
  }
  addEventListener('resize', () => { ready = false; if (last >= 0) set(last); });
  function set(p) {
    last = p;
    if (!ready && !prepare()) return;
    const W = canvas.width, H = canvas.height, calm = 1 - p;
    // cells shrink as p grows; now and then they flicker coarser, like a signal dropping
    let cell = p >= 1 ? 1 : Math.max(2, Math.round((4 + 34 * calm ** 1.4) * K));
    if (p < 1 && Math.random() < .22 * calm) cell = Math.round(cell * (1.6 + Math.random()));
    small.width = Math.max(1, Math.ceil(W / cell)); small.height = Math.max(1, Math.ceil(H / cell));
    sample.imageSmoothingEnabled = true;
    sample.clearRect(0, 0, small.width, small.height);
    sample.drawImage(source, 0, 0, small.width, small.height);
    ctx.imageSmoothingEnabled = false; ctx.clearRect(0, 0, W, H);
    ctx.globalAlpha = Math.min(1, .35 + p * .9);
    ctx.drawImage(small, 0, 0, W, H);
    // torn bands: a few rows slip sideways, fewer and smaller as the type settles
    const bands = p >= 1 ? 0 : Math.round(1 + 4 * calm * Math.random());
    for (let i = 0; i < bands; i++) {
      const rows = Math.max(1, Math.round(1 + Math.random() * 3)), y = Math.floor(Math.random() * small.height);
      const dx = (Math.random() - .5) * 2 * (18 + 90 * calm) * K, by = y * cell, bh = rows * cell;
      ctx.clearRect(0, by, W, bh);
      ctx.drawImage(small, 0, y, small.width, rows, dx, by, W, bh);
    }
    ctx.globalAlpha = 1;
  }
  // a last quick pass like the buttons' (coarse, then crisp), then hand over to the real text
  function finish(duration = 420) {
    return new Promise(resolve => {
      if (reducedMotion.matches) { canvas.remove(); resolve(); return; }
      const t0 = performance.now();
      const tick = now => {
        const q = Math.min(1, (now - t0) / duration), cell = Math.max(1, Math.round(Math.sin(q * Math.PI) * 10 * K));
        if (!ready) prepare();
        small.width = Math.ceil(canvas.width / cell); small.height = Math.ceil(canvas.height / cell);
        sample.drawImage(source, 0, 0, small.width, small.height);
        ctx.imageSmoothingEnabled = false; ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(small, 0, 0, canvas.width, canvas.height);
        if (q < 1) requestAnimationFrame(tick); else { canvas.remove(); resolve(); }
      };
      requestAnimationFrame(tick);
    });
  }
  return { set, finish, canvas };
}

// Buttons: on hover a mosaic of the button redrawn in yellow resolves over 650ms, then it stays yellow.
export function setupButtonPixels(root = document) {
  root.querySelectorAll('button:not([data-no-pixels]),a.case-back,a.case-return').forEach(button => {
    if (button.dataset.pixelReady) return;
    button.dataset.pixelReady = '1';
    if (getComputedStyle(button).position === 'static') button.style.position = 'relative';
    const canvas = document.createElement('canvas'), source = document.createElement('canvas'), small = document.createElement('canvas');
    canvas.className = 'button-pixels'; canvas.setAttribute('aria-hidden', 'true');
    button.append(canvas);
    const ctx = canvas.getContext('2d'), paint = source.getContext('2d'), sample = small.getContext('2d');
    let frame, hover = false, focus = false;
    async function update() {
      cancelAnimationFrame(frame);
      if (button.disabled) return;
      if (!(hover || focus)) { button.classList.remove('button-yellow', 'button-pixelating'); return; }
      const r = button.getBoundingClientRect();
      if (!r.width) return;
      source.width = canvas.width = Math.ceil(r.width * 2); source.height = canvas.height = Math.ceil(r.height * 2);
      const mark = button.classList.contains('mark-button');
      paint.fillStyle = mark ? '#fff' : '#ffff40';
      paint.fillRect(0, 0, source.width, source.height);
      paintText(button, paint, r, 2, '#111');
      for (const svg of button.querySelectorAll('svg')) {
        const b = svg.getBoundingClientRect(); if (!b.width) continue;
        const clone = svg.cloneNode(true); clone.setAttribute('width', b.width); clone.setAttribute('height', b.height);
        clone.style.color = '#111';
        const xml = new XMLSerializer().serializeToString(clone).replace(/currentColor/g, '#111');
        const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
        try { await img.decode(); paint.drawImage(img, (b.left - r.left) * 2, (b.top - r.top) * 2, b.width * 2, b.height * 2); } catch {}
      }
      if (!(hover || focus)) return;
      button.classList.add('button-pixelating');
      const started = performance.now();
      const tick = now => {
        const p = reducedMotion.matches ? 1 : Math.min(1, (now - started) / 650), cell = Math.max(1, Math.round(Math.sin(p * Math.PI) * 12));
        small.width = Math.ceil(source.width / cell); small.height = Math.ceil(source.height / cell);
        sample.drawImage(source, 0, 0, small.width, small.height);
        ctx.imageSmoothingEnabled = false; ctx.globalAlpha = 1; ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.globalAlpha = Math.min(1, p * 4); ctx.drawImage(small, 0, 0, canvas.width, canvas.height);
        if (p < 1) frame = requestAnimationFrame(tick);
        else { button.classList.add('button-yellow'); button.classList.remove('button-pixelating'); }
      };
      frame = requestAnimationFrame(tick);
    }
    button.addEventListener('pointerenter', () => { hover = true; update(); });
    button.addEventListener('pointerleave', () => { hover = false; update(); });
    button.addEventListener('focus', () => { focus = button.matches(':focus-visible'); update(); });
    button.addEventListener('blur', () => { focus = false; update(); });
  });
}

// The ↓ continue arrow rasterizes from 5 to 36 cells when its scene is ready.
export function setupArrowReveals() {
  document.querySelectorAll('.section-continue').forEach(button => {
    const canvas = document.createElement('canvas');
    canvas.className = 'arrow-materialize'; canvas.width = canvas.height = 72; canvas.setAttribute('aria-hidden', 'true');
    button.append(canvas);
    const source = document.createElement('canvas'); source.width = source.height = 72;
    const ink = source.getContext('2d');
    ink.strokeStyle = '#ddd'; ink.lineWidth = 3; ink.lineCap = 'round';
    ink.beginPath(); ink.moveTo(36, 21); ink.lineTo(36, 50); ink.moveTo(24, 39); ink.lineTo(36, 51); ink.lineTo(48, 39); ink.stroke();
    const small = document.createElement('canvas'), ctx = canvas.getContext('2d');
    let ready = false, frame;
    function sync() {
      const next = !button.disabled && (!button.classList.contains('story-continue') || button.classList.contains('available'));
      if (next === ready) return;
      ready = next; cancelAnimationFrame(frame); ctx.clearRect(0, 0, 72, 72); button.classList.remove('arrow-materializing');
      if (!ready || reducedMotion.matches) return;
      button.classList.add('arrow-materializing');
      const started = performance.now();
      const tick = now => {
        const p = Math.min(1, (now - started) / 850), cells = Math.round(5 + 31 * p * p);
        small.width = small.height = cells;
        small.getContext('2d').drawImage(source, 0, 0, cells, cells);
        ctx.clearRect(0, 0, 72, 72); ctx.imageSmoothingEnabled = false; ctx.drawImage(small, 0, 0, 72, 72);
        if (p < 1) frame = requestAnimationFrame(tick); else { ctx.clearRect(0, 0, 72, 72); button.classList.remove('arrow-materializing'); }
      };
      frame = requestAnimationFrame(tick);
    }
    new MutationObserver(sync).observe(button, { attributes: true, attributeFilter: ['disabled', 'class'] });
    sync();
  });
}

// A soft vignette follows the mouse across the stage.
export function setupSpotlight(stage) {
  const fine = matchMedia('(hover:hover) and (pointer:fine)');
  const lights = [...stage.querySelectorAll('.spotlight,.entry-spotlight')];
  let x = 0, y = 0, queued = false;
  stage.addEventListener('pointermove', e => {
    if (!fine.matches || reducedMotion.matches || e.pointerType !== 'mouse') return;
    const r = stage.getBoundingClientRect();
    x = e.clientX - r.left; y = e.clientY - r.top;
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      lights.forEach(l => { l.style.setProperty('--light-x', `${x}px`); l.style.setProperty('--light-y', `${y}px`); });
      stage.dataset.light = 'true';
      queued = false;
    });
  }, { passive: true });
  stage.addEventListener('pointerleave', () => { stage.dataset.light = 'false'; });
}

// Render loop that sleeps when nothing moves; input only wakes it.
export function frameLoop(render) {
  let pending = null, last = 0;
  const step = time => {
    pending = null;
    const dt = Math.min(40, Math.max(0, time - last)); last = time;
    if (render(time, dt)) pending = requestAnimationFrame(step);
  };
  return {
    wake() { if (pending !== null) return; last = performance.now(); pending = requestAnimationFrame(step); },
    stop() { if (pending !== null) cancelAnimationFrame(pending); pending = null; }
  };
}

// Film grain tile for the dark scenes.
export function grainURL() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'); if (!g) return 'none';
  const img = g.createImageData(128, 128);
  for (let i = 0; i < img.data.length; i += 4) { const v = Math.random() * 256 | 0; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
  g.putImageData(img, 0, 0);
  return `url("${c.toDataURL()}")`;
}

// Ordered dither of an image into a canvas: `cell` px blocks, `levels` tones per channel.
// the drawn size of a picture or the current frame of a video (0 until it has one)
export const mediaSize = el => [el.naturalWidth || el.videoWidth || 0, el.naturalHeight || el.videoHeight || 0];
export function ditherInto(canvas, image, { width, height, cell = 3, levels = 12, gain = 1, focal = .5 }) {
  const g = canvas.getContext('2d', { willReadFrequently: true });
  const [iw, ih] = mediaSize(image);
  if (!g || !iw) return;
  canvas.width = Math.max(1, Math.ceil(width / cell));
  canvas.height = Math.max(1, Math.ceil(height / cell));
  const k = Math.max(canvas.width / iw, canvas.height / ih);
  const w = iw * k, h = ih * k;
  g.drawImage(image, (canvas.width - w) * focal, (canvas.height - h) / 2, w, h);
  let frame;
  try { frame = g.getImageData(0, 0, canvas.width, canvas.height); } catch (e) { return; }   // an image from another site can't be read
  const d = frame.data;
  for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
    const i = (y * canvas.width + x) * 4, th = (BAYER[(y % 4) * 4 + x % 4] + .5) / 16 - .5;
    for (let c = 0; c < 3; c++) d[i + c] = clamp(Math.round(d[i + c] * gain / 255 * levels + th) / levels * 255, 0, 255);
  }
  g.putImageData(frame, 0, 0);
}
