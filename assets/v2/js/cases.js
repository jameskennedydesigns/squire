// Case studies: a three-panel first screen, then pictures that alternate one full width / two half width, tilting in and
// out with the scroll, with the case study's words set between them. Text blocks rise 100px as they scroll into view.
import { PROJECTS, still, isVideo, BRAND, CASE } from './data.js';
import { retryAsVideo } from './motion.js';
import { pixelCard, reducedMotion } from './effects.js';
import { playTextReveal, holdText } from './text-reveal.js';

// Text on project pages arrives line by line behind a black block; each group plays when its top passes 90% of the view.
const TEXT = '.case-intro,.case-meta dt,.case-meta dd,.case-description h1,.case-logo p,.case-panel p,.case-panel h2,.case-paragraph h2,.case-paragraph p,.case-stat strong,.case-stat span,.case-footer-copy>p,.case-credits h2,.case-credits p';
const TEXT_GROUPS = '.case-description,.case-logo,.case-panel,.case-paragraph,.case-stat,.case-footer-copy,.case-footer>div:last-child';
const TEXT_REVEAL = { blockColor: '#000', direction: 'left', duration: .75, stagger: .15 };
const textOnly = block => !block.querySelector('img,video') && !block.classList.contains('case-empty') && !!block.querySelector(TEXT);

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const arrow = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function mediaTag(src, alt, eager = false) {
  if (!src) return '';
  if (isVideo(src)) return `<video muted loop playsinline preload="none" data-src="${esc(src)}" ${still(src, 'l') ? `data-poster="${still(src, 'l')}"` : ''} aria-label="${esc(alt)}"></video>`;
  const url = /\.gif(\?|$)/i.test(src) ? src : (still(src, 'l') || src);
  return `<img ${eager ? 'src' : 'data-src'}="${esc(url)}" alt="${esc(alt)}" decoding="async">`;
}
// In the Site Editor's edit mode, empty image slots show as placeholders you can click to fill.
const EDITING = !!(window.CV && window.CV.still);
const slotName = key => key.replace(/^gallery(\d+)$/, 'Gallery image $1').replace(/^image(\d)$/, 'Extra image $1');
// A tilting picture is a still frame (the figure, which the scroll is measured against) holding a card that moves.
const figure = (src, alt, key, cls = 'case-wide', side) => {
  const tilt = side !== undefined, side_ = tilt ? ` data-side="${side}"` : '';
  const wrap = inner => tilt ? `<div class="case-tilt-card">${inner}</div>` : inner;
  return src
    ? `<figure class="case-block ${cls}"${side_} data-cv-img="@pimg:${key}">${wrap(mediaTag(src, alt))}</figure>`
    : EDITING && key ? `<figure class="case-block ${cls} case-empty"${side_} data-cv-img="@pimg:${key}">${wrap(`<span>Add image · ${esc(slotName(key))}</span>`)}</figure>` : '';
};
const panel = (text, field, heading, headingKey) => text ? `<div class="case-block case-panel"><p data-cv="@case:${field}">${esc(text)}</p><h2 data-cv="${headingKey}">${esc(heading)}</h2></div>` : '';
const paragraph = (text, field, label = '', labelKey = '') => text ? `<section class="case-block case-paragraph" ${field ? `data-cv="@case:${field}${labelKey ? ',' + labelKey : ''}"` : ''}>${label ? `<h2>${esc(label)}</h2>` : ''}<p>${esc(text)}</p></section>` : '';

// "## Heading\nBody" sections from the editor's free-form field
const sections = md => String(md || '').split(/^##\s+/m).map(s => s.trim()).filter(Boolean).map(s => {
  const [head, ...rest] = s.split('\n');
  return { head: head.trim(), body: rest.join('\n').trim() };
});
const linkify = text => esc(text).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');

