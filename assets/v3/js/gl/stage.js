// The cards' stage: every card is a sheet of paper drawn in WebGL, then the whole
// frame goes through one last pass that lights the ring the hero's cards come out
// of and draws them out into coloured rays (by the ring, towards the frame's edges
// and behind the pointer).
//
// World units are CSS pixels on the plane z = 0; the eye sits at z = E looking down
// -z, so a point at depth z is seen E / (E - z) times its size. The camera can zoom
// (a longer lens) and shift (in screen pixels).
import { PAPER } from '../theme.js';
import { play, moved } from '../play.js';

export const E = 1000;
const GRID = 18;

const CARD_VS = `
precision highp float;
attribute vec2 aP;
uniform vec2 uView;      // CSS px of the frame
uniform vec4 uCam;       // zoom, shift x, shift y (screen px, y down), unused
uniform vec3 uAt;
uniform vec4 uQ;
uniform vec2 uDims;      // its width and height
uniform vec4 uPaper;     // bend, the line it bends along, flutter, the flutter's phase
uniform vec4 uTube;      // how far its own pose it is, how far along the tube, its roll, on the tube (1) or not (0)
uniform vec4 uWay;       // the way it goes over the ring (x, y) and how far it is pushed (x, y)
uniform vec3 uRing;      // the ring: its radius, the tube's radius, the depth of its top
varying vec2 vUv;
varying vec3 vN;
varying float vShown;

vec3 turned(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }

void main() {
  vUv = aP + 0.5;
  vec2 drawn = aP * uDims;
  float c = cos(uPaper.y), s = sin(uPaper.y);
  float across = drawn.x * c + drawn.y * s;
  float along = -drawn.x * s + drawn.y * c;
  float bent = across, z = 0.0, tilt = 0.0;
  if (abs(uPaper.x) > 1e-4) {
    float r = uDims.x / uPaper.x;
    tilt = across / r;
    bent = r * sin(tilt);
    z = r * (1.0 - cos(tilt));
  }
  // half a wave along its longer side: it sways, it never folds into an S
  float big = max(uDims.x, uDims.y);
  float k = 3.14159265 / big;
  float wave = along * k + uPaper.w;
  z += uPaper.z * big * sin(wave);
  vec3 lie = normalize(vec3(-sin(tilt), -uPaper.z * big * k * cos(wave), cos(tilt)));
  vec3 local = vec3(bent * c - along * s, bent * s + along * c, z);
  vec3 world = uAt + turned(uQ, local);
  vec3 normal = normalize(turned(uQ, vec3(lie.x * c - lie.y * s, lie.x * s + lie.y * c, lie.z)));
  float shown = 1.0;
  if (uTube.w > 0.0) {
    // coming out of the ring: each point of it follows the tube's inner side, up out of the hole and over
    float toward = uTube.x;
    vec2 heading = uWay.xy;
    float rc = cos(uTube.z), rs = sin(uTube.z);
    vec2 d = vec2(drawn.x * rc - drawn.y * rs, drawn.x * rs + drawn.y * rc);
    vec2 side = vec2(-heading.y, heading.x);
    float at = uTube.y + dot(d, heading);
    float top = uRing.y * 1.5707963;
    float off = uRing.y * 2.2689280;
    float rho = uRing.x - uRing.y;
    float h = at;
    vec2 goes = vec2(0.0, 1.0);
    if (at >= 0.0) {
      float t = 3.14159265 - min(at, off) / uRing.y;
      float past = max(0.0, at - off);
      goes = vec2(sin(t), -cos(t));
      rho = uRing.x + uRing.y * cos(t) + past * goes.x;
      h = uRing.y * sin(t) + past * goes.y;
    }
    vec3 tube = vec3(heading * rho + side * dot(d, side) + uWay.zw, uRing.z - uRing.y + h);
    world = mix(tube, world, toward);
    normal = normalize(mix(vec3(heading * -goes.y, goes.x), normal, toward));
    shown = mix(smoothstep(0.0, 0.42 * top, at), 1.0, toward);
  }
  vN = normal;
  vShown = shown;
  float w = max(1.0, ${E.toFixed(1)} - world.z);
  vec2 px = uCam.x * ${E.toFixed(1)} * world.xy + vec2(uCam.y, -uCam.z) * w;
  gl_Position = vec4(px.x / (0.5 * uView.x), px.y / (0.5 * uView.y), 0.0, w);
}`;

