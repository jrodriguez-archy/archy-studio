'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { HugeiconsIcon } from '@hugeicons/react';
import { ImageUploadIcon, InformationCircleIcon, Search01Icon } from '@hugeicons/core-free-icons';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { shrinkImage } from '@/lib/shrink-image';
import type { ArtOption, ArtOptions } from '@/lib/art-options';
import { LimitError, isLimit, showFailure, showLimit } from '@/components/limit-notice';

// The art slot's picker (Canvas): the graphic of this piece, chosen from what the slot accepts, each
// shown on the slot's ground as the design will draw it. Picking sets the slot; Studio draws it.

export type ArtContext = { template: string; design: string | null; theme: string | null; format: string; /** Explorations: the piece, whose HTML holds its graphics. */ piece?: string };
/** An image from Assets for an art slot: a picture, or an illustration made in Studio (with its register). */
export type ArtImage = { value: string; title: string; url: string; register?: string | null };

const GROUND: Record<string, string> = {
  navy: '#00004E', dark: '#00004E', royal: '#013DF5', blue: '#013DF5', sky: '#66BFFF', 'tint-300': '#66BFFF', primary: '#0000C9', 'deep-blue': '#0000C9',
  white: '#FFFFFF', light: '#FFFFFF', ice: '#E6F4FF', mist: '#F3F9FF', pale: '#E6F4FF',
};
export const groundColor = (g: string) => GROUND[g] ?? '#013DF5';

/** The picture a filled art slot shows now (its resolved value), for a thumbnail. */
export function artPreview(resolved: string | null | undefined): { url?: string; svg?: string } | null {
  if (!resolved) return null;
  try {
    const a = JSON.parse(resolved) as { kind: string; url?: string; svg?: string };
    return a.kind === 'svg' ? { svg: a.svg } : a.url ? { url: a.url } : null;
  } catch { return null; }
}

type Tab = 'illustration' | 'mascot' | 'mascot-2d' | 'image';
const TAB_LABEL: Record<Tab, string> = { illustration: 'Illustrations', mascot: 'Mascot', 'mascot-2d': '2D mascot', image: 'Images' };
const REGISTER_LABEL: Record<string, string> = { sticker: 'Stickers', ink: 'Ink', fine: 'Fine' };

