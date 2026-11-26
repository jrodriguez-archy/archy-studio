# Archy brand kit for explorations

An exploration is a new Archy design for a brief no template covers. It is not an approved template: it goes to the gallery labelled Exploration and Design reviews it. It must still look unmistakably Archy, so the type, colours, logo and textures below are the only ones you use. Nothing here stops a design: every format is saved, and the check reads it back as a designer would. The strong guides are what make a piece Archy; bend one only when the design intent asks for it, and say why.

## How you build one

You write the artboard's content as HTML with inline styles (double-quoted attributes). Studio wraps it in the artboard (your width × height, `position: relative`, `overflow: clip`), loads the fonts and the tokens, puts in the real logo, icons, textures and images, renders it and checks it. Lay it out the way the templates do: one absolutely positioned `Content` frame inside the safe area holding the stacked blocks in a flex column with gaps; only grounds, photos, textures and bleed art are absolute layers. Name every layer someone may edit with `data-name` ("Headline", "Subline", "CTA", "Details", "Photo") so the checks and the Inspector can talk about them, and give the same layer the same name in every format: Canvas carries an edit from one format to the others by name only, so an unnamed layer (or one with a generic name like "Text", "Group", "Frame", "Hero", "Row") is edited in its own format alone.

**Hierarchy first.** Before writing any HTML, decide what reads first, second and last as a short plan: the **Headline** (the one line that carries the message, clearly the largest), at most one **Subline** that supports it, **Body** copy only if the idea needs it, and the **CTA** (short, legible, set apart). A quote, a kicker or a story never outweighs the headline; if the brief has both, decide which one carries the message and make the other support it. No fourth level of small print beside the CTA. Name the layers by their level (`data-name="Headline"`, `"Subline"`, `"Body"`, `"CTA"`), keep each level's size the same across the formats of a set, and when the copy does not fit, shorten it (same facts, fewer words) before you shrink the type. The check measures this: a layer larger than the Headline, a headline barely bigger than the next level, too many sizes, a tiny CTA or small print beside it, and more words than a feed piece carries.

**A reference in the brief** (a mock-up the requester made, often in ChatGPT or another generator, with other fonts and colours) is the idea, not the design: the requester liked it, so the rebuilt piece should be recognisably the same idea, done right. Keep its message, its hierarchy (what reads first, second, last), its composition and the kind of image, and rebuild it with this kit (type, colours, logo, textures, pieces, the real product) and its rules. Never copy its fonts, colours, logos or made-up text. Where it shows a photo or the product, use the real thing: a team photo, `generate_image`, or a product screen below.

## Strong guides (the check names these first)

1. **The Archy logo appears once**, as `<div data-piece="logo" style="width: 234px"></div>` (height follows, 18:7), at least 200 px wide on a 1080 piece (scaled with the format). Never draw or type it. **It has its own air**: nothing (text, icon, button, pill, a small photo) within half its height all around; it usually anchors the other end of the piece from the headline. It is white on dark and blue grounds and Royal Blue 500 on white and light grounds: add `data-on="light"` on a light ground. **Over a photo it follows the photo, not the theme**: look at the area right around it and use Royal Blue (`data-on="light"`) where that area is light, white where it is dark, in every theme and format. Partner logos are images (`data-image`).
2. **Type is Onest (headings, `var(--font-heading)`) and Inter (body, `var(--font-body)`)**, nothing else.
3. **No text is cut off or outside the artboard**, and no text overlaps other text.
4. **The headline runs big**: bigger than feels safe, taking the room it has. When the copy itself is the hero (a monologue, a quote, a long line read as a voice), the paragraph is the design: set it large for a paragraph, with generous leading and air. Even then the Archy message (the line that names what Archy does for them) is the Headline and reads almost as one, at least about two thirds of the paragraph's size, never as a sign-off in small print.
5. **Text reads**: contrast at least 3:1 with what it sits on (4.5:1 under 24 px), the logo too.
6. **Text over a photo sits on a scrim** (below): a gradient from the colour opposite the text to transparent, toward where the copy is. A solid block (a pill, a button) also carries text, and so does a calm, even part of the image that already reads (a clear dark sky, the inside of an open mouth), as long as the copy touches nothing else.
7. **A generated image is the subject**: it fills the whole artboard. A large photo never stops across the piece with a hard line: it runs to the edges, or that edge blends into the ground under a scrim.
8. **No holes**: without an image, the type is the design and holds the centre of the piece.
9. **A person is the subject**: a cut-out person is big (from the chest or waist down) and bleeds off the bottom edge, never floating.
10. **Sky (`--color-sky-blue-400`) is never a ground**: not as a background, a block's fill or a pixel gradient. It stays an accent (an icon, a label on dark, a few cells).
11. **Small copy stays readable on a phone**: the smallest line is still easy to read at feed size.
12. **No invented facts**: dates, prices, names, numbers come from the brief. All copy is US English.

## Guides

