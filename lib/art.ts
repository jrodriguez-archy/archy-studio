import { POSE_FACE, mascot2dIndex, pickFigure, publicFile, renderFor, type Ask } from './mascot2d';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileForGround, illustrationIndex, illustrationUrl, type Register, type Shape } from './illustrations';
import { AGENTS, EXPRESSIONS, POSES, mascotSvg, type Agent, type Expression, type MascotGround, type Pose } from './mascot';

// The art slot (`slot-art-<role>` in Paper): where a template shows a graphic (the mascot, an illustration)
// the graphic is chosen for the piece, not fixed by the template. Claude (or a person) picks one that suits
// the content; Studio draws the version made for the ground the slot sits on.
//
// Values:
//   mascot-2d:<figure id>            a render of the 2D library, e.g. mascot-2d:body-tilt-q3r
//   mascot-2d:pose=tilt,facing=left  or what it does, Studio picks the figure (keys: form, pose, expression, move, camera, facing)
//   mascot:<expression>[/<pose>]     the flat (vector) mascot: neutral, happy, joyful, love; poses for a body
//   mascot:agent-<name>[/<expression>]  the full-body agent with its objects (insight, scribe, connect, verify, revenue)
//   illustration:<id>               a piece of the illustration library (lib/illustrations.ts), e.g. illustration:team-table;
//                                    on dark grounds the people's hair is white (its own file)
//   asset:<id> | upload:<path> | https://…   any other image
//
// What a slot accepts (rules.json › art.<role>.accepts) follows its place in the design: a head that bleeds
// off an edge takes the flat mascot only (a 2D render never gets cut by the trim); a figure standing on the
// piece takes any of them.

export type ArtKind = 'mascot' | 'mascot-2d' | 'illustration' | 'image';
export type ArtRule = {
  /** What this slot can show (default: the mascots and an image). Illustrations only where the slot lists them:
   *  a scene needs a slot drawn for a whole figure, not one made for a graphic that bleeds off the edge. */
  accepts?: ArtKind[];
  /** The design's box is drawn as it is (Juan placed it, maybe across a margin on purpose): not moved inside
   *  the margins or away from the copy. */
  stay?: boolean;
  /** The shape of the slot's box per format, when it is far from a scene's (Night Out Scene: a wide band in
   *  Square, a tall box in OG): the illustration's version made for that shape is drawn. */
  shapes?: Record<string, Shape>;
  /** Which illustration registers fit here (all when not given): a small box takes a sticker, not a scene. */
  illustration?: Register[];
  /** A small box made for the half-body 2D mascot: a pose asked for becomes its face (the body would not fit). */
  group?: 'expr';
  /** The flat mascot's form here: a head off an edge, or the whole body standing. */
  form?: 'head' | 'body';
  /** The ground right behind the art, per theme key (the theme's ground when not given). */
  ground?: Record<string, string> | string;
  /** Where the graphic sits in its box: its feet on the bottom (default), centred, or in the bottom-right
   *  corner (a box that bleeds off the right and bottom edges: the drawing is cut by the edge, on purpose). */
  anchor?: 'bottom' | 'center' | 'corner';
  /** One line for Claude: what goes well here (the message it carries). */
  about?: string;
};
export type ResolvedArt =
  | { kind: 'image'; url: string; width?: number; height?: number; figure?: string; anchor: 'bottom' | 'center' | 'corner'; head?: boolean; stay?: boolean }
  | { kind: 'svg'; svg: string; viewBox: string; head?: boolean };

// How much solid black a made drawing keeps, per file (lib/illustration-check.ts solidInk), measured once.
const DARK_SOLID = 0.06;
const solidCache = new Map<string, Promise<number>>();
function darkSolid(path: string): Promise<number> {
  if (!solidCache.has(path)) solidCache.set(path, (async () => {
    const { supabaseAdmin } = await import('./supabase/admin');
    const { solidInk } = await import('./illustration-check');
    const { data } = await supabaseAdmin().storage.from('uploads').download(path);
    return data ? solidInk(Buffer.from(await data.arrayBuffer())) : 0;
  })().catch(() => 0));
  return solidCache.get(path)!;
}

