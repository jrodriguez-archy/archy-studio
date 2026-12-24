import { createMcpHandler, withMcpAuth } from 'mcp-handler';
import { verifyMcpToken } from '@/lib/mcp-auth';
import { z } from 'zod';
import { editCanvas, getCanvas, saveCanvas } from '@/lib/canvas-claude';
import { MissingRequired, pdfContactSheet, photoSpaces, prepareFill, render, renderComposition, type PhotoSpace } from '@/lib/renderer';
import { isTextPlaceholder } from '@/lib/fill';
import { EXPLORATION, EXPLORATION_BRANDS, MAX_HTML, SIZE, brandKit, checksFor, compose, differingFigures, fixCase, withStableIds } from '@/lib/compose';
import { randomUUID } from 'node:crypto';
import { findAsset, shortId } from '@/lib/asset-ids';
import { photoPlaceholder, placeholderNote, type Placeholder } from '@/lib/placeholders';
import { factsFor, factsFromSlots, matchTemplates, purposesFor } from '@/lib/match';
import { createProject, findProject, listProjects } from '@/lib/projects';
import { keepSet, resolveSet, saveRender } from '@/lib/renders';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { supabaseConfigured } from '@/lib/supabase/admin';
import { DAILY, LimitReached, createAsset, getAsset, limitReached, listAssets, listFolders, readAsset, shareAsset, useAi, type AiKind } from '@/lib/assets';
import { generateForFrame, pixelTone } from '@/lib/generate';
import { outpaintFor, type Edits, type Framing } from '@/lib/canvas-shared';
import { directFileLink, DIRECT_DAYS } from '@/lib/file-links';
import { keepLinkedImage } from '@/lib/keep-image';
import { extendPhoto } from '@/lib/outpaint';
import { createPhotoRequest, getPhotoRequest } from '@/lib/photo-requests';
import { reportMissing } from '@/lib/missing-templates';
import { choicesOf, comboFormats, listTemplates, loadConfig, loadManifest, resolveCombo, templateBrand, type TemplateConfig } from '@/lib/templates';
import { BRAND_IDS, type Brand } from '@/lib/brands';
import { hasDocAccess } from '@/lib/team';
import plugin from '@/plugins/archy-studio/.claude-plugin/plugin.json';
import { shareSet } from '@/lib/sets';
import { canSee, hasV2, viewerOf, type Viewer } from '@/lib/visibility';
import { DOC_SIZES, PAGE_FORMAT, directPdfLink, documentPages } from '@/lib/documents';
import { expandPagePieces } from '@/lib/document-pieces';
import { MEDIA, brandPack } from '@/lib/brand-pack';
import { canonicalLink, findOwnLink, saveLink, shareLink } from '@/lib/library-links';
import { cutout, pixelTone as pixelToneAsset, pixelsBehind, type PhotoSource } from '@/lib/photo-effects';
import { docInput } from '@/lib/google-docs/contract';
import { buildDoc } from '@/lib/google-docs/build';
import { googleAccess, googleConfigured } from '@/lib/google/oauth';
import { docIdOf, editedSinceStudio, exportPdf, makeChecklists, stampWritten, slidesIdOf, trashDoc, updateDoc, updateSlides, uploadAsDoc, uploadAsSlides } from '@/lib/google/drive';
import { BODY_BAND, checkPages } from '@/lib/google/pages';
import { deckInput } from '@/lib/google-slides/contract';
import { buildDeck } from '@/lib/google-slides/build';
import { checkSlides } from '@/lib/google/slide-check';
import { makePlate, modalConfigured } from '@/lib/archybot/modal';
import { finishPiecePhoto, startPiecePhoto } from '@/lib/archybot/piece';
import { cropArchy, placeArchy, startArchy, waitArchy, type Done } from '@/lib/archybot/archy';
import { placeNote, rejectNote } from '@/lib/archybot/why';
import { readJob } from '@/lib/archybot/jobs';
import { longResult, longTool, type ToolAnswer } from '@/lib/long-tool';
import { findDesigns } from '@/lib/find-designs';

import { loadRules } from '@/lib/templates';
import type { ArtRule } from '@/lib/art';
import { REGISTERS, findIllustrations, illustrationIndex, illustrationUrl } from '@/lib/illustrations';

// An art slot in get_template: what it can show and how to ask for it (lib/art.ts).
// A daily limit reached: Claude tells the person so (which limit, when one frees up), never as a failure.
const LIMIT_SAY = 'Tell the requester plainly that they reached their daily limit and when one frees up; it is not an error and nothing is broken.';
const limitSays = (e: LimitReached, instead = '') => `${e.message} ${LIMIT_SAY}${instead ? ` ${instead}` : ''}`;
async function limitAnswer(userId: string, kind: AiKind, instead = '') {
  return { isError: true, content: [{ type: 'text' as const, text: limitSays(await limitReached(userId, kind), instead) }] };
}

function artHelp(rule: ArtRule | undefined, v2 = false) {
  const accepts = rule?.accepts ?? ['mascot', 'mascot-2d', 'image'];
  // The illustration library is Studio 2.0 for now (find_illustrations is there).
  const shown = v2 ? accepts : accepts.filter((a) => a !== 'illustration');
  const how: Record<string, string> = {
    illustration: `illustration:<id> from find_illustrations${rule?.illustration ? ` (only ${rule.illustration.join(' or ')} here: find_illustrations with register "${rule.illustration[0]}")` : ' (ink for people and scenes, sticker for one object, fine for wide calm scenes)'}; not on the Royal theme`,
    'mascot-2d': 'mascot-2d:pose=<pose>[,facing=left|right] (poses: still, listen, look, tilt, laugh, jump, crush, float, wink, think, worry, bounce, hop, peek, nod, lookup, shrug), or mascot-2d:expression=<face> for him standing (neutral, happy, joyful, love, wink, thinking, worried)',
    mascot: 'mascot:<face> (neutral, happy, joyful, love)' + (rule?.form === 'body' ? ', or mascot:<face>/<pose> (listen, look, tilt, laugh, jump, crush)' : ''),
    image: 'an illustration or image: asset:<id> from list_assets, upload:<path>, or an https link',
  };
  return {
    art: {
      about: rule?.about ?? 'The graphic of the piece: choose the one that suits the message (the face and pose carry the mood); Studio draws the version made for the ground. Empty keeps the design\'s own.',
      accepts: shown.map((a) => how[a]),
      pick: 'Match the mood: happy / tilt for general, hiring, welcome; joyful / laugh, jump, bounce for celebrations and milestones; love / crush for thanks and referrals; wink for tips and offers; neutral / listen, think for questions and reminders. Face him toward the copy (facing). Vary across a set.' + (v2 && accepts.includes('illustration') ? ' When the message is about people, the practice or a scene rather than Archy, an illustration often says it better: find_illustrations with the message.' : ''),
    },
  };
}

export const runtime = 'nodejs';
export const maxDuration = 300;

// What Claude reads first. People without DOC get Archy alone: no word of a second brand.
const instructions = (withDoc: boolean) => `Archy Studio turns a marketing brief ("booth #1211 at the Chicago Midwinter Meeting, Feb 18 to 20") into finished PNGs from Archy's approved Paper templates. With the archy-studio plugin, its studio skill holds this whole guide: load it.

Core steps:
1. A template ID ("booth-icon-list", copied from the Studio app) or a /templates?t=<id> link: use that template (no match_templates), get_template, ask once only for its missing essential facts, render. "Keep it in set <id>" renders in that set.
2. Otherwise read the whole brief, list the facts it brings (event name, city, venue, date, time, booth, photos, logos, speaker...; match_templates' fact names) and call match_templates with the purpose (an ad needs it: a testimonial, an offer, a stat, a holiday...; list_templates gives each template's purpose).
3. Ask once, in one short message, for what is missing or would unlock a better template (the partner logo, the time). Never invent facts. A date without a year is the next time it comes: say which year you used when you deliver. Photos never hold a design back: templates with photos are made with placeholders close to the brief (pass render photo_ideas: per photo slot, the scene from the brief written as an art director), and the real photos are asked for in that same message (photos_to_ask_for).
4. With the answers, match_templates again and pick the best eligible template (offer two when equally good). Options are different templates, designs or themes, never the same design with other copy. None eligible: say what is missing; never force one.
5. get_template for slots and limits, then render. Essential content is always filled; an optional detail you lack is left out.
6. Copy that does not fit at the normal size is set smaller and delivered: say so and offer a shorter version you write (same facts, their wording) that keeps the normal size. When the answer says some copy is too small to read on a phone, first render the design or template it suggests in the same set and deliver the one where the copy reads best. When it says a large area is empty, look at the image: if something seems missing there, render a design with art or a photo in that place (or another template) in the same set and deliver the fuller one.
7. Deliver: the images, the links, which template and why in one line, what was left out, which photos are placeholders. Pass "Set: <id>" as set to every later render of the same brief.
All copy on designs in US English. "Explore", or no template fits: an exploration (get_brand_kit, then compose).

Templates:
- No template for the kind of piece or size (a LinkedIn banner, a flyer, an email header), even when templates are eligible by their facts, or match_templates has nothing: offer the closest template adapted, in one line (closest_made_for_another_purpose, or a format they can use instead), and make it if they take it. If nothing is close or they decline, call report_missing_template once (Marketing & Design see what is asked for) and offer an exploration in the same message; never promise a date for a template. When they asked to explore, skip this.
- A copy-only variation only when they ask for one, rendered without set so it stands on its own in the gallery.
- An optional detail you lack is left out with its label (no time: the date stays alone).
- Nothing holds a design back: an essential detail still missing after you asked prints as a visible [placeholder] (say so; render again when it comes), and copy that runs long is set smaller. Short copy needs no padding: the design fills its room by itself (the headline takes the size and lines its room allows, the logo stays at the bottom); never add words to fill space. A headline on three or four big lines is right.
- Designs and themes: some templates come in several designs (layouts) and themes (White, Royal Blue, Navy) with the same slots, each with what it is best for (list_templates, get_template, match_templates' choose_design_and_theme). Choose the design and theme that best fit the content (the photo they have, the headline, the tone), not the default by habit; the default only when nothing points elsewhere, and a design they ask for always. Say in one line which you chose and why. When two fit equally well, render both in the same set and say which is which. Within one event or campaign, every piece keeps the same theme. get_template with the design and theme gives that combination's limits; some slots exist only in some designs (only_in_designs). Another design or theme of a design already made is a new render with the same facts and set, not a Canvas recolour.
- Event page cover (1200×900, the Webflow event page thumbnail), a format of the event templates: never part of "all formats". After the social formats, offer it in one short line; if they want it, render formats: ["cover"] with the same facts, design, theme and set. It splits the headline in two and prints "Booth" with the number by itself; its own photos (a city or venue ground, on a few covers a guest photo) come as placeholders when the brief has none (ask for the real ones); its short cover-subhead is written from the brief, never the template's sample.
- Projects (gallery folders, one per design): only when the requester names one ("save it in Chicago Midwinter"): list_projects and pass it to render; if it does not exist, create_project (shared with the team unless only for them). Never ask about projects otherwise.
- Sets: all designs from one brief (more formats, retries after shortening copy, other templates or options) pass the same set. A new brief starts without set.
- Keep the template's fixed text and design; only the slots change.

Photos and logos:
- People are always the person's real photo: from the team's images (list_assets; a cutout without background works best) or an https link to a cutout PNG. Never generate a person or pass someone else's photo as theirs; until it comes, a generic stand-in portrait holds the place: say plainly that the face is a placeholder, so nobody posts it. A photo attached in the chat (Studio cannot read it) or on their computer: make the design with its placeholder, give one link for every photo still missing (request_photos), and when they say they are done, get_photos and render again with the same set.
- A product or scene photo goes in a design where it runs edge to edge (Photo Product, Photo Headline, a full-bleed ground); a small photo in a box beside the copy looks unfinished. When the piece has no strong photo, pick a design with an art slot and an illustration instead.
- An https image (Notion, Drive or another signed link) is kept in Assets on first use, so the design outlives the link; if the link no longer opens, request_photos.
- Partner and sponsor logos come as https links (PNG or SVG), set in the design's colour at an optically balanced size.
- Framing: a photo is cropped to its frame from its centre. Look at every render: when what matters (a face, a tattoo, a product) is cut off or hidden behind the design (a pixel band, the copy), render again with framing for that slot: focus_x / focus_y (0–100 %, where the subject is, across and down) keep it at the frame's centre as far as the photo allows; zoom above 1 comes closer. When the photo is too tall or too wide to show the subject whole, zoom below 1 with fill_around: true: AI paints the rest of the scene around it (it can invent details: look, and say it was extended). Canvas opens the framing as rendered.

Links: each format gives "Download (2x PNG)" (lasting, for people signed in to Studio: the one to share), "File" (no sign-in, a few days: save files with it) and "Edit in Canvas" (where the requester fixes copy, colours, images or sizes by hand).

${withDoc ? `Brands: Studio makes work for two brands that never mix. Archy (default) and DOC, the Dental Ownership Collective (ownership education for dentists; Archy appears on DOC only as its sponsor). When the brief is for DOC (it says DOC, Dental Ownership Collective, Foundations / Startup / Acquisition tracks), pass brand: "doc" to list_templates, match_templates, list_assets, list_projects and create_project. Never put an Archy template, image or project on a DOC brief or the other way round. DOC templates come in five themes (Foundations, Startup, Acquisition, Dark, Light); never invent a DOC figure, price, date or quote.

` : ''}Explorations${withDoc ? ' (Archy only; DOC is not in explorations yet)' : ''}: a new design outside the templates. When the requester asks to explore, for something new or without a template ("explore", "something different", "not a template"), go straight to it, without match_templates; otherwise it comes after the closest template. Call get_brand_kit once (its rules, guides and pieces are how an exploration is built: follow them), then compose each format as HTML in the kit. Start with the format they need; more only when asked. A reference in the brief (a mock-up made in ChatGPT or another tool) is rebuilt in the brand: keep its idea, message, hierarchy and composition, and redo its type, colours, logo and images with the kit; pass it as reference so Design sees both (one only in the chat: request_photos with a "Reference" item first). Everything the brief asks for (a feature strip, a tagline, a CTA, a URL) goes in every format: rebalance to make room; when changing or leaving out an element would read better, deliver the full version and propose the change next to it, never drop one silently. Every format is saved; look at every image as a designer would, fix what a designer would (the check's notes are guides: the design intent wins), then compose again with the same set. Options are different compositions (image-led or typographic, ground, where the copy sits). Say which images are AI-generated, and plainly that it is an exploration Design will review, not an approved template. Explorations open in Canvas like any design; a new layout, ground or format is a new compose with the same set.

Canvas (live editing with the person): when they ask to change a design they have open in Studio's Canvas ("make the headline shorter", "recolour it light", "use a ticket icon", "fix the alignment"), you are the designer: get_canvas, then make the change yourself with edit_canvas (they watch it live and can undo it), referring to components by their id. Each answer lists the Inspector's suggestions: fix the ones your change caused, with fix: "all" (its exact fixes) or your own change, and check again. Never tell the person how to do something by hand when you can do it. When a change could go in more than one place (a photo, with a ground photo and a guest photo on the design), ask once where, in plain words. Change only what they ask: copy that does not come from the brief (a template sample, another event's details) is pointed out and a version from the brief offered, not rewritten on your own. The formats of a set follow each other while Canvas is open (copy, images, recolour): when they ask for a change in one format only, say the others change too unless they unsync that format (its label in Canvas), and say when formats end up different. Brand colours only; the brand logo${withDoc ? ' (Archy logo, DOC lockup)' : ''} can only be moved, aligned or scaled. save_canvas only when they ask.

When something fails: a tool asks to sign in, or the Archy Studio tools stop answering or disappear mid-conversation (the session expired): only they can sign in again. Give the steps, numbered: type /mcp and send it, find archy-studio ("needs auth"), click Sign in, sign in with their Archy email and click Allow, then say they are done; continue the design once the tools answer. A service error: try once more; if it fails again, tell them to send the error to Marketing & Design.`;

type Content = { type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string };

// A saved design's links: each format lists the addresses, and the answer explains them once.
const linksOf = (origin: string, id: string) => `Download (2x PNG): ${origin}/api/file/${id} · File: ${directFileLink(origin, id)} · Edit in Canvas: ${origin}/canvas/${id}`;
// How Claude reads a photo for Archy, and reviews the result (from the Archybot handoff).
const ARCHY_READING = 'The vision, all coordinates in shares of the image (0 to 1, x from the left, y from the top; the grid marks tenths): heads, one [x, y] per person at the centre of the face (not the hair or the top of the head; check each one, a point that misses the face breaks the person masks); people, one tight box [x0, y0, x1, y1] per person in the same order (overlapping people: each box only that person); hands, a box around every visible hand or pair of hands; keepout, tight boxes around objects Archy must not stand on (laptops, keyboards, cups, plants, papers, sinks, monitors); target, [x, y] on the surface where their attention is and where Archy could stand (the free spot of the table or counter); light (window, flash or night) and light_side (left, right or front); mode, look (they look at or toward Archy) or busy (their own work).';
const ARCHY_REVIEW = 'Archy faces and looks at the people or what they do, never a wall; real scale, about 30 cm, never giant, never a speck, never cut by the edge; on a real surface (counter, desk, table, shelf) or floating at the people\'s depth, never on the floor, a person, hands, keyboards or screens, his face never covered; behind people he is covered cleanly (no ghosting); one shadow, on the real surface, ending at its edge, never darker than the real shadows nearby; his light matches the photo; in a design, never under its text, logo, button, shade or panel. The photo itself: natural hands and faces, no invented text.';
// Share of the room inside the margins left empty in one block before the render answer mentions it.
// On every template's sample copy only Big Offer (29-36 %, the side the 8 recreations found empty) and the
// DOC designs built on emptiness (40-55 %, HOLE_INTENDED) pass 30 %.
const HOLE_SHARE = 0.3, HOLE_INTENDED = 0.4, HOLE_OVER = 0.12;
const LINKS_NOTE = `Links: "Download (2x PNG)" lasts (for people signed in to Studio): the one to share. "File" works without signing in for ${DIRECT_DAYS} days: use it to save the PNG. "Edit in Canvas" is where the requester changes copy, colours, images or sizes by hand.`;

// DOC is only for the people an admin turned it on for (Admin › Team). Everyone else gets a server where
// it does not exist: no brand parameter (Archy), a DOC template answers like one that is not there, and
// a DOC design in Canvas is not found.
type Server = Parameters<Parameters<typeof createMcpHandler>[0]>[0];
const docSeen = new Map<string, { ok: boolean; at: number }>();
async function docFor(email: string | undefined): Promise<boolean> {
  if (!email || !supabaseConfigured()) return false;
  const seen = docSeen.get(email);
  if (seen && Date.now() - seen.at < 60_000) return seen.ok;
  const ok = await hasDocAccess(email).catch(() => false);
  docSeen.set(email, { ok, at: Date.now() });
  return ok;
}
const noTemplate = async (template: string, withDoc: boolean) => ({ isError: true, content: [{ type: 'text' as const, text: `No template "${template}". Templates: ${(await listTemplates(withDoc ? undefined : 'archy')).map((t) => t.id).join(', ')}.` }] });
function archyOnly(server: Server) {
  const register = server.registerTool.bind(server) as (...a: unknown[]) => unknown;
  server.registerTool = ((name: string, config: { inputSchema?: z.ZodObject }, cb: (args: unknown, ctx: unknown) => unknown) => {
    const branded = !!config.inputSchema?.shape.brand;
    const inputSchema = branded ? config.inputSchema!.omit({ brand: true }) : config.inputSchema;
    return register(name, { ...config, inputSchema }, async (args: unknown, ctx: unknown) => {
      const a = (args ?? {}) as { template?: unknown };
      if (typeof a.template === 'string' && (await templateBrand(a.template).catch(() => null)) === 'doc') return noTemplate(a.template, false);
      return cb(branded ? { ...a, brand: 'archy' } : args, ctx);
    });
  }) as Server['registerTool'];
}

