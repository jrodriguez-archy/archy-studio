import 'server-only';
import { generateText } from 'ai';
import type { Register } from './illustrations';

// A look at a new illustration before it is kept (lib/make-illustration.ts): a fixed checklist of the faults
// the image model makes (smudges, text, broken hands, cut edges, the wrong subject, a wrong Archy). What
// fails is drawn again once; what fails twice is not kept and the reason goes back to the person.

export const CHECK_MODEL = process.env.ILLUSTRATION_CHECK_MODEL || 'anthropic/claude-sonnet-5.5';
const TIMEOUT = 60_000;

export type Check = { pass: boolean; problems: string[] };

const LIST = (register: Register, subject: string, archy: boolean) => `You check one illustration made by an image model for Archy, a dental software brand, before it is used in marketing.
It should show: ${subject}
Register: ${register === 'sticker' ? 'sticker: one die-cut object with a white outline and a black block shadow, no people' : register === 'ink' ? 'ink: people and a scene, bold black line, white fills, dot shading' : 'fine: a wide calm scene, thin line, lots of air'}.
The style is fixed and correct when: black ink lines, white paper fills, one royal blue accent, small black dot shading, on a transparent ground (shown here over flat grey). Do not judge taste or composition; only these faults:
1. Smudges: blurry marks, stains, ghostly fragments or stray blobs on the ground around the drawing that are not part of the subject (deliberate loose parts like confetti, balls, sparkles or speech bubbles drawn crisply are fine).
2. Text: any letters, words or numbers anywhere.
3. Anatomy: a person with an extra or missing hand, arm or leg, fused or broken limbs, or a malformed face.
4. Cut: any part of the drawing (a person, furniture, a desk or counter, a background object) sliced straight off by the image edge, or ending in a straight crop line instead of its own drawn end.
5. Wrong subject: the main idea is missing (a different scene or object altogether), or it shows a lineup of standing people that was not asked for. A secondary detail of the description that is missing or unclear is fine.${archy ? '\n8. Archy, the mascot, if present, must be: a round robot head with a solid black visor and two curved happy eyes, round ear discs and a short antenna, floating above a separate royal blue body with a clear gap between them; the body is a horizontal pill (a capsule clearly wider than tall, never an egg, a ball, a rounded blob, never stretched taller, never joined to or tucked under the head) with a white letter A; no arms, no legs, no neck, and he holds nothing (a notepad or pen may float beside him, never attached to his body).' : ''}
6. Clones: the same person (same face, hair and clothes) or the mascot drawn more than once, or the same desk, station or group copied side by side to fill the width. Different people who look alike in style are fine.
7. Background block: a filled rectangle, panel or coloured area behind the drawing acting as its background (the drawing must stand on the transparent ground; a royal blue object or garment is fine).
Small imperfections of a hand-drawn look are fine. Answer only with JSON: {"pass": true|false, "problems": ["<number>: <short description>", ...]}`;

/** Looks at a transparent PNG; `pass` false with the problems found. A check that cannot run passes (never blocks). */
export async function checkIllustration(png: Buffer, ask: { subject: string; register: Register; archy?: boolean }, model = CHECK_MODEL): Promise<Check> {
  try {
    const sharp = (await import('sharp')).default;
    const view = await sharp(png).flatten({ background: '#8a8f98' }).resize(1280, 1280, { fit: 'inside' }).jpeg({ quality: 88 }).toBuffer();
    const r = await generateText({
      model,
      messages: [{ role: 'user', content: [{ type: 'file', data: view, mediaType: 'image/jpeg' }, { type: 'text', text: LIST(ask.register, ask.subject, !!ask.archy) }] }],
      abortSignal: AbortSignal.timeout(TIMEOUT),
    });
    const json = r.text.match(/\{[\s\S]*\}/)?.[0];
    const out = json ? (JSON.parse(json) as Partial<Check>) : null;
    if (!out || typeof out.pass !== 'boolean') return { pass: true, problems: [] };
    return { pass: out.pass, problems: Array.isArray(out.problems) ? out.problems.map(String).slice(0, 6) : [] };
  } catch {
    return { pass: true, problems: [] };
  }
}

/** The share of the drawing that is solid black (not lines: areas wider than about 9px at 512 wide). A whole
 *  black garment or object sinks into Navy and Primary: the library's dark-ground files stay under 3% and its
 *  light files under 8% (measured 2026-12-11); a drawing of people in black scrubs came out near 40%. */
export async function solidInk(png: Buffer): Promise<number> {
  const sharp = (await import('sharp')).default;
  const { data, info } = await sharp(png).ensureAlpha().resize(512, null, { fit: 'inside' }).raw().toBuffer({ resolveWithObject: true });
  const w = info.width, h = info.height, black = new Uint8Array(w * h);
  let opaque = 0;
  for (let i = 0; i < w * h; i++) {
    if (data[i * 4 + 3] <= 128) continue;
    opaque++;
    if (0.3 * data[i * 4] + 0.59 * data[i * 4 + 1] + 0.11 * data[i * 4 + 2] < 60) black[i] = 1;
  }
  if (!opaque) return 0;
  // Summed-area table: a pixel is solid when its whole 9×9 window is black (a line is thinner than that).
  const W = w + 1, S = new Uint32Array(W * (h + 1));
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += black[y * w + x]; S[(y + 1) * W + x + 1] = S[y * W + x + 1] + row; } }
  const k = 4, full = (2 * k + 1) ** 2;
  let solid = 0;
  for (let y = k; y < h - k; y++) for (let x = k; x < w - k; x++) {
    if (S[(y + k + 1) * W + x + k + 1] - S[(y - k) * W + x + k + 1] - S[(y + k + 1) * W + x - k] + S[(y - k) * W + x - k] === full) solid++;
  }
  return solid / opaque;
}
