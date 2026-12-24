### Illustrations

Archy's illustration library: hand-drawn black ink over white paper, one Royal accent, dot shading, on a transparent ground. Find them with `find_illustrations` (by the message of the piece) and place one by its id; Studio draws the file made for the ground behind it (on Navy and Primary the people's hair is white, so it never sinks into the ground).

```html
<div data-piece="illustration" data-id="team-table" data-ground="white" style="position: absolute; left: 140px; top: 620px; width: 800px"></div>
<div data-piece="illustration" data-id="calendar-check" data-ground="navy" style="position: absolute; left: 640px; top: 160px; width: 300px"></div>
```

- **Three registers, one family.** `ink`: people and scenes at the practice, events and the team; the main picture of a piece. `sticker`: one object, chunky, with a block shadow; an accent, a corner, an item in a list. `fine`: wide, calm scenes with lots of air; a band across the piece or a header. Use one register per piece (a sticker may accompany an ink scene as a small accent).
- `data-ground` (required): the ground right behind it. `white`, `ice`, `mist`, `tint-50/100/200` take the drawing as it is; `navy`, `dark`, `primary`, `deep-blue` take the white-hair file. **Never straight on Royal** (its own Royal accent disappears): use another ground, or put it on a white card.
- Give the width in px; the height follows the drawing.
- **Whole, inside the margins.** Never cut by the trim; 40 px clear of copy and half the logo's height clear of the logo. It sits on the footer line or a clear area, like a figure standing on the piece.
- **Big enough to read.** An ink scene as the picture of a Post takes about 700–900 px of width; a fine band the width between the margins; a sticker 240–360 px. Stories about 1.3× the Post.
- **An illustration or the mascot as the picture, not both** competing for the eye. Archy can appear inside an illustration (some show him); the 2D mascot never stands next to one.
- **Nothing fits?** `make_illustration` draws a new one in the same style (about a minute; it spends the daily image limit, so search first). It comes back as `asset:<id>` and goes in `data-id` like a library id, its dark-ground file included. Look at it before using it.
- Illustrations show situations, never a specific real person: an AE, a speaker or a customer is always their real photo.
