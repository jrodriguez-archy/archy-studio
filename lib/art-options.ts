import 'server-only';
import { artGround, artRulesOf, resolveArt, type ArtKind, type ArtRule } from './art';
import { artPiecesOf, takesOnlyFaces } from './exploration-art';
import { shapeRefusal } from './illustration-shapes';
import { fileForGround, illustrationIndex, REGISTERS, type Register, type Shape } from './illustrations';
import { AGENTS, EXPRESSIONS, POSES } from './mascot';
import { mascot2dIndex, NOT_OFFERED, renderFor } from './mascot2d';
import { loadManifest, loadRules, resolveCombo } from './templates';

// What the Canvas offers for an art slot (`slot-art-<role>`): only what the slot accepts (lib/art.ts
// rules), each drawn as it would be on the slot's ground. Picking one sets the slot's value; the fill
// draws it, as it does for Claude's picks.

export type ArtOption = { value: string; label: string; thumb?: string; svg?: string; register?: Register; about?: string; shaped?: boolean;
  /** Its version for this box's shape can be made on request (lib/make-shape.ts). */
  canShape?: boolean };
export type ArtOptions = {
  ground: string;
  accepts: ArtKind[];
  /** The shape of this format's box when it asks for one (a scene's wide or tall version). */
  shape: Shape | null;
  /** Why illustrations are not offered here although the slot takes them (a Royal ground). */
  illustrationNote?: string;
  registers: Register[];
  illustrations: ArtOption[];
  mascot2d: ArtOption[];
  mascot: ArtOption[];
};

// The library's files are large (1600 px): the picker shows them through a small cached thumbnail.
export const thumbOf = (path: string) => `/api/canvas/art/thumb?p=${encodeURIComponent(path)}`;

const words = (id: string) => id.replace(/-/g, ' ');

export async function artOptions({ template, design, theme, format, slot }: { template: string; design?: string | null; theme?: string | null; format: string; slot: string }): Promise<ArtOptions> {
  const manifest = await loadManifest(template);
  if (manifest.slots[slot]?.type !== 'art') throw new Error(`${slot} is not an art slot of ${template}.`);
  const combo = resolveCombo(manifest, design ?? null, theme ?? null);
  const rule = artRulesOf(await loadRules(template, manifest), combo?.design)[slot];
  const ground = artGround(rule, combo?.theme ?? manifest.default?.theme ?? null);
  return optionsFor(rule, ground, rule?.shapes?.[format] ?? null);
}

// An exploration's graphic (lib/exploration-art.ts): anything standing on the piece can become an
// illustration or either mascot standing whole, on the ground Claude gave it; a head off an edge takes
// another face.
export async function explorationArtOptions(html: string, slot: string): Promise<ArtOptions> {
  const piece = artPiecesOf(html).find((p) => p.key === slot);
  if (!piece) throw new Error(`${slot} is not a graphic of this exploration.`);
  const rule: ArtRule = takesOnlyFaces(piece) ? { accepts: ['mascot'], form: 'head' } : { accepts: ['illustration', 'mascot-2d', 'mascot'], form: 'body' };
  return optionsFor(rule, piece.ground || 'white', null);
}

async function optionsFor(rule: ArtRule | undefined, ground: string, shape: Shape | null): Promise<ArtOptions> {
  const accepts = rule?.accepts ?? ['mascot', 'mascot-2d', 'image'];
  const out: ArtOptions = { ground, accepts, shape, registers: [], illustrations: [], mascot2d: [], mascot: [] };

  if (accepts.includes('illustration')) {
    out.registers = rule?.illustration ?? (Object.keys(REGISTERS) as Register[]);
    const index = await illustrationIndex();
    for (const ill of index.illustrations) {
      if (!out.registers.includes(ill.register) || ill.retired) continue;
      const got = fileForGround(ill, ground, shape ?? undefined);
      if ('problem' in got) { out.illustrationNote = got.problem; break; }
      const shaped = !shape || !!ill.shapes?.[shape];
      const canShape = !shaped && !shapeRefusal(ill.register, ill.files.light.width / ill.files.light.height, shape!);
      out.illustrations.push({ value: `illustration:${ill.id}`, label: words(ill.id), about: ill.about, register: ill.register, thumb: thumbOf(got.file.path), shaped, ...(canShape ? { canShape } : {}) });
    }
  }

  if (accepts.includes('mascot-2d')) {
    const index = await mascot2dIndex();
    const render = renderFor(ground) ?? 'royal';
    // A small box made for the half-body expressions takes those; any other the whole figures.
    const group = rule?.group === 'expr' ? 'expr' : 'body';
    for (const f of index.figures) {
      if (f.group !== group || (f.pose && NOT_OFFERED.includes(f.pose))) continue;
      out.mascot2d.push({ value: `mascot-2d:${f.id}`, label: [f.pose ?? f.expression, f.facing !== 'front' ? `facing ${f.facing}` : ''].filter(Boolean).join(', '), thumb: thumbOf(f.files[render].path) });
    }
  }

  if (accepts.includes('mascot')) {
    // Drawn exactly as the fill would draw them here (the agents with their objects).
    const values = rule?.form === 'head' ? EXPRESSIONS.map((e) => [`mascot:${e}`, e] as const)
      : [...Object.entries(POSES).map(([pose, p]) => [`mascot:${p.face}/${pose}`, pose] as const), ...Object.keys(AGENTS).map((n) => [`mascot:agent-${n}`, `${n} agent`] as const)];
    const none = async () => '';
    out.mascot = await Promise.all(values.map(async ([value, label]) => {
      const art = await resolveArt(value, rule, ground, none);
      return { value, label, svg: art.kind === 'svg' ? art.svg : undefined };
    }));
  }
  return out;
}

