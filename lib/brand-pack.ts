import 'server-only';
import fs from 'node:fs/promises';
import path from 'node:path';
import { PUBLIC, publicUrl } from './images';
import { supabaseAdmin, supabaseConfigured } from './supabase/admin';
import { ROOT } from './templates';
import { layoutGuide } from './google-slides/build';
import { STUDIO_IMAGE_VALUES } from './studio-image';

// The brand for anything Claude makes outside Studio's designs: a Google Doc or Slides deck, an artifact,
// an email, or a document drawn in Studio (compose_document). Studio holds what must not drift (the logo
// files, the colours, the type and how they are used); Claude builds the piece with its own tools.

export const MEDIA = ['google_docs', 'google_slides', 'artifact', 'document'] as const;
export type Medium = (typeof MEDIA)[number];

// The logo files, public and permanent (Google Docs and Slides insert images only from a public link).
const COLOURS = { royal: '#013DF5', navy: '#00004E', white: '#FFFFFF' } as const;
type LogoKind = 'wordmark' | 'symbol';
const VIEWBOX = { wordmark: '0 5 252 98', symbol: '0 5 63 98' };
const logoPath = (kind: LogoKind, colour: keyof typeof COLOURS, ext: 'svg' | 'png') => `brand/archy/${kind}-${colour}.${ext}`;

let ready: Promise<void> | null = null;
async function ensureLogos() {
  if (!supabaseConfigured()) return;
  ready ??= (async () => {
    const store = supabaseAdmin().storage.from(PUBLIC);
    const { data } = await store.list('brand/archy', { limit: 100 });
    const have = new Set((data ?? []).map((f) => `brand/archy/${f.name}`));
    const svg = await fs.readFile(path.join(ROOT, 'brand-kit', 'archy', 'logo.svg'), 'utf8');
    const sharp = (await import('sharp')).default;
    for (const kind of ['wordmark', 'symbol'] as const) for (const [name, hex] of Object.entries(COLOURS) as [keyof typeof COLOURS, string][]) {
      const drawn = svg.replace(/viewBox="[^"]*"/, `viewBox="${VIEWBOX[kind]}"`).replace(/currentColor/g, hex);
      if (!have.has(logoPath(kind, name, 'svg'))) await store.upload(logoPath(kind, name, 'svg'), Buffer.from(drawn), { contentType: 'image/svg+xml', upsert: true, cacheControl: '31536000' });
      // PNG 400 px tall: sharp in a doc or a slide at any size it is used.
      if (!have.has(logoPath(kind, name, 'png'))) await store.upload(logoPath(kind, name, 'png'), await sharp(Buffer.from(drawn), { density: 600 }).resize({ height: 400 }).png().toBuffer(), { contentType: 'image/png', upsert: true, cacheControl: '31536000' });
    }
  })().catch((e) => { ready = null; throw e; });
  return ready;
}

export async function logoLinks() {
  await ensureLogos();
  const out: Record<string, { png: string; svg: string }> = {};
  for (const kind of ['wordmark', 'symbol'] as const) for (const colour of Object.keys(COLOURS) as (keyof typeof COLOURS)[]) {
    out[`${kind}_${colour}`] = { png: publicUrl(logoPath(kind, colour, 'png')), svg: publicUrl(logoPath(kind, colour, 'svg')) };
  }
  return out;
}

