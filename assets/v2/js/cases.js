// Case studies: a three-panel first screen, then edge-to-edge rows. Every
// block rises 100px and resolves from a pixel mosaic as it scrolls into view.
import { PROJECTS, still, isVideo, BRAND } from './data.js';
import { pixelCard, reducedMotion } from './effects.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const arrow = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function mediaTag(src, alt, eager = false) {
  if (!src) return '';
  if (isVideo(src)) return `<video muted loop playsinline preload="none" data-src="${esc(src)}" ${still(src, 'l') ? `data-poster="${still(src, 'l')}"` : ''} aria-label="${esc(alt)}"></video>`;
  const url = /\.gif(\?|$)/i.test(src) ? src : (still(src, 'l') || src);
  return `<img ${eager ? 'src' : 'data-src'}="${esc(url)}" alt="${esc(alt)}" decoding="async">`;
}
const figure = (src, alt, cls = 'case-wide') => src ? `<figure class="case-block ${cls}">${mediaTag(src, alt)}</figure>` : '';
const panel = (text, heading) => text ? `<div class="case-block case-panel"><p>${esc(text)}</p><h2>${esc(heading)}</h2></div>` : '';
const paragraph = (text, label = '') => text ? `<section class="case-block case-paragraph">${label ? `<h2>${esc(label)}</h2>` : ''}<p>${esc(text)}</p></section>` : '';

// "## Heading\nBody" sections from the editor's free-form field
const sections = md => String(md || '').split(/^##\s+/m).map(s => s.trim()).filter(Boolean).map(s => {
  const [head, ...rest] = s.split('\n');
  return { head: head.trim(), body: rest.join('\n').trim() };
});
const linkify = text => esc(text).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');

function page(p, i) {
  const m = p.media.slice(), take = () => m.shift();
  const alt = n => `${p.title} — ${n}`;
  const cover = p.cover;
  const rows = [];
  rows.push(figure(take(), alt('showcase')));
  const m1 = take();
  rows.push(m1 && p.challenge ? `<div class="case-row text-left">${panel(p.challenge, 'The challenge')}${figure(m1, alt('detail'))}</div>` : panel(p.challenge, 'The challenge') + figure(m1, alt('detail')));
  rows.push(figure(take(), alt('showcase')));
  rows.push(paragraph(p.approach, 'Approach'));
  rows.push(figure(take(), alt('showcase')));
  const m4 = take();
  rows.push(m4 && p.approach2 ? `<div class="case-row text-right">${figure(m4, alt('detail'))}${panel(p.approach2, 'One system, every surface')}</div>` : figure(m4, alt('detail')) + panel(p.approach2, 'One system, every surface'));
  const a = take(), b = take();
  rows.push(a && b ? `<div class="case-row portraits">${figure(a, alt('detail'))}${figure(b, alt('detail'))}</div>` : figure(a, alt('showcase')) + figure(b, alt('showcase')));
  rows.push(paragraph(p.outcome, p.resultsIntro || 'Outcome'));
  if (p.stats.length) rows.push(`<div class="case-stats">${p.stats.map(s => `<div class="case-block case-stat"><strong>${esc(s.value)}</strong><span>${esc(s.label)}</span></div>`).join('')}</div>`);
  sections(p.more).forEach(s => { rows.push(paragraph(s.body, s.head)); const x = take(); if (x) rows.push(figure(x, alt('showcase'))); });
  while (m.length) rows.push(figure(take(), alt('showcase')));
  const refs = sections(p.refs);
  const links = [p.liveUrl && `<a href="${esc(p.liveUrl)}" target="_blank" rel="noopener">Visit the live site</a>`, p.sourceUrl && `<a href="${esc(p.sourceUrl)}" target="_blank" rel="noopener">Also on Uncharted</a>`].filter(Boolean).join('');
  const next = PROJECTS[(i + 1) % PROJECTS.length];
  return `<article class="case-page" data-case="${esc(p.slug)}" hidden>
    <div class="case-hero">
      <figure class="case-cover">${cover ? mediaTag(cover, alt('cover'), !isVideo(cover)) : ''}</figure>
      <section class="case-description">
        <p class="case-intro">${esc(p.summary)}</p>
        <dl class="case-meta">${p.year ? `<dt>Year</dt><dd>${esc(p.year)}</dd>` : ''}${p.services.length ? `<dt>Services</dt><dd>${esc(p.services.join(', '))}</dd>` : ''}${p.resultsIntro && /through/i.test(p.resultsIntro) ? `<dt>Studio</dt><dd>${esc(p.resultsIntro.replace(/^Delivered through\s*/i, ''))}</dd>` : ''}</dl>
        <h1>${esc(p.title)}<span>${esc(p.statement)}</span></h1>
      </section>
      <div class="case-logo"><p>${esc(p.title)}</p></div>
    </div>
    ${rows.join('\n')}
    <footer class="case-footer">
      <div class="case-footer-copy">
        <p>${esc(p.outcome2 || p.statement)}</p>
        <a class="case-return" href="/projects/">${arrow}<span>Back to all work</span></a>
      </div>
      <div>
        <dl class="case-meta"><dt>Project</dt><dd>${esc(p.title)}</dd>${p.year ? `<dt>Year</dt><dd>${esc(p.year)}</dd>` : ''}<dt>Next</dt><dd><a href="/projects/${esc(next.slug)}/" data-project-link="${esc(next.slug)}">${esc(next.title)} →</a></dd></dl>
        ${links ? `<div class="case-links">${links}</div>` : ''}
        ${p.credits ? `<div class="case-credits"><h2>Credits</h2><p>${esc(p.credits)}</p></div>` : ''}
        ${refs.map(r => `<div class="case-credits"><h2>${esc(r.head)}</h2><p>${linkify(r.body)}</p></div>`).join('')}
      </div>
    </footer>
  </article>`;
}

export function createCases(onBack, onOpen) {
  const root = document.querySelector('.case-studies');
  root.insertAdjacentHTML('beforeend', PROJECTS.map(page).join(''));
  let observer, warm, effects = new WeakMap(), active = false, paused = reducedMotion.matches, generation = 0, animations = [];
  const visibleVideos = new Set();

  const media = () => root.querySelectorAll('video').forEach(v => {
    if (active && !paused && !document.hidden && visibleVideos.has(v)) { if (!v.src) { v.src = v.dataset.src; v.load(); } v.play().catch(() => {}); }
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
    if (reducedMotion.matches) { wakeMedia(block); block.classList.add('case-revealed'); return; }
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
    warm = new IntersectionObserver(entries => { for (const e of entries) if (e.isIntersecting) { prepare(e.target); warm.unobserve(e.target); } }, { root, rootMargin: '75% 0px', threshold: 0 });
    observer = new IntersectionObserver(entries => {
      for (const e of entries) {
        const v = e.target.querySelector('video');
        if (v) { if (e.isIntersecting) visibleVideos.add(v); else visibleVideos.delete(v); media(); }
        if (e.isIntersecting && !e.target.dataset.revealed) { e.target.dataset.revealed = 'true'; reveal(e.target, run); }
      }
    }, { root, threshold: .01 });
    page.querySelectorAll('.case-block').forEach(b => { warm.observe(b); observer.observe(b); });
    const cover = page.querySelector('.case-cover');
    if (cover.querySelector('video')) observer.observe(cover);
    media();
    return true;
  }
  function reset() {
    generation++; active = false;
    observer?.disconnect(); warm?.disconnect(); effects = new WeakMap(); visibleVideos.clear();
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
  return { start, reset, setPaused(v) { paused = v; media(); } };
}
