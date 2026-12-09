'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  AiMagicIcon, AlignBottomIcon, AlignHorizontalCenterIcon, AlignLeftIcon, AlignRightIcon, AlignTopIcon, AlignVerticalCenterIcon,
  ArrowDown01Icon, ArrowLeft01Icon, ArrowRight01Icon, ArrowTurnBackwardIcon, ArrowUp01Icon, ArrowUpRight01Icon, Delete02Icon, ImageUploadIcon, LockIcon, Tick02Icon, ViewIcon, ViewOffSlashIcon,
} from '@hugeicons/core-free-icons';
import { toast } from 'sonner';
import { shrinkImage } from '@/lib/shrink-image';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Slider } from '@/components/ui/slider';
import { Textarea } from '@/components/ui/textarea';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { Crop, Edits, NodeEdit, Preset } from '@/lib/canvas-shared';
import { IconPicker } from './icon-picker';
import { ArtPicker, type ArtContext, type ArtImage } from './art-picker';
import { startReframe } from './stage';
import type { Comp, LayerInfo, Token } from './model';

export type SlotMeta = { type: 'text' | 'image' | 'logo' | 'art' | 'icon'; optional: boolean; fontSize?: { min: number; max: number } };
/** An image from the team's Assets, offered when replacing a photo. */
export type LibraryItem = { value: string; title: string; url: string };
export type Align = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';

const WEIGHTS = [[400, 'Regular'], [500, 'Medium'], [600, 'Semibold'], [700, 'Bold']] as const;
const KIND_LABEL: Record<Comp['kind'], string> = {
  text: 'Text', button: 'Button', icon: 'Icon', photo: 'Photo', partner: 'Logo', archy: 'Brand logo', group: 'Group',
  tag: 'Tag', line: 'Line', decoration: 'Decoration', background: 'Background',
};

type Props = {
  comp: Comp;
  /** Where Align puts it ("Content", "the safe area"…). */
  alignIn?: string;
  preset?: Preset;
  onPreset: (p: Preset) => void;
  /** Archy's recolor looks (Dark, Blue, Ice, Light); off on other brands' designs. */
  recolor?: boolean;
  info: (id?: string) => LayerInfo | null;
  edits: Edits;
  slots: Record<string, string | null>;
  slotMeta: Record<string, SlotMeta>;
  previews: Record<string, string | null>;
  tokens: Token[];
  library: LibraryItem[];
  onEdit: (id: string, e: NodeEdit, commit?: boolean) => void;
  onSlot: (name: string, value: string | null) => void;
  onReset: () => void;
  onAlign: (a: Align) => void;
  /** Essential to the design (copy or image from the brief that is not optional): it cannot be hidden. */
  essential?: boolean;
  /** The text's size as the design draws it: the simple Size moves within 85–125% of it. */
  designFontSize?: number;
  /** Designer controls (X, Y, W, H, opacity, layout, every weight) instead of the simple ones. */
  advanced: boolean;
  onAdvanced: (on: boolean) => void;
  /** "Generate content around": AI paints the empty part of a photo's frame (resolves when done). */
  onOutpaint?: (id: string) => Promise<void>;
  /** The framing that scales a photo from its frame's centre (null: keep its position as it is). */
  scaled?: (id: string, zoom: number) => Crop | null;
  /** The template, design, theme and format drawn: what an art slot offers depends on them. */
  artCtx?: ArtContext;
  /** Draw the design again with the same slots (a shape of its art was just made). */
  onArtRefresh?: () => void;
  /** The picture a layer draws now (an art slot's own graphic). */
  ownPicture?: (id: string) => { url?: string; svg?: string } | null;
  /** Images (and illustrations made in Studio) from Assets, for an art slot. */
  artImages?: ArtImage[];
};

const NUDGE = 8;

