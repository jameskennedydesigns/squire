// Numbers + Explore work. A dark window onto the work rises beside the numbers
// line, then opens out to fill the screen. Inside it the work is an endless
// field: drag (or swipe) any way and it keeps going; every piece opens its
// project. The field is seen through a prism that draws the pictures out
// towards the edges into split-colour rays, the way light does through glass.
// A fast throw draws them out along the way it goes.
// Without WebGL (and in the Site Editor's Edit mode) the same field shows flat.
import { t, lines, esc, thumb, mediaHTML, WORK, rng, clamp, lerp, span, EDITING, cvImg, clipOf } from './content.js';
import { PAPER } from './theme.js';
const smooth = v => v * v * (3 - 2 * v);

const VERT = `attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;
const FRAG = `precision highp float;
uniform sampler2D tex;
uniform vec2 res;      // the canvas in device pixels
uniform float dpr;
uniform vec4 win;      // the window: x, y, w, h in page pixels
uniform vec2 period;   // the field repeats every period page pixels
uniform vec2 off;      // where the field is: page pixels
uniform float zoom;    // how large the field is seen: 1 opened out, smaller while it is the panel
uniform vec3 dFlare, dPrism, dBend, dTunnel;
uniform vec2 throwV;   // how fast it is being thrown, page pixels a second
uniform vec2 warp;     // the way out: every point pulled towards the middle (k) and seen nearer (z), drawn out into rays
uniform float whiten;  // and gone to the paper
uniform vec3 paperC;   // the page's colour (light or dark theme)
uniform float burst;   // the burst of coloured light the phone comes through
uniform float lift;    // the rushing field turns to pastel light rather than dark as it goes
uniform float veil;    // 1: the window is empty (its pieces arrive as the brands stack's cards land in their places)

