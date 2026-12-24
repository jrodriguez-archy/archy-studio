// A generated illustration on flat green → a transparent PNG in the library's look (the port of
// Diseño › Paper › _scripts › illustration › rasterize.py, which made the library; keep the two in step).
// - the green is keyed out with a soft edge; the green fringe on the outline turns to ink
// - colours snap to the brand: ink #000000, paper #FFFFFF, the accent (Royal) on its own hue
// - lines drawn over Royal turn white; shading dots and the outline around a Royal area stay black
// - marks floating on the background (an outer shadow's dots, specks) go
// - cropped to the drawing with a small margin

type Opts = { accent?: string; onRoyal?: string | null; speck?: number; reach?: number; dotMax?: number; onePiece?: boolean; smudge?: number };
const hex = (h: string) => [0, 2, 4].map((i) => parseInt(h.replace('#', '').slice(i, i + 2), 16));
const clip = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Connected components of a mask: label per pixel (0 = none) and the area of each label. */
function label(mask: Uint8Array, w: number, h: number, eight: boolean): { lab: Int32Array; area: number[] } {
  const lab = new Int32Array(w * h);
  const area = [0];
  const stack = new Int32Array(w * h);
  let n = 0;
  for (let p = 0; p < w * h; p++) {
    if (!mask[p] || lab[p]) continue;
    n++; let top = 0, count = 0;
    stack[top++] = p; lab[p] = n;
    while (top) {
      const q = stack[--top]; count++;
      const x = q % w, y = (q - x) / w;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if ((!dx && !dy) || (!eight && dx && dy)) continue;
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const r = ny * w + nx;
        if (mask[r] && !lab[r]) { lab[r] = n; stack[top++] = r; }
      }
    }
    area.push(count);
  }
  return { lab, area };
}

/** Grow a mask by k steps of the 4-neighbourhood (scipy binary_dilation, cross, iterations=k). */
function grow(mask: Uint8Array, w: number, h: number, k: number): Uint8Array {
  let cur = mask;
  for (let i = 0; i < k; i++) {
    const next = cur.slice();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (cur[p]) continue;
      if ((x > 0 && cur[p - 1]) || (x < w - 1 && cur[p + 1]) || (y > 0 && cur[p - w]) || (y < h - 1 && cur[p + w])) next[p] = 1;
    }
    cur = next;
  }
  return cur;
}

// Exact squared Euclidean distance to the nearest set pixel (Felzenszwalb & Huttenlocher), for a disk.
function edt(mask: Uint8Array, w: number, h: number): Float32Array {
  const INF = 1e12;
  const d = new Float32Array(w * h);
  for (let p = 0; p < w * h; p++) d[p] = mask[p] ? 0 : INF;
  const n = Math.max(w, h);
  const f = new Float64Array(n), out = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  const pass = (len: number) => {
    let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
    for (let q = 1; q < len; q++) {
      let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) { k--; s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
      k++; v[k] = q; z[k] = s; z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; out[q] = (q - v[k]) * (q - v[k]) + f[v[k]]; }
  };
  for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = d[y * w + x]; pass(h); for (let y = 0; y < h; y++) d[y * w + x] = out[y]; }
  for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = d[y * w + x]; pass(w); for (let x = 0; x < w; x++) d[y * w + x] = out[x]; }
  return d;
}
const dilateDisk = (m: Uint8Array, w: number, h: number, r: number) => { const d = edt(m, w, h); const o = new Uint8Array(w * h); for (let p = 0; p < w * h; p++) o[p] = d[p] <= r * r ? 1 : 0; return o; };
const invert = (m: Uint8Array) => m.map((v) => (v ? 0 : 1));
const closeDisk = (m: Uint8Array, w: number, h: number, r: number) => invert(dilateDisk(invert(dilateDisk(m, w, h, r)), w, h, r));