// A theme key to the ground the art sits on (most themes are named for their ground).
const THEME_GROUND: Record<string, string> = { royal: 'royal', 'royal-blue': 'royal', navy: 'navy', white: 'white', ice: 'ice', deep: 'primary', 'deep-blue': 'primary', primary: 'primary', light: 'white', dark: 'navy' };
export const VECTOR_GROUND: Record<string, MascotGround> = { royal: 'royal', blue: 'royal', sky: 'royal', primary: 'primary', 'deep-blue': 'primary', navy: 'navy', dark: 'navy', white: 'white', light: 'white', ice: 'ice', mist: 'ice', 'tint-300': 'tint-300' };

export function artGround(rule: ArtRule | undefined, theme: string | null | undefined): string {
  const g = rule?.ground;
  if (typeof g === 'string') return g;
  if (g && theme && g[theme]) return g[theme];
  return (theme && THEME_GROUND[theme]) || 'royal';
}

/** The art rules of a template for a design: its own, then the design's where it places the art differently. */
export function artRulesOf(rules: unknown, design: string | null | undefined): Record<string, ArtRule> {
  const r = rules as { art?: Record<string, ArtRule>; designs?: Record<string, { art?: Record<string, ArtRule> }> };
  return { ...r.art, ...((design && r.designs?.[design]?.art) ?? {}) };
}

export const kindOf = (value: string): ArtKind => (value.startsWith('mascot-2d:') ? 'mascot-2d' : value.startsWith('mascot:') ? 'mascot' : value.startsWith('illustration:') ? 'illustration' : 'image');

/** Reads `pose=tilt,facing=left` (or a bare figure id) into what to ask the library. */
export function parseAsk(spec: string): Ask | { id: string } {
  if (!spec.includes('=')) return { id: spec.trim() };
  const ask: Record<string, string> = {};
  for (const part of spec.split(',')) {
    const [k, v] = part.split('=').map((s) => s.trim());
    if (k && v) ask[k] = v;
  }
  return ask as Ask;
}

