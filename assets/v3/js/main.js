// The homepage: one pinned stage told through scroll. Every scene reads the same
// eased scroll position T (in screen heights) and draws itself for it, so the
// story can be scrubbed both ways. Project pages open over it (assets/v2/js/cases.js).
import { t, BRAND, NAME, clamp, EDITING, imgSpec } from './content.js';
import { createHero } from './hero.js';
import { createDeck } from './deck.js';
import { createList } from './list.js';
import { createBrands } from './brands.js';
import { createExplore } from './explore.js';
import { createMessage } from './message.js';
import { createCases } from '../../v2/js/cases.js';
import { PROJECTS } from '../../v2/js/data.js';
import { isDark, onTheme, themeControls } from './theme.js';

const CV = window.CV || null;
const story = document.querySelector('.story'), stage = story.querySelector('.stage');
const nav = document.querySelector('.nav');

nav.querySelector('.nav-brand').textContent = BRAND;
nav.querySelector('.nav-contact-label').textContent = t('scenes.header.contact');

// ---- the timeline, in screen heights of scroll ----
const n = PROJECTS.length;
function timeline() {
  // the hero takes three screens (its sheets gather into a carousel and land on the wall), the startups copy
  // stays a little over one, then the wall's cards take two to become the first project's carousel
  const hero = 3, over = { start: 4.32, end: 6.32 };
  const list = { start: 5.85, per: .8 };
  list.end = list.start + .25 + Math.max(1, n) * list.per;
  // the last carousel turns into the brands stack only once the list has let go of the last name
  const brands = { start: list.end + .45, end: list.end + 2.65 };
  list.release = brands.start - .45;
  const numbers = brands.end - .05;
  const expand = numbers + 1.45;
  // the work gets room to be dragged about, then a full screen to clear before the phone comes
  const message = expand + 4.3;
  const total = message + 1.6;
  return { hero, over, list, brands, numbers, expand, message, total };
}
const TL = timeline();
// where each scene sits, for the contact button, the editor and old links
const ANCHOR = {
  hero: 0, startups: 3.6, list: Math.max(TL.list.start + .3, TL.over.end + .1), brands: (TL.brands.start + TL.brands.end) / 2,
  numbers: TL.numbers + 1.15, explore: TL.expand + 1.4, message: TL.total, contact: TL.total
};

const open = slug => openProject(slug);
const scenes = [];
const toTop = () => scrollToT(0);
// the cards are drawn in WebGL where it can be; else they are plain pages laid out with CSS
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const deck = reduced ? null : createDeck(stage, { open, still: !!(CV && CV.still) });
if (deck) scenes.push(deck);
const gl = !!deck;
scenes.push(createHero(stage, { open, cards: !gl }));
const list = createList(stage, { open, fields: !gl }); scenes.push(list);
const brands = createBrands(stage, { open, stack: !gl }); scenes.push(brands);
const explore = createExplore(stage, { open }); scenes.push(explore);
// the brands stack falls into the explore window as it rises beside the numbers
if (deck) deck.setPlaces(T => explore.placesAt(T, { numbers: TL.numbers, expand: TL.expand }));
// and the window waits empty until the last of them has landed, then shows its own pieces in their place
if (deck) explore.setVeil(T => deck.veiled(T, TL));
const message = createMessage(stage, { toTop }); scenes.push(message);
// each scene gets its own slice of the timeline
const SLICE = new Map([[list, TL.list], [brands, TL.brands], [explore, { numbers: TL.numbers, expand: TL.expand, message: TL.message }], [message, { message: TL.message }]]);

let vh = innerHeight;
function layout() {
  vh = innerHeight;
  story.style.height = `${(TL.total + 1) * vh}px`;
  scenes.forEach(s => s.layout && s.layout());
  ruler.draw(true);
}