const CARD_FS = `
#extension GL_OES_standard_derivatives : enable
precision highp float;
uniform sampler2D uTex;
uniform float uHasTex;
uniform vec2 uCut;       // how much of its picture shows (cut to its shape)
uniform vec4 uLook;      // how much of it shows, its corner (share of its width), haze, shade
uniform vec3 uGround;
uniform vec4 uBox;       // what cuts it, in the canvas's pixels (left, bottom, right, top)
uniform float uBoxRound;
uniform float uBoxOn;
varying vec2 vUv;
varying vec3 vN;
varying float vShown;

void main() {
  if (vShown < 0.003) discard;
  vec2 uv = vUv;
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) { uv.x = 1.0 - uv.x; n = -n; }
  vec2 at = 0.5 + (uv - 0.5) * uCut;
  vec4 col = uHasTex > 0.5 ? texture2D(uTex, vec2(at.x, 1.0 - at.y)) : vec4(0.86, 0.86, 0.88, 1.0);
  // how many pixels in from its edge, round its corners
  vec2 px = max(fwidth(vUv), vec2(1e-6));
  vec2 halfSize = 0.5 / px;
  float r = uLook.y * 0.5 / px.x;
  vec2 q = abs(vUv - 0.5) / px - (halfSize - r);
  float inside = r - length(max(q, 0.0)) - min(max(q.x, q.y), 0.0);
  // a hair of shade along the edge, so a white poster still has a shape on a ground nearly as white
  col.rgb *= 1.0 - 0.14 * min(1.0, uLook.w / 0.35) * (1.0 - smoothstep(0.0, 1.4, inside));
  // lit from the upper left, in front: darker as it turns away
  float lit = dot(n, normalize(vec3(-0.35, 0.5, 0.8)));
  float dim = 1.0 - uLook.w * (1.0 - smoothstep(-0.1, 0.8, lit));
  float keep = 1.0;
  if (uBoxOn > 0.5) {
    vec2 f = gl_FragCoord.xy;
    vec4 b = uBox;
    if (uBoxRound > 0.0) {
      vec2 o = abs(f - 0.5 * (b.xy + b.zw)) - (0.5 * (b.zw - b.xy) - uBoxRound);
      keep = clamp(uBoxRound - length(max(o, 0.0)) - min(max(o.x, o.y), 0.0) + 0.5, 0.0, 1.0);
    } else {
      keep = clamp(f.x - b.x + 0.5, 0.0, 1.0) * clamp(b.z - f.x + 0.5, 0.0, 1.0) * clamp(f.y - b.y + 0.5, 0.0, 1.0) * clamp(b.w - f.y + 0.5, 0.0, 1.0);
    }
  }
  float a = vShown * clamp(inside, 0.0, 1.0) * keep * uLook.x;
  if (a < 0.004) discard;
  vec3 rgb = mix(col.rgb * dim, uGround, uLook.z);
  gl_FragColor = vec4(rgb * a, a);
}`;

const FULL_VS = `attribute vec2 aP; varying vec2 vUv; void main(){ vUv = aP * 0.5 + 0.5; gl_Position = vec4(aP, 0.0, 1.0); }`;

