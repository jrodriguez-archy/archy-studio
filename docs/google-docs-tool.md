# Google Docs from the master: a Studio tool (v2)

Status: proposal for Archy Studio v2. Nothing here is built yet.

Today a requester's Claude makes an Archy Google Doc by itself: Studio only hands over the brand pack (`get_brand_pack` with medium `google_docs`) and the id of the Doc master. This document records what that took on a real document, why it will not hold up for the team, and the tool that should replace it: Studio fills the master on the server, from structured content the Claude sends.

## 1. What happened (Senoia Dental demo recap, 2026-11-06)

The test: rebuild Jay Becker's 5-page "Senoia Dental + Archy: Demo Recap" (made in Studio as page explorations) as a Google Doc from **Archy – Doc Master** (`1Egok0MiSnvAV38PQHFuvpXexCkjDzAAhS0BvVT_HG7s`, 18 pages from Paper › Master - Docs). Result: [the doc](https://docs.google.com/document/d/1Fovbia91K2pF-X8UNfs9Fy30quHlzt4zILbz_Ue7ZGI/edit), 6 pages, cover 1 (Navy Pixel), four interior sections, the Next steps closing. It came out right, but only after:

- **About 15 Docs API calls**, five of them batches of 40 to 60 requests (up to ~40 KB of JSON each), and eight full reads of the document.
- **Reads of 50,000 to 165,000 characters** each (`documents.get`), too large for the conversation: every read had to be saved to a file and parsed with scripts.
- **Index arithmetic done by hand in scripts.** The Docs API addresses everything by UTF-16 position from the start of the body, and every insert or delete moves everything after it. Each batch had to run from the highest position to the lowest, and positions had to be recomputed after every write.
- **Four failed or wrong attempts**, each found only by reading the error or rendering the PDF (section 2).
- **Three rounds of PDF export, render and visual check** to fix pagination: a blank page after the cover, a callout split across two pages, a list item alone on a page, the closing callout on an extra page.

A requester's Claude in the team does not have the local scripts, the Google Workspace skill's helpers or the patience for three render rounds. Asked "make the recap as a Google Doc", it will most likely leave a document with tables in the wrong place, lost styles, leftover master pages or blank pages, after spending a large part of its context on JSON.

A second problem came up first: **the masters were private.** Both masters were shared only with their owner, so no one else's Claude could copy them. Both masters, the Doc master and the **Slides master** (`1pAcR_LGL-rv6F8ySXsGX92i_Rd05ZKuRhi7IrboMVIY`), are now shared with archy.com as reader (2026-11-06).

## 2. What the Docs API does that the tool must handle

Each of these cost a failed call or a visual bug in the test. The server code must handle them once, with tests.

### Removing the pages a document does not use
- The master is one body with a **section break per cover and per closing**; each section carries its own header and footer (`defaultHeaderId`, `defaultFooterId`) and margins. The interior pages share one section.
- A section break element styles the section **after** it. To remove cover N, delete from cover N's own section break to just before the next section break.
- Deleting a range that **starts on a section break** and ends just before another one was refused ("Invalid deletion range"). What worked: start one index earlier, on the empty paragraph before the break, and end one index before the next break's preceding newline: `[emptyParaBefore, lastNewlineBeforeNextBreak)`.
- Deleting the last pages: the body's final newline cannot be deleted; delete from the previous paragraph's `endIndex - 1` to the last `endIndex - 1`. What remains is the last paragraph's newline **with its old style** (in the test, a bullet of the guide page): remove its bullet and reset it to Normal.
- The **empty paragraph left before a section break keeps the style of the page it came from** (in the test, 38 pt space above from cover 8). On the cover it pushed a blank page into the document. Every leftover empty paragraph before a break must be shrunk: font size 1 pt, line spacing 100, space above and below 0.

### Text and styles
- Inserted text takes the style of the character before it. Text inserted into a paragraph left over from the master can come in white, 46 pt, or Onest. **Clear the direct text style on everything inserted** (`updateTextStyle` with an empty style and the fields `weightedFontFamily,fontSize,foregroundColor,bold,italic,underline,backgroundColor,link`), then apply named styles.
- The master's styles live in the document's **named styles** (Title Onest 46, Heading 1 Onest 22, Heading 2 Onest 15, Normal Inter 11 Navy `#00004E`). The API can apply a named style but cannot change one, so a copy of the master is the only way to have them.
- Some master pieces are **direct styles, not named ones**, and must be set explicitly: the eyebrow (Inter 500, 9 pt, Royal Blue, line spacing 104.58, 6.7 pt below), bold lead-ins in lists (Inter **weight 600**, not `bold: true`), table text, callout labels.
- `updateParagraphStyle` with `pageBreakBefore` or `keepWithNext` in its fields is **refused on any range that touches a table cell** ("Cannot update page-break-before when the range contains paragraphs in a table"). Use a separate field list for paragraphs inside tables.