// Google Slides and Docs masters to copy and fill (file ids in Drive), when Design has made them.
export const MASTERS: { medium: Medium; name: string; driveId: string; use: string }[] = [
  {
    medium: 'google_slides',
    name: 'Archy – Deck Master',
    driveId: '1pAcR_LGL-rv6F8ySXsGX92i_Rd05ZKuRhi7IrboMVIY',
    use: 'The 77 Master - Decks layouts in 7 groups (Frames, Numbers, Charts, Lists, Comparisons, Proof, Showcase). Each slide\'s speaker notes name its layout and the content it holds. Copy the file, keep only the slides the deck needs, in the order of the content, fill the copy, and swap every picture with replaceImage (they are placeholders; the QR goes to archy.com).',
  },
  {
    medium: 'google_docs',
    name: 'Archy – Doc Master',
    driveId: '1m_M_PF-O51vcrr-YhuiyOc0Cw7kZ3l8DLIxnwquo0PU',
    use: 'Eighteen pages from Paper Master - Docs. Covers, one per page: 1 Navy Pixel (client document from one person: demo recap; Prepared for / by / Date), 2 Photo Band (event or team recap; its photo is fixed art), 3 Royal Figure (report led by one number: board update), 4-6 Mascot on Navy, Royal or White (internal, friendly: onboarding, guides; keep one), 7 Photo Top (program, partner or onboarding guide: the wordmark, a wide photo in a Royal frame, the words below; photo is fixed art), 8 Editorial (formal proposal with a three-part contents row). Interior pages, with the logo in the header and archy.com and the page number in the footer: 9 Overview (only named styles, bullets and a numbered list: the page most documents are made of), 10 Interior (eyebrow, bullets with bold lead-ins, three stats, callout), 11 Feature (pull quote, Navy stat band, figure with caption, Archy tip), 12 Structure (Royal section band, timeline, comparison table, checklist), 13 Photo (photo pair, two columns, wide photo), 14 Full-page table (Navy header row that repeats, group rows). Closings: 15 Contact with QR (Navy), 16 Next steps, 17 Thank you (Royal). 18 is a usage guide. Copy the file; keep one cover, the pages the content needs and one closing, and delete the rest with their section breaks, the guide included. Write with the named styles only (namedStyleType TITLE, SUBTITLE, HEADING_1, HEADING_2, NORMAL_TEXT), never a font, size or colour set by hand on body text; lists are native (bullets, numbers, checklists with createParagraphBullets BULLET_CHECKBOX). Copy a table, band, callout, quote or tip from its page and change its text and rows; a coloured band stays one cell. Inline photos swap with replaceImage; the art behind covers and closings is fixed, so pick another cover rather than covering one. Facts come from the requester: a fact that does not exist leaves with its label.',
  },
];

/** The palette with each colour's role (Brand › Colors shows it too). */
export const COLOUR_ROLES = [
  { name: 'Royal Blue', hex: '#013DF5', use: 'the accent: links, buttons, key numbers, the logo on white' },
  { name: 'Navy (Blue Tint 800)', hex: '#00004E', use: 'text on light grounds, dark grounds, table headers' },
  { name: 'Primary Blue', hex: '#0000C9', use: 'top of the blue gradient ground' },
  { name: 'Sky Blue', hex: '#0095FF', use: 'accent on dark grounds only; never a ground' },
  { name: 'Blue Tint 300', hex: '#66BFFF', use: 'labels on blue and dark grounds' },
  { name: 'Blue Tint 100', hex: '#E6F4FF', use: 'callout and pill grounds' },
  { name: 'Blue Tint 50', hex: '#F3F9FF', use: 'light grounds, alternate table rows' },
  { name: 'Blue Tint 200', hex: '#CCEAFF', use: 'rules and table lines on light blue' },
  { name: 'White', hex: '#FFFFFF', use: 'the main ground: Archy is mostly light' },
  { name: 'Neutral', hex: '#666666', use: 'secondary text, captions, footers' },
];

const SHARED = [
  'Archy reads light and calm: white grounds, Navy text, Royal Blue as the accent. A dark (Navy) or blue band is for a cover or one emphasis, not every page.',
  'Type: Onest SemiBold (600) for titles and headings, tight tracking; Inter for everything else (Regular 400, Medium 500 for labels and table headers). Nothing else.',
  'The logo is the file, never typed or redrawn: Royal Blue on white or light grounds, white on Navy or blue. Once per page or slide at most, with clear space of half its height all around; usually top left, or bottom left on a closing slide.',
  'Copy in US English. The requester owns what the piece says: their facts and wording go in as they gave them; suggest changes next to theirs, never instead.',
  'Icons: Hugeicons Stroke Rounded style (thin, rounded), in Navy or Royal Blue. No emoji, no clip art, no stock icons in other styles.',
  'Never Sky Blue as a ground, never gradients other than the brand ones, never drop shadows or bevels on text.',
];

