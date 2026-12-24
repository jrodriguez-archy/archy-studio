import 'server-only';
import crypto from 'node:crypto';
import { generateText } from 'ai';
import { findAsset } from './asset-ids';
import { MAX_PIXELS } from './assets';
import { publicFetch } from './public-fetch';
import { supabaseAdmin } from './supabase/admin';

// Where the subject of a photo is, so every format crops it on what matters (scripts/fit.js framePhoto):
// a person whole or at least their face, not cut at the frame's edge when a square photo goes tall.
// Found once per photo by a small vision model and kept beside the uploads (subjects/<hash>.json).
// Boxes are [left, top, right, bottom] as fractions of the photo; face only when there are people.
export type Subject = { box: number[]; face?: number[] | null };

const MODEL = 'google/gemini-3.5-flash-lite';
const DIR = 'subjects';
const memo = new Map<string, Subject | null>();

const PROMPT = `Find the main subject of this photo, the part a crop must never cut: the people (whole bodies as seen) together with the object they act on or look at when it is part of the story (the machine they struggle with, the screen they point at), or, with no people, the thing the photo is about.
Answer only JSON: {"box":[ymin,xmin,ymax,xmax],"face":[ymin,xmin,ymax,xmax] or null}, on a 0 to 1000 scale. "face" is the face of the main person (null with no people). With no clear subject: {"box":null,"face":null}.`;

async function bytesOf(value: string): Promise<Buffer | null> {
  let v = value;
  if (v.startsWith('asset:')) {
    const team = await findAsset(v.slice(6).trim());
    if (!team) return null;
    v = `upload:${team.path}`;
  }
  if (v.startsWith('upload:')) {
    const { data } = await supabaseAdmin().storage.from('uploads').download(v.slice(7));
    return data ? Buffer.from(await data.arrayBuffer()) : null;
  }
  if (/^https:\/\//.test(v)) {
    const res = await publicFetch(v);
    return res.ok ? Buffer.from(await res.arrayBuffer()) : null;
  }
  return null;
}

const box = (a: unknown) => {
  if (!Array.isArray(a) || a.length !== 4 || !a.every((n) => typeof n === 'number')) return null;
  const [ymin, xmin, ymax, xmax] = a.map((n) => Math.max(0, Math.min(1000, n)) / 1000);
  return xmax - xmin > 0.02 && ymax - ymin > 0.02 ? [xmin, ymin, xmax, ymax].map((n) => +n.toFixed(3)) : null;
};

async function detect(body: Buffer): Promise<Subject | null> {
  const sharp = (await import('sharp')).default;
  const small = await sharp(body, { limitInputPixels: MAX_PIXELS }).rotate().resize({ width: 768, height: 768, fit: 'inside' }).jpeg({ quality: 80 }).toBuffer();
  const { text } = await generateText({
    model: MODEL,
    messages: [{ role: 'user', content: [{ type: 'text', text: PROMPT }, { type: 'image', image: small, mediaType: 'image/jpeg' }] }],
    abortSignal: AbortSignal.timeout(15_000),
  });
  const json = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
  const b = box(json.box);
  return b ? { box: b, face: box(json.face) } : null;
}

/** The subject of a photo slot's value (upload:, asset: or https), or null when it cannot be told. */
// The formats of one render ask for the same photo at once: one look, shared.
const pending = new Map<string, Promise<Subject | null>>();
export function subjectOf(value: string): Promise<Subject | null> {
  const p = pending.get(value) ?? lookUp(value).finally(() => pending.delete(value));
  pending.set(value, p);
  return p;
}

async function lookUp(value: string): Promise<Subject | null> {
  if (!/^(upload:|asset:|https:\/\/)/.test(value) || !process.env.AI_GATEWAY_API_KEY && !process.env.VERCEL_OIDC_TOKEN) return null;
  const key = crypto.createHash('sha1').update(`v2|${value}`).digest('hex').slice(0, 20);
  if (memo.has(key)) return memo.get(key)!;
  const db = supabaseAdmin().storage.from('uploads');
  try {
    const { data } = await db.download(`${DIR}/${key}.json`);
    if (data) {
      const got = JSON.parse(await data.text()) as Subject | null;
      memo.set(key, got);
      return got;
    }
  } catch { /* not found yet */ }
  try {
    const body = await bytesOf(value);
    if (!body) return null;
    const got = await detect(body);
    await db.upload(`${DIR}/${key}.json`, Buffer.from(JSON.stringify(got)), { contentType: 'application/json', upsert: true });
    if (memo.size > 500) memo.delete(memo.keys().next().value!);
    memo.set(key, got);
    return got;
  } catch {
    return null; // the old guess frames it
  }
}
