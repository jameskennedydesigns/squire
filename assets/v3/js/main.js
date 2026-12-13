// The homepage: one pinned stage told through scroll. Every scene reads the same
// eased scroll position T (in screen heights) and draws itself for it, so the
// story can be scrubbed both ways. Project pages open over it (assets/v2/js/cases.js).
import { t, BRAND, clamp, EDITING } from './content.js';
import { createHero } from './hero.js';
import { createDeck } from './deck.js';
import { createList } from './list.js';
import { createBrands } from './brands.js';
import { createExplore } from './explore.js';
import { createMessage } from './message.js';
import { createCases } from '../../v2/js/cases.js';
import { PROJECTS } from '../../v2/js/data.js';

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
  const brands = { start: list.end + .35, end: list.end + 2.55 };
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
const ruler = (() => {
  const c = document.querySelector('.ruler'), g = c.getContext('2d');
  let last = -1;
  return {
    draw(force) {
      const y = scrollY;
      if (!force && Math.abs(y - last) < .5) return;
      last = y;
      const dpr = Math.min(2, devicePixelRatio || 1), W = 14, H = innerHeight;
      if (c.width !== W * dpr || c.height !== H * dpr) { c.width = W * dpr; c.height = H * dpr; }
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      const step = 8, off = (y * .25) % (step * 5);
      for (let i = -5; i * step < H + step * 5; i++) {
        const yy = i * step - off, big = ((i % 5) + 5) % 5 === 0;
        g.fillStyle = nav.classList.contains('on-dark') ? (big ? '#ffffffb0' : '#ffffff55') : big ? '#1d1d1f80' : '#1d1d1f30';
        g.fillRect(W - (big ? 10 : 6), yy, big ? 10 : 6, 1);
      }
    }
  };
})();

// ---- the deck's cards open their projects ----
if (deck) {
  const hit = e => {
    if (document.documentElement.classList.contains('locked')) return null;
    const r = deck.canvas.getBoundingClientRect();
    return deck.pick(e.clientX - r.left, e.clientY - r.top);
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
  for (const s of scenes) s.update(T, time, dt, SLICE.get(s) || TL);
  nav.classList.toggle('on-dark', T > TL.expand + .55 && T < TL.message - .7);
  ruler.draw();
  if (running) requestAnimationFrame(frame);
}

function scrollToT(target, smooth = true) {
  scrollTo({ top: target * vh, behavior: smooth && !still ? 'smooth' : 'instant' });
}

// ---- contact: the button and ⌘K / Ctrl+K go to the phone ----
function goContact() {
  if (projectOpen) closeProject(false);
  scrollToT(ANCHOR.message);
  // focus the phone once it has arrived (a hidden field can't take focus)
  const t0 = performance.now();
  const wait = () => { if (Math.abs(T - ANCHOR.message) < .05 || performance.now() - t0 > 4000) message.focus(); else requestAnimationFrame(wait); };
  requestAnimationFrame(wait);
}
nav.querySelector('.nav-contact').addEventListener('click', goContact);
addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); goContact(); }
});
nav.querySelector('.nav-logo').addEventListener('click', e => { e.preventDefault(); if (projectOpen) closeProject(); else scrollToT(0); });

// ---- project pages ----
let projectOpen = false, savedY = 0;
const cases = createCases(() => closeProject(), slug => openProject(slug));
function openProject(slug, push = true) {
  if (CV && CV.still) { dispatchEvent(new CustomEvent('cv:go', { detail: `project/${slug}` })); return; }
  if (!projectOpen) savedY = scrollY;
  cases.reset();
  if (!cases.start(slug)) return;
  projectOpen = true;
  document.documentElement.classList.add('locked');
  if (push && !CV) history.pushState({ project: slug }, '', `/projects/${slug}/`);
  if (CV) dispatchEvent(new CustomEvent('cv:route', { detail: `project/${slug}` }));
}
function closeProject(push = true) {
  if (!projectOpen) return;
  projectOpen = false;
  cases.reset();
  document.documentElement.classList.remove('locked');
  scrollTo({ top: savedY, behavior: 'instant' });
  if (push && !CV) history.pushState({}, '', '/');
  document.title = `${BRAND} — ${document.title.split(' — ').pop()}`;
}
const baseTitle = document.title;
addEventListener('popstate', () => route(location.pathname, false));

function route(path, first) {
  const m = path.match(/^\/projects\/([^/]+)\/?$/);
  if (m) { openProject(decodeURIComponent(m[1]), false); return; }
  if (projectOpen) closeProject(false);
  document.title = baseTitle;
  if (/^\/(contact|studio)\/?$/.test(path)) { if (first) requestAnimationFrame(() => scrollToT(ANCHOR.message, false)); }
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
