// Starting a muted clip, everywhere the site plays one (the WebGL cards, the explore gallery, card <video>s, the
// case pages). A browser can refuse to start one on its own (iPhone Low Power Mode, a data saver, a strict autoplay
// setting): such a clip is kept, and every refused clip is started again on the visitor's first tap, click or key,
// which browsers always let start media. A clip that stops moving while it should be playing is started again.
const refused = new Set();
export function play(v) {
  if (!v) return;
  v.muted = true;
  let p;
  try { p = v.play(); } catch (e) { refused.add(v); return; }
  if (p && p.then) p.then(() => refused.delete(v), err => { if (err && err.name === 'AbortError') return; refused.add(v); });
}
const retry = () => { for (const v of [...refused]) { refused.delete(v); if (v.paused && (v.isConnected ? !v.closest('[hidden],[inert]') : true)) play(v); } };
for (const ev of ['pointerdown', 'touchend', 'keydown', 'click']) addEventListener(ev, retry, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden) retry(); });

// Has the clip shown a new frame since this was last asked for it (by `key`)? Read off the clip's own clock, which
// every browser moves while it plays (a frame callback is not sent for a clip that is not on the page in Safari).
// A clip that should be playing but whose clock has not moved for two seconds is nudged: started again, and after
// that reloaded.
export function moved(v, key) {
  const t = v.currentTime, now = performance.now();
  const s = v._pl || (v._pl = {});
  if (s[key] !== t) { s[key] = t; s.still = now; return true; }
  if (!v.paused && v.readyState >= 2 && !v.ended && now - (s.still || now) > 2000) {
    s.still = now; s.nudges = (s.nudges || 0) + 1;
    // reloaded only when it has data ahead and still does not move (a clip still downloading is left to download)
    if (s.nudges > 2 && v.readyState >= 3) { s.nudges = 0; const at = v.currentTime; v.load(); try { v.currentTime = at; } catch (e) {} }
    play(v);
  }
  return false;
}