// ---- the ruler down the right edge ----
// the ticks run with the page; round the place you are at (its share of the whole page, down the screen) they
// swell into a wave, longer and darker, which glides after you and ripples while you scroll
const ruler = (() => {
  const c = document.querySelector('.ruler'), g = c.getContext('2d');
  let mark = -1, vel = 0, phase = 0, lastY = scrollY, quiet = false;
  return {
    draw(force, dt = 1 / 60) {
      const y = scrollY, H = innerHeight, W = 28;
      const most = Math.max(1, document.documentElement.scrollHeight - H);
      const goal = 8 + clamp(y / most) * (H - 16);
      if (mark < 0 || force) mark = goal;
      // the crest follows where you are with a little give; the ripple grows with the speed of the scroll
      const k = 1 - Math.exp(-dt * 7);
      mark += (goal - mark) * k;
      const speed = Math.abs(y - lastY) / Math.max(dt, 1e-3); lastY = y;
      vel += (Math.min(1, speed / 2400) - vel) * (1 - Math.exp(-dt * (speed / 2400 > vel ? 10 : 2.5)));
      phase += dt * (3 + 9 * vel);
      const still = Math.abs(goal - mark) < .05 && vel < .002;
      if (still && quiet && !force) return;
      quiet = still;
      const dpr = Math.min(2, devicePixelRatio || 1);
      if (c.width !== W * dpr || c.height !== H * dpr) { c.width = W * dpr; c.height = H * dpr; }
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      const dark = nav.classList.contains('on-dark') || isDark(), ink = dark ? '255,255,255' : '29,29,31';
      const step = 8, off = (y * .25) % (step * 5), reach = 46;
      for (let i = -5; i * step < H + step * 5; i++) {
        const yy = i * step - off, big = ((i % 5) + 5) % 5 === 0, d = (yy - mark) / reach;
        // the crest: a smooth swell, with a ripple running out of it while the page moves
        const swell = Math.exp(-d * d), ripple = vel * .45 * Math.sin(d * 5.5 - phase) * Math.exp(-d * d / 4);
        const w = Math.max(0, Math.min(1, swell + ripple));
        const len = (big ? 10 : 6) + w * (big ? 14 : 12);
        const a = (dark ? (big ? .45 : .25) : (big ? .4 : .18)) + w * (dark ? .55 : .62);
        g.fillStyle = `rgba(${ink},${Math.min(1, a).toFixed(3)})`;
        g.fillRect(W - len, Math.round(yy), len, 1);
      }
    }
  };
})();

// ---- the deck's cards open their projects ----
if (deck) {
  const hit = e => {
    if (document.documentElement.classList.contains('locked')) return null;
    const r = deck.canvas.getBoundingClientRect();
    return deck.pick(e.clientX - r.left, e.clientY - r.top)?.slug;
  };
  // the Site Editor's canvas: the picture under a point, so a card drawn in WebGL can be replaced like any image
  if (CV && CV.still) window.__cvPick = (x, y) => {
    const top = document.elementFromPoint(x, y);
    if (projectOpen || (top && top.closest('.case-studies,.explore,.message,.nav'))) return null;   // covered: not the cards
    const r = deck.canvas.getBoundingClientRect(), c = deck.pick(x - r.left, y - r.top);
    if (!c) return null;
    const spec = imgSpec(c.slug, c.src);
    return spec ? { spec, slug: c.slug, rect: { x: c.rect.x + r.left, y: c.rect.y + r.top, w: c.rect.w, h: c.rect.h } } : null;
  };
  // the text layers let the pointer through to the cards wherever they have nothing of their own
  stage.addEventListener('click', e => {
    if (e.target.closest('a,button,input,form,[data-cv],.explore,.message')) return;
    const slug = hit(e); if (slug && !(CV && CV.still)) { e.preventDefault(); openProject(slug); }
  });
  let lastHover = 0;
  stage.addEventListener('pointermove', e => {
    const now = performance.now(); if (now - lastHover < 60) return; lastHover = now;
    const over = !e.target.closest('a,button,input,form,.explore,.message') && hit(e);
    stage.classList.toggle('over-card', !!over);
  }, { passive: true });
}

