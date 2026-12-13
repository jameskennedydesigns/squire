// Send me a message: the phone turns in, showing an iMessage thread. The visitor
// texts their email, then what they need; an automatic reply comes back and the
// message is emailed through the site's own endpoint (api/contact.js, which sends with Resend),
// or SITE.contactEndpoint when one is set. It never opens the visitor's mail app.
import { t, image, esc, thumb, mediaHTML, SITE, EMAIL, SOCIALS, NAME, clamp, span, EDITING } from './content.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function createMessage(stage, { toTop }) {
  const root = stage.querySelector('.message');
  const phone = root.querySelector('.phone'), glow = root.querySelector('.phone-glow');
  const ghosts = [...root.querySelectorAll('.phone-ghost')];
  const thread = root.querySelector('.ios-thread'), form = root.querySelector('.ios-compose');
  const input = root.querySelector('.ios-input'), send = root.querySelector('.ios-send');
  const prompt = root.querySelector('.message-prompt'), titleEl = root.querySelector('.message-title');

  root.querySelectorAll('[data-cv]').forEach(el => { if (!el.children.length) el.textContent = t(el.dataset.cv); });
  const avatar = root.querySelector('.ios-avatar'), face = image('scenes.message.avatar');
  const fm = thumb(face, 's');
  avatar.innerHTML = fm ? mediaHTML(fm, '') : `<span style="display:grid;place-items:center;height:100%;color:#fff;font:600 1.3em/1 -apple-system,sans-serif">${esc((NAME || '?')[0])}</span>`;
  input.placeholder = t('scenes.message.placeholder');
  prompt.style.opacity = 0;   // until the scroll brings it in (it has a fade, so it must not start shown)
  root.querySelector('.message-foot').style.opacity = 0;

  // footer: socials, email, back to top
  root.querySelector('.foot-socials').innerHTML = SOCIALS.filter(s => s && s.href).map(s => `<li><a href="${esc(s.href)}" target="_blank" rel="noopener">${esc(s.label)}</a></li>`).join('');
  const mail = root.querySelector('.foot-email');
  if (EMAIL) { mail.href = 'mailto:' + EMAIL; mail.textContent = EMAIL; } else mail.hidden = true;
  root.querySelector('.foot-top').addEventListener('click', () => toTop());

  // ---- the conversation ----
  let step = 'email', visitor = '', busy = false;
  const now = new Date();
  thread.innerHTML = `<li class="stamp">iMessage<br>Today ${now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</li>`;
  const scrollDown = () => { thread.scrollTop = thread.scrollHeight; };
  const bubble = (text, who) => { const li = document.createElement('li'); li.className = 'bubble ' + who; li.textContent = text; thread.append(li); scrollDown(); return li; };
  const note = html => { const li = document.createElement('li'); li.className = 'note'; li.innerHTML = html; thread.append(li); scrollDown(); return li; };
  function setPrompt(key, raw) {
    const text = raw || t(key);
    prompt.classList.add('swap');
    setTimeout(() => { prompt.textContent = text; prompt.classList.remove('swap'); }, 220);
  }
  prompt.textContent = t('scenes.message.prompt1');
  prompt.dataset.cv = 'scenes.message.prompt1,scenes.message.prompt2,scenes.message.prompt3';

  input.addEventListener('input', () => { send.disabled = !input.value.trim() || busy; });
  // typing: a click (or tab) into the field tips the phone's foot towards you; sending sets it upright again, and so
  // does leaving the field with nothing in it. Focus the page gives it itself (⌘K, after a send) leaves it as it is
  let tiltGoal = 0, tilt = 0, selfFocus = false;
  const lean = on => { tiltGoal = on && !EDITING ? 1 : 0; };
  input.addEventListener('pointerdown', () => lean(true));
  input.addEventListener('focus', () => { if (!selfFocus) lean(true); });
  input.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== input && !input.value.trim()) lean(false); }, 120));
  const focusQuietly = () => { selfFocus = true; input.focus({ preventScroll: true }); selfFocus = false; };
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (EDITING || busy) return;
    const value = input.value.trim(); if (!value) return;
    lean(false);
    if (step === 'email') {
      bubble(value, 'me');
      input.value = ''; send.disabled = true;
      if (!EMAIL_RE.test(value)) { await wait(500); await reply(t('scenes.message.bademail')); return; }
      visitor = value; step = 'help';
      input.type = 'text'; input.autocomplete = 'off'; input.name = 'message';
      setPrompt('scenes.message.prompt2');
      focusQuietly();
      return;
    }
    if (step === 'help') {
      busy = true; send.disabled = true;
      const sent = bubble(value, 'me');
      input.value = '';
      const delivered = deliver(visitor, value);
      await wait(700);
      let ok = await delivered;
      // the friendly reply only comes once the message has really gone
      const done = () => { reply(t('scenes.message.reply')).then(() => note('Delivered')); setPrompt('scenes.message.prompt3'); };
      if (ok) await done();
      else {
        // not sent: say so in the thread and offer to try again (the message stays theirs to resend)
        const n = note('Not delivered. <button type="button">Try again</button>');
        const again = n.querySelector('button');
        again.addEventListener('click', async () => {
          again.disabled = true;
          ok = await deliver(visitor, value);
          if (ok) { n.remove(); done(); }
          else { n.firstChild.textContent = 'Still not delivered. '; again.disabled = false; }
        });
        setPrompt('', 'Not sent yet');
      }
      busy = false;
      sent.dataset.sent = 'true';
    }
  });
  async function reply(text) {
    if (!text) return;
    const dots = document.createElement('li'); dots.className = 'bubble them typing'; dots.innerHTML = '<i></i><i></i><i></i>';
    thread.append(dots); scrollDown();
    await wait(1100);
    dots.remove(); bubble(text, 'them');
  }
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const subject = () => t('scenes.message.subject');
  async function deliver(from, body) {
    const endpoint = SITE.contactEndpoint || '/api/contact';
    try {
      const r = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ email: from, _replyto: from, message: body, subject: subject(), _subject: subject() }) });
      return r.ok;
    } catch (e) { return false; }
  }
  if (EDITING) {
    // show the whole exchange so every line can be edited in place
    bubble('you@company.com', 'me'); bubble('We’re raising our seed round and need a deck and brand.', 'me');
    const r = bubble(t('scenes.message.reply'), 'them'); r.dataset.cv = 'scenes.message.reply';
    input.disabled = true;
  }

  let M = 18;
  // the phones, in 3D (phones.js): loaded once the gallery is near, and only where WebGL 2 runs. Until they are
  // ready, and wherever they cannot be, the page phone does it alone (below)
  let phones = null, loading = false;
  const screenEl = root.querySelector('.phone-screen');
  function loadPhones() {
    if (loading || EDITING || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    loading = true;
    import('./phones.js').then(({ createPhones }) => {
      root.classList.add('phone-3d');
      phone.style.transform = ''; phone.style.filter = ''; phone.parentElement.style.opacity = '';
      phones = createPhones(root, { phoneEl: phone, screenEl });
      if (!phones) root.classList.remove('phone-3d');
    }).catch(() => {});
  }
  // the phone comes through the light: seen very near and soft, it pulls back into place while two more
  // tumble past either side and go; then the title, then the rest
  const out3 = v => 1 - Math.pow(1 - clamp(v), 3);
  function update(T, time, dt, tl) {
    M = tl.message;
    // the tilt eases in and out on its own clock
    tilt += (tiltGoal - tilt) * (1 - Math.exp(-dt * (tiltGoal > tilt ? 5 : 4)));
    if (Math.abs(tiltGoal - tilt) < 1e-4) tilt = tiltGoal;
    const tk = tilt * tilt * (3 - 2 * tilt);
    if (T > M - 3.2) loadPhones();
    const on = T > M - .65;
    root.classList.toggle('on', on);
    if (phones) phones.show(on);
    if (!on) return;
    const tIn = span(T, M + .55, M + .9);
    titleEl.style.opacity = tIn; titleEl.style.transform = `translateY(${(1 - tIn) * 40}px)`;
    const rest = span(T, M + .7, M + 1.05);
    prompt.style.opacity = rest;
    root.querySelector('.message-foot').style.opacity = rest;
    if (phones) { phones.setTilt?.(tk); phones.update((T - (M - .58)) / 1.38); return; }
    const e = span(T, M - .56, M + .45), k = out3(e);
    const blur = (1 - Math.min(1, e / .8)) * 14;
    phone.style.transform = `translate3d(0,${((1 - k) * 6).toFixed(2)}vh,0) scale(${(4.6 - 3.6 * k).toFixed(4)}) rotateY(${(-(1 - k) * 28).toFixed(2)}deg) rotateZ(${((1 - k) * 8).toFixed(2)}deg)${tk > 1e-3 && k > .999 ? ` translateY(${(-tk * 2).toFixed(2)}%) rotateX(${(17 * tk).toFixed(2)}deg)` : ''}`;
    phone.style.filter = blur > .05 ? `blur(${blur.toFixed(2)}px)` : '';
    phone.parentElement.style.opacity = Math.min(1, e / .12).toFixed(3);
    const g = span(T, M - .22, M + .45), gk = g * g;
    ghosts.forEach((el, i) => {
      const s = i === 0 ? -1 : 1;
      if (g <= 0 || g >= 1) { el.style.opacity = 0; return; }
      el.style.opacity = (Math.min(1, g / .08) * (1 - span(g, .72, 1))).toFixed(3);
      // they stand either side of the phone at first, nearly its size, then tumble away faster and faster
      el.style.transform = `translate3d(${(s * (175 + 210 * gk)).toFixed(1)}%,${(s * (1 - g) * 5).toFixed(1)}%,0) scale(${(1.6 - .65 * out3(g)).toFixed(3)}) rotateY(${(s * (160 + 280 * g)).toFixed(1)}deg) rotateZ(${(s * (1 - g) * 10).toFixed(1)}deg)`;
      el.style.filter = `blur(${((1 - out3(g)) * 4).toFixed(1)}px)`;
    });
    glow.style.opacity = 0;
  }
  return { update, layout() { phones?.layout(); }, focus: focusQuietly };
}