const BY_MEDIUM: Record<Medium, string[]> = {
  google_docs: [
    'Make the Doc with make_google_doc whenever Studio offers it: send the content as a cover, sections of blocks and a closing, and Studio builds it from the master in the person\'s Drive. The rest of this pack is for when it is not available.',
    'Start from the Doc master (masters below) whenever there is one: copy it, so the styles, header and footer come with it. Build from these rules only when the master cannot be copied.',
    'Page: US Letter, margins 1 in at the sides, 1.35 in at the top (under the logo in the header).',
    'Header: the Royal Blue wordmark PNG, 1.1 in wide, top left; nothing else in the header. Footer: "archy.com" left and page number right, Inter 9 pt, #666666.',
    'Styles (set them as the document\'s named styles so they stay consistent): Title Onest SemiBold 46 pt Navy; Subtitle Inter 15 pt #666666; Heading 1 Onest SemiBold 22 pt Navy, 8.5 pt below; Heading 2 Onest SemiBold 15 pt Navy, 17 pt above, 6 pt below; Normal Inter 11 pt Navy (#00004E), line spacing about 1.22, 6.7 pt after; links Royal Blue. A small label above a heading (the eyebrow) is Inter Medium 9 pt in capitals, Royal Blue.',
    'Fonts: Onest and Inter are Google Fonts; if Onest is not in the font menu yet, add it under More fonts. If it cannot be added, use Inter SemiBold for titles.',
    'Tables: header row Navy fill with white Inter Medium 10 pt; body Inter 10 pt; alternate rows #F3F9FF; borders 0.5 pt #CCEAFF; cell padding about 5 pt.',
    'Callouts: a one-cell table with #E6F4FF fill, no border except a 3.8 pt Royal Blue left border, Inter 11 pt, a small Royal Blue label on top.',
    'Lists: native bullets in Royal Blue, numbered lists, and native checklists for tasks; bold lead-ins ("The driver:") in Inter SemiBold.',
    'Coloured bands (a section band, a stat band) are one table cell each: Google draws a line between two cells of the same colour.',
  ],
  google_slides: [
    'Make the deck with make_google_slides whenever Studio offers it: pick a layout from `layouts` below for each slide by the content in hand, and send each slot\'s words (a two-tone headline: one line per colour, split by a newline). Prefer a layout made for about as many items as the list has (an agenda of 4 on a 4-item layout); rows still fill the slide when the count differs. Keep within each slot\'s characters. A layout with icons (its `icons`): pick one per item that fits its topic, by Hugeicons name ("database-01", "calendar-03"), in `icons`. Copy the requester asks for without wording it (a sentence per topic, a headline) is written by you from the brief, never left as [brackets]; brackets only for facts nobody gave. Studio builds it from the master in the person\'s Drive. The rest of this pack is for when it is not available.',
    'Size: 16:9 (10 × 5.625 in). Margins 0.5 in; keep everything inside them.',
    'Grounds: white for content slides; Navy (#00004E) for the cover, section dividers and the closing slide (white wordmark there).',
    'Type: slide title Onest SemiBold 32–40 pt (cover 44–54 pt), tight; body Inter 16–20 pt, line spacing 1.2; labels and captions Inter Medium 11–12 pt, #666666 on white, Blue Tint 300 (#66BFFF) on Navy.',
    'Logo: wordmark 1.1 in wide, top left on the cover and closing slide; the symbol, 0.35 in tall, bottom left on content slides if any.',
    'One idea per slide; a big number or short claim beats a paragraph. Product screens and photos run large, with 0.1–0.15 in rounded corners.',
    'Tables and charts: Navy header, #F3F9FF alternate rows, Royal Blue for the series that matters and Blue Tint 200/300 for the rest.',
    'With the deck master (masters below): copy it, keep only the layouts the deck needs, in the order of the content, and fill them; pick each layout by the content in hand ("three stats and a claim"), never by looks. Keep the header (eyebrow, meta line, two-tone headline), the rulers and the type sizes of the layout.',
    'The meta line top right reads "ARCHY © 2026 | NN" (the page number). "CONFIDENTIAL |" in front of it is off by default: add it, on every slide of the deck, only when the content is not public (board or investor material, financials, pricing, roadmap, internal strategy, customer data) or the requester asks. To add it, put a text box "CONFIDENTIAL" and a "|" box to the left of "ARCHY © 2026", copying that box\'s font, size, colour and letter spacing (the "|" copies the other divider), with the same gap the existing "|" has on each side.',
    'A slide no layout fits, in this order: 1) the closest layout adapted (a row or column more or less, a different split), keeping its header, rulers and type; 2) built on a blank slide from this pack, with the same header, margins and type scale as the master; 3) when the idea is a visual (a diagram, an illustration, a photo treatment), make the image in Studio (generate_image, edit_photo) and place it on a master layout. Say which slides were adapted or built new, so Design can review them and add a layout to the master if it repeats.',
  ],
  artifact: [
    'Fonts from Google Fonts: <link href="https://fonts.googleapis.com/css2?family=Onest:wght@500;600;700&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">.',
    'CSS tokens: --royal:#013DF5; --navy:#00004E; --primary:#0000C9; --sky:#0095FF; --tint-300:#66BFFF; --tint-200:#CCEAFF; --tint-100:#E6F4FF; --tint-50:#F3F9FF; --neutral:#666666. body { font-family: Inter, system-ui, sans-serif; color: var(--navy); background: #fff } h1,h2,h3 { font-family: Onest, Inter, sans-serif; font-weight: 600; letter-spacing: -0.02em }.',
    'Logo: <img> of the Royal Blue wordmark SVG on light, white on Navy; 110–140 px wide in a header.',
    'Buttons: Royal Blue fill, white Inter Medium label, radius 8 px. Cards: white, radius 12 px, a 1 px #EEEEEE border or a soft #F3F9FF ground; no heavy shadows.',
    'Dark mode, when the page has one: Navy ground (#00004E), white text, Blue Tint 300 labels, the white wordmark.',
  ],
  document: [
    'compose_document pages, US Letter at 1275 × 1650 px (A4 1240 × 1754): margins 96 px. Every page is one artboard; text stays text in the PDF.',
    'The page system comes as pieces; Studio writes them out, so every page matches. Page 1: <div data-piece="cover" data-label="Trial recap · Brightwater Family Dental" data-title="Your trial," data-accent="in results." data-meta="February 4, 2027 · Prepared by Maya Torres"></div>: a Navy band 600 px tall (data-height to change it) with the white logo, the label (a short line and small capitals in Blue Tint 300), the title (data-accent: its second colour) and the meta line; the body starts at about 676 on white. Other pages: best as <div data-piece="page-body" data-label="Next steps" data-title="Next steps" data-gap="40">…the page\'s blocks, in order, without positions…</div>: Studio sets the eyebrow and H1, then the blocks in one column with an even gap (40 by default; 32 for a dense page), from the top margin to above the folio. Blocks are plain divs (a paragraph, a table, a callout, a picture with its width) and need no top or left. Only for a free layout use <div data-piece="page-head">, with the body at 246 under a one-line title, 308 under two. Titles: the source\'s own section names ("Referral bonuses and event investment"), never a heading you made up; a short label above is optional.',
    'Every page ends with <div data-piece="folio"></div>: "archy.com · 2 of 5" at the bottom right, with the page number and the total filled in (data-on="dark" when it sits on a Navy band; data-logo="true" adds the logo, 150 px, at the bottom left). Never type the page numbers.',
    'Type on the page: H1 Onest 600 48–56 px Navy; H2 Onest 600 34–40 px; body Inter 22–24 px, line-height 1.45, Navy; labels and table headers Inter 500 18–20 px. Gaps: 12 inside a block, 24–32 between paragraphs and lists, 56–72 between sections.',
    'Tables: header row Navy with white Inter 500 19 px, 18–22 px padding; rows Inter 20 px with alternate #F3F9FF; lines 1 px #CCEAFF; first column in Inter 500 when it names the row.',
    'Callouts: #E6F4FF ground, a 6 px Royal Blue bar on the left, radius 12, 28–32 px padding, Inter 22 px.',
    'Air: every picture keeps about 40 px from the blocks above and below it and never covers text; content starts about 48 px under a heading. Studio flags a picture that touches a block, covers text, or a band of white under a heading.',
    'Pages are full and balanced: the content reaches the folio band, with no empty bottom (only the last page may end short). Fill with what belongs (a bigger picture, more air between sections, a callout or table from the content) or bring the next section up; never stretch type. No lone heading at the bottom of a page.',
    'Product pieces read on paper at 140% of the screen or more: the full text column for a screen, a bleeding window off the page edge, or a single element (a card, a row) beside the text. Web addresses and emails become links in the PDF by themselves.',
    'Slides (1920 × 1080, size "slide"): margins 120 px; titles Onest 600 72–96 px; body Inter 32–36 px; Navy cover and closing slides with the white logo.',
  ],
};

