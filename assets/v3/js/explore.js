// Numbers + Explore work. A dark window onto the work rises beside the numbers
// line, then opens out to fill the screen. Inside it the work is an endless
// field: drag (or swipe) any way and it keeps going; every piece opens its
// project. The field is seen through a distortion that changes as you scroll:
// a bend, then a prism, then a flare, then a tunnel, each drawing the pictures
// out into split-colour rays the way light does through glass. A fast throw
// draws them out along the way it goes.
// Without WebGL (and in the Site Editor's Edit mode) the same field shows flat.
import { t, lines, esc, thumb, mediaHTML, deal, rng, clamp, lerp, span, EDITING } from './content.js';

const VERT = `attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;
const FRAG = `precision highp float;
uniform sampler2D tex;
uniform vec2 res;      // the canvas in device pixels
uniform float dpr;
uniform vec4 win;      // the window: x, y, w, h in page pixels
uniform vec2 period;   // the field repeats every period page pixels
uniform vec2 off;      // where the field is: page pixels
uniform vec3 dFlare, dPrism, dBend, dTunnel;
uniform vec2 throwV;   // how fast it is being thrown, page pixels a second

float ease(float x) { x = clamp(x, 0.0, 1.0); return x * x * (3.0 - 2.0 * x); }
// red at 0, through green, to blue at 1, mostly white
vec3 spectrum(float t) {
  vec3 c = clamp(abs(mod(t * 4.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  return mix(vec3(1.0), c, 0.85);
}
vec3 field(vec2 p) { return texture2D(tex, (p + off) / period).rgb; }

void main() {
  vec2 px = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y) / dpr;
  vec2 size = win.zw;
  vec2 q = (px - win.xy) / size;
  float aspect = size.x / size.y;
  vec2 m = q - 0.5;
  float corner = (aspect * aspect + 1.0) / 4.0;
  // where this pixel takes its colour from: across its lane for a flare, then bent out, then in
  float lane = 0.0;
  if (dFlare.x > 0.0) {
    lane = ease((abs(2.0 * q.x - 1.0) - (1.0 - dFlare.y)) / max(dFlare.y, 1e-4));
    q.y = 0.5 + (q.y - 0.5) / (1.0 + dFlare.x * lane);
  }
  if (dBend.x > 0.0) {
    vec2 b = q - 0.5, s = vec2(b.x * aspect, b.y);
    q = 0.5 + b * (1.0 + dBend.x * dot(s, s)) / (1.0 + dBend.x * corner);
  }
  if (dTunnel.x > 0.0) {
    vec2 b = q - 0.5, s = vec2(b.x * aspect, b.y);
    float inner = min(aspect, 1.0) * min(aspect, 1.0) / 4.0;
    float back = 1.0 + dTunnel.x * corner;
    q = 0.5 + b * (back / sqrt(1.0 + (back * back - 1.0) / inner * dot(s, s)));
  }
  // and how far it is drawn out: from the middle for a prism, a bend and a tunnel, across the lane for a flare
  float rim = max(abs(2.0 * m.x), abs(2.0 * m.y));
  float outward = size.x * (
    dPrism.z * ease((rim - (1.0 - dPrism.y)) / max(dPrism.y, 1e-4)) +
    dBend.z * ease((rim - (1.0 - dBend.y)) / max(dBend.y, 1e-4)) +
    dTunnel.z * ease((rim - (1.0 - dTunnel.y)) / max(dTunnel.y, 1e-4)));
  float across = size.x * dFlare.z * lane;
  vec2 p = q * size, c = p - 0.5 * size;
  float dist = length(c);
  vec2 dir = dist > 0.0 ? c / dist : vec2(0.0);
  float shorter = min(size.x, size.y);
  vec2 stretch = dir * outward + vec2(0.0, m.y < 0.0 ? -across : across);
  // thrown: drawn out along the way it goes, laid end to end with the rest
  float speed = length(throwV);
  if (speed > 1.0) {
    vec2 way = throwV / speed;
    stretch += (dot(way, dir) < 0.0 ? -way : way) * min(speed * 0.03, shorter * 0.025);
  }
  float reach = length(stretch);
  vec3 colour;
  if (reach < 0.75 / dpr) colour = field(p);
  else {
    vec2 way = stretch / reach;
    // each pixel starts its taps at a place of its own: the steps show as grain, not as bands
    float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float taps = clamp(ceil(reach * dpr / 3.0), 4.0, 24.0);
    vec3 sum = vec3(0.0), weights = vec3(0.0);
    for (int i = 0; i < 24; i++) {
      if (float(i) >= taps) break;
      float t = (float(i) + grain) / taps;
      vec3 k = spectrum(t);
      sum += field(p + way * reach * (t - 0.5)) * k;
      weights += k;
    }
    colour = sum / weights;
  }
  // a little darker towards the rim, as through a lens
  colour *= mix(1.0, 0.82, ease(rim - 0.55) * clamp(dBend.x + dTunnel.x, 0.0, 1.0));
  colour += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  gl_FragColor = vec4(colour, 1.0);
}`;

// how the distortion changes as the field goes by (the share of the way through the section)
const LOOKS = { bend: { reach: 45, smear: 18, split: 12 }, prism: { reach: 55, smear: 30, split: 40 }, flare: { reach: 42, smear: 44, split: 32 }, tunnel: { reach: 45, smear: 10, split: 6 } };
const MODES = [
  { mode: 'bend', keys: [[0, 0], [.3, 190], [.45, 137]] },
  { mode: 'prism', keys: [[.45, 163], [.54, 219], [.62, 159]] },
  { mode: 'flare', keys: [[.62, 203], [.71, 260], [.8, 187]] },
  { mode: 'tunnel', keys: [[.8, 88], [.9, 120], [1, 87]] }
];
const BLENDS = .08;
const quintic = x => { const t = clamp(x); return t * t * t * (t * (6 * t - 15) + 10); };
const keyed = (keys, e) => {
  if (e <= keys[0][0]) return keys[0][1];
  for (let n = 1; n < keys.length; n++) { const [a, b] = [keys[n - 1], keys[n]]; if (e <= b[0]) return lerp(a[1], b[1], quintic((e - a[0]) / (b[0] - a[0]))); }
  return keys[keys.length - 1][1];
};
function looksAt(e) {
  const out = {};
  MODES.forEach((md, r) => {
    const from = r === 0 ? -Infinity : md.keys[0][0], next = MODES[r + 1], to = next ? next.keys[0][0] : Infinity;
    const w = (r === 0 ? 1 : quintic((e - from + BLENDS / 2) / BLENDS)) * (1 - (next ? quintic((e - to + BLENDS / 2) / BLENDS) : 0));
    const l = keyed(md.keys, e), { reach, smear, split } = LOOKS[md.mode];
    const amount = md.mode === 'bend' || md.mode === 'tunnel' ? l / 100 * 1.2 : l / 100;
    const drawn = (smear + split) / 1080 * (md.mode === 'prism' ? l / 100 : Math.min(1, l / 100));
    out[md.mode] = [amount * w, reach / 100, drawn * w];
  });
  return out;
}
// the same bends in JS, to find what is under a point
function sourceOf(lx, ly, aspect, L) {
  let qx = lx, qy = ly;
  const corner = (aspect * aspect + 1) / 4, ease = x => { x = clamp(x); return x * x * (3 - 2 * x); };
  if (L.flare[0] > 0) { const lane = ease((Math.abs(2 * qx - 1) - (1 - L.flare[1])) / Math.max(L.flare[1], 1e-4)); qy = .5 + (qy - .5) / (1 + L.flare[0] * lane); }
  if (L.bend[0] > 0) { const bx = qx - .5, by = qy - .5, s2 = (bx * aspect) ** 2 + by * by, f = (1 + L.bend[0] * s2) / (1 + L.bend[0] * corner); qx = .5 + bx * f; qy = .5 + by * f; }
  if (L.tunnel[0] > 0) {
    const bx = qx - .5, by = qy - .5, s2 = (bx * aspect) ** 2 + by * by, inner = Math.min(aspect, 1) ** 2 / 4, back = 1 + L.tunnel[0] * corner;
    const f = back / Math.sqrt(1 + (back * back - 1) / inner * s2); qx = .5 + bx * f; qy = .5 + by * f;
  }
  return [qx, qy];
}
const pot = n => { let p = 1; while (p < n) p *= 2; return p; };
const wrap = (v, n) => ((v % n) + n) % n;

export function createExplore(stage, { open }) {
  const nums = stage.querySelector('.numbers'), line = nums.querySelector('.numbers-line');
  const root = stage.querySelector('.explore'), win = root.querySelector('.explore-window');
  const tilesEl = root.querySelector('.explore-tiles'), canvas = root.querySelector('.explore-gl');
  const title = root.querySelector('.explore-title'), hint = root.querySelector('.explore-hint'), nameEl = root.querySelector('.explore-name');
  root.querySelector('.explore-hint-text').textContent = t('scenes.explore.hint');
  if (!t('scenes.explore.hint')) hint.hidden = true;
  title.textContent = lines('scenes.explore.title').join('\n');

  // ---- the numbers line, letter by letter ----
  const L = lines('scenes.numbers.left'), Rr = lines('scenes.numbers.right');
  const chs = s => [...s].map(ch => `<span class="ch">${esc(ch)}</span>`).join('');
  line.innerHTML = L.map((l, i) => `<span class="row i${Math.min(i, 2)}">${i === 0 ? chs('→ ') : ''}${chs(l)}</span>`).join('') + (Rr.length ? `<span class="right">${Rr.map(l => `<span class="row">${chs(l)}</span>`).join('')}</span>` : '');
  const letters = [...line.querySelectorAll('.ch')];
  const r0 = rng(99);
  const order = letters.map((el, i) => ({ el, at: i / letters.length * .55 + r0() * .45, on: false }));

  // ---- the field: every project picture in columns, one block that repeats every way ----
  const items = deal();
  const tiles = [];
  let PW = 1, PH = 1, vw = 0, vh = 0;
  function buildTiles() {
    vw = innerWidth; vh = innerHeight;
    const small = vw < 700;
    const w = small ? clamp(vw * .62, 200, 320) : clamp(vw * .3, 280, 520), gap = small ? 8 : 14;
    const n = Math.max(1, items.length);
    // wide enough that the block never shows twice across the screen
    const cols = Math.max(small ? 3 : 4, Math.ceil(vw * 1.25 / (w + gap)));
    const perCol = Math.max(3, Math.ceil(Math.max(n, cols * 3) / cols));
    PW = cols * (w + gap);
    const heights = Array(cols).fill(gap / 2), place = [];
    for (let i = 0; i < cols * perCol; i++) {
      const c = i % cols, it = items[(i * 7 + Math.floor(i / cols) * 3) % n] || { src: '', slug: '', title: '' };
      const m = thumb(it.src, 'l');
      const ratio = clamp(m ? m.h / m.w : 1.25, .7, 1.4);
      place.push({ it, m, x: gap / 2 + c * (w + gap), y: heights[c], w, h: w * ratio, c });
      heights[c] += w * ratio + gap;
    }
    // even the bottoms so the block repeats down without a seam: each column's pieces stretch a little
    PH = Math.max(...heights, vh * 1.2);
    for (let c = 0; c < cols; c++) {
      const col = place.filter(p => p.c === c), k = (PH - col.length * gap) / col.reduce((s, p) => s + p.h, 0);
      let y = gap / 2; for (const p of col) { p.h *= k; p.y = y; y += p.h + gap; }
    }
    tilesEl.style.height = PH + 'px'; tilesEl.style.width = PW + 'px';
    tilesEl.innerHTML = place.map((p, j) => `<a class="tile" href="/projects/${esc(p.it.slug)}/" data-project-link="${esc(p.it.slug)}" data-i="${j}" aria-label="${esc(p.it.title)}" style="left:${p.x.toFixed(1)}px;top:${p.y.toFixed(1)}px;width:${p.w.toFixed(1)}px;height:${p.h.toFixed(1)}px">${mediaHTML(p.m, p.it.title)}</a>`).join('');
    tiles.length = 0; place.forEach(p => tiles.push(p));
    if (gl) tilesEl.querySelectorAll('video').forEach(v => v.pause());
    paintSoon();
  }
  tilesEl.addEventListener('click', e => { const a = e.target.closest('[data-project-link]'); if (!a || EDITING) return; e.preventDefault(); if (moved < 6) open(a.dataset.projectLink); });

  // ---- WebGL: the block painted once into a repeating texture, seen through the distortion ----
  let gl = null, prog, texObj, U = {}, paintCanvas, painted = false;
  if (!EDITING && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    try { gl = canvas.getContext('webgl', { antialias: false, premultipliedAlpha: false }); } catch (e) { gl = null; }
  }
  if (gl) {
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    try {
      prog = gl.createProgram();
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      gl.useProgram(prog);
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      ['tex', 'res', 'dpr', 'win', 'period', 'off', 'dFlare', 'dPrism', 'dBend', 'dTunnel', 'throwV'].forEach(n => { U[n] = gl.getUniformLocation(prog, n); });
      texObj = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, texObj);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([11, 11, 12]));
      paintCanvas = document.createElement('canvas');
      root.classList.add('gl');
    } catch (e) { console.warn('Explore lens unavailable:', e); gl = null; root.classList.remove('gl'); }
  }
  let paintTimer = 0;
  function paintSoon() { if (!gl) return; clearTimeout(paintTimer); paintTimer = setTimeout(paint, 60); }
  function paint() {
    if (!gl) return;
    // a power-of-two texture repeats and keeps its mipmaps, so the squeezed edges stay smooth
    const most = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), vw < 700 ? 2048 : 4096);
    const k = Math.min(devicePixelRatio || 1, 1.5);
    const cw = Math.min(most, pot(PW * k)), ch = Math.min(most, pot(PH * k));
    paintCanvas.width = cw; paintCanvas.height = ch;
    const sx = cw / PW, sy = ch / PH;
    const g = paintCanvas.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.fillStyle = '#0b0b0c'; g.fillRect(0, 0, cw, ch);
    tilesEl.querySelectorAll('.tile').forEach((a, j) => {
      const p = tiles[j], m = a.querySelector('img,video');
      g.fillStyle = '#1a1a1c'; g.fillRect(p.x * sx, p.y * sy, p.w * sx, p.h * sy);
      if (!m) return;
      const ready = m.tagName === 'IMG' ? m.complete && m.naturalWidth : m.readyState >= 2;
      if (!ready) { m.addEventListener(m.tagName === 'IMG' ? 'load' : 'loadeddata', paintSoon, { once: true }); return; }
      const iw = m.naturalWidth || m.videoWidth, ih = m.naturalHeight || m.videoHeight;
      const s = Math.max(p.w / iw, p.h / ih), sw = p.w / s, sh = p.h / s;
      try { g.drawImage(m, (iw - sw) / 2, (ih - sh) / 2, sw, sh, p.x * sx, p.y * sy, p.w * sx, p.h * sy); } catch (e) {}
    });
    gl.bindTexture(gl.TEXTURE_2D, texObj);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, paintCanvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    painted = true;
  }

  let dpr = 1;
  function layout() {
    buildTiles();
    if (gl) {
      dpr = Math.min(devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(innerWidth * dpr); canvas.height = Math.round(innerHeight * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
    }
  }

  // ---- dragging: any way, as far as you like; let go and it glides ----
  const drag = { on: false, id: -1, x: 0, y: 0, ox: 0, oy: 0, vx: 0, vy: 0, t: 0 };
  let moved = 0, open01 = 0, hover = -1;
  const live = () => root.classList.contains('on') && open01 > .5;
  // up and down on a touch screen stays the page's scroll (which moves the field too); every other way drags
  canvas.style.touchAction = 'pan-y';
  tilesEl.style.touchAction = 'pan-y';
  function down(e) {
    if (!root.classList.contains('on') || (e.pointerType === 'mouse' && e.button !== 0)) return;
    drag.on = true; drag.id = e.pointerId; drag.x = e.clientX; drag.y = e.clientY; drag.t = performance.now(); drag.vx = drag.vy = 0; moved = 0;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (er) {}
    root.classList.add('dragging');
  }
  function move(e) {
    if (drag.on && e.pointerId === drag.id) {
      const now = performance.now(), dt = Math.max(4, now - drag.t) / 1000;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.ox -= dx; drag.oy -= dy; moved += Math.hypot(dx, dy);
      drag.vx = lerp(drag.vx, dx / dt, .4); drag.vy = lerp(drag.vy, dy / dt, .4);
      drag.x = e.clientX; drag.y = e.clientY; drag.t = now;
      if (moved > 6 && hover >= 0) { hover = -1; nameEl.textContent = ''; }
      return;
    }
    if (!gl || e.pointerType === 'touch') return;
    const i = pieceAt(e.clientX, e.clientY);
    if (i === hover) return; hover = i;
    nameEl.textContent = i >= 0 ? tiles[i].it.title : '';
  }
  function up(e) {
    if (!drag.on || e.pointerId !== drag.id) return;
    drag.on = false; root.classList.remove('dragging');
    // a still hand: the pointer stopped before it let go
    if (performance.now() - drag.t > 80) drag.vx = drag.vy = 0;
    if (moved < 6 && gl && e.type === 'pointerup') { const i = pieceAt(e.clientX, e.clientY); if (i >= 0 && !EDITING) open(tiles[i].it.slug); }
  }
  for (const el of [canvas, tilesEl]) {
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('dragstart', e => e.preventDefault());
  }
  canvas.addEventListener('pointerleave', () => { if (!drag.on) { hover = -1; nameEl.textContent = ''; } });
  // a sideways swipe on a trackpad moves the field sideways (up and down stays the page's)
  root.addEventListener('wheel', e => {
    if (!live() || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault(); drag.ox += e.deltaX; drag.vx = -e.deltaX * 20;
  }, { passive: false });

  // the window's place: the panel beside the numbers, then the whole screen
  const panel = () => vw < 900
    ? { x: 16, y: vh * .14, w: vw - 32, h: vh * .42 }
    : { x: vw * .0444, y: vh * .117, w: vw * .524, h: vh * .78 };

  let E = {}, state = { x: 0, y: 0, w: 1, h: 1, look: looksAt(0), off: [0, 0] }, throwV = [0, 0];
  function update(T, time, dt, tl) {
    E = tl;
    // numbers
    const nOn = T > E.numbers - .2 && T < E.expand + .5;
    nums.classList.toggle('on', nOn);
    if (nOn) {
      const p = clamp((T - E.numbers - .15) / .9);
      for (const o of order) { const on = p > o.at; if (on !== o.on) { o.on = on; o.el.classList.toggle('on', on); } }
      const out = span(T, E.expand, E.expand + .35);
      nums.style.opacity = 1 - out;
      nums.style.transform = `translateX(${out * 60}px)`;
    }
    // the window
    const on = T > E.numbers - .35 && T < E.message + .9;
    root.classList.toggle('on', on);
    if (!on) { drag.on = false; open01 = 0; return; }
    const P = panel();
    const rise = span(T, E.numbers - .35, E.numbers + .15, v => 1 - Math.pow(1 - clamp(v), 3));
    const grow = span(T, E.expand, E.expand + .8);
    const leave = span(T, E.message - .1, E.message + .7);
    open01 = grow * (1 - leave);
    root.classList.toggle('open', open01 > .5);
    const x = lerp(P.x, 0, grow), w = lerp(P.w, vw, grow);
    const y = lerp(P.y + (1 - rise) * vh * .95, 0, grow), h = lerp(P.h, vh, grow);
    const round = lerp(vw < 900 ? 18 : 24, 0, grow);
    win.style.setProperty('--ct', y.toFixed(1) + 'px'); win.style.setProperty('--cl', x.toFixed(1) + 'px');
    win.style.setProperty('--cr', (vw - x - w).toFixed(1) + 'px'); win.style.setProperty('--cb', Math.max(0, vh - y - h).toFixed(1) + 'px');
    win.style.setProperty('--cround', round.toFixed(1) + 'px');
    root.style.transform = leave ? `translateY(${(-leave * vh).toFixed(1)}px)` : '';
    // the glide after a throw
    const step = Math.min(dt, .05);
    if (!drag.on && (drag.vx || drag.vy)) {
      drag.ox -= drag.vx * step; drag.oy -= drag.vy * step;
      const k = Math.exp(-step * 3.2); drag.vx *= k; drag.vy *= k;
      if (Math.hypot(drag.vx, drag.vy) < 4) drag.vx = drag.vy = 0;
    }
    // what the rays see: the throw, eased so the colours don't flicker with the hand
    const still = drag.on && performance.now() - drag.t > 80;
    const ease = 1 - Math.exp(-step * 14);
    throwV = [lerp(throwV[0], still ? 0 : drag.vx, ease), lerp(throwV[1], still ? 0 : drag.vy, ease)];
    // the field drifts up as you scroll through, and sits wherever you have dragged it
    const sp = clamp((T - E.expand - .3) / (E.message - E.expand - .3));
    const drift = (T - E.expand) * vh * .55;
    const look = looksAt(sp);
    for (const k in look) { look[k][0] *= grow; look[k][2] *= grow; }
    title.style.opacity = span(T, E.expand + .45, E.expand + .85);
    title.style.transform = `translateY(${(1 - span(T, E.expand + .45, E.expand + .85)) * 30}px)`;
    hint.style.opacity = span(T, E.expand + .6, E.expand + .9) * (1 - leave);
    state = { x, y, w, h, look, off: [drag.ox + (PW - vw) / 2, drag.oy + drift] };
    // flat field: same window, the block shifted (it repeats, so a shift past its size starts over)
    if (!gl || !painted) {
      const z = w / vw, ox = Math.min(wrap(state.off[0], PW), Math.max(0, PW - vw)), oy = Math.min(wrap(state.off[1], PH), Math.max(0, PH - vh));
      tilesEl.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${z.toFixed(4)}) translate3d(${(-ox).toFixed(1)}px,${(-oy).toFixed(1)}px,0)`;
      tilesEl.style.transformOrigin = '0 0';
    }
    if (gl && painted) draw();
  }
  function draw() {
    const L = state.look;
    gl.uniform1i(U.tex, 0);
    gl.uniform2f(U.res, canvas.width, canvas.height);
    gl.uniform1f(U.dpr, dpr);
    gl.uniform4f(U.win, state.x, state.y, Math.max(1, state.w), Math.max(1, state.h));
    gl.uniform2f(U.period, PW, PH);
    gl.uniform2f(U.off, wrap(state.off[0], PW), wrap(state.off[1], PH));
    gl.uniform3f(U.dFlare, ...L.flare); gl.uniform3f(U.dPrism, ...L.prism); gl.uniform3f(U.dBend, ...L.bend); gl.uniform3f(U.dTunnel, ...L.tunnel);
    gl.uniform2f(U.throwV, throwV[0], throwV[1]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  // ---- what is under a point: run the same bends, then find the piece in the block ----
  function pieceAt(cx, cy) {
    const lx = (cx - state.x) / state.w, ly = (cy - state.y) / state.h;
    if (lx < 0 || lx > 1 || ly < 0 || ly > 1) return -1;
    const [qx, qy] = sourceOf(lx, ly, state.w / state.h, state.look);
    const px = wrap(qx * state.w + state.off[0], PW), py = wrap(qy * state.h + state.off[1], PH);
    return tiles.findIndex(p => px >= p.x && px <= p.x + p.w && py >= p.y && py <= p.y + p.h);
  }
  // keyboard: the flat tiles stay focusable links under the lens
  tilesEl.addEventListener('focusin', e => { const a = e.target.closest('.tile'); if (a) nameEl.textContent = a.getAttribute('aria-label'); });

  return { layout, update };
}
