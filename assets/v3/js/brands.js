// "For brands who (don't) settle for small": the line rides across the screen
// through a fanned stack of project covers. Letters crossing the stack light up,
// letters arriving at the right edge tumble in.
import { t, esc, thumb, mediaHTML, COVERS, deal, clamp, span, EDITING, cvImg } from './content.js';

export function createBrands(stage, { open, stack: withStack = true }) {
  const root = stage.querySelector('.brands');
  const ride = root.querySelector('.brands-ride'), stack = root.querySelector('.brands-stack');
  const before = t('scenes.brands.before'), word = t('scenes.brands.word'), after = t('scenes.brands.after');
  const text = [before, word ? `(${word})` : '', after].filter(Boolean).join(' ');
  ride.innerHTML = [...text].map(ch => `<span class="ch">${esc(ch)}</span>`).join('');
  const chars = [...ride.children].map(el => ({ el, x: 0, w: 0, hit: false, tz: '' }));

  const pool = withStack ? [...COVERS, ...deal(2)].slice(0, 9) : [];
  stack.innerHTML = pool.map((p, i) => `<a class="scard" href="/projects/${esc(p.slug)}/" data-project-link="${esc(p.slug)}"${cvImg(p.slug, p.src)} tabindex="-1" aria-label="${esc(p.title)}">${mediaHTML(thumb(p.src, 'l'), p.title)}</a>`).join('');
  const cards = [...stack.children];
  stack.addEventListener('click', e => { const a = e.target.closest('[data-project-link]'); if (!a || EDITING) return; e.preventDefault(); open(a.dataset.projectLink); });

  let lineW = 0, vw = innerWidth, box = { l: 0, r: 0 };
  function layout() {
    vw = innerWidth;
    ride.style.transform = 'none';
    const r0 = ride.getBoundingClientRect();
    lineW = r0.width;
    chars.forEach(c => { const r = c.el.getBoundingClientRect(); c.x = r.left - r0.left; c.w = r.width; });
    // (the stack is the deck's when the cards are drawn in WebGL: its cards are as wide as min(230px, 17vw))
    const cw = cards[0] ? cards[0].offsetWidth : Math.min(230, vw * .17);
    box = { l: vw / 2 - cw * .62, r: vw / 2 + cw * .62 };
  }

  let B = { start: 9, end: 11 };
  function update(T, time, dt, tl) {
    B = tl;
    const on = T > B.start - .1 && T < B.end + .1;
    root.classList.toggle('on', on);
    if (!on) return;
    // the stack fans open as it arrives and closes up as it heads for the next scene
    const inn = span(T, B.start - .1, B.start + .45), out = span(T, B.end - .45, B.end + .05);
    const fan = inn * (1 - out * .7);
    cards.forEach((c, i) => {
      const m = i - (cards.length - 1) / 2;
      const x = m * 11 * fan - (c.offsetWidth / 2), y = -c.offsetHeight * .55 - Math.abs(m) * 2;
      c.style.transform = `translate3d(${x.toFixed(1)}px,${(y + (1 - inn) * innerHeight * .8 - out * innerHeight * .9).toFixed(1)}px,${(i * 2)}px) rotate(${(m * 4.2 * fan + Math.sin(time * .5 + i) * .6).toFixed(2)}deg)`;
    });
    root.style.opacity = 1;
    // the ride: from just off the right edge to just off the left
    const p = clamp((T - B.start) / (B.end - B.start));
    const x0 = vw * 1.02, x1 = -lineW - vw * .02;
    const off = x0 + (x1 - x0) * p;
    ride.style.transform = `translate3d(${off.toFixed(1)}px,0,0)`;
    for (const c of chars) {
      const sx = off + c.x + c.w / 2;
      const hit = sx > box.l && sx < box.r;
      if (hit !== c.hit && withStack) { c.hit = hit; c.el.classList.toggle('hit', hit); }
      const k = clamp((sx - vw * .8) / (vw * .2));
      const tz = k > 0 ? `translateY(${(k * .42).toFixed(3)}em) rotate(${(k * 16).toFixed(1)}deg)` : '';
      if (tz !== c.tz) { c.tz = tz; c.el.style.transform = tz; c.el.style.opacity = k > 0 ? (1 - k * .65).toFixed(2) : ''; }
    }
  }
  return { layout, update };
}
