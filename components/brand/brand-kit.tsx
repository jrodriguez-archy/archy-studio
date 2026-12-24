'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { HugeiconsIcon } from '@hugeicons/react';
import { Copy01Icon, Download04Icon } from '@hugeicons/core-free-icons';

// Brand: the brand's pieces to download and use anywhere (lib/brand-files.ts draws the logo files).

export type LogoCard = { brand: string; kind: string; kindLabel: string; color: string; colorLabel: string; on: string; preview: string; grounds: { key: string; hex: string }[] };
export type Swatch = { name: string; hex: string; use: string };

const SIZES = [512, 1024, 2048, 4096];
const GROUND_LABEL: Record<string, string> = { white: 'White', navy: 'Navy', royal: 'Royal', cream: 'Cream', red: 'Red', dark: 'Dark', startup: 'Startup', acquisition: 'Acquisition' };

export function Seg<T extends string | number>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex h-7 items-center rounded-[5px] bg-foreground/[0.05] p-0.5">
      {options.map((o) => (
        <button key={String(o.value)} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
          className={`flex h-6 items-center rounded-[4px] px-2 text-[12px] transition-colors ${value === o.value ? 'bg-background font-medium text-foreground shadow-[0_0_0_1px_rgba(0,0,0,0.06),0_1px_2px_rgba(0,0,0,0.04)]' : 'text-foreground/55 hover:text-foreground'}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function LogoTile({ logo }: { logo: LogoCard }) {
  const [format, setFormat] = useState<'svg' | 'png' | 'jpg'>('svg');
  const [size, setSize] = useState(2048);
  const [ground, setGround] = useState(logo.grounds[0].key);
  const bg = format === 'jpg' ? logo.grounds.find((g) => g.key === ground)!.hex : logo.grounds[0].hex;
  const params = new URLSearchParams({ brand: logo.brand, kind: logo.kind, color: logo.color, format, ...(format !== 'svg' ? { size: String(size) } : {}), ...(format === 'jpg' ? { ground } : {}) });
  return (
    <div className="overflow-hidden rounded-lg border">
      <div className="flex h-40 items-center justify-center" style={{ background: bg }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logo.preview} alt={`${logo.kindLabel}, ${logo.colorLabel}`} className={logo.kind === 'symbol' ? 'h-16' : logo.kind === 'lockup' ? 'h-16' : 'h-14'} />
      </div>
      <div className="space-y-3 p-3">
        <div>
          <p className="text-[14px] font-medium">{logo.kindLabel} · {logo.colorLabel}</p>
          <p className="text-[12px] text-foreground/50">{logo.on}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Seg label="Format" value={format} onChange={setFormat} options={[{ value: 'svg', label: 'SVG' }, { value: 'png', label: 'PNG' }, { value: 'jpg', label: 'JPG' }]} />
          {format !== 'svg' && <Seg label="Size" value={size} onChange={setSize} options={SIZES.map((s) => ({ value: s, label: `${s}` }))} />}
          {format === 'jpg' && logo.grounds.length > 1 && (
            <Seg label="Background" value={ground} onChange={setGround} options={logo.grounds.map((g) => ({ value: g.key, label: GROUND_LABEL[g.key] ?? g.key }))} />
          )}
        </div>
        <a href={`/api/brand/logo?${params}`} download
          className="flex h-8 items-center justify-center gap-1.5 rounded-md bg-foreground/[0.05] text-[13px] font-medium text-foreground/80 hover:bg-foreground/[0.09] hover:text-foreground">
          <HugeiconsIcon icon={Download04Icon} className="size-4" strokeWidth={1.8} /> Download
        </a>
      </div>
    </div>
  );
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ');

export function SwatchTile({ swatch }: { swatch: Swatch }) {
  const copy = (text: string) => { navigator.clipboard.writeText(text).then(() => toast.success(`Copied ${text}`), () => toast.error('Could not copy.')); };
  const light = swatch.hex.toUpperCase() === '#FFFFFF';
  return (
    <div className="overflow-hidden rounded-lg border">
      <button type="button" onClick={() => copy(swatch.hex)} title="Copy HEX" className={`block h-20 w-full ${light ? 'border-b' : ''}`} style={{ background: swatch.hex }} />
      <div className="space-y-1 p-3">
        <p className="text-[13px] font-medium">{swatch.name}</p>
        {[['HEX', swatch.hex], ['RGB', rgb(swatch.hex)]].map(([k, v]) => (
          <button key={k} type="button" onClick={() => copy(v)} className="group flex w-full items-center gap-1.5 text-left text-[12px] tabular-nums text-foreground/60 hover:text-foreground">
            <span className="w-8 text-foreground/35">{k}</span>{v}
            <HugeiconsIcon icon={Copy01Icon} className="ml-auto size-3 opacity-0 group-hover:opacity-60" strokeWidth={1.8} />
          </button>
        ))}
        <p className="pt-1 text-[12px] leading-snug text-foreground/45">{swatch.use}</p>
      </div>
    </div>
  );
}
