// Content for the scenes, read from the same sources the Site Editor writes:
// config.js (window.SITE) + content.js (window.CONTENT), merged by content-runtime.js.
// Every piece of copy and imagery is a field in fields.js, edited in the Site Editor.
import { MEDIA } from './media.js';
import { FIELDS } from './fields.js';

const S = window.SITE || {};
const C = window.CONTENT || {};
const TEXT = C.text || {}, IMAGES = C.images || {};
const FIELD = Object.fromEntries(FIELDS.map(f => [f.key, f]));
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

// the media's name: an original in assets/img/, or one of its web stills in assets/v2/media/
const baseOf = src => (String(src || '').match(/assets\/img\/([^/?#]+)\.[a-z0-9]+$/i) || String(src || '').match(/assets\/v2\/media\/([^/?#]+)-[sl]\.webp$/i) || [])[1];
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
export const isGif = src => /\.gif([?#]|$)/i.test(src || '');
// a video's or GIF's card-sized looping clip (assets/v2/media/<name>-m.mp4), when one was made
export function clipOf(src) {
  const base = baseOf(src);
  return base && MEDIA[base] && MEDIA[base][2] ? `assets/v2/media/${base}-m.mp4` : '';
}

export const NAME = S.name || 'James Kennedy';
export const BRAND = S.brand || 'SQUIRE';
export const ROLE = S.role || 'Design Engineer';
export const EMAIL = S.email || '';
export const LOCATION = S.location || '';
export const SINCE = S.since || '2016';
export const SOCIALS = S.socials || [];
const CITY = S.city || S.location || '';
const tokens = v => String(v ?? '').replace(/\{name\}/g, NAME).replace(/\{brand\}/g, BRAND).replace(/\{role\}/g, ROLE)
  .replace(/\{city\}/g, CITY).replace(/\{email\}/g, EMAIL).replace(/\{since\}/g, SINCE).replace(/\{year\}/g, new Date().getFullYear());

// A scene field: its own edit, else the copy it was first taken from, else its default. "" hides it.
export function t(key) {
  const f = FIELD[key] || {};
  if (has(TEXT, key)) return tokens(TEXT[key]);
  if (f.from && has(TEXT, f.from) && TEXT[f.from] !== '') return tokens(TEXT[f.from]);
  return tokens(f.default);
}
export const lines = key => t(key).split('\n').map(s => s.trim()).filter(Boolean);
// An image field: an uploaded or chosen image, else the default ("" hides it).
export function image(key) {
  const f = FIELD[key] || {};
  if (has(IMAGES, key)) {
    const v = IMAGES[key];
    if (v === '' || v === 'none') return '';
    if (v && !/^asset:/.test(v)) return v;
  }
  return f.default || '';
}

const split = value => String(value || '').split(',').map(s => s.trim()).filter(Boolean);

export const PROJECTS = (S.projects || []).slice(0, 16).map((p, index) => {
  const c = p.case || {};
  // a slot is a gallery picture (as many as the page needs) or one of the older extra images
  const isSlot = k => /^gallery\d+$|^image[345]$/.test(k);
  const placed = split(c.order).filter(isSlot);
  const count = Math.max(30, +c.galleryCount || 0, ...placed.map(k => +k.replace(/\D/g, '') || 0));
  const slots = [...Array.from({ length: count }, (_, i) => 'gallery' + (i + 1)), 'image3', 'image4', 'image5'];
  // the order pictures sit in, rows read left to right: as placed on the Site Editor's canvas (case.order, which keeps
  // empty slots too, so a picture stays in the row it was put in); without it, the pictures first, then the free slots
  const filled = slots.filter(k => c[k]);
  const seq = placed.length ? [...new Set([...placed, ...slots])] : [...filled, ...slots.filter(k => !c[k])];
  const mediaKeys = seq.filter(k => c[k]), media = mediaKeys.map(k => c[k]);
  const freeKeys = seq.filter(k => !c[k]);
  const src = Object.fromEntries(mediaKeys.map(k => [k, c[k]]));
  return {
    index, slug: p.slug, title: p.title || 'Project', year: p.year || '',
    services: split(p.services), summary: p.summary || '',
    cover: p.image || p.disc || '', disc: p.disc || p.image || '',
    statement: c.statement || '', challenge: c.challenge || '', approach: c.approach || '',
    approach2: c.approach2 || '', outcome: c.outcome || '', outcome2: c.outcome2 || '',
    resultsIntro: c.resultsIntro || '', credits: c.credits || '', more: c.more || '', refs: c.refs || '',
    liveUrl: c.liveUrl || '', sourceUrl: c.sourceUrl || '',
    stats: [1, 2, 3, 4].map(i => ({ n: i, value: c[`stat${i}Value`], label: c[`stat${i}Label`] })).filter(s => s.value),
    media, mediaKeys, freeKeys, seq, src,
    layout: split(c.layout)          // how each row of pictures is set: full, pair, trio or stagger
  };
});

// The two portraits (Studio team strip).
// the original files: the closing cards show stills, or play a video's or GIF's clip
export const PORTRAITS = [1, 2].map(i => image(`home.about-single-person.img${i}`));

// Opening: notifications arriving over the reel.
export const MESSAGES = [1, 2, 3, 4].map(i => ({ sender: t(`scenes.opening.n${i}.sender`), text: t(`scenes.opening.n${i}.text`), face: still(image(`scenes.opening.n${i}.face`), 's') || image(`scenes.opening.n${i}.face`), n: i }))
  .filter(m => m.text || m.sender);
// The reel behind the notifications: its shots, in order (an emptied or removed slot drops out).
const SHOT_KEYS = Array.from({ length: 10 }, (_, i) => `scenes.opening.shot${i + 1}`);
export const OPENING = {
  time: t('scenes.opening.time'),
  keys: SHOT_KEYS,
  shots: SHOT_KEYS.map(key => {
    const src = image(key); if (!src) return null;
    const video = isVideo(src);
    // a GIF stays a GIF so it moves; other images use their large still
    return { key, video, src: video || isGif(src) ? src : still(src, 'l') || src, poster: !video ? '' : /reel-shot\d+\.mp4$/.test(src) ? src.replace(/\.mp4$/, '.webp') : still(src, 'l') };
  }).filter(Boolean)
};

// Entry photos: one is shown at random on each visit (the first one in the Site Editor).
const ENTRY_KEYS = ['scenes.entry.image', 'scenes.entry.image2', 'scenes.entry.image3', 'scenes.entry.image4', 'scenes.entry.image5'];
// A video plays (muted, looping) with its first frame as the still behind it.
const entryPhotos = ENTRY_KEYS.map(image).filter(Boolean);
const entryPick = (window.CV ? entryPhotos[0] : entryPhotos[Math.random() * entryPhotos.length | 0]) || '';
export const ENTRY = {
  keys: ENTRY_KEYS,
  image: isVideo(entryPick) ? still(entryPick, 'l') : still(entryPick, 'l') || entryPick,
  video: isVideo(entryPick) ? entryPick : '',
  intro: t('scenes.entry.intro'),
  since: t('scenes.entry.since'),
  status: t('scenes.entry.status'),
  button: t('scenes.entry.button')
};

// The cylinder of moments, top to bottom. An emptied or removed slot drops out.
export const MOMENTS = Array.from({ length: 34 }, (_, i) => {
  const key = `scenes.moment.m${i + 1}`, src = image(key);
  if (!src) return null;
  // videos and GIFs move: a card-sized looping clip when there is one, else the file itself
  const clip = clipOf(src);
  if (clip) return { key, src: clip, video: true, poster: still(src, 's') };
  if (isVideo(src)) return { key, src, video: true, poster: still(src, 's') };
  return { key, src: /\.gif([?#]|$)/i.test(src) ? src : still(src, 's') || src, video: false, poster: '' };
}).filter(Boolean);

export const MOMENT = { top: t('scenes.moment.top'), insert: t('scenes.moment.insert'), bottom: t('scenes.moment.bottom'), hint: t('scenes.moment.hint') };
export const WORK = { back: t('scenes.work.back'), next: t('scenes.work.continue') };

export const STORY = {
  paragraphs: [1, 2, 3, 4, 5].map(i => ({ key: `scenes.approach.p${i}`, text: t(`scenes.approach.p${i}`), em: i === 1 ? t('scenes.approach.em') : '' })).filter(p => p.text),
  title: { top: t('scenes.approach.title1'), middle: t('scenes.approach.title2'), insert: t('scenes.approach.insert'), after: t('scenes.approach.title2b'), bottom: t('scenes.approach.title3') },
  clients: (() => {
    const names = PROJECTS.map(p => p.title);
    lines('scenes.approach.clients').forEach(n => { if (!names.includes(n)) names.push(n); });
    return names;
  })()
};

export const TESTIMONIALS = (() => {
  const quotes = [1, 2].map(i => {
    const body = t(`scenes.stories.q${i}.body`);
    if (!body) return null;
    const face = image(`scenes.stories.q${i}.face`);
    return { kind: 'quote', n: i, head: t(`scenes.stories.q${i}.head`), body, name: t(`home.testimonials.${i === 1 ? 4 : 7}`), role: t(`home.testimonials.${i === 1 ? 5 : 8}`),
      nameKey: `home.testimonials.${i === 1 ? 4 : 7}`, roleKey: `home.testimonials.${i === 1 ? 5 : 8}`, face: still(face, 's') || face, tags: lines(`scenes.stories.q${i}.tags`) };
  }).filter(Boolean);
  // project results, from the case studies
  const media = [];
  PROJECTS.forEach(p => {
    const s = p.stats.find(x => /[0-9]/.test(x.value) && !/^\d{4}/.test(x.value));
    if (s) media.push({ kind: 'media', project: p, stat: s, cta: t('scenes.stories.cta') });
  });
  // interleave: quote, media, quote, media…
  const mixed = [];
  while (quotes.length || media.length) { if (quotes.length) mixed.push(quotes.shift()); if (media.length) mixed.push(media.shift()); }
  return mixed;
})();

export const FINAL = {
  copy: ['scenes.studio.copy1', 'scenes.studio.copy2'].map(key => ({ key, text: t(key) })).filter(p => p.text),
  title: { lines: ['scenes.studio.title1', 'scenes.studio.title2', 'scenes.studio.title3'].map(key => ({ key, text: t(key) })).filter(l => l.text), accent: t('scenes.studio.accent') },
  badge: t('scenes.studio.badge'), mark: t('scenes.studio.mark'),
  team: [
    { src: PORTRAITS[0], name: NAME, role: ROLE, email: EMAIL, img: 'home.about-single-person.img1' },
    { src: PORTRAITS[1], label: lines('scenes.studio.card2'), img: 'home.about-single-person.img2' },
    ...PROJECTS.filter(p => p.cover).map(p => ({ src: p.cover, project: p }))
  ]
};

export const CONTACT = Object.fromEntries(['lead', 'strong', 'details', 'required', 'name', 'email', 'message', 'send', 'subject'].map(k => [k, t('scenes.contact.' + k)]));
export const MENU = Object.fromEntries(['search', 'intro', 'moments', 'work', 'approach', 'stories', 'studio', 'talk', 'empty'].map(k => [k, t('scenes.menu.' + k)]));
export const CASE = Object.fromEntries(['back', 'challenge', 'system', 'approach', 'outcome', 'year', 'services', 'studio', 'project', 'next', 'return', 'live', 'source', 'credits', 'view', 'about'].map(k => [k, t('scenes.case.' + k)]));