// Studio 2.0 (Admin › Team, per person): the gallery is this person's library, private by default.
const V2_INSTRUCTIONS = `

Changes from the chat: most people never open Canvas; they ask you. When they ask to change a design they made (by its link, its name, or "the last one"), you make it: get_canvas with its Canvas id or link ("latest" for their newest design; it lists the other formats of the design with their ids), edit_canvas the change in every format of the design (formats do not follow each other outside Canvas), look at each result, then save_canvas each one and deliver the new links. A change Canvas cannot make (another template, design or layout) is a new render or compose with the same set.

Their words: the requester owns what the design says. Facts and copy they give (names, dates, prices, claims, the headline they wrote) go in exactly as written; you never reword, shorten or "improve" them on your own. When you think a line could be better (it runs long, it reads unclear), deliver theirs and suggest yours next to it, for them to choose. Copy you write yourself (a headline from a brief that had none) is fair to shape.

Images that tell the message: the designs that beat the old ones carry an image of the brief's own moment (a team in new scrubs for a scrubs offer, a family dinner for "spend the holidays with your family", the three prizes of a sweepstakes), not a generic scene or an empty ground. When the brief brings no image, prefer the design with a photo or art slot that can show its moment over the plain one by habit, and make that image: photo_ideas in render written from the brief, archy_photo, an illustration from find_illustrations (make_illustration when nothing fits). Look at it before delivering. Never for a named person (always their real photo).

Photos: a photo of people or of a practice (a hygienist with a patient, a front desk moment, owners at an event) is made with archy_photo, Archy's own photo style; generate_image stays for what is not a photo of people (an object, a still life, a texture). Archy (the mascot) inside a photo, on its own or in a design's photo: archybot_plate, then archybot_place. edit_photo removes a background, puts the pixel grain behind a person (pixels_behind) or turns a place into the grain (pixel_tone), and saves the result in Assets. Use it when they ask, and when a person photo they bring should be a cutout for the design. A photo attached in the chat: request_photos first, then edit_photo the asset that arrives.

Beyond social pieces: Studio is the brand behind anything they need. A one-pager, a follow-up or demo recap, a guide, a proposal or a short report: compose_document (get_brand_pack with medium "document" first), and give its PDF link. A Google Doc: make_google_doc (Studio builds it from the Doc master in their Drive; the first time they connect Google). A Google Slides deck: make_google_slides (Studio builds it from the Deck Master; read the layouts with get_brand_pack google_slides first). An artifact you make with your own tools, or a Google Doc or deck when those tools are not available: get_brand_pack for that medium first and follow it (its logo links, colours, type and styles), then save_to_library so it is in their library. Their facts and words go in as given; never invent figures, prices, dates or claims.
Studio's own files stay behind the scenes: never name the Doc master, the Deck Master or a Paper master to the person; say it is made in the Archy design or with the Archy layouts.

Illustrations: Archy's library of drawings (black ink, one Royal accent; registers ink for people in a scene, sticker for one object, fine for a wide calm scene). Art slots that list illustrations take one as illustration:<id> from find_illustrations, chosen for the piece (the Night Out templates follow the evening's activity: a sticker, or an ink scene of people at it, and Night Out Scene's headline should fit the activity); Studio draws the version for each format's shape and ground. In explorations an illustration suits lighter pieces (data-piece="illustration"), never next to the mascot as the picture, never straight on Royal. Nothing in the library says it: make_illustration draws one in the same style; look at it before using it.

Library and sharing: what this person makes (designs, explorations, images) is private: only they see it in Studio (and the admin) until they share it. Never share on your own: when they ask to share something with the team (or make it private again), call share. Filing a design in a team project (shared) shares it too. Projects you create are private unless they ask for a team project. When you deliver, say in a few words that it is private until they share it, only the first time in a conversation.`;