// The last pass: the paper, the sheets over it, the light in the ring's hole, and the rays.
const TAPS = 16;
const COMP_FS = `
precision highp float;
uniform sampler2D uSheets;
uniform vec2 uSize;      // the canvas's pixels
uniform vec2 uCentre;
uniform vec2 uRing;      // radius, the tube's radius (canvas pixels)
uniform float uAppear;
uniform float uPrism;
uniform float uEdges;
uniform float uPixel;
uniform vec3 uPaper;
uniform vec4 uWake[8];   // the pointer's trail: where (canvas pixels, y up) and how fast (pixels a second)
uniform vec2 uNose;
uniform float uStirred;
uniform float uClear;     // 1: no paper behind the sheets, what is under the canvas shows through
varying vec2 vUv;

vec4 tap(vec2 p) {
  vec2 uv = p / uSize;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return vec4(0.0);
  return texture2D(uSheets, uv);
}
// red at 0, through green, to blue at 1
vec3 spectrum(float t) {
  vec3 c = clamp(abs(mod(t * 4.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  return mix(vec3(1.0), c, 0.85);
}
float ease(float x) { x = clamp(x, 0.0, 1.0); return x * x * (3.0 - 2.0 * x); }
vec2 flowAt(vec2 p) {
  vec2 f = vec2(0.0);
  for (int i = 0; i < 8; i++) {
    vec2 d = (p - uWake[i].xy) / (70.0 * uPixel);
    f += uWake[i].zw * exp(-dot(d, d));
  }
  return f;
}
// the sheets at p, drawn out along dir over reach pixels, each colour from its own place on the stretch
vec4 rays(vec2 p, vec2 dir, float reach, out vec3 cover) {
  if (reach < 0.75 * uPixel) {
    vec4 c = tap(p);
    cover = vec3(c.a);
    return c;
  }
  vec3 colour = vec3(0.0);
  vec3 weights = vec3(0.0);
  cover = vec3(0.0);
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float taps = clamp(ceil(reach / (3.0 * uPixel)), 4.0, ${TAPS.toFixed(1)});
  for (int i = 0; i < ${TAPS}; i++) {
    if (float(i) >= taps) break;
    float t = (float(i) + grain) / taps;
    vec4 c = tap(p + dir * reach * (t - 0.5));
    vec3 k = spectrum(t);
    colour += c.rgb * k;
    cover += c.a * k;
    weights += k;
  }
  cover /= weights;
  return vec4(colour / weights, 1.0);
}

void main() {
  vec2 p = vUv * uSize;
  vec2 c = p - uCentre;
  float dist = length(c);
  vec2 dir = dist > 0.0 ? c / dist : vec2(0.0);
  float shorter = min(uSize.x, uSize.y);
  vec2 m = vUv - 0.5;
  // the lens over the whole frame: everything seen larger, most in the middle
  float far0 = dist / shorter;
  float pull = 0.2 * uAppear * exp(-far0 * far0 / ${(2 * .42 * .42).toFixed(4)});
  vec2 flow = uStirred > 0.5 ? flowAt(p) : vec2(0.0);
  float speed = length(flow);
  vec2 seenAt = c * (1.0 - pull) - flow * 0.011 * uPixel;
  float d = length(seenAt);
  // drawn out into rays where the sheets come out of the ring, and again towards the frame's edges
  float x = (d - uRing.x) / uRing.y;
  float near = uPrism * exp(-pow((x + 1.0) / 0.6, 2.0));
  vec2 e = abs(2.0 * vUv - 1.0);
  float far = uEdges * ease((max(e.x, e.y) - 0.8) / 0.2);
  float reach = uRing.y * near * 0.46 + shorter * far * 0.058;
  vec2 stretch = dir * reach;
  if (speed > 1.0) {
    vec2 way = flow / speed;
    float drawn = min(speed * 0.03, shorter / uPixel * 0.035) * uPixel;
    stretch += (dot(way, dir) < 0.0 ? -way : way) * drawn;
  }
  float drawnOut = length(stretch);
  vec2 way = drawnOut > 0.0 ? stretch / drawnOut : dir;
  // the light in the ring's hole falls on the sheets alone: they come out of white
  float light = uAppear * exp(-pow(d / max(0.8 * (uRing.x - uRing.y), 1.0), 2.0));
  vec3 cover;
  vec4 seen = rays(uCentre + seenAt, way, drawnOut, cover);
  vec3 colour = uPaper * (1.0 - cover) + mix(seen.rgb, cover, light);
  if (speed > 1.0) {
    // the flow read a little ahead and a little behind: where it rises or falls the three colours part
    vec2 apart = flow / speed * 20.0 * uPixel;
    vec3 parted = vec3(length(flowAt(p + apart)), speed, length(flowAt(p - apart)));
    vec2 round = (p - uNose) / (0.08 * shorter);
    colour += 0.25 * exp(-dot(round, round)) * (parted - dot(parted, vec3(1.0 / 3.0))) / 1700.0;
  }
  float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 17.0, vec2(0.06711056, 0.00583715))));
  if (uClear > 0.5) {
    // the sheets alone, premultiplied, over whatever is under the canvas
    float a = max(cover.r, max(cover.g, cover.b));
    gl_FragColor = vec4(mix(seen.rgb, cover, light), a);
    return;
  }
  gl_FragColor = vec4(colour + (noise - 0.5) / 255.0, 1.0);
}`;