// ------------------------------------------------------------------ pictures
// What goes in a picture place and how to ask for it (Juan's rules, 2026-12): the picture shows what the
// headline is about. Shared by Google Slides, Google Docs and compose_document.
const CHOOSE = [
  'The picture shows what the headline (or the section) is about. People, or what they live (an office manager\'s Monday, hygienists leaving on time): an illustration of that person or scene. What the product does (payments post on their own, the note writes itself): the product as proof, a readable piece or crop; a whole screen only in a big frame. A real place, event or real people: a photo (the team\'s own from Assets, or archy_photo made for the frame); never a generic photo where an illustration fits. Archy as helper or company (support, a welcome, a warm close): the mascot, once or twice in a whole deck at most.',
  'Variety: never the same kind of picture on two slides in a row; alternate product, illustration and photo across a deck. In a Doc, at most one picture per section.',
  'Look at the page or slide image in the answer before delivering: the picture reads (not small in a big frame), tells the headline\'s story, and nothing in it is cut (a head, the subject). Otherwise swap it, crop it (a product crop or element instead of a whole screen) or reframe it.',
  'People are always their real photo (Assets, or a link they give); never generate a real person. A portrait left empty shows a stand-in face to replace: say so.',
];
const WHERE: Partial<Record<Medium, string[]>> = {
  google_slides: [
    'Layouts with a picture place (photos in make_google_slides): Split Copy / Image (Capture Slot: a product piece or a whole screen as a window, an illustration of the scene, or Archy), Capture Centred, Capture Bleed Bottom, Capture + Scrim and Capture Full-bleed (a screen or a photo), Screen Trio (Screen 1–3: three product pieces), Bento Grid (Tile 1–10), Photo Collage and Photo Collage + Stats (photos), Hero Testimonial and Quotes (the person\'s portrait), Team grid and Team 3-up (portraits), Presenter Intro (the presenter\'s photo), Case Study (the client\'s logo).',
    'Illustrations never on a Royal slide (their Royal accent disappears): light or Navy layouts only.',
  ],
  google_docs: [
    'The image block takes any picture value; art (an illustration, Archy, a product piece) sits centred at a modest size unless a height is given; a whole screen spans the text width with a hairline frame. A caption goes in its caption field.',
    'Covers with a photo: photo-top (a wide photo in a Royal frame, 967 × 612 page units) and photo-band (full width, 1275 × 874): make it with archy_photo with that width and height (subject in the middle), or set photo_focus on the subject of a photo from Assets.',
    'The tip block already carries Archy; the thank-you closing too.',
  ],
  document: [
    'Pictures in a page: data-image for photos (Assets ids, archy_photo results), data-piece="illustration" (find_illustrations ids, make_illustration assets), data-piece="mascot" or "mascot-2d" for Archy, data-piece="product" for screens and pieces (get_brand_kit lists them). The same choice rules apply: the picture shows what the page is about.',
  ],
};
type ProductKit = { screens: Record<string, { about: string; hidden?: boolean; crops?: Record<string, { about: string }> }>; elements: Record<string, { about: string }> };
async function productCatalog(): Promise<string[]> {
  const kit = JSON.parse(await fs.readFile(path.join(ROOT, 'brand-kit/archy/product.json'), 'utf8')) as ProductKit;
  const screens = Object.entries(kit.screens).filter(([, sc]) => !sc.hidden).map(([id, sc]) =>
    `product:${id}: ${sc.about}${sc.crops ? ` Crops: ${Object.entries(sc.crops).map(([c, x]) => `product:${id}/${c} (${x.about})`).join('; ')}.` : ''}`);
  const elements = Object.entries(kit.elements).map(([id, el]) => `element:${id}: ${el.about}`);
  return [...screens, ...elements];
}
async function pictures(medium: Medium) {
  if (!WHERE[medium]) return null;
  return {
    choose: CHOOSE,
    where: WHERE[medium],
    values: medium === 'document' ? undefined : STUDIO_IMAGE_VALUES,
    illustrations: 'find_illustrations by topic (ink: people and scenes; sticker: one object; fine: a wide calm scene); make_illustration only when nothing in the library says it.',
    photos: 'archy_photo for a new photo of a practice or its people, sized for its frame (width and height); list_assets for the team\'s own photos.',
    product: await productCatalog().catch(() => [] as string[]),
  };
}

export async function brandPack(medium: Medium) {
  const logos = await logoLinks().catch(() => null);
  return {
    medium,
    logos: logos ?? 'Logo files are not available right now.',
    logo_use: 'wordmark_royal on white and light grounds; wordmark_white on Navy and blue; the symbol only where the wordmark has no room (a slide footer, an avatar). Use the PNG in Google Docs and Slides, the SVG in artifacts.',
    colours: COLOUR_ROLES,
    type: { headings: 'Onest SemiBold (600), tight tracking (about -2%)', body: 'Inter Regular (400) and Medium (500)', google_fonts: 'Both are Google Fonts.' },
    rules: SHARED,
    [medium]: BY_MEDIUM[medium],
    ...(medium === 'google_slides' ? { layouts: await layoutGuide().catch(() => 'The layout guide is not available right now.') } : {}),
    ...(WHERE[medium] ? { pictures: await pictures(medium) } : {}),
    masters: MASTERS.filter((m) => m.medium === medium).length
      ? MASTERS.filter((m) => m.medium === medium)
      : 'No master file for this medium yet: build it from this pack.',
  };
}
