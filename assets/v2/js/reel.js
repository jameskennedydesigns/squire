// The reel behind the opening notifications: a sequence of shots (videos or images) played
// in order on a loop. Videos play to their end; images hold for IMAGE_MS. It stands in for
// the single <video> the scene used to have: play(), pause(), restart() and ready.
const IMAGE_MS = 2000;

export function createReel(host, shots) {
  host.replaceChildren();
  const slides = shots.map((shot, i) => {
    let el;
    if (shot.video) {
      el = document.createElement('video');
      el.muted = el.playsInline = true; el.preload = i < 2 ? 'auto' : 'metadata'; el.src = shot.src;
      if (shot.poster) el.poster = shot.poster;
    } else {
      el = new Image(); el.alt = ''; el.decoding = 'async'; el.src = shot.src;
    }
    el.className = 'reel-shot'; el.dataset.shot = String(i);
    host.append(el);
    return { el, shot };
  });
  let index = 0, playing = false, timer = 0;
  const first = slides[0];
  const ready = !first ? Promise.resolve()
    : first.shot.video ? new Promise(r => { if (first.el.readyState >= 2) r(); else { first.el.addEventListener('loadeddata', r, { once: true }); first.el.addEventListener('error', r, { once: true }); } })
    : first.el.decode().catch(() => {});

  function show(i) {
    index = slides.length ? (i + slides.length) % slides.length : 0;
    slides.forEach((s, j) => { s.el.classList.toggle('on', j === index); if (j !== index && s.shot.video) s.el.pause(); });
    const next = slides[(index + 1) % slides.length];
    if (next && next.shot.video && next.el.preload !== 'auto') { next.el.preload = 'auto'; next.el.load(); }   // warm the next one
    run();
  }
  function run() {
    clearTimeout(timer);
    const s = slides[index]; if (!s || !playing) return;
    if (s.shot.video) {
      s.el.currentTime = 0;
      s.el.play().catch(() => {});
    } else timer = setTimeout(advance, IMAGE_MS);
  }
  function advance() { if (playing) show(index + 1); }
  const broken = s => { s.el.classList.add('broken'); if (playing && slides[index] === s) advance(); };
  const wire = s => {
    if (s.shot.video) s.el.addEventListener('ended', advance);
    s.el.addEventListener('error', () => {
      if (s.shot.video) return broken(s);
      // an upload that isn't a picture (no file extension in the editor): try it as a video
      const v = document.createElement('video');
      v.muted = v.playsInline = true; v.preload = 'auto'; v.src = s.el.src;
      v.className = s.el.className; v.dataset.shot = s.el.dataset.shot;
      s.el.replaceWith(v); s.el = v; s.shot = { ...s.shot, video: true };
      wire(s);
      if (playing && slides[index] === s) run();
    }, { once: true });
  };
  slides.forEach(wire);
  if (slides.length) slides[0].el.classList.add('on');

  return {
    ready,
    get count() { return slides.length; },
    play() { if (!playing && slides.length) { playing = true; run(); } return Promise.resolve(); },
    pause() { playing = false; clearTimeout(timer); slides.forEach(s => s.shot.video && s.el.pause()); },
    restart() { const was = playing; playing = false; clearTimeout(timer); show(0); if (was) { playing = true; run(); } }
  };
}
