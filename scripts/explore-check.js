// Brand checks for explorations (lib/compose.ts), run in the rendered page. Absolute checks: an
// exploration has no designed baseline to compare with, so it is held to the brand itself.
//
// window.__exploreCheck({ safe, palette, minText }) → { errors, warnings, texts }
//   errors / warnings: [{ layer, code, message }]
//   texts: every text run with its box and colour (the renderer measures contrast on the pixels behind it)
// window.__hideText(on): text drawn transparent (to read the ground behind it), or back.
(() => {
  const root = () => document.querySelector('[data-node="root"]');
  const nameOf = (el) => el.closest('[data-name]')?.getAttribute('data-name') || el.tagName.toLowerCase();
  const rgb = (s) => { const m = s && s.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/); return m ? [+m[1], +m[2], +m[3], m[4] == null ? 1 : +m[4]] : null; };
  const hex = (c) => '#' + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
  const inside = (b, r, tol = 1) => b.left >= r.left - tol && b.top >= r.top - tol && b.right <= r.right + tol && b.bottom <= r.bottom + tol;
  const area = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  // A line of text as its letters' body, not its font box (tight headline leading makes those boxes overlap).
  const body = (r, cs) => { const h = parseFloat(cs.fontSize) * 0.7, cy = (r.top + r.bottom) / 2; return { left: r.left, right: r.right, top: cy - h / 2, bottom: cy + h / 2 }; };
  const rel = (b, R) => ({ x: Math.round(b.left - R.left), y: Math.round(b.top - R.top), w: Math.round(b.width), h: Math.round(b.height) });

  // Elements that hold text of their own (a text node child), with the box of that text as drawn.
  function textRuns() {
    const out = [];
    const walker = document.createTreeWalker(root(), NodeFilter.SHOW_TEXT);
    const seen = new Map();
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      if (!t.textContent.trim()) continue;
      const el = t.parentElement;
      // Product drawn as layers (a chat) is the product's own type, judged as product, not as copy.
      if (!el || el.closest('svg') || el.closest('[data-kind="product"]')) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) continue;
      const range = document.createRange();
      range.selectNodeContents(t);
      const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
      if (!rects.length) continue;
      const box = { left: Math.min(...rects.map((r) => r.left)), top: Math.min(...rects.map((r) => r.top)), right: Math.max(...rects.map((r) => r.right)), bottom: Math.max(...rects.map((r) => r.bottom)) };
      const prev = seen.get(el);
      if (prev) { prev.box = { left: Math.min(prev.box.left, box.left), top: Math.min(prev.box.top, box.top), right: Math.max(prev.box.right, box.right), bottom: Math.max(prev.box.bottom, box.bottom) }; prev.text += ' ' + t.textContent.trim(); prev.lines.push(...rects); continue; }
      const run = { el, box, lines: [...rects], text: t.textContent.trim(), cs };
      seen.set(el, run);
      out.push(run);
    }
    for (const r of out) { r.box.width = r.box.right - r.box.left; r.box.height = r.box.bottom - r.box.top; }
    return out;
  }

  // Where a cut-out person actually is on the artboard: the occupied cells of its mask (lib/compose.ts),
  // placed as the browser draws the image (background-size and -position), clipped to its frame.
  function personCells(p, mw, mh) {
    const mask = p.getAttribute('data-mask'), iw = +p.getAttribute('data-iw'), ih = +p.getAttribute('data-ih');
    if (!mask || !iw || !ih) return [];
    const b = p.getBoundingClientRect(), cs = getComputedStyle(p);
    let w = iw, h = ih;
    const size = p.tagName === 'IMG' ? 'fill' : cs.backgroundSize;
    if (size === 'fill') { w = b.width; h = b.height; }
    else if (size === 'cover' || size === 'contain') { const k = (size === 'cover' ? Math.max : Math.min)(b.width / iw, b.height / ih); w = iw * k; h = ih * k; }
    else {
      const [sw, sh = 'auto'] = size.split(' ');
      const len = (v, room) => (v.endsWith('%') ? (room * parseFloat(v)) / 100 : v === 'auto' ? null : parseFloat(v));
      const W0 = len(sw, b.width), H0 = len(sh, b.height);
      w = W0 ?? (H0 ? (H0 * iw) / ih : iw); h = H0 ?? (W0 ? (W0 * ih) / iw : ih);
    }
    const [px = '50%', py = '50%'] = p.tagName === 'IMG' ? ['0px', '0px'] : cs.backgroundPosition.split(' ');
    const pos = (v, room) => (v.endsWith('%') ? (room * parseFloat(v)) / 100 : parseFloat(v) || 0);
    const x0 = b.left + pos(px, b.width - w), y0 = b.top + pos(py, b.height - h);
    const cw = w / mw, ch = h / mh, out = [];
    for (let i = 0; i < mw * mh; i++) {
      if (!((parseInt(mask[i >> 2], 16) >> (3 - (i & 3))) & 1)) continue;
      const c = { left: x0 + (i % mw) * cw, top: y0 + Math.floor(i / mw) * ch };
      c.right = c.left + cw; c.bottom = c.top + ch;
      const k = { left: Math.max(c.left, b.left), top: Math.max(c.top, b.top), right: Math.min(c.right, b.right), bottom: Math.min(c.bottom, b.bottom) };
      if (k.right > k.left && k.bottom > k.top) out.push(k);
    }
    return out;
  }

  // The mascot as drawn: the box of each of his shapes (his own box is a rectangle around transparency,
  // and his objects reach past it).
  // The flat mascot is drawn with shapes; the 2D one is a render (its box, inset to the figure's outline).
  const mascotShapes = (m) => {
    const shapes = [...m.querySelectorAll('svg path, svg circle, svg rect, svg polygon')].map((e) => e.getBoundingClientRect()).filter((b) => b.width > 0.5 && b.height > 0.5);
    if (shapes.length || !m.hasAttribute('data-figure')) return shapes;
    const b = m.getBoundingClientRect(), ix = b.width * 0.12, iy = b.height * 0.08;
    return [{ left: b.left + ix, top: b.top + iy, right: b.right - ix, bottom: b.bottom - iy, width: b.width - 2 * ix, height: b.height - 2 * iy }];
  };

  window.__hideText = function hideText(on) {
    let s = document.getElementById('__hide-text');
    if (on && !s) { s = document.createElement('style'); s.id = '__hide-text'; s.textContent = '[data-node="root"] * { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; text-decoration-color: transparent !important; }'; document.head.appendChild(s); }
    if (!on && s) s.remove();
  };

  window.__exploreCheck = function exploreCheck(opts) {
    const r = root(), R = r.getBoundingClientRect();
    const errors = [], warnings = [];
    const err = (el, code, message) => errors.push({ layer: el ? nameOf(el) : null, code, message });
    const warn = (el, code, message) => warnings.push({ layer: el ? nameOf(el) : null, code, message });
    const safe = { left: R.left + opts.safe.x, top: R.top + opts.safe.y, right: R.left + opts.safe.x + opts.safe.w, bottom: R.top + opts.safe.y + opts.safe.h };
    const runs = textRuns();
    // Runs with letters or digits: a decorative quotation mark or a bullet never counts as the biggest copy.
    const wordy = runs.filter((t) => /[\p{L}\p{N}]/u.test(t.text));
    if (!runs.length) warn(null, 'no-text', 'The design has no text.');

    for (const t of runs) {
      const { el, box, cs } = t;
      const size = parseFloat(cs.fontSize);
      // The family as drawn: the first one in the stack the browser has loaded.
      const family = cs.fontFamily.split(',')[0].replace(/["']/g, '').trim();
      if (!opts.fonts.includes(family)) err(el, 'font', `"${t.text.slice(0, 40)}" is set in ${family}; use ${opts.fonts.join(' or ')}.`);
      else if (!document.fonts.check(`${cs.fontWeight} ${size}px "${family}"`)) err(el, 'font', `${family} ${cs.fontWeight} did not load for "${t.text.slice(0, 40)}".`);
      if (!inside(box, R)) err(el, 'cut', `"${t.text.slice(0, 40)}" runs off the artboard.`);
      else {
        // Cut by a frame that clips (overflow hidden) on its way up to the artboard.
        for (let a = el.parentElement; a && a !== r; a = a.parentElement) {
          const o = getComputedStyle(a);
          if ((o.overflow !== 'visible' || o.overflowX !== 'visible' || o.overflowY !== 'visible') && !inside(box, a.getBoundingClientRect())) { err(el, 'cut', `"${t.text.slice(0, 40)}" is cut off by ${nameOf(a)}.`); break; }
        }
        if (!t.lines.every((ln) => inside(body(ln, cs), safe, 2))) warn(el, 'safe-area', `"${t.text.slice(0, 40)}" is outside the safe area.`);
      }
      if (size < opts.minText) err(el, 'small', `"${t.text.slice(0, 40)}" is ${Math.round(size)} px; at least ${Math.ceil(opts.minText)} px on this format.`);
      if (cs.textShadow !== 'none') warn(el, 'effect', `${nameOf(el)} has a text shadow (off-brand).`);
    }
    // Text on text.
    for (let i = 0; i < runs.length; i++) for (let j = i + 1; j < runs.length; j++) {
      const a = runs[i], b = runs[j];
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const hit = a.lines.some((la) => b.lines.some((lb) => area(body(la, a.cs), body(lb, b.cs)) > 6));
      if (hit) err(b.el, 'overlap', `"${b.text.slice(0, 30)}" overlaps "${a.text.slice(0, 30)}".`);
    }

    // Line spacing: in big type, a descender (y, g, j, p, q) must not meet a capital or an ascender on the
    // line below. Measured character by character where the two lines share columns.
    for (const t of runs) {
      const size = parseFloat(t.cs.fontSize), lh = parseFloat(t.cs.lineHeight);
      if (size < 40 || !lh || t.lines.length < 2) continue;
      const chars = [];
      const w = document.createTreeWalker(t.el, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        if (n.parentElement !== t.el) continue;
        for (let i = 0; i < n.textContent.length; i++) {
          const ch = n.textContent[i];
          if (!/\S/.test(ch)) continue;
          const rg = document.createRange(); rg.setStart(n, i); rg.setEnd(n, i + 1);
          const rc = rg.getBoundingClientRect();
          if (rc.width) chars.push({ ch, rc });
        }
      }
      const rows = [];
      for (const c of chars) { const row = rows.find((r) => Math.abs(r.top - c.rc.top) < size * 0.3); if (row) row.items.push(c); else rows.push({ top: c.rc.top, items: [c] }); }
      rows.sort((a, b) => a.top - b.top);
      const ratio = lh / size;
      for (let i = 0; i + 1 < rows.length; i++) {
        const down = rows[i].items.filter((c) => /[gjpqyQ]/.test(c.ch));
        const up = rows[i + 1].items.filter((c) => /[A-Z0-9bdfhiklt]/.test(c.ch));
        const meet = down.find((d) => up.some((u) => u.rc.left < d.rc.right && u.rc.right > d.rc.left));
        if (!meet) continue;
        const other = up.find((u) => u.rc.left < meet.rc.right && u.rc.right > meet.rc.left);
        // The templates set display type at 0.92–1.0 and a descender clears the capital below there; only
        // tighter than that do they meet. One band with the loose-leading note below: 0.92 to 1.12.
        const msg = `In "${t.text.slice(0, 30)}" the "${meet.ch}" meets the "${other.ch}" on the next line (leading ${ratio.toFixed(2)}): open the line height to about 0.96–1.0 of the size (never past 1.04).`;
        if (ratio < 0.9) err(t.el, 'leading', msg); else if (ratio < 0.92) warn(t.el, 'leading', msg);
        break;
      }
    }

    // The logo: the real one, once, whole, not tiny.
    const logos = [...r.querySelectorAll('[data-piece="logo"]')];
    // Document pages after the first may go without it (the page system puts it on the cover).
    if (!logos.length && !opts.logoOptional) err(null, 'logo', 'The Archy logo is missing: add <div data-piece="logo" style="width: 234px"></div>.');
    if (logos.length > 1) warn(logos[1], 'logo', `The Archy logo appears ${logos.length} times; once is the rule.`);
    for (const l of logos) {
      const b = l.getBoundingClientRect();
      if (!b.width || !b.height) { err(l, 'logo', 'The Archy logo has no size: give it a width.'); continue; }
      // The logo has its own air: nothing within half its height all around (grounds, scrims, full-bleed
      // photos and a person's cut-out box do not count).
      const pad = b.height * 0.5, clear = { left: b.left - pad, top: b.top - pad, right: b.right + pad, bottom: b.bottom + pad };
      const nearText = runs.find((t) => !l.contains(t.el) && t.lines.some((ln) => area(body(ln, t.cs), clear) > 4));
      const nearThing = nearText ? null : [...r.querySelectorAll('[data-icon], [data-image], img, *')].find((e) => {
        const product = e.getAttribute('data-kind') === 'product' || e.getAttribute('data-kind') === 'mascot';
        if (e === l || l.contains(e) || e.contains(l) || e.closest('svg') || (!product && e.closest('[data-piece]'))) return false;
        const eb = e.getBoundingClientRect();
        if (!eb.width || !eb.height || (!product && (eb.width * eb.height) / (R.width * R.height) > 0.5) || e.getAttribute('data-kind') === 'cutout') return false;
        // A block the logo sits on, its air included (a cover band behind it), is its ground, not a neighbour.
        if (!product && eb.left <= clear.left && eb.top <= clear.top && eb.right >= clear.right && eb.bottom >= clear.bottom) return false;
        const cs = getComputedStyle(e);
        if (e.getAttribute('data-kind') === 'mascot') return mascotShapes(e).some((b) => area(b, clear) > 4);
        // A chat is its bubbles and chips (the space between them is the ground).
        if (e.getAttribute('data-tone') === 'chat') return [...e.querySelectorAll('[data-name="Bubble"], [data-name^="Chip"]')].some((b) => area(b.getBoundingClientRect(), clear) > 4);
        const solid = (rgb(cs.backgroundColor)?.[3] ?? 0) > 0.5 || e.hasAttribute('data-image') || e.tagName === 'IMG' || e.hasAttribute('data-icon');
        return solid && area(eb, clear) > 4;
      });
      const near = nearText ? `"${nearText.text.slice(0, 30)}"` : nearThing ? nameOf(nearThing) : null;
      if (near) err(l, 'logo-space', `The Archy logo is too close to ${near}: it needs its own air, at least half its height (${Math.round(pad)} px) clear all around. Move it away (often to the other end of the piece) or give the layout more room.`);
      if (!inside(b, R)) err(l, 'logo', 'The Archy logo runs off the artboard.');
      else if (!inside(b, safe, 2)) warn(l, 'safe-area', 'The Archy logo is outside the safe area.');
      if (b.width < opts.minLogo) err(l, 'logo', `The Archy logo is ${Math.round(b.width)} px wide; at least ${Math.round(opts.minLogo)} on this format.`);
    }

    // Colours outside the brand, and the effects the brand leaves out.
    const palette = new Set(opts.palette.map((h) => h.toUpperCase()));
    const off = new Map();
    const note = (c, el) => { if (!c || c[3] === 0) return; const h = hex(c); if (!palette.has(h) && !off.has(h)) off.set(h, nameOf(el)); };
    for (const el of [r, ...r.querySelectorAll('*')]) {
      if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none') continue;
      if ([...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) note(rgb(cs.color), el);
      note(rgb(cs.backgroundColor), el);
      if (parseFloat(cs.borderTopWidth) || parseFloat(cs.borderLeftWidth)) note(rgb(cs.borderTopColor), el);
      if (el.hasAttribute('data-icon')) note(rgb(cs.color), el);
      for (const m of cs.backgroundImage.matchAll(/rgba?\([^)]*\)/g)) note(rgb(m[0]), el);
      if (cs.boxShadow !== 'none' && !/inset/.test(cs.boxShadow)) warn(el, 'effect', `${nameOf(el)} has a drop shadow (off-brand).`);
      if (cs.filter !== 'none' || cs.backdropFilter !== 'none') warn(el, 'effect', `${nameOf(el)} has a filter or blur (off-brand).`);
      if (cs.mixBlendMode !== 'normal') warn(el, 'effect', `${nameOf(el)} uses a blend mode (off-brand).`);
      const m = cs.transform.match(/^matrix\(([^)]+)\)/);
      if (m && Math.abs(+m[1].split(',')[1]) > 0.01 && el.getAttribute('data-kind') !== 'mascot') warn(el, 'effect', `${nameOf(el)} is rotated; rotation is for the mascot and badges only.`);
      // An outlined pill with a word in it reads as generic AI output.
      const b = el.getBoundingClientRect();
      if (b.height && parseFloat(cs.borderTopWidth) > 0 && parseFloat(cs.borderTopLeftRadius) >= b.height / 2 - 1 && (rgb(cs.backgroundColor)?.[3] ?? 0) === 0 && el.textContent.trim() && el.textContent.trim().split(/\s+/).length <= 3) warn(el, 'pill', `${nameOf(el)} is an outlined pill with a word in it; use the status pill (filled) or plain text.`);
    }
    for (const [h, layer] of [...off].slice(0, 6)) warnings.push({ layer, code: 'colour', message: `${h} on ${layer} is not a brand colour; use a token.` });

    // A hole in the layout: the largest empty band between the blocks, top to bottom (portrait and square
    // pieces; a wide banner leaves room on purpose). Big type fills a piece better than air.
    // A piece whose photo fills it is image-led: its open space is the photo, not a hole.
    const imageLed = [...r.querySelectorAll('[data-image], img')].some((p) => {
      const k = p.getAttribute('data-kind'), b = p.getBoundingClientRect();
      return k !== 'tone' && k !== 'cutout' && !p.closest('[data-piece]') && b.left <= R.left + 2 && b.top <= R.top + 2 && b.right >= R.right - 2 && b.bottom >= R.bottom - 2;
    });
    if (R.height >= R.width * 0.8 && !imageLed) {
      const blocks = [...runs.map((t) => t.box), ...logos.map((l) => l.getBoundingClientRect()), ...[...r.querySelectorAll('[data-icon], [data-image], img, [data-kind="product"], [data-kind="mascot"], [data-kind="illustration"]')].map((e) => e.getBoundingClientRect())]
        // What shows of each block (a window bleeding off the artboard counts for its visible part).
        .map((b) => ({ left: Math.max(b.left, R.left), top: Math.max(b.top, R.top), right: Math.min(b.right, R.right), bottom: Math.min(b.bottom, R.bottom) }))
        .map((b) => ({ ...b, width: Math.max(0, b.right - b.left), height: Math.max(0, b.bottom - b.top) }))
        .filter((b) => b.width && b.height && b.width * b.height < R.width * R.height * 0.85 && b.bottom > safe.top && b.top < safe.bottom)
        .sort((a, b) => a.top - b.top);
      let end = safe.top, gap = 0, at = null;
      for (const b of blocks) { if (b.top - end > gap) { gap = b.top - end; at = end; } end = Math.max(end, b.bottom); }
      if (safe.bottom - end > gap) { gap = safe.bottom - end; at = end; }
      const room = safe.bottom - safe.top;
      const hole = `About ${Math.round(gap)} px of empty space from y ${Math.round(at - R.top)}: the layout reads as a hole. Without an image the type is the design: make the headline bigger so it holds the centre, or spread the blocks over the format (two anchors, the gaps absorb the rest).`;
      if (gap > Math.max(opts.maxGap, room * opts.holeError)) err(null, 'empty', hole);
      else if (gap > Math.max(opts.maxGap, room * opts.holeWarn)) warn(null, 'empty', hole);
    }

    // Document pages read calm when blocks keep even air: a picture never touches a block above or below it,
    // never covers text, and the content starts close under a heading (not a band of white).
    if (opts.document) {
      const pics = [...r.querySelectorAll('[data-kind="illustration"], [data-kind="product"], [data-image], img')].filter((e) => !e.closest('[data-piece="logo"]') && !(e.closest('[data-kind]') && e.closest('[data-kind]') !== e && e.tagName === 'IMG'));
      const visible = (e) => { const b = e.getBoundingClientRect(); return b.width > 4 && b.height > 4 && b.width * b.height < R.width * R.height * 0.6 ? b : null; };
      const blocks = [...runs.map((t) => ({ el: t.el, b: t.box, name: `"${t.text.slice(0, 30)}"` })),
        ...[...r.querySelectorAll('*')].filter((e) => !e.closest('[data-kind]') && (rgb(getComputedStyle(e).backgroundColor)?.[3] ?? 0) > 0.5).map((e) => ({ el: e, b: visible(e), name: nameOf(e) })).filter((x) => x.b)];
      let said = 0;
      for (const pe of pics) {
        const pb = visible(pe); if (!pb || said > 2) continue;
        // A drawing's box carries some white of its own; measure from what it draws, roughly 4% in.
        const inset = pe.getAttribute('data-kind') === 'illustration' ? pb.height * 0.04 : 0;
        const p = { left: pb.left, right: pb.right, top: pb.top + inset, bottom: pb.bottom - inset };
        for (const x of blocks) {
          if (pe.contains(x.el) || x.el.contains(pe)) continue;
          const across = Math.min(p.right, x.b.right) - Math.max(p.left, x.b.left);
          if (across < 20) continue;
          const below = x.b.top - p.bottom, above = p.top - x.b.bottom;
          const overlap = below < -6 && above < -6;
          const gap = below >= -6 ? below : above >= -6 ? above : -1;
          if (overlap) { warn(pe, 'picture-overlap', `${nameOf(pe)} covers ${x.name}: move one of them so each has its own room.`); said++; break; }
          if (gap >= -6 && gap < 24 * (opts.minText / 16)) { warn(pe, 'picture-air', `${nameOf(pe)} sits ${Math.max(0, Math.round(gap))} px from ${x.name}: give it about ${Math.round(40 * (opts.minText / 16))} px of air above and below.`); said++; break; }
        }
      }
      const h1 = runs.filter((t) => parseFloat(t.cs.fontSize) >= 44 * (opts.minText / 16)).sort((a, b) => a.box.top - b.box.top)[0];
      if (h1) {
        const next = [...runs.filter((t) => t !== h1 && t.box.top > h1.box.bottom && parseFloat(t.cs.fontSize) < parseFloat(h1.cs.fontSize)).map((t) => t.box), ...pics.map(visible).filter(Boolean).filter((b) => b.top > h1.box.bottom)].sort((a, b) => a.top - b.top)[0];
        const gap = next ? next.top - h1.box.bottom : 0;
        if (gap > 110 * (opts.minText / 16) && h1.box.top < R.top + R.height * 0.4) warn(h1.el, 'heading-gap', `About ${Math.round(gap)} px of white under "${h1.text.slice(0, 30)}": start the content closer (about ${Math.round(48 * (opts.minText / 16))} px), or use the page-body piece.`);
      }
    }

    // A document page ends where its content ends: the band above the folio left empty reads unfinished
    // (the last page may end short). Grounds and bands count only for what they carry.
    if (opts.document && !opts.lastPage) {
      const folio = r.querySelector('[data-name="Folio"]');
      const floor = folio ? folio.getBoundingClientRect().top : safe.bottom;
      const things = [...runs.filter((t) => !(folio && folio.contains(t.el))).map((t) => t.box), ...[...r.querySelectorAll('[data-icon], [data-image], img, [data-kind="product"], [data-kind="mascot"], [data-kind="illustration"]')].map((e) => e.getBoundingClientRect()),
        ...[...r.querySelectorAll('*')].filter((e) => !e.closest('[data-piece], [data-kind]') && (rgb(getComputedStyle(e).backgroundColor)?.[3] ?? 0) > 0.5).map((e) => e.getBoundingClientRect()).filter((b) => b.width * b.height < R.width * R.height * 0.85)];
      const end = Math.max(R.top, ...things.filter((b) => b.width && b.height && b.top < floor - 4).map((b) => Math.min(b.bottom, R.bottom)));
      const empty = floor - end;
      if (empty > R.height * 0.15) warn(null, 'page-bottom', `The bottom of this page is empty: about ${Math.round(empty)} px from y ${Math.round(end - R.top)} to the folio. Let the sections take the page (bigger pictures, more air between sections, a callout or table that belongs here) or bring the next section up. Only the last page may end short.`);
    }

    // The headline (the biggest text) runs big: bigger than feels safe, and bigger still when it has room.
    if (wordy.length) {
      const head = wordy.reduce((a, t) => (parseFloat(t.cs.fontSize) > parseFloat(a.cs.fontSize) ? t : a));
      const size = parseFloat(head.cs.fontSize);
      const wide = Math.max(...head.lines.map((ln) => ln.width));
      // A quiet headline is a choice (a paragraph or a quote as the hero): said, never refused.
      if (size < opts.minHeadline) warn(head.el, 'headline-size', `The largest copy ("${head.text.slice(0, 30)}") reads small for a scroll-stopper. Archy type usually runs bigger than feels safe; when the copy itself is the hero (a monologue, a quote), keep it and give it air.`);
      else {
        // Its column: the block it sits in, never wider than the safe area.
        const col = Math.min(safe.right - safe.left, head.el.parentElement && head.el.parentElement !== r ? head.el.parentElement.getBoundingClientRect().width : Infinity);
        if (size < opts.roomHeadline && wide < col * 0.75) warn(head.el, 'headline-room', `The headline has room to grow: it is ${Math.round(size)} px and uses ${Math.round((wide / col) * 100)}% of its column. Make it bigger.`);
      }
    }

    // Hierarchy (feed pieces, not document pages): the Headline leads, few sizes, a CTA that reads with
    // nothing small beside it, copy short enough for a feed, and copy that reads finished.
    if (!opts.document && wordy.length) {
      const sizeOf = (t) => parseFloat(t.cs.fontSize);
      const level = (t) => (t.el.closest('[data-name]')?.getAttribute('data-name') || '').toLowerCase();
      const isCta = (t) => /\bcta\b|button/.test(level(t));
      const copy = wordy.filter((t) => !isCta(t));
      const headline = wordy.find((t) => /^headline\b/.test(level(t)));
      const biggest = copy.reduce((a, t) => (sizeOf(t) > sizeOf(a) ? t : a), copy[0] || wordy[0]);
      // A quote or a tweet may be the hero and run larger, but the Headline (the Archy message) still reads
      // almost as one: at least about two thirds of it.
      if (headline && biggest !== headline && sizeOf(headline) < sizeOf(biggest) * 0.66)
        warn(biggest.el, 'hierarchy', `${nameOf(biggest.el)} ("${biggest.text.slice(0, 30)}") is ${Math.round(sizeOf(biggest))} px and the Headline only ${Math.round(sizeOf(headline))} px: make the Headline lead, or, when the quote is the hero on purpose, bring the Headline up to about two thirds of it so the Archy message still reads as a headline. Not a matter of intent: the message must not read as small print.`);
      const lead = headline && sizeOf(headline) >= sizeOf(biggest) ? headline : biggest;
      const second = copy.filter((t) => t !== lead && sizeOf(t) < sizeOf(lead) && t.text.split(/\s+/).length > 2).reduce((a, t) => (!a || sizeOf(t) > sizeOf(a) ? t : a), null);
      if (second && sizeOf(lead) < sizeOf(second) * 1.35)
        warn(second.el, 'hierarchy-flat', `The headline (${Math.round(sizeOf(lead))} px) is barely bigger than ${nameOf(second.el)} (${Math.round(sizeOf(second))} px): make the headline clearly lead, or the supporting line clearly quieter.`);
      // Display headlines run tight (about 0.92–1.0 of the size, as in the templates).
      { const lh = parseFloat(lead.cs.lineHeight), sz = sizeOf(lead);
        if (sz >= 72 && lh && lead.lines.length > 1 && lh > sz * 1.12) warn(lead.el, 'leading', `The headline's leading is ${(lh / sz).toFixed(2)} of its size: set display headlines at about 1.03–1.1 (${Math.round(sz * 1.06)} px for ${Math.round(sz)} px type), as the templates do.`); }
      // Distinct sizes, sizes within 8% counted as one.
      const sizes = [...new Set(copy.map(sizeOf))].sort((a, b) => b - a).filter((v, i, a) => i === 0 || v < a[i - 1] * 0.92);
      if (sizes.length > 4) warn(null, 'levels', `The copy uses ${sizes.length} type sizes (${sizes.map((v) => Math.round(v)).join(', ')} px): a feed piece reads best with three or four levels (headline, support, body, CTA).`);
      // The CTA: legible, and no small print beside it.
      const ctas = [...r.querySelectorAll('[data-name]')].filter((e) => /\bcta\b|button/i.test(e.getAttribute('data-name')));
      for (const c of ctas) {
        const cb = c.getBoundingClientRect();
        if (!cb.width) continue;
        const own = runs.filter((t) => c.contains(t.el));
        if (own.length && Math.max(...own.map(sizeOf)) < opts.smallText) warn(c, 'cta-small', `The CTA label is ${Math.round(Math.max(...own.map(sizeOf)))} px: give it at least ${Math.ceil(opts.smallText)} px so it reads at phone size.`);
        const reach = Math.max(cb.height * 1.5, 40);
        for (const t of copy) {
          if (c.contains(t.el) || sizeOf(t) >= opts.smallText * 0.95) continue;
          const b = t.box;
          const dx = Math.max(0, cb.left - b.right, b.left - cb.right), dy = Math.max(0, cb.top - b.bottom, b.top - cb.bottom);
          if (dx < reach && dy < reach) { warn(t.el, 'cta-crowd', `Small print ("${t.text.slice(0, 30)}") beside the CTA reads as a fourth level: cut it, or move what matters into the subline.`); break; }
        }
      }
      // Length.
      const words = copy.reduce((n, t) => n + t.text.split(/\s+/).filter(Boolean).length, 0);
      if (opts.maxWords && words > opts.maxWords) warn(null, 'long-copy', `About ${words} words of copy: a feed piece carries about ${opts.maxWords}. Shorten it (same facts, fewer words) so the headline and the visual get the room. Quotes and testimonials are verbatim: never cut them yourself; give them a clear hierarchy and offer the requester a shorter cut to approve.`);
      // Copy that reads finished.
      for (const t of runs) if (/\[[^\]]{2,}\]/.test(t.text)) err(t.el, 'placeholder', `"${t.text.slice(0, 40)}" shows a bracketed placeholder: leave the line out or ask for the fact.`);
      // Read by named block, so the second colour of a two-tone headline is not a sentence of its own.
      const blocks = new Map();
      for (const t of runs) { const b = t.el.closest('[data-name]') || t.el; if (!blocks.has(b)) blocks.set(b, b.textContent.replace(/\s+/g, ' ').trim()); }
      const lower = [...blocks].filter(([, txt]) => txt.split(' ').length >= 3 && (/^[a-z]/.test(txt) || /[.!?]\s+[a-z]/.test(txt) || /(^|\s)i(\s|['’])/.test(txt)));
      if (lower.length) warn(lower[0][0], 'case', `${lower.length === 1 ? `${nameOf(lower[0][0])} starts` : `${lower.length} blocks (${lower.slice(0, 3).map(([b]) => nameOf(b)).join(', ')}) start`} sentences in lowercase ("${lower[0][1].slice(0, 36)}"): capitalise the start of every sentence and I, keeping every word, also when the brief wrote it in lowercase or asked for lowercase on purpose (all-lowercase is not an Archy voice; say you fixed it).`);
      // A quote reads as said by someone: quotation marks on a layer named as a quote, tweet or testimonial.
      const unquoted = [...blocks].filter(([b, txt]) => /quote|tweet|testimonial/i.test(b.getAttribute?.('data-name') || '') && txt.split(' ').length >= 4 && !/["“”«»]/.test(txt) && !b.querySelector('[data-name*="mark" i]'));
      if (unquoted.length) warn(unquoted[0][0], 'quote-marks', `${nameOf(unquoted[0][0])} reads as a quote but has no quotation marks: open and close it with them (or frame it as the post it imitates, with who said it), so it reads as someone speaking.`);
      // The two quotation marks of a quote are one pair: the same glyph family (typographic “ ”), size and colour.
      const marks = runs.filter((t) => /^[\s"“”„‟″〃«»]+$/.test(t.text));
      const straight = runs.find((t) => /["″]/.test(t.text) && /[\p{L}]/u.test(t.text)) || marks.find((t) => /["″]/.test(t.text));
      if (straight) warn(straight.el, 'quote-pair', `${nameOf(straight.el)} uses a straight quotation mark (" or ″): use the typographic pair “ ”.`);
      else if (marks.length === 1) {
        const other = wordy.find((t) => /[“”]/.test(t.text));
        if (other && other.cs.color !== marks[0].cs.color) warn(marks[0].el, 'quote-pair', `The hanging quotation mark and the one inside the text are different colours: set the pair alike, both hanging or both in the text.`);
      } else if (marks.length >= 2) {
        const [a, b] = [marks[0], marks[marks.length - 1]];
        if (a.cs.color !== b.cs.color || Math.abs(sizeOf(a) - sizeOf(b)) > sizeOf(a) * 0.1) warn(b.el, 'quote-pair', `The opening and closing quotation marks differ (${Math.round(sizeOf(a))} px and ${Math.round(sizeOf(b))} px${a.cs.color !== b.cs.color ? ', different colours' : ''}): set them as one pair, same size and colour.`);
      }
      // The product against its ground: light product UI (white and pale surfaces) is lost on a light
      // ground and dark text on transparency on a dark one. The ground is what lies under the piece.
      const TEX = { ice: 0.86, 'pure-white': 0.97, white: 0.97, mist: 0.9, navy: 0.03, 'deep-blue': 0.05, primary: 0.08, 'royal-blue': 0.12 };
      const lumOf = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
      for (const p of r.querySelectorAll('[data-kind="product"][data-tone]')) {
        const tone = p.getAttribute('data-tone');
        if (tone === 'dark') continue;
        const b = p.getBoundingClientRect();
        const cx = Math.min(Math.max(b.left + b.width / 2, R.left + 1), R.right - 1), cy = Math.min(Math.max(b.top + b.height / 2, R.top + 1), R.bottom - 1);
        const stack = document.elementsFromPoint(cx, cy).filter((e) => e !== p && !p.contains(e));
        let lum = null;
        for (const e of stack) {
          if (e.closest('[data-kind="product"]')) continue;
          if (e.hasAttribute('data-image') || e.tagName === 'IMG') break; // a photo: not judged here
          const t = e.getAttribute('data-texture');
          if (t && TEX[t] != null) { lum = TEX[t]; break; }
          const c = rgb(getComputedStyle(e).backgroundColor);
          if (c && c[3] > 0.5) { lum = lumOf(c); break; }
          if (e === r) { lum = 1; break; }
        }
        if (lum == null) continue;
        if (tone === 'light' && lum > 0.6) warn(p, 'product-contrast', `${nameOf(p)} is light product UI on a light ground: it gets lost. Set it on a ground that contrasts (Navy, Royal Blue, a deep pixel texture or a photo), or give the piece a darker panel behind it.`);
        if (tone === 'text' && lum < 0.3) warn(p, 'product-contrast', `${nameOf(p)} is dark text on transparency over a dark ground: set it on white or a light panel.`);
      }
      // Content centred in its container: a chip, a pill or a row with its own fill or border.
      const boxes = [...r.querySelectorAll('*')].filter((e) => {
        if (e === r || e.closest('svg') || e.closest('[data-kind]')) return false;
        const s = getComputedStyle(e), b = e.getBoundingClientRect();
        const filled = (rgb(s.backgroundColor) || [0, 0, 0, 0])[3] > 0.05 || parseFloat(s.borderTopWidth) > 0;
        return filled && b.height > 0 && b.height < 260 * (opts.smallText / 24) && runs.some((t) => e.contains(t.el));
      });
      for (const e of boxes.slice(0, 40)) {
        const b = e.getBoundingClientRect();
        let top = Infinity, bottom = -Infinity;
        for (const t of runs) if (e.contains(t.el)) for (const ln of t.lines) { const k = body(ln, t.cs); top = Math.min(top, k.top); bottom = Math.max(bottom, k.bottom); }
        for (const g of e.querySelectorAll('svg')) { const k = g.getBoundingClientRect(); if (k.height) { top = Math.min(top, k.top); bottom = Math.max(bottom, k.bottom); } }
        if (!(bottom > top) || bottom - top > b.height * 0.7) continue;
        const above = top - b.top, below = b.bottom - bottom;
        if (Math.abs(above - below) > Math.max(4, b.height * 0.15)) { warn(e, 'off-centre', `The content of ${nameOf(e)} is not centred in it (${Math.round(above)} px above, ${Math.round(below)} px below): centre it vertically.`); }
      }
    }

    // A person (a cut-out) is the subject: big, and bleeding off the bottom edge, never floating; the copy
    // never sits on them, keeps a little air above their head, and the logo keeps its own air from them.
    for (const p of r.querySelectorAll('[data-kind="cutout"]')) {
      const b = p.getBoundingClientRect();
      if (!b.width) continue;
      const cells = personCells(p, opts.maskW, opts.maskH);
      for (const t of runs) {
        if (p.contains(t.el)) continue;
        const size = parseFloat(t.cs.fontSize);
        const bodies = t.lines.map((ln) => body(ln, t.cs));
        if (bodies.some((ln) => cells.some((c) => area(ln, c) > 8))) { err(t.el, 'subject-text', `"${t.text.slice(0, 30)}" sits on ${nameOf(p)}: the copy never goes over the person. Move the person (or the copy) so they stay clear.`); continue; }
        // The nearest part of the person below the copy, where they share the same columns.
        let gap = Infinity;
        for (const ln of bodies) for (const c of cells) if (c.right > ln.left && c.left < ln.right && c.top >= ln.bottom) gap = Math.min(gap, c.top - ln.bottom);
        if (gap < size * 0.3) warn(t.el, 'subject-close', `${nameOf(p)} is tight under "${t.text.slice(0, 30)}" (${Math.round(gap)} px): give the copy some air above the person's head (about a third of the headline size or more), by moving or scaling the person.`);
      }
      for (const l of logos) {
        const lb = l.getBoundingClientRect(), pad = lb.height * 0.5;
        const clear = { left: lb.left - pad, top: lb.top - pad, right: lb.right + pad, bottom: lb.bottom + pad };
        if (cells.some((c) => area(c, clear) > 8)) err(l, 'logo-space', `The Archy logo is too close to ${nameOf(p)}: it needs its own air, at least half its height clear all around. A good place is the corner the person leaves free (for a person on the right, bottom left).`);
      }
      if (b.bottom < R.bottom - 2) err(p, 'person-float', `${nameOf(p)} floats: let the person bleed off the bottom edge (the frame runs to the bottom of the artboard).`);
      else if (b.height < R.height * 0.6 || b.width < R.width * 0.45) warn(p, 'person-small', `${nameOf(p)} is small for the piece: let the person take more of the frame (from the chest or waist down to the bottom edge).`);
    }

    // Sky (#0095FF) is never a ground: no large layer filled with it, and no Sky pixel gradient.
    for (const e of [r, ...r.querySelectorAll('*')]) {
      if (e.closest('svg')) continue;
      const b = e.getBoundingClientRect();
      if (!b.width || (b.width * b.height) / (R.width * R.height) < 0.25) continue;
      const cs = getComputedStyle(e);
      const bg = rgb(cs.backgroundColor);
      const isSky = (c) => c && Math.abs(c[0] - 0) < 12 && Math.abs(c[1] - 149) < 16 && Math.abs(c[2] - 255) < 12 && c[3] > 0.5;
      const stops = [...cs.backgroundImage.matchAll(/rgba?\([^)]*\)/g)].map((m) => rgb(m[0])).filter((c) => c && c[3] > 0.5);
      const skyGradient = stops.length && stops.filter(isSky).length * 2 >= stops.length;
      if (isSky(bg) || skyGradient || e.getAttribute('data-texture') === 'sky') { err(e, 'sky-ground', `${nameOf(e)} uses Sky as a ground: Sky is never a ground. Use royal, primary, navy, ice or a light ground; Sky stays an accent (an icon, a label on dark).`); break; }
    }

    // The mascot is drawn for one ground (his edge and antenna follow it): the ground he sits on.
    const GROUNDS = { royal: [1, 61, 245], primary: [0, 0, 201], navy: [0, 0, 78], white: [255, 255, 255], ice: [243, 249, 255], 'tint-300': [102, 191, 255] };
    for (const mm of r.querySelectorAll('[data-kind="mascot"][data-ground]')) {
      const said = mm.getAttribute('data-ground');
      const mb = mm.getBoundingClientRect();
      const box = { left: Math.max(mb.left, R.left), top: Math.max(mb.top, R.top), right: Math.min(mb.right, R.right), bottom: Math.min(mb.bottom, R.bottom) };
      if (box.right <= box.left || box.bottom <= box.top) continue;
      // Just outside his visible part, on the inward side, is what he sits on.
      const cx = (box.left + box.right) / 2, cy = (box.top + box.bottom) / 2;
      const probes = [[box.left - 6, cy], [cx, box.top - 6], [cx, box.bottom + 6], [box.right + 6, cy]].filter(([x, y]) => x > R.left && x < R.right && y > R.top && y < R.bottom);
      let under = null;
      for (const [x, y] of probes) {
        for (const e of document.elementsFromPoint(x, y)) {
          if (!r.contains(e) || mm.contains(e)) continue;
          const c = rgb(getComputedStyle(e).backgroundColor);
          if (c && c[3] > 0.5) { under = c; break; }
        }
        if (under) break;
      }
      if (!under) under = [255, 255, 255, 1];
      const near = Object.entries(GROUNDS).sort((a, b) => a[1].reduce((s, v, i) => s + (v - under[i]) ** 2, 0) - b[1].reduce((s, v, i) => s + (v - under[i]) ** 2, 0))[0][0];
      const light = (g) => g === 'white' || g === 'ice';
      if (near !== said && !(light(near) && light(said))) warn(mm, 'mascot-ground', `The mascot is drawn for a ${said} ground but sits on ${near}: set data-ground="${near}", or move him onto the ${said} block.`);
    }

    // The product (a screen or a card of it) is shown, never written over: no copy on it.
    for (const p of r.querySelectorAll('[data-kind="product"]')) {
      const pb = p.getBoundingClientRect();
      // Its UI (about 14 px in the screen) has to read on the piece: drawn at least ~1.3× on a 1080 post.
      const k = +p.getAttribute('data-scale'), want = 1.3 * (opts.minText / 18);
      // On a page read at arm's length its type (about 14 px in the screen) needs about 9 pt: 1.4× on a letter page.
      if (opts.document && k && k < 1.4 * (opts.minText / 16)) { warn(p, 'product-small', `${nameOf(p)} is drawn at ${Math.round(k * 100)}% of the screen: its type reads under 9 pt on the page. Give it more width (the full text column, or bleeding off the page edge as a window), or show a smaller piece of it (a crop or a single element) at about ${Math.round(140 * (opts.minText / 16))}% or more.`); }
      else if (!opts.document && k && k < want) warn(p, 'product-small', `${nameOf(p)} is drawn at ${Math.round(k * 100)}% of the screen: its UI reads too small. Show less of it, bigger: a wider window bleeding further off the edges, or a crop as a card (about ${Math.round(want * 100)}% or more).`);
      const box = { left: Math.max(pb.left, R.left), top: Math.max(pb.top, R.top), right: Math.min(pb.right, R.right), bottom: Math.min(pb.bottom, R.bottom) };
      for (const t of runs) if (!p.contains(t.el) && t.lines.some((ln) => area(body(ln, t.cs), box) > 8)) err(t.el, 'product-text', `"${t.text.slice(0, 30)}" sits on ${nameOf(p)}: copy never goes over the product. Keep the headline above it (or beside it) and let the product show.`);
    }

    // The mascot: no copy on him (his visible shape, inset a little from his box).
    for (const m of r.querySelectorAll('[data-kind="mascot"]')) {
      const shapes = mascotShapes(m);
      for (const t of runs) if (!m.contains(t.el) && t.lines.some((ln) => shapes.some((b) => area(body(ln, t.cs), b) > 8))) err(t.el, 'mascot-text', `"${t.text.slice(0, 30)}" sits on the mascot: copy never goes over him. Give him his own part of the piece (the empty column beside the headline is where he goes).`);
    }

    // Photos: a generated image is the subject and fills the artboard; a large photo does not stop across
    // the piece without blending into it; a Pixel Tone photo is a texture behind type, not a band.
    const photos = [...r.querySelectorAll('[data-image], img')].filter((p) => !p.closest('[data-piece]'));
    const fills = (b) => b.left <= R.left + 2 && b.top <= R.top + 2 && b.right >= R.right - 2 && b.bottom >= R.bottom - 2;
    const gradientOver = (photo, x, y) => {
      const stack = document.elementsFromPoint(x, y);
      const i = stack.indexOf(photo);
      return stack.slice(0, i < 0 ? stack.length : i).some((e) => /gradient\(/.test(getComputedStyle(e).backgroundImage) && !e.hasAttribute('data-image'));
    };
    for (const p of photos) {
      const b = p.getBoundingClientRect();
      if (!b.width || !b.height) continue;
      const kind = p.getAttribute('data-kind');
      const big = (b.width * b.height) / (R.width * R.height) >= opts.bigPhoto;
      if (kind === 'generated' && !fills(b)) { err(p, 'image-subject', `${nameOf(p)} is a generated image that does not fill the artboard: in a piece with an image, the image is the subject. Run it full-bleed (left 0, top 0, the artboard's width and height) and set the copy on its calm part with a scrim.`); continue; }
      if (kind === 'tone' && !fills(b) && big) warn(p, 'tone', `${nameOf(p)} is a Pixel Tone photo used as a band: Pixel Tone is a quiet texture behind type (the whole artboard or a block's ground), not a picture to look at.`);
      if (!big || fills(b) || kind === 'cutout') continue;
      // Each side that stops inside the artboard needs a gradient over it (a fade into the ground).
      const sides = [['top', b.top > R.top + 2, (k) => [b.left + (b.width * k) / 4, b.top + 3]], ['bottom', b.bottom < R.bottom - 2, (k) => [b.left + (b.width * k) / 4, b.bottom - 3]],
        ['left', b.left > R.left + 2, (k) => [b.left + 3, b.top + (b.height * k) / 4]], ['right', b.right < R.right - 2, (k) => [b.right - 3, b.top + (b.height * k) / 4]]];
      const cut = sides.filter(([, inside, at]) => inside && ![1, 2, 3].every((k) => gradientOver(p, ...at(k)))).map(([side]) => side);
      if (cut.length) err(p, 'photo-edge', `${nameOf(p)} stops across the piece (${cut.join(', ')} edge) with a hard line: run it to the edge, or blend that edge into the ground with a scrim (a gradient from the ground colour to transparent).`);
    }

    // Text over a photo sits on a scrim (a gradient from the colour opposite the text to transparent) or
    // on a solid block (a pill, a button); a Pixel Tone texture is quiet enough on its own.
    for (const t of runs) {
      const { el, box } = t;
      const pts = [[0.5, 0.5], [0.15, 0.3], [0.85, 0.3], [0.15, 0.7], [0.85, 0.7]].map(([fx, fy]) => [box.left + box.width * fx, box.top + box.height * fy]);
      const bare = pts.some(([x, y]) => {
        if (x < R.left || y < R.top || x > R.right || y > R.bottom) return false;
        const stack = document.elementsFromPoint(x, y);
        let i = stack.findIndex((e) => e === el || el.contains(e));
        if (i < 0) i = 0;
        for (const e of stack.slice(i + 1)) {
          if (e === r) return false;
          if (e.hasAttribute('data-image') || e.tagName === 'IMG') return e.getAttribute('data-kind') !== 'tone' && !e.closest('[data-piece]');
          const cs = getComputedStyle(e);
          if (/gradient\(/.test(cs.backgroundImage)) return false;
          const bg = rgb(cs.backgroundColor);
          if (bg && bg[3] > 0.85 && !e.contains(el)) return false;
          if (bg && bg[3] > 0.85 && e.contains(el) && e !== r) return false;
        }
        return false;
      });
      if (bare) err(el, 'scrim', `"${t.text.slice(0, 40)}" sits on a photo without a scrim. Put a gradient behind the copy, from the colour opposite the text to transparent, toward where the copy is (white behind dark text, var(--color-blue-tint-800) behind white text), covering the copy (a calm, even part of the image that reads well needs none: the copy only touches it).`);
    }

    // Each line's body (what its letters cover), for where the copy actually touches the image.
    const texts = runs.map((t) => ({ layer: nameOf(t.el), text: t.text.slice(0, 60), box: rel(t.box, R), color: rgb(t.cs.color), size: parseFloat(t.cs.fontSize),
      lines: t.lines.map((ln) => { const b = body(ln, t.cs); return { x: Math.round(b.left - R.left), y: Math.round(b.top - R.top), w: Math.round(b.right - b.left), h: Math.round(b.bottom - b.top) }; }) }));
    // The logo reads like large text against what is behind it.
    for (const l of logos) { const b = l.getBoundingClientRect(); if (b.width) texts.push({ layer: nameOf(l), text: 'the Archy logo', box: rel(b, R), color: rgb(getComputedStyle(l).color), size: 999 }); }
    return { errors, warnings, texts };
  };
})();
