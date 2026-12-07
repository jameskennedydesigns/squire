// SQUIRE — scene controller. Phases run in order:
// entry → opening (notifications over the reel) → moment (tornado) → projects (dome)
// → story (approach, clients, client stories) → final (studio). Case studies open from the dome.
import { MESSAGES, OPENING, PROJECTS, BRAND, ENTRY, WORK, CASE } from './data.js';
import { setupButtonPixels, setupArrowReveals, setupSpotlight, grainURL, reducedMotion } from './effects.js';
import { runEntry, asterisk } from './entry.js';
import { createMoment } from './moment.js';
import { createDome } from './dome.js';
import { createStory } from './story.js';
import { createFinal } from './final.js';
import { createCases } from './cases.js';
import { setupMenu } from './menu.js';

// Inside the Site Editor's canvas: window.CV = { scene, still } (still = edit mode, nothing moves)
const CV = window.CV || null;
const TIMING = { firstMessage: 1000, betweenMessages: 1900, settle: 600, arrival: 560, videoFade: 1400, dropStagger: 100, dropDuration: 1000 };
const stage = document.querySelector('.stage');
const opening = document.querySelector('.opening'), nextScene = document.querySelector('.next-scene');
const stack = document.querySelector('.notifications'), list = document.querySelector('.notification-list');
const video = document.querySelector('.reel'), videoReveal = document.querySelector('.video-reveal');
const live = document.querySelector('.announcements'), storyRoot = document.querySelector('.story');

document.querySelector('[data-slot="joy-label"]').innerHTML = `${asterisk}<span>${ENTRY.since}</span>`;
if (OPENING.reel && !/assets\/v2\/media\/reel\.mp4$/.test(OPENING.reel)) { video.removeAttribute('poster'); video.innerHTML = ''; video.src = OPENING.reel; }
video.dataset.cvImg = 'scenes.opening.reel';
document.querySelector('.projects-back .btn-label').textContent = WORK.back;
document.querySelector('.projects-next .btn-label').textContent = WORK.next;
document.querySelector('.case-back [data-cv]').textContent = CASE.back;
document.querySelectorAll('[data-slot="brand"]').forEach(el => (el.textContent = BRAND));
const grain = grainURL();
document.querySelector('.story-viewport').style.setProperty('--grain', grain);
document.querySelector('.final-scene').style.setProperty('--grain', grain);

