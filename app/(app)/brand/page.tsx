import fs from 'node:fs/promises';
import path from 'node:path';
import { HugeiconsIcon } from '@hugeicons/react';
import { Download04Icon } from '@hugeicons/core-free-icons';
import { PageHeader } from '@/components/app-shell';
import { LogoTile, SwatchTile, type LogoCard, type Swatch } from '@/components/brand/brand-kit';
import { BackgroundSection, IllustrationSection, Mascot2DSection, MascotSection, ProductSection, type Figure2D, type IllustrationItem, type MascotItem, type ProductItem } from '@/components/brand/kit-sections';
import { currentBrand } from '@/lib/brand';
import { BACKGROUNDS, LOGOS, colorsOf, type LogoBrand } from '@/lib/brand-files';
import { COLOUR_ROLES } from '@/lib/brand-pack';
import { illustrationIndex } from '@/lib/illustrations';
import { AGENTS, EXPRESSIONS, POSES } from '@/lib/mascot';
import { mascot2dIndex, NOT_OFFERED } from '@/lib/mascot2d';

export const metadata = { title: 'Brand' };

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

type Font = { name: string; role: string; weights: string; family: string; weight: number; href: string; cta: string; sample: string; note?: string };

// Each brand's own type and palette (DOC's from the doc-brand rules: dentalownership.com is the authority).
const KIT: Record<LogoBrand, { intro: string; logoNote: string; fonts: Font[]; fontCss: string; colors: Swatch[] }> = {
  archy: {
    intro: 'The Archy logo, colors, type, mascot, illustrations and product, ready for anything you make.',
    logoNote: 'Royal Blue on light backgrounds, white on dark ones. Keep clear space of half its height around it.',
    fontCss: '/api/template-files/fonts/fonts.css',
    fonts: [
      { name: 'Onest', role: 'Titles and headings', weights: 'SemiBold 600', family: "'Onest', sans-serif", weight: 600, href: 'https://fonts.google.com/specimen/Onest', cta: 'Get Onest', sample: 'Run your practice, not your software.' },
      { name: 'Inter', role: 'Everything else', weights: 'Regular 400 · Medium 500', family: "'Inter', sans-serif", weight: 400, href: 'https://fonts.google.com/specimen/Inter', cta: 'Get Inter', sample: 'Schedule, charting, billing and patient messages in one place, so your team spends less time on screens.' },
    ],
    colors: COLOUR_ROLES.map((c) => ({ name: c.name, hex: c.hex, use: cap(c.use) })),
  },
  doc: {
    intro: 'The Dental Ownership Collective lockup, colors and type.',
    logoNote: 'Only on flat backgrounds: the bar in the square is a hole the background shows through. Clear space: a quarter of its height.',
    fontCss: 'https://api.fontshare.com/v2/css?f[]=satoshi@400,500,700,900&display=swap',
    fonts: [
      { name: 'Satoshi', role: 'The only typeface, for everything', weights: 'Regular 400 to Black 900 · never lighter than 400', family: "'Satoshi', sans-serif", weight: 500, href: 'https://www.fontshare.com/fonts/satoshi', cta: 'Get Satoshi', sample: 'Own your practice. Learn from the dentists who did it.', note: 'Free to install on your own computer from Fontshare; its license does not allow sharing the font files.' },
    ],
    colors: [
      { name: 'Red', hex: '#ED0606', use: 'The brand red, and the Foundations track' },
      { name: 'Ink', hex: '#222222', use: 'Text on light backgrounds, and the Dark background' },
      { name: 'Cream 500', hex: '#F3F1D9', use: 'Text and lockup on red and dark backgrounds' },
      { name: 'Cream 200', hex: '#FAF9EE', use: 'The light background' },
      { name: 'Cream 100', hex: '#FDFCF5', use: 'The lightest background' },
      { name: 'Startup purple', hex: '#69228F', use: 'The Startup track' },
      { name: 'Acquisition green', hex: '#00593E', use: 'The Acquisition track' },
      { name: 'Red 700', hex: '#990000', use: 'Eyebrows on light backgrounds' },
      { name: 'Red 900', hex: '#330000', use: 'The deepest red background' },
      { name: 'Ink soft', hex: '#3A3A3A', use: 'Containers on the Dark background' },
    ],
  },
};

