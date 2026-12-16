// Project pages. The cover fills the screen and stays put behind the page while it scrolls up over it, easing back from
// 120% and dimming as it goes. On opening, the page scrolls itself up to show the big title, whose lines slide up out of a
// mask; scrolling on, the title pins to the top and shrinks to a small header that inverts over whatever runs beneath it.
// Below it a 12-column band (year, services, summary), then pictures that open like a curtain and drift against the scroll,
// set between the case study's words in rows of one, two or three, and the next project last, with a label that follows the
// pointer. The wheel is smoothed. No pixel or glitch effects.
import { PROJECTS, still, isVideo, BRAND, CASE } from './data.js';
import { retryAsVideo } from './motion.js';
import { reducedMotion } from './effects.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const arrow = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const expoOut = t => t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
const EXPO = 'cubic-bezier(.19,1,.22,1)';
const RISE = 130;            // how far (as % of its own height) a line or item starts below its mask

function mediaTag(src, alt, eager = false) {
  if (!src) return '';
  if (isVideo(src)) return `<video muted loop playsinline preload="none" data-src="${esc(src)}" ${still(src, 'l') ? `data-poster="${still(src, 'l')}"` : ''} aria-label="${esc(alt)}"></video>`;
  const url = /\.gif(\?|$)/i.test(src) ? src : (still(src, 'l') || src);
  return `<img ${eager ? 'src' : 'data-src'}="${esc(url)}" alt="${esc(alt)}" decoding="async">`;
}
// In the Site Editor's edit mode, empty image slots show as placeholders you can click to fill.
const EDITING = !!(window.CV && window.CV.still);
const slotName = key => key.replace(/^gallery(\d+)$/, 'Gallery image $1').replace(/^image(\d)$/, 'Extra image $1');

// "## Heading\nBody" sections from the editor's free-form fields
const sections = md => String(md || '').split(/^##\s+/m).map(s => s.trim()).filter(Boolean).map(s => {
  const [head, ...rest] = s.split('\n');
  return { head: head.trim(), body: rest.join('\n').trim() };
});
const linkify = text => esc(text).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
const cv = key => key ? ` data-cv="${key}"` : '';

// A picture: the frame clips (and opens like a curtain), the layer inside drifts with the scroll, the one inside that
// settles from 120% as it opens.
const picture = (x, cls, alt, from) => x.src
  ? `<figure class="cp-m ${cls}" data-rv="mask" data-from="${from}" data-cv-img="@pimg:${x.key}"><div class="cp-m-par"><div class="cp-m-in">${mediaTag(x.src, alt)}</div></div></figure>`
  : EDITING && x.key ? `<figure class="cp-m ${cls} case-empty" data-cv-img="@pimg:${x.key}"><span>Add image · ${esc(slotName(x.key))}</span></figure>` : '';

const textModule = (label, labelKey, body, bodyKey, extra = '') => body ? `<section class="cp-text cp-grid">
      <h2 class="cp-label" data-rv="scramble"${cv(labelKey)}>${esc(label)}</h2>
      <div class="cp-text-body"><p class="cp-copy" data-rv="lines"${cv(bodyKey)}>${esc(body)}</p>${extra}</div>
    </section>` : '';

// How a row of pictures is set, chosen per row in the Site Editor (case.layout, a comma list): one full-width 16:9
// picture, two side by side, three side by side, or three staggered. Rows left unset alternate full and pair.
export const ROW_MODES = { full: 1, pair: 2, trio: 3, stagger: 3 };
const ROW_NAMES = { full: '1 · 16:9', pair: '2 side by side', trio: '3 side by side', stagger: 'Staggered' };
export const rowMode = (layout, n) => ROW_MODES[layout[n]] ? layout[n] : n % 2 ? 'pair' : 'full';
// the Site Editor's switch above each row (its clicks are taken by the editor)
const rowSwitch = (n, mode) => EDITING ? `<div class="cp-lay" role="group" aria-label="Row layout">${Object.keys(ROW_MODES).map(m =>
  `<button type="button" data-cv-layout="${m}" data-row="${n}" aria-pressed="${m === mode}">${ROW_NAMES[m]}</button>`).join('')}</div>` : '';