### Lists
- `createParagraphBullets` makes a **new list with a default glyph colour** (Navy). The master's lists (`kix.list.2`) have Royal Blue glyphs set in the list's own properties, which the API cannot write. Colouring the paragraph's newline did not change the glyph. Two ways to keep the Royal Blue bullets: split new items out of an existing master bullet paragraph (inserting text with newlines inside a list paragraph keeps the list), or accept Navy bullets. The tool should do the first.
- The master's list indent is 13.45 pt start, 0 first line, 4.8 pt after, line spacing 122.08; presets come in at 36 / 18 and must be reset.

### Tables
- `insertTable` at index `i` (the `endIndex - 1` of the paragraph it follows) makes a table starting at `i + 1`; in an R × C table, cell (r, c)'s text goes at `i + 4 + r(2C + 1) + 2c`; the empty paragraph Google adds after the table is at `i + 3 + R(2C + 1)` and **takes the style of the paragraph it was split from** (a Heading 1 becomes an empty heading): reset it to Normal right after the insert. Fill cells from the last to the first.
- Two tables at the same place (a data table followed by a callout): insert the **second one first**, then the first at the same index.
- Cell styles to copy from the master's table (Interior "comparison" table): header row Navy fill, no borders, white Inter 500 10 pt, line spacing 110; body rows white and `#F3F9FF` alternating, 0.5 pt `#CCEAFF` bottom border, left border on the first column and right border on the last, first column Inter 500 10 pt Navy, other columns Inter 400 10 pt `#666666`, line spacing 117.92; padding 9.6 pt sides. The master uses 7.7 pt top and bottom; **5.5 pt** was needed for the test's sections to fit their pages.
- Callout: a 1 × 1 table copied from the master's "Why it matters" cell (`#E6F4FF` fill, 3.875 pt Royal Blue left border, padding 14.4 / 17.3), a label paragraph (Inter 600, 9 pt, Royal Blue, 3.85 pt after) and a body paragraph (Inter 400, 11 pt, Navy, line spacing 122.08).
- Set `pinTableHeaderRows: 1` on data tables and `preventOverflow: true` on every row (`updateTableRowStyle`), so no row or callout breaks across pages. Without it, the "Also shown" callout split in two.
- Column widths are fixed (`updateTableColumnProperties`, `FIXED_WIDTH`) and add up to 468 pt, the interior text width.
- Adding rows to a master table (the Next steps closing has 3 numbered rows; the recap needed 5): `insertTableRow` below the last row copies the cell style but not the paragraph or text style; a new row of a 2-column table is 5 indices long, and its cells' paragraphs must be styled like the master rows (number Onest 600 27 pt Royal Blue; title Onest 600 15 pt Navy, 2.9 pt after; sub Inter 400 11 pt `#666666`, line spacing 115).

### Pagination
- Each interior section starts on a new page with `pageBreakBefore` on its eyebrow. If the previous section ends with an empty paragraph that falls on a new page, that page is **blank**: the empty paragraph after the last table of a section must be shrunk like the one before a section break.
- Fitting is only known after a render. The tool must **export the PDF, count pages and check for empty pages and orphans** (a heading or a single list item alone), and adjust (padding, then space above headings) before returning.

### Process
- Every batch is atomic and must carry `writeControl.requiredRevisionId` from a fresh read; the revision changes after every write.
- `replaceAllText` is the only change that needs no positions, but it replaces every occurrence (in the test, "Jordan Ellis" was on the cover and in the closing) and the replacement takes the style of the first character it replaces.

## 3. The tool

### Contract

`make_google_doc` (Studio MCP), next to `compose_document`. The requester's Claude sends **content and structure only**: no positions, fonts or colours.

```jsonc
{
  "title": "Senoia Dental + Archy: Demo Recap",
  "cover": {
    "design": "navy-pixel",            // one of the master's 8 covers
    "kicker": "Demo recap · Senoia Dental",
    "title": ["Senoia Dental + Archy:", "Demo Recap"],  // the master's two title lines
    "subtitle": "Hi Jamie, thanks for the time on Thursday. ...",
    "meta": { "prepared_for": "Jamie, Senoia Dental", "prepared_by": "Jay Becker, Archy", "date": "November 5, 2026" }
  },
  "sections": [
    {
      "eyebrow": "01 · What we heard",   // optional; set in capitals by the tool
      "heading": "What we heard",
      "new_page": true,                   // default true for each section after the first
      "blocks": [
        { "type": "bullets", "items": [ { "lead": "The driver:", "text": "your Eaglesoft server expires in January, ..." } ] },
        { "type": "paragraph", "text": "..." },
        { "type": "subheading", "text": "Open questions I'm confirming for you" },
        { "type": "numbered", "items": [ { "lead": "Out-of-network UCR fees:", "text": "..." } ] },
        { "type": "table", "columns": ["Item", "Price", "Notes"], "rows": [["Conversion and onboarding", "$750 one-time", "75% off ..."]],
          "widths": [150, 96, 222], "accent_column": 1 },   // widths optional; accent = Royal Blue 600
        { "type": "callout", "label": "Also shown", "text": "Smart forms that ..." },
        { "type": "checklist", "items": ["..."] },
        { "type": "stats", "items": [ { "value": "4", "label": "tools the front desk switches between" } ] },
        { "type": "quote", "text": "...", "by": "Dr. Ana Ruiz · Owner, Lakeside Family Dental" }
      ]
    }
  ],
  "closing": {
    "design": "next-steps",            // or "contact" or "thank-you"
    "steps": [ { "title": "Jaylin", "text": "Send sandbox login details ..." } ],
    "after": [ { "type": "subheading", "text": "Resources" }, { "type": "bullets", "items": [ { "lead": "Demo recording", "text": " (93 minutes), linked in my email", "lead_style": "link" } ] } ],
    "callout": { "title": "Questions before Thursday?", "text": "Just reply to my email." }
  },
  "project": "optional Studio project",
  "share_with_team": false
}
```