- Keep text and logo inside the safe area of the format.
- **The copy matches what the piece shows.** When a number or claim in the brief does not match the content ("Three jobs" over six tools, "5 steps" with four), keep the requester's wording, make the piece as coherent as you can without changing their facts (group the six tools under three jobs, for example), and say in one line what does not match and how you resolved it or would resolve it. Never add a line of your own that makes the mismatch more visible.
- Colours only from the tokens below.
- No drop shadows, glows, blurs, blend modes, blobs, meshes or decorative rotation; no outlined pill with a word in it; nothing floating without a relationship to something else.

## Two kinds of piece

Every exploration is one of these. Decide which before you write it.

- **Image-led**: a photo (real or generated) fills the artboard and is the subject. The copy goes on its calm part, on a scrim, toward one side or edge. No bands that start mid-piece, no empty ground beside the photo. Copy never touches a face: the face (forehead to chin) keeps clear air from every block of text. `copy_space` keeps one side calm; when copy sits both above and below the subject, frame the photo so the face sits in the band between them with air, or move a block onto a calm part (bedding, a wall, sky). Look at the render: if any text touches a face, reframe the photo (`background-size` / `background-position`) or move the block.
- **Typographic**: no photo, or only a quiet texture. The headline is the design: big enough to hold the centre (often 140–200 px on a 1080 post), on a colour ground, a pixel gradient, or a Pixel Tone place as atmosphere behind it.
- **Copy-led** (a typographic piece where a paragraph is the hero: a monologue, a quote, a tweet, a list read as a voice): a short kicker, the paragraph large and calm in a panel or on the ground, the Archy message as the Headline right after it, the logo with its air. The paragraph holds the centre the way a headline would. It must read as something someone says: open and close it with quotation marks (large hanging marks work well; the two are one pair: typographic “ ”, never straight " or ″, the same size and colour), or frame it as the post it imitates with who said it (a role, a city). A post frame is an object: a white card with a big radius (about 24) and generous padding (about 56), tilted about 2–3°, the author on top (name bold, handle grey) and the post's text in Inter Medium with leading near 1.2. In a meme-style piece the setup line ("Dentists be like:") is big, a line of its own in headline type at about 0.5–1.1 of the quote's size in a light tint, not a small kicker. The copy is always written properly: a capital at the start of every sentence and for I, also when the brief gives the quote or tweet in lowercase or asks for lowercase on purpose: all-lowercase is not an Archy voice. Studio fixes the case itself when it composes (every word kept) and tells you; say so in one line when you deliver. The voice comes from the quotation marks and the frame, not from lowercase.

A person with Pixel Dissolve or Pixels Behind (below) is image-led too: the person is the subject.

### Composition guides (not rules: use them when they fit)

- **Where the logo and the CTA go**: the logo bottom left with the CTA bottom right is one option, not the default. Choose with the composition: the CTA right under the headline or the subline in the flow of the copy with the logo alone at the other end; the logo at the top (left or right) with the CTA closing the copy; both centred under a centred statement; the CTA inside a panel or card with the message. Across the pieces and options of a brief, do not repeat the same corners.
- **Scale**: type bigger than feels safe (a post headline from 120 px, bigger when it has room); the logo at full size with its air.
- **A person on a colour ground**: the headline big at the top; the person large, pushed to the right (they may bleed off the right edge) and off the bottom; the logo in the corner the person leaves free (bottom left). With the logo there, no pixels under it: Pixel Dissolve and Pixels Behind are optional, and a pixel gradient ground is often enough.
- **The copy and the person**: some air between the headline and the top of the head (about a third of the headline size or more); the copy never sits on the person.
- **Framing a photo** (generated or real): the subjects large and central to the frame, close under the headline but never behind it. Scale the image beyond cover and anchor it to the bottom to bring them up and closer (`background-size: auto 112%; background-position: 40% 100%`), then look at the result.
- **Size follows the amount of copy, leading follows the size.** No size is fixed: the same slot runs bigger when its copy is short and smaller when it is long, so it fills its room either way, and the line height moves with it as a ratio, never as a fixed px value. Display headlines about 1.03–1.1 of their size (a two-line headline around 1.06); a giant number or one-word figure closes to about 0.9 (380/340, 234/212: figures have no descenders); fact lines and sublines about 1.05 when they are display-sized, about 1.3 when they read as text. The check flags leading under 0.92 on lines that meet and over 1.12 (too loose).
- **The person, large**: the head comes up close to the headline (keeping the air) and the person fills the side they are on. "Pushed right" is not "stuck to the edge": bring them toward the centre as far as the face needs to breathe and the composition to balance.

## Formats and safe areas

| Format | Size | Safe area |
|---|---|---|
| post | 1080 × 1350 | x 105–975, y 105–1245 |
| square | 1080 × 1080 | x 105–975, y 105–975 |
| stories | 1080 × 1920 | x 105–975, y 250–1670 (Instagram covers top and bottom 250) |
| og | 1200 × 630 | 60–72 margins |
| linkedin-banner | 1584 × 396 | x 72–1512, y 48–348; the profile photo covers the lower left (about x 0–480, y 200–396) on personal profiles |
| linkedin-post | 1200 × 627 | 60–72 margins |
| email-header | 1200 × 400 | 56–64 margins |
| Any other size | as asked | about 7% of the short side, at least 40 px |

Name each format plainly (`post`, `linkedin-banner`, `flyer-letter`). For print sizes say so to the requester: this is a screen PNG, not a print-ready file.

**Stories (1080×1920):** when the content does not fill the height, keep the block compact and centre it vertically (spare air split above and below), never spread across the safe area with a hole in the middle. Only a full photo or a big product runs the whole height. The block's height follows its content, never one fixed value; a product that bleeds grows to about 1.4× its Post size, clear of the CTA and logo. The gaps inside the block stay close to the Post's (headline to list or card about 80, not 110 to 140): the extra height goes above and below the block, not between its parts. A mascot grows to about 1.2 to 1.3× its Post size and may sit right beside the CTA and logo, as long as it does not cover them. Keep the bottom ~340 px of a Stories free of text, CTA and logo (the reply bar covers it); a photo, product or mascot may still bleed through it.

## Tokens

Colours (use the variable, never the hex):

| Token | Hex | Use |
|---|---|---|
| `--color-royal-blue-500` | #013DF5 | the accent; blue ground; buttons |
| `--color-primary-blue-600` | #0000C9 | blue ground top; divider on dark |
| `--color-sky-blue-400` | #0095FF | accent on dark |
| `--color-blue-tint-800` | #00004E | dark ground; text on light |
| `--color-blue-tint-700` | #000484 | dark ground top |
| `--color-blue-tint-300` | #66BFFF | labels on blue and dark |
| `--color-blue-tint-200` | #CCEAFF | rulers on light blue grounds |
| `--color-blue-tint-100` | #E6F4FF | light text on blue; pill ground |
| `--color-blue-tint-50` / `-25` | #F3F9FF / #F9FDFF | light grounds |
| `--color-white` | #FFFFFF | |
| `--color-neutral-super-light` / `-lightest` | #F7F7F7 / #EEEEEE | light grounds, rulers on white |
| `--color-neutral` / `-dark` / `-darker` | #666 / #444 / #222 | secondary text on light |

Type: `--font-heading` Onest 600 for headlines (`letter-spacing: var(--tracking-tight)`), Inter 400/500 for body and buttons. Radii: `--radius-button` 8, `--radius-card` 12; on posters viewed small, about 16–20 for buttons and 20–30 for cards.

## Grounds

- **Blue**: `background: linear-gradient(180deg, var(--color-primary-blue-600) 0%, var(--color-royal-blue-500) 55%)`
- **Dark**: `background: linear-gradient(180deg, var(--color-blue-tint-700) 0%, var(--color-blue-tint-800) 55%)`
- **Light**: white or `--color-neutral-super-light`, with the logo in Royal Blue (`data-on="light"`). The website is entirely light; a light piece is the most brand-faithful option, not the risky one.
- Put the ground on a first layer that covers the artboard: `<div data-name="Ground" style="position: absolute; inset: 0; background: …"></div>`.
- **Pixel textures**: `data-texture="<name>"` on the ground layer or any block fills it with Archy's dithered pixel gradient: `navy`, `deep-blue`, `primary`, `royal-blue` (white text on them), `ice`, `pure-white`, `white`, `mist` (Blue Tint 800 text on them). One texture per piece.

## Scale and spacing

- **Type runs bigger than feels safe, and its size depends on the copy.** A 1080 Post headline starts around 120 px for a two-line line (more when the copy is short and the room is there, less when it is long), 160–200 when it is the hero; an OG or banner headline at 72–104. When there is room, the headline takes it, with the leading open enough (1.05–1.1) that descenders never meet the next line. Leading 1.03–1.10 on headlines, solid on one-line labels, ≥ 1.2 on body copy.
- **Gaps run tight inside a text block, open between items**: about 12 inside one text block, 20 label to non-text, 40 between detail blocks, 56 between the outer blocks. **The items of a list breathe**: in a list of short items (checks, includes, features without rulers) the gap between items is about 0.9–1.4 of their type size (32 between 36 px items, 46 between 34 px items), never the 16–22 of a paragraph; what reads with a figure or headline (the line under a price) sits about 28 px from it on a 1080 piece, not 12; so does an eyebrow (event name, uppercase label) above a big headline, about 0.2–0.35 of the headline size (more over a big quote), so it never reads as part of it. Outer gaps above about 120 read as a hole: if a piece looks empty, make the type bigger, not the air.
- Gap between blocks is always larger than the gap inside a block.
- Fill the format: the content spans the safe area; two anchors (top block, logo at the bottom or top) and the gaps absorb the rest.

## Pieces

Copy these and change the copy and sizes. Studio fills in `data-piece`, `data-icon`, `data-texture` and `data-image`.

**Logo**
```html
<div data-piece="logo" data-name="Logo Archy" style="width: 234px"></div>
```

**Primary button** (solid, no outline, white label. On Royal Blue it is either Navy (`--color-blue-tint-800`) or white with a Royal label, never Royal on Royal: alternate the two across pieces, white when the piece already carries a lot of Navy; on Navy, Deep Blue and light grounds it is Royal Blue)
```html
<div data-name="CTA" style="display: flex; align-items: center; gap: 16px; padding: 22px 32px; border-radius: 16px; background: var(--color-royal-blue-500); width: fit-content">
  <span style="font: 500 30px/36px var(--font-body); color: var(--color-white)">Book a demo</span>
  <span data-icon="ArrowRight02Icon" style="width: 28px; height: 28px; color: var(--color-white)"></span>
</div>
```

**Labels** (a kicker above the headline). Three styles; vary them across the pieces of a set instead of repeating one, and never a round pill with a dot.
- *Pixel marker* (an eyebrow, no box): a 2×2 pixel stair (two filled cells on the diagonal, 10 px each) in Sky on blue or dark grounds (Royal Blue on light), then the text in white (Navy on light).
```html
<div data-name="Kicker" style="display: flex; align-items: center; gap: 14px">
  <div style="display: flex; flex-wrap: wrap; width: 20px; height: 20px; flex-shrink: 0"><div style="width: 10px; height: 10px; background: var(--color-sky-blue-400)"></div><div style="width: 10px; height: 10px"></div><div style="width: 10px; height: 10px"></div><div style="width: 10px; height: 10px; background: var(--color-sky-blue-400)"></div></div>
  <span style="font: 600 26px/32px var(--font-body); letter-spacing: 0.08em; text-transform: uppercase; color: var(--color-white)">Archy Scribe</span>
</div>
```
- *Tag* (an offer or an announcement: "For current customers", "Now hiring"): a solid block with 10 px corners, Ice (`--color-blue-tint-200`) on blue or dark grounds and white on light ones, text Navy 700.
```html
<div data-name="Kicker" style="display: flex; padding: 12px 20px; border-radius: 10px; background: var(--color-blue-tint-200); width: fit-content">
  <span style="font: 700 24px/28px var(--font-body); letter-spacing: 0.08em; text-transform: uppercase; color: var(--color-blue-tint-800)">For current customers</span>
</div>
```
- *Split chip* (two parts, a status and a name: NEW · Archy Scribe): a 2 px outline with a solid first cell; white outline and cell on blue or dark grounds, Royal Blue on light.
```html
<div data-name="Kicker" style="display: flex; border-radius: 10px; overflow: clip; border: 2px solid var(--color-white); width: fit-content">
  <span style="padding: 10px 16px; background: var(--color-white); font: 700 22px/28px var(--font-body); letter-spacing: 0.08em; text-transform: uppercase; color: var(--color-royal-blue-500)">New</span>
  <span style="padding: 10px 18px; font: 600 24px/28px var(--font-body); letter-spacing: 0.06em; text-transform: uppercase; color: var(--color-white)">Archy Scribe</span>
</div>
```

**Label over value** (date, place, speaker; on blue or dark)
```html
<div data-name="Date" style="display: flex; flex-direction: column; gap: 4px">
  <span style="font: 700 32px/40px var(--font-heading); letter-spacing: 0.02em; text-transform: uppercase; color: var(--color-blue-tint-300)">Date</span>
  <span style="font: 600 48px/56px var(--font-heading); color: var(--color-white)">Mar 12, 2027</span>
</div>
```

**Detail with an icon** (Hugeicons Stroke Rounded by export name: Calendar03Icon, Location01Icon, Clock01Icon, Ticket01Icon, UserGroupIcon…)
```html
<div data-name="Location" style="display: flex; align-items: center; gap: 20px">
  <span data-icon="Location01Icon" style="width: 48px; height: 48px; color: var(--color-blue-tint-300)"></span>
  <span style="font: 500 40px/48px var(--font-body); color: var(--color-white)">Austin, TX</span>
</div>
```

**Rulers** (the hairline device from the website: a solid colour, never translucent; they separate rows, never bracket them. between the rows of a single-column list: 3 px on blue and dark grounds, 2 px on light ones; 4 px for a rule that separates two sections, such as the line before the Archy message under a quote. A grid of two or more columns goes without rulers: air separates its rows)
```html
<div data-name="Ruler" style="height: 2px; background: var(--color-neutral-lightest)"></div>
```
Ruler colour: `--color-blue-tint-300` (#66BFFF) on white, Ice and other light grounds (solid, never a translucent royal), and Sky (`--color-sky-blue-400`) on every blue or dark ground (Royal Blue, Navy, Deep Blue, their gradients and pixel textures). **On blue and dark grounds Sky is the one accent**: rulers, the ring around a portrait and small marks share it, instead of mixing light blue, mid blue and translucent white. A ruler in a list has its own air: about 30 px more on each side than the rows' own padding (about 60 px from the text), so it never sits tight to the text above or below. In a row with an icon tile beside a title and a detail, the tile is centred on the text block.

**Headline, subline**: the headline grows or shrinks with its copy to fill the room it has (as a reference, a two-line headline on a 1080 Post lands around 110–120 px; longer copy smaller, shorter copy bigger) and breaks where the meaning breaks; a size step that moves a break onto the meaning is worth taking. The subline under it is about a third to two fifths of the headline (a very short one, three or four words, or one in a narrow column beside a product, up to about half), with a gap of about 0.3 of the headline size between them.

**Stat** (a big figure with its fact line): the figure as big as its room allows at about 0.9 leading; the fact line under it about a fifth to a quarter of the figure (74 under 380, 66 under 234) at about 1.05, sized so it breaks on meaning ("less charting every day, / per dentist."); the source under that reads as a secondary line, about 34 px in a light tint. When a product sits beside or under the stat, it takes the lower corner and leaves clear air between it and the copy; the copy column may run wider than half the artboard.

**Scan to act** (a QR code with its call to action, for surveys, sign-ups, reviews): the call to action is a second headline, not small print, about half the headline size (60–68 px on a 1080 Post), broken on meaning ("Scan to answer / in one minute"); the QR grows with it, as big as its room allows (about 300–340 px on its own, about 230 px inside a card), never smaller than about 200 px so a phone can read it across a room. Quiet line under it ("Powered by Archy") stays small.

**Feature chips** (a cloud of features): Onest 500 at about 42 px for six to eight short chips (bigger for fewer, smaller for more), padding about half and nine tenths of the text size (22 × 36 at 42 px), fully round, a 3 px Sky outline on blue and dark grounds (Royal Blue on light); one chip may be solid Royal to mark the highlight.

**Photo** (a team photo or a generated image as `asset:<id>`, an `upload:` value or an https link; see *Images* below)
```html
<div data-name="Photo" data-image="asset:01ABC…" style="position: absolute; left: 0; top: 0; width: 1080px; height: 1350px; background-size: cover; background-position: center"></div>
```
In an image-led piece the photo fills the artboard; move the subject with `background-position` rather than shrinking the frame.
**Scrim** (behind copy that sits on a photo, as in the templates: the colour opposite the text, solid where the copy is and fading to transparent toward the subject; it covers the copy and runs to that edge of the artboard). White behind dark text, `--color-blue-tint-800` behind white text.
Copy on the right of a banner, dark text:
```html
<div data-name="Scrim" style="position: absolute; left: 640px; top: 0; width: 944px; height: 396px; background: linear-gradient(to right, transparent 0%, var(--color-white) 45%)"></div>
```
Copy at the top of a post, white text:
```html
<div data-name="Scrim" style="position: absolute; left: 0; top: 0; width: 1080px; height: 760px; background: linear-gradient(to bottom, var(--color-blue-tint-800) 0%, var(--color-blue-tint-800) 35%, transparent 100%)"></div>
```
The same piece blends a photo edge that stops inside the artboard into the ground.

**Pixel Dissolve** (a person bleeding off the bottom: square cells rise from the waist down, sparse at first and denser toward the bottom edge; never over the face). Over a big cut-out of the person, anchored to the bottom edge; `data-ground` is the ground under it (`royal`, `primary`, `navy`, `ice`). Cells read as pixels, not noise: 16 px on a 1080 piece by default (scaled with the format; `data-cell` to change it).
```html
<div data-piece="pixel-dissolve" data-ground="royal" style="position: absolute; left: 0; top: 1062px; width: 1080px; height: 288px"></div>
```

**Pixels Behind** (a headshot in a tight or square frame, where a dissolve would reach the face: a band of cells behind the cut-out, from about a third of the way down to the bottom edge, three tokens with the darkest lowest; 20 px cells on a 1080 piece by default). Place it before the person's photo, so it sits behind; the person is big and bleeds off the bottom.
```html
<div data-piece="pixels-behind" data-ground="primary" style="position: absolute; left: 0; top: 600px; width: 1080px; height: 480px"></div>
```

**Two-tone headline** (from the website, on light grounds)
```html
<div data-name="Headline" style="font: 600 104px/100px var(--font-heading); letter-spacing: var(--tracking-tight)">
  <span style="color: var(--color-blue-tint-800)">Your practice, </span><span style="color: var(--color-neutral)">in one place.</span>
</div>
```

**Partner logo** (an https link to a PNG or SVG; balance it optically with the Archy logo: same cap height, not the same width; the two anchor the two ends of the column)
```html
<div data-name="Partner logo" data-image="https://…/logo.svg" style="width: 260px; height: 92px; background-size: contain; background-repeat: no-repeat; background-position: right center"></div>
```

## Product

The product is Archy's real screens (Master - Product in Paper), exported to the kit: use them in pieces about what the product does (scheduling, charting, messaging, payments), or propose them when they make the point better than a photo. Never redraw or invent product UI; it is the screens below, as they are (in Open Sans, the product's own type).

Three ways. **Element first**: when the piece is about one thing the product does (an appointment, a claim, a payment), use that element on its own; it reads at a glance. For texts and replies, use the **Chat** below instead of the message images.

**Element** (a single piece of the product cut out on transparency: an appointment card, a message bubble, a claims table, the payment panel, the odontogram; the list is under *Product elements available*): drawn exactly as it is, with no card, padding or corner radius of its own, at the width you give (the height follows its proportions). Place it on the ground, overlapping a photo or a panel, or several together (two messages, three appointment cards) with a little offset to tell a moment. Scale it up: elements are exported sharp to about 3× (cards, messages, small panels) or 2× (wide tables). Never put an element inside a card or frame of your own. **Choose the product first, look at it, then choose the ground.** Some elements carry loose grey text on transparency (a message's time, a "Scheduled for Tomorrow" divider, dates in a thread): on blue or Navy that text disappears, so they go on white, Ice or a light panel. Elements with their own solid card (a clinical note, a popover, the payment panel) hold up on blue. When the piece must be blue and the product has loose text, pick another element. **Contrast with the ground**: product UI is light (white and pale surfaces), so it needs a ground that contrasts: Navy, Royal Blue, a deep pixel texture, or a photo; on a light ground (white, Ice, Mist) it gets lost, so either change the ground or set the product over a darker panel. Elements that are dark text on transparency (the production bar) need the opposite: white or a light panel. Choose the ground for what the piece shows, and the check flags a product lost on its ground. Elements keep the product's own small grey details (message times, row metadata): they read on white and light grounds; on blue or Navy, set them over a light panel or a white part of the layout, or accept that those details go quiet.
```html
<div data-piece="product" data-element="appointment-card-green" style="position: absolute; left: 105px; top: 620px; width: 760px"></div>
```

**Chat** (a text thread, for pieces about reminders, confirmations, patient texting): Studio draws the product's own message bubbles as layers (Open Sans, the product's colours and chips), at the scale the width gives (920 px wide on a 1080 piece reads like the product at about 2.4×), with the messages you write. Prefer it over the message images: it fills the width you give and its day and times follow the ground. Write each message as a `<p>`: `data-message="out"` (sent by the practice or Archy, right, blue) or `"in"` (the patient's reply, left, grey); `data-time` the time; `data-actions` the chips under it (`archy`, `text`, `cancel`; out defaults to `archy,text`, in to `text`); a `<p data-day>` is the day or a divider ("Friday", "Scheduled for Tomorrow"). On a light ground add `data-on="light"` (the day and times turn to the product's grey; on dark they are light blue, always semibold). On Ice or Mist the pale bubbles fade: prefer white or a dark ground. Keep the messages short and real (a reminder, a "Y", a thank-you), two to four of them, and the logo clear of the bubbles.
```html
<div data-piece="chat" style="position: absolute; left: 80px; top: 560px; width: 920px">
  <p data-day>Friday</p>
  <p data-message="out" data-time="10:00 AM">👋 Hey Mari, this is just a reminder of your upcoming appointment on Monday at 10:30 AM. Please reply with a Y to confirm or reach out to reschedule</p>
  <p data-message="in" data-time="10:07 AM">Y</p>
</div>
```

**Window** (the whole screen, bleeding off the right and the bottom, as in the website's hero video): when the point is the breadth of the product (a busy day, everything in one place). Headline big at the top, the window from the lower left running off the artboard. To begin at the part that matters (the day's appointments, the teeth), give a named start with `data-start`: the window begins at that region and runs on past the artboard's right and bottom edges, so the product is never cut on a side that shows.
```html
<div data-piece="product" data-screen="schedule-full-day" data-start="day" style="position: absolute; left: 105px; top: 640px; width: 2200px"></div>
```

Never cut a random piece out of a screen and frame it in a box: a single piece of the product is an element; a region is a window that bleeds off the artboard. A window must show a busy, real moment, never an empty grid or blank rows. Studio draws the window white with a small radius on its corners (about 14 px on a 1080 piece: just enough that the visible corner is never a square box) and no coloured border or outline (the product never gets a blue frame); on a white or Ice ground the window (or any product screen) gets a subtle grey edge, 2 px Neutral Lightest, so it reads apart from the ground (Studio adds it when it measures a pale ground around the screen) at the width you give (the visible width from its start to the screen's right edge; the height follows). **The UI has to read**: about 1.3–1.6× its size on a 1080 piece, most of it off the artboard; the check warns when it reads small. Copy never goes over the product; the logo keeps its air from it. The mascot may stand in front of a product and cover a little of its edge (a corner or a few rows), which ties them together; never its key part (the status, the figure, the name the piece is about). **Product as big as the room allows**: a window or table reads at product scale ×1.3 or more, filling the free room down to the footer. The elements, screens and starts available are listed at the end of this kit.

## The mascot

Archy, the robot (Paper › Archy - Brand › Mascot). Use him when the brief asks for him or the piece wants warmth: a launch, a welcome, a thank-you, a celebration, a moment of personality. Never redraw him: `data-piece="mascot"` is the master drawing, and Studio places him by the brand's rules.

- **Expressions** (`data-expression`): `neutral` (default: listening, waiting), `happy` (a calm smile: welcome, a job done), `joyful` (big wins, celebration, a laugh), `love` (culture, thanks, people; sparingly).
- **He peeks in from an edge** (`data-bleed`): the antenna always points into the canvas, about two thirds of him shows, his eyes rise a little and are never cut. Studio rotates and places him; you choose the edge, his size (`width`), where along the edge (`data-at`, his centre in px) and how much shows (`data-show`, 0.55–0.8).
  - Vertical pieces (post, stories): off the **top**, upside down, usually centred. Upside down, the arc eyes (`happy`, `joyful`) flip and read as closed or sad: off the top, `neutral` or `love` read best.
  - Landscape (OG, banners, slides): off a **side**, turned 90°, beside the headline; the empty column next to a left-aligned headline is where he goes.
  - Off the **bottom**, upright: small, thumbnail-scale pieces.
- **Only the head bleeds.** A bleed (peeking in from an edge, cut by the trim) is for the head alone. With his body he is always whole, inside the margins, never cut by or stuck to an edge.
- **Full body** (`data-form="body"`): standing whole on the piece (`data-bleed="none"`, placed with your own left/top/width), his base on the footer line or a clear area, never cut by the bottom edge. For culture and celebration pieces; large, never a small sticker floating in a corner.
- **Ground** (`data-ground`: `royal`, `primary`, `navy`, `white`, `ice`, `tint-300`): sets his antenna (light on blue and dark, dark on light) and the barely-there edge on the part that would sink into the ground. Always say the ground he sits on.
- **Poses** (`data-pose`, full body only): a little motion, the parts never change. `listen` (neutral, head tilts in: attentive), `look` (neutral, eyes slide toward the content; `data-look="left"` or `"right"`, toward the copy), `tilt` (happy: curious, warm), `laugh` (joyful, head thrown back), `jump` (joyful, head and body lift: a win), `crush` (love, head leans in, antenna flicks). Each brings its face.
- **Agents** (`data-agent`, full body with the objects of the job, in the brand greens, the one sanctioned use of mint): `insight` (reads the numbers: a report and a document), `scribe` (takes the notes: a pencil and a clipboard), `connect` (talks to patients: a phone and a chat bubble), `verify` (confirms coverage: a magnifier and a check seal), `revenue` (collects payment: a card terminal, a card and a coin). Use the agent of the feature the piece is about. They work on any brand ground, light, blue or dark. The job lines come from the brand sheet and are not yet confirmed by Product: keep claims about what an agent does to the brief.
- Copy never goes over him; the logo keeps its air from him (measured on his shapes, objects included). He may cross a Ruler.
```html
<div data-piece="mascot" data-bleed="top" data-expression="joyful" data-ground="royal" style="width: 691px"></div>
<div data-piece="mascot" data-bleed="right" data-expression="neutral" data-ground="navy" style="width: 560px"></div>
<div data-piece="mascot" data-form="body" data-expression="love" data-ground="ice" style="position: absolute; left: 520px; top: 500px; width: 460px"></div>
<div data-piece="mascot" data-agent="verify" data-ground="ice" style="position: absolute; left: 380px; top: 600px; width: 600px"></div>
<div data-piece="mascot" data-form="body" data-pose="jump" data-ground="primary" style="position: absolute; left: 440px; top: 420px; width: 560px"></div>
```

### The 2D mascot

Archy also exists as a 2D render from the Blender model (cel shading with grain). The same brand rules hold and the render already carries them: Studio picks the file made for the ground he stands on, so never fix his colours by hand.

```html
<div data-piece="mascot-2d" data-pose="tilt" data-ground="white" style="position: absolute; left: 400px; top: 640px; width: 600px"></div>
```

- `data-ground` (required): the ground right behind him. `white` (plain render), `ice`, `mist`, `tint-50/100/200` (the shell gets its edge), `navy`, `dark`, `primary`, `deep-blue` (light antenna), `royal`, `blue`, `sky`, `tint-300` (light antenna and the body's edge). Never a render made for another ground.
- **What he does**: `data-pose` for the full body in motion: `still`, `listen`, `look`, `lookr`, `tilt`, `laugh`, `jump`, `crush`, `float`, `wink`, `think`, `worry`, `bounce`, `hop`, `cheer`, `peek`, `nod`, `lookup`, `shrug` (each with its own face). Or no pose and `data-expression` for the full body standing with that face: `neutral`, `happy`, `joyful`, `love`, `wink`, `thinking`, `worried`. Or `data-form="head"` with `data-expression` and `data-move` (`straight`, `tilt`, `turn`) for his head alone.
- **Where he looks**: `data-facing="left"` or `"right"` turns him three-quarter towards the copy or the product (front by default); `data-camera` picks the camera itself (`front`, `q3l`, `q3r`, `high`, `low`, `dutch`; `side` for a head).
- Give the width in px; the height follows the render.
- **Whole, inside the margins.** The 2D figure is never cut by the trim nor stuck to the bleed edge: he stands inside the 80 px margins, his base on the footer line (level with the logo) or on a clear area, 40 px clear of copy and half the logo's height clear of the logo.
- **As big as the room allows.** When the layout leaves a whole column or the lower half free (a hiring post, a thank-you), he takes it, about 560–640 px wide on a 1080 Post; smaller only when the copy needs the room. In Stories about 1.3× the Post, in Square about 0.9×.
- **Faces and poses** by the message, front or three-quarter: happy / tilt (general, hiring, welcome), joyful / laugh, cheer, jump (celebrations, milestones, holidays), love / crush (thanks, referrals, people), wink (tips, offers, launches), neutral / listen, think (polls, questions, reminders). Vary them across a set.
- Use the 2D mascot or the flat one (`data-piece="mascot"`), never both in one piece. The flat one bleeds off an edge; the 2D one stands whole.

## Images

In this order:

1. **A real photo** the team has (`list_assets`) or the requester gives. A specific person (an AE, a speaker, a customer) is always their real photo.
2. **A generated image** (`generate_image`): editorial, magazine-quality, realistic. Write the prompt as an art director: a subject large and close in the frame, something happening (a hygienist showing a patient their plan on a tablet, hands checking in at the front desk), the framing and the light. Not an empty room; Studio pushes a weak prompt that way too. When the object is the idea (a giant prop, a product), ask for a studio still life on a seamless colour backdrop ("studio still life, no people"): it stays as described. Give it the whole artboard's width and height (it is the subject) and where the copy goes (`copy_space`): that part stays calm and free of text, so text in the scene never meets the copy. Never a specific real person, a real venue presented as itself, or a logo. Make one, look at it, and only then another (each person has a daily limit). Tell the requester which images are AI-generated.

**A framed photo** (a photo in a box, not full-bleed: a portrait card, a grid of event photos, a panel beside the copy) gets a small radius, about 10 px on a 1080 piece (a little rounder than square, never a soft card), and a barely-there light-blue edge: 2 px of Blue Tint 300 (`#66BFFF`) at about 40% opacity, on dark and light grounds alike; it should only just show. A circle portrait is the exception: its edge shows, about 6 px of solid Blue Tint 300, and the face sits centred in the circle (eyes to chin on its centre, a little air above the hair). Edges that bleed off the artboard stay square and without the line.

**Where a photo meets a solid block** of colour (a photo on top and the copy below, a photo half beside a colour column, a solid band over the top of a full-bleed photo), the seam dissolves in pixels instead of a straight cut: square cells of about 24 px on a 1080 piece, in the block's own colour with small variations of that same blue (never other colours or accents), sparse over the photo and closing into a full row at the block, about six rows deep. The block behind is solid colour, not a texture, so the cells and the block are one surface. Cells overlap by a fraction of a pixel so no hairline shows between them. The closing row always touches the block: no strip of photo between the last cells and the solid colour (if the band's art leaves an empty edge, slide the band into the block until it closes).

Studio draws the seam:

```html
<div data-piece="pixel-seam" data-block="navy" data-side="bottom" style="position: absolute; left: 0; top: 616px; width: 1080px"></div>
```

`data-block` is the block's colour (`royal`, `navy`, `primary`, `white`, `ice`); `data-side` is where the block is (`bottom`: photo above, block below; `top`, `left`, `right`). Give its length (the width for top or bottom, the height for left or right); its depth is six cells (144 px on a 1080 piece). Put its edge on the block's side exactly on the block's edge (here the block starts at 760, so the seam's top is 760 − 144 = 616); place it after the photo and the block so it draws over both.

## Textures

Archy's textures are one pixel grain, in two families (Archy - Brand › Textures):

| The piece needs | Use |
|---|---|
| A colour ground | **Pixel Gradient**: `data-texture` (Grounds above) |
| A person bleeding off the bottom of the frame | **Pixel Dissolve** (piece above) |
| A headshot in a small or square frame | **Pixels Behind** (piece above) |
| A city, office or practice behind text | **Pixel Tone**: `pixel_tone`, or `pixel_tone` in `generate_image` |

- Brand tokens only; one grain per piece (the gradient behind a photo and the effect share a cell size); whole cells, anchored to the bleed edge.
- The person always stays a real, untouched photo where it matters: faces are never pixelated; the grain treats the edge, the ground and places.
- **Pixel Tone** turns a place photo into a quiet texture in two tones (`royal` on blue grounds, `navy` on dark, `ice` on light) for a typographic piece: the whole artboard, or a block's ground. Never on people, and never when the photo is the subject: the subject gets lost in the grain. It is made for the frame it fills, so give the same width and height.