function page(p, i) {
  const alt = n => `${p.title} — ${n}`;
  const stats = p.stats.length ? `<div class="cp-stats" data-rv="items">${p.stats.map(s => `<div class="cp-stat" data-cv="@case:stat${s.n}Value,@case:stat${s.n}Label"><strong>${esc(s.value)}</strong><span>${esc(s.label)}</span></div>`).join('')}</div>` : '';
  const texts = [
    textModule(CASE.challenge, 'scenes.case.challenge', p.challenge, '@case:challenge'),
    textModule(CASE.approach, 'scenes.case.approach', p.approach, '@case:approach'),
    textModule(CASE.system, 'scenes.case.system', p.approach2, '@case:approach2'),
    textModule(p.resultsIntro || CASE.outcome, p.resultsIntro ? '@case:resultsIntro' : 'scenes.case.outcome', p.outcome, '@case:outcome', stats),
    ...sections(p.more).map(s => textModule(s.head, '', s.body, '@case:more')),
  ].filter(Boolean);
  // A row of pictures under every section. Rows take their slots in turn from the page's order, so a picture stays
  // in the row it was put in; the live site shows the pictures only and leaves out rows with none.
  const rows = [], seq = p.seq.slice();
  const left = () => seq.some(k => p.src[k]);
  for (let n = 0, t = 0; seq.length || t < texts.length; n++) {
    // after the last section: one more row while editing (to fill), then rows only for pictures still to come
    if (t >= texts.length && !left() && !(EDITING && n === texts.length)) break;
    const mode = rowMode(p.layout, n);
    const row = seq.splice(0, ROW_MODES[mode]).map(key => ({ key, src: p.src[key] || '' })).filter(x => EDITING || x.src);
    if (row.length) {
      const k = row.length, set = k === 1 ? 'full' : mode === 'stagger' && k === 3 ? 'stagger' : k === 2 ? 'pair' : 'trio';
      rows.push(`<section class="cp-media cp-grid cp-${set}" data-row="${n}">${rowSwitch(n, mode)}${row.map((x, j) => picture(x, 'cp-c', alt(set === 'full' ? 'showcase' : 'detail'), j % 2 ? 'left' : 'right')).join('')}</section>`);
    }
    if (t < texts.length) rows.push(texts[t++]);
  }
  const studio = p.resultsIntro && /through/i.test(p.resultsIntro) ? p.resultsIntro.replace(/^Delivered through\s*/i, '') : '';
  const links = [p.liveUrl && `<a href="${esc(p.liveUrl)}" target="_blank" rel="noopener" data-cv="scenes.case.live,@case:liveUrl" data-scramble>${esc(CASE.live)}</a>`, p.sourceUrl && `<a href="${esc(p.sourceUrl)}" target="_blank" rel="noopener" data-cv="scenes.case.source,@case:sourceUrl" data-scramble>${esc(CASE.source)}</a>`].filter(Boolean).join('');
  const refs = sections(p.refs);
  const next = PROJECTS[(i + 1) % PROJECTS.length];
  const category = p.services[0] || p.year || '';
  const bare = !p.cover && !EDITING;      // no cover: the page starts at the title
  return `<article class="case-page${bare ? ' no-cover' : ''}" data-case="${esc(p.slug)}" data-cv-p="${esc(p.slug)}" hidden>
    <div class="cp-hero">
      <figure class="cp-hero-media" data-cv-img="@pimg:cover">${p.cover ? mediaTag(p.cover, alt('cover'), !isVideo(p.cover)) : EDITING ? '<span class="case-empty-label">Add hero image</span>' : ''}</figure>
      <i class="cp-shade"></i>
    </div>
    <div class="cp-body">
      <header class="cp-head">
        <h1 class="cp-title" data-cv="@card:title">${esc(p.title)}</h1>
        <p class="cp-cat" data-cv="@card:services">${esc(category)}</p>
      </header>
      <section class="cp-info cp-grid">
        <div class="cp-year">
          ${p.year ? `<p data-rv="scramble" data-cv="@card:year">©${esc(p.year)}</p>` : ''}
          ${studio ? `<p class="cp-studio" data-rv="scramble" data-cv="@case:resultsIntro">${esc(studio)}</p>` : ''}
        </div>
        ${p.services.length ? `<div class="cp-features"><h2 class="cp-label" data-rv="scramble" data-cv="scenes.case.services">${esc(CASE.services)}</h2><ul data-rv="list" data-cv="@card:services">${p.services.map(s => `<li><span>${esc(s)}</span></li>`).join('')}</ul></div>` : ''}
        <div class="cp-desc">
          <h2 class="cp-label" data-rv="scramble" data-cv="scenes.case.about">${esc(CASE.about)}</h2>
          <p class="cp-lead" data-rv="lines" data-cv="@card:summary">${esc(p.summary)}</p>
          ${p.statement ? `<p class="cp-copy cp-statement" data-rv="lines" data-cv="@case:statement">${esc(p.statement)}</p>` : ''}
        </div>
      </section>
      ${rows.join('\n')}
      <footer class="cp-foot cp-grid">
        ${p.outcome2 ? `<p class="cp-lead cp-out" data-rv="lines" data-cv="@case:outcome2">${esc(p.outcome2)}</p>` : ''}
        ${links ? `<div class="cp-row"><h2 class="cp-label" data-rv="scramble">${esc(CASE.project)}</h2><div class="cp-links">${links}</div></div>` : ''}
        ${p.credits ? `<div class="cp-row" data-cv="scenes.case.credits,@case:credits"><h2 class="cp-label" data-rv="scramble">${esc(CASE.credits)}</h2><p class="cp-copy" data-rv="lines">${esc(p.credits)}</p></div>` : ''}
        ${refs.map(r => `<div class="cp-row" data-cv="@case:refs"><h2 class="cp-label" data-rv="scramble">${esc(r.head)}</h2><p class="cp-copy">${linkify(r.body)}</p></div>`).join('')}
      </footer>
      <section class="cp-next cp-grid">
        <p class="cp-label cp-next-label" data-rv="scramble" data-cv="scenes.case.next">${esc(CASE.next)}</p>
        <a class="cp-next-media" href="/projects/${esc(next.slug)}/" data-project-link="${esc(next.slug)}" aria-label="${esc(CASE.next)}: ${esc(next.title)}">
          <figure class="cp-m" data-rv="mask" data-from="right" data-cv-p="${esc(next.slug)}" data-cv-img="@pimg:cover"><div class="cp-m-par"><div class="cp-m-in">${next.cover ? mediaTag(next.cover, `${next.title} — cover`) : `<span class="cp-next-blank">${esc(next.title)}</span>`}</div></div></figure>
        </a>
        <p class="cp-next-name" data-rv="scramble">${esc(next.title)}</p>
      </section>
      <div class="cp-end"><a class="case-return" href="/projects/">${arrow}<span data-cv="scenes.case.return">${esc(CASE.return)}</span></a></div>
    </div>
  </article>`;
}

