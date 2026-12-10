import { HugeiconsIcon } from '@hugeicons/react';
import { Download04Icon } from '@hugeicons/core-free-icons';
import { PageHeader } from '@/components/app-shell';
import { LogoTile, SwatchTile, type LogoCard } from '@/components/brand/brand-kit';
import { BackgroundSection, IllustrationSection, Mascot2DSection, MascotSection, type Figure2D, type IllustrationItem, type MascotItem } from '@/components/brand/kit-sections';
import { BACKGROUNDS } from '@/lib/brand-files';
import { illustrationIndex } from '@/lib/illustrations';
import { AGENTS, EXPRESSIONS, POSES } from '@/lib/mascot';
import { mascot2dIndex, NOT_OFFERED } from '@/lib/mascot2d';
import { currentBrand } from '@/lib/brand';
import { LOGO_COLORS, LOGO_KINDS, type LogoColor, type LogoKind } from '@/lib/brand-files';
import { COLOUR_ROLES } from '@/lib/brand-pack';

export const metadata = { title: 'Brand' };

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

const FONTS = [
  { name: 'Onest', role: 'Titles and headings', weights: 'SemiBold 600', family: "'Onest', sans-serif", weight: 600, href: 'https://fonts.google.com/specimen/Onest', sample: 'Run your practice, not your software.' },
  { name: 'Inter', role: 'Everything else', weights: 'Regular 400 · Medium 500', family: "'Inter', sans-serif", weight: 400, href: 'https://fonts.google.com/specimen/Inter', sample: 'Schedule, charting, billing and patient messages in one place, so your team spends less time on screens.' },
];

