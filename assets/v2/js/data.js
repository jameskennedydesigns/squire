// Content for the scenes, read from the same sources the Site Editor writes:
// config.js (window.SITE) + content.js (window.CONTENT), merged by content-runtime.js.
import { MEDIA } from './media.js';

const S = window.SITE || {};
const T = window.T || ((key, fallback) => fallback);
export const t = (key, fallback) => {
  const value = T(key, fallback);
  return value == null || value === '' ? fallback : value;
};

const baseOf = src => (String(src || '').match(/assets\/img\/([^/?#]+)\.[a-z0-9]+$/i) || [])[1];
const isVideo = src => /\.(mp4|webm|mov)(\?|#|$)/i.test(src || '');

// A still for any project media: the optimized webp when one exists, else the original image.
export function still(src, size = 's') {
  const base = baseOf(src);
  if (base && MEDIA[base]) return `assets/v2/media/${base}-${size}.webp`;
  return src && !isVideo(src) ? src : '';
}
export function stillSize(src) {
  const base = baseOf(src);
  return base && MEDIA[base] ? MEDIA[base] : [1400, 1050];
}
export { isVideo };

export const NAME = S.name || 'James Kennedy';
export const BRAND = S.brand || 'SQUIRE';
export const ROLE = S.role || 'Design Engineer';
export const EMAIL = S.email || '';
export const LOCATION = S.location || '';
export const SINCE = S.since || '2016';
export const SOCIALS = S.socials || [];

const split = value => String(value || '').split(',').map(s => s.trim()).filter(Boolean);

export const PROJECTS = (S.projects || []).slice(0, 6).map((p, index) => {
  const c = p.case || {};
  const gallery = [];
  const count = Math.max(8, +c.galleryCount || 0);
  for (let i = 1; i <= count; i++) if (c['gallery' + i]) gallery.push(c['gallery' + i]);
  const extra = ['image3', 'image4', 'image5'].map(k => c[k]).filter(Boolean);
  return {
    index, slug: p.slug, title: p.title || 'Project', year: p.year || '',
    services: split(p.services), summary: p.summary || '',
    cover: p.image || p.disc || '', disc: p.disc || p.image || '',
    statement: c.statement || '', challenge: c.challenge || '', approach: c.approach || '',
    approach2: c.approach2 || '', outcome: c.outcome || '', outcome2: c.outcome2 || '',
    resultsIntro: c.resultsIntro || '', credits: c.credits || '', more: c.more || '', refs: c.refs || '',
    liveUrl: c.liveUrl || '', sourceUrl: c.sourceUrl || '',
    stats: [1, 2, 3, 4].map(i => ({ value: c[`stat${i}Value`], label: c[`stat${i}Label`] })).filter(s => s.value),
    media: [...gallery, ...extra]
  };
});

// Every still from the projects, for the tornado.
export const GALLERY = (() => {
  const seen = new Set(), out = [];
  PROJECTS.forEach(p => [p.cover, p.disc, ...p.media].forEach(src => {
    const s = still(src, 's');
    if (s && !seen.has(s)) { seen.add(s); out.push({ src: s, size: stillSize(src) }); }
  }));
  return out;
})();

// The two portraits from the home page's About section (editable there).
export const PORTRAITS = [1, 2].map(i => {
  const images = (window.CONTENT && window.CONTENT.images) || {};
  const chosen = images[`home.about-single-person.img${i}`] || `assets/img/home-about-single-person-img${i}.jpg`;
  return still(chosen, 'l') || chosen;
});

// Opening: notifications arriving over the reel. Fictional voices, like a group chat about the work.
export const MESSAGES = [
  { sender: 'A founder you met once', text: 'Wait, who made your brand?' },
  { sender: 'Your first investor', text: 'The deck finally looks like the product.' },
  { sender: 'The team at standup', text: 'One person designed and shipped all of this?' },
  { sender: 'Someone from the waitlist', text: 'I signed up because of the website.' }
];
export const MESSAGE_FACES = ['project-pedul-gallery3', 'project-flx-sports-disc', 'project-caravan-disc', 'project-partanna-image5']
  .map(b => MEDIA[b] ? `assets/v2/media/${b}-s.webp` : '');

export const ENTRY = {
  image: 'assets/v2/media/project-pedul-gallery5-l.webp',
  intro: t('home.scramble.sentence', 'A design squire bringing design and engineering together so small teams can build with greater ambition.'),
  since: `Design engineering since ${SINCE}`
};

export const MOMENT = (() => {
  const words = t('home.reel.ticker', 'Ideas Made Real.').trim().split(/\s+/);
  // first word on top, the rest below; the middle word slides in last
  if (words.length >= 3) return { top: words[0], insert: words[1], bottom: words.slice(2).join(' ') };
  return { top: words[0] || 'Ideas', insert: 'made', bottom: words.slice(1).join(' ') || 'real.' };
})();

export const STORY = {
  paragraphs: [
    { lead: t('home.scramble.sentence', ''), em: 'ambition' },
    { text: t('home.services.2', '') },
    { text: t('home.scramble.1', '') },
    { text: t('home.scramble.2', '') },
    { text: t('home.process.2', '') }
  ].filter(p => p.text || p.lead),
  title: { top: 'For teams', insert: 'won’t', middle: 'who', after: 'settle', bottom: 'for small.' },
  clients: (() => {
    const names = PROJECTS.map(p => p.title);
    ['OG1', 'Uncharted', 'Purdue'].forEach(n => { if (!names.includes(n)) names.push(n); });
    return names;
  })()
};

const quote = s => String(s || '').replace(/^[“"]|[”"]$/g, '');
const firstSentence = s => { const m = quote(s).match(/^(.{20,140}?[.!?])\s/); return m ? m[1] : quote(s).slice(0, 120); };
export const TESTIMONIALS = (() => {
  const out = [];
  const a = t('home.testimonials.3', ''), b = t('home.testimonials.6', '');
  if (a) out.push({ kind: 'quote', head: 'OG1 is the platform I pictured from the start.', body: firstSentence(a), name: t('home.testimonials.4', 'Bruce Tollner'), role: t('home.testimonials.5', 'CEO, OG1'), face: still(PROJECTS.find(p => p.slug === 'flx-sports')?.disc, 's'), tags: ['Product', 'Brand', 'Website'] });
  if (b) out.push({ kind: 'quote', head: 'You turned what I imagined into something far better.', body: quote(b), name: t('home.testimonials.7', 'Head of Product'), role: t('home.testimonials.8', 'FLX Sports'), face: still(PROJECTS.find(p => p.slug === 'flx-sports')?.cover, 's'), tags: ['Naming', 'Brand Identity'] });
  // project results, from the case studies
  PROJECTS.forEach(p => {
    const s = p.stats.find(x => /[0-9]/.test(x.value) && !/^\d{4}/.test(x.value));
    if (s) out.push({ kind: 'media', project: p, stat: s });
  });
  // interleave: quote, media, quote, media…
  const quotes = out.filter(x => x.kind === 'quote'), media = out.filter(x => x.kind === 'media'), mixed = [];
  while (quotes.length || media.length) { if (quotes.length) mixed.push(quotes.shift()); if (media.length) mixed.push(media.shift()); }
  return mixed;
})();

export const FINAL = {
  copy: [t('studio.intro.5', ''), t('studio.experience.27', 'Let’s build something your team believes in—and can carry forward.')].filter(Boolean),
  title: { lines: ['Ambitious work', 'starts with a', 'conversation'], accent: 'worth having.' },
  team: [
    { src: PORTRAITS[0], name: NAME, role: ROLE, email: EMAIL },
    { src: PORTRAITS[1], name: BRAND, role: LOCATION },
    ...PROJECTS.filter(p => still(p.cover, 'l')).map(p => ({ src: still(p.cover, 'l'), project: p }))
  ]
};