// Right column: what the selected component lets you change, inside the brand (palette colours, the
// template's weights, sizes within the slot's limits).
export function PropertiesPanel({ comp, alignIn, preset, onPreset, recolor = true, info, edits, slots, slotMeta, previews, tokens, library, onEdit, onSlot, onReset, onAlign, essential, designFontSize, advanced, onAdvanced, onOutpaint, scaled, artCtx, artImages = [], onArtRefresh, ownPicture }: Props) {
  const edit = edits[comp.id];
  const [extending, setExtending] = useState(false);
  const box = edit?.box ?? {};
  const me = info(comp.id);
  const edited = [comp.id, comp.textId, comp.iconId].some((id) => id && edits[id] && Object.keys(edits[id]).length);
  const slot = comp.slot ? { value: slots[comp.slot] ?? null, meta: slotMeta[comp.slot], preview: previews[comp.slot] ?? null } : null;
  const movable = comp.kind !== 'background';
  const nudge = (dx: number, dy: number) => onEdit(comp.id, { box: { dx: (box.dx ?? 0) + dx, dy: (box.dy ?? 0) + dy } });
  const more = <AdvancedToggle on={advanced} onChange={onAdvanced} />;

  if (comp.kind === 'archy') {
    return (
      <Panel comp={comp} onReset={edited ? onReset : undefined}>
        <div className="flex gap-2.5 rounded-md bg-foreground/[0.04] p-3 text-foreground/60">
          <HugeiconsIcon icon={LockIcon} className="mt-px size-4 shrink-0 text-foreground/50" strokeWidth={1.6} />
          <p>The drawing and its colour are the brand’s. You can move it and scale it{recolor ? '; it turns white or Archy blue with the recolor' : ''}.</p>
        </div>
        <Section title="Position">
          {advanced ? (
            <>
              <AlignRow alignIn={alignIn} onAlign={onAlign} />
              <div className="grid grid-cols-2 gap-2">
                <NumberField label="X" value={box.dx ?? 0} onChange={(v, c) => onEdit(comp.id, { box: { dx: v } }, c)} />
                <NumberField label="Y" value={box.dy ?? 0} onChange={(v, c) => onEdit(comp.id, { box: { dy: v } }, c)} />
              </div>
            </>
          ) : <MoveRow onNudge={nudge} onCenter={() => onAlign('center')} />}
          <Row label="Scale">
            <SliderField value={Math.round((box.scale ?? 1) * 100)} min={30} max={300} suffix="%" onChange={(v, commit) => onEdit(comp.id, { box: { scale: v / 100 } }, commit)} />
          </Row>
        </Section>
        {more}
      </Panel>
    );
  }

  return (
    <Panel comp={comp} onReset={edited ? onReset : undefined}>
      {comp.kind === 'text' && me && (
        <TextControls id={comp.id} info={me} edit={edit} tokens={tokens} slot={slot} advanced={advanced} designFontSize={designFontSize}
          onText={(t) => (comp.slot ? onSlot(comp.slot, t) : onEdit(comp.id, { text: t, html: undefined }))} onEdit={(e, c) => onEdit(comp.id, e, c)} />
      )}

      {comp.kind === 'button' && (
        <>
          {comp.textId && (
            <Section title="Label">
              <TextField
                value={comp.textSlot ? slots[comp.textSlot] ?? '' : edits[comp.textId]?.text ?? info(comp.textId)?.text ?? ''}
                onCommit={(t) => (comp.textSlot ? onSlot(comp.textSlot, t) : onEdit(comp.textId!, { text: t, html: undefined }))}
                optional={comp.textSlot ? slotMeta[comp.textSlot]?.optional : false}
              />
              <Row label="Text"><ColorField tokens={tokens} current={info(comp.textId)?.color ?? ''} onPick={(v) => onEdit(comp.textId!, { style: { color: v } })} /></Row>
            </Section>
          )}
          <Section title="Button">
            <Row label="Fill"><ColorField tokens={tokens} current={me?.backgroundColor ?? ''} onPick={(v) => onEdit(comp.id, { style: { backgroundColor: v } })} /></Row>
          </Section>
          {comp.iconId && (
            <Section title="Icon">
              <IconPicker current={edits[comp.iconId]?.icon} onPick={(name) => onEdit(comp.iconId!, { icon: name })} />
              <Row label="Colour"><ColorField tokens={tokens} current={info(comp.iconId)?.color ?? ''} onPick={(v) => onEdit(comp.iconId!, { style: { color: v } })} /></Row>
              <Toggle hidden={!!edits[comp.iconId]?.hidden} label="icon" onToggle={() => onEdit(comp.iconId!, { hidden: !edits[comp.iconId!]?.hidden })} />
            </Section>
          )}
        </>
      )}

      {comp.kind === 'decoration' && comp.slot && slot?.meta?.type === 'art' && artCtx && (
        <Section title="Graphic">
          <ArtPicker ctx={artCtx} slot={comp.slot} value={slot.value} resolved={slot.preview} own={ownPicture?.(comp.id) ?? (me?.image ? { url: me.image } : null)} images={artImages} onPick={(v) => onSlot(comp.slot!, v)} onRefresh={onArtRefresh} />
        </Section>
      )}

      {comp.kind === 'icon' && (
        <Section title="Icon">
          <IconPicker current={edit?.icon} onPick={(name) => onEdit(comp.id, { icon: name })} />
          <Row label="Colour"><ColorField tokens={tokens} current={me?.color ?? ''} onPick={(v) => onEdit(comp.id, { style: { color: v } })} /></Row>
        </Section>
      )}

      {(comp.kind === 'photo' || comp.kind === 'partner') && (
        <Section title={comp.kind === 'partner' ? 'Logo' : 'Photo'}>
          <ImagePicker kind={comp.kind} preview={slot?.preview ?? (comp.slot ? null : me?.image ?? null)} library={comp.kind === 'partner' ? [] : library}
            onPick={(v) => (comp.slot ? onSlot(comp.slot, v) : onEdit(comp.id, { image: v }))} />
          {slot?.meta?.optional && slot.value && (
            <button type="button" onClick={() => onSlot(comp.slot!, null)} className="flex h-7 w-full items-center justify-center gap-1.5 rounded-md text-foreground/60 hover:bg-foreground/[0.05] hover:text-foreground">
              <HugeiconsIcon icon={Delete02Icon} className="size-3.5" /> Remove {comp.kind === 'partner' ? 'logo' : 'photo'}
            </button>
          )}
          {comp.kind === 'photo' && me?.crop && (
            <>
              {/* Reframe: the photo moves and zooms inside its frame; the frame stays where it is. */}
              <button type="button" onClick={() => startReframe(comp.id)} title="Or double-click the photo"
                className="flex h-7 w-full items-center justify-center rounded-md bg-foreground/[0.05] font-medium text-foreground/80 hover:bg-foreground/[0.08] hover:text-foreground">
                Reframe
              </button>
              {/* Scale: the photo grows or shrinks inside its frame; the frame keeps the template's size. */}
              <Row label="Scale">
                <SliderField value={Math.round(me.crop.zoom * 100)} min={20} max={400} suffix="%"
                  onChange={(v, commit) => onEdit(comp.id, { crop: scaled?.(comp.id, v / 100) ?? { ...me.crop!, zoom: v / 100 } }, commit)} />
              </Row>
              {edit?.crop && (
                <button type="button" onClick={() => onEdit(comp.id, { crop: undefined })} className="flex h-7 w-full items-center justify-center rounded-md text-foreground/60 hover:bg-foreground/[0.05] hover:text-foreground">
                  Reset framing
                </button>
              )}
              {/* Smaller than its frame: AI paints the rest of the scene so the photo fills the frame again. */}
              {onOutpaint && me.crop.zoom < 0.999 && (
                <button type="button" disabled={extending}
                  onClick={async () => { setExtending(true); try { await onOutpaint(comp.id); } finally { setExtending(false); } }}
                  title="AI fills the empty part of the frame, matching the photo"
                  className="flex h-7 w-full items-center justify-center gap-1.5 rounded-md bg-foreground/[0.05] font-medium text-foreground/80 hover:bg-foreground/[0.08] hover:text-foreground disabled:pointer-events-none disabled:opacity-60">
                  <HugeiconsIcon icon={AiMagicIcon} className={`size-3.5 ${extending ? 'animate-pulse' : ''}`} />
                  {extending ? 'Generating…' : 'Generate content around'}
                </button>
              )}
            </>
          )}
          {/* A photo that cannot be reframed scales as a layer; one scaled that way before can still come back. */}
          {comp.kind === 'photo' && (!me?.crop || (box.scale ?? 1) !== 1) && (
            <Row label={me?.crop ? 'Layer scale' : 'Scale'}>
              <SliderField value={Math.round((box.scale ?? 1) * 100)} min={50} max={250} suffix="%" onChange={(v, commit) => onEdit(comp.id, { box: { scale: v / 100 } }, commit)} />
            </Row>
          )}
        </Section>
      )}

      {comp.kind === 'background' && recolor && (
        <Section title="Recolor">
          <div className="grid grid-cols-4 gap-1">
            {PRESETS.map(([key, label, swatch]) => (
              <button key={key} type="button" onClick={() => onPreset(key)}
                className={`flex flex-col items-center gap-1 rounded-md p-1 ring-1 transition-colors ${preset === key ? 'bg-[#E6F4FF] ring-primary/50' : 'ring-foreground/10 hover:bg-foreground/[0.03]'}`}>
                <span className="flex h-7 w-full items-center justify-center rounded-[4px] text-[11px] font-semibold" style={swatch}>Aa</span>
                <span className={`text-[11px] ${preset === key ? 'font-medium text-primary' : 'text-foreground/70'}`}>{label}</span>
              </button>
            ))}
          </div>
          <p className="text-foreground/40">Texts, buttons, lines, icons and the Archy logo follow the recolor.</p>
        </Section>
      )}

      {(comp.kind === 'tag' || comp.kind === 'line' || comp.kind === 'background') && (
        <Section title={comp.kind === 'background' ? 'Fill' : 'Colour'}>
          <ColorField tokens={tokens} current={me?.backgroundColor ?? ''} onPick={(v) => onEdit(comp.id, { style: { backgroundColor: v } })} />
          {comp.kind === 'background' && edit?.style?.backgroundColor && (
            <button type="button" onClick={() => onEdit(comp.id, { style: { backgroundColor: undefined } })} className="text-[12px] text-foreground/50 underline-offset-4 hover:text-foreground hover:underline">
              Back to the original background
            </button>
          )}
        </Section>
      )}

      {advanced && me?.layout && (comp.kind === 'group' || comp.kind === 'tag' || comp.kind === 'button') && (
        <LayoutControls layout={me.layout} onEdit={(l, c) => onEdit(comp.id, { layout: l }, c)} />
      )}

      {movable && me && !advanced && (
        <Section title="Position">
          <MoveRow onNudge={nudge} onCenter={() => onAlign('center')} />
          {!essential && <Toggle hidden={!!edit?.hidden} label={KIND_LABEL[comp.kind].toLowerCase()} onToggle={() => onEdit(comp.id, { hidden: !edit?.hidden })} />}
        </Section>
      )}

      {movable && me && advanced && (
        <Section title="Position">
          <AlignRow alignIn={alignIn} onAlign={onAlign} />
          <div className="grid grid-cols-2 gap-2">
            <NumberField label="X" value={box.dx ?? 0} onChange={(v, c) => onEdit(comp.id, { box: { dx: v } }, c)} />
            <NumberField label="Y" value={box.dy ?? 0} onChange={(v, c) => onEdit(comp.id, { box: { dy: v } }, c)} />
            {comp.kind !== 'decoration' && (
              <>
                <NumberField label="W" value={box.width ?? me.width} min={4} onChange={(v, c) => onEdit(comp.id, { box: { width: v } }, c)} />
                {comp.kind === 'text' ? (
                  <label className="flex h-7 items-center gap-1.5 rounded-md bg-foreground/[0.04] px-2 text-foreground/45" title="A text's height follows its lines">
                    <span className="min-w-3">H</span> Auto
                  </label>
                ) : (
                  <NumberField label="H" value={box.height ?? me.height} min={4} onChange={(v, c) => onEdit(comp.id, { box: { height: v } }, c)} />
                )}
              </>
            )}
          </div>
          <Row label="Opacity">
            <SliderField value={Math.round((edit?.style?.opacity ?? me.opacity) * 100)} min={0} max={100} suffix="%" onChange={(v, commit) => onEdit(comp.id, { style: { opacity: v / 100 } }, commit)} />
          </Row>
          {!essential && <Toggle hidden={!!edit?.hidden} label={KIND_LABEL[comp.kind].toLowerCase()} onToggle={() => onEdit(comp.id, { hidden: !edit?.hidden })} />}
        </Section>
      )}
      {comp.kind !== 'background' && more}
    </Panel>
  );
}