function logoCards(brand: LogoBrand): LogoCard[] {
  const s = LOGOS[brand] as { kinds: Record<string, { label: string }>; colors: Record<string, { label: string; on: string; grounds: Record<string, string> }> };
  return Object.keys(s.kinds).flatMap((kind) => colorsOf(brand, kind).map((color) => ({
    brand, kind, kindLabel: s.kinds[kind].label, color, colorLabel: s.colors[color].label, on: s.colors[color].on,
    preview: `/api/brand/logo?brand=${brand}&kind=${kind}&color=${color}&format=svg&view=1`,
    grounds: Object.entries(s.colors[color].grounds).map(([key, hex]) => ({ key, hex })),
  })));
}

const Heading = ({ title, note }: { title: string; note?: string }) => (
  <div>
    <h2 className="text-[18px] font-medium">{title}</h2>
    {note && <p className="text-[13px] text-foreground/55">{note}</p>}
  </div>
);

// Brand: the pieces of the brand anyone on the team can download and use. Files are drawn or converted when
// asked (lib/brand-files.ts); DOC shows only to people with DOC access (the brand switch already hides it).
export default async function BrandPage() {
  const brand: LogoBrand = (await currentBrand()) === 'doc' ? 'doc' : 'archy';
  const kit = KIT[brand];
  const logos = logoCards(brand);
  const archy = brand === 'archy';

  let mascot: MascotItem[] = [], figures: Figure2D[] = [], illustrations: IllustrationItem[] = [], product: ProductItem[] = [];
  if (archy) {
    // The flat mascot: his head and standing body in each face, his poses and the agents.
    mascot = [
      ...EXPRESSIONS.map((e) => ({ key: `head-${e}`, label: cap(e), group: 'Head', params: { form: 'head', expression: e } })),
      ...EXPRESSIONS.map((e) => ({ key: `body-${e}`, label: cap(e), group: 'Standing', params: { form: 'body', expression: e } })),
      ...Object.keys(POSES).map((p) => ({ key: `pose-${p}`, label: cap(p), group: 'Poses', params: { form: 'body', pose: p } })),
      ...Object.keys(AGENTS).map((a) => ({ key: `agent-${a}`, label: `${cap(a)} agent`, group: 'Agents', params: { form: 'body', agent: a } })),
    ];
    const [m2d, ills, prod] = await Promise.all([
      mascot2dIndex(), illustrationIndex(),
      fs.readFile(path.join(process.cwd(), 'brand-kit/archy/product.json'), 'utf8').then(JSON.parse) as Promise<{
        screens: Record<string, { file: string; about: string; hidden?: boolean }>; elements: Record<string, { file: string; about: string; tone?: string }> }>,
    ]);
    figures = m2d.figures.filter((f) => !NOT_OFFERED.includes(f.pose ?? '')).map((f) => ({
      id: f.id, group: f.group, label: [cap(f.pose ?? f.expression), f.group !== 'expr' && f.pose ? f.expression : null, f.facing !== 'front' ? `facing ${f.facing}` : null].filter(Boolean).join(' · '),
    }));
    illustrations = ills.illustrations.filter((i) => !i.retired).map((i) => ({
      id: i.id, label: cap(i.id.replace(/-/g, ' ')), about: i.about, register: i.register, light: i.files.light.path, dark: i.files.dark?.path ?? null,
      shapes: Object.fromEntries(Object.entries(i.shapes ?? {}).map(([k, f]) => [k, { light: f!.light.path, dark: f!.dark?.path ?? null }])),
    }));
    // Screens the kit keeps for reference only (hidden: the captures with gaps) stay out.
    product = [
      ...Object.entries(prod.elements).map(([id, e]) => ({ file: e.file, label: cap(id.replace(/-/g, ' ')), about: e.about, kind: 'element' as const, dark: e.tone === 'dark' })),
      ...Object.entries(prod.screens).filter(([, s]) => !s.hidden).map(([id, s]) => ({ file: s.file, label: cap(id.replace(/-/g, ' ')), about: s.about, kind: 'screen' as const, dark: false })),
    ];
  }
  const backgrounds = BACKGROUNDS.map((k) => ({ key: k, label: cap(k.replace(/-/g, ' ')) }));
  const sections = [['logo', 'Logo'], ['colors', 'Colors'], ['type', 'Type'],
    ...(archy ? [['mascot', 'Mascot'], ['mascot-2d', '2D mascot'], ['illustrations', 'Illustrations'], ['product', 'Product'], ['backgrounds', 'Backgrounds']] : [])];

  return (
    <div className="max-w-6xl space-y-10">
      {/* The brand's type for the samples (the app itself is set in Inter). */}
      <link rel="stylesheet" href={kit.fontCss} />
      <PageHeader title="Brand" description={kit.intro}>
        <nav className="flex flex-wrap gap-1">
          {sections.map(([id, label]) => (
            <a key={id} href={`#${id}`} className="h-7 rounded-full bg-foreground/[0.05] px-3 text-[12px] leading-7 text-foreground/65 hover:text-foreground">{label}</a>
          ))}
        </nav>
      </PageHeader>

      <section id="logo" className="scroll-mt-6 space-y-4">
        <div className="flex items-end justify-between gap-4">
          <Heading title="Logo" note={kit.logoNote} />
          <a href={`/api/brand/logos?brand=${brand}`} download className="flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-3 text-[13px] font-medium hover:bg-foreground/[0.04]">
            <HugeiconsIcon icon={Download04Icon} className="size-4" strokeWidth={1.8} /> Download all
          </a>
        </div>
        <div className={`grid gap-3 sm:grid-cols-2 ${archy ? '' : 'lg:grid-cols-3'}`}>
          {logos.map((l) => <LogoTile key={`${l.kind}-${l.color}`} logo={l} />)}
        </div>
      </section>

      <section id="colors" className="scroll-mt-6 space-y-4">
        <Heading title="Colors" note="Click a color to copy it." />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {kit.colors.map((c) => <SwatchTile key={c.hex + c.name} swatch={c} />)}
        </div>
      </section>

      <section id="type" className="scroll-mt-6 space-y-4">
        <Heading title="Type" />
        <div className="grid gap-3 sm:grid-cols-2">
          {kit.fonts.map((f) => (
            <div key={f.name} className="flex flex-col justify-between gap-6 rounded-lg border p-5">
              <div className="space-y-3">
                <p className="text-[44px] leading-none" style={{ fontFamily: f.family, fontWeight: 600, letterSpacing: '-0.02em' }}>{f.name}</p>
                <p className="text-[18px] leading-snug" style={{ fontFamily: f.family, fontWeight: f.weight }}>{f.sample}</p>
              </div>
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="text-[13px] font-medium">{f.role}</p>
                  <p className="text-[12px] text-foreground/50">{f.weights}</p>
                  {f.note && <p className="mt-1 text-[12px] text-foreground/45">{f.note}</p>}
                </div>
                <a href={f.href} target="_blank" rel="noopener noreferrer" className="flex h-8 shrink-0 items-center rounded-md bg-foreground/[0.05] px-3 text-[13px] font-medium text-foreground/80 hover:bg-foreground/[0.09]">
                  {f.cta}
                </a>
              </div>
            </div>
          ))}
        </div>
      </section>

      {archy && (
        <>
          <section id="mascot" className="scroll-mt-6 space-y-4">
            <Heading title="Mascot" note="Pick the background he goes on: his antenna and edges change with it." />
            <MascotSection items={mascot} />
          </section>
          <section id="mascot-2d" className="scroll-mt-6 space-y-4">
            <Heading title="2D mascot" note={`${figures.length} renders, each made for its background.`} />
            <Mascot2DSection figures={figures} />
          </section>
          <section id="illustrations" className="scroll-mt-6 space-y-4">
            <Heading title="Illustrations" note="On dark backgrounds, people get white hair. Never straight on Royal." />
            <IllustrationSection items={illustrations} />
          </section>
          <section id="product" className="scroll-mt-6 space-y-4">
            <Heading title="Product" note="Real pieces of Archy, never redrawn. The names and numbers in them are sample data." />
            <ProductSection items={product} />
          </section>
          <section id="backgrounds" className="scroll-mt-6 space-y-4">
            <Heading title="Backgrounds" />
            <BackgroundSection names={backgrounds} />
          </section>
        </>
      )}
    </div>
  );
}