const handlerFor = (withDoc: boolean, v2: boolean) => createMcpHandler(
  (server) => {
    if (!withDoc) archyOnly(server);
    server.registerTool(
      'list_templates',
      {
        title: 'List templates',
        description: `The templates${withDoc ? ' of one brand (Archy by default, or DOC)' : ''}, with what each is for, its formats, designs and themes (when it offers several) and editable slots.`,
        inputSchema: z.object({ brand: z.enum(BRAND_IDS).default('archy').describe('archy (default) or doc: the brand the requester is working for. DOC = Dental Ownership Collective, a separate brand.'), }),
        annotations: { readOnlyHint: true },
      },
      async ({ brand }) => {
        const manifests = await listTemplates(brand, v2);
        const list = await Promise.all(manifests.map(async (m) => {
          const c = await loadConfig(m.id);
          return {
            template: m.id,
            title: c.title,
            category: c.category,
            purpose: c.purpose,
            description: c.description,
            use_when: c.useWhen,
            not_when: c.notWhen,
            formats: Object.fromEntries(Object.entries(m.formats).map(([k, f]) => [k, f.label])),
            ...(choicesOf(c) ?? {}),
            default: m.default,
            slots: Object.keys(m.slots),
          };
        }));
        return { content: [{ type: 'text', text: JSON.stringify(list) }] };
      },
    );

    server.registerTool(
      'get_template',
      {
        title: 'Get template',
        description: 'Slots of one template: type, example, which are required, what happens when one is missing, and measured length limits per format. On templates with several designs and themes, the limits are those of the design and theme asked for (default when not given).',
        inputSchema: z.object({
          template: z.string().describe('Template id from list_templates, e.g. "ae-spotlight"'),
          design: z.string().optional().describe('Design id from list_templates (templates that offer several), e.g. "the-arch"'),
          theme: z.string().optional().describe('Theme id from list_templates (templates that offer several), e.g. "navy"'),
        }),
        annotations: { readOnlyHint: true },
      },
      async ({ template, design, theme }) => {
        const m = await loadManifest(template).catch(() => null);
        if (!m) return noTemplate(template, withDoc);
        const c = await loadConfig(template);
        let combo;
        try { combo = resolveCombo(m, design, theme); } catch (e) { return { isError: true, content: [{ type: 'text', text: e instanceof LimitReached ? limitSays(e) : (e as Error).message }] }; }
        const allRules = await loadRules(template, m).catch(() => null) as { art?: Record<string, ArtRule>; designs?: Record<string, { art?: Record<string, ArtRule> }> } | null;
        const artRules = { ...allRules?.art, ...(combo ? allRules?.designs?.[combo.design]?.art : undefined) };
        // Limits and slot presence of this design × theme, keyed by plain format.
        const keyOf = (f: string) => (combo?.key ? `${f}--${combo.key}` : f);
        const formats = comboFormats(m, combo);
        const inCombo = (k: string) => !m.slots[k].perFormat || Object.keys(formats).some((f) => keyOf(f) in m.slots[k].perFormat!);
        const designsWith = (k: string) => m.default && Object.keys(m.designs ?? {}).filter((d) => {
          const key = d === m.default!.design ? null : Object.keys(m.combos ?? {}).find((x) => x.startsWith(`${d}--`));
          return Object.keys(m.formats).some((f) => (key ? `${f}--${key}` : f) in (m.slots[k].perFormat ?? {}));
        });
        const optional = new Set(c.optional ?? []);
        const derivedFrom = (k: string) => c.derive?.[k]?.from;
        // Slots only some formats draw (the cover's ground photo, an OG without the venue line).
        const formatsWith = (k: string) => Object.keys(formats).filter((f) => !m.slots[k].perFormat || keyOf(f) in m.slots[k].perFormat!);
        const slots = Object.fromEntries(Object.entries(m.slots).filter(([k]) => inCombo(k)).map(([k, s]) => [k, {
          type: s.type,
          only_in_designs: m.default && designsWith(k)!.length < Object.keys(m.designs ?? {}).length ? designsWith(k) : undefined,
          only_in_formats: formatsWith(k).length < Object.keys(formats).length ? formatsWith(k) : undefined,
          example: s.type === 'text' ? (Object.entries(s.perFormat ?? {}).find(([f]) => f === keyOf('post'))?.[1] as { sample?: string } | undefined)?.sample ?? s.default : undefined,
          essential: s.type === 'art' || s.type === 'icon' ? false : !optional.has(k),
          ...(s.type === 'art' ? artHelp(artRules?.[k], v2) : s.type === 'icon' ? { icon: 'a Hugeicons export name (e.g. Calendar03Icon, Message01Icon) that says what its item is; empty keeps the design\'s icon' } : {}),
          fact: s.type === 'art' || s.type === 'icon' ? undefined : c.facts?.[k] ?? 'copy written from the brief',
          when_missing: s.type === 'art' ? 'the design keeps its own graphic' : c.facts?.[k] === 'qr-code' ? 'a sample QR that opens archy.com until the practice gives its own: ask for it' : s.type === 'icon' ? 'the design keeps its own icon' : s.type === 'image' && !optional.has(k)
            ? derivedFrom(k) ? `derived from ${derivedFrom(k)}; otherwise a placeholder photo until the real one comes` : 'a placeholder photo until the real one comes: render anyway and ask for it'
            : !optional.has(k)
            ? derivedFrom(k) ? `derived from ${derivedFrom(k)}; otherwise ask, or use another template` : 'ask for it, or use another template (match_templates)'
            : 'left out with its label, the layout closes up',
          limits: s.limits && Object.fromEntries(Object.keys(formats).filter((f) => s.limits![keyOf(f)]).map((f) => [f, s.limits![keyOf(f)]] as const).map(([f, l]) => [f,
            k === 'headline'
              ? `about ${l.maxCharsPerLine} characters per line at full size; it takes as many lines as its room allows (the sample uses ${l.maxLines}) and stays as big as it can, shrinking to ${l.fontSize.min}px (from ${l.fontSize.max}px) only when the room runs out`
              : `${l.maxCharsPerLine} characters per line at full size, up to ${l.maxLines} line${l.maxLines > 1 ? 's' : ''}; the type can shrink to ${l.fontSize.min}px (from ${l.fontSize.max}px) to fit a bit more`])),
        }]));
        return {
          content: [{
            type: 'text',
            text: JSON.stringify({
              template, title: c.title, use_when: c.useWhen, not_when: c.notWhen,
              ...(combo ? {
                design: combo.design, theme: combo.theme,
                ...(choicesOf(c) ?? {}),
              } : {}),
              formats: Object.fromEntries(Object.entries(formats).map(([k, f]) => [k, `${f.width}×${f.height}`])),
              slots, guidance: c.guidance,
              notes: 'Limits are measured guides; render is the final check and reports the exact maximum when copy does not fit.',
            }),
          }],
        };
      },
    );

    server.registerTool(
      'match_templates',
      {
        title: 'Match templates to a brief',
        description: 'Which templates can be made with the facts a brief brings, best first, and what each other template is missing. Call it after reading the brief, and again after asking for missing facts.',
        inputSchema: z.object({
          facts: z.array(z.enum(factsFor(withDoc))).describe(`Facts the brief brings. person = the name of the person featured; ground-photo = a city or venue photo for an event page cover background; guest-photo = people enjoying a venue; ad-photo = a scene photo that shows a product claim (photo-led ads)${withDoc ? '; stat = a real, sourced figure (DOC); object-photo = a staged photo that is the idea of a DOC ad' : ''}.`),
          purpose: z.enum(purposesFor(withDoc)).optional().describe('What the design is for (list_templates gives each template\'s purpose). Always pass it for an ad (a testimonial, an offer, a stat, a holiday...): most ads need no fact beyond their copy, so without it they all look equally eligible.'),
          brand: z.enum(BRAND_IDS).default('archy').describe('archy (default) or doc: the brand the requester is working for. DOC = Dental Ownership Collective, a separate brand.'),
          formats: z.array(z.string()).optional().describe('Formats that will be rendered, as in render (e.g. ["post", "cover"]); photos_to_ask_for lists the photos they draw. Default: as render (all but the cover; the cover alone for event-cover).'),
        }),
        annotations: { readOnlyHint: true },
      },
      async ({ facts, purpose, brand, formats }) => {
        const all = await matchTemplates(facts, purpose, brand, formats, v2);
        const eligible = await Promise.all(all.filter((m) => m.eligible).slice(0, 6).map(async (m) => {
          // Several designs or themes: what each is best for, so the choice follows the content.
          const choose = choicesOf(await loadConfig(m.template).catch(() => ({} as TemplateConfig)));
          return { template: m.template, title: m.title, purpose: m.purpose, shows: m.shows, not_shown: m.unused, ...(m.photos.length ? { photos_to_ask_for: m.photos } : {}), ...(choose ? { choose_design_and_theme: choose } : {}) };
        }));
        const almost = all.filter((m) => !m.eligible && m.missing.length <= 2).slice(0, 6).map((m) => ({ template: m.template, title: m.title, needs: m.missing }));
        // No template for this purpose: the closest ones made for something else, to offer adapted.
        const closest = purpose && !eligible.length && !almost.length
          ? (await matchTemplates(facts, undefined, brand, undefined, v2)).filter((m) => m.eligible).slice(0, 3).map((m) => ({ template: m.template, title: m.title, purpose: m.purpose, shows: m.shows }))
          : [];
        const note = !eligible.length && !almost.length ? 'No template fits this brief. Offer the closest one adapted when it works; if not, or when the requester declines it, call report_missing_template.' : undefined;
        return { content: [{ type: 'text', text: JSON.stringify({ eligible, would_fit_with_more_info: almost, ...(closest.length ? { closest_made_for_another_purpose: closest } : {}), ...(note ? { note } : {}) }) }] };
      },
    );

    server.registerTool(
      'get_brand_kit',
      {
        title: 'Get the brand kit for an exploration',
        description: 'The brand kit for explorations (designs for a brief no template covers): the formats and safe areas, the tokens, the grounds and pixel textures, type scale and spacing, and the pieces to copy (logo, button, pill, label and value, rulers, photo, shade). Read it before the first compose of a conversation.',
        inputSchema: z.object({ brand: z.enum(BRAND_IDS).default('archy') }),
        annotations: { readOnlyHint: true },
      },
      async ({ brand }) => {
        try {
          return { content: [{ type: 'text', text: await brandKit(brand, { illustrations: v2 }) }] };
        } catch (e) {
          return { isError: true, content: [{ type: 'text', text: e instanceof LimitReached ? limitSays(e) : (e as Error).message }] };
        }
      },
    );

    server.registerTool(
      'generate_image',
      {
        title: 'Generate an image for an exploration',
        description: `An AI image (Nano Banana) for one frame of an exploration, at that frame's exact shape: editorial, magazine-quality, realistic photography with a subject large and close and something happening (a hygienist showing a patient their plan on a tablet, hands checking in at a front desk), never an empty room. When the object is the idea (a giant prop, a product), a studio still life on a seamless colour backdrop: say so ("studio still life, no people") and it stays as described. Write the prompt as an art director (subject, action, moment, framing, light); a weak prompt is pushed that way too. Generic people are welcome. Never a specific real person (an AE or a speaker is always their real photo), a specific real venue presented as itself, or a logo. Text in the scene is fine as long as it stays out of where the copy goes (copy_space keeps that part calm). In a piece with an image, the image is the subject: make it for the whole artboard. It joins Assets as a generated image; use it in compose as data-image="asset:<id>". Each person makes ${DAILY.explore} images a day: make one, look at it, and only then another. Tell the requester which images are AI-generated.`,
        inputSchema: z.object({
          prompt: z.string().min(10).max(800).describe('What the image shows, concretely ("a bright, modern dental front desk with a tablet on the counter, morning light, shallow depth of field"). In English.'),
          width: z.number().int().min(SIZE.min).max(SIZE.max).describe('Width of the frame the image fills, in px.'),
          height: z.number().int().min(SIZE.min).max(SIZE.max).describe('Height of the frame the image fills, in px.'),
          copy_space: z.enum(['top', 'bottom', 'left', 'right', 'none']).default('none').describe('Where copy will sit over the image: that part is kept calm.'),
          pixel_tone: z.enum(['royal', 'navy', 'ice']).optional().describe('Also make a Pixel Tone version (Archy\'s dithered grain in two brand tones): only for a place used as a quiet texture behind a typographic piece, never when the image is the subject, never with people in it.'),
          brand: z.enum(BRAND_IDS).default('archy'),
        }),
      },
      async ({ prompt, width, height, copy_space: copySpace, pixel_tone: tone, brand }, ctx) => {
        if (!EXPLORATION_BRANDS.includes(brand)) return { isError: true, content: [{ type: 'text', text: 'Images for explorations are for Archy only for now.' }] };
        const owner = userIdOf(ctx);
        if (!owner || !supabaseConfigured()) return { isError: true, content: [{ type: 'text', text: 'Generating images needs a signed-in Studio account.' }] };
        if (!(await useAi(owner, 'explore'))) return limitAnswer(owner, 'explore', 'Meanwhile use a team photo (list_assets) or a placeholder, and say so.');
        try {
          const png = await generateForFrame({ prompt, width, height, copySpace, brand });
          const name = prompt.length > 48 ? `${prompt.slice(0, 47)}…` : prompt;
          const asset = await createAsset({ ownerId: owner, body: png, type: 'image/png', name, kind: 'generated', prompt, brand });
          const content: Content[] = [{ type: 'image', data: (await previewOf(png)).toString('base64'), mimeType: 'image/jpeg' }];
          let text = `Generated (AI): asset:${shortId(asset.id)} for a ${width}×${height} frame. Use data-image="asset:${shortId(asset.id)}" with background-size: cover. Look at it before using it.`;
          if (tone) {
            const toned = await pixelTone(png, { width, height }, tone);
            const t = await createAsset({ ownerId: owner, body: toned, type: 'image/png', name: `${name} · Pixel Tone ${tone}`, kind: 'pixel', parentId: asset.id, brand });
            content.push({ type: 'image', data: (await previewOf(toned)).toString('base64'), mimeType: 'image/jpeg' });
            text += `\nPixel Tone (${tone}): asset:${shortId(t.id)}, sized for this frame (background-size: cover).`;
          }
          content.push({ type: 'text', text });
          return { content };
        } catch (e) {
          const msg = (e as Error).message;
          return { isError: true, content: [{ type: 'text', text: e instanceof LimitReached ? limitSays(e) : /auth|oidc|api key|unauthorized|403|401/i.test(msg) ? 'Image generation is not set up yet (AI Gateway).' : msg }] };
        }
      },
    );

    server.registerTool(
      'pixel_tone',
      {
        title: 'Pixel Tone a photo',
        description: 'Archy\'s Pixel Tone on a photo for one frame of an exploration: the photo redrawn as a dithered grain in two brand tones (royal on blue grounds, navy on dark, ice on light), the way the event covers treat a venue. For a city, an office or a practice used as a quiet texture behind a typographic piece (the whole artboard, or the ground of a block). Never on people, never when the photo is the subject (the subject gets lost in the grain). Free (no AI). The result joins Assets; use it as data-image="asset:<id>".',
        inputSchema: z.object({
          image: z.string().describe('The photo: asset:<id>, an upload: value from list_assets, or an https link.'),
          width: z.number().int().min(SIZE.min).max(SIZE.max).describe('Width of the frame it fills, in px.'),
          height: z.number().int().min(SIZE.min).max(SIZE.max).describe('Height of the frame it fills, in px.'),
          tone: z.enum(['royal', 'navy', 'ice']),
          brand: z.enum(BRAND_IDS).default('archy'),
        }),
      },
      async ({ image, width, height, tone, brand }, ctx) => {
        const owner = userIdOf(ctx);
        if (!owner || !supabaseConfigured()) return { isError: true, content: [{ type: 'text', text: 'Pixel Tone needs a signed-in Studio account.' }] };
        try {
          let v = /^https:\/\//i.test(image) ? await keepLinkedImage(image, { ownerId: owner, brand, name: 'Photo (from a link)' }) : image.trim();
          let parent: string | null = null;
          if (v.startsWith('asset:')) {
            const a = await findAsset(v.slice(6));
            if (!a) return { isError: true, content: [{ type: 'text', text: `Unknown asset: ${v.slice(6)}. Use an ID from list_assets.` }] };
            parent = a.id;
            v = `upload:${a.path}`;
          }
          if (!v.startsWith('upload:')) return { isError: true, content: [{ type: 'text', text: 'Give the photo as asset:<id>, an upload: value or an https link.' }] };
          const { body } = await readAsset(v.slice(7));
          const toned = await pixelTone(body, { width, height }, tone);
          const t = await createAsset({ ownerId: owner, body: toned, type: 'image/png', name: `Pixel Tone ${tone} ${width}×${height}`, kind: 'pixel', parentId: parent, brand });
          return { content: [
            { type: 'image', data: (await previewOf(toned)).toString('base64'), mimeType: 'image/jpeg' },
            { type: 'text', text: `Pixel Tone (${tone}): asset:${shortId(t.id)}, sized for a ${width}×${height} frame (background-size: cover).` },
          ] };
        } catch (e) {
          return { isError: true, content: [{ type: 'text', text: e instanceof LimitReached ? limitSays(e) : (e as Error).message }] };
        }
      },
    );

    server.registerTool(
      'compose',
      {
        title: 'Compose an exploration',
        description: 'Draw a new design in the brand kit for a brief no template covers (an exploration, not an approved template): you write each format as HTML (read get_brand_kit first), Studio puts in the real logo, icons, textures and images, renders it and reads it against the brand. Every format is saved in the gallery labelled Exploration, with its download links, and comes back with what a designer would still look at (the logo and its air, fonts, text cut off or overlapping, text that does not read on its ground, a photo cutting across the piece, a floating person, a hole, Sky as a ground…), the strongest first. These are guides, never refusals: fix what serves the design and compose again with the same set; when the intent asks for something else (a paragraph as the hero, a quiet headline), keep it. Look at every image before showing it.',
        inputSchema: z.object({
          title: z.string().min(3).max(80).describe('The design\'s name in the gallery, in English ("Spring webinar · LinkedIn banner").'),
          formats: z.array(z.object({
            name: z.string().regex(/^[a-z0-9][a-z0-9-]{1,39}$/).describe('Plain format name: post, square, stories, og, linkedin-banner, email-header…'),
            width: z.number().int().min(SIZE.min).max(SIZE.max),
            height: z.number().int().min(SIZE.min).max(SIZE.max),
            html: z.string().min(20).max(MAX_HTML).describe('The artboard\'s content: HTML with inline styles in the brand kit (tokens, data-piece="logo", data-icon, data-texture, data-image).'),
          })).min(1).max(4),
          brand: z.enum(BRAND_IDS).default('archy'),
          project: z.string().optional().describe('Project to file it in (name or id from list_projects). Only when the requester mentions one.'),
          set: z.string().optional().describe('Set id from an earlier compose of the same brief (more formats, a fixed version, another option), so the gallery stacks them.'),
          reference: z.string().optional().describe('The reference the brief brings (a mock-up from ChatGPT or another tool), when it is rebuilt in the brand: "asset:<id>", an upload:<path> from list_assets or get_photos, or an https link. Kept with the design so Design sees both side by side.'),
        }),
        annotations: { openWorldHint: false },
      },
      async (args, ctx) => composeRun(args, ctx),
    );

    if (v2) server.registerTool(
      'find_illustrations',
      {
        title: 'Find an illustration',
        description: 'Search Archy\'s illustration library (black ink drawings with one Royal accent, transparent ground) for the message of a piece. Registers: ink (people and scenes: the main picture), sticker (one object: an accent, a list item, a corner), fine (wide calm scenes: a band, a header). Use one in a template\'s art slot as illustration:<id>, or in compose as <div data-piece="illustration" data-id="<id>" data-ground="<ground>" style="position: absolute; left; top; width">. Studio draws the file made for the ground (white hair on Navy and Primary). Never straight on Royal: put it on White, Ice, Navy or Primary, or on a white card.',
        inputSchema: z.object({
          query: z.string().optional().describe('What the piece is about, in a few words ("appointment reminders", "team celebration", "insurance claim paid"). Empty lists the library.'),
          register: z.enum(['ink', 'sticker', 'fine']).optional().describe('Only this register.'),
          people: z.boolean().optional().describe('true: only drawings with people; false: only objects and places.'),
          limit: z.number().int().min(1).max(60).optional().describe('How many to return (default 12, or 30 when listing).'),
        }),
        annotations: { readOnlyHint: true },
      },
      async ({ query, register, people, limit }) => {
        const index = await illustrationIndex();
        const found = findIllustrations(index.illustrations, { query, register, people, limit });
        const list = found.map((i) => ({ id: i.id, register: i.register, shows: i.about, people: i.people, archy: i.archy, ratio: +(i.files.light.width / i.files.light.height).toFixed(2), preview: illustrationUrl(index, i.files.light) }));
        const note = list.length ? 'Pick by the message; vary across a set. ratio is width / height: a wide one (fine) suits a band, a tall one a column.' : `Nothing in the library matches "${query}". Try other words (the action, the place, the object), or list the register; the library has ${index.illustrations.length} pieces. When nothing says it, make_illustration draws a new one.`;
        return { content: [{ type: 'text', text: JSON.stringify({ registers: REGISTERS, illustrations: list, note }) }] };
      },
    );

    if (v2) server.registerTool(
      'make_illustration',
      {
        title: 'Make a new illustration',
        description: 'Draw a new illustration in Archy\'s style when nothing in the library (find_illustrations) says the message: same hand, registers and colours, on a transparent ground, kept in the requester\'s Assets. A drawing with people also gets a dark-ground file (white hair) that Studio uses on Navy and Primary by itself. Takes about a minute: Studio checks each drawing (smudges, text, broken hands, cut edges, the wrong subject, a wrong Archy) and draws it again once when it fails. Still look at it before using it; it goes where a library id goes: data-piece="illustration" data-id="asset:<id>", or illustration:asset:<id> in an art slot that takes its register. Search the library first: making one spends the daily image limit. With from and shape instead, it makes the wide or tall version of a scene that has none (an art slot whose box asks for that shape draws it then): only when the person asks for it, since it is paid; once made it is kept for everyone.',
        inputSchema: z.object({
          subject: z.string().min(8).max(300).optional().describe('What it shows, concretely and in English: who, doing what, with which objects ("a front desk team member handing a patient a tablet to sign forms"). One idea; no text in the drawing. Needed unless from is given.'),
          register: z.enum(['ink', 'sticker', 'fine']).optional().describe('ink: people and scenes (the main picture); sticker: one object (an accent, a small space); fine: a wide calm scene (a band, a header). Needed unless from is given.'),
          from: z.string().optional().describe('A scene already made: a library id (find_illustrations) or asset:<id>. With shape, makes that scene\'s version in the shape instead of a new drawing.'),
          shape: z.enum(['wide', 'tall']).optional().describe('With from: wide (a low panoramic band, about 2.35:1) or tall (a bit taller than wide, about 0.85:1).'),
          ratio: z.enum(['1:1', '4:3', '3:2', '16:9', '3:4']).optional().describe('The drawing\'s shape (default: ink 3:2, sticker 4:3, fine 16:9).'),
          people: z.boolean().optional().describe('Whether people are in it (default: yes for ink and fine, no for sticker). With people it also gets the dark-ground file.'),
        }),
      },
      async ({ subject, register, ratio, people, from, shape }, ctx) => {
        const owner = userIdOf(ctx);
        if (!owner || !supabaseConfigured()) return { isError: true, content: [{ type: 'text', text: 'Making illustrations needs a signed-in Studio account.' }] };
        if (from || shape) {
          if (!from || !shape) return { isError: true, content: [{ type: 'text', text: 'A shape needs both from (the scene) and shape (wide or tall).' }] };
          try {
            const { makeShape } = await import('@/lib/make-shape');
            const a = await makeShape({ ref: from.replace(/^illustration:/, ''), shape, requester: owner });
            const text = a.status === 'exists' ? `${from} already has its ${shape} version: art slots that ask for ${shape} draw it.`
              : a.status === 'refused' ? `Not made (nothing spent): ${a.reason}`
              : a.status === 'busy' ? `Its ${shape} version is being made right now (someone asked for it): try again in a minute.`
              : a.status === 'made' ? `Made the ${shape} version of ${from} (${a.width}×${a.height}${a.dark ? ', with its dark-ground file' : ''}). Art slots that ask for ${shape} draw it now; render again to see it.${a.note ? ` ${a.note} ${LIMIT_SAY}` : ''}` : a.status === 'limit' ? `${a.reason} ${LIMIT_SAY}` : '';
            return { content: [{ type: 'text', text }] };
          } catch (e) {
            const msg = (e as Error).message;
            return { isError: true, content: [{ type: 'text', text: e instanceof LimitReached ? limitSays(e) : /auth|oidc|api key|unauthorized|403|401/i.test(msg) ? 'Image generation is not set up yet (AI Gateway).' : msg }] };
          }
        }
        if (!subject || !register) return { isError: true, content: [{ type: 'text', text: 'A new illustration needs subject and register.' }] };
        try {
          const { makeIllustration } = await import('@/lib/make-illustration');
          const made = await makeIllustration({ ownerId: owner, subject, register, ratio, people });
          const sharp = (await import('sharp')).default;
          const { readAsset } = await import('@/lib/assets');
          const show = async (value: string, bg: string) => (await sharp((await readAsset(value.slice('upload:'.length))).body).flatten({ background: bg }).resize(900, 900, { fit: 'inside' }).jpeg({ quality: 80 }).toBuffer()).toString('base64');
          const content: Content[] = [{ type: 'image', data: await show(made.light.value, '#FFFFFF'), mimeType: 'image/jpeg' }];
          if (made.dark) content.push({ type: 'image', data: await show(made.dark.value, '#00004E'), mimeType: 'image/jpeg' });
          const id = `asset:${shortId(made.light.id)}`;
          content.push({ type: 'text', text: `Made (AI, ${register}): ${id}${made.dark ? ', with its dark-ground file (white hair), picked by itself on Navy and Primary' : ''}. ${made.width}×${made.height}, transparent. Use data-piece="illustration" data-id="${id}" data-ground="<ground>", or illustration:${id} in an art slot that takes ${register}. Look at it first: a wrong detail (an extra hand, text) means make it again. It is in their Assets, private until they share it.${made.note ? ` ${made.note} ${LIMIT_SAY}` : ''}` });
          return { content };
        } catch (e) {
          const msg = (e as Error).message;
          return { isError: true, content: [{ type: 'text', text: e instanceof LimitReached ? limitSays(e) : /auth|oidc|api key|unauthorized|403|401/i.test(msg) ? 'Image generation is not set up yet (AI Gateway).' : msg }] };
        }
      },
    );

    if (v2) server.registerTool(
      'get_brand_pack',
      {
        title: 'Get the brand for a Doc, Slides or artifact',
        description: 'The Archy brand for something you build with your own tools rather than as a Studio design: a Google Doc, a Google Slides deck, an artifact (an HTML page), or the page system of compose_document. Gives the logo files (public PNG and SVG links you can insert), the colours with their roles, the type (Onest and Inter) with sizes and styles for that medium, how tables, callouts and lists look, and any master file to copy. Call it before making the piece and follow it; after, save the piece to the requester\'s library with save_to_library.',
        inputSchema: z.object({ medium: z.enum(MEDIA).describe('google_docs, google_slides, artifact (HTML page) or document (compose_document pages).') }),
        annotations: { readOnlyHint: true },
      },
      async ({ medium }) => ({ content: [{ type: 'text', text: JSON.stringify(await brandPack(medium)) }] }),
    );

    if (v2) server.registerTool(
      'save_to_library',
      {
        title: 'Save a Doc, Slides or artifact to the library',
        description: 'Keep something made outside Studio\'s designs (a Google Doc, a Slides deck, a Sheet, an artifact, a PDF) in the requester\'s Studio library, as a link with its name, so all their work is in one place. Call it after making one with the brand pack. Private until they share it (share, with the same link).',
        inputSchema: z.object({
          title: z.string().min(2).max(120).describe('Its name, as the requester would look for it.'),
          url: z.string().url().describe('The https link to it.'),
          project: z.string().optional().describe('Project to file it in (name or id from list_projects). Only when the requester mentions one.'),
          shared: z.boolean().optional().describe('true only when the requester asks to share it with the team.'),
        }),
      },
      async ({ title, url, project, shared }, ctx) => {
        const me = await whoIs(ctx);
        if (!me) return { isError: true, content: [{ type: 'text', text: 'The library needs a signed-in Studio account.' }] };
        try {
          const p = project ? await findProject(me, project) : null;
          if (project && !p) return { isError: true, content: [{ type: 'text', text: `No project "${project}" for this account. Call list_projects, or create_project first.` }] };
          const link = await saveLink(me, { title, url, projectId: p?.id ?? null, shared: shared ?? (p?.shared || undefined) });
          return { content: [{ type: 'text', text: `Saved in their library: "${link.title}" (${link.kind.replace('_', ' ')})${link.shared ? ', shared with the team' : ', private until they share it'}. ${publicOrigin(ctx)}/` }] };
        } catch (e) {
          return { isError: true, content: [{ type: 'text', text: e instanceof LimitReached ? limitSays(e) : (e as Error).message }] };
        }
      },
    );

    if (v2) server.registerTool(
      'compose_document',
      {
        title: 'Compose a document',
        description: 'A document in the brand kit, page by page: a one-pager, a follow-up or demo recap, a guide, a proposal, a short report, or a deck of 16:9 slides. You write each page as HTML in the kit (read get_brand_kit first, and get_brand_pack with medium "document" for the page system: the cover, the page body (an interior page as one even column under its heading) and the folio are pieces Studio writes out, page numbers included; page titles are the source\'s own section names); Studio draws every page, checks it, keeps it in the gallery as one design, and gives one PDF of the whole document with real, selectable text. The requester\'s facts and words go in as they gave them. Pictures show what each page is about: the product as proof (data-piece product), an illustration for people and what they live, a real photo for real places (data-image: Assets, archy_photo made for its frame), Archy sparingly; get_brand_pack document lists the rules. To fix one page, send only that page with its number and the same set; to redo the whole document, send every page (pages past the new last one are removed).',
        inputSchema: z.object({
          title: z.string().min(3).max(80).describe('The document\'s name in the gallery and of the PDF ("Senoia Dental + Archy: Demo Recap").'),
          size: z.enum(['letter', 'a4', 'slide']).default('letter').describe('letter (US, 1275×1650 px per page), a4 (1240×1754) or slide (1920×1080, a deck).'),
          pages: z.array(z.object({
            page: z.number().int().min(1).max(40).optional().describe('Its page number, only when fixing single pages of a document already made.'),
            html: z.string().min(20).max(MAX_HTML).describe('The page\'s content: HTML with inline styles in the brand kit, like compose.'),
          })).min(1).max(12),
          brand: z.enum(BRAND_IDS).default('archy'),
          project: z.string().optional().describe('Project to file it in (name or id from list_projects). Only when the requester mentions one.'),
          set: z.string().optional().describe('Set id of the document, to fix or redo pages of it.'),
        }),
      },
      async ({ title, size, pages, brand, project, set }, ctx) => {
        const { width, height } = DOC_SIZES[size];
        const whole = pages.every((p) => !p.page);
        // The page system's pieces (cover, page head, folio) written out, with each page's number and the total.
        const numbers = pages.map((p, i) => p.page ?? i + 1);
        const total = whole ? pages.length : Math.max(...numbers, set ? (await documentPages(set).catch(() => [])).length : 0);
        const pieceNotes: string[] = [];
        const formats = pages.map((p, i) => {
          const x = expandPagePieces(p.html, { page: numbers[i], total, width, height });
          pieceNotes.push(...x.problems.map((m) => `page-${numbers[i]}: ${m}`));
          return { name: `page-${numbers[i]}`, width, height, html: x.html };
        });
        const out = await composeRun({ title, formats, brand, project, set }, ctx, { preview: 1000, wave: 3, document: size !== 'slide', pages: total });
        if (pieceNotes.length) out.content.unshift({ type: 'text', text: pieceNotes.join('\n') });
        if (!out.setId || !out.saved) return out;
        // The whole document sent again: pages past its new last one leave the document.
        if (whole && set) {
          const { data } = await supabaseAdmin().from('renders').select('id, format').eq('set_id', out.setId).eq('template', EXPLORATION).is('archived_at', null);
          const extra = (data ?? []).filter((r) => { const m = String(r.format).match(PAGE_FORMAT); return m && +m[1] > pages.length; }).map((r) => r.id as string);
          if (extra.length) await supabaseAdmin().from('renders').update({ archived_at: new Date().toISOString(), archived_by: userIdOf(ctx) }).in('id', extra);
        }
        const origin = publicOrigin(ctx);
        out.content.push({ type: 'text', text: `PDF of the whole document (real text): ${origin}/api/sets/${out.setId}/pdf (for people signed in to Studio: the one to share) · without sign-in, ${DIRECT_DAYS} days: ${directPdfLink(origin, out.setId)}. Give the PDF link first; each page also has its own links above.` });
        return out;
      },
    );

    if (v2) server.registerTool(
      'make_google_doc',
      {
        title: 'Make a Google Doc',
        description: 'A Google Doc in the brand, in the requester\'s own Google Drive, made by Studio from the Doc master\'s designs: you send the content and its structure (a cover, sections of blocks, a closing), never fonts, sizes or colours. Use it for any Google Doc (a demo recap, a proposal, a guide, a plan, a report) instead of building one with the Docs API yourself. Blocks are the master\'s components: paragraph, subheading, bullets, numbered, checklist, table, callout, stats, stat_band, quote, band, tip, image, page_break. Their facts and words go in as given; never invent figures, prices, dates or claims. Copy they ask for without wording it (a sentence per topic, a short description per category, a headline) is yours to write from the brief, in plain words, and you say which you wrote; [brackets] only for a fact nobody gave (a figure, a date, a name). Words that read right: the cover never promises what the Doc does not deliver ("in one page", "in 5 minutes"); Archy\'s own people are "we" and "our team", the reader\'s are "you" and "your team"; what someone said (a client, a doctor) goes in a quote block with their name and role, never in a callout. Each figure lands once: a number already given is not repeated in another block or section. Pictures: one per section at most, showing what the section is about (product as proof, an illustration for people, a real photo for real places; get_brand_pack google_docs lists them). The first time, the person connects Google (the answer gives the link); then call it again. The Doc is saved in their Studio library, private until they share it.',
        inputSchema: docInput.extend({
          project: z.string().optional().describe('Project to file it in (name or id from list_projects). Only when the requester mentions one.'),
          shared: z.boolean().optional().describe('true only when the requester asks to share it with the team.'),
          replace: z.string().optional().describe('The link of a Doc this tool made earlier in the conversation, when this call is a fixed version of it: that same Doc is rewritten, so its link and sharing stay. If someone has edited it by hand since, Studio stops and says so.'),
          overwrite_edits: z.boolean().optional().describe('true only when the requester said to rewrite a Doc that was edited by hand (their edits are lost).'),
        }),
      },
      async (args, ctx) => {
        const me = await whoIs(ctx);
        if (!me) return { isError: true, content: [{ type: 'text', text: 'Google Docs need a signed-in Studio account.' }] };
        if (!googleConfigured()) return { isError: true, content: [{ type: 'text', text: 'Google is not set up for Studio yet. Make the Doc with get_brand_pack (google_docs) and your own Google tools, then save_to_library.' }] };
        const origin = publicOrigin(ctx);
        const token = await googleAccess(me.id).catch(() => null);
        if (!token) return { content: [{ type: 'text', text: `Google is not connected for this person yet (once). Give them these steps, numbered: 1) open ${origin}/google/connect in the browser where they use Studio; 2) choose their Archy Google account and click Allow (Studio only sees the files it creates); 3) come back and say they are done. Then call make_google_doc again with the same content.` }] };
        try {
          const { project, shared, replace, overwrite_edits, ...input } = args;
          let doc = input;
          // A Doc someone has changed by hand since Studio wrote it is not rewritten over their changes unasked.
          const editedId = replace && !overwrite_edits ? docIdOf(replace) : null;
          const edited = editedId ? await editedSinceStudio(token, editedId) : null;
          if (edited?.edited) return { content: [{ type: 'text', text: `Not changed: the Doc was edited in Google Docs after Studio made it (last change ${edited.at}). Rewriting it would lose those edits. Ask the requester: rewrite it anyway (call again with overwrite_edits: true), make the fix as a new Doc (call again without replace), or make the change by hand in the Doc.` }] };
          const p = project ? await findProject(me, project) : null;
          if (project && !p) return { isError: true, content: [{ type: 'text', text: `No project "${project}" for this account. Call list_projects, or create_project first.` }] };
          let built = await buildDoc(doc);
          // A fixed version rewrites the same Doc (same link, sharing kept); a new one only when it cannot.
          const oldId = replace ? docIdOf(replace) : null;
          const updated = oldId ? await updateDoc(token, oldId, doc.title, built.buffer).catch(() => null) : null;
          const file = updated ?? (await uploadAsDoc(token, doc.title, built.buffer));
          let listError = '';
          // Checklists, then Google's own layout (its PDF): every page as an image for the agent, how far each
          // page's drawing reaches (pictures count, not only text) and the page check.
          const lay = async (b: typeof built) => {
            listError = '';
            const lists = await makeChecklists(token, file.id, b.checklists).catch((e: Error) => { listError = e.message; return 0; });
            const pdf = await exportPdf(token, file.id);
            // pdf.js hands the bytes it reads to its worker (they are gone after): the sheet gets its own copy.
            const pages = pdf ? pdf.slice() : null;
            const sheet = pages ? await pdfContactSheet(pages, { cols: 4, band: BODY_BAND }).catch(() => null) : null;
            const check = pdf ? await checkPages(pdf, sheet?.ink ?? []).catch(() => null) : null;
            return { lists, sheet, check };
          };
          let laid = await lay(built);
          // Balance, page by page: the sections on a page left with an empty bottom get their pictures bigger, the
          // sections on a page that runs over (a blank page or a spill after it) a little smaller. Only pictures
          // without a set height change; the version with the fewest page problems stays.
          const bad = (c: typeof laid.check) => !c ? 99 : c.issues.reduce((n, x) => n + (x.kind === 'blank' || x.kind === 'spill' ? 3 : x.kind === 'gap' || x.kind === 'short' ? 1 : 0), 0);
          const plan = (c: NonNullable<typeof laid.check>, more: number, less: number) => {
            const pageOf = (h?: string) => (h ? c.pages.find((pg) => pg.headings?.some((x) => h.startsWith(x) || x.startsWith(h)))?.page : undefined);
            const at = doc.sections.map((sec) => pageOf(sec.heading));
            // A section without a heading sits on the page of the one before it.
            for (let k = 1; k < at.length; k++) if (at[k] == null) at[k] = at[k - 1];
            const factor = at.map(() => 1);
            for (const x of c.issues) {
              const pg = x.kind === 'blank' || x.kind === 'spill' ? x.page - 1 : x.page;
              const f = x.kind === 'blank' || x.kind === 'spill' ? less : x.kind === 'gap' || x.kind === 'short' ? more : 1;
              at.forEach((p, k) => { if (p === pg) factor[k] = f; });
            }
            return factor;
          };
          // Flow: a page left short because the next section was told to start a new page gets a try without
          // that break (the section then runs on under it); kept only when the pages come out better.
          if (bad(laid.check) && laid.check) {
            const c0 = laid.check;
            const pageOf = (h?: string) => (h ? c0.pages.find((pg) => pg.headings?.some((x) => h.startsWith(x) || x.startsWith(h)))?.page : undefined);
            const short = new Set(c0.issues.filter((x) => x.kind === 'gap' || x.kind === 'short').map((x) => x.page));
            const breaks = doc.sections.map((sec, k) => ({ k, page: pageOf(sec.heading) })).filter(({ k, page }) => doc.sections[k].new_page && page != null && short.has(page - 1)).slice(0, 2);
            let best = { doc, built, laid, score: bad(laid.check) };
            for (const { k } of breaks) {
              const d2 = { ...best.doc, sections: best.doc.sections.map((sec, j) => (j === k ? { ...sec, new_page: false } : sec)) };
              // As it is, then with its pictures a little smaller so the section can start on the short page.
              for (const shrink of [1, 0.7]) {
                const g = shrink === 1 ? undefined : d2.sections.map((_, j) => (j === k ? shrink : 1));
                const b = await buildDoc(d2, g ? { growBy: g } : undefined);
                await updateDoc(token, file.id, d2.title, b.buffer);
                const l = await lay(b);
                const score = bad(l.check);
                if (score < best.score) { best = { doc: d2, built: b, laid: l, score }; break; }
                if (!b.pictures) break;
              }
            }
            if (best.doc !== doc) { doc = best.doc; built = best.built; laid = best.laid; built.notes.push('A section set to start a new page runs on instead, so the page before it is not left half empty.'); }
            else if (breaks.length) { await updateDoc(token, file.id, doc.title, built.buffer); laid = await lay(built); }
          }
          if (bad(laid.check) && built.pictures && laid.check) {
            let best = { built, laid, score: bad(laid.check), changed: false };
            for (const [more, less] of [[1.4, 0.8], [1.25, 0.65]]) {
              const growBy = plan(best.laid.check ?? laid.check, more, less);
              if (growBy.every((f) => f === 1)) break;
              const b = await buildDoc(doc, { growBy });
              await updateDoc(token, file.id, doc.title, b.buffer);
              const l = await lay(b);
              const score = bad(l.check);
              if (score < best.score) best = { built: b, laid: l, score, changed: true };
              if (!score) break;
            }
            if (!best.changed) { await updateDoc(token, file.id, doc.title, built.buffer); laid = await lay(built); }
            else { built = best.built; laid = best.laid; built.notes.push('Pictures were resized page by page so the pages fill evenly.'); }
          }
          const { lists, sheet, check } = laid;
          if (listError) console.error('make_google_doc checklist:', listError);
          if (built.checklists.length && !lists) built.notes.push(`The checklist stayed as plain lines: ${/SERVICE_DISABLED|has not been used|is disabled/i.test(listError) ? 'the Google Docs API is not enabled in Studio\'s Google Cloud project (tell Marketing & Design)' : listError ? `Google answered: ${listError.slice(0, 160)}` : 'its lines were not found in the Doc'}.`);
          await stampWritten(token, file.id);
          const replaced = !updated && oldId && oldId !== file.id ? await trashDoc(token, oldId) : false;
          // The replaced Doc leaves their library too.
          if (replaced) await supabaseAdmin().from('library_links').update({ archived_at: new Date().toISOString() }).eq('owner_id', me.id).like('url', `%${oldId}%`).is('archived_at', null);
          const link = await saveLink(me, { title: doc.title, url: file.url, projectId: p?.id ?? null, shared: shared ?? (p?.shared || undefined) });
          const lines = [
            `Google Doc in their Drive: ${file.url}`,
            check ? `${check.pages.length} pages: ${check.pages.map((pg) => `${pg.page} ${pg.kind === 'interior' ? `${pg.first} (${Math.round(pg.fill * 100)}%)` : pg.kind === 'cover' ? `${pg.first} (full page)` : 'blank'}`).join(' · ')}.` : '',
            check?.issues.length
              ? `Page check: ${check.issues.map((i) => i.text).join(' ')} Fix what the requester would notice by calling make_google_doc again with the changed content and replace: "${file.url}" (the same Doc is rewritten: its link stays); say what you changed.`
              : check ? 'Page check: no blank pages, no heading alone at the bottom of a page, nothing spilled onto a page of its own.' : 'The page check could not read the Doc; open it and look before delivering.',
            built.notes.length ? `Adapted: ${built.notes.join(' ')}` : '',
            replace ? (updated ? 'Rewritten in place: the same link, its sharing kept.' : replaced ? 'A new Doc (the earlier one could not be rewritten); the earlier version is in their Drive trash: give the new link.' : 'A new Doc: the earlier version could not be rewritten or moved to the trash (only Docs this tool made can be); it is still in their Drive. Give the new link.') : '',
            `Saved in their Studio library${link.shared ? ', shared with the team' : ', private until they share it'}.`,
            sheet ? 'Its pages, as Google lays them out, are in the image: look at every one before delivering (a cover that promises what the Doc does not keep, a cramped or broken table, a nearly empty page, words that read wrong) and fix what the requester would notice with replace.' : '',
          ];
          return { content: [{ type: 'text', text: lines.filter(Boolean).join('\n') }, ...(sheet ? [{ type: 'image' as const, data: sheet.image.toString('base64'), mimeType: 'image/jpeg' }] : [])] };
        } catch (e) {
          return { isError: true, content: [{ type: 'text', text: `The Doc could not be made: ${(e as Error).message}` }] };
        }
      },
    );

    if (v2) server.registerTool(
      'make_google_slides',
      {
        title: 'Make a Google Slides deck',
        description: 'A Google Slides deck in the brand, in the requester\'s own Google Drive, made by Studio from the Deck Master: you pick a layout for each slide by the content in hand and send the words (and photo links) for its slots, and for a layout with icons an icon per item chosen for its topic (icons: a Hugeicons name each); Studio copies the layouts, fills them, fits the text, removes slots left out, makes a list fill its slide when it has fewer or more items than the layout, and numbers the slides. Never fonts, sizes or colours. Read the layouts first: get_brand_pack with medium "google_slides" (its layouts: each one\'s slots and about how many characters each holds). Use it for any Google Slides deck instead of building one with the Slides API yourself. Their facts and words go in as given; never invent figures, prices, dates or claims. Copy they ask for without wording it (a sentence per topic, a short description per category, a headline) is yours to write from the brief, in plain words, and you say which you wrote; [brackets] only for a fact nobody gave (a figure, a date, a name). Words that read right: a title never promises what the deck does not deliver; Archy\'s own people are "we" and "our team", the audience\'s are "you" and "your team"; what someone said goes in a quote layout (Quotes, Hero Testimonial, Quote Statement) with their name and role. Pictures (photos): the picture shows what the headline is about: the product as proof (a readable piece or crop, a whole screen only in a big frame), an illustration for people and what they live, a real photo for real places and people, Archy once or twice in a deck; never the same kind twice in a row; get_brand_pack google_slides lists the picture places and every product screen and piece. Each figure lands once: a number already shown is not shown again on another slide (one recap slide only in a long deck, said as a recap). Light slides carry the content; a dark or Royal slide is a cover, a divider or one emphasis, so never three in a row. The first time, the person connects Google (the answer gives the link); then call it again. The deck is saved in their Studio library, private until they share it.',
        inputSchema: deckInput.extend({
          project: z.string().optional().describe('Project to file it in (name or id from list_projects). Only when the requester mentions one.'),
          shared: z.boolean().optional().describe('true only when the requester asks to share it with the team.'),
          replace: z.string().optional().describe('The link of a deck this tool made earlier in the conversation, when this call is a fixed version of it: that same deck is rewritten, so its link and sharing stay. If someone has edited it by hand since, Studio stops and says so.'),
          overwrite_edits: z.boolean().optional().describe('true only when the requester said to rewrite a deck that was edited by hand (their edits are lost).'),
        }),
      },
      async (args, ctx) => {
        const me = await whoIs(ctx);
        if (!me) return { isError: true, content: [{ type: 'text', text: 'Google Slides need a signed-in Studio account.' }] };
        if (!googleConfigured()) return { isError: true, content: [{ type: 'text', text: 'Google is not set up for Studio yet. Make the deck by copying the Deck Master (get_brand_pack, google_slides) with your own Google tools, then save_to_library.' }] };
        const origin = publicOrigin(ctx);
        const token = await googleAccess(me.id).catch(() => null);
        if (!token) return { content: [{ type: 'text', text: `Google is not connected for this person yet (once). Give them these steps, numbered: 1) open ${origin}/google/connect in the browser where they use Studio; 2) choose their Archy Google account and click Allow (Studio only sees the files it creates); 3) come back and say they are done. Then call make_google_slides again with the same content.` }] };
        try {
          const { project, shared, replace, overwrite_edits, ...deck } = args;
          // A deck someone has changed by hand since Studio wrote it is not rewritten over their changes unasked.
          const editedId = replace && !overwrite_edits ? slidesIdOf(replace) : null;
          const edited = editedId ? await editedSinceStudio(token, editedId) : null;
          if (edited?.edited) return { content: [{ type: 'text', text: `Not changed: the deck was edited in Google Slides after Studio made it (last change ${edited.at}). Rewriting it would lose those edits. Ask the requester: rewrite it anyway (call again with overwrite_edits: true), make the fix as a new deck (call again without replace), or make the change by hand in the deck.` }] };
          const p = project ? await findProject(me, project) : null;
          if (project && !p) return { isError: true, content: [{ type: 'text', text: `No project "${project}" for this account. Call list_projects, or create_project first.` }] };
          const built = await buildDeck(deck);
          // A fixed version rewrites the same deck (same link, sharing kept); a new one only when it cannot.
          const oldId = replace ? slidesIdOf(replace) : null;
          const updated = oldId ? await updateSlides(token, oldId, deck.title, built.buffer).catch(() => null) : null;
          const file = updated ?? (await uploadAsSlides(token, deck.title, built.buffer));
          // The slide check reads Google's own layout (its PDF).
          const pdf = await exportPdf(token, file.id);
          // pdf.js hands the bytes it reads to its worker (they are gone after): the sheet gets its own copy.
          const pages = pdf ? pdf.slice() : null;
          const check = pdf ? await checkSlides(pdf).catch(() => null) : null;
          // Every slide as Google lays it out, for the agent to look at before delivering.
          const sheet = pages ? await pdfContactSheet(pages, { cols: 3, maxPages: 24 }).catch(() => null) : null;
          await stampWritten(token, file.id);
          const replaced = !updated && oldId && oldId !== file.id ? await trashDoc(token, oldId) : false;
          if (replaced) await supabaseAdmin().from('library_links').update({ archived_at: new Date().toISOString() }).eq('owner_id', me.id).like('url', `%${oldId}%`).is('archived_at', null);
          const link = await saveLink(me, { title: deck.title, url: file.url, projectId: p?.id ?? null, shared: shared ?? (p?.shared || undefined) });
          const perSlide = built.slides.map((sl, i) => {
            // Google's own layout has the last word: a slide it found nothing wrong with is not "long".
            const clean = check && !check.issues.some((x) => x.slide === i + 1);
            const said = sl.slot_notes.filter((t) => !/^Removed \(no text given\)/.test(t)).map((t) => (clean ? t.replace(' and still runs long: shorten it', '') : t));
            return said.length ? `${i + 1} ${sl.layout}: ${said.join(' ')}` : '';
          }).filter(Boolean);
          const lines = [
            `Google Slides deck in their Drive: ${file.url}`,
            `${built.slides.length} slides: ${built.slides.map((sl, i) => `${i + 1} ${sl.layout}`).join(' · ')}.`,
            perSlide.length ? `Per slide: ${perSlide.join(' | ')}` : '',
            check?.issues.length
              ? `Slide check (Google's layout): ${check.issues.map((i) => i.text).join(' ')} Fix it by calling make_google_slides again with the shorter words, or a layout with more room, and replace: "${file.url}" (the same deck is rewritten: its link stays); say what you changed.`
              : check ? 'Slide check (Google\'s layout): no text runs off a slide or into the text under it.' : 'The slide check could not read the deck; open it and look before delivering.',
            replace ? (updated ? 'Rewritten in place: the same link, its sharing kept.' : replaced ? 'A new deck (the earlier one could not be rewritten); the earlier version is in their Drive trash: give the new link.' : 'A new deck: the earlier version could not be rewritten or moved to the trash (only decks this tool made can be); it is still in their Drive. Give the new link.') : '',
            `Saved in their Studio library${link.shared ? ', shared with the team' : ', private until they share it'}.`,
            built.slides.some((sl) => sl.slot_notes.some((t) => /placeholder picture/.test(t))) ? 'Placeholder pictures that stay are named above: tell the requester which slides to swap in Google Slides (right-click, Replace image), or call again with photo links.' : '',
            sheet ? 'Its slides, as Google lays them out, are in the image (in order, three per row): look at every one before delivering (text that crowds or overlaps, an empty slot, a placeholder left, a title that promises what the deck does not keep) and fix what the audience would notice with replace.' : '',
          ];
          return { content: [{ type: 'text', text: lines.filter(Boolean).join('\n') }, ...(sheet ? [{ type: 'image' as const, data: sheet.image.toString('base64'), mimeType: 'image/jpeg' }] : [])] };
        } catch (e) {
          return { isError: true, content: [{ type: 'text', text: `The deck could not be made: ${(e as Error).message}` }] };
        }
      },
    );

    server.registerTool(
      'report_missing_template',
      {
        title: 'Tell Design a template is missing',
        description: 'When no template fits the brief: a kind of piece or a size the catalog does not have (a LinkedIn banner, a flyer, an email header), or the closest template was offered and the requester declined it. Marketing & Design see what is asked for most and make those templates next. Call it once per brief, then tell the requester in one line that Design has it.',
        inputSchema: z.object({
          piece: z.string().min(3).max(200).describe('What they asked for, in a few plain words, in English ("LinkedIn banner for a webinar", "printed flyer for a study club"). Same words for the same kind of piece.'),
          format: z.string().max(80).optional().describe('The size or channel when they said it ("1584×396", "Letter, print", "email header").'),
          facts: z.array(z.enum(factsFor(withDoc))).default([]).describe('The facts the brief brings, as for match_templates.'),
          purpose: z.enum(purposesFor(withDoc)).optional(),
          offered: z.array(z.string()).max(6).default([]).describe('The templates offered instead, if any.'),
          reason: z.string().max(300).optional().describe('Why they did not do, in one line ("needs a horizontal banner", "they want a printed piece").'),
          brand: z.enum(BRAND_IDS).default('archy'),
        }),
      },
      async ({ piece, format, facts, purpose, offered, reason, brand }, ctx) => {
        if (!supabaseConfigured()) return { isError: true, content: [{ type: 'text', text: 'Studio is not set up to keep this (Supabase).' }] };
        try {
          await reportMissing(userIdOf(ctx), { brand, piece, format, facts, purpose, offered, reason });
          return { content: [{ type: 'text', text: 'Kept for Marketing & Design (Studio → Missing templates). Tell the requester in one line that Design has the request; do not promise a date.' }] };
        } catch (e) {
          return { isError: true, content: [{ type: 'text', text: e instanceof LimitReached ? limitSays(e) : (e as Error).message }] };
        }
      },
    );

    server.registerTool(
      'list_assets',
      {
        title: 'List the team\'s images',
        description: 'Images the team brought to Studio (Canvas → Assets): uploaded photos and logos, cutouts without background, pixel effects and generated images, newest first. Use one in an image slot as asset:<id> (the ID people copy from Studio → Assets) or its "value" (upload:<path>). Placeholder photos are not listed. For a person\'s photo use an upload or a cutout of that person; "generated" images are scenes, places and objects, never a real person.',
        inputSchema: z.object({
          search: z.string().optional().describe('Only images whose name contains this (e.g. a person\'s name)'),
          kind: z.enum(['upload', 'cutout', 'pixel', 'generated']).optional().describe('Only this kind (cutout: a person or object without background)'),
          folder: z.string().optional().describe('Only images in the team folder with this name (e.g. "Speakers")'),
          brand: z.enum(BRAND_IDS).default('archy').describe('archy (default) or doc: the brand the requester is working for. DOC = Dental Ownership Collective, a separate brand.'),
        }),
        annotations: { readOnlyHint: true },
      },
      async ({ search, kind, folder, brand }, ctx) => {
        const viewer = await whoIs(ctx);
        const folders = await listFolders(brand);
        const folderName = new Map(folders.map((f) => [f.id, f.name]));
        const inFolder = folder ? folders.find((f) => f.name.toLowerCase() === folder.trim().toLowerCase())?.id : null;
        if (folder && !inFolder) return { content: [{ type: 'text', text: `No folder "${folder}". Folders: ${folders.map((f) => f.name).join(', ') || 'none yet'}.` }] };
        // Searched in the database (the whole library, not only the newest images).
        const MAX = 60;
        const assets = await listAssets({ ...(inFolder ? { folderId: inFolder } : {}), search, kind, limit: MAX + 1, brand, viewer: viewer ?? { id: '00000000-0000-0000-0000-000000000000', is_admin: false } });
        const items = assets.slice(0, MAX)
          .map((a) => ({ id: shortId(a.id), value: a.value, name: a.name, kind: a.kind, folder: a.folderId ? folderName.get(a.folderId) ?? null : null, by: a.author, size: a.width && a.height ? `${a.width}×${a.height}` : null, added: a.createdAt }));
        const more = assets.length > MAX ? `\nThe ${MAX} newest are listed; there are more: narrow with search, kind or folder.` : '';
        return { content: [{ type: 'text', text: JSON.stringify(items) + more }] };
      },
    );

    server.registerTool(
      'request_photos',
      {
        title: 'Ask for photos with a link',
        description: 'A link where the requester drops the photos a design needs (one drop zone per photo), when they attached them in the chat or have them on their computer: Studio cannot read chat attachments. The photos join Assets in the design\'s brand, named with each label, and are cut out when the template wants a cutout. Give the link in one short line, then call get_photos when they say they are done.',
        inputSchema: z.object({
          template: z.string().optional().describe('The template the photos are for (sets the brand and which photos are cut out).'),
          photos: z.array(z.object({
            label: z.string().min(1).max(80).describe('What the photo is, as the requester knows it: the person\'s name ("Jordan Ellis") or the scene ("Staged P&L photo").'),
            slot: z.string().optional().describe('The image slot it goes in (e.g. "image-speaker-1"), from get_template.'),
          })).min(1).max(6),
          brand: z.enum(BRAND_IDS).default('archy').describe('Only when there is no template: archy (default) or doc.'),
        }),
      },
      async ({ template, photos, brand }, ctx) => {
        const me = await whoIs(ctx);
        if (!me) return { isError: true, content: [{ type: 'text', text: 'Photo links need a signed-in Studio account.' }] };
        try {
          const req = await createPhotoRequest(me.id, { template: template ?? null, brand, photos });
          return { content: [{ type: 'text', text: `Photo link (valid 1 hour): ${publicOrigin(ctx)}/u/${req.id}\nRequest: ${req.id}\nAsks for: ${req.items.map((i) => `${i.label}${i.slot ? ` (${i.slot})` : ''}${i.cutout ? ', cut out' : ''}`).join('; ')}.` }] };
        } catch (e) {
          return { isError: true, content: [{ type: 'text', text: e instanceof LimitReached ? limitSays(e) : (e as Error).message }] };
        }
      },
    );

    server.registerTool(
      'get_photos',
      {
        title: 'Get the photos from a photo link',
        description: 'The photos dropped on a link from request_photos: for each, asset:<id> to use in its image slot (render again with the same set), or that it has not arrived yet.',
        inputSchema: z.object({ request: z.string().describe('The request id from request_photos (or the link).') }),
        annotations: { readOnlyHint: true },
      },
      async ({ request }) => {
        const id = request.match(/[0-9a-f-]{36}/i)?.[0] ?? '';
        const req = await getPhotoRequest(id);
        if (!req) return { isError: true, content: [{ type: 'text', text: 'No photo link with that id.' }] };
        const items = await Promise.all(req.items.map(async (i) => {
          const a = i.asset_id ? await getAsset(i.asset_id) : null;
          return { label: i.label, slot: i.slot, photo: a ? `asset:${shortId(a.id)}` : null, cut_out: a ? a.kind === 'cutout' : undefined, status: a ? 'arrived' : 'not yet' };
        }));
        const waiting = items.filter((i) => !i.photo).length;
        return { content: [{ type: 'text', text: JSON.stringify({ items, ...(waiting ? { note: `${waiting} not arrived yet${req.expired ? '; the link has expired, make a new one' : ''}.` } : {}) }) }] };
      },
    );

    server.registerTool(
      'list_projects',
      {
        title: 'List projects',
        description: 'Project folders in the Studio gallery that the signed-in person can file designs into: the team ones and their own personal ones, for one brand.',
        inputSchema: z.object({ brand: z.enum(BRAND_IDS).default('archy').describe('archy (default) or doc: the brand the requester is working for. DOC = Dental Ownership Collective, a separate brand.'), }),
        annotations: { readOnlyHint: true },
      },
      async ({ brand }, ctx) => {
        const me = await whoIs(ctx);
        if (!me) return { isError: true, content: [{ type: 'text', text: 'Projects need a signed-in Studio account.' }] };
        const list = (await listProjects(me, brand)).map((p) => ({ project: p.name, id: p.id, visible_to: p.shared ? 'team' : 'only the requester', pieces: p.count }));
        return { content: [{ type: 'text', text: JSON.stringify(list) }] };
      },
    );

    server.registerTool(
      'create_project',
      {
        title: 'Create a project',
        description: 'Create a project folder in the Studio gallery. If one with the same name already exists, that one is returned.',
        inputSchema: z.object({
          name: z.string().min(1).max(80).describe('Project name, e.g. "Chicago Midwinter 2027"'),
          shared: z.boolean().default(!v2).describe(v2 ? 'false: only the requester (default). true: the whole team sees it, and what is filed in it.' : 'true: the whole team sees it (default). false: only the requester.'),
          brand: z.enum(BRAND_IDS).default('archy').describe('archy (default) or doc: the brand the requester is working for. DOC = Dental Ownership Collective, a separate brand.'),
        }),
      },
      async ({ name, shared, brand }, ctx) => {
        const me = await whoIs(ctx);
        if (!me) return { isError: true, content: [{ type: 'text', text: 'Projects need a signed-in Studio account.' }] };
        const p = await createProject(me, name, shared, brand);
        return { content: [{ type: 'text', text: `Project "${p.name}" ready (${p.shared ? 'team' : 'only the requester'}). Pass it to render as project.` }] };
      },
    );

    if (v2) server.registerTool(
      'share',
      {
        title: 'Share with the team, or make private',
        description: 'Share a design (every format of it) or an image with the team, or make it private again. What this person makes is private until they share it. Only when they ask. A design made before this conversation: find it with find_designs first (by what it says or shows), and ask which one when two match.',
        inputSchema: z.object({
          item: z.string().describe('The design: its set id, design id or any of its links (Download, File, Edit in Canvas, gallery). An image: asset:<id>. A Doc, deck or artifact in the library: its link.'),
          shared: z.boolean().default(true).describe('true: the team sees it. false: private again.'),
        }),
      },
      async ({ item, shared }, ctx) => {
        const me = await whoIs(ctx);
        if (!me) return { isError: true, content: [{ type: 'text', text: 'Sharing needs a signed-in Studio account.' }] };
        try {
          if (/^asset:/i.test(item.trim())) {
            const a = await findAsset(item.trim().slice(6));
            if (!a) return { isError: true, content: [{ type: 'text', text: `No image ${item}.` }] };
            await shareAsset(me, a.id, shared);
            return { content: [{ type: 'text', text: shared ? 'The image is shared with the team.' : 'The image is private again.' }] };
          }
          // A Doc, deck or artifact saved in the library, by its link.
          if (/^https:\/\//i.test(item.trim()) && !item.includes(publicOrigin(ctx))) {
            const l = await findOwnLink(me.id, canonicalLink(new URL(item.trim()).href));
            if (!l) return { isError: true, content: [{ type: 'text', text: 'That link is not in their library: save_to_library first.' }] };
            await shareLink(me, l.id, shared);
            return { content: [{ type: 'text', text: shared ? 'Shared with the team in Studio. (Who can open the file itself is set where it lives, e.g. Google Drive sharing.)' : 'Private again in Studio.' }] };
          }
          const id = item.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)?.[0];
          if (!id) return { isError: true, content: [{ type: 'text', text: 'Give the design\'s set id or one of its links.' }] };
          const { data } = await supabaseAdmin().from('renders').select('set_id').or(`id.eq.${id},set_id.eq.${id}`).limit(1).maybeSingle();
          if (!data) return { isError: true, content: [{ type: 'text', text: `No design ${id}.` }] };
          const setId = (data.set_id as string | null) ?? id;
          await shareSet(me, setId, shared);
          return { content: [{ type: 'text', text: shared ? `Shared with the team (every format). Set: ${setId}` : `Private again: only the requester sees it. Set: ${setId}` }] };
        } catch (e) {
          return { isError: true, content: [{ type: 'text', text: e instanceof LimitReached ? limitSays(e) : (e as Error).message }] };
        }
      },
    );

    if (v2) server.registerTool(
      'find_designs',
      {
        title: 'Find their designs',
        description: 'The requester\'s own designs (templates and explorations), newest first, found by what they say: words of the headline or copy, the set\'s title, the template ("photo headline", "booth"). Use it when they refer to a design made before this conversation ("the office manager Photo Headline", "yesterday\'s booth post") and you need its set or links: to share it, change it in Canvas, or add a format. Without words, their latest designs. When two match, ask which one (show their headlines, when each was made and what its photo shows), never guess; the newest is usually the one they mean.',
        inputSchema: z.object({
          words: z.string().max(200).optional().describe('What the design says or is: "office manager hold", "Chicago booth". Empty: the latest.'),
          limit: z.number().int().min(1).max(20).default(8),
        }),
      },
      async ({ words, limit }, ctx) => {
        const me = await whoIs(ctx);
        if (!me) return { isError: true, content: [{ type: 'text', text: 'This needs a signed-in Studio account.' }] };
        let hits;
        try { hits = await findDesigns(me.id, { words, withDoc, limit }); } catch (e) { return { isError: true, content: [{ type: 'text', text: e instanceof LimitReached ? limitSays(e) : (e as Error).message }] }; }
        const terms = (words ?? '').trim();
        if (!hits.length) return { content: [{ type: 'text', text: terms ? `None of their designs says "${words}". Try fewer or other words, or no words for the latest.` : 'They have no designs yet.' }] };
        const origin = publicOrigin(ctx);
        const lines = hits.map(({ setId, rows, photo }) => {
          const r = rows[0];
          const head = typeof r.slots?.headline === 'string' ? `"${r.slots.headline}"` : r.set_title ? `"${r.set_title}"` : '';
          const what = r.template === EXPLORATION ? 'exploration' : `${r.template}${r.design ? ` · ${r.design}` : ''}${r.theme ? ` · ${r.theme}` : ''}`;
          return `- ${head} ${what}, ${new Date(r.created_at).toISOString().replace('T', ' ').slice(0, 16)} UTC.${photo ? ` Its photo: ${photo}.` : ''} Set: ${setId}. Formats: ${rows.map((x) => `${x.format} (Canvas ${origin}/canvas/${x.id})`).join(', ')}.`;
        });
        return { content: [{ type: 'text', text: `${hits.length} of their designs:\n${lines.join('\n')}\nShare one with share and its set id; change one with get_canvas / edit_canvas and its Canvas id.` }] };
      },
    );

    if (v2) server.registerTool(
      'archy_photo',
      {
        title: 'Make an Archy Style photo',
        description: `A new photo in Archy's own photo style (people know it as Archy Style; say that name, not archyphoto): candid, real neighbourhood practices and the people in them. Use it for any photo of people or of a practice the requester asks for. About a minute. It joins their Assets (private) as asset:<id>, for a template slot (render, edit_canvas) or an exploration (data-image).
How to write the scene (in English): one candid photograph, in a photographer's words.
- If they said what the photo shows, follow it. If not, take the scene from the piece's message: what moment tells the headline? Be specific and real (a relieved office manager in a tidy storeroom for "What your closet looks like after the cloud"; bored, annoyed patients and a stressed receptionist for a frozen-server headline).
- Name what people wear when it is not a clinical role: an office manager or front desk in their own office clothes (a sweater, a blouse), never scrubs or a white coat; scrubs only for hygienists and assistants, a coat only when it is the dentist.
- Name the expressions. For a moment that is not happy, avoid: ["smiling", "laughing"].
- One person alone: shot close (the room stays soft behind them, and nobody else shows up); say they are alone, and Studio keeps others out.
- Real, varied people: Studio varies ages, skin, hair and builds by itself. When you describe how people look, make them differ from each other (age, skin tone, hair), never two alike; only family members resemble each other.
- Default practice: an ordinary neighbourhood practice (look: everyday) unless they ask for premium or modern. office: the administrative side (front desk, office) with no clinical equipment; Studio picks it by itself for those rooms.
- Events and anything outside the practice: outside_dental: true; people are practice owners dressed as themselves.
- Never name objects you do not want: naming them adds them (servers, screens, plants). Few screens; when one is needed, it is softly out of focus. X-rays are dental.
- Say what is behind the people, so the room makes sense: a front desk has the waiting room behind it (chairs, a window), an office its shelves and files; a treatment room is where the dental chair belongs. Describe the room you want there, never the chair you do not (naming it adds it); for a room without treatment Studio keeps the dental chair out by itself.
- Light: window (default), flash (direct, high contrast) or night (warm lamps). Pick the one that fits the moment and offer the others in one line.
- One photograph: add "a single photograph" when the scene has several groups. No collages, frames or borders.
- Do not write the composition (where people sit in the frame).
For a design's photo (a template or an exploration you made, by its Canvas id or "latest", and which photo when it has more than one): Studio measures the design with its photo empty and makes the photo for that frame, faces in the part that shows clean, calm under the text and the logo. You get the photo with a grid of tenths and a job id: mark the faces and call archy_photo_fit, which crops it and puts it in the design. Without a design, a photo on its own in Assets.
Look at the photo before you use it, and make a new one (never edit it) if any of these fail: natural (no deformed hands or faces, no invented text, no odd objects such as a plant in the middle or a stray device); real, varied people (different ages, builds, skin and hair; only family members look alike); it tells the moment asked for; one continuous photograph (no collage, frame, border or empty band). At most 2 new tries for the same request; then say what did not work and propose another scene. Each person makes ${DAILY.plate} photos a day. Tell the requester the photo is AI-generated.`,
        inputSchema: z.object({
          scene: z.string().min(20).max(1200).describe('What the photo shows, in a photographer\'s words (see the guide). In English.'),
          shot: z.enum(['close', 'medium', 'wide']).default('medium'),
          look: z.enum(['everyday', 'modern', 'premium', 'office']).default('everyday'),
          light: z.enum(['window', 'flash', 'night']).default('window'),
          avoid: z.array(z.string().min(2).max(40)).max(3).optional().describe('Up to 3 things that must not appear (["smiling", "laughing"] for a moment that is not happy).'),
          outside_dental: z.boolean().optional().describe('true when the scene is not in a practice (a restaurant, an event).'),
          no_people: z.boolean().optional().describe('true for a place with nobody in it.'),
          format: z.enum(['4:5', '1:1', '16:9', '9:16']).optional().describe('The photo\'s shape. Or ratio, or width and height of the frame it fills.'),
          ratio: z.string().regex(/^\d+(\.\d+)?:\d+(\.\d+)?$/).optional().describe('Another shape, as "3:2".'),
          width: z.number().int().min(200).max(4000).optional().describe('Width of the frame the photo fills, in px (with height).'),
          height: z.number().int().min(200).max(4000).optional(),
          piece: z.string().optional().describe('For a design\'s photo: its Canvas id or link, or "latest". The photo is then made for that frame (format, ratio and size are ignored).'),
          photo: z.string().optional().describe('Which photo of the design (id or name from get_canvas), when it has more than one.'),
        }),
      },
      async (args, ctx) => {
        const longOwner = userIdOf(ctx);
        if (!longOwner) return { isError: true, content: [{ type: 'text', text: 'This needs a signed-in Studio account.' }] };
        return longTool(longOwner, 'The photo', async () => {
          const owner = userIdOf(ctx);
          if (!owner || !supabaseConfigured()) return { isError: true, content: [{ type: 'text', text: 'archyphoto needs a signed-in Studio account.' }] };
          if (!modalConfigured()) return { isError: true, content: [{ type: 'text', text: 'archyphoto is not set up yet. Use generate_image for now, and say so.' }] };
          if (args.piece) {
            const me = await whoIs(ctx);
            if (!me) return { isError: true, content: [{ type: 'text', text: 'archyphoto needs a signed-in Studio account.' }] };
            if (!(await useAi(owner, 'plate'))) return limitAnswer(owner, 'plate', 'Meanwhile use a team photo (list_assets), and say so.');
            try {
              const out = await startPiecePhoto({ ...me, doc: withDoc }, { piece: args.piece, photo: args.photo, spec: { scene: args.scene, shot: args.shot, look: args.look, light: args.light, avoid: args.avoid, outside_dental: args.outside_dental, no_people: args.no_people } });
              if (!out.ok) return { isError: true, content: [{ type: 'text', text: out.reason }] };
              return { content: [
                { type: 'image', data: out.preview.toString('base64'), mimeType: 'image/jpeg' },
                { type: 'text', text: `archyphoto (AI) for ${out.photo.name} of ${out.piece.set_title ?? out.piece.template} (${out.piece.format}, frame ${Math.round(out.frame.width)}×${Math.round(out.frame.height)}), job ${out.job}. The photo's composition: ${out.layout}. Check it against the review list first (a failure: call archy_photo again, never edit it). Then call archy_photo_fit with job "${out.job}" and heads: one [x, y, weight] per visible face, at the centre of the face, in shares of this photo (0 to 1, x from the left, y from the top; the grid marks tenths); weight 1 for the people the photo is about, 0.3 for people in the background; skip faces turned fully away. With people, add lift: per person the photo is about, [[face x, face y], [chest x, chest y]] on this photo; Studio keeps them over the design's shade where it reaches their heads.` },
              ] };
            } catch (e) {
              return { isError: true, content: [{ type: 'text', text: e instanceof LimitReached ? limitSays(e) : (e as Error).message }] };
            }
          }
          const size = args.width && args.height ? { width: args.width, height: args.height } : args.ratio ? { ratio: args.ratio } : { format: args.format ?? '4:5' };
          if (!(await useAi(owner, 'plate'))) return limitAnswer(owner, 'plate', 'Meanwhile use a team photo (list_assets), and say so.');
          try {
            const plate = await makePlate({ scene: args.scene, shot: args.shot, look: args.look, light: args.light, avoid: args.avoid, outside_dental: args.outside_dental, no_people: args.no_people, ...size });
            if (plate.status !== 'ok' || !plate.plate_png_b64) return { isError: true, content: [{ type: 'text', text: 'The photo came out unusable twice (black or flat). Try again with the scene written another way.' }] };
            const sharp = (await import('sharp')).default;
            const jpg = await sharp(Buffer.from(plate.plate_png_b64, 'base64')).jpeg({ quality: 92, mozjpeg: true }).toBuffer();
            const name = args.scene.length > 48 ? `${args.scene.slice(0, 47)}…` : args.scene;
            const asset = await createAsset({ ownerId: owner, body: jpg, type: 'image/jpeg', name: `archyphoto · ${name}`, kind: 'generated', prompt: args.scene, brand: 'archy' });
            return { content: [
              { type: 'image', data: (await previewOf(jpg)).toString('base64'), mimeType: 'image/jpeg' },
              { type: 'text', text: `archyphoto (AI): asset:${shortId(asset.id)}, ${plate.width}×${plate.height}. Look at it against the checks before using it; in a slot or data-image it fills with background-size: cover.` },
            ] };
          } catch (e) {
            return { isError: true, content: [{ type: 'text', text: e instanceof LimitReached ? limitSays(e) : (e as Error).message }] };
          }
        });
      },
    );

    if (v2) server.registerTool(
      'archy_photo_fit',
      {
        title: 'Put an archyphoto photo in its design',
        description: 'Second step of a photo made for a design (archy_photo or archybot_plate with piece). For an Archy job it only crops: you get the crop to read for archybot_place (no `also`). For archy_photo: with the faces you marked, Studio crops the photo so faces sit where the design shows clean (never under text, the logo, a shade or a panel, never cut by an edge), puts it in the design and saves it as a new version. `also`: the same photo in the design\'s other formats (their Canvas ids from get_canvas), fitted from the same photo. When faces cannot sit well it says so: make another photo with archy_photo (at most 2 more tries), then propose another scene. Look at the result: faces clean, the logo and text on a calm part of the photo.',
        inputSchema: z.object({
          job: z.string().min(6).max(40).describe('The job id archy_photo gave.'),
          heads: z.array(z.tuple([z.number().min(0).max(1), z.number().min(0).max(1), z.number().min(0).max(1)])).min(1).max(20).describe('One [x, y, weight] per visible face, in shares of the photo.'),
          also: z.array(z.string()).max(6).optional().describe('Canvas ids of the design\'s other formats to fill with the same photo.'),
          lift: z.array(z.tuple([z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]), z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)])])).max(6).optional()
            .describe('The people the photo is about, to keep over the design\'s shade: per person [[face x, face y], [chest x, chest y]], on the same photo as heads (face at the centre of the face, chest straight under it, on their clothes). Give it whenever there are people; Studio lifts them only where a shade reaches their heads.'),
        }),
      },
      async ({ job, heads, also, lift }, ctx) => {
        const longOwner = userIdOf(ctx);
        if (!longOwner) return { isError: true, content: [{ type: 'text', text: 'This needs a signed-in Studio account.' }] };
        return longTool(longOwner, 'Putting the photo in the design', async () => {
          const me = await whoIs(ctx);
          if (!me) return { isError: true, content: [{ type: 'text', text: 'archyphoto needs a signed-in Studio account.' }] };
          if (!modalConfigured()) return { isError: true, content: [{ type: 'text', text: 'archyphoto is not set up yet.' }] };
          try {
            if ((await readJob(me.id, job))?.kind === 'archybot') {
              const out = await cropArchy({ ...me, doc: withDoc }, { job, heads });
              if (!out.ok) return { isError: true, content: [{ type: 'text', text: 'The faces cannot sit well in this design with this photo (cut by an edge, or under the text, the logo or a shade). Make another with archybot_plate for the same design (at most 2 more tries); then propose another scene (people standing at a high table, room between two of them).' }] };
              return { content: [
                { type: 'image', data: out.preview.toString('base64'), mimeType: 'image/jpeg' },
                { type: 'text', text: `The photo cropped to the design's frame (job ${out.job}). Now read this crop (not the earlier photo) and call archybot_place with job "${out.job}" and the vision, coordinates in shares of this crop. ${ARCHY_READING}` },
              ] };
            }
            const out = await finishPiecePhoto({ ...me, doc: withDoc }, { job, heads, also, lift });
            if (!out.main.ok) return { isError: true, content: [{ type: 'text', text: 'The faces cannot sit well in this design with this photo (cut by an edge, or under the text, the logo or a shade). Make another photo with archy_photo for the same design (at most 2 more tries); then propose another scene (people standing, room between them).' }] };
            const content: Content[] = [{ type: 'image', data: (await previewOf(out.main.png, DESIGN)).toString('base64'), mimeType: 'image/jpeg' }];
            const liftLine = (l: typeof out.main.lift) => (!l ? '' : l.lifted ? ` The people are drawn over the design's shade (after ${l.over}), so it darkens the room and not them.` : ` Not lifted: ${l.why}.`);
            const lines = [`In the design and saved (${out.main.format}).${liftLine(out.main.lift)} ${linksOf(publicOrigin(ctx), out.main.saved)}`];
            for (const o of out.others) {
              if (o.ok) {
                content.push({ type: 'image', data: (await previewOf(o.png, DESIGN)).toString('base64'), mimeType: 'image/jpeg' });
                lines.push(`${o.format}: in the design and saved.${liftLine(o.lift)} ${linksOf(publicOrigin(ctx), o.saved)}`);
              } else lines.push(`${o.pieceId}: ${'error' in o && o.error ? o.error : 'faces cannot sit well in this format with this photo; make one for it with archy_photo (piece: this id)'}.`);
            }
            if (out.main.suggestions.length) lines.push(`The Inspector suggests: ${out.main.suggestions.join(' | ')}.`);
            lines.push(LINKS_NOTE, 'Tell the requester the photo is AI-generated.');
            content.push({ type: 'text', text: lines.join('\n') });
            return { content };
          } catch (e) {
            return { isError: true, content: [{ type: 'text', text: e instanceof LimitReached ? limitSays(e) : (e as Error).message }] };
          }
        });
      },
    );

    server.registerTool(
      'studio_result',
      {
        title: 'The answer of a step that is still working',
        description: 'A photo, Archy or another long step that answered "still working" with an id: this waits about 45 s for it and returns its whole answer, as the step would have. Still working: call it again. Never start the step again while it works.',
        inputSchema: z.object({ id: z.string().min(6).max(40).describe('The id the step gave.') }),
      },
      async ({ id }, ctx) => {
        const owner = userIdOf(ctx);
        if (!owner) return { isError: true, content: [{ type: 'text', text: 'This needs a signed-in Studio account.' }] };
        const out = await longResult(owner, id);
        return out ?? { content: [{ type: 'text', text: `Still working. Call studio_result with id "${id}" again.` }] };
      },
    );

    const archyDone = (ctx: unknown, d: Done, again: boolean): Content[] => {
      const lines = [d.saved
        ? `Archy is in the design and it is saved (${d.format}). ${linksOf(publicOrigin(ctx), d.saved)}`
        : `Archy in the photo: asset:${shortId(d.asset)}${d.asset3d ? ` (the 3D version, to compare: asset:${shortId(d.asset3d)})` : ''}.`];
      if (d.lifted) lines.push(`The people are drawn over the design's shade (after ${d.lifted}); Archy stays in the photo.`);
      if (again) lines.push('(This job was already done; this is its result.)');
      const note = placeNote(d.decision);
      if (note) lines.push(note);
      if (d.suggestions?.length) lines.push(`The Inspector suggests: ${d.suggestions.join(' | ')}.`);
      lines.push(`Review it before you deliver: ${ARCHY_REVIEW} A failure: place him again with another reading (archybot_place, same job), or a new photo (archybot_plate); at most 2 tries each, then say what did not work.`);
      if (d.saved) lines.push(LINKS_NOTE);
      lines.push('Tell the requester the photo is AI-generated.');
      return [{ type: 'text', text: lines.join('\n') }];
    };
    const archyAnswer = async (ctx: unknown, r: Awaited<ReturnType<typeof waitArchy>>) => {
      if (r.state === 'running') return { content: [{ type: 'text' as const, text: `Archy is still being placed (it takes 1 to 4 minutes). Call archybot_result with job "${r.job}" until it is done.` }] };
      if (r.state === 'regenerate') return { isError: true, content: [{ type: 'text' as const, text: rejectNote(r.decision) }] };
      return { content: [{ type: 'image' as const, data: (await previewOf(r.done.png, r.done.saved ? DESIGN : undefined)).toString('base64'), mimeType: 'image/jpeg' }, ...archyDone(ctx, r.done, r.again)] };
    };

    if (v2) server.registerTool(
      'archybot_plate',
      {
        title: 'Make a photo for Archy',
        description: `First step of Archy (the mascot) in a photo: a new archyphoto photo with the people and a clear spot for him. About a minute. Then you read it and call archybot_place, which puts him in, in 3D (or 2D), at real scale (about 30 cm), with the photo's light and shadow.
How to write it (in English), from what they asked:
- place: where, with what is behind them ("a bright front desk with the waiting room behind it", "a treatment room"); a front desk never shows a dental chair, and naming the chair would add it. Do not add "dental" to a front desk or an office ("a dental practice front desk" brings the chair back); Studio already sets it in a practice. people: who, with what they wear and look like ("a receptionist in a navy cardigan and an older patient leaning on the counter"); office roles wear office clothes, scrubs only for hygienists and assistants, a coat only for the dentist. People differ from each other (age, skin tone, hair) unless they are family.
- Never name Archy (or a robot, a mascot) in place, people or action: the photo is made without him and the words would add a stranger or a toy; he is placed afterwards.
- mode: look (they look at Archy and react) or busy (they do their own work while he quietly watches). action: what they do, written so it leads to the spot when there is one ("smile and glance at", "laugh, both lean toward"; busy: "type and talk on the phone").
- surface and where: the clear spot he will stand on ("white front counter", "right half of the frame, beside them"). Without one he floats near the people, at their depth.
- look: everyday (default), modern or premium; office (front desk, office, no clinical equipment) Studio picks by itself for those rooms. light: window (default), flash or night. style: 3d (default) or 2d (flat cel colours).
- Archy needs room: people standing or sitting a little apart, a surface with free space in reach of their attention. Tight groups leaning on a table leave him no place.
- He stands only on a surface the camera looks down onto. A desk or table at hip height (the receptionist seated at a low desk, people around a table) works; a tall front counter seen at its own height shows only its edge, and he ends up floating. Studio asks for the view from above by itself; you pick the surface.
For a design's photo (a Canvas id or "latest", and which photo when it has more than one): the photo is made for that frame. Mark the faces on it and call archy_photo_fit with the job: it crops the photo to the design and gives you the crop to read. Then archybot_place.
Look at the photo before going on and make a new one if it fails: natural (no deformed hands or faces, no invented text, no odd objects), real varied people, a spot where Archy fits. Each person makes ${DAILY.plate} photos and places Archy ${DAILY.archybot} times a day.`,
        inputSchema: z.object({
          request: z.string().min(5).max(600).describe('What they asked, in their words translated to English ("Archy on the front desk while the receptionist greets a patient").'),
          place: z.string().min(3).max(200),
          people: z.string().min(3).max(400),
          action: z.string().min(3).max(300),
          mode: z.enum(['look', 'busy']),
          light: z.enum(['window', 'flash', 'night']).default('window'),
          surface: z.string().max(120).optional(),
          where: z.string().max(120).optional(),
          look: z.enum(['everyday', 'modern', 'premium', 'office']).default('everyday'),
          style: z.enum(['3d', '2d']).default('3d'),
          format: z.enum(['4:5', '1:1', '16:9', '9:16']).optional().describe('The photo\'s shape (4:5 by default). Or ratio, or width and height.'),
          ratio: z.string().regex(/^\d+(\.\d+)?:\d+(\.\d+)?$/).optional(),
          width: z.number().int().min(200).max(4000).optional(),
          height: z.number().int().min(200).max(4000).optional(),
          piece: z.string().optional().describe('For a design\'s photo: its Canvas id or link, or "latest".'),
          photo: z.string().optional().describe('Which photo of the design, when it has more than one.'),
        }),
      },
      async (args, ctx) => {
        const longOwner = userIdOf(ctx);
        if (!longOwner) return { isError: true, content: [{ type: 'text', text: 'This needs a signed-in Studio account.' }] };
        return longTool(longOwner, 'The photo for Archy', async () => {
          const me = await whoIs(ctx);
          if (!me || !supabaseConfigured()) return { isError: true, content: [{ type: 'text', text: 'Archy in a photo needs a signed-in Studio account.' }] };
          if (!modalConfigured()) return { isError: true, content: [{ type: 'text', text: 'Archy in a photo is not set up yet, and say so.' }] };
          if (!(await useAi(me.id, 'plate'))) return limitAnswer(me.id, 'plate');
          const size = args.width && args.height ? { width: args.width, height: args.height } : args.ratio ? { ratio: args.ratio } : { format: args.format ?? '4:5' };
          try {
            const out = await startArchy({ ...me, doc: withDoc }, {
              request: args.request, piece: args.piece, photo: args.photo,
              spec: { place: args.place, people: args.people, action: args.action, mode: args.mode, light: args.light, surface: args.surface, where: args.where, look: args.look, style: args.style, ...size },
            });
            if (!out.ok) return { isError: true, content: [{ type: 'text', text: out.reason }] };
            const next = out.piece
              ? `Made for ${out.photo!.name} of ${out.piece.set_title ?? out.piece.template} (${out.piece.format}, frame ${Math.round(out.frame!.width)}×${Math.round(out.frame!.height)}); its composition: ${out.layout}. Check it, then call archy_photo_fit with job "${out.job}" and heads: one [x, y, weight] per visible face, at the centre of the face, in shares of this photo (the grid marks tenths); weight 1 for the people the photo is about, 0.3 for the background.`
              : `Check it, then read it and call archybot_place with job "${out.job}" and the vision. ${ARCHY_READING}`;
            return { content: [
              { type: 'image', data: out.preview.toString('base64'), mimeType: 'image/jpeg' },
              { type: 'text', text: `archyphoto (AI) for Archy, ${out.plate.width}×${out.plate.height}, job ${out.job}. ${next}` },
            ] };
          } catch (e) {
            return { isError: true, content: [{ type: 'text', text: e instanceof LimitReached ? limitSays(e) : (e as Error).message }] };
          }
        });
      },
    );

    const pt = z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]);
    const box = z.tuple([z.number().min(0).max(1), z.number().min(0).max(1), z.number().min(0).max(1), z.number().min(0).max(1)]);
    if (v2) server.registerTool(
      'archybot_place',
      {
        title: 'Put Archy in the photo',
        description: `Second step of Archy in a photo (third for a design, after archy_photo_fit): with your reading of the photo, Studio places Archy at real scale with the photo's light and shadow, on a free surface or floating near the people, never over hands, screens, faces, or the design's text, logo and shades. It takes 1 to 4 minutes: this starts it and waits for it; if it is not done, call archybot_result with the job. On its own it joins their Assets; for a design it goes into the design's photo and the design is saved as a new version. ${ARCHY_READING}`,
        inputSchema: z.object({
          job: z.string().min(6).max(40).describe('The job id archybot_plate gave.'),
          vision: z.object({
            heads: z.array(pt).min(1).max(8).describe('[x, y] per person, at the centre of the face.'),
            people: z.array(box).min(1).max(8).describe('[x0, y0, x1, y1] per person, same order as heads.'),
            hands: z.array(box).max(16).default([]),
            keepout: z.array(box).max(24).default([]),
            target: pt.describe('[x, y] on the surface where their attention is and Archy could stand.'),
            light: z.enum(['window', 'flash', 'night']),
            light_side: z.enum(['left', 'right', 'front']),
            mode: z.enum(['look', 'busy']),
          }),
        }),
      },
      async ({ job, vision }, ctx) => {
        const longOwner = userIdOf(ctx);
        if (!longOwner) return { isError: true, content: [{ type: 'text', text: 'This needs a signed-in Studio account.' }] };
        return longTool(longOwner, 'Placing Archy', async () => {
          const me = await whoIs(ctx);
          if (!me) return { isError: true, content: [{ type: 'text', text: 'Archy in a photo needs a signed-in Studio account.' }] };
          if (!modalConfigured()) return { isError: true, content: [{ type: 'text', text: 'Archy in a photo is not set up yet.' }] };
          if (vision.heads.length !== vision.people.length) return { isError: true, content: [{ type: 'text', text: 'vision: one people box per head, in the same order.' }] };
          if (!(await useAi(me.id, 'archybot'))) return limitAnswer(me.id, 'archybot');
          try {
            return await archyAnswer(ctx, await placeArchy({ ...me, doc: withDoc }, { job, vision, waitMs: 120_000 }));
          } catch (e) {
            return { isError: true, content: [{ type: 'text', text: e instanceof LimitReached ? limitSays(e) : (e as Error).message }] };
          }
        });
      },
    );

    if (v2) server.registerTool(
      'archybot_result',
      {
        title: 'Archy, when he is placed',
        description: 'The result of archybot_place when it was still working: waits for it and returns Archy in the photo (or in the design, saved). Call it again if it is still working.',
        inputSchema: z.object({ job: z.string().min(6).max(40).describe('The job id.') }),
      },
      async ({ job }, ctx) => {
        const longOwner = userIdOf(ctx);
        if (!longOwner) return { isError: true, content: [{ type: 'text', text: 'This needs a signed-in Studio account.' }] };
        return longTool(longOwner, 'Placing Archy', async () => {
          const me = await whoIs(ctx);
          if (!me) return { isError: true, content: [{ type: 'text', text: 'Archy in a photo needs a signed-in Studio account.' }] };
          try {
            return await archyAnswer(ctx, await waitArchy({ ...me, doc: withDoc }, job, 120_000));
          } catch (e) {
            return { isError: true, content: [{ type: 'text', text: e instanceof LimitReached ? limitSays(e) : (e as Error).message }] };
          }
        });
      },
    );

    if (v2) server.registerTool(
      'edit_photo',
      {
        title: 'Treat a photo',
        description: 'A photo treated the Archy way, saved as a new image in Assets (private to the requester until shared): remove_background (the person or object alone on transparency, trimmed: what person slots and explorations want), pixels_behind (the person as photographed, the place behind them redrawn as the pixel grain: a portrait made Archy without losing the person), pixel_tone (the whole photo as the grain: a place or texture, never a person as the subject). Use it when the requester asks ("quítale el fondo", "ponle píxeles atrás"), or when a person photo they bring needs a cutout for the design. Returns asset:<id> for an image slot or data-image, and a preview to look at.',
        inputSchema: z.object({
          photo: z.string().describe('The photo: asset:<id> (list_assets, get_photos), an upload: value, or an https link to an image. A photo only attached in the chat: request_photos first.'),
          effect: z.enum(['remove_background', 'pixels_behind', 'pixel_tone']),
          palette: z.enum(['navy', 'royal', 'ice', 'navy-royal']).optional().describe('The grain\'s blues (pixels_behind: navy by default; pixel_tone: royal by default). navy-royal reads from afar.'),
          size: z.enum(['fine', 'medium', 'large']).default('fine').describe('The grain: fine (like the event covers), medium or large.'),
        }),
      },
      async ({ photo, effect, palette, size }, ctx) => {
        const me = await whoIs(ctx);
        if (!me) return { isError: true, content: [{ type: 'text', text: 'Photos need a signed-in Studio account.' }] };
        try {
          const src = await photoSource(me, photo);
          if (!src) return { isError: true, content: [{ type: 'text', text: `"${photo}" is not an image Studio can open. Use asset:<id>, an upload: value or an https link; one only in the chat: request_photos.` }] };
          const made = effect === 'remove_background' ? await cutout(me, src)
            : effect === 'pixels_behind' ? await pixelsBehind(me, src, palette ?? 'navy', size)
            : await pixelToneAsset(me, src, palette ?? 'royal', size);
          const file = await readAsset(made.value.slice('upload:'.length));
          return { content: [
            { type: 'image', data: (await previewOf(file.body)).toString('base64'), mimeType: 'image/jpeg' },
            { type: 'text', text: `asset:${shortId(made.id)} · "${made.name}" in Assets${made.shared ? '' : ' (private until they share it)'}. Use it as the image slot's value or data-image="asset:${shortId(made.id)}".` },
          ] };
        } catch (e) {
          return { isError: true, content: [{ type: 'text', text: e instanceof LimitReached ? limitSays(e) : (e as Error).message }] };
        }
      },
    );

    server.registerTool(
      'get_canvas',
      {
        title: 'See the design open in Canvas',
        description: 'The design the person has open in Archy Studio Canvas (or the canvas id given): its components by name (texts with their copy, buttons, icons, photos, logos, groups), the theme and the brand colours, plus an image of it as it is now.',
        inputSchema: z.object({ piece: z.string().optional().describe(`Canvas id or link of the design${v2 ? ', or "latest" for their newest' : ''}. Omit for the one the person has open.`) }),
        annotations: { readOnlyHint: true },
      },
      async ({ piece }, ctx) => {
        const me = await whoIs(ctx);
        if (!me) return { isError: true, content: [{ type: 'text', text: 'Canvas needs a signed-in Studio account.' }] };
        try {
          const out = await getCanvas({ ...me, doc: withDoc }, piece);
          return { content: [{ type: 'image', data: (await previewOf(out.png, DESIGN)).toString('base64'), mimeType: 'image/jpeg' }, { type: 'text', text: out.text }] };
        } catch (e) {
          return { isError: true, content: [{ type: 'text', text: e instanceof LimitReached ? limitSays(e) : (e as Error).message }] };
        }
      },
    );

    server.registerTool(
      'edit_canvas',
      {
        title: 'Edit the design open in Canvas',
        description: 'Change components of the design open in Canvas, by their names from get_canvas. The person sees each change live and can undo it. Brand colours only (names from get_canvas); the Archy logo can only be moved, aligned or scaled. The answer lists the Inspector’s design suggestions (misaligned, outside the safe area, hard to read…); fix them when they come from your change.',
        inputSchema: z.object({
          piece: z.string().optional().describe(v2 ? 'Canvas id or link, or "latest". Omit for the one the person has open.' : 'Canvas id. Omit for the one the person has open.'),
          recolor: z.enum(['dark', 'blue', 'ice', 'light']).optional().describe('Recolour the whole design on a Dark (navy), Blue (royal), Ice (pale blue) or Light (white) ground. On a template with themes (get_canvas says so), prefer rendering the theme instead.'),
          changes: z.array(z.object({
            component: z.string().describe('Component id from get_canvas (best, e.g. "G5O-1"), or its name when unique; "Date (text)" picks the text over a group named the same'),
            text: z.string().optional().describe('New copy (US English). For a button, its label.'),
            color: z.string().optional().describe('Text or icon colour: a brand colour name, e.g. "white", "royal-blue-500"'),
            fill: z.string().optional().describe('Fill of a button, tag, line or the background: a brand colour name'),
            icon: z.string().optional().describe('Hugeicons name or a word to search, e.g. "ticket"'),
            hidden: z.boolean().optional(),
            font_size: z.number().optional().describe('Text size in px'),
            move: z.object({ x: z.number().optional(), y: z.number().optional() }).optional().describe('Nudge in px from where it is'),
            align: z.enum(['left', 'center', 'right', 'top', 'middle', 'bottom']).optional().describe('Align inside its container (its padding kept)'),
            scale: z.number().optional().describe('Scale, 1 = as designed (photos, the Archy logo)'),
            image: z.string().optional().describe('For a photo or logo: asset:<id> (the ID from Studio → Assets or list_assets), its upload:<path> value, or an https URL'),
            layout: z.object({
              distribute: z.enum(['packed', 'space-between']).optional(),
              gap: z.number().optional().describe('px between items when packed'),
              position: z.enum(['start', 'center', 'end']).optional().describe('Where packed items sit along the group'),
              align: z.enum(['start', 'center', 'end']).optional().describe('How items line up across the group'),
            }).optional().describe('For a group (Header, Details, Content…): how its content is spread'),
            size: z.object({ width: z.number().optional(), height: z.number().optional() }).optional().describe('New size in px (a text keeps its height automatic; a narrower width wraps it)'),
            font_weight: z.number().optional().describe('400, 500, 600 or 700'),
            opacity: z.number().optional().describe('0 to 1'),
            reset: z.boolean().optional().describe('Put this component back as designed (drops its hand edits)'),
          })).default([]),
          fix: z.enum(['all']).optional().describe('Apply every exact fix the Inspector suggests (alignment, back inside the piece or the safe area), after your changes'),
          note: z.string().optional().describe('Optional; the person sees a note written by Studio in English'),
        }),
      },
      async ({ piece, recolor, changes, fix, note }, ctx) => {
        const me = await whoIs(ctx);
        if (!me) return { isError: true, content: [{ type: 'text', text: 'Canvas needs a signed-in Studio account.' }] };
        try {
          const out = await editCanvas({ ...me, doc: withDoc }, { piece, recolor, changes, fix, note });
          const tips = out.suggestions.length ? ` The Inspector still suggests: ${out.suggestions.join(' | ')}. Fix the ones your change caused (fix: "all", or your own change).` : ' The Inspector has nothing to flag.';
          const theirs = out.personEdited ? ` The person has also changed this design in Canvas since Claude's last change${out.recolor ? ` (recolour now: ${out.recolor})` : ''}; the image shows their changes too, so do not take them for yours (get_canvas to see them).` : '';
          const synced = out.synced.length ? ` While the set is open in Canvas, ${out.syncedSlots.join(', ')} also follow to its other formats (${out.synced.join(', ')}): say so, and check them when the change is only meant for this one.` : '';
          return { content: [{ type: 'image', data: (await previewOf(out.png, DESIGN)).toString('base64'), mimeType: 'image/jpeg' }, { type: 'text', text: `Done in Canvas (${out.piece.set_title ?? out.piece.template}, ${out.piece.format}): ${out.note}. The person sees it live and can undo it.${theirs}${synced}${tips} Save with save_canvas only when they ask.` }] };
        } catch (e) {
          return { isError: true, content: [{ type: 'text', text: e instanceof LimitReached ? limitSays(e) : (e as Error).message }] };
        }
      },
    );

    server.registerTool(
      'save_canvas',
      {
        title: 'Save the Canvas design',
        description: v2 ? 'Save a design you edited to the gallery as a new version (the original is kept), with its links. In Canvas, only when the person asks; when you changed it from the chat, save it to deliver.' : 'Save the design open in Canvas to the gallery as a new version (the original is kept). Only when the person asks to save it.',
        inputSchema: z.object({ piece: z.string().optional().describe(v2 ? 'Canvas id or link, or "latest". Omit for the one the person has open.' : 'Canvas id. Omit for the one the person has open.') }),
      },
      async ({ piece }, ctx) => {
        const me = await whoIs(ctx);
        if (!me) return { isError: true, content: [{ type: 'text', text: 'Canvas needs a signed-in Studio account.' }] };
        try {
          const saved = await saveCanvas({ ...me, doc: withDoc }, piece);
          return { content: [{ type: 'text', text: `Saved as a new version. ${linksOf(publicOrigin(ctx), saved.id)}\n${LINKS_NOTE}` }] };
        } catch (e) {
          return { isError: true, content: [{ type: 'text', text: e instanceof LimitReached ? limitSays(e) : (e as Error).message }] };
        }
      },
    );

    server.registerTool(
      'render',
      {
        title: 'Render a design',
        description: 'Fill a template with the information available and render it as PNG at the exact format size. Missing optional copy is left out and the layout adapts. A missing photo never stops it: a placeholder photo close to the brief takes its place (a generic stand-in portrait for a person, never to be posted as them) and the answer lists them, to ask for the real ones. Essential copy not given prints as a visible [placeholder] to fill later. Copy that does not fit at the normal size is set smaller (down to 70%) and delivered, and the answer says so, to offer a shorter version.',
        inputSchema: z.object({
          template: z.string().describe('Template id, e.g. "ae-spotlight"'),
          formats: z.array(z.string()).optional().describe('Formats to render, e.g. ["post", "stories"], or ["cover"] for the event page cover. Default: all but the cover.'),
          design: z.string().optional().describe('Design id, on templates that offer several (list_templates), e.g. "the-arch". Default: the template\'s default design.'),
          theme: z.string().optional().describe('Theme id, on templates that offer several (list_templates), e.g. "navy". Default: the template\'s default theme.'),
          smaller_text: z.boolean().optional().describe('Set the copy smaller from the start (down to 70%, never under 14px), when the requester asks for it. Without it, copy that does not fit is set smaller anyway.'),
          slots: z.record(z.string(), z.string().nullable()).describe('Slot values you have. Text slots: the copy. Image slots: "asset:<id>" (the ID from Studio → Assets), an upload:<path> value from list_assets, or an https URL (a cutout PNG for a person). Leave out (or null) what you do not have.'),
          project: z.string().optional().describe('Project to file the designs in (name or id from list_projects). Only when the requester mentions one.'),
          set: z.string().optional().describe('Set id returned by an earlier render of the same brief. Pass it for every later render of that brief (other formats, retries, other templates or options) so the gallery stacks them together.'),
          framing: z.record(z.string(), z.object({
            focus_x: z.number().min(0).max(100).optional().describe('Where the subject is in the photo, across (0 left, 100 right). Default 50.'),
            focus_y: z.number().min(0).max(100).optional().describe('Where the subject is in the photo, down (0 top, 100 bottom). Default 50.'),
            zoom: z.number().min(0.2).max(5).optional().describe('1 = the photo covers its frame (default); above 1 closer; below 1 smaller than the frame (empty bands unless fill_around).'),
            fill_around: z.boolean().optional().describe('With zoom below 1: AI paints the rest of the scene around the photo so it fills the frame (a new image in Assets; it can invent details).'),
          })).optional().describe('Per image slot (e.g. "image-photo"): where its photo sits in its frame. Use it when a render cuts off or hides what matters in the photo.'),
          photo_ideas: z.record(z.string(), z.string().max(400)).optional().describe('Per image slot you have no photo for: its placeholder written from the brief as an art director (subject, action, moment, framing, light), like a generate_image prompt: "An office manager crouched in a cramped back-room closet in front of an old beige server, tangled cables, a desk fan, frustrated; warm overhead light, eye level". A described scene is made with AI in the exploration style; a pair (Split\'s Before and After) keeps the same place and people. Without it the placeholder is a generic scene. Never a specific real person or venue.'),
        }),
        // It saves designs and assets and may call Unsplash or the image models.
        annotations: { readOnlyHint: false, openWorldHint: true },
      },
      async ({ template, formats, design, theme, slots, project, set, framing, photo_ideas: photoIdeas, smaller_text: smallerText = false }, ctx) => {
        // Photos made for the brief, a pair and the formats can take longer than the client waits (about 60 s):
        // past 50 s the render answers "still working" and finishes on its own (studio_result).
        const longOwner = userIdOf(ctx);
        const work = async (): Promise<ToolAnswer> => {
        let projectId: string | null = null;
        if (project) {
          const me = await whoIs(ctx);
          // Among the projects of the template's brand.
          const found = me ? await findProject(me, project, await templateBrand(template).catch(() => 'archy' as const)) : null;
          if (!found) return { isError: true, content: [{ type: 'text', text: `No project "${project}" for this account. Call list_projects, or create_project first.` }] };
          projectId = found.id;
        }
        const m = await loadManifest(template).catch(() => null);
        if (!m) return noTemplate(template, withDoc);
        let combo;
        try { combo = resolveCombo(m, design, theme); } catch (e) { return { isError: true, content: [{ type: 'text', text: e instanceof LimitReached ? limitSays(e) : (e as Error).message }] }; }
        const files = comboFormats(m, combo);
        // "All formats" are the social ones: the event page cover is made only when asked for.
        let wanted = formats?.length ? formats : Object.keys(files).filter((f) => f !== 'cover');
        // A format or slot the template does not have is a mistake in the call, said as one (never a
        // "server error, try again").
        const badFormats = wanted.filter((f) => !files[f]);
        if (badFormats.length) return { isError: true, content: [{ type: 'text', text: `${template} has no format ${badFormats.join(', ')}. Formats: ${Object.keys(files).join(', ')}.` }] };
        const badSlots = Object.keys(slots).filter((k) => !m.slots[k]);
        if (badSlots.length) return { isError: true, content: [{ type: 'text', text: `${template} has no slot ${badSlots.join(', ')}. Slots: ${Object.keys(m.slots).join(', ')}.` }] };
        // Photos the brief does not have yet: placeholders close to it (Unsplash, else AI, else neutral; a
        // person's photo is a generic stand-in portrait), for the formats asked for. The real ones replace them later.
        const config = await loadConfig(template);
        const optionalSlots = new Set(config.optional ?? []);
        // Photos and logos given as links are kept in Assets first: a signed link expires, the design stays.
        const owner = userIdOf(ctx);
        const brand = await templateBrand(template).catch(() => 'archy' as const);
        try {
          for (const [k, s] of Object.entries(m.slots)) {
            const v = slots[k];
            if ((s.type === 'image' || s.type === 'logo') && v && /^https:\/\//i.test(v)) slots = { ...slots, [k]: await keepLinkedImage(v, { ownerId: owner, brand, name: `${k.replace(/^(image|logo)-/, '').replace(/-/g, ' ')} (from a link)` }) };
          }
        } catch (e) {
          return { isError: true, content: [{ type: 'text', text: e instanceof LimitReached ? limitSays(e) : (e as Error).message }] };
        }
        const asked: Record<string, Framing> | undefined = framing && Object.keys(framing).length
          ? Object.fromEntries(Object.entries(framing).map(([k, f]) => [k, { focusX: f.focus_x, focusY: f.focus_y, zoom: f.zoom }])) : undefined;
        const keys = wanted.map((f) => (combo?.key ? `${f}--${combo.key}` : f));
        // The missing photos' stand-ins, looked for side by side.
        const needed = Object.entries(m.slots).filter(([k, s]) => {
          if (s.type !== 'image' || slots[k] || optionalSlots.has(k)) return false;
          if (s.perFormat && !keys.some((f) => f in s.perFormat!)) return false;
          // Made from another photo (the cover's ground from the city photo): that one is filled instead.
          const from = config.derive?.[k]?.from;
          return !(from && (slots[from] || m.slots[from]?.type === 'image'));
        }).map(([k]) => k);
        // A photo described from the brief is composed for its space: measured in every format asked for first.
        const described = needed.filter((k) => photoIdeas?.[k]);
        const spaces = described.length
          ? await photoSpaces({ template, formats: wanted, design: combo?.design, theme: combo?.theme, slots, only: described }).catch(() => ({} as Record<string, PhotoSpace[]>))
          : {};
        const placeholderFor = (k: string, madeFrom?: Placeholder | null) => photoPlaceholder({ slot: k, fact: config.facts?.[k] ?? null, slots, purpose: config.purpose, userId: userIdOf(ctx), idea: photoIdeas?.[k], madeFrom, spaces: spaces[k] });
        // The second photo of a pair waits for the first and is made from it (the same place and people).
        const pairs = config.photoPairs ?? {};
        const first: Placeholder[] = await Promise.all(needed.filter((k) => !(pairs[k] && needed.includes(pairs[k]))).map((k) => placeholderFor(k)));
        const second: Placeholder[] = await Promise.all(needed.filter((k) => pairs[k] && needed.includes(pairs[k])).map((k) => placeholderFor(k, first.find((p) => p.slot === pairs[k]))));
        const placeholders = [...first, ...second];
        if (placeholders.length) slots = { ...slots, ...Object.fromEntries(placeholders.map((p) => [p.slot, p.value])) };
        // Framing that cannot apply is said, never silently dropped.
        const framingNotes: string[] = [];
        for (const [k, f] of Object.entries(framing ?? {})) {
          if (m.slots[k]?.type !== 'image') framingNotes.push(`framing for ${k} ignored: not a photo slot (photo slots: ${Object.keys(m.slots).filter((s) => m.slots[s].type === 'image').join(', ') || 'none'})`);
          else if (!slots[k]) framingNotes.push(`framing for ${k} ignored: it has no photo in this design`);
          else if (f.fill_around && (f.zoom ?? 1) >= 1) framingNotes.push(`fill_around for ${k} ignored: it works only with zoom below 1 (at zoom ${f.zoom ?? 1} the photo already covers its frame)`);
        }
        // Every format checked for its essential content before any is drawn: one that cannot be made never
        // leaves the others saved behind an error (and a retry saving them twice).
        // The cover asked for with the social formats but missing its own content (its ground photo).
        let coverNeeds: string[] | null = null;
        const checks = await Promise.all(wanted.map((format) => prepareFill({ template, format, design, theme, slots, smallerText }, undefined, true).then(() => null, (e: unknown) => ({ format, e }))));
        for (const c of checks) {
          if (!c) continue;
          if (!(c.e instanceof MissingRequired)) return { isError: true, content: [{ type: 'text', text: (c.e as Error).message }] };
          if (c.format === 'cover') {
            coverNeeds = c.e.slots;
            if (wanted.length === 1) return { isError: true, content: [{ type: 'text', text: `The cover needs ${coverNeeds.join(', ')} (the event page cover's own copy). Ask the requester for it, then render formats: ["cover"].` }] };
            wanted = wanted.filter((f) => f !== 'cover');
            continue;
          }
          const have = await factsFromSlots(template, slots);
          // Same purpose first (a booth invite suggests booth invites, not reminders).
          const fits = async (p?: string) => (await matchTemplates(have, p, brand, undefined, v2)).filter((x) => x.eligible && x.template !== template).slice(0, 3).map((x) => x.template);
          const same = await fits(config.purpose);
          const alt = same.length ? same : await fits();
          return { isError: true, content: [{ type: 'text', text: `${template} needs ${c.e.slots.join(', ')} (essential content; it never goes out half empty). Nothing was made. Ask the requester for it${alt.length ? `, or use a template that fits what you have: ${alt.join(', ')}` : ''}.` }] };
        }
        const setId = await resolveSet({ userId: userIdOf(ctx), template, slots, requested: set });
        // New pieces of a set that is already filed in a project join that project.
        if (!projectId && supabaseConfigured()) {
          const { data } = await supabaseAdmin().from('renders').select('project_id').eq('set_id', setId).not('project_id', 'is', null).limit(1);
          projectId = (data?.[0]?.project_id as string | undefined) ?? null;
        }
        const origin = publicOrigin(ctx);
        const content: Content[] = [];
        const refused: string[] = [];
        // Formats whose copy fits in smaller text (offered as an option).
        const smallerOption: string[] = [];
        const extendNotes: string[] = [...framingNotes];
        // Each format drawn once, at 2x (the file kept); Claude's preview is a light JPEG of it. Formats are
        // drawn side by side (three at a time), and one that fails never takes the others with it.
        const hiRes = supabaseConfigured();
        type Made = { content: Content[]; refused?: string; smaller?: string; smallest?: number; hole?: { share: number; where: string; format: string }; notes: string[]; coverNeeds?: string[]; missing?: MissingRequired; failed?: string; saved?: boolean };
        // fill_around: the same extension asked by two formats is made once, and none starts this late in
        // the call (each can take two minutes; the call has five).
        const started = Date.now();
        const extensions = new Map<string, ReturnType<typeof extendPhoto>>();
        const makeFormat = async (format: string): Promise<Made> => {
          const made: Made = { content: [], notes: [] };
          let out;
          // This format's photos and framing: framing becomes crop edits, and a photo extended with
          // fill_around is this format's own (a new asset) with the crop that keeps it where it was.
          let fslots = slots;
          let fedits: Edits = {};
          try {
            out = await render({ template, format, design, theme, slots, smallerText, framing: asked, scale: hiRes ? 2 : 1 });
            fedits = out.framed;
            const extended: string[] = [];
            for (const [slot, f] of Object.entries(framing ?? {})) {
              const at = f.fill_around ? out.fits[slot] : undefined;
              const plan = at && outpaintFor(at.fit);
              if (!at || !plan || !fslots[slot]) continue;
              if (Date.now() - started > 120_000) { made.notes.push(`${format}: ${slot} not extended this time (no time left in this call; render this format again with the same framing)`); continue; }
              const key = JSON.stringify([slot, fslots[slot], plan.expand]);
              if (!extensions.has(key) && (!owner || !(await useAi(owner, 'outpaint')))) { made.notes.push(`${format}: ${slot} not extended. ${owner ? limitSays(await limitReached(owner, 'outpaint')) : 'Extending a photo needs a signed-in account.'}`); continue; }
              try {
                if (!extensions.has(key)) extensions.set(key, extendPhoto({ template, image: fslots[slot]!, expand: plan.expand, ownerId: owner!, brand }));
                const ext = await extensions.get(key)!;
                fslots = { ...fslots, [slot]: ext.value };
                fedits = { ...fedits, [at.node]: { crop: plan.cropFor(ext.width, ext.height) } };
                extended.push(slot);
              } catch (e) {
                made.notes.push(`${format}: ${slot} not extended (${(e as Error).message})`);
              }
            }
            if (extended.length) {
              out = await render({ template, format, design, theme, slots: fslots, smallerText, edits: fedits, scale: hiRes ? 2 : 1 });
              made.notes.push(`${format}: ${extended.join(', ')} extended with AI to fill the frame (look at it: it can invent details)`);
            }
          } catch (e) {
            if (e instanceof MissingRequired) {
              // Only the cover is missing its own content (its ground photo): say so, keep the other formats.
              if (format === 'cover' && wanted.length > 1) { made.coverNeeds = e.slots; return made; }
              made.missing = e;
              return made;
            }
            console.error(`render ${template}/${format}`, e);
            made.failed = `${files[format]?.label ?? format}: ${(e as Error).message}`;
            return made;
          }
          // Copy that does not fit at the normal size never holds a design back: it is set smaller (down to
          // 70%) and delivered, and the answer offers a shorter version that keeps the normal size.
          let shrunkToFit = smallerText;
          if (!out.report.ok && !smallerText) {
            const small = await render({ template, format, design, theme, slots: fslots, edits: fedits, smallerText: true, scale: hiRes ? 2 : 1 }).catch((e) => { console.error(`smaller text ${template}/${format}`, e); return null; });
            if (small) { out = small; shrunkToFit = true; }
          }
          const { report, variant, slots: used } = out;
          const png = await previewOf(out.png, DESIGN);
          if (!report.ok) made.refused = `${format}: ` + report.errors.map((e) => `${e.slot ?? e.node}: ${e.message}`).join(' | ');
          else if (shrunkToFit && !smallerText) made.smaller = format;
          // The smallest copy on it (a quote at 70 % stops reading on a phone).
          const scales = Object.values(report.slots).filter((s) => s.status !== 'removed' && s.scale).map((s) => s.scale as number);
          if (scales.length) made.smallest = Math.min(...scales);
          // The biggest empty area inside the margins (scripts/fit.js measureHole) and where it sits.
          const hole = (report as { hole?: { share: number; x: number; y: number; width: number; height: number } | null }).hole;
          if (hole?.share) {
            const cx = (hole.x + hole.width / 2) / out.width, cy = (hole.y + hole.height / 2) / out.height;
            const where = hole.width > hole.height * 1.4 ? (cy < 0.4 ? 'across the top' : cy > 0.6 ? 'across the bottom' : 'across the middle') : cx > 0.6 ? 'on the right' : cx < 0.4 ? 'on the left' : cy > 0.6 ? 'at the bottom' : 'in the middle';
            // A design whose emptiness is the idea (40 % or more with its own sample copy: DOC Apology) is
            // mentioned only when real copy leaves clearly more; any other from 30 % (Big Offer's empty side).
            const own = m.holes?.[combo?.key ? `${format}--${combo.key}` : format] ?? 0;
            if (hole.share >= (own >= HOLE_INTENDED ? own + HOLE_OVER : HOLE_SHARE)) made.hole = { share: hole.share, where, format };
          }
          // The 2x file goes to the shared gallery (Supabase) and the link is a signed download.
          // Without Supabase configured, the link re-renders the same piece (every decision explicit).
          const saved = hiRes
            ? await saveRender({
                userId: userIdOf(ctx), template, format, slots: used, png: out.png, width: out.width, height: out.height, scale: 2, projectId, setId, variant: out.variant,
                design: out.design, theme: out.theme, smallerText: shrunkToFit, ...(Object.keys(fedits).length ? { edits: fedits } : {}),
              })
            : null;
          // Saved: links that last (for people signed in to Studio) until the design is archived or deleted.
          let links: string;
          if (saved) { links = linksOf(origin, saved.id); made.saved = true; }
          else {
            const q = new URLSearchParams({ template, format, scale: '2', ...(combo ? { design: combo.design, theme: combo.theme } : {}), ...(shrunkToFit ? { smaller_text: '1' } : {}) });
            for (const [k, v] of Object.entries(used)) q.set(`slot.${k}`, v ?? '');
            links = `Download (2x PNG): ${origin}/api/render?${q.toString()}`;
          }
          const notes: string[] = [];
          if (combo) notes.push(`${m.designs![combo.design].label} design, ${m.themes![combo.theme].label} theme`);
          if (smallerText) notes.push('smaller text, as chosen');
          else if (shrunkToFit) notes.push(report.ok ? 'copy set smaller to fit as written' : 'copy set smaller and still runs over its room');
          const pending = Object.entries(used).filter(([k, v]) => m.slots[k]?.type === 'text' && isTextPlaceholder(v)).map(([k, v]) => `${k} ${v}`);
          if (pending.length) notes.push(`placeholder copy, not given yet: ${pending.join(', ')}`);
          if (variant) notes.push(`${m.variants?.[variant]?.label ?? variant} version`);
          const derived = Object.entries(used).filter(([k, v]) => v && !fslots[k] && m.slots[k].type === 'text').map(([k, v]) => `${k} "${v}" (derived)`);
          if (derived.length) notes.push(...derived);
          // An art or icon slot left empty keeps the design's own graphic: nothing is left out.
          const left = Object.entries(report.slots).filter(([k, s]) => s.status === 'removed' && m.slots[k]?.type !== 'art' && m.slots[k]?.type !== 'icon').map(([k]) => k);
          if (left.length) notes.push(`left out: ${left.join(', ')}`);
          const fitted = Object.entries(report.slots)
            .filter(([, s]) => s.status !== 'removed' && ((s.scale && s.scale < 1) || s.wrapped || s.groupWrapped))
            .map(([k, s]) => `${k} ${[s.scale && s.scale < 1 ? `at ${Math.round(s.scale * 100)}%` : '', s.wrapped || s.groupWrapped ? `on ${s.lines ?? 2} lines` : ''].filter(Boolean).join(', ')}`);
          if (fitted.length) notes.push(`fitted: ${fitted.join('; ')}`);
          made.content.push({ type: 'image', data: png.toString('base64'), mimeType: 'image/jpeg' });
          made.content.push({
            type: 'text',
            text: `${files[format]?.label ?? format}: ready.${notes.length ? ` ${notes.join('. ')}.` : ''} ${links}`,
          });
          return made;
        };
        const results: Made[] = new Array(wanted.length);
        let next = 0;
        await Promise.all(Array.from({ length: Math.min(3, wanted.length) }, async () => {
          while (next < wanted.length) { const i = next++; results[i] = await makeFormat(wanted[i]); }
        }));
        const missing = results.find((r) => r.missing)?.missing;
        if (missing) {
          const have = await factsFromSlots(template, slots);
          // Same purpose first (a booth invite suggests booth invites, not reminders).
          const purpose = (await loadConfig(template)).purpose;
          const brand = await templateBrand(template);
          const fits = async (p?: string) => (await matchTemplates(have, p, brand, undefined, v2)).filter((x) => x.eligible && x.template !== template).slice(0, 3).map((x) => x.template);
          const same = await fits(purpose);
          const alt = same.length ? same : await fits();
          return { isError: true, content: [{ type: 'text', text: `${template} needs ${missing.slots.join(', ')} (essential content; it never goes out half empty). Ask the requester for it${alt.length ? `, or use a template that fits what you have: ${alt.join(', ')}` : ''}.` }] };
        }
        const failed: string[] = [];
        for (const r of results) {
          content.push(...r.content);
          if (r.refused) refused.push(r.refused);
          if (r.smaller) smallerOption.push(r.smaller);
          if (r.coverNeeds) coverNeeds = r.coverNeeds;
          if (r.failed) failed.push(r.failed);
          extendNotes.push(...r.notes);
        }
        if (failed.length) {
          if (!content.length && !refused.length && !coverNeeds) return { isError: true, content: [{ type: 'text', text: `Could not render: ${failed.join(' | ')}. Try again in a moment.` }] };
          content.push({ type: 'text', text: `Not made this time (a server error, not the copy): ${failed.join(' | ')}. Render only ${failed.length > 1 ? 'those formats' : 'that format'} again, with the same set.` });
        }
        // Copy set much smaller (under 80 %) reads poorly on a phone: another design of this template, or
        // another template, often holds it at full size (8 recreations: real quotes on Wall and Feature Launch).
        const smallest = Math.min(...results.map((r) => r.smallest ?? 1));
        if (smallest < 0.8 && !smallerText) {
          const c = await loadConfig(template).catch(() => null);
          const used = combo?.design ?? m.default?.design;
          const others = Object.entries(c?.designs ?? {}).filter(([k]) => k !== used).map(([k, v]) => `${k} (${v.bestFor ?? v.label})`);
          content.push({ type: 'text', text: `Some copy is at ${Math.round(smallest * 100)}%: too small to read on a phone. Before delivering, try what holds it at full size${others.length ? `: another design of this template (${others.join('; ')})` : ''}, another template for this purpose, or an exploration; render it in the same set and deliver the one where the copy reads best. Never shorten their words to make it fit; offer a shorter version as an option.` });
        }
        // A big empty area reads as something missing (8 recreations: Big Offer with half the piece empty).
        const holes = results.map((r) => r.hole).filter((h): h is NonNullable<typeof h> => !!h);
        if (holes.length) {
          const h = holes.reduce((a, b) => (b.share > a.share ? b : a));
          const c = await loadConfig(template).catch(() => null);
          const used = combo?.design ?? m.default?.design;
          const others = Object.entries(c?.designs ?? {}).filter(([k]) => k !== used).map(([k, v]) => `${k} (${v.bestFor ?? v.label})`);
          content.push({ type: 'text', text: `${h.format}: about ${Math.round(h.share * 100)}% of the space inside the margins is empty ${h.where}; it can read as if something is missing. Look at it before delivering: if it does, render ${others.length ? `another design of this template that puts art or a photo there (${others.join('; ')})` : 'another template with art or a photo there'} in the same set, or give the copy more to say; deliver the fuller one.` });
        }
        if (smallerOption.length) content.push({ type: 'text', text: `Copy set smaller to fit as written (${smallerOption.join(', ')}). Delivered as it is; also offer a shorter version you write (same facts, their wording) that keeps the normal size.` });
        if (refused.length) content.push({ type: 'text', text: `Delivered, but the copy still runs over its room even at the smallest size; say so and offer a shorter version within these limits (same facts), rendered with the same set:\n${refused.join('\n')}` });
        if (content.some((c) => c.type === 'text' && c.text.includes('placeholder copy, not given yet'))) content.push({ type: 'text', text: 'Copy in [brackets] is a placeholder for an essential detail nobody gave yet: ask for it, then render again with the same set (or fill it in Canvas).' });
        if (coverNeeds) content.push({ type: 'text', text: `Cover not made: it needs ${coverNeeds.join(', ')} (the event page cover's own copy). Ask the requester for it, then render formats: ["cover"] with the same set.` });
        if (extendNotes.length) content.push({ type: 'text', text: extendNotes.join('\n') });
        if (placeholders.length && content.some((c) => c.type === 'image')) content.push({ type: 'text', text: placeholderNote(placeholders) });
        if (results.some((r) => r.saved)) content.push({ type: 'text', text: LINKS_NOTE });
        content.push({ type: 'text', text: `Set: ${setId} (pass it as set to every later render of this brief so the designs stay together in the gallery).` });
        return { isError: !results.some((r) => r.content.length), content };
        };
        return longOwner ? longTool(longOwner, 'The design', work) : work();
      },
    );
  },
  {
    serverInfo: { name: 'archy-studio', version: plugin.version },
    instructions: instructions(withDoc) + (v2 ? V2_INSTRUCTIONS : ''),
  },
);

