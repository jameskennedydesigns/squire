// The phones the contact section comes in on, in 3D (three.js).
//
//  s 0 - .26   the last of the gallery's light: the middle phone, seen from the back, is drawn out into an hourglass by
//              the same lens the gallery left through, and comes out of the white as the lens lets go
//  s .26 - .5  it turns to face you, while two more come past you either side, near and soft, colours split at
//              their edges
//  s .5 - 1    the two stand beside it turning over, then go out past the frame's edges; the middle one comes to
//              rest exactly where the page's own phone is, and the page's screen (the iMessage thread) rides on its
//              glass the whole time it faces you
//
// Every pose is read from a few keyframes laid along s (monotone curves through them, so nothing overshoots).
import * as THREE from '../../vendor/three/three.module.min.js';
import { PAPER, onTheme } from './theme.js';

const D = Math.PI / 180;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const sm = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// monotone cubic through [s, value] keys (Fritsch-Carlson), held flat past the ends
function curve(keys) {
  const n = keys.length, xs = keys.map(k => k[0]), ys = keys.map(k => k[1]);
  const d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], h = a * a + b * b;
    if (h > 9) { const t = 3 / Math.sqrt(h); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  return s => {
    if (s <= xs[0]) return ys[0];
    if (s >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (s > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = (s - xs[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

// ---- the path, read off the reference frame by frame (sizes: 1 = the page phone at rest) ----
const PATH = {
  // the middle phone: its yaw (180 = its back to you) and how far it is from you
  yaw: curve([[0, 180], [.14, 176], [.26, 90], [.36, 48], [.46, 32], [.58, 14], [.7, 2], [.82, 0], [1, 0]]),
  // the size it is seen at after the lens has let go; while the lens holds, sizes are fractions of the screen's height
  size: curve([[.26, 1.02], [.36, .89], [.46, .865], [.58, .85], [.7, .865], [.82, .89], [1, 1]]),
  sizeLens: curve([[0, .085], [.06, .15], [.14, .35], [.2, .62]]),
  // the two either side: how far out (in page-phone heights), how large, their yaws and their lean (yaws as seen
  // from the camera, which sees them from the middle: about 16 degrees round from straight on)
  out: curve([[.1, 2.1], [.18, 1.4], [.26, 1.06], [.36, .88], [.46, .715], [.58, .72], [.7, .845], [.82, 1.05], [.92, 1.4], [1, 1.75]]),
  near: curve([[.1, 3.4], [.18, 2.3], [.26, 1.55], [.36, 1], [.46, .86], [.58, .83], [.7, .83], [.82, .84], [1, .86]]),
  yawL: curve([[.1, 150], [.26, 175], [.36, 200], [.46, 230], [.58, 287], [.7, 330], [.82, 352], [1, 385]]),
  yawR: curve([[.1, 5], [.26, -15], [.36, -30], [.46, -53], [.58, -134], [.7, -160], [.82, -180], [1, -200]]),
  lean: curve([[.1, 16], [.26, 9], [.36, 6], [.5, 2], [.7, 0]]),
  // the lens it comes through: pulled towards the middle (k) and seen nearer (z), drawn out into rays
  k: curve([[0, 13], [.06, 10], [.14, 5.5], [.22, 1.2], [.27, 0]]),
  z: curve([[0, 2.2], [.14, 1.4], [.27, 1]]),
  white: curve([[0, 1], [.03, .72], [.06, .42], [.1, .16], [.16, 0]]),
  pastel: curve([[0, .9], [.06, .6], [.14, .15], [.2, 0]]),
  // how soft and split the two either side are
  soft: curve([[.1, 1], [.26, 1], [.36, .85], [.46, .45], [.56, .08], [.62, 0]])
};

const VERT = `precision highp float;
attribute vec3 position; attribute vec2 uv; varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FRAG = `precision highp float;
uniform sampler2D tex;
uniform vec2 res;       // css pixels
uniform vec2 warp;      // k, z: as the gallery's way out
uniform float white, pastel, soft, halfW;
uniform vec3 paperC;
uniform vec2 mid;       // the middle phone on the screen, css pixels from the top left
varying vec2 vUv;
vec3 spectrum(float t) {
  vec3 c = clamp(abs(mod(t * 4.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  return mix(vec3(1.0), c, 0.85);
}
vec4 at(vec2 p) { return texture2D(tex, vec2(p.x / res.x, 1.0 - p.y / res.y)); }
vec3 toScreen(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
void main() {
  vec2 px = vec2(vUv.x, 1.0 - vUv.y) * res;
  vec2 q = px / res;
  float aspect = res.x / res.y;
  float rayed = 0.0, warped = 0.0;
  if (warp.x > 0.0 || warp.y != 1.0) {
    vec2 b = (q - 0.5) * vec2(aspect, 1.0);
    float r = length(b), kr = warp.x * r;
    float len = r / sqrt(1.0 + kr * kr) / warp.y;
    rayed = kr * kr / (1.0 + kr * kr);
    warped = len;
    q = 0.5 + (r > 0.0 ? b / r * len : vec2(0.0)) / vec2(aspect, 1.0);
  }
  vec2 p = q * res, c = p - 0.5 * res;
  float dist = length(c);
  vec2 dir = dist > 0.0 ? c / dist : vec2(0.0);
  vec2 stretch = dir * res.y * 0.24 * rayed * warped;
  // the phones either side: soft, drawn out away from the middle one, their colours parting
  vec2 e = px - mid;
  float o = soft * smoothstep(0.0, halfW * 1.4, abs(e.x) - halfW * 1.05);
  stretch += normalize(vec2(e.x, 0.35 * e.y) + 1e-4) * o * res.y * 0.06;
  float blur = o * res.y * 0.022;
  float reach = length(stretch);
  vec4 col;
  if (reach < 0.4 && blur < 0.4) col = at(p);
  else {
    vec2 way = reach > 0.0 ? stretch / reach : vec2(1.0, 0.0), side = vec2(-way.y, way.x);
    float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float taps = clamp(ceil(max(reach, blur) / 2.0), 6.0, 28.0);
    vec4 sum = vec4(0.0), w = vec4(0.0);
    for (int i = 0; i < 28; i++) {
      if (float(i) >= taps) break;
      float t = (float(i) + grain) / taps;
      vec3 k = spectrum(1.0 - t);   // blue on the inside of each smear, red at its outer end: cool fringes outside
      float j = fract(t * 7.31 + grain * 3.7) - 0.5;
      vec4 s = at(p + way * reach * (t - 0.5) + side * blur * j * 2.0);
      sum += s * vec4(k, (k.r + k.g + k.b) / 3.0);
      w += vec4(k, (k.r + k.g + k.b) / 3.0);
    }
    col = sum / w;
  }
  float a = col.a;
  vec3 rgb = a > 0.0 ? toScreen(col.rgb / a) : vec3(0.0);
  rgb = mix(rgb, rgb * 0.25 + 0.78, pastel);
  rgb = mix(rgb, paperC, white);
  rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  gl_FragColor = vec4(rgb * a, a);
}`;

// ---- the model: unit height, front to +z ----
function rounded(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
function flatUV(geo, w, h) {
  const p = geo.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) / w + .5; uv[i * 2 + 1] = p.getY(i) / h + .5; }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

function buildPhone(M, dims, screenTex) {
  const { w, r, pad, sr } = dims, h = 1, depth = .05, bevel = .011;
  const g = new THREE.Group();
  const body = new THREE.ExtrudeGeometry(rounded(w - 2 * bevel, h - 2 * bevel, r - bevel), { depth: depth - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 6, curveSegments: 28 });
  body.translate(0, 0, -(depth - 2 * bevel) / 2);
  g.add(new THREE.Mesh(body, [M.back, M.frame]));
  // the glass and the screen in it
  // the glass shows black only just round the screen: the page screen brings its own black edge
  const glass = new THREE.ShapeGeometry(rounded(w - 2 * (pad - .002), h - 2 * (pad - .002), r - pad + .002), 28);
  const gm = new THREE.Mesh(glass, M.glass); gm.position.z = depth / 2 + .0004; g.add(gm);
  const sw = w - 2 * pad, sh = h - 2 * pad;
  const screen = flatUV(new THREE.ShapeGeometry(rounded(sw, sh, sr), 28), sw, sh);
  const sc = new THREE.Mesh(screen, new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }));
  sc.position.z = depth / 2 + .0008; g.add(sc);
  // the back: a plateau for the cameras, three lenses, a flash (seen from the back, top left)
  const ps = w * .43, px = w / 2 - .028 - ps / 2, py = h / 2 - .028 - ps / 2;
  const plateau = new THREE.ExtrudeGeometry(rounded(ps - .01, ps - .01, ps * .26), { depth: .002, bevelEnabled: true, bevelThickness: .003, bevelSize: .005, bevelSegments: 4, curveSegments: 20 });
  const pm = new THREE.Mesh(plateau, M.plate); pm.rotation.y = Math.PI; pm.position.set(px, py, -depth / 2 - .001); g.add(pm);
  const lens = (lx, ly) => {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(ps * .2, ps * .215, .012, 40), M.frame);
    ring.rotation.x = Math.PI / 2; ring.position.set(px + lx * ps, py + ly * ps, -depth / 2 - .011); g.add(ring);
    const eye = new THREE.Mesh(new THREE.CircleGeometry(ps * .165, 40), M.lens);
    eye.rotation.y = Math.PI; eye.position.set(px + lx * ps, py + ly * ps, -depth / 2 - .0172); g.add(eye);
  };
  // seen from the back x is mirrored: +x here is the left there
  lens(.2, .22); lens(.2, -.22); lens(-.2, 0);
  const flash = new THREE.Mesh(new THREE.CircleGeometry(ps * .07, 24), M.flash);
  flash.rotation.y = Math.PI; flash.position.set(px - .22 * ps, py + .3 * ps, -depth / 2 - .0062); g.add(flash);
  const dot = new THREE.Mesh(new THREE.CircleGeometry(ps * .035, 16), M.lens);
  dot.rotation.y = Math.PI; dot.position.set(px - .22 * ps, py - .3 * ps, -depth / 2 - .0062); g.add(dot);
  // the buttons along the sides
  const key = (x, y, len) => { const b = new THREE.Mesh(new THREE.BoxGeometry(.008, len, .02), M.frame); b.position.set(x, y, 0); g.add(b); };
  key(-w / 2 - .002, .27, .045); key(-w / 2 - .002, .17, .08); key(-w / 2 - .002, .06, .08); key(w / 2 + .002, .14, .12);
  return g;
}

// a studio for the metal to see: soft boxes above and to the sides of a pale room
function studio(renderer) {
  const room = new THREE.Scene();
  room.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(.62, .62, .65), side: THREE.BackSide })));
  const box = (x, y, z, w, h, k) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m);
  };
  box(0, 30, 10, 40, 20, 3.2); box(-30, 6, 18, 14, 40, 2.4); box(32, 0, 14, 14, 40, 2.0); box(0, -10, 40, 40, 8, 1.2); box(0, 4, -40, 30, 30, 1.6);
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromScene(room, .02).texture;
  pm.dispose();
  return env;
}

// the page phone's screen, painted onto a canvas from the page itself: every part where the page lays it out, so the
// three phones show the very window the page phone does
const svgImage = (svg, color, w, h) => new Promise(done => {
  const c = svg.cloneNode(true);
  c.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); c.setAttribute('width', w); c.setAttribute('height', h);
  c.setAttribute('style', `color:${color};fill:${getComputedStyle(svg).fill}`);
  const img = new Image();
  img.onload = () => done(img); img.onerror = () => done(null);
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(c.outerHTML);
});
// its lines as the page breaks them (read from the markup: the page's screen may be hidden while this paints)
const textLines = el => el.innerHTML.split(/<br\s*\/?>/i).map(h => { const d = document.createElement('div'); d.innerHTML = h; return d.textContent.trim(); }).filter(Boolean);
async function paintScreen(x, W, H, screenEl) {
  const keep = screenEl.style.transform;
  screenEl.style.transform = 'none';
  const box = screenEl.getBoundingClientRect();
  const k = W / box.width;
  const R = el => { const r = el.getBoundingClientRect(); return [(r.left - box.left) * k, (r.top - box.top) * k, r.width * k, r.height * k]; };
  const cs = getComputedStyle(screenEl), bw = parseFloat(cs.borderTopWidth) * k, rad = parseFloat(cs.borderTopLeftRadius) * k;
  const q = sel => [...screenEl.querySelectorAll(sel)];
  const parts = [];
  for (const sel of ['.ios-status', '.ios-head']) for (const el of q(sel)) parts.push({ el, r: R(el), cs: getComputedStyle(el), kind: 'fill' });
  for (const el of q('.ios-island')) parts.push({ el, r: R(el), kind: 'pill', cs: getComputedStyle(el) });
  for (const el of q('.ios-time, .ios-name, .ios-thread .stamp')) parts.push({ el, r: R(el), cs: getComputedStyle(el), kind: 'text', lines: textLines(el) });
  for (const el of q('.ios-input')) parts.push({ el, r: R(el), cs: getComputedStyle(el), kind: 'input' });
  for (const el of q('.ios-avatar img')) parts.push({ el, r: R(el.parentElement), kind: 'face' });
  const svgs = q('.ios-icons svg, .ios-back svg, .ios-send svg').map(el => {
    const r = R(el), btn = el.closest('button');
    return { r, op: btn && btn.disabled ? parseFloat(getComputedStyle(btn).opacity) || 1 : 1, p: svgImage(el, getComputedStyle(el).color, Math.ceil(r[2]), Math.ceil(r[3])) };
  });
  screenEl.style.transform = keep;
  const round = (X, Y, w, h, r) => { x.beginPath(); x.roundRect(X, Y, w, h, r); };
  // the black edge, then the glass
  x.fillStyle = '#0b0b0c'; round(0, 0, W, H, rad); x.fill();
  x.save(); round(bw, bw, W - 2 * bw, H - 2 * bw, Math.max(0, rad - bw)); x.clip();
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
  for (const p of parts) {
    const [X, Y, w, h] = p.r;
    if (p.kind === 'fill') {
      x.fillStyle = p.cs.backgroundColor; x.fillRect(X, Y, w, h);
      const bb = parseFloat(p.cs.borderBottomWidth);
      if (bb) { x.fillStyle = p.cs.borderBottomColor; x.fillRect(X, Y + h - bb * k, w, bb * k); }
    } else if (p.kind === 'pill') { x.fillStyle = p.cs.backgroundColor; round(X, Y, w, h, h / 2); x.fill(); }
    else if (p.kind === 'text') {
      const fs = parseFloat(p.cs.fontSize) * k, lh = (parseFloat(p.cs.lineHeight) || parseFloat(p.cs.fontSize) * 1.2) * k;
      x.font = `${p.cs.fontWeight} ${fs}px ${p.cs.fontFamily}`; x.fillStyle = p.cs.color; x.textAlign = 'center'; x.textBaseline = 'middle';
      const n = p.lines.length, top = Y + h / 2 - n * lh / 2;
      p.lines.forEach((line, i) => x.fillText(line, X + w / 2, n === 1 ? Y + h / 2 : top + lh * (i + .5)));
    } else if (p.kind === 'input') {
      x.fillStyle = p.cs.backgroundColor; round(X, Y, w, h, h / 2); x.fill();
      x.strokeStyle = p.cs.borderTopColor; x.lineWidth = parseFloat(p.cs.borderTopWidth) * k; round(X + x.lineWidth / 2, Y + x.lineWidth / 2, w - x.lineWidth, h - x.lineWidth, h / 2); x.stroke();
      const fs = parseFloat(p.cs.fontSize) * k;
      x.font = `${p.cs.fontWeight} ${fs}px ${p.cs.fontFamily}`; x.fillStyle = getComputedStyle(p.el, '::placeholder').color || '#b0b0b5';
      x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText(p.el.placeholder || '', X + parseFloat(p.cs.paddingLeft) * k, Y + h / 2);
    } else if (p.kind === 'face' && p.el.complete && p.el.naturalWidth) {
      const img = p.el, s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      x.save(); x.beginPath(); x.arc(X + w / 2, Y + h / 2, Math.min(w, h) / 2, 0, Math.PI * 2); x.clip();
      x.drawImage(img, X + (w - img.naturalWidth * s) / 2, Y + (h - img.naturalHeight * s) / 2, img.naturalWidth * s, img.naturalHeight * s); x.restore();
    }
  }
  for (const v of svgs) { const img = await v.p; if (img) { x.globalAlpha = v.op; x.drawImage(img, v.r[0], v.r[1], v.r[2], v.r[3]); x.globalAlpha = 1; } }
  x.restore();
}

// the screen box of the page phone mapped onto four points on the screen: a CSS matrix3d (transform-origin 0 0)
function homography(w, h, P) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = P;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  let a, b, c, d, e, f, g, k;
  if (Math.abs(dx3) < 1e-9 && Math.abs(dy3) < 1e-9) { a = x1 - x0; b = x2 - x1; c = x0; d = y1 - y0; e = y2 - y1; f = y0; g = k = 0; }
  else {
    const den = dx1 * dy2 - dx2 * dy1;
    g = (dx3 * dy2 - dx2 * dy3) / den; k = (dx1 * dy3 - dx3 * dy1) / den;
    a = x1 - x0 + g * x1; b = x3 - x0 + k * x3; c = x0; d = y1 - y0 + g * y1; e = y3 - y0 + k * y3; f = y0;
  }
  return `matrix3d(${[a / w, d / w, 0, g / w, b / h, e / h, 0, k / h, 0, 0, 1, 0, c, f, 0, 1].map(v => +v.toFixed(8)).join(',')})`;
}

export function createPhones(host, { phoneEl, screenEl }) {
  const canvas = document.createElement('canvas');
  canvas.className = 'phones-gl';
  canvas.setAttribute('aria-hidden', 'true');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' }); }
  catch (e) { return null; }
  if (!renderer.capabilities.isWebGL2) { renderer.dispose(); return null; }
  host.prepend(canvas);
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  scene.environment = studio(renderer);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d8de, .5));
  const sun = new THREE.DirectionalLight(0xffffff, 1.1); sun.position.set(-.6, 1, 1.2); scene.add(sun);
  const back = new THREE.DirectionalLight(0xffffff, .7); back.position.set(.5, .6, -1.2); scene.add(back);
  const M = {
    frame: new THREE.MeshStandardMaterial({ color: 0xdedee3, metalness: 1, roughness: .26 }),
    back: new THREE.MeshPhysicalMaterial({ color: 0xf1f1f3, metalness: 0, roughness: .55, clearcoat: .5, clearcoatRoughness: .35 }),
    plate: new THREE.MeshPhysicalMaterial({ color: 0xececef, metalness: 0, roughness: .22, clearcoat: 1, clearcoatRoughness: .1 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x050506, metalness: 0, roughness: .12 }),
    lens: new THREE.MeshStandardMaterial({ color: 0x040406, metalness: 0, roughness: .3, envMapIntensity: .35 }),
    flash: new THREE.MeshStandardMaterial({ color: 0xf2ead8, metalness: 0, roughness: .4 })
  };
  // the screen all three show: the page phone's own window, painted from the page (again whenever the layout changes)
  const sc = document.createElement('canvas');
  const screenTex = new THREE.CanvasTexture(sc); screenTex.colorSpace = THREE.SRGBColorSpace; screenTex.anisotropy = 4;
  let painting = 0;
  async function repaint() {
    const n = ++painting;
    await document.fonts?.ready;
    const ratio = screenEl.offsetHeight / Math.max(1, screenEl.offsetWidth);
    sc.width = 640; sc.height = Math.round(640 * ratio);
    const x = sc.getContext('2d');
    await paintScreen(x, sc.width, sc.height, screenEl);
    if (n !== painting) return;
    screenTex.needsUpdate = true; dirty = true; if (lastS >= 0) update(lastS);
  }

  let dims = null, phones = null, W = 0, H = 0, P = 1, home = [0, 0], dirty = true, lastS = -1, tilt = 0, lastTilt = -1;
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 100000);
  let target = null;
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.RawShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false, transparent: false,
    uniforms: { tex: { value: null }, res: { value: new THREE.Vector2() }, warp: { value: new THREE.Vector2(0, 1) }, white: { value: 0 }, pastel: { value: 0 }, soft: { value: 0 }, halfW: { value: 100 }, paperC: { value: new THREE.Vector3(.961, .961, .969) }, mid: { value: new THREE.Vector2() } }
  }));
  const post = new THREE.Scene(); post.add(quad);
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  function layout() {
    W = innerWidth; H = innerHeight;
    const dpr = Math.min(2, devicePixelRatio || 1);
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    target?.dispose();
    target = new THREE.WebGLRenderTarget(Math.round(W * dpr), Math.round(H * dpr), { samples: 4, type: THREE.HalfFloatType });
    quad.material.uniforms.tex.value = target.texture;
    quad.material.uniforms.res.value.set(W, H);
    // the camera: world units are CSS pixels at depth 0, the middle of the screen at the origin
    const dist = H * 2.4;
    camera.fov = 2 * Math.atan(H / 2 / dist) / D; camera.aspect = W / H; camera.position.set(0, 0, dist); camera.near = 10; camera.far = dist * 40;
    camera.updateProjectionMatrix();
    // the page phone at rest, which the middle phone comes to be
    const pr = phoneEl.getBoundingClientRect();
    P = pr.height || H * .8; home = [pr.left + pr.width / 2 - W / 2, -(pr.top + pr.height / 2 - H / 2)];
    const cs = getComputedStyle(phoneEl), pad = parseFloat(cs.paddingTop) || P * .012;
    const sr = parseFloat(getComputedStyle(screenEl).borderTopLeftRadius) || P * .074;
    const next = { w: pr.width / P, r: (parseFloat(cs.borderTopLeftRadius) || P * .085) / P, pad: pad / P, sr: sr / P };
    if (!dims || Object.keys(next).some(k => Math.abs(next[k] - dims[k]) > 1e-4)) {
      dims = next;
      phones?.forEach(p => scene.remove(p));
      phones = [buildPhone(M, dims, screenTex), buildPhone(M, dims, screenTex), buildPhone(M, dims, screenTex)];
      phones.forEach(p => scene.add(p));
    }
    dirty = true;
    repaint();
  }
  // the avatar may come in after the first paint
  screenEl.querySelectorAll('img').forEach(img => { if (!img.complete) img.addEventListener('load', () => repaint(), { once: true }); });

  // a phone seen at size a (of the page phone), dx/dy pixels from the middle of the screen, yawed and leaned
  const seenAt = a => camera.position.z * (1 - 1 / a);
  function place(g, a, dx, dy, yaw, lean = 0, pitch = 0) {
    const z = seenAt(a), k = 1 / a;
    g.position.set(dx * k, dy * k, z);
    g.rotation.set(pitch * D, yaw * D, lean * D, 'ZYX');
    g.scale.setScalar(P);
  }
  const corner = new THREE.Vector3(), normal = new THREE.Vector3(), toEye = new THREE.Vector3();
  let shown = null;
  function screenOnGlass(g) {
    // the page's screen rides on the glass while the glass faces you
    g.updateMatrixWorld(true);
    normal.set(0, 0, 1).transformDirection(g.matrixWorld);
    toEye.copy(camera.position).sub(g.position);
    const faces = normal.dot(toEye.normalize());
    if (faces < .04) { if (shown !== false) { screenEl.style.visibility = 'hidden'; shown = false; } return; }
    const sw = screenEl.offsetWidth / P, sh = screenEl.offsetHeight / P;
    const pts = [[-sw / 2, sh / 2], [sw / 2, sh / 2], [sw / 2, -sh / 2], [-sw / 2, -sh / 2]].map(([x, y]) => {
      corner.set(x, y, dimsDepth).applyMatrix4(g.matrixWorld).project(camera);
      return [(corner.x + 1) / 2 * W, (1 - corner.y) / 2 * H];
    });
    const pr = phoneEl.getBoundingClientRect();
    const ox = pr.left + screenEl.offsetLeft, oy = pr.top + screenEl.offsetTop;
    screenEl.style.transformOrigin = '0 0';
    screenEl.style.transform = homography(screenEl.offsetWidth, screenEl.offsetHeight, pts.map(([x, y]) => [x - ox, y - oy]));
    if (shown !== true) { screenEl.style.visibility = ''; shown = true; }
  }
  const dimsDepth = .025 + .0008;

  function update(s) {
    if (!phones) return;
    s = clamp(s, 0, 1);
    // typing: the phone at rest tips its foot towards you, seen nearer so the foot opens out wider than the top
    const te = tilt * sm(.97, 1, s);
    if (!dirty && Math.abs(s - lastS) < 1e-6 && Math.abs(te - lastTilt) < 1e-5) return;
    dirty = false; lastS = s; lastTilt = te;
    const dist = H * (2.4 - 1.25 * te);
    if (Math.abs(camera.position.z - dist) > .01) {
      camera.position.z = dist; camera.fov = 2 * Math.atan(H / 2 / dist) / D; camera.far = dist * 40; camera.updateProjectionMatrix();
    }
    const [C, L, R] = phones;
    // the middle phone: while the lens holds, its size is a part of the screen's height; then of the page phone
    const lensA = PATH.sizeLens(s) * H / P, restA = PATH.size(s);
    const a = s <= .2 ? lensA : s >= .26 ? restA : lensA + (restA - lensA) * sm(.2, .26, s);
    const to = sm(.1, .45, s);
    const mx = home[0] * to, my = home[1] * to;
    place(C, a, mx, my + te * P * .03, PATH.yaw(s), 0, -17 * te);
    // the two either side
    const sideOn = s > .1 && s < .999;
    L.visible = R.visible = sideOn;
    if (sideOn) {
      // on a narrow screen they come in closer, so that while they stand beside it they still show at its edges
      const out = PATH.out(s) * P * Math.min(1, W * .53 / (.715 * P)), near = PATH.near(s), lean = PATH.lean(s);
      place(L, near, mx - out, my, PATH.yawL(s), lean, 2);
      place(R, near, mx + out, my, PATH.yawR(s), -lean, 2);
    }
    const u = quad.material.uniforms;
    u.warp.value.set(PATH.k(s), PATH.z(s));
    u.paperC.value.set(PAPER[0], PAPER[1], PAPER[2]);
    u.white.value = PATH.white(s); u.pastel.value = PATH.pastel(s); u.soft.value = PATH.soft(s);
    u.halfW.value = P * a * dims.w / 2;
    u.mid.value.set(W / 2 + mx, H / 2 - my);
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.clear();
    renderer.render(post, flat);
    screenOnGlass(C);
  }
  function show(on) {
    canvas.style.visibility = on ? '' : 'hidden';
    if (!on) { screenEl.style.transform = ''; screenEl.style.visibility = ''; shown = null; dirty = true; }
  }
  layout();
  // a new theme: draw again in its colours even though nothing has moved
  onTheme(() => { dirty = true; if (lastS >= 0) update(lastS); });
  // 0: upright; 1: tipped towards you for typing
  const setTilt = v => { tilt = clamp(v, 0, 1); };
  return { layout, update, show, canvas, setTilt };
}