// ---------------- routes ----------------
const SLUGS = PROJECTS.map(p => p.slug);
function readRoute(hash, path) {
  const h = hash.replace(/^#\/?/, '');
  if (['opening', 'moment', 'projects', 'approach', 'clients', 'testimonials', 'studio'].includes(h)) return h;
  const clean = path.replace(/\/+$/, '');
  const m = clean.match(/^\/projects\/([^/]+)$/);
  if (m && SLUGS.includes(m[1])) return `project/${m[1]}`;
  if (clean === '/projects') return 'projects';
  if (clean === '/approach') return 'approach';
  if (clean === '/studio') return 'studio';
  if (clean === '/contact') return 'contact';
  return 'loader';
}
const PATHS = { opening: '/#/opening', moment: '/#/moment', projects: '/projects/', approach: '/approach/', clients: '/#/clients', testimonials: '/#/testimonials', studio: '/studio/' };
const TITLES = { opening: '', moment: 'Moments', projects: 'Work', approach: 'Approach', clients: 'Clients', testimonials: 'Client stories', studio: 'The studio' };
const baseTitle = document.title;
function updateRoute(route, push = false) {
  const slug = route.startsWith('project/') ? route.slice(8) : null;
  const url = slug ? `/projects/${slug}/` : PATHS[route];
  if (!url) return;
  if (CV) { dispatchEvent(new CustomEvent('cv:route', { detail: route })); return; }   // the canvas has no address bar
  if (location.pathname + location.hash !== url) history[push ? 'pushState' : 'replaceState'](null, '', url);
  if (slug) document.title = `${PROJECTS.find(p => p.slug === slug)?.title} — ${BRAND}`;
  else document.title = TITLES[route] ? `${TITLES[route]} — ${BRAND}` : baseTitle;
}

// ---------------- scenes ----------------
let phase = 'loading', generation = 0, menuOpen = false;
let paused = reducedMotion.matches;
const setPhase = value => {
  phase = value; stage.dataset.phase = value;
  const route = { arriving: 'opening', next: 'moment', story: 'approach', projects: 'projects', final: 'studio' }[value];
  if (route) updateRoute(route);
};
const moment = createMoment(nextScene);
const story = createStory(route => { if (phase === 'story') updateRoute(route); });
const dome = createDome(openProject);
const cases = createCases(() => CV && CV.still ? dispatchEvent(new CustomEvent('cv:go', { detail: 'projects' })) : closeProject(), slug => { if (CV && CV.still) { dispatchEvent(new CustomEvent('cv:go', { detail: `project/${slug}` })); return; } cases.reset(); setPhase('case'); updateRoute(`project/${slug}`, true); cases.start(slug); });
const finale = createFinal();
const menu = setupMenu({ navigate: menuNavigate, onToggle: open => { menuOpen = open; syncMotion(); } });
setupButtonPixels();
setupArrowReveals();
setupSpotlight(stage);

// ---------------- opening: notifications ----------------
let cards = [], expanded = false, pinnedOpen = false, animations = [];
let tickAt = 0, elapsed = 0, deliveryFrame;
const faces = MESSAGES.map(m => { const img = new Image(); img.alt = ''; img.width = img.height = 192; if (m.face) img.src = m.face; return img; });
const facesReady = Promise.allSettled(faces.map(i => i.decode()));

function geometry() { const s = getComputedStyle(stack); return { height: stack.offsetHeight, gap: parseFloat(s.getPropertyValue('--card-gap')) || 12 }; }
function layout() {
  const { height, gap } = geometry();
  stack.style.setProperty('--fan-reach', `${(cards.length - 1) * (height + gap) / 2}px`);
  cards.forEach((card, i) => {
    const depth = cards.length - 1 - i;
    const y = expanded ? (depth - (cards.length - 1) / 2) * (height + gap) : depth * 13.5;
    const scale = expanded ? 1 : 1 - Math.min(depth, 3) * .055;
    card.dataset.depth = depth; card.style.zIndex = String(10 - depth);
    card.style.transform = `translate3d(0,${y}px,0) scale(${scale})`;
  });
}
function setExpanded(value) {
  if (phase !== 'ready') return;
  expanded = value; stack.dataset.expanded = String(value); stack.setAttribute('aria-expanded', String(value)); layout();
}
function deliver() {
  const message = MESSAGES[cards.length], face = faces[cards.length];
  const card = document.createElement('li');
  card.className = 'notification';
  card.innerHTML = `<div class="notification-glass"><div class="notification-content"><div class="portrait" aria-hidden="true"></div><div class="notification-copy"><div class="notification-meta"><span class="sender"></span><span class="timestamp"></span></div><p class="message"></p></div></div></div>`;
  const portrait = card.querySelector('.portrait');
  if (face.src) portrait.append(face.cloneNode());
  portrait.dataset.cvImg = `scenes.opening.n${message.n}.face`;
  Object.assign(card.querySelector('.sender'), { textContent: message.sender }).dataset.cv = `scenes.opening.n${message.n}.sender`;
  Object.assign(card.querySelector('.timestamp'), { textContent: OPENING.time }).dataset.cv = 'scenes.opening.time';
  Object.assign(card.querySelector('.message'), { textContent: message.text }).dataset.cv = `scenes.opening.n${message.n}.text`;
  list.append(card); cards.push(card); layout();
  if (!reducedMotion.matches) animations.push(card.animate([
    // fast launch, then a damped bounce
    { transform: 'translate3d(0,0,0) scale(.015)', offset: 0, easing: 'cubic-bezier(.16,1,.3,1)' },
    { transform: 'translate3d(0,0,0) scale(1.10)', offset: .30, easing: 'cubic-bezier(.45,0,.55,1)' },
    { transform: 'translate3d(0,0,0) scale(.97)', offset: .61, easing: 'cubic-bezier(.45,0,.55,1)' },
    { transform: 'translate3d(0,0,0) scale(1.012)', offset: .83, easing: 'cubic-bezier(.45,0,.55,1)' },
    { transform: 'translate3d(0,0,0) scale(1)', offset: 1 }
  ], { duration: TIMING.arrival }));
  live.textContent = `${message.sender}: ${message.text}`;
}
function deliveryTick(now) {
  if (!document.hidden && !menuOpen) elapsed += Math.min(now - tickAt, 100);
  tickAt = now;
  if (phase !== 'arriving') return;
  if (cards.length < MESSAGES.length && elapsed >= TIMING.firstMessage + cards.length * TIMING.betweenMessages) deliver();
  const readyAt = TIMING.firstMessage + (MESSAGES.length - 1) * TIMING.betweenMessages + TIMING.settle;
  if (cards.length === MESSAGES.length && elapsed >= readyAt) { finishArrival(); return; }
  deliveryFrame = requestAnimationFrame(deliveryTick);
}
function finishArrival() {
  setPhase('ready');
  document.querySelector('.opening-continue').disabled = false;
  stack.dataset.ready = 'true'; stack.setAttribute('aria-disabled', 'false');
  stack.setAttribute('aria-label', 'Continue to the next section. Hover or focus to expand the messages.');
  wheel.reset();
  if (document.activeElement === stack) setExpanded(true);
}
async function exitIntro() {
  if (phase !== 'ready') return;
  const run = generation;
  setPhase('exiting');
  stack.setAttribute('aria-disabled', 'true'); stack.tabIndex = -1;
  const reduced = reducedMotion.matches, distance = innerHeight + 250;
  const drops = cards.slice().reverse().map((card, i) => {
    const from = getComputedStyle(card).transform, rot = [-13, 9, -7, 15][i % 4];
    card.style.transition = 'none';
    const a = card.animate(reduced ? [{ opacity: 1 }, { opacity: 0 }] : [
      { transform: from, offset: 0 },
      { transform: `${from} translate3d(${rot * .2}px,-22px,0) rotate(${rot * -.12}deg)`, offset: .17 },
      { transform: `${from} translate3d(${rot * 7}px,${distance}px,0) rotate(${rot}deg)`, offset: 1 }
    ], { duration: reduced ? 180 : TIMING.dropDuration, delay: reduced ? 0 : i * TIMING.dropStagger, easing: 'cubic-bezier(.55,0,.9,.45)', fill: 'forwards' });
    animations.push(a); return a.finished.catch(() => {});
  });
  const screenDrop = opening.animate(reduced ? [{ opacity: 1 }, { opacity: 0 }] : [{ transform: 'translate3d(0,0,0)' }, { transform: 'translate3d(0,105%,0)' }],
    { duration: reduced ? 180 : 1100, delay: reduced ? 0 : 850, easing: 'cubic-bezier(.76,0,.24,1)', fill: 'forwards' });
  animations.push(screenDrop);
  await Promise.all([...drops, screenDrop.finished.catch(() => {})]);
  if (generation !== run) return;
  setPhase('next');
  hide(opening); video.pause();
  show(nextScene); nextScene.focus({ preventScroll: true });
  moment.start();
}
function show(el) { el.inert = false; el.setAttribute('aria-hidden', 'false'); el.style.visibility = ''; }
function hide(el) { el.inert = true; el.setAttribute('aria-hidden', 'true'); el.style.visibility = 'hidden'; }

function replay(fromEntry = false) {
  generation++;
  document.querySelector('.opening-continue').disabled = true;
  moment.reset(); story.reset(); dome.reset(); finale.reset(); cases.reset();
  cancelAnimationFrame(deliveryFrame);
  animations.forEach(a => a.cancel()); animations = []; opening.getAnimations().forEach(a => a.cancel());
  cards = []; list.replaceChildren(); live.textContent = ''; expanded = pinnedOpen = false;
  Object.assign(stack.dataset, { ready: 'false', expanded: 'false' });
  stack.setAttribute('aria-expanded', 'false'); stack.setAttribute('aria-disabled', 'true'); stack.setAttribute('aria-label', 'Notifications arriving'); stack.tabIndex = 0;
  show(opening); hide(nextScene);
  videoReveal.style.opacity = '1';
  videoReveal.style.background = fromEntry ? `url("${ENTRY.image}") 50% center / cover` : '#000';
  setPhase('arriving');
  video.currentTime = 0;
  const run = generation;
  let revealed = false;
  const reveal = () => {
    if (run !== generation || revealed) return;
    revealed = true;
    const fade = videoReveal.animate([{ opacity: 1 }, { opacity: 0 }], { duration: reducedMotion.matches ? 180 : TIMING.videoFade, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' });
    animations.push(fade);
    fade.finished.then(() => { if (run === generation) videoReveal.style.background = '#000'; }).catch(() => {});
  };
  if (paused) reveal();
  else if ('requestVideoFrameCallback' in video) video.requestVideoFrameCallback(reveal);
  else if (video.readyState >= 2) reveal();
  else video.addEventListener('loadeddata', reveal, { once: true });
  setTimeout(reveal, 3000);
  if (!paused && !document.hidden) video.play().catch(() => {});
  elapsed = 0; tickAt = performance.now();
  if (CV && CV.still) { reveal(); while (cards.length < MESSAGES.length) deliver(); finishArrival(); setExpanded(true); return; }
  facesReady.then(() => { if (run !== generation || phase !== 'arriving') return; tickAt = performance.now(); deliveryFrame = requestAnimationFrame(deliveryTick); });
}

stack.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') setExpanded(true); });
stack.addEventListener('pointerleave', () => { if (!pinnedOpen && document.activeElement !== stack) setExpanded(false); });
stack.addEventListener('focus', () => { if (stack.matches(':focus-visible')) setExpanded(true); });
stack.addEventListener('blur', () => { pinnedOpen = false; setExpanded(false); });
let stackTouch = false;
stack.addEventListener('pointerdown', e => { stackTouch = e.pointerType === 'touch'; });
stack.addEventListener('click', e => {
  if (phase !== 'ready' || !e.target.closest('.notification')) return;
  const touch = stackTouch || matchMedia('(hover: none), (max-width: 520px)').matches;
  if (touch && !pinnedOpen) { pinnedOpen = true; setExpanded(true); return; }
  exitIntro();
});
stack.addEventListener('keydown', e => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); exitIntro(); }
  if (e.key === 'Escape') { pinnedOpen = false; setExpanded(false); }
});