// ---- the loop ----
let T = scrollY / vh, time = 0, last = performance.now(), running = true;
const still = !!(CV && CV.still);
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  if (!still) time += dt;
  const target = scrollY / vh;
  T = still ? target : T + (target - T) * (1 - Math.exp(-dt * 9));
  if (Math.abs(target - T) < .0004) T = target;
  // a case page covers the scenes whole (opaque, fixed, at once): they rest under it, and their clips stop
  if (!projectOpen) for (const s of scenes) s.update(T, time, dt, SLICE.get(s) || TL);
  nav.classList.toggle('on-dark', projectOpen ? cases.navDark() : T > TL.expand + .55 && T < TL.message - .7);
  ruler.draw(false, dt);
  gate.frame();
  if (running) requestAnimationFrame(frame);
}

function scrollToT(target, smooth = true) {
  scrollTo({ top: target * vh, behavior: smooth && !still ? 'smooth' : 'instant' });
}
// a slow, even glide (the browser's own smooth scroll is too quick for a scene to play out in); any wheel or touch
// takes over from it
let gliding = null;
function glideToT(target, ms = 6500) {
  if (still) { scrollToT(target, false); return; }
  const y0 = scrollY, y1 = target * vh, t0 = performance.now();
  const stop = () => { gliding = null; removeEventListener('wheel', stop); removeEventListener('touchstart', stop); };
  addEventListener('wheel', stop, { passive: true }); addEventListener('touchstart', stop, { passive: true });
  // a sine in and out: it sets off and settles gently and never rushes, so the phones, the blur and the flare play out
  const ease = v => .5 - Math.cos(Math.PI * v) / 2;
  const tick = now => {
    if (gliding !== tick) return;
    const v = Math.min(1, (now - t0) / ms);
    scrollTo({ top: y0 + (y1 - y0) * ease(v), behavior: 'instant' });
    if (v < 1) requestAnimationFrame(tick); else stop();
  };
  gliding = tick; requestAnimationFrame(tick);
}

// ---- the gallery holds the page: scrolling on moves the field, until Next (or ⌘C / Ctrl+C) goes on to the phone ----
const gate = (() => {
  const btn = explore.nextButton, at = () => TL.message - 1.2;
  let open = !!CV, held = false;
  const born = performance.now();
  let prevY = scrollY / vh;
  const holding = () => !open && !projectOpen && !gliding;
  const limit = () => at() * vh;
  function go() {
    open = true; btn.classList.remove('held');
    glideToT(ANCHOR.message);
  }
  btn.addEventListener('click', go);
  addEventListener('keydown', e => {
    if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'c') return;
    // only in the gallery, and never in place of copying something chosen
    if (T < TL.expand + .3 || T > at() + .2 || projectOpen) return;
    if (String(getSelection?.() || '') || e.target.closest?.('input,textarea,[contenteditable]')) return;
    e.preventDefault(); go();
  });
  // past the gallery's end: the page stays, and the field takes the scroll
  addEventListener('wheel', e => {
    if (!holding() || e.deltaY <= 0) return;
    const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? vh : 1);
    if (scrollY + dy <= limit()) return;
    e.preventDefault();
    const over = scrollY + dy - Math.max(scrollY, limit());
    if (scrollY < limit()) scrollTo({ top: limit(), behavior: 'instant' });
    explore.nudge(e.deltaX * .5, over);
  }, { passive: false });
  let ty = null;
  addEventListener('touchstart', e => { ty = e.touches[0]?.clientY ?? null; }, { passive: true });
  addEventListener('touchmove', e => {
    const y = e.touches[0]?.clientY; if (y == null || ty == null) return;
    const dy = ty - y; ty = y;
    if (!holding() || dy <= 0 || scrollY < limit() - 2) return;
    e.preventDefault(); explore.nudge(0, dy);
  }, { passive: false });
  addEventListener('keydown', e => {
    if (!holding() || scrollY < limit() - 2 || e.target.closest?.('input,textarea,[contenteditable]')) return;
    const by = { ArrowDown: 80, PageDown: vh * .8, ' ': vh * .8, End: vh * .8 }[e.key];
    if (by && !e.shiftKey) { e.preventDefault(); explore.nudge(0, by); }
  });
  return {
    // whatever else moved the page past the end (a fling, the scrollbar) is brought back to it
    frame() {
      // a page that starts (or is restored) past the gallery is already through it
      if (performance.now() < born + 800 && scrollY > limit() + 1) open = true;
      if (holding() && scrollY > limit() + 1) scrollTo({ top: limit(), behavior: 'instant' });
      // scrolled back up into the gallery: it holds again next time (only going up, so a jump down to the phone
      // that passes through the gallery leaves it open)
      const y = scrollY / vh;
      if (open && !gliding && !CV && y < prevY - .001 && y < at() - .5 && y > TL.expand) open = false;
      prevY = y;
      const h = holding() && scrollY >= limit() - 2;
      if (h !== held) { held = h; btn.classList.toggle('held', h); }
    },
    open() { open = true; }
  };
})();

