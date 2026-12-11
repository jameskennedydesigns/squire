// Entry: the photo resolves through three dither passes while assets load, the
// wordmark glitches into place with progress, then a single Enter button appears. A pixel
// spotlight follows the mouse, and the photo slowly coarsens and refines.
import { ENTRY, BRAND, OPENING } from './data.js';
import { ditherInto, BAYER, clamp, reducedMotion, glitchText, mediaSize } from './effects.js';

const asterisk = '<svg viewBox="0 0 11 12" aria-hidden="true"><path d="M5.5 0v12M0 3l11 6M0 9l11-6" stroke="currentColor" stroke-width="1.2"/></svg>';
export { asterisk };

function fitWordmark(el) {
  el.style.fontSize = '100px';
  const w = el.querySelector('.ghost').getBoundingClientRect().width || 1;
  el.style.fontSize = `${100 * el.clientWidth / w}px`;
}

// Slowly drifting mosaic over the still photo.
function ambient(image, canvas, stage) {
  const g = canvas.getContext('2d', { willReadFrequently: true });
  let frame, stopped = false, prev = 0, changed = 0, from = 0, to = .45, amount = 0, span = 2600;
  const tick = now => {
    if (stopped) return;
    const [iw, ih] = mediaSize(image);
    if (!document.hidden && !reducedMotion.matches && iw && now - prev > 65) {
      prev = now; if (!changed) changed = now;
      const p = Math.min(1, (now - changed) / span), e = p * p * (3 - 2 * p);
      amount = from + (to - from) * e;
      if (p === 1) { from = amount; to = to > .3 ? .12 + Math.random() * .08 : .36 + Math.random() * .14; changed = now; span = 1800 + Math.random() * 3400; }
      if (amount < .035) canvas.style.opacity = '0';
      else {
        const cell = Math.max(2, Math.round(2 + amount * 10));
        canvas.width = Math.ceil(Math.min(stage.clientWidth, 1440) / cell);
        canvas.height = Math.ceil(canvas.width * stage.clientHeight / stage.clientWidth);
        const k = Math.max(canvas.width / iw, canvas.height / ih);
        g.drawImage(image, (canvas.width - iw * k) / 2, (canvas.height - ih * k) / 2, iw * k, ih * k);
        let px; try { px = g.getImageData(0, 0, canvas.width, canvas.height); } catch (e) { stopped = true; canvas.style.opacity = '0'; return; }
        const d = px.data;
        const levels = Math.max(1, Math.round(18 * (1 - amount) ** 2)), mono = levels <= 2 ? 1 : Math.max(0, (amount - .65) / .35);
        for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
          const i = (y * canvas.width + x) * 4, th = (BAYER[(y % 4) * 4 + x % 4] + .5) / 16 - .5;
          const gray = d[i] * .2126 + d[i + 1] * .7152 + d[i + 2] * .0722;
          for (let c = 0; c < 3; c++) d[i + c] = clamp(Math.round((d[i + c] * (1 - mono) + gray * mono) / 255 * levels + th) / levels * 255, 0, 255);
        }
        g.putImageData(px, 0, 0);
        canvas.style.opacity = String(Math.min(1, amount * 5));
      }
    }
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  canvas.classList.add('ambient-dither');
  return () => { stopped = true; cancelAnimationFrame(frame); canvas.classList.remove('ambient-dither'); };
}

