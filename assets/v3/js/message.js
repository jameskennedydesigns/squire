// Send me a message: the phone turns in, showing an iMessage thread. The visitor
// texts their email, then what they need; an automatic reply comes back and the
// message is sent (to SITE.contactEndpoint when set, else through their mail app).
import { t, image, esc, thumb, mediaHTML, SITE, EMAIL, SOCIALS, NAME, clamp, span, EDITING } from './content.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function createMessage(stage, { toTop }) {
  const root = stage.querySelector('.message');
  const phone = root.querySelector('.phone'), glow = root.querySelector('.phone-glow');
  const thread = root.querySelector('.ios-thread'), form = root.querySelector('.ios-compose');
  const input = root.querySelector('.ios-input'), send = root.querySelector('.ios-send');
  const prompt = root.querySelector('.message-prompt'), titleEl = root.querySelector('.message-title');

  root.querySelectorAll('[data-cv]').forEach(el => { if (!el.children.length) el.textContent = t(el.dataset.cv); });
  const avatar = root.querySelector('.ios-avatar'), face = image('scenes.message.avatar');
  const fm = thumb(face, 's');
  avatar.innerHTML = fm ? mediaHTML(fm, '') : `<span style="display:grid;place-items:center;height:100%;color:#fff;font:600 1.3em/1 -apple-system,sans-serif">${esc((NAME || '?')[0])}</span>`;
  input.placeholder = t('scenes.message.placeholder');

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
  function setPrompt(key) {
    const text = t(key);
    prompt.classList.add('swap');
    setTimeout(() => { prompt.textContent = text; prompt.classList.remove('swap'); }, 220);
  }
  prompt.textContent = t('scenes.message.prompt1');
  prompt.dataset.cv = 'scenes.message.prompt1,scenes.message.prompt2,scenes.message.prompt3';

  input.addEventListener('input', () => { send.disabled = !input.value.trim() || busy; });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (EDITING || busy) return;
    const value = input.value.trim(); if (!value) return;
    if (step === 'email') {
      bubble(value, 'me');
      input.value = ''; send.disabled = true;
      if (!EMAIL_RE.test(value)) { await wait(500); await reply(t('scenes.message.bademail')); return; }
      visitor = value; step = 'help';
      input.type = 'text'; input.autocomplete = 'off'; input.name = 'message';
      setPrompt('scenes.message.prompt2');
      input.focus({ preventScroll: true });
      return;
    }
    if (step === 'help') {
      busy = true; send.disabled = true;
      const sent = bubble(value, 'me');
      input.value = '';
      const delivered = deliver(visitor, value);
      await wait(700);
      await reply(t('scenes.message.reply'));
      const ok = await delivered;
      if (ok === true) note('Delivered');
      else {
        // no message service set up: hand it to the visitor's mail app, all filled in
        const href = mailto(visitor, value);
        const n = note(ok === 'mailto' ? 'Finish sending in your mail app. <button type="button">Open it again</button>' : 'Not delivered. <button type="button">Send by email</button>');
        n.querySelector('button').addEventListener('click', () => { location.href = href; });
        if (ok === 'mailto') location.href = href;
      }
      setPrompt('scenes.message.prompt3');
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
  const mailto = (from, body) => `mailto:${EMAIL}?subject=${encodeURIComponent(subject())}&body=${encodeURIComponent(`${body}\n\n— ${from}`)}`;
  async function deliver(from, body) {
    const endpoint = SITE.contactEndpoint;
    if (!endpoint) return EMAIL ? 'mailto' : false;
    try {
      const r = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ email: from, _replyto: from, message: body, _subject: subject() }) });
      return r.ok ? true : false;
    } catch (e) { return false; }
  }
  if (EDITING) {
    // show the whole exchange so every line can be edited in place
    bubble('you@company.com', 'me'); bubble('We’re raising our seed round and need a deck and brand.', 'me');
    const r = bubble(t('scenes.message.reply'), 'them'); r.dataset.cv = 'scenes.message.reply';
    input.disabled = true;
  }

  let M = 18;
  function update(T, time, dt, tl) {
    M = tl.message;
    const on = T > M - .3;
    root.classList.toggle('on', on);
    if (!on) return;
    const m = span(T, M - .2, M + .75, v => 1 - Math.pow(1 - clamp(v), 3));
    const settle = 1 - m;
    phone.style.transform = `translate3d(0,${(settle * 55).toFixed(2)}vh,0) rotateY(${(-settle * 78).toFixed(2)}deg) rotateZ(${(settle * 14).toFixed(2)}deg) rotateX(${(settle * 10).toFixed(2)}deg)`;
    glow.style.opacity = (Math.sin(clamp(m * 1.1) * Math.PI) * .75).toFixed(3);
    const tIn = span(T, M + .1, M + .55);
    titleEl.style.opacity = tIn; titleEl.style.transform = `translateY(${(1 - tIn) * 40}px)`;
    const rest = span(T, M + .45, M + .85);
    prompt.style.opacity = rest;
    root.querySelector('.message-foot').style.opacity = rest;
  }
  return { update, layout() {}, focus: () => input.focus({ preventScroll: true }) };
}
