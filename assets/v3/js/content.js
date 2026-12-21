// What the scenes show, read through the same helpers as the project pages
// (assets/v2/js/data.js): every text is a field in fields.js, edited in the Site Editor.
import { t, image, still, stillSize, isVideo, isGif, clipOf, PROJECTS, NAME, BRAND, EMAIL, SOCIALS } from '../../v2/js/data.js';

export { t, image, PROJECTS, NAME, BRAND, EMAIL, SOCIALS, isVideo, clipOf };
export const lines = key => t(key).split('\n').map(s => s.trim()).filter(Boolean);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const SITE = window.SITE || {};
export const EDITING = !!(window.CV && window.CV.still);

// A picture for a card: the web still when there is one (videos included), a GIF as its small looping clip (a
// fraction of the GIF's weight) or else itself, else the video's small looping clip, else the file.
// { url, video, w, h, poster }
export function thumb(src, size = 's') {
  if (!src) return null;
  const [w, h] = stillSize(src);
  if (isGif(src)) { const c = clipOf(src), s = still(src, size); return c ? { url: c, video: true, w, h, poster: s } : { url: s || src, video: false, w, h }; }
  const s = still(src, size);
  if (s) return { url: s, video: false, w, h };
  if (isVideo(src)) return { url: clipOf(src) || src, video: true, w, h };
  return { url: src, video: false, w, h };
}
// A clip is fetched when it first comes near the screen, plays while it is on it and stops when it leaves (or the tab
// is hidden): a page of cards never decodes clips no one can see.
export function mediaHTML(m, alt = '') {
  if (!m) return '';
  return m.video
    ? `<video data-lazy data-src="${esc(m.url)}"${m.poster ? ` poster="${esc(m.poster)}"` : ''} muted loop playsinline preload="none" aria-hidden="true"></video>`
    : `<img src="${esc(m.url)}" alt="${esc(alt)}" decoding="async" draggable="false">`;
}

// Each project's pictures: its cover first, then its gallery.
export const WORK = PROJECTS.map(p => ({
  slug: p.slug, title: p.title, year: p.year,
  pics: [p.cover, ...p.media].filter(Boolean)
}));
// The Site Editor's slot for a project picture: '@pimg:cover' or '@pimg:galleryN' (the project's own field), so every
// card, tile and piece on the canvas can be clicked to replace the picture it shows.
export function imgSpec(slug, src) {
  const p = PROJECTS.find(x => x.slug === slug);
  if (!p) return '';
  if (!src || src === p.cover) return '@pimg:cover';
  const j = p.media.indexOf(src);
  return j >= 0 ? '@pimg:' + p.mediaKeys[j] : '';
}
export const cvImg = (slug, src) => {
  if (!EDITING) return '';
  const s = imgSpec(slug, src);
  return s ? ` data-cv-p="${esc(slug)}" data-cv-img="${s}"` : '';
};
// Dealt round-robin so neighbours come from different projects; covers first.
export function deal(round = Infinity) {
  const out = [];
  for (let i = 0; i < round; i++) {
    let any = false;
    WORK.forEach(w => { if (w.pics[i]) { out.push({ src: w.pics[i], slug: w.slug, title: w.title }); any = true; } });
    if (!any) break;
  }
  return out;
}
// the one card size the brands stack and the gallery's pieces share, so a card dealt into the gallery is its piece
export function cardSize(vw) { const w = Math.round(clamp(vw * .17, 150, 230)); return { w, h: Math.round(w * 4 / 3) }; }
export const COVERS = WORK.filter(w => w.pics[0]).map(w => ({ src: w.pics[0], slug: w.slug, title: w.title }));

// a small seeded random, so every visit lays the cards out the same way
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; };
}
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, k) => a + (b - a) * k;
export const ease = v => { v = clamp(v); return v < .5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2; };
export const easeOut = v => 1 - Math.pow(1 - clamp(v), 3);
// progress of T through [a, b], eased
export const span = (T, a, b, fn = ease) => fn(clamp((T - a) / (b - a)));

// ---- the clips' player: one observer for every clip mediaHTML makes ----
const seen = new Set();
const playIf = v => { if (seen.has(v) && !document.hidden && v.isConnected) { if (!v.getAttribute('src')) v.src = v.dataset.src; v.play().catch(() => {}); } else if (!v.paused) v.pause(); };
const lazyIO = window.IntersectionObserver ? new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting) seen.add(e.target); else seen.delete(e.target);
  playIf(e.target);
}), { rootMargin: '25% 0px', threshold: 0 }) : null;
const watch = n => { if (n.nodeType !== 1) return; if (n.matches('video[data-lazy]')) lazyIO.observe(n); else if (n.firstElementChild) n.querySelectorAll('video[data-lazy]').forEach(v => lazyIO.observe(v)); };
if (lazyIO) {
  new MutationObserver(ms => { for (const m of ms) { m.addedNodes.forEach(watch); m.removedNodes.forEach(n => { if (n.nodeType === 1) { if (n.matches('video[data-lazy]')) seen.delete(n); } }); } })
    .observe(document.documentElement, { childList: true, subtree: true });
  document.querySelectorAll('video[data-lazy]').forEach(v => lazyIO.observe(v));
  document.addEventListener('visibilitychange', () => seen.forEach(playIf));
} else document.addEventListener('DOMContentLoaded', () => document.querySelectorAll('video[data-lazy]').forEach(v => { v.src = v.dataset.src; v.autoplay = true; }));