// ---------------- moving between scenes ----------------
async function continuePortfolio() {
  if (phase !== 'next' || !moment.canContinue()) return;
  const run = generation; setPhase('tornado-exit');
  nextScene.classList.add('moment-leaving');
  await moment.leave();
  if (run !== generation) return;
  hide(nextScene); nextScene.style.visibility = '';
  setPhase('projects'); dome.start();
}
function returnToMoment() {
  if (phase !== 'story' && phase !== 'projects') return;
  story.reset(); dome.stop(); moment.resume();
  show(nextScene); setPhase('next'); wheel.reset();
  nextScene.focus({ preventScroll: true });
}
async function continueFinal(force = false) {
  if (phase !== 'story' || (!force && !story.atEnd())) return;
  const run = generation; setPhase('projects-transition');
  await story.leave();
  if (run !== generation) return;
  setPhase('final'); finale.start();
}
async function continueStory() {
  if (phase !== 'projects') return;
  const run = generation; setPhase('portfolio-exit');
  await dome.leave();
  if (run !== generation) return;
  setPhase('story'); story.start();
}
function returnToPortfolioFromStory() { if (phase !== 'story') return; story.reset(); setPhase('projects'); dome.start(); }
function returnToTestimonials() { if (phase !== 'final') return; finale.reset(); setPhase('story'); story.resumeTestimonials(); wheel.reset(); }
async function openProject(slug, card) {
  if (phase !== 'projects' || !SLUGS.includes(slug)) return;
  if (CV && CV.still) { dispatchEvent(new CustomEvent('cv:go', { detail: `project/${slug}` })); return; }
  const run = generation; setPhase('case-transition');
  await dome.openProject(card);
  if (run !== generation) return;
  setPhase('case'); updateRoute(`project/${slug}`, true); cases.start(slug);
}
function closeProject() { if (phase !== 'case') return; cases.reset(); setPhase('projects'); dome.start(); }