// ---- text helpers ----
const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
// Letters resolve left to right out of random ones. Spaces stay spaces.
function scramble(el, ms = 380, delay = 0) {
  const text = el.dataset.scrambleText ?? (el.dataset.scrambleText = el.textContent);
  if (el._scramble) cancelAnimationFrame(el._scramble);
  const lower = text !== text.toUpperCase();
  const pick = () => { const c = GLYPHS[Math.random() * GLYPHS.length | 0]; return lower ? c.toLowerCase() : c; };
  const t0 = performance.now() + delay;
  let last = -1;
  const step = now => {
    const p = clamp01((now - t0) / ms), n = Math.floor(p * text.length);
    if (now - last > 40 || p >= 1) {
      last = now;
      el.textContent = p >= 1 ? text : text.slice(0, n) + [...text.slice(n)].map(c => /\s/.test(c) ? c : pick()).join('');
    }
    el._scramble = p < 1 ? requestAnimationFrame(step) : 0;
  };
  el._scramble = requestAnimationFrame(step);
}
// Wraps each line of a block of text in a mask, so the lines can rise into place. Returns the inner spans.
function splitLines(el) {
  const text = el.textContent;
  el.dataset.rvText = text;
  const words = [];
  // a blank line between paragraphs stays a blank line
  el.innerHTML = text.split('\n').map(para => (para.trim() ? para.split(/\s+/).filter(Boolean) : ['\u00a0']).map(w => { words.push(w); return `<span class="cp-w">${esc(w)}</span>`; }).join(' ')).join('<br>');
  const lines = [];
  let top = null, cur = null;
  el.querySelectorAll('.cp-w').forEach((s, k) => {
    const y = s.offsetTop;
    if (top === null || Math.abs(y - top) > 2) { cur = []; lines.push(cur); top = y; }
    cur.push(words[k]);
  });
  el.innerHTML = lines.map(l => `<span class="cp-ln"><span class="cp-ln-i">${esc(l.join(' '))}</span></span>`).join('');
  return [...el.querySelectorAll('.cp-ln-i')];
}
const unsplit = el => { if (el.dataset.rvText != null) { el.textContent = el.dataset.rvText; delete el.dataset.rvText; } };