const handlers = { doc: handlerFor(true, false), archy: handlerFor(false, false), docV2: handlerFor(true, true), archyV2: handlerFor(false, true) };


// An exploration drawn and saved, format by format (compose, and compose_document's pages). `preview`: how
// large Claude sees each one; `wave`: how many are drawn at once.
type ComposeArgs = { title: string; formats: { name: string; width: number; height: number; html: string }[]; brand: Brand; project?: string; set?: string; reference?: string };
async function composeRun({ title, formats, brand, project, set, reference }: ComposeArgs, ctx: unknown, { preview = DESIGN, wave = 4, document = false, pages = 0 }: { preview?: number; wave?: number; document?: boolean; pages?: number } = {}): Promise<{ isError: boolean; content: Content[]; setId?: string; saved?: number }> {
    if (!EXPLORATION_BRANDS.includes(brand)) return { isError: true, content: [{ type: 'text', text: `Explorations are for Archy only for now. For ${brand.toUpperCase()}, call report_missing_template.` }] };
    const owner = userIdOf(ctx);
    let projectId: string | null = null;
    if (project) {
      const me = await whoIs(ctx);
      const found = me ? await findProject(me, project, brand) : null;
      if (!found) return { isError: true, content: [{ type: 'text', text: `No project "${project}" for this account. Call list_projects, or create_project first.` }] };
      projectId = found.id;
    }
    // The same brief keeps its set (this person's, or one whose formats were all refused); otherwise a new one.
    const setId = (await keepSet(set, owner)) ?? randomUUID();
    if (!projectId && setId === set) {
      const { data } = await supabaseAdmin().from('renders').select('project_id').eq('set_id', setId).not('project_id', 'is', null).limit(1);
      projectId = (data?.[0]?.project_id as string | undefined) ?? null;
    }
    // The reference is kept with every format (an https one in Assets first, so it outlives the link).
    let ref: string | null = null;
    if (reference) {
      if (/^https:\/\//i.test(reference)) ref = await keepLinkedImage(reference, { ownerId: owner, brand, name: `${title} (reference)` }).catch(() => null);
      else if (/^asset:/.test(reference)) ref = await findAsset(reference.slice(6)).then((a) => (a ? `upload:${a.path}` : null), () => null);
      else if (/^upload:/.test(reference)) ref = reference;
      if (!ref) return { isError: true, content: [{ type: 'text', text: `The reference "${reference}" is not an image Studio can open. Use asset:<id>, an upload: value from list_assets or get_photos, or an https link; when it is only in the chat, request_photos with a "Reference" item.` }] };
    }
    const origin = publicOrigin(ctx);
    const content: Content[] = [];
    let saved = 0;
    // Each format drawn once (at 2x when it is kept; Claude sees it at 1x), all formats side by side.
    const hiRes = supabaseConfigured();
    const drawOne = async (f: ComposeArgs['formats'][number]): Promise<Content[]> => {
      const out: Content[] = [];
      const label = `${f.name} (${f.width}×${f.height})`;
      // Copy is always properly capitalised (an all-lowercase voice is not Archy's), every word kept.
      const cased = fixCase(f.html);
      let html = cased.html;
      try {
        // Images given as links are kept in Assets first, so the design keeps drawing once they expire.
        for (const [, link] of [...html.matchAll(/\b(?:data-image|src)="(https:\/\/[^"]+)"/g)]) {
          const kept = await keepLinkedImage(link.replace(/&amp;/g, '&'), { ownerId: owner, brand, name: `${title} (from a link)` });
          if (kept !== link) html = html.split(`"${link}"`).join(`"${kept}"`);
        }
        const checks = { ...(await checksFor(f.width, f.height, brand, document)), logoOptional: document && f.name !== 'page-1', lastPage: document && f.name === `page-${pages}` };
        const comp = await compose({ html: withStableIds(html), width: f.width, height: f.height, brand, title });
        const drawn = await renderComposition({ page: comp.page, images: comp.images, width: f.width, height: f.height, checks, scale: hiRes ? 2 : 1 });
        // Nothing the check finds holds a design back: the strongest notes first, then the softer ones.
        const notes = [...(cased.count ? [`Studio capitalised ${cased.count} sentence start${cased.count === 1 ? '' : 's'} or "i" (all-lowercase is not an Archy voice; every word kept). Tell the requester.`] : []), ...comp.problems, ...drawn.report.errors.map((e) => e.message), ...drawn.report.warnings.map((w) => w.message)];
        const shown = await previewOf(drawn.png, preview);
        out.push({ type: 'image', data: shown.toString('base64'), mimeType: 'image/jpeg' });
        let links = '';
        if (hiRes) {
          const rec = await saveRender({ userId: owner, template: EXPLORATION, format: f.name, slots: ref ? { reference: ref } : {}, png: drawn.png, width: f.width, height: f.height, scale: 2, projectId, setId, setTitle: title, brand, html: withStableIds(html) });
          if (rec) { saved++; links = ` ${linksOf(origin, rec.id)}`; }
        }
        out.push({ type: 'text', text: `${label}: saved in the gallery as an Exploration.${links}${notes.length ? `\nA designer would still look at (guides, never refusals; fix what serves the design, keep what the intent asks for):\n- ${notes.join('\n- ')}` : ''}` });
      } catch (e) {
        out.push({ type: 'text', text: `${label}: ${(e as Error).message}` });
      }
      return out;
    };
    // A few at a time (a long document would otherwise open a browser page per page at once).
    const made: Content[][] = [];
    for (let i = 0; i < formats.length; i += wave) made.push(...(await Promise.all(formats.slice(i, i + wave).map(drawOne))));
    content.push(...made.flat());
    // A figure that differs between formats of the set (a price, a percentage, a time) is said: one of
    // them is wrong. Leaving one out in a shorter format is not a difference.
    const others = supabaseConfigured()
      ? ((await supabaseAdmin().from('renders').select('format, html').eq('set_id', setId).eq('template', EXPLORATION).is('archived_at', null).order('created_at', { ascending: false }).limit(40)).data ?? [])
      : [];
    const drawn = new Map(formats.map((f) => [f.name, f.html]));
    for (const o of others) if (o.html && !drawn.has(o.format)) drawn.set(o.format, o.html);
    // A document's pages each say their own figures: only formats of one piece should match.
    const names = formats.every((f) => PAGE_FORMAT.test(f.name)) ? [] : [...drawn.keys()], differs: string[] = [];
    for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
      if (!formats.some((f) => f.name === names[i] || f.name === names[j])) continue;
      for (const d of differingFigures(drawn.get(names[i])!, drawn.get(names[j])!)) differs.push(`${names[i]} / ${names[j]}: ${d}`);
    }
    if (differs.length) content.push({ type: 'text', text: `Figures that differ between formats (check which is right, and make them match):\n- ${differs.join('\n- ')}` });
    if (saved) content.push({ type: 'text', text: LINKS_NOTE });
    content.push({ type: 'text', text: `Set: ${setId} (pass it as set to every later compose of this brief).${saved ? ' Tell the requester it is an exploration that Design reviews, not an approved template. Small changes (copy, a colour, moving or scaling something) are made in Canvas (get_canvas / edit_canvas when they have it open); a new layout, ground or format is a new compose with the same set.' : ''}` });
    return { isError: saved === 0 && !content.some((c) => c.type === 'image'), content, setId, saved };
}