document.querySelector('.opening-continue').addEventListener('click', exitIntro);
document.querySelector('.moment-continue').addEventListener('click', continuePortfolio);
document.querySelector('.projects-back').addEventListener('click', () => { if (phase === 'projects') returnToMoment(); });
document.querySelector('.projects-next').addEventListener('click', continueStory);
document.querySelector('.story-continue').addEventListener('click', () => continueFinal(true));
document.querySelectorAll('[data-project-link]').forEach(a => a.addEventListener('click', e => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.closest('.case-studies')) return;
  e.preventDefault(); menuNavigate(a.getAttribute('href'));
}));

// A deliberate scroll gesture (45px within a burst, after a 180ms pause) moves on; small scrolls never do.
const wheel = (() => {
  const s = { at: 0, distance: 0, armed: false };
  const unit = e => e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1;
  return {
    reset() { s.at = performance.now(); s.distance = 0; s.armed = false; },
    push(e, sign = 1) {
      const now = performance.now();
      if (now - s.at > 180) { s.distance = 0; s.armed = true; }
      s.at = now;
      if (!s.armed) return false;
      s.distance = Math.max(0, s.distance + sign * e.deltaY * unit(e));
      return s.distance > 45;
    }
  };
})();
addEventListener('wheel', e => {
  if (e.ctrlKey || menuOpen || (CV && CV.still)) return;
  const vertical = Math.abs(e.deltaY) > Math.abs(e.deltaX);
  if (phase === 'projects' || phase === 'case') return;
  if (phase === 'final') { if (e.deltaY < -25 && vertical) { e.preventDefault(); returnToTestimonials(); } return; }
  if (phase === 'story') {
    if (e.deltaY > 0 && vertical) {
      if (!story.atEnd()) { wheel.reset(); return; }
      e.preventDefault();
      if (wheel.push(e)) continueFinal();
      return;
    }
    if (storyRoot.scrollTop > 1 || e.deltaY >= 0 || !vertical) { wheel.reset(); return; }
    e.preventDefault();
    if (wheel.push(e, -1)) returnToPortfolioFromStory();
    return;
  }
  if (phase === 'next' && vertical) {
    e.preventDefault();
    if (!moment.canContinue()) { wheel.reset(); return; }
    if (wheel.push(e)) continuePortfolio();
    return;
  }
  if (!vertical) return;
  e.preventDefault();
  if (phase !== 'ready') { wheel.reset(); return; }
  if (wheel.push(e)) exitIntro();
}, { passive: false });