/** The art to draw for a slot value on its ground, or why it cannot be drawn there. */
export async function resolveArt(value: string, rule: ArtRule | undefined, ground: string, resolveImage: (v: string) => Promise<string>, format?: string): Promise<ResolvedArt> {
  const kind = kindOf(value);
  const accepts = rule?.accepts ?? ['mascot', 'mascot-2d', 'image'];
  if (!accepts.includes(kind)) throw new Error(`This art slot takes ${accepts.join(' or ')}${rule?.form === 'head' ? ' (a head off the edge: the flat mascot)' : ''}, not ${kind}.`);
  const anchor = rule?.anchor ?? 'bottom';
  if (kind === 'mascot-2d') {
    const index = await mascot2dIndex();
    const spec = parseAsk(value.slice('mascot-2d:'.length));
    const figure = 'id' in spec ? index.figures.find((f) => f.id === spec.id) : undefined;
    let ask: Ask = 'id' in spec ? { pose: spec.id } : spec;
    if (rule?.group === 'expr' && ask.pose) ask = { expression: ask.expression ?? POSE_FACE[ask.pose] ?? 'happy', facing: ask.facing, camera: ask.camera };
    const fits = figure && !(rule?.group === 'expr' && figure.group === 'body');
    const got = fits ? { figure: figure! } : pickFigure(index.figures, figure && rule?.group === 'expr' ? { expression: figure.expression, facing: figure.facing } : ask);
    if (!('figure' in got)) throw new Error(`2D mascot: ${got.problem}`);
    const render = renderFor(ground) ?? 'royal';
    const file = got.figure.files[render];
    return { kind: 'image', url: publicFile(index.bucket, file.path), width: file.width, height: file.height, figure: `${got.figure.id}-${render}`, anchor, head: got.figure.group === 'head' };
  }
  if (kind === 'illustration') {
    const id = value.slice('illustration:'.length).trim();
    const onRoyal = 'Illustrations never sit straight on Royal (their own Royal accent disappears): render this design in the White or Navy theme, or use the mascot.';
    // One made with make_illustration: asset:<id> in the person's Assets.
    if (id.startsWith('asset:')) {
      const { findMadeIllustration } = await import('./illustration-assets');
      const made = await findMadeIllustration(id);
      if (!made) throw new Error(`Illustration: unknown asset "${id}" (make_illustration gives the id).`);
      if (rule?.illustration && made.register && !rule.illustration.includes(made.register)) throw new Error(`This art slot takes ${rule.illustration.join(' or ')} illustrations; "${id}" is ${made.register}.`);
      const got = fileForGround({ files: { light: made.light, dark: made.dark ?? undefined }, shapes: made.shapes }, ground, format ? rule?.shapes?.[format] : undefined);
      if ('problem' in got) throw new Error(ground === 'royal' ? onRoyal : got.problem);
      // A made drawing that keeps big solid black areas (a black uniform) disappears on a dark ground.
      if (got.tone === 'dark' && made.register !== 'sticker' && (await darkSolid(got.file.path)) > DARK_SOLID) throw new Error(`Illustration ${id} keeps large solid black areas that disappear on ${ground}: render this design in the White theme, or make the drawing again (make_illustration draws garments white or royal blue now).`);
      return { kind: 'image', url: await resolveImage(`upload:${got.file.path}`), width: got.file.width, height: got.file.height, figure: `${made.id.slice(0, 8)}-${got.tone}`, anchor, stay: rule?.stay };
    }
    const index = await illustrationIndex();
    const ill = index.illustrations.find((i) => i.id === id);
    if (!ill) throw new Error(`Illustration: unknown id "${id}" (find_illustrations lists the library).`);
    if (rule?.illustration && !rule.illustration.includes(ill.register)) throw new Error(`This art slot takes ${rule.illustration.join(' or ')} illustrations; "${id}" is ${ill.register}.`);
    const got = fileForGround(ill, ground, format ? rule?.shapes?.[format] : undefined);
    if ('problem' in got) throw new Error(ground === 'royal' ? onRoyal : got.problem);
    return { kind: 'image', url: illustrationUrl(index, got.file), width: got.file.width, height: got.file.height, figure: `${ill.id}-${got.tone}`, anchor, stay: rule?.stay };
  }
  if (kind === 'mascot') {
    const parts = value.slice('mascot:'.length).split('/').map((s) => s.trim());
    if (parts[0]?.startsWith('agent-')) {
      const agent = parts[0].slice(6) as Agent;
      if (!AGENTS[agent]) throw new Error(`Flat mascot: unknown agent "${agent}" (${Object.keys(AGENTS).join(', ')}).`);
      const expression = (parts[1] || AGENTS[agent].face) as Expression;
      const props = (await fs.readFile(path.join(process.cwd(), 'brand-kit/archy/mascot', `props-${agent}.svg`), 'utf8')).replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
      const svg = mascotSvg({ id: `art${Math.random().toString(36).slice(2, 7)}`, form: 'body', expression, ground: VECTOR_GROUND[ground] ?? 'royal', raise: false, props: `<g data-part="props">${props}</g>` });
      return { kind: 'svg', svg, viewBox: svg.match(/viewBox="([^"]+)"/)?.[1] ?? '0 0 670.54 644' };
    }
    const [expr, pose] = parts;
    const expression = (expr || 'neutral') as Expression;
    if (!EXPRESSIONS.includes(expression)) throw new Error(`Flat mascot: unknown expression "${expr}" (${EXPRESSIONS.join(', ')}).`);
    if (pose && !(pose in POSES)) throw new Error(`Flat mascot: unknown pose "${pose}" (${Object.keys(POSES).join(', ')}).`);
    const form = rule?.form ?? (pose ? 'body' : 'head');
    const svg = mascotSvg({ id: `art${Math.random().toString(36).slice(2, 7)}`, form, expression, ground: VECTOR_GROUND[ground] ?? 'royal', raise: form === 'head', pose: pose as Pose | undefined });
    return { kind: 'svg', svg, viewBox: svg.match(/viewBox="([^"]+)"/)?.[1] ?? '0 0 670.54 444', head: form === 'head' };
  }
  return { kind: 'image', url: await resolveImage(value), anchor, stay: rule?.stay };
}