// Signed-in user behind the MCP call (set by the auth layer once the MCP requires login).
function userIdOf(ctx: unknown): string | null {
  const auth = (ctx as { http?: { authInfo?: { extra?: { userId?: string } } } })?.http?.authInfo;
  return auth?.extra?.userId ?? null;
}

async function whoIs(ctx: unknown): Promise<Viewer | null> {
  const id = userIdOf(ctx);
  if (!id || !supabaseConfigured()) return null;
  const { data } = await supabaseAdmin().from('profiles').select('id').eq('id', id).maybeSingle();
  return data ? viewerOf(id) : null;
}

// A photo Claude names (asset:<id>, upload:<path>, an https link kept in Assets first) as an image in
// Assets this person may see.
async function photoSource(me: Viewer, ref: string): Promise<PhotoSource | null> {
  const v = ref.trim();
  let where: { id?: string; path?: string } | null = null;
  if (/^asset:/i.test(v)) { const a = await findAsset(v.slice(6)); where = a ? { id: a.id } : null; }
  else if (/^upload:/i.test(v)) where = { path: v.slice(7) };
  else if (/^https:\/\//i.test(v)) {
    const kept = await keepLinkedImage(v, { ownerId: me.id, brand: 'archy', name: 'Photo (from a link)' }).catch(() => v);
    where = kept.startsWith('upload:') ? { path: kept.slice(7) } : null;
  }
  if (!where) return null;
  let q = supabaseAdmin().from('assets').select('id, path, name, width, height, folder_id, brand, owner_id, shared').is('deleted_at', null);
  q = where.id ? q.eq('id', where.id) : q.eq('path', where.path!);
  const { data } = await q.limit(1).maybeSingle();
  if (!data || !(await canSee(me, { owner: data.owner_id, shared: data.shared }))) return null;
  return { id: data.id, path: data.path, name: data.name, width: data.width, height: data.height, folderId: data.folder_id, brand: data.brand };
}