float ease(float x) { x = clamp(x, 0.0, 1.0); return x * x * (3.0 - 2.0 * x); }
// red at 0, through green, to blue at 1, mostly white
vec3 spectrum(float t) {
  vec3 c = clamp(abs(mod(t * 4.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  return mix(vec3(1.0), c, 0.85);
}
vec3 field(vec2 p) { return texture2D(tex, (p / zoom + off) / period).rgb; }

void main() {
  vec2 px = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y) / dpr;
  vec2 size = win.zw;
  vec2 q = (px - win.xy) / size;
  float aspect = size.x / size.y;
  // a point at radius r from the middle is seen at r / sqrt(1 + k²r²), z times nearer: all round the middle is
  // drawn out into rays
  float rayed = 0.0, warped = 0.0;
  if (warp.x > 0.0 || warp.y != 1.0) {
    vec2 b = (q - 0.5) * vec2(aspect, 1.0);
    float r = length(b), kr = warp.x * r;
    float len = r / sqrt(1.0 + kr * kr) / warp.y;
    rayed = kr * kr / (1.0 + kr * kr);
    warped = len;
    q = 0.5 + (r > 0.0 ? b / r * len : vec2(0.0)) / vec2(aspect, 1.0);
  }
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
  // grows with the square of the distance from the very middle, as a lens does: nowhere a step, so no shape shows
  float rim = length(2.0 * m);
  float soft = min(1.0, 0.5 * rim * rim);
  float outward = size.x * soft * (dPrism.z + dBend.z + dTunnel.z);
  float across = size.x * dFlare.z * lane;
  vec2 p = q * size, c = p - 0.5 * size;
  float dist = length(c);
  vec2 dir = dist > 0.0 ? c / dist : vec2(0.0);
  float shorter = min(size.x, size.y);
  outward += size.y * 0.42 * rayed * warped;
  vec2 stretch = dir * outward + vec2(0.0, m.y < 0.0 ? -across : across);
  // thrown: drawn out along the way it goes, laid end to end with the rest
  float speed = length(throwV);
  if (speed > 1.0) {
    vec2 way = throwV / speed;
    stretch += (dot(way, dir) < 0.0 ? -way : way) * min(speed * 0.03, shorter * 0.025);
  }
  float reach = length(stretch);
  // the same taps everywhere, however far it is drawn out: where it is hardly drawn out at all they land on the one
  // point, so there is no edge anywhere between a plain pixel and a drawn-out one, and no ring where the count would step
  vec2 way = reach > 0.0 ? stretch / reach : vec2(0.0);
  // each pixel starts its taps at a place of its own: the steps show as grain, not as bands
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 sum = vec3(0.0), weights = vec3(0.0);
  for (int i = 0; i < 16; i++) {
    float t = (float(i) + grain) / 16.0;
    vec3 k = spectrum(t);
    sum += field(p + way * reach * (t - 0.5)) * k;
    weights += k;
  }
  vec3 colour = sum / weights;
  // a little darker towards the rim, as through a lens
  colour *= mix(1.0, 0.82, ease(rim - 0.55) * clamp(dBend.x + dTunnel.x, 0.0, 1.0));
  vec3 paper = paperC;
  colour = mix(colour, vec3(0.043, 0.043, 0.047), veil);
  colour = mix(colour, colour * 0.25 + 0.78, lift);
  colour = mix(colour, paper, whiten);
  if (burst > 0.0) {
    // light breaking through: rays from the middle, white at the heart, the colours parting along each ray
    vec2 o = (px - win.xy - 0.5 * size) / min(size.x, size.y);
    float r = length(o), a = atan(o.y, o.x);
    float bands = 0.5 + 0.5 * sin(a * 3.0 + 1.3) * sin(a * 7.0 - 0.6) + 0.25 * sin(a * 17.0 + 2.0);
    float reachOut = smoothstep(0.08, 0.9, r) * (1.0 - smoothstep(0.9, 1.6, r) * 0.4);
    vec3 hue = spectrum(fract(a / 6.2831853 * 2.0 + r * 0.8));
    hue = mix(vec3(1.0), clamp(hue * 1.3 - 0.12, 0.0, 1.0), 0.9);
    float k = burst * clamp(bands, 0.0, 1.0) * reachOut;
    colour = mix(colour, hue * mix(1.0, 0.72, smoothstep(0.3, 1.2, r)), k);
  }
  colour += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  gl_FragColor = vec4(colour, 1.0);
}`;

// how the distortion changes as the field goes by (the share of the way through the section)
const LOOKS = { bend: { reach: 45, smear: 18, split: 12 }, prism: { reach: 55, smear: 30, split: 40 }, flare: { reach: 42, smear: 44, split: 32 }, tunnel: { reach: 45, smear: 10, split: 6 } };
// the work is seen through the prism alone: it comes up as the window opens and breathes as you scroll on
const MODES = [
  { mode: 'prism', keys: [[0, 38], [.2, 58], [.45, 68], [.7, 52], [1, 62]] }
];
const BLENDS = .08;
const quintic = x => { const t = clamp(x); return t * t * t * (t * (6 * t - 15) + 10); };
const keyed = (keys, e) => {
  if (e <= keys[0][0]) return keys[0][1];
  for (let n = 1; n < keys.length; n++) { const [a, b] = [keys[n - 1], keys[n]]; if (e <= b[0]) return lerp(a[1], b[1], quintic((e - a[0]) / (b[0] - a[0]))); }
  return keys[keys.length - 1][1];
};
function looksAt(e) {
  const out = { bend: [0, 0, 0], prism: [0, 0, 0], flare: [0, 0, 0], tunnel: [0, 0, 0] };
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
const PI = Math.PI;
const pot = n => { let p = 1; while (p < n) p *= 2; return p; };
const wrap = (v, n) => ((v % n) + n) % n;
const wrapS = (v, n) => wrap(v + n / 2, n) - n / 2;     // the nearest way round, either side of 0
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

export function createExplore(stage, { open }) {
  const nums = stage.querySelector('.numbers'), line = nums.querySelector('.numbers-line');
  const root = stage.querySelector('.explore'), win = root.querySelector('.explore-window');
  const tilesEl = root.querySelector('.explore-tiles'), canvas = root.querySelector('.explore-gl');
  const title = root.querySelector('.explore-title'), hint = root.querySelector('.explore-hint'), nameEl = root.querySelector('.explore-name');
  root.querySelector('.explore-hint-text').textContent = t('scenes.explore.hint');
  if (!t('scenes.explore.hint')) hint.hidden = true;
  const nextBtn = root.querySelector('.explore-next');
  nextBtn.querySelector('.explore-next-label').textContent = t('scenes.explore.next') || 'Next';
  title.textContent = lines('scenes.explore.title').join('\n');

  // ---- the numbers line, letter by letter ----
  const L = lines('scenes.numbers.left'), Rr = lines('scenes.numbers.right');
  const chs = s => [...s].map(ch => `<span class="ch">${esc(ch)}</span>`).join('');
  line.innerHTML = L.map((l, i) => `<span class="row i${Math.min(i, 2)}">${i === 0 ? chs('→ ') : ''}${chs(l)}</span>`).join('') + (Rr.length ? `<span class="right">${Rr.map(l => `<span class="row">${chs(l)}</span>`).join('')}</span>` : '');
  const letters = [...line.querySelectorAll('.ch')];
  const r0 = rng(99);
  const order = letters.map((el, i) => ({ el, at: i / letters.length * .55 + r0() * .45, on: false }));

  // ---- the field: every picture of every case study, each once, in one block that wraps round every way. Dealt a
  // project at a time (covers first), so a piece's neighbours come from other projects; the same file, or two files
  // with the same still, shows once. A project with no pictures shows its name on black. ----
  const items = (() => {
    const out = [], seen = new Set(), most = Math.max(0, ...WORK.map(w => w.pics.length));
    for (let i = 0; i < most; i++) for (const w of WORK) {
      const src = w.pics[i]; if (!src) continue;
      const m = thumb(src, 'l'), key = (m && (m.poster || m.url)) || src;
      if (seen.has(src) || seen.has(key)) continue;
      seen.add(src); seen.add(key);
      out.push({ src, slug: w.slug, title: w.title, year: w.year });
    }
    WORK.forEach(w => { if (!out.some(o => o.slug === w.slug)) out.push({ src: '', slug: w.slug, title: w.title, year: w.year }); });
    return out;
  })();
  const nProjects = Math.max(1, WORK.length);
  const tiles = [];
  let PW = 1, PH = 1, vw = 0, vh = 0, Z = 1;
  // the panel beside the numbers holds three rows of pieces, whole, edge to edge: the brands stack is dealt into
  // them row by row. Opened out, the field is seen Z times larger, so the screen is a piece and a half high.
  // The field is laid out at that opened-out size (so it stays sharp there) and seen smaller while it is the panel.
  const ROWS = 3;
  // The most texture the whole block may be painted into: wide screens with a GPU that allows it get 8192 x 4096, so
  // the opened-out pieces stay sharp now that every picture has its place; phones 4096 x 2048; the rest 4096 square.
  // The block is laid out about as wide against high as this, so both ways get the same sharpness.
  function texBudget() {
    const max = gl ? gl.getParameter(gl.MAX_TEXTURE_SIZE) : 4096;
    if (innerWidth < 700) return [Math.min(max, 4096), Math.min(max, 2048)];
    if (max >= 8192 && innerWidth >= 1100) return [8192, 4096];
    return [Math.min(max, 4096), Math.min(max, 4096)];
  }
  function buildTiles() {
    vw = innerWidth; vh = innerHeight;
    const small = vw < 700, P = panel();
    const cols0 = Math.max(2, Math.round(P.w / (P.h / ROWS * .78)));
    const cw0 = P.w / cols0, ch0 = P.h / ROWS;
    Z = Math.max(1, Math.min(vh / (1.5 * ch0), vw / (1.6 * cw0)));
    const cw = cw0 * Z, ch = ch0 * Z, gap = (small ? 6 : 10) * Z, w = cw - gap, h = ch - gap;
    // The block's rows and columns: at least enough to fill the panel and the opened-out screen with some over, an
    // even number of rows (every other row sits half a piece over, and the block must wrap onto itself), as
    // wide against high as the texture it is painted into (texBudget), and as many pieces as there are pictures without going
    // over: no picture shows twice. A column count that is a multiple of the projects is passed over, so a piece
    // doesn't sit over another of its own project. Only with too few pictures to fill even that do they repeat.
    const n = Math.max(1, items.length);
    const minC = Math.max(cols0 + 1, Math.ceil(vw * 1.25 / cw)), minR = 2 * Math.ceil(Math.max(ROWS + 1, Math.ceil(vh * 1.25 / ch)) / 2);
    const [bw, bh] = texBudget(), aim = bw / bh;
    let cols = minC, perCol = minR, best = Infinity;
    if (minC * minR <= n) {
      for (let r = minR; r * minC <= n; r += 2) {
        const c = Math.floor(n / r);
        for (const cc of [c, c - 1]) {
          if (cc < minC) continue;
          const score = (n - cc * r) + 8 * Math.abs(Math.log(cc * cw / (r * ch) / aim)) + (cc % nProjects ? 0 : 3);
          if (score < best) { best = score; cols = cc; perCol = r; }
        }
      }
    }
    PW = cols * cw; PH = perCol * ch;
    const place = [];
    for (let r = 0; r < perCol; r++) for (let c = 0; c < cols; c++) {
      const odd = r % 2, it = items[(r * cols + c) % n] || { src: '', slug: '', title: '' };
      const x = gap / 2 + (c + odd * .5) * cw, y = gap / 2 + r * ch;
      place.push({ it, m: pieceMedia(it.src), x, y, w, h, c });
      // the last piece of a shifted row runs past the block's edge: it shows again at the start of the row
      if (x + w > PW) place.push({ it, m: pieceMedia(it.src), x: x - PW, y, w, h, c, ghost: true });
    }
    tilesEl.style.height = PH + 'px'; tilesEl.style.width = PW + 'px';
    tilesEl.innerHTML = place.map((p, j) => `<a class="tile" href="/projects/${esc(p.it.slug)}/" data-project-link="${esc(p.it.slug)}" data-i="${j}"${cvImg(p.it.slug, p.it.src)}${p.ghost ? ' tabindex="-1" aria-hidden="true"' : ''} aria-label="${esc(p.it.title)}" style="left:${p.x.toFixed(1)}px;top:${p.y.toFixed(1)}px;width:${p.w.toFixed(1)}px;height:${p.h.toFixed(1)}px">${p.m ? mediaHTML(p.m, p.it.title) : `<span class="tile-name"><small>${esc(p.it.year || '')}</small>${esc(p.it.title)}</span>`}</a>`).join('');
    tiles.length = 0; place.forEach(p => tiles.push(p));
    paintSoon();
  }
  // A piece's picture: its still, or for a video or GIF its card-sized looping clip. Through the lens the field is
  // one painted texture, so there the piece is painted from its still and the clip (one shared player per picture)
  // is drawn into the texture frame by frame while it is in view (playClips). In the Site Editor it stays still.
  const clips = new Map();
  function pieceMedia(src) {
    const m = thumb(src, 'l'), c = !EDITING && clipOf(src);
    if (!m || !c) return m;
    if (gl) {
      if (!clips.has(src)) {
        const v = document.createElement('video');
        v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'none'; v.setAttribute('aria-hidden', 'true'); v.src = c;
        v.fresh = true;
        if (v.requestVideoFrameCallback) { const tick = () => { v.fresh = true; v.requestVideoFrameCallback(tick); }; v.requestVideoFrameCallback(tick); }
        clips.set(src, v);
      }
      return m.video ? (m.poster ? { ...m, url: m.poster, video: false } : m) : m;
    }
    return { ...m, url: c, video: true, poster: m.video ? m.poster || '' : m.url };
  }
  tilesEl.addEventListener('click', e => { const a = e.target.closest('[data-project-link]'); if (!a || EDITING) return; e.preventDefault(); if (moved < 6) openPiece(+a.dataset.i); });
  // the piece last opened: coming back, the field centres on it
  let lastPiece = -1;
  const openPiece = i => { if (!tiles[i]) return; lastPiece = i; open(tiles[i].it.slug); };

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
      ['tex', 'res', 'dpr', 'win', 'period', 'off', 'dFlare', 'dPrism', 'dBend', 'dTunnel', 'throwV', 'warp', 'whiten', 'burst', 'lift', 'veil', 'zoom', 'paperC'].forEach(n => { U[n] = gl.getUniformLocation(prog, n); });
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
    const [bw, bh] = texBudget();
    const k = Math.min(devicePixelRatio || 1, 1.5);
    const cw = Math.min(bw, pot(PW * k)), ch = Math.min(bh, pot(PH * k));
    paintCanvas.width = cw; paintCanvas.height = ch;
    const sx = cw / PW, sy = ch / PH;
    const g = paintCanvas.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.fillStyle = '#0b0b0c'; g.fillRect(0, 0, cw, ch);
    tilesEl.querySelectorAll('.tile').forEach((a, j) => {
      const p = tiles[j], m = a.querySelector('img,video');
      g.fillStyle = '#1a1a1c'; g.fillRect(p.x * sx, p.y * sy, p.w * sx, p.h * sy);
      if (!m) { nameCard(g, p.it, p.x * sx, p.y * sy, p.w * sx, p.h * sy); return; }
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

  // a piece with no picture yet: the project's name on black, as the cards dealt into the window show it (deck.js)
  function nameCard(g, it, X, Y, w, h) {
    const font = getComputedStyle(document.body).fontFamily || 'sans-serif', pad = w * .078;
    g.fillStyle = '#111113'; g.fillRect(X, Y, w, h);
    g.fillStyle = '#f5f5f7'; g.textBaseline = 'alphabetic';
    let size = w * .234; g.font = `500 ${size}px ${font}`;
    while (g.measureText(it.title).width > w - pad * 2 && size > 8) { size -= 2; g.font = `500 ${size}px ${font}`; }
    g.fillText(it.title, X + pad, Y + h - pad * 1.4);
    if (it.year) { g.globalAlpha = .55; g.font = `500 ${w * .043}px ${font}`; g.fillText(it.year, X + pad, Y + pad * 1.6); g.globalAlpha = 1; }
  }
  document.fonts?.ready.then(() => paintSoon());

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
    if (moved < 6 && gl && e.type === 'pointerup') { const i = pieceAt(e.clientX, e.clientY); if (i >= 0 && !EDITING) openPiece(i); }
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

  // the field holds still while the window is a panel (so the cards that fill it stay where they land), then
  // drifts up as you scroll through, easing into its pace
  const driftAt = (T, tl) => { const d = T - tl.expand; return vh * .55 * (d <= 0 ? 0 : d < .8 ? d * d / 1.6 : d - .4); };
  // the field's point under the window's middle: the panel's top-left corner sits on a piece's corner, so the panel
  // shows whole rows and columns; dragging and scrolling move it on from there
  const anchor = (P, drift) => [Z * P.w / 2 + drag.ox, Z * P.h / 2 + drag.oy + drift];
  // whether the window waits empty for the falling cards (set from main when the cards are drawn in WebGL)
  let veiledAt = null;
  const pend = [0, 0];
  let E = {}, state = { x: 0, y: 0, w: 1, h: 1, look: looksAt(0), out: null, off: [0, 0] }, throwV = [0, 0];
  function update(T, time, dt, tl) {
    E = tl;
    if (back.wanted && performance.now() - back.wanted.at > 700) { back.wanted = null; root.classList.remove('returning'); }   // came back somewhere else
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
    const on = T > E.numbers - .35 && T < E.message + .35;
    root.classList.toggle('on', on);
    if (!on) { drag.on = false; open01 = 0; return; }
    const P = panel();
    const rise = span(T, E.numbers - .35, E.numbers + .15, v => 1 - Math.pow(1 - clamp(v), 3));
    const grow = span(T, E.expand, E.expand + .8);
    // the way out: the field is drawn into rays and goes to the paper, then light breaks through for the phone
    const leave = span(T, E.message - 1.1, E.message - .45);
    const out = { k: 16 * leave * leave, z: 1 + 1.8 * leave * leave, lift: Math.pow(span(T, E.message - 1.0, E.message - .6), 1.5), whiten: smooth(span(T, E.message - .78, E.message - .52)), burst: 0 };   // the phones' own lens takes the light from here (phones.js)
    open01 = grow * (1 - leave);
    root.classList.toggle('open', open01 > .5);
    const x = lerp(P.x, 0, grow), w = lerp(P.w, vw, grow);
    const y = lerp(P.y + (1 - rise) * vh * .95, 0, grow), h = lerp(P.h, vh, grow);
    const round = lerp(vw < 900 ? 18 : 24, 0, grow);
    win.style.setProperty('--ct', y.toFixed(1) + 'px'); win.style.setProperty('--cl', x.toFixed(1) + 'px');
    win.style.setProperty('--cr', (vw - x - w).toFixed(1) + 'px'); win.style.setProperty('--cb', Math.max(0, vh - y - h).toFixed(1) + 'px');
    win.style.setProperty('--cround', round.toFixed(1) + 'px');
    root.classList.toggle('leaving', leave > 0);
    root.style.opacity = !gl || !painted ? String(1 - leave) : '';
    // the glide after a throw
    const step = Math.min(dt, .05);
    // scrolling while the page holds at the gallery moves the field instead, eased in
    if (pend[0] || pend[1]) {
      const k = 1 - Math.exp(-step * 10), mx = pend[0] * k, my = pend[1] * k;
      drag.ox += mx; drag.oy += my; pend[0] -= mx; pend[1] -= my;
      if (Math.abs(pend[0]) < .3 && Math.abs(pend[1]) < .3) pend[0] = pend[1] = 0;
    }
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
    const sp = clamp((T - E.expand - .3) / (E.message - 1.1 - E.expand - .3));
    const drift = driftAt(T, E);
    const look = looksAt(sp);
    for (const k in look) { look[k][0] *= grow; look[k][2] *= grow; }
    title.style.opacity = span(T, E.expand + .45, E.expand + .85) * (1 - span(T, E.message - 1.15, E.message - .85));
    title.style.transform = `translateY(${(1 - span(T, E.expand + .45, E.expand + .85)) * 30}px)`;
    hint.style.opacity = span(T, E.expand + .6, E.expand + .9) * (1 - leave);
    const nextOn = span(T, E.expand + .6, E.expand + .9) * (1 - span(T, E.message - 1.15, E.message - .95));
    nextBtn.style.opacity = nextOn.toFixed(3);
    nextBtn.classList.toggle('shown', nextOn > .5);
    // as the window opens out the field grows about the window's middle, from the panel's three rows to a piece and
    // a half on the whole screen
    let backTo = -1;
    if (back.wanted && open01 > .5 && leave === 0) { backTo = centreOn(back.wanted.slug, P, drift); back.wanted = null; }
    const zoom = Math.pow(Z, grow - 1), F = anchor(P, drift);
    const veil = veiledAt && T < E.expand && veiledAt(T) ? 1 : 0;
    state = { x, y, w, h, look, out, veil, zoom, off: [F[0] - w / 2 / zoom, F[1] - h / 2 / zoom] };
    tilesEl.style.visibility = veil ? 'hidden' : '';
    // flat field: same window, the block shifted (it repeats, so a shift past its size starts over)
    if (!gl || !painted) {
      const ox = Math.min(wrap(state.off[0], PW), Math.max(0, PW - w / zoom)), oy = Math.min(wrap(state.off[1], PH), Math.max(0, PH - h / zoom));
      tilesEl.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${zoom.toFixed(4)}) translate3d(${(-ox).toFixed(1)}px,${(-oy).toFixed(1)}px,0)`;
      tilesEl.style.transformOrigin = '0 0';
    }
    if (backTo >= 0) playBack(backTo);
    else if (!back.wanted && !back.playing) root.classList.remove('returning');
    if (gl && painted) { playClips(); draw(); }
  }

  // ---- the moving pieces: each clip's current frame drawn into its places in the texture (those in or near the
  // window), about 25 times a second; the players stop when the gallery is out of sight ----
  const scratch = document.createElement('canvas'), sg = scratch.getContext('2d');
  let clipAt = 0, idle = 0;
  function playClips() {
    if (!clips.size || veiledNow()) return;
    clearTimeout(idle); idle = setTimeout(() => clips.forEach(v => v.pause()), 400);
    clips.forEach(v => { if (v.paused) v.play().catch(() => {}); });
    const now = performance.now();
    if (now - clipAt < 40) return;
    clipAt = now;
    const z = state.zoom || 1, fw = state.w / z, fh = state.h / z;
    const lo = [state.off[0] - fw * .5, state.off[1] - fh * .5], hi = [state.off[0] + fw * 1.5, state.off[1] + fh * 1.5];
    const near = (a, w, i, P) => { for (let k = Math.floor((lo[i] - a - w) / P); k <= Math.ceil((hi[i] - a) / P); k++) if (a + k * P < hi[i] && a + k * P + w > lo[i]) return true; return false; };
    const cw = paintCanvas.width, ch = paintCanvas.height, sx = cw / PW, sy = ch / PH;
    let drawn = false;
    gl.bindTexture(gl.TEXTURE_2D, texObj);
    const fresh = new Set(); clips.forEach(v => { if (v.fresh) { fresh.add(v); v.fresh = !v.requestVideoFrameCallback; } });
    for (const p of tiles) {
      const v = clips.get(p.it.src);
      if (!v || !fresh.has(v) || v.readyState < 2 || !v.videoWidth || !near(p.x, p.w, 0, PW) || !near(p.y, p.h, 1, PH)) continue;
      const dx = Math.round(p.x * sx), dy = Math.round(p.y * sy), dw = Math.round(p.w * sx), dh = Math.round(p.h * sy);
      const x0 = Math.max(0, dx), y0 = Math.max(0, dy), x1 = Math.min(cw, dx + dw), y1 = Math.min(ch, dy + dh);
      if (x1 <= x0 || y1 <= y0) continue;
      if (scratch.width !== x1 - x0 || scratch.height !== y1 - y0) { scratch.width = x1 - x0; scratch.height = y1 - y0; }
      const iw = v.videoWidth, ih = v.videoHeight, s = Math.max(dw / iw, dh / ih);
      try {
        sg.drawImage(v, dx - x0 + (dw - iw * s) / 2, dy - y0 + (dh - ih * s) / 2, iw * s, ih * s);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, y0, gl.RGB, gl.UNSIGNED_BYTE, scratch);
        drawn = true;
      } catch (e) {}
    }
    // the smaller copies only show where the lens squeezes the field: they keep up a few times a second
    if (drawn && ++mipTick % 3 === 0) gl.generateMipmap(gl.TEXTURE_2D);
  }
  let mipTick = 0;
  const veiledNow = () => !!state.veil;

  // ---- back from a project: the field centres on the piece that was opened, which shrinks back into its place from
  // the whole screen while the pieces round it come in from every side, each along its line from the middle: the
  // top row from the top of the arc, the middle from left and right, the bottom row from below ----
  const backEl = document.createElement('div');
  backEl.className = 'explore-back'; backEl.setAttribute('aria-hidden', 'true');
  canvas.after(backEl);
  const back = { wanted: null, playing: false, anims: [] };
  function comeBack(slug) {
    if (EDITING || reduced.matches || !slug) return;
    back.wanted = { slug, at: performance.now() };
    root.classList.add('returning');      // nothing shows until the pieces come in
  }
  function centreOn(slug, P, drift) {
    const F = anchor(P, drift);
    let i = tiles[lastPiece] && tiles[lastPiece].it.slug === slug && !tiles[lastPiece].ghost ? lastPiece : -1;
    if (i < 0) {   // opened from somewhere else: the piece of that project nearest the middle
      let best = Infinity;
      tiles.forEach((p, j) => {
        if (p.it.slug !== slug || p.ghost) return;
        const d = wrapS(p.x + p.w / 2 - F[0], PW) ** 2 + wrapS(p.y + p.h / 2 - F[1], PH) ** 2;
        if (d < best) { best = d; i = j; }
      });
    }
    if (i < 0) return -1;
    const p = tiles[i];
    drag.ox += wrapS(p.x + p.w / 2 - F[0], PW); drag.oy += wrapS(p.y + p.h / 2 - F[1], PH);
    drag.vx = drag.vy = 0; pend[0] = pend[1] = 0; throwV = [0, 0];
    return i;
  }
  function playBack(i) {
    back.anims.forEach(a => a.cancel()); back.anims = [];
    backEl.textContent = '';
    const z = state.zoom || 1, cx = state.x + state.w / 2, cy = state.y + state.h / 2;
    const fx = wrap(state.off[0] + state.w / 2 / z, PW), fy = wrap(state.off[1] + state.h / 2 / z, PH);
    const diag = Math.hypot(vw, vh), els = tilesEl.children;
    let centre = null;
    tiles.forEach((p, j) => {
      if (p.ghost) return;
      for (let kx = -1; kx <= 1; kx++) for (let ky = -1; ky <= 1; ky++) {
        const l = cx + (p.x + kx * PW - fx) * z, t = cy + (p.y + ky * PH - fy) * z, w = p.w * z, h = p.h * z;
        if (l > vw || t > vh || l + w < 0 || t + h < 0) continue;
        const card = document.createElement('div');
        card.className = 'eb-card';
        card.style.cssText = `left:${l.toFixed(1)}px;top:${t.toFixed(1)}px;width:${w.toFixed(1)}px;height:${h.toFixed(1)}px`;
        for (const m of (els[j] ? [...els[j].children] : [])) { const c = m.cloneNode(true); card.append(c); if (c.tagName === 'VIDEO') { c.removeAttribute('data-lazy'); if (!c.getAttribute('src') && c.dataset.src) c.src = c.dataset.src; c.muted = true; c.play().catch(() => {}); } }
        backEl.append(card);
        const dx = l + w / 2 - cx, dy = t + h / 2 - cy, d = Math.hypot(dx, dy);
        if (j === i && d < 2) {
          // the piece you opened: from the whole screen back down to its place
          card.classList.add('eb-centre'); centre = card;
          const k = Math.max(vw / w, vh / h);
          back.anims.push(card.animate([{ transform: `scale(${k.toFixed(3)})` }, { transform: 'none' }], { duration: 1100, easing: 'cubic-bezier(.65,0,.25,1)', fill: 'backwards' }));
          continue;
        }
        // the rest: from off the screen, out along the line from the middle through them, nearer ones first
        const push = diag * .75, ux = d ? dx / d : 0, uy = d ? dy / d : 1, delay = 140 + d / diag * 320;
        back.anims.push(card.animate([{ transform: `translate(${(ux * push).toFixed(1)}px,${(uy * push).toFixed(1)}px) scale(1.12)` }, { transform: 'none' }],
          { duration: 1300, delay, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' }));
      }
    });
    if (centre) backEl.append(centre);   // on top while it shrinks
    back.playing = true;
    backEl.classList.add('on');
    const done = () => {
      // the live field (with its prism) fades back in under the pieces
      root.classList.remove('returning');
      backEl.classList.remove('on');
      setTimeout(() => { if (!backEl.classList.contains('on')) { backEl.textContent = ''; back.playing = false; } }, 500);
    };
    Promise.all(back.anims.map(a => a.finished)).then(done, () => {});
  }

  function draw() {
    const L = state.look;
    gl.uniform1i(U.tex, 0);
    gl.uniform2f(U.res, canvas.width, canvas.height);
    gl.uniform1f(U.dpr, dpr);
    gl.uniform4f(U.win, state.x, state.y, Math.max(1, state.w), Math.max(1, state.h));
    gl.uniform2f(U.period, PW, PH);
    gl.uniform2f(U.off, wrap(state.off[0], PW), wrap(state.off[1], PH));
    gl.uniform1f(U.zoom, state.zoom || 1);
    gl.uniform3f(U.dFlare, ...L.flare); gl.uniform3f(U.dPrism, ...L.prism); gl.uniform3f(U.dBend, ...L.bend); gl.uniform3f(U.dTunnel, ...L.tunnel);
    gl.uniform2f(U.throwV, throwV[0], throwV[1]);
    const o = state.out || { k: 0, z: 1, whiten: 0, burst: 0, lift: 0 };
    gl.uniform2f(U.warp, o.k, o.z); gl.uniform1f(U.whiten, o.whiten); gl.uniform1f(U.burst, o.burst); gl.uniform1f(U.lift, o.lift); gl.uniform1f(U.veil, state.veil || 0); gl.uniform3f(U.paperC, PAPER[0], PAPER[1], PAPER[2]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  // ---- what is under a point: run the same bends, then find the piece in the block ----
  function pieceAt(cx, cy) {
    const lx = (cx - state.x) / state.w, ly = (cy - state.y) / state.h;
    if (lx < 0 || lx > 1 || ly < 0 || ly > 1) return -1;
    const [qx, qy] = sourceOf(lx, ly, state.w / state.h, state.look);
    const z = state.zoom || 1, px = wrap(qx * state.w / z + state.off[0], PW), py = wrap(qy * state.h / z + state.off[1], PH);
    return tiles.findIndex(p => px >= p.x && px <= p.x + p.w && py >= p.y && py <= p.y + p.h);
  }
  // where the window and the pieces in it are while it rises beside the numbers (before it opens out):
  // the brands stack's cards fall into these places
  function placesAt(T, tl) {
    if (!tiles.length) return null;
    const P = panel();
    const rise = span(T, tl.numbers - .35, tl.numbers + .15, v => 1 - Math.pow(1 - clamp(v), 3));
    const x = P.x, y = P.y + (1 - rise) * vh * .95, w = P.w, h = P.h, z = 1 / Z;
    const F = anchor(P, driftAt(T, tl)), fx = wrap(F[0], PW), fy = wrap(F[1], PH);
    const out = [];
    for (const p of tiles) if (!p.ghost) for (let kx = -1; kx <= 1; kx++) for (let ky = -1; ky <= 1; ky++) {
      const l = (p.x + kx * PW - fx) * z + w / 2, t = (p.y + ky * PH - fy) * z + h / 2, pw = p.w * z, ph = p.h * z;
      const seen = Math.max(0, Math.min(w, l + pw) - Math.max(0, l)) * Math.max(0, Math.min(h, t + ph) - Math.max(0, t));
      if (seen < 1) continue;
      out.push({ x: x + l, y: y + t, w: pw, h: ph, src: p.it.src, slug: p.it.slug });
    }
    // the order they are filled in: the top row from the left, then the next row down
    out.sort((a, b) => Math.round(a.y - b.y) || a.x - b.x);
    return { win: { x, y, w, h, round: vw < 900 ? 18 : 24 }, tiles: out };
  }
  // keyboard: the flat tiles stay focusable links under the lens
  tilesEl.addEventListener('focusin', e => { const a = e.target.closest('.tile'); if (a) nameEl.textContent = a.getAttribute('aria-label'); });

  // the page's scroll, taken by the field while the page holds at the gallery
  const nudge = (dx, dy) => { pend[0] += dx; pend[1] += dy; };
  return { layout, update, placesAt, nudge, comeBack, nextButton: nextBtn, setVeil: fn => { veiledAt = fn; } };
}