// Gaussian blur, sigma 1 (scipy's truncate 4: radius 4), reflecting at the edges.
function blur(src: Float32Array, w: number, h: number): Float32Array {
  const k = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map((i) => Math.exp(-(i * i) / 2));
  const s = k.reduce((a, b) => a + b, 0); const ker = k.map((x) => x / s);
  const refl = (i: number, n: number) => (i < 0 ? -i - 1 : i >= n ? 2 * n - i - 1 : i);
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let a = 0; for (let j = 0; j < 9; j++) a += ker[j] * src[y * w + refl(x + j - 4, w)]; tmp[y * w + x] = a; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let a = 0; for (let j = 0; j < 9; j++) a += ker[j] * tmp[refl(y + j - 4, h) * w + x]; out[y * w + x] = a; }
  return out;
}

/** RGB pixels (3 per pixel) of a drawing on flat green → RGBA pixels cropped to the drawing. */
export function rasterizeGreen(rgb: Uint8Array | Buffer, w: number, h: number, opts: Opts = {}): { data: Buffer; width: number; height: number } {
  const ACC = hex(opts.accent ?? '#013DF5');
  const ONR = opts.onRoyal === null ? null : hex(opts.onRoyal ?? '#FFFFFF');
  const SPECK = opts.speck ?? 40, REACH = opts.reach ?? 7, DOTMAX = opts.dotMax ?? 160;
  const N = w * h;
  const L = new Float32Array(N), alpha = new Float32Array(N), blue = new Float32Array(N);
  const out = new Float32Array(N * 3);
  for (let p = 0; p < N; p++) {
    const R = rgb[p * 3], G = rgb[p * 3 + 1], B = rgb[p * 3 + 2];
    const l = 0.299 * R + 0.587 * G + 0.114 * B; L[p] = l;
    // 1. key: how green a pixel is, beyond its other channels
    const a = clip(1 - (G - Math.max(R, B) - 25) / 85); alpha[p] = a;
    // 2. accent weight: strongly blue and not dark
    const b = clip((B - Math.max(R, G) - 60) / 60) * clip((B - 120) / 60); blue[p] = b;
    // 3. tone: 0 ink, 1 paper; partly keyed pixels are outline edges, so ink
    const tone = a < 0.98 ? 0 : clip((l - 45) / 160);
    const toneAcc = clip((B - 40) / 160);
    for (let c = 0; c < 3; c++) out[p * 3 + c] = (1 - b) * tone * 255 + b * toneAcc * ACC[c];
  }

  // 3b. lines over Royal turn white (a dark line with Royal on both sides); dots and outlines stay black
  if (ONR) {
    const acc = new Uint8Array(N); for (let p = 0; p < N; p++) acc[p] = blue[p] > 0.4 ? 1 : 0;
    const closed = closeDisk(acc, w, h, REACH);
    const inside = blur(Float32Array.from(closed), w, h);
    const dark = new Float32Array(N); const dk = new Uint8Array(N);
    for (let p = 0; p < N; p++) { dark[p] = clip((120 - L[p]) / 80) * (1 - blue[p]); dk[p] = dark[p] > 0.5 ? 1 : 0; }
    // shading dots: small separate dark marks with other dots near them (a lone one is a knot)
    const { lab: dlab, area: darea } = label(dk, w, h, false);
    const small = darea.map((a, i) => i > 0 && a < DOTMAX);
    const sx = new Float64Array(darea.length), sy = new Float64Array(darea.length);
    for (let p = 0; p < N; p++) { const l = dlab[p]; if (l && small[l]) { sx[l] += p % w; sy[l] += Math.floor(p / w); } }
    const cell = 30, grid = new Map<string, number[]>();
    const cx: number[] = [], cy: number[] = [];
    for (let i = 1; i < darea.length; i++) if (small[i]) { cx[i] = sx[i] / darea[i]; cy[i] = sy[i] / darea[i]; const key = `${Math.floor(cx[i] / cell)},${Math.floor(cy[i] / cell)}`; (grid.get(key) ?? grid.set(key, []).get(key)!).push(i); }
    for (let i = 1; i < darea.length; i++) {
      if (!small[i]) continue;
      const gx = Math.floor(cx[i] / cell), gy = Math.floor(cy[i] / cell);
      let near = false;
      for (let a = -1; a <= 1 && !near; a++) for (let b = -1; b <= 1 && !near; b++) for (const j of grid.get(`${gx + a},${gy + b}`) ?? []) if (j !== i && (cx[j] - cx[i]) ** 2 + (cy[j] - cy[i]) ** 2 <= 900) { near = true; break; }
      if (!near) small[i] = false;
    }
    const dotSeed = new Uint8Array(N); for (let p = 0; p < N; p++) dotSeed[p] = dlab[p] && small[dlab[p]] ? 1 : 0;
    const isDot = grow(dotSeed, w, h, 1);
    // a dot touching the outline belongs to a big shape: only stretches of line long inside the Royal go white
    const conv = new Uint8Array(N); for (let p = 0; p < N; p++) conv[p] = dk[p] && inside[p] > 0.5 && !isDot[p] ? 1 : 0;
    const { lab: clab, area: carea } = label(conv, w, h, true);
    const okSeed = new Uint8Array(N); for (let p = 0; p < N; p++) okSeed[p] = clab[p] && carea[clab[p]] >= DOTMAX * 0.6 ? 1 : 0;
    const convOk = grow(okSeed, w, h, 2);
    for (let p = 0; p < N; p++) {
      const k = inside[p] * dark[p] * (isDot[p] ? 0 : 1) * convOk[p];
      if (k) for (let c = 0; c < 3; c++) out[p * 3 + c] = out[p * 3 + c] * (1 - k) + ONR[c] * k;
    }
    // small dark knots left where lines meet: when their ring is Royal (or already white line), white too
    const still = new Uint8Array(N); for (let p = 0; p < N; p++) still[p] = dk[p] && inside[p] < 0.5 ? 1 : 0;
    const { lab: klab, area: karea } = label(still, w, h, false);
    const box = karea.map(() => [Infinity, Infinity, -1, -1]);
    const dotCount = new Int32Array(karea.length);
    for (let p = 0; p < N; p++) { const l = klab[p]; if (!l || karea[l] >= 900) continue; const x = p % w, y = (p - x) / w; const bb = box[l]; if (x < bb[0]) bb[0] = x; if (y < bb[1]) bb[1] = y; if (x > bb[2]) bb[2] = x; if (y > bb[3]) bb[3] = y; if (isDot[p]) dotCount[l]++; }
    for (let l = 1; l < karea.length; l++) {
      if (karea[l] >= 900 || dotCount[l] / karea[l] >= 0.5) continue;
      const [x0, y0, x1, y1] = box[l];
      let tot = 0, ok = 0;
      for (let y = Math.max(0, y0 - 3); y <= Math.min(h - 1, y1 + 3); y++) for (let x = Math.max(0, x0 - 3); x <= Math.min(w - 1, x1 + 3); x++) {
        const p = y * w + x; if (still[p]) continue;
        // within three 4-steps of this knot
        let hit = false;
        for (let dy = -3; dy <= 3 && !hit; dy++) for (let dx = -3 + Math.abs(dy); dx <= 3 - Math.abs(dy); dx++) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < w && ny < h && klab[ny * w + nx] === l) { hit = true; break; } }
        if (!hit) continue;
        tot++; if (closed[p] || blue[p] > 0.4) ok++;
      }
      if (!tot || ok / tot <= 0.85) continue;
      for (let y = Math.max(0, y0 - 1); y <= Math.min(h - 1, y1 + 1); y++) for (let x = Math.max(0, x0 - 1); x <= Math.min(w - 1, x1 + 1); x++) {
        const p = y * w + x;
        const inK = klab[p] === l || (x > 0 && klab[p - 1] === l) || (x < w - 1 && klab[p + 1] === l) || (y > 0 && klab[p - w] === l) || (y < h - 1 && klab[p + w] === l);
        if (!inK) continue;
        const k = dark[p]; for (let c = 0; c < 3; c++) out[p * 3 + c] = out[p * 3 + c] * (1 - k) + ONR[c] * k;
      }
    }
  }

  // 4. floating marks on the background (an outer shadow's dots, specks) go
  const solid = new Uint8Array(N); for (let p = 0; p < N; p++) solid[p] = alpha[p] > 0.5 ? 1 : 0;
  const { lab, area } = label(solid, w, h, true);
  for (let p = 0; p < N; p++) if (lab[p] && area[lab[p]] < SPECK) alpha[p] = 0;
  // Smudges (ink): a loose part that is mostly half keyed is a mark the model left on the green, not drawing.
  // Ink's own loose parts (confetti, balls, bubbles) stay under 0.08 across the library; smudges start at 0.14.
  // Not for fine: its thin faint lines are half keyed too.
  if (opts.smudge && area.length > 2) {
    let main = 1; for (let i = 2; i < area.length; i++) if (area[i] > area[main]) main = i;
    const half = new Float64Array(area.length);
    for (let p = 0; p < N; p++) if (lab[p] && alpha[p] < 0.95) half[lab[p]]++;
    const drop = new Uint8Array(N);
    for (let p = 0; p < N; p++) { const l = lab[p]; if (l && l !== main && half[l] / area[l] > opts.smudge) drop[p] = 1; }
    const wide = grow(drop, w, h, 2);
    for (let p = 0; p < N; p++) if (wide[p] && lab[p] !== main) alpha[p] = 0;
  }
  // A sticker is one die-cut piece: anything not joined to it is a smudge the model left on the green
  // (all 40 library stickers are one piece).
  if (opts.onePiece && area.length > 2) {
    let main = 1; for (let i = 2; i < area.length; i++) if (area[i] > area[main]) main = i;
    const keep = new Uint8Array(N); for (let p = 0; p < N; p++) keep[p] = lab[p] === main ? 1 : 0;
    const near = grow(keep, w, h, 2); // its own soft edge stays
    for (let p = 0; p < N; p++) if (!near[p]) alpha[p] = 0;
  }

  // 5. crop to what is really drawn (solid pixels) with a margin; a faint haze beyond it goes, or it would
  // stretch the crop and leave the drawing small in its box
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (alpha[y * w + x] > 0.5) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) throw new Error('Nothing was drawn on the green.');
  const pad = 16;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x < x0 - pad || x > x1 + pad || y < y0 - pad || y > y1 + pad) alpha[y * w + x] = 0;
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w, x1 + pad); y1 = Math.min(h, y1 + pad);
  const cw = x1 - x0, ch = y1 - y0;
  const data = Buffer.alloc(cw * ch * 4);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const p = (y + y0) * w + (x + x0), q = (y * cw + x) * 4;
    for (let c = 0; c < 3; c++) data[q + c] = Math.max(0, Math.min(255, Math.round(out[p * 3 + c])));
    data[q + 3] = Math.max(0, Math.min(255, Math.round(alpha[p] * 255)));
  }
  return { data, width: cw, height: ch };
}

/** A PNG (or any image) on flat green → a transparent PNG in the library's look. */
export async function rasterizePng(body: Buffer, opts: Opts = {}): Promise<{ png: Buffer; width: number; height: number }> {
  const sharp = (await import('sharp')).default;
  const { data, info } = await sharp(body).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const r = rasterizeGreen(data, info.width, info.height, opts);
  const png = await sharp(r.data, { raw: { width: r.width, height: r.height, channels: 4 } }).png({ compressionLevel: 9 }).toBuffer();
  return { png, width: r.width, height: r.height };
}
