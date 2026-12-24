# Changelog

## archy-studio 2.0.1 (2026-12-24)

Plugin
- The studio skill's description now covers all of 2.0 (Google Docs, Google Slides and PDF documents, illustrations, Archy Style photos, Archy in a photo, photo edits, brand files, finding, saving and sharing designs), so Claude loads it for those asks too; its one-call tool list names all 33 tools. Plugin and marketplace descriptions and keywords to match.

## archy-studio 2.0.0 (2026-12-24)

Launch video (2.0)
- The Studio 2.0 launch video (`public/launch/studio-2.mp4`, a 1080p web encode of the 62 s v3) opens once, over any page, on a person's first visit with 2.0; closing it saves `profiles.onboarding.video_at` and it does not open again. It stays at the top of What's new. `?preview=video` opens it without saving.

Brand files (everyone)
- Library › Brand: the logo (Archy's wordmark and symbol in Royal Blue and white; DOC's lockup and symbol in its allowed colourways, for people with DOC), the palette, the type, the flat and 2D mascot, the illustrations, product pieces and screens, and the pixel gradients, to download as SVG, PNG, JPG or WebP at several sizes, with a ZIP of all logos. Files are drawn or converted from the brand's masters when asked (`lib/brand-files.ts`, `/api/brand/*`; DOC's lockup master in `brand-kit/doc/lockup.svg`). Docs › Brand files.

28 new templates (everyone)
- 28 template families from Master - Ads (75 designs, 219 design-theme combinations): feature launches, stats, comparisons, pricing, testimonials, case studies, tips, checklists, hiring, milestones, holidays, referrals and more. Icon slots (`slot-icon-<n>`, a Hugeicons name per item); Claude picks the design and theme by the content. Out of preview: listed for everyone.

