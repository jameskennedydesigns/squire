// Projects: an endless grid of project tiles bent through a barrel lens.
// Drag or scroll to pan; the area under the cursor bulges; tiles fly in from
// (and out to) the edges. Selecting a tile pixelates the grid and zooms into it.
import { PROJECTS, still, isVideo, isGif, clipOf } from './data.js';
import { videoFromImg } from './motion.js';
import { clamp, frameLoop, pixelCard, reducedMotion } from './effects.js';

const mod = (v, n) => ((v % n) + n) % n;
const wrap = (v, period) => mod(v + period / 2, period) - period / 2;
// Rows hold every project; neighbouring rows shift by three so no tile meets its twin.
const periods = count => ({ columns: count, rows: Math.max(1, Math.floor(count / 3)) });
const cellFor = (col, row, count) => mod(col + 1 + mod(row + 1, periods(count).rows) * 3, count);

// A CSS matrix3d that maps a w×h rectangle onto four corner points.
function quad([p0, p1, p2, p3], w, h) {
  const dx1 = p1.x - p3.x, dy1 = p1.y - p3.y, dx2 = p2.x - p3.x, dy2 = p2.y - p3.y;
  const sx = p0.x - p1.x - p2.x + p3.x, sy = p0.y - p1.y - p2.y + p3.y;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = den ? (sx * dy2 - dx2 * sy) / den : 0, hh = den ? (dx1 * sy - sx * dy1) / den : 0;
  const a = p1.x - p0.x + g * p1.x, b = p2.x - p0.x + hh * p2.x, d = p1.y - p0.y + g * p1.y, e = p2.y - p0.y + hh * p2.y;
  return `matrix3d(${a / w},${d / w},0,${g / w},${b / h},${e / h},0,${hh / h},0,0,1,0,${p0.x},${p0.y},0,1)`;
}

const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function tileTemplate(p) {
  const a = document.createElement('a');
  a.className = 'project-card';
  a.href = `/projects/${p.slug}/`;
  a.dataset.project = p.slug;
  // a video cover plays in its tile (the same file the project page opens with); a GIF plays as its light clip
  const motion = isVideo(p.cover) ? p.cover : isGif(p.cover) ? clipOf(p.cover) : '';
  const cover = still(p.cover, 'l');
  const media = motion ? `<video data-src="${esc(motion)}" ${cover ? `data-poster="${esc(cover)}"` : ''} muted loop playsinline preload="none" aria-hidden="true"></video>`
    : cover ? `<img alt="" data-src="${esc(cover)}" draggable="false">` : '';
  a.innerHTML = (media || `<span class="tile-type" aria-hidden="true">${esc(p.title)}</span>`)
    + `<div class="project-caption"><h3>${esc(p.title)}</h3><p class="project-services">${p.services.slice(0, 3).map(esc).join('<br>')}</p></div>`;
  return a;
}

