// The cards, from the hero to the brands line, drawn on the WebGL stage (gl/stage.js).
//
//  hero      sheets come up out of the hole of a ring of light at the middle of the page, round its inner side and
//            fly out past the frame's edges, turning and bending like paper in the air; the pointer pushes them
//  gather    once you scroll the air stops: the sheets swirl into a turning carousel (a rolodex tipped towards you)
//  land      the carousel lets its cards go one at a time, each thrown onto a tilted wall where it settles like a
//            sheet of paper falling onto a table, swaying as it lands; the camera's lens lengthens onto the wall
//  stays     the wall, framed beside the startups copy, slides row against row
//  over      the wall's cards peel away; twelve of them fly into the first project's carousel
//  list      each project turns as a ring of twelve cards; the next project comes in as a wave of cards turning over
//  brands    the ring gathers into a stack in the middle that the line rides through
//
// Every card's bend and flutter also follows how fast it moves (paper), on top of the pose it is given.
import { createStage, E } from './gl/stage.js';
import { thumb, SHOWCASE, WORK, clamp, lerp, rng, isVideo, cardSize } from './content.js';
import { clipOf } from '../../v2/js/data.js';
import { onTheme } from './theme.js';

const PI = Math.PI, D = PI / 180;
// ---- quaternions [x, y, z, w] ----
const qm = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qa = (ax, ang) => { const s = Math.sin(ang / 2); return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(ang / 2)]; };
const qv = (q, v) => {
  const [x, y, z, w] = q;
  const tx = y * v[2] - z * v[1] + w * v[0], ty = z * v[0] - x * v[2] + w * v[1], tz = x * v[1] - y * v[0] + w * v[2];
  return [v[0] + 2 * (y * tz - z * ty), v[1] + 2 * (z * tx - x * tz), v[2] + 2 * (x * ty - y * tx)];
};
const qn = q => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; };
const qs = (a, b, t) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1; return qn([0, 1, 2, 3].map(i => a[i] * (1 - t) + b[i] * s * t)); };
const qi = q => [-q[0], -q[1], -q[2], q[3]];
// the turn that takes x, y, z to these three (orthonormal) ways
function qb(x, y, z) {
  const t = x[0] + y[1] + z[2];
  if (t > 0) { const s = .5 / Math.sqrt(t + 1); return [(y[2] - z[1]) * s, (z[0] - x[2]) * s, (x[1] - y[0]) * s, .25 / s]; }
  if (x[0] > y[1] && x[0] > z[2]) { const s = 2 * Math.sqrt(1 + x[0] - y[1] - z[2]); return [.25 * s, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
  if (y[1] > z[2]) { const s = 2 * Math.sqrt(1 + y[1] - x[0] - z[2]); return [(y[0] + x[1]) / s, .25 * s, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
  const s = 2 * Math.sqrt(1 + z[2] - x[0] - y[1]); return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, .25 * s, (x[1] - y[0]) / s];
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const ID = [0, 0, 0, 1], X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
// ---- easings ----
const sm = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const quint = v => { v = clamp(v); return v * v * v * (v * (6 * v - 15) + 10); };
const sept = v => { v = clamp(v); return v ** 4 * (35 - 84 * v + 70 * v * v - 20 * v ** 3); };
const inout = v => { v = clamp(v); return v < .5 ? 4 * v * v * v : 1 - (-2 * v + 2) ** 3 / 2; };
const ramp = e => e * e * e - e * e * e * e / 2;
const endVel = e => { e = clamp(e); return -4 * e ** 3 + 7 * e ** 4 - 3 * e ** 5; };
// quintic Hermite: from a with velocity v and acceleration c to b, at rest there
const hq = (a, v, c, b, i) => { i = clamp(i); const i2 = i * i, i3 = i2 * i, i4 = i3 * i, i5 = i4 * i; return a * (1 - 10 * i3 + 15 * i4 - 6 * i5) + v * (i - 6 * i3 + 8 * i4 - 3 * i5) + c * (.5 * i2 - 1.5 * i3 + 1.5 * i4 - .5 * i5) + b * (10 * i3 - 15 * i4 + 6 * i5); };
// cubic Hermite
const hc = (p0, m0, p1, m1, i) => { const a = i * i, b = a * i; return (2 * b - 3 * a + 1) * p0 + (b - 2 * a + i) * m0 + (3 * a - 2 * b) * p1 + (b - a) * m1; };
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));

// ---- the hero's sheets, as they come out of the ring ----
const GOLD = PI * (3 - Math.sqrt(5)), NEAR = [.7, 1.2], OUT = 50 * D, I = .55;
const Pw = .6, Pr = .35, Ci = (1.35 ** Pw) - Pr ** Pw;
const wi = e => ((e + Pr) ** Pw - Pr ** Pw) / Ci;
const Ti = e => (e * Ci + Pr ** Pw) ** (1 / Pw) - Pr;
const Ei = e => e - 2 * (1 - Math.exp(-e / 2));
const Di = e => { let a = 0, b = e + 2; for (let k = 0; k < 40; k++) { const m = (a + b) / 2; if (Ei(m) < e) a = m; else b = m; } return (a + b) / 2; };
const ringTop = E - E / I;           // the depth of the ring's top: seen .55 times its size
const seen = z => E / (E - z);       // how large a thing at depth z is seen

// the paper: how a card bends and flutters with the way it moves through the air
const PAPER = { full: 2400, bend: 1.1, flutter: .05, takes: 10, lets: 5, swing: 4 };
function spring(x, v, goal, dt) {
  const k = Math.abs(goal) > Math.abs(x) ? PAPER.takes : PAPER.lets;
  const a = x - goal, o = v + k * a, s = Math.exp(-k * dt);
  return [goal + (a + o * dt) * s, (v - k * o * dt) * s];
}

export function createDeck(stageEl, { open, still = false }) {
  const view = stageEl.querySelector('.deck-view');
  const canvas = document.createElement('canvas');
  canvas.className = 'deck-gl';
  const S = createStage(canvas, { still });
  if (!S) return null;
  view.querySelector('.deck')?.remove();
  view.append(canvas);
  view.classList.add('gl');

  // ---- pictures ----
  const srcOf = new WeakMap();      // which file each picture came from (the Site Editor replaces it by its slot)
  const picOf = (src, size = 's', moving = false) => {
    const m = thumb(src, size);
    if (!m) return { pic: null, aspect: .75 };
    const vid = moving && isVideo(src) ? (clipOf(src) || src) : '';
    const pic = vid ? S.picture(vid, true, m.video ? m.poster || '' : m.url) : S.picture(m.url, m.video, m.poster || '');
    if (pic && typeof pic === 'object') srcOf.set(pic, src);
    return { pic, aspect: m.w && m.h ? m.w / m.h : .75 };
  };
  // The hero's sheets come in the showcase's order, every picture once (the covers first): the sheets in the air at any
  // one time are always different pictures. The wall is filled from the same pictures, so a picture on the wall is
  // never one that landed there too.
  const pool = SHOWCASE.length ? SHOWCASE : [{ src: '', slug: '', title: '' }];
  // a clip plays on its sheet, on the wall and in the carousels alike (its still shows until it has a frame): the
  // renderer plays only the clips on cards big enough to see on the screen
  const heroPool = pool.map(it => ({ ...it, ...picOf(it.src, 's', true) }));
  // a project with no pictures yet gets cards with its name set on them
  const titled = [];
  function titleCards(w, n = 4) {
    return Array.from({ length: n }, (_, j) => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 512;
      const card = { src: '', slug: w.slug, pic: S.drawn(cv, .75), aspect: .75 };
      const draw = () => {
        const g = cv.getContext('2d'), dark = j % 2 === 0;
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.fillStyle = dark ? '#111113' : '#e9e9ec'; g.fillRect(0, 0, 512, 512);
        g.setTransform(1, 0, 0, .75, 0, 0); // laid out on a 512 x 683 card
        const fg = dark ? '#f5f5f7' : '#111113', font = getComputedStyle(document.body).fontFamily || 'sans-serif';
        g.fillStyle = fg; g.textBaseline = 'alphabetic';
        if (j % 4 < 2) {
          let size = 120; g.font = `500 ${size}px ${font}`;
          while (g.measureText(w.title).width > 432 && size > 30) { size -= 4; g.font = `500 ${size}px ${font}`; }
          g.fillText(w.title, 40, 683 - 56);
        } else {
          let size = 300; g.font = `500 ${size}px ${font}`;
          const ch = (w.title || '?').slice(0, 1);
          g.fillText(ch, 40, 683 * .62);
          g.font = `500 26px ${font}`; g.fillText(w.title, 40, 683 - 50);
        }
        g.globalAlpha = .55; g.font = `500 22px ${font}`;
        g.fillText(w.year || '', 40, 64);
        if (n > 1) g.fillText(String(j + 1).padStart(2, '0') + ' / ' + String(n).padStart(2, '0'), 512 - 40 - g.measureText('00 / 00').width, 64);
        g.globalAlpha = 1;
        card.pic.paint();
      };
      draw(); titled.push(draw);
      return card;
    });
  }
  document.fonts?.ready.then(() => titled.forEach(d => d()));
  // the projects' carousels: twelve cards round a ring (laid out below)
  const RING = { count: 12, fill: .7, wide: .94, high: .9, tip: 12 * D, roll: 8 * D, round: 16, B: 1000 };
  // A project's carousel: its first twelve pictures (its strongest, as ordered on the case study), each once. A project
  // with fewer than twelve gets cards with its name set on them in the spaces, spread round the ring, rather than a
  // picture twice or another project's work.
  const ringPics = WORK.map(w => {
    const real = w.pics.slice(0, RING.count).map(src => ({ src, slug: w.slug, ...picOf(src, 'l', true) }));
    if (!real.length) return titleCards(w);
    const gaps = RING.count - real.length;
    if (gaps <= 0) return real;
    const names = titleCards(w, gaps), at = new Set(names.map((_, i) => Math.floor((i + .5) * RING.count / gaps)));
    const out = [];
    for (let j = 0, r = 0, n = 0; j < RING.count; j++) out.push(at.has(j) && n < names.length ? names[n++] : real[r++] || names[n++]);
    return out;
  });
  const stackPool = pool.slice(0, 9).map(it => ({ ...it, ...picOf(it.src, 'l') }));
  const firstRing = new Set((ringPics[0] || []).map(r => r.src).filter(Boolean));

  // ---- the frame ----
  let W = innerWidth, H = innerHeight, small = W < 700, vi = 1, R = 200, A = 70, M = 325;
  let box = [0, 0, W * .49, H], field = [W * .44, 0, W, H];
  function measureField() {
    const f = stageEl.querySelector('.fields');
    if (f && f.offsetWidth) { const r = f.getBoundingClientRect(), s = stageEl.getBoundingClientRect(); field = [r.left - s.left, r.top - s.top, r.right - s.left, r.bottom - s.top]; }
    else field = small ? [0, H * .4, W, H] : [W * .44, 0, W, H];
  }

  // ======== the hero ========
  const rails = new Map();
  function rail(n) {
    let r = rails.get(n);
    if (r) return r;
    const rnd = rng(Math.imul(n + 1, 2654435761) >>> 0);
    const it = heroPool[n % heroPool.length];
    const phi = n * GOLD + (rnd() * 2 - 1) * .1;
    const near = lerp(NEAR[0], NEAR[1], rnd());
    const asp = it.aspect, h = (asp >= 1 ? M / asp : M) / 2;
    const w = asp >= 1 ? M : M * asp;
    const Rw = R / I, Aw = A / I;
    const from = -h - .1 * Aw, off = Aw * (PI - OUT) + h;
    const ex = tubeAt(off, Rw, Aw);
    const zExit = ringTop - Aw + ex.h;
    const edge = Math.min(W / 2 / Math.max(1e-9, Math.abs(Math.cos(phi))), H / 2 / Math.max(1e-9, Math.abs(Math.sin(phi))));
    const exit = edge + M * near * .8;
    const reach = Math.hypot(W, H) / 2 + M * NEAR[1] * .8;
    const len = I * (off - from);
    const heading = [Math.cos(phi), Math.sin(phi)];
    const side = [-heading[1], heading[0], 0];
    // as it leaves the tube: its picture's top outward, leaning out with the tube's outer side
    const roll = phi - PI / 2;
    const leaves = qm(qa(side, PI / 2 - OUT), qa(Z, roll));
    // its own way of tumbling once it is free
    const t1 = rnd() * PI * 2, ax1 = [Math.cos(t1), Math.sin(t1), 0];
    r = {
      n, it, phi, near, w, h: h * 2, Rw, Aw, from, off, rho: ex.rho, z: zExit, exit, reach, heading, roll, leaves,
      freeAt: Di(10 * Ti(len / reach)), life: Di(10 * Ti((len + exit - ex.rho * seen(zExit)) / reach)),
      tumble: { ax1, rate: (rnd() < .5 ? -1 : 1) * (.35 + rnd() * .8), wob: .12 + rnd() * .2, ph: rnd() * 6.28, spin: (rnd() - .5) * .9, sx: (rnd() - .5) * 2, sy: (rnd() - .5) * 2 },
      phase: rnd() * PI * 2
    };
    rails.set(n, r);
    return r;
  }
  function tubeAt(s, Rw, Aw) {
    if (s < 0) return { rho: Rw - Aw, h: s, along: 0, up: 1 };
    const room = Aw * (PI - OUT), t = PI - Math.min(s, room) / Aw, past = Math.max(0, s - room);
    return { rho: Rw + Aw * Math.cos(t) + past * Math.sin(t), h: Aw * Math.sin(t) - past * Math.cos(t) };
  }
  // where a sheet is, tau seconds after it was born
  function sheetAt(r, tau) {
    const dist = r.reach * wi(Ei(clamp(tau, 0, r.life)) / 10);
    const a0 = I * (r.off - r.from), s = r.from + dist / I;
    let rho, u, wrapped = tau < r.freeAt;
    if (wrapped) { const e = tubeAt(s, r.Rw, r.Aw); rho = e.rho; u = ringTop - r.Aw + e.h; }
    else {
      const left = r.exit - r.rho * seen(r.z), i = clamp((dist - a0) / left);
      const lE = r.exit / r.near, dE = E - E / r.near, f = Math.hypot(lE - r.rho, dE - r.z);
      rho = hc(r.rho, Math.sin(OUT) * f, lE, lE - r.rho, i);
      u = hc(r.z, -Math.cos(OUT) * f, dE, dE - r.z, i);
    }
    return { rho, u, s, wrapped, toward: wrapped ? 0 : sm(r.freeAt, r.freeAt + .4, tau) };
  }
  const hero = { time: 0, clock: 0, next: 0, idx: 0, sheets: [], count: 22, every: 1 };
  function heroReset() {
    rails.clear();
    let life = 0; for (let k = 0; k < 64; k++) life += rail(k).life;
    hero.every = life / 64 / hero.count;
    rails.clear();
  }
  function heroStep(dt, pace) {
    const k = 1 + 5 * (1 - sm(0, 2.5, hero.clock));
    const step = dt * pace;
    hero.time += step * k; hero.clock += step;
    while (hero.time >= hero.next) {
      hero.sheets.push({ n: hero.idx++, born: hero.next, off: [0, 0], ov: [0, 0], felt: [0, 0], thrown: 0, curl: PI / 2 });
      hero.next += hero.next < 2.6 ? hero.every / 1.8 : hero.every;
    }
    hero.sheets = hero.sheets.filter(s => hero.time - s.born < rail(s.n).life);
  }
  // the pointer pushes the sheets it passes
  const ptr = { x: -1e4, y: -1e4, vx: 0, vy: 0, active: false, trail: [], last: 0 };
  function push(dt) {
    if (!(dt > 0)) return;
    const rad = Math.max(190, .42 * Math.min(W, H)), ring = R + A, w0 = 2 * PI / 1.15;
    for (const s of hero.sheets) {
      const r = rail(s.n), at = sheetAt(r, hero.time - s.born), m = seen(at.u);
      const cx = W / 2 + at.rho * m * r.heading[0] + s.off[0], cy = H / 2 - at.rho * m * r.heading[1] + s.off[1];
      let fx = 0, fy = 0;
      if (ptr.active) {
        const dx = cx - ptr.x, dy = cy - ptr.y, d = Math.hypot(dx, dy);
        if (d < rad) {
          const o = (1 - (d / rad) ** 2) ** 2, sp = Math.hypot(ptr.vx, ptr.vy), c = Math.min(sp, 2000);
          const ux = d > .001 ? dx / d : 0, uy = d > .001 ? dy / d : 0, k = sp > 0 ? c / sp * 4.8 : 0;
          const feel = .08 + .92 * sm(.35 * ring, 1.45 * ring, at.rho * m);
          fx = o * (ux * (1950 + 4.4 * c) + ptr.vx * k) * feel; fy = o * (uy * (1950 + 4.4 * c) + ptr.vy * k) * feel;
        }
      }
      const e = 1 - Math.exp(-dt * 8);
      s.felt[0] += (fx - s.felt[0]) * e; s.felt[1] += (fy - s.felt[1]) * e;
      for (let j = 0; j < 2; j++) {
        const v = (s.ov[j] + (s.felt[j] - w0 * w0 * s.off[j]) * dt) / (1 + 2 * .56 * w0 * dt);
        s.ov[j] = clamp(v, -1e5, 1e5); s.off[j] += s.ov[j] * dt;
      }
      const sp = Math.hypot(...s.ov), shake = sm(0, 520, Math.hypot(sp, .6 * w0 * Math.hypot(...s.off))) * sm(0, .6, hero.time - s.born - r.freeAt);
      s.thrown += (shake - s.thrown) * (1 - Math.exp(-dt * (shake > s.thrown ? 6 : 2.5)));
      if (sp > 70) s.curl += Math.atan(Math.tan(Math.atan2(-s.ov[1], s.ov[0]) - r.roll - s.curl)) * (1 - Math.exp(-dt * 3));
    }
  }
  function sheetPose(s) {
    const r = rail(s.n), tau = hero.time - s.born, at = sheetAt(r, tau), m = seen(at.u);
    const pushed = [s.off[0] / m, -s.off[1] / m];
    const pos = [at.rho * r.heading[0] + pushed[0], at.rho * r.heading[1] + pushed[1], at.u];
    const base = { key: 'h' + s.n, pic: r.it.pic, slug: r.it.slug, w: r.w, h: r.h, corner: .03, alpha: 1, shade: .35 };
    const tube = { toward: at.toward, along: at.s, roll: r.roll, heading: r.heading, pushed };
    if (at.wrapped) return { ...base, at: pos, q: r.leaves, bend: 0, axis: 0, flutter: 0, phase: r.phase + hero.time * 9, tube };
    // free: it tumbles slowly through the air, pressed into a curve as it meets it
    const c = clamp((tau - r.freeAt) / Math.max(.01, r.life - r.freeAt)), tb = r.tumble;
    const a1 = tb.rate * c + tb.wob * Math.sin(2 * PI * 1.3 * c + tb.ph);
    const q = qm(r.leaves, qm(qa(tb.ax1, a1), qa(Z, tb.spin * c)));
    const press = Math.sin(2 * a1 + tb.ph) * Math.min(1, c * 4);
    const slip = 38 * vi * sm(0, .5, c);
    pos[0] += tb.sx * slip / m * Math.sin(PI * c); pos[1] += tb.sy * slip / m * Math.sin(PI * c);
    return { ...base, at: pos, q, bend: .45 * press * (1 - s.thrown) + 1.5 * s.thrown, axis: s.curl, flutter: .03 + .015 * Math.abs(Math.sin(a1)) + .05 * s.thrown, phase: r.phase + hero.time * 9, tube };
  }

  // ======== the wall ========
  const WALL = { lens: 2, twist: 35 * D, tilt: 53 * D, roll: -6 * D, size: .3, shape: Math.SQRT1_2, gap: .14, corner: .05, slide: 240 };
  const wallTurn = qm(qa(Z, WALL.roll), qm(qa(X, -WALL.tilt), qa(Z, WALL.twist)));
  const wallMid = [0, 0, E - WALL.lens * E];
  let wall = null;
  function buildWall() {
    const bw = box[2] - box[0], bh = box[3] - box[1];
    const size = WALL.size * Math.sqrt(bw * bh), pitch = size * WALL.shape * (1 + WALL.gap), rise = size + size * WALL.shape * WALL.gap;
    const nrm = qv(wallTurn, Z), ux = qv(wallTurn, X), uy = qv(wallTurn, Y), f = WALL.lens * E;
    // the box's corners seen on the wall's plane
    const onPlane = (sx, sy) => {
      const d = [sx / f, -sy / f, -1], o = [0, 0, E];
      const t = dot(nrm, add(wallMid, o, -1)) / dot(nrm, d);
      const p = add(add(o, d, t), wallMid, -1);
      return [dot(p, ux), dot(p, uy)];
    };
    const poly = [[-bw / 2, -bh / 2], [bw / 2, -bh / 2], [bw / 2, bh / 2], [-bw / 2, bh / 2]].map(([x, y]) => onPlane(x, y));
    const ys = poly.map(p => p[1]);
    const across = y => {
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < 4; i++) {
        const [ax, ay] = poly[i], [bx, by] = poly[(i + 1) % 4];
        if ((ay - y) * (by - y) > 0 || ay === by) continue;
        const x = ax + (y - ay) / (by - ay) * (bx - ax); lo = Math.min(lo, x); hi = Math.max(hi, x);
      }
      return lo <= hi ? [lo, hi] : null;
    };
    const rows = [], slots = [];
    for (let r = Math.ceil((Math.min(...ys) - size / 2) / rise); r * rise < Math.max(...ys) + size / 2; r++) {
      const y = r * rise; let lo = Infinity, hi = -Infinity;
      for (const yy of [y - size / 2, y, y + size / 2]) { const s = across(yy); if (s) { lo = Math.min(lo, s[0]); hi = Math.max(hi, s[1]); } }
      for (const [x, py] of poly) if (Math.abs(py - y) <= size / 2) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
      if (lo > hi) continue;
      const count = Math.ceil((hi - lo + 2 * pitch) / pitch), row = rows.length;
      rows.push({ r, middle: (lo + hi) / 2, length: count * pitch, count, way: ((r % 2) + 2) % 2 ? -1 : 1 });
      for (let k = 0; k < count; k++) slots.push({ row, k, item: heroPool[0] });
    }
    wall = { size, pitch, rise, rows, slots, w: size * WALL.shape, h: size };
    fillWall(slots.map((_, i) => i), new Set());
  }
  // Pictures for the given slots, each a different one and none of those in use: the slots that show (now, or once
  // the rows slide) take the showcase's first pictures, nearest the middle of the frame first; only slots that never
  // come into view would take a picture again, and only if there were more slots than pictures.
  function fillWall(idx, used) {
    const cam = wallCam(1), mid = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2];
    const score = i => {
      const s = S.project(slotAt(i, .5), cam);
      return (slotSeen(i, 0) || slotSeen(i, 1) ? 0 : 1e9) + Math.hypot(s[0] - mid[0], s[1] - mid[1]);
    };
    const order = idx.map(i => [i, score(i)]).sort((a, b) => a[1] - b[1]).map(a => a[0]);
    // the first project's carousel pictures are kept for its carousel: the wall turns into it
    const free = heroPool.filter(it => !used.has(it.pic) && !firstRing.has(it.src));
    const from = free.length ? free : heroPool;
    order.forEach((i, k) => { wall.slots[i].item = from[k % from.length]; });
  }
  function slotAt(i, slide) {
    const sl = wall.slots[i], row = wall.rows[sl.row];
    const v = sl.k * wall.pitch + row.way * WALL.slide * slide, L = row.length;
    const x = row.middle + (((v + L / 2) % L) + L) % L - L / 2;
    return add(wallMid, qv(wallTurn, [x, row.r * wall.rise, 0]));
  }
  const wallPose = (i, slide) => ({ at: slotAt(i, slide), q: wallTurn, w: wall.w, h: wall.h, corner: WALL.corner });
  // is a slot inside the box, seen through the landed lens
  function slotSeen(i, slide) {
    const p = slotAt(i, slide), cam = wallCam(1), s = S.project(p, cam);
    const pad = wall.size * .6;
    return s[0] > box[0] - pad && s[0] < box[2] + pad && s[1] > box[1] - pad && s[1] < box[3] + pad;
  }
  const boxMiddle = () => [(box[0] + box[2]) / 2 - W / 2, (box[1] + box[3]) / 2 - H / 2];
  const wallCam = t => { const m = boxMiddle(); return { zoom: 1 + (WALL.lens - 1) * t, x: m[0] * t, y: m[1] * t }; };

  // ======== the carousel the sheets gather into ========
  const HERO = { freeze: [0, .04], lens: [0, .2], carousel: [.04, .34], land: [.42, .94], fly: .16, mask: [.7, .97] };
  const LETS = HERO.land[1] - HERO.fly;
  const GATHER = { turns: .5, comes: .13, still: .01, slides: 8, ramp: .2 };
  let gather = null;
  function buildGather() {
    const u = Math.max(2, wall.slots.filter((_, i) => slotSeen(i, 0)).length);
    const radius = Math.min(.4 * W, .32 * H, E / 2.6);
    const axis = qv(qa(X, 22 * D), Y), front = qv(qa(X, 22 * D), Z), side = X;
    const t = 2 * PI / u, [n0, n1] = HERO.carousel, a = n1;
    const o = (LETS - a) / (u - 1 + GATHER.slides), s = GATHER.slides * o, c = a + s, l = t / o;
    const r0 = GATHER.ramp * (n1 - n0), d = 2 * PI * GATHER.turns / (n1 - n0 - r0 / 2);
    const turn = e => {
      if (e <= n0) return 0;
      if (e <= n0 + r0) return d * r0 * ramp((e - n0) / r0);
      let v = d * (r0 / 2 + Math.min(e, n1) - n0 - r0);
      if (e <= n1) return v;
      v += d * (Math.min(e, c) - n1) + (l - d) * s * ramp(Math.min(1, (e - n1) / s));
      if (e <= c) return v;
      v += l * (Math.min(e, LETS) - c);
      if (e <= LETS) return v;
      const i = Math.min(1, (e - LETS) / s);
      return v + l * s * (i - ramp(i));
    };
    const pace = e => (turn(e + 1e-5) - turn(e - 1e-5)) / 2e-5;
    const times = Array.from({ length: u }, (_, i) => n0 + GATHER.still + (n1 - GATHER.comes - n0 - GATHER.still) * i / Math.max(1, u - 1));
    // which card leaves when: the one at the gate (the carousel's right side) as its turn comes
    const gate = Math.round((PI / 2 - turn(c)) / t);
    const slides = Array(u), lets = Array(u), order = [];
    for (let k = 0; k < u; k++) { const j = ((gate - k) % u + u) % u; slides[j] = a + k * o; lets[j] = c + k * o; order.push(j); }
    gather = { u, radius, axis, front, side, t, turn, pace, times, slides, lets, order, fin: .5 * radius, lands: Array(u).fill(-1), src: [], key: [] };
    // the wall's slots, nearest the gate first, for the cards in the order they leave
    const gateAt = S.project(add(ringPos(gather, gate * t + turn(c), .75 * radius), [0, 0, 0]), { zoom: 1, x: 0, y: 0 });
    const seenSlots = wall.slots.map((_, i) => i).filter(i => slotSeen(i, 0));
    const camL = wallCam(1);
    seenSlots.sort((p, q) => { const a1 = S.project(slotAt(p, 0), camL), b1 = S.project(slotAt(q, 0), camL); return Math.hypot(a1[0] - gateAt[0], a1[1] - gateAt[1]) - Math.hypot(b1[0] - gateAt[0], b1[1] - gateAt[1]); });
    order.forEach((j, k) => { gather.lands[j] = seenSlots[k] ?? -1; });
    gather.rest = wall.slots.map((_, i) => i).filter(i => !gather.lands.includes(i));
  }
  const ringDir = (g, ang) => add(g.front.map(v => v * Math.cos(ang)), g.side.map(v => v * Math.sin(ang)));
  const ringPos = (g, ang, out, up = 0) => add(ringDir(g, ang).map(v => v * out), g.axis, up);
  const finQ = (g, ang) => { const r = ringDir(g, ang); return qb(r, g.axis, cross(r, g.axis)); };
  // the cards that come to the carousel: the sheets as they stopped, then more from just past the frame
  function cast() {
    const g = gather, live = hero.sheets.filter(s => { const r = rail(s.n), a = sheetAt(r, hero.time - s.born); return !a.wrapped || a.s + r.h / 2 > 0; }).sort((a, b) => a.n - b.n);
    g.src = []; g.key = [];
    for (let j = 0; j < g.u; j++) {
      const s = live[j];
      if (s) { g.src.push(sheetPose(s)); g.key.push('h' + s.n); continue; }
      const it = heroPool[(hero.idx + j) % heroPool.length];
      const ang = j * g.t + g.turn(g.times[j] + GATHER.comes);
      const dir = ringDir(g, ang), sx = dir[0], sy = dir[1] || 1e-3, l = Math.hypot(sx, sy) || 1;
      const edge = Math.min(W / 2 / Math.max(1e-6, Math.abs(sx / l)), H / 2 / Math.max(1e-6, Math.abs(sy / l))) + M * .9;
      const w = it.aspect >= 1 ? M : M * it.aspect, h = it.aspect >= 1 ? M / it.aspect : M;
      g.src.push({ key: 'd' + j, pic: it.pic, slug: it.slug, at: [sx / l * edge, sy / l * edge, 0], q: qm(qa(Z, Math.atan2(sy, sx) - PI / 2), qa(X, -.4)), w, h, bend: .2, axis: 0, flutter: .03, phase: j, corner: .03, alpha: 1 });
      g.key.push('d' + j);
    }
    // A card that lands showing one of the first project's carousel pictures lands on one of the slots that fly into
    // that carousel, so the picture goes on into the carousel and is never on the wall and in the carousel at once.
    const flyers = new Set(pickRing(1).slice(0, RING.count));
    const ringy = j => firstRing.has(srcOf.get(g.src[j].pic));
    for (let j = 0; j < g.u; j++) {
      if (!ringy(j) || g.lands[j] < 0 || flyers.has(g.lands[j])) continue;
      const k = [...Array(g.u).keys()].find(k => !ringy(k) && flyers.has(g.lands[k]));
      if (k !== undefined) [g.lands[j], g.lands[k]] = [g.lands[k], g.lands[j]];
    }
    // the wall's other slots: pictures that are on none of the cards landing on it
    fillWall(g.rest, new Set(g.src.map(c => c.pic)));
  }
  let castAt = -1;
  // a card of the carousel, as it is at progress p
  function carouselCard(j, p) {
    const g = gather, src = g.src[j], fin = g.fin, asp = src.w / src.h;
    const finDims = { w: fin, h: fin / .75 };
    const slotAng = p2 => j * g.t + g.turn(p2);
    const card = { key: g.key[j], pic: src.pic, slug: src.slug, alpha: 1, corner: .04, flutter: 0, phase: src.phase || 0 };
    const set = g.times[j], seat = set + GATHER.comes;
    if (p <= set) return { ...src, key: card.key };
    if (p < seat) {
      const i = (p - set) / GATHER.comes;
      // round the carousel's axis from where it was to its place, arriving at the carousel's own pace
      const rel = add(src.at, [0, 0, 0]);
      const a0r = Math.atan2(dot(rel, g.side), dot(rel, g.front));
      const out0 = Math.hypot(dot(rel, g.side), dot(rel, g.front)), up0 = dot(rel, g.axis);
      const aSeat = slotAng(seat), a0 = a0r + 2 * PI * Math.round((aSeat - a0r) / (2 * PI));
      const ang = a0 + (aSeat - a0) * quint(i) + g.pace(seat) * GATHER.comes * endVel(i);
      const pos = ringPos(g, ang, lerp(out0, .75 * g.radius, sept(i)), lerp(up0, 0, sept(i)));
      const tube = src.tube && src.tube.toward < 1 ? { ...src.tube, toward: lerp(src.tube.toward, 1, sept(i)) } : null;
      return { ...card, at: pos, q: qs(src.q, finQ(g, ang), sept(i)), w: lerp(src.w, finDims.w, sept(i)), h: lerp(src.h, finDims.h, sept(i)), bend: lerp(src.bend || 0, 0, i), axis: src.axis || 0, tube };
    }
    const sl = g.slides[j], lt = g.lets[j], ang = slotAng(Math.min(p, lt));
    if (p <= sl || g.lands[j] < 0) return { ...card, at: ringPos(g, ang, .75 * g.radius), q: finQ(g, ang), ...finDims, bend: 0, axis: 0 };
    const rim = g.radius + fin / 2 + 14;
    if (p < lt) {
      const k = quint((p - sl) / (lt - sl));
      return { ...card, at: ringPos(g, ang, lerp(.75 * g.radius, rim, k)), q: finQ(g, ang), ...finDims, bend: 0, axis: 0 };
    }
    // thrown onto the wall
    const r = clamp((p - lt) / HERO.fly);
    const to = wallPose(g.lands[j], 0);
    if (r >= 1) return { ...card, ...to, bend: 0, axis: 0 };
    const p0 = ringPos(g, ang, rim), dir = ringDir(g, ang), tang = cross(g.axis, dir);
    const v0 = tang.map(v => v * rim * g.pace(lt) * HERO.fly);
    const curve = dir.map(v => -v * rim * (g.pace(lt) * HERO.fly) ** 2);
    const f = landing(p0, v0, curve, finQ(g, ang), to, r, j);
    return { ...card, at: f.at, q: f.q, w: lerp(finDims.w, to.w, sept(r / .65)), h: lerp(finDims.h, to.h, sept(r / .65)), corner: lerp(.04, to.corner, f.over), bend: 0, axis: 0 };
  }
  // a sheet thrown onto a surface: it travels to its place, sinks onto it, and sways as it settles
  const FALL = { lies: .55, left: .3, over: .65, sway: 6 * D, swings: 1.2, drift: .04 };
  function landing(p0, v0, c0, q0, to, r, seed) {
    const ux = qv(to.q, X), uy = qv(to.q, Y), uz = qv(to.q, Z);
    const loc = v => [dot(v, ux), dot(v, uy), dot(v, uz)];
    const p = loc(add(p0, to.at, -1)), h = loc(v0), c = loc(c0);
    const y = r / FALL.over, Sv = FALL.over;
    const C = [0, 1].map(e => hq(p[e], h[e] * Sv, c[e] * Sv * Sv, 0, y));
    const w = FALL.lies, top = p[2] * FALL.left, down = -top / (1 - w);
    const Dz = r < w ? hq(p[2], h[2] * w, c[2] * w * w, top, r / w) + down * w * endVel(r / w) : hq(top, down * (1 - w), 0, 0, (r - w) / (1 - w));
    const size = to.h;
    const sway = sept((r - w) / .3) * (1 - sept((r - 1 + .25) / .25));
    const Mv = 2 * PI * FALL.swings * r + 2.4 * seed;
    const N = Math.atan2(-p[1], -p[0]), P = [-Math.sin(N), Math.cos(N)];
    const F = FALL.drift * size * sway * Math.sin(Mv);
    const at = add(add(add(to.at, ux, C[0] + P[0] * F), uy, C[1] + P[1] * F), uz, Dz);
    const travel = add(ux.map(v => v * Math.cos(N)), uy.map(v => v * Math.sin(N)));
    const swayQ = qa(travel, FALL.sway * sway * Math.cos(Mv));
    return { at, q: qm(swayQ, qs(q0, to.q, sept(r / FALL.lies))), over: sept(r / FALL.over) };
  }

  // ======== turning a card over ========
  // a card that changes picture on the way turns over about its own upright, and the picture changes the moment it
  // is edge-on to the eye, so the change is never seen. path(i) gives { at, q } before the turn is added.
  const facing = (at, q) => dot(qv(q, Z), [-at[0], -at[1], E - at[2]]);
  function turnOver(path, i) {
    const tries = [PI, 2 * PI];
    for (const amount of tries) {
      let prev = null, best = -1, off = 9;
      for (let k = 0; k <= 32; k++) {
        const e = k / 32, s = path(e), f = facing(s.at, qm(s.q, qa(Y, amount * sm(.12, .88, e))));
        if (prev && Math.sign(f) !== Math.sign(prev.f) && prev.f !== 0) { const c = prev.e + (e - prev.e) * prev.f / (prev.f - f); if (Math.abs(c - .5) < off) { off = Math.abs(c - .5); best = c; } }
        prev = { e, f };
      }
      if (best >= 0 || amount === tries[tries.length - 1]) {
        const s = path(i);
        return { at: s.at, q: qm(s.q, qa(Y, amount * sm(.12, .88, i))), turned: i > (best >= 0 ? best : .5) };
      }
    }
  }

  // ======== the projects' carousels ========
  const ringTurn = qm(qa(Z, RING.roll), qa(X, RING.tip));
  const ringCard = RING.fill * 2 * PI * RING.B / RING.count;
  let ringBack = 3000;
  function fitRing() {
    // how far back the ring sits so it fills the field
    const fw = (field[2] - field[0]) * RING.wide / 2, fh = (field[3] - field[1]) * RING.high / 2;
    const fits = d => {
      for (let o = 0; o < 48; o++) {
        const s = 2 * PI * o / 48, q = qm(ringTurn, qa(Y, s)), at = add(qv(ringTurn, [RING.B * Math.sin(s), 0, RING.B * Math.cos(s)]), [0, 0, -d]);
        for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          const c = add(at, qv(q, [x * ringCard / 2, y * ringCard * .68, 0])), w = E - c[2];
          if (w <= 0) return false;
          if (Math.abs(E * c[0] / w) > fw || Math.abs(E * c[1] / w) > fh) return false;
        }
      }
      return true;
    };
    let a = 200, b = 40000;
    for (let k = 0; k < 40; k++) { const m = (a + b) / 2; if (fits(m)) b = m; else a = m; }
    ringBack = b;
  }
  const fieldMiddle = () => [(field[0] + field[2]) / 2 - W / 2, (field[1] + field[3]) / 2 - H / 2];
  function ringPose(j, time, extra = 0) {
    const s = 2 * PI * (j / RING.count + time / RING.round) + extra;
    return { at: add(qv(ringTurn, [RING.B * Math.sin(s), 0, RING.B * Math.cos(s)]), [0, 0, -ringBack]), q: qm(ringTurn, qa(Y, s)), bend: -ringCard / RING.B, axis: 0 };
  }
  const RING_H = ringCard / .75; // every carousel card the same size and shape: 3:4
  const ringItem = (k, j) => { const pics = ringPics[clamp(k, 0, ringPics.length - 1)] || [{ pic: null, aspect: .75 }]; return pics[j % pics.length]; };

  // ======== the paper ========
  const air = new Map();
  function paper(c, dt) {
    let s = air.get(c.key);
    if (!s) { s = { at: c.at, bend: 0, bends: 0, flutter: 0, flutters: 0, axis: 0, phase: Math.random() * 6.28 }; air.set(c.key, s); }
    if (dt > 0) {
      const v = [(c.at[0] - s.at[0]) / dt, (c.at[1] - s.at[1]) / dt, (c.at[2] - s.at[2]) / dt];
      const sp = Math.hypot(...v);
      if (sp < 40000) {
        const n = dot(v, qv(c.q, Z)), l = dot(v, qv(c.q, X)), u = dot(v, qv(c.q, Y));
        const bendTo = Math.tanh(-n / PAPER.full) * PAPER.bend, flTo = Math.tanh(sp / PAPER.full) * PAPER.flutter;
        const ax = Math.hypot(l, u) > .3 * Math.abs(n) && sp > 1 ? Math.atan2(u, l) : s.axis;
        [s.bend, s.bends] = spring(s.bend, s.bends, bendTo, dt);
        [s.flutter, s.flutters] = spring(s.flutter, s.flutters, flTo, dt);
        s.axis += Math.atan(Math.tan(ax - s.axis)) * (1 - Math.exp(-dt * PAPER.swing));
        s.phase += dt * (6 + 12 * Math.min(1, sp / PAPER.full));
      }
      s.at = c.at; s.seen = frameNo;
    }
    // the card's own bend and the air's, laid together: the stronger line wins
    const airK = c.air ?? 1, b1 = c.bend || 0, a1 = c.axis || 0, b2 = s.bend * airK, a2 = s.axis;
    const [o1, s1, o2, s2] = [Math.cos(a1), Math.sin(a1), Math.cos(a2), Math.sin(a2)];
    const dd = b1 * o1 * o1 + b2 * o2 * o2, ff = b1 * s1 * s1 + b2 * s2 * s2, pp = b1 * o1 * s1 + b2 * o2 * s2;
    const at = th => b1 * Math.cos(th - a1) ** 2 + b2 * Math.cos(th - a2) ** 2;
    let axis = Math.atan2(2 * pp, dd - ff) / 2;
    if (Math.abs(at(axis + PI / 2)) > Math.abs(at(axis))) axis += PI / 2;
    const fc = (c.flutter || 0) * Math.cos(c.phase || 0) + s.flutter * airK * Math.cos(s.phase), fs = (c.flutter || 0) * Math.sin(c.phase || 0) + s.flutter * airK * Math.sin(s.phase);
    return { ...c, bend: Math.abs(b1) + Math.abs(b2) < 1e-6 ? 0 : at(axis), axis, flutter: Math.hypot(fc, fs), phase: fc || fs ? Math.atan2(fs, fc) : s.phase };
  }
  let frameNo = 0;

  // ======== layout ========
  function layout() {
    W = stageEl.clientWidth || innerWidth; H = stageEl.clientHeight || innerHeight; small = W < 700;
    S.resize(W, H);
    vi = clamp(Math.min(W, H) / 900, .55, 1.15); M = 325 * vi;
    R = clamp(.312 * Math.min(W, H), 110, 350); A = clamp(.11 * Math.min(W, H), 39, 125);
    hero.count = small ? 11 : 16;
    box = small ? [0, 0, W, H * .5] : [0, 0, W * .49, H];
    measureField();
    heroReset();
    buildWall(); buildGather(); fitRing();
    castAt = -1; stackN = 0;
  }

  // ======== the frame ========
  let T0 = 0, last = { cards: [], cam: { zoom: 1, x: 0, y: 0 } }, loadT = 0;
  function update(T, time, dt, tl) {
    frameNo++;
    if (!still) loadT += dt;
    const p = clamp(T / tl.hero);
    const st = { cam: { zoom: 1, x: 0, y: 0 }, cards: [], clip: null };
    const appearIn = still ? 1 : 1 - (1 - clamp(loadT / 1.1)) ** 3;
    // the hero runs in time until you scroll, then holds still
    const pace = 1 - sm(HERO.freeze[0], HERO.freeze[1], p);
    if (still) { while (hero.time < 14) heroStep(.1, 1); }      // the Site Editor's Edit mode: one held frame, to click
    else if (pace > 0) { heroStep(Math.min(dt, .1), pace); for (let k = dt; k > 1e-9; k -= 1 / 120) push(Math.min(1 / 120, k)); }
    const fx = { ringPx: { R, a: A }, ring: { R: R / I, a: A / I, z: ringTop }, centre: [W / 2, H / 2], appear: 0, prism: 0, edges: 0, wake: [], nose: [ptr.x, ptr.y] };
    const g = sm(HERO.freeze[1], HERO.carousel[0] + .1, p), s = sm(HERO.land[0], HERO.land[1], p);
    fx.appear = appearIn * (1 - sm(HERO.lens[0], HERO.lens[1], p));
    fx.prism = appearIn * (1 - (1 - .45) * g) * (1 - s);
    fx.edges = 1 - (1 - .35) * s;

    const OV = tl.over, Lr = tl.list, Br = tl.brands;
    if (T < tl.over.start) {
      if (p < HERO.freeze[1] && !(still && p > 0)) {
        castAt = -1;
        for (const sh of hero.sheets) st.cards.push(sheetPose(sh));
      } else {
        if (castAt < 0) { cast(); castAt = 1; }
        const land = inout((p - HERO.land[0]) / (HERO.land[1] - HERO.land[0]));
        st.cam = wallCam(land);
        const slide = slideAt(T, tl);
        const maskK = inout((p - HERO.mask[0]) / (HERO.mask[1] - HERO.mask[0]));
        const clip = p > HERO.carousel[1] ? [lerp(0, box[0], maskK), lerp(0, box[1], maskK), lerp(W, box[2], maskK), lerp(H, box[3], maskK)] : null;
        for (let j = 0; j < gather.u; j++) {
          const c = carouselCard(j, Math.min(p, 1));
          if (p >= 1 && gather.lands[j] >= 0) Object.assign(c, wallPose(gather.lands[j], slide));
          c.box = clip; st.cards.push(c);
        }
        if (p > HERO.mask[0]) for (const i of gather.rest) {
          const it = wall.slots[i].item;
          st.cards.push({ key: 'w' + i, pic: it.pic, slug: it.slug, ...wallPose(i, slide), alpha: sm(HERO.mask[0], HERO.mask[1], p), box: clip, bend: 0 });
        }
      }
    } else if (T < OV.end) {
      // ---- over: the wall's cards peel away, twelve fly into the first project's ring ----
      overFrame(T, time, tl, st);
    } else if (T < Br.start - .45) {
      listFrame(T, time, tl, st);
    } else if (T < handAt(Br)) {
      brandsFrame(T, time, tl, st);
    }
    if (T >= tl.over.start) { fx.appear = 0; fx.prism = 0; fx.edges = T < Br.end - .45 ? .35 : 0; }
    // while the stack is dealt into the explore window the cards draw over it, with nothing behind them
    const over = !!placesAt && stackN > 0 && T > Br.end - .55 && T < handAt(Br);
    fx.clear = over;
    if (over !== last.over) stageEl.classList.toggle('deck-over', over);

    // ---- the paper, then far to near ----
    const cam = st.cam;
    let cards = st.cards.filter(c => c.alpha > .003).map(c => paper(c, still ? 0 : dt));
    cards.sort((a, b) => (b.order ?? 0) - (a.order ?? 0) || a.at[2] - b.at[2]);
    if (frameNo % 120 === 0) for (const [k, v] of air) if (frameNo - (v.seen || 0) > 240) air.delete(k);
    // the pointer's trail
    const now = performance.now();
    ptr.trail = ptr.trail.filter(t => now - t.t < 350);
    fx.wake = ptr.trail.slice(-8).map(t => { const k = Math.exp(-(now - t.t) / 160); return { x: t.x, y: t.y, vx: t.vx * k, vy: t.vy * k }; });
    if (T > tl.hero * HERO.lens[1] && T < tl.over.start) fx.wake = fx.wake.map(w => ({ ...w, vx: w.vx * .5, vy: w.vy * .5 }));
    const quiet = !cards.length && fx.appear <= 0 && fx.prism <= 0 && !over;
    if (!(quiet && last.quiet)) S.draw(cards, cam, fx);
    last = { cards, cam, quiet, over };
  }
  // a new theme: paint the paper again in its colour, even on a frame where nothing moves
  onTheme(() => { last.quiet = false; });
  function slideAt(T, tl) {
    // the rows slide while the startups copy is up, easing in and out
    const a = tl.hero * HERO.land[1], b = tl.over.start, v = clamp((T - a) / (b - a));
    const t0 = .15, r = e => t0 * (e ** 3 - e ** 4 / 2);
    const x = r(Math.min(v, t0) / t0) + Math.max(0, Math.min(v, .85) - t0) + (v > .85 ? t0 / 2 - r((1 - v) / t0) : 0);
    return v >= 1 ? 1 : x / .85;
  }

  // ---- over ----
  let overPick = null;
  function pickRing(slide) {
    // the twelve wall cards nearest the ring's place, for the ring's twelve cards
    const cam = wallCam(1), target = [W / 2 + fieldMiddle()[0], H / 2 + fieldMiddle()[1]];
    const shown = wall.slots.map((_, i) => i).filter(i => slotSeen(i, slide));
    shown.sort((a, b) => { const pa = S.project(slotAt(a, slide), cam), pb = S.project(slotAt(b, slide), cam); return Math.hypot(pa[0] - target[0], pa[1] - target[1]) - Math.hypot(pb[0] - target[0], pb[1] - target[1]); });
    return shown;
  }
  function overFrame(T, time, tl, st) {
    const q = clamp((T - tl.over.start) / (tl.over.end - tl.over.start));
    const slide = 1;
    if (castAt < 0) { cast(); castAt = 1; }
    if (!overPick || overPick.w !== wall) {
      // the cards that fly into the carousel: one already showing a picture of the carousel takes that picture's place
      // in it, so it turns over to the same picture; the rest fill the other places nearest first
      const near = pickRing(slide), fly = near.slice(0, RING.count), into = Array(RING.count).fill(-1), left = [];
      const lands = new Map(gather.lands.map((s, j) => [s, j]));
      const srcAt = s => { const j = lands.get(s); return srcOf.get(j !== undefined ? gather.src[j].pic : wall.slots[s].item.pic); };
      const ringSrc = (ringPics[0] || []).map(r => r.src);
      fly.forEach(s => { const m = ringSrc.indexOf(srcAt(s)); if (m >= 0 && into[m] < 0) into[m] = s; else left.push(s); });
      for (let m = 0; m < into.length; m++) if (into[m] < 0) into[m] = left.shift();
      overPick = { w: wall, order: [...into.filter(s => s !== undefined), ...near.slice(RING.count)] };
    }
    const order = overPick.order;
    // the frame opens, the lens comes back, and the camera turns to the field
    const open = inout(q / .4), lensK = inout(q / .7);
    const fm = fieldMiddle(), bm = boxMiddle();
    st.cam = { zoom: lerp(WALL.lens, 1, lensK), x: lerp(bm[0], fm[0], inout((q - .2) / .6)), y: lerp(bm[1], fm[1], inout((q - .2) / .6)) };
    const clip = open < 1 ? [lerp(box[0], 0, open), lerp(box[1], 0, open), lerp(box[2], W, open), lerp(box[3], H, open)] : null;
    const landed = new Map(gather.lands.map((s, j) => [s, j]));
    const chosen = new Set(order.slice(0, RING.count));
    order.forEach((slot, rank) => {
      const home = wallPose(slot, slide);
      const j = landed.get(slot), item = j !== undefined ? gather.src[j] : wall.slots[slot].item;
      const pic = item.pic, slug = item.slug;
      if (rank < RING.count) {
        // into the ring: each leaves in turn, rounds towards you and lands in its place as the ring turns
        const k = rank, t0 = .08 + .32 * k / (RING.count - 1), t1 = t0 + .5;
        const i = clamp((q - t0) / (t1 - t0));
        const it = ringItem(0, k);
        const to = { ...ringPose(k, time), w: ringCard, h: RING_H };
        if (i <= 0) { st.cards.push({ key: 'r' + k, pic, slug, ...home, alpha: 1, box: clip }); return; }
        // peeled off the wall like a sheet: it lifts a little, turns over once on the way and settles into the ring,
        // showing the first project's picture from the moment it is edge-on
        const path = v => { const e = sept(v), up = Math.sin(PI * v); return { at: add(mix3(home.at, to.at, e), [0, up * 90, up * 260]), q: qs(home.q, to.q, e) }; };
        const f = turnOver(path, i), e = sept(i);
        st.cards.push({ key: 'r' + k, pic: f.turned ? it.pic : pic, slug: WORK[0]?.slug || slug, at: f.at, q: f.q, w: lerp(home.w, to.w, e), h: lerp(home.h, to.h, e), bend: lerp(0, to.bend, e), axis: 0, corner: lerp(WALL.corner, .02, e), alpha: 1, box: i > .35 ? null : clip });
      } else {
        // the rest stay a wall as it pulls back, then slide off it and out past the frame's edge like sheets
        // blown off a table, the far side first: none of them fades. All are gone before the list shows the first
        // project's name (about three quarters of the way), so no other work is about while its carousel is named
        const far = Math.min(1, (rank - RING.count) / Math.max(1, order.length - RING.count));
        const t0 = .2 + .2 * far, i = clamp((q - t0) / .34);
        if (i >= 1) return;
        const sp = S.project(home.at, st.cam), mid = [W / 2 + fieldMiddle()[0], H / 2 + fieldMiddle()[1]];
        let dx = sp[0] - mid[0], dy = -(sp[1] - mid[1]); const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
        const reach = 1.6 * Math.hypot(W, H) / seen(home.at[2]) * i * i;
        const tumble = qm(qa(Y, (rank % 2 ? 1 : -1) * 1.4 * sept(i)), qa(X, -.9 * sept(i)));
        st.cards.push({ key: 'w' + slot, pic, slug, ...home, at: add(add(home.at, [dx * reach, dy * reach - 260 * i * i, 0]), qv(wallTurn, Z), 320 * Math.sin(PI * Math.min(1, i * 1.4))), q: qm(home.q, tumble), alpha: 1, box: i > .3 ? null : clip });
      }
    });
    // and the wall's cards outside the box fade with the frame
  }

  // ---- the projects ----
  const listTurn = () => quint(1) * (2 * PI / RING.count) * 2 * Math.max(0, WORK.length - 1);
  // a ring card's picture changes as the list's name does (at the very place in the scroll), and the card is edge-on
  // to the eye at that moment: how far round (0..PI) its turn must be to be edge-on, from where it is now
  const sevenInv = y => { let lo = 0, hi = 1; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (sept(m) < y) lo = m; else hi = m; } return (lo + hi) / 2; };
  function edgeAt(at, q0) {
    const v = [-at[0], -at[1], E - at[2]], a = dot(qv(q0, Z), v), c = dot(qv(q0, X), v);
    // facing(phi) = a cos(phi) + c sin(phi): its one zero between 0 and PI
    let phi = Math.atan2(-a, c); if (phi < 0) phi += PI; if (phi > PI) phi -= PI;
    return clamp(phi, .02 * PI, .98 * PI);
  }
  function listFrame(T, time, tl, st) {
    const L = tl.list, n = Math.max(1, WORK.length);
    const pos = (T - L.start - .25) / L.per;
    // the project whose name the list shows (list.js works it out the same way): every card shows its work
    const k = clamp(Math.floor(pos), 0, n - 1);
    const fm = fieldMiddle();
    st.cam = { zoom: 1, x: fm[0], y: fm[1] };
    // the change to the next project runs over a short stretch about the change of name, so a carousel shows one
    // project's work all the rest of the way
    let extra = 0, lift = 0, b = 0;
    for (let c = 1; c < n; c++) {
      const g = clamp((pos - c + .1) / .2);
      extra += quint(g) * (2 * PI / RING.count) * 2; lift += Math.sin(PI * g);
      if (g > 0 && g < 1) b = c;
    }
    for (let j = 0; j < RING.count; j++) {
      const pose = ringPose(j, time, extra);
      const at = add(pose.at, [0, lift * 60, 0]);
      // the turns already made, and the one under way: a wave round the ring (each card starts and ends a little after
      // the one before), but every card is edge-on to the eye at the change of name, when its picture changes
      let done = 0, turn = 0;
      for (let c = 1; c < n; c++) {
        const s = c - .1 + .05 * j / (RING.count - 1), e = s + .15;
        if (pos >= e) { done++; continue; }
        if (pos <= s || c !== b) continue;
        const q0 = qm(pose.q, qa(Y, PI * (done + 1)));
        const mid = sevenInv(edgeAt(at, q0) / PI);
        const w = pos < c ? mid * (pos - s) / (c - s) : mid + (1 - mid) * (pos - c) / (e - c);
        turn = PI * sept(w);
      }
      const it = ringItem(k, j);
      const q = qm(pose.q, qa(Y, PI * (done + 1) + turn));
      st.cards.push({ key: 'r' + j, pic: it.pic, slug: WORK[k]?.slug, at, q, w: ringCard, h: RING_H, bend: pose.bend, axis: 0, corner: .02, alpha: 1, shade: .4 });
    }
  }

  // ---- brands: the ring gathers into a stack that the line rides through ----
  // the explore window's places while it rises beside the numbers (set from main, once both exist)
  let placesAt = null;
  const setPlaces = fn => { placesAt = fn; };
  // the stack is made of the very pictures the window will hold, one card for each of its pieces, every card the
  // size of the pieces. The stack holds its fan where it is while the window rises under it; then it is dealt from
  // the bottom, like a dealer's deck, one card after another at an even pace: the top row from the left first, then
  // the next row down. Each slips out from under the rest and slides flat into its place, the window's edge cutting
  // it as it goes in; each lies over the ones dealt before it and under the deck, and the window takes over from the
  // cards the moment the last is down.
  const tilePics = new Map();
  // a project with no picture yet: its name on black, as the gallery's piece for it shows it
  const namePics = new Map();
  const nameFor = slug => { let p = namePics.get(slug); if (!p) { const w = WORK.find(x => x.slug === slug) || { slug, title: '' }; p = titleCards(w, 1)[0]; namePics.set(slug, p); } return p; };
  const picFor = src => { let p = tilePics.get(src); if (!p) { p = picOf(src, 'l'); tilePics.set(src, p); } return p; };
  const MAX_STACK = 24, DEAL_AT = -.25, DEAL_TAKES = .4, DEAL_SPAN = .9;
  const stackOf = T => {
    const places = placesAt ? placesAt(T) : null;
    if (!places || !places.tiles.length) return null;
    const tiles = places.tiles.slice(0, MAX_STACK).map(t => ({ ...t }));
    tiles.forEach((t, k) => { t.start = tiles.length > 1 ? DEAL_SPAN * k / (tiles.length - 1) : 0; });
    return { places, tiles, items: tiles.map(t => ({ src: t.src, slug: t.slug, ...(t.src ? picFor(t.src) : nameFor(t.slug)) })) };
  };
  let stackN = 0;
  const dealStart = B => B.end + DEAL_AT;
  // when the last card is down: from then on the window shows its own pieces and the cards are gone
  function handAt(B) {
    if (!placesAt) return B.end + .3;
    if (!stackN) { const s0 = stackOf(B.end + .5); stackN = s0 ? s0.tiles.length : 0; }
    return stackN ? dealStart(B) + (stackN > 1 ? DEAL_SPAN : 0) + DEAL_TAKES : B.end + .3;
  }
  const veiled = (T, tl) => !!placesAt && stackN > 0 && T < handAt(tl.brands);
  function brandsFrame(T, time, tl, st) {
    const B = tl.brands, n = Math.max(1, WORK.length);
    const inn = sept((T - (B.start - .45)) / .6);
    const sk = stackOf(T);
    stackN = sk ? sk.tiles.length : 0;
    const deals = !!sk;
    const stack = deals ? sk.items : stackPool;
    // without the window to deal into, the stack rises away as before
    const out = deals ? 0 : inout((T - (B.end - .45)) / .5);
    const fanIn = sm(B.start - .1, B.start + .45, T);
    const N = stack.length, fan = fanIn * (1 - out * .7) * Math.min(1, 12 / N);
    const fm = fieldMiddle();
    st.cam = { zoom: 1, x: lerp(fm[0], 0, inn), y: lerp(fm[1], 0, inn) };
    const { w: cw, h: ch } = deals ? sk.tiles[0] : cardSize(W);
    const m0 = (N - 1) / 2;
    const count = Math.max(RING.count, N);
    const D0 = dealStart(B), win = deals ? sk.places.win : null;
    // which place in the stack each card takes: the ring's cards the places from the top, the spare ones from the
    // bottom; but a ring card showing a picture the stack also holds takes that picture's place, so it turns over to
    // the same picture and the picture is never on two cards at once
    const sN0 = Math.max(0, N - RING.count), asg = [], who = new Map();
    for (let j = 0; j < N; j++) { asg[j] = j >= RING.count ? N - 1 - j : sN0 + j; who.set(asg[j], j); }
    for (let j = 0; j < Math.min(RING.count, N); j++) {
      const s = ringItem(n - 1, j).src, at = s ? stack.findIndex(x => x.src === s) : -1;
      if (at < 0 || at === asg[j]) continue;
      const o = who.get(at), mine = asg[j];
      asg[j] = at; asg[o] = mine; who.set(at, j); who.set(mine, o);
    }
    for (let j = 0; j < count; j++) {
      const from0 = ringPose(j % RING.count, time, listTurn()), from = { ...from0, q: qm(from0.q, qa(Y, PI * n)) };
      const fromPic = ringItem(n - 1, j % RING.count).pic;
      if (j >= N) {
        // a ring card the stack has no room for flies out past the frame's edge
        if (inn >= 1) continue;
        const sp = S.project(from.at, st.cam);
        let dx = sp[0] - W / 2, dy = -(sp[1] - H / 2); const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
        const reach = 1.5 * Math.hypot(W, H) / seen(from.at[2]) * inn * inn;
        st.cards.push({ key: 'r' + j, pic: fromPic, ...from, at: add(from.at, [dx * reach, dy * reach, 0]), q: qm(from.q, qa(X, -1.2 * inn)), w: ringCard, h: RING_H, alpha: 1, corner: .02 });
        continue;
      }
      // the deck from the bottom (d): the cards past the ring's twelve wait at the very bottom from the start, then the
      // ring's own. It is dealt from the bottom, so the card dealt d-th lies d-th from the bottom and holds that place
      const spare = j >= RING.count;
      const d = asg[j];
      const it = stack[d];
      // the stack's own place, in front at the middle, seen through the camera as it turns back to the middle
      const m = d - m0, ang = (m * 4.2 * fan + Math.sin(time * .5 + j) * .6) * D;
      const pivot = [m * 11 * fan * Math.min(1, 9 / N), -ch * .5 - Math.abs(m) * 2 + out * H * 1.1, d * .5];
      const to = { at: add(pivot, [Math.sin(ang) * ch / 2, Math.cos(ang) * ch / 2, 0]), q: qa(Z, -ang) };
      const path = v => ({ at: mix3(spare ? to.at : from.at, to.at, v), q: qs(spare ? to.q : from.q, to.q, v) });
      const f = spare ? { at: to.at, q: to.q, turned: true } : turnOver(path, inn);
      const e = spare ? 1 : inn;
      const card = {
        key: 'r' + j, pic: f.turned ? it.pic : fromPic, slug: it.slug,
        at: f.at, q: f.q, w: lerp(ringCard, cw, e), h: lerp(RING_H, ch, e),
        bend: lerp(from.bend, 0, e), axis: 0, corner: lerp(.02, .025, e), alpha: 1, order: 0
      };
      if (deals && T > D0 - .3) {
        // one order for the deck and the dealt cards alike, the deck's own: the bottom card is dealt first and lies
        // under all the rest; each dealt card lies over the ones dealt before it and under the deck
        card.order = (N - d) * .001;
        const tile = sk.tiles[d];
        const r = clamp((T - (D0 + tile.start)) / DEAL_TAKES);
        if (r > 0) {
          // it slips out from under the deck, drops and slides flat to its place: it falls a little ahead of the way
          // it slides, so it curves down and across like a dealt card
          const goal = [tile.x + tile.w / 2 - W / 2, -(tile.y + tile.h / 2 - H / 2), 0];
          const ex = inout(clamp((r - .08) / .92)), ey = inout(clamp(r / .8)), turn = inout(clamp(r / .85));
          const at = [lerp(card.at[0], goal[0], ex), lerp(card.at[1], goal[1], ey), lerp(card.at[2], 0, ey)];
          // the window cuts it: only where it leaves the deck (which stands over the window's edge) does the cut
          // open round it, closing to the window's edge in the first stretch of the way
          const sx = W / 2 + at[0], sy = H / 2 - at[1], rr = Math.hypot(cw, ch) / 2, k = 1 - sm(0, .3, r);
          const box = [Math.min(win.x, sx - rr), Math.min(win.y, sy - rr), Math.max(win.x + win.w, sx + rr), Math.max(win.y + win.h, sy + rr)];
          Object.assign(card, {
            at, q: qs(card.q, ID, turn), w: cw, h: ch, corner: lerp(.025, 0, turn), shade: lerp(.35, 0, turn), air: 0,
            box: [lerp(win.x, box[0], k), lerp(win.y, box[1], k), lerp(win.x + win.w, box[2], k), lerp(win.y + win.h, box[3], k), win.round]
          });
        }
      }
      st.cards.push(card);
    }
  }

  // ---- the pointer (not in the Site Editor's Edit mode, where the cards hold still to be clicked) ----
  if (!(window.CV && window.CV.still)) addEventListener('pointermove', e => {
    const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, now = performance.now();
    const dt = Math.max(1, now - ptr.last) / 1000;
    if (ptr.active) { ptr.vx = lerp(ptr.vx, (x - ptr.x) / dt, .5); ptr.vy = lerp(ptr.vy, (y - ptr.y) / dt, .5); }
    ptr.x = x; ptr.y = y; ptr.last = now; ptr.active = e.pointerType !== 'touch' || e.pressure > 0;
    ptr.trail.push({ x, y, vx: ptr.vx, vy: ptr.vy, t: now });
    if (ptr.trail.length > 16) ptr.trail.shift();
  }, { passive: true });
  document.addEventListener('pointerleave', () => { ptr.active = false; });

  // ---- what is under a point: the nearest card (its project, the file it shows and where it is on screen) ----
  function pick(x, y) {
    const { cards, cam } = last;
    for (let i = cards.length - 1; i >= 0; i--) {
      const c = cards[i];
      if (!c.slug || c.alpha < .5) continue;
      if (c.box && (x < c.box[0] || x > c.box[2] || y < c.box[1] || y > c.box[3])) continue;
      const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => S.project(add(c.at, qv(c.q, [u * c.w / 2, v * c.h / 2, 0])), cam));
      let inside = true, sign = 0;
      for (let k = 0; k < 4; k++) {
        const [ax, ay] = pts[k], [bx, by] = pts[(k + 1) % 4], cr = (bx - ax) * (y - ay) - (by - ay) * (x - ax);
        if (cr !== 0) { if (sign === 0) sign = Math.sign(cr); else if (Math.sign(cr) !== sign) { inside = false; break; } }
      }
      if (inside) {
        const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
        const left = Math.min(...xs), top = Math.min(...ys);
        return { slug: c.slug, src: (c.pic && srcOf.get(c.pic)) || '', rect: { x: left, y: top, w: Math.max(...xs) - left, h: Math.max(...ys) - top } };
      }
    }
    return null;
  }

  return { layout, update, pick, canvas, setPlaces, veiled };
}
