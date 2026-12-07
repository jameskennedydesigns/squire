// Line-by-line block wipe for text: a plain-JS port of the TextRevealBlock React component
// (GSAP SplitText + ScrollTrigger). This site has no build step, so the lines are split by
// measuring each word, and the timing runs on the Web Animations API instead of GSAP.
//
// For every visual line a block grows across it, the line appears underneath, then the block
// shrinks away from the other side. Lines follow each other by `stagger` seconds.

const DIRECTIONS = {
  left: { axis: 'scaleX', enter: 'left center', exit: 'right center' },
  right: { axis: 'scaleX', enter: 'right center', exit: 'left center' },
  up: { axis: 'scaleY', enter: 'top center', exit: 'bottom center' },
  down: { axis: 'scaleY', enter: 'bottom center', exit: 'top center' }
};
const POWER4_IN_OUT = 'cubic-bezier(.86,0,.07,1)';   // GSAP power4.inOut (a quintic in-out)

const isInline = node => node.nodeType !== 1 || getComputedStyle(node).display.startsWith('inline');

// Split one run of inline nodes inside `parent` into line wrappers. Returns the new lines.
function splitRun(parent, nodes) {
  const start = document.createComment(''), end = document.createComment('');
  parent.insertBefore(start, nodes[0]); nodes[nodes.length - 1].after(end);
  const words = [];
  let space = false;
  const visit = (node, chain) => {
    if (node.nodeType === 3) {
      for (const part of node.data.split(/(\s+)/)) {
        if (!part) continue;
        if (/^\s+$/.test(part)) { space = true; node.before(part); continue; }
        const w = document.createElement('trb-w'); w.textContent = part;
        node.before(w); words.push({ w, chain, space }); space = false;
      }
      node.remove();
    } else if (node.nodeType === 1) [...node.childNodes].forEach(c => visit(c, [...chain, node]));
  };
  nodes.forEach(n => visit(n, []));
  if (!words.length) { start.remove(); end.remove(); return []; }

  // group words into the lines the browser actually drew
  const lines = [];
  let line = null;
  for (const word of words) {
    const r = word.w.getBoundingClientRect();
    if (!line || Math.abs(r.top - line.top) > r.height * .4) { line = { top: r.top, words: [] }; lines.push(line); }
    line.words.push(word);
  }

  // rebuild each line in its own wrapper, re-opening inline ancestors (links etc.) as needed
  const frag = document.createDocumentFragment(), out = [];
  for (const { words: ws } of lines) {
    const wrap = document.createElement('trb-line'), text = document.createElement('trb-text'), wipe = document.createElement('trb-wipe');
    wipe.setAttribute('aria-hidden', 'true');
    wrap.append(text, wipe);
    const open = [];
    ws.forEach((word, i) => {
      let k = 0;
      while (k < open.length && k < word.chain.length && open[k].orig === word.chain[k]) k++;
      open.length = k;
      const host = () => open.length ? open[open.length - 1].clone : text;
      if (i && word.space) host().append(' ');
      for (let j = k; j < word.chain.length; j++) { const c = word.chain[j].cloneNode(false); host().append(c); open.push({ orig: word.chain[j], clone: c }); }
      host().append(word.w.textContent);
    });
    frag.append(wrap); out.push({ text, wipe });
  }
  while (start.nextSibling !== end) start.nextSibling.remove();
  start.replaceWith(frag); end.remove();
  return out;
}

// Inline runs become lines; block-level children (a heading's sub-line, say) are split on their own.
function splitLines(el) {
  const out = [];
  let run = [];
  const flush = () => { if (run.length) out.push(...splitRun(el, run)); run = []; };
  for (const node of [...el.childNodes]) {
    if (node.nodeType === 8) continue;
    if (isInline(node)) run.push(node); else { flush(); out.push(...splitLines(node)); }
  }
  flush();
  return out;
}

/**
 * Play the wipe over `targets` (elements, in reading order). Line numbering runs across all of
 * them, like the component's wrapper mode. When every line is done the original markup is put
 * back untouched. Returns { done, cancel }.
 */
export function playTextReveal(targets, { blockColor = '#000', direction = 'left', duration = .75, stagger = .15, delay = 0, reduced = false } = {}) {
  const { axis, enter, exit } = DIRECTIONS[direction] || DIRECTIONS.left;
  const kept = [], lines = [], anims = [];
  let cancelled = false;
  for (const el of targets) {
    const original = document.createDocumentFragment();
    original.append(...el.childNodes);
    el.append(...[...original.childNodes].map(n => n.cloneNode(true)));
    kept.push([el, original]);
    delete el.dataset.trb;
    lines.push(...splitLines(el));
  }
  const restore = () => { for (const [el, original] of kept) el.replaceChildren(original); kept.length = 0; };
  if (reduced) { restore(); return { done: Promise.resolve(), cancel() {} }; }

  const d = duration * 1000;
  const done = Promise.all(lines.map(async ({ text, wipe }, i) => {
    wipe.style.background = blockColor;
    wipe.style.transformOrigin = enter;
    const grow = wipe.animate([{ transform: `${axis}(0)` }, { transform: `${axis}(1)` }], { duration: d, delay: (delay + i * stagger) * 1000, easing: POWER4_IN_OUT, fill: 'both' });
    anims.push(grow);
    await grow.finished;
    text.style.opacity = '1';
    wipe.style.transformOrigin = exit;
    const shrink = wipe.animate([{ transform: `${axis}(1)` }, { transform: `${axis}(0)` }], { duration: d, easing: POWER4_IN_OUT, fill: 'forwards' });
    anims.push(shrink);
    await shrink.finished;
  })).then(() => { if (!cancelled) restore(); }, () => {});
  return { done, cancel() { cancelled = true; anims.forEach(a => a.cancel()); restore(); } };
}

// Hide text until its reveal plays (keeps the first paint from flashing the finished text).
export const holdText = el => { el.dataset.trb = 'wait'; };
