import { z } from 'zod';

// What a requester's Claude sends to make_google_doc: content and structure only. Every block is a
// component of the Doc master (Paper › Master - Docs); nothing here sets a font, size or colour.

const text = (max: number) => z.string().trim().min(1).max(max);
const lead = z.union([text(400), z.object({ lead: text(60).describe('A short bold lead-in, with its colon ("The driver:").'), text: text(400) })]);

// split-photo was replaced by photo-top (2026-12): still accepted from older calls and made as photo-top.
export const COVERS = ['navy-pixel', 'photo-band', 'royal-figure', 'mascot-navy', 'mascot-royal', 'mascot-white', 'photo-top', 'split-photo', 'editorial'] as const;
export const CLOSINGS = ['next-steps', 'contact', 'thank-you'] as const;

export const block = z.discriminatedUnion('type', [
  z.object({ type: z.literal('paragraph'), text: text(2000).describe('Normal text. **bold** and [a link](https://…) are kept.') }),
  z.object({ type: z.literal('subheading'), text: text(80).describe('Heading 2.') }),
  z.object({ type: z.literal('bullets'), items: z.array(lead).min(1).max(12) }),
  z.object({ type: z.literal('numbered'), items: z.array(lead).min(1).max(12) }),
  z.object({ type: z.literal('checklist'), items: z.array(text(200)).min(1).max(12).describe('Tasks; native Google checkboxes.') }),
  z.object({
    type: z.literal('table'),
    columns: z.array(text(40)).min(2).max(5),
    rows: z.array(z.array(z.string().max(300))).min(1).max(30),
    groups: z.array(z.object({ before_row: z.number().int().min(0), label: text(40) })).optional().describe('Group rows (a band label across the table) placed before a row index, like the full-page table.'),
    widths: z.array(z.number().positive()).optional().describe('Relative column widths (they are scaled to the page).'),
    accent_column: z.number().int().min(0).optional().describe('A column set in Royal Blue (a date, a price).'),
  }),
  z.object({ type: z.literal('callout'), label: text(40).optional().describe('Small label on top ("Why it matters").'), text: text(600) }),
  z.object({ type: z.literal('stats'), items: z.array(z.object({ value: text(10), label: text(80) })).min(2).max(4) }),
  z.object({ type: z.literal('stat_band'), value: text(8), label: text(40), text: text(160).describe('The Navy band with one big figure.') }),
  z.object({ type: z.literal('quote'), text: text(300), by: z.string().max(100).optional().describe('"Name · Role, Practice"; the name before " · " is set bold.') }),
  z.object({ type: z.literal('band'), number: z.string().max(3).optional(), label: z.string().max(40).optional(), title: text(60).describe('The Royal section band.') }),
  z.object({ type: z.literal('tip'), label: z.string().max(30).optional(), text: text(240).describe('The Archy tip: the mascot peeking into a grey box.') }),
  z.object({ type: z.literal('image'), url: z.string().min(6).describe('The picture: an https link to a JPG or PNG, an Assets image (asset:<id>, also what archy_photo and generate_image give), illustration:<id> or illustration:asset:<id>, mascot:<face>[/<pose>] (the flat Archy, whole body), mascot-2d:<figure or pose=…,facing=…>, product:<screen>[/<crop>] or element:<id> (get_brand_kit). Art keeps its whole shape on the white page.'), caption: z.string().max(200).optional(), height: z.number().min(100).max(1200).optional().describe('Height in page units (the text width is 975).') }),
  z.object({ type: z.literal('page_break') }),
]);
export type Block = z.infer<typeof block>;

const meta = z.object({ prepared_for: z.string().max(60).optional(), prepared_by: z.string().max(60).optional(), date: z.string().max(40).optional() });

export const docInput = z.object({
  title: text(120).describe('The Doc\'s name in Drive.'),
  cover: z.object({
    design: z.enum([...COVERS, 'none']).describe('navy-pixel: a client document from one person (demo recap). photo-band: an event or team recap (a photo band on top: send photo, else the Offsite team). royal-figure: a report led by one number. mascot-navy / mascot-royal / mascot-white: internal and friendly (onboarding, guides). photo-top: a program, partner or onboarding guide with one photo: the wordmark, a wide photo in a Royal frame, the words below (send photo, else the CDA booth). (split-photo is an old name for it.) editorial: a formal proposal with a three-part contents row. none: no cover.'),
    kicker: z.string().max(60).optional().describe('The small label ("Demo recap · Senoia Dental").'),
    title: z.array(text(60)).min(1).max(2).describe('One or two lines; the second line is set in the second colour.'),
    subtitle: z.string().max(200).optional(),
    meta: meta.optional().describe('navy-pixel: the Prepared for / by / Date row; other covers join them in the footer line.'),
    footer: z.string().max(90).optional().describe('The footer line of the other covers; built from meta when missing.'),
    figure: z.string().max(6).optional().describe('royal-figure only: the big number ("3.4×").'),
    figure_caption: z.string().max(120).optional().describe('royal-figure only: what the number is.'),
    contents: z.array(z.object({ number: text(3), title: text(40), page: z.string().max(12).optional() })).length(3).optional().describe('editorial only: the three-part contents row.'),
    photo: z.string().min(6).optional().describe('photo-band and photo-top only: the cover\'s photo instead of the master\'s (the Offsite team, the CDA booth): an archy_photo result or another Assets image (asset:<id>), or an https link. A photo of the occasion; it fills the photo area. The photo-top area is about 3:2 (967 × 612) and photo-band wide (about 3:2, full width): best a photo made for it (archy_photo with width and height, subject in the middle).'),
    photo_focus: z.object({ x: z.number().min(0).max(1).optional(), y: z.number().min(0).max(1).optional() }).optional().describe('Where the photo\'s subject is (0–1 across and down) so the crop keeps it; a little above the middle when not given (where faces usually are). Look at the cover in the page image and set it when a head or the subject is cut. A photo made for the area needs none.'),
  }),
  sections: z.array(z.object({
    eyebrow: z.string().max(60).optional().describe('Small label over the heading ("01 · What we heard").'),
    heading: z.string().max(90).optional().describe('Heading 1.'),
    new_page: z.boolean().optional().describe('Start this section on a new page (default: it follows the one before). Use it for a major part, not for every section: short sections run on.'),
    blocks: z.array(block).max(40),
  })).max(20),
  closing: z.object({
    design: z.enum([...CLOSINGS, 'none']),
    eyebrow: z.string().max(40).optional(),
    title: z.array(text(40)).min(1).max(2).optional().describe('Defaults: "Next steps"; "Let’s keep / talking."; "Thank you."'),
    steps: z.array(z.object({ title: text(80), text: z.string().max(160).optional() })).max(8).optional().describe('next-steps: numbered rows.'),
    after: z.array(block).max(10).optional().describe('next-steps: blocks after the steps (Resources...).'),
    callout: z.object({ title: text(60), text: text(240) }).optional().describe('next-steps: the light blue box at the end.'),
    person: z.object({ name: text(60), role: z.string().max(60).optional(), email: z.string().max(80).optional(), phone: z.string().max(30).optional() }).optional().describe('contact: who to reach.'),
    qr_url: z.string().url().optional().describe('contact: https link to a QR PNG; no QR without it.'),
    qr_caption: z.string().max(40).optional(),
    text: z.string().max(240).optional().describe('thank-you: the line under the title.'),
  }).optional(),
});
export type DocInput = z.infer<typeof docInput>;