// Move without numbers: a step at a time, or centred in its container.
function MoveRow({ onNudge, onCenter }: { onNudge: (dx: number, dy: number) => void; onCenter: () => void }) {
  const arrows = [[ArrowLeft01Icon, -NUDGE, 0, 'left'], [ArrowUp01Icon, 0, -NUDGE, 'up'], [ArrowDown01Icon, 0, NUDGE, 'down'], [ArrowRight01Icon, NUDGE, 0, 'right']] as const;
  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-[repeat(4,minmax(0,1fr))_auto] gap-0.5 rounded-[5px] bg-foreground/[0.05] p-0.5">
        {arrows.map(([icon, dx, dy, name]) => (
          <button key={name} type="button" aria-label={`Move ${name}`} title={`Move ${name}`} onClick={() => onNudge(dx, dy)}
            className="flex h-6 items-center justify-center rounded-[4px] text-foreground/60 hover:bg-background hover:text-foreground hover:shadow-[0_0_0_1px_rgba(0,0,0,0.06)]">
            <HugeiconsIcon icon={icon} className="size-3.5" strokeWidth={1.8} />
          </button>
        ))}
        <button type="button" onClick={onCenter} className="h-6 rounded-[4px] px-2 text-foreground/70 hover:bg-background hover:text-foreground hover:shadow-[0_0_0_1px_rgba(0,0,0,0.06)]">Center</button>
      </div>
      <p className="text-[11px] text-foreground/40">Or drag it on the design. It stays inside the safe area.</p>
    </div>
  );
}

