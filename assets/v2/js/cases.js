// Case studies: a three-panel first screen, then edge-to-edge rows. Every
// block rises 100px and resolves from a pixel mosaic as it scrolls into view.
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
const figure = (src, alt, key, cls = 'case-wide') => src
  ? `<figure class="case-block ${cls}" data-cv-img="@pimg:${key}">${mediaTag(src, alt)}</figure>`
  : EDITING && key ? `<figure class="case-block ${cls} case-empty" data-cv-img="@pimg:${key}"><span>Add image · ${esc(slotName(key))}</span></figure>` : '';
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
  const take = () => m.shift() || (EDITING && free.length ? { src: '', key: free.shift() } : {});
  const alt = n => `${p.title} — ${n}`;
  const fig = (x, n, cls) => figure(x.src, alt(n), x.key, cls);
  const cover = p.cover;
  const rows = [];
  rows.push(fig(take(), 'showcase'));
  const m1 = take();
  rows.push(m1.src && p.challenge ? `<div class="case-row text-left">${panel(p.challenge, 'challenge', CASE.challenge, 'scenes.case.challenge')}${fig(m1, 'detail')}</div>` : panel(p.challenge, 'challenge', CASE.challenge, 'scenes.case.challenge') + fig(m1, 'detail'));
  rows.push(fig(take(), 'showcase'));
  rows.push(paragraph(p.approach, 'approach', CASE.approach, 'scenes.case.approach'));
  rows.push(fig(take(), 'showcase'));
  const m4 = take();
  rows.push(m4.src && p.approach2 ? `<div class="case-row text-right">${fig(m4, 'detail')}${panel(p.approach2, 'approach2', CASE.system, 'scenes.case.system')}</div>` : fig(m4, 'detail') + panel(p.approach2, 'approach2', CASE.system, 'scenes.case.system'));
  const a = take(), b = take();
  rows.push(a.src && b.src ? `<div class="case-row portraits">${fig(a, 'detail')}${fig(b, 'detail')}</div>` : fig(a, 'showcase') + fig(b, 'showcase'));
  rows.push(paragraph(p.outcome, 'outcome', p.resultsIntro || CASE.outcome, p.resultsIntro ? '@case:resultsIntro' : 'scenes.case.outcome'));
  if (p.stats.length) rows.push(`<div class="case-stats">${p.stats.map(s => `<div class="case-block case-stat" data-cv="@case:stat${s.n}Value,@case:stat${s.n}Label"><strong>${esc(s.value)}</strong><span>${esc(s.label)}</span></div>`).join('')}</div>`);
  sections(p.more).forEach(s => { rows.push(paragraph(s.body, 'more', s.head)); const x = take(); if (x.key) rows.push(fig(x, 'showcase')); });
  while (m.length) rows.push(fig(take(), 'showcase'));
  if (EDITING && free.length) rows.push(fig({ src: '', key: free.shift() }, 'showcase'));   // room for one more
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

export function createCases(onBack, onOpen) {
  const root = document.querySelector('.case-studies');
  root.insertAdjacentHTML('beforeend', PROJECTS.map(page).join(''));
  let observer, warm, textObserver, textReveals = [], effects = new WeakMap(), active = false, paused = reducedMotion.matches, generation = 0, animations = [];
  const visibleVideos = new Set();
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
    if (reducedMotion.matches) { wakeMedia(block); block.classList.add('case-revealed'); return; }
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
    warm = new IntersectionObserver(entries => { for (const e of entries) if (e.isIntersecting) { prepare(e.target); warm.unobserve(e.target); } }, { root, rootMargin: '75% 0px', threshold: 0 });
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
    const cover = page.querySelector('.case-cover');
    if (cover.querySelector('video')) observer.observe(cover);
    media();
    return true;
  }
  function reset() {
    generation++; active = false;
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
    media();
  });
  return { start, reset, setPaused(v) { paused = v; media(); } };
}
