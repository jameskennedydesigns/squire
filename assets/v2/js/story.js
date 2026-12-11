// Approach → clients → client stories, driven by native vertical scroll on a
// tall runway with one pinned composition (progress is measured in screens).
import { STORY, TESTIMONIALS, still } from './data.js';
import { clamp, smooth as ease, pixelReveal, wrapWords, pixelCard, flyAway, scatterAway, reducedMotion } from './effects.js';
import { mediaTag, watchMotion } from './motion.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Client names become small wordmark images so they can swap through the pixel mosaic.
function wordmark(name, i) {
  const styles = [
    { weight: 500, size: 26, spacing: -1.2, upper: true },
    { weight: 300, size: 28, spacing: -1.1, upper: false },
    { weight: 500, size: 24, spacing: 1.5, upper: true },
    { weight: 500, size: 29, spacing: -1.6, upper: false }
  ];
  const s = styles[i % styles.length], text = s.upper ? name.toUpperCase() : name;
  const c = document.createElement('canvas'), g = c.getContext('2d'), k = 2;
  g.font = `${s.weight} ${s.size * k}px "Inter Display"`; g.letterSpacing = `${s.spacing * k}px`;
  const w = Math.ceil(g.measureText(text).width) + 8 * k, h = Math.ceil(s.size * 1.3 * k);
  c.width = w; c.height = h;
  g.font = `${s.weight} ${s.size * k}px "Inter Display"`; g.letterSpacing = `${s.spacing * k}px`;
  g.fillStyle = '#d6d6d6'; g.textBaseline = 'middle'; g.fillText(text, 4 * k, h / 2 + k);
  const img = new Image(); img.alt = name; img.src = c.toDataURL();
  img.style.height = `${Math.min(30, s.size * 1.3) * .8}px`;
  return img;
}

