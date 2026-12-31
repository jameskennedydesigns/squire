// Projects list: the names stack on the left, the active one in black behind an
// arrow. On the right, that project's pictures hang in a slowly turning field:
// a cluster around its cover (the one solid, slightly larger card) and a cloud
// of small pieces drifting through depth. Each project gets the same field.
import { t, esc, thumb, mediaHTML, WORK, rng, clamp, lerp, EDITING, imgSpec } from './content.js';
import { isDark, onTheme } from './theme.js';
// one arrow, drawn, for the list and its button alike: a typed arrow is a different width in every font and got cut off
const ARROW = '<svg viewBox="0 0 20 16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="miter"><path d="M0 8h18M11 1l7 7-7 7"/></svg>';

const CLUSTER = 11, DUST = 44;

export function createList(stage, { open, fields: withFields = true }) {
  const root = stage.querySelector('.work-list');
  const list = root.querySelector('.list-items'), host = root.querySelector('.fields');
  const ruler = root.querySelector('.list-ruler');
  const n = WORK.length;

  list.innerHTML = WORK.map((w, i) => `<li data-i="${i}"><a href="/projects/${esc(w.slug)}/" data-project-link="${esc(w.slug)}" data-cv-p="${esc(w.slug)}"><span class="arrow" aria-hidden="true">${ARROW}</span><span data-cv="@card:title">${esc(w.title)}</span></a></li>`).join('');
  const items = [...list.children];
  const openBtn = document.createElement('a');
  openBtn.className = 'field-open';
  root.append(openBtn);
  const label = t('scenes.list.open');
  openBtn.dataset.cv = 'scenes.list.open';

  root.addEventListener('click', e => {
    const a = e.target.closest('[data-project-link]'); if (!a || EDITING) return;
    e.preventDefault(); open(a.dataset.projectLink);
  });

  // ---- one field per project, built the first time it shows ----
  const fields = WORK.map((w, i) => ({ w, i, el: null, cards: [], act: 0, dir: 1 }));
  let fw = 600, fh = 800, unit = 1;
  function build(f) {
    const el = document.createElement('div');
    el.className = 'field';
    const pics = f.w.pics.length ? f.w.pics : [''];
    const r = rng(f.i * 104729 + 7);
    const add = (src, kind, j) => {
      const c = document.createElement(kind === 'lead' ? 'a' : 'div');
      c.className = 'fcard' + (kind === 'lead' ? ' lead' : '');
      const m = thumb(src, kind === 'dust' ? 's' : kind === 'lead' ? 'l' : 's');
      if (m) c.innerHTML = mediaHTML(m, kind === 'lead' ? f.w.title : '');
      else { c.classList.add('blank'); if (kind !== 'dust') c.textContent = kind === 'lead' ? f.w.title : ''; }
      if (EDITING) { const spec = imgSpec(f.w.slug, src); if (spec) { c.dataset.cvP = f.w.slug; c.dataset.cvImg = spec; } }
      if (kind === 'lead') { c.href = `/projects/${f.w.slug}/`; c.dataset.projectLink = f.w.slug; c.setAttribute('aria-label', f.w.title); c.tabIndex = -1; }
      el.append(c);
      // a resting place in the field: the lead sits forward in the middle
      const ang = r() * Math.PI * 2, rad = kind === 'cluster' ? .2 + r() * .8 : 1;
      const ratio = m && m.w && m.h ? clamp(m.h / m.w, .6, 1.5) : 1.3;
      return {
        el: c, kind, ratio,
        x: kind === 'lead' ? 0 : kind === 'cluster' ? Math.cos(ang) * rad : (r() - .5) * 2,
        y: kind === 'lead' ? 0 : kind === 'cluster' ? Math.sin(ang) * rad * 1.1 : (r() - .5) * 2,
        z: kind === 'lead' ? .55 : kind === 'cluster' ? (r() - .5) * 1.1 : (r() - .5) * 2,
        tilt: (r() - .5) * 14, turn: (r() - .5) * 30, size: kind === 'dust' ? .5 + r() * .8 : .8 + r() * .35, drift: r()
      };
    };
    f.cards.push(add(pics[0], 'lead', 0));
    for (let j = 0; j < CLUSTER; j++) f.cards.push(add(pics[(j + 1) % pics.length], 'cluster', j));
    for (let j = 0; j < DUST; j++) f.cards.push(add(pics[(j + 3) % pics.length], 'dust', j));
    f.el = el;
    host.append(el);
    sizeCards(f);
  }
  function sizeCards(f) {
    for (const c of f.cards) {
      const base = c.kind === 'lead' ? 168 : c.kind === 'cluster' ? 128 : 22;
      const w = base * unit * (c.kind === 'lead' ? 1 : c.size), h = w * (c.kind === 'dust' ? 1.25 : c.ratio);
      c.el.style.setProperty('--w', w.toFixed(1) + 'px'); c.el.style.setProperty('--h', h.toFixed(1) + 'px');
    }
  }
  function layout() {
    fw = host.clientWidth || innerWidth * .56; fh = host.clientHeight || innerHeight;
    unit = clamp(Math.min(fw / 800, fh / 900), .55, 1.25);
    fields.forEach(f => f.el && sizeCards(f));
    drawRuler(-1);
  }

  let current = -1;
  function setActive(k) {
    if (k === current) return;
    const prev = current; current = k;
    items.forEach((li, i) => {
      li.classList.toggle('active', i === k);
      const d = Math.abs(i - k);
    });
    tint(k);
    fields.forEach(f => { if (f.i === prev) f.dir = k > prev ? -1 : 1; if (f.i === k) f.dir = k > prev ? 1 : -1; });
    const w = WORK[k];
    if (w) { openBtn.href = `/projects/${w.slug}/`; openBtn.dataset.projectLink = w.slug; openBtn.innerHTML = `<span>${esc(label)}</span><span class="open-arrow" aria-hidden="true">${ARROW}</span><span class="sr-only"> ${esc(w.title)}</span>`; openBtn.hidden = !label; }
    drawRuler(k);
  }
  // the names further from the current one fade towards the page
  function tint(k) {
    const [near, far] = isDark() ? [[128, 128, 134], [54, 54, 58]] : [[161, 161, 166], [226, 226, 230]];
    items.forEach((li, i) => {
      const d = Math.abs(i - k);
      li.firstElementChild.style.setProperty('--c', d === 0 ? '' : `rgb(${near.map((v, j) => Math.round(lerp(v, far[j], clamp((d - 1) / 5)))).join(',')})`);
    });
  }
  onTheme(() => { tint(current); drawRuler(current); });
  function drawRuler(k) {
    const dpr = Math.min(2, devicePixelRatio || 1), W = 14, H = ruler.clientHeight || 600;
    ruler.width = W * dpr; ruler.height = H * dpr;
    const g = ruler.getContext('2d'); g.scale(dpr, dpr); g.clearRect(0, 0, W, H);
    const step = 6, total = Math.floor(H / step), at = k < 0 ? -99 : Math.round((k + .5) / Math.max(1, n) * total);
    for (let i = 0; i <= total; i++) {
      const d = Math.abs(i - at), long = i % 5 === 0;
      g.fillStyle = (isDark() ? ['#f5f5f7', '#8e8e93', '#3a3a3c'] : ['#1d1d1f', '#6e6e73', '#c7c7cc'])[d === 0 ? 0 : d < 3 ? 1 : 2];
      g.fillRect(0, i * step, d === 0 ? 14 : long ? 9 : 5, 1);
    }
  }

  let L = { start: 3.6, per: .8, end: 9 };
  function update(T, time, dt, tl) {
    L = tl;
    const on = T > L.start - .1 && T < L.end + .45;
    if (!withFields) root.style.setProperty('--field-click', on ? 'auto' : 'none');
    root.classList.toggle('on', on);
    if (!on) { fields.forEach(f => { f.act = 0; if (f.el) f.el.classList.remove('on'); }); current = -1; return; }
    // the list rises in, holds while you scroll through the projects, then leaves upward
    const inn = clamp((T - L.start) / .35), out = clamp((T - L.end) / .4);
    const y = (1 - inn) * innerHeight * .6 - out * innerHeight * .7;
    root.style.setProperty('--ly', y.toFixed(1) + 'px');
    root.style.opacity = Math.min(1, inn * 1.5) * (1 - out);
    // no name is shown as the current one once the carousel starts turning into the brands stack, whose cards are
    // every project's
    const k = L.release != null && T >= L.release ? -1 : clamp(Math.floor((T - L.start - .25) / L.per), 0, n - 1);
    setActive(k);
    const step = EDITING ? 1 : 1 - Math.exp(-dt * 3.2);
    for (const f of fields) {
      const want = f.i === k && withFields ? 1 : 0;
      if (want && !f.el) build(f);
      if (!f.el) continue;
      f.act += (want - f.act) * step;
      if (Math.abs(want - f.act) < .002) f.act = want;
      const vis = f.act > .002;
      f.el.classList.toggle('on', vis);
      if (vis) draw(f, time);
    }
  }
  function draw(f, time) {
    const a = f.act, gone = 1 - a, th = time * .16 + f.i;
    const cos = Math.cos(th), sin = Math.sin(th);
    const R = Math.min(fw, fh * 1.1) * .5;
    for (const c of f.cards) {
      let x, y, z, rot, o;
      if (c.kind === 'lead') {
        x = Math.sin(time * .4) * 10; y = Math.cos(time * .33) * 8; z = c.z * R * .6; rot = Math.sin(time * .3) * 6; o = 1;
      } else {
        const spread = c.kind === 'dust' ? 1 : .42;
        const lx = c.x * R * spread * (c.kind === 'dust' ? fw / R * .55 : 1), lz = c.z * R * (c.kind === 'dust' ? 1.2 : .7);
        x = lx * cos + lz * sin; z = -lx * sin + lz * cos;
        // small pieces drift upward through the frame
        y = c.kind === 'dust' ? ((((c.y + 1) / 2 - time * .012 * (.5 + c.drift)) % 1 + 1) % 1 * 2 - 1) * fh * .55 : c.y * R * .42;
        rot = th / Math.PI * 180 * .35 + c.turn;
        const depth = clamp((z / R + 1.2) / 2.4);
        o = c.kind === 'dust' ? .35 + depth * .4 : .5 + depth * .3;
      }
      // arriving fields come in from deep behind and gather; leaving ones rush past and fade
      const push = gone * gone;
      x *= 1 + push * 1.6; y *= 1 + push * 1.6;
      z += f.dir > 0 ? -push * 1400 : push * 900;
      k(c.el, x, y, z, rot, c.tilt, o * clamp(a * 1.6 - .1));
    }
  }
  const k = (el, x, y, z, ry, rz, o) => {
    el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,${z.toFixed(1)}px) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg)`;
    el.style.opacity = o.toFixed(3);
  };
  return { layout, update, count: n };
}