function AdvancedToggle({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" onClick={() => onChange(!on)} className="flex w-full items-center gap-1 border-t border-foreground/[0.06] pt-3 text-left text-[12px] text-foreground/45 hover:text-foreground">
      <HugeiconsIcon icon={on ? ArrowDown01Icon : ArrowRight01Icon} className="size-3" strokeWidth={2} />
      {on ? 'Simple controls' : 'Advanced (X, Y, W, H, layout)'}
    </button>
  );
}

export const PRESETS: [Preset, string, React.CSSProperties][] = [
  ['dark', 'Dark', { background: 'linear-gradient(180deg, #000484, #00004E 55%)', color: '#fff' }],
  ['blue', 'Blue', { background: '#013DF5', color: '#fff' }],
  ['ice', 'Ice', { background: '#E6F4FF', color: '#00004E' }],
  ['light', 'Light', { background: '#fff', color: '#00004E', boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.08)' }],
];

const ALIGNS = [['left', AlignLeftIcon], ['center', AlignHorizontalCenterIcon], ['right', AlignRightIcon], ['top', AlignTopIcon], ['middle', AlignVerticalCenterIcon], ['bottom', AlignBottomIcon]] as const;

// Align inside the container (without its padding) or the safe area, never against the artboard edge.
function AlignRow({ alignIn, onAlign, label = 'in' }: { alignIn?: string; onAlign: (a: Align) => void; label?: string }) {
  return (
    <div className="space-y-1">
      <div className="grid grid-cols-6 gap-0.5 rounded-[5px] bg-foreground/[0.05] p-0.5">
        {ALIGNS.map(([a, icon]) => (
          <button key={a} type="button" title={`Align ${a}${alignIn ? ` ${label} ${alignIn}` : ''}`} aria-label={`Align ${a}`} onClick={() => onAlign(a)}
            className="flex h-6 items-center justify-center rounded-[4px] text-foreground/60 hover:bg-background hover:text-foreground hover:shadow-[0_0_0_1px_rgba(0,0,0,0.06)]">
            <HugeiconsIcon icon={icon} className="size-3.5" strokeWidth={1.6} />
          </button>
        ))}
      </div>
      {alignIn && <p className="text-[11px] text-foreground/40">Aligns {label} {alignIn}.</p>}
    </div>
  );
}

// Several components selected: move them with the arrows or by dragging, align them to each other or
// to their container, hide them.
export function MultiPanel({ count, onAlign, onHide, onReset }: { count: number; onAlign: (a: Align, to: 'selection' | 'container') => void; onHide: () => void; onReset: () => void }) {
  return (
    <div className="space-y-5 px-4 py-4 text-[12px]">
      <div>
        <p className="text-[13px] font-medium">{count} selected</p>
        <p className="text-foreground/40">Drag to move them together. Shift-click to add or remove one.</p>
      </div>
      <Section title="Align to each other"><AlignRow onAlign={(a) => onAlign(a, 'selection')} /></Section>
      <Section title="Align in their container"><AlignRow onAlign={(a) => onAlign(a, 'container')} /></Section>
      <Section title="Selection">
        <div className="grid grid-cols-2 gap-1.5">
          <button type="button" onClick={onHide} className="flex h-7 items-center justify-center gap-1.5 rounded-md bg-foreground/[0.05] text-foreground/70 hover:bg-foreground/[0.09]">
            <HugeiconsIcon icon={ViewOffSlashIcon} className="size-3.5" /> Hide
          </button>
          <button type="button" onClick={onReset} className="flex h-7 items-center justify-center gap-1.5 rounded-md bg-foreground/[0.05] text-foreground/70 hover:bg-foreground/[0.09]">
            <HugeiconsIcon icon={ArrowTurnBackwardIcon} className="size-3.5" /> Reset
          </button>
        </div>
      </Section>
    </div>
  );
}

// No selection: whether Claude can work on this design, and the few shortcuts that matter.
export function PiecePanel({ pieceId, title, seenAt }: { pieceId?: string; title: string; seenAt: string | null }) {
  const connected = !!seenAt && Date.now() - new Date(seenAt).getTime() < 30 * 24 * 3600 * 1000;
  return (
    <div className="space-y-5 px-4 py-4 text-[12px]">
      <section className="space-y-2.5">
        <p className="text-[13px] font-medium">Claude</p>
        <p className="flex items-center gap-1.5 truncate text-foreground/55">
          <span className={`size-1.5 shrink-0 rounded-full ${connected ? 'bg-[#05C168]' : 'bg-foreground/25'}`} />
          {connected ? <>Connected <span className="text-foreground/35" suppressHydrationWarning>· {ago(seenAt!)}</span></> : 'Not connected yet'}
        </p>
        {connected ? (
          <button type="button" disabled={!pieceId}
            onClick={() => window.open(`https://claude.ai/new?q=${encodeURIComponent(`On my Archy Studio Canvas piece "${title}" (canvas id ${pieceId}): `)}`, '_blank', 'noopener')}
            className="flex h-8 w-full items-center justify-center gap-1.5 rounded-md bg-primary font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50">
            Open Claude <HugeiconsIcon icon={ArrowUpRight01Icon} className="size-3" />
          </button>
        ) : (
          <Link href="/docs/connect-claude" className="flex h-8 items-center justify-center gap-1 rounded-md bg-foreground/[0.05] text-foreground/80 hover:bg-foreground/[0.09]">
            Install the connector <HugeiconsIcon icon={ArrowRight01Icon} className="size-3.5" />
          </Link>
        )}
        {connected && !pieceId && <p className="text-foreground/40">Save the design first, so Claude can find it.</p>}
      </section>
      <section className="space-y-1.5 border-t border-foreground/[0.06] pt-4 text-foreground/55">
        <p className="pb-1 text-[13px] font-medium text-foreground">Tips</p>
        <Tip keys={['Click']} text="select" more={['⇧', 'Click']} moreText="add" />
        <Tip keys={['⌘', 'Click']} text="select inside" more={['Double-click']} moreText="edit text" />
        <Tip keys={['Drag']} text="move" more={['⌘']} moreText="move freely" />
        <Tip keys={['Scroll']} text="pan" more={['⌘', 'Scroll']} moreText="zoom" />
      </section>
    </div>
  );
}

const ago = (iso: string) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 2) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h}h ago` : `${Math.round(h / 24)}d ago`;
};

function Tip({ keys, text, more, moreText }: { keys: string[]; text: string; more: string[]; moreText: string }) {
  const k = (x: string) => <kbd key={x} className="rounded-[3px] bg-foreground/[0.06] px-1 py-px font-sans text-[11px] text-foreground/70">{x}</kbd>;
  return <p className="flex flex-wrap items-center gap-1">{keys.map(k)} {text} <span className="text-foreground/25">·</span> {more.map(k)} {moreText}</p>;
}

function Panel({ comp, onReset, children }: { comp: Comp; onReset?: () => void; children: React.ReactNode }) {
  return (
    <div className="space-y-5 px-4 py-4 text-[12px]">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[13px] font-medium">{comp.name}</p>
          <p className="text-foreground/40">{comp.kind === 'decoration' && comp.slot ? 'Graphic · chosen for this piece' : `${KIND_LABEL[comp.kind]}${comp.slot || comp.textSlot ? ' · from the brief' : ''}`}</p>
        </div>
        {onReset && (
          <button type="button" onClick={onReset} title="Undo every change on this part" className="flex h-6 shrink-0 items-center gap-1 rounded-md bg-foreground/[0.05] px-2 text-foreground/60 hover:bg-foreground/[0.09] hover:text-foreground">
            <HugeiconsIcon icon={ArrowTurnBackwardIcon} className="size-3" /> Back to the design
          </button>
        )}
      </div>
      {children}
    </div>
  );
}

function TextControls({ info, edit, tokens, slot, advanced, designFontSize, onText, onEdit }: {
  id: string; info: LayerInfo; edit?: NodeEdit; tokens: Token[]; slot: { value: string | null; meta?: SlotMeta } | null;
  advanced: boolean; designFontSize?: number;
  onText: (t: string) => void; onEdit: (e: NodeEdit, commit?: boolean) => void;
}) {
  const weights = advanced ? WEIGHTS : WEIGHTS.filter(([w]) => w === 400 || w === 700);
  return (
    <Section title="Text">
      <TextField value={slot ? slot.value ?? '' : edit?.text ?? info.text} onCommit={onText} optional={!slot || slot.meta?.optional} />
      <Row label="Size">
        {advanced || !designFontSize ? (
          <NumberField label="Aa" value={edit?.style?.fontSize ?? info.fontSize} suffix="px" min={8} max={400} onChange={(v, c) => onEdit({ style: { fontSize: v } }, c)} />
        ) : (
          <SizeStepper base={designFontSize} value={edit?.style?.fontSize ?? designFontSize} onChange={(px) => onEdit({ style: { fontSize: px } })} />
        )}
      </Row>
      <Row label="Weight">
        <div className={`grid gap-0.5 rounded-[5px] bg-foreground/[0.05] p-0.5 ${advanced ? 'grid-cols-4' : 'grid-cols-2'}`}>
          {weights.map(([w, label]) => (
            <button key={w} type="button" title={label} onClick={() => onEdit({ style: { fontWeight: w } })}
              className={`h-6 rounded-[4px] text-[11px] ${(advanced ? (edit?.style?.fontWeight ?? info.fontWeight) === w : (edit?.style?.fontWeight ?? info.fontWeight) >= 600 === (w === 700)) ? 'bg-background font-medium shadow-[0_0_0_1px_rgba(0,0,0,0.06)]' : 'text-foreground/55 hover:text-foreground'}`}
              style={{ fontWeight: w }}>{advanced ? 'Aa' : label}</button>
          ))}
        </div>
      </Row>
      <Row label="Colour"><ColorField tokens={tokens} current={info.color} onPick={(v) => onEdit({ style: { color: v } })} /></Row>
    </Section>
  );
}

// Size without pixels: smaller or bigger than the design, from 85% to 125% (the brand's range), in 5% steps.
function SizeStepper({ base, value, onChange }: { base: number; value: number; onChange: (px: number | undefined) => void }) {
  const pct = Math.round((value / base) * 20) * 5;
  const set = (p: number) => { const c = Math.min(125, Math.max(85, p)); onChange(c === 100 ? undefined : Math.round((base * c) / 100)); };
  const btn = 'flex size-6 items-center justify-center rounded-[4px] text-[14px] text-foreground/60 hover:bg-background hover:text-foreground hover:shadow-[0_0_0_1px_rgba(0,0,0,0.06)] disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:shadow-none';
  return (
    <div className="flex items-center gap-0.5 rounded-[5px] bg-foreground/[0.05] p-0.5">
      <button type="button" aria-label="Smaller" title="Smaller" disabled={pct <= 85} onClick={() => set(pct - 5)} className={btn}>−</button>
      <button type="button" title="As designed" onClick={() => set(100)} className="h-6 flex-1 rounded-[4px] text-center tabular-nums hover:bg-background">{pct === 100 ? 'As designed' : `${pct}%`}</button>
      <button type="button" aria-label="Bigger" title="Bigger" disabled={pct >= 125} onClick={() => set(pct + 5)} className={btn}>+</button>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2.5 border-t border-foreground/[0.06] pt-4">
      <p className="text-[11px] font-medium tracking-[0.02em] text-foreground/40">{title}</p>
      {children}
    </section>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[56px_minmax(0,1fr)] items-center gap-2">
      <span className="text-foreground/50">{label}</span>
      {children}
    </div>
  );
}

function Toggle({ hidden, label, onToggle }: { hidden: boolean; label: string; onToggle: () => void }) {
  return (
    <button type="button" onClick={onToggle} className="flex h-7 w-full items-center justify-center gap-1.5 rounded-md bg-foreground/[0.05] text-foreground/70 hover:bg-foreground/[0.09] hover:text-foreground">
      <HugeiconsIcon icon={hidden ? ViewIcon : ViewOffSlashIcon} className="size-3.5" /> {hidden ? `Show ${label}` : `Hide ${label}`}
    </button>
  );
}

function TextField({ value, onCommit, optional }: { value: string; onCommit: (v: string) => void; optional?: boolean }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const commit = () => {
    if (v === value) return;
    if (!v.trim() && !optional) { toast.error('This copy is essential to the design. Write something shorter instead.'); setV(value); return; }
    onCommit(v);
    latest.current.value = v; // kept: not committed again if the panel closes before it re-renders
  };
  // Another layer picked while typing closes the panel before the field can blur: what was typed is kept.
  const latest = useRef({ v, value, optional, onCommit });
  latest.current = { v, value, optional, onCommit };
  useEffect(() => () => {
    const l = latest.current;
    if (l.v !== l.value && (l.v.trim() || l.optional)) l.onCommit(l.v);
  }, []);
  return (
    <Textarea value={v} onChange={(e) => setV(e.target.value)} onBlur={commit} rows={Math.min(5, Math.max(2, v.split('\n').length))}
      onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); commit(); } }}
      className="min-h-0 resize-none text-[12px]" />
  );
}

// A number: type it, use ↑↓ (Shift ×10), or drag its label sideways to scrub (Shift ×10), like design
// tools. Dragging shows the change live and makes one undo step when released.
function NumberField({ label, value, suffix, min = -9999, max = 9999, onChange }: { label?: string; value: number; suffix?: string; min?: number; max?: number; onChange: (v: number, commit: boolean) => void }) {
  const [v, setV] = useState(String(value));
  const drag = useRef<{ x: number; v0: number; last: number } | null>(null);
  useEffect(() => { if (!drag.current) setV(String(value)); }, [value]);
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n)));
  const commit = () => {
    const n = Number(v);
    if (!Number.isFinite(n)) { setV(String(value)); return; }
    const c = clamp(n);
    setV(String(c));
    if (c !== value) onChange(c, true);
  };
  return (
    <label className="flex h-7 items-center gap-1.5 rounded-md bg-foreground/[0.04] px-2 focus-within:ring-1 focus-within:ring-primary/40">
      {label && (
        <span
          className="min-w-3 shrink-0 cursor-ew-resize text-foreground/40 select-none hover:text-foreground"
          title="Drag to change"
          onPointerDown={(e) => { e.preventDefault(); drag.current = { x: e.clientX, v0: value, last: value }; (e.currentTarget as Element).setPointerCapture(e.pointerId); }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d) return;
            const n = clamp(d.v0 + (e.clientX - d.x) * (e.shiftKey ? 10 : 1));
            if (n === d.last) return;
            d.last = n;
            setV(String(n));
            onChange(n, false);
          }}
          onPointerUp={() => { const d = drag.current; drag.current = null; if (d && d.last !== d.v0) onChange(d.last, true); }}
        >{label}</span>
      )}
      <input value={v} inputMode="numeric" onChange={(e) => setV(e.target.value)} onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit();
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const n = clamp(Number(v) + (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1)); setV(String(n)); onChange(n, true); }
        }}
        className="w-full min-w-0 bg-transparent tabular-nums outline-none" />
      {suffix && <span className="text-foreground/35">{suffix}</span>}
    </label>
  );
}

// A group's layout, Figma-like but small: how its content is spread (packed with a gap, or space
// between), where packed content sits, and how it lines up across.
function LayoutControls({ layout, onEdit }: { layout: NonNullable<LayerInfo['layout']>; onEdit: (l: NonNullable<NodeEdit['layout']>, commit?: boolean) => void }) {
  const vertical = layout.direction === 'column';
  const between = layout.distribute === 'space-between';
  const main = vertical ? [['start', AlignTopIcon], ['center', AlignVerticalCenterIcon], ['end', AlignBottomIcon]] as const : [['start', AlignLeftIcon], ['center', AlignHorizontalCenterIcon], ['end', AlignRightIcon]] as const;
  const cross = vertical ? [['start', AlignLeftIcon], ['center', AlignHorizontalCenterIcon], ['end', AlignRightIcon]] as const : [['start', AlignTopIcon], ['center', AlignVerticalCenterIcon], ['end', AlignBottomIcon]] as const;
  const seg = (on: boolean) => `h-6 rounded-[4px] ${on ? 'bg-background font-medium shadow-[0_0_0_1px_rgba(0,0,0,0.06)]' : 'text-foreground/55 hover:text-foreground'}`;
  const icons = (items: typeof main | typeof cross, value: string, pick: (k: 'start' | 'center' | 'end') => void, disabled = false) => (
    <div className={`grid grid-cols-3 gap-0.5 rounded-[5px] bg-foreground/[0.05] p-0.5 ${disabled ? 'opacity-40' : ''}`}>
      {items.map(([k, icon]) => (
        <button key={k} type="button" disabled={disabled} onClick={() => pick(k)} aria-label={k} className={`flex items-center justify-center ${seg(value === k)}`}>
          <HugeiconsIcon icon={icon} className="size-3.5" strokeWidth={1.6} />
        </button>
      ))}
    </div>
  );
  return (
    <Section title={`Layout · ${vertical ? 'vertical' : 'horizontal'}`}>
      <div className="grid grid-cols-2 gap-0.5 rounded-[5px] bg-foreground/[0.05] p-0.5 text-[12px]">
        <button type="button" onClick={() => onEdit({ distribute: 'packed' })} className={seg(!between)}>Packed</button>
        <button type="button" onClick={() => onEdit({ distribute: 'space-between' })} className={seg(between)}>Space between</button>
      </div>
      {!between && <Row label="Gap"><NumberField label="↔" value={layout.gap} suffix="px" min={0} max={600} onChange={(v, c) => onEdit({ gap: v }, c)} /></Row>}
      <Row label={vertical ? 'Place' : 'Place'}>{icons(main, layout.position, (k) => onEdit({ distribute: 'packed', position: k }), between)}</Row>
      <Row label="Align">{icons(cross, layout.align, (k) => onEdit({ align: k }))}</Row>
      <p className="text-[11px] text-foreground/40">{between ? 'The first and last items sit at the edges; the space is shared between them.' : 'Items stay together, with this gap between them.'}</p>
    </Section>
  );
}

function SliderField({ value, min, max, suffix, onChange }: { value: number; min: number; max: number; suffix: string; onChange: (v: number, commit: boolean) => void }) {
  return (
    <div className="flex items-center gap-2.5">
      <Slider value={[value]} min={min} max={max} onValueChange={(v) => onChange(Array.isArray(v) ? v[0] : v, false)} onValueCommitted={(v) => onChange(Array.isArray(v) ? v[0] : v, true)} />
      <span className="w-9 shrink-0 text-right text-foreground/50 tabular-nums">{value}{suffix}</span>
    </div>
  );
}

// One colour: a chip with its name; the brand palette opens on click.
function ColorField({ tokens, current, onPick }: { tokens: Token[]; current: string; onPick: (v: string) => void }) {
  const t = tokens.find((x) => x.hex === current);
  return (
    <Popover>
      <PopoverTrigger className="flex h-7 w-full items-center gap-2 rounded-md bg-foreground/[0.04] px-1.5 text-left hover:bg-foreground/[0.07]">
        <span className="size-4 shrink-0 rounded-[4px] ring-1 ring-foreground/10 ring-inset" style={{ background: current || 'transparent' }} />
        <span className="min-w-0 flex-1 truncate">{t?.name ?? (current || 'None')}</span>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[248px] p-3">
        <p className="pb-2.5 text-[12px]"><span className="font-medium">{t?.name ?? 'Colour'}</span> <span className="text-foreground/40">{current}</span></p>
        <Swatches tokens={tokens} current={current} onPick={onPick} />
      </PopoverContent>
    </Popover>
  );
}

// The brand palette: one tidy grid per family (8 across), the current colour ticked, name and hex on
// hover.
const light = (hex: string) => { const n = parseInt(hex.slice(1), 16); return (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255 > 0.6; };
function Swatches({ tokens, current, onPick }: { tokens: Token[]; current: string; onPick: (v: string) => void }) {
  const groups = (['Blues', 'Neutrals', 'Accents'] as const).map((g) => [g, tokens.filter((t) => t.group === g)] as const).filter(([, l]) => l.length);
  return (
    <div className="space-y-2.5">
      {groups.map(([g, list]) => (
        <div key={g}>
          <p className="pb-1 text-[10px] font-medium tracking-[0.04em] text-foreground/35 uppercase">{g}</p>
          <div className="grid grid-cols-8 gap-1">
            {list.map((t) => (
              <Tooltip key={t.hex}>
                <TooltipTrigger render={<button type="button" aria-label={t.name} onClick={() => onPick(t.value)} />}
                  className={`relative flex aspect-square items-center justify-center rounded-[5px] ring-1 ring-inset transition-transform hover:scale-110 ${t.hex === current ? 'ring-2 ring-primary ring-offset-1' : 'ring-foreground/10'}`}
                  style={{ backgroundColor: t.hex }}>
                  {t.hex === current && <HugeiconsIcon icon={Tick02Icon} className={`size-3 ${light(t.hex) ? 'text-[#00004E]' : 'text-white'}`} strokeWidth={2.5} />}
                </TooltipTrigger>
                <TooltipContent side="top">{t.name} <span className="text-background/60">{t.hex}</span></TooltipContent>
              </Tooltip>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function ImagePicker({ kind, preview, library, onPick }: { kind: Comp['kind']; preview: string | null; library: LibraryItem[]; onPick: (v: string) => void }) {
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
      {preview && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt="" className={`h-24 w-full rounded-md bg-[repeating-conic-gradient(#f2f2f2_0_25%,#fff_0_50%)] bg-[length:12px_12px] object-contain ring-1 ring-foreground/[0.06] ${kind === 'partner' ? 'p-3' : ''}`} />
      )}
      <div className="grid grid-cols-2 gap-1.5">
        <button type="button" disabled={busy} onClick={() => input.current?.click()}
          className={`flex h-7 items-center justify-center gap-1.5 rounded-md bg-foreground/[0.05] text-foreground/80 hover:bg-foreground/[0.09] disabled:opacity-50 ${library.length ? '' : 'col-span-2'}`}>
          <HugeiconsIcon icon={ImageUploadIcon} className="size-3.5" /> {busy ? 'Uploading…' : 'Upload'}
        </button>
        {library.length > 0 && (
          <Popover>
            <PopoverTrigger className="flex h-7 items-center justify-center rounded-md bg-foreground/[0.05] text-foreground/80 hover:bg-foreground/[0.09]">Assets</PopoverTrigger>
            <PopoverContent align="end" className="w-64 p-2">
              <p className="px-1 pb-2 text-[11px] text-foreground/40">From Assets</p>
              <div className="grid grid-cols-3 gap-1.5">
                {library.map((a) => (
                  <button key={a.value} type="button" title={a.title} onClick={() => onPick(a.value)} className="overflow-hidden rounded-md bg-foreground/[0.04] ring-1 ring-foreground/[0.06] hover:ring-primary">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={a.url} alt={a.title} className="aspect-square w-full object-contain" />
                  </button>
                ))}
              </div>
            </PopoverContent>
          </Popover>
        )}
      </div>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      <p className="text-foreground/40">{kind === 'partner' ? 'A PNG or SVG with a transparent background. It takes the colour of the design.' : 'PNG, JPG or WebP; large photos are made smaller to fit. Cutouts look best with a transparent background.'}</p>
    </div>
  );
}
