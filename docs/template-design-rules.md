# Template design rules

What makes an Archy Studio design right, whatever the copy. The people who use Studio are not designers, so the template and the engine have to get it right on their own. But design judgment is not binary: a rule applied blindly can make a design worse.

So there are two levels:

- **Hard rules**: a few things that must never happen. Nobody would want them. The engine refuses the copy or fixes it; nothing ships that breaks one.
- **Guides**: preferences with room and judgment. They apply when they clearly improve the result, they have tolerances and conditions, and they back off when in doubt.

Three principles sit above both levels:

1. **The design's intent wins.** A template drawn with its own sample copy is never "corrected": filling and fitting leave it exactly as designed (checked by the QA). Guides only act on what changed from that design.
2. **Each template can make an exception.** `templates/<id>/rules.json` can turn a guide off or tune it for that template (for example `"fill": false` or `{ "fill": { "maxScale": 1.1 } }`).
3. **Suggest, don't block.** In Canvas the Inspector suggests; the person decides and can always save.

Where each item is enforced:
- **Engine**: `scripts/fit.js`, `edits.js` or `components.js`, for every template.
- **Check**: the QA (`scripts/qa-templates.ts`) or the Inspector flags it.
- **Paper**: the template itself has to be designed that way.

New items come from Template review (Admin → Template review). When an admin's comment becomes general, it is added here as a hard rule or a guide, with the example that taught it.

## Hard rules

