import Link from 'next/link';
import { Briefs, Callout, H2, Rows, Shot, Ui } from '../ui';

export function MascotIllustrations() {
  return (
    <>
      <p>
        Many designs carry a graphic: Archy the mascot, his 2D version, or an illustration. It is chosen for each piece, to fit its
        message, and you can always change it.
      </p>

      <H2 id="choose">The graphic of each piece</H2>
      <ul>
        <li><strong>Claude picks it</strong> for the message: a happy face for hiring or a welcome, a joyful jump for a milestone, an ink scene of people bowling for a bowling night.</li>
        <li><strong>Ask for one</strong> in your brief or afterwards: “use the 2D Archy jumping”, “use the golf scene”, “Archy with the Scribe objects”.</li>
        <li><strong>Change it in Canvas:</strong> select it under Images and choose <Ui>Change</Ui>. You see only what fits that spot, on its own background. <Link href="/docs/canvas#graphic">Canvas</Link></li>
      </ul>

      <Shot src="/docs/canvas-art-picker.webp" alt="Changing the graphic in Canvas" caption="In Canvas, Change shows only what fits that spot: here, the ink scenes for Night Out Scene, on its Navy background." />

      <H2 id="mascot">Archy, the mascot</H2>
      <Rows rows={[
        ['Faces', 'Neutral, happy, joyful, love.'],
        ['Peeking in', 'Just his head, off the top or a side. Studio turns him so the antenna points into the piece and his eyes stay whole.'],
        ['Full body', 'Standing, or in a pose: listen, look, tilt, laugh, jump, crush.'],
        ['Agents', 'Insight, Scribe, Connect, Verify and Revenue: Archy with the objects of each feature.'],
      ]} />
      <p>He is drawn for the background he sits on: his antenna and edges change between White, Ice, Royal and Navy.</p>

      <H2 id="mascot-2d">The 2D mascot</H2>
      <p>
        Archy rendered in 3D: 19 poses, 7 faces and 7 camera angles, each made for its background (White, Ice, Royal or Navy). He always
        stands whole inside the piece, never cut by an edge.
      </p>

      <H2 id="illustrations">Illustrations</H2>
      <p>A library of about 150 drawings in Archy’s illustration style (black ink, one Royal accent), in three kinds:</p>
      <Rows rows={[
        ['Scenes', 'People at the practice, at events, with the team: the main picture of a piece.'],
        ['Stickers', 'One object, chunky and bold: an accent, a list item, a corner. Many for events and the seasons.'],
        ['Wide scenes', 'Calm, airy scenes for a band across a piece or a header.'],
      ]} />
      <ul>
        <li>On dark backgrounds, people get white hair so they do not sink into the Navy.</li>
        <li>Illustrations never sit straight on Royal: their own blue would disappear. Use a White or Navy design, or Archy instead.</li>
      </ul>

      <H2 id="new">A new illustration</H2>
      <p>When the library does not have what you need, ask Claude to draw one in the same style:</p>
      <Briefs items={['Draw a sticker of a toothbrush with a red bow, for a holiday post.', 'Draw an ink scene of a front desk team celebrating a birthday with a small cake.']} />
      <ul>
        <li>Studio checks every drawing before you see it (smudges, text, broken hands, cut edges, the wrong subject, a wrong Archy) and draws it again once when one fails.</li>
        <li>It takes about a minute and goes to your Assets, private until you share it. Scenes with people come with their white-hair version for dark backgrounds.</li>
        <li>Each one uses 2 or 3 of your 30 daily AI images.</li>
      </ul>

      <H2 id="shapes">Wide and tall versions</H2>
      <p>
        Some spots ask for a scene in another shape: a wide band, or a tall box (like Night Out Scene’s Square and OG). Most scenes already
        have them. When one does not, it is placed whole, marked with an <Ui>ⓘ</Ui>, and you can have its version made:{' '}
        <Ui>Make a wide version</Ui> (or tall) in Canvas, or ask Claude.
      </p>
      <Callout kind="note">
        The first click shows how many AI images it uses (up to 3) before anything is drawn. Once made, the version is there for the whole
        team. Stickers, and scenes too narrow for the shape, are placed whole instead: those versions do not come out right.
      </Callout>

      <H2 id="download">Download them</H2>
      <p>Every mascot, 2D render and illustration is in <Ui>Brand</Ui>, ready to download as SVG, PNG or JPG. <Link href="/docs/brand-kit">Brand files</Link></p>
    </>
  );
}
