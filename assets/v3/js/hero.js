// Hero + startups: project covers drift in a ring around the headline, gather
// into a turning carousel as you scroll, then lie down as a tilted wall beside
// the startups copy, and finally lift away.
import { t, lines, esc, thumb, mediaHTML, deal, COVERS, rng, clamp, lerp, span, ease, EDITING } from './content.js';

const D = Math.PI / 180;
// every card's transform has the same shape, so any two layouts can be blended
const tf = c => `translate3d(${c.x.toFixed(1)}px,${c.y.toFixed(1)}px,${c.z.toFixed(1)}px) rotateX(${c.a.toFixed(2)}deg) rotateY(${c.b.toFixed(2)}deg) rotateZ(${c.c.toFixed(2)}deg) translate3d(${c.u.toFixed(1)}px,${c.v.toFixed(1)}px,${c.w.toFixed(1)}px) rotateY(${c.d.toFixed(2)}deg) scale(${c.s.toFixed(3)})`;
const KEYS = ['x', 'y', 'z', 'a', 'b', 'c', 'u', 'v', 'w', 'd', 's'];
const mixT = (p, q, k) => { const o = {}; for (const key of KEYS) o[key] = lerp(p[key], q[key], k); return o; };

export function createHero(stage, { open, cards: withCards = true }) {
  const deck = stage.querySelector('.deck');
  const hero = stage.querySelector('.hero'), startups = stage.querySelector('.startups');

  // ---- copy ----
  hero.querySelectorAll('[data-cv]').forEach(el => {
    if (el.classList.contains('paren')) return;
    el.textContent = t(el.dataset.cv);
  });
  const word = t('scenes.hero.word');
  const paren = hero.querySelector('.paren'), track = hero.querySelector('.marquee-track');
  if (!word) paren.hidden = true;
  track.innerHTML = Array.from({ length: 6 }, () => `<span>${esc(word)}</span>`).join('');
  const title = startups.querySelector('.startups-title');
  title.innerHTML = lines('scenes.startups.title').map(l => l.split(/\s+/).map(w => `<span class="w">${esc(w)}</span>`).join(' ')).join('<br>');
  startups.querySelectorAll('.startups-copy').forEach(el => { el.textContent = t(el.dataset.cv); });
  const words = [...title.querySelectorAll('.w')];

  // ---- cards: covers first, then the rest of the work ----
  const small = innerWidth < 700;
  const N = withCards ? (small ? 22 : 36) : 0;
  let pool = [...COVERS, ...deal().filter(x => !COVERS.some(c => c.src === x.src))];
  if (!pool.length) pool = [{ src: '', slug: '', title: '' }];
  const cards = [];
  for (let i = 0; i < N; i++) {
    // the hero ring is all covers; the wall mixes in gallery pieces
    const item = i % 2 === 0 || pool.length <= COVERS.length ? COVERS[(i >> 1) % Math.max(1, COVERS.length)] || pool[i % pool.length] : pool[(COVERS.length + (i >> 1)) % pool.length];
    const el = document.createElement('a');
    el.className = 'card';
    const m = thumb(item.src, 's');
    if (m) el.innerHTML = mediaHTML(m); else { el.classList.add('blank'); el.textContent = item.title || ''; }
    if (item.slug) { el.href = `/projects/${item.slug}/`; el.dataset.projectLink = item.slug; el.setAttribute('aria-label', item.title); }
    el.tabIndex = -1;
    deck.append(el);
    const r = rng(i * 7919 + 13);
    cards.push({ el, r: Array.from({ length: 8 }, r), i });
  }
  if (deck) deck.addEventListener('click', e => {
    const a = e.target.closest('[data-project-link]'); if (!a || EDITING) return;
    e.preventDefault(); open(a.dataset.projectLink);
  });

  let vw = innerWidth, vh = innerHeight, cw = 140, ch = 180, wordW = 0;
  function layout() {
    vw = innerWidth; vh = innerHeight;
    cw = clamp(vw * .085, 74, 132); ch = cw * 1.3;
    if (deck) { deck.style.setProperty('--w', cw + 'px'); deck.style.setProperty('--h', ch + 'px'); }
    // the scrolling word shows one word at a time
    const probe = track.firstElementChild; wordW = probe ? probe.offsetWidth : 0;
    paren.style.setProperty('--word-w', Math.max(0, wordW - parseFloat(getComputedStyle(probe || track).paddingRight || 0)) + 'px');
    startups.style.setProperty('--title-h', title.offsetHeight + 'px');
    startups.style.setProperty('--p1-h', startups.querySelector('.startups-copy-1').offsetHeight + 'px');
  }

  // ---- the layouts ----
  function ring(k, time) {
    const [r1, r2, r3, r4, r5, r6, r7] = k.r;
    const a = k.i / N * Math.PI * 2 + time * .06 + r7 * .3;
    const rx = vw * (small ? .46 : .43) * (.8 + .4 * r1), ry = vh * .3 * (.8 + .4 * r2);
    return {
      x: Math.cos(a) * rx, y: Math.sin(a) * ry + vh * .09, z: -340 + r3 * 420,
      a: (r4 - .5) * 70 + Math.sin(time * .7 + k.i) * 12, b: (r5 - .5) * 100 + Math.sin(time * .45 + k.i * 1.7) * 38, c: (r6 - .5) * 70,
      u: 0, v: 0, w: 0, d: 0, s: .55 + .5 * r3
    };
  }
  function carousel(k, spin) {
    const th = k.i / N * 360 + spin;
    const R = Math.min(vw * .2, 330) * (small ? 1.25 : 1);
    return { x: 0, y: vh * .04, z: -60, a: -9, b: th, c: 0, u: 0, v: (k.r[0] - .5) * 18, w: R, d: 90, s: 1.12 };
  }
  function wall(k) {
    const cols = small ? 4 : 6, col = k.i % cols, row = Math.floor(k.i / cols), rows = Math.ceil(N / cols);
    const px = cw * 1.62, py = ch * 1.5;
    return {
      x: small ? 0 : -vw * .25, y: small ? -vh * .3 : vh * .03, z: -40, a: 50, b: 0, c: -31,
      u: (col - (cols - 1) / 2) * px + (row % 2 ? px * .18 : 0), v: (row - (rows - 1) / 2) * py, w: 0, d: 0, s: small ? 1.05 : 1.3
    };
  }

  let lastT = 0, ca = -1;
  function update(T, time, dt, tl) {
    const over = tl.over.start;
    // which parts of the story are on screen
    const deckOn = withCards && T < over + .8;
    if (withCards) deck.parentElement.style.visibility = deckOn ? '' : 'hidden';
    hero.classList.toggle('on', T < .9);
    startups.classList.toggle('on', T > 2.05 && T < over + .45);

    // hero copy lifts away as the cards gather
    const h = span(T, .12, .62);
    hero.style.opacity = 1 - h;
    hero.querySelector('.hero-title').style.transform = `translateY(${-h * 80}px)`;
    hero.querySelector('.hero-texts').style.transform = `translateY(${h * 40}px)`;
    // the word in brackets scrolls like a ticker
    if (wordW) track.style.transform = `translateX(${-((time * 34) % wordW)}px)`;

    // startups headline lights up word by word, the copy follows; all of it leaves together
    // (it comes up as the wall's frame closes beside it, and goes as the wall lets its cards go)
    const lit = span(T, 2.45, 3.1, v => v);
    words.forEach((w, j) => w.classList.toggle('lit', lit * words.length > j + .3));
    const out = span(T, over, over + .35);
    const inn = span(T, 2.15, 2.7);
    startups.style.opacity = inn * (1 - out);
    startups.style.transform = `translateY(${(1 - inn) * 40 - out * 60}px)`;
    startups.querySelectorAll('.startups-copy').forEach((p, j) => { p.style.opacity = span(T, 2.8 + j * .12, 3.15 + j * .12); });

    if (!deckOn) return;
    const p1 = span(T, .12, 1.18), p2 = span(T, 1.5, 2.3), p3 = clamp((T - over - .1) / .7);
    const spin = T * 70 + time * 9;
    // the wall is framed in the left half of the screen, then lets go as the cards lift
    const frame = small ? 0 : span(T, 1.7, 2.2) * (1 - span(T, over + .05, over + .3));
    deck.parentElement.style.clipPath = frame > 0 ? `inset(0 ${(frame * 47).toFixed(2)}vw 0 0)` : '';
    for (const k of cards) {
      let c = ring(k, time);
      if (p1 > 0) c = mixT(c, carousel(k, spin), ease(clamp(p1 * 1.15 - k.r[1] * .15)));
      if (p2 > 0) c = mixT(c, wall(k), ease(clamp(p2 * 1.2 - (k.i % 6) * .03)));
      let o = 1;
      if (p3 > 0) {
        const e = ease(clamp(p3 * 1.5 - k.r[2] * .5));
        c.y -= e * vh * 1.25; c.x -= e * vw * .18; c.z += e * 260; c.a -= e * 20;
        o = 1 - clamp(e * 1.4 - .4);
      }
      k.el.style.transform = tf(c);
      k.el.style.opacity = o;
    }
    // a little colour fringing while the cards move fast
    const v = dt > 0 ? Math.abs(T - lastT) / dt : 0; lastT = T;
    const next = Math.round(clamp((1 - p1) * 2.2 + v * 9, 0, 5) * 2) / 2;
    if (next !== ca) { ca = next; deck.style.setProperty('--ca', ca); }
  }
  return { layout, update };
}