1. **Copy is never cut, never off the design, never over the margins.** Copy that does not fit is refused with its exact limit, so Claude writes it shorter with the same facts. *Engine: fit, overflow and container checks.*
2. **No word is split in half.** *Engine (refused as not fitting). Learned: "EVEN/T" in Event Cover Booth Offer.*
3. **Nothing covers what it hides.** Text never lands on a mascot, sticker, badge or photo it was clear of in the design. *Engine: collisions refused. Check: Inspector "overlaps".*
4. **Text stays readable.** Never below 85% of its design size, and never with worse contrast than the design. *Engine: fit stops at 85%. Check: Inspector "smaller than the design", "hard to read".*
5. **A button never stays without its label.** No arrow on its own: the button goes whole. *Engine. Learned: Night Out.*
6. **No redundant copy.** A headline does not repeat what the design prints elsewhere (the booth number under Booth; "Booth" inside a sticker that already says BOOTH). Where the design prints a label, `rules.json` `drop` removes it from the value. *Engine + rules.json. Learned: Photo Band OG, the "Booth #1039 in Atlanta" test headline.*
7. **Nothing takes the color of what is behind it.** Not only text: pills, badges, containers, lines, buttons and the parts of the mascot (ears, antenna) must contrast with their ground in every theme. A royal-blue badge always has white text. *Engine: themes (`edits.js`). Check: Inspector. Learned: Round 1 themes, "it is literally the same color, you can't see it".*
8. **The template's own words stay.** Copy that is part of the design and not a slot (a cover's kicker, a "BOOTH" label) is never rewritten or removed. When a slot is left out, what decorates it goes with it: no divider line floating alone. *Engine + review content. Learned: event covers.*
9. **No punctuation or word stranded.** No "!" or ":" starting or ending a line on its own ("Tomorrow / !", ": Boston"). *Engine.*
10. **A person's name is never cut.** If it does not fit, it goes on two lines or smaller. *Engine + content.*
11. **Illustrations never touch text** (the cocktail glass, the mascot, a photo's head). *Engine: collisions. Learned: Night Out, AE Spotlight Stories.*
12. **Data designed at the same size stays the same size.** City and date read as one set; the secondary lines under them (venue and time) as another, smaller one. Grouped by their designed size, so a secondary line never matches a primary one. *Engine: `sameSizeData()`. Learned: booth templates; Round 3, Night Out time vs venue.*

## Guides

Each guide says how it bends: its tolerance, when it backs off, and how to turn it off.

1. **The design fills its room.** When copy is shorter than the sample, the column should not leave a hole at the bottom.
   - The headline may grow, up to 125%.
   - The rhythm may open, gap up to 1.5×.
   - The footer (logo lockup, CTA) may sit at the bottom of the content area.
   - *Backs off*: never with the sample copy or copy as long; never if the headline would add a line, get closer to a decoration, or push another text or frame out of place; frames that already spread their content are left alone.
   - *Off*: `"fill": false`.
   - *Engine: `balance()`. Check: Inspector "Too much empty space", only when a hand edit emptied it. Learned: Hinman test set.*
2. **Tall formats keep clear of the app bar.** In 9:16 the content stops about 13% from the bottom. Other formats mirror the top margin. *Backs off*: where the design's own margin is larger. *Engine.*
3. **A detail left out does not pull copy into a decoration.** If the kicker is missing, the column may start lower. If a sticker sits beside the copy, the texts above may keep their designed height, with the air above the headline. *Backs off*: only when the room allows; otherwise the copy is refused (hard rule 3). *Engine: `clearTop()`, `settleCollisions()`, `holdHeights()`. Learned: Booth Icon List, Countdown Offer, Booth Invite Offer.*
4. **Text wraps around a mascot before it shrinks.** A block headline next to a decoration may take the width short of it (24 px clear). *Backs off*: never narrower than 40% of its width, and never if that adds lines beyond the design's. *Engine. Learned: Photo Band Square.*
5. **No word alone on a line.** A headline grows only on the lines it already has. *Backs off*: copy written with its own line breaks keeps them where they fit. *Engine.*
6. **Line breaks in copy are a wish.** Where a format has fewer lines, they may become spaces. *Engine. Learned: Countdown Masthead OG.*
7. **A size changed in one format follows in proportion.** In Canvas sync, a size kept to the other format's own range (85%–125% of its design size). *Backs off*: an unsynced format keeps its own. *Canvas sync.*
8. **Space is used, especially when copy is short.** The headline may grow well past its design size when there is little information (Speaker Invite, Night Out with a short line: up to filling the piece), the content is centered vertically when it floats, and Stories scales its whole content up (it must never look like a shrunken Post). *Backs off*: never over a decoration, never past the margins. *Engine: `balance()`, to extend. Learned: Short copy in every template.*
9. **The partner logo weighs as much as Archy's.** As large as its frame allows, optically centered with the Archy wordmark (the x-height, not the box with the "y" descender), aligned to the content's right edge. *Engine: logo placement in `fit.js`. Learned: every lockup.*
10. **Badges breathe.** A booth badge is never glued to the headline, the kicker or a logo: it moves into the free space or shrinks first. With few digits and room in the badge, the number grows. *Backs off*: never stricter than Paper. A badge drawn over the kicker's rule or close to the headline stays where it was drawn, and a move adds to its designed position (never replaces it). *Engine. Learned: Booth Invite Photo, Countdown Masthead (the badge jumped onto the headline).*
11. **Photos are framed on their subject.** The skyline (or venue) is centered and whole: buildings not cut at the top, little sky, water or ground; the photo may scale a little to frame it. Dark or unrecognizable photos are not used. *Engine: focal point per image + content curation. Learned: every photo template.*
12. **Event cover photos carry Pixel Tone,** in a blue that contrasts with the card above it. *Engine: Pixel Tone (archy plugin's pixel skill). Learned: all covers.*
13. **Dates in house style, short.** "Jan 28 – 30, 2027": abbreviated month, no weekday, the month once when it repeats; the full form only when the brief asks and there is room. *Content + MCP guidance. Learned: Long copy.*
14. **Line breaks follow meaning, with judgment.** "Howdy, / San Antonio" (a city stays together), "Tomorrow / is the day". But a short word like "at" may end a line when the next line is long enough to balance it. *Engine: wishes, not rules.*
15. **Big type, tight leading.** A headline grown well past its size (very short copy: up to 240%) closes its leading to about the type size. *Engine. Learned: Round 2, Night Out and Speaker short.*
16. **Content and logo stay one group when there is a lot of air.** The footer goes to the bottom only when the gap is small; otherwise the whole group sits a little above the middle. *Engine. Learned: Round 2, Stories and countdowns.*
17. **A lone Archy logo centres** in a centred column (no partner logo). *Engine. Learned: Round 2, Countdown Mascot.*
18. **Mascots grow with room** (up to 130%, still bleeding off the top), and the copy steps down to stay clear. *Engine. Learned: Round 2.*
19. **Secondary lines don't end on a short word** ("…apps at / Topgolf" becomes "…apps / at Topgolf"). Headlines keep the designer's breaks: "Meet Archy at / Yankee…" reads well. *Engine: `keepLinesTidy()`. Learned: Round 2 and the event cover "at" comment.*
20. **No stars under copy; illustrations never touch it.** Copy wraps short of an illustration first. *Backs off*: never closer to it than the design keeps; copy that Paper already sets near the drawing keeps its width and lines. *Engine: `clearIllustrations()`. Learned: Night Out Illustration (the headline went from 2 to 4 lines).*

21. **One accent on blue grounds: Sky.** On Royal Blue, Navy and Deep Blue, rulers, the ring around a portrait and small marks are all Sky (#0095FF), not a mix of light blue, mid blue and translucent white. *Learned: Juan's hand edits to Testimonial Big Quote, phase 3 (2026-11-24).*
22. **Rulers weigh what they do.** 4 px when a rule separates two sections (the line before the Archy message); between the rows of a list 3 px on blue and dark grounds, 2 px on light (see 36). *Learned: Testimonial Big Quote.*
23. **The button follows the ground, always solid.** On Royal Blue: Navy (blue-tint-800) or white with a Royal label, never Royal on Royal; alternate the two across designs (white when the piece is already heavy in Navy). On Navy, Deep Blue and light grounds: Royal. No outlines. *Learned: Offer Product Panel and Window (2026-11-24), replacing the Sky outline tried on Big Quote.*
24. **Secondary lines are at least 30 px on a 1080 piece** (a person's role, a detail under a feature, a source, labels under figures). Uppercase eyebrows and badges may stay smaller. *Learned: Testimonial Photo Quote (role 26 to 30).*
25. **An attribution has air.** About 50 px between a quote and the person who said it, the name and role close together. The quote grows to take the room before leaving a hole. *Learned: Testimonial Photo Quote.*

26. **Rulers on light grounds are `blue-tint-300`** (#66BFFF), solid, the same in every row of a list. *Learned: Testimonial Wall.*
27. **A ruler has its own air.** About 30 px on each side beyond the rows' padding (about 60 px from the text), so the line never hugs the text (Feature Grid opened it from 14). *Learned: Testimonial Wall.*
28. **A quote mark beside a quote sits on the first line of text**, not above the block. *Learned: Testimonial Wall.*
29. **Room left over goes to the headline first.** When content leaves a gap, the headline grows (never adding a line or leaving a word alone) with its leading at about 1.03–1.1 (see 32), then the list opens. *Learned: Testimonial Wall (100/96 to 114/114).*

30. **Labels come in three styles, varied across a set**: the pixel marker (2×2 stair, no box) for eyebrows, the tag (Ice block on blue, white on light, Navy text) for offers and announcements, and the split chip (NEW · name) for launches. No round pill with a dot. *Learned: label exploration, Juan picked B, F and G.*

31. **Sublines breathe: leading about 1.3** (44/58, 36/46). Headlines of three lines or more open to about 1.02 so descenders never touch. *Learned: Offer Product Panel and Window.*

32. **Headlines open to about 1.03–1.1 of their size.** A two-line headline sits around 1.06 (120/127, 113/118); a giant figure closes to about 0.9. Leading is always a ratio of the size, so it follows any size change. Replaces the 0.92–1.0 band. *Learned: Feature Grid, Stat Hero (2026-11-24).*
33. **The headline fills its room and breaks on meaning** ("Your front desk, / on autopilot."). Sizes are not fixed: long copy runs smaller, short copy bigger, always filling the room (113–120 px is what a two-line Post headline landed on, a reference, not a rule). *Learned: Feature Grid; Juan: "si hay mucha información, reducimos el tamaño de letra y, proporcionalmente, el interlineado".*
34. **Sublines run bigger, with air above.** About a third to two fifths of the headline (40–47 under 113–120; a three- or four-word one up to about half, "In one login." at 61 under 110), a gap of about 0.3 of the headline size. In a narrow text column (half the artboard, beside a product) or under a headline that is a short punchline, the subline sits closer to half the headline (44 under 90, 52 under 119), since it carries more of the reading. *Learned: Feature Grid; Conversation (2026-11-25).*
35. **Grids of two or more columns have no rulers**; air separates the rows. Rulers stay for single-column lists. *Learned: Feature Grid, Grid.*
36. **List rulers weigh 3 px on blue and dark grounds** (2 px on light) and have about 60 px of air from the text; an icon tile is centred on its title and detail. *Learned: Feature Grid, List.*
37. **Feature chips are big and Sky-outlined**: about 42 px text for six to eight chips (bigger for fewer), padding about 0.5 × 0.9 of the text size, 3 px Sky outline on dark grounds, one solid Royal chip as the highlight. *Learned: Feature Grid, Chips.*
38. **A stat's figure is giant and tight; its fact line grows to break on meaning.** Figure at about 0.9 leading (380/340, 234/212); the fact line about a fifth to a quarter of the figure at about 1.05 (74/78 so it reads "less charting every day, / per dentist."); the source about 34 px in a light tint. *Learned: Stat Hero, Big Number and Stat Product.*
39. **A product beside a stat keeps its distance.** It sits lower and smaller in its corner (top about 720 on a 1350 Post), leaving clear air under the copy; the copy column can run wider than half. *Learned: Stat Hero, Stat Product.*
40. **A product screen never shows a square corner.** The corner that shows inside the artboard gets a small radius (about 14 px on a 1080 piece), never a big rounded card; edges that bleed off stay as they are. No border. *Learned: Stat Hero, Stat Product.*
41. **List items breathe.** In a list of short items the gap between them is about 0.9–1.4 of their type size (36 px items 32 apart, 34 px items 46 apart), never 16–22; the line that reads with a price or figure sits about 28 px from it. Proportions, not fixed px: bigger items, bigger gaps. *Learned: Pricing, Plan Card and All In (2026-11-24).*
42. **An eyebrow keeps its distance from the headline.** About 0.2–0.35 of the headline size (28 px over a 124–148 px headline; 48 over a 136 px quote), not 12: the bigger and more voice-like the headline, the more air. *Learned: Event Thanks, Numbers; Social Quote Plain (2026-11-25).*
43. **Type size is always dynamic.** Every size in these rules follows the room: short copy grows to fill it, long copy shrinks, and the leading moves with the size. The engine grows the lead and the subline (leading kept near 1.06) and shrinks long copy in proportion. *Juan, 2026-11-24: "eso sí o sí tiene que ser dinámico".*
44. **Product first, then the ground.** Look at the element before choosing the ground: loose grey text on transparency (message times, dividers) needs white or Ice; on blue, use an element with its own solid card (clinical note, popover). The messages are marked `tone: text` in product.json so the check flags them on dark grounds. *Learned: Tip Shown (2026-11-24).*
45. **Product extractions are polished to the pixel.** A piece cut from the product (a card, a popover, a note) has its container padding just right and equal on all four sides (about 16 px at product scale for cards, proportionally less for chips and bubbles), no phantom space from a title box taller than its text, no wide gap on the right from a fixed width, and no transparent margin around it: the export hugs the element. Checked at 2x before export, in Master - Product › Studio Assets. *Learned: Tip Shown, clinical note (2026-11-24).*
46. **The 2D mascot follows the mascot rules through its render.** Use the render made for the ground: `navy` (light antenna, like the ears) on dark grounds, `royal` (light antenna and the body's edge) on Royal Blue, `shell` on pale tints, `plain` on white. He stands whole inside the margins, never cut or stuck to the bleed, and as big as the free room allows (about 620 px wide in Hiring). *Learned: Hiring One Role (2026-11-24).*
47. **A QR's call to action is a second headline, and the QR grows with it.** "Scan to answer" at about half the headline size, broken on meaning; the QR about 300–340 px on its own, about 230 px inside a card, never under about 200 px. *Learned: Patient Survey (2026-11-24).*
48. **Only the head bleeds.** The mascot is cut by the trim only as a head (no body). With his body, vector or 2D, he stands whole inside the margins, base on the footer line. *Learned: Milestone (2026-11-24).*
49. **Product grows into its room, and may sit behind the mascot.** A window or table fills the free room (about 820 px wide on a 1080 piece, at least ×1.3 its product size), its visible corners rounded per 40. The mascot may stand in front of it and cover an edge or a few rows, never the part the piece is about. *Learned: Feature Launch, Agent Product (2026-11-25).*
50. **Chats are drawn as layers, not pasted as images.** A text thread uses the product's own bubbles rebuilt as layers (Master - Product › Studio Assets › Messages): it fills the width it is given, keeps the product's type, colours and chips, and its day and times are semibold, light blue on dark grounds and the product's grey on light ones, never the product's 80% grey on blue. A short reply ("Y") hugs its text instead of a wide empty bubble. In Studio, `data-piece="chat"`. *Learned: Conversation Thread, Tip Shown (2026-11-25).*
51. **A social post's setup line is big.** In a meme-style piece the lead-in ("Dentists be like:") is a line of its own in headline type, about 0.5–1.1 of the quote's size, in a light tint of the ground, never a small eyebrow. *Learned: Social Quote Post Card (2026-11-25).*
52. **A post card is an object.** The imitated post sits on a white card with a big radius (about 24) and generous padding (about 56), tilted about 2–3°; the post's text inside is Inter Medium with leading near 1.2 (it is post text, not a headline), with the author (name bold, handle grey) above it. *Learned: Social Quote Post Card (2026-11-25).*
53. **Framed photos: small radius, light-blue edge.** About 10 px radius on a 1080 piece and a barely-there edge, 2 px of Blue Tint 300 at about 40% on any ground (a circle portrait is the exception: a visible 6 px solid Blue Tint 300 edge, the face centred in it); edges that bleed stay square. *Learned: Team & Events Recap Grid (2026-11-25).*
54. **A photo meets a solid block through pixels.** Where a photo and a solid colour block meet, the seam dissolves in ~24 px cells of the block's own blue with subtle tone variations (no other colours), sparse over the photo, closing into a full row at the block; the block is solid, not textured; cells overlap slightly so no hairlines show. *Learned: Team & Events Team Photo (2026-11-25).*
55. **Stories centre a compact block.** In a 1080×1920 Story whose content does not fill the height, the content block hugs what it holds and sits centred vertically (top 50%, translate -50%), with the spare air split above and below; never spread with space-between across the whole safe area, which opens a hole in the middle. Only pieces that truly fill the height (a full photo, a big product) run edge to edge. The block's height comes from its content (compact when there is little, taller when there is more: about 1060 for one big figure, 1390 for three stat rows), never one fixed height for every piece. A product that bleeds in a Story grows to about 1.4× its Post size, filling the lower half and clear of the CTA and logo column. *Learned: Feature Grid, Stat Hero Stories (2026-11-25).*

### Themes

- **Sky:** text, icons, labels, lines and buttons in white or an extremely light blue. No dark colors.
- **Dark and Blue:** pills, badges and containers in a lighter or brighter blue than the ground (never the same); the mascot's antenna light blue.
- **Ice and Light:** rulers and dividers in a subtle blue, never grey. On Light, labels and icons in Sky blue, lines a lighter blue (Round 2).
- **Labels on Sky:** very light blue, almost white (Round 2).
- **Mascot on light or sky grounds:** it gets the outline defined in the Archy brand guidelines in Paper, so its ears and head do not melt into the ground.
- **Themes are a convenience.** For important pieces the designer makes each theme in Paper; the engine's themes must still never break the hard rules.

## Content (for examples, tests and Claude)

- **Example and test copy is realistic.**
  - Real event names, cities, venues and dates, with the event's own partner logo and city photo.
  - Never the template's own sample: a template always looks right with the copy it was designed with.
  - Short copy is written as marketing would, never a cut sentence. *`scripts/review-cases.ts`.*
- **Copy that does not fit is written shorter with the same facts**, as Claude does: "November" → "Nov", "Find Archy at the" → "Meet Archy at", the year dropped from a kicker. *`shorter()` in `scripts/review-cases.ts`, mirroring the MCP's refusal.*

## For the designer in Paper

- **Optional details need a layout without them.** If a logo overlaps a pill, make a variant for when it is left out: the engine cannot know where the pill should start. Resolved for the offer strip: it was removed (see below).
- **A column that spreads its content (space-between) leaves a gap when details are missing.** Consider a compact variant. *Open: Night Out.*
- **Covers bake a blue tint into their city photo.** Resolved: covers apply Pixel Tone to any photo (guide 12).
- **Offer labels go.** Resolved: `optional-offer` was removed in Paper. Booth Invite Offer became the Royal Blue theme of `booth-invite-photo` (its photo band took the room), Countdown Offer the Royal Blue theme of `countdown-mascot`, and the Booth Offer cover the Royal Blue theme of its cover. Covers are now the `cover` format of their event template, not templates of their own.
