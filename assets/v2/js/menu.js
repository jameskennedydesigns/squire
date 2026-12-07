// Search (mark button / ctrl-K) and contact dialogs.
import { PROJECTS, EMAIL, SOCIALS, MENU, CONTACT } from './data.js';

const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const PAGES = [
  { label: MENU.intro, key: 'intro', href: '/#/opening', kind: 'page' },
  { label: MENU.moments, key: 'moments', href: '/#/moment', kind: 'page' },
  { label: MENU.work, key: 'work', href: '/projects/', kind: 'page' },
  { label: MENU.approach, key: 'approach', href: '/approach/', kind: 'page' },
  { label: MENU.stories, key: 'stories', href: '/#/testimonials', kind: 'page' },
  { label: MENU.studio, key: 'studio', href: '/studio/', kind: 'page' },
  { label: MENU.talk, key: 'talk', href: '#contact', kind: 'window' }
].filter(p => p.label);

export function setupMenu({ navigate, onToggle = () => {} }) {
  const search = document.querySelector('.search-sheet'), contact = document.querySelector('.contact-sheet');
  const input = search.querySelector('input'), list = search.querySelector('.search-results');
  const items = [...PAGES, ...PROJECTS.map(p => ({ label: p.title, href: `/projects/${p.slug}/`, kind: 'work', note: p.services.slice(0, 2).join(' · ') }))];
  let tab = 'all', index = 0, shown = [];

  function render() {
    const q = input.value.trim().toLowerCase();
    shown = items.filter(i => (tab === 'all' || (tab === 'page' ? i.kind !== 'work' : i.kind === 'work')) && (!q || `${i.label} ${i.note || ''}`.toLowerCase().includes(q)));
    index = Math.min(index, Math.max(0, shown.length - 1));
    list.innerHTML = shown.length ? shown.map((i, n) => `<li role="option" aria-selected="${n === index}"><a href="${i.href}" class="${n === index ? 'active' : ''}" data-n="${n}"><span ${i.key ? `data-cv="scenes.menu.${i.key}"` : ''}>${esc(i.label)}</span><small>${i.kind === 'work' ? 'Project' : i.kind}</small></a></li>`).join('') : `<li class="search-empty" data-cv="scenes.menu.empty">${esc(MENU.empty)}</li>`;
  }
  function go(item) {
    if (!item) return;
    if (item.href === '#contact') { search.close(); openContact(); return; }
    search.close();
    if (!navigate(item.href)) location.href = item.href;
  }
  input.addEventListener('input', () => { index = 0; render(); });
  search.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => {
    tab = b.dataset.tab; search.querySelectorAll('[data-tab]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); index = 0; render(); input.focus();
  }));
  list.addEventListener('click', e => { const a = e.target.closest('a'); if (!a) return; e.preventDefault(); go(shown[+a.dataset.n]); });
  list.addEventListener('pointermove', e => { const a = e.target.closest('a'); if (a && +a.dataset.n !== index) { index = +a.dataset.n; render(); } });
  search.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); index = (index + 1) % Math.max(1, shown.length); render(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); index = (index - 1 + shown.length) % Math.max(1, shown.length); render(); }
    if (e.key === 'Enter') { e.preventDefault(); go(shown[index]); }
  });
  function open() { input.value = ''; index = 0; render(); search.showModal(); input.focus(); onToggle(true); }

  // contact: a short form that opens the visitor's email with everything filled in
  const form = contact.querySelector('form'), send = form.querySelector('.send');
  const heading = contact.querySelector('[data-slot="contact-copy"]');
  heading.innerHTML = `${esc(CONTACT.lead)}<b>${esc(CONTACT.strong)}</b>`; heading.dataset.cv = 'scenes.contact.lead,scenes.contact.strong';
  input.placeholder = MENU.search; input.dataset.cv = 'scenes.menu.search';
  const label = contact.querySelector('.contact-label');
  label.innerHTML = `<span data-cv="scenes.contact.details">${esc(CONTACT.details)}</span><span data-cv="scenes.contact.required">${esc(CONTACT.required)}</span>`;
  [['name', 'name'], ['email', 'email'], ['message', 'message']].forEach(([field, k]) => { const el = contact.querySelector(`[name="${field}"]`); el.placeholder = CONTACT[k]; el.dataset.cv = 'scenes.contact.' + k; });
  send.textContent = CONTACT.send; send.dataset.cv = 'scenes.contact.send,scenes.contact.subject';
  const linkedin = SOCIALS.find(s => /linkedin/i.test(s.label || s.href));
  const li = form.querySelector('.linkedin');
  if (linkedin) li.href = linkedin.href; else li.remove();
  form.addEventListener('input', () => { send.disabled = !form.checkValidity(); });
  form.addEventListener('submit', e => {
    e.preventDefault();
    if (!form.checkValidity()) return;
    const d = new FormData(form);
    const body = `${d.get('message') || ''}\n\n— ${d.get('name')} (${d.get('email')})`;
    location.href = `mailto:${EMAIL}?subject=${encodeURIComponent(`${CONTACT.subject} ${d.get('name')}`.trim())}&body=${encodeURIComponent(body)}`;
    contact.close();
  });
  function openContact() { contact.showModal(); form.querySelector('input').focus(); onToggle(true); }

  [search, contact].forEach(d => {
    d.querySelector('.sheet-close').addEventListener('click', () => d.close());
    d.addEventListener('click', e => { if (e.target === d) d.close(); });
    d.addEventListener('close', () => onToggle(search.open || contact.open));
  });
  document.querySelector('.mark-button').addEventListener('click', open);
  document.querySelector('.search-shortcut').addEventListener('click', open);
  document.querySelector('.contact').addEventListener('click', openContact);
  const mac = /Mac|iPhone|iPad/.test(navigator.platform);
  document.querySelector('.shortcut-label').textContent = mac ? '⌘K' : 'ctrlK';
  addEventListener('keydown', e => { if ((mac ? e.metaKey : e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); search.open ? search.close() : open(); } });
  return { open, openContact };
}