function page(p, i) {
  const m = p.media.map((src, j) => ({ src, key: p.mediaKeys[j] })), free = [...p.freeKeys];
  const alt = n => `${p.title} — ${n}`;
  const fig = (x, n, cls, side) => figure(x.src, alt(n), x.key, cls, side);
  const cover = p.cover;
  // Below the hero: one full-width picture, then a pair of half-width pictures, then full again, and so on, with the case
  // study's words set between each group. Every picture tilts in and out with the scroll (see tilt() below).
  const texts = [
    paragraph(p.challenge, 'challenge', CASE.challenge, 'scenes.case.challenge'),
    paragraph(p.approach, 'approach', CASE.approach, 'scenes.case.approach'),
    paragraph(p.approach2, 'approach2', CASE.system, 'scenes.case.system'),
    paragraph(p.outcome, 'outcome', p.resultsIntro || CASE.outcome, p.resultsIntro ? '@case:resultsIntro' : 'scenes.case.outcome')
      + (p.stats.length ? `<div class="case-stats">${p.stats.map(s => `<div class="case-block case-stat" data-cv="@case:stat${s.n}Value,@case:stat${s.n}Label"><strong>${esc(s.value)}</strong><span>${esc(s.label)}</span></div>`).join('')}</div>` : ''),
    ...sections(p.more).map(s => paragraph(s.body, 'more', s.head)),
  ].filter(Boolean);
  const pics = [];
  while (m.length) pics.push(m.shift());
  if (EDITING && free.length) pics.push({ src: '', key: free.shift() });   // room for one more
  const rows = [];
  let wide = true;
  while (pics.length || texts.length) {
    const group = pics.splice(0, wide ? 1 : 2);
    if (group.length === 1) rows.push(`<div class="case-tilts full">${fig(group[0], 'showcase', 'case-tilt', 0)}</div>`);
    else if (group.length === 2) rows.push(`<div class="case-tilts half">${fig(group[0], 'detail', 'case-tilt', -1)}${fig(group[1], 'detail', 'case-tilt', 1)}</div>`);
    if (texts.length) rows.push(texts.shift());
    wide = !wide;
  }
  const refs = sections(p.refs);
  const links = [p.liveUrl && `<a href="${esc(p.liveUrl)}" target="_blank" rel="noopener" data-cv="scenes.case.live,@case:liveUrl">${esc(CASE.live)}</a>`, p.sourceUrl && `<a href="${esc(p.sourceUrl)}" target="_blank" rel="noopener" data-cv="scenes.case.source,@case:sourceUrl">${esc(CASE.source)}</a>`].filter(Boolean).join('');
  const next = PROJECTS[(i + 1) % PROJECTS.length];
  const studio = p.resultsIntro && /through/i.test(p.resultsIntro) ? p.resultsIntro.replace(/^Delivered through\s*/i, '') : '';
  return `<article class="case-page" data-case="${esc(p.slug)}" data-cv-p="${esc(p.slug)}" hidden>
    <div class="case-hero">
      <figure class="case-cover" data-cv-img="@pimg:cover">${cover ? mediaTag(cover, alt('cover'), !isVideo(cover)) : EDITING ? '<span class="case-empty-label">Add hero image</span>' : ''}</figure>
      <section class="case-description">
        <p class="case-intro" data-cv="@card:summary">${esc(p.summary)}</p>
        <dl class="case-meta" data-cv="@card:year,@card:services,scenes.case.year,scenes.case.services">${p.year ? `<dt>${esc(CASE.year)}</dt><dd>${esc(p.year)}</dd>` : ''}${p.services.length ? `<dt>${esc(CASE.services)}</dt><dd>${esc(p.services.join(', '))}</dd>` : ''}${studio ? `<dt>${esc(CASE.studio)}</dt><dd>${esc(studio)}</dd>` : ''}</dl>
        <h1 data-cv="@card:title,@case:statement">${esc(p.title)}<span>${esc(p.statement)}</span></h1>
      </section>
      <div class="case-logo" data-cv="@card:title"><p>${esc(p.title)}</p></div>
    </div>
    ${rows.join('\n')}
    <footer class="case-footer">
      <div class="case-footer-copy">
        <p data-cv="${p.outcome2 ? '@case:outcome2' : '@case:statement'}">${esc(p.outcome2 || p.statement)}</p>
        <a class="case-return" href="/projects/">${arrow}<span data-cv="scenes.case.return">${esc(CASE.return)}</span></a>
      </div>
      <div>
        <dl class="case-meta" data-cv="scenes.case.project,scenes.case.next"><dt>${esc(CASE.project)}</dt><dd>${esc(p.title)}</dd>${p.year ? `<dt>${esc(CASE.year)}</dt><dd>${esc(p.year)}</dd>` : ''}<dt>${esc(CASE.next)}</dt><dd><a href="/projects/${esc(next.slug)}/" data-project-link="${esc(next.slug)}">${esc(next.title)} →</a></dd></dl>
        ${links ? `<div class="case-links">${links}</div>` : ''}
        ${p.credits ? `<div class="case-credits" data-cv="scenes.case.credits,@case:credits"><h2>${esc(CASE.credits)}</h2><p>${esc(p.credits)}</p></div>` : ''}
        ${refs.map(r => `<div class="case-credits" data-cv="@case:refs"><h2>${esc(r.head)}</h2><p>${linkify(r.body)}</p></div>`).join('')}
      </div>
    </footer>
  </article>`;
}