// Brand: the pieces of the brand anyone on the team can download and use (logo, colours, type).
export default async function BrandPage() {
  const brand = await currentBrand();
  if (brand !== 'archy') {
    return (
      <div className="max-w-5xl">
        <PageHeader title="Brand" description="The DOC brand kit is coming soon. Switch to Archy for its brand files." />
      </div>
    );
  }
  const logos: LogoCard[] = (Object.keys(LOGO_KINDS) as LogoKind[]).flatMap((kind) => (Object.keys(LOGO_COLORS) as LogoColor[]).map((color) => ({
    kind, kindLabel: LOGO_KINDS[kind].label, color, colorLabel: LOGO_COLORS[color].label, on: LOGO_COLORS[color].on,
    preview: `/api/brand/logo?kind=${kind}&color=${color}&format=svg&view=1`,
    grounds: Object.entries(LOGO_COLORS[color].grounds).map(([key, hex]) => ({ key, hex })),
  })));
  // The flat mascot: his head and standing body in each face, his poses and the agents.
  const mascot: MascotItem[] = [
    ...EXPRESSIONS.map((e) => ({ key: `head-${e}`, label: cap(e), group: 'Head', params: { form: 'head', expression: e } })),
    ...EXPRESSIONS.map((e) => ({ key: `body-${e}`, label: cap(e), group: 'Standing', params: { form: 'body', expression: e } })),
    ...Object.keys(POSES).map((p) => ({ key: `pose-${p}`, label: cap(p), group: 'Poses', params: { form: 'body', pose: p } })),
    ...Object.keys(AGENTS).map((a) => ({ key: `agent-${a}`, label: `${cap(a)} agent`, group: 'Agents', params: { form: 'body', agent: a } })),
  ];
  const [m2d, ills] = await Promise.all([mascot2dIndex(), illustrationIndex()]);
  const figures: Figure2D[] = m2d.figures.filter((f) => !NOT_OFFERED.includes(f.pose ?? '')).map((f) => ({
    id: f.id, group: f.group, label: [cap(f.pose ?? f.expression), f.group !== 'expr' && f.pose ? f.expression : null, f.facing !== 'front' ? `facing ${f.facing}` : null].filter(Boolean).join(' · '),
  }));
  const illustrations: IllustrationItem[] = ills.illustrations.filter((i) => !i.retired).map((i) => ({
    id: i.id, label: cap(i.id.replace(/-/g, ' ')), about: i.about, register: i.register, light: i.files.light.path, dark: i.files.dark?.path ?? null,
    shapes: Object.fromEntries(Object.entries(i.shapes ?? {}).map(([k, f]) => [k, { light: f!.light.path, dark: f!.dark?.path ?? null }])),
  }));
  const backgrounds = BACKGROUNDS.map((k) => ({ key: k, label: cap(k.replace(/-/g, ' ')) }));
  const sections = [['logo', 'Logo'], ['colors', 'Colors'], ['type', 'Type'], ['mascot', 'Mascot'], ['mascot-2d', '2D mascot'], ['illustrations', 'Illustrations'], ['backgrounds', 'Backgrounds']];

  return (
    <div className="max-w-6xl space-y-10">
      {/* Onest for the type samples (the app itself is set in Inter). */}
      <link rel="stylesheet" href="/api/template-files/fonts/fonts.css" />
      <PageHeader title="Brand" description="The Archy logo, colors, type, mascot and illustrations, ready for anything you make.">
        <nav className="flex flex-wrap gap-1">
          {sections.map(([id, label]) => (
            <a key={id} href={`#${id}`} className="h-7 rounded-full bg-foreground/[0.05] px-3 text-[12px] leading-7 text-foreground/65 hover:text-foreground">{label}</a>
          ))}
        </nav>
      </PageHeader>

      <section id="logo" className="scroll-mt-6 space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-[18px] font-medium">Logo</h2>
            <p className="text-[13px] text-foreground/55">Royal Blue on light backgrounds, white on dark ones. Keep clear space of half its height around it.</p>
          </div>
          <a href="/api/brand/logos" download className="flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-3 text-[13px] font-medium hover:bg-foreground/[0.04]">
            <HugeiconsIcon icon={Download04Icon} className="size-4" strokeWidth={1.8} /> Download all
          </a>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {logos.map((l) => <LogoTile key={`${l.kind}-${l.color}`} logo={l} />)}
        </div>
      </section>

      <section id="colors" className="scroll-mt-6 space-y-4">
        <div>
          <h2 className="text-[18px] font-medium">Colors</h2>
          <p className="text-[13px] text-foreground/55">Click a color to copy it.</p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {COLOUR_ROLES.map((c) => <SwatchTile key={c.hex + c.name} swatch={{ name: c.name, hex: c.hex, use: cap(c.use) }} />)}
        </div>
      </section>

      <section id="type" className="scroll-mt-6 space-y-4">
        <h2 className="text-[18px] font-medium">Type</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {FONTS.map((f) => (
            <div key={f.name} className="flex flex-col justify-between gap-6 rounded-lg border p-5">
              <div className="space-y-3">
                <p className="text-[44px] leading-none" style={{ fontFamily: f.family, fontWeight: 600, letterSpacing: '-0.02em' }}>{f.name}</p>
                <p className="text-[18px] leading-snug" style={{ fontFamily: f.family, fontWeight: f.weight }}>{f.sample}</p>
              </div>
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="text-[13px] font-medium">{f.role}</p>
                  <p className="text-[12px] text-foreground/50">{f.weights}</p>
                </div>
                <a href={f.href} target="_blank" rel="noopener noreferrer" className="flex h-8 items-center rounded-md bg-foreground/[0.05] px-3 text-[13px] font-medium text-foreground/80 hover:bg-foreground/[0.09]">
                  Get {f.name}
                </a>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section id="mascot" className="scroll-mt-6 space-y-4">
        <div>
          <h2 className="text-[18px] font-medium">Mascot</h2>
          <p className="text-[13px] text-foreground/55">Pick the background he goes on: his antenna and edges change with it.</p>
        </div>
        <MascotSection items={mascot} />
      </section>

      <section id="mascot-2d" className="scroll-mt-6 space-y-4">
        <div>
          <h2 className="text-[18px] font-medium">2D mascot</h2>
          <p className="text-[13px] text-foreground/55">{figures.length} renders, each made for its background.</p>
        </div>
        <Mascot2DSection figures={figures} />
      </section>

      <section id="illustrations" className="scroll-mt-6 space-y-4">
        <div>
          <h2 className="text-[18px] font-medium">Illustrations</h2>
          <p className="text-[13px] text-foreground/55">On dark backgrounds, people get white hair. Never straight on Royal.</p>
        </div>
        <IllustrationSection items={illustrations} />
      </section>

      <section id="backgrounds" className="scroll-mt-6 space-y-4">
        <h2 className="text-[18px] font-medium">Backgrounds</h2>
        <BackgroundSection names={backgrounds} />
      </section>
    </div>
  );
}
