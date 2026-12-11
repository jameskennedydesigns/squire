// Studio: closing copy resolves from pixels, the headline follows, a turning
// badge rises behind the strip, and the cards slide in from the right.
import { FINAL, BRAND, NAME, EMAIL, LOCATION, SINCE, SOCIALS } from './data.js';
import { pixelReveal, wrapWords, pixelCard, reducedMotion } from './effects.js';
import { mediaTag, watchMotion } from './motion.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function badge(svg) {
  const ring = `${FINAL.badge.trim()} `;
  svg.innerHTML = `<defs><path id="joy-ring" d="M200,200 m-158,0 a158,158 0 1,1 316,0 a158,158 0 1,1 -316,0"/></defs>
    <text fill="#fff" font-family="Inter Display, Arial, sans-serif" font-weight="500" font-size="44" letter-spacing="1.5"><textPath href="#joy-ring" textLength="985" lengthAdjust="spacingAndGlyphs">${esc(ring)}</textPath></text>
    <circle cx="200" cy="200" r="104" fill="#f3ff47"/>
    <text x="200" y="236" text-anchor="middle" fill="#111" font-family="Inter Display, Arial, sans-serif" font-weight="500" font-size="112" letter-spacing="-7">${esc(FINAL.mark)}</text>
    <text x="246" y="166" text-anchor="middle" fill="#111" font-family="Inter Display, Arial, sans-serif" font-weight="500" font-size="22">®</text>`;
}

export function createFinal() {
  const root = document.querySelector('.final-scene');
  const copy = root.querySelector('.final-copy'), title = root.querySelector('.final-title');
  const track = root.querySelector('.team-track'), strip = root.querySelector('.team-strip');

  copy.innerHTML = FINAL.copy.map(p => `<p data-cv="${p.key}">${esc(p.text)}</p>`).join('');
  title.setAttribute('aria-label', `${FINAL.title.lines.map(l => l.text).join(' ')} ${FINAL.title.accent}`);
  title.dataset.cv = 'scenes.studio.title1,scenes.studio.title2,scenes.studio.title3,scenes.studio.accent';
  title.innerHTML = FINAL.title.lines.map(l => `<span>${esc(l.text)}</span><br>`).join('') + `<span class="accent">${esc(FINAL.title.accent)}</span>`;
  const joy = root.querySelector('.final-joy');
  badge(joy); joy.dataset.cv = 'scenes.studio.badge,scenes.studio.mark';
  const linkedin = SOCIALS.find(s => /linkedin/i.test(s.label || s.href));
  const address = root.querySelector('.final-address');
  address.dataset.cv = '@site:brand,@site:name,@site:location,@site:email';
  address.innerHTML = `<strong>${esc(BRAND)}</strong><br>${esc(NAME)}<br>${esc(LOCATION)}<br>${EMAIL ? `<a href="mailto:${esc(EMAIL)}">${esc(EMAIL)}</a>` : ''}${linkedin ? `<br><a href="${esc(linkedin.href)}" target="_blank" rel="noopener">${esc(linkedin.label)}</a>` : ''}`;
  const copyright = root.querySelector('.final-copyright'); copyright.dataset.cv = '@site:since'; copyright.textContent = `© ${SINCE}–${new Date().getFullYear()} ${BRAND}`;
  track.innerHTML = FINAL.team.map(t => {
    if (t.project) return `<a class="team-card" href="/projects/${t.project.slug}/" data-project-link="${t.project.slug}">${mediaTag(t.src, { attrs: 'width="282" height="361"' })}<p class="team-label">${esc(t.project.title)}<span>${esc(t.project.year)}</span></p></a>`;
    const label = t.label ? `<p class="team-label" data-cv="scenes.studio.card2">${esc(t.label[0] || '')}${t.label.slice(1).map(l => `<span>${esc(l)}</span>`).join('')}</p>`
      : `<p class="team-label" data-cv="@site:name,@site:role,@site:email">${esc(t.name)}<span>${esc(t.role || '')}</span>${t.email ? `<a href="mailto:${esc(t.email)}">${esc(t.email)}</a>` : ''}</p>`;
    return `<article class="team-card" data-cv-img="${t.img}">${mediaTag(t.src, { alt: t.name || '', attrs: 'width="282" height="361"' })}${label}</article>`;
  }).join('');
  [copy, title].forEach(wrapWords);
  watchMotion(track);
  const cards = [...track.children], pixels = cards.map(pixelCard);

  // drag to scroll the strip; a drag never counts as a click
  let pid = null, sx = 0, sl = 0, moved = 0;
  strip.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') { moved = 0; return; } if (e.button !== 0) return; pid = e.pointerId; sx = e.clientX; sl = strip.scrollLeft; moved = 0; });
  strip.addEventListener('pointermove', e => { if (e.pointerId !== pid) return; moved = Math.abs(e.clientX - sx); if (moved > 6) { strip.setPointerCapture(pid); strip.scrollLeft = sl + sx - e.clientX; } });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => strip.addEventListener(t, () => (pid = null)));
  strip.addEventListener('click', e => { if (moved > 6) { e.preventDefault(); e.stopPropagation(); } }, { capture: true });
  strip.addEventListener('keydown', e => { if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return; e.preventDefault(); strip.scrollBy({ left: e.key === 'ArrowLeft' ? -290 : 290, behavior: 'smooth' }); });

  let generation = 0, timers = [], cleanups = [], frame, active = false, paused = reducedMotion.matches;
  function reset() {
    generation++; active = false;
    timers.forEach(clearTimeout); timers = []; cleanups.forEach(f => f()); cleanups = []; cancelAnimationFrame(frame);
    root.classList.remove('final-active', 'final-title-ready', 'final-joy-ready');
    root.inert = true; root.setAttribute('aria-hidden', 'true');
    cards.forEach(c => { c.style.transform = ''; c.style.opacity = '0'; });
  }
  function start() {
    reset();
    const run = generation, reduced = reducedMotion.matches;
    active = true; root.inert = false; root.setAttribute('aria-hidden', 'false'); root.classList.add('final-active');
    track.querySelectorAll('img[data-src]').forEach(img => { img.src = img.dataset.src; img.removeAttribute('data-src'); });
    root.focus({ preventScroll: true });
    cleanups.push(pixelReveal(copy, { duration: 1000, stagger: 90 }));
    const later = (fn, ms) => timers.push(setTimeout(() => { if (active && run === generation) fn(); }, reduced ? 0 : ms));
    later(() => { root.classList.add('final-title-ready'); cleanups.push(pixelReveal(title, { duration: 1800 })); }, 1600);
    later(() => root.classList.add('final-joy-ready'), 3500);
    later(async () => {
      let deadline;
      await Promise.race([Promise.allSettled(pixels.map(p => p.prepare())), new Promise(r => (deadline = setTimeout(r, 1200)))]);
      clearTimeout(deadline);
      if (!active || run !== generation) return;
      const t0 = performance.now();
      const tick = now => {
        if (!active) return;
        let done = true;
        cards.forEach((c, i) => {
          const p = reduced || paused ? 1 : Math.max(0, Math.min(1, (now - t0 - Math.min(i, 4) * 220) / 1400));
          if (p < 1) done = false;
          c.style.opacity = String(Math.min(1, p * 5));
          c.style.transform = `translateX(${(1 - p) ** 3 * innerWidth}px)`;
          pixels[i].set(p);
        });
        if (!done) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }, 3900);
  }
  return { start, reset, setPaused(v) { paused = v; } };
}