export function createDome(onProject) {
  const root = document.querySelector('.projects');
  const surface = root.querySelector('.dome-surface');
  const source = root.querySelector('.project-source');
  const templates = PROJECTS.map(tileTemplate);
  templates.forEach(t => source.append(t.cloneNode(true)));
  const reduced = () => reducedMotion.matches;

  let pool = [], columns = 0, rows = 0, left = 0, top = 0;
  let width = 0, height = 0, cardW = 0, cardH = 0, stepX = 0, stepY = 0;
  let active = false, paused = reduced();
  let x = 0, y = 0, tx = 0, ty = 0, vx = 0, vy = 0;
  let pointer = null, downX = 0, downY = 0, startX = 0, startY = 0, moved = 0, pressed = null;
  let cx = 0, cy = 0, ctx = 0, cty = 0, lens = 0, lensTarget = 0;
  let arrivals = [], departures = [], arrivalRun = 0;

  function build() {
    const per = periods(templates.length);
    const cols = Math.ceil((Math.ceil(width / stepX) + 2) / per.columns) * per.columns;
    const rws = Math.ceil((Math.ceil(height / stepY) + 2) / per.rows) * per.rows;
    if (cols === columns && rws === rows) return;
    columns = cols; rows = rws; pool = [];
    const frag = document.createDocumentFragment();
    for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
      const column = c - Math.floor(columns / 2), line = r - Math.floor(rows / 2);
      const card = templates[cellFor(column, line, templates.length)].cloneNode(true);
      card.classList.add('dome-tile'); card.tabIndex = -1;
      card.setAttribute('aria-label', `View ${card.querySelector('h3').textContent}`);
      const image = card.querySelector('img,video');
      if (image) image.style.opacity = '0';
      frag.append(card);
      pool.push({ card, image, column, line, visible: null, loading: false });
    }
    surface.replaceChildren(frag);
  }
  function load(tile, priority) {
    if (tile.loading || !tile.image) return;
    tile.loading = true;
    const media = tile.image;
    if (media.tagName === 'VIDEO') {
      media.muted = media.defaultMuted = media.loop = media.playsInline = true;
      if (media.dataset.poster) media.poster = media.dataset.poster;
      media.preload = 'auto'; media.src = media.dataset.src;
      const shown = () => (media.style.opacity = '1');
      if (media.poster) shown(); else media.addEventListener('loadeddata', shown, { once: true });
      media.addEventListener('error', shown, { once: true });
      playTile(tile);
      return;
    }
    media.fetchPriority = priority ? 'high' : 'low';
    // an upload that isn't a picture (no file extension in the editor) plays as a video
    media.addEventListener('error', () => { if (tile.image !== media) return; tile.image = videoFromImg(media); tile.loading = false; load(tile, priority); }, { once: true });
    media.src = media.dataset.src;
    media.decode().catch(() => {}).then(() => (media.style.opacity = '1'));
  }
  // video tiles play while they're on screen and the gallery is open (not for reduced motion)
  const stillVideos = matchMedia('(prefers-reduced-motion: reduce)');
  function playTile(tile) {
    const v = tile.image;
    if (!v || v.tagName !== 'VIDEO' || !tile.loading) return;
    if (active && tile.visible && !document.hidden && !stillVideos.matches) v.play().catch(() => {});
    else v.pause();
  }
  const playTiles = () => pool.forEach(playTile);
  function measure() {
    const b = root.getBoundingClientRect(); left = b.left; top = b.top;
    width = root.clientWidth; height = root.clientHeight;
    cardW = clamp(width / 3.12, 245, 560); cardH = cardW * 498 / 458;
    const gap = Math.max(4, cardW * .014);
    stepX = cardW + gap; stepY = cardH + gap;
    root.style.setProperty('--project-width', `${cardW}px`);
    root.style.setProperty('--project-height', `${cardH}px`);
    root.style.setProperty('--project-scale', String(cardW / 458));
    build();
  }
  function paint() {
    const warp = (px, py) => {
      const nx = px / (width / 2), ny = py / (height / 2), f = 1 + .15 * (nx * nx + ny * ny);
      const wx = px * f, wy = py * f, dx = wx - cx, dy = wy - cy, reach = stepX * 1.5;
      const push = .25 * lens * Math.exp(-(dx * dx + dy * dy) / (reach * reach));
      return { x: wx + dx * push, y: wy + dy * push };
    };
    const gap = (stepX - cardW) / 2;
    const inset = (c, a, b) => {
      const da = Math.hypot(a.x - c.x, a.y - c.y) || 1, db = Math.hypot(b.x - c.x, b.y - c.y) || 1;
      return { x: c.x + gap * ((a.x - c.x) / da + (b.x - c.x) / db), y: c.y + gap * ((a.y - c.y) / da + (b.y - c.y) / db) };
    };
    pool.forEach(tile => {
      const px = wrap(tile.column * stepX + x, columns * stepX), py = wrap(tile.line * stepY + y, rows * stepY);
      const visible = Math.abs(px) < width / 2 + stepX && Math.abs(py) < height / 2 + stepY;
      if (tile.visible !== visible) {
        tile.visible = visible;
        if (!visible) playTile(tile);
        tile.card.style.visibility = visible ? 'visible' : 'hidden';
        tile.card.setAttribute('aria-hidden', String(!visible));
        tile.card.tabIndex = visible ? 0 : -1;
      }
      if (!visible) return;
      if (tile.loading && tile.image.tagName === 'VIDEO' && tile.image.paused && active) playTile(tile);
      load(tile, Math.abs(px) < width / 2 && Math.abs(py) < height / 2);
      const q = [warp(px - stepX / 2, py - stepY / 2), warp(px + stepX / 2, py - stepY / 2), warp(px - stepX / 2, py + stepY / 2), warp(px + stepX / 2, py + stepY / 2)];
      tile.card.style.transform = quad([inset(q[0], q[1], q[2]), inset(q[1], q[0], q[3]), inset(q[2], q[0], q[3]), inset(q[3], q[1], q[2])], cardW, cardH);
      if (tile.image) {
        const ddx = clamp((cx - px) / (stepX * 1.5), -1, 1) * 12 * lens, ddy = clamp((cy - py) / (stepX * 1.5), -1, 1) * 12 * lens;
        tile.image.style.transform = `translate3d(${ddx}px,${ddy}px,0) scale(1.04)`;
      }
    });
  }
  const loop = frameLoop((now, dt) => {
    if (!active || document.hidden) return false;
    const f = dt / 16.67;
    if (pointer === null && !paused && !reduced()) { tx += vx * f; ty += vy * f; vx *= Math.pow(.9, f); vy *= Math.pow(.9, f); }
    const blend = reduced() ? 1 : 1 - Math.pow(.9, f);
    x += (tx - x) * blend; y += (ty - y) * blend;
    cx += (ctx - cx) * (1 - Math.pow(.88, f)); cy += (cty - cy) * (1 - Math.pow(.88, f));
    const calm = 1 / (1 + (Math.abs(tx - x) + Math.abs(ty - y)) / 40);
    const want = paused || reduced() ? 0 : lensTarget * calm;
    lens += (want - lens) * (1 - Math.pow(.92, f));
    paint();
    return pointer !== null || Math.abs(x - tx) + Math.abs(y - ty) > .1 || Math.abs(vx) + Math.abs(vy) > .1 || Math.abs(cx - ctx) + Math.abs(cy - cty) > .1 || Math.abs(lens - want) > .001;
  });
  const wake = () => { if (active && !document.hidden) loop.wake(); };

  surface.addEventListener('pointerdown', e => {
    if (!active || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    pressed = e.target.closest('.dome-tile'); moved = 0; pointer = e.pointerId;
    downX = e.clientX; downY = e.clientY; startX = tx; startY = ty; vx = vy = 0;
    surface.setPointerCapture(pointer); root.classList.add('dome-dragging'); root.focus({ preventScroll: true }); wake();
  });
  surface.addEventListener('pointermove', e => {
    if (!active) return;
    if (e.pointerType === 'mouse') { ctx = e.clientX - left - width / 2; cty = e.clientY - top - height / 2; lensTarget = 1; wake(); }
    if (e.pointerId !== pointer) return;
    const dx = e.clientX - downX, dy = e.clientY - downY, speed = e.pointerType === 'touch' ? 2.5 : 1.5;
    moved = Math.max(moved, Math.hypot(dx, dy));
    tx = startX + dx * speed; ty = startY + dy * speed; vx = vy = 0; wake();
  });
  surface.addEventListener('click', e => { if (e.target.closest('a') && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) e.preventDefault(); });
  surface.addEventListener('dragstart', e => e.preventDefault());
  surface.addEventListener('pointerleave', () => { lensTarget = 0; wake(); });
  const release = e => {
    const card = pressed; pressed = null;
    if (e?.type === 'pointerup' && active && moved < 7 && card) onProject(card.dataset.project, card);
    pointer = null; root.classList.remove('dome-dragging'); wake();
  };
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => surface.addEventListener(t, release));
  root.addEventListener('wheel', e => {
    if (!active || e.ctrlKey) return;
    e.preventDefault(); e.stopPropagation();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? height : 1;
    tx -= e.deltaX * unit; ty -= e.deltaY * unit; vx = vy = 0; wake();
  }, { passive: false });
  root.addEventListener('keydown', e => {
    if (!active || e.target.closest('button')) return;
    const tile = e.target.closest('.dome-tile');
    if (tile && ['Enter', ' '].includes(e.key)) { e.preventDefault(); e.stopPropagation(); onProject(tile.dataset.project, tile); return; }
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'PageUp', 'PageDown', ' '].includes(e.key)) return;
    e.preventDefault(); e.stopPropagation(); vx = vy = 0;
    if (e.key === 'ArrowLeft') tx += stepX * .7;
    if (e.key === 'ArrowRight') tx -= stepX * .7;
    if (e.key === 'ArrowUp' || e.key === 'PageUp') ty += stepY * .7;
    if (e.key === 'ArrowDown' || e.key === 'PageDown') ty -= stepY * .7;
    if (e.key === ' ') ty += (e.shiftKey ? 1 : -1) * height * .85;
    if (e.key === 'Home') tx = ty = 0;
    wake();
  });

  // tiles fly from (or to) the edge they face
  const flight = card => {
    const r = card.getBoundingClientRect();
    let dx = r.left + r.width / 2 - innerWidth / 2, dy = r.top + r.height / 2 - innerHeight / 2;
    const len = Math.hypot(dx, dy) || 1;
    dx = dx / len * innerWidth * 1.4; dy = dy / len * innerHeight * 1.6;
    if (len < 60) { dx = innerWidth; dy = -innerHeight; }
    return { dx, dy };
  };
  function cancelArrivals() { arrivalRun++; arrivals.forEach(a => a.cancel()); arrivals = []; }

  function start() {
    cancelArrivals();
    surface.style.opacity = '';
    active = true; root.inert = true; root.setAttribute('aria-hidden', 'false'); root.classList.add('projects-active');
    measure(); paint(); wake(); playTiles();
    const run = arrivalRun;
    arrivals = reduced() ? [surface.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180 })]
      : pool.filter(t => t.visible).map(({ card }) => {
        const { dx, dy } = flight(card);
        return card.animate([
          { translate: `${dx}px ${dy}px`, rotate: `${(Math.random() - .5) * 70}deg`, opacity: 0 },
          { translate: '0 0', rotate: '0deg', opacity: 1 }
        ], { duration: 1450, delay: Math.random() * 160, easing: 'cubic-bezier(.2,.7,.25,1)', fill: 'backwards' });
      });
    Promise.all(arrivals.map(a => a.finished.catch(() => {}))).then(() => {
      if (active && run === arrivalRun) { root.inert = false; root.focus({ preventScroll: true }); }
    });
  }
  function stop() {
    surface.style.opacity = '0';
    active = false; loop.stop(); cancelArrivals();
    departures.forEach(a => a.cancel()); departures = [];
    if (pointer !== null && surface.hasPointerCapture(pointer)) surface.releasePointerCapture(pointer);
    pointer = null; vx = vy = 0;
    root.inert = true; root.setAttribute('aria-hidden', 'true'); root.classList.remove('projects-active', 'dome-dragging');
    playTiles();
  }
  async function leave() {
    active = false; loop.stop(); root.inert = true; cancelArrivals();
    departures = pool.filter(t => t.visible).map(({ card }) => {
      const { dx, dy } = flight(card);
      return card.animate(reduced() ? [{ opacity: 1 }, { opacity: 0 }] : [
        { translate: '0 0', rotate: '0deg', opacity: 1 },
        { translate: `${dx}px ${dy}px`, rotate: `${(Math.random() - .5) * 70}deg`, opacity: 0 }
      ], { duration: reduced() ? 180 : 1200, delay: reduced() ? 0 : Math.random() * 160, easing: 'cubic-bezier(.45,0,.8,.3)', fill: 'forwards' });
    });
    await Promise.all(departures.map(a => a.finished.catch(() => {})));
    stop();
  }
  async function openProject(card) {
    active = false; loop.stop(); cancelArrivals(); root.inert = true;
    const r = card.getBoundingClientRect();
    surface.style.transformOrigin = `${r.left + r.width / 2 - left}px ${r.top + r.height / 2 - top}px`;
    const fx = reduced() ? [] : pool.filter(t => t.visible).map(t => ({ card: t.card, fx: pixelCard(t.card) }));
    await Promise.all(fx.map(f => f.fx.prepare()));
    const started = performance.now();
    let pf;
    const pixelate = now => { const p = Math.min(1, (now - started) / 900); fx.forEach(f => f.fx.set(1 - p * .95)); if (p < 1) pf = requestAnimationFrame(pixelate); };
    if (fx.length) pf = requestAnimationFrame(pixelate);
    const zoom = surface.animate(reduced() ? [{ opacity: 1 }, { opacity: 0 }] : [{ transform: 'scale(1)' }, { transform: 'scale(2.8)' }],
      { duration: reduced() ? 150 : 650, easing: 'cubic-bezier(.65,0,.25,1)', fill: 'forwards' });
    departures.push(zoom);
    await zoom.finished.catch(() => {});
    if (!reduced()) {
      const drop = root.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(110%)' }], { duration: 950, easing: 'cubic-bezier(.76,0,.24,1)', fill: 'forwards' });
      departures.push(drop);
      await drop.finished.catch(() => {});
    }
    cancelAnimationFrame(pf);
    fx.forEach(f => f.fx.remove());
    stop(); surface.style.transformOrigin = '';
  }
  function reset() { stop(); x = y = tx = ty = cx = cy = ctx = cty = lens = lensTarget = 0; }
  addEventListener('resize', () => { if (active) { measure(); paint(); } });
  document.addEventListener('visibilitychange', () => { if (document.hidden) loop.stop(); else wake(); playTiles(); });
  stillVideos.addEventListener?.('change', playTiles);
  return { start, stop, reset, leave, openProject, setPaused(v) { paused = v; if (v) vx = vy = 0; wake(); } };
}