// ---- contact: the button and ⌘K / Ctrl+K go to the phone ----
function goContact() {
  if (projectOpen) closeProject(false);
  gate.open();
  scrollToT(ANCHOR.message);
  // focus the phone once it has arrived (a hidden field can't take focus)
  const t0 = performance.now();
  const wait = () => { if (Math.abs(T - ANCHOR.message) < .05 || performance.now() - t0 > 4000) message.focus(); else requestAnimationFrame(wait); };
  requestAnimationFrame(wait);
}
nav.querySelector('.nav-contact').addEventListener('click', goContact);
themeControls(nav.querySelector('.nav-theme'));
onTheme(() => ruler.draw(true));
addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); goContact(); }
});
nav.querySelector('.nav-logo').addEventListener('click', e => { e.preventDefault(); if (projectOpen) closeProject(); else scrollToT(0); });

// ---- project pages ----
let projectOpen = false, savedY = 0, openSlug = '';
const cases = createCases(() => closeProject(), slug => openProject(slug));
function openProject(slug, push = true) {
  if (CV && CV.still) { dispatchEvent(new CustomEvent('cv:go', { detail: `project/${slug}` })); return; }
  if (!projectOpen) savedY = scrollY;
  cases.reset();
  if (!cases.start(slug)) return;
  projectOpen = true; openSlug = slug;
  document.documentElement.classList.add('locked');
  if (push && !CV) history.pushState({ project: slug }, '', `/projects/${slug}/`);
  if (CV) dispatchEvent(new CustomEvent('cv:route', { detail: `project/${slug}` }));
}
function closeProject(push = true) {
  if (!projectOpen) return;
  projectOpen = false;
  explore.comeBack(openSlug);   // if this lands back in the open gallery, its pieces come in round the one you opened
  cases.reset();
  document.documentElement.classList.remove('locked');
  scrollTo({ top: savedY, behavior: 'instant' });
  if (push && !CV) history.pushState({}, '', '/');
  document.title = baseTitle;
}
// the tab's title: the name (the Site Editor's Name field); a project page puts its own name first
const baseTitle = NAME;
document.title = baseTitle;
addEventListener('popstate', () => route(location.pathname, false));

function route(path, first) {
  const m = path.match(/^\/projects\/([^/]+)\/?$/);
  if (m) { openProject(decodeURIComponent(m[1]), false); return; }
  if (projectOpen) closeProject(false);
  document.title = baseTitle;
  if (/^\/(contact|studio)\/?$/.test(path)) { gate.open(); if (first) requestAnimationFrame(() => scrollToT(ANCHOR.message, false)); }
}

// ---- start ----
layout();
addEventListener('resize', () => { layout(); });
if (CV) {
  // the Site Editor's canvas opens straight at one scene (or a project page)
  const sc = String(CV.scene || 'hero');
  const pm = sc.match(/^project\/(.+)$/);
  if (pm) { projectOpen = false; cases.reset(); cases.start(pm[1]); projectOpen = true; document.documentElement.classList.add('locked'); }
  else {
    const at = CV.scroll && typeof CV.scroll.page === 'number' ? CV.scroll.page / vh : (ANCHOR[sc] ?? 0);
    scrollTo({ top: at * vh, behavior: 'instant' }); T = at;
  }
  window.__cvAnchors = ANCHOR;
} else route(location.pathname, true);
requestAnimationFrame(frame);
document.addEventListener('visibilitychange', () => { last = performance.now(); });