The block types are the master's components (pages 9 to 17): only what the master already designs. A block the master does not have is refused with the list of supported blocks, so a Claude never improvises styling.

Answer: the doc's link, its page count, what was adapted (a label added to a callout, a cover title split into two lines, padding reduced to fit) and a preview image of each page.

### What the server does

1. **Copy the master** into the requester's Drive with the title (see Access, below).
2. **Read it once** and map the master by its content, not by fixed positions: find each cover's section by its kicker text, each component by its sample text or a named range (step 7). The master will change; the code must not depend on index numbers.
3. **Remove** the covers, closings and component pages not used, and the guide page, with the deletion rules of section 2. Shrink the leftover empty paragraphs.
4. **Fill the cover** (kicker, title lines, subtitle, the Prepared for / by / Date row; drop a meta cell that has no value, with its label).
5. **Build the interior** section by section from the end of the document upwards, so positions computed from the one read stay valid: text first, named styles, direct styles, lists split from the master list, then tables and callouts with the master's cell styles.
6. **Fill the closing** (rows added or removed to match the steps).
7. **Render and fit:** export the PDF, check page count, blank pages, split rows and orphans; adjust padding and spacing within set limits; render again (at most three rounds). Report what could not be fixed.
8. **Save to the library** (as `save_to_library` does today) and return.

The edits run with retries on a revision conflict (read again, rebuild the batch), and all positions are computed by code that has unit tests over a saved copy of the master's JSON.

### Access to Drive

Studio's server has no Google access today. Options:

| Option | How | For | Against |
|---|---|---|---|
| **A. The requester's Google account (recommended)** | Google OAuth in Studio with the `drive.file` scope (files the app creates or opens), requested the first time someone makes a Doc | The doc is theirs, in their Drive, from the start | One more consent screen; tokens to store per person (Supabase, encrypted) |
| B. A Studio service account | A service account copies and fills the master in a shared drive, then gives the requester edit access | No consent per person | Docs live in a Studio drive, not the requester's; needs a Workspace shared drive and admin setup |
| C. Keep it in the requester's Claude | Studio returns the full list of Docs requests; the Claude only sends them | No Google access on the server | The batches are the 40 KB ones from the test; same fragility, minus the index maths |

A is the closest to how people already work. With `drive.file` the app cannot read the rest of their Drive, which keeps the consent narrow; the master itself must be readable by the domain (done for the Doc master).

### Masters as a contract

- The Doc master gets **named ranges** on each component (`cover.navy-pixel`, `component.callout`, `component.table`, `closing.next-steps`...), so the server finds them without matching sample text. Design adds or moves a component in Paper and the master; the named ranges keep the server working.
- A check (`scripts/check-doc-master.js`) reads the master and confirms every component the tool needs is there with the expected structure; run it when the master changes.
- Both masters shared with archy.com as reader (done 2026-11-06). A new master must be shared the same way before its id goes into `MASTERS`.

### Google Slides

The Slides master has the same problem in another API (positions in EMU, layouts to duplicate and fill). The same pattern applies, as a second tool (`make_google_slides`) once the Docs one is proven.

## 4. Done when

- A requester's Claude (not the designer's) makes the Senoia recap from the content above in **one tool call**, and the doc matches the hand-made one: 6 pages, no blank or split pages, the master's styles, Royal Blue bullets.
- The same call with other content (a shorter recap with one table; a guide with stats and a quote) gives a clean document without changes to the code.
- Unit tests cover the index maths (insert, tables, row inserts, deletions of sections) against a saved master JSON.
- `get_brand_pack` (`google_docs`) points to the tool first and keeps the hand-made route only as the fallback.

## 5. Also found in the same session (separate fixes)

- The exploration **inspector reads document pages as social posts** (safe area, "scroll-stopper", figures compared across pages): false findings on every page of a `compose_document`. Pending for v2.
- The **direct PDF link** of a document (`/api/sets/<id>/pdf?exp&sig`) was blocked by the sign-in proxy; fixed in `proxy.ts` (not committed). The direct "File" link of a page PNG downloaded empty from the local server; not investigated.
- The local MCP writes to the **production** Supabase (database and storage).