function program(gl, vs, fs) {
  const sh = (type, src) => {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
  gl.bindAttribLocation(p, 0, 'aP');
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link');
  const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i), name = a.name.replace(/\[0\]$/, ''); u[name] = gl.getUniformLocation(p, a.name); }
  return { p, u };
}

const pot = v => Math.pow(2, Math.round(Math.log2(Math.max(2, v))));

export function createStage(canvas, { still = false } = {}) {
  let gl = null;
  try { gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' }); } catch (e) { gl = null; }
  if (!gl || !gl.getExtension('OES_standard_derivatives')) return null;
  let card, comp;
  try { card = program(gl, CARD_VS, CARD_FS); comp = program(gl, FULL_VS, COMP_FS); } catch (e) { console.warn('The cards fall back to plain pages:', e); return null; }

  // a grid for the sheet, and two triangles for the frame
  const verts = [], idx = [];
  for (let j = 0; j <= GRID; j++) for (let i = 0; i <= GRID; i++) verts.push(i / GRID - .5, j / GRID - .5);
  for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
    const a = j * (GRID + 1) + i, b = a + 1, c = a + GRID + 1, d = c + 1;
    idx.push(a, b, d, a, d, c);
  }
  const gridBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, gridBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
  const gridIdx = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gridIdx); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
  const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

  // ---- pictures ----
  const textures = new Map();
  const mipmaps = true;
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  // A picture is fetched, decoded and scaled to a power-of-two size off the main thread (createImageBitmap, where
  // the browser has it), then handed to the GPU: at once when a card is waiting for it, else in idle time, one at a
  // time, so uploads don't land in the middle of an animation.
  const uploads = [];
  function paint(t, url) {
    const ready = (src, w, h) => {
      if (t.live) { if (src.close) src.close(); return; } // the clip is already playing on it
      t.aspect = w / Math.max(1, h) || 1;
      t.upload = () => {
        t.upload = null;
        if (t.live) return;
        gl.bindTexture(gl.TEXTURE_2D, t.tex);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
        if (src.close) src.close();
        if (mipmaps) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
        if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
        t.painted = true;
      };
      if (t.wanted) t.upload(); else { uploads.push(t); if (uploads.length === 1) idle(drain, { timeout: 1000 }); }
    };
    // a power-of-two size, so it can be mipmapped: a big picture on a small card stays smooth
    const potOf = (w, h) => [Math.min(1024, pot(w)), Math.min(1024, pot(h))];
    // the file decoded and scaled off the main thread; where the browser can't, an image drawn onto a canvas
    const viaCanvas = () => {
      const img = new Image(); img.decoding = 'async';
      img.onload = () => {
        const [W, H] = potOf(img.naturalWidth, img.naturalHeight);
        const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
        const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, W, H);
        ready(cv, img.naturalWidth, img.naturalHeight);
      };
      img.src = url;
    };
    if (!window.createImageBitmap) return viaCanvas();
    fetch(url).then(r => r.ok ? r.blob() : Promise.reject()).then(async blob => {
      const probe = await createImageBitmap(blob);
      const w = probe.width, h = probe.height; probe.close();
      const [W, H] = potOf(w, h);
      const bmp = await createImageBitmap(blob, { resizeWidth: W, resizeHeight: H, resizeQuality: 'high' });
      if (bmp.width !== W || bmp.height !== H) { bmp.close(); throw 0; }
      ready(bmp, w, h);
    }).catch(viaCanvas);
  }
  function drain(d) {
    while (uploads.length) {
      const t = uploads.shift();
      if (t.upload) t.upload();
      if (d.timeRemaining() < 10) break;
    }
    if (uploads.length) idle(drain, { timeout: 1000 });
  }
  // a picture drawn on a power-of-two canvas, shown at the given aspect; call .paint() again after redrawing it
  function drawn(cv, aspect) {
    const t = { url: '', video: false, tex: gl.createTexture(), ready: true, painted: true, live: false, aspect, used: 0, el: null };
    t.paint = () => {
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    };
    t.paint();
    return t;
  }
  // a picture, or a clip that shows its still (poster) until it can play
  function picture(url, video = false, poster = '') {
    if (!url) return null;
    let t = textures.get(url);
    if (t) return t;
    t = { url, video, tex: gl.createTexture(), ready: false, live: false, painted: false, aspect: 1, used: 0, el: null };
    textures.set(url, t);
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([220, 220, 224, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    // nothing is fetched until the picture is first drawn (or the page is idle: warm()), so the first screen loads
    // only what it shows
    t.poster = poster;
    t.load = (posterOnly = false) => {
      if (t.loaded >= (posterOnly ? 1 : 2)) return;
      if (!t.loaded) { if (!video) paint(t, url); else if (poster) paint(t, poster); }
      t.loaded = 1;
      if (!video || posterOnly) return;
      const v = document.createElement('video');
      // held still (the Site Editor's edit mode) a clip shows one frame, so only enough of it to show that is fetched
      v.muted = true; v.loop = true; v.playsInline = true; v.preload = still ? 'metadata' : 'auto'; v.crossOrigin = 'anonymous';
      v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
      v.src = still ? url.replace(/#.*$/, '') + '#t=0.1' : url;
      v.addEventListener('loadeddata', () => { t.aspect = v.videoWidth / Math.max(1, v.videoHeight) || 1; t.ready = true; fetching.delete(t); });
      v.addEventListener('error', () => fetching.delete(t));
      fetching.set(t, performance.now());
      t.el = v; t.loaded = 2;
    };
    t.loaded = 0;
    pending.push(t);
    return t;
  }
  // the rest of the pictures' stills come in while the page is idle, a few at a time, so they are there before
  // they are needed (clips start only when drawn)
  const pending = [];
  const idle = window.requestIdleCallback || (f => setTimeout(() => f({ timeRemaining: () => 8 }), 200));
  function warm(d) {
    while (pending.length && d.timeRemaining() > 4) { const t = pending.shift(); if (!t.loaded) t.load(true); }
    if (pending.length) idle(warm, { timeout: 2000 });
  }
  const warmSoon = () => setTimeout(() => idle(warm, { timeout: 2000 }), 1200);
  if (document.readyState === 'complete') warmSoon(); else addEventListener('load', warmSoon, { once: true });
  // clips that were not drawn for a moment stop playing (and decoding)
  const playing = new Set();
  function rest() {
    for (const t of playing) if (frameNo - t.shown > 20) { t.el.pause(); playing.delete(t); }
  }
  // When the cards stop being drawn at all (a case page over them, the tab hidden, the scenes scrolled past) rest()
  // stops running with them, so a clock outside the frames stops every clip once no frame has come for a moment
  let lastDraw = 0;
  setInterval(() => {
    if (!playing.size || performance.now() - lastDraw < 500) return;
    for (const t of playing) t.el.pause();
    playing.clear();
  }, 500);
  let frameNo = 0;
  // Which clips play this frame: those on a card that is on the screen (inside its cut, if it has one) and big enough
  // to see, the biggest first, up to as many as the device decodes comfortably at once: the clips are about 560 x 420,
  // so 24 together cost a phone about what one 1080p video does (a phone's wall shows at most about 21); past that a
  // card keeps its still or the frame it last showed. A clip on a small card is uploaded at most about 30 times a second.
  const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 700;
  const MAX_LIVE = phone ? 24 : 40, MIN_SIDE = 24, SMALL_SIDE = 160;
  function onScreen(c, cam) {
    const k = cam.zoom * E / Math.max(1, E - c.at[2]);
    const w = c.w * k, h = c.h * k;
    if (Math.min(w, h) < MIN_SIDE) return 0;
    // a card bent round the ring is drawn away from its own place: counted as on the screen
    if (!c.tube) {
      const x = W / 2 + k * c.at[0] + cam.x, y = H / 2 - k * c.at[1] + cam.y, r = .6 * Math.hypot(w, h);
      const b = c.box || [0, 0, W, H];
      if (x + r < Math.max(0, b[0]) || x - r > Math.min(W, b[2]) || y + r < Math.max(0, b[1]) || y - r > Math.min(H, b[3])) return 0;
    }
    return w * h;
  }
  function liveClips(cards, cam) {
    const seen = new Map();
    for (const c of cards) {
      const t = c.pic;
      if (!t || !t.video || !(c.alpha > .003)) continue;
      // held still (the Site Editor's edit mode) a clip with a still shows the still; one without shows its first frame
      if (still && t.poster) continue;
      const a = onScreen(c, cam);
      if (a > (seen.get(t) || 0)) seen.set(t, a);
    }
    const live = new Set(), now = performance.now();
    for (const [t, a] of [...seen].filter(e => e[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, MAX_LIVE)) {
      live.add(t); t.small = Math.sqrt(a) < SMALL_SIDE;
      if (t.loaded >= 2) continue;
      // the still first: a clip is fetched once its still is on the card (or has not come in 1.5 s), and only a few
      // at a time, the biggest cards first, so the stills on the screen are never held up behind the clips
      if (!t.loaded) { t.load(true); t.waitFrom = now; }
      if (t.poster && !t.painted && now - (t.waitFrom || 0) < 1500) continue;
      // a clip that has not come in 6 s gives its turn up (it goes on loading)
      for (const [f, at] of fetching) if (now - at > 6000) fetching.delete(f);
      if (fetching.size < FETCH_AT_ONCE || still) t.load();
    }
    return live;
  }
  const fetching = new Map(), FETCH_AT_ONCE = 6;
  function feedVideo(t) {
    if (t.loaded < 2) return;
    const v = t.el;
    t.shown = frameNo;
    if (v.paused && !still) { play(v); playing.add(t); }
    if (!t.ready || v.readyState < 2 || t.fed === frameNo) return;
    const now = performance.now();
    if (t.small && t.live && now - (t.fedAt || 0) < 30) return;
    // a new frame is uploaded only when the clip has moved on (a 30 fps clip on a 120 Hz screen: a quarter of the
    // uploads); a clip that should be playing and has stopped is started again
    if (!moved(v, 'gl') && t.live) return;
    t.fed = frameNo; t.fedAt = now;
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    try {
      if (!t.live) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); t.live = true; }
      // the same size as the last frame: written into the texture in place rather than a new one each frame
      if (t.vw === v.videoWidth && t.vh === v.videoHeight) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, v);
      else { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v); t.vw = v.videoWidth; t.vh = v.videoHeight; }
    } catch (e) { /* not ready yet */ }
  }

  // ---- the sheets' own frame ----
  let W = 1, H = 1, dpr = 1, fbo = null, fboTex = null;
  function resize(w, h) {
    dpr = Math.min(2, devicePixelRatio || 1);
    W = Math.max(1, w); H = Math.max(1, h);
    const cw = Math.round(W * dpr), ch = Math.round(H * dpr);
    if (canvas.width === cw && canvas.height === ch && fbo) return;
    canvas.width = cw; canvas.height = ch;
    if (!fbo) { fbo = gl.createFramebuffer(); fboTex = gl.createTexture(); }
    gl.bindTexture(gl.TEXTURE_2D, fboTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cw, ch, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fboTex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  // where a world point is seen, in CSS px from the frame's top left
  function project(p, cam) {
    const w = Math.max(1, E - p[2]);
    return [W / 2 + cam.zoom * E * p[0] / w + cam.x, H / 2 - cam.zoom * E * p[1] / w + cam.y];
  }

  const paper = PAPER;      // follows the theme (assets/v3/js/theme.js)
  const wake = new Float32Array(32);
  // cards: [{ pic, at, q, w, h, bend, axis, flutter, phase, alpha, corner, haze, shade, tube, box }]
  function draw(cards, cam, fx) {
    frameNo++; lastDraw = performance.now();
    if (frameNo % 15 === 0) rest();
    const cw = canvas.width, ch = canvas.height;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, cw, ch);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const P = card;
    gl.useProgram(P.p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gridBuf); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gridIdx);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(P.u.uView, W, H);
    gl.uniform4f(P.u.uCam, cam.zoom, cam.x, cam.y, 0);
    gl.uniform3f(P.u.uGround, paper[0], paper[1], paper[2]);
    gl.uniform1i(P.u.uTex, 0);
    gl.activeTexture(gl.TEXTURE0);
    const R = fx.ring || { R: 1, a: 1, z: 0 };
    gl.uniform3f(P.u.uRing, R.R, R.a, R.z);
    let lastBox = null;
    const live = liveClips(cards, cam);
    for (const c of cards) {
      if (!(c.alpha > .003)) continue;
      const t = c.pic;
      if (t) { t.wanted = true; if (t.upload) t.upload(); }
      if (t && t.video && live.has(t)) feedVideo(t);
      else if (t && !t.loaded && t.load) t.load(t.video);
      gl.bindTexture(gl.TEXTURE_2D, t ? t.tex : null);
      gl.uniform1f(P.u.uHasTex, t && (t.ready || t.painted) ? 1 : 0);
      // the picture cut to fill the card's shape
      const ca = c.w / c.h, pa = t && (t.ready || t.painted) ? t.aspect : ca;
      if (pa > ca) gl.uniform2f(P.u.uCut, ca / pa, 1); else gl.uniform2f(P.u.uCut, 1, pa / ca);
      gl.uniform3f(P.u.uAt, c.at[0], c.at[1], c.at[2]);
      gl.uniform4f(P.u.uQ, c.q[0], c.q[1], c.q[2], c.q[3]);
      gl.uniform2f(P.u.uDims, c.w, c.h);
      gl.uniform4f(P.u.uPaper, c.bend || 0, c.axis || 0, c.flutter || 0, c.phase || 0);
      const tb = c.tube;
      if (tb) {
        gl.uniform4f(P.u.uTube, tb.toward, tb.along, tb.roll, 1);
        gl.uniform4f(P.u.uWay, tb.heading[0], tb.heading[1], tb.pushed[0], tb.pushed[1]);
      } else gl.uniform4f(P.u.uTube, 1, 0, 0, 0);
      gl.uniform4f(P.u.uLook, c.alpha, c.corner ?? .045, c.haze || 0, c.shade ?? .35);
      const b = c.box || null;
      if (b !== lastBox) {
        lastBox = b;
        if (b) {
          // CSS px (left, top, right, bottom) to the canvas's pixels, from the bottom
          gl.uniform4f(P.u.uBox, b[0] * dpr, (H - b[3]) * dpr, b[2] * dpr, (H - b[1]) * dpr);
          gl.uniform1f(P.u.uBoxRound, (b[4] || 0) * dpr);
          gl.uniform1f(P.u.uBoxOn, 1);
        } else gl.uniform1f(P.u.uBoxOn, 0);
      }
      gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
    }
    // the frame
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, cw, ch);
    gl.disable(gl.BLEND);
    const C = comp;
    gl.useProgram(C.p);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, fboTex);
    gl.uniform1i(C.u.uSheets, 0);
    gl.uniform2f(C.u.uSize, cw, ch);
    const centre = fx.centre || [W / 2, H / 2];
    gl.uniform2f(C.u.uCentre, centre[0] * dpr, (H - centre[1]) * dpr);
    gl.uniform2f(C.u.uRing, (fx.ringPx ? fx.ringPx.R : 100) * dpr, (fx.ringPx ? fx.ringPx.a : 40) * dpr);
    gl.uniform1f(C.u.uAppear, fx.appear || 0);
    gl.uniform1f(C.u.uPrism, fx.prism || 0);
    gl.uniform1f(C.u.uEdges, fx.edges || 0);
    gl.uniform1f(C.u.uPixel, dpr);
    gl.uniform3f(C.u.uPaper, paper[0], paper[1], paper[2]);
    const tr = fx.wake || [];
    wake.fill(0);
    for (let i = 0; i < Math.min(8, tr.length); i++) {
      const s = tr[i];
      wake[i * 4] = s.x * dpr; wake[i * 4 + 1] = (H - s.y) * dpr; wake[i * 4 + 2] = s.vx * dpr; wake[i * 4 + 3] = -s.vy * dpr;
    }
    gl.uniform4fv(C.u.uWake, wake);
    gl.uniform1f(C.u.uStirred, tr.length ? 1 : 0);
    gl.uniform1f(C.u.uClear, fx.clear ? 1 : 0);
    const nose = fx.nose || [0, 0];
    gl.uniform2f(C.u.uNose, nose[0] * dpr, (H - nose[1]) * dpr);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  return {
    gl, picture, drawn, resize, draw, project,
    get width() { return W; }, get height() { return H; }, get dpr() { return dpr; },
    lost: () => gl.isContextLost()
  };
}
