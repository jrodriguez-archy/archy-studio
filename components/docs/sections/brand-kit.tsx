import { Callout, H2, Rows, Shot, Ui } from '../ui';

export function BrandKit({ doc }: { doc: boolean }) {
  return (
    <>
      <p>
        <Ui>Brand</Ui>, in the sidebar under Library, has the brand’s pieces ready to download for anything you make: a slide, an
        email, a sign, a partner’s page. Every file is made from the brand’s own masters when you download it, so it is always the
        current one.
      </p>

      <Shot src="/docs/brand.webp" alt="The Brand page" caption="Brand: the logo, colors, type, mascot, illustrations, product and backgrounds, ready to download." />

      <H2 id="whats-there">What’s there</H2>
      <Rows rows={[
        ['Logo', 'The wordmark and the symbol, in the colors the brand allows. Download all gets every version in one ZIP.'],
        ['Colors', 'The palette with HEX and RGB. Click to copy.'],
        ['Type', 'The brand’s fonts, where to get them, and what each is for.'],
        ['Mascot', 'Archy’s head and full body in each face, his poses and the agents with their objects.'],
        ['2D mascot', 'Archy’s 3D renders in every pose, face and camera angle.'],
        ['Illustrations', 'The illustration library: scenes, stickers and wide scenes, as drawn or in their wide and tall versions.'],
        ['Product', 'Pieces of the real product (appointment cards, popovers, claims, messages) and whole screens.'],
        ['Backgrounds', 'The pixel gradients, up to 4000 px.'],
      ]} />
      {doc && <p>On DOC: the lockup in its allowed colors, the DOC palette and Satoshi.</p>}

      <H2 id="formats">Formats</H2>
      <p>Each section has one bar to choose the background, the format and the size; the tiles take it.</p>
      <Rows rows={[
        ['SVG', 'For design tools and the web: sharp at any size. The logo and the mascot.'],
        ['PNG', 'Transparent background, cut close. For slides, documents and anything placed over a color.'],
        ['JPG', 'On its background, with the space the brand asks for around the logo. For places that do not take transparency.'],
        ['WebP', 'Light files for the web.'],
      ]} />

      <H2 id="right-file">The right file for the background</H2>
      <ul>
        <li>The Archy logo is <strong>Royal Blue on light backgrounds and white on dark ones</strong>, never Navy or black.</li>
        <li>The mascot is drawn for the background he goes on: pick it first, since his antenna and edges change.</li>
        <li>Illustrations of people use white hair on dark backgrounds. They never go straight on Royal.</li>
        {doc && <li>The DOC lockup goes only on flat backgrounds: the bar in its square is a hole the background shows through.</li>}
      </ul>
      <Callout kind="note">The names and numbers inside the product pieces are sample data, not real patients.</Callout>
    </>
  );
}
