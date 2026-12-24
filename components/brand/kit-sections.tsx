'use client';

import { useMemo, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Download04Icon, Search01Icon } from '@hugeicons/core-free-icons';
import { Seg } from './brand-kit';

// Brand › Mascot, 2D mascot, Illustrations, Backgrounds. Each section has one options bar (background,
// format, size) and simple tiles with their download; the files are drawn or converted when asked
// (/api/brand/mascot, /api/brand/file).

const thumb = (p: string) => `/api/canvas/art/thumb?p=${encodeURIComponent(p)}`;
const GROUND_HEX: Record<string, string> = { white: '#FFFFFF', ice: '#E6F4FF', royal: '#013DF5', navy: '#00004E' };
const GROUND_OPTIONS = [{ value: 'white', label: 'White' }, { value: 'ice', label: 'Ice' }, { value: 'royal', label: 'Royal' }, { value: 'navy', label: 'Navy' }];
const SIZE_OPTIONS = [512, 1024, 2048, 4096].map((s) => ({ value: s, label: String(s) }));

function Bar({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg bg-foreground/[0.03] px-3 py-2">{children}</div>;
}
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="flex items-center gap-2"><span className="text-[12px] text-foreground/45">{label}</span>{children}</div>;
}
function Tile({ bg, img, contain = true, wide = false, label, href }: { bg: string; img: string; contain?: boolean; wide?: boolean; label: string; href: string }) {
  return (
    <div className="group overflow-hidden rounded-lg border">
      <div className={`relative flex items-center justify-center ${wide ? 'aspect-[16/10]' : 'aspect-square'}`} style={{ background: bg }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={img} alt={label} loading="lazy" className={contain ? (wide ? 'max-h-[86%] max-w-[90%] object-contain' : 'max-h-[78%] max-w-[78%] object-contain') : 'h-full w-full object-cover'} />
        <a href={href} download title="Download" aria-label={`Download ${label}`}
          className="absolute right-2 bottom-2 flex size-8 items-center justify-center rounded-md bg-background/95 text-foreground/70 opacity-0 shadow-sm ring-1 ring-foreground/10 transition-opacity group-hover:opacity-100 hover:text-foreground focus:opacity-100">
          <HugeiconsIcon icon={Download04Icon} className="size-4" strokeWidth={1.8} />
        </a>
      </div>
      <p className="truncate px-2.5 py-2 text-[12px] text-foreground/70">{label}</p>
    </div>
  );
}
function More({ shown, total, onMore }: { shown: number; total: number; onMore: () => void }) {
  if (shown >= total) return null;
  return (
    <button type="button" onClick={onMore} className="mx-auto flex h-8 items-center rounded-md border px-4 text-[13px] text-foreground/70 hover:bg-foreground/[0.04]">
      Show more ({total - shown})
    </button>
  );
}
function Chips({ value, options, onChange }: { value: string; options: { value: string; label: string }[]; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1">
      {options.map((o) => (
        <button key={o.value} type="button" onClick={() => onChange(o.value)}
          className={`h-7 rounded-full px-3 text-[12px] ${value === o.value ? 'bg-foreground text-background' : 'bg-foreground/[0.05] text-foreground/60 hover:text-foreground'}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ---- The flat mascot ----
export type MascotItem = { key: string; label: string; group: string; params: Record<string, string> };

export function MascotSection({ items }: { items: MascotItem[] }) {
  const [ground, setGround] = useState('white');
  const [format, setFormat] = useState<'svg' | 'png' | 'jpg'>('png');
  const [size, setSize] = useState(2048);
  const groups = [...new Set(items.map((i) => i.group))];
  const url = (i: MascotItem, view = false) => `/api/brand/mascot?${new URLSearchParams({ ...i.params, ground, format: view ? 'svg' : format, ...(view ? { view: '1' } : format !== 'svg' ? { size: String(size) } : {}) })}`;
  return (
    <div className="space-y-4">
      <Bar>
        <Field label="For"><Seg label="Background" value={ground} onChange={setGround} options={GROUND_OPTIONS} /></Field>
        <Field label="Format"><Seg label="Format" value={format} onChange={setFormat} options={[{ value: 'png', label: 'PNG' }, { value: 'svg', label: 'SVG' }, { value: 'jpg', label: 'JPG' }]} /></Field>
        {format !== 'svg' && <Field label="Size"><Seg label="Size" value={size} onChange={setSize} options={SIZE_OPTIONS} /></Field>}
      </Bar>
      {groups.map((g) => (
        <div key={g} className="space-y-2">
          <p className="text-[12px] text-foreground/50">{g}</p>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {items.filter((i) => i.group === g).map((i) => <Tile key={i.key} bg={GROUND_HEX[ground]} img={url(i, true)} label={i.label} href={url(i)} />)}
          </div>
        </div>
      ))}
    </div>
  );
}

// ---- The 2D mascot (Blender renders) ----
export type Figure2D = { id: string; group: 'body' | 'expr' | 'head'; label: string };
const RENDER: Record<string, string> = { white: 'plain', ice: 'shell', navy: 'navy', royal: 'royal' };

export function Mascot2DSection({ figures }: { figures: Figure2D[] }) {
  const [ground, setGround] = useState('white');
  const [format, setFormat] = useState<'png' | 'jpg' | 'webp'>('png');
  const [group, setGroup] = useState<string>('body');
  const [shown, setShown] = useState(24);
  const list = figures.filter((f) => f.group === group);
  const path = (f: Figure2D) => `kit/mascot2d/v3/${f.id}-${RENDER[ground]}.webp`;
  const href = (f: Figure2D) => `/api/brand/file?${new URLSearchParams({ src: path(f), format, name: `archy-2d-${f.id}-for-${ground}`, ...(format === 'jpg' ? { ground: GROUND_HEX[ground] } : {}) })}`;
  return (
    <div className="space-y-4">
      <Bar>
        <Field label="For"><Seg label="Background" value={ground} onChange={setGround} options={GROUND_OPTIONS} /></Field>
        <Field label="Format"><Seg label="Format" value={format} onChange={setFormat} options={[{ value: 'png', label: 'PNG' }, { value: 'jpg', label: 'JPG' }, { value: 'webp', label: 'WebP' }]} /></Field>
      </Bar>
      <Chips value={group} onChange={(v) => { setGroup(v); setShown(24); }} options={[
        { value: 'body', label: `Poses (${figures.filter((f) => f.group === 'body').length})` },
        { value: 'expr', label: `Faces (${figures.filter((f) => f.group === 'expr').length})` },
        { value: 'head', label: `Heads (${figures.filter((f) => f.group === 'head').length})` },
      ]} />
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        {list.slice(0, shown).map((f) => <Tile key={f.id} bg={GROUND_HEX[ground]} img={thumb(path(f))} label={f.label} href={href(f)} />)}
      </div>
      <More shown={shown} total={list.length} onMore={() => setShown((n) => n + 48)} />
    </div>
  );
}

// ---- Illustrations ----
export type IllustrationItem = { id: string; label: string; about: string; register: string; light: string; dark: string | null; shapes: Record<string, { light: string; dark: string | null }> };

export function IllustrationSection({ items }: { items: IllustrationItem[] }) {
  const [tone, setTone] = useState<'light' | 'dark'>('light');
  const [format, setFormat] = useState<'png' | 'jpg' | 'webp'>('png');
  const [register, setRegister] = useState('all');
  const [shape, setShape] = useState('regular');
  const [q, setQ] = useState('');
  const [shown, setShown] = useState(24);
  const list = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return items.filter((i) => (register === 'all' || i.register === register) && (shape === 'regular' || i.shapes[shape])
      && words.every((w) => `${i.label} ${i.about}`.toLowerCase().includes(w)));
  }, [items, register, shape, q]);
  const fileOf = (i: IllustrationItem) => {
    const f = shape === 'regular' ? { light: i.light, dark: i.dark } : i.shapes[shape];
    return tone === 'dark' ? f.dark ?? f.light : f.light;
  };
  const bg = tone === 'dark' ? '#00004E' : '#FFFFFF';
  const href = (i: IllustrationItem) => `/api/brand/file?${new URLSearchParams({ src: fileOf(i), format, name: `archy-illustration-${i.id}${shape === 'regular' ? '' : `-${shape}`}${tone === 'dark' ? '-dark' : ''}`, ...(format === 'jpg' ? { ground: bg } : {}) })}`;
  return (
    <div className="space-y-4">
      <Bar>
        <Field label="For"><Seg label="Background" value={tone} onChange={setTone} options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} /></Field>
        <Field label="Shape"><Seg label="Shape" value={shape} onChange={(v) => { setShape(v); setShown(24); }} options={[{ value: 'regular', label: 'As drawn' }, { value: 'wide', label: 'Wide' }, { value: 'tall', label: 'Tall' }]} /></Field>
        <Field label="Format"><Seg label="Format" value={format} onChange={setFormat} options={[{ value: 'png', label: 'PNG' }, { value: 'jpg', label: 'JPG' }, { value: 'webp', label: 'WebP' }]} /></Field>
      </Bar>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex h-8 w-64 items-center gap-2 rounded-md border px-2.5">
          <HugeiconsIcon icon={Search01Icon} className="size-4 text-foreground/40" strokeWidth={1.8} />
          <input value={q} onChange={(e) => { setQ(e.target.value); setShown(24); }} placeholder="Search (front desk, golf, toast…)" className="w-full bg-transparent text-[13px] outline-none" />
        </label>
        <Chips value={register} onChange={(v) => { setRegister(v); setShown(24); }} options={[{ value: 'all', label: 'All' }, { value: 'ink', label: 'Scenes' }, { value: 'sticker', label: 'Stickers' }, { value: 'fine', label: 'Wide scenes' }]} />
      </div>
      {list.length ? (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {list.slice(0, shown).map((i) => <Tile key={i.id} bg={bg} img={thumb(fileOf(i))} label={i.label} href={href(i)} />)}
        </div>
      ) : <p className="text-[13px] text-foreground/50">Nothing matches.</p>}
      <More shown={shown} total={list.length} onMore={() => setShown((n) => n + 48)} />
    </div>
  );
}

// ---- Backgrounds (the pixel gradients) ----
export function BackgroundSection({ names }: { names: { key: string; label: string }[] }) {
  const [format, setFormat] = useState<'png' | 'jpg'>('png');
  const [size, setSize] = useState(4000);
  const href = (k: string) => `/api/brand/file?${new URLSearchParams({ src: `texture:${k}`, format, ...(size < 4000 ? { size: String(size) } : {}) })}`;
  return (
    <div className="space-y-4">
      <Bar>
        <Field label="Format"><Seg label="Format" value={format} onChange={setFormat} options={[{ value: 'png', label: 'PNG' }, { value: 'jpg', label: 'JPG' }]} /></Field>
        <Field label="Size"><Seg label="Size" value={size} onChange={setSize} options={[1080, 2160, 4000].map((s) => ({ value: s, label: `${s} px` }))} /></Field>
      </Bar>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-9">
        {names.map((n) => <Tile key={n.key} bg="#F4F4F5" contain={false} img={`/api/brand/file?src=texture:${n.key}&format=webp&size=400&view=1`} label={n.label} href={href(n.key)} />)}
      </div>
    </div>
  );
}

// ---- The product: whole screens and the single pieces cut from them ----
export type ProductItem = { file: string; label: string; about: string; kind: 'screen' | 'element'; dark: boolean };

export function ProductSection({ items }: { items: ProductItem[] }) {
  const [kind, setKind] = useState<'element' | 'screen'>('element');
  const [format, setFormat] = useState<'png' | 'jpg' | 'webp'>('png');
  const [shown, setShown] = useState(24);
  const list = items.filter((i) => i.kind === kind);
  const href = (i: ProductItem) => `/api/brand/file?${new URLSearchParams({ src: `product:${i.file}`, format, ...(format === 'jpg' ? { ground: i.dark ? '#00004E' : '#FFFFFF' } : {}) })}`;
  return (
    <div className="space-y-4">
      <Bar>
        <Field label="Format"><Seg label="Format" value={format} onChange={setFormat} options={[{ value: 'png', label: 'PNG' }, { value: 'jpg', label: 'JPG' }, { value: 'webp', label: 'WebP' }]} /></Field>
      </Bar>
      <Chips value={kind} onChange={(v) => { setKind(v as 'element' | 'screen'); setShown(24); }} options={[
        { value: 'element', label: `Pieces (${items.filter((i) => i.kind === 'element').length})` },
        { value: 'screen', label: `Screens (${items.filter((i) => i.kind === 'screen').length})` },
      ]} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {list.slice(0, shown).map((i) => (
          <div key={i.file} title={i.about}>
            <Tile wide bg={i.dark ? '#00004E' : '#F3F9FF'} img={`/api/brand/file?src=product:${encodeURIComponent(i.file)}&format=webp&size=800&view=1`} label={i.label} href={href(i)} />
          </div>
        ))}
      </div>
      <More shown={shown} total={list.length} onMore={() => setShown((n) => n + 48)} />
    </div>
  );
}
