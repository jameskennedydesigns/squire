// Light and dark. The page's colours are CSS tokens on :root (site.css, switched by html[data-theme]); what WebGL and
// the canvases draw reads PAPER and isDark() here. A small script in index.html's head applies a saved choice before the
// first paint; dark unless light was chosen. ⌘D / Ctrl+D goes dark, ⌘L / Ctrl+L goes light, and the header button shows
// whichever applies next.
const KEY = 'site-theme';
const LIGHT = [245 / 255, 245 / 255, 247 / 255], DARK = [16 / 255, 16 / 255, 18 / 255];
const root = document.documentElement;
const listeners = new Set();

export const PAPER = [...LIGHT];            // updated in place, so the renderers can hold on to it
export const isDark = () => root.dataset.theme === 'dark';
export const onTheme = fn => { listeners.add(fn); return () => listeners.delete(fn); };

function apply() {
  const dark = isDark(), src = dark ? DARK : LIGHT;
  PAPER[0] = src[0]; PAPER[1] = src[1]; PAPER[2] = src[2];
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#101012' : '#f5f5f7');
  listeners.forEach(fn => fn(dark));
}
// The change crossfades: the page as it was fades into the page as it is (a view transition, where the browser has
// them; site.css sets its pace). Everything, the WebGL and the phones included, is redrawn in the new colours at once,
// under the fade, so nothing changes in steps.
const still = matchMedia('(prefers-reduced-motion: reduce)');
export function setTheme(dark, save = true) {
  if (dark === isDark() && root.dataset.theme) return;
  const flip = () => {
    root.dataset.theme = dark ? 'dark' : 'light';
    if (save) try { localStorage.setItem(KEY, root.dataset.theme); } catch { /* private mode: the choice lasts this visit */ }
    apply();
  };
  if (document.startViewTransition && !still.matches && !document.hidden && root.dataset.theme) {
    try { document.startViewTransition(flip); return; } catch { /* fall through */ }
  }
  flip();
}
apply();

// the header button and the shortcuts
export function themeControls(button) {
  const key = button?.querySelector('.nav-theme-key');
  const show = dark => {
    if (!button) return;
    if (key) key.textContent = dark ? 'L' : 'D';
    button.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
    button.setAttribute('aria-pressed', String(dark));
  };
  show(isDark());
  onTheme(show);
  button?.addEventListener('click', () => setTheme(!isDark()));
  addEventListener('keydown', e => {
    if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
    const k = e.key.toLowerCase();
    if (k !== 'd' && k !== 'l') return;
    e.preventDefault();
    if (e.repeat) return;
    setTheme(k === 'd');
  });
}