let touchY = null, touchAtEnd = false;
addEventListener('touchstart', e => {
  if (CV && CV.still) { touchY = null; return; }
  if (e.target.closest('.testimonials,.team-strip,dialog')) { touchY = null; return; }
  touchAtEnd = phase === 'story' && story.atEnd();
  touchY = ['ready', 'final', 'next'].includes(phase) || (phase === 'story' && (storyRoot.scrollTop <= 1 || touchAtEnd)) ? e.touches[0].clientY : null;
}, { passive: true });
addEventListener('touchend', e => {
  if (touchY === null) return;
  const dy = touchY - e.changedTouches[0].clientY;
  if (phase === 'final' && dy < -45) returnToTestimonials();
  else if (phase === 'story' && touchAtEnd && dy > 45) continueFinal();
  else if (phase === 'story' && dy < -45 && storyRoot.scrollTop <= 1) returnToPortfolioFromStory();
  else if (phase === 'ready' && dy > 45) exitIntro();
  touchY = null;
}, { passive: true });
addEventListener('keydown', e => {
  if (menuOpen || phase === 'projects' || phase === 'case' || (CV && CV.still)) return;
  const inControl = e.target.closest('button,a,input,textarea');
  if (phase === 'final' && ['ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); returnToTestimonials(); return; }
  if (phase === 'story') {
    if (story.atEnd() && ['ArrowDown', 'PageDown', ' '].includes(e.key) && !e.repeat && !inControl) { e.preventDefault(); continueFinal(); return; }
    if (storyRoot.scrollTop <= 1 && ['ArrowUp', 'PageUp'].includes(e.key) && !inControl) { e.preventDefault(); returnToPortfolioFromStory(); }
    return;
  }
  if (phase === 'next' && ['PageDown', 'End', ' '].includes(e.key) && !inControl) { e.preventDefault(); continuePortfolio(); return; }
  if (phase === 'ready' && ['ArrowDown', 'PageDown', 'End', ' '].includes(e.key) && !(e.key === ' ' && inControl)) { e.preventDefault(); exitIntro(); }
});

function syncMotion() {
  const still = paused || menuOpen;
  stage.dataset.motionPaused = String(still);
  moment.setPaused(still); story.setPaused(still); dome.setPaused(still); finale.setPaused(still); cases.setPaused(still);
  if (still || document.hidden || !['arriving', 'ready', 'exiting'].includes(phase)) video.pause();
  else video.play().catch(() => {});
}
reducedMotion.addEventListener('change', () => { paused = reducedMotion.matches; syncMotion(); });
document.addEventListener('visibilitychange', () => { tickAt = performance.now(); syncMotion(); });
addEventListener('resize', () => { if (phase !== 'exiting' && phase !== 'next') layout(); });
document.querySelector('.logo').addEventListener('click', e => { e.preventDefault(); if (stage.dataset.phase === 'loading' || stage.dataset.phase === 'entry') return; menuNavigate('/#/opening'); });

function openSection(route) {
  const entry = document.querySelector('.entry');
  entry.hidden = true; entry.inert = true;
  document.querySelector('.site-header').inert = false;
  if (route === 'opening') { replay(); return; }
  hide(opening); video.pause();
  if (route === 'moment') { setPhase('next'); show(nextScene); moment.start(); }
  else if (['approach', 'clients', 'testimonials'].includes(route)) { setPhase('story'); story.start({ approach: 0, clients: 2.28, testimonials: 3.335 }[route]); }
  else if (route === 'projects') { setPhase('projects'); dome.start(); }
  else if (route.startsWith('project/')) { setPhase('case'); updateRoute(route); cases.start(route.slice(8)); }
  else if (route === 'studio' || route === 'contact') { setPhase('final'); finale.start(); }
}
function menuNavigate(href) {
  const url = new URL(href, location.origin);
  if (url.origin !== location.origin) return false;
  const route = readRoute(url.hash, url.pathname);
  if (route === 'loader') return false;
  generation++; cancelAnimationFrame(deliveryFrame);
  moment.reset(); story.reset(); dome.reset(); finale.reset(); cases.reset();
  opening.getAnimations({ subtree: true }).forEach(a => a.cancel());
  hide(nextScene);
  if (CV && CV.still) { dispatchEvent(new CustomEvent('cv:go', { detail: route })); return true; }   // the canvas loads it
  if (CV) { /* preview: no address bar to update */ }
  else if (route.startsWith('project/')) history.pushState(null, '', url.pathname);
  openSection(route);
  if (route === 'contact') menu.openContact();
  return true;
}
if (!CV) addEventListener('popstate', () => menuNavigate(location.pathname + location.hash) || location.reload());

// ---------------- boot ----------------
document.documentElement.classList.add('experience-ready');
syncMotion();
const first = CV ? (CV.scene || 'loader') : readRoute(location.hash, location.pathname);
if (first === 'loader' || first === 'entry') runEntry({ stage, onEnter: async () => { moment.prepare(); replay(true); } });
else if (first === 'search') { openSection('studio'); menu.open(); }
else { openSection(first); if (first === 'contact') { if (!CV) history.replaceState(null, '', '/studio/'); menu.openContact(); } }
