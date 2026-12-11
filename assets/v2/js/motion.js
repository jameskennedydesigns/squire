// Moving media for card slots: a video, or a GIF's card-sized looping clip,
// plays muted and looped while it is on screen, its scene is open (not inert
// or hidden), the tab is visible and the visitor allows motion.
import { still, isVideo, isGif, clipOf } from './data.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const onScreen = new Set();

// the clip to play for src ('' for a still image); a clip is preferred because it is small
export function motionOf(src) {
  if (!src) return '';
  return clipOf(src) || (isVideo(src) || isGif(src) ? src : '');
}

// <video> markup for a moving source, else <img>; lazy: the file loads when it is first shown
export function mediaTag(src, { size = 'l', alt = '', attrs = '', lazy = true } = {}) {
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const motion = motionOf(src), poster = still(src, size);
  if (motion && !/\.gif([?#]|$)/i.test(motion)) return `<video data-motion data-src="${esc(motion)}"${poster ? ` poster="${esc(poster)}"` : ''} muted loop playsinline preload="none" aria-hidden="true" ${attrs}></video>`;
  const url = motion || poster || src;
  return url ? `<img ${lazy ? 'data-src' : 'src'}="${esc(url)}" alt="${esc(alt)}" ${attrs}>` : '';
}

const live = v => v.isConnected && !v.closest('[inert],[hidden]');
function sync(v) {
  if (onScreen.has(v) && live(v) && !document.hidden && !reduced.matches) {
    if (!v.getAttribute('src') && v.dataset.src) { v.muted = true; v.src = v.dataset.src; }
    v.play().catch(() => {});
  } else if (!v.paused) v.pause();
}
const syncAll = () => onScreen.forEach(sync);
const io = new IntersectionObserver(entries => entries.forEach(e => {
  if (e.isIntersecting) onScreen.add(e.target); else onScreen.delete(e.target);
  sync(e.target);
}), { threshold: 0.01 });
// scenes open and close by toggling inert/hidden, which an IntersectionObserver does not see
new MutationObserver(syncAll).observe(document.documentElement, { attributes: true, attributeFilter: ['inert', 'hidden'], subtree: true });
document.addEventListener('visibilitychange', syncAll);
reduced.addEventListener?.('change', syncAll);

export function watchMotion(root) { root.querySelectorAll('video[data-motion]').forEach(v => { v.muted = true; io.observe(v); }); }