Graphics chosen per piece (everyone)
- Art slots (`slot-art-<role>`, rules in `rules.json` › `art`): a template's graphic is picked for each piece (flat mascot, 2D mascot, illustration or image) and drawn for its ground and format. Booth Icon List, Booth Photo Band and Speaker Invite's mascot heads, and Night Out Illustration's drawing, are art slots.
- Night Out Scene replaces Night Out Scorecard (archived in `archive/templates`): an ink scene of the evening's activity, in its wide version on Square and its tall version on OG. Night Out Illustration takes a sticker per activity. Both use the illustration library by default.
- Canvas: the graphic is listed under Images; **Change** offers only what the slot takes, on its ground (Illustrations with search and style filter, 2D mascot, Mascot, Images; made illustrations first; Royal refuses illustrations; a scene without the box's shape is marked). **Back to the design's own** clears it (`lib/art-options.ts`, `/api/canvas/art`).
- Canvas on explorations: each mascot or illustration Claude placed is an art slot (`art-<n>`, `lib/exploration-art.ts`); a pick fits the box of what it replaces and keeps its layer. The HTML Claude wrote is kept; picks are drawn over it.
- Scene shapes on demand: **Make a wide / tall version** in the picker (a free first step shows the AI images it takes), with the script's refusals (stickers, narrow scenes for wide, single figures for tall), a lock so each shape is paid once, kept for everyone (`lib/make-shape.ts`; library shapes in the bucket's `shapes/` folder, made illustrations' as child assets).
- Fixed: Canvas no longer crashes while the page reloads after an exploration's graphic changes.

Illustration library (everyone in Canvas; Claude's tools with Studio 2.0)
- 151 pieces (150 offered) in three registers (ink scenes, stickers, fine wide scenes), each with a white-hair file for dark grounds; wide and tall versions for most ink scenes (`brand-kit/archy/illustrations.json`, `scripts/illustration-shapes.ts`, `--dry` spends nothing).
- Never straight on Royal. dentist-dictates is retired (its Archy's body is deformed): no longer offered, pieces using it still draw.
- The drawing check describes Archy's body (a horizontal pill, separate from the head), recognises him as "the mascot" or "robot" too, and also checks the white-hair redraw when he is in it.

Photos and renders (everyone)
- Every format crops on the photo's subject (a vision model finds people and faces once per photo); placeholders are composed for the space all formats show.
- The Archy logo over a photo takes the colour that photo needs (Royal on light, white on dark), in renders, explorations and Canvas.
- `render` past 50 s answers that it is still working and finishes on its own.

Explorations (everyone)
- The brand kit grew from Design's reviews: hierarchy first and measured, copy always capitalised, three label styles, buttons and rulers per ground, Stories spacing, product elements from the Studio Assets pages, the full-day schedule, framed photos and the pixel seam, the 2D mascot (`data-piece="mascot-2d"`).

Daily AI limits, lower (everyone)
- Per person: generated images 15 (was 30), background removal 30 (60), photo extension 15 (30), images for explorations and illustrations 30 (100; make_illustration and scene shapes count here), archyphoto 20 (50), Archy placements 10 (20) (`DAILY` in `lib/assets.ts`).
- Reaching one is said plainly, never as a generic error: which limit, how many a day, and when one frees up. The app shows a "Daily limit reached" notice (Assets, Canvas, the scene-shape button before anything is drawn, the photo-drop page); Claude tells the person the same through the MCP, including AI placeholders and dark-ground files skipped by the limit (`LimitReached`, `limitResponse` in `lib/assets.ts`).
- Admin › AI usage: the last 30 days of paid AI calls by person and kind, per day, with an estimated cost (`lib/ai-usage.ts`). A scene shape is said to take at most 3 images (2 tries and the white-hair version; the checks are not images).

Sign in with Google (Studio 2.0)
- Login is Google only (`/auth/google` → `/api/google/callback`, scopes `openid email profile drive.file`, `hd=archy.com`): a verified @archy.com account joins by itself (team list, Studio 2.0 on, DOC off); an existing account is found by email, so its work stays. The Drive connection comes in the same consent (asked once more when Google gives no refresh token). The session is made on the server from a one-time link (nothing is emailed) (`lib/google-signin.ts`).
- Passwords are gone from the login and Account. Admin › Team lists who joined, with Admin, DOC, 2.0, **Block** / **Unblock** (a Supabase ban: the account and its work stay) and Remove; "Add person" and password resets are gone (`lib/team.ts`).
- After the launch: `scripts/retire-passwords.ts --apply` replaces every old password with a random one, so none works through Supabase's API.

Google Docs, Slides and documents (Studio 2.0)
- `replace` rewrites a Doc or deck in place (same link and sharing); one edited by hand since Studio wrote it stops unless `overwrite_edits` (`studioWrittenAt` in Drive appProperties).
- Pictures by the guide in `get_brand_pack` (product as proof, illustration for people, real photos, Archy sparingly; `productCatalog`): Studio values in Slides and Docs (`lib/studio-image.ts`), product framed with rounded corners and a hairline, under 2000 px so Google keeps them sharp; stand-in portraits on slides; a new Doc cover, Photo Top (the Archy - Doc Master in Drive).
- Docs: the page check counts pictures and flags empty bottoms, and a balance pass resizes pictures page by page; Slides: agenda columns balanced, divider counts and dark runs checked, the footer year is the current one.
- `compose_document`: page pieces (`cover`, `page-head`, `folio` with the page number and total, `lib/document-pieces.ts`); checks for an empty page bottom, product type under 9 pt on paper and the mascot's ground; web addresses keep their case and open as links in the PDF.

Studio 2.0 (for everyone who signs in after the launch)
- The web is the library; private by default, shared on request (`share`); admins see everything.
- Edit any design from chat; photo tools (`edit_photo`); the requester's copy is never rewritten.
- Brand for any format: `get_brand_pack`, `compose_document` (multi-page PDF), `make_google_doc` and `make_google_slides` from the Doc and Deck masters, `save_to_library`.
- `archyphoto` and Archybot in the MCP.
- `find_illustrations` and `make_illustration` (new drawings in the library's style, checked before they are kept; `from` + `shape` makes a scene's wide or tall version).

## archy-studio 1.22.1 (2026-11-03)

Connecting
- Docs → Connect Claude: install from a started Local session in the Code tab; new section "If Connect is greyed out" (an organization owner is needed for Cowork and Connectors; the Code session has not started or runs in the cloud; `/mcp` opens Settings → Connectors). The note that said it could be added from Connectors now says a team account needs an owner for that.
- Skill: the same cases in "When something fails", so Claude gives the steps when it cannot connect.
- README: install steps updated.

## archy-studio 1.22.0 (2026-10-28)

Nothing holds a design back
- Explorations: every format is saved; what the check finds comes back as "what a designer would still look at", strongest first. The kit's hard rules are strong guides, a small headline is a note (a paragraph can be the hero), and copy-led pieces are a kind of piece of their own.
- Templates: copy that does not fit at the normal size is set smaller (down to 70%) and delivered, with a shorter version offered; an essential detail nobody gave prints as a visible `[placeholder]` ("[Date]").

Explorations that learn
- Lessons from review (migration `20261029000000_explore_lessons`, Admin › Lessons): Claude proposes principles from Design's Canvas corrections and review comments (`scripts/explore-feedback.ts`); approved ones close `get_brand_kit` at once, no deploy.
- `compose` takes the brief's `reference` (a mock-up from ChatGPT or another tool) and keeps it with the design; the kit and skill say how to rebuild one in the brand.
- `compose` says when a figure differs between formats of a set ($899 in one, $999 in another); a format that writes it shorter or leaves it out is fine.

Signing in
- Missing Studio tools lead straight to the `/mcp` sign-in steps (the plugin is installed if the skill loaded); a `/mcp` without archy-studio means the plugin is off.

Brand access
- Per-person brand access in Admin › Team (migration `20261030000000_doc_access`). Without it, Studio, the Docs and the MCP show Archy alone; the shared skill and brand kit name no other brand.

## archy-studio 1.21.1 (2026-10-20)

- Night Out Scorecard, Stories: synced from Paper (Content at 432 px with an 84 px gap; smaller bowling pins, set higher). The headline now takes up to 3 lines (16 characters per line); the content closes up and the button stays 367 px from the bottom.

## archy-studio 1.21.0 (2026-10-15)

Security
- Profiles are written only by the server: nobody can make themselves admin from the browser (migration `20261026000000_profiles_server_writes_only`).
- Explorations: handlers and `javascript:` links are stripped however they are written, and the Canvas iframe runs only Canvas's own scripts (CSP nonce).
- MCP sign-in: the consent page shows the account and where access goes, and refuses redirects that are not Claude (`lib/oauth-clients.ts`, `OAUTH_ALLOWED_HOSTS` for more). Sign-in pages cannot be framed.
- Sign-in and brand-switch redirects stay in Studio (`lib/safe-next.ts`).
- Image links (kept links, partner logos, compose, outpaint) are fetched from public addresses only, every redirect checked (`lib/public-fetch.ts`); outpaint reads only template, library and brand files.
- An archived design's file opens only for a signed-in session; legacy-signed direct links end on 2026-10-23.

Gallery and team
- Sets in a personal project (Only me) show to no one else, in any list.
- Removing a member passes their designs, projects, images, folders, drafts, proposals and review comments to the admin who removes them; nothing is removed if a step fails.
- A set link opens that set even when it is older than the first page; archived ones open in Archive. The gallery's next page is asked for again after a failure. Switching brand clears the other brand's local images and folders.

Canvas
- Edits land on the artboard they started on (typing, panel fields, outpaint, uploads); the panel's copy field keeps what was typed when another layer is picked.
- Drafts: one per format on its way at a time, the rest sent when leaving the page; a save waits for drafts in flight. Another tab's draft is merged, Claude's "looking" updates change nothing, and Canvas catches up after a reconnect or a hidden tab. Typing in place survives an edit arriving mid-sentence.
- Tablets: properties in a bottom sheet, one-finger pan on the empty canvas, two-finger pan and pinch. Pan and zoom no longer re-render the editor.
- Keys work after a panel button; a cancelled drag ends where it was; Space never sticks; holding an arrow is one history step. A failed page script or fill request is tried again.
- Faster images (parallel draws, decode cache, WebP template images, stable upload addresses), editable explorations, instant typed copy (health pass).

MCP
- `render` checks every format's essential content before drawing anything (no format saved behind an error); an unknown template, format, slot, design or theme is said as such.
- Canvas tells Studio which design is open; `get_canvas` / `edit_canvas` / `save_canvas` without a piece use it (seen within 3 minutes) or ask for the link (migration `20261027000000_canvas_open`).
- Previews as JPEG (about 5–8× lighter); compact JSON; links explained once per answer.
- AI images time out (90 s; placeholders 45 s); identical `fill_around` extensions are made once; Pixel Tone capped at about 8 MP; `list_assets` searches the whole library.
- Linked images are told apart by their meaningful query (Drive files no longer share one); the renderer spares a busy browser and relaunches once.
- `match_templates` takes the formats to render and asks for every photo they draw (a cover's own photos only with the cover).
- Guidance: a self-contained summary within the first 2048 characters Claude Code shows, each rule once; exploration design rules live in the brand kit; render notes ignored framing; the placeholder note mentions `request_photos`.

## archy-studio 1.20.6 (2026-10-10)

- Docs, Connect Claude: **Update the plugin** (Claude app: Customize → Plugins → Check for updates, or Sync automatically; terminal: `claude plugin marketplace update archy-studio` then `claude plugin update archy-studio@archy-studio`, or auto-update from `/plugin`) and **If the plugin is not enabled** (remove it and its marketplace, install fresh and sign in again with `/mcp`). Rules' troubleshooting links to it.

## archy-studio 1.20.5 (2026-10-10)

- Explorations: everything the brief asks for (a feature strip, a tagline, a CTA, a URL) goes in every format; when a change would read better, Claude proposes it next to the full version instead of dropping an element.
- Explorations: a calm part of the image is read under each line's letters and must be calm almost everywhere, so copy that touches the teeth, an edge or a detail needs a scrim even when that detail is small; a soft gradient still counts as calm.
- Explorations: no "headline has room to grow" for a headline set in a calm area of the photo (the area bounds it, not its column).

## archy-studio 1.20.4 (2026-10-10)

- Downloads are named by project, design, format and size: `<project>-<design>-<format>-<width>x<height>.png`, and the ZIP `<project>-<design>.zip` (`lib/file-names.ts`). The design's name is the one the gallery shows (the ZIP used the template's), and a single PNG no longer saves under its storage id.

## archy-studio 1.20.3 (2026-10-10)

- Sidebar and the Gallery / Templates detail panel can be made a little wider or narrower by dragging their edge (sidebar 228–320 px, kept in a cookie so the first paint has it; detail panel 280–460 px on desktop). Double-click resets. The line shows in a soft blue grey. The Canvas panels share the same handle (`components/resizable.tsx`).

## archy-studio 1.20.2 (2026-10-10)

- Explorations: a calm, even part of the image counts as the copy's scrim at the contrast the text's size needs (3:1 for large text, 4.5:1 for small), so large copy on a plain colour floor needs no scrim.
- Canvas: an exploration's texts and photo are editable. A line break no longer becomes a layer (a broken headline read as an empty frame), the exploration's image is a photo (replace and scale), and Content lists its texts and photo.
- Gallery and Templates: on short screens (phones), the preview keeps the piece's shape, with no placeholder showing at its sides.

## archy-studio 1.20.1 (2026-10-10)

- Explorations, `generate_image`: when the object is the idea (a giant prop, a product), a studio still life on a seamless colour backdrop stays as described, with no people or room added ("studio still life, no people" in the prompt).
- Explorations: copy on a calm, even part of the image that already reads (the inside of an open mouth, a clear dark sky) needs no scrim; copy that touches anything else still does.
- `compose` and `render`: a set id from an answer whose formats were all refused is kept on the next try, so the gallery stacks the retry with the brief.

## archy-studio 1.20.0 (2026-10-10)

- Studio's version is in the account menu and opens **What's new**, a Docs page with each version's news in plain words (`lib/whats-new.ts`, added with each release).
- **Update** in the sidebar: when a newer deploy is out while Studio is open, a button above the sidebar's foot reloads into it (`/api/version`, checked on returning to the tab and every 10 minutes).
- Brand kit: the product card example uses a crop that exists (`appointment-details`).

## archy-studio 1.19.0 (2026-10-09)

- **Explorations**: when no template fits (or someone asks to explore), Claude designs a new Archy piece in the brand kit with `get_brand_kit` and `compose`. It uses the real logo, Onest and Inter, the brand colours, pixel gradients, Archy's product screens and the mascot, and Studio checks it against the brand before saving. Explorations are labelled Exploration in the gallery and open in Canvas like any design.
- Brand checks for explorations:
  - **Refused:** the logo (missing, small or without its air), fonts, a small headline, text that is cut off, overlapping or touching between lines, contrast (measured on the pixels behind), text on a photo without a scrim, a generated image that does not fill the piece, a photo cut across the piece, a hole in a typographic piece, copy on a person, the product or the mascot, and Sky as a ground.
  - **Flagged:** the safe area, off-brand colours and effects, room to grow, a small person or product.
- Images for explorations: `generate_image` makes editorial, magazine-quality photos at the frame's exact size with room for the copy; generic people are welcome, never a specific real person, a real venue or a logo. Each person can make 100 a day, apart from Assets. `pixel_tone` applies Archy's Pixel Tone to place photos.
- Brand pieces for explorations:
  - Pixel Dissolve and Pixels Behind for people.
  - Product screens from Paper's Master - Product, as a bleeding window or a cropped card.
  - Archy the mascot: four expressions, placed off an edge by the brand's rules, full body with six poses, and the five agents.
- Briefs: a reference image or a Notion brief is the idea, rebuilt in the brand, never copied.
- **Missing templates** (admins): the briefs no template covered, most asked for first.
- **Template proposals** (admins): anyone can propose an exploration as a template from its menu (*Propose as template…*); admins move each one through Making it, Done or Dismiss.
- Gallery: a Templates / Explorations filter. Templates: "Not in the catalog?" with a brief to copy. Docs: a new Explorations page, and the other pages updated.
- Sky is no longer offered as a pixel background in Assets.

## archy-studio 1.18.0 (2026-10-09)

- MCP `render`: `framing` per image slot. `focus_x` / `focus_y` keep the subject at the frame's centre, `zoom` comes closer or makes the photo smaller than its frame, and `fill_around: true` paints the rest of the scene with AI (as Canvas's Generate content around; counted in its daily limit). The framing is saved as crop edits, so Canvas opens the design as rendered. The MCP route may run up to 300 s (an extended photo takes up to a minute).
- Photos and logos given as https links (in `render` and `edit_canvas`) are kept in Assets the first time they are used, so designs keep working when a signed link (Notion, Drive, S3) expires; the same file is reused, and Studio's own signed links go back to the upload they point to.
- Downloads for Claude: each format also gives a **File** link that works without signing in for 7 days (signed with the server's secret; `FILE_LINK_SECRET` if set), so Claude can save the PNGs; the lasting Download link (signed in) stays the one to share.
- Plugin and marketplace versions follow the changelog again (were 1.15.0).

## archy-studio 1.17.1 (2026-10-09)

- Uploads: a photo larger than 4 MB (straight from a phone or a camera) is no longer refused in Assets or Canvas; it is made smaller in the browser as it uploads (upright, up to 2800 px on its long side; a JPG, or a PNG/WebP when it has transparency, so cutouts and logos keep it), as photo links already did (they now share the same code and also take big PNG exports). SVGs still go as they are, under 4 MB.

## archy-studio 1.17.0 (2026-10-09)

- Canvas: pulling a photo's handle scales the photo inside its frame, from the frame's centre; the frame stays as the template has it. Hold ⌥ to resize the frame instead (as before). The Photo panel’s Scale (was Zoom) does the same, from 20% to 400%, instead of shrinking the whole layer; the photo can be smaller than its frame.
- Canvas: **Generate content around** (Photo panel, when the photo is smaller than its frame): AI paints the rest of the scene so the photo fills its frame again, with the photo where it was. FLUX.2 [pro] Outpaint on fal.ai (`FAL_KEY`), 30 a day per person; the result is also saved in Assets ("generated"). Undo brings the original photo back.

## archy-studio 1.16.0 (2026-10-09)

- Headlines as big as their room allows: a headline is no longer held to its sample's line count (three big lines rather than two small ones), takes extra lines only while the column still fits its room, and wrapping short of an illustration does not add lines when a little less size keeps them. The Inspector no longer flags a headline's line count. Sparkles never push copy (a date "colliding with a star" was refused).
- Missing photos never stop a design: Studio fills them with placeholders close to the brief (Unsplash with `UNSPLASH_ACCESS_KEY`, else one made with AI, else a neutral image; a person's photo is a neutral silhouette, never someone else). Templates with photos are eligible without them; the answer lists the placeholders and Claude asks for the real ones; the Inspector flags them in Canvas. The event page cover is always made; its subhead comes from the brief.
- Canvas: a format added to a set never takes the template's sample photos or lines (another event's venue and golf): it takes what the set holds, else placeholders.
- Download links from Claude last until the design is archived or deleted (`/api/file/<id>`; signed out, it goes through the login first).
- Assets: Copy ID on each image; Claude uses it as `asset:<id>`. Dates show in each person's own time zone.
- MCP: options are different templates, not copy swaps; in Canvas Claude asks where when a change could go in several places, changes only what is asked, and says when synced formats follow a change. The Studio skill loads every tool at once.
## archy-studio 1.15.0 (2026-10-08)

- Two new hosted-evening templates from `Master - Events`, each in Post, Square, Stories, OG and Cover: `night-out-photo-fade` (a venue photo dissolving into the navy ground; needs the venue photo, whose cover reuses it) and `night-out-scorecard` (an activity illustration, bowling by default, as `image-illustration`, and an optional scorecard with `card-player` / `card-total`; its cover asks for a venue photo). Details columns and the card's cells carry their own limits.

## archy-studio 1.14.0 (2026-10-08)

- New template `photo-headline` (Ads, purpose `photo-claim`, "Photo ads"): one product claim told by a photo. Three designs (`full-photo` default, `photo-bottom`, `split`), two themes (`royal` default, `navy`), formats Square 1080×1080, Post 1080×1350 and Stories 1080×1920 (18 artboards in `Master - Ads`, page `Photo Headline`). Slots: `headline` (two lines, grows when the copy is short), `subline` (optional), `cta`, `image-photo`; in Split `image-left`, `image-right` and the optional `label-left` / `label-right`.
- New brief fact `ad-photo` (a scene photo that shows a product claim) for `match_templates`.
- rules.json: a design can now override `fill` (`designs.<design>.fill`), as it already did slots and containers. Photo Bottom uses it so its 115px sample headline does not grow further.

## archy-studio 1.13.0 (2026-10-08)

- Canvas: a photo moves and resizes with its frame (what shows it: its clipping frame, or the frame it fills alone), and its selection shows that frame. Pulling an edge resizes the frame, the photo keeps covering it (framed as it was, then free to reframe), and on a frame placed on the artboard what sits against that edge moves with it (a photo band pushes the photo bar and the content under it). The frame grows only as far as what it pushes can go without leaving the artboard; a frame in a column already moves its neighbours.

## archy-studio 1.12.0 (2026-10-08)

- Canvas: reframe a photo inside its frame. Double-click the photo (or Reframe in the Photo panel), drag to move it, scroll or use the Zoom slider to zoom, arrows to nudge, Enter or Escape when done; the rest of the photo shows faint outside the frame. Reset framing goes back to the automatic framing. Each format keeps its own framing, it is one undo step, it is saved and exported as seen, and a new photo starts from the automatic framing. The old Zoom (scaling frame and photo together) is now Scale, in Advanced. Not on the event page cover's ground, which is already a Pixel Tone of its window.

## archy-studio 1.11.3 (2026-10-08)

- Canvas: a format never empties another format's own content. Editing the Post no longer clears the cover's photos and subhead ("This design cannot go without image-photo, cover-subhead"): a slot is carried only from a format that draws it, and the headline goes from the Post's one line to the cover's two (and back) as it is edited.

## archy-studio 1.11.2 (2026-10-08)

- Canvas opens again in production: its pages now carry the asset library list and the template files ("ENOENT … library/library.json").

## archy-studio 1.11.1 (2026-10-08)

- Event page covers take the Pixel Tone of their template's ground, as in Paper: navy on Booth Invite Photo (Navy), Night Out Illustration and Night Out Venue, royal blue on Booth Icon List, Speaker Invite and Booth Invite Photo (Royal Blue), ice on Booth Light Rulers and Booth Photo Band (`coverTone` / `coverTones` per theme in rules.json). Before, every cover came out royal blue.

## archy-studio 1.11.0 (2026-10-08)

- Event page covers are a format of their event template, as in Paper: `booth-icon-list`, `booth-invite-photo` (Navy and Royal Blue), `booth-light-rulers`, `booth-photo-band`, `night-out-illustration`, `night-out-venue` and `speaker-invite` gain a `cover` format (1200×900). The seven `event-cover-*` templates are gone; old `?t=event-cover-*` links open their template with the cover in front.
- The cover fills itself from the event's facts: the headline splits in two (`derive` with `line`), the booth prints "Booth #412" where the format's own sample does (per-format `sample` in the manifest), and the city photo of the photo templates becomes its ground. What only the cover needs (its ground photo, a guest photo, `cover-subhead` on the Night Out covers) is asked for only when the cover is made: `get_template` shows it as `only_in_formats`, and `coverEssential` in the config feeds `match_templates` with purpose `event-cover`.
- `render` with no formats makes the social ones; the cover is made with `formats: ["cover"]`. Asked together and missing its photo, the cover is skipped with what it needs instead of failing the whole call.

## archy-studio 1.10.1 (2026-10-08)

- Template guidance no longer mentions offer logos, and the brief facts drop `offer` and `offer-logo` (no template uses them since 1.10.0).

## archy-studio 1.10.0 (2026-10-08)

- Event templates synced from Paper: every ground is now a Pixel Gradient, Rulers are 3px on it and photo bands end in a photo bar; Night Out Illustration has loose `Star` layers, Night Out Venue no drinks pattern.
- Templates merged into themes (Navy, Royal Blue): `booth-invite-offer` is now the Royal Blue theme of `booth-invite-photo`, `countdown-offer` of `countdown-mascot`, `event-cover-booth-offer` of `event-cover-booth-photo`. The three old ids are gone (no offer slot any more); designs made with them no longer open.
- Fit engine: loose `Star` layers are treated as sparkles (hidden when they touch a text), not as an obstacle the copy has to wrap around.

## archy-studio 1.9.0 (2026-10-08)

- Copy that does not fit gets options instead of a plain refusal: **shorter copy** (with the exact maximum) or **smaller text**, a preview of the same copy with the type reduced to fit (down to 70%, never under 14px). The requester chooses; `render` takes `smaller_text: true` for the second, and the design remembers it (Canvas and later renders keep the smaller text).
- Template QA and review rounds go through every design and theme of templates that offer several; Template review names them ("Post · The Arch, Navy").

## archy-studio 1.8.0 (2026-10-08)

- Designs and themes: the AE Spotlight comes in five designs (Meet Name, The Arch, Grid Card, Mosaic, Forum) and three themes (White, Royal Blue, Navy), 30 artboards from the `Master - Ads` file. `render`, `get_template` and the render API take an optional `design` and `theme`; the default is Meet Name in White, so nothing changes for designs made before.
- `list_templates` lists each template's designs and themes; `get_template` gives the limits of the design and theme asked for and marks slots that only some designs have (`only_in_designs`).
- Designs remember their design and theme: Canvas, sets, the gallery stack and set downloads keep options in other designs apart.
- Studio app: design and theme pickers in the template inspector (preview, copied prompt and Start in Canvas follow them), a design × theme grid on the template page, and pickers in Canvas's Library.
- Canvas: the whole-design recolour is now `recolor` in `edit_canvas` (it was `theme`), so it is not confused with a template's themes.
- AE Spotlight: the location pill's length limit is its real room (about 20 characters in Post, 29 in Stories).

## archy-studio 1.7.0 (2026-10-08)

- Canvas tools: `get_canvas`, `edit_canvas` and `save_canvas` let Claude edit, live, the design open in Studio's Canvas (copy, colours, theme, icons, images, sizes, layout, `fix: "all"` for the Inspector's fixes), as the designer: it fixes what its change causes instead of asking the person to do it by hand.
- Every render answer gives an **Edit in Canvas** link for each format.
- `get_canvas` lists the other formats of the design; in Canvas they stay in sync (copy, images, theme and styles).
- Short copy needs no padding: designs fill their room by themselves. Copy that does not fit is rewritten shorter with the same facts, never cut; dates in house style (`Jan 28 – 30, 2027`).
- "Design" instead of "piece" wherever people read it.

## archy-studio 1.6.0 (2026-10-06)

- Event page covers belong to their style: `list_templates` shows `cover` (and `cover_of` on covers). After a style with a cover, Claude offers the matching cover and renders it in the same set.
- Template IDs: a template ID or a Studio template link goes straight to that template (no matching). Prompts copied from the Studio gallery keep the new version in the same set.
- Sets: everything made from one brief (its formats, retries and options) is one stacked card in the gallery. `render` answers with `Set: <id>` and takes an optional `set`; without it, a retry of the same template and headline within 30 minutes joins the same set. New pieces of a set already in a project join that project.

## archy-studio 1.5.1 (2026-10-05)

- When Archy Studio is not signed in, Claude gives the same five steps to connect it (`/mcp`, archy-studio, Sign in, Allow in the browser, come back), in Claude Code, the desktop app and Cowork.

## archy-studio 1.5.0 (2026-10-05)

- Projects: pieces can be filed into project folders in the Studio gallery, shared with the team or personal. New tools `list_projects` and `create_project`; `render` takes an optional `project`. Claude only files pieces when the requester names a project.

## archy-studio 1.4.0 (2026-10-05)

- Brief first: Claude reads the whole brief, lists its facts and calls the new `match_templates` tool, which returns the templates that can be made with them (best first) and what the others are missing. It asks once for what would unlock a better template, then chooses.
- Every template has essential content and minor optional details: a template never goes out half empty. Without its essentials the render is refused with alternatives of the same purpose; an optional detail is left out with its label (no time: the date stays alone).
- Partner and offer logos are sized optically: same visible ink as the Archy wordmark, measured without the file's transparent margins, within the room the design gives them, centred and in one colour.

## archy-studio 1.3.0 (2026-10-05)

- 19 new templates from `Master - Events` (52 formats): booth invites (Icon List, Invite Photo, Invite Offer, Light Rulers, Photo Band), day-before reminders (Countdown Mascot, Masthead, Offer), Speaker Invite, Night Out (Illustration, Venue) and the eight Event Covers. Post, Square, Stories and OG, each within 0.5% of its Paper export (one OG at 0.7%, antialiasing only).
- Missing facts adapt every template: the value goes with its label (`Booth` + `#1039`), separators left over are removed, and an image or logo without a link is left out.
- Partner and offer logos by https link, set at the design's height.
- Each copy slot reports its own exact maximum when it does not fit; one long slot no longer blocks the others.

## archy-studio 1.2.1 (2026-10-05)

- `AE Spotlight` no-photo version withdrawn (a full-width design without a photo will come later): the template needs the person's photo again. Missing title, city or name card copy still adapt the layout.

## archy-studio 1.2.0 (2026-10-05)

- Pieces adapt to the information available instead of refusing: missing copy is left out and the layout closes up, a block left empty (city pill, name plate) disappears, and a missing photo switches to the template's no-photo version.
- `AE Spotlight` gets a no-photo version (Post and Stories): the name card becomes the centre of the blue panel. The first name is derived from the full name when not given. Only the name is truly required.
- The `studio` skill asks once for missing facts, says what the piece will look like without them, then goes ahead.
- The city pill is set uppercase by the design (it was typed in capitals before).

## archy-studio 1.1.1 (2026-10-05)

- Missing facts: the service refuses a render when any copy slot is left out (it used to keep the template's sample copy); the `studio` skill asks for every missing fact in one message and removes optional blocks only when the fact does not exist.

## archy-studio 1.1.0 (2026-10-05)

- First release: ask for a piece and get the finished PNG from an approved template. Connects the Archy Studio service (`list_templates`, `get_template`, `list_assets`, `render`).
- First template: `AE Spotlight` (Post 1080×1080, Stories 1080×1920). Copy that does not fit is refused with the exact maximum, so it is shortened and rendered again, never delivered overflowing.
- `studio` skill: pick the template, ask once for missing facts, copy in US English, real photos only, save the 2x PNGs.