export function ArtPicker({ ctx, slot, value, resolved, own, images, onPick, onRefresh }: {
  ctx: ArtContext; slot: string; value: string | null; resolved: string | null;
  /** The picture the design draws there now (its own graphic, while nothing is chosen). */
  own?: { url?: string; svg?: string } | null;
  images: ArtImage[]; onPick: (v: string | null) => void;
  /** Draw the design again with the same value (a shape of it was just made). */
  onRefresh?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<ArtOptions | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab | null>(null);
  const [q, setQ] = useState('');
  const [register, setRegister] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const key = `${ctx.template}|${ctx.design}|${ctx.theme}|${ctx.format}|${ctx.piece}|${slot}|${reload}`;

  useEffect(() => {
    let stale = false;
    setOptions(null); setError(null);
    const params = new URLSearchParams({ template: ctx.template, format: ctx.format, slot, ...(ctx.design ? { design: ctx.design } : {}), ...(ctx.theme ? { theme: ctx.theme } : {}), ...(ctx.piece ? { piece: ctx.piece } : {}) });
    fetch(`/api/canvas/art?${params}`).then(async (r) => {
      const data = await r.json();
      if (stale) return;
      if (!r.ok) setError(data.error ?? 'Could not load the options.'); else setOptions(data);
    }).catch(() => { if (!stale) setError('Could not reach Studio.'); });
    return () => { stale = true; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const tabs = useMemo(() => {
    if (!options) return [] as Tab[];
    // Illustrations first, unless the ground refuses them (Royal): then they come last.
    const order: Tab[] = options.illustrationNote ? ['mascot-2d', 'mascot', 'image', 'illustration'] : ['illustration', 'mascot-2d', 'mascot', 'image'];
    return order.filter((t) => options.accepts.includes(t));
  }, [options]);
  // Open on the kind shown now (an illustration opens Illustrations).
  const current: Tab | null = value ? (value.startsWith('illustration:') ? 'illustration' : value.startsWith('mascot-2d:') ? 'mascot-2d' : value.startsWith('mascot:') ? 'mascot' : 'image') : null;
  const shown = tab && tabs.includes(tab) ? tab : current && tabs.includes(current) ? current : tabs[0] ?? null;

  const bg = groundColor(options?.ground ?? 'royal');
  const now = artPreview(resolved) ?? own ?? null;
  const made = images.filter((i) => i.register !== undefined);
  const plain = images.filter((i) => i.register === undefined);

  const illustrations = useMemo(() => {
    if (!options) return [];
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return options.illustrations.filter((i) => (!register || i.register === register) && words.every((w) => `${i.label} ${i.about ?? ''}`.toLowerCase().includes(w)));
  }, [options, q, register]);
  const madeHere = made.filter((m) => (!register || m.register === register) && (!options?.registers.length || !m.register || options.registers.includes(m.register as never)) && (!q || m.title.toLowerCase().includes(q.toLowerCase())));

  const pick = (v: string | null) => { onPick(v); setOpen(false); };

  return (
    <div className="space-y-2">
      <div className="flex h-24 w-full items-center justify-center overflow-hidden rounded-md ring-1 ring-foreground/[0.06]" style={{ backgroundColor: bg }}>
        {now?.url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={now.url} alt="" className="h-full w-full object-contain p-2" />
        ) : now?.svg ? (
          <span className="flex h-full w-full items-center justify-center p-2 [&>svg]:h-full [&>svg]:w-auto" dangerouslySetInnerHTML={{ __html: now.svg }} />
        ) : (
          <span className="text-[11px] text-white/70 mix-blend-difference">The design&rsquo;s own</span>
        )}
      </div>
      {options?.shape && value && (
        <MakeShape option={options.illustrations.find((o) => o.value === value)} shape={options.shape}
          onMade={() => { setReload((n) => n + 1); onRefresh?.(); }} />
      )}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger className="flex h-7 w-full items-center justify-center rounded-md bg-foreground/[0.05] font-medium text-foreground/80 hover:bg-foreground/[0.09] hover:text-foreground">
          Change
        </PopoverTrigger>
        <PopoverContent align="end" side="left" className="w-[340px] p-2">
          {error && <p className="px-1 py-4 text-center text-[12px] text-foreground/50">{error}</p>}
          {!options && !error && <p className="px-1 py-4 text-center text-[12px] text-foreground/40">Loading…</p>}
          {options && (
            <div className="space-y-2">
              {tabs.length > 1 && (
                <div className="flex gap-1">
                  {tabs.map((t) => (
                    <button key={t} type="button" onClick={() => setTab(t)}
                      className={`h-6 flex-1 rounded-md text-[11px] ${shown === t ? 'bg-[#E6F4FF] font-medium text-primary' : 'text-foreground/60 hover:bg-foreground/[0.04]'}`}>
                      {TAB_LABEL[t]}
                    </button>
                  ))}
                </div>
              )}

              {shown === 'illustration' && (options.illustrationNote ? (
                <p className="px-1 py-3 text-[12px] text-foreground/60">Illustrations don&rsquo;t go on Royal. Use this design&rsquo;s White or Navy theme.</p>
              ) : (
                <>
                  <label className="flex h-7 items-center gap-1.5 rounded-md bg-foreground/[0.04] px-2 focus-within:ring-1 focus-within:ring-primary/40">
                    <HugeiconsIcon icon={Search01Icon} className="size-3.5 text-foreground/40" />
                    <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search (bowling, front desk, toast…)" className="w-full bg-transparent text-[12px] outline-none" />
                  </label>
                  {options.registers.length > 1 && (
                    <div className="flex gap-1">
                      {[null, ...options.registers].map((r) => (
                        <button key={r ?? 'all'} type="button" onClick={() => setRegister(r)}
                          className={`h-5 rounded px-2 text-[11px] ${register === r ? 'bg-foreground/[0.08] text-foreground' : 'text-foreground/50 hover:text-foreground'}`}>
                          {r ? REGISTER_LABEL[r] ?? r : 'All'}
                        </button>
                      ))}
                    </div>
                  )}
                  <Grid>
                    {madeHere.map((m) => <Tile key={m.value} title={m.title} bg={bg} active={value === m.value} onClick={() => pick(m.value)}><Img src={m.url} /></Tile>)}
                    {illustrations.map((o) => <OptionTile key={o.value} o={o} bg={bg} active={value === o.value} shape={options.shape} onClick={() => pick(o.value)} />)}
                  </Grid>
                  {!illustrations.length && !madeHere.length && <p className="px-1 py-3 text-center text-[12px] text-foreground/40">Nothing for &ldquo;{q}&rdquo;.</p>}
                </>
              ))}

              {shown === 'mascot-2d' && (
                <Grid>{options.mascot2d.map((o) => <OptionTile key={o.value} o={o} bg={bg} active={value === o.value} onClick={() => pick(o.value)} />)}</Grid>
              )}

              {shown === 'mascot' && (
                <Grid>{options.mascot.map((o) => <OptionTile key={o.value} o={o} bg={bg} active={value === o.value} onClick={() => pick(o.value)} />)}</Grid>
              )}

              {shown === 'image' && <Images images={plain} bg={bg} value={value} onPick={pick} />}

              {value && (
                <button type="button" onClick={() => pick(null)} className="flex h-7 w-full items-center justify-center rounded-md text-foreground/60 hover:bg-foreground/[0.05] hover:text-foreground">
                  Back to the design&rsquo;s own
                </button>
              )}
            </div>
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}

function Grid({ children }: { children: React.ReactNode }) {
  return <div className="grid max-h-72 grid-cols-3 gap-1.5 overflow-y-auto [scrollbar-width:thin]">{children}</div>;
}

function Tile({ title, bg, active, onClick, children }: { title: string; bg: string; active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" title={title} onClick={onClick} style={{ backgroundColor: bg }}
      className={`relative flex aspect-square items-center justify-center overflow-hidden rounded-md p-1.5 ring-1 hover:ring-2 hover:ring-primary ${active ? 'ring-2 ring-primary' : 'ring-foreground/[0.08]'}`}>
      {children}
    </button>
  );
}

// eslint-disable-next-line @next/next/no-img-element
const Img = ({ src }: { src: string }) => <img src={src} alt="" loading="lazy" className="h-full w-full object-contain" />;

function OptionTile({ o, bg, active, shape, onClick }: { o: ArtOption; bg: string; active: boolean; shape?: string | null; onClick: () => void }) {
  const title = [o.label, o.about].filter(Boolean).join(': ') + (o.shaped === false ? ` (no ${shape} version yet: placed whole)` : '');
  return (
    <Tile title={title} bg={bg} active={active} onClick={onClick}>
      {o.thumb ? <Img src={o.thumb} /> : o.svg ? <span className="flex h-full w-full items-center justify-center [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: o.svg }} /> : null}
      {o.shaped === false && (
        <span className="absolute right-1 bottom-1 flex size-4 items-center justify-center rounded-full bg-white/90 text-foreground/60">
          <HugeiconsIcon icon={InformationCircleIcon} className="size-3" />
        </span>
      )}
    </Tile>
  );
}

function Images({ images, bg, value, onPick }: { images: ArtImage[]; bg: string; value: string | null; onPick: (v: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const upload = async (file: File) => {
    setBusy(true);
    try {
      const body = new FormData();
      body.set('file', await shrinkImage(file));
      const res = await fetch('/api/uploads', { method: 'POST', body });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Could not upload the image.');
      onPick(data.value);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };
  return (
    <div className="space-y-2">
      <button type="button" disabled={busy} onClick={() => input.current?.click()}
        className="flex h-7 w-full items-center justify-center gap-1.5 rounded-md bg-foreground/[0.05] text-foreground/80 hover:bg-foreground/[0.09] disabled:opacity-50">
        <HugeiconsIcon icon={ImageUploadIcon} className="size-3.5" /> {busy ? 'Uploading…' : 'Upload'}
      </button>
      {images.length > 0 && <Grid>{images.map((a) => <Tile key={a.value} title={a.title} bg={bg} active={value === a.value} onClick={() => onPick(a.value)}><Img src={a.url} /></Tile>)}</Grid>}
      <input ref={input} type="file" accept="image/png,image/webp,image/svg+xml" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
    </div>
  );
}

// A library scene with no version for this box's shape: made when the person asks (paid, about a minute),
// then kept for everyone. A first click asks what it costs (nothing is drawn); the second makes it.
function MakeShape({ option, shape, onMade }: { option?: ArtOption; shape: string; onMade: () => void }) {
  const [step, setStep] = useState<'idle' | 'asking' | 'confirm' | 'making'>('idle');
  const [calls, setCalls] = useState(0);
  const [left, setLeft] = useState<number | null>(null);
  if (!option?.canShape) return null;
  const call = async (dry: boolean) => {
    const r = await fetch('/api/canvas/art/shape', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: option.value, shape, dry }) });
    const data = await r.json();
    if (isLimit(r, data)) throw new LimitError(data.error);
    if (!r.ok) throw new Error(data.error ?? 'Could not reach Studio.');
    return data as { status: string; calls?: number; left?: number; reason?: string; note?: string };
  };
  const ask = async () => {
    setStep('asking');
    try {
      const a = await call(true);
      if (a.status === 'would-make') { setCalls(a.calls ?? 0); setLeft(a.left ?? null); setStep('confirm'); return; }
      if (a.status === 'limit') showLimit(a.reason ?? '');
      else if (a.status === 'exists') onMade(); else if (a.status === 'busy') toast('Someone is making it now. Try again in a minute.'); else if (a.reason) toast(a.reason);
    } catch (e) { showFailure(e); }
    setStep('idle');
  };
  const make = async () => {
    setStep('making');
    try {
      const a = await call(false);
      if (a.status === 'made' || a.status === 'exists') { toast.success(`The ${shape} version is ready.`, a.note ? { description: a.note } : undefined); onMade(); }
      else if (a.status === 'busy') toast('Someone is making it now. Try again in a minute.');
      else if (a.reason) toast(a.reason);
    } catch (e) { showFailure(e); }
    setStep('idle');
  };
  if (step === 'confirm') return (
    <div className="flex items-center gap-1.5 rounded-md bg-[#E6F4FF] px-2 py-1.5 text-[11px]">
      <span className="flex-1 text-foreground/70">Up to {calls} AI images{left != null ? ` · ${left} left today` : ''}</span>
      <button type="button" onClick={make} className="rounded bg-primary px-2 py-0.5 font-medium text-white">Make it</button>
      <button type="button" onClick={() => setStep('idle')} className="px-1 text-foreground/50 hover:text-foreground">Cancel</button>
    </div>
  );
  return (
    <button type="button" disabled={step !== 'idle'} onClick={ask} title={`This scene has no ${shape} version yet: it is placed whole.`}
      className="flex h-7 w-full items-center justify-center rounded-md ring-1 ring-primary/30 text-[12px] font-medium text-primary hover:bg-[#E6F4FF] disabled:opacity-60">
      {step === 'making' ? 'Drawing… about a minute' : step === 'asking' ? '…' : `Make a ${shape} version`}
    </button>
  );
}
