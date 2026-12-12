// Numbers + Explore work. A dark window onto the work rises beside the numbers
// line, then opens out to fill the screen while a lens bends the collage. The
// collage scrolls up under the lens; every piece opens its project.
// Without WebGL (and in the Site Editor's Edit mode) the same collage shows flat.
import { t, lines, esc, thumb, mediaHTML, deal, rng, clamp, lerp, span, ease, EDITING } from './content.js';

const VERT = `attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;
const FRAG = `precision highp float;
uniform sampler2D tex;uniform vec2 res;uniform vec4 win;uniform vec2 view;uniform vec2 col;uniform float scroll;uniform float bend;uniform float dpr;
vec2 lens(vec2 l,float k){vec2 c=l-.5;float a=win.z/win.w;vec2 q=c*vec2(a,1.);float r2=dot(q,q);float f=(1.-.5*k)+k*1.05*r2;return c*f+.5;}
vec3 pick(vec2 l){vec2 cp=vec2(l.x*view.x,l.y*view.y+scroll);vec2 uv=cp/col;if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.)return vec3(.04);return texture2D(tex,uv).rgb;}
void main(){vec2 px=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y)/dpr;vec2 l=(px-win.xy)/win.zw;
float k=bend;vec3 c;c.r=pick(lens(l,k*1.045)).r;c.g=pick(lens(l,k)).g;c.b=pick(lens(l,k*.955)).b;
vec2 q=(l-.5)*vec2(win.z/win.w,1.);float v=smoothstep(1.25,.35,length(q));c*=mix(1.,.55+.45*v,k);gl_FragColor=vec4(c,1.);}`;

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

  // ---- the collage: every project picture, laid out in columns ----
  const items = deal();
  const tiles = [];
  let colW = 0, colH = 0, vw = 0, vh = 0;
  function buildTiles() {
    vw = innerWidth; vh = innerHeight;
    const cols = vw < 700 ? 2 : vw < 1100 ? 3 : 4, gap = vw < 700 ? 6 : 10;
    const w = (vw - gap * (cols + 1)) / cols;
    const target = vh * 3.4;
    const heights = Array(cols).fill(gap), place = [];
    let i = 0;
    if (items.length) {
      while (Math.min(...heights) < target && i < 400) {
        const it = items[i % items.length], m = thumb(it.src, 'l');
        const ratio = clamp(m ? m.h / m.w : .75, .62, 1.35);
        const c = heights.indexOf(Math.min(...heights));
        const h = w * ratio;
        place.push({ it, m, x: gap + c * (w + gap), y: heights[c], w, h, c });
        heights[c] += h + gap; i++;
      }
      // even the bottoms: the last piece in each column stretches down
      const bottom = Math.max(...heights);
      for (let c = 0; c < cols; c++) { const last = [...place].reverse().find(p => p.c === c); if (last) last.h += bottom - heights[c]; }
      colH = bottom;
    } else colH = vh;
    colW = vw;
    tilesEl.style.height = colH + 'px';
    tilesEl.innerHTML = place.map((p, j) => `<a class="tile" href="/projects/${esc(p.it.slug)}/" data-project-link="${esc(p.it.slug)}" data-i="${j}" aria-label="${esc(p.it.title)}" style="left:${p.x.toFixed(1)}px;top:${p.y.toFixed(1)}px;width:${p.w.toFixed(1)}px;height:${p.h.toFixed(1)}px">${mediaHTML(p.m, p.it.title)}</a>`).join('');
    tiles.length = 0; place.forEach(p => tiles.push(p));
    // the live collage plays its own videos only when shown flat
    if (gl) tilesEl.querySelectorAll('video').forEach(v => v.pause());
    paintSoon();
  }
  tilesEl.addEventListener('click', e => { const a = e.target.closest('[data-project-link]'); if (!a || EDITING) return; e.preventDefault(); open(a.dataset.projectLink); });

  // ---- WebGL: the collage painted once into a texture, bent in the shader ----
  let gl = null, prog, texObj, U = {}, paintCanvas, scale = 1, painted = false;
  if (!EDITING && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    try { gl = canvas.getContext('webgl', { antialias: false, premultipliedAlpha: false }); } catch (e) { gl = null; }
  }
  if (gl) {
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    try {
      prog = gl.createProgram();
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog);
      gl.useProgram(prog);
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      ['tex', 'res', 'win', 'view', 'col', 'scroll', 'bend', 'dpr'].forEach(n => { U[n] = gl.getUniformLocation(prog, n); });
      texObj = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, texObj);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      paintCanvas = document.createElement('canvas');
      root.classList.add('gl');
    } catch (e) { console.warn('Explore lens unavailable:', e); gl = null; root.classList.remove('gl'); }
  }
  let paintTimer = 0;
  function paintSoon() { if (!gl) return; clearTimeout(paintTimer); paintTimer = setTimeout(paint, 60); }
  function paint() {
    if (!gl) return;
    const max = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), 8192);
    scale = Math.min(Math.min(devicePixelRatio || 1, 1.5), max / colW, max / colH);
    paintCanvas.width = Math.round(colW * scale); paintCanvas.height = Math.round(colH * scale);
    const g = paintCanvas.getContext('2d');
    g.fillStyle = '#0b0b0c'; g.fillRect(0, 0, paintCanvas.width, paintCanvas.height);
    let waiting = 0;
    tilesEl.querySelectorAll('.tile').forEach((a, j) => {
      const p = tiles[j], m = a.querySelector('img,video');
      g.fillStyle = '#1a1a1c'; g.fillRect(p.x * scale, p.y * scale, p.w * scale, p.h * scale);
      if (!m) return;
      const ready = m.tagName === 'IMG' ? m.complete && m.naturalWidth : m.readyState >= 2;
      if (!ready) { waiting++; m.addEventListener(m.tagName === 'IMG' ? 'load' : 'loadeddata', paintSoon, { once: true }); return; }
      const iw = m.naturalWidth || m.videoWidth, ih = m.naturalHeight || m.videoHeight;
      const s = Math.max(p.w / iw, p.h / ih), sw = p.w / s, sh = p.h / s;
      try { g.drawImage(m, (iw - sw) / 2, (ih - sh) / 2, sw, sh, p.x * scale, p.y * scale, p.w * scale, p.h * scale); } catch (e) {}
    });
    gl.bindTexture(gl.TEXTURE_2D, texObj);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, paintCanvas);
    painted = true; dirty = true;
  }

  let dirty = true, dpr = 1;
  function layout() {
    buildTiles();
    if (gl) {
      dpr = Math.min(devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(innerWidth * dpr); canvas.height = Math.round(innerHeight * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      dirty = true;
    }
  }

  // the window's place: the panel beside the numbers, then the whole screen
  const panel = () => vw < 900
    ? { x: 16, y: vh * .14, w: vw - 32, h: vh * .42 }
    : { x: vw * .0444, y: vh * .117, w: vw * .524, h: vh * .78 };

  let E = {}, state = { x: 0, y: 0, w: 1, h: 1, scroll: 0, bend: 0 }, hover = -1;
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
    if (!on) return;
    const P = panel();
    const rise = span(T, E.numbers - .35, E.numbers + .15, v => 1 - Math.pow(1 - clamp(v), 3));
    const grow = span(T, E.expand, E.expand + .8);
    const leave = span(T, E.message - .1, E.message + .7);
    const x = lerp(P.x, 0, grow), w = lerp(P.w, vw, grow);
    const y = lerp(P.y + (1 - rise) * vh * .95, 0, grow), h = lerp(P.h, vh, grow);
    const round = lerp(vw < 900 ? 18 : 24, 0, grow);
    win.style.setProperty('--ct', y.toFixed(1) + 'px'); win.style.setProperty('--cl', x.toFixed(1) + 'px');
    win.style.setProperty('--cr', (vw - x - w).toFixed(1) + 'px'); win.style.setProperty('--cb', Math.max(0, vh - y - h).toFixed(1) + 'px');
    win.style.setProperty('--cround', round.toFixed(1) + 'px');
    root.style.transform = leave ? `translateY(${(-leave * vh).toFixed(1)}px)` : '';
    // the collage scrolls up under the lens once the window is open
    const sp = clamp((T - E.expand - .3) / (E.message - E.expand - .3));
    const scroll = lerp(vh * .15, Math.max(0, colH - vh), ease(sp));
    const bend = lerp(0, vw < 700 ? .55 : .8, grow) * (1 - leave * .6);
    title.style.opacity = span(T, E.expand + .45, E.expand + .85);
    title.style.transform = `translateY(${(1 - span(T, E.expand + .45, E.expand + .85)) * 30}px)`;
    hint.style.opacity = span(T, E.expand + .6, E.expand + .9) * (1 - leave);
    state = { x, y, w, h, scroll, bend };
    // flat collage: same window, same scroll
    if (!gl || !painted) {
      const z = w / vw;
      tilesEl.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${z.toFixed(4)}) translate3d(0,${(-scroll).toFixed(1)}px,0)`;
      tilesEl.style.transformOrigin = '0 0';
    }
    if (gl && painted) draw();
  }
  function draw() {
    gl.uniform1i(U.tex, 0);
    gl.uniform2f(U.res, canvas.width, canvas.height);
    gl.uniform1f(U.dpr, dpr);
    gl.uniform4f(U.win, state.x, state.y, Math.max(1, state.w), Math.max(1, state.h));
    gl.uniform2f(U.view, vw, vh);
    gl.uniform2f(U.col, colW, colH);
    gl.uniform1f(U.scroll, state.scroll);
    gl.uniform1f(U.bend, state.bend);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  // ---- clicks and hover through the lens: undo the bend to find the piece ----
  function pieceAt(cx, cy) {
    const lx = (cx - state.x) / state.w, ly = (cy - state.y) / state.h;
    if (lx < 0 || lx > 1 || ly < 0 || ly > 1) return -1;
    const a = state.w / state.h, k = state.bend;
    const qx = (lx - .5) * a, qy = ly - .5, r2 = qx * qx + qy * qy, f = (1 - .5 * k) + k * 1.05 * r2;
    const px = ((lx - .5) * f + .5) * vw, py = ((ly - .5) * f + .5) * vh + state.scroll;
    return tiles.findIndex(p => px >= p.x && px <= p.x + p.w && py >= p.y && py <= p.y + p.h);
  }
  canvas.addEventListener('pointermove', e => {
    const i = pieceAt(e.clientX, e.clientY);
    if (i === hover) return; hover = i;
    nameEl.textContent = i >= 0 ? tiles[i].it.title : '';
    canvas.style.cursor = i >= 0 ? 'pointer' : 'default';
  });
  canvas.addEventListener('pointerleave', () => { hover = -1; nameEl.textContent = ''; });
  canvas.addEventListener('click', e => { const i = pieceAt(e.clientX, e.clientY); if (i >= 0) open(tiles[i].it.slug); });
  // keyboard: the flat tiles stay focusable links under the lens
  tilesEl.addEventListener('focusin', e => { const a = e.target.closest('.tile'); if (a) nameEl.textContent = a.getAttribute('aria-label'); });

  return { layout, update };
}