function publicOrigin(ctx: unknown): string {
  const req = (ctx as { http?: { req?: Request } })?.http?.req;
  if (req) return new URL(req.url).origin;
  return process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000';
}

// Sign-in required: Claude gets a Supabase OAuth token (magic link + consent) before using the tools.
const authed = withMcpAuth(async (req) => {
  const extra = (req as Request & { auth?: { extra?: { email?: string; userId?: string } } }).auth?.extra;
  const [doc, v2] = await Promise.all([docFor(extra?.email), hasV2(extra?.userId).catch(() => false)]);
  return (doc ? (v2 ? handlers.docV2 : handlers.doc) : (v2 ? handlers.archyV2 : handlers.archy))(req);
}, verifyMcpToken, {
  required: true,
  resourceMetadataPath: '/.well-known/oauth-protected-resource/mcp',
});

export { authed as GET, authed as POST, authed as DELETE };

// A light JPEG of an image for Claude to look at (the full PNG stays in Assets or the gallery). A design
// gets as much as Claude reads (its small print checked), a photo less; a few hundred KB, never MBs.
const DESIGN = 1568;
async function previewOf(png: Buffer, max = 900): Promise<Buffer> {
  const sharp = (await import('sharp')).default;
  return sharp(png).resize({ width: max, height: max, fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: max > 900 ? 85 : 80 }).toBuffer();
}