// The tilt, a plain-JS take on a scroll-tilted grid. p runs 0 → 1 from a picture's frame entering at the bottom of the view
// to it leaving at the top; each value goes edge → rest → edge over [0, .5, 1], easing out on the way in.
function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const X = t => ((ax * t + bx) * t + cx) * t, Y = t => ((ay * t + by) * t + cy) * t, dX = t => (3 * ax * t + 2 * bx) * t + cx;
  return x => {
    if (x <= 0) return 0; if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) { const e = X(t) - x, d = dX(t); if (Math.abs(e) < 1e-5 || Math.abs(d) < 1e-6) break; t -= e / d; }
    return Y(Math.min(1, Math.max(0, t)));
  };
}
const FOCUS = [bezier(.22, 1, .36, 1), bezier(0, 0, .58, 1)];
const via = (p, a, b, c) => p < .5 ? a + (b - a) * FOCUS[0](p / .5) : b + (c - b) * FOCUS[1]((p - .5) / .5);
const MAX_TILT = 70, MAX_BLUR = 8;
function tiltStyle(t, p) {
  const s = t.side;
  t.card.style.transform = `translateX(${via(p, s * 40, 0, s * 40)}%) translateY(${via(p, 100, 0, -100)}%) translateZ(${via(p, 300, 0, 300)}px) rotate(${via(p, -s * 5, 0, s * 5)}deg) rotateX(${via(p, MAX_TILT, 0, -MAX_TILT)}deg) skewX(${via(p, s * 20, 0, -s * 20)}deg)`;
  t.card.style.filter = `blur(${via(p, MAX_BLUR, 0, MAX_BLUR).toFixed(2)}px) brightness(${via(p, 0, 1, 0).toFixed(3)}) contrast(${via(p, 4, 1, 4).toFixed(3)})`;
  if (t.media) t.media.style.transform = `scaleY(${via(p, 1.8, 1, 1.8).toFixed(4)})`;
}