// Vertical swap through a mosaic: the old mark rises out while the new one rises in.
function pixelSwap(slot, previous, next, stop, done) {
  const canvas = document.createElement('canvas'), buffer = document.createElement('canvas'), small = document.createElement('canvas');
  const w = slot.clientWidth, h = slot.clientHeight, k = 2;
  canvas.width = buffer.width = Math.ceil(w * k); canvas.height = buffer.height = Math.ceil(h * k);
  canvas.className = 'logo-pixels'; canvas.setAttribute('aria-hidden', 'true');
  const out = canvas.getContext('2d'), paint = buffer.getContext('2d'), sample = small.getContext('2d');
  let frame, finished = false;
  const finish = () => { if (finished) return; finished = true; cancelAnimationFrame(frame); previous.remove(); next.style.opacity = ''; canvas.remove(); done(); };
  if (!out || !w) { requestAnimationFrame(finish); return finish; }
  const sr = slot.getBoundingClientRect();
  const boxOf = el => { const r = el.getBoundingClientRect(); return { x: (r.left - sr.left) * k, y: (r.top - sr.top) * k, w: r.width * k, h: r.height * k }; };
  const a = boxOf(previous), b = boxOf(next);
  previous.style.opacity = next.style.opacity = '0';
  slot.append(canvas);
  const started = performance.now();
  const tick = now => {
    if (finished) return;
    const p = clamp((now - started) / 1000);
    if (p === 1 || stop()) { finish(); return; }
    const m = ease(p), cell = Math.max(1, Math.round(Math.sin(p * Math.PI) * 8));
    paint.clearRect(0, 0, buffer.width, buffer.height);
    paint.drawImage(previous, a.x, a.y - m * h * k, a.w, a.h);
    paint.drawImage(next, b.x, b.y + (1 - m) * h * k, b.w, b.h);
    small.width = Math.max(1, Math.ceil(buffer.width / cell)); small.height = Math.max(1, Math.ceil(buffer.height / cell));
    sample.drawImage(buffer, 0, 0, small.width, small.height);
    out.clearRect(0, 0, canvas.width, canvas.height); out.imageSmoothingEnabled = false;
    out.drawImage(small, 0, 0, canvas.width, canvas.height);
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return finish;
}

export function createStory(onSection = () => {}) {
  const root = document.querySelector('.story'), viewport = root.querySelector('.story-viewport');
  const copy = root.querySelector('.story-copy'), title = root.querySelector('.story-title'), wall = root.querySelector('.logo-wall');
  const slider = root.querySelector('.testimonials'), track = root.querySelector('.testimonial-track');
  const next = root.querySelector('.story-continue');
  const reduced = () => reducedMotion.matches;

  // ---- markup from content
  copy.innerHTML = STORY.paragraphs.map(p => {
    let text = esc(p.text);
    if (p.em) { const em = esc(p.em), at = text.indexOf(em); if (at >= 0) text = `${text.slice(0, at)}<em>${em}</em>${text.slice(at + em.length)}`; }
    return `<p data-cv="${p.key}${p.em ? ',scenes.approach.em' : ''}">${text}</p>`;
  }).join('');
  const tt = STORY.title;
  title.setAttribute('aria-label', `${tt.top} ${tt.middle} ${tt.insert} ${tt.after} ${tt.bottom}`);
  title.dataset.cv = 'scenes.approach.title1,scenes.approach.title2,scenes.approach.insert,scenes.approach.title2b,scenes.approach.title3';
  title.innerHTML = `<span aria-hidden="true">${esc(tt.top)}</span><span class="story-middle" aria-hidden="true"><span>${esc(tt.middle)}</span><em class="story-insert">${esc(tt.insert)}</em><span class="story-after">${esc(tt.after)}</span></span><span aria-hidden="true">${esc(tt.bottom)}</span>`;
  wall.dataset.cv = 'scenes.approach.clients';
  track.innerHTML = TESTIMONIALS.map(t => {
    if (t.kind === 'quote') {
      const q = `scenes.stories.q${t.n}`;
      return `<article class="testimonial text-testimonial"><div class="testimonial-copy"><h3 data-cv="${q}.head">${esc(t.head)}</h3><blockquote data-cv="${q}.body">${esc(t.body)}</blockquote></div><div class="person"><span class="person-face" data-cv-img="${q}.face">${t.face ? `<img src="${esc(t.face)}" alt="" width="45" height="45">` : ''}</span><p data-cv="${t.nameKey},${t.roleKey}">${esc(t.name)}<span>${esc(t.role)}</span></p></div><p class="testimonial-tags" data-cv="${q}.tags">${t.tags.map(esc).join('<br>')}</p></article>`;
    }
    const p = t.project;
    return `<article class="testimonial media-testimonial" data-cv-p="${p.slug}">${mediaTag(p.cover, { lazy: false, attrs: 'data-cv-img="@pimg:cover"' })}<p class="media-stat" data-cv="@case:stat${t.stat.n}Value,@case:stat${t.stat.n}Label"><strong>${esc(t.stat.value)}</strong><span>${esc(t.stat.label)}</span></p><a class="person" href="/projects/${p.slug}/" data-project-link="${p.slug}">${still(p.disc, 's') ? `<img src="${still(p.disc, 's')}" alt="" width="45" height="45">` : ''}<p>${esc(p.title)}<span data-cv="scenes.stories.cta">${esc(t.cta)}</span></p></a></article>`;
  }).join('');
  const cards = [...track.children], cardPixels = cards.slice(0, 4).map(pixelCard);
  watchMotion(track);
  const media = [...track.querySelectorAll('.media-testimonial>img,.media-testimonial>video')];
  [copy, title, ...root.querySelectorAll('.testimonial-copy')].forEach(wrapWords);

  // insert word width, for the fold-in
  const insert = title.querySelector('.story-insert');
  const measureInsert = () => { insert.style.cssText = 'max-width:none;transition:none;position:absolute;visibility:hidden'; const w = insert.getBoundingClientRect().width; insert.style.cssText = ''; title.style.setProperty('--insert-width', `${Math.ceil(w) + 2}px`); };

  const words = [...copy.querySelectorAll('[data-pixel-word]')];
  let active = false, paused = reduced(), unreveals = [], headlineShown = false, preparedCards = false, copyScale = 1, resizeTimer;
  let progress = 0, lastSlot = null, cycleTimer, scrollFrame, departure;
  const swaps = new Set();

  // ---- client wall
  const names = STORY.clients;
  const shown = Math.min(names.length - 2, 7);
  const slots = names.slice(0, Math.max(1, shown)).map((name, i) => {
    const slot = document.createElement('div');
    slot.className = 'logo-slot'; slot.dataset.logo = name;
    wall.append(slot);
    return slot;
  });
  const fillWall = () => slots.forEach((slot, i) => { if (!slot.firstElementChild) slot.append(wordmark(slot.dataset.logo, i)); });

  let titleTimers = [], cancelTitle = () => {}, titleHovered = false;
  const clearTitle = () => { titleTimers.forEach(clearTimeout); titleTimers = []; cancelTitle(); };
  function revealTitle() {
    clearTitle(); title.classList.remove('space-ready', 'dont-ready'); measureInsert();
    if (reduced() || paused) { title.classList.add('space-ready', 'dont-ready'); return; }
    cancelTitle = pixelReveal(title, { duration: 1900, exclude: '.story-insert' });
    titleTimers.push(setTimeout(() => { if (active && !titleHovered) title.classList.add('space-ready'); }, 3400));
    titleTimers.push(setTimeout(() => { if (active && !titleHovered) title.classList.add('dont-ready'); }, 3650));
  }
  title.addEventListener('pointerenter', e => { if (!active || !headlineShown || e.pointerType !== 'mouse') return; titleHovered = true; clearTitle(); title.classList.remove('space-ready', 'dont-ready'); });
  title.addEventListener('pointerleave', e => { if (!titleHovered || e.pointerType !== 'mouse') return; titleHovered = false; revealTitle(); });

  function fit() {
    copy.style.transform = ''; copy.style.fontSize = '';
    const room = viewport.clientHeight - 155;
    if (copy.scrollHeight > room) copy.style.fontSize = `${Math.max(15, parseFloat(getComputedStyle(copy).fontSize) * room / copy.scrollHeight)}px`;
    copyScale = innerWidth < 700 ? .45 : Math.min(.59, 400 / copy.offsetWidth);
    render();
  }
  function render() {
    if (!active) return;
    progress = root.scrollTop / viewport.clientHeight;
    const narrow = innerWidth < 700;
    // words light up as you read
    const lit = clamp(progress / 1.2);
    words.forEach((w, i) => (w.style.color = i < Math.max(6, lit * words.length) ? '#eee' : '#9d9d9d'));
    const shrink = ease((progress - 1.25) / .6), toCards = ease((progress - 2.3) / .4);
    copy.style.transform = `translateY(${narrow ? -toCards * 190 : 0}px) scale(${1 - (1 - copyScale) * shrink})`;
    copy.style.opacity = String((1 - .22 * shrink) * (narrow ? 1 - shrink : 1));
    title.style.setProperty('--title-shift', `${-toCards * viewport.clientHeight * (narrow ? .36 : .118)}px`);
    title.style.opacity = String(clamp((progress - 1.75) / .2));
    title.style.visibility = progress > 1.7 ? 'visible' : 'hidden';
    const logosIn = ease((progress - 2.0) / .3);
    wall.style.transform = `translateY(${(1 - logosIn) * 110 - toCards * viewport.clientHeight * (narrow ? .43 : .30)}px)`;
    wall.style.opacity = String(logosIn);
    cards.forEach((card, i) => {
      const p = i < 4 ? clamp((progress - 2.8 - i * .045) / .40) : 1;
      card.style.transform = `translateX(${(1 - ease(p)) * innerWidth * 1.05}px)`;
      card.style.opacity = String(Math.min(1, p * 5));
      cardPixels[i]?.set(reduced() ? 1 : p ** 1.8);
    });
    slider.style.opacity = String(clamp((progress - 2.78) / .12));
    next.classList.toggle('available', progress >= 2.8);
    slider.inert = progress < 2.8; wall.inert = logosIn < .2;
    if (progress > 1.75 && !headlineShown) { headlineShown = true; revealTitle(); }
    if (progress > 2.0 && !preparedCards) { preparedCards = true; Promise.all(cardPixels.map(p => p.prepare())).then(render); }
    onSection(progress < 1.75 ? 'approach' : progress < 2.8 ? 'clients' : 'testimonials');
  }
  root.addEventListener('scroll', () => { cancelAnimationFrame(scrollFrame); scrollFrame = requestAnimationFrame(render); }, { passive: true });

  // ---- wordmarks swap every 1–2s
  const schedule = () => { clearTimeout(cycleTimer); cycleTimer = setTimeout(() => { if (!active) return; cycle(); schedule(); }, innerWidth < 700 ? 600 + Math.random() * 400 : 950 + Math.random() * 1100); };
  function cycle() {
    if (!active || paused || document.hidden || progress < 2.1) return;
    const visible = slots.filter(s => getComputedStyle(s).display !== 'none');
    const pick = visible.filter(s => s !== lastSlot);
    const slot = pick[Math.random() * pick.length | 0]; if (!slot) return;
    lastSlot = slot;
    const spare = names.filter(n => !slots.some(s => s.dataset.logo === n));
    if (!spare.length) return;
    const name = spare[Math.random() * spare.length | 0];
    const img = wordmark(name, names.indexOf(name));
    img.decode().then(() => {
      if (!active) return;
      const previous = slot.firstElementChild; slot.dataset.logo = name; slot.append(img);
      const finish = pixelSwap(slot, previous, img, () => !active || paused || reduced() || document.hidden, () => swaps.delete(finish));
      swaps.add(finish);
    }).catch(() => {});
  }

  // ---- testimonial carousel: drag with inertia
  let dragging = false, sx = 0, sl = 0, lx = 0, vel = 0, moved = 0, inertia;
  const max = () => slider.scrollWidth - slider.clientWidth;
  slider.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') { moved = 0; return; } if (e.button !== 0) return; dragging = true; sx = lx = e.clientX; sl = slider.scrollLeft; moved = 0; vel = 0; cancelAnimationFrame(inertia); });
  slider.addEventListener('pointermove', e => { if (!dragging) return; moved = Math.max(moved, Math.abs(e.clientX - sx)); if (moved > 6) { slider.setPointerCapture(e.pointerId); slider.classList.add('dragging'); slider.scrollLeft = sl - (e.clientX - sx); vel = lx - e.clientX; } lx = e.clientX; });
  const release = () => {
    if (!dragging) return; dragging = false; slider.classList.remove('dragging');
    let prev = performance.now();
    const tick = now => { const dt = Math.min(32, now - prev) / 16.67; prev = now; slider.scrollLeft = clamp(slider.scrollLeft + vel * dt, 0, max()); vel *= Math.pow(.92, dt); if (Math.abs(vel) > .2 && !paused) inertia = requestAnimationFrame(tick); };
    inertia = requestAnimationFrame(tick);
  };
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => slider.addEventListener(t, release));
  slider.addEventListener('click', e => { if (moved > 6 && e.detail !== 0) { e.preventDefault(); e.stopImmediatePropagation(); } }, { capture: true });
  slider.addEventListener('scroll', () => {
    const center = slider.getBoundingClientRect().left + slider.clientWidth / 2;
    media.forEach(m => { const r = m.parentElement.getBoundingClientRect(); m.style.transform = `translateX(${clamp((center - r.left - r.width / 2) * .07, -22, 22)}px) scale(1.15)`; });
  }, { passive: true });
  slider.addEventListener('keydown', e => { if (['ArrowLeft', 'ArrowRight'].includes(e.key)) { e.preventDefault(); slider.scrollBy({ left: (e.key === 'ArrowLeft' ? -1 : 1) * 336, behavior: reduced() ? 'instant' : 'smooth' }); } });

  function start(at = 0) {
    fillWall();
    active = true; root.inert = false; root.setAttribute('aria-hidden', 'false'); root.classList.add('story-active');
    root.scrollTop = at * viewport.clientHeight;
    fit(); root.focus({ preventScroll: true });
    if (at < 1.75) unreveals.push(pixelReveal(copy, { duration: 800, stagger: 95 }));
    schedule();
  }
  function reset() {
    departure?.cancel(); departure = null; clearTitle(); titleHovered = false;
    title.classList.remove('space-ready', 'dont-ready');
    active = false; root.inert = true; root.setAttribute('aria-hidden', 'true'); root.classList.remove('story-active');
    root.scrollTop = 0; headlineShown = preparedCards = false;
    unreveals.forEach(f => f()); unreveals = [];
    clearTimeout(cycleTimer); swaps.forEach(f => f()); swaps.clear(); lastSlot = null; cancelAnimationFrame(inertia);
  }
  addEventListener('resize', () => { if (!active) return; clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { unreveals.forEach(f => f()); clearTitle(); if (headlineShown) title.classList.add('space-ready', 'dont-ready'); fit(); }, 120); });
  const atEnd = () => active && progress >= 3.335 - 3 / viewport.clientHeight;

  // leave: text rises away dissolving; visible cards lift out of the carousel and scatter
  async function leave() {
    active = false; root.inert = true; clearTimeout(cycleTimer); clearTitle();
    swaps.forEach(f => f()); swaps.clear(); unreveals.forEach(f => f()); cancelAnimationFrame(inertia);
    const vr = viewport.getBoundingClientRect(), layer = document.createElement('div');
    layer.className = 'story-departure'; viewport.append(layer);
    const visible = cards.map(card => ({ card, r: card.getBoundingClientRect(), o: card.style.opacity })).filter(({ r }) => r.right > vr.left && r.left < vr.right);
    const clones = visible.map(({ card, r }) => {
      const c = card.cloneNode(true);
      c.querySelectorAll('canvas').forEach(x => x.remove()); c.classList.remove('card-resolving');
      Object.assign(c.style, { position: 'absolute', left: `${r.left - vr.left}px`, top: `${r.top - vr.top}px`, width: `${r.width}px`, height: `${r.height}px`, transform: 'none', opacity: '1', backdropFilter: 'none', webkitBackdropFilter: 'none' });
      layer.append(c); card.style.opacity = '0';
      return c;
    });
    const text = [copy, title, wall].map(flyAway), scatter = scatterAway(clones, 300);
    departure = { cancel() { text.forEach(t => t.cancel()); scatter.cancel(); layer.remove(); visible.forEach(({ card, o }) => (card.style.opacity = o)); } };
    await Promise.all([...text.map(t => t.done), scatter.done]);
    // the departure stays applied until reset(), so nothing snaps back while the scene fades
    root.classList.remove('story-active'); root.setAttribute('aria-hidden', 'true');
  }
  function resumeTestimonials() {
    departure?.cancel(); departure = null; active = true;
    fillWall();
    root.inert = false; root.setAttribute('aria-hidden', 'false'); root.classList.add('story-active');
    root.scrollTop = root.scrollHeight - root.clientHeight; headlineShown = preparedCards = true;
    measureInsert(); title.classList.add('space-ready', 'dont-ready');
    cardPixels.forEach(p => p.prepare());
    fit(); render(); schedule(); root.focus({ preventScroll: true });
  }
  return {
    start, reset, atEnd, leave, resumeTestimonials,
    setPaused(v) { paused = v; if (v) { swaps.forEach(f => f()); swaps.clear(); unreveals.forEach(f => f()); clearTitle(); if (headlineShown) title.classList.add('space-ready', 'dont-ready'); } }
  };
}
