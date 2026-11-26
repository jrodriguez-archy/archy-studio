import fs from 'node:fs/promises';
import path from 'node:path';

// The 2D mascot (Blender renders, cel shading with grain): one figure rendered four times, once per kind
// of ground, so the brand rules (antenna colour, the edge on the body or the shell) are already in the
// file. Index: brand-kit/archy/mascot2d.json (scripts/upload-mascot2d.ts); files in the public bucket.

export type Render = { path: string; width: number; height: number };
export type Figure = { id: string; group: 'body' | 'expr' | 'head'; expression: string; pose?: string; move?: string; camera: string; facing: 'front' | 'left' | 'right'; files: Record<RenderGround, Render> };
export type RenderGround = 'plain' | 'shell' | 'navy' | 'royal';
type Index = { version: string; bucket: string; figures: Figure[] };

// Which render suits a ground: pure white takes the plain one; pale tints the one with the shell's edge;
// navy and dark grounds the light antenna; Royal and the blues the light antenna with the body's edge.
const GROUND_RENDER: Record<string, RenderGround> = {
  white: 'plain', light: 'plain', 'neutral-super-light': 'plain',
  ice: 'shell', mist: 'shell', 'tint-50': 'shell', 'tint-100': 'shell', 'tint-200': 'shell', pale: 'shell',
  navy: 'navy', dark: 'navy', primary: 'navy', 'deep-blue': 'navy', 'tint-800': 'navy', 'tint-700': 'navy',
  royal: 'royal', blue: 'royal', sky: 'royal', 'tint-300': 'royal',
};
export const GROUNDS_2D = Object.keys(GROUND_RENDER);
export const renderFor = (ground: string): RenderGround | null => GROUND_RENDER[ground.toLowerCase()] ?? null;

let cached: Promise<Index> | null = null;
export function mascot2dIndex(root = process.cwd()): Promise<Index> {
  if (cached && process.env.NODE_ENV === 'production') return cached;
  cached = fs.readFile(path.join(root, 'brand-kit/archy/mascot2d.json'), 'utf8').then(JSON.parse).catch(() => ({ version: '', bucket: '', figures: [] }));
  return cached;
}

export const publicFile = (bucket: string, file: string) => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${bucket}/${file}`;

export const NOT_OFFERED = ['cheer'];
// The face each body pose carries (render_library.py), for a slot that takes the half-body expressions only.
export const POSE_FACE: Record<string, string> = { still: 'neutral', listen: 'neutral', look: 'neutral', lookr: 'neutral', tilt: 'happy', laugh: 'joyful', jump: 'joyful', crush: 'love', float: 'neutral', wink: 'wink', think: 'thinking', worry: 'worried', bounce: 'joyful', hop: 'happy', cheer: 'love', peek: 'neutral', nod: 'happy', lookup: 'happy', shrug: 'thinking' };

export type Ask = { form?: string; pose?: string; expression?: string; move?: string; camera?: string; facing?: string };

/** The figure that answers what the design asks for, or why none does. */
export function pickFigure(figures: Figure[], ask: Ask): { figure: Figure } | { problem: string } {
  const form = ask.form === 'head' ? 'head' : 'body';
  // Cheer bends the antenna: never offered (Juan, 2026-11-26).
  let pool = figures.filter((f) => (form === 'head' ? f.group === 'head' : f.group !== 'head') && !NOT_OFFERED.includes(f.pose ?? ''));
  if (ask.pose) {
    if (form === 'head') return { problem: 'Poses are for the full-body 2D mascot; the head takes data-expression and data-move.' };
    pool = pool.filter((f) => f.pose === ask.pose);
    if (!pool.length) return { problem: `Unknown 2D pose "${ask.pose}" (${[...new Set(figures.map((f) => f.pose).filter(Boolean))].join(', ')}).` };
  } else if (form === 'body') {
    // No pose: the full body standing still with the face asked for (the expression set).
    pool = pool.filter((f) => f.group === 'expr');
  }
  if (ask.expression) {
    const withFace = pool.filter((f) => f.expression === ask.expression);
    if (!withFace.length && !ask.pose) return { problem: `Unknown 2D expression "${ask.expression}" (${[...new Set(pool.map((f) => f.expression))].join(', ')}).` };
    if (withFace.length) pool = withFace;
  }
  if (ask.move && form === 'head') pool = pool.filter((f) => f.move === ask.move);
  if (ask.camera) {
    const cam = pool.filter((f) => f.camera === ask.camera);
    if (!cam.length) return { problem: `No 2D render with camera "${ask.camera}" for that (${[...new Set(pool.map((f) => f.camera))].join(', ')}).` };
    pool = cam;
  } else if (ask.facing) {
    const facing = pool.filter((f) => f.facing === ask.facing);
    if (facing.length) pool = facing;
  }
  // Front first, then three-quarter, then the rest: the calmest camera that answers.
  const order = ['front', 'q3l', 'q3r', 'high', 'low', 'dutch', 'side'];
  pool.sort((a, b) => order.indexOf(a.camera) - order.indexOf(b.camera) || (a.move === 'straight' ? -1 : 0));
  return pool[0] ? { figure: pool[0] } : { problem: 'No 2D mascot render answers that.' };
}