export async function runEntry({ stage, onEnter }) {
  const entry = stage.querySelector('.entry');
  let image = entry.querySelector('.entry-image');
  const canvas = entry.querySelector('.entry-dither'), spot = entry.querySelector('.entry-spotlight');
  const mark = entry.querySelector('.entry-wordmark');
  const intro = entry.querySelector('[data-slot="entry-intro"]'), since = entry.querySelector('[data-slot="entry-since"]');
  intro.textContent = ENTRY.intro; intro.dataset.cv = 'scenes.entry.intro';
  since.innerHTML = `${asterisk}<span data-cv="scenes.entry.since"></span>`; since.lastElementChild.textContent = ENTRY.since;
  const status = entry.querySelector('.entry-status'); status.textContent = ENTRY.status; status.dataset.cv = 'scenes.entry.status';
  const label = entry.querySelector('.enter-label'); label.textContent = ENTRY.button; label.dataset.cv = 'scenes.entry.button';
  // a video plays muted and looped in the photo's place (its still shows until it starts);
  // it follows the visitor's own reduced-motion setting, so it also plays in the Site Editor
  const stillVideo = matchMedia('(prefers-reduced-motion: reduce)');
  const asVideo = src => {
    const v = document.createElement('video');
    v.className = image.className; v.muted = v.defaultMuted = v.loop = v.playsInline = true;
    ['muted', 'loop', 'playsinline'].forEach(a => v.setAttribute(a, '')); v.setAttribute('aria-hidden', 'true');
    v.preload = 'auto'; if (ENTRY.image) v.poster = ENTRY.image; v.src = src; v.style.opacity = image.style.opacity;
    image.replaceWith(v); image = v;
    if (!stillVideo.matches) v.play().catch(() => {});
    return new Promise(r => { v.addEventListener('loadeddata', r, { once: true }); v.addEventListener('error', r, { once: true }); });
  };
  const loaded = el => el.tagName === 'VIDEO' ? el.readyState >= 2 : el.complete && el.naturalWidth > 0;
  let imageReady;
  if (ENTRY.video) imageReady = asVideo(ENTRY.video);
  else {
    if (ENTRY.image && image.getAttribute('src') !== ENTRY.image) image.src = ENTRY.image;
    // an upload that isn't a picture (no file extension in the Site Editor) plays as a video
    imageReady = image.decode().catch(() => (ENTRY.image && /_blob\//.test(ENTRY.image) ? asVideo(ENTRY.image) : null));
  }
  entry.dataset.cvImg = ENTRY.keys.join(',');
  mark.innerHTML = `<span class="ghost">${BRAND}<sup>®</sup></span><span class="fill" aria-hidden="true">${BRAND}<sup>®</sup></span>`;
  const reduced = reducedMotion.matches;
  await document.fonts.load('500 100px "Inter Display"').catch(() => {});
  fitWordmark(mark);
  addEventListener('resize', () => fitWordmark(mark));

  const assets = [imageReady, document.fonts.load('500 16px "Inter Display"'), document.fonts.load('300 16px "Inter Display"'),
    OPENING.shots[0] ? fetch(OPENING.shots[0].src, OPENING.shots[0].video ? { headers: { Range: 'bytes=0-400000' } } : {}).catch(() => {}) : null].filter(Boolean);
  let done = 0, ready = false, last = -1, timeout;
  Promise.race([Promise.allSettled(assets.map(p => Promise.resolve(p).finally(() => done++))), new Promise(r => (timeout = setTimeout(r, 4500)))])
    .then(() => { clearTimeout(timeout); ready = true; });
  const t0 = performance.now();
  // the wordmark glitches in with progress (the buttons' mosaic), then becomes real text
  const glitch = reduced ? null : glitchText(mark, mark.querySelector('.fill'));
  let glitchAt = 0;
  await new Promise(resolve => {
    const frame = now => {
      const visual = Math.min(1, (now - t0) / (reduced ? 100 : 1600));
      const progress = Math.min(visual, ready ? 1 : done / assets.length * .95);
      entry.style.setProperty('--load-progress', `${progress * 100}%`);
      if (glitch && now - glitchAt > 55) { glitch.set(Math.min(.97, progress)); glitchAt = now; }
      const step = Math.min(2, Math.floor(progress * 3));
      if (!reduced && loaded(image) && step !== last) {
        ditherInto(canvas, image, { width: Math.min(stage.clientWidth, 1600) * 1, height: Math.min(stage.clientWidth, 1600) * stage.clientHeight / stage.clientWidth, cell: [4, 3, 2][step], levels: [6, 12, 24][step] });
        last = step; canvas.style.opacity = '1';
      }
      if (ready && visual === 1) { resolve(); return; }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  if (glitch) await glitch.finish();
  mark.classList.add('mark-ready');
  image.style.opacity = '1';
  entry.classList.add('entry-ready');
  canvas.style.opacity = '0';
  const fine = matchMedia('(hover:hover) and (pointer:fine)');
  const paintSpot = () => { if (!entry.inert && !reduced && fine.matches) ditherInto(spot, image, { width: Math.min(stage.clientWidth, 1600), height: Math.min(stage.clientWidth, 1600) * stage.clientHeight / stage.clientWidth, cell: 3, levels: 5, gain: 1.14 }); };
  const ro = new ResizeObserver(paintSpot); ro.observe(stage); paintSpot();
  // over a video the spotlight follows its frames
  const spotTimer = setInterval(() => { if (image.tagName === 'VIDEO' && !image.paused && !document.hidden) paintSpot(); }, 120);
  const syncVideo = () => { if (image.tagName !== 'VIDEO') return; if (!entry.inert && !document.hidden && !stillVideo.matches) image.play().catch(() => {}); else image.pause(); };
  document.addEventListener('visibilitychange', syncVideo); stillVideo.addEventListener?.('change', syncVideo);
  stage.dataset.phase = 'entry';
  entry.querySelector('.entry-status').hidden = true;
  const actions = entry.querySelector('.entry-actions'); actions.hidden = false;
  const stopAmbient = reduced ? () => {} : ambient(image, canvas, stage);
  const button = actions.querySelector('.enter');
  button.focus({ preventScroll: true });
  let entered = false;
  button.addEventListener('click', async () => {
    if (entered) return; entered = true;
    stopAmbient(); ro.disconnect(); clearInterval(spotTimer);
    stage.dataset.phase = 'starting';
    await onEnter();
    entry.classList.add('leaving'); entry.inert = true;
    document.querySelector('.site-header').inert = false;
    document.querySelector('.opening').focus({ preventScroll: true });
    setTimeout(() => { entry.hidden = true; canvas.width = canvas.height = spot.width = spot.height = 1; if (image.tagName === 'VIDEO') image.pause(); }, 750);
  });
}