export function createCases(onBack, onOpen) {
  const root = document.querySelector('.case-studies');
  root.insertAdjacentHTML('beforeend', PROJECTS.map(page).join(''));
  root.insertAdjacentHTML('beforeend', `<div class="cp-cursor" aria-hidden="true"><span data-cv="scenes.case.view">${esc(CASE.view)}</span></div>`);
  const cursor = root.querySelector('.cp-cursor');
  const animate = !EDITING && !reducedMotion.matches;
  // videos follow the visitor's own reduced-motion setting, so they also play in the Site Editor's Edit mode
  const stillVideos = matchMedia('(prefers-reduced-motion: reduce)');
  const visibleVideos = new Set();
  let active = false, generation = 0, raf = 0, observer, warm, animations = [];
  let S = null;              // the open page's parts and measurements

  const media = () => root.querySelectorAll('video').forEach(v => {
    if (active && !stillVideos.matches && !document.hidden && visibleVideos.has(v)) { if (!v.src) { v.src = v.dataset.src; v.load(); } v.play().catch(() => {}); }
    else v.pause();
  });
  const wakeMedia = block => {
    block.querySelectorAll('img[data-src]').forEach(img => { img.src = img.dataset.src; img.removeAttribute('data-src'); });
    block.querySelectorAll('video[data-poster]').forEach(v => { v.poster = v.dataset.poster; v.removeAttribute('data-poster'); });
  };
  const run = (el, frames, opts) => { const a = el.animate(frames, { fill: 'backwards', easing: EXPO, ...opts }); animations.push(a); return a; };

  // ---- reveals, played once each as a block scrolls into view ----
  function reveal(el, gen) {
    if (gen !== generation || el.classList.contains('rv-in')) return;
    el.classList.add('rv-in');
    if (!animate) return;
    const kind = el.dataset.rv;
    if (kind === 'lines') {
      const lines = splitLines(el);
      const done = lines.map((l, k) => run(l, [{ transform: `translateY(${RISE}%)` }, { transform: 'none' }], { duration: 800, delay: k * 80 }).finished);
      Promise.all(done).then(() => { if (gen === generation) unsplit(el); }, () => {});
    } else if (kind === 'list') {
      [...el.children].forEach((li, k) => run(li.firstElementChild || li, [{ transform: `translateY(${RISE}%)` }, { transform: 'none' }], { duration: 800, delay: k * 120 }));
    } else if (kind === 'items') {
      [...el.children].forEach((c, k) => run(c, [{ opacity: 0, transform: 'translateY(24px)' }, { opacity: 1, transform: 'none' }], { duration: 600, delay: k * 80 }));
    } else if (kind === 'mask') {
      const from = el.dataset.from === 'left' ? 'inset(0 100% 0 0)' : 'inset(0 0 0 100%)';
      run(el, [{ clipPath: from }, { clipPath: 'inset(0 0 0 0)' }], { duration: 1200 });
      const inner = el.querySelector('.cp-m-in');
      if (inner) run(inner, [{ transform: 'scale(1.2)' }, { transform: 'none' }], { duration: 1200 });
    } else if (kind === 'scramble') scramble(el);
  }

  // ---- the smoothed wheel, and the scroll the page does by itself as it opens ----
  let target = null, locked = false, auto = null;
  const maxScroll = () => root.scrollHeight - root.clientHeight;
  const ownScroller = el => {
    for (let n = el; n && n !== root; n = n.parentElement) {
      if (n.scrollHeight > n.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(n).overflowY)) return true;
    }
    return false;
  };
  function push(delta) {
    if (target === null) target = root.scrollTop;
    target = Math.max(0, Math.min(maxScroll(), target + delta));
    kick();
  }
  root.addEventListener('wheel', e => {
    if (!active || e.ctrlKey) return;
    if (locked) { e.preventDefault(); return; }
    if (!animate || ownScroller(e.target)) return;
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? root.clientHeight : 1;
    push(e.deltaY * unit);
  }, { passive: false });
  root.addEventListener('touchstart', e => { if (locked) e.preventDefault(); target = null; }, { passive: false });
  root.addEventListener('touchmove', e => { if (locked) e.preventDefault(); }, { passive: false });
  root.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); onBack(); return; }
    if (!active || e.metaKey || e.ctrlKey || e.altKey || e.target.closest('input,textarea,select,[contenteditable]')) return;
    const vh = root.clientHeight;
    const step = { ArrowDown: 40, ArrowUp: -40, PageDown: .875 * vh, PageUp: -.875 * vh, ' ': (e.shiftKey ? -1 : 1) * .875 * vh, Home: -1e9, End: 1e9 }[e.key];
    if (step === undefined) return;
    if (locked) { e.preventDefault(); return; }
    if (animate) { e.preventDefault(); push(step); }
  });

  // ---- measuring the open page ----
  function measure() {
    if (!S) return;
    const vh = root.clientHeight, vw = root.clientWidth, st = root.scrollTop;
    S.title.style.transform = ''; S.cat.style.transform = '';
    const head = S.head.getBoundingClientRect(), title = S.title.getBoundingClientRect(), cat = S.cat.getBoundingClientRect();
    S.vh = vh;
    S.headTop = head.top + st;                       // where the header sits in the page
    S.titleH = title.height;
    S.small = Math.max(18, .0198 * vw) / parseFloat(getComputedStyle(S.title).fontSize);
    const pad = parseFloat(getComputedStyle(S.body).paddingTop);
    S.bare = S.page.classList.contains('no-cover');
    S.intro = S.bare ? 0 : Math.min(vh * .72, Math.max(vh * .3, pad + title.height + 20 + cat.height + 40)) || vh / 2;
    S.bodyTop = S.body.getBoundingClientRect().top + st;
    S.last = {};
  }
  const set = (el, prop, v) => { if (S.last[el._k + prop] !== v) { S.last[el._k + prop] = v; el.style[prop] = v; } };

  let cx = 0, cy = 0, px = 0, py = 0, overNext = false, prev = 0;
  function frame(now) {
    raf = 0;
    if (!active || !S) return;
    const dt = Math.min(64, now - (prev || now)); prev = now;
    if (auto) {
      const p = clamp01((now - auto.t0) / auto.ms);
      root.scrollTop = auto.from + (auto.to - auto.from) * expoOut(p);
      if (p >= 1) { auto = null; locked = false; }
    } else if (target !== null) {
      // the wheel's target, eased towards
      const cur = root.scrollTop, d = target - cur;
      if (Math.abs(d) < .5) { root.scrollTop = target; target = null; }
      else root.scrollTop = cur + d * (1 - Math.exp(-.08 * dt / (1000 / 60)));
    }
    const st = root.scrollTop, vh = S.vh;
    // the cover eases back from 120% and dims over the first screen
    const h = clamp01(st / vh);
    set(S.heroMedia, 'transform', `scale(${(1 - h / 6).toFixed(4)})`);
    set(S.shade, 'opacity', (.2 * h).toFixed(3));
    // the title shrinks into the header over .3 of a screen once it reaches the top
    const q = clamp01((st - (S.headTop - 20)) / (.3 * vh));
    const s = 1 + (S.small - 1) * q;
    set(S.title, 'transform', `scale(${s.toFixed(4)})`);
    set(S.cat, 'transform', `translateY(${(-(1 - s) * (S.titleH + 20)).toFixed(1)}px)`);
    // pictures drift 4.5% of their height against the scroll as they cross the screen
    if (animate) for (const m of S.pars) {
      const r = m.fig.getBoundingClientRect();
      if (r.bottom < -50 || r.top > vh + 50) continue;
      const p = clamp01((vh - r.top) / (vh + r.height));
      set(m.par, 'transform', `translateY(${(-4.545 + 9.09 * p).toFixed(3)}%)`);
    }
    // the label that follows the pointer over the next project
    if (overNext) {
      cx += (px - cx) * (1 - Math.exp(-dt / 60)); cy += (py - cy) * (1 - Math.exp(-dt / 60));
      cursor.style.transform = `translate(${cx.toFixed(1)}px,${cy.toFixed(1)}px)`;
    }
    const busy = auto || target !== null || overNext || Math.abs(st - (S.lastSt ?? -1)) > .1;
    S.lastSt = st;
    raf = busy ? requestAnimationFrame(frame) : 0;
  }
  const kick = () => { if (!raf && active) raf = requestAnimationFrame(frame); };

  root.addEventListener('pointermove', e => {
    px = e.clientX; py = e.clientY;
    const over = !!e.target.closest?.('.cp-next-media');
    if (over !== overNext) {
      overNext = over;
      if (over) { cx = px; cy = py; cursor.style.transform = `translate(${cx}px,${cy}px)`; }
      cursor.classList.toggle('on', over);
    }
    if (over) kick();
  });
  root.addEventListener('pointerleave', () => { overNext = false; cursor.classList.remove('on'); });
  root.addEventListener('mouseover', e => {
    const el = e.target.closest?.('.cp-label.rv-in,[data-scramble]');
    if (el && !el.contains(e.relatedTarget) && animate) scramble(el);
  });

  function start(slug) {
    reset();
    const page = root.querySelector(`[data-case="${CSS.escape(slug)}"]`) || root.querySelector('.case-page');
    if (!page) return false;
    active = true; root.hidden = false; root.inert = false;
    root.classList.toggle('cp-anim', animate);
    const gen = generation;
    page.hidden = false; root.scrollTop = 0; root.focus({ preventScroll: true });
    const p = PROJECTS.find(x => x.slug === page.dataset.case);
    document.title = `${p.title} — ${BRAND}`;
    let k = 0;
    const tag = el => { el._k = k++; return el; };
    S = {
      page, body: page.querySelector('.cp-body'), head: page.querySelector('.cp-head'),
      title: tag(page.querySelector('.cp-title')), cat: tag(page.querySelector('.cp-cat')),
      heroMedia: tag(page.querySelector('.cp-hero-media')), shade: tag(page.querySelector('.cp-shade')),
      pars: [...page.querySelectorAll('.cp-m')].map(fig => ({ fig, par: fig.querySelector('.cp-m-par') })).filter(m => m.par && tag(m.par)),
    };
    const hero = page.querySelector('.cp-hero');
    wakeMedia(hero);
    const hv = hero.querySelector('video'); if (hv) visibleVideos.add(hv);
    measure();

    warm = new IntersectionObserver(entries => { for (const e of entries) if (e.isIntersecting) { wakeMedia(e.target); warm.unobserve(e.target); } }, { root, rootMargin: '100% 0px', threshold: 0 });
    page.querySelectorAll('.cp-m').forEach(b => warm.observe(b));
    observer = new IntersectionObserver(entries => {
      for (const e of entries) {
        const v = e.target.querySelector?.('video');
        if (v && e.target.matches('.cp-m')) { if (e.isIntersecting) visibleVideos.add(v); else visibleVideos.delete(v); media(); }
        if (e.isIntersecting && e.target.dataset.rv) { reveal(e.target, gen); if (!v) observer.unobserve(e.target); }
      }
    }, { root, rootMargin: '0px 0px -10% 0px', threshold: 0 });
    page.querySelectorAll('[data-rv],.cp-m').forEach(el => observer.observe(el));

    // the title's lines rise out of their mask, then the category resolves; meanwhile the page scrolls itself up to it
    const title = S.title, cat = S.cat;
    if (animate) {
      const lines = splitLines(title);
      const t0 = 300;
      const done = lines.map((l, j) => run(l, [{ transform: `translateY(${RISE}%)` }, { transform: 'none' }], { duration: 380, delay: t0 + j * 180 }).finished);
      Promise.all(done).then(() => { if (gen === generation) unsplit(title); }, () => {});
      cat.style.visibility = 'hidden';
      const catAt = setTimeout(() => { if (gen === generation) { cat.style.visibility = ''; scramble(cat, 380); } }, t0 + 180 * lines.length);
      animations.push({ cancel: () => clearTimeout(catAt) });
      if (S.intro) { locked = true; auto = { from: 0, to: S.intro, t0: performance.now() + 120, ms: 1300 }; }
    }
    else root.scrollTop = S.intro;       // still: open at the title
    prev = 0; kick();
    media();
    return true;
  }
  function reset() {
    generation++; active = false; locked = false; auto = null; target = null;
    if (raf) cancelAnimationFrame(raf); raf = 0;
    observer?.disconnect(); warm?.disconnect();
    visibleVideos.clear();
    animations.forEach(a => a.cancel()); animations = []; media();
    root.hidden = true; root.inert = true;
    cursor.classList.remove('on'); overNext = false;
    root.querySelectorAll('.case-page').forEach(p => (p.hidden = true));
    root.querySelectorAll('[data-rv-text]').forEach(unsplit);
    root.querySelectorAll('.rv-in').forEach(el => el.classList.remove('rv-in'));
    root.querySelectorAll('[data-scramble-text]').forEach(el => { if (el._scramble) cancelAnimationFrame(el._scramble); el._scramble = 0; el.textContent = el.dataset.scrambleText; delete el.dataset.scrambleText; });
    if (S) [S.title, S.cat, S.heroMedia, S.shade, ...S.pars.map(m => m.par)].forEach(el => el.removeAttribute('style'));
    S = null;
  }
  addEventListener('resize', () => { if (active) { measure(); kick(); } });
  root.addEventListener('scroll', kick, { passive: true });
  root.addEventListener('click', e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const next = e.target.closest('[data-project-link]');
    if (next) { e.preventDefault(); onOpen(next.dataset.projectLink); return; }
    if (e.target.closest('.case-back,.case-return')) { e.preventDefault(); onBack(); }
  });
  document.addEventListener('visibilitychange', media);
  stillVideos.addEventListener?.('change', media);
  // an upload that isn't a picture (no file extension in the editor) plays as a video
  retryAsVideo(root, v => {
    const box = v.closest('.cp-m');
    if (box && observer && active) { observer.unobserve(box); observer.observe(box); }
    if (v.closest('.cp-hero')) visibleVideos.add(v);
    media();
  });
  // whether the strip under the header is dark (the cover), for the header's colour
  function navDark() {
    return !!S && !S.bare && root.scrollTop < S.bodyTop - 60;
  }
  return { start, reset, navDark, setPaused() { media(); } };
}