export function createCases(onBack, onOpen) {
  const root = document.querySelector('.case-studies');
  root.insertAdjacentHTML('beforeend', PROJECTS.map(page).join(''));
  let observer, warm, textObserver, textReveals = [], effects = new WeakMap(), active = false, paused = reducedMotion.matches, generation = 0, animations = [];
  const visibleVideos = new Set();
  let tilts = [], tiltRaf = 0;
  const isTilt = b => b.classList.contains('case-tilt');
  function tiltFrame() {
    tiltRaf = 0;
    const vh = root.clientHeight;
    const ps = tilts.map(t => { const r = t.el.getBoundingClientRect(); return Math.min(1, Math.max(0, (vh - r.top) / (vh + r.height))); });
    tilts.forEach((t, i) => { if (Math.abs(ps[i] - t.p) > 1e-4) { t.p = ps[i]; tiltStyle(t, t.p); } });
  }
  const tiltSoon = () => { if (tilts.length && !tiltRaf) tiltRaf = requestAnimationFrame(tiltFrame); };
  root.addEventListener('scroll', tiltSoon, { passive: true });
  addEventListener('resize', tiltSoon);
  // videos follow the visitor's own reduced-motion setting, so they also play in the Site Editor's Edit mode
  const stillVideos = matchMedia('(prefers-reduced-motion: reduce)');

  const media = () => root.querySelectorAll('video').forEach(v => {
    if (active && !stillVideos.matches && !document.hidden && visibleVideos.has(v)) { if (!v.src) { v.src = v.dataset.src; v.load(); } v.play().catch(() => {}); }
    else v.pause();
  });
  const wakeMedia = block => {
    block.querySelectorAll('img[data-src]').forEach(img => { img.src = img.dataset.src; img.removeAttribute('data-src'); });
    block.querySelectorAll('video[data-poster]').forEach(v => { v.poster = v.dataset.poster; v.removeAttribute('data-poster'); });
  };
  function prepare(block) {
    let prepared = effects.get(block);
    if (prepared) return prepared;
    wakeMedia(block);
    const fx = pixelCard(block);
    prepared = { fx, ready: fx.prepare() };
    effects.set(block, prepared);
    return prepared;
  }
  async function reveal(block, run) {
    if (reducedMotion.matches || isTilt(block)) { wakeMedia(block); block.classList.add('case-revealed'); return; }
    if (textOnly(block)) { block.classList.add('case-revealed'); animations.push(block.animate([{ transform: 'translateY(100px)', opacity: .3 }, { transform: 'translateY(0)', opacity: 1 }], { duration: 1100, easing: 'cubic-bezier(.16,1,.3,1)' })); return; }
    const { fx, ready } = prepare(block);
    await ready;
    if (run !== generation) { fx.remove(); return; }
    fx.set(0); block.classList.add('case-revealed');
    animations.push(block.animate([{ transform: 'translateY(100px)', opacity: .3 }, { transform: 'translateY(0)', opacity: 1 }], { duration: 1100, easing: 'cubic-bezier(.16,1,.3,1)' }));
    const t0 = performance.now();
    const tick = now => { if (run !== generation) return; const p = Math.min(1, (now - t0) / 1400); fx.set(p); if (p < 1) requestAnimationFrame(tick); else { fx.remove(); effects.delete(block); } };
    requestAnimationFrame(tick);
  }
  function start(slug) {
    reset();
    const page = root.querySelector(`[data-case="${CSS.escape(slug)}"]`) || root.querySelector('.case-page');
    if (!page) return false;
    active = true; root.hidden = false; root.inert = false;
    const run = generation;
    page.hidden = false; root.scrollTop = 0; root.focus({ preventScroll: true });
    const p = PROJECTS.find(x => x.slug === page.dataset.case);
    document.title = `${p.title} — ${BRAND}`;
    for (const block of page.querySelector('.case-hero').children) {
      block.dataset.revealed = 'true';
      wakeMedia(block);
      const v = block.querySelector('video'); if (v) visibleVideos.add(v);
      reveal(block, run);
    }
    warm = new IntersectionObserver(entries => { for (const e of entries) if (e.isIntersecting) { if (isTilt(e.target)) wakeMedia(e.target); else prepare(e.target); warm.unobserve(e.target); } }, { root, rootMargin: '75% 0px', threshold: 0 });
    observer = new IntersectionObserver(entries => {
      for (const e of entries) {
        const v = e.target.querySelector('video');
        if (v) { if (e.isIntersecting) visibleVideos.add(v); else visibleVideos.delete(v); media(); }
        if (e.isIntersecting && !e.target.dataset.revealed) { e.target.dataset.revealed = 'true'; reveal(e.target, run); }
      }
    }, { root, threshold: .01 });
    page.querySelectorAll('.case-block').forEach(b => { if (!textOnly(b)) warm.observe(b); observer.observe(b); });
    if (!reducedMotion.matches) {
      // the box a text group sits in must be showing (and done resolving) before its words wipe in
      const shown = el => { const box = el.closest('.case-block,.case-hero>*'); return !box || (box.classList.contains('case-revealed') && !box.classList.contains('card-resolving')); };
      const whenShown = el => new Promise(res => { const check = () => run !== generation ? res(false) : shown(el) ? res(true) : requestAnimationFrame(check); check(); });
      textObserver = new IntersectionObserver(entries => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          textObserver.unobserve(e.target);
          const targets = [...e.target.querySelectorAll(TEXT)];
          whenShown(e.target).then(ok => { if (ok && targets.length) textReveals.push(playTextReveal(targets, TEXT_REVEAL)); });
        }
      }, { root, rootMargin: '0px 0px -10% 0px', threshold: 0 });
      page.querySelectorAll(TEXT_GROUPS).forEach(g => { const t = g.querySelectorAll(TEXT); if (!t.length) return; t.forEach(holdText); textObserver.observe(g); });
    }
    tilts = reducedMotion.matches ? [] : [...page.querySelectorAll('.case-tilt')].map(el => ({ el, card: el.querySelector('.case-tilt-card'), media: el.querySelector('.case-tilt-card>:is(img,video)'), side: +el.dataset.side || 0, p: -1 }));
    tiltFrame();
    const cover = page.querySelector('.case-cover');
    if (cover.querySelector('video')) observer.observe(cover);
    media();
    return true;
  }
  function reset() {
    generation++; active = false;
    tilts.forEach(t => { t.card.style.transform = t.card.style.filter = ''; if (t.media) t.media.style.transform = ''; }); tilts = [];
    observer?.disconnect(); warm?.disconnect(); textObserver?.disconnect();
    textReveals.forEach(r => r.cancel()); textReveals = [];
    root.querySelectorAll('[data-trb]').forEach(el => delete el.dataset.trb); effects = new WeakMap(); visibleVideos.clear();
    animations.forEach(a => a.cancel()); animations = []; media();
    root.hidden = true; root.inert = true;
    root.querySelectorAll('.case-page').forEach(p => (p.hidden = true));
    root.querySelectorAll('.case-block,.case-hero>*').forEach(b => { delete b.dataset.revealed; b.classList.remove('case-revealed', 'card-resolving'); b.querySelector('.card-pixels')?.remove(); });
  }
  root.addEventListener('click', e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const next = e.target.closest('[data-project-link]');
    if (next) { e.preventDefault(); onOpen(next.dataset.projectLink); return; }
    if (e.target.closest('.case-back,.case-return')) { e.preventDefault(); onBack(); }
  });
  root.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); onBack(); } });
  document.addEventListener('visibilitychange', media);
  stillVideos.addEventListener?.('change', media);
  // an upload that isn't a picture (no file extension in the editor) plays as a video
  retryAsVideo(root, v => {
    const box = v.closest('.case-block,.case-cover');
    if (box && observer && active) { observer.unobserve(box); observer.observe(box); }
    if (v.closest('.case-hero')) visibleVideos.add(v);
    tilts.forEach(t => { t.media = t.el.querySelector('.case-tilt-card>:is(img,video)'); t.p = -1; }); tiltSoon();
    media();
  });
  return { start, reset, setPaused(v) { paused = v; media(); } };
}
